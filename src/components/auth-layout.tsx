import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { LangToggle } from "@/components/app-shell";
import { useT } from "@/lib/i18n";
import { useBrand } from "@/lib/brand";

/** Split layout used by sign-in and password pages. Navy side panel echoes the Çmimorja cover. */
export function AuthLayout({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const brand = useBrand();
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#0d0d1c] p-12 text-white lg:flex lg:flex-col">
        {/* Thin outline circles, like the price-list cover. */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#121235]" />
        <div className="pointer-events-none absolute right-[-120px] top-[120px] h-[560px] w-[560px] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute right-[-260px] top-[260px] h-[520px] w-[520px] rounded-full border border-white/10" />

        <img src="/icons/icon-192.png" alt="" className="relative h-10 w-10 rounded-xl" />
        <div className="relative mt-auto max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#8b89ff]">
            {brand.name} · Staff Hub
          </p>
          <h2
            className="mt-3 text-4xl font-extrabold leading-[1.1]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {t("auth.side_title")}
          </h2>
          <ul className="mt-8 space-y-3 text-[15px] text-white/80">
            {["auth.side_1", "auth.side_2", "auth.side_3"].map((k) => (
              <li key={k} className="flex items-center gap-3">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#322ebd]">
                  <Check className="h-3 w-3" />
                </span>
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative mt-12 border-t border-white/10 pt-5 text-xs text-white/60">
          {brand.name} · {brand.tagline} · {brand.website}
        </div>
      </aside>

      <main className="flex flex-col bg-background px-5 pb-6 pt-[calc(1.5rem+env(safe-area-inset-top))] sm:px-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 lg:invisible">
            <img src="/icons/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
            <span className="font-bold" style={{ fontFamily: "var(--font-display)" }}>
              {brand.name}
            </span>
          </div>
          <LangToggle lang={lang} setLang={setLang} />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">{children}</div>
        </div>
        <p className="text-center text-xs text-muted-foreground">{t("auth.no_signup")}</p>
      </main>
    </div>
  );
}
