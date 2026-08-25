import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const emailSchema = z.object({ email: z.string().trim().email() });

async function requireAdmin(userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: isAdmin, error } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || !isAdmin) throw new Error("Only administrators can manage administrators.");
  return supabaseAdmin;
}

export const getAdmins = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const { data: roles, error } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
    if (error) throw error;
    const ids = (roles ?? []).map((role) => role.user_id);
    if (!ids.length) return [];
    const { data: profiles, error: profilesError } = await supabaseAdmin
      .from("profiles")
      .select("id, email, full_name, created_at")
      .in("id", ids)
      .order("full_name");
    if (profilesError) throw profilesError;
    return profiles ?? [];
  });

export const addAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => emailSchema.parse(data))
  .handler(async ({ data, context }) => {
    const supabaseAdmin = await requireAdmin(context.userId);
    const email = data.email.toLowerCase();
    const { data: userPage, error: usersError } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    if (usersError) throw usersError;
    let userId = userPage.users.find((user) => user.email?.toLowerCase() === email)?.id;

    if (!userId) {
      const { data: invitation, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email);
      if (inviteError || !invitation.user) throw inviteError;
      userId = invitation.user.id;
    }

    const { error: roleError } = await supabaseAdmin
      .from("user_roles")
      .upsert({ user_id: userId, role: "admin" }, { onConflict: "user_id,role" });
    if (roleError) throw roleError;
    return { email };
  });
