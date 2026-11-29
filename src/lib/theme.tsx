import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Theme = "light" | "dark";
const KEY = "eb.theme";

/** Runs before paint (inlined in <head>) so dark mode never flashes light. */
export const THEME_BOOT_SCRIPT = `try{if(localStorage.getItem("${KEY}")==="dark")document.documentElement.classList.add("dark")}catch(e){}`;

const ThemeContext = createContext<{
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggle: () => void;
}>({
  theme: "light",
  setTheme: () => {},
  toggle: () => {},
});

const isTheme = (v: unknown): v is Theme => v === "light" || v === "dark";

/**
 * Light or dark, remembered per user:
 * - on this device (localStorage), so it applies instantly before the page paints;
 * - on the user's account (Supabase user metadata), so it follows them to every
 *   phone, laptop and the installed app after they sign in.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>("light");

  const apply = (t: Theme) => {
    setThemeState(t);
    document.documentElement.classList.toggle("dark", t === "dark");
    try {
      window.localStorage.setItem(KEY, t);
    } catch {
      /* storage blocked: the account copy still works */
    }
  };

  useEffect(() => {
    // 1) This device.
    try {
      const local = window.localStorage.getItem(KEY);
      if (isTheme(local)) apply(local);
    } catch {
      /* ignore */
    }
    // 2) The signed-in account (wins, so a choice made on another device carries over).
    const fromSession = (meta?: Record<string, unknown> | null) => {
      const t = meta?.theme;
      if (isTheme(t)) apply(t);
    };
    supabase.auth.getSession().then(({ data }) => fromSession(data.session?.user.user_metadata));
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION")
        fromSession(session?.user.user_metadata);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const setTheme = (t: Theme) => {
    apply(t);
    // Save on the account when signed in; ignore failures (the device copy is enough).
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) supabase.auth.updateUser({ data: { theme: t } }).catch(() => {});
    });
  };

  return (
    <ThemeContext.Provider
      value={{ theme, setTheme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
