import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/tmp-reset-pw/$key")({
  server: {
    handlers: {
      POST: async ({ params }) => {
        if (params.key !== "eb-reset-9f27c1") {
          return new Response("nope", { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: users, error: listErr } = await supabaseAdmin.auth.admin.listUsers();
        if (listErr) return new Response(listErr.message, { status: 500 });
        const user = users.users.find((u) => u.email === "lajqi.sh.euron@gmail.com");
        if (!user) return new Response("user not found", { status: 404 });
        const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, {
          password: "euroni123",
        });
        if (error) return new Response(error.message, { status: 500 });
        return new Response("ok");
      },
    },
  },
});
