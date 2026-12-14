import crypto from 'node:crypto';
import { createDeck, shuffleDeck } from '@pokerbot/shared/cards.js';
import {
  evaluateBlackjackHand,
  canSplitHand,
  canDoubleHand,
} from '@pokerbot/shared/blackjackLogic.js';
import { TABLE_EMOJIS, DEFAULT_AVATAR } from '@pokerbot/shared/constants.js';

export class BlackjackTable {
  constructor(opts) {
    this.id = opts.id;
    this.roomCode = opts.roomCode || null;
    this.game = 'blackjack';
    this.mode = 'blackjack';
    this.name = opts.name || 'Блекджек (21)';
    this.isPreset = Boolean(opts.isPreset);
    this.isPrivate = Boolean(opts.isPrivate);
    this.hostId = opts.hostId || null;

    this.maxPlayers = opts.maxPlayers || 5;
    this.minBet = opts.minBet || 25;
    this.maxBet = opts.maxBet || 1000;
    this.turnTimeoutSec = opts.turnTimeoutSec ?? 20;
    this.bettingTimeoutSec = opts.bettingTimeoutSec ?? 15;
    this.dealerStepDelayMs = opts.dealerStepDelayMs ?? 750;
    this.settlementDelayMs = opts.settlementDelayMs ?? 4000;

    this.store = opts.store;
    this.onStateChange = opts.onStateChange || (() => {});
    this.onPlayerBalanceChange = opts.onPlayerBalanceChange || (() => {});
    this.onPlayerStatsChange = opts.onPlayerStatsChange || (() => {});
    this.onEmoji = opts.onEmoji || (() => {});

    this.seats = Array.from({ length: this.maxPlayers }, () => null);
    this.shoe = [];
    this._reshuffleShoe();

    this.phase = 'betting'; // betting | player_turns | dealer_turn | settlement
    this.dealerCards = [];
    this.activeSeatIndex = -1;
    this.activeHandIndex = 0;
    this.turnDeadline = null;
    this.bettingDeadline = null;
    this.roundNumber = 0;

    this._timers = new Set();
    this._turnTimer = null;
    this._bettingTimer = null;
    this._dealerTimer = null;
    this._settlementTimer = null;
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
    this._bettingTimer = null;
    this._dealerTimer = null;
    this._settlementTimer = null;
  }

  touch() {
    this.lastActivityAt = Date.now();
  }

  _reshuffleShoe() {
    this.shoe = shuffleDeck(createDeck(6), (max) => crypto.randomInt(max));
  }

  _drawCard() {
    if (this.shoe.length < 20) this._reshuffleShoe();
    return this.shoe.pop();
  }

  getHumanCount() {
    return this.seats.filter(Boolean).length;
  }

  getOccupiedCount() {
    return this.seats.filter(Boolean).length;
  }

  getSummary() {
    return {
      id: this.id,
      roomCode: this.roomCode,
      game: 'blackjack',
      mode: 'blackjack',
      name: this.name,
      minBet: this.minBet,
      maxBet: this.maxBet,
      maxPlayers: this.maxPlayers,
      occupiedCount: this.getOccupiedCount(),
      humanCount: this.getHumanCount(),
      isPreset: this.isPreset,
      isPrivate: this.isPrivate,
      phase: this.phase,
    };
  }

  async sit(player, requestedSeatIndex = null) {
    this.touch();
    if (this.seats.some((s) => s && s.playerId === player.id)) {
      return { ok: false, error: 'Вы уже сидите за этим столом' };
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
    if (seatIdx === -1) return { ok: false, error: 'За столом нет свободных мест' };

    this.seats[seatIdx] = {
      seatIndex: seatIdx,
      playerId: player.id,
      name: player.name,
      avatar: player.avatar || DEFAULT_AVATAR,
      photoUrl: player.photoUrl || '',
      bet: 0,
      ready: false,
      hands: [],
      pendingLeave: false,
      disconnectedAt: null,
    };

    this.onStateChange();
    return { ok: true, seatIndex: seatIdx };
  }

  async stand(playerId) {
    this.touch();
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Вы не сидите за столом' };

    if (this.phase === 'betting') {
      if (seat.bet > 0) {
        const res = await this.store.adjustBalance(playerId, seat.bet, 'bj_bet_refund');
        if (res.ok) this.onPlayerBalanceChange(playerId, res.player.balance);
      }
      this.seats[seat.seatIndex] = null;
      if (this.getOccupiedCount() === 0) {
        this._bettingTimer = this._clearTimer(this._bettingTimer);
        this.bettingDeadline = null;
      }
      this.onStateChange();
      return { ok: true };
    }

    // Mid-round: mark hands stood so settlement pays out cleanly, then remove seat
    seat.pendingLeave = true;
    for (const h of seat.hands) {
      h.stood = true;
    }
    if (this.phase === 'player_turns' && this.activeSeatIndex === seat.seatIndex) {
      this._turnTimer = this._clearTimer(this._turnTimer);
      await this._advanceTurn();
    } else {
      this.onStateChange();
    }
    return { ok: true };
  }

  async kickPlayer(requesterId, seatIndex) {
    if (!this.isPrivate || requesterId !== this.hostId) {
      return { ok: false, error: 'Только хост может кикнуть игрока' };
    }
    const seat = this.seats[seatIndex];
    if (!seat) return { ok: false, error: 'Место пусто' };
    if (seat.playerId === requesterId) return { ok: false, error: 'Нельзя кикнуть себя' };
    return this.stand(seat.playerId);
  }

  async placeBet(playerId, amount) {
    this.touch();
    if (this.phase !== 'betting') return { ok: false, error: 'Ставки принимаются только перед раздачей' };
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Сначала займите место за столом' };

    const add = Math.trunc(Number(amount || 0));
    if (add <= 0) return { ok: false, error: 'Некорректная сумма ставки' };
    if (seat.bet + add > this.maxBet) {
      return { ok: false, error: `Максимальная ставка: ${this.maxBet}` };
    }

    const res = await this.store.adjustBalance(playerId, -add, 'bj_bet');
    if (!res.ok) return res;
    this.onPlayerBalanceChange(playerId, res.player.balance);

    seat.bet += add;
    seat.ready = false;

    // If multiple players are seated, start betting countdown when first valid bet is placed
    if (this.getOccupiedCount() > 1 && seat.bet >= this.minBet && !this._bettingTimer) {
      this.bettingDeadline = Date.now() + this.bettingTimeoutSec * 1000;
      this._bettingTimer = this._setTimeout(() => {
        this._startRound();
      }, this.bettingTimeoutSec * 1000);
    }

    this.onStateChange();
    return { ok: true, bet: seat.bet, balance: res.player.balance };
  }

  async clearBet(playerId) {
    this.touch();
    if (this.phase !== 'betting') return { ok: false, error: 'Раздача уже идёт' };
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Вы не сидите за столом' };
    if (seat.bet === 0) return { ok: true, bet: 0 };

    const refund = seat.bet;
    seat.bet = 0;
    seat.ready = false;
    const res = await this.store.adjustBalance(playerId, refund, 'bj_bet_clear');
    if (res.ok) this.onPlayerBalanceChange(playerId, res.player.balance);
    this.onStateChange();
    return { ok: true, bet: 0, balance: res.player?.balance };
  }

  async markReady(playerId) {
    this.touch();
    if (this.phase !== 'betting') return { ok: false, error: 'Раздача уже идёт' };
    const seat = this.seats.find((s) => s && s.playerId === playerId);
    if (!seat) return { ok: false, error: 'Вы не сидите за столом' };
    if (seat.bet < this.minBet) {
      return { ok: false, error: `Минимальная ставка: ${this.minBet}` };
    }

    seat.ready = true;
    const seated = this.seats.filter(Boolean);
    const allReady = seated.length > 0 && seated.every((s) => s.bet >= this.minBet && s.ready);

    if (allReady) {
      await this._startRound();
    } else {
      this.onStateChange();
    }
    return { ok: true };
  }

  async _startRound() {
    this._bettingTimer = this._clearTimer(this._bettingTimer);
    this.bettingDeadline = null;

    if (this.shoe.length < 60) {
      this._reshuffleShoe();
    }

    const activeSeats = [];
    for (const s of this.seats) {
      if (!s) continue;
      if (s.bet >= this.minBet) {
        s.hands = [
          {
            cards: [],
            bet: s.bet,
            doubled: false,
            fromSplit: false,
            stood: false,
            result: null,
            payout: 0,
          },
        ];
        activeSeats.push(s);
      } else if (s.bet > 0) {
        // Refund undersized bet
        const res = await this.store.adjustBalance(s.playerId, s.bet, 'bj_bet_refund');
        if (res.ok) this.onPlayerBalanceChange(s.playerId, res.player.balance);
        s.bet = 0;
        s.ready = false;
      }
    }

    if (activeSeats.length === 0) {
      this.onStateChange();
      return;
    }

    this.roundNumber += 1;
    this.dealerCards = [];

    // Deal 2 cards to each active seat and dealer
    for (let r = 0; r < 2; r++) {
      for (const s of activeSeats) {
        s.hands[0].cards.push(this._drawCard());
      }
      this.dealerCards.push(this._drawCard());
    }

    const dealerEval = evaluateBlackjackHand(this.dealerCards);
    if (dealerEval.isBlackjack) {
      await this._settleRound();
      return;
    }

    // Mark natural blackjacks as stood immediately
    for (const s of activeSeats) {
      const ev = evaluateBlackjackHand(s.hands[0].cards);
      if (ev.isBlackjack) {
        s.hands[0].stood = true;
      }
    }

    this.phase = 'player_turns';
    this.activeSeatIndex = -1;
    this.activeHandIndex = 0;
    await this._advanceTurn();
  }

  async _advanceTurn() {
    this._turnTimer = this._clearTimer(this._turnTimer);

    // Find next un-stood hand starting from current seat/hand
    const startSeat = this.activeSeatIndex >= 0 ? this.activeSeatIndex : 0;
    for (let sOffset = 0; sOffset < this.maxPlayers; sOffset++) {
      const sIdx = startSeat + sOffset;
      if (sIdx >= this.maxPlayers) break;
      const seat = this.seats[sIdx];
      if (!seat || seat.hands.length === 0) continue;

      const startHand = sOffset === 0 ? this.activeHandIndex : 0;
      for (let hIdx = startHand; hIdx < seat.hands.length; hIdx++) {
        const hand = seat.hands[hIdx];
        if (!hand.stood) {
          this.activeSeatIndex = sIdx;
          this.activeHandIndex = hIdx;
          this._schedulePlayerTurn(seat);
          this.onStateChange();
          return;
        }
      }
    }

    // All player hands finished
    this.activeSeatIndex = -1;
    this.activeHandIndex = 0;
    this.turnDeadline = null;
    await this._dealerTurn();
  }

  _schedulePlayerTurn(seat) {
    if (this.turnTimeoutSec <= 0) {
      this.turnDeadline = null;
      return;
    }
    this.turnDeadline = Date.now() + this.turnTimeoutSec * 1000;
    this._turnTimer = this._setTimeout(async () => {
      await this.applyAction(seat.playerId, 'stand');
    }, this.turnTimeoutSec * 1000);
  }

  async applyAction(playerId, action) {
    this.touch();
    if (this.phase !== 'player_turns') {
      return { ok: false, error: 'Сейчас не фаза ходов игроков' };
    }
    const seat = this.seats[this.activeSeatIndex];
    if (!seat || seat.playerId !== playerId) {
      return { ok: false, error: 'Сейчас не ваш ход' };
    }
    const hand = seat.hands[this.activeHandIndex];
    if (!hand || hand.stood) {
      return { ok: false, error: 'Эта рука уже завершена' };
    }

    this._turnTimer = this._clearTimer(this._turnTimer);

    if (action === 'stand') {
      hand.stood = true;
      await this._advanceTurn();
      return { ok: true };
    }

    if (action === 'hit') {
      hand.cards.push(this._drawCard());
      const ev = evaluateBlackjackHand(hand.cards);
      if (ev.isBust || ev.total === 21) {
        hand.stood = true;
      }
      await this._advanceTurn();
      return { ok: true };
    }

    if (action === 'double') {
      const player = await this.store.getPlayer(playerId);
      if (!canDoubleHand(hand, player?.balance || 0)) {
        this._schedulePlayerTurn(seat);
        return { ok: false, error: 'Нельзя удвоить ставку' };
      }
      const res = await this.store.adjustBalance(playerId, -hand.bet, 'bj_double');
      if (!res.ok) {
        this._schedulePlayerTurn(seat);
        return res;
      }
      this.onPlayerBalanceChange(playerId, res.player.balance);
      hand.bet *= 2;
      hand.doubled = true;
      hand.cards.push(this._drawCard());
      hand.stood = true;
      await this._advanceTurn();
      return { ok: true };
    }

    if (action === 'split') {
      const player = await this.store.getPlayer(playerId);
      if (!canSplitHand(hand, seat.hands.length, player?.balance || 0)) {
        this._schedulePlayerTurn(seat);
        return { ok: false, error: 'Сплит недоступен' };
      }
      const res = await this.store.adjustBalance(playerId, -hand.bet, 'bj_split');
      if (!res.ok) {
        this._schedulePlayerTurn(seat);
        return res;
      }
      this.onPlayerBalanceChange(playerId, res.player.balance);

      const [c1, c2] = hand.cards;
      seat.hands = [
        {
          cards: [c1, this._drawCard()],
          bet: hand.bet,
          doubled: false,
          fromSplit: true,
          stood: false,
          result: null,
          payout: 0,
        },
        {
          cards: [c2, this._drawCard()],
          bet: hand.bet,
          doubled: false,
          fromSplit: true,
          stood: false,
          result: null,
          payout: 0,
        },
      ];
      if (evaluateBlackjackHand(seat.hands[0].cards).total === 21) {
        seat.hands[0].stood = true;
      }
      await this._advanceTurn();
      return { ok: true };
    }

    this._schedulePlayerTurn(seat);
    return { ok: false, error: 'Неизвестное действие' };
  }

  async _dealerTurn() {
    this.phase = 'dealer_turn';
    this.onStateChange();

    const anyNonBust = this.seats.some(
      (s) => s && s.hands.some((h) => !evaluateBlackjackHand(h.cards).isBust)
    );

    if (anyNonBust) {
      while (evaluateBlackjackHand(this.dealerCards).total < 17) {
        if (this.dealerStepDelayMs > 0) {
          await new Promise((resolve) => {
            this._dealerTimer = this._setTimeout(resolve, this.dealerStepDelayMs);
          });
          if (this._destroyed) return;
        }
        this.dealerCards.push(this._drawCard());
        this.onStateChange();
      }
    }

    await this._settleRound();
  }

  async _settleRound() {
    this.phase = 'settlement';
    this.turnDeadline = null;
    const dealerEval = evaluateBlackjackHand(this.dealerCards);

    for (const seat of this.seats) {
      if (!seat || seat.hands.length === 0) continue;

      let totalPayout = 0;
      let wins = 0;
      let blackjacks = 0;

      for (const hand of seat.hands) {
        const handEval = evaluateBlackjackHand(hand.cards);
        const isNaturalBj = handEval.isBlackjack && !hand.fromSplit;

        if (handEval.isBust) {
          hand.result = 'bust';
          hand.payout = 0;
        } else if (isNaturalBj) {
          if (dealerEval.isBlackjack) {
            hand.result = 'push';
            hand.payout = hand.bet;
          } else {
            hand.result = 'blackjack';
            hand.payout = Math.floor(hand.bet * 2.5);
            wins += 1;
            blackjacks += 1;
          }
        } else if (dealerEval.isBlackjack) {
          hand.result = 'lose';
          hand.payout = 0;
        } else if (dealerEval.isBust || handEval.total > dealerEval.total) {
          hand.result = 'win';
          hand.payout = hand.bet * 2;
          wins += 1;
        } else if (handEval.total === dealerEval.total) {
          hand.result = 'push';
          hand.payout = hand.bet;
        } else {
          hand.result = 'lose';
          hand.payout = 0;
        }

        totalPayout += hand.payout;
      }

      if (totalPayout > 0) {
        const res = await this.store.adjustBalance(seat.playerId, totalPayout, 'bj_payout');
        if (res.ok) this.onPlayerBalanceChange(seat.playerId, res.player.balance);
      }

      const updated = await this.store.recordStats(seat.playerId, {
        bjHands: seat.hands.length,
        bjWins: wins,
        bjBlackjacks: blackjacks,
      });
      if (updated) {
        this.onPlayerStatsChange(seat.playerId, updated.stats);
      }
    }

    this.onStateChange();

    this._settlementTimer = this._setTimeout(() => {
      this._resetToBetting();
    }, this.settlementDelayMs);
  }

  _resetToBetting() {
    this.phase = 'betting';
    this.dealerCards = [];
    this.activeSeatIndex = -1;
    this.activeHandIndex = 0;
    for (let i = 0; i < this.maxPlayers; i++) {
      const s = this.seats[i];
      if (!s) continue;
      if (s.pendingLeave) {
        this.seats[i] = null;
        continue;
      }
      s.bet = 0;
      s.ready = false;
      s.hands = [];
    }
    this.onStateChange();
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
    const hideDealerHole = this.phase === 'player_turns';
    const visibleDealerCards =
      this.dealerCards.length === 0
        ? []
        : hideDealerHole
        ? [this.dealerCards[0], { hidden: true }]
        : this.dealerCards;

    const dealerScore = evaluateBlackjackHand(
      hideDealerHole && this.dealerCards.length > 0 ? [this.dealerCards[0]] : this.dealerCards
    );

    const seats = this.seats.map((s) => {
      if (!s) return null;
      return {
        seatIndex: s.seatIndex,
        playerId: s.playerId,
        name: s.name,
        avatar: s.avatar || DEFAULT_AVATAR,
        photoUrl: s.photoUrl || '',
        bet: s.bet,
        ready: s.ready,
        hands: s.hands.map((h) => ({
          cards: h.cards,
          bet: h.bet,
          doubled: h.doubled,
          fromSplit: h.fromSplit,
          stood: h.stood,
          result: h.result,
          payout: h.payout,
          eval: evaluateBlackjackHand(h.cards),
        })),
      };
    });

    return {
      id: this.id,
      roomCode: this.roomCode,
      game: 'blackjack',
      mode: 'blackjack',
      name: this.name,
      isPreset: this.isPreset,
      isPrivate: this.isPrivate,
      hostId: this.hostId,
      maxPlayers: this.maxPlayers,
      minBet: this.minBet,
      maxBet: this.maxBet,
      turnTimeoutSec: this.turnTimeoutSec,
      phase: this.phase,
      roundNumber: this.roundNumber,
      dealerCards: visibleDealerCards,
      dealerScore,
      activeSeatIndex: this.activeSeatIndex,
      activeHandIndex: this.activeHandIndex,
      turnDeadline: this.turnDeadline,
      bettingDeadline: this.bettingDeadline,
      seats,
    };
  }
}
