import { describe, expect, it } from "vitest";
import { rememberHubState, takeHubState } from "./hub-pending";

function memory() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

describe("hub-pending", () => {
  it("merkt sich den state nur für /hub-verbinden und gibt ihn einmal zurück", () => {
    const s = memory();
    rememberHubState("/tagebuch", "a".repeat(20), s);
    expect(takeHubState(s)).toBeNull();
    rememberHubState("/hub-verbinden", "abcDEF123_-abcdefgh", s);
    expect(takeHubState(s)).toBe("abcDEF123_-abcdefgh");
    expect(takeHubState(s)).toBeNull();
  });

  it("ignoriert ungültige Werte", () => {
    const s = memory();
    rememberHubState("/hub-verbinden", "kurz", s);
    rememberHubState("/hub-verbinden", "<script>alert(1)</script>xxxxxxx", s);
    expect(takeHubState(s)).toBeNull();
  });
});
