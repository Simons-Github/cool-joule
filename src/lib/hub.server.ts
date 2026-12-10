import {
  signLinkCode,
  signRequest,
  LINK_CODE_TTL_S,
  APP_HEADER,
  SIGNATURE_HEADER,
} from "@/lib/hub-protocol";
import type { HubEvent } from "@/lib/hub-events";

const APP_ID = "cool-joule";

export class HubNotConfiguredError extends Error {}

/** HUB_URL und HUB_SECRET (dasselbe Geheimnis wie APP_COOL_JOULE_SECRET im Hub) */
export function hubConfig(): { url: string; secret: string } {
  const url = process.env["HUB_URL"]?.trim().replace(/\/+$/, "");
  const secret = process.env["HUB_SECRET"]?.trim() ?? "";
  if (!url || secret.length < 32) {
    throw new HubNotConfiguredError(
      "Der Hub ist nicht eingerichtet (HUB_URL und HUB_SECRET fehlen).",
    );
  }
  return { url, secret };
}

/** Weiterleitung zurück zum Hub, nur an die eingestellte HUB_URL */
export function hubLinkRedirect(userId: string, state: string, now = Date.now()): string {
  const { url, secret } = hubConfig();
  const code = signLinkCode(secret, {
    app: APP_ID,
    sub: userId,
    state,
    exp: Math.floor(now / 1000) + LINK_CODE_TTL_S,
  });
  return `${url}/api/links/callback?app=${APP_ID}&code=${encodeURIComponent(code)}`;
}

/** Schickt Ereignisse an den Hub. Fehler werden nur protokolliert: das Tagebuch darf nie daran scheitern. */
export async function sendHubEvents(
  userId: string,
  events: HubEvent[],
): Promise<{ sent: number; unlinked: boolean }> {
  let config: { url: string; secret: string };
  try {
    config = hubConfig();
  } catch {
    return { sent: 0, unlinked: false };
  }
  let sent = 0;
  for (const event of events) {
    const path = "/api/events";
    const body = JSON.stringify({ userId, event });
    try {
      const res = await fetch(config.url + path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          [APP_HEADER]: APP_ID,
          [SIGNATURE_HEADER]: signRequest(config.secret, "POST", path, body),
        },
        body,
        signal: AbortSignal.timeout(8_000),
      });
      // 202 {linked:false}: im Hub getrennt, weitere Ereignisse sind sinnlos
      if (res.status === 202) {
        const answer = (await res.json().catch(() => null)) as { linked?: boolean } | null;
        if (answer?.linked === false) return { sent, unlinked: true };
      }
      if (res.ok) sent++;
      else console.error(`Hub hat ein Ereignis abgelehnt (HTTP ${res.status})`);
    } catch {
      console.error("Hub nicht erreichbar");
    }
  }
  return { sent, unlinked: false };
}
