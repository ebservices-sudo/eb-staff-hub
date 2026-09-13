import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Current user id and whether they are the owner (admin role). */
export function useRole() {
  const { data } = useQuery({
    queryKey: ["my-role"],
    staleTime: Infinity,
    queryFn: async () => {
      const { data: session } = await supabase.auth.getSession();
      const uid = session.session?.user.id ?? null;
      if (!uid) return { uid, isOwner: false };
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", uid);
      return { uid, isOwner: (roles ?? []).some((r) => r.role === "admin") };
    },
  });
  return data ?? { uid: null, isOwner: false };
}
