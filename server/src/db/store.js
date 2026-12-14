import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import {
  STARTING_BALANCE,
  DAILY_BONUS_AMOUNT,
  DAILY_BONUS_COOLDOWN_MS,
  REFILL_THRESHOLD,
  REFILL_TARGET,
  REFILL_COOLDOWN_MS,
  AVATARS,
  DEFAULT_AVATAR,
} from '@pokerbot/shared/constants.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_JSON_PATH = path.resolve(__dirname, '../../data/db.json');

const DEFAULT_STATS = () => ({
  pokerHands: 0,
  pokerWins: 0,
  sngPlayed: 0,
  sngWins: 0,
  bjHands: 0,
  bjWins: 0,
  bjBlackjacks: 0,
  biggestPot: 0,
});

function sanitizePlayer(row) {
  const rawPhoto = row.photoUrl ?? row.photo_url ?? '';
  return {
    id: row.id,
    telegramId: row.telegramId ?? row.telegram_id ?? null,
    name: row.name,
    username: row.username || '',
    avatar: row.avatar || DEFAULT_AVATAR,
    photoUrl: rawPhoto === 'off' ? '' : rawPhoto,
    balance: Number(row.balance),
    lastDailyBonusAt: row.lastDailyBonusAt ?? row.last_daily_bonus_at ?? null,
    lastRefillAt: row.lastRefillAt ?? row.last_refill_at ?? null,
    stats: { ...DEFAULT_STATS(), ...(row.stats || {}) },
    createdAt: Number(row.createdAt ?? row.created_at ?? Date.now()),
    updatedAt: Number(row.updatedAt ?? row.updated_at ?? Date.now()),
  };
}

export class PlayerStore {
  constructor({ databaseUrl = '', filePath = DEFAULT_JSON_PATH } = {}) {
    this.databaseUrl = databaseUrl;
    this.filePath = filePath;
    this.pool = null;
    this.memory = { players: new Map(), transactions: [] };
    this.isMemoryOnly = filePath === ':memory:';
  }

  async init() {
    if (this.databaseUrl) {
      let connectionString = this.databaseUrl;
      const useSsl =
        connectionString.includes('supabase') ||
        connectionString.includes('neon.tech') ||
        connectionString.includes('sslmode=require') ||
        process.env.NODE_ENV === 'production';

      try {
        const parsed = new URL(connectionString);
        parsed.searchParams.delete('channel_binding');
        if (useSsl) {
          parsed.searchParams.delete('sslmode');
        }
        connectionString = parsed.toString();
      } catch {
        // Ignore URL parsing errors and pass original connection string
      }

      this.pool = new pg.Pool({
        connectionString,
        ssl: useSsl ? { rejectUnauthorized: false } : false,
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      });

      this.pool.on('error', (err) => {
        console.error('[DB] Idle pool error:', err.message);
      });

      await this.pool.query(`
        CREATE TABLE IF NOT EXISTS players (
          id TEXT PRIMARY KEY,
          telegram_id TEXT UNIQUE,
          name TEXT NOT NULL,
          username TEXT NOT NULL DEFAULT '',
          avatar TEXT NOT NULL DEFAULT '${DEFAULT_AVATAR}',
          photo_url TEXT NOT NULL DEFAULT '',
          balance BIGINT NOT NULL DEFAULT ${STARTING_BALANCE} CHECK (balance >= 0),
          last_daily_bonus_at BIGINT,
          last_refill_at BIGINT,
          stats JSONB NOT NULL DEFAULT '{}'::jsonb,
          created_at BIGINT NOT NULL,
          updated_at BIGINT NOT NULL
        );
        ALTER TABLE players ADD COLUMN IF NOT EXISTS avatar TEXT NOT NULL DEFAULT '${DEFAULT_AVATAR}';
        ALTER TABLE players ADD COLUMN IF NOT EXISTS photo_url TEXT NOT NULL DEFAULT '';
        CREATE INDEX IF NOT EXISTS idx_players_balance ON players (balance DESC);
        CREATE TABLE IF NOT EXISTS credit_transactions (
          id BIGSERIAL PRIMARY KEY,
          player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
          amount BIGINT NOT NULL,
          reason TEXT NOT NULL,
          created_at BIGINT NOT NULL
        );
      `);
      return;
    }

    if (!this.isMemoryOnly) {
      const dir = path.dirname(this.filePath);
      fs.mkdirSync(dir, { recursive: true });
      if (fs.existsSync(this.filePath)) {
        try {
          const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
          if (Array.isArray(raw.players)) {
            for (const p of raw.players) {
              this.memory.players.set(p.id, sanitizePlayer(p));
            }
          }
          if (Array.isArray(raw.transactions)) {
            this.memory.transactions = raw.transactions.slice(-500);
          }
        } catch {
          // Start fresh if JSON is corrupted
        }
      }
    }
  }

  _persistJson() {
    if (this.pool || this.isMemoryOnly) return;
    const payload = {
      players: Array.from(this.memory.players.values()),
      transactions: this.memory.transactions.slice(-500),
    };
    const tmp = `${this.filePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  async close() {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
    }
  }

  async getOrCreatePlayer(user) {
    const now = Date.now();
    const tgProxyUrl = user.telegramId ? `/api/avatar/${user.telegramId}` : '';

    if (this.pool) {
      const existing = await this.pool.query('SELECT * FROM players WHERE id = $1', [user.id]);
      if (existing.rows.length > 0) {
        const currentPhoto = existing.rows[0].photo_url || '';
        const nextPhoto = currentPhoto === '' && tgProxyUrl ? tgProxyUrl : currentPhoto;
        const updated = await this.pool.query(
          'UPDATE players SET name = $2, username = $3, photo_url = $4, updated_at = $5 WHERE id = $1 RETURNING *',
          [user.id, user.name, user.username || '', nextPhoto, now]
        );
        return sanitizePlayer(updated.rows[0]);
      }

      const inserted = await this.pool.query(
        `INSERT INTO players (id, telegram_id, name, username, avatar, photo_url, balance, stats, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $9)
         RETURNING *`,
        [
          user.id,
          user.telegramId || null,
          user.name,
          user.username || '',
          DEFAULT_AVATAR,
          tgProxyUrl,
          STARTING_BALANCE,
          JSON.stringify(DEFAULT_STATS()),
          now,
        ]
      );
      await this.pool.query(
        'INSERT INTO credit_transactions (player_id, amount, reason, created_at) VALUES ($1, $2, $3, $4)',
        [user.id, STARTING_BALANCE, 'starting_credits', now]
      );
      return sanitizePlayer(inserted.rows[0]);
    }

    let p = this.memory.players.get(user.id);
    if (p) {
      p.name = user.name;
      p.username = user.username || '';
      if (!p.photoUrl && p.photoUrl !== 'off' && tgProxyUrl) {
        p.photoUrl = tgProxyUrl;
      }
      p.updatedAt = now;
      this._persistJson();
      return sanitizePlayer(p);
    }

    p = {
      id: user.id,
      telegramId: user.telegramId || null,
      name: user.name,
      username: user.username || '',
      avatar: DEFAULT_AVATAR,
      photoUrl: tgProxyUrl,
      balance: STARTING_BALANCE,
      lastDailyBonusAt: null,
      lastRefillAt: null,
      stats: DEFAULT_STATS(),
      createdAt: now,
      updatedAt: now,
    };
    this.memory.players.set(p.id, p);
    this.memory.transactions.push({
      playerId: p.id,
      amount: STARTING_BALANCE,
      reason: 'starting_credits',
      createdAt: now,
    });
    this._persistJson();
    return sanitizePlayer(p);
  }

  async getPlayer(id) {
    if (this.pool) {
      const res = await this.pool.query('SELECT * FROM players WHERE id = $1', [id]);
      return res.rows[0] ? sanitizePlayer(res.rows[0]) : null;
    }
    const p = this.memory.players.get(id);
    return p ? sanitizePlayer(p) : null;
  }

  async adjustBalance(id, delta, reason = 'game') {
    const amount = Math.trunc(delta);
    const now = Date.now();

    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const res = await client.query('SELECT * FROM players WHERE id = $1 FOR UPDATE', [id]);
        if (res.rows.length === 0) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'Игрок не найден' };
        }
        const current = Number(res.rows[0].balance);
        const next = current + amount;
        if (next < 0) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'Недостаточно кредитов' };
        }
        const upd = await client.query(
          'UPDATE players SET balance = $2, updated_at = $3 WHERE id = $1 RETURNING *',
          [id, next, now]
        );
        if (amount !== 0) {
          await client.query(
            'INSERT INTO credit_transactions (player_id, amount, reason, created_at) VALUES ($1, $2, $3, $4)',
            [id, amount, reason, now]
          );
        }
        await client.query('COMMIT');
        return { ok: true, player: sanitizePlayer(upd.rows[0]) };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const p = this.memory.players.get(id);
    if (!p) return { ok: false, error: 'Игрок не найден' };
    if (p.balance + amount < 0) {
      return { ok: false, error: 'Недостаточно кредитов' };
    }
    p.balance += amount;
    p.updatedAt = now;
    if (amount !== 0) {
      this.memory.transactions.push({ playerId: id, amount, reason, createdAt: now });
    }
    this._persistJson();
    return { ok: true, player: sanitizePlayer(p) };
  }

  async claimDailyBonus(id, now = Date.now()) {
    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const res = await client.query('SELECT * FROM players WHERE id = $1 FOR UPDATE', [id]);
        if (res.rows.length === 0) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'Игрок не найден' };
        }
        const row = res.rows[0];
        const last = row.last_daily_bonus_at ? Number(row.last_daily_bonus_at) : 0;
        const remainingMs = last + DAILY_BONUS_COOLDOWN_MS - now;
        if (remainingMs > 0) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'Бонус уже получен сегодня', remainingMs };
        }
        const upd = await client.query(
          `UPDATE players
           SET balance = balance + $2, last_daily_bonus_at = $3, updated_at = $3
           WHERE id = $1 RETURNING *`,
          [id, DAILY_BONUS_AMOUNT, now]
        );
        await client.query(
          'INSERT INTO credit_transactions (player_id, amount, reason, created_at) VALUES ($1, $2, $3, $4)',
          [id, DAILY_BONUS_AMOUNT, 'daily_bonus', now]
        );
        await client.query('COMMIT');
        return { ok: true, amount: DAILY_BONUS_AMOUNT, player: sanitizePlayer(upd.rows[0]) };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const p = this.memory.players.get(id);
    if (!p) return { ok: false, error: 'Игрок не найден' };
    const last = p.lastDailyBonusAt || 0;
    const remainingMs = last + DAILY_BONUS_COOLDOWN_MS - now;
    if (remainingMs > 0) {
      return { ok: false, error: 'Бонус уже получен сегодня', remainingMs };
    }
    p.balance += DAILY_BONUS_AMOUNT;
    p.lastDailyBonusAt = now;
    p.updatedAt = now;
    this.memory.transactions.push({
      playerId: id,
      amount: DAILY_BONUS_AMOUNT,
      reason: 'daily_bonus',
      createdAt: now,
    });
    this._persistJson();
    return { ok: true, amount: DAILY_BONUS_AMOUNT, player: sanitizePlayer(p) };
  }

  async claimEmergencyRefill(id, now = Date.now()) {
    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const res = await client.query('SELECT * FROM players WHERE id = $1 FOR UPDATE', [id]);
        if (res.rows.length === 0) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'Игрок не найден' };
        }
        const row = res.rows[0];
        const balance = Number(row.balance);
        if (balance >= REFILL_THRESHOLD) {
          await client.query('ROLLBACK');
          return { ok: false, error: `Рефилл доступен при балансе ниже ${REFILL_THRESHOLD}` };
        }
        const last = row.last_refill_at ? Number(row.last_refill_at) : 0;
        const remainingMs = last + REFILL_COOLDOWN_MS - now;
        if (remainingMs > 0) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'Рефилл на перезарядке', remainingMs };
        }
        const delta = REFILL_TARGET - balance;
        const upd = await client.query(
          `UPDATE players
           SET balance = $2, last_refill_at = $3, updated_at = $3
           WHERE id = $1 RETURNING *`,
          [id, REFILL_TARGET, now]
        );
        await client.query(
          'INSERT INTO credit_transactions (player_id, amount, reason, created_at) VALUES ($1, $2, $3, $4)',
          [id, delta, 'emergency_refill', now]
        );
        await client.query('COMMIT');
        return { ok: true, amount: delta, player: sanitizePlayer(upd.rows[0]) };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const p = this.memory.players.get(id);
    if (!p) return { ok: false, error: 'Игрок не найден' };
    if (p.balance >= REFILL_THRESHOLD) {
      return { ok: false, error: `Рефилл доступен при балансе ниже ${REFILL_THRESHOLD}` };
    }
    const last = p.lastRefillAt || 0;
    const remainingMs = last + REFILL_COOLDOWN_MS - now;
    if (remainingMs > 0) {
      return { ok: false, error: 'Рефилл на перезарядке', remainingMs };
    }
    const delta = REFILL_TARGET - p.balance;
    p.balance = REFILL_TARGET;
    p.lastRefillAt = now;
    p.updatedAt = now;
    this.memory.transactions.push({
      playerId: id,
      amount: delta,
      reason: 'emergency_refill',
      createdAt: now,
    });
    this._persistJson();
    return { ok: true, amount: delta, player: sanitizePlayer(p) };
  }

  async recordStats(id, delta = {}) {
    const now = Date.now();
    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const res = await client.query('SELECT stats FROM players WHERE id = $1 FOR UPDATE', [id]);
        if (res.rows.length === 0) {
          await client.query('ROLLBACK');
          return null;
        }
        const s = { ...DEFAULT_STATS(), ...(res.rows[0].stats || {}) };
        for (const [k, v] of Object.entries(delta)) {
          if (k === 'biggestPot') {
            s.biggestPot = Math.max(s.biggestPot || 0, v || 0);
          } else {
            s[k] = (s[k] || 0) + (v || 0);
          }
        }
        const upd = await client.query(
          'UPDATE players SET stats = $2::jsonb, updated_at = $3 WHERE id = $1 RETURNING *',
          [id, JSON.stringify(s), now]
        );
        await client.query('COMMIT');
        return sanitizePlayer(upd.rows[0]);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const p = this.memory.players.get(id);
    if (!p) return null;
    for (const [k, v] of Object.entries(delta)) {
      if (k === 'biggestPot') {
        p.stats.biggestPot = Math.max(p.stats.biggestPot || 0, v || 0);
      } else {
        p.stats[k] = (p.stats[k] || 0) + (v || 0);
      }
    }
    p.updatedAt = now;
    this._persistJson();
    return sanitizePlayer(p);
  }

  async setAvatar(id, avatarId) {
    const now = Date.now();
    if (avatarId === 'telegram') {
      if (this.pool) {
        const cur = await this.pool.query('SELECT telegram_id FROM players WHERE id = $1', [id]);
        if (cur.rows.length === 0) return { ok: false, error: 'Игрок не найден' };
        const tgId = cur.rows[0].telegram_id || (id.startsWith('tg_') ? id.slice(3) : '');
        if (!tgId) return { ok: false, error: 'Профиль не привязан к Telegram' };
        const upd = await this.pool.query(
          'UPDATE players SET photo_url = $2, updated_at = $3 WHERE id = $1 RETURNING *',
          [id, `/api/avatar/${tgId}`, now]
        );
        return { ok: true, player: sanitizePlayer(upd.rows[0]) };
      }
      const p = this.memory.players.get(id);
      if (!p) return { ok: false, error: 'Игрок не найден' };
      const tgId = p.telegramId || (id.startsWith('tg_') ? id.slice(3) : '');
      if (!tgId) return { ok: false, error: 'Профиль не привязан к Telegram' };
      p.photoUrl = `/api/avatar/${tgId}`;
      p.updatedAt = now;
      this._persistJson();
      return { ok: true, player: sanitizePlayer(p) };
    }

    const valid = AVATARS.some((a) => a.id === avatarId);
    if (!valid) return { ok: false, error: 'Недопустимый аватар' };
    if (this.pool) {
      const upd = await this.pool.query(
        "UPDATE players SET avatar = $2, photo_url = 'off', updated_at = $3 WHERE id = $1 RETURNING *",
        [id, avatarId, now]
      );
      if (upd.rows.length === 0) return { ok: false, error: 'Игрок не найден' };
      return { ok: true, player: sanitizePlayer(upd.rows[0]) };
    }
    const p = this.memory.players.get(id);
    if (!p) return { ok: false, error: 'Игрок не найден' };
    p.avatar = avatarId;
    p.photoUrl = 'off';
    p.updatedAt = now;
    this._persistJson();
    return { ok: true, player: sanitizePlayer(p) };
  }

  async getLeaderboard(limit = 30) {
    if (this.pool) {
      const res = await this.pool.query(
        'SELECT id, name, username, avatar, photo_url, balance, stats FROM players ORDER BY balance DESC, updated_at DESC LIMIT $1',
        [limit]
      );
      return res.rows.map((r, idx) => ({
        rank: idx + 1,
        id: r.id,
        name: r.name,
        username: r.username,
        avatar: r.avatar || DEFAULT_AVATAR,
        photoUrl: r.photo_url && r.photo_url !== 'off' ? r.photo_url : '',
        balance: Number(r.balance),
        stats: { ...DEFAULT_STATS(), ...(r.stats || {}) },
      }));
    }

    return Array.from(this.memory.players.values())
      .sort((a, b) => b.balance - a.balance)
      .slice(0, limit)
      .map((p, idx) => ({
        rank: idx + 1,
        id: p.id,
        name: p.name,
        username: p.username,
        avatar: p.avatar || DEFAULT_AVATAR,
        photoUrl: p.photoUrl && p.photoUrl !== 'off' ? p.photoUrl : '',
        balance: p.balance,
        stats: { ...p.stats },
      }));
  }

  async listPlayers({ search = '', limit = 100 } = {}) {
    const q = String(search || '').trim();
    if (this.pool) {
      if (q) {
        const pattern = `%${q}%`;
        const res = await this.pool.query(
          `SELECT * FROM players
           WHERE name ILIKE $1 OR username ILIKE $1 OR id ILIKE $1 OR COALESCE(telegram_id, '') ILIKE $1
           ORDER BY updated_at DESC
           LIMIT $2`,
          [pattern, limit]
        );
        return res.rows.map(sanitizePlayer);
      }
      const res = await this.pool.query(
        'SELECT * FROM players ORDER BY updated_at DESC LIMIT $1',
        [limit]
      );
      return res.rows.map(sanitizePlayer);
    }

    const lower = q.toLowerCase();
    return Array.from(this.memory.players.values())
      .filter((p) => {
        if (!lower) return true;
        return (
          String(p.name || '').toLowerCase().includes(lower) ||
          String(p.username || '').toLowerCase().includes(lower) ||
          String(p.id || '').toLowerCase().includes(lower) ||
          String(p.telegramId || '').toLowerCase().includes(lower)
        );
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, limit)
      .map(sanitizePlayer);
  }

  async findPlayerByQuery(query) {
    const q = String(query || '').trim().replace(/^@/, '');
    if (!q) return null;
    const tgPrefixed = q.startsWith('tg_') ? q : `tg_${q}`;

    if (this.pool) {
      const res = await this.pool.query(
        `SELECT * FROM players
         WHERE id = $1 OR id = $2 OR telegram_id = $1 OR LOWER(username) = LOWER($1)
         LIMIT 1`,
        [q, tgPrefixed]
      );
      return res.rows[0] ? sanitizePlayer(res.rows[0]) : null;
    }

    const lower = q.toLowerCase();
    for (const p of this.memory.players.values()) {
      if (
        p.id === q ||
        p.id === tgPrefixed ||
        String(p.telegramId || '') === q ||
        (p.username && p.username.toLowerCase() === lower)
      ) {
        return sanitizePlayer(p);
      }
    }
    return null;
  }

  async setBalance(id, targetBalance, reason = 'admin_set') {
    const next = Math.trunc(targetBalance);
    if (!Number.isFinite(next) || next < 0) {
      return { ok: false, error: 'Некорректная сумма' };
    }
    const now = Date.now();

    if (this.pool) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const res = await client.query('SELECT * FROM players WHERE id = $1 FOR UPDATE', [id]);
        if (res.rows.length === 0) {
          await client.query('ROLLBACK');
          return { ok: false, error: 'Игрок не найден' };
        }
        const current = Number(res.rows[0].balance);
        const delta = next - current;
        const upd = await client.query(
          'UPDATE players SET balance = $2, updated_at = $3 WHERE id = $1 RETURNING *',
          [id, next, now]
        );
        if (delta !== 0) {
          await client.query(
            'INSERT INTO credit_transactions (player_id, amount, reason, created_at) VALUES ($1, $2, $3, $4)',
            [id, delta, reason, now]
          );
        }
        await client.query('COMMIT');
        return { ok: true, player: sanitizePlayer(upd.rows[0]), delta };
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    const p = this.memory.players.get(id);
    if (!p) return { ok: false, error: 'Игрок не найден' };
    const delta = next - p.balance;
    p.balance = next;
    p.updatedAt = now;
    if (delta !== 0) {
      this.memory.transactions.push({ playerId: id, amount: delta, reason, createdAt: now });
    }
    this._persistJson();
    return { ok: true, player: sanitizePlayer(p), delta };
  }
}
