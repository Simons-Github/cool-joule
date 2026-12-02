/** Share of the day's calorie budget that is still left, as a juice level between 0 and 1. */
export function juiceLevel(remaining: number, budget: number): number {
  if (!Number.isFinite(remaining) || !Number.isFinite(budget) || budget <= 0) return 0;
  return Math.min(1, Math.max(0, remaining / budget));
}

/** Calorie share of each macro (4 kcal/g protein and carbs, 9 kcal/g fat). Sums to 1 or is all 0. */
export function macroShares(protein: number, carbs: number, fat: number): [number, number, number] {
  const p = Math.max(0, protein) * 4;
  const c = Math.max(0, carbs) * 4;
  const f = Math.max(0, fat) * 9;
  const sum = p + c + f;
  return sum > 0 ? [p / sum, c / sum, f / sum] : [0, 0, 0];
}

/** Upper bound of fruits on screen; narrow screens get fewer. */
export function fruitLimit(width: number): number {
  return width < 480 ? 30 : 40;
}
