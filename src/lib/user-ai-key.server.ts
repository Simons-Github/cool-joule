import {
  AI_PROVIDER_INFO,
  AiKeyError,
  aiKeySuffix,
  toAiKeyStatus,
  toAiProvider,
  type AiKeyStatus,
  type AiProvider,
} from "@/lib/ai-api-key";
import { decryptSecret, encryptSecret, parseEncryptionKey } from "@/lib/secret-box";
import { logServerError } from "@/lib/server-auth";

const AUTH_MESSAGE = "Bitte anmelden, um den API-Key zu verwalten.";

function getEncryptionKey(): Buffer {
  const raw = process.env["USER_SECRETS_ENCRYPTION_KEY"];
  if (!raw?.trim()) {
    throw new AiKeyError(
      "NOT_CONFIGURED",
      "Schlüssel-Speicherung ist nicht konfiguriert. Bitte USER_SECRETS_ENCRYPTION_KEY setzen.",
    );
  }
  try {
    return parseEncryptionKey(raw);
  } catch {
    throw new AiKeyError(
      "NOT_CONFIGURED",
      "USER_SECRETS_ENCRYPTION_KEY ist ungültig. Es müssen 32 Byte als Base64 sein.",
    );
  }
}

async function getAdmin() {
  try {
    const { createSupabaseAdmin } = await import("@/integrations/supabase/admin.server");
    return createSupabaseAdmin();
  } catch (error) {
    throw new AiKeyError(
      "NOT_CONFIGURED",
      error instanceof Error
        ? error.message
        : "Server-Konfiguration unvollständig. Bitte SUPABASE_SECRET_KEY setzen.",
    );
  }
}

async function requireUserId(options?: { allowDemo?: boolean }): Promise<string> {
  const { requireAuthenticatedUserId } = await import("@/lib/server-auth");
  try {
    return await requireAuthenticatedUserId(AUTH_MESSAGE, options);
  } catch (error) {
    if (error instanceof Error && error.message === AUTH_MESSAGE) {
      throw new AiKeyError("UNAUTHENTICATED", AUTH_MESSAGE);
    }
    throw error;
  }
}

async function verifyAiApiKey(provider: AiProvider, apiKey: string): Promise<void> {
  const request =
    provider === "groq"
      ? {
          url: "https://api.groq.com/openai/v1/models",
          headers: { authorization: `Bearer ${apiKey}` },
        }
      : {
          url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1",
          headers: { "x-goog-api-key": apiKey },
        };
  let response: Response;
  try {
    response = await fetch(request.url, {
      method: "GET",
      headers: request.headers,
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new AiKeyError(
      "VERIFY_FAILED",
      "Der API-Key konnte nicht geprüft werden. Bitte später erneut versuchen.",
    );
  }

  if (response.ok) return;

  if (response.status === 400 || response.status === 401 || response.status === 403) {
    throw new AiKeyError(
      "INVALID_KEY",
      `Der API-Key wurde von ${AI_PROVIDER_INFO[provider].name} abgelehnt. Bitte prüfe ihn in ${AI_PROVIDER_INFO[provider].site}.`,
    );
  }

  throw new AiKeyError(
    "VERIFY_FAILED",
    "Der API-Key konnte nicht geprüft werden. Bitte später erneut versuchen.",
  );
}

export async function getUserAiKeyStatus(): Promise<AiKeyStatus> {
  const userId = await requireUserId();
  const admin = await getAdmin();
  const { data, error } = await admin
    .from("user_gemini_keys")
    .select("key_suffix, provider")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logServerError(error);
    throw new AiKeyError("STORAGE_FAILED", "Der Key-Status konnte nicht geladen werden.");
  }

  return toAiKeyStatus(data);
}

export async function saveUserAiApiKey(provider: AiProvider, apiKey: string): Promise<AiKeyStatus> {
  const userId = await requireUserId({ allowDemo: false });
  const { enforceRateLimit } = await import("@/lib/rate-limit.server");
  const { RateLimitError } = await import("@/lib/rate-limit");
  try {
    await enforceRateLimit(userId, "save_gemini_key");
  } catch (error) {
    if (error instanceof RateLimitError) {
      throw new AiKeyError("RATE_LIMITED", error.message);
    }
    throw error;
  }
  const admin = await getAdmin();
  const encryptionKey = getEncryptionKey();
  await verifyAiApiKey(provider, apiKey);

  const ciphertext = encryptSecret(apiKey, encryptionKey);
  const suffix = aiKeySuffix(apiKey);
  const { error } = await admin.from("user_gemini_keys").upsert({
    user_id: userId,
    ciphertext,
    key_suffix: suffix,
    provider,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    logServerError(error);
    throw new AiKeyError("STORAGE_FAILED", "Der API-Key konnte nicht gespeichert werden.");
  }

  return { configured: true, suffix, provider };
}

export async function deleteUserAiApiKey(): Promise<AiKeyStatus> {
  const userId = await requireUserId();
  const admin = await getAdmin();
  const { error } = await admin.from("user_gemini_keys").delete().eq("user_id", userId);

  if (error) {
    logServerError(error);
    throw new AiKeyError("STORAGE_FAILED", "Der API-Key konnte nicht entfernt werden.");
  }

  return { configured: false, suffix: null, provider: null };
}

export async function loadDecryptedUserAiApiKey(
  userId: string,
): Promise<{ provider: AiProvider; apiKey: string } | null> {
  let admin;
  try {
    const { createSupabaseAdmin } = await import("@/integrations/supabase/admin.server");
    admin = createSupabaseAdmin();
  } catch {
    return null;
  }

  const { data, error } = await admin
    .from("user_gemini_keys")
    .select("ciphertext, provider")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    logServerError(error);
    throw new Error("Der hinterlegte API-Key konnte nicht geladen werden.");
  }

  if (!data?.ciphertext) return null;

  try {
    return {
      provider: toAiProvider(data.provider),
      apiKey: decryptSecret(data.ciphertext, getEncryptionKey()),
    };
  } catch {
    throw new Error(
      "Dein hinterlegter API-Key konnte nicht gelesen werden. Bitte speichere ihn im Profil neu.",
    );
  }
}
