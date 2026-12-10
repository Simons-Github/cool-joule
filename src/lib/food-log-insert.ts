import { supabase } from "@/integrations/supabase/client";
import type { TablesInsert } from "@/integrations/supabase/types";
import { notifyHubMealsLogged } from "@/lib/hub";

/**
 * Einziger Weg, Einträge in food_logs anzulegen: speichert und meldet sie danach dem Berger Labs Hub.
 * Neue Stellen, die Essen eintragen, sollen diese Funktion nutzen, damit kein Ereignis verloren geht.
 */
export async function insertFoodLogs(
  rows: TablesInsert<"food_logs"> | TablesInsert<"food_logs">[],
): Promise<void> {
  const { data, error } = await supabase
    .from("food_logs")
    .insert(rows)
    .select("id, date, meal_type, food_name, calories, protein, carbs, fat");
  if (error) throw error;
  notifyHubMealsLogged(data ?? []);
}
