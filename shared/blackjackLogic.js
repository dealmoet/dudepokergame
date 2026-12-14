export function cardBlackjackValue(card) {
  if (!card || card.hidden) return 0;
  if (card.rank >= 10 && card.rank <= 13) return 10;
  if (card.rank === 14) return 11;
  return card.rank;
}

export function evaluateBlackjackHand(cards) {
  if (!Array.isArray(cards) || cards.length === 0) {
    return { total: 0, isSoft: false, isBust: false, isBlackjack: false };
  }

  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (!card || card.hidden) continue;
    if (card.rank === 14) {
      aces += 1;
      total += 11;
    } else if (card.rank >= 10) {
      total += 10;
    } else {
      total += card.rank;
    }
  }

  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }

  const visibleCount = cards.filter((c) => c && !c.hidden).length;
  const isBlackjack = visibleCount === 2 && total === 21;

  return {
    total,
    isSoft: aces > 0,
    isBust: total > 21,
    isBlackjack,
  };
}

export function canSplitHand(hand, handCount, playerBalance) {
  if (!hand || !Array.isArray(hand.cards) || hand.cards.length !== 2) return false;
  if (handCount >= 2) return false;
  if (playerBalance < hand.bet) return false;
  return cardBlackjackValue(hand.cards[0]) === cardBlackjackValue(hand.cards[1]);
}

export function canDoubleHand(hand, playerBalance) {
  if (!hand || !Array.isArray(hand.cards) || hand.cards.length !== 2) return false;
  if (hand.doubled) return false;
  return playerBalance >= hand.bet;
}
