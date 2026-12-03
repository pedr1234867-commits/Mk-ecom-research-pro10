import test from 'node:test';
import assert from 'node:assert/strict';
import { generateInviteCode } from '../server/index.js';

test('invite codes have the VIP-XXXX-XXXX format', () => {
  const code = generateInviteCode();
  assert.match(code, /^VIP-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
});

test('invite codes are unique and avoid ambiguous characters', () => {
  const codes = new Set();
  for (let i = 0; i < 250; i++) codes.add(generateInviteCode());
  assert.equal(codes.size, 250, 'codes must not repeat');
  for (const c of codes) {
    const randomPart = c.replace(/^VIP-/, '').replace(/-/g, '');
    assert.ok(!/[IO01]/.test(randomPart), `ambiguous characters in ${c}`);
    assert.equal(c.length, 13);
  }
});
