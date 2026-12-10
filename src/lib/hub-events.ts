/** Ereignisse für den Berger Labs Hub (Manifest in hub-manifest.ts). Reine Funktionen, ohne Netzwerk. */

export type LoggedMealRow = {
  id: string;
  date: string;
  meal_type: string;
  food_name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type HubEvent = {
  id: string;
  type: string;
  occurredAt: string;
  data: Record<string, string | number>;
};

/** Ein Ereignis pro gespeichertem Eintrag; die Zeilen-ID verhindert doppelte Verarbeitung im Hub. */
export function mealLoggedEvents(rows: LoggedMealRow[], now = new Date()): HubEvent[] {
  return rows.map((row) => ({
    id: `food_log:${row.id}`,
    type: "meal_logged",
    occurredAt: now.toISOString(),
    data: {
      // Der Tag des Eintrags (Ortszeit des Nutzers), nicht der Zeitpunkt des Speicherns
      date: row.date,
      meal_type: row.meal_type,
      food_name: row.food_name,
      calories: Math.round(Number(row.calories)),
      protein: Number(row.protein),
      carbs: Number(row.carbs),
      fat: Number(row.fat),
    },
  }));
}

/** Nur verknüpfte, echte Konten senden: Demo-Nutzer nie, sonst nur nach Zustimmung im Hub-Dialog. */
export function shouldSendHubEvents(
  user:
    { is_anonymous?: boolean | null; user_metadata?: Record<string, unknown> } | null | undefined,
): boolean {
  return !!user && user.is_anonymous !== true && user.user_metadata?.["hub_linked"] === true;
}
