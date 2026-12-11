import { describe, it, expect, vi, afterEach } from "vitest";

const load = async (version = "v1") => {
    vi.resetModules();
    vi.stubEnv("VITE_APP_BUILD_ID", version);
    const update = await import("./appVersion");
    const guard = await import("./activityGuard");
    const reload = vi.fn();
    update.__setReloadHandler(reload);
    return { ...update, guard, reload };
};

const respond = (version) => vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ version }) }));

describe("app version detection", () => {
    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
        Object.defineProperty(document, "hidden", { value: false, configurable: true });
        Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    });

    it("is disabled in development builds", async () => {
        const fetchMock = respond("v2");
        vi.stubGlobal("fetch", fetchMock);
        const { checkForUpdate } = await load("dev");
        expect(await checkForUpdate({ force: true })).toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("detects a newer deployment and requests version.json without caching", async () => {
        const fetchMock = respond("v2");
        vi.stubGlobal("fetch", fetchMock);
        const { checkForUpdate, useUpdateStore } = await load();
        expect(await checkForUpdate()).toBe("v2");
        expect(useUpdateStore.getState()).toMatchObject({ updateAvailable: true, latestVersion: "v2" });
        const [url, options] = fetchMock.mock.calls[0];
        expect(url).toMatch(/^\/version\.json\?t=\d+/);
        expect(options.cache).toBe("no-store");
    });

    it("same version: no update", async () => {
        vi.stubGlobal("fetch", respond("v1"));
        const { checkForUpdate, useUpdateStore } = await load();
        expect(await checkForUpdate()).toBeNull();
        expect(useUpdateStore.getState().updateAvailable).toBe(false);
    });

    it("throttles focus/navigation checks and de-duplicates concurrent requests", async () => {
        const fetchMock = respond("v1");
        vi.stubGlobal("fetch", fetchMock);
        const { checkForUpdate, fetchDeployedVersion } = await load();
        await Promise.all([fetchDeployedVersion(), fetchDeployedVersion(), fetchDeployedVersion()]);
        expect(fetchMock).toHaveBeenCalledTimes(1);
        await checkForUpdate();
        await checkForUpdate();
        await checkForUpdate();
        expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("skips checks while the tab is hidden or the browser is offline", async () => {
        const fetchMock = respond("v2");
        vi.stubGlobal("fetch", fetchMock);
        const { checkForUpdate } = await load();
        Object.defineProperty(document, "hidden", { value: true, configurable: true });
        expect(await checkForUpdate()).toBeNull();
        Object.defineProperty(document, "hidden", { value: false, configurable: true });
        Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
        expect(await checkForUpdate({ force: true })).toBeNull();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("network failures are treated as 'unknown', never as an update", async () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("offline"))));
        const { checkForUpdate, useUpdateStore } = await load();
        expect(await checkForUpdate({ force: true })).toBeNull();
        expect(useUpdateStore.getState().updateAvailable).toBe(false);
    });

    it("refuses to reload while a form is dirty or a write is in flight", async () => {
        vi.stubGlobal("fetch", respond("v2"));
        const { reloadToLatest, guard, reload } = await load();
        const release = guard.registerBlocker("unsaved-changes");
        expect(await reloadToLatest({ target: "v2" })).toBe(false);
        release();
        guard.writeStarted();
        expect(await reloadToLatest({ target: "v2" })).toBe(false);
        guard.writeFinished();
        expect(reload).not.toHaveBeenCalled();
        expect(await reloadToLatest({ target: "v2" })).toBe(true);
        expect(reload).toHaveBeenCalledTimes(1);
    });

    it("applies an update on navigation only when safe, and only once per version", async () => {
        vi.stubGlobal("fetch", respond("v2"));
        const { checkForUpdate, applyUpdateIfSafe, guard, reload } = await load();
        await checkForUpdate();
        const release = guard.registerBlocker("e-signature");
        expect(applyUpdateIfSafe()).toBe(false);
        release();
        expect(applyUpdateIfSafe()).toBe(true);
        await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
        // Marker now records the attempt: a second navigation does not reload again.
        expect(applyUpdateIfSafe()).toBe(false);
    });

    it("if a reload did not bring the new build (stale cached HTML), it stops auto-reloading", async () => {
        sessionStorage.setItem("app_update_reload", JSON.stringify({ target: "v2", at: Date.now() }));
        vi.stubGlobal("fetch", respond("v2"));
        const { evaluateReloadOutcome, applyUpdateIfSafe, useUpdateStore, reload } = await load("v1");
        evaluateReloadOutcome();
        expect(useUpdateStore.getState()).toMatchObject({ updateAvailable: true, reloadDidNotHelp: true });
        expect(applyUpdateIfSafe()).toBe(false);
        expect(reload).not.toHaveBeenCalled();
    });

    it("a successful update reload clears its marker", async () => {
        sessionStorage.setItem("app_update_reload", JSON.stringify({ target: "v2", at: Date.now() }));
        const { evaluateReloadOutcome, useUpdateStore } = await load("v2");
        evaluateReloadOutcome();
        expect(sessionStorage.getItem("app_update_reload")).toBeNull();
        expect(useUpdateStore.getState().updateAvailable).toBe(false);
    });
});

describe("activity guard", () => {
    it("tracks several dirty forms independently", async () => {
        const { guard } = await load();
        const a = guard.registerBlocker("form-a");
        const b = guard.registerBlocker("form-b");
        a();
        a(); // releasing twice must not release form-b
        expect(guard.isSafeToReload()).toBe(false);
        b();
        expect(guard.isSafeToReload()).toBe(true);
    });
});
