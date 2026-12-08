import { createServerFn } from "@tanstack/react-start";
import {
  normalizeAiApiKey,
  toAiProvider,
  type AiKeyStatus,
  type AiProvider,
} from "@/lib/ai-api-key";

export const getAiKeyStatus = createServerFn({ method: "POST" }).handler(
  async (): Promise<AiKeyStatus> => {
    const { getUserAiKeyStatus } = await import("@/lib/user-ai-key.server");
    return getUserAiKeyStatus();
  },
);

export const saveAiApiKey = createServerFn({ method: "POST" })
  .validator((data: { provider: AiProvider; apiKey: string }) => ({
    provider: toAiProvider(data.provider),
    apiKey: normalizeAiApiKey(data.apiKey),
  }))
  .handler(async ({ data }): Promise<AiKeyStatus> => {
    const { saveUserAiApiKey } = await import("@/lib/user-ai-key.server");
    return saveUserAiApiKey(data.provider, data.apiKey);
  });

export const deleteAiApiKey = createServerFn({ method: "POST" }).handler(
  async (): Promise<AiKeyStatus> => {
    const { deleteUserAiApiKey } = await import("@/lib/user-ai-key.server");
    return deleteUserAiApiKey();
  },
);
