export type FoodPhotoAppKeyUser = {
  id: string;
  email: string | null;
};

export type FoodPhotoAllowlistEnv = {
  userIds?: string | undefined;
  emails?: string | undefined;
};

export function parseAllowlist(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function isFoodPhotoAppKeyAllowed(
  user: FoodPhotoAppKeyUser,
  env: FoodPhotoAllowlistEnv = {
    userIds: process.env["FOOD_PHOTO_APP_KEY_USER_IDS"],
    emails: process.env["FOOD_PHOTO_APP_KEY_EMAILS"],
  },
): boolean {
  const ids = parseAllowlist(env.userIds);
  const emails = parseAllowlist(env.emails).map((email) => email.toLowerCase());
  if (ids.length === 0 && emails.length === 0) return false;
  if (ids.includes(user.id)) return true;
  const email = user.email?.trim().toLowerCase();
  return Boolean(email && emails.includes(email));
}

export function hasFoodPhotoGatewayAuth(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): boolean {
  if (env["AI_GATEWAY_API_KEY"]?.trim()) return true;
  const flag = env["FOOD_PHOTO_USE_AI_GATEWAY"]?.trim().toLowerCase();
  return flag === "true" || flag === "1" || flag === "yes";
}

export type SharedFoodPhotoKey =
  | { provider: "groq"; apiKey: string }
  | { provider: "gemini"; apiKey: string }
  | { provider: "gateway" };

/**
 * The app-owned key a user without an own key may use, or null.
 * GROQ_API_KEY is open to every signed-in (non-demo) user. Without it, only
 * allowlisted accounts get the Gemini key or the AI Gateway.
 */
export function resolveSharedFoodPhotoKey(
  user: FoodPhotoAppKeyUser,
  env: Record<string, string | undefined> = process.env,
): SharedFoodPhotoKey | null {
  const groqKey = env["GROQ_API_KEY"]?.trim();
  if (groqKey) return { provider: "groq", apiKey: groqKey };

  const allowed = isFoodPhotoAppKeyAllowed(user, {
    userIds: env["FOOD_PHOTO_APP_KEY_USER_IDS"],
    emails: env["FOOD_PHOTO_APP_KEY_EMAILS"],
  });
  if (!allowed) return null;

  const geminiKey = env["GEMINI_API_KEY"] ?? env["GOOGLE_GENERATIVE_AI_API_KEY"];
  if (geminiKey) return { provider: "gemini", apiKey: geminiKey };
  return hasFoodPhotoGatewayAuth(env) ? { provider: "gateway" } : null;
}
