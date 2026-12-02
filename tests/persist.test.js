import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

/**
 * Cold-start persistence test.
 * Spins up a tiny mock of the Supabase REST API, points the app at it,
 * writes data, then RE-IMPORTS the db module (= a fresh serverless cold start)
 * and verifies users / watchlists / VIP sessions / cached products came back.
 */

function startMockSupabase() {
  let row = null;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'GET' && url.pathname === '/rest/v1/ecom_store') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify(row ? [{ data: row }] : []));
    }
    if (req.method === 'POST' && url.pathname === '/rest/v1/ecom_store') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const parsed = JSON.parse(body || '[]');
        row = parsed[0]?.data ?? null;
        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end('[]');
      });
      return;
    }
    res.writeHead(404).end('{}');
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, getRow: () => row }));
  });
}

test('PERSIST 1: store rehydrates from Supabase/Upstash after a serverless cold start', async () => {
  const { server, port, getRow } = await startMockSupabase();
  process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.ECOM_DATA_DIR = '/tmp/ecom-persist-test';

  try {
    // ---- "Instance 1" ----
    const db1 = await import(`../server/db.js?boot=1`);
    assert.equal(db1.getPersistStatus().backend, 'supabase');
    assert.equal(db1.getPersistStatus().permanent, true);

    const store1 = db1.readStore();
    store1.users = [
      { id: 'u1', email: 'friend@example.com', name: 'Friend', passwordHash: 'x', plan: 'pro', createdAt: new Date().toISOString() },
    ];
    store1.userSavedProducts = { u1: [{ id: 'amz-test', title: 'Saved product' }] };
    store1.ownerSessions = { 'cid:device-1': Date.now() + 86_400_000 };
    store1.asinCache = { B00TEST123: { product: { id: 'amz-test' }, cachedAt: new Date().toISOString() } };
    db1.writeStore(store1);
    await db1.flushStoreWrites();

    assert.ok(getRow(), 'snapshot must be written to the remote database');
    assert.equal(getRow().users.length, 1);

    // ---- "Instance 2" (cold start: brand new module instance, empty /tmp) ----
    const db2 = await import(`../server/db.js?boot=2`);
    await db2.hydrateRemoteStore(); // what the server's first-request middleware does
    const store2 = db2.readStore();
    assert.equal(store2.users.length, 1, 'user accounts survive cold start');
    assert.equal(store2.users[0].email, 'friend@example.com');
    assert.deepEqual(store2.userSavedProducts.u1, [{ id: 'amz-test', title: 'Saved product' }], 'watchlists survive');
    assert.ok(store2.ownerSessions['cid:device-1'] > Date.now(), 'VIP session survives');
    assert.ok(store2.asinCache.B00TEST123, 'cached products survive');
  } finally {
    server.close();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  }
});

test('PERSIST 2: Upstash Redis backend is supported as an alternative', async () => {
  let stored = null;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname.startsWith('/get/')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ result: stored }));
    }
    if (url.pathname.startsWith('/set/')) {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        stored = body;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ result: 'OK' }));
      });
      return;
    }
    res.writeHead(404).end('{}');
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  process.env.UPSTASH_REDIS_REST_URL = `http://127.0.0.1:${port}`;
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

  try {
    const db = await import(`../server/db.js?boot=3`);
    assert.equal(db.getPersistStatus().backend, 'upstash');
    const store = db.readStore();
    store.users = [{ id: 'u2', email: 'redis@example.com', plan: 'free' }];
    db.writeStore(store);
    await db.flushStoreWrites();
    assert.ok(stored && stored.includes('redis@example.com'), 'value written to Upstash');

    const dbAfter = await import(`../server/db.js?boot=4`);
    await dbAfter.hydrateRemoteStore();
    assert.equal(dbAfter.readStore().users[0].email, 'redis@example.com');
  } finally {
    server.close();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});
