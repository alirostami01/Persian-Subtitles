const assert = require('assert');
const { KeyManager } = require('../keyManager');
const MemoryCache = require('../memoryCache');

function testMemoryCache() {
    console.log('Testing MemoryCache...');
    const cache = new MemoryCache(1, 3); // 1s TTL, max 3 items

    cache.set('a', 100);
    cache.set('b', 200);
    assert.strictEqual(cache.get('a'), 100);
    assert.strictEqual(cache.get('b'), 200);
    assert.strictEqual(cache.get('c'), null);

    // Eviction on capacity
    cache.set('c', 300);
    cache.set('d', 400); // Should evict 'a'
    assert.strictEqual(cache.get('a'), null);
    assert.strictEqual(cache.get('d'), 400);

    // Custom TTL
    cache.set('quick', 'expire', 0.1); // 100ms
    assert.strictEqual(cache.get('quick'), 'expire');

    console.log('✓ MemoryCache tests passed');
}

function testKeyExtraction() {
    console.log('Testing key extraction...');
    const km = new KeyManager();

    // 1. Comma separated in API_KEY
    const env1 = { API_KEY: 'key1, key2,key3,   key4,key5' };
    const keys1 = km.extractKeys(env1);
    assert.deepStrictEqual(keys1, ['key1', 'key2', 'key3', 'key4', 'key5']);

    // 2. Comma separated in API_KEYS
    const env2 = { API_KEYS: 'k1,k2,k3,k4,k5' };
    const keys2 = km.extractKeys(env2);
    assert.deepStrictEqual(keys2, ['k1', 'k2', 'k3', 'k4', 'k5']);

    // 3. Numbered keys
    const env3 = {
        API_KEY_1: 'num1',
        API_KEY_2: 'num2',
        API_KEY_3: 'num3',
        API_KEY_4: 'num4',
        API_KEY_5: 'num5'
    };
    const keys3 = km.extractKeys(env3);
    assert.deepStrictEqual(keys3, ['num1', 'num2', 'num3', 'num4', 'num5']);

    // 4. Semicolon or newlines
    const env4 = { API_KEY: 'alpha;\nbeta;\ngamma' };
    const keys4 = km.extractKeys(env4);
    assert.deepStrictEqual(keys4, ['alpha', 'beta', 'gamma']);

    // 5. Deduplication
    const env5 = { API_KEY: 'key1, key2', API_KEYS: 'key2, key3', API_KEY_1: 'key1', API_KEY_2: 'key4' };
    const keys5 = km.extractKeys(env5);
    assert.deepStrictEqual(keys5, ['key2', 'key3', 'key1', 'key4']);

    console.log('✓ Key extraction tests passed');
}

function testRoundRobinRotation() {
    console.log('Testing round-robin rotation...');
    const km = new KeyManager();
    km.currentIndex = 0;
    const env = { API_KEY: 'key1,key2,key3,key4,key5' };

    const sequence = [];
    for (let i = 0; i < 12; i++) {
        sequence.push(km.getNextApiKey(env));
    }

    const expected = [
        'key1', 'key2', 'key3', 'key4', 'key5',
        'key1', 'key2', 'key3', 'key4', 'key5',
        'key1', 'key2'
    ];
    assert.deepStrictEqual(sequence, expected);
    console.log('✓ Round-robin rotation tests passed');
}

function testRateLimitCooldown() {
    console.log('Testing rate limit cooldown and skip...');
    const km = new KeyManager();
    km.currentIndex = 0;
    const env = { API_KEY: 'key1,key2,key3,key4,key5' };

    // Request 1 -> key1
    assert.strictEqual(km.getNextApiKey(env), 'key1');
    // Request 2 -> key2
    assert.strictEqual(km.getNextApiKey(env), 'key2');

    // Mark key3 as rate-limited
    km.markRateLimited('key3', 500); // 500ms cooldown

    // Next request should skip key3 and return key4!
    const next1 = km.getNextApiKey(env);
    assert.strictEqual(next1, 'key4');

    // Next request -> key5
    const next2 = km.getNextApiKey(env);
    assert.strictEqual(next2, 'key5');

    // Next request -> key1 (skipping key3)
    const next3 = km.getNextApiKey(env);
    assert.strictEqual(next3, 'key1');

    console.log('✓ Rate-limit cooldown test passed');
}

function testHeaders() {
    console.log('Testing getApiHeaders...');
    const km = new KeyManager();
    km.currentIndex = 0;
    const env = { API_KEY: 'keyA,keyB' };

    assert.deepStrictEqual(km.getApiHeaders(env), { 'X-API-Key': 'keyA' });
    assert.deepStrictEqual(km.getApiHeaders(env), { 'X-API-Key': 'keyB' });
    assert.deepStrictEqual(km.getApiHeaders(env), { 'X-API-Key': 'keyA' });
    console.log('✓ getApiHeaders test passed');
}

function runAll() {
    testKeyExtraction();
    testRoundRobinRotation();
    testRateLimitCooldown();
    testHeaders();
    testMemoryCache();
    console.log('\nAll tests passed successfully!\n');
}

runAll();
