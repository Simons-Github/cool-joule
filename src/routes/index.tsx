import { useEffect } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { APP_NAME } from "@/lib/app-config";
import { FruitRain } from "@/components/fx/FruitRain";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { translate } from "@/lib/i18n";
import { useT } from "@/lib/i18n/react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    // Session lives in localStorage — skip on the server to keep the landing page SSR'd.
    if (typeof window === "undefined") return;
    const { data } = await supabase.auth.getSession();
    if (data.session) throw redirect({ to: "/tagebuch" });
  },
  head: ({ match }) => {
    const lang = match.context.lang;
    const title = translate(lang, "landing.meta.title", { app: APP_NAME });
    return {
      meta: [
        { title },
        {
          name: "description",
          content: translate(lang, "landing.meta.description", { app: APP_NAME }),
        },
        { property: "og:title", content: title },
        { property: "og:description", content: translate(lang, "landing.meta.ogDescription") },
      ],
    };
  },
  component: Landing,
});

function Landing() {
  const t = useT();
  const navigate = useNavigate();

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session || (event !== "SIGNED_IN" && event !== "INITIAL_SESSION")) return;
      // Defer: calling other supabase-js methods inside onAuthStateChange deadlocks the client.
      setTimeout(() => {
        void navigate({ to: "/tagebuch", replace: true });
      }, 0);
    });
    return () => subscription.unsubscribe();
  }, [navigate]);

  return (
    <div className="flex min-h-screen flex-col overflow-hidden">
      <header className="flex w-full items-center justify-between gap-2 px-4 py-5 sm:px-6 md:px-12 lg:px-20 xl:px-28">
        <Link to="/" className="flex items-center gap-2.5 transition-opacity hover:opacity-80">
          <img src="/mascot.png" alt={t("brand.logoAlt")} className="h-9 w-9 object-contain" />
          <span className="whitespace-nowrap text-sm font-black uppercase tracking-tight sm:text-base">
            {APP_NAME}
          </span>
        </Link>

        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageSwitcher />
          <Link
            to="/auth"
            className="rounded-full border-2 border-plum bg-white px-5 py-1.5 text-sm font-bold transition-colors hover:bg-secondary"
          >
            {t("auth.signIn")}
          </Link>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        {/* Hero: wordmark behind, fruit rain in the middle, mascot in front */}
        <div className="relative h-[26rem] w-full border-b-2 border-plum md:h-[30rem]">
          <p
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-2 select-none text-center text-[clamp(4.5rem,19vw,15rem)] font-black uppercase leading-[0.85] tracking-tighter"
          >
            {APP_NAME.split(" ").map((word) => (
              <span key={word} className="block md:mr-[0.2em] md:inline-block md:last:mr-0">
                {word}
              </span>
            ))}
          </p>
          <FruitRain initial={24} className="absolute inset-0" />
          <img
            src="/mascot.png"
            alt={t("brand.mascotAlt")}
            className="pointer-events-none absolute bottom-3 left-1/2 h-52 w-52 -translate-x-1/2 object-contain drop-shadow-xl md:h-64 md:w-64"
          />
        </div>

        <div className="flex flex-1 flex-col items-center bg-plum px-6 py-10 text-center text-white">
          <h1 className="text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
            {t("landing.headline1")}
            <br />
            {t("landing.headline2")}
          </h1>
          <p className="mx-auto mt-4 max-w-sm text-base text-white/75 md:text-lg">
            {t("landing.subline")}
          </p>
          <Link
            to="/auth"
            className="mt-7 inline-flex items-center justify-center rounded-full bg-lime px-8 py-3.5 text-base font-black text-plum transition-transform hover:-translate-y-0.5 active:scale-[0.98]"
          >
            {t("landing.cta")}
          </Link>
        </div>
      </main>
    </div>
  );
}
