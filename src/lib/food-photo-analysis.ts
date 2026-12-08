import { z } from "zod";
import { translate, type Lang } from "@/lib/i18n";

/** Fast vision model (AI Gateway uses provider/model). */
export const FOOD_PHOTO_MODEL = "google/gemini-3.5-flash-lite";
/** Same model when calling Google Generative AI directly with GEMINI_API_KEY. */
export const FOOD_PHOTO_GOOGLE_MODEL = "gemini-3.5-flash-lite";

/** Only Groq model with image input at the moment; Groq lists it as preview. */
export const FOOD_PHOTO_GROQ_MODEL = "qwen/qwen3.8-27b";

export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_BYTES = 800 * 1024;
export const MAX_IMAGE_EDGE = 768;
export const FOOD_PHOTO_JPEG_QUALITY = 0.65;
export const FOOD_PHOTO_ATTEMPT_TIMEOUT_MS = 15_000;
export const FOOD_PHOTO_MAX_ATTEMPTS = 2;
export const FOOD_PHOTO_TIMEOUT_MESSAGE =
  "Die Analyse hat zu lange gedauert. Bitte erneut versuchen.";

export type FoodPhotoConfidence = "high" | "medium" | "low";
export type FoodPhotoNutritionSource = "recent" | "custom" | "generic" | "model";

export type AnalyzedFoodItem = {
  name: string;
  estimatedGrams: number;
  kcal100: number;
  protein100: number;
  carbs100: number;
  fat100: number;
  confidence: FoodPhotoConfidence;
  nutritionSource: FoodPhotoNutritionSource;
};

export type PhotoDraft = AnalyzedFoodItem & {
  id: string;
  selected: boolean;
  grams: string;
};

export function toPhotoDrafts(items: AnalyzedFoodItem[]): PhotoDraft[] {
  return items.map((item, index) => ({
    ...item,
    id: `${item.name}-${index}`,
    selected: true,
    grams: String(item.estimatedGrams),
  }));
}

export const MAX_FOOD_PHOTO_ITEMS = 12;
export const MAX_FOOD_PHOTO_NAME_LENGTH = 120;

export type FoodPhotoErrorCode =
  | "UNAUTHENTICATED"
  | "INVALID_IMAGE"
  | "TOO_LARGE"
  | "UNSUPPORTED_TYPE"
  | "NO_FOOD"
  | "RATE_LIMITED"
  | "REQUIRES_OWN_KEY"
  | "DEMO_MODE"
  | "ANALYSIS_FAILED";

export class FoodPhotoError extends Error {
  readonly code: FoodPhotoErrorCode;

  constructor(code: FoodPhotoErrorCode, message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "FoodPhotoError";
    this.code = code;
    if (options?.cause !== undefined) this.cause = options.cause;
  }
}

export const foodPhotoItemSchema = z.object({
  name: z.string().max(MAX_FOOD_PHOTO_NAME_LENGTH),
  estimatedGrams: z.coerce.number(),
  kcal100: z.coerce.number().optional(),
  protein100: z.coerce.number().optional(),
  carbs100: z.coerce.number().optional(),
  fat100: z.coerce.number().optional(),
  confidence: z.enum(["high", "medium", "low"]).optional(),
});

export const foodPhotoAnalysisSchema = z.object({
  items: z.array(foodPhotoItemSchema).max(MAX_FOOD_PHOTO_ITEMS),
});

export type FoodPhotoAnalysisOutput = z.infer<typeof foodPhotoAnalysisSchema>;

export const FOOD_PHOTO_PROMPT = `Analysiere das Foto einer Mahlzeit.

Regeln:
- Antworte auf Deutsch bei den Lebensmittelnamen (übliche Bezeichnungen, z. B. Reis, Hähnchenbrust, Salat).
- Liste jedes sichtbare Lebensmittel getrennt (höchstens 12) — nicht den ganzen Teller als ein Item.
- Nenne die Zubereitung im Namen, wenn sie erkennbar ist (gekocht, gebraten, roh, gegrillt).
- Öl, Sauce, Dressing oder Käsebelag als eigenes Item auflisten, wenn sichtbar.
- Schätze die Portionsgröße in Gramm; orientiere dich an typischen deutschen Tellermengen (Beilage 150–250 g, Fleisch 120–180 g, Gemüse 80–150 g).
- Nährwerte pro 100 g nur grob als Fallback (kcal, Protein, Kohlenhydrate, Fett) — lieber weglassen als raten, wenn unsicher.
- Erfinde nichts: wenn kein Essen erkennbar oder das Bild unklar ist, gib items als leeres Array zurück.
- confidence: high bei klar erkennbarem Gericht, medium bei Schätzung, low bei unsicherer Erkennung.`;

/** Groq documents image input with JSON object mode only, so the shape goes into the prompt. */
export const FOOD_PHOTO_JSON_INSTRUCTION = `Antworte ausschließlich mit einem JSON-Objekt dieser Form:
{"items":[{"name":"Reis, gekocht","estimatedGrams":180,"kcal100":130,"protein100":2.7,"carbs100":28,"fat100":0.3,"confidence":"high"}]}
Unbekannte Felder weglassen, nicht auf null setzen.`;

export type FoodPhotoProviderFailure = "invalid_key" | "busy" | "exhausted";

/** Reads key and rate-limit problems from an AI SDK API error. */
export function classifyProviderError(error: unknown): FoodPhotoProviderFailure | null {
  if (!error || typeof error !== "object" || !("statusCode" in error)) return null;
  if (error.statusCode === 401 || error.statusCode === 403) return "invalid_key";
  if (error.statusCode !== 429) return null;

  const message = error instanceof Error ? error.message : "";
  const headers = (error as { responseHeaders?: Record<string, string> }).responseHeaders;
  const retryAfterSeconds = Number(headers?.["retry-after"] ?? 0);
  return /per day|\((RPD|TPD)\)/i.test(message) || retryAfterSeconds > 120 ? "exhausted" : "busy";
}

export function isAllowedImageMimeType(value: string): value is AllowedImageMimeType {
  return (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(value);
}

export function estimateBase64Bytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function validateImagePayload(mimeType: string, base64: string): void {
  const trimmed = base64.replace(/\s/g, "");
  if (!trimmed) {
    throw new FoodPhotoError("INVALID_IMAGE", "Bitte ein Foto aufnehmen oder ein Bild hochladen.");
  }
  if (!isAllowedImageMimeType(mimeType)) {
    throw new FoodPhotoError(
      "UNSUPPORTED_TYPE",
      "Dieses Bildformat wird nicht unterstützt. Bitte JPEG, PNG oder WebP verwenden.",
    );
  }
  if (estimateBase64Bytes(trimmed) > MAX_IMAGE_BYTES) {
    throw new FoodPhotoError(
      "TOO_LARGE",
      "Das Bild ist zu groß. Bitte ein kleineres Foto verwenden.",
    );
  }
}

export function clampNonNegative(value: number): number {
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function mapAnalyzedItem(raw: z.infer<typeof foodPhotoItemSchema>): AnalyzedFoodItem | null {
  const name = raw.name.trim();
  if (!name) return null;

  const estimatedGrams = Math.round(clampNonNegative(raw.estimatedGrams));
  if (estimatedGrams <= 0) return null;

  return {
    name,
    estimatedGrams,
    kcal100: round1(clampNonNegative(raw.kcal100 ?? 0)),
    protein100: round1(clampNonNegative(raw.protein100 ?? 0)),
    carbs100: round1(clampNonNegative(raw.carbs100 ?? 0)),
    fat100: round1(clampNonNegative(raw.fat100 ?? 0)),
    confidence: raw.confidence ?? "medium",
    nutritionSource: "model",
  };
}

export function nutritionSourceLabel(source: FoodPhotoNutritionSource, lang: Lang = "de"): string {
  return translate(lang, `photo.source.${source}`);
}

export function mapAnalyzedItems(
  items: ReadonlyArray<z.infer<typeof foodPhotoItemSchema>>,
): AnalyzedFoodItem[] {
  return items.flatMap((item) => {
    const mapped = mapAnalyzedItem(item);
    return mapped ? [mapped] : [];
  });
}

export function scaleMacros(
  item: Pick<AnalyzedFoodItem, "kcal100" | "protein100" | "carbs100" | "fat100">,
  grams: number,
): { calories: number; protein: number; carbs: number; fat: number } {
  const factor = clampNonNegative(grams) / 100;
  return {
    calories: Math.round(item.kcal100 * factor),
    protein: round1(item.protein100 * factor),
    carbs: round1(item.carbs100 * factor),
    fat: round1(item.fat100 * factor),
  };
}

export function fitWithinMax(
  width: number,
  height: number,
  maxEdge: number,
): { width: number; height: number } {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const longest = Math.max(safeWidth, safeHeight);
  if (longest <= maxEdge) return { width: safeWidth, height: safeHeight };
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

export function isFoodPhotoTimeoutError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error && typeof error.name === "string" ? error.name : "";
  if (name === "AbortError" || name === "TimeoutError") return true;
  if (error instanceof Error) {
    const message = error.message.toLowerCase();
    if (message.includes("timeout") || message.includes("aborted") || message.includes("abort")) {
      return true;
    }
    if (error.cause) return isFoodPhotoTimeoutError(error.cause);
  }
  return false;
}

export function getFoodPhotoErrorMessage(error: unknown, lang: Lang = "de"): string {
  if (error instanceof FoodPhotoError) return error.message;
  if (isFoodPhotoTimeoutError(error)) return translate(lang, "photo.err.timeout");
  if (error instanceof Error && error.message.trim()) return error.message;
  return translate(lang, "photo.err.failed");
}
