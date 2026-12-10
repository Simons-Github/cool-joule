import { afterEach, describe, expect, it, vi } from "vitest";
import { hubLinkRedirect, sendHubEvents } from "@/lib/hub.server";
import { verifyLinkCode, verifyRequest } from "@/lib/hub-protocol";
import { mealLoggedEvents } from "@/lib/hub-events";

const SECRET = "s".repeat(64);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("hub sender", () => {
  it("posts signed events to the configured hub", async () => {
    vi.stubEnv("HUB_URL", "http://hub.test/");
    vi.stubEnv("HUB_SECRET", SECRET);
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const events = mealLoggedEvents([
      {
        id: "r1",
        date: "2026-12-10",
        meal_type: "lunch",
        food_name: "Reis",
        calories: 200,
        protein: 4,
        carbs: 44,
        fat: 1,
      },
    ]);
    expect(await sendHubEvents("user-1", events)).toEqual({ sent: 1, unlinked: false });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(url).toBe("http://hub.test/api/events");
    expect(headers["x-hub-app"]).toBe("cool-joule");
    expect(
      verifyRequest(SECRET, headers["x-hub-signature"], "POST", "/api/events", init.body as string),
    ).toBe(true);
    expect(JSON.parse(init.body as string)).toEqual({ userId: "user-1", event: events[0] });
  });

  it("does nothing and never throws without configuration or network", async () => {
    vi.stubEnv("HUB_URL", "");
    expect(await sendHubEvents("user-1", [])).toEqual({ sent: 0, unlinked: false });
    vi.stubEnv("HUB_URL", "http://hub.test");
    vi.stubEnv("HUB_SECRET", SECRET);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("offline");
      }),
    );
    const events = mealLoggedEvents([
      {
        id: "r2",
        date: "2026-12-10",
        meal_type: "lunch",
        food_name: "Reis",
        calories: 200,
        protein: 4,
        carbs: 44,
        fat: 1,
      },
    ]);
    await expect(sendHubEvents("user-1", events)).resolves.toEqual({ sent: 0, unlinked: false });
  });

  it("reports when the hub no longer knows the link", async () => {
    vi.stubEnv("HUB_URL", "http://hub.test");
    vi.stubEnv("HUB_SECRET", SECRET);
    const fetchMock = vi.fn(async () => Response.json({ linked: false }, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    const events = mealLoggedEvents([
      {
        id: "r3",
        date: "2026-12-10",
        meal_type: "lunch",
        food_name: "Reis",
        calories: 1,
        protein: 0,
        carbs: 0,
        fat: 0,
      },
      {
        id: "r4",
        date: "2026-12-10",
        meal_type: "lunch",
        food_name: "Reis",
        calories: 1,
        protein: 0,
        carbs: 0,
        fat: 0,
      },
    ]);
    expect(await sendHubEvents("user-1", events)).toEqual({ sent: 0, unlinked: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("builds a link redirect the hub can verify", () => {
    vi.stubEnv("HUB_URL", "http://hub.test");
    vi.stubEnv("HUB_SECRET", SECRET);
    const url = new URL(hubLinkRedirect("user-1", "state-123", 1_700_000_000_000));
    expect(url.origin + url.pathname).toBe("http://hub.test/api/links/callback");
    expect(url.searchParams.get("app")).toBe("cool-joule");
    expect(verifyLinkCode(SECRET, url.searchParams.get("code")!, 1_700_000_000)).toEqual({
      app: "cool-joule",
      sub: "user-1",
      state: "state-123",
      exp: 1_700_000_300,
    });
  });
});
