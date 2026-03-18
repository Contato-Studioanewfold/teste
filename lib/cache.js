/**
 * Simple in-memory server-side cache with TTL.
 * Reduces Firestore reads dramatically by serving repeated
 * identical GET requests from memory within the TTL window.
 *
 * Usage:
 *   import { apiCache } from "@/lib/cache";
 *   const data = await apiCache.get("orientadores", 120, async () => { ... fetch from DB ... });
 *   apiCache.invalidate("orientadores");            // after a write
 *   apiCache.invalidateMany(["sessoes","overview"]); // after a write that affects multiple
 */

const store = new Map();   // key → { data, expiresAt }

const DEFAULT_TTL = 120;   // seconds

export const apiCache = {
    /**
     * Get cached data or fetch fresh.
     * @param {string} key   Cache key (e.g. "orientadores", "sessoes:email@x.com")
     * @param {number} ttl   Time-to-live in seconds (default 120 = 2 min)
     * @param {Function} fetcher  Async function that returns the data to cache
     */
    async get(key, ttl = DEFAULT_TTL, fetcher) {
        const cached = store.get(key);
        if (cached && Date.now() < cached.expiresAt) {
            return cached.data;
        }
        const data = await fetcher();
        store.set(key, { data, expiresAt: Date.now() + ttl * 1000 });
        return data;
    },

    /** Invalidate a single cache key */
    invalidate(key) {
        store.delete(key);
    },

    /** Invalidate all keys that START WITH the given prefix */
    invalidatePrefix(prefix) {
        for (const k of store.keys()) {
            if (k.startsWith(prefix)) store.delete(k);
        }
    },

    /** Invalidate multiple exact keys at once */
    invalidateMany(keys) {
        keys.forEach(k => this.invalidatePrefix(k));
    },

    /** Nuke everything (useful after bulk writes) */
    clear() {
        store.clear();
    }
};
