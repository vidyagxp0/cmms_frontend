// Repeatable lab measurement of the CMMS frontend using Chrome DevTools
// Protocol directly (no dependencies).
//
//   node scripts/perf/measure.mjs --chrome "<chrome.exe>" --url http://localhost:4173 \
//        --profile slow --runs 3 --latency 300 [--json out.json]
//
// Every request to the API host is answered locally with mock data, so nothing
// reaches a real backend. Numbers are LAB numbers: they show frontend cost
// (chunk loading, rendering, request scheduling) under controlled conditions,
// not real production latency.
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const args = Object.fromEntries(
    process.argv.slice(2).reduce((acc, a, i, arr) => (a.startsWith("--") ? [...acc, [a.slice(2), arr[i + 1]]] : acc), [])
);
const chromePath = args.chrome || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const baseUrl = args.url || "http://localhost:4173";
const profileName = args.profile || "slow";
const runs = Number(args.runs || 3);
const API_LATENCY = Number(args.latency || 300);
const API_PATTERNS = ["*cmms-shilpa-api*", "*cmms-api*", "*127.0.0.1:8000*"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PROFILES = {
    fast: { cpu: 1, net: null },
    // "Slow 4G"-like link + 4x CPU slowdown (mid/low-end office PC).
    slow: { cpu: 4, net: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 } },
};

const LOGIN_USER = { id: 1, name: "Audit User", username: "audit", email: "audit@example.test", role_type: "User", roles: ["Initiator"], permissions: [] };
const mockBody = (url) => {
    if (url.includes("/login")) return { data: { token: "mock-token", user: LOGIN_USER } };
    if (url.includes("/profile")) return { data: { ...LOGIN_USER } };
    return { data: { data: [], total: 0, current_page: 1, last_page: 1, per_page: 10 }, message: "ok" };
};
const CORS = [
    { name: "Access-Control-Allow-Origin", value: "*" },
    { name: "Access-Control-Allow-Headers", value: "authorization,content-type,accept" },
    { name: "Access-Control-Allow-Methods", value: "GET,POST,PUT,DELETE,OPTIONS" },
    { name: "Content-Type", value: "application/json" },
];

// Page-side instrumentation: paint metrics, long tasks, flow milestones.
const INSTRUMENT = `
(() => {
  const m = window.__m = { lcp: 0, cls: 0, longTasks: [], marks: {} };
  try {
    new PerformanceObserver(l => l.getEntries().forEach(e => { m.lcp = e.startTime; m.lcpEl = (e.element ? e.element.tagName + "." + String(e.element.className || "").slice(0, 60) + " " + (e.element.textContent || e.url || "").trim().slice(0, 40) : e.url) + " size=" + e.size; m.lcpLog = (m.lcpLog || []).concat([[Math.round(e.startTime), m.lcpEl]]); })).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver(l => l.getEntries().forEach(e => { if (!e.hadRecentInput) m.cls += e.value; })).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver(l => l.getEntries().forEach(e => m.longTasks.push([Math.round(e.startTime), Math.round(e.duration)]))).observe({ type: "longtask", buffered: true });
  } catch (e) {}
  const mark = (k) => { if (!m.marks[k]) m.marks[k] = Math.round(performance.now()); };
  window.__mark = mark;
  const check = () => {
    if (document.querySelector("input[name=password]")) mark("loginFormVisible");
    if (m.marks.submit) {
      if (document.querySelector("[data-sonner-toast]")) mark("toastVisible");
      if (location.pathname !== "/login") mark("urlChanged");
      if (!document.querySelector("input[name=password]")) mark("loginFormGone");
      if (document.querySelector("table")) mark("dashboardTableVisible");
    }
    if (document.querySelector("header")) mark("headerVisible");
    if (document.querySelector("table")) mark("tableVisible");
  };
  new MutationObserver(check).observe(document, { childList: true, subtree: true, attributes: true });
  document.addEventListener("submit", () => mark("submit"), true);
  const raf = () => { check(); requestAnimationFrame(raf); }; requestAnimationFrame(raf);
})();`;

const TIMELINE_EXPR = "JSON.parse(JSON.stringify({ marks: __m.marks, lt: __m.longTasks, res: performance.getEntriesByType('resource').filter(e => e.startTime < (__m.marks.tableVisible || 1e9)).map(e => [Math.round(e.startTime), Math.round(e.responseEnd), e.name.split('/').slice(3).join('/')]) }))";
async function session() {
    const port = 9300 + Math.floor(Math.random() * 600);
    const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "cmms-perf-"));
    const chrome = spawn(chromePath, [
        "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${userDir}`,
        "--no-first-run", "--no-default-browser-check", "--window-size=1440,900", "about:blank",
    ], { stdio: "ignore" });
    let targets;
    for (let i = 0; i < 60 && !targets; i++) {
        try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(200); }
    }
    const page = targets.find((t) => t.type === "page");
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));
    let seq = 0;
    const pending = new Map();
    const listeners = new Set();
    ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } else listeners.forEach((l) => l(msg));
    });
    const send = (method, params = {}) => new Promise((resolve) => { const id = ++seq; pending.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
    const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.result?.value;

    const apiLog = [];
    const consoleErrors = [];
    listeners.add((msg) => {
        if (msg.method === "Runtime.exceptionThrown") consoleErrors.push("exception: " + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text).split("\n")[0]);
        if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") consoleErrors.push("console.error: " + msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 160));
    });
    const netLog = new Map();
    listeners.add(async (msg) => {
        if (msg.method === "Fetch.requestPaused") {
            const { requestId, request } = msg.params;
            apiLog.push(`${request.method} ${request.url.replace(/^https?:\/\/[^/]+/, "")}`);
            await sleep(request.method === "OPTIONS" ? Math.round(API_LATENCY / 2) : API_LATENCY);
            if (request.method === "OPTIONS") send("Fetch.fulfillRequest", { requestId, responseCode: 204, responseHeaders: CORS });
            else send("Fetch.fulfillRequest", { requestId, responseCode: 200, responseHeaders: CORS, body: Buffer.from(JSON.stringify(mockBody(request.url))).toString("base64") });
        }
        if (msg.method === "Network.responseReceived") {
            const r = msg.params.response;
            netLog.set(msg.params.requestId, { url: r.url, encoded: 0, status: r.status });
        }
        if (msg.method === "Network.loadingFinished") {
            const e = netLog.get(msg.params.requestId); if (e) e.encoded = msg.params.encodedDataLength;
        }
    });

    await send("Page.enable"); await send("Network.enable"); await send("Runtime.enable");
    await send("Fetch.enable", { patterns: API_PATTERNS.map((urlPattern) => ({ urlPattern })) });
    await send("Page.addScriptToEvaluateOnNewDocument", { source: INSTRUMENT });
    const p = PROFILES[profileName];
    await send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
    if (p.net) await send("Network.emulateNetworkConditions", p.net);

    const navigate = async (url) => {
        const loaded = new Promise((r) => { const l = (m) => { if (m.method === "Page.loadEventFired") { listeners.delete(l); r(); } }; listeners.add(l); });
        await send("Page.navigate", { url }); await Promise.race([loaded, sleep(60000)]); // cap: never hang the whole run
    };
    const waitFor = async (expr, timeoutMs = 30000) => {
        const end = Date.now() + timeoutMs;
        while (Date.now() < end) { if (await evaluate(expr)) return true; await sleep(100); }
        return false;
    };
    const net = () => {
        const assets = [...netLog.values()].filter((e) => e.url.startsWith(baseUrl) && !e.url.includes("version.json"));
        const js = assets.filter((e) => /\.js(\?|$)/.test(e.url));
        const kb = (a) => Math.round(a.reduce((s, e) => s + e.encoded, 0) / 1024);
        return { requests: assets.length, jsFiles: js.length, jsKB: kb(js) };
    };
    const metrics = () => evaluate(`(() => { const nav = performance.getEntriesByType("navigation")[0]; const fcp = performance.getEntriesByName("first-contentful-paint")[0];
      const lt = __m.longTasks; return { fcp: Math.round(fcp?.startTime || 0), lcp: Math.round(__m.lcp), cls: +__m.cls.toFixed(3),
      tbt: lt.reduce((s,[,d]) => s + Math.max(0, d-50), 0), longestTask: Math.max(0, ...lt.map(x=>x[1])), marks: __m.marks,
      heapMB: Math.round((performance.memory?.usedJSHeapSize || 0)/1048576) } })()`);
    const close = () => { try { ws.close(); } catch { /* ignore */ } chrome.kill(); };
    return { send, evaluate, navigate, waitFor, net, metrics, netLog, apiLog, consoleErrors, close };
}

const duplicates = (log) => {
    const counts = {};
    log.filter((l) => !l.startsWith("OPTIONS")).forEach((l) => { counts[l] = (counts[l] || 0) + 1; });
    return Object.values(counts).reduce((s, c) => s + (c - 1), 0);
};

const step = (t) => { if (process.env.PERF_DEBUG) process.stderr.write(`  [${new Date().toISOString().slice(11,19)}] ${t}\n`); };
async function oneRun() {
    const s = await session();
    const r = {};
    try {
        // 1. Cold login page
        step("1 Cold login page");
        await s.send("Network.clearBrowserCache"); s.netLog.clear();
        await s.navigate(`${baseUrl}/login`);
        await s.waitFor("!!__m.marks.loginFormVisible");
        await sleep(1500);
        const cl = await s.metrics();
        r.coldLogin = { formVisible: cl.marks.loginFormVisible, lcp: cl.lcp, cls: cl.cls, tbt: cl.tbt, ...s.net() };

        // 2. Warm login page (reload, cache primed)

        step("2 Warm login page (reload, cache primed)");
        s.netLog.clear();
        await s.navigate(`${baseUrl}/login`);
        await s.waitFor("!!__m.marks.loginFormVisible");
        await sleep(3000); // typical time spent typing credentials
        const wl = await s.metrics();
        r.warmLogin = { formVisible: wl.marks.loginFormVisible, tbt: wl.tbt, ...s.net() };

        // 3. Login -> dashboard

        step("3 Login -> dashboard");
        s.netLog.clear(); s.apiLog.length = 0;
        await s.evaluate(`(() => { const set = (n, v) => { const el = document.querySelector('input[name=' + n + ']'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }; set('username','audit'); set('password','x'); document.querySelector('button[type=submit]').click(); return true; })()`);
        await s.waitFor("!!__m.marks.dashboardTableVisible", 40000);
        await sleep(300);
        const lm = (await s.metrics()).marks;
        const rel = (k) => (lm[k] && lm.submit ? lm[k] - lm.submit : null);
        r.login = {
            toast: rel("toastVisible"), urlChanged: rel("urlChanged"), formGone: rel("loginFormGone"),
            table: rel("dashboardTableVisible"), apiCalls: s.apiLog.filter((l) => !l.startsWith("OPTIONS")).length,
            httpExchanges: s.apiLog.length, duplicates: duplicates(s.apiLog), ...s.net(),
        };

        // 4. Background traffic in the 12 s after the dashboard is usable

        step("4 Background traffic in the 12 s after the dashboard is usable");
        s.netLog.clear();
        const before = await s.evaluate("__m.longTasks.length");
        await sleep(12000);
        const lt = await s.evaluate(`__m.longTasks.slice(${before})`);
        r.background = { ...s.net(), tbt: lt.reduce((a, [, d]) => a + Math.max(0, d - 50), 0) };

        // 5. Authenticated reload (warm cache)

        step("5 Authenticated reload (warm cache)");
        s.netLog.clear(); s.apiLog.length = 0;
        await s.navigate(`${baseUrl}/user/engineering-dashboard`);
        await s.waitFor("!!__m.marks.tableVisible", 40000);
        await sleep(500);
        const wr = await s.metrics();
        if (process.env.PERF_TIMELINE) process.stderr.write("TIMELINE " + JSON.stringify(await s.evaluate(TIMELINE_EXPR)) + "\n");
        r.warmReload = { header: wr.marks.headerVisible, table: wr.marks.tableVisible, lcp: wr.lcp, tbt: wr.tbt, apiCalls: s.apiLog.filter((l) => !l.startsWith("OPTIONS")).length, duplicates: duplicates(s.apiLog), ...s.net() };

        // 6. Direct protected-route load, cold cache

        step("6 Direct protected-route load, cold cache");
        await s.send("Network.clearBrowserCache"); s.netLog.clear();
        await s.navigate(`${baseUrl}/user/engineering-dashboard`);
        await s.waitFor("!!__m.marks.tableVisible", 40000);
        await sleep(500);
        const cr = await s.metrics();
        if (process.env.PERF_TIMELINE) process.stderr.write("DEEPLINK " + JSON.stringify(await s.evaluate(TIMELINE_EXPR)) + "\n");
        if (process.env.PERF_DEBUG) process.stderr.write("  LCP " + JSON.stringify(await s.evaluate("__m.lcpLog")) + " marks " + JSON.stringify(cr.marks) + "\n");
        r.coldDeepLink = { header: cr.marks.headerVisible, table: cr.marks.tableVisible, lcp: cr.lcp, tbt: cr.tbt, heapMB: cr.heapMB, ...s.net() };

        // 7. In-app navigation to another module dashboard (client-side)

        step("7 In-app navigation to another module dashboard (client-side)");
        await sleep(1000);
        const t0 = await s.evaluate(`(() => { window.__navStart = performance.now(); window.__navDone = 0;
            const obs = new MutationObserver(() => { if (location.pathname.includes('preventive-planner-dashboard') && document.querySelector('table')) { window.__navDone = performance.now(); obs.disconnect(); } });
            obs.observe(document, { childList: true, subtree: true });
            history.pushState({}, '', '/user/preventive-planner-dashboard'); dispatchEvent(new PopStateEvent('popstate')); return true; })()`);
        void t0;
        await s.waitFor("window.__navDone > 0", 30000);
        r.navigation = { toTable: Math.round(await s.evaluate("window.__navDone - window.__navStart")) };
        r.errors = { console: s.consoleErrors.length };
        if (process.env.PERF_DEBUG) s.consoleErrors.forEach((e) => process.stderr.write("  " + e + "\n"));
    } finally {
        s.close();
    }
    return r;
}

const flatten = (obj, prefix = "") => Object.entries(obj).reduce((acc, [k, v]) => (v && typeof v === "object" ? { ...acc, ...flatten(v, `${prefix}${k}.`) } : { ...acc, [`${prefix}${k}`]: v }), {});

const results = [];
for (let i = 0; i < runs; i++) {
    process.stderr.write(`run ${i + 1}/${runs}...\n`);
    results.push(flatten(await oneRun()));
}
const keys = Object.keys(results[0]);
const summary = {};
for (const k of keys) {
    const vals = results.map((r) => r[k]).filter((v) => typeof v === "number").sort((a, b) => a - b);
    if (!vals.length) continue;
    summary[k] = { median: vals[Math.floor((vals.length - 1) / 2)], slowest: vals[vals.length - 1], runs: vals };
}
const out = { profile: profileName, apiLatencyMs: API_LATENCY, runs, url: baseUrl, summary };
if (args.json) fs.writeFileSync(args.json, JSON.stringify(out, null, 1));
for (const [k, v] of Object.entries(summary)) console.log(k.padEnd(28), "median", String(v.median).padStart(7), " slowest", String(v.slowest).padStart(7));
