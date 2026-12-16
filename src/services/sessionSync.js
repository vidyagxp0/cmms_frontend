/* ─────────────── Single session per browser ───────────────
 * Auth tokens live in sessionStorage, which is private to each tab, so tabs
 * cannot see each other's login. When a login succeeds, this tab announces
 * it to the other tabs of the same browser (same origin). A tab that is
 * signed in as a different account then logs itself out (see
 * components/common/SingleSession/SingleSessionGuard.jsx).
 *
 * BroadcastChannel is used where available; otherwise a localStorage write,
 * which fires the `storage` event in every other tab.
 */

const CHANNEL_NAME = "cmms_auth";
const STORAGE_KEY = "cmms_auth_event";

// Identifies this tab so it ignores its own messages.
export const TAB_ID =
    typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

let channel = null;
try {
    if (typeof BroadcastChannel !== "undefined") {
        channel = new BroadcastChannel(CHANNEL_NAME);
    }
} catch {
    channel = null;
}

/** A stable key for an account: Admin and User ids come from different tables. */
export const accountKey = (user) =>
    user && user.id != null ? `${user.roleType || ""}:${user.id}` : null;

/** Tell the other tabs that `user` has just logged in here. */
export const announceLogin = (user) => {
    const message = {
        type: "login",
        account: accountKey(user),
        tabId: TAB_ID,
        at: Date.now(),
    };

    if (channel) {
        try {
            channel.postMessage(message);
            return;
        } catch {
            /* fall through to localStorage */
        }
    }

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(message));
        localStorage.removeItem(STORAGE_KEY);
    } catch {
        /* storage unavailable: nothing else we can do */
    }
};

/** Listen for logins made in other tabs. Returns an unsubscribe function. */
export const onOtherTabLogin = (handler) => {
    const deliver = (message) => {
        if (!message || message.type !== "login" || message.tabId === TAB_ID) return;
        handler(message);
    };

    if (channel) {
        const listener = (event) => deliver(event.data);
        channel.addEventListener("message", listener);
        return () => channel.removeEventListener("message", listener);
    }

    const listener = (event) => {
        if (event.key !== STORAGE_KEY || !event.newValue) return;
        try {
            deliver(JSON.parse(event.newValue));
        } catch {
            /* ignore malformed values */
        }
    };
    window.addEventListener("storage", listener);
    return () => window.removeEventListener("storage", listener);
};
