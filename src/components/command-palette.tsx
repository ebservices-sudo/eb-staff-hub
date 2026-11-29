import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Command as CommandPrimitive } from "cmdk";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BellRing,
  CalendarDays,
  FileSignature,
  FileText,
  GitBranch,
  Keyboard,
  LayoutDashboard,
  Languages,
  Moon,
  Phone,
  PhoneCall,
  Plus,
  ScanSearch,
  Search,
  Sun,
  User,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { displayPhone, phoneKey } from "@/lib/phone";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export type PaletteMode = "search" | "call";

/** Strips characters that break PostgREST filter syntax. */
const clean = (q: string) => q.replace(/[,()%*\\]/g, " ").trim();

function norm(s?: string | null) {
  return (s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function CommandPalette({
  open,
  onOpenChange,
  mode,
  setMode,
  onQuickAdd,
  onShortcuts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  mode: PaletteMode;
  setMode: (m: PaletteMode) => void;
  onQuickAdd: () => void;
  onShortcuts: () => void;
}) {
  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(q), 180);
    return () => clearTimeout(id);
  }, [q]);

  // Leads are few enough to filter locally, which also lets phone search ignore spacing.
  const { data: leads = [] } = useQuery({
    queryKey: ["leads", "palette"],
    enabled: open,
    staleTime: 30_000,
    queryFn: async () =>
      (
        await supabase
          .from("leads")
          .select("id,name,phone,clinic,contact_person,industry,stage")
          .order("updated_at", { ascending: false })
      ).data ?? [],
  });

  const term = clean(debounced);
  const { data: remote } = useQuery({
    queryKey: ["palette", term],
    enabled: open && mode === "search" && term.length >= 2,
    queryFn: async () => {
      const like = `%${term}%`;
      const [calls, proposals, contracts] = await Promise.all([
        supabase
          .from("calls")
          .select("id,notes,occurred_at,lead_id,leads(name)")
          .ilike("notes", like)
          .order("occurred_at", { ascending: false })
          .limit(5),
        supabase
          .from("proposals")
          .select("id,client,title,created_at")
          .or(`client.ilike.${like},title.ilike.${like}`)
          .limit(5),
        supabase
          .from("contracts")
          .select("id,client,title,created_at")
          .or(`client.ilike.${like},title.ilike.${like}`)
          .limit(5),
      ]);
      return {
        calls: calls.data ?? [],
        proposals: proposals.data ?? [],
        contracts: contracts.data ?? [],
      };
    },
  });

  const leadHits = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return mode === "call" ? leads.slice(0, 8) : [];
    const digits = q.replace(/\D/g, "");
    return leads
      .filter(
        (l) =>
          [l.name, l.clinic, l.contact_person, l.industry].some((f) => norm(f).includes(n)) ||
          (digits.length >= 3 &&
            (phoneKey(l.phone).includes(digits.replace(/^0/, "")) ||
              (l.phone ?? "").replace(/\D/g, "").includes(digits))),
      )
      .slice(0, 8);
  }, [leads, q, mode]);

  const go = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  const openLead = (id: string) =>
    go(() =>
      navigate({
        to: "/leads/$id",
        params: { id },
        search: mode === "call" ? ({ call: 1 } as never) : undefined,
      }),
    );

  const navItems = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: LayoutDashboard, keys: "G D" },
    { to: "/followups", label: t("nav.followups"), icon: BellRing, keys: "G F" },
    { to: "/leads", label: t("nav.leads"), icon: Users, keys: "G L" },
    { to: "/calls", label: t("nav.calls"), icon: Phone, keys: "G C" },
    { to: "/calendar", label: t("nav.calendar"), icon: CalendarDays, keys: "G K" },
    { to: "/pipeline", label: t("nav.pipeline"), icon: GitBranch, keys: "G P" },
    { to: "/proposals", label: t("nav.proposals"), icon: FileText, keys: "G O" },
    { to: "/contracts", label: t("nav.contracts"), icon: FileSignature, keys: "" },
    { to: "/finder", label: t("nav.finder"), icon: ScanSearch, keys: "" },
  ];
  const showActions = mode === "search" && (!q.trim() || q.trim().length < 2);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">{t("pal.title")}</DialogTitle>
        <CommandPrimitive shouldFilter={false} className="flex flex-col" loop>
          <div className="flex items-center gap-2 border-b px-3 pr-10">
            {mode === "call" ? (
              <button
                onClick={() => setMode("search")}
                className="rounded p-1 text-muted-foreground hover:text-foreground"
                aria-label={t("common.back")}
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            ) : (
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            )}
            <CommandPrimitive.Input
              value={q}
              onValueChange={setQ}
              autoFocus
              placeholder={mode === "call" ? t("pal.pick_lead") : t("pal.placeholder")}
              className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
            />
          </div>

          <CommandPrimitive.List className="max-h-[60vh] overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted-foreground">
            <CommandPrimitive.Empty className="px-3 py-8 text-center text-sm text-muted-foreground">
              {q.trim().length < 2 ? t("pal.type_more") : t("pal.no_results")}
            </CommandPrimitive.Empty>

            {showActions && (
              <>
                <CommandPrimitive.Group heading={t("pal.actions")}>
                  <Item
                    icon={Plus}
                    label={t("qa.title")}
                    keys="N"
                    onSelect={() => go(onQuickAdd)}
                  />
                  <Item
                    icon={PhoneCall}
                    label={t("call.log")}
                    keys="C"
                    onSelect={() => {
                      setMode("call");
                      setQ("");
                    }}
                  />
                  <Item
                    icon={FileText}
                    label={t("pal.create_offer")}
                    onSelect={() => go(() => navigate({ to: "/cmimore" }))}
                  />
                </CommandPrimitive.Group>
                <CommandPrimitive.Group heading={t("pal.go_to")}>
                  {navItems.map((n) => (
                    <Item
                      key={n.to}
                      icon={n.icon}
                      label={n.label}
                      keys={n.keys}
                      onSelect={() => go(() => navigate({ to: n.to }))}
                    />
                  ))}
                  <Item
                    icon={User}
                    label={t("nav.profile")}
                    onSelect={() => go(() => navigate({ to: "/profile" }))}
                  />
                </CommandPrimitive.Group>
                <CommandPrimitive.Group heading={t("pal.settings")}>
                  <Item
                    icon={theme === "dark" ? Sun : Moon}
                    label={theme === "dark" ? t("theme.light") : t("theme.dark")}
                    onSelect={() => go(toggle)}
                  />
                  <Item
                    icon={Languages}
                    label={lang === "sq" ? "English" : "Shqip"}
                    onSelect={() => go(() => setLang(lang === "sq" ? "en" : "sq"))}
                  />
                  <Item
                    icon={Keyboard}
                    label={t("sc.title")}
                    keys="?"
                    onSelect={() => go(onShortcuts)}
                  />
                </CommandPrimitive.Group>
              </>
            )}

            {leadHits.length > 0 && (
              <CommandPrimitive.Group
                heading={mode === "call" ? t("pal.pick_lead") : t("nav.leads")}
              >
                {leadHits.map((l) => (
                  <Item
                    key={l.id}
                    icon={mode === "call" ? PhoneCall : Users}
                    label={l.name}
                    hint={[displayPhone(l.phone), l.industry].filter(Boolean).join(" · ")}
                    onSelect={() => openLead(l.id)}
                  />
                ))}
              </CommandPrimitive.Group>
            )}

            {mode === "search" && remote && remote.calls.length > 0 && (
              <CommandPrimitive.Group heading={t("nav.calls")}>
                {remote.calls.map((c) => (
                  <Item
                    key={c.id}
                    icon={Phone}
                    label={(c.leads as { name?: string } | null)?.name ?? "—"}
                    hint={`${fmtDate(c.occurred_at)} · ${(c.notes ?? "").slice(0, 60)}`}
                    onSelect={() =>
                      go(() => navigate({ to: "/leads/$id", params: { id: c.lead_id } }))
                    }
                  />
                ))}
              </CommandPrimitive.Group>
            )}
            {mode === "search" && remote && remote.proposals.length > 0 && (
              <CommandPrimitive.Group heading={t("nav.proposals")}>
                {remote.proposals.map((p) => (
                  <Item
                    key={p.id}
                    icon={FileText}
                    label={p.client}
                    hint={p.title}
                    onSelect={() =>
                      go(() => navigate({ to: "/proposals/$id", params: { id: p.id } }))
                    }
                  />
                ))}
              </CommandPrimitive.Group>
            )}
            {mode === "search" && remote && remote.contracts.length > 0 && (
              <CommandPrimitive.Group heading={t("nav.contracts")}>
                {remote.contracts.map((c) => (
                  <Item
                    key={c.id}
                    icon={FileSignature}
                    label={c.client}
                    hint={c.title}
                    onSelect={() =>
                      go(() => navigate({ to: "/contracts/$id", params: { id: c.id } }))
                    }
                  />
                ))}
              </CommandPrimitive.Group>
            )}
          </CommandPrimitive.List>
        </CommandPrimitive>
      </DialogContent>
    </Dialog>
  );
}

function Item({
  icon: Icon,
  label,
  hint,
  keys,
  onSelect,
}: {
  icon: typeof Users;
  label: string;
  hint?: string;
  keys?: string;
  onSelect: () => void;
}) {
  return (
    <CommandPrimitive.Item
      value={`${label} ${hint ?? ""}`}
      onSelect={onSelect}
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm",
        "data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground",
      )}
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="truncate">{label}</div>
        {hint && <div className="truncate text-xs text-muted-foreground">{hint}</div>}
      </div>
      {keys && (
        <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground sm:block">
          {keys}
        </kbd>
      )}
    </CommandPrimitive.Item>
  );
}
