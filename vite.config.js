import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { randomBytes } from "node:crypto";

/**
 * Every production build gets a unique id. It is compiled into the app as
 * import.meta.env.VITE_APP_BUILD_ID and written to dist/version.json, so open
 * tabs can detect a new deployment (src/app/update/appVersion.js).
 * Set CMMS_BUILD_ID to use your own id (e.g. a CI build number or git sha).
 *
 * Serve version.json with `Cache-Control: no-store` (see
 * CMMS_PRODUCTION_OPTIMIZATION_REPORT.md, "Production caching").
 */
const buildVersionPlugin = (buildId) => ({
  name: "cmms-build-version",
  apply: "build",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: JSON.stringify({ version: buildId, builtAt: new Date().toISOString() }),
    });
  },
});

export default defineConfig(({ command }) => {
  const buildId =
    command === "build"
      ? process.env.CMMS_BUILD_ID ||
        `${new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14)}-${randomBytes(3).toString("hex")}`
      : "dev";

  return {
    plugins: [react(), tailwindcss(), buildVersionPlugin(buildId)],
    define: {
      "import.meta.env.VITE_APP_BUILD_ID": JSON.stringify(buildId),
    },
    server: {
      port: 5173,
      host: true,
    },
  };
});
