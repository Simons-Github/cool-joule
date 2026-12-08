import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useI18n } from "@/lib/i18n/react";
import { deleteAiApiKey, getAiKeyStatus, saveAiApiKey } from "@/lib/user-ai-key";
import {
  AI_PROVIDERS,
  AI_PROVIDER_INFO,
  getAiKeyErrorMessage,
  validateAiApiKey,
  type AiProvider,
} from "@/lib/ai-api-key";
import { foodPhotoQuotaQueryKey, SERVER_KEY_PHOTO_LIMIT } from "@/lib/food-photo-quota";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

const AI_KEY_STATUS_QUERY = ["ai-key-status"] as const;

export function AiApiKeyCard() {
  const { t, lang } = useI18n();
  const queryClient = useQueryClient();
  const [apiKey, setApiKey] = useState("");
  const [selectedProvider, setProvider] = useState<AiProvider | null>(null);

  const status = useQuery({
    queryKey: AI_KEY_STATUS_QUERY,
    queryFn: () => getAiKeyStatus(),
  });

  const provider = selectedProvider ?? status.data?.provider ?? "groq";

  const save = useMutation({
    mutationFn: async (value: string) => saveAiApiKey({ data: { provider, apiKey: value } }),
    onSuccess: (nextStatus) => {
      setApiKey("");
      queryClient.setQueryData(AI_KEY_STATUS_QUERY, nextStatus);
      void queryClient.invalidateQueries({ queryKey: foodPhotoQuotaQueryKey });
      toast.success(t("aiKey.saved"));
    },
    onError: (error: unknown) => toast.error(getAiKeyErrorMessage(error, lang)),
  });

  const remove = useMutation({
    mutationFn: () => deleteAiApiKey(),
    onSuccess: (nextStatus) => {
      setApiKey("");
      queryClient.setQueryData(AI_KEY_STATUS_QUERY, nextStatus);
      void queryClient.invalidateQueries({ queryKey: foodPhotoQuotaQueryKey });
      toast.success(t("aiKey.removed"));
    },
    onError: (error: unknown) => toast.error(getAiKeyErrorMessage(error, lang)),
  });

  const formatError = apiKey ? validateAiApiKey(apiKey, lang) : null;
  const busy = save.isPending || remove.isPending;

  return (
    <div className="mt-4 space-y-4 card-pop p-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-800">{t("aiKey.title")}</h2>
        <p className="mt-1 text-sm text-slate-400">
          {t("aiKey.intro", { limit: SERVER_KEY_PHOTO_LIMIT })}
        </p>
      </div>

      {status.isLoading ? (
        <Skeleton className="h-5 w-48 rounded" />
      ) : status.isError ? (
        <p className="text-sm text-rose-600">{getAiKeyErrorMessage(status.error, lang)}</p>
      ) : status.data?.configured && status.data.provider && status.data.suffix ? (
        <p className="text-sm text-slate-600">
          {t("aiKey.stored")}: {AI_PROVIDER_INFO[status.data.provider].name}{" "}
          <span className="font-mono tabular-nums text-slate-800">••••{status.data.suffix}</span>
        </p>
      ) : (
        <p className="text-sm text-slate-400">{t("aiKey.none")}</p>
      )}

      <div className="flex gap-2" role="group" aria-label={t("aiKey.provider")}>
        {AI_PROVIDERS.map((option) => (
          <Button
            key={option}
            type="button"
            size="sm"
            variant={provider === option ? "default" : "outline"}
            className="rounded-2xl"
            aria-pressed={provider === option}
            disabled={busy}
            onClick={() => setProvider(option)}
          >
            {AI_PROVIDER_INFO[option].name}
          </Button>
        ))}
      </div>

      <div className="space-y-2">
        <Label htmlFor="ai-api-key">
          {t("aiKey.label", { provider: AI_PROVIDER_INFO[provider].name })}
        </Label>
        <Input
          id="ai-api-key"
          type="password"
          autoComplete="off"
          spellCheck={false}
          className="rounded-xl"
          value={apiKey}
          placeholder={t("aiKey.placeholder")}
          onChange={(e) => setApiKey(e.target.value)}
          disabled={busy}
        />
        {formatError ? <p className="text-xs text-rose-600">{formatError}</p> : null}
        <p className="text-xs text-slate-400">
          {t("aiKey.createAt")}{" "}
          <a
            href={AI_PROVIDER_INFO[provider].keyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-rose-600 underline-offset-2 hover:underline"
          >
            {AI_PROVIDER_INFO[provider].site}
          </a>
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          className="rounded-2xl"
          disabled={busy || !apiKey.trim() || Boolean(formatError)}
          onClick={() => save.mutate(apiKey)}
        >
          {save.isPending ? t("aiKey.saving") : t("aiKey.save")}
        </Button>
        {status.data?.configured ? (
          <Button
            type="button"
            variant="outline"
            className="rounded-2xl"
            disabled={busy}
            onClick={() => remove.mutate()}
          >
            {remove.isPending ? t("aiKey.removing") : t("aiKey.remove")}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
