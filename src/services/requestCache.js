/**
 * Tiny in-memory cache for read-only lookup requests that many pages ask for
 * (profile, departments, workflow stages, stage activities).
 *
 *  - De-duplicates concurrent calls: 5 components asking for departments at
 *    the same moment share ONE network request.
 *  - Re-uses the result for `ttlMs`, so opening another record or module does
 *    not refetch data that has not changed.
 *  - Failed requests are never cached.
 *  - Keys are scoped to the current login type, and the whole cache is cleared
 *    on login / logout / 401 so one user's data never leaks to another.
 *
 * Only use this for data that is the same for every record. Never for
 * permissions, activity logs, record numbers or record details.
 */

const store = new Map();

// Short, non-reversible fingerprint of the session token, so entries can only
// ever be served to the session that fetched them, even if a cache clear on
// login/logout were missed.
const fingerprint = (value) => {
    let hash = 0;
    for (let i = 0; i < value.length; i += 1) hash = (Math.imul(31, hash) + value.charCodeAt(i)) | 0;
    return (hash >>> 0).toString(36);
};

const scopedKey = (key) => {
    let authType = "";
    let token = "";
    try {
        authType = sessionStorage.getItem("auth_type") || "";
        token = sessionStorage.getItem(authType === "Admin" ? "admin_token" : "user_token") || "";
    } catch { /* ignore */ }
    return `${authType}:${token ? fingerprint(token) : "-"}::${key}`;
};

export const cachedRequest = (key, fetcher, ttlMs = 5 * 60 * 1000) => {
    const fullKey = scopedKey(key);
    const now = Date.now();
    const hit = store.get(fullKey);

    if (hit && hit.expiresAt > now) return hit.promise;

    const promise = fetcher().catch((error) => {
        // Don't keep failures around — the next caller should retry.
        if (store.get(fullKey)?.promise === promise) store.delete(fullKey);
        throw error;
    });

    store.set(fullKey, { promise, expiresAt: now + ttlMs });
    return promise;
};

/** Drop every cached entry whose key starts with `prefix` (any login scope). */
export const invalidateRequest = (prefix) => {
    for (const fullKey of store.keys()) {
        const key = fullKey.slice(fullKey.indexOf("::") + 2);
        if (key.startsWith(prefix)) store.delete(fullKey);
    }
};

export const clearRequestCache = () => store.clear();
