import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { translate } from "@/lib/i18n";
import { useT } from "@/lib/i18n/react";
import { isDemoUser } from "@/lib/demo-mode";
import { APP_NAME } from "@/lib/app-config";
import { createHubLinkCode } from "@/lib/hub";

/** Zustimmung zur Verknüpfung mit dem Berger Labs Hub (der Hub leitet mit ?state=… hierher) */
export const Route = createFileRoute("/_authenticated/hub-verbinden")({
  validateSearch: z.object({ state: z.string().max(200).optional() }),
  head: ({ match }) => ({
    meta: [{ title: translate(match.context.lang, "hub.meta.title", { app: APP_NAME }) }],
  }),
  component: HubConnectPage,
});

function HubConnectPage() {
  const { user } = Route.useRouteContext();
  const { state } = Route.useSearch();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function connect() {
    if (!state) return;
    setBusy(true);
    setError("");
    try {
      const { redirect } = await createHubLinkCode({ data: { state } });
      // Ab jetzt meldet Cool Joule neue Einträge an den Hub (siehe shouldSendHubEvents)
      const { error: updateError } = await supabase.auth.updateUser({ data: { hub_linked: true } });
      if (updateError) throw updateError;
      window.location.assign(redirect);
    } catch (e) {
      setError(e instanceof Error ? e.message : t("hub.error"));
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-black tracking-tight text-slate-800">{t("hub.title")}</h1>
      <div className="mt-6 max-w-xl space-y-4 rounded-3xl bg-white/80 p-6 text-sm text-slate-600 shadow-sm">
        {!state ? (
          <p>{t("hub.incomplete")}</p>
        ) : isDemoUser(user) ? (
          <p>{t("hub.demo")}</p>
        ) : (
          <>
            <p>{t("hub.intro", { email: user.email ?? "" })}</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>{t("hub.permission.meals")}</li>
              <li>{t("hub.permission.weight")}</li>
            </ul>
            <p>{t("hub.rulesHint")}</p>
            {error && (
              <p role="alert" className="text-red-600">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button onClick={connect} disabled={busy}>
                {t("hub.connect")}
              </Button>
              <Button variant="outline" asChild>
                <Link to="/tagebuch">{t("common.cancel")}</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
