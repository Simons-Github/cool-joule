import { z } from "zod";
import { SIGNATURE_HEADER, verifyRequest } from "@/lib/hub-protocol";

/**
 * Aktionen, die der Berger Labs Hub in Cool Joule ausführen darf (siehe HUB_MANIFEST).
 * Jede Anfrage muss mit HUB_SECRET signiert sein; der Hub schickt die verknüpfte Nutzer-ID mit.
 */
export class HubActionError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

const requestSchema = z.object({
  userId: z.string().uuid(),
  input: z.record(z.string(), z.unknown()),
  deliveryId: z.string().max(100),
});

const weightInput = z.object({
  weight: z.coerce.number().min(20).max(400),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** Schreibzugriff, im Test ersetzbar */
export interface WeightStore {
  upsertWeight(userId: string, date: string, weightKg: number): Promise<void>;
}

export async function runHubAction(
  action: string,
  body: unknown,
  store: WeightStore,
): Promise<Record<string, unknown>> {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) throw new HubActionError("Ungültige Anfrage", 422);
  const { userId, input } = parsed.data;
  if (action === "log_weight") {
    const w = weightInput.safeParse(input);
    if (!w.success)
      throw new HubActionError("Gewicht (20–400 kg) und Tag (JJJJ-MM-TT) angeben", 422);
    const weight = Math.round(w.data.weight * 10) / 10;
    // Ein Eintrag pro Tag: ein späterer Wert ersetzt den früheren (wie im Profil)
    await store.upsertWeight(userId, w.data.date, weight);
    return { ok: true, weight, date: w.data.date };
  }
  throw new HubActionError(`Unbekannte Aktion „${action}“`, 404);
}

/** Prüft die Signatur über Methode, Pfad und den rohen Text der Anfrage */
export async function handleHubActionRequest(
  request: Request,
  action: string,
  store?: WeightStore,
): Promise<Response> {
  const secret = process.env["HUB_SECRET"]?.trim() ?? "";
  if (secret.length < 32)
    return Response.json({ error: "Hub nicht eingerichtet" }, { status: 503 });
  const raw = await request.text();
  const url = new URL(request.url);
  if (
    !verifyRequest(
      secret,
      request.headers.get(SIGNATURE_HEADER),
      "POST",
      url.pathname + url.search,
      raw,
    )
  ) {
    return Response.json({ error: "Ungültige Signatur" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Ungültiges JSON" }, { status: 400 });
  }
  try {
    return Response.json(await runHubAction(action, body, store ?? (await supabaseWeightStore())));
  } catch (e) {
    if (e instanceof HubActionError)
      return Response.json({ error: e.message }, { status: e.status });
    console.error("Hub-Aktion fehlgeschlagen", e);
    return Response.json({ error: "Aktion fehlgeschlagen" }, { status: 500 });
  }
}

async function supabaseWeightStore(): Promise<WeightStore> {
  const { createSupabaseAdmin } = await import("@/integrations/supabase/admin.server");
  const admin = createSupabaseAdmin();
  return {
    async upsertWeight(userId, date, weightKg) {
      const { error } = await admin
        .from("weight_logs")
        .upsert({ user_id: userId, date, weight_kg: weightKg }, { onConflict: "user_id,date" });
      if (error) throw error;
    },
  };
}
