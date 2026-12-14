export const STARTING_BALANCE = 10000;
export const DAILY_BONUS_AMOUNT = 2000;
export const DAILY_BONUS_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export const REFILL_THRESHOLD = 500;
export const REFILL_TARGET = 1000;
export const REFILL_COOLDOWN_MS = 4 * 60 * 60 * 1000;

export const TABLE_EMOJIS = ['🔥', '😂', '👏', '😱', '🃏', '🤑', '😤'];

export const DEFAULT_AVATAR = 'tophat';

export const AVATARS = [
  { id: 'tophat', emoji: '🎩', label: 'Цилиндр', bg: 'from-amber-400 to-orange-600' },
  { id: 'crown', emoji: '👑', label: 'Король', bg: 'from-yellow-300 to-amber-600' },
  { id: 'shark', emoji: '🦈', label: 'Акула', bg: 'from-cyan-400 to-blue-600' },
  { id: 'fox', emoji: '🦊', label: 'Лис', bg: 'from-orange-400 to-rose-600' },
  { id: 'lion', emoji: '🦁', label: 'Лев', bg: 'from-amber-300 to-red-600' },
  { id: 'diamond', emoji: '💎', label: 'VIP', bg: 'from-sky-300 to-indigo-600' },
  { id: 'joker', emoji: '🃏', label: 'Джокер', bg: 'from-fuchsia-400 to-purple-700' },
  { id: 'dice', emoji: '🎲', label: 'Удача', bg: 'from-emerald-400 to-teal-700' },
];

export const BOT_AVATARS = ['shark', 'fox', 'lion', 'joker', 'diamond', 'crown'];

export const SNG_STARTING_STACK = 1500;

export const SNG_BLIND_LEVELS = [
  { level: 1, sb: 10, bb: 20 },
  { level: 2, sb: 15, bb: 30 },
  { level: 3, sb: 25, bb: 50 },
  { level: 4, sb: 50, bb: 100 },
  { level: 5, sb: 75, bb: 150 },
  { level: 6, sb: 100, bb: 200 },
  { level: 7, sb: 150, bb: 300 },
  { level: 8, sb: 200, bb: 400 },
  { level: 9, sb: 300, bb: 600 },
  { level: 10, sb: 500, bb: 1000 },
];

export const HAND_RANK_NAMES_RU = {
  0: 'Старшая карта',
  1: 'Пара',
  2: 'Две пары',
  3: 'Сет',
  4: 'Стрит',
  5: 'Флеш',
  6: 'Фулл-хаус',
  7: 'Каре',
  8: 'Стрит-флеш',
  9: 'Роял-флеш',
};

export const PRESET_TABLES = [
  {
    id: 'poker-cash-micro',
    game: 'poker',
    mode: 'cash',
    name: 'Микро',
    subtitle: 'Блайнды 10 / 20',
    smallBlind: 10,
    bigBlind: 20,
    minBuyIn: 400,
    maxBuyIn: 2000,
    maxPlayers: 5,
    turnTimeoutSec: 25,
    isPreset: true,
    isPrivate: false,
  },
  {
    id: 'poker-cash-mid',
    game: 'poker',
    mode: 'cash',
    name: 'Средний',
    subtitle: 'Блайнды 50 / 100',
    smallBlind: 50,
    bigBlind: 100,
    minBuyIn: 2000,
    maxBuyIn: 10000,
    maxPlayers: 5,
    turnTimeoutSec: 25,
    isPreset: true,
    isPrivate: false,
  },
  {
    id: 'poker-cash-high',
    game: 'poker',
    mode: 'cash',
    name: 'Хайроллер',
    subtitle: 'Блайнды 250 / 500',
    smallBlind: 250,
    bigBlind: 500,
    minBuyIn: 10000,
    maxBuyIn: 50000,
    maxPlayers: 5,
    turnTimeoutSec: 25,
    isPreset: true,
    isPrivate: false,
  },
  {
    id: 'poker-sng-fast',
    game: 'poker',
    mode: 'sng',
    name: 'Sit & Go Быстрый',
    subtitle: 'Бай-ин 500',
    buyIn: 500,
    smallBlind: 10,
    bigBlind: 20,
    maxPlayers: 5,
    turnTimeoutSec: 25,
    blindIntervalMs: 120000,
    isPreset: true,
    isPrivate: false,
  },
  {
    id: 'poker-sng-pro',
    game: 'poker',
    mode: 'sng',
    name: 'Sit & Go Про',
    subtitle: 'Бай-ин 2 000',
    buyIn: 2000,
    smallBlind: 10,
    bigBlind: 20,
    maxPlayers: 5,
    turnTimeoutSec: 25,
    blindIntervalMs: 120000,
    isPreset: true,
    isPrivate: false,
  },
  {
    id: 'bj-standard',
    game: 'blackjack',
    mode: 'blackjack',
    name: 'Блекджек Стандарт',
    subtitle: 'Ставки 25 – 1 000',
    minBet: 25,
    maxBet: 1000,
    maxPlayers: 5,
    turnTimeoutSec: 20,
    isPreset: true,
    isPrivate: false,
  },
  {
    id: 'bj-vip',
    game: 'blackjack',
    mode: 'blackjack',
    name: 'Блекджек VIP',
    subtitle: 'Ставки 250 – 10 000',
    minBet: 250,
    maxBet: 10000,
    maxPlayers: 5,
    turnTimeoutSec: 20,
    isPreset: true,
    isPrivate: false,
  },
];
