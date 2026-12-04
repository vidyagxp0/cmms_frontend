# CMMS Frontend — Optimization, Visual Refinement & Stability Report

| | |
|---|---|
| **Date** | 2026-12-04 |
| **Baseline** | branch `config-changes`, HEAD `f949992`, clean working tree (no user changes present at start) |
| **Status** | Implemented and verified. All changes are **uncommitted**; nothing was committed, pushed or deployed |
| **Scope** | React frontend only. No backend, API, environment, route, prefetch or state-architecture changes |

---

## 1. Executive Summary

The work targeted actual, measured problems. Every change is small, local and reversible, and is backed by a test or a before/after measurement.

| Area | Result | Evidence |
|---|---|---|
| **CSS stability** (cause of the previous rollback) | Root cause found and removed. Disabled-field and scrollbar styles no longer depend on which pages happen to be loaded first. Identical computed styles before/after on every checked page, in dev and production, on direct load, in-app navigation, Back/Forward and hard refresh | Browser probes (§7) |
| **Typography consistency** | Inter now loads on every page. Before, it loaded only if the tab had passed through the Login page, so a refresh on any `/user/*` page fell back to the system font | Browser `document.fonts` check, screenshots |
| **Dashboard search typing (15 list pages)** | At 4× CPU slowdown, median keystroke latency fell from **105–137 ms to 63–82 ms**; table rows are no longer re-rendered on every keystroke | Browser measurement (§8), unit tests |
| **Calibration results grid** | Removed a quadratic (rows²) unit-parsing hotspot. Render cost now scales roughly linearly: 100 rows 5.4 s → 1.8 s and 200 rows ~16 s → 3.7–5.6 s (jsdom, relative) | Unit test + benchmark (§8) |
| **Duplicate list request in development** | Page/size changes no longer send each request twice | Unit test (fails on old code) |
| **Filter bar alignment (14 dashboards)** | Search box now 32 px / 14 px, matching the neighbouring Stage/Date controls (was 30 px / 12 px, offset 1 px) | Measured in browser |
| **Text contrast** | 22 small-text instances raised from 2.65–3.25:1 to ≥ 4.5:1 (WCAG AA), using darker shades of the **same hues** | Computed contrast |
| **Images** | Login background 1.85 MB → 176 kB; header logo 202 kB → 67 kB (no visible loss) | File sizes, visual check |
| **Accessibility** | Reduced-motion preference respected app-wide (applies only when the OS asks for it; spinners keep spinning) | CSS |
| **Build** | Production build passes with **0 warnings** (was 1). First-screen JS unchanged byte for byte; total JS +83 bytes | `vite build` |
| **Tests** | **81 / 81 pass** (was 69; +12 new regression tests) | `vitest run` |
| **API** | Identical API base URL, endpoints, request counts and payload code. No API/axios/env file touched | Bundle diff, mocked browser runs |

---

## 2. What Went Wrong Last Time (root-cause analysis)

The previous changes were discarded because of CSS and API problems. Both causes were identified before any new change was made.

1. **API failures.** The earlier change added a Vite dev proxy and switched the app's request base URL in development. The already-running dev server picked up the new application code but **not** the new `vite.config.js`, so the app called `localhost:5173/api/...`, which returned 404. *This time:* no proxy, no API configuration change of any kind.
2. **Missing CSS.**
   - `src/components/ui/disabledFields.css` (global styling for **all** disabled antd fields) and `ProcesStageTabs/Scrollerbar.css` (global scrollbar rules) are imported by only 20 and 24 files respectively.
   - **27 other screens rely on them without importing them.** Examples: Equipment, Equipment Master, Field Instrument and Spare panels, every Create page, `FormDisabledInput`, `UserDynamicGrid`.
   - Those screens were only styled because `UserRoutes.jsx` **eagerly imports the 7 Unplanned Preventive pages**, which import those CSS files.
   - Making those routes lazy and stopping dev prefetch removed that accidental global load, so disabled fields lost their styling.
   - *This time:* route loading and prefetch are untouched, and the dependency itself was made explicit (§4.1), so it can no longer break this way.

---

## 3. Original Baseline (HEAD `f949992`)

Measured on: Intel i5-8365U (4C/8T), 15.7 GB RAM, Windows 11, Chrome headless, 1366×768.
- **Method:** production preview of HEAD with **every `/api` request answered by an in-browser mock** (DevTools Fetch interception; no backend or production data involved).
- **Runs:** single runs unless stated; key comparisons were repeated and interleaved.

| Screen | Console errors | CLS | Web fonts loaded | Page h-scroll |
|---|---|---|---|---|
| Login | 0 | 0.003 | Inter, Plus Jakarta Sans | no |
| Engineering / Equipment dashboards | 0 | 0 | **none** | no |
| Calibration Planner panel / create | 0 | ≤ 0.006 | **none** | no |
| CMMS dashboard, Equipment panel, PM panel | 0 | ≤ 0.001 | **none** | no |
| Admin dashboard / Users | 0 | ≤ 0.002 | **none** | no |

| Metric | Baseline |
|---|---|
| First-screen JS | 378,696 B raw / 120.8 kB gzip |
| Total JS | 3,351,874 B (194 chunks) |
| Build warnings | 1 (CSS `@import` order) |
| Tests | 69 / 69 |
| Dashboard search typing, 4× CPU (median per key) | 105–137 ms |
| Form textarea typing, 4× CPU (median per key) | 49–73 ms |

---

## 4. Implemented Changes

### 4.1 CSS stability: explicit workspace styles

`src/components/layout/UserLayout/UserLayout.jsx`:
```diff
 import { prefetchAllPages } from "../../../routes/lazyPage";
+// Workspace-wide styles … (explanatory comment)
+import "../../ui/disabledFields.css";
+import "../../common/ProcesStageTabs/Scrollerbar.css";
```
- **What it does:** these two stylesheets already apply to every `/user/*` page today, through the accidental eager-import chain. Importing them in the layout keeps exactly the same result but makes it independent of route-loading details.
- **Unchanged:** the CSS files themselves, their load order (still after `index.css`), and the admin workspace, which did not have them before and still doesn't.
- **Verified:** identical computed styles and stylesheet order before/after (§7).

### 4.2 Typography: consistent Inter font

`index.html` now preloads **the exact stylesheet the Login page already injects** (same URL and weights: Inter 400/500/600, Plus Jakarta Sans), with `preconnect`.
- **Non-blocking** (`media="print" onload="this.media='all'"`): first paint is not delayed.
- **Result:** pages opened directly (refresh, bookmark, new tab) render the same Inter typography users already see after a normal login.
- **Login's own runtime injection is unchanged.**
- **Verified:** Inter loaded on all 10 measured screens (before: Login only). CLS unchanged (≤ 0.006).

`src/index.css`: removed two dead lines:
- a Manrope `@import` that was **already silently dropped** in both dev and production (the source of the build warning);
- a **duplicate** `@import "tailwindcss"`.

**Verified:** the compiled CSS differs only by one duplicated copy of Tailwind's `::placeholder` rule (241 bytes). The identical rule still applies, so styling is unchanged, and the build warning is gone.

### 4.3 Rendering: `DataTable` body memoisation (15 list dashboards)

`src/components/common/DataTable/DataTable.jsx`.
- **Problem:** typing in a dashboard's search box updates the page's state, and every row and cell of the table re-rendered on every keystroke although the table data had not changed.
- **Fix:** the table body markup is unchanged; it is wrapped in `useMemo`. It is rebuilt whenever **data, columns, sorting, filtering, row selection, column visibility or row-level props** change.
- **Applicability:** all 15 list dashboards already memoise their column definitions, so the optimization applies to all of them.
- **Safety check:** none of the column renderers read refs, storage or the clock, so cached rows can never show outdated content.

**Tests (`DataTable.test.jsx`):**
- No re-render on unrelated parent typing. This **fails on the original code**.
- Correct re-render on data, columns, sorting and selection changes, and on the empty state.

### 4.4 Duplicate pagination request in development

Same file. The page-change callback (which triggers the list API call) was called **inside a React state updater**, which StrictMode runs twice in development, so every page change sent two identical requests.
- **Change:** it is now called once, outside the updater, with identical values.
- **Production:** behaviour was already single-request and is unchanged.
- **Verified:** 2 tests, which **fail on the original code**.

### 4.5 Calibration results grid: quadratic hotspot removed

`src/components/common/DataTable/UserDynamicGrid.jsx`.
- **Problem:** every symbolic cell called `getSavedSymbol(fieldKey, rows)`, which parses **every row's** reading for that column, once per cell per render. That is O(rows²) regex parsing on every keystroke.
- **Fix:** the result is cached per field **for the current render only** (a fresh `Map` each render). It is a pure function, callers only read the result, and nothing can be stale across renders. Calculations, units, split fields and header symbols are untouched.

**Tests (`UserDynamicGrid.test.jsx`), the first tests ever for this component:**
- header symbol ON/OFF state;
- mixed-unit warning;
- error values (`0.5 °C`, `NA`, plain numbers);
- parse work scaling linearly.

The behaviour tests pass on **both** old and new code, which proves equivalence. The scaling test fails on the old code (ratio 3.84 = quadratic).

### 4.6 Dashboard filter-bar alignment (14 dashboards)

The search `Input` inline style changed from `height: "30px", fontSize: "12px"` to `height: "32px", fontSize: "14px"`. Nothing else changed: same widths, behaviour and placeholder.

Files:
- `AddendumCalibrationChildDashboard`, `AddendumPreventiveChildDashboard`, `AddendumPreventivePlannerDashboard`
- `ManagementDashorad`, `EngineeringDashboard`, `EquipDashboard`, `EquipmentMasterDashboard`
- `InstrumentCalibrationDashboard`, `FieldInstrumetsDashboard`
- `PreventiveMaintenanceDashboard .jsx`, `PreventivePlannerDashboard`
- `SpareInstrumentDashboard`, `UnCalibrationDashboard`, `UnPreventivePlannerDashboard`

**Measured result:** all filter controls are 32 px tall with 14 px text and share the same top edge.

### 4.7 Text contrast (WCAG AA) using the same hues

22 small-text (9–11 px) colour classes were raised to ≥ 4.5:1 contrast on white. Each was replaced only inside its exact class string; the same hex values elsewhere (icons, borders) are untouched.

| Before | After | Where |
|---|---|---|
| `#8A9691` (3.06:1) | `#6B7872` (4.61:1) | timestamp line in 4 master dashboards |
| `#98A19E` (2.65:1) | `#6D7874` (4.58:1) | "–" placeholders in 4 master dashboards |
| `#87918E` (3.25:1) | `#6E7774` (4.61:1) | CMMS dashboard section labels |
| `#7D958A` (3.21:1) | `#647B70` (4.56:1) | Admin dashboard labels |
| `#8AA097` (2.78:1) | `#637A71` (4.61:1) | Admin dashboard secondary text |

### 4.8 Asset optimisation

| File | Before | After | Notes |
|---|---|---|---|
| `public/cmms_bg.jpg` | 1,851 kB, 1536×1024 | **176 kB**, 1536×1024 | Re-encoded JPEG q82, same dimensions; shown under a dark overlay on Login |
| `public/vidyagxp_logo.png` | 202 kB, 1214×346 | **67 kB**, 640×182 | Largest display width is 220 px, so 640 px stays sharp on high-DPI screens; alpha preserved |

### 4.9 Reduced motion and unused import

- `src/index.css`: a global `prefers-reduced-motion` rule.
  - It applies only for users whose OS requests reduced motion.
  - Decorative animations and transitions become near-instant; end events still fire, so modals and dropdowns work normally.
  - `.animate-spin` and antd spinners keep spinning.
- `CalibrationPanel.jsx`: removed `import { number } from "zod"`, which was never used. In dev it forced a 447 kB pre-bundle and a **full page reload** the first time anyone opened a Calibration page ("optimized dependencies changed. reloading"). **Verified:** with a fresh cache that reload no longer happens.

---

## 5. Exact Modified Files

| File | Change |
|---|---|
| `index.html` | font stylesheet (non-blocking) |
| `src/index.css` | removed dead Manrope import and duplicate Tailwind import; reduced-motion rule |
| `src/components/layout/UserLayout/UserLayout.jsx` | explicit workspace CSS imports |
| `src/components/common/DataTable/DataTable.jsx` | memoised body; pagination callback outside updater |
| `src/components/common/DataTable/UserDynamicGrid.jsx` | per-render symbol cache |
| `src/pages/user/CalibrationPlanner/CalibrationPanel.jsx` | removed unused zod import |
| 14 dashboard files (§4.6) | search box height/font |
| `EquipDashboard`, `EquipmentMasterDashboard`, `FieldInstrumetsDashboard`, `SpareInstrumentDashboard`, `UserDashboard`, `admin/AdminDashboard/Dashboard` | contrast colours (also §4.6 for the first four) |
| `public/cmms_bg.jpg`, `public/vidyagxp_logo.png` | optimised images |
| `src/components/common/DataTable/DataTable.test.jsx` | **new**: 8 tests |
| `src/components/common/DataTable/UserDynamicGrid.test.jsx` | **new**: 4 tests |
| `docs/CMMS_FRONTEND_OPTIMIZATION_REPORT.md` | **new**: this report |

24 tracked files changed (+332 / −245 lines including comments), 2 test files and this report added. Line endings (CRLF) preserved.

**Not touched:** `vite.config.js`, `src/config/*`, `src/services/*` (axios instances, interceptors, endpoints), `.env*`, `package.json`/lockfile, routes, route loading and prefetch, `main.jsx`, StrictMode, auth/session code, workflow, payload or calculation logic.

---

## 6. API Contract Preservation

| Check | Result |
|---|---|
| API base URL compiled into the production bundle | **Identical to HEAD** (diff of extracted URLs) |
| Service/axios/config files | unchanged (not in diff) |
| API requests per screen (10 screens, mocked) | identical counts before/after (1/4/4/10/7/4/9/12/5/4) |
| Pagination request values | identical (unit test) |
| Request side effects | the only intentional difference is the removal of the **duplicated** dev-only page request (§4.4) |

---

## 7. CSS Stability Verification

A probe injects a disabled antd input and a `.custom-scrollbar` element, then reads computed styles.

| Scenario | Dev (working tree) | Production preview (working tree) |
|---|---|---|
| Direct load of a page that does **not** import `disabledFields.css` (`/user/equipment-panel/1`) | styled (`rgb(38,59,53)`, weight 600) | styled |
| In-app navigation → Equipment dashboard → Calibration create → CMMS dashboard | styled at every step | styled at every step |
| Browser Back ×4, Forward, hard reload | styled at every step | styled at every step |
| Before vs after computed values (equipment panel, calibration create, equipment dashboard, admin dashboard) | identical | identical, same stylesheet order (`index, disabledFields, Scrollerbar, DepartmentFilter`) |
| Admin workspace | unchanged (default antd disabled style, as before) | unchanged |

Dev-mode console output is identical to HEAD: the same pre-existing antd deprecation warnings (`maskClosable`, `popupClassName`) and a `useForm` warning. Production preview: **0 console errors** on all screens.

---

## 8. Performance Measurements (before → after)

| Measurement | Before | After | Conditions |
|---|---|---|---|
| Dashboard search typing, median per key | 105 / 137 ms | **63 / 82 ms** | Equipment dashboard, production preview, **4× CPU throttle**, 2 runs each |
| Same, normal CPU | 20.2–20.7 ms | 20.2–20.8 ms | ≈ frame time; no regression |
| `UserDynamicGrid` render, 50 rows | ~2.0 s | ~1.06 s | jsdom + React **dev** build (relative only), 2 runs |
| … 100 rows | ~5.4 s | ~1.8 s | same |
| … 200 rows | 15.8–16.7 s | 3.7–5.6 s | same |
| Unit parse calls, 20 → 40 rows | ×3.84 (quadratic) | < ×2.6 (linear) | unit test |
| List requests per page change (dev) | 2 | 1 | unit test |
| Page-load script time (3 routes, 3 interleaved runs each) | 586–1006 ms | 598–958 ms | no measurable change (within noise) |
| CLS (10 screens) | ≤ 0.007 | ≤ 0.006 | |
| Login cold transfer | ~2.44 MB | ~0.77 MB (estimated from the 1.67 MB image saving) | image size |
| First-screen JS | 378,696 B | 378,696 B | identical |
| Build warnings | 1 | 0 | |

*Mocked measurements show frontend behaviour only; they say nothing about real backend speed.* Only one dashboard's typing was measured in the browser. The `DataTable` change is shared by all 15 list dashboards, but their individual gains were not measured.

---

## 9. Responsive and Zoom Verification

Equipment dashboard, Calibration Planner panel and Admin Users, at **1280×720, 1366×768, 1440×900, 1536×864, 1920×1080 and 2560×1440**, and at 1366×768 with zoom **80, 90, 110, 125 and 150 %**. All 33 combinations were run before and after.
- **No page-level horizontal overflow** and **no console errors** in either version.
- Wide data tables keep their intentional internal horizontal scroll.
- **Visual review** (screenshots before/after: Login, Engineering, Equipment, CMMS dashboards, Calibration panel and create, Equipment and PM panels, Admin dashboard and users): the same layout and design identity, Inter applied consistently, filter controls aligned, and no clipped or overlapping content found.

Screenshots were captured to the session's temporary folder for review. They are not committed, to keep this report the single deliverable.

---

## 10. Tests and Build

| Command | Result |
|---|---|
| `npx vitest run` (from `C:\laragon\www\cmms_frontend`) | **15 files, 81 tests passed** (69 existing + 12 new) |
| `npm run build` (real `.env.production`) | pass, **0 warnings** |
| ESLint, changed files vs HEAD | no new findings (one fewer in `CalibrationPanel.jsx`) |
| Mutation checks | the new tests fail on the original code where they should (3 in `DataTable`, 1 in `UserDynamicGrid`) and pass on both versions for behaviour-equivalence cases |

**Known test-runner quirk (pre-existing):** running Vitest from a lowercase `c:/…` working directory (some Git Bash/VS Code terminals) makes all suites fail to load. Run from `C:\…`.

---

## 11. Skipped Optimisations (and why)

| Candidate | Reason skipped |
|---|---|
| Lazy-loading the 7 Unplanned Preventive routes | Changes route loading. It was part of the previous CSS breakage; §4.1 now makes it safe, but it needs your approval |
| Dev-only prefetch changes, Vite API proxy | Explicitly excluded |
| antd CSS-in-JS runtime cost (largest JS cost on panel load, ~285 ms at 1× CPU) | Changing antd's styling engine is a high CSS risk |
| Row-level memoisation of `UserDynamicGrid` | Large refactor of the business-critical calculation component; the safe hotspot fix (§4.5) captured the quadratic cost |
| Restyling animated blur effects | Idle cost could not be attributed to them by measurement; reduced-motion support added instead |
| "Showing 1 to 10 of 10 results" when the server reports more records | Existing pagination display behaviour, which must not change without approval |
| Fixing stale process IDs in `notificationRoutes.js`, hard-coded demo host in audit pages | Business/behaviour changes that need approval (see the earlier audit) |
| ESLint browser globals, dependency upgrades | Out of scope (configuration and dependency changes) |

---

## 12. Known Limitations and Unverified Workflows

- **No authenticated or real-backend testing.** Login, record create/update/save, workflow stage moves, approvals, child creation, e-signatures, reports, certificates, attachments and notifications were **not exercised end-to-end**. No changed file touches their code paths (save, workflow, API, auth), but this is verified by source inspection and tests only. Please run the checklist in §14 on a local or test backend.
- Browser measurements used mocked data (small payloads). Very large real datasets were not loaded.
- Low-end hardware was simulated with Chrome CPU throttling, not measured on a real device.
- Edge was not tested; it uses the same Chromium engine as the tested Chrome.

## 13. Backend-Dependent Performance (outside the frontend)

- The local API runs on `php -S` (one request at a time, ~0.5 s each, measured), so pages issuing several parallel requests queue on the backend in development.
- CORS preflights are not cached (`Access-Control-Max-Age: 0`) in dev and production, which adds a round trip per authenticated request.

These need backend or server configuration and were not touched.

---

## 14. Manual Verification Checklist (local or test backend)

1. Restart `npm run dev` after pulling these changes.
2. Log in (user and admin). Hard-refresh a `/user/*` page: text renders in Inter.
3. Open Equipment panel, Equipment Master panel and any Create page **directly by URL**: disabled fields are dark (`#263B35`, semi-bold).
4. On several dashboards, type in Search and change Stage/Dates: results and pagination behave as before; one request per page change in DevTools.
5. Calibration child: edit readings with symbol units and split readings; Error-in values, mixed-unit warning and save payload unchanged.
6. Select rows, sort columns, change page size on list tables.
7. Login page: background image and logos appear as before.
8. Optional: enable "Reduce motion" in Windows settings and confirm modals and dropdowns still open and close and spinners still spin.

## 15. Rollback

All changes are uncommitted and independent.
- **Everything:**
  `git restore index.html public/cmms_bg.jpg public/vidyagxp_logo.png src/`
  then delete the two new `*.test.jsx` files and this report.
- **Single item:**
  `git restore <file>` (§5). The image originals are in git history.

## 16. Remaining Recommendations

1. Approve making the 7 Unplanned Preventive routes lazy (route-table chunk 167 kB → ~36 kB); it is now CSS-safe thanks to §4.1.
2. Approve the business fixes from the audit (notification process IDs, demo-host attachment links, pagination "of N" text).
3. Backend: multi-worker local server; CORS `max_age`.
4. Add `globals.browser` to the ESLint config and resolve antd deprecation warnings (`maskClosable`, `popupClassName`).

---

## 17. Update — Branded loader for report / certificate tabs

**Request:** when **View Report** or **View Certificate** is clicked, show the same loader as the app's boot `AuthLoader` (instead of the plain spinner) while the document is generated.

**Implementation:**
- `src/components/ui/authLoaderTheme.js` (**new**): the AuthLoader's animation CSS, moved out of `AuthLoader.jsx` unchanged (verified byte-identical), plus the logo and company-name constants. `AuthLoader.jsx` imports it, so the boot screen is unchanged.
- `src/components/ui/reportLoaderHtml.js` (**new**): `buildReportLoaderHtml(kind)` returns a standalone HTML page of the same loader for the new tab. The tab is a plain document, so the Tailwind classes are written as plain CSS and the two status messages rotate with CSS, without JavaScript. It is a separate module so the first-screen bundle does not carry it.
  - `"report"`: "Generating report" / "Preparing your document"
  - `"certificate"`: "Loading certificate" / "Preparing your document"
  - `"audit"`: "Generating audit report" / "Preparing your document"
- **16 pages:** the old spinner HTML was replaced by `buildReportLoaderHtml(...)`. Only the loader was replaced: report fetching, the PDF/blob hand-off, the certificate list, the error pages and the pop-up-blocked alert are unchanged.
  - 15 dashboards: Addendum ×3, Calibration Management, Engineering, Equipment (report **and** certificate), Equipment Master, Instrument Calibration, Field Instrument Planner, Field Instruments, PM, PM Planner, Spare, Unplanned Calibration, Unplanned PM Planner.
  - The Calibration Planner audit page (`Audit.jsx`, audit report).

**Verification:**
- **Browser** (production preview, mocked API; real mouse click on the button; report response held open for 6 s):
  - Engineering *View Report*: tab title "Generating Report…", message rotates "Generating report" → "Preparing your document", logo loaded, then the tab switches to the PDF (`blob:`) as before.
  - Equipment *View Report*: same.
  - Equipment *View Certificate*: "Loading Certificate…", then the existing certificate result page.
- **Visual:** a screenshot of the tab compared with the real boot `AuthLoader` shows the same design, aligned within ~3 px.
- **Tests and build:** tests 81/81; build passes with 0 warnings; ESLint shows no new findings (146 = 146 on the 18 affected files).
- **Bundle:** first-screen JS 378,739 B (was 378,696 B); total JS ~21 kB **smaller** (16 duplicated HTML loaders removed).

**Rollback:** `git restore src/components/ui/AuthLoader.jsx src/pages` and delete the two new `src/components/ui/*` files.
