import { create } from "zustand";
import { isSafeToReload } from "./activityGuard";
import { isNetworkBusy } from "../prefetch/networkActivity";

/**
 * Deployed-version detection and safe automatic update.
 *
 * Every production build gets a unique id (vite.config.js): it is compiled
 * into the bundle as import.meta.env.VITE_APP_BUILD_ID and written to
 * /version.json. Comparing the two tells an open tab that a newer build has
 * been deployed, without the user having to hard-refresh.
 *
 * When checked: shortly after start-up, when the tab gets focus or becomes
 * visible again, when the browser comes back online, every
 * VITE_VERSION_CHECK_INTERVAL_MS (default 5 min) while visible, on in-app
 * navigation (throttled) and when a code chunk fails to load. Checks are a
 * few bytes (`cache: "no-store"`), de-duplicated, throttled to one a minute,
 * and skipped while hidden or offline. API calls never trigger a check.
 *
 * Other open CMMS tabs are told about a detected version over a
 * BroadcastChannel, so they do not each have to discover it.
 *
 * Applying an update reloads the page, so it happens only when nothing can be
 * lost:
 *   - at a natural break (route change), or at start-up (stale cached HTML);
 *   - or automatically once the user has been idle for VITE_UPDATE_IDLE_MS
 *     (default 60 s);
 * and in every case only when no form is dirty, no save / workflow move /
 * e-signature / upload / report download is in flight (activityGuard). The
 * automatic (idle / start-up) path additionally requires that no dialog is
 * open, no request is in flight, and the user has not typed into any field
 * on the current screen (covers forms and grids that do not register as dirty).
 * Each version is attempted once (sessionStorage marker), so a reload that
 * does not bring the new build cannot loop.
 */

const msFromEnv = (value, fallback, min) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= min ? n : fallback;
};

export const APP_VERSION = import.meta.env.VITE_APP_BUILD_ID || "dev";
export const VERSION_CHECK_ENABLED = APP_VERSION !== "dev";

const VERSION_URL = "/version.json";
const MIN_CHECK_INTERVAL_MS = 60 * 1000; // focus / navigation checks
export const PERIODIC_CHECK_MS = msFromEnv(import.meta.env.VITE_VERSION_CHECK_INTERVAL_MS, 5 * 60 * 1000, 60 * 1000);
export const IDLE_UPDATE_MS = msFromEnv(import.meta.env.VITE_UPDATE_IDLE_MS, 60 * 1000, 10 * 1000);
const STARTUP_CHECK_DELAY_MS = 2500;
const IDLE_POLL_MS = 10 * 1000;
const REQUEST_TIMEOUT_MS = 8000;
const RELOAD_MARKER = "app_update_reload";
const RELOAD_MARKER_TTL_MS = 10 * 60 * 1000;
const CHANNEL_NAME = "cmms-app-version";

export const useUpdateStore = create(() => ({
    updateAvailable: false,
    latestVersion: null,
    // A reload was already tried for this version but the browser still
    // received the old build (stale HTML in a cache): stop auto-reloading.
    reloadDidNotHelp: false,
    dismissedVersion: null,
    // The user typed into a field on the current screen (reset on navigation).
    pageTouched: false,
}));

let inFlight = null;
let lastCheckAt = 0;
let reloading = false;
let reloadPage = () => window.location.reload();
let lastInteractionAt = Date.now();
let channel = null;

/** Test seam: jsdom cannot stub location.reload. */
export const __setReloadHandler = (fn) => { reloadPage = fn; };

const now = () => Date.now();

/* ───────────────────────── Version check ───────────────────────── */

const broadcast = (version) => {
    try { channel?.postMessage({ type: "deployed-version", version }); } catch { /* ignore */ }
};

/** Fetch the deployed build id. Returns null on any failure. */
export const fetchDeployedVersion = () => {
    if (inFlight) return inFlight;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => controller?.abort(), REQUEST_TIMEOUT_MS);
    inFlight = fetch(`${VERSION_URL}?t=${now()}`, {
        cache: "no-store",
        credentials: "same-origin",
        signal: controller?.signal,
        headers: { Accept: "application/json" },
    })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => (data && typeof data.version === "string" ? data.version : null))
        .catch(() => null)
        .finally(() => {
            clearTimeout(timer);
            inFlight = null;
        });
    inFlight.then((version) => { if (version) broadcast(version); });
    return inFlight;
};

const markUpdateAvailable = (version) => {
    const state = useUpdateStore.getState();
    if (state.updateAvailable && state.latestVersion === version) return;
    useUpdateStore.setState({ updateAvailable: true, latestVersion: version });
};

/**
 * Check for a newer deployment. Resolves to the deployed version when it
 * differs from the running one, otherwise null.
 * `force` bypasses throttling and the hidden-tab rule (still needs network).
 */
export const checkForUpdate = async ({ force = false } = {}) => {
    if (!VERSION_CHECK_ENABLED) return null;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
    if (!force) {
        if (typeof document !== "undefined" && document.hidden) return null;
        if (now() - lastCheckAt < MIN_CHECK_INTERVAL_MS) return null;
    }
    lastCheckAt = now();
    const deployed = await fetchDeployedVersion();
    if (deployed && deployed !== APP_VERSION) {
        markUpdateAvailable(deployed);
        return deployed;
    }
    return null;
};

/* ───────────────────────── Loop protection ───────────────────────── */

const readReloadMarker = () => {
    try {
        const raw = sessionStorage.getItem(RELOAD_MARKER);
        if (!raw) return null;
        const marker = JSON.parse(raw);
        if (!marker || now() - marker.at > RELOAD_MARKER_TTL_MS) return null;
        return marker;
    } catch {
        return null;
    }
};

/** True if a reload to `version` was already attempted recently. */
export const reloadAlreadyAttempted = (version) => readReloadMarker()?.target === version;

/**
 * Called once at startup: if we reloaded for an update but are still running
 * an older build, the HTML is being served from a cache. Do not reload again
 * (that would loop); the banner explains what to do instead.
 */
export const evaluateReloadOutcome = () => {
    const marker = readReloadMarker();
    try { sessionStorage.removeItem(RELOAD_MARKER); } catch { /* ignore */ }
    if (!marker) return;
    if (marker.target !== APP_VERSION) {
        useUpdateStore.setState({ updateAvailable: true, latestVersion: marker.target, reloadDidNotHelp: true });
        try { sessionStorage.setItem(RELOAD_MARKER, JSON.stringify(marker)); } catch { /* ignore */ }
    }
};

/* ───────────────────────── Safety checks ───────────────────────── */

/** A visible modal / dialog (e-signature, confirmation, picker...) is open. */
export const hasOpenDialog = () => {
    if (typeof document === "undefined") return false;
    const candidates = document.querySelectorAll('.ant-modal-wrap, [role="dialog"], [role="alertdialog"], [aria-modal="true"]');
    for (const el of candidates) {
        if (el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden") return true;
    }
    return false;
};

/** The user typed into a field on this screen: treat it as possibly unsaved. */
export const markPageTouched = () => {
    if (!useUpdateStore.getState().pageTouched) useUpdateStore.setState({ pageTouched: true });
};

/** A new screen was opened: whatever was typed on the previous one is gone. */
export const markNewScreen = () => {
    if (useUpdateStore.getState().pageTouched) useUpdateStore.setState({ pageTouched: false });
};

export const idleForMs = () => now() - lastInteractionAt;

/**
 * Reload into the latest build. Refuses (returns false) while any unsaved
 * work or write request exists. Refreshes the browser's cached copy of the
 * HTML first, so a heuristically cached index.html cannot bring back the old
 * build.
 */
export const reloadToLatest = async ({ target } = {}) => {
    if (reloading) return true;
    if (!isSafeToReload()) return false;
    reloading = true;
    const version = target || useUpdateStore.getState().latestVersion;
    try {
        sessionStorage.setItem(RELOAD_MARKER, JSON.stringify({ target: version, at: now() }));
    } catch { /* ignore */ }
    try {
        const refresh = (url) => fetch(url, { cache: "reload", credentials: "same-origin" }).catch(() => null);
        await Promise.race([
            Promise.all([refresh(window.location.href), refresh("/")]),
            new Promise((resolve) => setTimeout(resolve, 3000)),
        ]);
    } catch { /* ignore */ }
    // Last safety check: something may have become dirty while we waited.
    if (!isSafeToReload()) {
        reloading = false;
        return false;
    }
    reloadPage();
    return true;
};

const updatePending = () => {
    const { updateAvailable, reloadDidNotHelp, latestVersion } = useUpdateStore.getState();
    return updateAvailable && !reloadDidNotHelp && !reloadAlreadyAttempted(latestVersion);
};

/**
 * Apply a known update at a natural break (route change), only when it is
 * safe and has not already failed to take effect.
 */
export const applyUpdateIfSafe = () => {
    if (!updatePending()) return false;
    if (!isSafeToReload()) return false;
    reloadToLatest();
    return true;
};

/**
 * Apply a known update without any user action: only when the user has been
 * idle long enough (or `requireIdle` is false: right after start-up), nothing
 * is being saved, uploaded or downloaded, no request is in flight, no dialog
 * is open and nothing was typed on this screen.
 */
export const applyUpdateWhenIdle = ({ requireIdle = true } = {}) => {
    if (!updatePending()) return false;
    if (useUpdateStore.getState().pageTouched) return false;
    if (requireIdle && idleForMs() < IDLE_UPDATE_MS) return false;
    if (!isSafeToReload() || isNetworkBusy() || hasOpenDialog()) return false;
    reloadToLatest();
    return true;
};

/* ───────────────────────── Monitor ───────────────────────── */

let monitorStarted = false;

const INTERACTION_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"];

/** Start focus / visibility / online / periodic checks and idle updates. Idempotent. */
export const startVersionMonitor = () => {
    if (monitorStarted || !VERSION_CHECK_ENABLED || typeof window === "undefined") return () => {};
    monitorStarted = true;
    evaluateReloadOutcome();
    lastInteractionAt = now();

    const onFocus = () => { checkForUpdate(); };
    const onVisible = () => { if (!document.hidden) checkForUpdate(); };
    const onOnline = () => { checkForUpdate({ force: true }); };
    const onInteraction = () => { lastInteractionAt = now(); };
    const onFieldEdit = (event) => {
        const el = event.target;
        if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) markPageTouched();
    };
    // Vite fires this when a lazily loaded chunk or its CSS cannot be fetched,
    // typically because a new build replaced it. Not prevented: lazyPage's
    // recovery still runs; this only confirms the new version early.
    const onPreloadError = () => { checkForUpdate({ force: true }); };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("vite:preloadError", onPreloadError);
    INTERACTION_EVENTS.forEach((type) => window.addEventListener(type, onInteraction, { capture: true, passive: true }));
    document.addEventListener("input", onFieldEdit, true);
    document.addEventListener("change", onFieldEdit, true);

    if (typeof BroadcastChannel !== "undefined") {
        try {
            channel = new BroadcastChannel(CHANNEL_NAME);
            channel.onmessage = (event) => {
                const version = event?.data?.type === "deployed-version" ? event.data.version : null;
                if (typeof version === "string" && version && version !== APP_VERSION) markUpdateAvailable(version);
            };
        } catch { channel = null; }
    }

    // Start-up: catches HTML served from a stale cache. Nothing has been
    // entered yet, so a safe update is applied straight away.
    const startup = setTimeout(() => {
        checkForUpdate({ force: true }).then((found) => { if (found) applyUpdateWhenIdle({ requireIdle: false }); });
    }, STARTUP_CHECK_DELAY_MS);
    const periodic = setInterval(() => { if (!document.hidden) checkForUpdate({ force: true }); }, PERIODIC_CHECK_MS);
    const idle = setInterval(() => { applyUpdateWhenIdle(); }, IDLE_POLL_MS);

    return () => {
        monitorStarted = false;
        window.removeEventListener("focus", onFocus);
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("online", onOnline);
        window.removeEventListener("vite:preloadError", onPreloadError);
        INTERACTION_EVENTS.forEach((type) => window.removeEventListener(type, onInteraction, { capture: true }));
        document.removeEventListener("input", onFieldEdit, true);
        document.removeEventListener("change", onFieldEdit, true);
        try { channel?.close(); } catch { /* ignore */ }
        channel = null;
        clearTimeout(startup);
        clearInterval(periodic);
        clearInterval(idle);
    };
};

/** Test helpers. */
export const __resetVersionState = () => {
    inFlight = null;
    lastCheckAt = 0;
    reloading = false;
    monitorStarted = false;
    lastInteractionAt = now();
    useUpdateStore.setState({ updateAvailable: false, latestVersion: null, reloadDidNotHelp: false, dismissedVersion: null, pageTouched: false });
};
export const __setLastInteraction = (at) => { lastInteractionAt = at; };
