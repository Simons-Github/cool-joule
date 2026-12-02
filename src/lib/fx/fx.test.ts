import { describe, expect, it } from "vitest";
import { createFruitScene } from "./fruit-scene";
import { createJuiceScene } from "./juice-scene";
import { juiceLevel, macroShares } from "./math";
import type { Scene } from "./scene";

function framesUntilRest(scene: Scene, max = 2000) {
  for (let i = 1; i <= max; i++) if (!scene.step()) return i;
  return Infinity;
}

describe("juiceLevel", () => {
  it("is the remaining share of the budget, clamped to the glass", () => {
    expect(juiceLevel(877, 1754)).toBe(0.5);
    expect(juiceLevel(-200, 1754)).toBe(0);
    expect(juiceLevel(3000, 1754)).toBe(1);
    expect(juiceLevel(100, 0)).toBe(0);
  });
});

describe("macroShares", () => {
  it("weighs fat with 9 kcal per gram", () => {
    expect(macroShares(9, 0, 4)).toEqual([0.5, 0, 0.5]);
  });

  it("returns zeros without macros", () => {
    expect(macroShares(0, 0, 0)).toEqual([0, 0, 0]);
  });
});

describe("scenes come to rest", () => {
  it("stops the fruit rain", () => {
    expect(framesUntilRest(createFruitScene(390, 300, 16))).toBeLessThanOrEqual(600);
  });

  it("stops the juice and wakes it up on a new level", () => {
    const scene = createJuiceScene(176, 224, { level: 0.5 });
    expect(framesUntilRest(scene)).toBeLessThan(600);
    scene.update({ level: 0.2 });
    expect(scene.step()).toBe(true);
    expect(framesUntilRest(scene)).toBeLessThan(600);
  });
});
