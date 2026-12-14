import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStore } from '../src/db/store.js';
import { BlackjackTable } from '../src/engine/BlackjackTable.js';
import { evaluateBlackjackHand } from '../../shared/blackjackLogic.js';

test('blackjack logic: soft aces, bust, and natural 21', () => {
  const bj = evaluateBlackjackHand([
    { rank: 14, suit: 'spades' },
    { rank: 13, suit: 'hearts' },
  ]);
  assert.equal(bj.total, 21);
  assert.equal(bj.isBlackjack, true);
  assert.equal(bj.isSoft, true);

  const soft18 = evaluateBlackjackHand([
    { rank: 14, suit: 'spades' },
    { rank: 7, suit: 'hearts' },
  ]);
  assert.equal(soft18.total, 18);
  assert.equal(soft18.isSoft, true);
  assert.equal(soft18.isBlackjack, false);

  const hard13 = evaluateBlackjackHand([
    { rank: 14, suit: 'spades' },
    { rank: 7, suit: 'hearts' },
    { rank: 5, suit: 'clubs' },
  ]);
  assert.equal(hard13.total, 13);
  assert.equal(hard13.isSoft, false);
  assert.equal(hard13.isBust, false);
});

test('blackjack table: bet, deal, hidden dealer hole card, stand & settle', async () => {
  const store = new PlayerStore({ filePath: ':memory:' });
  await store.init();
  const p1 = await store.getOrCreatePlayer({ id: 'bj1', name: 'Player1' });

  let pushedStats = null;
  const table = new BlackjackTable({
    id: 'bj-test',
    minBet: 25,
    maxBet: 1000,
    turnTimeoutSec: 0,
    dealerStepDelayMs: 0,
    settlementDelayMs: 50000,
    store,
    onPlayerStatsChange: (_pid, stats) => {
      pushedStats = stats;
    },
  });

  await table.sit(p1, 0);
  const betRes = await table.placeBet('bj1', 100);
  assert.equal(betRes.ok, true);
  assert.equal(betRes.balance, 9900);

  await table.markReady('bj1');

  if (table.phase === 'player_turns') {
    const view = table.getStateForPlayer('bj1');
    assert.equal(view.dealerCards[1].hidden, true);
    const actRes = await table.applyAction('bj1', 'stand');
    assert.equal(actRes.ok, true);
  }

  assert.equal(table.phase, 'settlement');
  const settledView = table.getStateForPlayer('bj1');
  assert.ok(settledView.dealerCards.every((c) => !c.hidden));
  const hand = settledView.seats[0].hands[0];
  assert.ok(['blackjack', 'win', 'push', 'lose', 'bust'].includes(hand.result));
  assert.ok(pushedStats !== null);
  assert.equal(pushedStats.bjHands, 1);

  table.destroy();
  await store.close();
});
