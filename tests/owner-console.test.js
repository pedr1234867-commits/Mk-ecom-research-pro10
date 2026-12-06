/**
 * TASK 33 — LIVE USERS / FRIENDS / OWNER SESSIONS MANAGER (Owner Admin Console)
 *
 * Proves the three things the Master Owner asked for:
 *   1. Friends & VIP invite codes are listed live and one click revokes them — the friend's
 *      very NEXT API call is back to Public Free Mode (no restart, no waiting).
 *   2. Every owner unlock is a named, revocable device session (session_id, device label,
 *      unlocked_at, last_seen) with per-device revoke + "log out all other devices".
 *   3. Registered (public & paid) users are listed and can be suspended/restored.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import './helpers/isolate-data.js';
import fs from 'fs';
import path from 'path';
import { createApp } from '../server/index.js';
import { signAuthToken } from '../server/engines/authEngine.js';

process.env.OWNER_PASSWORD = process.env.OWNER_PASSWORD || 'Muhammd 3610';
const OWNER_PIN = process.env.OWNER_PASSWORD;

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const WINDOWS_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function withServer(fn) {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await fn(base);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

// Every simulated device gets its own public IP so the owner/admin rate limiter (12/min/IP)
// behaves exactly like it does for real devices behind different networks.
let ipCounter = 0;
const nextIp = () => `203.0.113.${++ipCounter % 250}`;

const post = (base, url, body, headers = {}) =>
  fetch(`${base}${url}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': nextIp(), ...headers },
    body: JSON.stringify(body || {}),
  });

const get = (base, url, headers = {}) =>
  fetch(`${base}${url}`, { headers: { 'x-forwarded-for': nextIp(), ...headers } });

/** Owner unlock → returns the Set-Cookie value holding the signed owner token. */
async function unlock(base, { cid, ua }) {
  const res = await post(base, '/api/admin/verify-pin', { pin: OWNER_PIN }, { 'x-client-id': cid, 'User-Agent': ua });
  assert.equal(res.status, 200, 'owner unlock should succeed');
  const cookie = String(res.headers.getSetCookie?.()[0] || res.headers.get('set-cookie') || '').split(';')[0];
  const json = await res.json();
  assert.ok(cookie.startsWith('ecom_owner='), 'owner cookie must be set');
  return { cookie, json };
}

test('T33 1: the console overview is owner-only and reports storage backend', async () => {
  await withServer(async (base) => {
    const denied = await get(base, '/api/admin/console/overview');
    assert.equal(denied.status, 403, 'anonymous visitors can never read the console');

    const ok = await get(base, '/api/admin/console/overview', { 'x-admin-pin': OWNER_PIN });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.ok(Array.isArray(data.friends), 'friends table array');
    assert.ok(Array.isArray(data.ownerSessions), 'owner sessions array');
    assert.ok(Array.isArray(data.users), 'registered users array');
    assert.equal(typeof data.activeFriends, 'number', 'live Active Friends counter');
    assert.equal(typeof data.activeOwnerSessions, 'number', 'live Active Owner Sessions counter');
    assert.ok(data.storage && typeof data.storage.backend === 'string', 'storage backend is disclosed');
  });
});

test('T33 2: every owner unlock becomes a named, revocable device session', async () => {
  await withServer(async (base) => {
    const phone = await unlock(base, { cid: 'owner-iphone', ua: IPHONE_UA });
    const pc = await unlock(base, { cid: 'owner-windows', ua: WINDOWS_UA });
    assert.ok(phone.json.sessionId && pc.json.sessionId, 'unlock returns the session id');
    assert.notEqual(phone.json.sessionId, pc.json.sessionId, 'each device gets its own session');

    const overview = await (
      await get(base, '/api/admin/console/overview', { Cookie: phone.cookie })
    ).json();
    assert.equal(overview.activeOwnerSessions, 2);
    assert.equal(overview.currentSessionId, phone.json.sessionId, 'the caller is marked as "this device"');

    const labels = overview.ownerSessions.map((s) => s.device_label);
    assert.ok(labels.some((l) => /iPhone/.test(l)), `iPhone label missing: ${labels}`);
    assert.ok(labels.some((l) => /Windows · Chrome/.test(l)), `Windows Chrome label missing: ${labels}`);
    for (const s of overview.ownerSessions) {
      assert.ok(s.session_id, 'session id present');
      assert.ok(s.unlocked_at > 0, 'unlocked_at present');
      assert.ok(s.last_seen >= s.unlocked_at, 'last_seen present');
    }

    // Revoking the OTHER device locks it out on its very next call…
    const revoke = await post(
      base,
      '/api/admin/owner-sessions/revoke',
      { sessionId: pc.json.sessionId },
      { Cookie: phone.cookie }
    );
    assert.equal(revoke.status, 200);
    const after = await revoke.json();
    assert.equal(after.overview.activeOwnerSessions, 1);

    const pcAfter = await get(base, '/api/admin/console/overview', { Cookie: pc.cookie });
    assert.equal(pcAfter.status, 403, 'revoked device is locked out immediately');
    const phoneAfter = await get(base, '/api/admin/console/overview', { Cookie: phone.cookie });
    assert.equal(phoneAfter.status, 200, 'this device keeps working');
  });
});

test('T33 3: "Log Out All Other Owner Devices" keeps the pressing device signed in', async () => {
  await withServer(async (base) => {
    const a = await unlock(base, { cid: 'owner-a', ua: IPHONE_UA });
    const b = await unlock(base, { cid: 'owner-b', ua: WINDOWS_UA });
    const c = await unlock(base, { cid: 'owner-c', ua: 'Mozilla/5.0 (Android 14; Mobile) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36' });

    const res = await post(base, '/api/admin/owner-sessions/logout-others', {}, { Cookie: a.cookie });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.overview.activeOwnerSessions, 1, 'only this device survives');

    assert.equal((await get(base, '/api/admin/console/overview', { Cookie: a.cookie })).status, 200);
    assert.equal((await get(base, '/api/admin/console/overview', { Cookie: b.cookie })).status, 403);
    assert.equal((await get(base, '/api/admin/console/overview', { Cookie: c.cookie })).status, 403);
  });
});

test('T33 4: revoking a Friend code kicks that friend back to Public Free Mode on the next API call', async () => {
  await withServer(async (base) => {
    const created = await post(
      base,
      '/api/admin/invite-codes',
      { plan: 'friend', label: 'Ali', days: 30, maxUses: 1 },
      { 'x-admin-pin': OWNER_PIN }
    );
    assert.equal(created.status, 200);
    const { code } = await created.json();
    assert.match(code.code || code, /^(FRIEND|VIP)-[A-Z2-9]{4}-[A-Z2-9]{4}$/);

    // Friend redeems it on their phone → full product access
    const redeem = await post(base, '/api/vip/redeem', { code: code.code || code }, { 'x-client-id': 'friend-ali-phone' });
    assert.equal(redeem.status, 200, 'friend redeems the code');

    const friendPass = await (
      await get(base, '/api/vip/pass', { 'x-client-id': 'friend-ali-phone' })
    ).json();
    assert.equal(friendPass.active, true, 'friend is on an active pass');
    const before = await (
      await get(base, '/api/catalog?platform=all&includeLive=false', { 'x-client-id': 'friend-ali-phone' })
    ).json();
    assert.ok(before.items.length > 5, 'friend sees far more than the 5 free cards');

    // Console shows the friend with a live device label + last active
    const overview = await (
      await get(base, '/api/admin/console/overview', { 'x-admin-pin': OWNER_PIN })
    ).json();
    const friendRow = overview.friends.find((f) => f.code === (code.code || code));
    assert.ok(friendRow, 'friend appears in the console table');
    assert.equal(friendRow.label, 'Ali');
    assert.equal(friendRow.plan, 'friend');
    assert.equal(friendRow.status, 'active');
    assert.ok(friendRow.activeDevices >= 1, 'live device count');
    assert.ok(friendRow.lastActiveAt, 'last active timestamp');

    // ONE CLICK revoke
    const revoked = await post(
      base,
      '/api/admin/friends/revoke',
      { code: code.code || code },
      { 'x-admin-pin': OWNER_PIN }
    );
    assert.equal(revoked.status, 200);
    const revokedData = await revoked.json();
    assert.equal(revokedData.revoked, true);
    assert.ok(revokedData.devicesKilled >= 1, 'live device passes are killed too');

    // …the friend's NEXT call is already Free Mode again (within seconds, no restart)
    const afterPass = await (
      await get(base, '/api/vip/pass', { 'x-client-id': 'friend-ali-phone' })
    ).json();
    assert.equal(afterPass.active, false, 'pass is dead on the next API call');

    const afterCatalog = await (
      await get(base, '/api/catalog?platform=all&includeLive=false', { 'x-client-id': 'friend-ali-phone' })
    ).json();
    assert.equal(afterCatalog.freePlanLocked, true, 'friend is paywalled again');
    // Public free tier = 5 cards per platform, so 20 across the 4 marketplaces at most.
    assert.ok(afterCatalog.items.length <= 20, `friend still sees the full DB: ${afterCatalog.items.length}`);
    assert.ok(afterCatalog.items.length < before.items.length, 'access actually shrank after the revoke');

    const redeemAgain = await post(base, '/api/vip/redeem', { code: code.code || code }, { 'x-client-id': 'friend-ali-phone' });
    assert.equal(redeemAgain.status, 410, 'a revoked code can never be redeemed again');

    const finalOverview = await (
      await get(base, '/api/admin/console/overview', { 'x-admin-pin': OWNER_PIN })
    ).json();
    const finalRow = finalOverview.friends.find((f) => f.code === (code.code || code));
    assert.equal(finalRow.status, 'revoked');
    assert.equal(finalRow.revoked, true);
  });
});

test('T33 5: registered users are listed and suspension instantly drops them to Free Mode', async () => {
  await withServer(async (base) => {
    const email = `paid-${Date.now()}@example.com`;
    const signup = await post(base, '/api/auth/signup', { email, password: 'secret123', name: 'Paid Fred' });
    assert.equal(signup.status, 201);
    const { token } = await signup.json();

    // Owner upgrades them to ELITE through the existing plan endpoint
    const upgraded = await post(
      base,
      '/api/admin/users/plan',
      { identifier: email, plan: 'elite' },
      { 'x-admin-pin': OWNER_PIN }
    );
    assert.equal(upgraded.status, 200);

    const list = await (
      await get(base, '/api/admin/console/overview', { 'x-admin-pin': OWNER_PIN })
    ).json();
    const row = list.users.find((u) => u.email === email);
    assert.ok(row, 'user appears in the Registered Users table');
    assert.equal(row.plan, 'elite', 'paid plan is preserved (not coerced to pro/free)');
    assert.equal(row.suspended, false);
    assert.equal(typeof row.searchesUsed, 'number');
    assert.ok(row.joined_at, 'joined_at present');

    const meBefore = await (await get(base, '/api/auth/me', { Authorization: `Bearer ${token}` })).json();
    assert.equal(meBefore.tier, 'elite');

    // Suspend
    const susp = await post(base, '/api/admin/users/suspend', { identifier: email, suspended: true }, { 'x-admin-pin': OWNER_PIN });
    assert.equal(susp.status, 200);

    const meAfter = await (await get(base, '/api/auth/me', { Authorization: `Bearer ${token}` })).json();
    assert.equal(meAfter.suspended, true, 'the account reports its suspension');
    assert.equal(meAfter.tier, 'free', 'suspended user drops to Public Free Mode immediately');
    assert.equal(meAfter.authenticated, false);

    const loginBlocked = await post(base, '/api/auth/login', { email, password: 'secret123' });
    assert.equal(loginBlocked.status, 403, 'a suspended user cannot log back in');

    // Restore
    await post(base, '/api/admin/users/suspend', { identifier: email, suspended: false }, { 'x-admin-pin': OWNER_PIN });
    const meRestored = await (await get(base, '/api/auth/me', { Authorization: `Bearer ${token}` })).json();
    assert.equal(meRestored.suspended, false);
    assert.equal(meRestored.tier, 'elite', 'plan returns after restore');
  });
});

test('T33 6: managing access never rate-limits the owner, but PIN guessing still does', async () => {
  await withServer(async (base) => {
    const { cookie } = await unlock(base, { cid: 'owner-ratelimit', ua: WINDOWS_UA });
    let ok200 = 0;
    for (let i = 0; i < 25; i++) {
      const res = await get(base, '/api/admin/console/overview', { Cookie: cookie });
      if (res.status === 200) ok200 += 1;
    }
    assert.equal(ok200, 25, 'the owner console reads are not throttled into a lockout');

    // Brute force on the PIN endpoint keeps its own tight budget (12/min).
    let sawLimit = false;
    for (let i = 0; i < 16; i++) {
      const res = await post(base, '/api/admin/verify-pin', { pin: `guess-${i}` }, { 'x-forwarded-for': '192.0.2.77' });
      if (res.status === 429) {
        sawLimit = true;
        break;
      }
    }
    assert.equal(sawLimit, true, 'wrong PIN guesses are still rate limited');
  });
});

test('T33 8: a wiped serverless store never logs the owner out, but a revoke always sticks', async () => {
  await withServer(async (base) => {
    // A signed owner cookie whose session record does not exist yet (fresh lambda / wiped store)
    const orphanSid = 'os-orphan-session-01';
    const token = signAuthToken({ id: 'site-owner', email: 'owner@local', role: 'owner' }, { sid: orphanSid });
    const cookie = `ecom_owner=${encodeURIComponent(token)}`;

    const res1 = await get(base, '/api/admin/console/overview', { Cookie: cookie });
    assert.equal(res1.status, 200, 'a valid owner cookie is not rejected just because the record is gone');
    const data = await res1.json();
    const re = (data.ownerSessions || []).find((s) => s.session_id === orphanSid);
    assert.ok(re, 'the session is re-registered from the signed token');

    // Now revoke it → it must stay revoked even with the same cookie
    const revoke = await post(base, '/api/admin/owner-sessions/revoke', { sessionId: orphanSid }, { 'x-admin-pin': OWNER_PIN });
    assert.equal(revoke.status, 200);
    const res2 = await get(base, '/api/admin/console/overview', { Cookie: cookie });
    assert.equal(res2.status, 403, 'an explicitly revoked session is refused');
  });
});

test('T33 7: the Owner Console UI ships the three live tables and their red buttons', () => {
  const settings = fs.readFileSync(path.resolve(process.cwd(), 'src/components/SettingsView.tsx'), 'utf-8');
  const consoleFile = fs.readFileSync(path.resolve(process.cwd(), 'src/components/OwnerAccessConsole.tsx'), 'utf-8');
  const src = `${settings}\n${consoleFile}`;
  assert.ok(/OwnerAccessConsole/.test(settings), 'the console is mounted inside Owner Settings');
  assert.ok(/isAdminUnlocked && <OwnerAccessConsole/.test(settings), 'only the unlocked owner can see it');
  assert.ok(/Live Users, Friends (&amp;|&) Owner Sessions/.test(src), 'section title');
  assert.ok(/Active Friends:/.test(src), 'Active Friends counter');
  assert.ok(/Active Owner Sessions:/.test(src), 'Active Owner Sessions counter');
  assert.ok(/Revoke & Remove/.test(src), 'friend revoke button');
  assert.ok(/Revoke Device/.test(src), 'per-device revoke button');
  assert.ok(/Log Out All Other Owner Devices/.test(src), 'log out all other devices button');
  assert.ok(/Registered Users/.test(src), 'registered users table');
  assert.ok(/Suspend/.test(src) && /Restore/.test(src), 'suspend / restore toggle');
  assert.ok(/\/api\/admin\/console\/overview/.test(src), 'console talks to the real overview endpoint');
  assert.ok(/\/api\/admin\/friends\/revoke/.test(src), 'friend revoke endpoint wired');
  assert.ok(/\/api\/admin\/owner-sessions\/revoke/.test(src), 'device revoke endpoint wired');
  assert.ok(/\/api\/admin\/owner-sessions\/logout-others/.test(src), 'logout-others endpoint wired');
  assert.ok(/\/api\/admin\/users\/suspend/.test(src), 'suspend endpoint wired');
});
