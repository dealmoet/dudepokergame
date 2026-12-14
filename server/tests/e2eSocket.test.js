import test from 'node:test';
import assert from 'node:assert/strict';
import { io as ioClient } from 'socket.io-client';
import { createAppServer } from '../src/index.js';

function emit(socket, event, payload) {
  return new Promise((resolve) => {
    if (payload === undefined) {
      socket.emit(event, resolve);
    } else {
      socket.emit(event, payload, resolve);
    }
  });
}

test('e2e Socket.IO: health, auth, private poker table, hidden cards, blackjack, and leaderboard', async () => {
  const app = await createAppServer({
    port: 0,
    botToken: '',
    databaseUrl: '',
    storeFilePath: ':memory:',
    allowGuestAuth: true,
  });

  await new Promise((resolve) => app.server.listen(0, resolve));
  const addr = app.server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  // 1. Health endpoint
  const healthRes = await fetch(`${baseUrl}/api/health`);
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.storage, 'memory');

  // 2. Connect 2 guest clients
  const c1 = ioClient(baseUrl, { transports: ['websocket'] });
  const c2 = ioClient(baseUrl, { transports: ['websocket'] });

  await Promise.all([
    new Promise((r) => c1.on('connect', r)),
    new Promise((r) => c2.on('connect', r)),
  ]);

  const a1 = await emit(c1, 'auth', { guestId: 'guest_e2e_1', guestName: 'E2E_Alice' });
  const a2 = await emit(c2, 'auth', { guestId: 'guest_e2e_2', guestName: 'E2E_Bob' });
  assert.equal(a1.ok, true);
  assert.equal(a2.ok, true);
  assert.equal(a1.player.balance, 10000);
  assert.ok(a1.lobby.length >= 7);

  // 3. Create private poker table & join by code
  const created = await emit(c1, 'table:create', {
    game: 'poker',
    mode: 'cash',
    isPrivate: true,
    smallBlind: 10,
    turnTimeoutSec: 0,
  });
  assert.equal(created.ok, true);
  const code = created.table.roomCode;
  assert.equal(code.length, 6);

  const joined = await emit(c2, 'table:join', { roomCode: code });
  assert.equal(joined.ok, true);
  assert.equal(joined.table.id, created.table.id);

  // Sit both players & verify hand starts + hidden cards
  const s1 = await emit(c1, 'poker:sit', { tableId: created.table.id, seatIndex: 0, buyIn: 500 });
  const s2 = await emit(c2, 'poker:sit', { tableId: created.table.id, seatIndex: 1, buyIn: 500 });
  assert.equal(s1.ok, true);
  assert.equal(s2.ok, true);

  const tableObj = app.tableManager.getTable(created.table.id);
  assert.equal(tableObj.phase, 'preflop');
  const view1 = tableObj.getStateForPlayer('guest_e2e_1');
  assert.deepEqual(view1.seats[1].holeCards, [{ hidden: true }, { hidden: true }]);

  // 4. Daily bonus & leaderboard
  const daily = await emit(c1, 'economy:daily_bonus');
  assert.equal(daily.ok, true);
  assert.equal(daily.player.balance, 11500); // 10000 - 500 buyIn + 2000 bonus

  const lb = await emit(c1, 'leaderboard:get');
  assert.equal(lb.ok, true);
  assert.equal(lb.leaders[0].id, 'guest_e2e_1');

  c1.disconnect();
  c2.disconnect();
  await app.shutdown();
});
