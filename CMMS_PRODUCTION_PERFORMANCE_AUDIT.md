# CMMS Frontend — Production Performance, Architecture and UX Audit

| | |
|---|---|
| **Date** | 2026-12-11 |
| **Branch audited** | `Optimization` (working tree, incl. 3 uncommitted files) |
| **Scope** | Frontend repository `cmms_frontend` + externally observable API behaviour |
| **Phase** | Investigation only. No source file, dependency or configuration was changed. |
| **Authenticated production access** | **None.** All login/dashboard timings below are lab measurements against a local production build with mocked API responses. |

---

## 1. Executive summary

The application is slower than it should be mainly for **five reasons**. Four of them are confirmed with measurements. The fifth, which concerns caching, is strongly indicated but has to be confirmed on the production server.

1. **Stale version after deploy (P0).** Two independent mechanisms keep users on old code:
   - **(a) Already-open tabs never check for a new version.** The SPA has no version check, and it prefetches every page chunk about 2 s after login. An open tab therefore never requests anything new from the server until the user reloads it.
   - **(b) `index.html` is probably served without `Cache-Control: no-cache`.** The repository contains no server configuration (`.htaccess`, nginx, IIS or Cloudflare rules). Without that header, browsers cache the HTML heuristically and keep using an `index.html` that points at old hashed bundles. **Ctrl+Shift+R fixing the problem points to the browser cache, not the CDN edge.** Cloudflare (which fronts the API, and probably the frontend) does not bypass its edge cache on a hard refresh by default.
2. **Login page stays visible after "Login successful" (P1, confirmed).** The toast fires and the URL changes immediately. But React Router v7 performs navigation inside a React transition, so React **keeps painting the Login page** while it downloads the user area. That download is 70+ JS files and about 1.4 MB raw:
   - unthrottled: the login form stays up **~380 ms** after the toast;
   - Slow-4G with 4× CPU throttling: **~3.0–3.3 s**.
3. **The user area's entry chunk is about 3× larger than it needs to be (P1, confirmed).** Nine "Unplanned" pages are imported **eagerly** in [src/routes/UserRoutes.jsx:5-13](src/routes/UserRoutes.jsx#L5-L13). They drag antd DatePicker/Upload/Icons, `UnsavedChangesModal`, `ProcessActivities` and more into the chunk every user must download before the header can render. A scratch-copy experiment that made those 9 imports lazy (repo untouched) showed:
   - **app shell: 419 KB → 135 KB gzip**;
   - **login form disappears ~1.3 s sooner**, header ~2 s sooner, under throttling.
4. **Startup is a 4-step network waterfall (P1, confirmed by code and measurement).** The steps run one after another:
   1. `/profile`, which blocks the whole app behind `AuthLoader`;
   2. the lazy `UserRoutes` chunk, only requested after (1) finishes;
   3. the dashboard page chunk, only requested after (2);
   4. the dashboard list API, only requested after (3).
5. **Every API call costs two round trips (P1, confirmed in production).** The production API answers CORS preflights with **`Access-Control-Max-Age: 0`**. Measured from this workstation, a warm-connection round trip is about 0.5 s, and a cold connection costs 1.8–4.8 s (TLS 0.7–5.4 s). A record panel issues about 8 API calls on open, so about 16 HTTP exchanges.

Previous optimization work (route splitting, request cache, latest-request guards, memoised Calibration grids, GET-only retry) is **present and mostly correct**. However:

- **(a)** The eager imports added on 2026-11-30 (commit `97e048e`) silently undid much of the route splitting for users.
- **(b)** The "115 KB first-load" figure in the previous report measures only the login screen, not the first screen a user can work in. That screen currently needs **~431 KB gzip / ~1.4 MB raw** of JS.
- **(c)** The idle-time "prefetch every page" competes with the dashboard for bandwidth on slow links.
- **(d)** The chunk-reload-on-deploy logic can leave a user stuck on a skeleton when they have unsaved changes (see §5.6).

None of the recommended fixes require changing business logic, API contracts, validations, authentication rules or e-signature/audit-trail behaviour.

---

## 2. Architecture overview

| Layer | Implementation | Notes |
|---|---|---|
| Build | Vite 8 (Rolldown), `@vitejs/plugin-react` 6, Tailwind v4 via `@tailwindcss/vite` | [vite.config.js](vite.config.js) has no `build` options: no `manualChunks`, no target, no version stamp |
| UI runtime | React 19.2, `React.StrictMode` (dev-only effect) | |
| Routing | `react-router-dom` 7, `BrowserRouter`, nested `<Routes>` | [AppRoutes.jsx](src/routes/AppRoutes.jsx) → lazy `AdminRoutes` / `UserRoutes` → lazy pages via [lazyPage.js](src/routes/lazyPage.js) |
| Auth state | Zustand, one store, [authStore.js](src/store/authStore.js) | Tokens in `sessionStorage` (per-tab session) |
| Auth bootstrap | [AuthInitializer.jsx](src/components/AuthInitializer.jsx) wraps the whole app | Blocks rendering on `/profile` when a token exists |
| Route guard | [ProtectedRoute.jsx](src/routes/ProtectedRoute.jsx) | Token + auth_type + user + role checks |
| Server state | Hand-written `useEffect` + Axios in every page. `@tanstack/react-query` provider is mounted, but its only consumer ([useCalibrations.js](src/hooks/useCalibrations.js)) is never imported | Cancellation and race guards implemented manually per page |
| HTTP | Axios instance [services/api.js](src/services/api.js): 30 s timeout, Bearer interceptor, one GET retry on 502/503/504/network error, 401 → `clearAuth` + hard redirect | |
| Lookup cache | [services/requestCache.js](src/services/requestCache.js) | profile, departments, stages, activities (5 min); master-data (60 s); cleared on login/logout/401; master-data cleared on any non-GET |
| UI libraries | antd 6 (74 files), lucide-react (124 files), framer-motion (11 files, Login + a few widgets), recharts (CMMS dashboard only), sonner (toasts) | `xlsx`, `react-hook-form`, `zod` are in `package.json`, but only `formatBytes` from a util is used; xlsx is fully tree-shaken. RHF and zod are unused |
| Layouts | [UserLayout](src/components/layout/UserLayout/UserLayout.jsx), [AdminLayout](src/components/layout/AdminLayout/AdminLayout.jsx) | Header + nav stay mounted; inner `<Suspense fallback={<PageLoader/>}>` |
| Global widgets | `Toaster`, `NetworkStatusModal`, `SessionTimeout` (5 min idle, 60 s warning), `SessionTimer` (1 s tick, isolated), header notification poll (60 s, paused when hidden) | |
| Tests | Vitest + Testing Library: **15 files, 81 tests, all passing** (run during this audit) | |

**Module surface:** 79 lazy page routes across Equipment / Instrument Master, Field Instruments, Calibration Planner and Management, Preventive Planner and Maintenance, Addendum (3 modules), Unplanned Calibration and Preventive, Spare Instruments, Import, Notifications, and Admin (10 pages).

---

## 3. Application initialisation lifecycle (as implemented)

### 3.1 Cold visit to `/login` (no token)

```
GET /login ─► index.html ─► index-*.js (+3 modulepreloads, index.css 199 KB raw)
  └─ main.jsx render ─► AuthInitializer: no token ─► setLoading(false)
       └─ AppRoutes ─► lazy Login chunk (+ framer-motion 118 KB) ─► login form
```

### 3.2 Reload / deep link while logged in (`/user/engineering-dashboard`)

```
① index.html + main bundle (≈118 KB gz)              ← parallel, fine
② AuthInitializer effect ─► OPTIONS + GET /profile     ← whole app shows AuthLoader
③ loading=false ─► AppRoutes renders ─► import(UserRoutes)   ← starts only now
      UserRoutes static graph: 71 files, 1.4 MB raw / 419 KB gz
④ UserLayout renders (header visible) ─► import(EngineeringDashboard) ← starts only now
⑤ Dashboard mounts ─► OPTIONS + GET list, OPTIONS + GET notifications ← starts only now
⑥ Table visible.  +2 s: prefetchAllPages() downloads ~85 more chunks (~500 KB gz)
```

Steps ②→③→④→⑤ are strictly sequential. Each one waits for the previous network phase to finish.

---

## 4. Authentication lifecycle and the "toast but still on Login" symptom

Traced in [Login.jsx:51-115](src/pages/auth/Login/Login.jsx#L51-L115):

1. `login()` clears the request cache, then `OPTIONS /login` + `POST /login`. That is two round trips because of `Access-Control-Max-Age: 0`.
2. Tokens go into `sessionStorage`, then `setUser(user)`, then `toast.success("Login successful")`, then `navigate("/user/engineering-dashboard")`.
3. React Router 7 wraps navigation state updates in `React.startTransition`. The new route tree suspends on `lazy(UserRoutes)`. The top-level boundary has `fallback={null}` ([AppRoutes.jsx:16](src/routes/AppRoutes.jsx#L16)). In a transition, React **keeps the previous UI (Login) on screen** until everything it is waiting on resolves. The wait covers:
   - `UserRoutes` and its static graph (71 files, **not prefetched**: `prefetch: false` at [AppRoutes.jsx:11](src/routes/AppRoutes.jsx#L11));
   - then `UserLayout` renders, with its own inner Suspense for the dashboard chunk.
4. The toast is rendered by `<Toaster>` outside the route tree. It shows immediately, so the user sees "Login successful" over a Login page that is still visible.

**Measured** (local production build, API mocked at 300 ms per request and 150 ms per preflight; times in ms after clicking Submit):

| Profile | Toast | URL changes | Login form gone / shell visible | Dashboard table visible |
|---|---|---|---|---|
| No throttling | 498 | 488 | **871** | 1 686 |
| Slow-4G + 4× CPU (3 runs) | 618–666 | 554–618 | **3 638–3 993** | 5 913–9 845 |
| Same, with the 9 eager imports made lazy (scratch build, 2 runs) | 727–956 | 639–641 | **2 281–2 456** | 9 907–13 834 \* |

\* The table time gets *worse* in the experiment. The app shell now mounts earlier, so `prefetchAllPages()` (2 s timer) starts downloading ~85 chunks while the dashboard's own antd chunks are still loading on a 1.6 Mbit/s link. This is direct evidence for issue **PERF-07**. Variance between runs is high, and these are lab numbers.

**Avoidable versus unavoidable.** The login API round trips (~2 × RTT) are network cost. The rest is avoidable frontend delay:

- the time between the toast and the login form disappearing (≈0.4 s fast, ≈3 s throttled);
- the 2–3 further sequential steps before the table appears.

There are no artificial timeouts in the login path. There is one duplicate request: the first record panel after login calls `getProfile()` even though the login response already contained the user, because the profile cache is not primed at login.

**Security note.** None of the recommended fixes weaken authentication. The server still validates every request, and `/profile` restoration on reload stays. It only moves earlier and runs in parallel with chunk downloads.

---

## 5. Production deployment and caching analysis

### 5.1 What exists in the repository

- No server/CDN configuration: no `.htaccess`, `web.config`, nginx config, `_headers` or Cloudflare rules. `dist/` is gitignored and built locally.
- No service worker and no PWA manifest. **The service worker layer is ruled out.**
- Vite emits content-hashed assets (`/assets/name-HASH.js|css`). Each build changes the hashes of changed chunks (verified: `dist/` from 2026-12-10 references `index-BqtqzXCC.js`, today's build `index-DUBW_h52.js`). **Hashing is working.**
- `public/` images (`/vidyagxp_logo.png` 69 KB, `/cmms_bg.jpg` 180 KB, `/shilpaimage.png`) are **not** hashed. They need revalidation-based caching, not `immutable`.
- `vite preview` (local) sends `Cache-Control: no-cache` + ETag for HTML. That is why the problem never shows up locally.

### 5.2 Caching layers and how each one can cause "old version until Ctrl+Shift+R"

| Layer | Can cause it? | Evidence / reasoning | Status |
|---|---|---|---|
| **Long-lived open tab (SPA memory)** | **Yes, always** | No version check exists. All page chunks are prefetched ~2 s after login, so the tab never requests a missing chunk. sessionStorage auth encourages keeping tabs open. The tab keeps running old JS until a manual reload | **Confirmed (code)** |
| **Browser HTTP cache of `index.html`** | **Yes, most likely** | Without `Cache-Control`, browsers apply heuristic freshness (≈10 % of the time since `Last-Modified`). A deploy one week after the last one can let the old HTML be reused for hours when users open the app from a bookmark or new tab. A normal reload revalidates the main document in Chromium, and Ctrl+Shift+R bypasses the cache, which matches the symptom | **Suspected. Needs header check (§19)** |
| **CDN edge (Cloudflare)** | Possible, but does not match the symptom | The API host is behind Cloudflare (`Server: cloudflare`). Cloudflare does not cache HTML by default unless a "Cache Everything" rule exists, and by default it ignores the browser's hard-refresh `no-cache`. If the edge were serving stale HTML, Ctrl+Shift+R would *not* fix it | Needs verification |
| **Cloudflare "Browser Cache TTL" override** | Possible | If set (e.g. 4 h), Cloudflare rewrites `Cache-Control` on responses, including HTML when cached | Needs verification |
| Hashed JS/CSS | No (by design) | New filename means a new URL | Confirmed |
| React Query cache | No | Not used for data. The in-memory request cache is cleared on login/logout | Confirmed |
| Service worker | No | None registered | Confirmed |
| Non-atomic deploy | Contributes | If `assets/` is replaced before or after `index.html` without overlap, users can briefly get HTML that points at missing files, or files without their HTML. Old hashed files deleted on deploy cause chunk 404s for open tabs | Needs deploy-procedure info |

### 5.3 Chunk-load failure behaviour after a deploy

[lazyPage.js:20-36](src/routes/lazyPage.js#L20-L36) reloads the page once when a dynamic import fails, and the flag resets after any later successful chunk load. Problems:

- **Unsaved data.** 34 pages use `useUnsavedChanges` (a `beforeunload` prompt). When the reload fires on a dirty form, the browser shows "Leave site?". If the user clicks **Stay**, the factory has already returned a never-resolving promise, so the content area stays on the skeleton indefinitely and the user can only navigate away. If they click **Leave**, the data is lost. Both outcomes are bad for regulated workflows. **(PERF-03)**
- **Stale HTML combined with deleted old chunks.** The reload can fetch the same stale `index.html` again. The next missing chunk then triggers another reload, which can repeat on every navigation.
- If the server's SPA fallback returns `index.html` (HTML, status 200) for a missing `/assets/*.js`, the failure surfaces as a MIME-type error and takes the same path.

### 5.4 Required target behaviour (no global cache disabling)

| Resource | Header |
|---|---|
| `/index.html` and every SPA route fallback (`/login`, `/user/*`, `/admin/*`) | `Cache-Control: no-cache` (revalidate every time, keep ETag/Last-Modified so a 304 is cheap) |
| `/assets/*` (hashed) | `Cache-Control: public, max-age=31536000, immutable` |
| `/version.json` (to be added) | `Cache-Control: no-store` |
| `public/*.png/jpg` (unhashed) | `Cache-Control: public, max-age=3600, must-revalidate` (or hash them by importing through Vite) | 
| Missing `/assets/*` | **Real 404**, never the SPA fallback |

The deploy should **keep the previous build's `/assets` files for at least a few days** (copy new assets first, swap `index.html` last). Open tabs then never hit missing chunks.

For open tabs: add a build version (e.g. `version.json` written at build time plus a constant in the bundle). Check it on window focus, on route change and every N minutes. When it differs, show a **non-blocking "A new version is available — Reload" banner**. Auto-apply only on a navigation where no form is dirty. Never force a reload over unsaved data.

### 5.5 CORS preflight (measured in production)

```
OPTIONS https://<api-host>/api/profile
→ 204, Access-Control-Max-Age: 0, Access-Control-Allow-Origin: *
```

Every authenticated request (it carries an `Authorization` header, so it is never a "simple request") pays an extra round trip. Raising this to, say, 7200 s on the Laravel CORS config (`config/cors.php` → `max_age`) is a backend-only, zero-risk change. Chromium caps the cache at 7200 s.

### 5.6 Measured API network latency (this workstation, unauthenticated `GET /api/profile` returning 401)

| Sample | TCP connect | TLS done | TTFB |
|---|---|---|---|
| Cold connections (9 samples) | 0.18–1.0 s | 0.70–5.4 s | 1.5–4.8 s |
| Same connection reused | — | — | **0.51 s** |
| 1 of 13 attempts | — | — | timed out (>15 s) |

These numbers include this office network's path to Cloudflare. They are **not** production user measurements. Even so, the ~0.5 s floor per round trip and the highly variable TLS times show that **request count and round trips matter more than payload size** for this app.

---

## 6. Current performance baseline (lab)

Environment: local `vite preview` of a production build, headless Chrome 1440×900, API mocked (300 ms per GET/POST, 150 ms per preflight), driven by a dependency-free DevTools-protocol script. **Lab only: not real production.**

### 6.1 Bundle (from `vite build`, 198 assets, 3.9 MB on disk)

| Graph | Files | Raw | Gzip |
|---|---|---|---|
| Main entry (`index` + preloads), all visitors | 4 | 370 KB | 118 KB |
| Login screen (entry + Login + framer-motion) | 13 | 504 KB | 162 KB |
| **User app shell** (entry + `UserRoutes` static graph) | **71** | **1 396 KB** | **419 KB** |
| User shell + Engineering dashboard (first post-login screen) | 79 | 1 430 KB | 431 KB |
| Admin shell + Admin dashboard | 28 | 424 KB | 135 KB |
| CMMS dashboard chunk alone (recharts) | 20 | 612 KB | 182 KB |
| `index.css` (Tailwind v4 output + design tokens) | 1 | 199 KB | ~32 KB transferred |
| *Experiment: user shell with 9 Unplanned imports lazy* | *23* | *440 KB* | *135 KB* |
| *Experiment: shell + Engineering dashboard* | *58* | *1 011 KB* | *321 KB* |

Largest chunks: `UserDashboard` 424 KB (recharts), `index` 315 KB (React, ReactDOM, Router, Axios, sonner, AuthLoader), antd internals `useIcons` 209 KB, `UserRoutes` 195 KB, `proxy` 121 KB (framer-motion), antd `upload` 105 KB, `date-picker` 99 KB.

### 6.2 Runtime

| Scenario | No throttling | Slow-4G + 4× CPU |
|---|---|---|
| Cold `/login`: login form visible | 518 ms | 2 757 ms (TBT 984 ms, longest task 702 ms) |
| Cold `/login`: LCP / CLS | 904 ms / 0.003 | n/a (not reported under throttle) / 0 |
| Login → table visible | 1 686 ms | 5 913–9 845 ms |
| Prefetch after login (12 s window) | 88 files / 509 KB | 82 files / 503 KB, TBT 79 ms |
| Warm reload of dashboard: header / table | 911 / 1 411 ms | 5 037–5 347 / 7 157–8 138 ms (TBT 2.7–3.8 s) |
| Cold deep link to dashboard: header / table | 871 / 1 359 ms | 5 436–5 607 / 9 395–12 286 ms, 715–720 KB JS transferred |
| JS heap after dashboard | 16–22 MB | 16–22 MB |
| API calls, login → dashboard | login, notifications count, notifications list (modal), planner list: **4 calls = 8 HTTP exchanges** | same |

Warm reloads made **~100 JS revalidation requests** (304s), because `vite preview` serves assets with `no-cache`. In production that cost depends on the asset `Cache-Control`, so `immutable` would remove it (see §5.4).

**Not measured (no credentials or real data):** real API durations, real payload sizes (notably `/user/all-equipment-masters`), INP on real calibration grids, memory on large datasets, real devices.

---

## 7. Confirmed root causes

| ID | Root cause | Evidence |
|---|---|---|
| RC-1 | No version detection; open tabs keep old code indefinitely | No version check in the code; `prefetchAllPages` at [UserLayout.jsx:19-22](src/components/layout/UserLayout/UserLayout.jsx#L19-L22) loads every chunk early |
| RC-2 | 9 eager imports inflate the user shell from 135 KB to 419 KB gzip | [UserRoutes.jsx:5-13](src/routes/UserRoutes.jsx#L5-L13); scratch-build experiment §6.1 |
| RC-3 | Navigation transition keeps Login painted while user chunks load | `fallback={null}` at [AppRoutes.jsx:16](src/routes/AppRoutes.jsx#L16), `prefetch:false` at [AppRoutes.jsx:10-11](src/routes/AppRoutes.jsx#L10-L11); timings §4 |
| RC-4 | Sequential startup waterfall (profile → shell chunk → page chunk → API) | [AuthInitializer.jsx:11-56](src/components/AuthInitializer.jsx#L11-L56) blocks the tree; lazy imports start only on render |
| RC-5 | CORS preflight not cached: 2 round trips per API call | Production `Access-Control-Max-Age: 0` (§5.5) |
| RC-6 | Chunk-retry reload ignores unsaved changes and can hang on a skeleton | [lazyPage.js:26-31](src/routes/lazyPage.js#L26-L31) + `beforeunload` in [useUnsavedChanges.js](src/components/unSavedChange/useUnsavedChanges.js) |
| RC-7 | Prefetch-all competes with the current page on slow links | Experiment rows in §4 |

## 8. Suspected root causes requiring verification

| ID | Suspicion | How to verify |
|---|---|---|
| SR-1 | `index.html` served without `Cache-Control: no-cache` | `curl -sI https://<frontend>/` and `curl -sI https://<frontend>/user/engineering-dashboard` (§19) |
| SR-2 | Cloudflare "Cache Everything" or Browser-TTL override on the frontend host | Cloudflare dashboard → Caching → Configuration / Cache Rules; check the `cf-cache-status` header on `index.html` |
| SR-3 | Deploy deletes old `/assets` or is non-atomic | Review the deploy script/procedure |
| SR-4 | `/user/all-equipment-masters` (uncached, called on mount by 19 create/panel pages) returns a large payload | DevTools → Network: response size and time on a panel |
| SR-5 | Keystroke latency in calibration readings grids (`UserDynamicGrid`) on large tables | React Profiler + Performance panel on a real record with 30+ rows |
| SR-6 | Backend time for list/detail endpoints | Laravel Telescope / server logs, or the `Server-Timing` header |

---

## 9. API performance analysis

| Finding | Location | Assessment |
|---|---|---|
| Preflight on every request | Server CORS config | **Largest single API-latency multiplier** (RC-5) |
| Login does not prime the profile cache, so an extra `/profile` on the first panel | [Login.jsx:97](src/pages/auth/Login/Login.jsx#L97), [authApi.js:21](src/services/authApi.js#L21) | P3 |
| Panels call `getProfile()` on mount even though the store already has the user | 37 call sites | Served from cache after the first call; P3 |
| `getAllEquipmentData()` not cached, called on mount by 19 pages | [calibrationApi.js:29](src/services/usersApi/calibrationApi.js#L29) | Same data as master lists that *are* cached for 60 s. P2, pending SR-4 |
| Panel open ≈ 8 requests: profile\*, stages\*, activities\*, equipment, users, detail, permissions, logs (\*cached) | e.g. [CalibrationChildPanel.jsx:263-568](src/pages/user/CalibrationPlanner/CalibrationChildPanel.jsx#L263-L568) | Mostly parallel already. Detail → permissions ordering is intentional and documented |
| Post-save refresh: detail, then `Promise.all(perms, logs)` | Panels | Correct as implemented (verified) |
| A read implemented as POST (`spare-instrument-record-permission`) | [spareInstrumentApi.js:19](src/services/usersApi/spareInstrumentApi.js#L19) | Every call clears the master-data cache through the non-GET interceptor rule. P3 |
| Notification count poll every 60 s, paused while hidden, plus a refetch on focus | [UserHeader.jsx:37-75](src/components/layout/UserLayout/UserHeader.jsx#L37-L75) | Acceptable |
| Dashboard search debounced 400 ms; latest-request guard | 13 dashboards | Working (verified in code) |
| No `AbortController` cancellation on unmount or page change | All pages | Guards prevent stale writes, but requests still complete. P3 |
| Retry: GET-only, once, 600 ms, transient errors only | [api.js:41-93](src/services/api.js#L41-L93) | Correct and safe |
| 401 → `window.location.href = "/login"` (full reload) | [api.js:87](src/services/api.js#L87) | Triggers the `beforeunload` prompt on dirty forms; acceptable for security, noted |

## 10. React rendering analysis

- **Zustand:** every consumer uses a selector. No `useAuthStore()` without a selector exists, so there are no global re-render storms.
- **Session timer** (1 s tick) is isolated in `SessionTimer`; the dashboard clock was isolated in the previous pass. Verified.
- **Idle timer** resets at most once per second and its `setState` calls are no-ops when nothing changes. OK.
- **Record panels** are 1 000–1 200-line components with 30–40 `useState` hooks (e.g. `CalibrationChildPanel`). Every grid cell change goes `onChange(rows)` → panel state → **the whole panel re-renders**, including the antd `Form`, tabs and activity panel. Where rows are memoised (Calibration / Preventive / Addendum / Unplanned-Preventive grids) only the edited row re-renders below the panel, but the panel-level render cost remains. **P2: profile before acting.**
- **AuthLoader** injects a large `<style>` block and runs CSS animations. It is visible on every reload for the whole `/profile` duration (RC-4).
- `React.memo`/`useMemo` should **not** be added broadly. The targeted candidates are listed in §11.

## 11. Grid, form and checklist analysis

| Component | Rows memoised | Paginated / virtual | Observation |
|---|---|---|---|
| `CalibrationGrid` | Yes (`CalibrationRow` + stable `updateRow` via refs) | Paginated | Good. The search index is recomputed over all rows on every edit (`useMemo` on `rows`), which is cheap below about 1 000 rows |
| `PreventiveGrid`, `AddendumPreventiveGrid`, `UnPreventiveGrid`, `AddendumPreventivePlannerGrid` | Yes | Paginated | Good |
| **`UserDynamicGrid`** (calibration readings: symbols, split fields, error calcs; used by 6 child pages) | **No** | No | Each change runs `rows.map` and re-renders **every row × every column**, with inline handlers per cell ([UserDynamicGrid.jsx:441-470](src/components/common/DataTable/UserDynamicGrid.jsx#L441-L470), [:582](src/components/common/DataTable/UserDynamicGrid.jsx#L582)). It holds `SymbolicInput` (64 KB chunk) and antd inputs per cell. **Top candidate for typing latency (SR-5)** |
| `MasterInstrumentsGrid`, `InstrumentCalibrationGrid`, `FieldInstrumentGrid`, `UnCalibrationGrid` | No | Partly | Smaller; profile before changing |
| `ChecklistConfig` | — | — | The previous report's "3 duplicate copies" have since been consolidated (the 7- and 11-line files are wrappers). Verified |
| `CheckboxEsignModal` | — | — | Holds a success screen for **1.2 s** after every signature ([CheckboxEsignModal.jsx:96](src/components/common/ESignModal/CheckboxEsignModal.jsx#L96)). Intentional UX, but a perceived delay. A product decision |

Calculation rules (`computeCalibrationErrors`, unit parsing) are pure functions. Memoising rows around them would not change results.

## 12. User interaction performance

- **Delayed visual feedback after login:** the toast says success while the Login page stays (RC-3). There is no "Signing in…" state between the API success and the shell paint.
- **Full-screen AuthLoader on every reload**, for the whole profile round trip, even though the token is known and the user was there seconds ago.
- **Navigation to a not-yet-prefetched page** (first ~2–15 s after login, or after a slow prefetch) shows the `PageLoader` skeleton inside the layout. This is correct behaviour.
- **Effects:** 12 `backdrop-blur` and 17 large `blur-*` usages, 143 `animate-*`, 269 `transition-all`. None were found on hot paths (grids or inputs). `ProfileMenu` and `Loader` use `backdrop-blur`. Low priority; `transition-all` on table rows would be worth checking if scroll jank appears.
- **Fonts:** Google Fonts are loaded non-blocking (`media=print` swap), so there is no render blocking. `--font-display: "Manrope"` is referenced but never loaded, so the fallback is used (cosmetic).
- **Layout shift:** CLS measured at ≤0.003. Not an issue.

## 13. Verification of previous optimisation work

| Previous claim | Verified result |
|---|---|
| Route-level code splitting | **Partially regressed.** 9 Unplanned pages imported eagerly since `97e048e` (2026-11-30); user shell 419 KB gz instead of ~135 KB |
| "First-load JS 115 kB gzip" | True for the **login screen only**. The first usable user screen needs **431 KB gz / 1.4 MB raw** |
| Idle prefetch of all pages | Works. Removes post-login navigation delays, but competes with the current page on slow links (RC-7), and defeats "a new chunk 404s → reload" version detection (RC-1) |
| Chunk reload after deploy | Works for clean pages; unsafe with unsaved changes (RC-6) |
| Request cache (profile, departments, stages, activities, master-data) | **Implemented and correct**; 8 unit tests pass |
| Latest-request guards in 13 dashboards | Present (spot-checked EngineeringDashboard, SpareInstrumentAudit) |
| Memoised grid rows | Present in 5 grids; **missing in `UserDynamicGrid`** |
| GET-only retry, double-submit lock, notification poll pause, idle-logout fix | Present and correct |
| Duplicate `ChecklistConfig` copies | Already consolidated |
| React Query "for later" | Still unused; the provider is mounted for nothing (harmless, ~12 KB) |

## 14. Prioritised issue register

| ID | Pri | Title | Module / file | Status | Fix complexity | Regression risk | Expected gain |
|---|---|---|---|---|---|---|---|
| PERF-01 | **P0** | Open tabs never learn about new deployments | [lazyPage.js](src/routes/lazyPage.js), [UserLayout.jsx:19](src/components/layout/UserLayout/UserLayout.jsx#L19), build | Confirmed | M | Low | No more manual refresh after deploy for open tabs |
| PERF-02 | **P0** | `index.html` likely heuristically cached | Server/CDN (not in repo) | Requires production verification | S (config) | Very low | No more Ctrl+Shift+R for new sessions |
| PERF-03 | **P0** | Chunk-retry reload ignores unsaved data and can hang on the skeleton | [lazyPage.js:26-31](src/routes/lazyPage.js#L26-L31) | Confirmed (code) | S–M | Low | Protects regulated data during deploys |
| PERF-04 | P1 | 9 eager imports bloat the user shell | [UserRoutes.jsx:5-13](src/routes/UserRoutes.jsx#L5-L13) | Confirmed + measured | **XS** | Very low | Shell −284 KB gz; Login gone ~1.3 s sooner (throttled) |
| PERF-05 | P1 | Login stays painted after success | [AppRoutes.jsx:10-16](src/routes/AppRoutes.jsx#L10-L16), [Login.jsx:97-108](src/pages/auth/Login/Login.jsx#L97-L108) | Confirmed + measured | S | Low | Immediate transition; remaining time spent in the real shell |
| PERF-06 | P1 | Sequential startup waterfall | [AuthInitializer.jsx](src/components/AuthInitializer.jsx), [main.jsx](src/main.jsx) | Confirmed | M | Medium (auth path) | Removes 1–2 serial phases on reload (≈0.5–2 s depending on network) |
| PERF-07 | P1 | Prefetch-all contends with the current page | [lazyPage.js:44-58](src/routes/lazyPage.js#L44-L58) | Measured (lab, noisy) | S | Low | More stable first-screen time on slow links |
| PERF-08 | P1 | CORS preflight not cached | Backend `config/cors.php` | Confirmed in production | XS (backend) | Very low | Halves round trips per API call |
| PERF-09 | P2 | No long-term caching policy for hashed assets | Server config | Requires verification | XS | Very low | Repeat visits: ~100 fewer revalidations |
| PERF-10 | P2 | `UserDynamicGrid` re-renders all cells per keystroke | [UserDynamicGrid.jsx](src/components/common/DataTable/UserDynamicGrid.jsx) | Confirmed (code); impact to be profiled | M | Medium (calc grid) | Lower input latency on large readings tables |
| PERF-11 | P2 | `getAllEquipmentData` uncached on 19 pages | [calibrationApi.js:29](src/services/usersApi/calibrationApi.js#L29) | Confirmed (code); size unknown | XS | Low | One fewer request per panel open |
| PERF-12 | P2 | Panel-level re-render on every grid edit | 15 panels | Suspected | M–L | Medium | Lower INP on editing |
| PERF-13 | P2 | antd DatePicker/Select/Input on the first dashboard (~200 KB gz of antd) | EngineeringDashboard and others | Confirmed | M | Low | Smaller first screen; needs a design decision |
| PERF-14 | P3 | Profile cache not primed at login; redundant `getProfile()` calls | [Login.jsx](src/pages/auth/Login/Login.jsx), panels | Confirmed | XS | Very low | −1 request after login |
| PERF-15 | P3 | POST used for a permission read clears the master cache | [spareInstrumentApi.js:19](src/services/usersApi/spareInstrumentApi.js#L19) | Confirmed | XS (frontend) / needs backend | Low | Minor |
| PERF-16 | P3 | 1.2 s e-sign success hold | [CheckboxEsignModal.jsx:96](src/components/common/ESignModal/CheckboxEsignModal.jsx#L96) | Confirmed | XS | Product decision | Faster perceived completion |
| PERF-17 | P3 | Unused deps (`react-hook-form`, `zod`, React Query hook) and unused provider | package.json, [main.jsx](src/main.jsx) | Confirmed | XS | Very low | Hygiene only (no bundle effect except the RQ provider) |
| PERF-18 | P3 | No request cancellation on unmount | Pages | Confirmed | M | Low | Fewer wasted requests |

**Functional defects found in passing (not performance, not changed):**

- `navigate(\`/user/calibration-management-panel/${5}/${record.id}\`)` in 4 dashboards. Examples: [EngineeringDashboard.jsx:217](src/pages/user/Engineering/EngineeringDashboard.jsx#L217) and [UnCalibrationDashboard.jsx:217](src/pages/user/UnPlannedCalibration/UnCalibrationDashboard.jsx#L217). The route only defines `calibration-management-panel/:recordId`, so clicking a child record from these dashboards matches no route and shows an empty content area.
- `ProtectedRoute` redirects to `/not-authorized`, which does not exist, so the user ends up on `/404`.

## 15. Recommended solutions (per issue)

- **PERF-01 (version detection).**
  - Emit `version.json` (build hash + time) from a small Vite plugin or build script, and embed the same value via `define`.
  - In the layouts, check it on window `focus`, on route change, and every 5–10 min.
  - On mismatch, show a persistent, non-blocking banner: "A new version of CMMS is available. Save your work, then Reload."
  - Apply it automatically on the next route change only when no form is dirty; this needs a tiny global "dirty" flag set by `useUnsavedChanges`.
  - *Verify:* deploy twice to staging with a tab open; the banner appears within one focus or interval; no reload while a form is dirty.
- **PERF-02 / PERF-09 (headers).** Apply the header table in §5.4 on the frontend web server (Apache `.htaccess` / nginx `location` blocks / IIS `web.config`) and in Cloudflare Cache Rules (bypass cache for HTML, respect origin for `/assets`). *Verify:* the `curl` commands in §19.
- **PERF-03 (safe chunk recovery).**
  - When a chunk fails and a form is dirty, do not reload. Show the "new version" banner and keep the current page.
  - When nothing is dirty, keep the single reload.
  - Always resolve to an error UI instead of a never-resolving promise when the user cancels.
  - *Verify:* unit test in `lazyPage.test.jsx` plus a manual staging deploy with a dirty Calibration panel open.
- **PERF-04.** Change the 9 `import X from` lines to `const X = lazyPage(() => import(...))`. *Verify:* `vite build` → shell graph about 135 KB gz; open each Unplanned route.
- **PERF-05.** Two options:
  - start loading the target area's chunk the moment `POST /login` is sent (`import("./UserRoutes")` in parallel with the request), so it is usually ready when the response arrives;
  - and/or render the Login page's own loading state ("Signing in…", button stays disabled) until navigation commits, and fire the toast after the shell mounts.

  Both keep the auth flow unchanged. *Verify:* the harness timings in §4. Target: login form gone ≤ 300 ms after the API response on a fast network.
- **PERF-06.**
  - When a token exists at startup, fire `getProfile()` and `import(UserRoutes|AdminRoutes)` **at module load in `main.jsx`**, in parallel, instead of inside an effect after first render.
  - The `ProtectedRoute` checks are unchanged; only the network work starts earlier.
  - Optional (needs security sign-off): render the header shell while `/profile` is in flight, hiding role-dependent content until it resolves.
  - *Verify:* waterfall in DevTools shows the profile and shell chunk overlapping.
- **PERF-07.**
  - Start prefetch only after the current page's data has loaded (or after `load` + idle), with concurrency 2.
  - Skip prefetch when `navigator.connection.saveData` is set or `effectiveType` is 2g/3g.
  - Prefetch the likely next pages first: the user's nav modules, then the panels.
- **PERF-08.** Backend: `'max_age' => 7200` in `config/cors.php`. Optionally serve the API same-origin (e.g. `/api` reverse-proxied on the frontend host); that removes preflights entirely.
- **PERF-10/12.** Introduce a memoised row component in `UserDynamicGrid` with a stable change handler (the same ref pattern `CalibrationGrid` already uses). Measure with the React Profiler before and after. Keep `computeCalibrationErrors` and the payload shape identical, and add snapshot tests of computed rows before refactoring.
- **PERF-11.** Wrap `getAllEquipmentData` in `cachedReques t("master-data:all-equipment", …, 60 s)`. The existing non-GET invalidation already covers freshness.
- **PERF-13.** Keep antd (design consistency), but stop loading DatePicker, Select and the icons on the landing dashboard until the filter panel is opened, or accept the cost. A design decision.
- **PERF-14–18.** As listed in §14; all small.

## 16. Phase-wise implementation roadmap

| Phase | What | Files | Depends on | Benefit | Risks | Testing | Rollback |
|---|---|---|---|---|---|---|---|
| **1. Caching and deploy reliability** | §5.4 headers; atomic deploy keeping old assets; `version.json` + update banner; safe chunk recovery (PERF-01/02/03/09) | Server config, deploy script, `vite.config.js`, `lazyPage.js`, layouts, `useUnsavedChanges.js` | Production team access (§19) | Eliminates the Ctrl+Shift+R problem; protects unsaved data | Wrong header rule caching HTML; banner too aggressive | Staging deploy with open tabs (clean and dirty); `curl` header checks; unit tests | Revert config / commit; old assets still present |
| **2. Auth and initialisation** | PERF-04, PERF-05, PERF-06, PERF-14 | `UserRoutes.jsx`, `AppRoutes.jsx`, `Login.jsx`, `main.jsx`, `AuthInitializer.jsx` | None (PERF-04 first, it is trivial) | Login → shell ~1–3 s faster on slow links | Auth regressions: wrong redirect, flash of protected UI | Login/logout as User and Admin, wrong role, expired token, deep link, 401 mid-session, two tabs | Single-commit revert per change |
| **3. API and server state** | PERF-08 (backend), PERF-11, PERF-15, PERF-18 | `config/cors.php` (backend), `calibrationApi.js`, `spareInstrumentApi.js` | Backend team for CORS | ~50 % fewer round trips | Stale equipment list (60 s, mitigated by invalidation) | Network tab request counts per page; save → reopen shows fresh data | Revert |
| **4. Rendering and state** | PERF-12 targeted, only where the profiler shows cost | Specific panels | Phase 5 measurements | Lower INP | Behaviour drift in big panels | React Profiler before/after; full workflow checklist | Revert per panel |
| **5. Grids, forms, checklists** | PERF-10 (`UserDynamicGrid` row memo); measure others | `UserDynamicGrid.jsx`, `SymbolicInput.jsx` | Real large record for profiling | Responsive readings entry | Calculation or payload changes | Snapshot tests of computed rows and save payload; manual calibration child flows | Revert |
| **6. Navigation smoothness** | PERF-07 smarter prefetch; PERF-16 (if product agrees); a "Signing in…" state | `lazyPage.js`, layouts, `CheckboxEsignModal.jsx` | Phase 2 | Stable first screen; snappier e-sign | Slower first navigation to rare pages | Harness under throttling; manual navigation | Revert |
| **7. Build and assets** | PERF-13; hash `public/` images by importing them; consider `manualChunks` for antd and react; remove unused deps | `vite.config.js`, components, `package.json` | Phase 1 (cache headers) | Smaller, better-cached bundles | Chunk graph changes → more requests | `vite build` size diff; smoke test all routes | Revert |
| **8. Regression and production verification** | Run the §18 checklist on staging, then production; collect RUM (web-vitals → backend log) if allowed | — | All | Evidence that targets are met | — | §17 criteria | — |

## 17. Performance acceptance criteria (targets, not guarantees)

| Metric | Target | Baseline (lab, throttled) |
|---|---|---|
| Users see the new version after deploy without a hard refresh | 100 % on next navigation/reload; open tabs notified within ≤ 10 min or on focus | Not met |
| Unsaved data lost due to an update or reload | 0 | Possible (RC-6) |
| Login API success → login form gone | ≤ 300 ms (fast network), ≤ 1.5 s (Slow-4G + 4× CPU) | 380 ms / ~3.0–3.3 s |
| Login → dashboard table | ≤ 2.5 s (Slow-4G + 4× CPU, mocked API) | 5.9–9.8 s |
| JS needed for first user screen | ≤ 330 KB gz | 431 KB gz |
| LCP (deep link, logged in) | ≤ 2.5 s on a typical office connection | 6.2 s throttled lab |
| INP on grid typing / buttons | ≤ 200 ms | Not measured (needs real data) |
| CLS | ≤ 0.1 | ≤ 0.003 (met) |
| Click feedback | Visual response ≤ 100 ms | Not systematically measured |
| Duplicate API requests | 0 without reason | 1 known (profile after login) |
| Round trips per API call | 1 | 2 |

## 18. Regression risks and testing strategy

- **Automated:** keep the 81 existing tests green. Add tests for `lazyPage` dirty-form behaviour, the version-check banner, the `getAllEquipmentData` cache, and `UserDynamicGrid` computed rows and payload snapshots.
- **Manual workflow checklist:**
  - login/logout for User and Admin;
  - deep links and refresh on every module dashboard;
  - create, save and stage-move in Calibration Planner and Child, Preventive Planner and Maintenance, Addendum ×3, Unplanned ×2;
  - e-signature;
  - attachments, reports and certificates;
  - audit pages;
  - idle logout with a dirty form;
  - 401 mid-session;
  - two tabs with different users;
  - staging deploy with clean and dirty tabs open.
- **Performance regression:** keep the DevTools-protocol harness (see note below) and rerun after each phase against `vite build` output, comparing with §6.
- **Risky areas:** auth bootstrap (Phase 2), calculation grids (Phase 5), chunk recovery (Phase 1).

> The measurement harness used for this audit (`measure.mjs`, `closure.mjs`) lives in the session scratch directory, not in the repository. If you want it kept, it should be added under e.g. `scripts/perf/` in the implementation phase.

## 19. Missing production information and verification requests

Please ask the production / infrastructure team for:

1. **Frontend URL and hosting stack:** Apache, nginx, IIS or a static host, and whether Cloudflare proxies the frontend host.
2. **Output of:**
   ```bash
   curl -sI https://<frontend-host>/
   curl -sI https://<frontend-host>/user/engineering-dashboard
   curl -sI https://<frontend-host>/assets/<any-current-js-file>.js
   curl -sI https://<frontend-host>/assets/does-not-exist.js
   ```
   Look for `Cache-Control`, `Expires`, `ETag`, `Last-Modified`, `Age`, `cf-cache-status`, and whether the last request returns a real 404 or the SPA HTML.
3. **Cloudflare:** Cache Rules / Page Rules, "Browser Cache TTL", "Always Online", and any "Cache Everything" rule on the frontend host.
4. **Deploy procedure:** how `dist/` is uploaded, whether `assets/` is wiped, upload order, and whether there is a maintenance window.
5. **Backend:** Laravel `config/cors.php` (`max_age`), PHP-FPM/worker count, typical server time for `/user/get-calibration-planner-records`, record detail and `/user/all-equipment-masters` (payload size), and HTTP/2 or HTTP/3 status.
6. **Real-user context:** typical user network (plant Wi-Fi or VPN?), browser versions, low-end device models, and the largest real calibration readings table (rows × columns).
7. **Test credentials on a staging backend**, to measure INP on real grids and the real login → dashboard time.

## 20. Production readiness assessment

| Area | Rating | Comment |
|---|---|---|
| Deployment and caching reliability | **Not ready** | P0: no version detection, unverified HTML caching, unsafe chunk-reload with unsaved data |
| Startup / login performance | Needs work | Confirmed, mostly cheap fixes (PERF-04 is a 9-line change) |
| API efficiency | Needs backend change | CORS `max_age` doubles latency; otherwise reasonable |
| Rendering / grids | Acceptable, one hotspot | `UserDynamicGrid` needs profiling on real data |
| Correctness safeguards from previous work | Good | Request cache, guards, retry policy and double-submit lock verified |
| Test coverage | Basic | 81 unit tests; no end-to-end or authenticated tests |

**Recommended sequence:**

1. **PERF-04** (trivial, measurable win).
2. **Phase 1** caching headers and version banner, coordinated with the production team.
3. **PERF-08** CORS `max_age` (backend, one line).
4. **PERF-05/06** login and startup parallelisation.
5. Profile-driven grid work.

Implementation will not start until it is explicitly approved.
