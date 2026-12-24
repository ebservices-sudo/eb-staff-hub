import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { FEATURES } from "@/lib/features";
import { useQuery } from "@tanstack/react-query";
import {
  BellRing,
  CalendarDays,
  FileSignature,
  FileText,
  GitBranch,
  Keyboard,
  LayoutDashboard,
  LogOut,
  Moon,
  MoreHorizontal,
  Phone,
  Plus,
  Receipt,
  Gauge,
  ScanSearch,
  Search,
  Sun,
  User,
  Users,
  UsersRound,
  Wallet,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT, type Lang } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { useRole } from "@/lib/use-role";
import { useBrand } from "@/lib/brand";
import { startOfDay } from "@/lib/crm";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CommandPalette, type PaletteMode } from "@/components/command-palette";
import { QuickAddLead } from "@/components/quick-add-lead";
import { ShortcutsHelp, useShortcuts } from "@/components/shortcuts";

type NavItem = { to: string; label: string; icon: typeof Users; badge?: number };

export function AppShell({ email, children }: { email: string; children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();
  const brand = useBrand();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { uid, isOwner } = useRole();

  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteMode, setPaletteMode] = useState<PaletteMode>("search");
  const [quickAdd, setQuickAdd] = useState(false);
  const [help, setHelp] = useState(false);

  const openPalette = (mode: PaletteMode = "search") => {
    setPaletteMode(mode);
    setPaletteOpen(true);
  };

  useShortcuts({
    palette: () => openPalette("search"),
    quickAdd: () => setQuickAdd(true),
    logCall: () => openPalette("call"),
    help: () => setHelp(true),
  });

  // Install shortcut / deep link: /anything?new=1 opens quick add.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new") === "1") setQuickAdd(true);
  }, []);

  const { data: profile } = useQuery({
    queryKey: ["my-profile", uid],
    enabled: !!uid,
    queryFn: async () =>
      (await supabase.from("profiles").select("full_name,email").eq("id", uid!).maybeSingle()).data,
  });
  const displayName =
    profile?.full_name && profile.full_name !== profile.email ? profile.full_name : email;

  // Follow-ups needing attention (overdue + due today).
  const { data: dueCount = 0 } = useQuery({
    queryKey: ["tasks", "badge", isOwner, uid],
    enabled: !!uid,
    refetchInterval: 60_000,
    queryFn: async () => {
      const end = startOfDay();
      end.setDate(end.getDate() + 1);
      let q = supabase
        .from("tasks")
        .select("id", { count: "exact", head: true })
        .eq("status", "open")
        .lt("due_at", end.toISOString());
      if (!isOwner && uid) q = q.eq("assigned_to", uid);
      return (await q).count ?? 0;
    },
  });

  const work: NavItem[] = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard },
    { to: "/followups", label: t("nav.followups"), icon: BellRing, badge: dueCount },
    { to: "/leads", label: t("nav.leads"), icon: Users },
    { to: "/calls", label: t("nav.calls"), icon: Phone },
    { to: "/calendar", label: t("nav.calendar"), icon: CalendarDays },
    { to: "/pipeline", label: t("nav.pipeline"), icon: GitBranch },
    { to: "/finder", label: t("nav.finder"), icon: ScanSearch },
  ];
  const docs: NavItem[] = [
    { to: "/cmimore", label: t("nav.cmimore"), icon: Receipt },
    { to: "/proposals", label: t("nav.proposals"), icon: FileText },
    { to: "/contracts", label: t("nav.contracts"), icon: FileSignature },
  ];
  const admin: NavItem[] = isOwner
    ? [
        { to: "/team", label: t("nav.team"), icon: UsersRound },
        { to: "/finance", label: t("nav.finance"), icon: Wallet },
        ...(FEATURES.leadScore ? [{ to: "/lead-score", label: t("nav.lead_score"), icon: Gauge }] : []),
      ]
    : [];
  const sections = [
    { items: work },
    { label: t("nav.documents"), items: docs },
    ...(admin.length ? [{ label: t("nav.owner"), items: admin }] : []),
  ];

  const isActive = (to: string) => pathname === to || pathname.startsWith(to + "/");

  async function signOut() {
    await supabase.auth.signOut();
    // Full page load: clears everything the previous account had in memory.
    window.location.replace("/auth");
  }

  const roleLabel = isOwner ? t("role.owner") : t("role.staff");

  const sidebar = (
    <div className="flex h-full flex-col">
      <Link to="/dashboard" className="flex items-center gap-2.5 px-5 pb-5 pt-6">
        <img src="/icons/icon-192.png" alt="" className="h-8 w-8 rounded-lg" />
        <div className="leading-tight">
          <div
            className="text-[15px] font-bold text-white"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {brand.name}
          </div>
          <div className="text-[11px] text-sidebar-foreground/70">Staff Hub</div>
        </div>
      </Link>

      <button
        onClick={() => openPalette()}
        className="mx-3 mb-4 flex items-center gap-2 rounded-lg border border-sidebar-border bg-white/5 px-3 py-2 text-left text-sm text-sidebar-foreground hover:bg-white/10"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1">{t("pal.search_short")}</span>
        <kbd className="rounded border border-sidebar-border px-1.5 text-[10px]">⌘K</kbd>
      </button>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3">
        {sections.map((section, i) => (
          <div key={i} className="space-y-0.5">
            {section.label && (
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-sidebar-foreground/50">
                {section.label}
              </div>
            )}
            {section.items.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-sidebar-accent font-medium text-white"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white",
                  )}
                >
                  <Icon className={cn("h-4 w-4", active && "text-[#8b89ff]")} />
                  <span className="flex-1">{item.label}</span>
                  {!!item.badge && (
                    <span className="rounded-full bg-red-500 px-1.5 text-[11px] font-semibold tabular-nums text-white">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border p-3">
        <Link
          to="/profile"
          className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-sidebar-accent/60"
        >
          <Avatar name={displayName} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm text-white">{displayName}</div>
            <div className="text-xs text-sidebar-foreground/70">{roleLabel}</div>
          </div>
        </Link>
        <button
          onClick={signOut}
          className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          {t("nav.signout")}
        </button>
      </div>
    </div>
  );

  // Phone bottom bar: the four things used during calls, plus "more".
  const bottom: NavItem[] = [
    { to: "/dashboard", label: t("nav.today"), icon: LayoutDashboard },
    { to: "/followups", label: t("nav.followups_short"), icon: BellRing, badge: dueCount },
    { to: "/leads", label: t("nav.leads"), icon: Users },
    { to: "/calls", label: t("nav.calls_short"), icon: Phone },
  ];

  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 bg-sidebar print:hidden lg:block">
        {sidebar}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-2 border-b bg-card/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden lg:px-8">
          <Link to="/dashboard" className="flex items-center gap-2 lg:hidden">
            <img src="/icons/icon-192.png" alt="" className="h-7 w-7 rounded-md" />
            <span className="font-bold" style={{ fontFamily: "var(--font-display)" }}>
              {brand.name}
            </span>
          </Link>
          <button
            onClick={() => openPalette()}
            className="ml-auto flex h-9 items-center gap-2 rounded-lg border bg-background px-3 text-sm text-muted-foreground hover:text-foreground lg:ml-0 lg:w-72"
            aria-label={t("pal.search_short")}
          >
            <Search className="h-4 w-4" />
            <span className="hidden flex-1 text-left lg:inline">{t("pal.search_short")}</span>
            <kbd className="hidden rounded border px-1.5 text-[10px] lg:inline">⌘K</kbd>
          </button>
          <div className="flex items-center gap-1.5 lg:ml-auto">
            <button
              onClick={() => setQuickAdd(true)}
              className="hidden h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90 lg:inline-flex"
            >
              <Plus className="h-4 w-4" />
              {t("qa.title")}
            </button>
            <IconButton
              label={theme === "dark" ? t("theme.light") : t("theme.dark")}
              onClick={toggle}
            >
              {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </IconButton>
            <IconButton
              label={t("sc.title")}
              onClick={() => setHelp(true)}
              className="hidden lg:inline-flex"
            >
              <Keyboard className="h-4 w-4" />
            </IconButton>
            <LangToggle lang={lang} setLang={setLang} />
          </div>
        </header>

        <main className="flex-1 px-4 pb-safe pt-5 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5">
          {bottom.slice(0, 2).map((item) => (
            <BottomLink key={item.to} item={item} active={isActive(item.to)} />
          ))}
          <div className="flex items-center justify-center">
            <button
              onClick={() => setQuickAdd(true)}
              aria-label={t("qa.title")}
              className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background active:scale-95"
            >
              <Plus className="h-6 w-6" />
            </button>
          </div>
          {bottom.slice(2, 3).map((item) => (
            <BottomLink key={item.to} item={item} active={isActive(item.to)} />
          ))}
          <button
            onClick={() => setMoreOpen(true)}
            className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground"
          >
            <MoreHorizontal className="h-5 w-5" />
            {t("nav.more")}
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[85vh] overflow-y-auto rounded-t-2xl pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        >
          <SheetHeader>
            <SheetTitle>{t("nav.more")}</SheetTitle>
          </SheetHeader>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[
              ...work.slice(3),
              ...docs,
              ...admin,
              { to: "/profile", label: t("nav.profile"), icon: User },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-xs",
                    isActive(item.to) ? "border-primary/40 bg-accent text-primary" : "bg-card",
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                </Link>
              );
            })}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-xl border p-3">
            <div className="min-w-0">
              <div className="truncate text-sm font-medium">{displayName}</div>
              <div className="text-xs text-muted-foreground">{roleLabel}</div>
            </div>
            <button
              onClick={signOut}
              className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm"
            >
              <LogOut className="h-4 w-4" />
              {t("nav.signout")}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        mode={paletteMode}
        setMode={setPaletteMode}
        onQuickAdd={() => setQuickAdd(true)}
        onShortcuts={() => setHelp(true)}
      />
      <QuickAddLead open={quickAdd} onOpenChange={setQuickAdd} />
      <ShortcutsHelp open={help} onOpenChange={setHelp} />
    </div>
  );
}

function BottomLink({ item, active }: { item: NavItem; active: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      className={cn(
        "relative flex flex-col items-center gap-0.5 py-2 text-[11px]",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className="h-5 w-5" />
      {item.label}
      {!!item.badge && (
        <span className="absolute right-[22%] top-1 min-w-4 rounded-full bg-red-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
          {item.badge}
        </span>
      )}
    </Link>
  );
}

function IconButton({
  label,
  onClick,
  children,
  className,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 w-9 items-center justify-center rounded-lg border bg-background text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Avatar({ name, className }: { name?: string | null; className?: string }) {
  const initials = (name ?? "?")
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
  return (
    <span
      className={cn(
        "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#322ebd] text-xs font-semibold text-white",
        className,
      )}
    >
      {initials || "?"}
    </span>
  );
}

export function LangToggle({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  return (
    <div className="inline-flex h-9 items-center rounded-lg border bg-background p-0.5 text-xs">
      {(["sq", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => setLang(l)}
          className={cn(
            "h-full rounded-md px-2.5",
            lang === l
              ? "bg-muted font-semibold text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
