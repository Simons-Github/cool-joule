import { PROTOCOL_VERSION, type Manifest } from "@/lib/hub-protocol";

/** Was Cool Joule dem Berger Labs Hub anbietet. Neue Trigger hier eintragen und in hub-events.ts senden. */
export const HUB_MANIFEST: Manifest = {
  protocol: PROTOCOL_VERSION,
  app: "cool-joule",
  name: "Cool Joule",
  description: "Kalorien, Makros und Gewicht",
  connectPath: "/hub-verbinden",
  triggers: [
    {
      id: "meal_logged",
      label: "Mahlzeit eingetragen",
      description: "Ein Eintrag im Ernährungstagebuch wurde gespeichert.",
      fields: [
        { key: "date", label: "Tag", type: "date" },
        {
          key: "meal_type",
          label: "Mahlzeit",
          type: "string",
          options: [
            { value: "breakfast", label: "Frühstück" },
            { value: "lunch", label: "Mittagessen" },
            { value: "dinner", label: "Abendessen" },
            { value: "snacks", label: "Snacks" },
          ],
        },
        { key: "food_name", label: "Lebensmittel", type: "string" },
        { key: "calories", label: "Kalorien (kcal)", type: "number" },
        { key: "protein", label: "Eiweiß (g)", type: "number" },
        { key: "carbs", label: "Kohlenhydrate (g)", type: "number" },
        { key: "fat", label: "Fett (g)", type: "number" },
      ],
    },
  ],
  actions: [
    {
      id: "log_weight",
      label: "Gewicht eintragen",
      description:
        "Trägt das Körpergewicht für einen Tag ein (ersetzt einen Eintrag am selben Tag).",
      inputs: [
        { key: "weight", label: "Gewicht (kg)", type: "number", required: true },
        { key: "date", label: "Tag", type: "date", required: true },
      ],
    },
  ],
};
