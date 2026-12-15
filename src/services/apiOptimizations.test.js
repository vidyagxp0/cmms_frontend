import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import api from "./api";
import { cachedRequest, clearRequestCache } from "./requestCache";
import { getAllInstrumentMasters, getAllMasterDepartments } from "./usersApi/workflowCommonApi";
import { getAllEquipmentData } from "./usersApi/calibrationApi";
import { getAllPermissionsSpareInstrument } from "./usersApi/spareInstrumentApi";
import { getActivitySnapshot, __resetActivityGuard } from "../app/update/activityGuard";
import { useAuthStore } from "../store/authStore";

// All requests go to a mocked Axios adapter: no network, no backend.
const ok = (config, data = {}) =>
    Promise.resolve({ data, status: 200, statusText: "OK", headers: {}, config });

const loginAs = (type, token) => {
    sessionStorage.setItem("auth_type", type);
    sessionStorage.setItem(type === "Admin" ? "admin_token" : "user_token", token);
};

describe("API request optimisations", () => {
    let adapter;
    const originalAdapter = api.defaults.adapter;

    beforeEach(() => {
        window.history.pushState({}, "", "/login");
        useAuthStore.setState({ user: { id: 1 }, loading: false });
        sessionStorage.clear();
        clearRequestCache();
        __resetActivityGuard();
        loginAs("User", "token-a");
        adapter = vi.fn((config) => ok(config, { data: [{ id: 1 }] }));
        api.defaults.adapter = adapter;
    });
    afterEach(() => { api.defaults.adapter = originalAdapter; });

    it("instrument masters, master departments and equipment data share one request", async () => {
        const [a, b, c] = await Promise.all([
            getAllInstrumentMasters(), getAllMasterDepartments(), getAllEquipmentData(),
        ]);
        expect(adapter).toHaveBeenCalledTimes(1);
        expect(adapter.mock.calls[0][0].url).toBe("/user/all-equipment-masters");
        expect(adapter.mock.calls[0][0].method).toBe("get");
        // Same response object for every caller: same contract as before.
        expect(b).toBe(a);
        expect(c).toBe(a);
        expect(a.data).toEqual({ data: [{ id: 1 }] });
    });

    it("never serves one session's cached data to another session", async () => {
        await getAllEquipmentData();
        loginAs("User", "token-b"); // a different user signs in on this tab
        await getAllEquipmentData();
        expect(adapter).toHaveBeenCalledTimes(2);
        expect(adapter.mock.calls[1][0].headers.Authorization).toBe("Bearer token-b");
    });

    it("cache keys are scoped by token even for the same login type", async () => {
        const fetcher = vi.fn(() => Promise.resolve("x"));
        await cachedRequest("k", fetcher);
        loginAs("User", "token-c");
        await cachedRequest("k", fetcher);
        expect(fetcher).toHaveBeenCalledTimes(2);
    });

    it("a successful write still invalidates cached master data", async () => {
        await getAllEquipmentData();
        await api.post("/user/some-write", { a: 1 });
        await getAllEquipmentData();
        expect(adapter.mock.calls.filter((c) => c[0].url === "/user/all-equipment-masters")).toHaveLength(2);
    });

    it("the spare-instrument permission read keeps the master cache and its payload", async () => {
        await getAllEquipmentData();
        await getAllPermissionsSpareInstrument(42);
        await getAllEquipmentData();
        expect(adapter.mock.calls.filter((c) => c[0].url === "/user/all-equipment-masters")).toHaveLength(1);
        const permissionCall = adapter.mock.calls.find((c) => c[0].url !== "/user/all-equipment-masters")[0];
        expect(permissionCall.method).toBe("post");
        expect(permissionCall.data).toBeUndefined(); // no request body, as before
    });

    it("tracks in-flight writes so an update reload never interrupts a save", async () => {
        let release;
        adapter.mockImplementationOnce((config) => new Promise((r) => { release = () => r({ data: {}, status: 200, statusText: "OK", headers: {}, config }); }));
        const save = api.post("/user/save", { a: 1 });
        await vi.waitFor(() => expect(getActivitySnapshot().pendingWrites).toBe(1));
        release();
        await save;
        expect(getActivitySnapshot().pendingWrites).toBe(0);
    });
    it("tracks report downloads (blob GETs) so an update reload never aborts them; plain reads do not block", async () => {
        let release;
        adapter.mockImplementationOnce((config) => new Promise((r) => { release = () => r({ data: new Blob(["%PDF"]), status: 200, statusText: "OK", headers: {}, config }); }));
        const download = api.get("/user/report/1", { responseType: "blob" });
        await vi.waitFor(() => expect(getActivitySnapshot().pendingWrites).toBe(1));
        release();
        await download;
        expect(getActivitySnapshot().pendingWrites).toBe(0);

        let releaseRead;
        adapter.mockImplementationOnce((config) => new Promise((r) => { releaseRead = () => r({ data: {}, status: 200, statusText: "OK", headers: {}, config }); }));
        const read = api.get("/user/list");
        await vi.waitFor(() => expect(releaseRead).toBeTypeOf("function"));
        expect(getActivitySnapshot().pendingWrites).toBe(0);
        releaseRead();
        await read;
    });
});
