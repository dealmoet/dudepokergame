import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStore } from '../src/db/store.js';
import { PokerTable } from '../src/engine/PokerTable.js';

test('poker cash: blinds, hidden card security, fold win, and chip conservation', async () => {
  const store = new PlayerStore({ filePath: ':memory:' });
  await store.init();
  const p1 = await store.getOrCreatePlayer({ id: 'p1', name: 'Alice' });
  const p2 = await store.getOrCreatePlayer({ id: 'p2', name: 'Bob' });

  const table = new PokerTable({
    id: 'test-cash',
    mode: 'cash',
    smallBlind: 10,
    bigBlind: 20,
    minBuyIn: 400,
    maxBuyIn: 2000,
    turnTimeoutSec: 0,
    streetDelayMs: 0,
    nextHandDelayMs: 50000,
    store,
  });

  await table.sit(p1, 0, 1000);
  await table.sit(p2, 1, 1000);

  assert.equal(table.phase, 'preflop');
  assert.equal(table.pot, 30);

  // Verify strict hidden-card masking for each player
  const view1 = table.getStateForPlayer('p1');
  const view2 = table.getStateForPlayer('p2');

  assert.equal(view1.seats[0].holeCards.length, 2);
  assert.ok(view1.seats[0].holeCards[0].rank > 0);
  assert.deepEqual(view1.seats[1].holeCards, [{ hidden: true }, { hidden: true }]);

  assert.equal(view2.seats[1].holeCards.length, 2);
  assert.ok(view2.seats[1].holeCards[0].rank > 0);
  assert.deepEqual(view2.seats[0].holeCards, [{ hidden: true }, { hidden: true }]);

  // Current actor folds -> other player wins pot
  const actorId = table.seats[table.turnIndex].playerId;
  const res = await table.applyAction(actorId, { action: 'fold' });
  assert.equal(res.ok, true);
  assert.equal(table.phase, 'finished');
  assert.equal(table.seats[0].stack + table.seats[1].stack, 2000);

  // Stand up returns exact remaining stack to wallet
  await table.stand('p1');
  await table.stand('p2');
  const p1After = await store.getPlayer('p1');
  const p2After = await store.getPlayer('p2');
  assert.equal(p1After.balance + p2After.balance, 20000);

  table.destroy();
  await store.close();
});

test('poker side pots: 3-way all-in splits pots accurately without chip loss', async () => {
  const store = new PlayerStore({ filePath: ':memory:' });
  await store.init();
  const p1 = await store.getOrCreatePlayer({ id: 'p1', name: 'Short' });
  const p2 = await store.getOrCreatePlayer({ id: 'p2', name: 'Mid' });
  const p3 = await store.getOrCreatePlayer({ id: 'p3', name: 'Deep' });

  const table = new PokerTable({
    id: 'test-sidepot',
    mode: 'cash',
    smallBlind: 10,
    bigBlind: 20,
    minBuyIn: 100,
    maxBuyIn: 2000,
    turnTimeoutSec: 0,
    streetDelayMs: 0,
    nextHandDelayMs: 50000,
    store,
  });

  await table.sit(p1, 0, 100);
  await table.sit(p2, 1, 300);
  await table.sit(p3, 2, 1000);

  // Everyone goes all-in
  for (let i = 0; i < 3; i++) {
    if (table.phase === 'showdown' || table.phase === 'finished') break;
    const actor = table.seats[table.turnIndex];
    await table.applyAction(actor.playerId, { action: 'allin' });
  }

  assert.equal(table.phase, 'showdown');
  assert.equal(table.communityCards.length, 5);
  assert.ok(table.lastWinners[0].bestCards.length === 5);
  assert.ok(table.lastWinners[0].handDetail.length > 0);
  const totalOnTable = table.seats.reduce((sum, s) => sum + (s?.stack || 0), 0);
  assert.equal(totalOnTable, 1400);

  table.destroy();
  await store.close();
});

test('poker open table: bot automatically vacates seat when human joins full table', async () => {
  const store = new PlayerStore({ filePath: ':memory:' });
  await store.init();
  const p1 = await store.getOrCreatePlayer({ id: 'p1', name: 'Alice' });
  const p2 = await store.getOrCreatePlayer({ id: 'p2', name: 'Bob' });

  const table = new PokerTable({
    id: 'test-preset-vacate',
    mode: 'cash',
    isPreset: true,
    maxPlayers: 2,
    smallBlind: 10,
    bigBlind: 20,
    minBuyIn: 400,
    maxBuyIn: 2000,
    turnTimeoutSec: 0,
    botDelayMs: 50000,
    streetDelayMs: 0,
    nextHandDelayMs: 50000,
    store,
  });

  await table.sit(p1, 0, 500);
  table.addBot('p1');
  assert.equal(table.getOccupiedCount(), 2);

  // Second human joins full preset table -> bot vacates seat
  const sit2 = await table.sit(p2, null, 500);
  assert.equal(sit2.ok, true);
  assert.equal(table.getHumanCount(), 2);

  table.destroy();
  await store.close();
});

test('poker street pacing: emits equalized bets before dealing next street', async () => {
  const store = new PlayerStore({ filePath: ':memory:' });
  await store.init();
  const p1 = await store.getOrCreatePlayer({ id: 'p1', name: 'Alice' });
  const p2 = await store.getOrCreatePlayer({ id: 'p2', name: 'Bob' });

  const snapshots = [];
  const table = new PokerTable({
    id: 'test-pacing',
    mode: 'cash',
    maxPlayers: 2,
    smallBlind: 10,
    bigBlind: 20,
    minBuyIn: 400,
    maxBuyIn: 2000,
    turnTimeoutSec: 0,
    streetDelayMs: 40,
    nextHandDelayMs: 50000,
    store,
    onStateChange: () => {
      snapshots.push({
        phase: table.phase,
        currentBet: table.currentBet,
        bets: table.seats.map((s) => s?.currentBet ?? null),
        community: table.communityCards.length,
      });
    },
  });

  await table.sit(p1, 0, 1000);
  await table.sit(p2, 1, 1000);

  // First actor raises to 200
  const actor1 = table.seats[table.turnIndex].playerId;
  await table.applyAction(actor1, { action: 'raise', amount: 200 });

  // Second actor calls 200 -> emits intermediate preflop snapshot with both bets at 200
  const actor2 = table.seats[table.turnIndex].playerId;
  await table.applyAction(actor2, { action: 'call' });

  const lastSnap = snapshots[snapshots.length - 1];
  assert.equal(lastSnap.phase, 'preflop');
  assert.equal(lastSnap.community, 0);
  assert.deepEqual(lastSnap.bets, [200, 200]);

  // Wait for streetDelayMs -> flop opens and bets reset to 0
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(table.phase, 'flop');
  assert.equal(table.communityCards.length, 3);
  assert.equal(table.currentBet, 0);

  table.destroy();
  await store.close();
});
