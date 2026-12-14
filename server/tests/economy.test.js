import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStore } from '../src/db/store.js';
import {
  STARTING_BALANCE,
  DAILY_BONUS_AMOUNT,
  REFILL_TARGET,
} from '../../shared/constants.js';

test('economy: starting credits, daily bonus cooldown, emergency refill, and leaderboard', async () => {
  const store = new PlayerStore({ filePath: ':memory:' });
  await store.init();

  const p1 = await store.getOrCreatePlayer({ id: 'u1', name: 'Alice' });
  const p2 = await store.getOrCreatePlayer({ id: 'u2', name: 'Bob' });

  assert.equal(p1.balance, STARTING_BALANCE);

  const t0 = 1_700_000_000_000;
  const bonus1 = await store.claimDailyBonus('u1', t0);
  assert.equal(bonus1.ok, true);
  assert.equal(bonus1.player.balance, STARTING_BALANCE + DAILY_BONUS_AMOUNT);

  // Cooldown prevents immediate second claim
  const bonus2 = await store.claimDailyBonus('u1', t0 + 60_000);
  assert.equal(bonus2.ok, false);
  assert.ok(bonus2.remainingMs > 0);

  // After 24h, claim succeeds again
  const bonus3 = await store.claimDailyBonus('u1', t0 + 24 * 3600 * 1000 + 1);
  assert.equal(bonus3.ok, true);

  // Refill rejected when balance >= 500
  const refillHigh = await store.claimEmergencyRefill('u2', t0);
  assert.equal(refillHigh.ok, false);

  // Drop u2 balance to 200 and claim refill -> becomes 1000
  await store.adjustBalance('u2', -(STARTING_BALANCE - 200), 'test_loss');
  const refillOk = await store.claimEmergencyRefill('u2', t0);
  assert.equal(refillOk.ok, true);
  assert.equal(refillOk.player.balance, REFILL_TARGET);

  // Cannot go negative
  const neg = await store.adjustBalance('u2', -5000, 'invalid');
  assert.equal(neg.ok, false);

  const leaders = await store.getLeaderboard(10);
  assert.equal(leaders[0].id, 'u1');
  assert.equal(leaders[1].id, 'u2');

  const avRes = await store.setAvatar('u1', 'shark');
  assert.equal(avRes.ok, true);
  assert.equal(avRes.player.avatar, 'shark');
  const badAv = await store.setAvatar('u1', 'nonexistent');
  assert.equal(badAv.ok, false);

  await store.close();
});
