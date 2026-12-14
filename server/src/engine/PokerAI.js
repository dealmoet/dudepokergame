import { evaluateHand } from '@pokerbot/shared/pokerEvaluator.js';

function preflopStrength(holeCards) {
  if (!holeCards || holeCards.length < 2) return 0.3;
  const [c1, c2] = holeCards;
  const high = Math.max(c1.rank, c2.rank);
  const low = Math.min(c1.rank, c2.rank);
  const isPair = c1.rank === c2.rank;
  const isSuited = c1.suit === c2.suit;
  const gap = high - low;

  if (isPair) {
    if (high >= 12) return 0.95; // QQ+
    if (high >= 9) return 0.82;  // 99-JJ
    if (high >= 6) return 0.68;  // 66-88
    return 0.56;                 // 22-55
  }

  let score = (high - 2) / 24 + (low - 2) / 36;
  if (isSuited) score += 0.08;
  if (gap <= 2) score += 0.05;
  if (high === 14 && low >= 10) score += 0.16;
  if (high === 13 && low >= 11) score += 0.1;

  return Math.max(0.15, Math.min(0.92, score));
}

function postflopStrength(holeCards, communityCards) {
  const cards = [...holeCards, ...communityCards];
  if (cards.length < 5) return preflopStrength(holeCards);
  const evalRes = evaluateHand(cards);
  // tier 0..9
  const baseByTier = [0.22, 0.48, 0.66, 0.78, 0.84, 0.88, 0.94, 0.98, 0.99, 1.0];
  let s = baseByTier[evalRes.tier] ?? 0.25;
  if (evalRes.tier === 1 && evalRes.tiebreakers[0] >= 12) s += 0.08;
  if (evalRes.tier === 0 && Math.max(holeCards[0].rank, holeCards[1].rank) >= 13) s += 0.06;
  return Math.min(1, s);
}

export function decidePokerAction(table, seat) {
  const toCall = Math.max(0, table.currentBet - seat.currentBet);
  const stack = seat.stack;
  const pot = Math.max(table.bigBlind, table.pot);

  const strength =
    table.phase === 'preflop'
      ? preflopStrength(seat.holeCards)
      : postflopStrength(seat.holeCards, table.communityCards);

  const noise = (Math.random() - 0.5) * 0.14;
  const effective = Math.max(0, Math.min(1, strength + noise));
  const maxBetTo = seat.currentBet + stack;
  const minRaiseTo = Math.min(maxBetTo, table.currentBet + Math.max(table.minRaise, table.bigBlind));

  if (toCall === 0) {
    if (effective > 0.72 && stack > table.bigBlind) {
      const target = Math.min(
        maxBetTo,
        Math.max(minRaiseTo, Math.round((pot * (0.5 + Math.random() * 0.35)) / 10) * 10)
      );
      if (target >= maxBetTo) return { action: 'allin' };
      return { action: 'raise', amount: target };
    }
    // Occasional bluff
    if (Math.random() < 0.14 && stack > table.bigBlind * 2) {
      const target = Math.min(maxBetTo, Math.max(minRaiseTo, table.currentBet + table.bigBlind * 2));
      if (target < maxBetTo) return { action: 'raise', amount: target };
    }
    return { action: 'check' };
  }

  const potOdds = toCall / (pot + toCall);

  if (toCall >= stack) {
    return effective >= Math.max(0.55, potOdds) ? { action: 'call' } : { action: 'fold' };
  }

  if (effective < potOdds - 0.05 && toCall > table.bigBlind) {
    return { action: 'fold' };
  }

  if (effective > 0.8 && maxBetTo > minRaiseTo && Math.random() < 0.65) {
    const raiseSize = Math.min(
      maxBetTo,
      Math.max(minRaiseTo, table.currentBet + Math.round((pot * 0.65) / 10) * 10)
    );
    if (raiseSize >= maxBetTo) return { action: 'allin' };
    return { action: 'raise', amount: raiseSize };
  }

  if (effective >= potOdds - 0.12 || toCall <= table.bigBlind) {
    return { action: 'call' };
  }

  return { action: 'fold' };
}
