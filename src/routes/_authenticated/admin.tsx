import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getAdmins, addAdmin } from "@/lib/admin.functions";
import { useT } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "Admins — EB Services CRM" }] }),
  component: AdminPage,
});

function AdminPage() {
  const { t } = useT();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const { data: admins = [], isLoading } = useQuery({ queryKey: ["admins"], queryFn: () => getAdmins() });
  const invite = useMutation({
    mutationFn: () => addAdmin({ data: { email } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admins"] });
      setEmail("");
      setOpen(false);
      toast.success(t("admin.invited"));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("toast.error")),
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{t("admin.title")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("admin.subtitle")}</p>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="brand-gradient border-0 text-white"><UserPlus className="mr-1 h-4 w-4" /> {t("admin.add")}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle>{t("admin.add")}</DialogTitle></DialogHeader>
            <form className="space-y-5" onSubmit={(event) => { event.preventDefault(); invite.mutate(); }}>
              <div>
                <Label htmlFor="admin-email">{t("admin.email")}</Label>
                <Input id="admin-email" className="mt-2" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required placeholder="name@company.com" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{t("admin.invite_hint")}</p>
              <Button className="w-full brand-gradient border-0 text-white" disabled={invite.isPending}>{t("admin.send_invite")}</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="glass-card overflow-hidden">
        {isLoading ? <div className="p-8 text-sm text-muted-foreground">{t("common.loading")}</div> : admins.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">{t("admin.empty")}</div>
        ) : (
          <div className="divide-y divide-white/5">
            {admins.map((admin) => (
              <div key={admin.id} className="flex items-center gap-4 p-5">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl brand-gradient text-white"><ShieldCheck className="h-5 w-5" /></div>
                <div className="min-w-0 flex-1"><div className="font-semibold">{admin.full_name || admin.email}</div><div className="truncate text-sm text-muted-foreground">{admin.email}</div></div>
                <span className="rounded-full border border-primary/30 bg-primary/20 px-3 py-1 text-xs text-primary">{t("admin.role")}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
