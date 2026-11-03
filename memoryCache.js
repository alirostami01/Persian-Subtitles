/**
 * Simple, High-Performance In-Memory TTL Cache
 * 
 * Prevents redundant SubSource API queries for movies, series,
 * subtitle listings, and subtitle downloads.
 */

class MemoryCache {
    /**
     * @param {number} [defaultTtlSeconds=3600] Default TTL in seconds
     * @param {number} [maxItems=10000] Maximum number of cached items before pruning
     */
    constructor(defaultTtlSeconds = 3600, maxItems = 10000) {
        this.cache = new Map();
        this.defaultTtlMs = defaultTtlSeconds * 1000;
        this.maxItems = maxItems;
    }

    /**
     * Retrieves an item from cache if not expired.
     * @param {string} key
     * @returns {any|null}
     */
    get(key) {
        const entry = this.cache.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiry) {
            this.cache.delete(key);
            return null;
        }
        return entry.value;
    }

    /**
     * Stores an item with optional custom TTL.
     * @param {string} key
     * @param {any} value
     * @param {number} [ttlSeconds]
     */
    set(key, value, ttlSeconds) {
        const ttlMs = ttlSeconds ? ttlSeconds * 1000 : this.defaultTtlMs;
        // Evict oldest item if capacity reached
        if (this.cache.size >= this.maxItems) {
            const firstKey = this.cache.keys().next().value;
            this.cache.delete(firstKey);
        }
        this.cache.set(key, {
            value,
            expiry: Date.now() + ttlMs
        });
    }

    /**
     * Checks if key exists and is valid.
     * @param {string} key
     * @returns {boolean}
     */
    has(key) {
        return this.get(key) !== null;
    }

    /**
     * Removes an item.
     * @param {string} key
     * @returns {boolean}
     */
    delete(key) {
        return this.cache.delete(key);
    }

    /**
     * Clears all items.
     */
    clear() {
        this.cache.clear();
    }

    /**
     * Returns the current size of the cache.
     * @returns {number}
     */
    size() {
        return this.cache.size;
    }
}

module.exports = MemoryCache;
