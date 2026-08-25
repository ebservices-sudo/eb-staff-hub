import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { LayoutDashboard, Users, Kanban, FileText, LogOut, Menu, X, GitBranch, BellRing, CalendarDays, UsersRound, FileSignature, ShieldCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function AppShell({ email, children }: { email: string; children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);

  const nav = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
    { to: "/leads", label: t("nav.leads"), icon: Users },
    { to: "/pipeline", label: t("nav.pipeline"), icon: GitBranch },
    { to: "/followups", label: t("nav.followups"), icon: BellRing },
    { to: "/calendar", label: t("nav.calendar"), icon: CalendarDays },
    { to: "/deals", label: t("nav.deals"), icon: Kanban },
    { to: "/proposals", label: t("nav.proposals"), icon: FileText },
    { to: "/contracts", label: t("nav.contracts"), icon: FileSignature },
    { to: "/team", label: t("nav.team"), icon: UsersRound },
    { to: "/admin", label: t("nav.admin"), icon: ShieldCheck },
  ] as const;

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const sidebarInner = (
    <div className="flex flex-col h-full">
      <div className="p-6 flex items-center gap-3">
        <div className="h-10 w-10 rounded-2xl brand-gradient flex items-center justify-center brand-glow">
          <span className="text-white font-bold">EB</span>
        </div>
        <div>
          <div className="font-semibold leading-tight">{t("app.name")}</div>
          <div className="text-xs text-muted-foreground leading-tight">{t("app.tagline")}</div>
        </div>
      </div>
      <nav className="flex-1 px-3 space-y-1">
        {nav.map((item) => {
          const active = pathname === item.to || pathname.startsWith(item.to + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm transition-all",
                active
                  ? "bg-white/10 text-foreground shadow-inner"
                  : "text-muted-foreground hover:text-foreground hover:bg-white/5"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full brand-gradient" />}
            </Link>
          );
        })}
      </nav>
      <div className="p-3">
        <button
          onClick={signOut}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm text-muted-foreground hover:text-foreground hover:bg-white/5 transition"
        >
          <LogOut className="h-4 w-4" />
          {t("nav.signout")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-72 shrink-0 border-r border-white/5 bg-sidebar/60 backdrop-blur-xl">
        {sidebarInner}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-72 bg-sidebar border-r border-white/5">{sidebarInner}</aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 px-4 lg:px-8 py-3 border-b border-white/5 bg-background/60 backdrop-blur-xl">
          <button className="lg:hidden p-2 rounded-xl hover:bg-white/5" onClick={() => setMobileOpen((v) => !v)}>
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <div className="ml-auto flex items-center gap-3">
            <LangToggle lang={lang} setLang={setLang} />
            <div className="hidden sm:block text-sm text-muted-foreground truncate max-w-[200px]">{email}</div>
            <div className="h-8 w-8 rounded-full brand-gradient flex items-center justify-center text-xs font-semibold text-white">
              {email.slice(0, 1).toUpperCase()}
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="inline-flex rounded-full border border-white/10 bg-white/5 p-1 text-xs">
      {(["sq", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={cn(
            "px-3 py-1 rounded-full transition",
            lang === l ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
