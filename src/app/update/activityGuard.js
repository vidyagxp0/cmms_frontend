import { useEffect, useSyncExternalStore } from "react";

/**
 * Tracks everything that makes a page reload unsafe right now, so an app
 * update (or chunk-error recovery) never discards a user's work.
 *
 *  - Blockers: registered by components while they hold unsaved or in-progress
 *    work (dirty forms via useUnsavedChanges, an open e-signature dialog, ...).
 *    Each registration has its own id, so several mounted forms can be dirty at
 *    once and releasing one never clears another.
 *  - Pending writes: every POST/PUT/PATCH/DELETE in flight (saves, workflow
 *    transitions, e-sign verification, attachment uploads), counted by the
 *    Axios interceptors in services/api.js.
 *
 * isSafeToReload() is true only when both are empty.
 */

const blockers = new Map();
let nextId = 1;
let pendingWrites = 0;
let snapshot = { blockers: 0, pendingWrites: 0, safe: true };
const subscribers = new Set();

const publish = () => {
    snapshot = { blockers: blockers.size, pendingWrites, safe: blockers.size === 0 && pendingWrites === 0 };
    subscribers.forEach((fn) => fn());
};

/** Register a reason a reload is unsafe. Returns a release function (idempotent). */
export const registerBlocker = (reason = "unsaved-work") => {
    const id = nextId++;
    blockers.set(id, reason);
    publish();
    let released = false;
    return () => {
        if (released) return;
        released = true;
        blockers.delete(id);
        publish();
    };
};

export const writeStarted = () => { pendingWrites += 1; publish(); };
export const writeFinished = () => { pendingWrites = Math.max(0, pendingWrites - 1); publish(); };

export const isSafeToReload = () => snapshot.safe;
export const getActivitySnapshot = () => snapshot;

export const subscribeActivity = (fn) => {
    subscribers.add(fn);
    return () => subscribers.delete(fn);
};

/** React view of the guard state ({ blockers, pendingWrites, safe }). */
export const useActivityState = () => useSyncExternalStore(subscribeActivity, getActivitySnapshot, getActivitySnapshot);

/** Holds a blocker while `active` is true; releases it when false or on unmount. */
export const useActivityBlocker = (active, reason) => {
    useEffect(() => {
        if (!active) return undefined;
        return registerBlocker(reason);
    }, [active, reason]);
};

/** Test helper. */
export const __resetActivityGuard = () => {
    blockers.clear();
    pendingWrites = 0;
    publish();
};
