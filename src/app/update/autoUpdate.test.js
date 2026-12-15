import { describe, it, expect, vi, afterEach } from "vitest";

// Automatic (idle / start-up) updates, cross-tab notification, chunk-error
// hook and download tracking. Detection basics are in appVersion.test.js.

const load = async (version = "v1", env = {}) => {
    vi.resetModules();
    vi.stubEnv("VITE_APP_BUILD_ID", version);
    Object.entries(env).forEach(([k, v]) => vi.stubEnv(k, v));
    const update = await import("./appVersion");
    const guard = await import("./activityGuard");
    const network = await import("../prefetch/networkActivity");
    const reload = vi.fn();
    update.__setReloadHandler(reload);
    return { ...update, guard, network, reload };
};

const versionCalls = (fetchMock) => fetchMock.mock.calls.filter(([url]) => String(url).startsWith("/version.json")).length;

const respond = (version) => vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ version }) }));

const withUpdate = async (env) => {
    vi.stubGlobal("fetch", respond("v2"));
    const ctx = await load("v1", env);
    await ctx.checkForUpdate({ force: true });
    ctx.__setLastInteraction(Date.now() - 10 * 60 * 1000); // idle for 10 min
    return ctx;
};

describe("automatic update when idle", () => {
    afterEach(() => {
        vi.useRealTimers();
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        document.body.innerHTML = "";
    });

    it("defaults: checks every 5 minutes, idle after 60 s; both configurable", async () => {
        const a = await load();
        expect(a.PERIODIC_CHECK_MS).toBe(5 * 60 * 1000);
        expect(a.IDLE_UPDATE_MS).toBe(60 * 1000);
        const b = await load("v1", { VITE_VERSION_CHECK_INTERVAL_MS: "120000", VITE_UPDATE_IDLE_MS: "30000" });
        expect(b.PERIODIC_CHECK_MS).toBe(120000);
        expect(b.IDLE_UPDATE_MS).toBe(30000);
        // Nonsense or too-aggressive values fall back to the defaults.
        const c = await load("v1", { VITE_VERSION_CHECK_INTERVAL_MS: "500", VITE_UPDATE_IDLE_MS: "abc" });
        expect(c.PERIODIC_CHECK_MS).toBe(5 * 60 * 1000);
        expect(c.IDLE_UPDATE_MS).toBe(60 * 1000);
    });

    it("reloads an idle, clean tab", async () => {
        const { applyUpdateWhenIdle, reload } = await withUpdate();
        expect(applyUpdateWhenIdle()).toBe(true);
        await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    });

    it("does not reload while the user is active", async () => {
        const { applyUpdateWhenIdle, __setLastInteraction, reload } = await withUpdate();
        __setLastInteraction(Date.now() - 5000);
        expect(applyUpdateWhenIdle()).toBe(false);
        expect(reload).not.toHaveBeenCalled();
    });

    it("does not reload when something was typed on the screen, until the user navigates away", async () => {
        const { applyUpdateWhenIdle, markPageTouched, markNewScreen, reload } = await withUpdate();
        markPageTouched(); // e.g. a calibration reading typed into a grid that is not tracked as dirty
        expect(applyUpdateWhenIdle()).toBe(false);
        markNewScreen();
        expect(applyUpdateWhenIdle()).toBe(true);
        await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    });

    it("does not reload with a dirty form, an in-flight write, an in-flight request or an open dialog", async () => {
        const { applyUpdateWhenIdle, guard, network, reload } = await withUpdate();

        const release = guard.registerBlocker("unsaved-changes");
        expect(applyUpdateWhenIdle()).toBe(false);
        release();

        guard.writeStarted(); // save / approval / e-sign / upload / download
        expect(applyUpdateWhenIdle()).toBe(false);
        guard.writeFinished();

        network.networkStarted(); // e.g. a list still loading
        expect(applyUpdateWhenIdle()).toBe(false);
        network.networkFinished();

        const dialog = document.createElement("div");
        dialog.setAttribute("role", "dialog");
        dialog.getClientRects = () => [{ width: 100, height: 100 }];
        document.body.appendChild(dialog);
        expect(applyUpdateWhenIdle()).toBe(false);
        dialog.remove();

        expect(reload).not.toHaveBeenCalled();
        expect(applyUpdateWhenIdle()).toBe(true);
    });

    it("attempts each version only once (no reload loop)", async () => {
        const { applyUpdateWhenIdle, reload } = await withUpdate();
        expect(applyUpdateWhenIdle()).toBe(true);
        await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
        // Same page instance (e.g. reload blocked by a beforeunload prompt):
        // no second automatic attempt for the same version.
        expect(applyUpdateWhenIdle()).toBe(false);
    });

    it("typing into a field marks the screen as touched once the monitor runs", async () => {
        vi.stubGlobal("fetch", respond("v1"));
        const { startVersionMonitor, useUpdateStore } = await load();
        const stop = startVersionMonitor();
        const input = document.createElement("input");
        document.body.appendChild(input);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        expect(useUpdateStore.getState().pageTouched).toBe(true);
        stop();
    });

    it("checks once at start-up and applies a pending update straight away when safe", async () => {
        vi.useFakeTimers();
        const fetchMock = respond("v2");
        vi.stubGlobal("fetch", fetchMock);
        const { startVersionMonitor, reload } = await load();
        const stop = startVersionMonitor();
        try {
            expect(fetchMock).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(3000);
            expect(versionCalls(fetchMock)).toBe(1);
            await vi.advanceTimersByTimeAsync(3500); // reloadToLatest waits up to 3 s for the HTML refresh
            expect(reload).toHaveBeenCalledTimes(1);
            // Before reloading, the HTML is re-fetched bypassing the browser cache.
            expect(fetchMock.mock.calls.some(([, o]) => o?.cache === "reload")).toBe(true);
        } finally { stop(); }
    });

    it("periodic checks follow the configured interval and stop when the monitor stops", async () => {
        vi.useFakeTimers();
        const fetchMock = respond("v1");
        vi.stubGlobal("fetch", fetchMock);
        const { startVersionMonitor } = await load();
        const stop = startVersionMonitor();
        await vi.advanceTimersByTimeAsync(3000); // start-up check
        expect(versionCalls(fetchMock)).toBe(1);
        await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
        expect(versionCalls(fetchMock)).toBe(2);
        stop();
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(versionCalls(fetchMock)).toBe(2);
    });

    it("a Vite preload error triggers an immediate version check", async () => {
        vi.useFakeTimers();
        const fetchMock = respond("v2");
        vi.stubGlobal("fetch", fetchMock);
        const { startVersionMonitor, useUpdateStore } = await load();
        const stop = startVersionMonitor();
        try {
            window.dispatchEvent(new Event("vite:preloadError"));
            await vi.advanceTimersByTimeAsync(0);
            expect(versionCalls(fetchMock)).toBe(1);
            expect(useUpdateStore.getState()).toMatchObject({ updateAvailable: true, latestVersion: "v2" });
        } finally { stop(); }
    });
});

describe("cross-tab notification", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it("a version detected in one tab is announced to the others", async () => {
        const channels = [];
        class FakeChannel {
            constructor(name) { this.name = name; this.sent = []; channels.push(this); }
            postMessage(m) { this.sent.push(m); }
            close() {}
        }
        vi.stubGlobal("BroadcastChannel", FakeChannel);
        vi.stubGlobal("fetch", respond("v2"));
        const { startVersionMonitor, fetchDeployedVersion, useUpdateStore } = await load();
        const stop = startVersionMonitor();
        expect(channels).toHaveLength(1);
        expect(channels[0].name).toBe("cmms-app-version");

        await fetchDeployedVersion();
        expect(channels[0].sent).toContainEqual({ type: "deployed-version", version: "v2" });

        // Message from another tab.
        useUpdateStore.setState({ updateAvailable: false, latestVersion: null });
        channels[0].onmessage({ data: { type: "deployed-version", version: "v3" } });
        expect(useUpdateStore.getState()).toMatchObject({ updateAvailable: true, latestVersion: "v3" });

        // Own version, junk messages: ignored.
        useUpdateStore.setState({ updateAvailable: false, latestVersion: null });
        channels[0].onmessage({ data: { type: "deployed-version", version: "v1" } });
        channels[0].onmessage({ data: "garbage" });
        expect(useUpdateStore.getState().updateAvailable).toBe(false);
        stop();
    });
});
