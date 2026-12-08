import { translate, type Lang } from "@/lib/i18n";

export const AI_PROVIDERS = ["gemini", "groq"] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export const AI_PROVIDER_INFO: Record<AiProvider, { name: string; site: string; keyUrl: string }> =
  {
    gemini: {
      name: "Gemini",
      site: "Google AI Studio",
      keyUrl: "https://aistudio.google.com/apikey",
    },
    groq: { name: "Groq", site: "GroqCloud", keyUrl: "https://console.groq.com/keys" },
  };

export function toAiProvider(value: unknown): AiProvider {
  const provider = AI_PROVIDERS.find((candidate) => candidate === value);
  if (!provider) throw new AiKeyError("INVALID_KEY", "Unbekannter Anbieter.");
  return provider;
}

export type AiKeyStatus = {
  configured: boolean;
  suffix: string | null;
  provider: AiProvider | null;
};

export type AiKeyErrorCode =
  | "UNAUTHENTICATED"
  | "INVALID_KEY"
  | "VERIFY_FAILED"
  | "NOT_CONFIGURED"
  | "STORAGE_FAILED"
  | "RATE_LIMITED";

export class AiKeyError extends Error {
  readonly code: AiKeyErrorCode;

  constructor(code: AiKeyErrorCode, message: string, options?: { cause?: unknown }) {
    super(message);
    this.name = "AiKeyError";
    this.code = code;
    if (options?.cause !== undefined) this.cause = options.cause;
  }
}

const AI_API_KEY_PATTERN = /^[A-Za-z0-9._~-]{20,200}$/;

/** Returns an error message (German by default), or null if the key looks structurally valid. */
export function validateAiApiKey(value: string, lang: Lang = "de"): string | null {
  const key = value.trim();
  if (!key) return translate(lang, "aiKey.err.empty");
  if (/\s/.test(key)) return translate(lang, "aiKey.err.whitespace");
  if (key.length < 20) return translate(lang, "aiKey.err.short");
  if (key.length > 200) return translate(lang, "aiKey.err.long");
  if (!AI_API_KEY_PATTERN.test(key)) {
    return translate(lang, "aiKey.err.chars");
  }
  return null;
}

export function normalizeAiApiKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new AiKeyError("INVALID_KEY", "Bitte einen API-Key eingeben.");
  }
  const key = value.trim();
  const error = validateAiApiKey(key);
  if (error) throw new AiKeyError("INVALID_KEY", error);
  return key;
}

export function aiKeySuffix(key: string): string {
  return key.slice(-4);
}

export function toAiKeyStatus(row: { key_suffix: string; provider: string } | null): AiKeyStatus {
  if (!row) return { configured: false, suffix: null, provider: null };
  return { configured: true, suffix: row.key_suffix, provider: toAiProvider(row.provider) };
}

export function getAiKeyErrorMessage(error: unknown, lang: Lang = "de"): string {
  if (error instanceof AiKeyError) return error.message;
  if (error instanceof Error && error.message.trim()) return error.message;
  return translate(lang, "aiKey.err.saveFailed");
}
