import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { RefreshCw, X } from "lucide-react";
import {
    applyUpdateIfSafe,
    checkForUpdate,
    markNewScreen,
    reloadToLatest,
    startVersionMonitor,
    useUpdateStore,
} from "./appVersion";
import { useActivityState } from "./activityGuard";

/**
 * Keeps open tabs on the latest deployment without risking unsaved work:
 *  - checks /version.json at start-up, on focus, on return to the tab, when
 *    back online, every 5 minutes while visible (configurable), and on in-app
 *    navigation (throttled); see appVersion.js;
 *  - applies a known update automatically on navigation or when the user is
 *    idle, but only when no form is dirty, nothing was typed on the screen and
 *    no save / e-signature / upload / download is in progress;
 *  - otherwise shows a non-blocking banner the user can act on.
 */
export default function UpdateManager() {
    const location = useLocation();
    const firstRender = useRef(true);

    useEffect(() => startVersionMonitor(), []);

    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        // Whatever was typed on the previous screen is gone with it.
        markNewScreen();
        // A route change is a natural break: apply a pending update if safe,
        // otherwise check (throttled) whether one exists.
        if (!applyUpdateIfSafe()) {
            checkForUpdate().then((found) => { if (found) applyUpdateIfSafe(); });
        }
    }, [location.pathname]);

    return <UpdateBanner />;
}

export function UpdateBanner() {
    const updateAvailable = useUpdateStore((s) => s.updateAvailable);
    const latestVersion = useUpdateStore((s) => s.latestVersion);
    const dismissedVersion = useUpdateStore((s) => s.dismissedVersion);
    const reloadDidNotHelp = useUpdateStore((s) => s.reloadDidNotHelp);
    const pageTouched = useUpdateStore((s) => s.pageTouched);
    const { safe, pendingWrites } = useActivityState();
    const [updating, setUpdating] = useState(false);

    if (!updateAvailable || dismissedVersion === latestVersion) return null;

    const handleUpdate = async () => {
        setUpdating(true);
        const started = await reloadToLatest({ target: latestVersion });
        if (!started) setUpdating(false);
    };

    const message = reloadDidNotHelp
        ? "Your browser is still loading the previous version from its cache. Close all CMMS tabs and open CMMS again. If this keeps happening, contact IT support."
        : safe && !pageTouched
            ? "A new version is available. The application will update automatically when it is idle, or you can update now."
            : pendingWrites > 0
                ? "A new version is available. The application will update automatically when your current work is complete."
                : "A new version is available. The application will update automatically when your current work is complete. Save or discard your changes first.";

    return (
        <div
            role="status"
            aria-live="polite"
            className="fixed bottom-5 left-1/2 z-[10000] w-[calc(100%-2rem)] max-w-[560px] -translate-x-1/2"
        >
            <div className="flex items-start gap-3 rounded-[14px] border border-[#C7D8D2] bg-white px-4 py-3 shadow-[0_12px_32px_rgba(36,50,56,0.16)]">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F0ED] text-[#56766D]">
                    <RefreshCw size={16} strokeWidth={2} />
                </div>
                <p className="flex-1 text-[12.5px] font-medium leading-5 text-[#243238]">{message}</p>
                <div className="flex shrink-0 items-center gap-1.5">
                    <button
                        type="button"
                        onClick={handleUpdate}
                        disabled={!safe || updating}
                        title={!safe ? "Finish or save your current work first" : undefined}
                        className="h-8 rounded-[9px] bg-[#56766D] px-3 text-[12px] font-semibold text-white hover:bg-[#48685F] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {updating ? "Updating…" : reloadDidNotHelp ? "Try again" : "Update now"}
                    </button>
                    <button
                        type="button"
                        aria-label="Remind me later"
                        title="Remind me later"
                        onClick={() => useUpdateStore.setState({ dismissedVersion: latestVersion })}
                        className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[#65746E] hover:bg-[#F3F6F4]"
                    >
                        <X size={15} strokeWidth={2} />
                    </button>
                </div>
            </div>
        </div>
    );
}
