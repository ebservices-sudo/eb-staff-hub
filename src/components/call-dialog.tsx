import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CALL_DIRECTIONS, CALL_RESULTS, currentUserId, logActivity,
  type CallDirection, type CallResult,
} from "@/lib/crm";

export function CallDialog({
  leadId, leadName, open, onOpenChange,
}: { leadId: string; leadName: string; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [direction, setDirection] = useState<CallDirection>("outgoing");
  const [result, setResult] = useState<CallResult>("connected");
  const [duration, setDuration] = useState("5");
  const [notes, setNotes] = useState("");
  const [followUp, setFollowUp] = useState("");

  const save = useMutation({
    mutationFn: async () => {
      const uid = await currentUserId();
      const nextAt = followUp ? new Date(followUp).toISOString() : null;
      const { error } = await supabase.from("calls").insert({
        lead_id: leadId,
        direction,
        result,
        duration_minutes: Number(duration) || 0,
        notes: notes || null,
        next_follow_up_at: nextAt,
        created_by: uid,
      });
      if (error) throw error;

      await supabase.from("leads").update({ last_contacted_at: new Date().toISOString(), ...(nextAt ? { next_action_at: nextAt, next_action: t("tkind.followup") } : {}) }).eq("id", leadId);

      await logActivity({
        leadId, kind: "call", action: direction,
        description: `${t(`call.${direction}`)} — ${t(`cres.${result}`)} (${duration}m)${notes ? `: ${notes}` : ""}`,
      });

      if (nextAt) {
        await supabase.from("tasks").insert({
          lead_id: leadId,
          title: `${t("tkind.followup")}: ${leadName}`,
          kind: "followup",
          due_at: nextAt,
          assigned_to: uid,
          created_by: uid,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(t("toast.saved"));
      setNotes(""); setFollowUp("");
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg glass-card border-white/10">
        <DialogHeader><DialogTitle>{t("call.log")}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("call.direction")}</Label>
              <Select value={direction} onValueChange={(v) => setDirection(v as CallDirection)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CALL_DIRECTIONS.map((d) => <SelectItem key={d} value={d}>{t(`call.${d}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("call.result")}</Label>
              <Select value={result} onValueChange={(v) => setResult(v as CallResult)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CALL_RESULTS.map((r) => <SelectItem key={r} value={r}>{t(`cres.${r}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("call.duration")}</Label>
              <Input type="number" min="0" value={duration} onChange={(e) => setDuration(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("call.next_follow_up")}</Label>
              <Input type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("call.notes")}</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={save.isPending} className="brand-gradient text-white border-0">{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
