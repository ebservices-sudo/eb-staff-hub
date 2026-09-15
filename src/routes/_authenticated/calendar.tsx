import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { TaskDialog } from "@/components/task-dialog";
import { type Task } from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/calendar")({
  head: () => ({
    meta: [
      { title: "Calendar — EB Services CRM" },
      { name: "description", content: "Monthly view of meetings, follow-ups and tasks across the sales team." },
    ],
  }),
  component: CalendarPage,
});

type TaskRow = Task & { leads: { id: string; name: string } | null };

const kindColor: Record<string, string> = {
  meeting: "bg-violet-500/20 text-violet-400 border-violet-500/30",
  followup: "bg-primary/20 text-primary border-primary/30",
  task: "bg-muted text-foreground border-border",
};

function CalendarPage() {
  const { t, lang } = useT();
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<TaskRow | null>(null);

  const start = new Date(cursor);
  const end = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);

  const { data: tasks = [] } = useQuery({
    queryKey: ["calendar", cursor.toISOString()],
    queryFn: async () =>
      ((await supabase
        .from("tasks")
        .select("*, leads(id,name)")
        .gte("due_at", start.toISOString())
        .lt("due_at", end.toISOString())
        .order("due_at")).data ?? []) as TaskRow[],
  });

  const byDay = useMemo(() => {
    const m = new Map<number, TaskRow[]>();
    tasks.forEach((task) => {
      if (!task.due_at) return;
      const d = new Date(task.due_at).getDate();
      m.set(d, [...(m.get(d) ?? []), task]);
    });
    return m;
  }, [tasks]);

  const firstWeekday = (new Date(cursor).getDay() + 6) % 7; // Monday-first
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  const today = new Date();
  const isThisMonth = today.getMonth() === cursor.getMonth() && today.getFullYear() === cursor.getFullYear();

  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, i + 1).toLocaleDateString(lang === "sq" ? "sq-AL" : "en-US", { weekday: "short" })
  );

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-semibold">{t("cal.title")}</h1>
        <div className="flex items-center gap-2">
          <button className="p-2 rounded-xl hover:bg-muted/60"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="text-sm w-40 text-center">
            {cursor.toLocaleDateString(lang === "sq" ? "sq-AL" : "en-US", { month: "long", year: "numeric" })}
          </div>
          <button className="p-2 rounded-xl hover:bg-muted/60"
            onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>
            <ChevronRight className="h-4 w-4" />
          </button>
          <Button className="ml-2" onClick={() => { setEditing(null); setOpen(true); }}>
            <Plus className="h-4 w-4 mr-1" /> {t("task.new")}
          </Button>
        </div>
      </div>
      <TaskDialog task={editing} open={open} onOpenChange={setOpen} defaultKind="meeting" />

      <div className="glass-card p-4">
        <div className="grid grid-cols-7 gap-2 text-xs uppercase text-muted-foreground mb-2">
          {weekdays.map((w) => <div key={w} className="px-2">{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-2">
          {cells.map((day, i) => (
            <div key={i}
              className={`min-h-[110px] rounded-lg border p-2 ${
                day && isThisMonth && day === today.getDate()
                  ? "border-primary/40 bg-primary/10"
                  : "border-border bg-muted/60"
              }`}>
              {day && <div className="text-xs text-muted-foreground mb-1">{day}</div>}
              <div className="space-y-1">
                {(byDay.get(day ?? -1) ?? []).map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    title={t("task.edit")}
                    onClick={() => { setEditing(task); setOpen(true); }}
                    className={`block w-full text-left text-[11px] px-2 py-1 rounded-lg border truncate hover:brightness-125 ${kindColor[task.kind]} ${task.status === "done" ? "opacity-50 line-through" : ""}`}
                  >
                    {new Date(task.due_at!).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} {task.title}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
