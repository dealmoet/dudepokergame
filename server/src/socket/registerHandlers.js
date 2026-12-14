import { authenticatePayload } from '../auth/telegramAuth.js';
import { rememberTelegramPhotoUrl } from '../bot/avatarProxy.js';
import { isAdminUser } from '../config.js';

export function registerSocketHandlers(io, { store, tableManager, config }) {
  io.on('connection', (socket) => {
    const requireAuth = () => {
      if (!socket.data.playerId) {
        return null;
      }
      return socket.data.playerId;
    };

    const reply = (cb, res) => {
      if (typeof cb === 'function') cb(res);
    };

    socket.on('auth', async (payload, cb) => {
      try {
        const authRes = authenticatePayload(payload, config);
        if (!authRes.ok) {
          return reply(cb, { ok: false, error: authRes.error });
        }

        if (authRes.user.telegramId && authRes.user.photoUrl) {
          rememberTelegramPhotoUrl(authRes.user.telegramId, authRes.user.photoUrl);
        }

        const player = await store.getOrCreatePlayer(authRes.user);
        const isAdmin = isAdminUser(authRes.user, config);
        socket.data.playerId = player.id;
        socket.data.user = authRes.user;
        socket.data.isAdmin = isAdmin;
        tableManager.registerSocket(player.id, socket);

        return reply(cb, {
          ok: true,
          player: { ...player, isAdmin },
          lobby: tableManager.getLobbyList(),
          config: {
            botUsername: config.botUsername,
            appShortName: config.appShortName,
          },
        });
      } catch (err) {
        return reply(cb, { ok: false, error: 'Ошибка авторизации' });
      }
    });

    socket.on('lobby:get', (cb) => {
      reply(cb, { ok: true, lobby: tableManager.getLobbyList() });
    });

    socket.on('profile:get', async (cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const player = await store.getPlayer(pid);
      reply(cb, {
        ok: true,
        player: player ? { ...player, isAdmin: Boolean(socket.data.isAdmin) } : null,
      });
    });

    socket.on('profile:set_avatar', async ({ avatar } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const res = await store.setAvatar(pid, avatar);
      if (res.ok) {
        const tableIds = tableManager.playerTables.get(pid);
        if (tableIds) {
          for (const tid of tableIds) {
            const t = tableManager.getTable(tid);
            t?.updatePlayerAvatar?.(pid, res.player.avatar, res.player.photoUrl);
          }
        }
      }
      reply(cb, res);
    });

    socket.on('economy:daily_bonus', async (cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const res = await store.claimDailyBonus(pid);
      if (res.ok) tableManager.emitBalance(pid, res.player.balance);
      reply(cb, res);
    });

    socket.on('economy:refill', async (cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const res = await store.claimEmergencyRefill(pid);
      if (res.ok) tableManager.emitBalance(pid, res.player.balance);
      reply(cb, res);
    });

    socket.on('leaderboard:get', async (cb) => {
      const leaders = await store.getLeaderboard(30);
      reply(cb, { ok: true, leaders });
    });

    socket.on('admin:players', async ({ search = '' } = {}, cb) => {
      if (!socket.data.isAdmin) {
        return reply(cb, { ok: false, error: 'Нет прав доступа' });
      }
      const players = await store.listPlayers({ search, limit: 100 });
      reply(cb, { ok: true, players });
    });

    socket.on('admin:adjust_credits', async ({ playerId, amount, mode = 'add' } = {}, cb) => {
      if (!socket.data.isAdmin) {
        return reply(cb, { ok: false, error: 'Нет прав доступа' });
      }
      if (!playerId || typeof playerId !== 'string') {
        return reply(cb, { ok: false, error: 'Укажите игрока' });
      }
      const num = Math.trunc(Number(amount));
      if (!Number.isFinite(num) || Math.abs(num) > 100_000_000) {
        return reply(cb, { ok: false, error: 'Некорректная сумма' });
      }
      if (mode === 'set') {
        if (num < 0) return reply(cb, { ok: false, error: 'Баланс не может быть отрицательным' });
        const res = await store.setBalance(playerId, num, 'admin_set');
        if (res.ok) tableManager.emitBalance(playerId, res.player.balance);
        return reply(cb, res.ok ? { ok: true, player: res.player } : res);
      }

      if (num === 0) {
        return reply(cb, { ok: false, error: 'Сумма должна быть отлична от нуля' });
      }
      const res = await store.adjustBalance(
        playerId,
        num,
        num >= 0 ? 'admin_grant' : 'admin_deduct'
      );
      if (res.ok) tableManager.emitBalance(playerId, res.player.balance);
      return reply(cb, res.ok ? { ok: true, player: res.player } : res);
    });

    socket.on('table:create', async (params, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const player = await store.getPlayer(pid);
      if (!player) return reply(cb, { ok: false, error: 'Игрок не найден' });

      const table = tableManager.createCustomTable(player, params);
      tableManager.joinTableRoom(pid, table.id, socket);
      reply(cb, {
        ok: true,
        table: table.getStateForPlayer(pid),
      });
    });

    socket.on('table:join', async ({ tableId, roomCode } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId || roomCode);
      if (!table) return reply(cb, { ok: false, error: 'Стол не найден' });

      tableManager.joinTableRoom(pid, table.id, socket);
      reply(cb, { ok: true, table: table.getStateForPlayer(pid) });
    });

    socket.on('table:leave', async ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      if (tableId) {
        await tableManager.leaveTableRoom(pid, tableId, socket);
      }
      reply(cb, { ok: true });
    });

    // Poker actions
    socket.on('poker:sit', async ({ tableId, seatIndex, buyIn } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'poker') return reply(cb, { ok: false, error: 'Стол не найден' });
      const player = await store.getPlayer(pid);
      const res = await table.sit(player, seatIndex, buyIn);
      reply(cb, res);
    });

    socket.on('poker:stand', async ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'poker') return reply(cb, { ok: false, error: 'Стол не найден' });
      const res = await table.stand(pid);
      reply(cb, res);
    });

    socket.on('poker:rebuy', async ({ tableId, amount } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'poker') return reply(cb, { ok: false, error: 'Стол не найден' });
      const res = await table.rebuy(pid, amount);
      reply(cb, res);
    });

    socket.on('poker:action', async ({ tableId, action, amount } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'poker') return reply(cb, { ok: false, error: 'Стол не найден' });
      const res = await table.applyAction(pid, { action, amount });
      reply(cb, res);
    });

    socket.on('poker:sit_out_toggle', ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'poker') return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, table.toggleSitOut(pid));
    });

    socket.on('poker:start_sng', ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'poker') return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, table.startSng(pid));
    });

    // Blackjack actions
    socket.on('bj:sit', async ({ tableId, seatIndex } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'blackjack') return reply(cb, { ok: false, error: 'Стол не найден' });
      const player = await store.getPlayer(pid);
      reply(cb, await table.sit(player, seatIndex));
    });

    socket.on('bj:stand', async ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'blackjack') return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, await table.stand(pid));
    });

    socket.on('bj:bet', async ({ tableId, amount } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'blackjack') return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, await table.placeBet(pid, amount));
    });

    socket.on('bj:clear_bet', async ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'blackjack') return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, await table.clearBet(pid));
    });

    socket.on('bj:ready', async ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'blackjack') return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, await table.markReady(pid));
    });

    socket.on('bj:action', async ({ tableId, action } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || table.game !== 'blackjack') return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, await table.applyAction(pid, action));
    });

    // Common table management & social
    socket.on('table:add_bot', ({ tableId } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || typeof table.addBot !== 'function') {
        return reply(cb, { ok: false, error: 'Боты доступны только в покере' });
      }
      reply(cb, table.addBot(pid));
    });

    socket.on('table:remove_bot', async ({ tableId, seatIndex } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table || typeof table.removeBot !== 'function') {
        return reply(cb, { ok: false, error: 'Недоступно' });
      }
      if (table.isPrivate && table.hostId && pid !== table.hostId) {
        return reply(cb, { ok: false, error: 'Только хост может удалить бота' });
      }
      reply(cb, await table.removeBot(seatIndex));
    });

    socket.on('table:kick', async ({ tableId, seatIndex } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table) return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, await table.kickPlayer(pid, seatIndex));
    });

    socket.on('table:emoji', ({ tableId, emoji } = {}, cb) => {
      const pid = requireAuth();
      if (!pid) return reply(cb, { ok: false, error: 'Не авторизован' });
      const table = tableManager.getTable(tableId);
      if (!table) return reply(cb, { ok: false, error: 'Стол не найден' });
      reply(cb, table.sendEmoji(pid, emoji));
    });

    socket.on('disconnect', () => {
      if (socket.data.playerId) {
        tableManager.unregisterSocket(socket.data.playerId, socket.id);
      }
    });
  });
}
