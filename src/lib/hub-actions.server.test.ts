import { afterEach, describe, expect, it, vi } from "vitest";
import { handleHubActionRequest, runHubAction, type WeightStore } from "@/lib/hub-actions.server";
import { signRequest } from "@/lib/hub-protocol";

const USER = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const SECRET = "x".repeat(40);

function memoryStore() {
  const rows: { userId: string; date: string; weightKg: number }[] = [];
  const store: WeightStore = {
    upsertWeight: async (userId, date, weightKg) => {
      rows.push({ userId, date, weightKg });
    },
  };
  return { rows, store };
}

describe("runHubAction", () => {
  it("trägt das Gewicht gerundet am angegebenen Tag ein", async () => {
    const { rows, store } = memoryStore();
    const result = await runHubAction(
      "log_weight",
      { userId: USER, input: { weight: "72.46", date: "2026-12-10" }, deliveryId: "d1" },
      store,
    );
    expect(result).toEqual({ ok: true, weight: 72.5, date: "2026-12-10" });
    expect(rows).toEqual([{ userId: USER, date: "2026-12-10", weightKg: 72.5 }]);
  });

  it("lehnt unplausible Werte, fremde Nutzer-IDs und unbekannte Aktionen ab", async () => {
    const { rows, store } = memoryStore();
    const base = { userId: USER, deliveryId: "d" };
    await expect(
      runHubAction("log_weight", { ...base, input: { weight: 5, date: "2026-12-10" } }, store),
    ).rejects.toMatchObject({ status: 422 });
    await expect(
      runHubAction("log_weight", { ...base, userId: "x", input: {} }, store),
    ).rejects.toMatchObject({ status: 422 });
    await expect(runHubAction("delete_all", { ...base, input: {} }, store)).rejects.toMatchObject({
      status: 404,
    });
    expect(rows).toEqual([]);
  });
});

describe("handleHubActionRequest", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("führt nur signierte Anfragen aus", async () => {
    vi.stubEnv("HUB_SECRET", SECRET);
    const { rows, store } = memoryStore();
    const path = "/api/hub/actions/log_weight";
    const body = JSON.stringify({
      userId: USER,
      input: { weight: 80, date: "2026-12-10" },
      deliveryId: "d",
    });
    const unsigned = new Request(`http://cj.test${path}`, { method: "POST", body });
    expect((await handleHubActionRequest(unsigned, "log_weight", store)).status).toBe(401);
    const signed = new Request(`http://cj.test${path}`, {
      method: "POST",
      body,
      headers: { "x-hub-signature": signRequest(SECRET, "POST", path, body) },
    });
    const res = await handleHubActionRequest(signed, "log_weight", store);
    expect(res.status).toBe(200);
    expect(rows).toHaveLength(1);
  });
});
