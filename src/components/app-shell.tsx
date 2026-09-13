import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  BellRing, CalendarDays, FileSignature, FileText, GitBranch, LayoutDashboard, LogOut, Menu, Phone, Users, UsersRound, X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT, type Lang } from "@/lib/i18n";
import { useRole } from "@/lib/use-role";
import { startOfDay } from "@/lib/crm";
import { cn } from "@/lib/utils";

export function AppShell({ email, children }: { email: string; children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [mobileOpen, setMobileOpen] = useState(false);
  const { uid, isOwner } = useRole();

  // Follow-ups needing attention (overdue + due today).
  const { data: dueCount = 0 } = useQuery({
    queryKey: ["tasks", "badge", isOwner, uid],
    enabled: !!uid,
    queryFn: async () => {
      const end = startOfDay();
      end.setDate(end.getDate() + 1);
      let q = supabase.from("tasks").select("id", { count: "exact", head: true }).eq("status", "open").lt("due_at", end.toISOString());
      if (!isOwner && uid) q = q.eq("assigned_to", uid);
      return (await q).count ?? 0;
    },
  });

  const sections: { label?: string; items: { to: string; label: string; icon: typeof Users; badge?: number }[] }[] = [
    {
      items: [
        { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
        { to: "/followups", label: t("nav.followups"), icon: BellRing, badge: dueCount },
        { to: "/leads", label: t("nav.leads"), icon: Users },
        { to: "/calls", label: t("nav.calls"), icon: Phone },
        { to: "/calendar", label: t("nav.calendar"), icon: CalendarDays },
        { to: "/pipeline", label: t("nav.pipeline"), icon: GitBranch },
      ],
    },
    {
      label: t("nav.documents"),
      items: [
        { to: "/proposals", label: t("nav.proposals"), icon: FileText },
        { to: "/contracts", label: t("nav.contracts"), icon: FileSignature },
      ],
    },
    ...(isOwner ? [{ label: t("nav.owner"), items: [{ to: "/team", label: t("nav.team"), icon: UsersRound }] }] : []),
  ];

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link to="/dashboard" className="block px-4 pb-4 pt-5" onClick={() => setMobileOpen(false)}>
        <img src="/eb-services-logo.png" alt="EB Services" className="h-auto w-44 rounded" />
      </Link>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3">
        {sections.map((section, i) => (
          <div key={i} className="space-y-0.5">
            {section.label && (
              <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wide text-sidebar-foreground/50">{section.label}</div>
            )}
            {section.items.map((item) => {
              const active = pathname === item.to || pathname.startsWith(item.to + "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                    active ? "bg-sidebar-accent font-medium text-white" : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white",
                  )}
                >
                  <Icon className="h-4 w-4" />
                  <span className="flex-1">{item.label}</span>
                  {!!item.badge && (
                    <span className="rounded-full bg-red-600 px-1.5 text-xs font-medium tabular-nums text-white">{item.badge}</span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="border-t border-sidebar-border p-3">
        <div className="truncate px-3 text-sm text-white">{email}</div>
        <div className="px-3 text-xs text-sidebar-foreground/70">{isOwner ? t("role.owner") : t("role.staff")}</div>
        <button
          onClick={signOut}
          className="mt-2 flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          {t("nav.signout")}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 bg-sidebar lg:block">{sidebar}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 bg-sidebar">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-card px-4 lg:px-8">
          <button className="rounded-md p-2 hover:bg-muted lg:hidden" onClick={() => setMobileOpen((v) => !v)}>
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
          <div className="ml-auto">
            <LangToggle lang={lang} setLang={setLang} />
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}

export function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="inline-flex rounded-md border bg-card p-0.5 text-xs">
      {(["sq", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={cn("rounded px-2.5 py-1", lang === l ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground")}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
