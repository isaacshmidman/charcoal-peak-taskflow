import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { designPreloadPlugin, earlierDesignPlugin, earlierPackages, splitBundle } from "./vite.earlier.js";
import { createViteConfig } from "./vite.shared.js";

function createEmbeddedBackendPlugin({ appId }) {
  return {
    name: "taskflow-embedded-backend",
    apply: "serve",
    async configureServer(server) {
      const { backendConfig } = await import("./backend/config.js");
      const { closeDatabase, getDatabase } = await import("./backend/db.js");
      const { createRequestHandler } = await import("./backend/server.js");
      const { startSyncLoop } = await import("./backend/sync.js");
      const { startNotificationLoop } = await import("./backend/notifications.js");
      const configuredPort = Number(server.config.server.port || 5173);
      const embeddedConfig = {
        ...backendConfig,
        appId: appId || backendConfig.appId,
        host: "127.0.0.1",
        port: configuredPort,
        publicAppUrl: `http://127.0.0.1:${configuredPort}`,
      };
      const db = getDatabase(embeddedConfig);
      const handler = createRequestHandler(embeddedConfig, db);
      const syncHandle = startSyncLoop(db, embeddedConfig);
      const notificationHandle = startNotificationLoop(db, embeddedConfig);

      server.httpServer?.once("close", () => {
        syncHandle.stop();
        notificationHandle.stop();
        closeDatabase();
      });

      server.middlewares.use(async (request, response, next) => {
        // /.well-known/oauth-*: discovery for AI apps signing in (backend/ai/oauth.js).
        if (!request.url?.startsWith("/api") && !request.url?.startsWith("/.well-known/oauth-")) {
          next();
          return;
        }

        try {
          // It answers everything it is given, an address it doesn't know
          // included. A long answer is still being compressed when this
          // returns, so not having ended yet doesn't mean there isn't one.
          await handler(request, response);
        } catch (error) {
          next(error);
        }
      });
    },
  };
}

/**
 * Writes `asset-list.json` next to the built page: every script, style
 * and font the build produced. The service worker (public/sw.js) reads it
 * and keeps a copy of each, so the whole app is on the device after one
 * visit — including the parts that only load when they're first used,
 * like the text editor in the task form. Without it those parts were
 * kept only once someone had happened to open them while online.
 *
 * `asset-list-earlier.json` is the files only the earlier design uses
 * (vite.earlier.js), which are kept on the devices that have chosen it.
 */
function assetListPlugin() {
  return {
    name: "taskflow-asset-list",
    // Last, once Vite has settled which files there are.
    enforce: "post",
    apply: "build",
    generateBundle(_options, bundle) {
      const { present, earlier } = splitBundle(bundle);
      const list = (files) => JSON.stringify(files.filter((file) => /^assets\/.+\.(?:js|css|woff2?)$/.test(file)).map((file) => `/${file}`));
      this.emitFile({ type: "asset", fileName: "asset-list.json", source: list(present) });
      this.emitFile({ type: "asset", fileName: "asset-list-earlier.json", source: list(earlier) });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const useEmbeddedApi = mode !== "e2e" && env.TASKFLOW_USE_EMBEDDED_BACKEND !== "0";

  const shared = createViteConfig({ apiBaseUrl: env.VITE_API_BASE_URL || "", useEmbeddedApi });

  return {
    ...shared,
    // The e2e server serves the code as it was when the run started. It
    // watches nothing and pushes nothing to the page: a file saved during
    // a run (a backend file restarts this server, since the plugin above
    // pulls the backend in; a source file hot-updates) used to reload
    // every page a test had open, in the middle of the test.
    server: mode === "e2e" ? { ...shared.server, watch: null, hmr: false } : shared.server,
    optimizeDeps: { force: true, include: earlierPackages() },
    // When this build was made, so an error report (src/lib/report-error.js)
    // says which build it came from.
    define: {
      ...(shared.define || {}),
      "import.meta.env.VITE_BUILD_ID": JSON.stringify(mode === "production" ? new Date().toISOString().slice(0, 16) : mode),
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ["react", "react-dom", "react-router-dom"],
            "react-query": ["@tanstack/react-query"],
            radix: [
              "@radix-ui/react-alert-dialog",
              "@radix-ui/react-dialog",
              "@radix-ui/react-dropdown-menu",
              "@radix-ui/react-label",
              "@radix-ui/react-popover",
              "@radix-ui/react-select",
              "@radix-ui/react-slot",
            ],
            motion: ["framer-motion"],
            dnd: ["@dnd-kit/core"],
            "date-picker": ["react-day-picker", "date-fns"],
            icons: ["lucide-react"],
            // URL detection for editor links. Only the lazy editor imports
            // it, so it loads with the editor — split out just to keep that
            // chunk under the 500 kB warning.
            linkify: ["linkifyjs"],
          },
        },
      },
    },
    plugins: [
      earlierDesignPlugin(),
      react(),
      designPreloadPlugin(),
      assetListPlugin(),
      ...(useEmbeddedApi ? [createEmbeddedBackendPlugin({ appId: env.VITE_APP_ID })] : []),
    ],
  };
});
