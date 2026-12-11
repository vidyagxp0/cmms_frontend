// Static server for a production build that applies the cache policy we
// recommend for production (see CMMS_PRODUCTION_OPTIMIZATION_REPORT.md):
//
//   index.html / SPA routes   Cache-Control: no-cache   (+ ETag, 304 support)
//   /assets/* (hashed)        Cache-Control: public, max-age=31536000, immutable
//   /version.json             Cache-Control: no-store
//   other public files        Cache-Control: public, max-age=3600, must-revalidate
//   missing /assets/* files   real 404 (never the SPA fallback)
//
// Usage: node scripts/perf/serve.mjs <distDir> [port]
// Only for local measurement and deployment rehearsal; not a production server.
import http from "http";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import crypto from "crypto";

const root = path.resolve(process.argv[2] || "dist");
const port = Number(process.argv[3] || 4173);

const TYPES = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml",
    ".ico": "image/x-icon", ".woff2": "font/woff2",
};

const cacheControlFor = (urlPath) => {
    if (urlPath === "/version.json") return "no-store";
    if (urlPath.startsWith("/assets/")) return "public, max-age=31536000, immutable";
    if (urlPath.endsWith(".html")) return "no-cache";
    return "public, max-age=3600, must-revalidate";
};

const send = (req, res, filePath, urlPath) => {
    const body = fs.readFileSync(filePath);
    const etag = `"${crypto.createHash("sha1").update(body).digest("base64").slice(0, 27)}"`;
    const ext = path.extname(filePath);
    const headers = {
        "Content-Type": TYPES[ext] || "application/octet-stream",
        "Cache-Control": cacheControlFor(urlPath),
        ETag: etag,
        Vary: "Accept-Encoding",
    };
    if (req.headers["if-none-match"] === etag) {
        res.writeHead(304, headers);
        return res.end();
    }
    const compressible = /\.(html|js|css|json|svg)$/.test(filePath);
    if (compressible && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
        headers["Content-Encoding"] = "gzip";
        res.writeHead(200, headers);
        return res.end(req.method === "HEAD" ? undefined : zlib.gzipSync(body));
    }
    res.writeHead(200, headers);
    res.end(req.method === "HEAD" ? undefined : body);
};

http.createServer((req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const filePath = path.join(root, urlPath);
    if (!filePath.startsWith(root)) { res.writeHead(403); return res.end(); }

    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        return send(req, res, filePath, urlPath);
    }
    // Missing static files must 404 so a stale chunk reference fails fast and
    // is recognised as a deployment change, instead of receiving HTML.
    if (urlPath.startsWith("/assets/") || path.extname(urlPath)) {
        res.writeHead(404, { "Content-Type": "text/plain", "Cache-Control": "no-store" });
        return res.end("Not found");
    }
    // SPA route fallback.
    return send(req, res, path.join(root, "index.html"), "/index.html");
}).listen(port, () => console.log(`serving ${root} on http://localhost:${port}`));
