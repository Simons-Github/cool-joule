import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { mealLoggedEvents, shouldSendHubEvents, type LoggedMealRow } from "@/lib/hub-events";

const AUTH_MESSAGE = "Bitte anmelden, um den Hub zu verbinden.";

const eventSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.string().regex(/^[a-z0-9_-]{1,64}$/),
  occurredAt: z.string().max(40),
  data: z.record(z.string(), z.union([z.string().max(500), z.number()])),
});

/** Signierter Code für den Hub, nachdem der Nutzer der Verknüpfung zugestimmt hat */
export const createHubLinkCode = createServerFn({ method: "POST" })
  .validator((input: unknown) => z.object({ state: z.string().min(16).max(200) }).parse(input))
  .handler(async ({ data }): Promise<{ redirect: string }> => {
    const { requireAuthenticatedUserId } = await import("@/lib/server-auth");
    const userId = await requireAuthenticatedUserId(AUTH_MESSAGE, { allowDemo: false });
    const { hubLinkRedirect } = await import("@/lib/hub.server");
    return { redirect: hubLinkRedirect(userId, data.state) };
  });

export const emitHubEvents = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z.object({ events: z.array(eventSchema).min(1).max(50) }).parse(input),
  )
  .handler(async ({ data }): Promise<{ sent: number; unlinked: boolean }> => {
    const { requireAuthenticatedUserId } = await import("@/lib/server-auth");
    const userId = await requireAuthenticatedUserId(AUTH_MESSAGE, { allowDemo: false });
    const { sendHubEvents } = await import("@/lib/hub.server");
    return sendHubEvents(userId, data.events);
  });

/** Im Hintergrund melden; wirft nie, damit Speichern im Tagebuch nicht davon abhängt. */
export function notifyHubMealsLogged(rows: LoggedMealRow[]): void {
  if (rows.length === 0) return;
  void (async () => {
    const { data } = await supabase.auth.getSession();
    if (!shouldSendHubEvents(data.session?.user)) return;
    const result = await emitHubEvents({ data: { events: mealLoggedEvents(rows) } });
    // Im Hub getrennt: nicht mehr senden, bis neu verbunden wird
    if (result.unlinked) await supabase.auth.updateUser({ data: { hub_linked: false } });
  })().catch(() => {});
}
