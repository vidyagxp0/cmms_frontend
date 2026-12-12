import { createElement, lazy, useEffect } from "react";
import {
    APP_VERSION,
    VERSION_CHECK_ENABLED,
    checkForUpdate,
    fetchDeployedVersion,
    reloadAlreadyAttempted,
    reloadToLatest,
    useUpdateStore,
} from "../app/update/appVersion";
import { isSafeToReload } from "../app/update/activityGuard";
import { isNetworkBusy, msSinceNetworkActivity, networkFinished, networkStarted, onNetworkIdle } from "../app/prefetch/networkActivity";

/**
 * Route-level code splitting with safe failure recovery and targeted prefetch.
 *
 * `lazyPage(() => import("..."), { group, kind, prefetch })` behaves like
 * React.lazy, plus:
 *
 *  - Failure recovery. When a page chunk fails to load the cause is classified:
 *      * "update"  - a newer build is deployed and this chunk no longer exists.
 *                    Reload into the new build ONLY when no unsaved work or
 *                    write request exists, and only once per version.
 *      * "offline" - the browser is offline.
 *      * "network" - temporary failure; retried once automatically.
 *    Any failure ends in a ChunkLoadError shown by the page ErrorBoundary,
 *    never in an endless skeleton. "Try again" re-imports the chunk.
 *
 *  - Targeted prefetch. When a page mounts, pages of the same module (same
 *    `group`, e.g. its panel / create / audit pages) and then the module
 *    dashboards (`kind: "dashboard"`) are downloaded in the background, but
 *    only after the current screen has finished loading, a few at a time,
 *    while the tab is visible, and not on Save-Data or 2G connections.
 *    Everything else loads on demand.
 */

const CHUNK_TIMEOUT_MS = 45000;
const RELOAD_GRACE_MS = 10000;
const RETRY_DELAY_MS = 800;
const QUIET_PERIOD_MS = 1200;

const entries = [];

export class ChunkLoadError extends Error {
    constructor(kind, cause) {
        super(
            kind === "update"
                ? "A newer version of the application is available."
                : kind === "offline"
                    ? "You appear to be offline."
                    : "This screen could not be downloaded."
        );
        this.name = "ChunkLoadError";
        this.kind = kind;
        this.cause = cause;
    }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withTimeout = (promise, ms) =>
    Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error("Chunk load timed out")), ms)),
    ]);

/** One shared, de-duplicated download per page. A failure is not cached. */
const loadEntry = (entry) => {
    if (!entry.promise) {
        networkStarted();
        entry.promise = withTimeout(Promise.resolve().then(entry.factory), CHUNK_TIMEOUT_MS)
            .then((module) => {
                entry.loaded = true;
                return module;
            })
            .catch((error) => {
                entry.promise = null;
                throw error;
            })
            .finally(networkFinished);
    }
    return entry.promise;
};

/** Load for rendering: classify failures and recover safely. */
export const loadWithRecovery = async (entry) => {
    try {
        return await loadEntry(entry);
    } catch (error) {
        if (typeof navigator !== "undefined" && navigator.onLine === false) {
            throw new ChunkLoadError("offline", error);
        }

        if (VERSION_CHECK_ENABLED) {
            const deployed = await fetchDeployedVersion();
            if (deployed && deployed !== APP_VERSION) {
                useUpdateStore.setState({ updateAvailable: true, latestVersion: deployed });
                if (isSafeToReload() && !reloadAlreadyAttempted(deployed)) {
                    const reloading = await reloadToLatest({ target: deployed });
                    // Give the browser time to unload. If it did not (e.g. a
                    // "leave site?" dialog was cancelled), fall through to the
                    // recovery screen instead of hanging on a skeleton.
                    if (reloading) await sleep(RELOAD_GRACE_MS);
                }
                throw new ChunkLoadError("update", error);
            }
        }

        // Same build (or version unknown): treat as a temporary network error.
        await sleep(RETRY_DELAY_MS);
        try {
            return await loadEntry(entry);
        } catch (retryError) {
            throw new ChunkLoadError(navigator.onLine === false ? "offline" : "network", retryError);
        }
    }
};

const makeLazy = (entry) => lazy(() => loadWithRecovery(entry).catch((error) => {
    entry.failed = true;
    throw error;
}));

export const lazyPage = (factory, { prefetch = true, group = null, kind = "page" } = {}) => {
    const entry = { factory, prefetch, group, kind, promise: null, loaded: false, failed: false };
    entry.Lazy = makeLazy(entry);
    entries.push(entry);

    function LazyPage(props) {
        useEffect(() => {
            if (entry.prefetch) notifyPageActive(entry);
        }, []);
        return createElement(entry.Lazy, props);
    }
    LazyPage.preload = () => loadEntry(entry);
    LazyPage.__entry = entry;
    return LazyPage;
};

/**
 * Called by the error boundary's "Try again": React.lazy caches a rejected
 * load forever, so failed pages get a fresh lazy component.
 */
export const resetFailedPages = () => {
    entries.forEach((entry) => {
        if (entry.failed) {
            entry.failed = false;
            entry.promise = null;
            entry.Lazy = makeLazy(entry);
        }
    });
};

/* ───────────────────────── Targeted prefetch ───────────────────────── */

let queue = [];
let active = 0;
let activeEntry = null;
let scheduled = false;
let disposeIdleWaiter = null;

const connectionPolicy = () => {
    const conn = typeof navigator !== "undefined" ? navigator.connection : undefined;
    if (!conn) return { allowed: true, concurrency: 2, dashboards: true };
    if (conn.saveData) return { allowed: false };
    const type = conn.effectiveType || "4g";
    if (type === "slow-2g" || type === "2g") return { allowed: false };
    if (type === "3g") return { allowed: true, concurrency: 1, dashboards: false };
    return { allowed: true, concurrency: 2, dashboards: true };
};

const idle = (fn) => {
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
        window.requestIdleCallback(fn, { timeout: 4000 });
    } else {
        setTimeout(fn, 200);
    }
};

const pump = () => {
    scheduled = false;
    const policy = connectionPolicy();
    if (!policy.allowed || queue.length === 0) return;
    if (typeof document !== "undefined" && document.hidden) return; // resumes on visibilitychange
    if (isNetworkBusy() || msSinceNetworkActivity() < QUIET_PERIOD_MS) {
        schedulePump(QUIET_PERIOD_MS);
        return;
    }
    while (active < policy.concurrency && queue.length) {
        const entry = queue.shift();
        if (entry.loaded || entry.promise) continue;
        active += 1;
        loadEntry(entry)
            .catch(() => {
                // A missing chunk usually means a new deployment; let the
                // version checker confirm it. The page still loads on demand.
                checkForUpdate({ force: true });
            })
            .finally(() => {
                active -= 1;
                schedulePump(0);
            });
    }
};

const schedulePump = (delay = 0) => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => idle(pump), delay);
};

/** Build the prefetch queue for the page that just became active. */
export const notifyPageActive = (entry) => {
    if (activeEntry === entry) return;
    activeEntry = entry;
    const policy = connectionPolicy();
    if (!policy.allowed) {
        queue = [];
        return;
    }
    const pendingFilter = (e) => e !== entry && e.prefetch && !e.loaded && !e.promise;
    const sameModule = entry.group ? entries.filter((e) => e.group === entry.group && pendingFilter(e)) : [];
    const dashboards = policy.dashboards
        ? entries.filter((e) => e.kind === "dashboard" && e.group !== entry.group && pendingFilter(e))
        : [];
    // Replacing the queue cancels work queued for the previous screen.
    queue = [...sameModule, ...dashboards];

    if (!disposeIdleWaiter) disposeIdleWaiter = onNetworkIdle(() => schedulePump(QUIET_PERIOD_MS));
    schedulePump(QUIET_PERIOD_MS);
};

if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden && queue.length) schedulePump(QUIET_PERIOD_MS);
    });
}

/** Drop all queued prefetch work (logout, workspace unmount). */
export const cancelPrefetch = () => {
    queue = [];
    activeEntry = null;
};

/** Test helpers. */
export const __prefetchQueue = () => queue.slice();
export const __resetLazyPages = () => {
    entries.length = 0;
    queue = [];
    active = 0;
    activeEntry = null;
    scheduled = false;
};
