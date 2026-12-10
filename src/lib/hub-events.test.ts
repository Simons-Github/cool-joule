import { describe, expect, it } from "vitest";
import { mealLoggedEvents, shouldSendHubEvents } from "@/lib/hub-events";
import { HUB_MANIFEST } from "@/lib/hub-manifest";

const row = {
  id: "abc",
  date: "2026-12-10",
  meal_type: "breakfast",
  food_name: "Haferflocken",
  calories: 372.4,
  protein: 13.5,
  carbs: 58.7,
  fat: 7,
};

describe("hub events", () => {
  it("turns saved rows into meal_logged events keyed by row id and local day", () => {
    const [event] = mealLoggedEvents([row], new Date("2026-12-11T00:30:00Z"));
    expect(event).toEqual({
      id: "food_log:abc",
      type: "meal_logged",
      occurredAt: "2026-12-11T00:30:00.000Z",
      data: {
        date: "2026-12-10",
        meal_type: "breakfast",
        food_name: "Haferflocken",
        calories: 372,
        protein: 13.5,
        carbs: 58.7,
        fat: 7,
      },
    });
  });

  it("only sends for linked, non-demo users", () => {
    expect(shouldSendHubEvents(null)).toBe(false);
    expect(shouldSendHubEvents({ user_metadata: {} })).toBe(false);
    expect(shouldSendHubEvents({ user_metadata: { hub_linked: true } })).toBe(true);
    expect(shouldSendHubEvents({ is_anonymous: true, user_metadata: { hub_linked: true } })).toBe(
      false,
    );
  });

  it("declares every field the event sends", () => {
    const event = mealLoggedEvents([row])[0]!;
    const trigger = HUB_MANIFEST.triggers.find((t) => t.id === event.type);
    expect(trigger?.fields.map((f) => f.key).sort()).toEqual(Object.keys(event.data).sort());
  });
});
