/**
 * Counts in-flight API requests and page-chunk downloads so background
 * prefetching can wait until the current screen has finished loading.
 */
let inFlight = 0;
let lastBusyAt = Date.now();
const waiters = new Set();

const notify = () => waiters.forEach((fn) => fn());

export const networkStarted = () => {
    inFlight += 1;
    lastBusyAt = Date.now();
};

export const networkFinished = () => {
    inFlight = Math.max(0, inFlight - 1);
    lastBusyAt = Date.now();
    if (inFlight === 0) notify();
};

export const isNetworkBusy = () => inFlight > 0;

/** Milliseconds since the last request started or finished. */
export const msSinceNetworkActivity = () => Date.now() - lastBusyAt;

export const onNetworkIdle = (fn) => {
    waiters.add(fn);
    return () => waiters.delete(fn);
};

/** Test helper. */
export const __resetNetworkActivity = () => {
    inFlight = 0;
    lastBusyAt = Date.now();
    waiters.clear();
};
