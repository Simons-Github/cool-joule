import { createServerFn } from "@tanstack/react-start";
import {
  FOOD_PHOTO_ATTEMPT_TIMEOUT_MS,
  FOOD_PHOTO_GOOGLE_MODEL,
  FOOD_PHOTO_GROQ_MODEL,
  FOOD_PHOTO_JSON_INSTRUCTION,
  FOOD_PHOTO_MAX_ATTEMPTS,
  FOOD_PHOTO_MODEL,
  FOOD_PHOTO_PROMPT,
  FOOD_PHOTO_TIMEOUT_MESSAGE,
  FoodPhotoError,
  classifyProviderError,
  foodPhotoAnalysisSchema,
  isFoodPhotoTimeoutError,
  mapAnalyzedItems,
  validateImagePayload,
  type AnalyzedFoodItem,
  type FoodPhotoAnalysisOutput,
} from "@/lib/food-photo-analysis";
import {
  APP_KEY_BUSY_MESSAGE,
  APP_KEY_EXHAUSTED_MESSAGE,
  OWN_KEY_LIMIT_MESSAGE,
  OWN_KEY_REJECTED_MESSAGE,
  OWN_KEY_REQUIRED_MESSAGE,
  type FoodPhotoQuota,
} from "@/lib/food-photo-quota";
import type { SharedFoodPhotoKey } from "@/lib/food-photo-allowlist";
import { DemoModeError } from "@/lib/demo-mode";
import type { AuthenticatedUser } from "@/lib/server-auth";

const UNAUTHENTICATED_MESSAGE = "Bitte anmelden, um Fotos zu analysieren.";
const EMPTY_OUTPUT_MESSAGE = "Die Analyse hat kein Ergebnis geliefert. Bitte erneut versuchen.";

function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function requirePhotoUser(): Promise<AuthenticatedUser> {
  const { requireAuthenticatedUser } = await import("@/lib/server-auth");
  try {
    return await requireAuthenticatedUser(UNAUTHENTICATED_MESSAGE, { allowDemo: false });
  } catch (error) {
    if (error instanceof Error && error.message === UNAUTHENTICATED_MESSAGE) {
      throw new FoodPhotoError("UNAUTHENTICATED", UNAUTHENTICATED_MESSAGE);
    }
    if (error instanceof DemoModeError) {
      throw new FoodPhotoError("DEMO_MODE", error.message);
    }
    throw error;
  }
}

type ResolvedModel = { model: unknown; isGroq: boolean; usesAppKey: boolean };

async function createModel(
  key: SharedFoodPhotoKey,
): Promise<Pick<ResolvedModel, "model" | "isGroq">> {
  if (key.provider === "groq") {
    const { createGroq } = await import("@ai-sdk/groq");
    return { model: createGroq({ apiKey: key.apiKey })(FOOD_PHOTO_GROQ_MODEL), isGroq: true };
  }
  if (key.provider === "gemini") {
    const { createGoogle } = await import("@ai-sdk/google");
    return { model: createGoogle({ apiKey: key.apiKey })(FOOD_PHOTO_GOOGLE_MODEL), isGroq: false };
  }
  return { model: FOOD_PHOTO_MODEL, isGroq: false };
}

async function resolveFoodPhotoModel(user: AuthenticatedUser): Promise<ResolvedModel> {
  const { loadDecryptedUserAiApiKey } = await import("@/lib/user-ai-key.server");
  let userKey: Awaited<ReturnType<typeof loadDecryptedUserAiApiKey>> = null;
  try {
    userKey = await loadDecryptedUserAiApiKey(user.id);
  } catch (error) {
    const { logServerError } = await import("@/lib/server-auth");
    logServerError(error);
    throw new FoodPhotoError(
      "ANALYSIS_FAILED",
      error instanceof Error
        ? error.message
        : "Die Analyse ist fehlgeschlagen. Bitte erneut versuchen.",
    );
  }

  if (userKey) return { ...(await createModel(userKey)), usesAppKey: false };

  const { resolveSharedFoodPhotoKey } = await import("@/lib/food-photo-allowlist");
  const sharedKey = resolveSharedFoodPhotoKey(user);
  if (!sharedKey) throw new FoodPhotoError("REQUIRES_OWN_KEY", OWN_KEY_REQUIRED_MESSAGE);
  return { ...(await createModel(sharedKey)), usesAppKey: true };
}

function toProviderFailureError(error: unknown, usesAppKey: boolean): FoodPhotoError | null {
  const failure = classifyProviderError(error);
  if (!failure) return null;
  if (!usesAppKey) {
    return failure === "invalid_key"
      ? new FoodPhotoError("REQUIRES_OWN_KEY", OWN_KEY_REJECTED_MESSAGE)
      : new FoodPhotoError("RATE_LIMITED", OWN_KEY_LIMIT_MESSAGE);
  }
  // A rejected app key is a server problem and gets the generic message.
  if (failure === "invalid_key") return null;
  return failure === "exhausted"
    ? new FoodPhotoError("REQUIRES_OWN_KEY", APP_KEY_EXHAUSTED_MESSAGE)
    : new FoodPhotoError("RATE_LIMITED", APP_KEY_BUSY_MESSAGE);
}

async function generateFoodPhotoOutput(
  model: Parameters<typeof import("ai").generateText>[0]["model"],
  isGroq: boolean,
  image: Uint8Array,
  mimeType: string,
): Promise<FoodPhotoAnalysisOutput> {
  const { generateText, Output } = await import("ai");
  const generate = () =>
    generateText({
      model,
      output: Output.object({
        schema: foodPhotoAnalysisSchema,
      }),
      abortSignal: AbortSignal.timeout(FOOD_PHOTO_ATTEMPT_TIMEOUT_MS),
      maxRetries: 0,
      providerOptions: {
        google: {
          thinkingConfig: {
            thinkingLevel: "minimal",
          },
        },
        groq: {
          reasoningEffort: "none",
          reasoningFormat: "hidden",
          structuredOutputs: false,
        },
      },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              image,
              mediaType: mimeType,
            },
            {
              type: "text",
              text: isGroq
                ? `${FOOD_PHOTO_PROMPT}\n\n${FOOD_PHOTO_JSON_INSTRUCTION}`
                : FOOD_PHOTO_PROMPT,
            },
          ],
        },
      ],
    });

  let lastError: unknown;
  for (let attempt = 0; attempt < FOOD_PHOTO_MAX_ATTEMPTS; attempt += 1) {
    try {
      const { output } = await generate();
      if (output) return output;
      lastError = new FoodPhotoError("ANALYSIS_FAILED", EMPTY_OUTPUT_MESSAGE);
    } catch (error) {
      lastError = error;
      const retryable = isFoodPhotoTimeoutError(error);
      if (!retryable || attempt === FOOD_PHOTO_MAX_ATTEMPTS - 1) throw error;
    }
  }

  throw lastError instanceof FoodPhotoError
    ? lastError
    : new FoodPhotoError("ANALYSIS_FAILED", EMPTY_OUTPUT_MESSAGE, { cause: lastError });
}

export const getFoodPhotoQuota = createServerFn({ method: "POST" }).handler(
  async (): Promise<FoodPhotoQuota> => {
    const { getFoodPhotoQuotaForUser } = await import("@/lib/food-photo-quota.server");
    return getFoodPhotoQuotaForUser();
  },
);

export const analyzeFoodPhoto = createServerFn({ method: "POST" })
  .validator((data: { imageBase64: string; mimeType: string }) => {
    validateImagePayload(data.mimeType, data.imageBase64);
    return {
      imageBase64: data.imageBase64.replace(/\s/g, ""),
      mimeType: data.mimeType,
    };
  })
  .handler(async ({ data }): Promise<{ items: AnalyzedFoodItem[] }> => {
    const { logServerError } = await import("@/lib/server-auth");
    const { enforceRateLimit, toFoodPhotoRateLimitError } = await import("@/lib/rate-limit.server");
    const user = await requirePhotoUser();

    let usesAppKey = false;
    try {
      await enforceRateLimit(user.id, "food_photo_analyze");
      const resolved = await resolveFoodPhotoModel(user);
      usesAppKey = resolved.usesAppKey;
      const [{ loadNutritionCatalog }, { resolvePhotoItemsNutrition }, quota] = await Promise.all([
        import("@/lib/food-photo-nutrition.server"),
        import("@/lib/food-photo-nutrition"),
        import("@/lib/food-photo-quota.server"),
      ]);

      // Claimed before the model call, so parallel requests can't spend the app key past the limit.
      if (usesAppKey) await quota.claimServerKeyPhotoQuota(user.id);
      try {
        const [output, catalog] = await Promise.all([
          generateFoodPhotoOutput(
            resolved.model as Parameters<typeof import("ai").generateText>[0]["model"],
            resolved.isGroq,
            decodeBase64(data.imageBase64),
            data.mimeType,
          ),
          loadNutritionCatalog(user.id),
        ]);
        return { items: resolvePhotoItemsNutrition(mapAnalyzedItems(output.items), catalog) };
      } catch (error) {
        if (usesAppKey) await quota.releaseServerKeyPhotoQuota(user.id);
        throw error;
      }
    } catch (error) {
      if (error instanceof FoodPhotoError) throw error;
      const rateLimited = toFoodPhotoRateLimitError(error);
      if (rateLimited) throw rateLimited;
      if (isFoodPhotoTimeoutError(error)) {
        throw new FoodPhotoError("ANALYSIS_FAILED", FOOD_PHOTO_TIMEOUT_MESSAGE, { cause: error });
      }
      logServerError(error);
      const providerError = toProviderFailureError(error, usesAppKey);
      if (providerError) throw providerError;
      throw new FoodPhotoError(
        "ANALYSIS_FAILED",
        "Die Analyse ist fehlgeschlagen. Bitte erneut versuchen.",
      );
    }
  });
