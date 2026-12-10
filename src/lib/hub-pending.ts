/**
 * Merkt sich den Verknüpfungs-Code (`state`) des Hubs über den Login-Umweg hinweg:
 * wer /hub-verbinden ohne Anmeldung öffnet, landet nach dem Login wieder dort.
 */
const KEY = "hub-pending-state";
const STATE_PATTERN = /^[A-Za-z0-9_-]{16,200}$/;

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function rememberHubState(pathname: string, state: unknown, store = storage()): void {
  if (!store || pathname !== "/hub-verbinden") return;
  if (typeof state === "string" && STATE_PATTERN.test(state)) store.setItem(KEY, state);
}

/** Liefert den gemerkten Code genau einmal */
export function takeHubState(store = storage()): string | null {
  if (!store) return null;
  const state = store.getItem(KEY);
  store.removeItem(KEY);
  return state && STATE_PATTERN.test(state) ? state : null;
}
