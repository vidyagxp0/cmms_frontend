# CMMS — Production Optimization Report

**Scope:** Implements the findings of [CMMS_PRODUCTION_PERFORMANCE_AUDIT.md](CMMS_PRODUCTION_PERFORMANCE_AUDIT.md) (PERF-01 to PERF-18) in the frontend.
**Branch:** `Optimization`, based on commit `12c9489`. All changes are uncommitted in the working tree.
**Date:** 2026-12-11

> **Read this first: what was and was not verified.** Every measurement below comes from **production builds served locally**, with the cache headers recommended for production, in headless Chrome. The API was **mocked** at a fixed latency.
> **Nothing was measured on the production servers with an authenticated session**, because no production access was available. Server caching, CDN and backend CORS were **not** changed; they are listed under [External blockers](#9-external-blockers-and-exact-resolution-steps) with exact instructions.

---

## 1. Executive summary

| Area | Result (median of 3 runs, slow profile: 150 ms RTT, 1.6 Mbps, 4× CPU) |
|---|---|
| **Login → dashboard table** | **5086 → 2344 ms** (−54 %); slowest run 5357 → 2686 ms |
| **Login screen gone after "Log in"** | **3399 → 719 ms** (−79 %). The login form no longer stays on screen while the app loads |
| **Opening a link directly (cold cache)**: header / table | **4668 → 3379 ms** / **5800 → 4570 ms** |
| **Background downloads in the 12 s after login** | **88 files / 503 KB → 40 files / 170 KB** |
| **New deployments** | Open tabs detect a new build and move to it **without Ctrl + Shift + R**. Rehearsed end to end: 14 of 14 checks pass |
| **Unsaved data during an update** | Update is **held** while a form is dirty, an e-signature dialog is open or a save is in progress. Rehearsed in a real browser: typed data survives |
| **Missing chunk after a deployment** | Recovers onto the new build. **No white screen, no endless skeleton, no reload loop** |
| **Calibration readings grid** | Re-renders per keystroke: **20 / 100 / 200 → 2 / 2 / 2** (10 / 50 / 100 rows). All calculation and payload regression tests unchanged |
| **API requests** | 0 duplicates (unchanged). 3 instrument-master endpoints now share **one** cached request. A read-only permission POST no longer wipes the master-data cache |
| **Tests** | **114 / 114 pass** (was 81). Production build succeeds. 0 console errors in the measured flows (baseline also 0) |

**Readiness: ready for staged production rollout**, with two conditions. (1) Apply the server cache headers from §9.1; until then, *new sessions* can still receive a stale `index.html` from browser or CDN caches. Open tabs detect the update either way and tell the user if a reload did not help. (2) Run the production smoke checklist in §11.

**Not a success claim:** bundle size is reported only as supporting evidence. Every claimed improvement above is a measured timing, request count or render count.

---

## 2. How measurements were taken

| Item | Setting |
|---|---|
| Builds | **Baseline:** `12c9489` (HEAD) built unmodified. **Final:** the working tree. Both built with `vite build` |
| Server | [scripts/perf/serve.mjs](scripts/perf/serve.mjs): `index.html`/SPA routes `no-cache` + ETag; `/assets/*` `max-age=31536000, immutable`; `version.json` `no-store`; real 404 for missing assets |
| Browser | Headless Chrome via DevTools Protocol, new profile per run ([scripts/perf/measure.mjs](scripts/perf/measure.mjs)) |
| API | Mocked in the browser: 300 ms per GET/POST, 150 ms per OPTIONS (preflight). This matches the production behaviour measured in the audit (two round trips per call) |
| Profiles | **Slow:** 150 ms RTT, 1.6 Mbps down, 4× CPU slowdown. **Fast:** no throttling |
| Runs | 3 runs per build per profile, **baseline and final run back to back in the same session**. Reported as **median / slowest**, never best |
| Bundle | [scripts/perf/bundle-graph.mjs](scripts/perf/bundle-graph.mjs): static-import closure of an entry (what must download before it can render) |
| Deployment | [scripts/perf/deploy-rehearsal.mjs](scripts/perf/deploy-rehearsal.mjs): two real builds, files swapped under a live tab |

Scenario definitions:
- **coldLogin:** first visit to `/login`, empty cache.
- **warmLogin:** reload of `/login`.
- **login:** fill the form and submit; times are measured from submit.
- **background:** traffic in the 12 s after the dashboard is usable.
- **warmReload:** F5 on the dashboard.
- **coldDeepLink:** open `/user/engineering-dashboard` with an empty cache and an existing session.
- **navigation:** in-app switch to the Preventive Planner dashboard.

---

## 3. Before / after measurements

### 3.1 Slow profile (150 ms RTT, 1.6 Mbps, 4× CPU) — median / slowest, ms unless noted

| Metric | Baseline | Final | Change |
|---|---|---|---|
| **login → login form gone** | 3399 / 3586 | **719 / 986** | **−79 %** |
| **login → dashboard table** | 5086 / 5357 | **2344 / 2686** | **−54 %** |
| login → URL changed | 528 / 574 | 574 / 590 | +46 (see note 1) |
| login → "Login successful" toast | 596 / 697 | 1094 / 1274 | by design (note 1) |
| login: API calls / duplicates | 4 / 0 | 4 / 0 | = |
| login: JS downloaded after submit | 70 files / 334 KB | **0 files / 0 KB** | preloaded while typing (note 2) |
| **coldDeepLink header** | 4668 / 4674 | **3379 / 3396** | **−28 %** |
| **coldDeepLink table** | 5800 / 5968 | **4570 / 5354** | **−21 %** |
| coldDeepLink JS | 81 files / 458 KB | 61 files / 339 KB | −26 % |
| coldDeepLink JS heap | 22 MB | 18 MB | −4 MB |
| coldDeepLink TBT | 161 / 332 | 440 / 955 | **worse** (note 3) |
| coldDeepLink LCP | 1440 / 1476 | 3928 / 3956 | not comparable (note 4) |
| warmReload header | 1341 / 1378 | 1179 / 1731 | −12 % median |
| warmReload table | 1904 / 2218 | 1675 / 2316 | −12 % median, slowest +98 |
| warmReload API calls / duplicates | 3 / 0 | 3 / 0 | = |
| **background requests (12 s after login)** | 89 | **40** | **−55 %** |
| **background JS** | 503 KB | **170 KB** | **−66 %** |
| background TBT | 40 / 61 | 7 / 43 | better |
| coldLogin form visible | 2397 / 2469 | 2464 / 2820 | noise (note 5) |
| warmLogin form visible | 762 / 881 | 826 / 858 | noise (note 5) |
| navigation to another dashboard | 52 / 112 | 74 / 242 | both instant, already cached |

### 3.2 Fast profile (no throttling) — median / slowest

| Metric | Baseline | Final |
|---|---|---|
| login → form gone | 708 / 732 | **512 / 517** |
| login → table | 1525 / 1541 | **1325 / 1341** |
| coldDeepLink header / table | 872 / 1364 | 878 / 1367 (=) |
| warmReload header / table | 861 / 1343 | 846 / 1345 (=) |
| background JS | 503 KB | **311 KB** |
| console errors in the full flow | 0 | 0 |

On a fast, unthrottled machine page timings were already close to the API latency floor. The gains are concentrated where users actually suffer: slow networks and slow CPUs.

**Notes**
1. **The toast moved on purpose.** Before, "Login successful" appeared while the login form was still on screen for another ~3 s. Now the button changes immediately to "Log in..." and then "Opening workspace...", and the toast appears when the workspace replaces the login screen. "URL changed" now happens after the workspace code is ready; the navigation waits for at most 8 s.
2. While the user types credentials, the browser downloads the code of the last-used workspace in the background (the User workspace on a first visit). This is **code only**: no API call and no rendering of protected screens. That is why coldLogin/warmLogin show more JS files (34–69 files, about 200 KB) and why login itself needs no download. It is skipped on Save-Data and 2G.
3. **TBT regression on the cold deep link.** The profile request and the workspace/dashboard code now load **in parallel** rather than one after the other. The same parsing work is compressed into a shorter window, which produces more long tasks under 4× CPU throttling. The user still sees the header ~1.3 s and the table ~1.2 s sooner. No input is possible during this window: the auth check is still running, as before.
4. **The LCP numbers are not comparable.** The browser recorded that the baseline's "largest paint" was the logo on the full-screen auth loading screen (1.7 s), while the real header appeared only at ~4.7 s. The final build no longer shows that long loading screen, so LCP lands on the header logo. Header and table times are the meaningful metrics.
5. **Within run-to-run noise.** In an earlier measurement session the same comparison came out the other way (coldLogin 2736 → 2643 ms, i.e. the final build was faster), so these differences are not a consistent regression.

### 3.3 Bundle (supporting evidence only), gzip

| Must download before rendering | Baseline | Final |
|---|---|---|
| App entry (every page) | 118 KB | 116 KB |
| Login page | 162 KB | 160 KB |
| **User workspace shell** | **419 KB** (71 files) | **134 KB** |
| **First user screen (shell + Engineering dashboard)** | **431 KB** | **319 KB** |
| Admin workspace | 130 KB | 128 KB |

The entry chunk gained about 5 KB gz (update manager, activity guard, network tracker). Removing the unused React Query provider took 7 KB gz off it (§4, PERF-17). Without that removal the entry would be 123 KB.

### 3.4 Calibration readings grid (`UserDynamicGrid`)

| Rows in grid | Symbolic inputs re-rendered per keystroke, before | After |
|---|---|---|
| 10 | 20 | **2** |
| 50 | 100 | **2** |
| 100 | 200 | **2** |

Measured by [UserDynamicGrid.regression.test.jsx](src/components/common/DataTable/UserDynamicGrid.regression.test.jsx), with the real grid and a counting wrapper around the real `SymbolicInput`. Before the change, typing in one cell re-rendered every input of every row (2 × n). Now only the edited row re-renders. The work per keystroke is constant regardless of table size.

---

## 4. Implemented optimizations: root cause → solution

### Phase 1 — Deployment version management and safe chunk recovery (PERF-01, PERF-03)

| Root cause (audit) | Solution |
|---|---|
| RC-1: open tabs never learned about new deployments | Each build gets an id (`CMMS_BUILD_ID` or a timestamp + random suffix), compiled into the app and written to `/version.json`. [appVersion.js](src/app/update/appVersion.js) checks `version.json?t=…` with `cache: "no-store"`: on tab focus, when the tab becomes visible, when back online, every 10 min, and on in-app navigation. Checks are throttled to 1/min and de-duplicated, and skipped when offline or hidden. |
| RC-3: chunk-retry reload ignored unsaved data and could hang on the skeleton | [activityGuard.js](src/app/update/activityGuard.js) tracks **blockers** (dirty forms via `useUnsavedChanges`, open e-signature dialogs) and **pending write requests** (counted in the Axios interceptors). A reload happens only when nothing is blocking. |
| | **Applying an update:** on the next in-app navigation, if safe, the tab reloads onto the new build at the URL the user is going to. If unsafe, a banner ([UpdateManager.jsx](src/app/update/UpdateManager.jsx)) explains why ("save or discard your changes first"), and "Update now" stays disabled until it is safe. |
| | **Before reloading**, the HTML is re-fetched with `cache: "reload"` so a stale browser copy is replaced. A per-version marker (sessionStorage, 10 min) prevents reload loops. If the reload still lands on the old build (stale CDN), the banner says so and tells the user to close all CMMS tabs. It does **not** loop. |
| | **Chunk failures** ([lazyPage.js](src/routes/lazyPage.js)) are classified as *update* (new version deployed: reload if safe, otherwise banner), *offline*, or *network* (one automatic retry after 800 ms). Downloads time out after 45 s. Every failure ends in a readable error screen with **Try again**, which re-downloads the screen ([ErrorBoundary.jsx](src/components/common/ErrorBoundary/ErrorBoundary.jsx)), never in an endless skeleton. |

### Phase 2 — Lazy route imports and controlled prefetching (PERF-04, PERF-07)

| Root cause | Solution |
|---|---|
| RC-2: 9 Unplanned pages imported eagerly into the user shell | Converted to `lazyPage` in [UserRoutes.jsx](src/routes/UserRoutes.jsx). User shell 419 → 134 KB gz. |
| Admin and User code in one top-level graph | [workspaces.js](src/routes/workspaces.js): Admin workspace, User workspace, Login and NotFound are separate chunks. A user never downloads admin code, and the reverse. |
| RC-4: "prefetch all pages" after 2.5 s competed with the current screen | Replaced by **targeted prefetch**: pages of the **same module** first (e.g. its panel/create/audit pages), then the module dashboards. It starts only after the current screen's API calls and chunk downloads have been quiet for 1.2 s, runs at idle time with 2 downloads at a time (1 on 3G), is paused while the tab is hidden, is disabled on Save-Data/2G, and the queue is **replaced** on every page change. Measured: background traffic −55 % requests, −66 % bytes. |

### Phase 3 — Login, navigation and startup (PERF-05, PERF-06, PERF-14)

| Root cause | Solution |
|---|---|
| Login stayed painted for ~3 s after success | [Login.jsx](src/pages/auth/Login/Login.jsx): the workspace code is preloaded while the user types (idle time) and in parallel with the login request. After a successful login the button reads "Opening workspace...". Navigation happens as soon as the code is ready (at most 8 s), and the toast is shown when the workspace replaces the login screen. A double-submit guard was added. Token storage, the payload and error handling are unchanged. |
| Sequential startup waterfall on reload or deep link | [main.jsx](src/main.jsx): with an existing session, the profile request and the workspace code (plus the landing dashboard's code when the URL is the landing route) start **before the first render, in parallel**. `AuthInitializer` awaits the same shared profile request, and `ProtectedRoute` still validates before anything protected renders. |
| Profile requested again on the first panel open | The profile is **warmed in the background 3 s after login**, only if the same session is still active. It is not *primed* from the login payload, because the login response does not guarantee the fields the profile screens read (email, salutation, created_at). Priming could have shown incomplete data. |

### Phase 4 — API requests and caches (PERF-11, PERF-15)

| Root cause | Solution |
|---|---|
| `getAllEquipmentData()` uncached on 19 create/panel pages; the same endpoint was fetched by several functions | `getAllInstrumentMasters` in [workflowCommonApi.js](src/services/usersApi/workflowCommonApi.js) is one cached request (60 s TTL, de-duplicated) to the **same endpoint, method and response**. `getAllMasterDepartments` and `getAllEquipmentData` ([calibrationApi.js](src/services/usersApi/calibrationApi.js)) delegate to it. The backend was checked: the endpoint returns the same list for every user (no per-user filtering). Any successful write still clears the cache. |
| A read-only permission check sent as POST cleared all master-data caches | [spareInstrumentApi.js](src/services/usersApi/spareInstrumentApi.js) passes `skipCacheInvalidation: true` (a client-side option; nothing extra is sent). The backend was checked: `checkSpareInstrumentRecordPermission` performs no writes. Same URL, method and empty body. |
| Cache keys were scoped only by login type | [requestCache.js](src/services/requestCache.js): keys now include a non-reversible fingerprint of the session token. Cached data can never be served to a different session, even if a cache clear were missed. |

### Phase 5 — Grid rendering (PERF-10)

[UserDynamicGrid.jsx](src/components/common/DataTable/UserDynamicGrid.jsx):
- Rows are rendered by a memoized `GridRow`. The field renderer was **moved verbatim** to module scope; it now reads units, toggles and handlers from a context object instead of closures.
- The column list (including "Error in &lt;unit&gt;" titles) and the header units are **value-stable**: they change only when a unit or toggle actually changes, not on every keystroke.
- Handlers are stable wrappers over a ref to the latest handlers, so `handleCellChange`/`handleSplitChange` (and therefore the `errorIn` calculation and the `onChange` payload) are untouched.
- Markup, classes and the disabled/read-only logic are identical.

### Phase 6 — Interaction smoothness

The grid change above is the evidence-backed interaction fix. I reviewed `backdrop-blur` (11 uses, all on modals and overlays) and `transition-all`, but **did not change them**: there is no measurement showing they cause jank, and the brief forbids cosmetic or speculative changes. The 1.2 s e-signature success hold was reviewed and left untouched (PERF-16, needs approval).

### Phase 7 — Build and assets (PERF-17)

- The unused React Query provider was removed from [main.jsx](src/main.jsx), along with two dead modules from the initial project setup: `src/app/providers/queryClient.js`, and `src/hooks/useCalibrations.js`, which imported a module that does not exist. Before removal I checked for direct, indirect, dynamic, test and config references and found none. Effect: **−24 KB raw / −7 KB gz on the entry chunk every page loads**. The runtime effect is below measurement noise.
- Removed the unused `import { required } from "zod/mini"` in `InstrumentCalibrationGrid.jsx`. **No bundle effect**: it was already tree-shaken. This is cleanup only.
- **No `manualChunks`.** Measurements did not show a chunking problem that justified it.
- `package.json` still lists `@tanstack/react-query`, `react-hook-form` and `zod`. None is imported by the app any more. Removing them requires `npm uninstall` (a lockfile change) and has **no runtime effect**, so it is left as a follow-up (§10).

---

## 5. Version-management behaviour (what users will experience)

| Situation | Behaviour |
|---|---|
| New build deployed, user's tab open, no unsaved work | On the next navigation inside CMMS, the tab reloads onto the new build at the screen the user was opening. Session, token and URL are kept. |
| New build deployed, user has unsaved changes or an open e-signature dialog | Nothing reloads. A banner reads: "A new version of CMMS is available. Save or discard your changes first; the update is applied automatically when you leave this page." "Update now" is disabled. |
| A save request is in flight | Banner: "...ready to install as soon as your current save finishes." No reload until the request completes. |
| User opens a screen whose code was removed by the deployment | The app confirms with `version.json` that a new build exists, then reloads onto it if safe (once per version). Otherwise it shows "A newer version of the application is available" with a reload button. |
| Temporary network failure loading a screen | One automatic retry. Then "This screen could not be downloaded" with **Try again**. |
| Offline | "You appear to be offline" with **Try again**. |
| Reload did not help (stale CDN or browser cache) | No loop. The banner tells the user to close all CMMS tabs and reopen, and to contact IT if it persists. |
| Development (`npm run dev`) | Version checking is off (build id `dev`). |

---

## 6. Explicit verification checklist

| Requirement | Verified how | Result |
|---|---|---|
| New deployment detected without Ctrl + Shift + R | Rehearsal scenario 1: build A open, build B deployed, in-app navigation → tab is on B | **Pass** (lab) |
| Safe updates without losing unsaved data | Rehearsal scenario 3: text typed into Create Instrument, new build deployed, tab focused → banner, no reload, text intact, "Update now" disabled. Unit tests cover e-sign blockers, pending writes and multiple forms | **Pass** (lab) |
| No infinite skeleton or reload loops | Rehearsal scenario 2 (old chunks deleted → recovers once onto the new build). Unit tests: persistent failure → error screen; already-attempted version → no second reload; stale-HTML detection | **Pass** |
| Immediate visual feedback during login | Button switches to "Log in..." on submit, then "Opening workspace..." after authentication (code review + component flow) | **Pass** |
| No unnecessary delay between authentication and dashboard | Login form gone 3399 → 719 ms; table 5086 → 2344 ms (slow profile) | **Pass** |
| Reduced dashboard loading time | Deep link table 5800 → 4570 ms; login table −54 %; warm reload −12 % median | **Pass**, but warm-reload slowest +98 ms (§3.1) |
| Controlled background prefetching | Background 503 → 170 KB; unit tests for queue scope, Save-Data and queue replacement | **Pass** |
| No unnecessary or duplicate API requests | 0 duplicates in every scenario; login 4 calls, reload 3 calls (= baseline); shared instrument-master request (unit test) | **Pass**. One deliberate deferred profile request 3 s after login (§4) |
| Smooth grid editing | Per-keystroke re-renders 2 × n → 2 (unit-measured) | **Pass** (lab). Real-record profiling pending (§11) |
| Smooth scrolling, tab switching, navigation | In-app navigation 52–74 ms (instant, both builds); scrolling and tab switching were not changed and not separately measured | **Not regressed by any change**, not separately measured |
| Responsive buttons, modals, dropdowns, forms | These components were not modified, except e-sign modals (one blocker hook) and Login (button label) | **No change**, not separately measured |
| Business logic, calculations, permissions, e-signatures, payloads unchanged | Grid regression tests (`errorIn` calculations, split fields, add-row keys, read-only, Unplanned column set, exact payloads); API tests (same URLs, methods, bodies); auth/permission/e-sign code untouched apart from the blocker hook | **Pass** |
| No new console errors | Console errors and uncaught exceptions captured across the full measured flow: 0 (baseline 0) | **Pass** |
| No memory leaks | All listeners and intervals have cleanups; the prefetch queue is bounded and cleared on workspace unmount; deep-link heap 22 → 18 MB | **No leak observed** (lab) |
| No functional regressions | 114 / 114 tests; production build; rehearsal 14 / 14 | **Pass** |

---

## 7. Test results

| Suite | Result |
|---|---|
| Full Vitest suite | **18 files, 114 tests, all pass** (baseline: 81 tests) |
| New: [appVersion.test.js](src/app/update/appVersion.test.js) | 11 tests: detection, throttle and de-duplication, offline/hidden, failure handling, reload refusal when blocked or writing, once per version, stale-HTML stop |
| Rewritten: [lazyPage.test.jsx](src/routes/lazyPage.test.jsx) | 13 tests: lazy rendering, targeted prefetch scope, shared download, Save-Data, queue replacement, retry, persistent failure → error screen, Try again, offline, deployment reload when safe, no reload with unsaved work, no repeat reload. Replaces the old tests of the removed `prefetchAllPages`/`withChunkRetry` |
| New: [UserDynamicGrid.regression.test.jsx](src/components/common/DataTable/UserDynamicGrid.regression.test.jsx) | 9 tests: exact payload after editing, `errorIn` on hydration, add-row keys, split master / split both, read-only emits nothing, Unplanned columns, render cost at 10/50/100 rows. **The 6 behaviour tests were written and passed against the unmodified grid first.** |
| New: [apiOptimizations.test.js](src/services/apiOptimizations.test.js) | 6 tests: one shared instrument-master request with the same response, no cross-session cache reuse, token-scoped keys, writes still invalidate, permission POST keeps cache and body, write tracking |
| Production build | `vite build` succeeds; emits `version.json` |
| Deployment rehearsal | **14 / 14 checks pass** on the final builds |
| ESLint (changed files vs their HEAD versions) | No new rule categories except: `react-hooks/preserve-manual-memoization` in `UserDynamicGrid` (lint-only; HEAD already reports it for this component; the React Compiler is not in the build) and `no-undef` for browser/Node globals (`window`, `setTimeout`, `localStorage`…). The ESLint config declares no globals, a pre-existing configuration issue that also affects HEAD |

---

## 8. Exact files modified

**Modified (22):**
`vite.config.js`, `src/main.jsx`, `src/App.jsx`, `src/routes/AppRoutes.jsx`, `src/routes/UserRoutes.jsx`, `src/routes/AdminRoutes.jsx`, `src/routes/lazyPage.js`, `src/routes/lazyPage.test.jsx`, `src/components/layout/UserLayout/UserLayout.jsx`, `src/components/layout/AdminLayout/AdminLayout.jsx`, `src/components/common/ErrorBoundary/ErrorBoundary.jsx`, `src/components/common/ESignModal/ESignModal.jsx`, `src/components/common/ESignModal/CheckboxEsignModal.jsx`, `src/components/unSavedChange/useUnsavedChanges.js`, `src/components/common/DataTable/UserDynamicGrid.jsx`, `src/pages/auth/Login/Login.jsx`, `src/pages/user/FieldInstrumentCalibration/InstrumentCalibrationGrid.jsx` (unused import only), `src/services/api.js`, `src/services/requestCache.js`, `src/services/usersApi/workflowCommonApi.js`, `src/services/usersApi/calibrationApi.js`, `src/services/usersApi/spareInstrumentApi.js`

**Added:**
`src/app/update/appVersion.js`, `src/app/update/activityGuard.js`, `src/app/update/UpdateManager.jsx`, `src/app/update/appVersion.test.js`, `src/app/prefetch/networkActivity.js`, `src/routes/workspaces.js`, `src/components/common/DataTable/UserDynamicGrid.regression.test.jsx`, `src/services/apiOptimizations.test.js`, `scripts/perf/serve.mjs`, `scripts/perf/measure.mjs`, `scripts/perf/bundle-graph.mjs`, `scripts/perf/deploy-rehearsal.mjs`

**Deleted (dead code, confirmed unreferenced):** `src/app/providers/queryClient.js`, `src/hooks/useCalibrations.js`

**Not changed:** the backend repository (it has someone else's uncommitted change in `routes/api.php`; left untouched). There are also no changes to API contracts, payloads, field keys, route paths or parameters, auth/role/permission checks, e-signature flows, audit trails, or Calibration/PM calculations.

---

## 9. External blockers and exact resolution steps

### 9.1 Production cache headers for the frontend host (PERF-02, PERF-09) — **Blocked: hosting configuration not in the repository**

The repository contains no server configuration, and the frontend hosting stack (Apache / nginx / IIS / static host, behind Cloudflare or not) was not available to me. **I have not changed or verified it.** Until it is set, open tabs still detect new builds (`version.json` is fetched with `no-store` and a cache-busting query). But a *brand-new* tab can receive a stale `index.html` from the browser or CDN cache, and the stale-reload banner will then ask the user to close their tabs.

Required headers:

| Path | Header |
|---|---|
| `/index.html` and every SPA fallback (`/`, `/login`, `/user/*`, `/admin/*`) | `Cache-Control: no-cache` (keep ETag/Last-Modified) |
| `/assets/*` (hashed files) | `Cache-Control: public, max-age=31536000, immutable` |
| `/version.json` | `Cache-Control: no-store` |
| Other `public/` files (`*.png`, `*.jpg`) | `Cache-Control: public, max-age=3600, must-revalidate` |
| Missing `/assets/*` file | Real **404**, not the SPA HTML |

**Apache (`.htaccess` in the deployed `dist/`, needs `mod_headers` + `mod_rewrite`):**
```apache
<IfModule mod_headers.c>
  <FilesMatch "\.html$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
  <If "%{REQUEST_URI} =~ m#^/assets/#">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </If>
  <Files "version.json">
    Header set Cache-Control "no-store"
  </Files>
</IfModule>
RewriteEngine On
RewriteCond %{REQUEST_URI} ^/assets/ [OR]
RewriteCond %{REQUEST_FILENAME} -f [OR]
RewriteCond %{REQUEST_FILENAME} -d
RewriteRule ^ - [L]
RewriteRule ^ /index.html [L]
```

**nginx:**
```nginx
location = /index.html   { add_header Cache-Control "no-cache"; }
location = /version.json { add_header Cache-Control "no-store"; }
location /assets/        { add_header Cache-Control "public, max-age=31536000, immutable"; try_files $uri =404; }
location /               { try_files $uri /index.html; add_header Cache-Control "no-cache"; }
```

**IIS (`web.config`):** add a URL Rewrite rule that sends non-file requests (excluding `^assets/`) to `/index.html`. Set `<clientCache cacheControlMode="UseMaxAge" cacheControlMaxAge="365.00:00:00" />` plus `Cache-Control: public, max-age=31536000, immutable` via `<location path="assets">`, `no-cache` for `index.html`, and `no-store` for `version.json`.

**Cloudflare (if it proxies the frontend):**
- Caching → Configuration → *Browser Cache TTL* = **"Respect Existing Headers"**.
- Make sure no "Cache Everything" rule covers HTML.
- Add a Cache Rule "Bypass cache" for `/version.json`, `/` and `/index.html`.
- Purge the cache after every deployment.

**Verification commands** (replace `<frontend>` with the frontend host):
```bash
curl -sI https://<frontend>/                          | grep -iE "cache-control|etag|cf-cache-status"
curl -sI https://<frontend>/user/engineering-dashboard | grep -iE "cache-control|content-type"
curl -sI "https://<frontend>/version.json"            | grep -iE "cache-control|cf-cache-status"
curl -sI https://<frontend>/assets/$(curl -s https://<frontend>/ | grep -o 'index-[^"]*\.js' | head -1) | grep -i cache-control
curl -s  -o /dev/null -w "%{http_code}\n" https://<frontend>/assets/does-not-exist.js   # expect 404
```
Expected: `no-cache` on HTML; `no-store` on `version.json`; `max-age=31536000, immutable` on assets; `404` for the missing asset.

### 9.2 CORS preflight caching (PERF-08) — **Blocked: backend change**

Measured in the audit: the production API answers every preflight with `Access-Control-Max-Age: 0`, so each API call costs **two** round trips (~0.5 s warm, 1.5–4.8 s cold from the test workstation). **This cannot be fixed in the frontend, and I make no claim that it is fixed.** The backend has no `config/cors.php`, so Laravel's default (`max_age => 0`) applies.

Exact change in `cmms_backend` (keeps every current security setting; only adds preflight caching):
```bash
php artisan config:publish cors
```
Then in `config/cors.php`, change only:
```php
'max_age' => 7200,
```
All other values keep the framework defaults currently in effect: `paths` `['api/*', 'sanctum/csrf-cookie']`, `allowed_methods` `['*']`, `allowed_origins` `['*']`, `allowed_headers` `['*']`, `supports_credentials` `false`. Then run `php artisan config:cache`. Browsers cap the value (Chrome at 7200 s, Firefox at 86400 s).

Verify:
```bash
curl -si -X OPTIONS https://cmms-shilpa-api.mydemosoftware.com/api/login \
  -H "Origin: https://<frontend>" -H "Access-Control-Request-Method: POST" \
  -H "Access-Control-Request-Headers: content-type,authorization" | grep -i access-control-max-age
# expect: Access-Control-Max-Age: 7200
```
Also check that Cloudflare does not strip the header. Alternative with zero preflights: serve the API same-origin (reverse-proxy `/api` on the frontend host). That is an infrastructure decision.

### 9.3 Authenticated production measurement — **Blocked: no production access**

No real-user production numbers are claimed. To verify after deployment (Chrome DevTools, Network "Fast 4G" + CPU 4×, "Disable cache" off):
1. Log in. Record the time from clicking **Log in** to the dashboard table being visible; expect the login form to disappear within ~1 s of the response.
2. Network tab: no duplicate requests; `all-equipment-masters` fetched once across opening several panels within 60 s.
3. Deploy a new build with a tab open, then click any menu item → the tab reloads onto the new build (check `/version.json` vs the loaded `index-*.js`).
4. With unsaved text in a create form, deploy again → banner shown, no reload, text kept.
5. Open a calibration record with 30+ readings rows. React Profiler: typing in one cell re-renders one row.

---

## 10. Remaining issues and items requiring approval

### 10.1 Functional defects found (presented for approval — **not changed**)

| Defect | Location | Effect | Suggested fix (needs approval) |
|---|---|---|---|
| Navigation to `/user/calibration-management-panel/${5}/${recordId}` | `EngineeringDashboard.jsx:217`, `AddendumPreventivePlannerDashboard.jsx:217`, `UnCalibrationDashboard.jsx:217`, `FieldInstrumentPlannerDashboard.jsx:323` | The route is `calibration-management-panel/:recordId` (one parameter), so this path matches no route → Not Found | Use the route's real parameter. Needs product confirmation of the intended record id |
| `ProtectedRoute` redirects to `/not-authorized`, but no such route exists | `ProtectedRoute.jsx:65` | Unauthorized users see the generic Not Found page | Add a "Not authorized" page/route. This changes authorization UX, so it needs approval |

### 10.2 Deferred or not justified

| Item | Why |
|---|---|
| PERF-16 — 1.2 s e-signature success hold (`CheckboxEsignModal.jsx:100`) | Product/compliance decision; left unchanged as instructed |
| PERF-13 — antd DatePicker/Select/Input on the first dashboard (~200 KB gz of antd) | Replacing them changes the UI's look; needs a design decision |
| PERF-12 — panel-level re-render per grid edit | The dominant per-cell cost is now constant (2 renders per keystroke). No measurement shows the remaining panel render matters; needs profiling on a real record first |
| PERF-18 — request cancellation on unmount | Measured 0 duplicate or wasted requests in every flow. No evidence of harm, and changing 30+ pages carries risk without benefit |
| `package.json` cleanup (`@tanstack/react-query`, `react-hook-form`, `zod`) | Now unreferenced. No runtime effect; requires `npm uninstall` and a lockfile change. Do it in a separate housekeeping commit |
| Cold deep-link TBT increase (§3.1 note 3) | A side effect of parallel startup during the auth check; header and table are still faster. Monitor in production |
| ESLint configuration lacks browser globals | Pre-existing; add `globals.browser` in `eslint.config.js` in a separate change |

---

## 11. Deployment instructions

1. **Build**
   ```bash
   npm ci
   CMMS_BUILD_ID=$(git rev-parse --short HEAD)-$(date +%Y%m%d%H%M) npm run build
   ```
   (`CMMS_BUILD_ID` is optional; without it a timestamp id is generated.) Check that `dist/version.json` exists.
2. **Atomic upload order:** upload `dist/assets/*` first, then other static files, then **`index.html` and `version.json` last**.
3. **Keep the previous build's `assets/` for at least 7 days.** Do not delete the directory before uploading. Stale tabs can then still load old screens, and recovery is only needed after cleanup.
4. Apply the cache headers from §9.1 (once), and purge the CDN cache after each deployment.
5. Run the verification commands in §9.1 and the smoke checks in §9.3.
6. Optional: `node scripts/perf/deploy-rehearsal.mjs <old dist> <new dist>` reproduces the deployment checks locally.

## 12. Rollback

- **Code rollback:** all changes are in the working tree of branch `Optimization`; nothing is committed. To roll back after a release, redeploy the previous build using the same atomic order (assets first, `index.html`/`version.json` last).
- **Open tabs during a rollback:** they see a different `version.json` and move to the rolled-back build by the same safe rules: never with unsaved work, and once per version, so no loop.
- **Rolling back to a build older than this change (no `version.json`):** the version check treats a missing file as "unknown", and nothing happens.
- **Backend CORS change (§9.2):** set `'max_age' => 0` or delete `config/cors.php`, then run `php artisan config:cache`.

---

## 13. Final status: PERF-01 to PERF-18

| ID | Issue | Status | Evidence / note |
|---|---|---|---|
| PERF-01 | Open tabs never learn about new deployments | **Implemented and verified** | Rehearsal scenario 1 (lab, production build). Also depends on PERF-02 for brand-new tabs |
| PERF-02 | `index.html` likely heuristically cached | **Blocked by external dependency** | Hosting/CDN configuration not available; exact config and checks in §9.1 |
| PERF-03 | Chunk-retry reload ignores unsaved data; can hang on skeleton | **Implemented and verified** | Rehearsal scenarios 2 and 3; 24 unit tests |
| PERF-04 | 9 eager imports bloat the user shell | **Implemented and verified** | Shell 419 → 134 KB gz; login JS after submit 334 KB → 0 |
| PERF-05 | Login stays painted after success | **Implemented and verified** | Form gone 3399 → 719 ms (slow), 708 → 512 ms (fast) |
| PERF-06 | Sequential startup waterfall | **Implemented and verified** | Deep-link header 4668 → 3379 ms, table 5800 → 4570 ms |
| PERF-07 | Prefetch-all contends with the current page | **Implemented and verified** | Background 89 → 40 requests, 503 → 170 KB |
| PERF-08 | CORS preflight not cached | **Blocked by external dependency** | Backend `config/cors.php` change in §9.2; not fixable in frontend |
| PERF-09 | No long-term caching policy for hashed assets | **Blocked by external dependency** | Server configuration (§9.1); the build already produces content-hashed files |
| PERF-10 | `UserDynamicGrid` re-renders all cells per keystroke | **Implemented and verified** | 20/100/200 → 2/2/2 renders per keystroke; payload and calculation tests unchanged. Real-record check in §9.3 |
| PERF-11 | `getAllEquipmentData` uncached on 19 pages | **Implemented and verified** | One shared cached request (unit test). Payload size in production still unknown (SR-4) |
| PERF-12 | Panel-level re-render on every grid edit | **Not justified by measurements** | Per-cell cost removed by PERF-10; no evidence the remaining panel render is material |
| PERF-13 | antd components on the first dashboard | **Deferred for explicit approval** | Requires a UI/design decision |
| PERF-14 | Profile cache not primed; redundant `getProfile()` | **Implemented and verified** | Warmed in the background 3 s after login (not primed: login payload lacks profile fields); later panel opens use the cache |
| PERF-15 | POST permission read clears master cache | **Implemented and verified** | `skipCacheInvalidation`, unit-tested; same URL, method and body. A backend GET endpoint would be cleaner (optional) |
| PERF-16 | 1.2 s e-sign success hold | **Deferred for explicit approval** | Left unchanged as instructed |
| PERF-17 | Unused deps and provider | **Implemented and verified** | Provider + dead modules removed (−7 KB gz entry); unused zod import removed (no bundle effect). `package.json` cleanup is a follow-up (§10.2) |
| PERF-18 | No request cancellation on unmount | **Not justified by measurements** | 0 duplicate/wasted requests measured in all flows |
