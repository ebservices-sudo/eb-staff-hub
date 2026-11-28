import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";

function isTyping(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

const GOTO: Record<string, string> = {
  d: "/dashboard",
  f: "/followups",
  l: "/leads",
  c: "/calls",
  k: "/calendar",
  p: "/pipeline",
  o: "/proposals",
};

/** Global keyboard shortcuts. "G" then a letter jumps to a page. */
export function useShortcuts(actions: {
  palette: () => void;
  quickAdd: () => void;
  logCall: () => void;
  help: () => void;
}) {
  const navigate = useNavigate();
  const gPressed = useRef<number>(0);
  const ref = useRef(actions);
  ref.current = actions;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current.palette();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e)) return;
      if (document.querySelector("[role=dialog]")) return;

      const key = e.key.toLowerCase();
      if (Date.now() - gPressed.current < 1200 && GOTO[key]) {
        e.preventDefault();
        gPressed.current = 0;
        navigate({ to: GOTO[key] });
        return;
      }
      if (key === "g") {
        gPressed.current = Date.now();
        return;
      }
      if (key === "/") {
        e.preventDefault();
        ref.current.palette();
      } else if (key === "n") {
        e.preventDefault();
        ref.current.quickAdd();
      } else if (key === "c") {
        e.preventDefault();
        ref.current.logCall();
      } else if (e.key === "?") {
        e.preventDefault();
        ref.current.help();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}

export function ShortcutsHelp({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useT();
  const rows: [string, string][] = [
    ["Ctrl/⌘ K", t("sc.palette")],
    ["/", t("sc.search")],
    ["N", t("qa.title")],
    ["C", t("call.log")],
    ["G → D", t("nav.dashboard")],
    ["G → F", t("nav.followups")],
    ["G → L", t("nav.leads")],
    ["G → C", t("nav.calls")],
    ["G → K", t("nav.calendar")],
    ["G → P", t("nav.pipeline")],
    ["G → O", t("nav.proposals")],
    ["?", t("sc.title")],
  ];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("sc.title")}</DialogTitle>
        </DialogHeader>
        <div className="divide-y rounded-lg border">
          {rows.map(([k, label]) => (
            <div key={k + label} className="flex items-center justify-between px-3 py-2 text-sm">
              <span>{label}</span>
              <kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-xs">{k}</kbd>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
