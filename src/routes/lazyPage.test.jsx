import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Suspense } from "react";
import { render, screen } from "@testing-library/react";

// lazyPage / appVersion keep module-level state: load fresh copies per test.
const load = async ({ version } = {}) => {
    vi.resetModules();
    if (version) vi.stubEnv("VITE_APP_BUILD_ID", version);
    const lazy = await import("./lazyPage");
    const update = await import("../app/update/appVersion");
    const guard = await import("../app/update/activityGuard");
    const { default: ErrorBoundary } = await import("../components/common/ErrorBoundary/ErrorBoundary");
    current.ErrorBoundary = ErrorBoundary;
    const reload = vi.fn();
    update.__setReloadHandler(reload);
    return { ...lazy, update, guard, reload };
};

// Error boundary from the same fresh module graph as lazyPage.
const current = { ErrorBoundary: null };

const page = (text) => () => Promise.resolve({ default: () => <div>{text}</div> });

const renderPage = (Page) => {
    const { ErrorBoundary } = current;
    return render(
        <ErrorBoundary variant="page">
            <Suspense fallback={<div>LOADING</div>}>
                <Page />
            </Suspense>
        </ErrorBoundary>
    );
};

const setConnection = (value) => {
    Object.defineProperty(navigator, "connection", { value, configurable: true });
};

describe("lazyPage — route-level code splitting", () => {
    beforeEach(() => {
        window.requestIdleCallback = (fn) => setTimeout(fn, 0);
        setConnection(undefined);
        Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
    });

    afterEach(() => {
        vi.unstubAllEnvs();
        vi.unstubAllGlobals();
    });

    it("renders the page once its chunk has loaded", async () => {
        const { lazyPage } = await load();
        const Page = lazyPage(page("EQUIPMENT PAGE"));
        renderPage(Page);
        expect(screen.getByText("LOADING")).toBeTruthy();
        expect(await screen.findByText("EQUIPMENT PAGE")).toBeTruthy();
    });

    it("does not download any page until asked (no eager loading)", async () => {
        const { lazyPage } = await load();
        const factory = vi.fn(page("X"));
        lazyPage(factory);
        expect(factory).not.toHaveBeenCalled();
    });

    it("a mounted page prefetches its own module and the dashboards, nothing else", async () => {
        const { lazyPage } = await load();
        const current = lazyPage(page("PANEL"), { group: "Calibration" });
        const sibling = vi.fn(page("CREATE"));
        const otherDashboard = vi.fn(page("PM DASH"));
        const otherPanel = vi.fn(page("PM PANEL"));
        const never = vi.fn(page("LOGIN"));
        lazyPage(sibling, { group: "Calibration" });
        lazyPage(otherDashboard, { group: "Preventive", kind: "dashboard" });
        lazyPage(otherPanel, { group: "Preventive" });
        lazyPage(never, { prefetch: false, group: "Calibration" });

        renderPage(current);
        await screen.findByText("PANEL");

        await vi.waitFor(() => expect(sibling).toHaveBeenCalledTimes(1), { timeout: 5000 });
        await vi.waitFor(() => expect(otherDashboard).toHaveBeenCalledTimes(1), { timeout: 5000 });
        expect(otherPanel).not.toHaveBeenCalled();
        expect(never).not.toHaveBeenCalled();
    });

    it("prefetch shares the download with rendering (no duplicate import)", async () => {
        const { lazyPage } = await load();
        const factory = vi.fn(page("SHARED"));
        const Page = lazyPage(factory);
        await Page.preload();
        renderPage(Page);
        expect(await screen.findByText("SHARED")).toBeTruthy();
        expect(factory).toHaveBeenCalledTimes(1);
    });

    it("does not prefetch with Save-Data enabled", async () => {
        setConnection({ saveData: true, effectiveType: "4g" });
        const { lazyPage, __prefetchQueue } = await load();
        const current = lazyPage(page("DASH"), { group: "A", kind: "dashboard" });
        const sibling = vi.fn(page("S"));
        lazyPage(sibling, { group: "A" });
        renderPage(current);
        await screen.findByText("DASH");
        expect(__prefetchQueue()).toHaveLength(0);
        await new Promise((r) => setTimeout(r, 1600));
        expect(sibling).not.toHaveBeenCalled();
    });

    it("a new screen replaces (cancels) the previous screen's queue", async () => {
        const { lazyPage, notifyPageActive, __prefetchQueue } = await load();
        const a = lazyPage(page("A"), { group: "A" });
        lazyPage(page("A2"), { group: "A" });
        const b = lazyPage(page("B"), { group: "B" });
        lazyPage(page("B2"), { group: "B" });
        notifyPageActive(a.__entry);
        expect(__prefetchQueue().map((e) => e.group)).toEqual(["A"]);
        notifyPageActive(b.__entry);
        expect(__prefetchQueue().map((e) => e.group)).toEqual(["B"]);
    });

    it("retries a temporary chunk failure once and then renders", async () => {
        const { lazyPage } = await load();
        const factory = vi
            .fn()
            .mockRejectedValueOnce(new Error("Failed to fetch dynamically imported module"))
            .mockImplementation(page("RECOVERED"));
        renderPage(lazyPage(factory));
        expect(await screen.findByText("RECOVERED", undefined, { timeout: 4000 })).toBeTruthy();
        expect(factory).toHaveBeenCalledTimes(2);
    });

    it("a persistent failure ends in a recovery screen, never an endless skeleton", async () => {
        const { lazyPage } = await load();
        vi.spyOn(console, "error").mockImplementation(() => {});
        renderPage(lazyPage(() => Promise.reject(new Error("Failed to fetch dynamically imported module"))));
        expect(await screen.findByText("This screen could not be loaded", undefined, { timeout: 4000 })).toBeTruthy();
        expect(screen.queryByText("LOADING")).toBeNull();
    });

    it("'Try again' re-downloads a failed page", async () => {
        const { lazyPage } = await load();
        vi.spyOn(console, "error").mockImplementation(() => {});
        let fail = true;
        const factory = vi.fn(() => (fail ? Promise.reject(new Error("net")) : page("BACK")()));
        renderPage(lazyPage(factory));
        await screen.findByText("This screen could not be loaded", undefined, { timeout: 4000 });
        fail = false;
        screen.getByText("Try again").click();
        expect(await screen.findByText("BACK")).toBeTruthy();
    });

    it("reports offline instead of retrying blindly", async () => {
        const { lazyPage } = await load();
        vi.spyOn(console, "error").mockImplementation(() => {});
        Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
        renderPage(lazyPage(() => Promise.reject(new Error("net"))));
        expect(await screen.findByText("You are offline")).toBeTruthy();
    });

    it("after a deployment, reloads into the new build when nothing is unsaved", async () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ version: "v2" }) })));
        const { lazyPage, reload } = await load({ version: "v1" });
        vi.spyOn(console, "error").mockImplementation(() => {});
        renderPage(lazyPage(() => Promise.reject(new Error("Failed to fetch dynamically imported module"))));
        await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1), { timeout: 5000 });
    });

    it("after a deployment, never reloads over unsaved work; shows the update screen", async () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ version: "v2" }) })));
        const { lazyPage, reload, guard, update } = await load({ version: "v1" });
        vi.spyOn(console, "error").mockImplementation(() => {});
        const release = guard.registerBlocker("unsaved-changes");
        renderPage(lazyPage(() => Promise.reject(new Error("Failed to fetch dynamically imported module"))));
        expect(await screen.findByText("A new version is available", undefined, { timeout: 4000 })).toBeTruthy();
        expect(reload).not.toHaveBeenCalled();
        expect(update.useUpdateStore.getState().updateAvailable).toBe(true);
        release();
    });

    it("does not reload again for a version it already reloaded for (no loop)", async () => {
        vi.stubGlobal("fetch", vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ version: "v2" }) })));
        sessionStorage.setItem("app_update_reload", JSON.stringify({ target: "v2", at: Date.now() }));
        const { lazyPage, reload } = await load({ version: "v1" });
        vi.spyOn(console, "error").mockImplementation(() => {});
        renderPage(lazyPage(() => Promise.reject(new Error("Failed to fetch dynamically imported module"))));
        expect(await screen.findByText("A new version is available", undefined, { timeout: 4000 })).toBeTruthy();
        expect(reload).not.toHaveBeenCalled();
    });
});
