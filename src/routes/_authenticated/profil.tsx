import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useProfile } from "@/hooks/useProfile";
import { AppShell } from "@/components/AppShell";
import { ErrorState } from "@/components/ErrorState";
import { useT } from "@/lib/i18n/react";
import { translate } from "@/lib/i18n";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import {
  ACTIVITY_LEVELS,
  GOALS,
  activityLabel,
  calculateTargets,
  goalLabel,
  todayISO,
  type ActivityLevel,
  type Gender,
  type Goal,
} from "@/lib/nutrition";
import { APP_NAME } from "@/lib/app-config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { GeminiApiKeyCard } from "@/components/GeminiApiKeyCard";
import { ShortcutWebhookCard } from "@/components/ShortcutWebhookCard";
import { StravaConnectCard } from "@/components/StravaConnectCard";
import { AccountDataCard } from "@/components/AccountDataCard";
import { isDemoUser } from "@/lib/demo-mode";
import { MacroGlass } from "@/components/fx/JuiceGlass";

export const Route = createFileRoute("/_authenticated/profil")({
  head: ({ match }) => {
    const lang = match.context.lang;
    const title = translate(lang, "profile.meta.title", { app: APP_NAME });
    const description = translate(lang, "profile.meta.description");
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: ProfilePage,
});

type Form = {
  gender: Gender;
  age: string;
  height: string;
  weight: string;
  target: string;
  activity: ActivityLevel;
  goal: Goal;
};

function ProfilePage() {
  const { user } = Route.useRouteContext();
  const t = useT();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>({
    gender: "female",
    age: "30",
    height: "170",
    weight: "70",
    target: "65",
    activity: "light",
    goal: "lose",
  });

  const profile = useProfile(user.id);
  const demo = isDemoUser(user);

  useEffect(() => {
    const p = profile.data;
    if (!p) return;
    setForm({
      gender: (p.gender as Gender) ?? "female",
      age: String(p.age ?? 30),
      height: String(p.height_cm ?? 170),
      weight: String(p.current_weight ?? 70),
      target: String(p.target_weight ?? 65),
      activity: (p.activity_level as ActivityLevel) ?? "light",
      goal: (p.goal as Goal) ?? "lose",
    });
  }, [profile.data]);

  const targets = calculateTargets({
    gender: form.gender,
    age: Number(form.age) || 30,
    heightCm: Number(form.height) || 170,
    weightKg: Number(form.weight) || 70,
    activity: form.activity,
    goal: form.goal,
  });

  const save = useMutation({
    mutationFn: async () => {
      const weightKg = Number(form.weight);
      const { error } = await supabase
        .from("profiles")
        .update({
          gender: form.gender,
          age: Number(form.age),
          height_cm: Number(form.height),
          current_weight: weightKg,
          target_weight: Number(form.target),
          activity_level: form.activity,
          goal: form.goal,
          daily_calories: targets.calories,
          target_protein: targets.protein,
          target_carbs: targets.carbs,
          target_fat: targets.fat,
          updated_at: new Date().toISOString(),
        })
        .eq("id", user.id);
      if (error) throw error;

      // Mirror the weight into today's weight-history entry so the
      // Fortschritt chart/log stays in sync with what was edited here.
      // Upsert on (user_id, date) updates today's row if one already exists.
      const { error: weightError } = await supabase
        .from("weight_logs")
        .upsert(
          { user_id: user.id, date: todayISO(), weight_kg: weightKg },
          { onConflict: "user_id,date" },
        );
      if (weightError) throw weightError;
    },
    onSuccess: () => {
      toast.success(t("profile.updated"));
      queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      queryClient.invalidateQueries({ queryKey: ["weight_logs", user.id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <AppShell>
      <h1 className="text-3xl font-black tracking-tight text-slate-800">{t("profile.title")}</h1>
      <p className="mt-1 text-sm text-slate-400">{demo ? t("profile.demoAccount") : user.email}</p>

      {demo ? (
        <div className="mt-4 card-pop p-5">
          <h2 className="font-semibold text-slate-800">{t("profile.integrations")}</h2>
          <p className="mt-1 text-sm text-slate-500">{t("profile.integrationsDemo")}</p>
        </div>
      ) : (
        <>
          <StravaConnectCard />
          <ShortcutWebhookCard />
          <GeminiApiKeyCard />
        </>
      )}
      <LanguageSwitcher variant="card" />
      <AccountDataCard userId={user.id} email={user.email ?? null} />

      {profile.isError ? (
        <div className="mt-4">
          <ErrorState
            title={t("profile.loadError.title")}
            message={t("profile.loadError.message")}
            onRetry={() => profile.refetch()}
          />
        </div>
      ) : profile.isLoading ? (
        <ProfileSkeleton />
      ) : (
        <>
          {/* Calorie target summary: the glass shows the macro split and follows the form */}
          <div className="panel-juice mt-4 flex items-center gap-4 p-5">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-white/65">{t("profile.currentTarget")}</p>
              <p className="text-4xl font-black tabular-nums tracking-tight">
                {targets.calories} kcal
              </p>
              <dl className="mt-3 space-y-1 text-sm">
                {(
                  [
                    [t("macro.protein"), targets.protein, "bg-protein"],
                    [t("macro.carbs"), targets.carbs, "bg-carbs"],
                    [t("macro.fat"), targets.fat, "bg-fat"],
                  ] as const
                ).map(([label, grams, swatch]) => (
                  <div key={label} className="flex items-center gap-2">
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${swatch}`} />
                    <dt className="text-white/80">{label}</dt>
                    <dd className="font-bold tabular-nums">{grams} g</dd>
                  </div>
                ))}
              </dl>
            </div>
            <MacroGlass protein={targets.protein} carbs={targets.carbs} fat={targets.fat} />
          </div>

          {/* Form card */}
          <div className="mt-4 grid gap-4 card-pop p-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t("profile.gender")}</Label>
              <Select
                value={form.gender}
                onValueChange={(v) => setForm({ ...form, gender: v as Gender })}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="female">{t("onb.female")}</SelectItem>
                  <SelectItem value="male">{t("onb.male")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="age">{t("profile.age")}</Label>
              <Input
                id="age"
                type="number"
                className="rounded-xl"
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="h">{t("profile.height")}</Label>
              <Input
                id="h"
                type="number"
                className="rounded-xl"
                value={form.height}
                onChange={(e) => setForm({ ...form, height: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="w">{t("profile.weightNow")}</Label>
              <Input
                id="w"
                type="number"
                step="0.1"
                className="rounded-xl"
                value={form.weight}
                onChange={(e) => setForm({ ...form, weight: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tw">{t("profile.weightTarget")}</Label>
              <Input
                id="tw"
                type="number"
                step="0.1"
                className="rounded-xl"
                value={form.target}
                onChange={(e) => setForm({ ...form, target: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("profile.activityLevel")}</Label>
              <Select
                value={form.activity}
                onValueChange={(v) => setForm({ ...form, activity: v as ActivityLevel })}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_LEVELS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {activityLabel(t, a)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>{t("profile.goal")}</Label>
              <Select
                value={form.goal}
                onValueChange={(v) => setForm({ ...form, goal: v as Goal })}
              >
                <SelectTrigger className="rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GOALS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {goalLabel(t, g)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              className="rounded-2xl sm:col-span-2"
              onClick={() => save.mutate()}
              disabled={save.isPending}
            >
              {t("profile.saveChanges")}
            </Button>
          </div>
        </>
      )}
    </AppShell>
  );
}

function ProfileSkeleton() {
  return (
    <>
      <div className="mt-4 card-pop p-5">
        <Skeleton className="h-4 w-32 rounded" />
        <Skeleton className="mt-2 h-9 w-40 rounded" />
        <div className="mt-4 grid grid-cols-3 gap-3">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-10 w-full rounded-lg" />
        </div>
      </div>
      <div className="mt-4 grid gap-4 card-pop p-5 sm:grid-cols-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-4 w-24 rounded" />
            <Skeleton className="h-9 w-full rounded-xl" />
          </div>
        ))}
        <Skeleton className="h-9 w-full rounded-2xl sm:col-span-2" />
      </div>
    </>
  );
}
