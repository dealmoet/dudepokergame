import crypto from 'node:crypto';
import { PRESET_TABLES } from '@pokerbot/shared/constants.js';
import { PokerTable } from './PokerTable.js';
import { BlackjackTable } from './BlackjackTable.js';

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DISCONNECT_GRACE_MS = 30000;
const IDLE_CUSTOM_ROOM_MS = 5 * 60 * 1000;

export class TableManager {
  constructor({ store, io = null }) {
    this.store = store;
    this.io = io;
    this.tables = new Map();
    this.roomCodes = new Map(); // code -> tableId
    this.playerTables = new Map(); // playerId -> Set<tableId>
    this.playerSockets = new Map(); // playerId -> Set<socketId>
    this.disconnectTimers = new Map(); // playerId -> timeout

    this._cleanupInterval = setInterval(() => this._cleanupIdleRooms(), 60000);
    this._initPresets();
  }

  _initPresets() {
    for (const preset of PRESET_TABLES) {
      const table = this._createInstance(preset);
      this.tables.set(table.id, table);
    }
  }

  _createInstance(opts) {
    const callbacks = {
      store: this.store,
      onStateChange: () => this.broadcastTable(opts.id),
      onPlayerBalanceChange: (playerId, balance) => this.emitBalance(playerId, balance),
      onPlayerStatsChange: (playerId, stats) => this.emitStats(playerId, stats),
      onEmoji: (payload) => this.emitEmoji(opts.id, payload),
    };

    if (opts.game === 'blackjack') {
      return new BlackjackTable({ ...opts, ...callbacks });
    }
    return new PokerTable({ ...opts, ...callbacks });
  }

  _generateRoomCode() {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += ROOM_CODE_CHARS[crypto.randomInt(ROOM_CODE_CHARS.length)];
      }
      if (!this.roomCodes.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  createCustomTable(hostPlayer, params = {}) {
    const game = params.game === 'blackjack' ? 'blackjack' : 'poker';
    const isPrivate = params.isPrivate !== false;
    const roomCode = this._generateRoomCode();
    const id = `room_${roomCode}`;

    let opts;
    if (game === 'blackjack') {
      const minBet = Math.max(10, Math.min(5000, Math.trunc(Number(params.minBet || 25))));
      const maxBet = Math.max(minBet * 10, Math.trunc(Number(params.maxBet || minBet * 40)));
      opts = {
        id,
        roomCode,
        game: 'blackjack',
        mode: 'blackjack',
        name: (params.name || `Блекджек ${roomCode}`).slice(0, 32),
        isPreset: false,
        isPrivate,
        hostId: hostPlayer.id,
        minBet,
        maxBet,
        maxPlayers: Math.max(1, Math.min(5, Math.trunc(Number(params.maxPlayers || 5)))),
        turnTimeoutSec: Math.max(0, Math.min(60, Math.trunc(Number(params.turnTimeoutSec ?? 20)))),
      };
    } else {
      const mode = params.mode === 'sng' ? 'sng' : 'cash';
      const smallBlind = Math.max(5, Math.min(1000, Math.trunc(Number(params.smallBlind || 10))));
      const bigBlind = smallBlind * 2;
      const buyIn = Math.max(100, Math.min(20000, Math.trunc(Number(params.buyIn || 500))));
      opts = {
        id,
        roomCode,
        game: 'poker',
        mode,
        name: (params.name || (mode === 'sng' ? `Sit & Go ${roomCode}` : `Покер ${roomCode}`)).slice(0, 32),
        isPreset: false,
        isPrivate,
        hostId: hostPlayer.id,
        smallBlind,
        bigBlind,
        minBuyIn: bigBlind * 20,
        maxBuyIn: bigBlind * 100,
        buyIn,
        maxPlayers: Math.max(2, Math.min(5, Math.trunc(Number(params.maxPlayers || 5)))),
        turnTimeoutSec: Math.max(0, Math.min(60, Math.trunc(Number(params.turnTimeoutSec ?? 25)))),
        blindIntervalMs: 120000,
      };
    }

    const table = this._createInstance(opts);
    this.tables.set(table.id, table);
    this.roomCodes.set(roomCode, table.id);
    this.broadcastLobby();
    return table;
  }

  getTable(idOrCode) {
    if (!idOrCode) return null;
    if (this.tables.has(idOrCode)) return this.tables.get(idOrCode);
    const upper = String(idOrCode).trim().toUpperCase();
    const mappedId = this.roomCodes.get(upper);
    return mappedId ? this.tables.get(mappedId) || null : null;
  }

  getLobbyList() {
    const list = [];
    for (const table of this.tables.values()) {
      if (!table.isPrivate) {
        list.push(table.getSummary());
      }
    }
    return list;
  }

  registerSocket(playerId, socket) {
    if (this.disconnectTimers.has(playerId)) {
      clearTimeout(this.disconnectTimers.get(playerId));
      this.disconnectTimers.delete(playerId);
    }
    if (!this.playerSockets.has(playerId)) {
      this.playerSockets.set(playerId, new Set());
    }
    this.playerSockets.get(playerId).add(socket.id);
  }

  unregisterSocket(playerId, socketId) {
    const set = this.playerSockets.get(playerId);
    if (!set) return;
    set.delete(socketId);
    if (set.size === 0) {
      this.playerSockets.delete(playerId);
      const timer = setTimeout(async () => {
        this.disconnectTimers.delete(playerId);
        await this.leaveAllTables(playerId);
      }, DISCONNECT_GRACE_MS);
      this.disconnectTimers.set(playerId, timer);
    }
  }

  joinTableRoom(playerId, tableId, socket) {
    if (!this.playerTables.has(playerId)) {
      this.playerTables.set(playerId, new Set());
    }
    this.playerTables.get(playerId).add(tableId);
    if (socket) socket.join(`table:${tableId}`);
  }

  async leaveTableRoom(playerId, tableId, socket) {
    const table = this.tables.get(tableId);
    if (table) {
      await table.stand(playerId);
    }
    this.playerTables.get(playerId)?.delete(tableId);
    if (socket) socket.leave(`table:${tableId}`);
    this.broadcastLobby();
  }

  async leaveAllTables(playerId) {
    const tableIds = Array.from(this.playerTables.get(playerId) || []);
    for (const tid of tableIds) {
      const table = this.tables.get(tid);
      if (table) await table.stand(playerId);
    }
    this.playerTables.delete(playerId);
    this.broadcastLobby();
  }

  emitBalance(playerId, balance) {
    if (!this.io) return;
    const sockets = this.playerSockets.get(playerId);
    if (!sockets) return;
    for (const sid of sockets) {
      this.io.to(sid).emit('player:balance', { balance });
    }
  }

  emitStats(playerId, stats) {
    if (!this.io) return;
    const sockets = this.playerSockets.get(playerId);
    if (!sockets) return;
    for (const sid of sockets) {
      this.io.to(sid).emit('player:stats', { stats });
    }
  }

  emitEmoji(tableId, payload) {
    if (!this.io) return;
    this.io.to(`table:${tableId}`).emit('table:emoji', { tableId, ...payload });
  }

  broadcastTable(tableId) {
    if (!this.io) return;
    const table = this.tables.get(tableId);
    if (!table) return;

    const room = this.io.sockets.adapter.rooms.get(`table:${tableId}`);
    if (!room) return;

    for (const socketId of room) {
      const sock = this.io.sockets.sockets.get(socketId);
      if (!sock || !sock.data?.playerId) continue;
      sock.emit('table:state', table.getStateForPlayer(sock.data.playerId));
    }
    this.broadcastLobby();
  }

  broadcastLobby() {
    if (!this.io) return;
    this.io.emit('lobby:list', this.getLobbyList());
  }

  _cleanupIdleRooms() {
    const now = Date.now();
    let changed = false;
    for (const [id, table] of this.tables.entries()) {
      if (table.isPreset) continue;
      if (table.getHumanCount() === 0 && now - table.lastActivityAt > IDLE_CUSTOM_ROOM_MS) {
        table.destroy();
        this.tables.delete(id);
        if (table.roomCode) this.roomCodes.delete(table.roomCode);
        changed = true;
      }
    }
    if (changed) this.broadcastLobby();
  }

  async destroyAll() {
    clearInterval(this._cleanupInterval);
    for (const t of this.disconnectTimers.values()) clearTimeout(t);
    this.disconnectTimers.clear();
    for (const table of this.tables.values()) {
      // Refund all cash/betting players before shutting down
      for (const s of table.seats) {
        if (s && !s.isBot) {
          await table.stand(s.playerId);
        }
      }
      table.destroy();
    }
    this.tables.clear();
  }
}
