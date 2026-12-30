// Build setup: TanStack Start (React) with SSR, built by nitro for Cloudflare Workers.
// Plain Vite plugins, no hosting-platform wrapper.
import { defineConfig, loadEnv, type PluginOption, type UserConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import viteReact from "@vitejs/plugin-react";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";

export default defineConfig(async ({ command, mode }): Promise<UserConfig> => {
  const plugins: PluginOption[] = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      // Server-only files must never end up in the browser bundle.
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      // Our SSR error wrapper (src/server.ts) is the server entry.
      server: { entry: "server" },
    }),
  ];

  if (command === "build") {
    // Cloudflare Workers by default; NITRO_PRESET can pick another target.
    const { nitro } = await import("nitro/vite");
    plugins.push(
      nitro({
        defaultPreset: "cloudflare-module",
        // Cron handler for the weekday 10:00 call reminder email (crons are in wrangler.jsonc).
        plugins: ["./src/server/plugins/call-reminder.ts"],
        routeRules: {
          "/**": {
            headers: {
              "content-security-policy": "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
              "x-frame-options": "DENY",
              "x-content-type-options": "nosniff",
              "referrer-policy": "strict-origin-when-cross-origin",
              "strict-transport-security": "max-age=31536000",
            },
          },
        },
      }),
    );
  }
  plugins.push(viteReact());

  // VITE_* values from .env, available in both the browser and the server bundle.
  const define: Record<string, string> = {};
  for (const [key, value] of Object.entries(loadEnv(mode, process.cwd(), "VITE_")))
    define[`import.meta.env.${key}`] = JSON.stringify(value);

  return {
    define,
    plugins,
    css: { transformer: "lightningcss" as const },
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    optimizeDeps: {
      include: ["react", "react-dom", "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime"],
    },
    server: { host: "::", port: 3000 },
  };
});
