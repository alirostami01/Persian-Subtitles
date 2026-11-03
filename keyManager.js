/**
 * SubSource API Key Manager
 * 
 * Manages multiple SubSource API keys with round-robin rotation,
 * safe logging masks, and rate-limit quarantine/cooldown support.
 */

class KeyManager {
    constructor() {
        this.currentIndex = 0;
        this.rateLimitedKeys = new Map(); // key -> cooldownExpiryTimestamp (ms)
        this.cachedKeys = null;
        this.cachedEnvSignature = null;
    }

    /**
     * Extracts all unique API keys from an environment object or process.env.
     * Supports:
     *   - Comma / semicolon / newline separated lists in API_KEYS or API_KEY
     *   - Numbered variables: API_KEY_1, API_KEY_2, ...
     *   - SubSource prefixed variables: SUBSOURCE_API_KEY, SUBSOURCE_API_KEYS, SUBSOURCE_API_KEY_1, ...
     *
     * @param {Object} [env]
     * @returns {string[]}
     */
    extractKeys(env = process.env) {
        if (!env) return [];

        // Check if env has changed to invalidate cache
        const signature = [
            env.API_KEY,
            env.API_KEYS,
            env.SUBSOURCE_API_KEY,
            env.SUBSOURCE_API_KEYS
        ].join('|');

        if (this.cachedKeys && this.cachedEnvSignature === signature) {
            return this.cachedKeys;
        }

        const keys = [];
        const addKey = (val) => {
            if (typeof val !== 'string') return;
            const parts = val.split(/[,;\n\r]+/);
            for (const part of parts) {
                const trimmed = part.trim().replace(/^['"]|['"]$/g, '');
                if (trimmed && !keys.includes(trimmed)) {
                    keys.push(trimmed);
                }
            }
        };

        if (env.API_KEYS) addKey(env.API_KEYS);
        if (env.API_KEY) addKey(env.API_KEY);
        if (env.SUBSOURCE_API_KEYS) addKey(env.SUBSOURCE_API_KEYS);
        if (env.SUBSOURCE_API_KEY) addKey(env.SUBSOURCE_API_KEY);

        // Scan numbered keys
        for (let i = 1; i <= 50; i += 1) {
            if (env[`API_KEY_${i}`]) addKey(env[`API_KEY_${i}`]);
            if (env[`SUBSOURCE_API_KEY_${i}`]) addKey(env[`SUBSOURCE_API_KEY_${i}`]);
        }

        this.cachedKeys = keys;
        this.cachedEnvSignature = signature;
        return keys;
    }

    /**
     * Returns a masked representation of the API key for safe logging.
     * e.g. "sub_abc...1234"
     *
     * @param {string} key
     * @returns {string}
     */
    maskKey(key) {
        if (!key || typeof key !== 'string') return 'none';
        if (key.length <= 8) return '****';
        return `${key.slice(0, 4)}...${key.slice(-4)}`;
    }

    /**
     * Checks if at least one API key is configured.
     *
     * @param {Object} [env]
     * @returns {boolean}
     */
    hasApiKey(env = process.env) {
        return this.extractKeys(env).length > 0;
    }

    /**
     * Returns the primary (first) API key.
     *
     * @param {Object} [env]
     * @returns {string|null}
     */
    getPrimaryApiKey(env = process.env) {
        const keys = this.extractKeys(env);
        return keys.length > 0 ? keys[0] : null;
    }

    /**
     * Returns all configured API keys as an array.
     *
     * @param {Object} [env]
     * @returns {string[]}
     */
    getApiKeys(env = process.env) {
        return [...this.extractKeys(env)];
    }

    /**
     * Marks a key as rate-limited / cooldown for durationMs (default 60s).
     *
     * @param {string} key
     * @param {number} [durationMs]
     */
    markRateLimited(key, durationMs = 60000) {
        if (!key || typeof key !== 'string') return;
        const expiry = Date.now() + durationMs;
        this.rateLimitedKeys.set(key, expiry);
        console.warn(`[KeyManager] SubSource API key ${this.maskKey(key)} marked as rate-limited/cooldown for ${Math.round(durationMs / 1000)}s.`);
    }

    /**
     * Removes expired rate-limit cooldowns.
     */
    cleanExpiredCooldowns() {
        const now = Date.now();
        for (const [key, expiry] of this.rateLimitedKeys.entries()) {
            if (now >= expiry) {
                this.rateLimitedKeys.delete(key);
                console.log(`[KeyManager] SubSource API key ${this.maskKey(key)} cooldown expired, restored to active pool.`);
            }
        }
    }

    /**
     * Returns the next API key in round-robin order,
     * skipping keys that are currently in cooldown.
     *
     * @param {Object} [env]
     * @returns {string|null}
     */
    getNextApiKey(env = process.env) {
        const allKeys = this.extractKeys(env);
        if (allKeys.length === 0) return null;
        if (allKeys.length === 1) return allKeys[0];

        this.cleanExpiredCooldowns();

        // Filter out keys in cooldown
        const availableKeys = allKeys.filter(k => !this.rateLimitedKeys.has(k));
        const keysToUse = availableKeys.length > 0 ? availableKeys : allKeys;

        const key = keysToUse[this.currentIndex % keysToUse.length];
        this.currentIndex = (this.currentIndex + 1) % keysToUse.length;
        return key;
    }

    /**
     * Returns HTTP headers object with X-API-Key set to the next rotated key.
     *
     * @param {Object} [env]
     * @returns {Object}
     */
    getApiHeaders(env = process.env) {
        const key = this.getNextApiKey(env);
        return key ? { 'X-API-Key': key } : {};
    }
}

// Singleton instance
const defaultManager = new KeyManager();
// Randomize initial index so workers in cluster don't all hit the same starting key
defaultManager.currentIndex = Math.floor(Math.random() * 1000);

module.exports = defaultManager;
module.exports.KeyManager = KeyManager;
