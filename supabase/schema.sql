-- Supabase / PostgreSQL schema for Poker & Blackjack Telegram Mini App

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  telegram_id TEXT UNIQUE,
  name TEXT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  avatar TEXT NOT NULL DEFAULT 'tophat',
  balance BIGINT NOT NULL DEFAULT 10000 CHECK (balance >= 0),
  last_daily_bonus_at BIGINT,
  last_refill_at BIGINT,
  stats JSONB NOT NULL DEFAULT '{
    "pokerHands": 0,
    "pokerWins": 0,
    "sngPlayed": 0,
    "sngWins": 0,
    "bjHands": 0,
    "bjWins": 0,
    "bjBlackjacks": 0,
    "biggestPot": 0
  }'::jsonb,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_players_balance ON players (balance DESC);

CREATE TABLE IF NOT EXISTS credit_transactions (
  id BIGSERIAL PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL,
  reason TEXT NOT NULL,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_credit_tx_player ON credit_transactions (player_id, created_at DESC);
