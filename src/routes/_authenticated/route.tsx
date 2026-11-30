import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { sessionShouldEnd } from "@/lib/session";
import { checkPinGate } from "@/lib/pin/gate";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    if (sessionShouldEnd()) {
      await supabase.auth.signOut();
      throw redirect({ to: "/auth" });
    }
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    // Secret PIN step. The database refuses all data to sessions that haven't passed it; this
    // only sends the user to the right screen.
    const gate = await checkPinGate().catch(() => ({ state: "error" as const }));
    if (gate.state === "signed_out") {
      await supabase.auth.signOut();
      throw redirect({ to: "/auth" });
    }
    if (gate.state !== "ok") throw redirect({ to: "/pin" });
    return { user: data.user };
  },
  component: LayoutComponent,
});

function LayoutComponent() {
  const { user } = Route.useRouteContext();
  return (
    <AppShell email={user.email ?? ""}>
      <Outlet />
    </AppShell>
  );
}
