import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { supabase } from "@/integrations/supabase/client";
import { forgetVerifiedSession } from "@/lib/pin/gate";

/**
 * Cached data belongs to the person who loaded it. When someone signs out, or a different account
 * signs in on the same device, drop everything so nothing from the previous account (name, role,
 * profile, lists) is shown to the next one.
 */
function clearCacheOnAccountChange(queryClient: QueryClient) {
  if (typeof window === "undefined") return;
  let currentUser: string | null | undefined;
  supabase.auth.onAuthStateChange((event, session) => {
    const next = session?.user.id ?? null;
    const changed = currentUser !== undefined && next !== currentUser;
    if (event === "SIGNED_OUT" || changed) {
      queryClient.clear();
      forgetVerifiedSession();
    }
    currentUser = next;
  });
}

export const getRouter = () => {
  const queryClient = new QueryClient();
  clearCacheOnAccountChange(queryClient);

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
  });

  return router;
};
