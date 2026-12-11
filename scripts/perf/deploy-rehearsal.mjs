// Deployment rehearsal: proves that an open tab moves to a new deployment
// safely, and that a stale tab recovers when the old chunks are gone.
//
//   node scripts/perf/deploy-rehearsal.mjs <buildA dir> <buildB dir> [port]
//
// It serves a "live" copy of build A with the production cache headers
// (scripts/perf/serve.mjs), logs in through the real login form (API mocked
// by Chrome DevTools Protocol), then swaps the live files to build B:
//   Scenario 1  (atomic deploy, old assets kept): clean tab, in-app
//               navigation -> the tab reloads onto build B by itself.
//   Scenario 2  (old assets deleted): stale tab opens a screen whose chunk no
//               longer exists -> no white screen; it recovers onto build B.
// Exit code 0 when every expectation holds.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const [dirA, dirB, portArg] = process.argv.slice(2);
if (!dirA || !dirB) { console.error("usage: deploy-rehearsal.mjs <buildA> <buildB> [port]"); process.exit(2); }
const PORT = Number(portArg || 4190);
const BASE = `http://localhost:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const chromePath = process.env.CHROME_PATH || [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
].find((p) => fs.existsSync(p));

const versionOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "version.json"), "utf8")).version;
const VA = versionOf(dirA); const VB = versionOf(dirB);
if (VA === VB) { console.error("builds A and B have the same version id"); process.exit(2); }

const live = fs.mkdtempSync(path.join(os.tmpdir(), "cmms-live-"));
const copyDir = (src, dst) => fs.cpSync(src, dst, { recursive: true });
const deploy = (src, { keepOld }) => {
    if (!keepOld) { fs.rmSync(path.join(live, "assets"), { recursive: true, force: true }); }
    // Atomic order: assets first, index.html and version.json last.
    copyDir(path.join(src, "assets"), path.join(live, "assets"));
    for (const f of fs.readdirSync(src)) {
        if (f === "assets" || f === "index.html" || f === "version.json") continue;
        fs.cpSync(path.join(src, f), path.join(live, f), { recursive: true });
    }
    fs.copyFileSync(path.join(src, "index.html"), path.join(live, "index.html"));
    fs.copyFileSync(path.join(src, "version.json"), path.join(live, "version.json"));
};
deploy(dirA, { keepOld: false });
const server = spawn(process.execPath, [path.join(here, "serve.mjs"), live, String(PORT)], { stdio: "ignore" });

const CORS = [
    { name: "Access-Control-Allow-Origin", value: "*" },
    { name: "Access-Control-Allow-Headers", value: "*" },
    { name: "Access-Control-Allow-Methods", value: "GET,POST,PUT,PATCH,DELETE,OPTIONS" },
    { name: "Content-Type", value: "application/json" },
];
const LOGIN_USER = { id: 1, name: "Audit User", username: "audit", email: "audit@example.test", role_type: "User", roles: ["Initiator"], permissions: [] };
const mockBody = (url) => {
    if (url.includes("/login")) return { data: { token: "rehearsal-token", user: LOGIN_USER } };
    if (url.includes("/profile")) return { data: { ...LOGIN_USER } };
    return { data: { data: [], total: 0, current_page: 1, last_page: 1, per_page: 10 }, message: "ok" };
};

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`); };

async function main() {
    for (let i = 0; i < 50; i++) { try { await fetch(`${BASE}/version.json`); break; } catch { await sleep(100); } }
    const port = 9900 + Math.floor(Math.random() * 90);
    const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "cmms-reh-"));
    const chrome = spawn(chromePath, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`, "--no-first-run", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
    let targets;
    for (let i = 0; i < 60 && !targets; i++) { try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); } }
    const ws = new WebSocket(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let seq = 0; const pending = new Map(); const listeners = new Set();
    ws.addEventListener("message", (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } else listeners.forEach((l) => l(m)); });
    const send = (method, params = {}) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;
    const waitFor = async (expr, ms = 30000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await evaluate(expr)) return true; } catch { /* navigating */ } await sleep(150); } return false; };

    let loads = 0; const failed404 = [];
    listeners.add(async (m) => {
        if (m.method === "Page.loadEventFired") loads++;
        if (m.method === "Network.responseReceived" && m.params.response.status === 404) failed404.push(m.params.response.url.replace(BASE, ""));
        if (m.method === "Fetch.requestPaused") {
            const { requestId, request } = m.params;
            if (request.method === "OPTIONS") send("Fetch.fulfillRequest", { requestId, responseCode: 204, responseHeaders: CORS });
            else send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: CORS, body: Buffer.from(JSON.stringify(mockBody(request.url))).toString("base64") });
        }
    });
    await send("Page.enable"); await send("Network.enable"); await send("Runtime.enable");
    await send("Fetch.enable", { patterns: ["*cmms-shilpa-api*", "*cmms-api*", "*127.0.0.1:8000*"].map((urlPattern) => ({ urlPattern })) });

    // The running build is identified by the entry script the document loaded.
    const runningEntry = () => evaluate(`[...document.scripts].map(s => s.src).find(s => /\\/assets\\/index-/.test(s)) || ""`);
    const entryOf = (dir) => (fs.readFileSync(path.join(dir, "index.html"), "utf8").match(/\/assets\/index-[^"]+\.js/) || [""])[0];
    const where = async () => `path ${await evaluate("location.pathname")} entry ${(await runningEntry()).replace(BASE, "")} text ${JSON.stringify(((await evaluate("document.body.innerText")) || "").slice(0, 120))}`;
    const pushNav = (to) => evaluate(`(() => { history.pushState({}, '', '${to}'); dispatchEvent(new PopStateEvent('popstate')); return true; })()`);

    // ---- Log in on build A ----
    await send("Page.navigate", { url: `${BASE}/login` });
    await waitFor("!!document.querySelector('input[name=password]')");
    await evaluate(`(() => { const set = (n, v) => { const el = document.querySelector('input[name=' + n + ']'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set('username','rehearsal'); set('password','x'); document.querySelector('button[type=submit]').click(); return true; })()`);
    const onDash = await waitFor("location.pathname === '/user/engineering-dashboard' && !!document.querySelector('header')", 30000);
    check("login lands on the dashboard (build A)", onDash && (await runningEntry()).endsWith(entryOf(dirA)), await where());

    // ---- Scenario 1: deploy B atomically (old assets kept), clean tab ----
    deploy(dirB, { keepOld: true });
    await sleep(61000); // version checks are throttled to one per 60 s
    const loadsBefore = loads;
    await pushNav("/user/preventive-planner-dashboard");
    const reloadEnd = Date.now() + 20000;
    while (Date.now() < reloadEnd && loads === loadsBefore) await sleep(200);
    const reloaded = loads > loadsBefore;
    await waitFor("!!document.querySelector('header')", 20000);
    const entry1 = await runningEntry();
    check("clean tab reloads onto build B after in-app navigation", reloaded && entry1.endsWith(entryOf(dirB)), `entry ${entry1.replace(BASE, "")}`);
    check("the user stays on the screen they navigated to", (await evaluate("location.pathname")) === "/user/preventive-planner-dashboard", await where());
    check("session survives the update reload", (await evaluate("sessionStorage.getItem('user_token')")) === "rehearsal-token");

    // ---- Scenario 2: stale tab, old assets removed ----
    deploy(dirA, { keepOld: false }); // put A back as "live" so the tab runs A
    await send("Page.navigate", { url: `${BASE}/user/engineering-dashboard` });
    await waitFor("!!document.querySelector('header')", 20000);
    const staleEntry = await runningEntry();
    check("stale tab running build A", staleEntry.endsWith(entryOf(dirA)));
    await evaluate("sessionStorage.removeItem('app_update_reload'); true");
    deploy(dirB, { keepOld: false }); // non-atomic deploy: A's chunks are gone
    failed404.length = 0;
    const loadsBefore2 = loads;
    await pushNav("/user/user-setting"); // chunk not prefetched by the dashboard
    const end = Date.now() + 30000; while (Date.now() < end && loads === loadsBefore2) await sleep(200);
    await waitFor("!!document.querySelector('header')", 20000);
    const entry2 = await runningEntry();
    const body = (await evaluate("document.body.innerText")) || "";
    check("a missing chunk was actually requested (404)", failed404.some((u) => u.startsWith("/assets/")), failed404.slice(0, 2).join(", "));
    check("stale tab recovers onto build B (no white screen)", entry2.endsWith(entryOf(dirB)) && body.trim().length > 0, `entry ${entry2.replace(BASE, "")}`);
    check("recovered on the requested screen", (await evaluate("location.pathname")) === "/user/user-setting", await where());
    check("no unhandled error screen", !/Something went wrong/i.test(body));

    // ---- Scenario 3: a deployment arrives while a form has unsaved data ----
    await pushNav("/user/create-equipment");
    const formReady = await waitFor("!!document.querySelector('input[placeholder=\"Enter instrument name\"]')", 20000);
    await evaluate(`(() => { const el = document.querySelector('input[placeholder="Enter instrument name"]'); el.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'UNSAVED-REHEARSAL-123'); el.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`);
    check("create form open and typed into (unsaved data)", formReady && (await evaluate("document.querySelector('input[placeholder=\"Enter instrument name\"]').value")) === "UNSAVED-REHEARSAL-123");
    deploy(dirA, { keepOld: true }); // another deployment (different version id)
    await sleep(61000); // past the 60 s version-check throttle
    const loadsBefore3 = loads;
    await evaluate("window.dispatchEvent(new Event('focus')); true"); // user returns to the tab
    const bannerShown = await waitFor("document.body.innerText.includes('Save or discard your changes first')", 15000);
    await sleep(5000);
    check("update banner explains that unsaved changes block the update", bannerShown);
    check("no reload while the form is dirty", loads === loadsBefore3);
    check("typed data still present", (await evaluate("document.querySelector('input[placeholder=\"Enter instrument name\"]')?.value")) === "UNSAVED-REHEARSAL-123");
    check("'Update now' is disabled while unsafe", await evaluate("[...document.querySelectorAll('button')].some(b => b.textContent.includes('Update now') && b.disabled)"));

    try { ws.close(); } catch { /* ignore */ }
    chrome.kill();
}

main().catch((e) => { console.error(e); results.push({ name: "harness", ok: false }); })
    .finally(() => { server.kill(); fs.rmSync(live, { recursive: true, force: true }); const ok = results.length && results.every((r) => r.ok); console.log(ok ? "\nREHEARSAL PASSED" : "\nREHEARSAL FAILED"); process.exit(ok ? 0 : 1); });
