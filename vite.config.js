import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { randomBytes } from "node:crypto";
import { execSync } from "node:child_process";

/**
 * Every production build gets a unique id: <UTC timestamp>-<git commit>
 * (e.g. 20261214100000-a83d92f1), or <UTC timestamp>-<random> outside git.
 * It is compiled into the app as import.meta.env.VITE_APP_BUILD_ID and written
 * to dist/version.json, so open tabs can detect a new deployment
 * (src/app/update/appVersion.js). It stays the same for the whole life of a
 * build; it is never generated per request.
 * Set CMMS_BUILD_ID to use your own id (e.g. a CI build number).
 *
 * Cache headers for version.json, index.html and /assets are set on the
 * (nginx) web server: see deploy/nginx-frontend.conf.
 */
const gitCommit = () => {
  try {
    return execSync("git rev-parse --short=8 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return "";
  }
};

const buildVersionPlugin = (buildId, buildTime, commit) => ({
  name: "cmms-build-version",
  apply: "build",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      // builtAt kept for compatibility with existing tooling.
      source: JSON.stringify({ version: buildId, buildTime, builtAt: buildTime, commit: commit || null }),
    });
  },
});

/**
 * Dev-server API proxy (only when VITE_API_URL is relative, e.g. "/api").
 *
 * The browser then calls the API on the dev server's own origin, so there is
 * no cross-origin request and no CORS preflight (an OPTIONS round trip per API
 * call), and Vite forwards it to CMMS_API_PROXY_TARGET over keep-alive
 * connections. /uploads and /storage are forwarded too, because attachment and
 * certificate links are built from the page origin when the API URL is
 * relative (same layout as a same-origin production deployment).
 *
 * The target must be a server that handles requests concurrently (Laragon
 * Apache: http://cmms_backend.test). `php artisan serve` on Windows handles ONE
 * request at a time, which turns a page's parallel API calls into a queue.
 */
const devProxy = (env) => {
  if (!String(env.VITE_API_URL || "").startsWith("/")) return undefined;
  const target = env.CMMS_API_PROXY_TARGET || "http://cmms_backend.test";
  const apiPrefix = env.VITE_API_URL.replace(/\/+$/, "") || "/api";
  const route = () => ({ target, changeOrigin: true, xfwd: true });
  return { [apiPrefix]: route(), "/uploads": route(), "/storage": route() };
};

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), ""), ...process.env };
  const buildTime = new Date().toISOString();
  const commit = command === "build" ? gitCommit() : "";
  const buildId =
    command === "build"
      ? process.env.CMMS_BUILD_ID ||
        `${buildTime.replace(/[-:TZ.]/g, "").slice(0, 14)}-${commit || randomBytes(4).toString("hex")}`
      : "dev";
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(buildId)) {
    throw new Error(`Invalid CMMS_BUILD_ID "${buildId}": use 1-64 characters from [A-Za-z0-9._-]`);
  }

  return {
    plugins: [react(), tailwindcss(), buildVersionPlugin(buildId, buildTime, commit)],
    define: {
      "import.meta.env.VITE_APP_BUILD_ID": JSON.stringify(buildId),
    },
    server: {
      port: 5173,
      host: true,
      proxy: devProxy(env),
    },
  };
});
