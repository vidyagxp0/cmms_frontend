import { create } from "zustand";
import { isSafeToReload } from "./activityGuard";

/**
 * Deployed-version detection.
 *
 * Every production build gets a unique id (vite.config.js): it is compiled
 * into the bundle as import.meta.env.VITE_APP_BUILD_ID and written to
 * /version.json. Comparing the two tells an open tab that a newer build has
 * been deployed, without the user having to hard-refresh.
 *
 * Checks are cheap (a few bytes, `cache: "no-store"`), de-duplicated, skipped
 * while the tab is hidden or offline, and throttled.
 */

export const APP_VERSION = import.meta.env.VITE_APP_BUILD_ID || "dev";
export const VERSION_CHECK_ENABLED = APP_VERSION !== "dev";

const VERSION_URL = "/version.json";
const MIN_CHECK_INTERVAL_MS = 60 * 1000; // focus / navigation checks
const PERIODIC_CHECK_MS = 10 * 60 * 1000; // background check while visible
const REQUEST_TIMEOUT_MS = 8000;
const RELOAD_MARKER = "app_update_reload";
const RELOAD_MARKER_TTL_MS = 10 * 60 * 1000;

export const useUpdateStore = create(() => ({
    updateAvailable: false,
    latestVersion: null,
    // A reload was already tried for this version but the browser still
    // received the old build (stale HTML in a cache): stop auto-reloading.
    reloadDidNotHelp: false,
    dismissedVersion: null,
}));

let inFlight = null;
let lastCheckAt = 0;
let reloading = false;
let reloadPage = () => window.location.reload();

/** Test seam: jsdom cannot stub location.reload. */
export const __setReloadHandler = (fn) => { reloadPage = fn; };

const now = () => Date.now();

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

/**
 * Apply a known update at a natural break (route change), only when it is
 * safe and has not already failed to take effect.
 */
export const applyUpdateIfSafe = () => {
    const { updateAvailable, reloadDidNotHelp, latestVersion } = useUpdateStore.getState();
    if (!updateAvailable || reloadDidNotHelp) return false;
    if (reloadAlreadyAttempted(latestVersion)) return false;
    if (!isSafeToReload()) return false;
    reloadToLatest();
    return true;
};

let monitorStarted = false;

/** Start focus / visibility / online / periodic checks. Idempotent. */
export const startVersionMonitor = () => {
    if (monitorStarted || !VERSION_CHECK_ENABLED || typeof window === "undefined") return () => {};
    monitorStarted = true;
    evaluateReloadOutcome();

    const onFocus = () => { checkForUpdate(); };
    const onVisible = () => { if (!document.hidden) checkForUpdate(); };
    const onOnline = () => { checkForUpdate({ force: true }); };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    const interval = setInterval(() => { if (!document.hidden) checkForUpdate({ force: true }); }, PERIODIC_CHECK_MS);

    return () => {
        monitorStarted = false;
        window.removeEventListener("focus", onFocus);
        document.removeEventListener("visibilitychange", onVisible);
        window.removeEventListener("online", onOnline);
        clearInterval(interval);
    };
};

/** Test helper. */
export const __resetVersionState = () => {
    inFlight = null;
    lastCheckAt = 0;
    reloading = false;
    monitorStarted = false;
    useUpdateStore.setState({ updateAvailable: false, latestVersion: null, reloadDidNotHelp: false, dismissedVersion: null });
};
