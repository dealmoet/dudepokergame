import crypto from 'node:crypto';
import { createDeck, shuffleDeck } from '@pokerbot/shared/cards.js';
import { evaluateHand, evaluateBestAvailable } from '@pokerbot/shared/pokerEvaluator.js';
import {
  SNG_BLIND_LEVELS,
  SNG_STARTING_STACK,
  TABLE_EMOJIS,
  DEFAULT_AVATAR,
  BOT_AVATARS,
} from '@pokerbot/shared/constants.js';
import { decidePokerAction } from './PokerAI.js';

const BOT_NAMES = ['Бот Артур', 'Бот Лиза', 'Бот Макс', 'Бот Вика', 'Бот Дэн', 'Бот Соня'];

export class PokerTable {
  constructor(opts) {
    this.id = opts.id;
    this.roomCode = opts.roomCode || null;
    this.game = 'poker';
    this.mode = opts.mode || 'cash'; // 'cash' | 'sng'
    this.name = opts.name || 'Покер';
    this.isPreset = Boolean(opts.isPreset);
    this.isPrivate = Boolean(opts.isPrivate);
    this.hostId = opts.hostId || null;

    this.maxPlayers = opts.maxPlayers || 5;
    this.smallBlind = opts.smallBlind || 10;
    this.bigBlind = opts.bigBlind || 20;
    this.baseSmallBlind = this.smallBlind;
    this.baseBigBlind = this.bigBlind;
    this.minBuyIn = opts.minBuyIn || this.bigBlind * 20;
    this.maxBuyIn = opts.maxBuyIn || this.bigBlind * 100;
    this.buyIn = opts.buyIn || 500; // SNG buy-in
    this.turnTimeoutSec = opts.turnTimeoutSec ?? 25;
    this.blindIntervalMs = opts.blindIntervalMs ?? 120000;
    this.botDelayMs = opts.botDelayMs ?? 1300;
    this.streetDelayMs = opts.streetDelayMs ?? 900;
    this.nextHandDelayMs = opts.nextHandDelayMs ?? 3800;

    this.store = opts.store;
    this.onStateChange = opts.onStateChange || (() => {});
    this.onPlayerBalanceChange = opts.onPlayerBalanceChange || (() => {});
    this.onPlayerStatsChange = opts.onPlayerStatsChange || (() => {});
    this.onEmoji = opts.onEmoji || (() => {});

    this.seats = Array.from({ length: this.maxPlayers }, () => null);
    this.phase = 'waiting'; // waiting | preflop | flop | turn | river | showdown | finished
    this.sngPhase = this.mode === 'sng' ? 'registering' : null; // registering | playing | finished
    this.sngBlindLevelIndex = 0;
    this.sngNextBlindAt = null;
    this.sngEntrants = []; // { playerId, name, isBot, paidBuyIn }
    this.sngEliminated = []; // ordered first-out -> last-out
    this.sngWinners = null;

    this.dealerIndex = -1;
    this.sbIndex = -1;
    this.bbIndex = -1;
    this.turnIndex = -1;
    this.turnDeadline = null;

    this.deck = [];
    this.communityCards = [];
    this.pot = 0;
    this.currentBet = 0;
    this.minRaise = this.bigBlind;
    this.handNumber = 0;
    this.lastWinners = null;
    this.actionLog = [];

    this._timers = new Set();
    this._turnTimer = null;
    this._botTimer = null;
    this._streetTimer = null;
    this._nextHandTimer = null;
    this._sngBlindTimer = null;
    this._destroyed = false;
    this.lastActivityAt = Date.now();
  }

  _setTimeout(fn, ms) {
    if (this._destroyed) return null;
    const t = setTimeout(() => {
      this._timers.delete(t);
      if (!this._destroyed) fn();
    }, ms);
    this._timers.add(t);
    return t;
  }

  _clearTimer(t) {
    if (t) {
      clearTimeout(t);
      this._timers.delete(t);
    }
    return null;
  }

  destroy() {
    this._destroyed = true;
    for (const t of this._timers) clearTimeout(t);
    this._timers.clear();
    this._turnTimer = null;
    this._botTimer = null;
    this._streetTimer = null;
    this._nextHandTimer = null;
    this._sngBlindTimer = null;
  }

  touch() {
    this.lastActivityAt = Date.now();
  }

  getHumanCount() {
    return this.seats.filter((s) => s && !s.isBot).length;
  }

  getOccupiedCount() {
    return this.seats.filter(Boolean).length;
  }

  getSummary() {
    return {
      id: this.id,
      roomCode: this.roomCode,
      game: 'poker',
      mode: this.mode,
      name: this.name,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      minBuyIn: this.minBuyIn,
      maxBuyIn: this.maxBuyIn,
      buyIn: this.buyIn,
      maxPlayers: this.maxPlayers,
      occupiedCount: this.getOccupiedCount(),
      humanCount: this.getHumanCount(),
      isPreset: this.isPreset,
      isPrivate: this.isPrivate,
      sngPhase: this.sngPhase,
      phase: this.phase,
    };
  }

  _log(msg) {
    this.actionLog.push(msg);
    if (this.actionLog.length > 15) this.actionLog.shift();
  }

  _nextSeatIndex(fromIndex, predicate) {
    for (let offset = 1; offset <= this.maxPlayers; offset++) {
      const idx = (fromIndex + offset) % this.maxPlayers;
      const seat = this.seats[idx];
      if (seat && predicate(seat, idx)) return idx;
    }
    return -1;
  }

  _eligibleForHand(seat) {
    return Boolean(seat && !seat.sittingOut && seat.stack > 0);
  }

  _activeInHand(seat) {
    return Boolean(seat && seat.inHand && !seat.folded);
  }

  _canActInHand(seat) {
    return Boolean(seat && seat.inHand && !seat.folded && !seat.allIn && seat.stack > 0);
  }

  async sit(player, requestedSeatIndex = null, requestedBuyIn = null) {
    this.touch();
    if (this.seats.some((s) => s && s.playerId === player.id)) {
      return { ok: false, error: 'Вы уже сидите за этим столом' };
    }

    if (this.mode === 'sng' && this.sngPhase !== 'registering') {
      return { ok: false, error: 'Турнир уже идёт, дождитесь следующего' };
    }

    let seatIdx = requestedSeatIndex;
    if (seatIdx !== null && seatIdx !== undefined) {
      if (seatIdx < 0 || seatIdx >= this.maxPlayers || this.seats[seatIdx]) {
        seatIdx = null;
      }
    }

    if (seatIdx === null || seatIdx === undefined) {
      seatIdx = this.seats.findIndex((s) => s === null);
    }

    // On open preset tables, if full and there is a bot, vacate a bot seat
    if (seatIdx === -1 && this.isPreset) {
      const botSeat = this.seats.find((s) => s && s.isBot);
      if (botSeat) {
        seatIdx = botSeat.seatIndex;
        await this.removeBot(seatIdx, true);
      }
    }

    if (seatIdx === -1) {
      return { ok: false, error: 'За столом нет свободных мест' };
    }

    if (this.mode === 'sng') {
      const res = await this.store.adjustBalance(player.id, -this.buyIn, 'sng_buyin');
      if (!res.ok) return res;
      this.onPlayerBalanceChange(player.id, res.player.balance);

      this.seats[seatIdx] = {
        seatIndex: seatIdx,
        playerId: player.id,
        name: player.name,
        avatar: player.avatar || DEFAULT_AVATAR,
        photoUrl: player.photoUrl || '',
        isBot: false,
        stack: SNG_STARTING_STACK,
        holeCards: [],
        currentBet: 0,
        totalHandBet: 0,
        inHand: false,
        folded: false,
        allIn: false,
        sittingOut: false,
        actedThisRound: false,
        lastAction: '',
        lastActionType: '',
        consecutiveTimeouts: 0,
        disconnectedAt: null,
      };
      this.sngEntrants.push({ playerId: player.id, name: player.name, isBot: false, paidBuyIn: this.buyIn });
      this._log(`${player.name} зарегистрировался в Sit & Go`);
      this.onStateChange();

      if (this.getOccupiedCount() >= this.maxPlayers) {
        this.startSng(player.id, true);
      }
      return { ok: true, seatIndex: seatIdx, balance: res.player.balance };
    }

    // Cash mode
    const buyIn = Math.trunc(requestedBuyIn ?? this.minBuyIn);
    if (buyIn < this.minBuyIn || buyIn > this.maxBuyIn) {
      return { ok: false, error: `Бай-ин от ${this.minBuyIn} до ${this.maxBuyIn}` };
    }

    const res = await this.store.adjustBalance(player.id, -buyIn, 'poker_buyin');
    if (!res.ok) return res;
    this.onPlayerBalanceChange(player.id, res.player.balance);

    this.seats[seatIdx] = {
      seatIndex: seatIdx,
      playerId: player.id,
      name: player.name,
      avatar: player.avatar || DEFAULT_AVATAR,
      photoUrl: player.photoUrl || '',
      isBot: false,
      stack: buyIn,
      holeCards: [],
      currentBet: 0,
      totalHandBet: 0,
      inHand: false,
      folded: false,
      allIn: false,
      sittingOut: false,
      actedThisRound: false,
      lastAction: '',
      lastActionType: '',
      consecutiveTimeouts: 0,
      disconnectedAt: null,
    };

    this._log(`${player.name} сел за стол (${buyIn})`);
    this.onStateChange();
    this._maybeStartNextHand();
    return { ok: true, seatIndex: seatIdx, balance: res.player.balance };
  }

  async stand(playerId) {
    this.touch();
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Вы не сидите за столом' };

    const seatIdx = seat.seatIndex;
    const wasTurn = this.turnIndex === seatIdx;

    if (seat.inHand && !seat.folded && this.phase !== 'waiting' && this.phase !== 'showdown' && this.phase !== 'finished') {
      seat.folded = true;
      seat.lastAction = 'Пас';
      seat.lastActionType = 'fold';
    }

    let refund = 0;
    if (this.mode === 'cash') {
      refund = seat.stack;
      seat.stack = 0;
      if (refund > 0) {
        const res = await this.store.adjustBalance(playerId, refund, 'poker_cashout');
        if (res.ok) this.onPlayerBalanceChange(playerId, res.player.balance);
      }
    } else if (this.mode === 'sng' && this.sngPhase === 'registering') {
      refund = this.buyIn;
      const res = await this.store.adjustBalance(playerId, refund, 'sng_unregister');
      if (res.ok) this.onPlayerBalanceChange(playerId, res.player.balance);
      this.sngEntrants = this.sngEntrants.filter((e) => e.playerId !== playerId);
    }

    this.seats[seatIdx] = null;
    this._log(`${seat.name} покинул стол`);

    // If no humans remain on open/private table, remove idle bots and reset
    if (this.getHumanCount() === 0) {
      this._clearAllPlayTimers();
      for (let i = 0; i < this.maxPlayers; i++) {
        if (this.seats[i]?.isBot) this.seats[i] = null;
      }
      this._resetToWaiting();
      this.onStateChange();
      return { ok: true, refund };
    }

    if (this.phase !== 'waiting' && this.phase !== 'showdown' && this.phase !== 'finished') {
      const remaining = this.seats.filter((s) => this._activeInHand(s));
      if (remaining.length <= 1) {
        await this._awardWithoutShowdown();
      } else if (wasTurn) {
        await this._advanceTurn();
      }
    }

    this.onStateChange();
    return { ok: true, refund };
  }

  async rebuy(playerId, amount) {
    this.touch();
    if (this.mode !== 'cash') return { ok: false, error: 'Докупка доступна только на кэш-столах' };
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Вы не сидите за столом' };
    if (seat.inHand && !seat.folded && this.phase !== 'waiting' && this.phase !== 'finished') {
      return { ok: false, error: 'Дождитесь окончания раздачи' };
    }

    const add = Math.trunc(amount);
    if (add <= 0) return { ok: false, error: 'Неверная сумма' };
    if (seat.stack + add > this.maxBuyIn) {
      return { ok: false, error: `Максимальный стек за столом: ${this.maxBuyIn}` };
    }

    const res = await this.store.adjustBalance(playerId, -add, 'poker_rebuy');
    if (!res.ok) return res;
    this.onPlayerBalanceChange(playerId, res.player.balance);

    seat.stack += add;
    seat.sittingOut = false;
    this._log(`${seat.name} докупил фишки (+${add})`);
    this.onStateChange();
    this._maybeStartNextHand();
    return { ok: true, stack: seat.stack, balance: res.player.balance };
  }

  toggleSitOut(playerId) {
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Вы не сидите за столом' };
    if (this.mode === 'sng') return { ok: false, error: 'В Sit & Go нельзя отойти от стола' };
    seat.sittingOut = !seat.sittingOut;
    seat.consecutiveTimeouts = 0;
    if (!seat.sittingOut) this._maybeStartNextHand();
    this.onStateChange();
    return { ok: true, sittingOut: seat.sittingOut };
  }

  addBot(requesterId) {
    this.touch();
    if (this.isPrivate && this.hostId && requesterId !== this.hostId) {
      return { ok: false, error: 'Только хост может добавлять ботов' };
    }
    if (this.mode === 'sng' && this.sngPhase !== 'registering') {
      return { ok: false, error: 'Турнир уже идёт' };
    }
    const emptyIdx = this.seats.findIndex((s) => s === null);
    if (emptyIdx === -1) return { ok: false, error: 'Нет свободных мест' };

    const usedNames = new Set(this.seats.filter(Boolean).map((s) => s.name));
    const botName = BOT_NAMES.find((n) => !usedNames.has(n)) || `Бот ${emptyIdx + 1}`;
    const botId = `bot_${this.id}_${emptyIdx}_${Date.now().toString(36)}`;
    const stack = this.mode === 'sng' ? SNG_STARTING_STACK : Math.round((this.minBuyIn + this.maxBuyIn) / 2);

    this.seats[emptyIdx] = {
      seatIndex: emptyIdx,
      playerId: botId,
      name: botName,
      avatar: BOT_AVATARS[emptyIdx % BOT_AVATARS.length],
      isBot: true,
      stack,
      holeCards: [],
      currentBet: 0,
      totalHandBet: 0,
      inHand: false,
      folded: false,
      allIn: false,
      sittingOut: false,
      actedThisRound: false,
      lastAction: '',
      lastActionType: '',
      consecutiveTimeouts: 0,
      disconnectedAt: null,
    };

    if (this.mode === 'sng') {
      this.sngEntrants.push({ playerId: botId, name: botName, isBot: true, paidBuyIn: 0 });
    }

    this._log(`${botName} присоединился к столу`);
    this.onStateChange();
    if (this.mode === 'cash') {
      this._maybeStartNextHand();
    } else if (this.getOccupiedCount() >= this.maxPlayers) {
      this.startSng(requesterId, true);
    }
    return { ok: true, seatIndex: emptyIdx };
  }

  async removeBot(seatIndex, silent = false) {
    const seat = this.seats[seatIndex];
    if (!seat || !seat.isBot) return { ok: false, error: 'На этом месте нет бота' };
    const wasTurn = this.turnIndex === seatIndex;
    if (seat.inHand && !seat.folded && this.phase !== 'waiting' && this.phase !== 'finished') {
      seat.folded = true;
    }
    this.seats[seatIndex] = null;
    if (this.mode === 'sng' && this.sngPhase === 'registering') {
      this.sngEntrants = this.sngEntrants.filter((e) => e.playerId !== seat.playerId);
    }
    if (!silent) this._log(`${seat.name} удалён со стола`);
    if (this.phase !== 'waiting' && this.phase !== 'showdown' && this.phase !== 'finished') {
      const remaining = this.seats.filter((s) => this._activeInHand(s));
      if (remaining.length <= 1) {
        await this._awardWithoutShowdown();
      } else if (wasTurn) {
        await this._advanceTurn();
      }
    }
    this.onStateChange();
    return { ok: true };
  }

  async kickPlayer(requesterId, seatIndex) {
    if (!this.isPrivate || requesterId !== this.hostId) {
      return { ok: false, error: 'Только хост может кикнуть игрока' };
    }
    const seat = this.seats[seatIndex];
    if (!seat) return { ok: false, error: 'Место пусто' };
    if (seat.playerId === requesterId) return { ok: false, error: 'Нельзя кикнуть себя' };
    if (seat.isBot) return this.removeBot(seatIndex);
    return this.stand(seat.playerId);
  }

  startSng(requesterId, forceAuto = false) {
    if (this.mode !== 'sng') return { ok: false, error: 'Это не Sit & Go стол' };
    if (this.sngPhase !== 'registering') return { ok: false, error: 'Турнир уже запущен' };
    if (!forceAuto && this.isPrivate && this.hostId && requesterId !== this.hostId) {
      return { ok: false, error: 'Только хост может запустить турнир досрочно' };
    }
    if (this.getOccupiedCount() < 2) {
      return { ok: false, error: 'Для старта нужно минимум 2 игрока' };
    }

    this.sngPhase = 'playing';
    this.sngBlindLevelIndex = 0;
    this.smallBlind = SNG_BLIND_LEVELS[0].sb;
    this.bigBlind = SNG_BLIND_LEVELS[0].bb;
    this.sngEliminated = [];
    this.sngWinners = null;
    this._scheduleNextBlindLevel();
    this._log('Турнир Sit & Go начался!');
    this.startHand();
    return { ok: true };
  }

  _scheduleNextBlindLevel() {
    this._sngBlindTimer = this._clearTimer(this._sngBlindTimer);
    if (this.mode !== 'sng' || this.sngPhase !== 'playing') return;
    if (this.sngBlindLevelIndex >= SNG_BLIND_LEVELS.length - 1) {
      this.sngNextBlindAt = null;
      return;
    }
    this.sngNextBlindAt = Date.now() + this.blindIntervalMs;
    this._sngBlindTimer = this._setTimeout(() => {
      if (this.sngPhase !== 'playing') return;
      this.sngBlindLevelIndex = Math.min(
        SNG_BLIND_LEVELS.length - 1,
        this.sngBlindLevelIndex + 1
      );
      const lvl = SNG_BLIND_LEVELS[this.sngBlindLevelIndex];
      this.smallBlind = lvl.sb;
      this.bigBlind = lvl.bb;
      this._log(`Блайнды выросли: ${lvl.sb}/${lvl.bb}`);
      this._scheduleNextBlindLevel();
      this.onStateChange();
    }, this.blindIntervalMs);
  }

  _clearAllPlayTimers() {
    this._turnTimer = this._clearTimer(this._turnTimer);
    this._botTimer = this._clearTimer(this._botTimer);
    this._streetTimer = this._clearTimer(this._streetTimer);
    this._nextHandTimer = this._clearTimer(this._nextHandTimer);
  }

  _resetToWaiting() {
    this.phase = 'waiting';
    this.communityCards = [];
    this.pot = 0;
    this.currentBet = 0;
    this.turnIndex = -1;
    this.turnDeadline = null;
    this.sbIndex = -1;
    this.bbIndex = -1;
    for (const s of this.seats) {
      if (!s) continue;
      s.holeCards = [];
      s.currentBet = 0;
      s.totalHandBet = 0;
      s.inHand = false;
      s.folded = false;
      s.allIn = false;
      s.actedThisRound = false;
      s.lastAction = '';
      s.lastActionType = '';
    }
  }

  _maybeStartNextHand() {
    if (this._destroyed) return;
    if (this.phase !== 'waiting' && this.phase !== 'finished') return;
    if (this.mode === 'sng' && this.sngPhase !== 'playing') return;
    if (this.getHumanCount() === 0) return;

    const eligible = this.seats.filter((s) => this._eligibleForHand(s));
    if (eligible.length >= 2) {
      this.startHand();
    }
  }

  startHand() {
    this._clearAllPlayTimers();
    const eligibleCount = this.seats.filter((s) => this._eligibleForHand(s)).length;
    if (eligibleCount < 2) {
      this._resetToWaiting();
      this.onStateChange();
      return false;
    }

    this.handNumber += 1;
    this.phase = 'preflop';
    this.communityCards = [];
    this.pot = 0;
    this.currentBet = 0;
    this.minRaise = this.bigBlind;
    this.lastWinners = null;

    this.deck = shuffleDeck(createDeck(1), (max) => crypto.randomInt(max));

    for (const s of this.seats) {
      if (!s) continue;
      s.holeCards = [];
      s.currentBet = 0;
      s.totalHandBet = 0;
      s.folded = false;
      s.allIn = false;
      s.actedThisRound = false;
      s.lastAction = '';
      s.lastActionType = '';
      s.inHand = this._eligibleForHand(s);
    }

    // Rotate dealer
    const startSearch = this.dealerIndex >= 0 ? this.dealerIndex : this.maxPlayers - 1;
    this.dealerIndex = this._nextSeatIndex(startSearch, (s) => s.inHand);

    if (eligibleCount === 2) {
      this.sbIndex = this.dealerIndex;
      this.bbIndex = this._nextSeatIndex(this.sbIndex, (s) => s.inHand);
    } else {
      this.sbIndex = this._nextSeatIndex(this.dealerIndex, (s) => s.inHand);
      this.bbIndex = this._nextSeatIndex(this.sbIndex, (s) => s.inHand);
    }

    // Post blinds
    const sbPosted = this._postBlind(this.seats[this.sbIndex], this.smallBlind, 'МБ');
    const bbPosted = this._postBlind(this.seats[this.bbIndex], this.bigBlind, 'ББ');
    this.currentBet = Math.max(sbPosted, bbPosted);

    // Deal 2 cards clockwise from SB
    let dealCursor = this.sbIndex;
    const inHandSeats = [];
    for (let i = 0; i < eligibleCount; i++) {
      inHandSeats.push(this.seats[dealCursor]);
      dealCursor = this._nextSeatIndex(dealCursor, (s) => s.inHand);
    }
    for (let round = 0; round < 2; round++) {
      for (const seat of inHandSeats) {
        seat.holeCards.push(this.deck.pop());
      }
    }

    this._log(`Раздача #${this.handNumber} (блайнды ${this.smallBlind}/${this.bigBlind})`);

    // First to act preflop:
    // Heads-up: SB/Dealer acts first; 3+: player after BB acts first
    const firstActor =
      eligibleCount === 2
        ? this.sbIndex
        : this._nextSeatIndex(this.bbIndex, (s) => this._canActInHand(s));

    if (firstActor === -1 || this._countCanAct() <= 1 && this._allBetsEqualOrAllIn()) {
      this._runoutAndShowdown();
      return true;
    }

    this.turnIndex = firstActor;
    this._scheduleTurn();
    this.onStateChange();
    return true;
  }

  _postBlind(seat, amount, label) {
    const posted = Math.min(seat.stack, amount);
    seat.stack -= posted;
    seat.currentBet += posted;
    seat.totalHandBet += posted;
    this.pot += posted;
    if (seat.stack === 0) seat.allIn = true;
    seat.lastAction = `${label} ${posted}`;
    seat.lastActionType = 'blind';
    return posted;
  }

  _countCanAct() {
    return this.seats.filter((s) => this._canActInHand(s)).length;
  }

  _allBetsEqualOrAllIn() {
    const active = this.seats.filter((s) => this._activeInHand(s));
    for (const s of active) {
      if (!s.allIn && s.currentBet < this.currentBet) return false;
    }
    return true;
  }

  _isBettingRoundComplete() {
    const active = this.seats.filter((s) => this._activeInHand(s));
    if (active.length <= 1) return true;
    const canAct = active.filter((s) => !s.allIn);
    if (canAct.length === 0) return true;
    for (const s of canAct) {
      if (!s.actedThisRound || s.currentBet !== this.currentBet) {
        return false;
      }
    }
    return true;
  }

  _scheduleTurn() {
    this._turnTimer = this._clearTimer(this._turnTimer);
    this._botTimer = this._clearTimer(this._botTimer);

    const seat = this.seats[this.turnIndex];
    if (!seat) return;

    if (seat.isBot) {
      this.turnDeadline = null;
      this._botTimer = this._setTimeout(async () => {
        const decision = decidePokerAction(this, seat);
        await this.applyAction(seat.playerId, decision);
      }, this.botDelayMs);
      return;
    }

    if (this.turnTimeoutSec > 0) {
      this.turnDeadline = Date.now() + this.turnTimeoutSec * 1000;
      this._turnTimer = this._setTimeout(async () => {
        seat.consecutiveTimeouts += 1;
        const toCall = Math.max(0, this.currentBet - seat.currentBet);
        const autoAct = toCall === 0 ? { action: 'check' } : { action: 'fold' };
        if (this.mode === 'cash' && seat.consecutiveTimeouts >= 2) {
          seat.sittingOut = true;
        }
        await this.applyAction(seat.playerId, autoAct, true);
      }, this.turnTimeoutSec * 1000);
    } else {
      this.turnDeadline = null;
    }
  }

  async applyAction(playerId, payload = {}, isTimeout = false) {
    this.touch();
    if (this.phase === 'waiting' || this.phase === 'showdown' || this.phase === 'finished') {
      return { ok: false, error: 'Сейчас нельзя сделать ход' };
    }

    const seat = this.seats[this.turnIndex];
    if (!seat || seat.playerId !== playerId) {
      return { ok: false, error: 'Сейчас не ваш ход' };
    }

    if (!isTimeout) seat.consecutiveTimeouts = 0;

    const { action, amount } = payload;
    const toCall = Math.max(0, this.currentBet - seat.currentBet);

    if (action === 'fold') {
      seat.folded = true;
      seat.actedThisRound = true;
      seat.lastAction = isTimeout ? 'Авто-пас' : 'Пас';
      seat.lastActionType = 'fold';
      this._log(`${seat.name}: ${seat.lastAction}`);
    } else if (action === 'check') {
      if (toCall > 0) return { ok: false, error: 'Нельзя чекнуть при активной ставке' };
      seat.actedThisRound = true;
      seat.lastAction = isTimeout ? 'Авто-чек' : 'Чек';
      seat.lastActionType = 'check';
      this._log(`${seat.name}: ${seat.lastAction}`);
    } else if (action === 'call') {
      if (toCall === 0) {
        seat.actedThisRound = true;
        seat.lastAction = 'Чек';
        seat.lastActionType = 'check';
      } else {
        const paid = Math.min(toCall, seat.stack);
        seat.stack -= paid;
        seat.currentBet += paid;
        seat.totalHandBet += paid;
        this.pot += paid;
        seat.actedThisRound = true;
        if (seat.stack === 0) {
          seat.allIn = true;
          seat.lastAction = `All-in ${seat.currentBet}`;
          seat.lastActionType = 'allin';
        } else {
          seat.lastAction = `Колл ${paid}`;
          seat.lastActionType = 'call';
        }
        this._log(`${seat.name}: ${seat.lastAction}`);
      }
    } else if (action === 'raise' || action === 'allin') {
      const maxBetTo = seat.currentBet + seat.stack;
      let targetBet = action === 'allin' ? maxBetTo : Math.trunc(Number(amount || 0));

      if (targetBet <= this.currentBet) {
        if (action === 'allin' && maxBetTo > seat.currentBet) {
          targetBet = maxBetTo;
        } else {
          return { ok: false, error: 'Ставка должна быть больше текущей' };
        }
      }

      if (targetBet > maxBetTo) targetBet = maxBetTo;

      const isAllIn = targetBet === maxBetTo;
      const raiseDelta = targetBet - this.currentBet;
      if (!isAllIn && raiseDelta < this.minRaise && targetBet < maxBetTo) {
        return {
          ok: false,
          error: `Минимальный рейз до ${this.currentBet + this.minRaise}`,
        };
      }

      const paid = targetBet - seat.currentBet;
      seat.stack -= paid;
      seat.currentBet = targetBet;
      seat.totalHandBet += paid;
      this.pot += paid;
      seat.actedThisRound = true;

      if (seat.stack === 0) {
        seat.allIn = true;
        seat.lastAction = `All-in ${targetBet}`;
        seat.lastActionType = 'allin';
      } else {
        seat.lastAction = this.currentBet === 0 ? `Бет ${targetBet}` : `Рейз ${targetBet}`;
        seat.lastActionType = 'raise';
      }

      if (targetBet > this.currentBet) {
        const reopen = raiseDelta >= this.minRaise;
        if (reopen) {
          this.minRaise = raiseDelta;
          for (const other of this.seats) {
            if (other && other.seatIndex !== seat.seatIndex && this._canActInHand(other)) {
              other.actedThisRound = false;
            }
          }
        }
        this.currentBet = targetBet;
      }

      this._log(`${seat.name}: ${seat.lastAction}`);
    } else {
      return { ok: false, error: 'Неизвестное действие' };
    }

    this._turnTimer = this._clearTimer(this._turnTimer);
    this._botTimer = this._clearTimer(this._botTimer);

    const remainingActive = this.seats.filter((s) => this._activeInHand(s));
    if (remainingActive.length <= 1) {
      if (this.streetDelayMs > 0) {
        this.turnIndex = -1;
        this.turnDeadline = null;
        this.onStateChange();
        this._streetTimer = this._setTimeout(async () => {
          await this._awardWithoutShowdown();
        }, Math.round(this.streetDelayMs * 0.7));
      } else {
        await this._awardWithoutShowdown();
      }
      return { ok: true };
    }

    await this._advanceTurn();
    return { ok: true };
  }

  async _advanceTurn() {
    if (this._isBettingRoundComplete()) {
      if (this.streetDelayMs > 0) {
        this.turnIndex = -1;
        this.turnDeadline = null;
        this.onStateChange();
        this._streetTimer = this._setTimeout(async () => {
          await this._advanceStreet();
        }, this.streetDelayMs);
      } else {
        await this._advanceStreet();
      }
      return;
    }

    const nextIdx = this._nextSeatIndex(this.turnIndex, (s) => this._canActInHand(s));
    if (nextIdx === -1) {
      if (this.streetDelayMs > 0) {
        this.turnIndex = -1;
        this.turnDeadline = null;
        this.onStateChange();
        this._streetTimer = this._setTimeout(async () => {
          await this._advanceStreet();
        }, this.streetDelayMs);
      } else {
        await this._advanceStreet();
      }
      return;
    }

    this.turnIndex = nextIdx;
    this._scheduleTurn();
    this.onStateChange();
  }

  async _advanceStreet() {
    for (const s of this.seats) {
      if (!s) continue;
      s.currentBet = 0;
      s.actedThisRound = false;
      if (s.inHand && !s.folded && !s.allIn) {
        s.lastAction = '';
        s.lastActionType = '';
      }
    }
    this.currentBet = 0;
    this.minRaise = this.bigBlind;

    if (this.phase === 'preflop') {
      this.phase = 'flop';
      this.communityCards.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
    } else if (this.phase === 'flop') {
      this.phase = 'turn';
      this.communityCards.push(this.deck.pop());
    } else if (this.phase === 'turn') {
      this.phase = 'river';
      this.communityCards.push(this.deck.pop());
    } else if (this.phase === 'river') {
      await this._resolveShowdown();
      return;
    }

    // If <= 1 player can act (others all-in), run out remaining community cards
    if (this._countCanAct() <= 1) {
      await this._runoutAndShowdown();
      return;
    }

    // Postflop first actor: left of dealer
    const firstActor = this._nextSeatIndex(this.dealerIndex, (s) => this._canActInHand(s));
    if (firstActor === -1) {
      await this._runoutAndShowdown();
      return;
    }

    this.turnIndex = firstActor;
    this._scheduleTurn();
    this.onStateChange();
  }

  async _runoutAndShowdown() {
    const waitStreet = () =>
      new Promise((resolve) => {
        this._streetTimer = this._setTimeout(resolve, this.streetDelayMs);
      });

    if (this.streetDelayMs > 0 && this.communityCards.length < 5) {
      this.turnIndex = -1;
      this.turnDeadline = null;
      this.onStateChange();

      if (this.communityCards.length === 0) {
        await waitStreet();
        if (this._destroyed) return;
        this.phase = 'flop';
        this.communityCards.push(this.deck.pop(), this.deck.pop(), this.deck.pop());
        this.onStateChange();
      }
      if (this.communityCards.length === 3) {
        await waitStreet();
        if (this._destroyed) return;
        this.phase = 'turn';
        this.communityCards.push(this.deck.pop());
        this.onStateChange();
      }
      if (this.communityCards.length === 4) {
        await waitStreet();
        if (this._destroyed) return;
        this.phase = 'river';
        this.communityCards.push(this.deck.pop());
        this.onStateChange();
      }
      await waitStreet();
      if (this._destroyed) return;
    } else {
      while (this.communityCards.length < 5) {
        this.communityCards.push(this.deck.pop());
      }
    }
    await this._resolveShowdown();
  }

  async _awardWithoutShowdown() {
    this._clearAllPlayTimers();
    const winner = this.seats.find((s) => this._activeInHand(s));
    if (winner) {
      winner.stack += this.pot;
      this.lastWinners = [
        {
          seatIndex: winner.seatIndex,
          playerId: winner.playerId,
          name: winner.name,
          amount: this.pot,
          handName: 'Победа без вскрытия',
          handDetail: 'Все соперники сбросили карты',
          bestCards: [],
          activeCards: [],
        },
      ];
      this._log(`${winner.name} забирает банк ${this.pot}`);
      await this._recordHandStats([winner.playerId], this.pot);
    }
    this.phase = 'finished';
    this.turnIndex = -1;
    this.turnDeadline = null;
    await this._postHandCleanup();
  }

  _buildSidePots() {
    const contributors = this.seats.filter((s) => s && s.totalHandBet > 0);
    const levels = Array.from(new Set(contributors.map((s) => s.totalHandBet))).sort((a, b) => a - b);

    const pots = [];
    let prev = 0;
    for (const level of levels) {
      const slice = level - prev;
      if (slice <= 0) continue;
      let amount = 0;
      const eligible = [];
      for (const s of contributors) {
        if (s.totalHandBet >= level) {
          amount += slice;
          if (!s.folded) eligible.push(s);
        } else if (s.totalHandBet > prev) {
          amount += s.totalHandBet - prev;
        }
      }
      prev = level;
      if (amount === 0 || eligible.length === 0) {
        // Uncalled or folded dead money added to previous pot if exists
        if (pots.length > 0 && amount > 0) {
          pots[pots.length - 1].amount += amount;
        }
        continue;
      }

      const key = eligible.map((e) => e.seatIndex).join(',');
      if (pots.length > 0 && pots[pots.length - 1].key === key) {
        pots[pots.length - 1].amount += amount;
      } else {
        pots.push({ amount, eligible, key });
      }
    }
    return pots;
  }

  async _resolveShowdown() {
    this._clearAllPlayTimers();
    this.phase = 'showdown';
    this.turnIndex = -1;
    this.turnDeadline = null;

    const pots = this._buildSidePots();
    const evals = new Map();
    for (const s of this.seats) {
      if (this._activeInHand(s)) {
        evals.set(s.seatIndex, evaluateHand([...s.holeCards, ...this.communityCards]));
      }
    }

    const winnerTotals = new Map();
    const winnerEvals = new Map();

    for (const pot of pots) {
      let bestScore = -1;
      let potWinners = [];
      for (const seat of pot.eligible) {
        const ev = evals.get(seat.seatIndex);
        if (!ev) continue;
        if (ev.score > bestScore) {
          bestScore = ev.score;
          potWinners = [seat];
        } else if (ev.score === bestScore) {
          potWinners.push(seat);
        }
      }

      if (potWinners.length === 0) continue;
      const share = Math.floor(pot.amount / potWinners.length);
      let remainder = pot.amount - share * potWinners.length;

      // Order clockwise from left of dealer for odd chips
      const orderedWinners = potWinners.slice().sort((a, b) => {
        const da = (a.seatIndex - this.dealerIndex - 1 + this.maxPlayers) % this.maxPlayers;
        const db = (b.seatIndex - this.dealerIndex - 1 + this.maxPlayers) % this.maxPlayers;
        return da - db;
      });

      for (const w of orderedWinners) {
        const extra = remainder > 0 ? 1 : 0;
        if (remainder > 0) remainder -= 1;
        const won = share + extra;
        w.stack += won;
        winnerTotals.set(w.seatIndex, (winnerTotals.get(w.seatIndex) || 0) + won);
        winnerEvals.set(w.seatIndex, evals.get(w.seatIndex));
      }
    }

    this.lastWinners = Array.from(winnerTotals.entries()).map(([seatIndex, amount]) => {
      const s = this.seats[seatIndex];
      const ev = winnerEvals.get(seatIndex);
      return {
        seatIndex,
        playerId: s.playerId,
        name: s.name,
        amount,
        handName: ev?.nameRu || '',
        handDetail: ev?.detailRu || ev?.nameRu || '',
        bestCards: ev?.bestCards || [],
        activeCards: ev?.activeCards || [],
      };
    });

    for (const w of this.lastWinners) {
      this._log(`${w.name} выиграл ${w.amount} (${w.handName})`);
    }

    await this._recordHandStats(
      this.lastWinners.map((w) => w.playerId),
      this.pot
    );

    await this._postHandCleanup();
  }

  async _recordHandStats(winnerIds, potSize) {
    const winSet = new Set(winnerIds);
    for (const s of this.seats) {
      if (!s || s.isBot || !s.inHand) continue;
      const delta = { pokerHands: 1 };
      if (winSet.has(s.playerId)) {
        delta.pokerWins = 1;
        delta.biggestPot = potSize;
      }
      const updated = await this.store.recordStats(s.playerId, delta);
      if (updated) this.onPlayerStatsChange(s.playerId, updated.stats);
    }
  }

  async _postHandCleanup() {
    if (this.mode === 'sng' && this.sngPhase === 'playing') {
      // Eliminate busted players
      for (let i = 0; i < this.maxPlayers; i++) {
        const s = this.seats[i];
        if (s && s.stack <= 0) {
          this.sngEliminated.push({ playerId: s.playerId, name: s.name, isBot: s.isBot });
          this._log(`${s.name} выбыл из турнира`);
          this.seats[i] = null;
        }
      }

      const alive = this.seats.filter((s) => s && s.stack > 0);
      if (alive.length <= 1) {
        await this._finishSng(alive[0] || null);
        return;
      }
    }

    this.onStateChange();
    this._nextHandTimer = this._setTimeout(() => {
      this.phase = 'waiting';
      this._maybeStartNextHand();
      if (this.phase === 'waiting') this.onStateChange();
    }, this.nextHandDelayMs);
  }

  async _finishSng(champion) {
    this._sngBlindTimer = this._clearTimer(this._sngBlindTimer);
    this.sngPhase = 'finished';
    this.phase = 'finished';

    // Total prize pool comes only from real human buy-ins so bots cannot mint credits
    const humanPool = this.sngEntrants.reduce((sum, e) => sum + (e.paidBuyIn || 0), 0);
    const totalEntrants = this.sngEntrants.length;

    const placements = [];
    if (champion) {
      placements.push({ playerId: champion.playerId, name: champion.name, isBot: champion.isBot, place: 1 });
    }
    const reversedElim = this.sngEliminated.slice().reverse();
    reversedElim.forEach((e, idx) => {
      placements.push({ ...e, place: placements.length + 1 });
    });

    const winners = [];
    if (humanPool > 0 && placements.length > 0) {
      const paidSpots = totalEntrants >= 4 && placements.length >= 2 ? 2 : 1;
      const firstShare = paidSpots === 2 ? Math.floor(humanPool * 0.7) : humanPool;
      const secondShare = paidSpots === 2 ? humanPool - firstShare : 0;

      const payRecipient = async (p, prize) => {
        if (!p || prize <= 0) return;
        if (!p.isBot) {
          const res = await this.store.adjustBalance(p.playerId, prize, 'sng_prize');
          if (res.ok) this.onPlayerBalanceChange(p.playerId, res.player.balance);
          const updated = await this.store.recordStats(p.playerId, {
            sngPlayed: 1,
            sngWins: p.place === 1 ? 1 : 0,
          });
          if (updated) this.onPlayerStatsChange(p.playerId, updated.stats);
        }
        winners.push({ place: p.place, name: p.name, prize });
      };

      await payRecipient(placements[0], firstShare);
      if (paidSpots === 2) {
        await payRecipient(placements[1], secondShare);
      }

      // Record sngPlayed for non-cashing humans
      for (let i = paidSpots; i < placements.length; i++) {
        if (!placements[i].isBot) {
          const updated = await this.store.recordStats(placements[i].playerId, { sngPlayed: 1 });
          if (updated) this.onPlayerStatsChange(placements[i].playerId, updated.stats);
        }
      }
    }

    this.sngWinners = winners;
    this._log(`Турнир завершён! Победитель: ${champion?.name || '—'}`);
    this.onStateChange();

    this._nextHandTimer = this._setTimeout(() => {
      for (let i = 0; i < this.maxPlayers; i++) this.seats[i] = null;
      this.sngPhase = 'registering';
      this.sngEntrants = [];
      this.sngEliminated = [];
      this.sngWinners = null;
      this.smallBlind = this.baseSmallBlind;
      this.bigBlind = this.baseBigBlind;
      this._resetToWaiting();
      this.onStateChange();
    }, Math.max(this.nextHandDelayMs, 100));
  }

  updatePlayerAvatar(playerId, avatar, photoUrl) {
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return;
    seat.avatar = avatar;
    if (photoUrl !== undefined) seat.photoUrl = photoUrl;
    this.onStateChange();
  }

  sendEmoji(playerId, emoji) {
    if (!TABLE_EMOJIS.includes(emoji)) return { ok: false, error: 'Неизвестный эмодзи' };
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Только сидящие за столом могут отправлять реакции' };
    this.onEmoji({ seatIndex: seat.seatIndex, playerId, emoji });
    return { ok: true };
  }

  getStateForPlayer(viewerId) {
    const isShowdown = this.phase === 'showdown';
    let viewerHandHint = null;
    let viewerHandDetail = null;
    let viewerActiveCards = [];

    const seats = this.seats.map((s) => {
      if (!s) return null;
      const isViewer = s.playerId === viewerId;
      const revealCards = isViewer || (isShowdown && s.inHand && !s.folded);

      let holeCards = [];
      if (s.holeCards.length > 0) {
        holeCards = revealCards
          ? s.holeCards.map((c) => ({ rank: c.rank, suit: c.suit }))
          : s.holeCards.map(() => ({ hidden: true }));
      }

      if (isViewer && s.inHand && !s.folded && s.holeCards.length === 2) {
        const ev = evaluateBestAvailable([...s.holeCards, ...this.communityCards]);
        viewerHandHint = ev?.nameRu || null;
        viewerHandDetail = ev?.detailRu || null;
        viewerActiveCards = ev?.activeCards || [];
      }

      return {
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        name: s.name,
        avatar: s.avatar || DEFAULT_AVATAR,
        photoUrl: s.photoUrl || '',
        isBot: s.isBot,
        stack: s.stack,
        holeCards,
        currentBet: s.currentBet,
        inHand: s.inHand,
        folded: s.folded,
        allIn: s.allIn,
        sittingOut: s.sittingOut,
        lastAction: s.lastAction,
        lastActionType: s.lastActionType || '',
      };
    });

    return {
      id: this.id,
      roomCode: this.roomCode,
      game: 'poker',
      mode: this.mode,
      name: this.name,
      isPreset: this.isPreset,
      isPrivate: this.isPrivate,
      hostId: this.hostId,
      maxPlayers: this.maxPlayers,
      smallBlind: this.smallBlind,
      bigBlind: this.bigBlind,
      minBuyIn: this.minBuyIn,
      maxBuyIn: this.maxBuyIn,
      buyIn: this.buyIn,
      turnTimeoutSec: this.turnTimeoutSec,
      phase: this.phase,
      sngPhase: this.sngPhase,
      sngBlindLevel: this.sngBlindLevelIndex + 1,
      sngNextBlindAt: this.sngNextBlindAt,
      sngWinners: this.sngWinners,
      dealerIndex: this.dealerIndex,
      sbIndex: this.sbIndex,
      bbIndex: this.bbIndex,
      turnIndex: this.turnIndex,
      turnDeadline: this.turnDeadline,
      communityCards: this.communityCards,
      pot: this.pot,
      currentBet: this.currentBet,
      minRaise: this.minRaise,
      handNumber: this.handNumber,
      lastWinners: this.lastWinners,
      viewerHandHint,
      viewerHandDetail,
      viewerActiveCards,
      actionLog: this.actionLog,
      seats,
    };
  }
}
