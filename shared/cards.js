export const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
export const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

const RANK_LABELS = {
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const SUIT_SYMBOLS = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

export function createDeck(numDecks = 1) {
  const deck = [];
  for (let d = 0; d < numDecks; d++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ rank, suit });
      }
    }
  }
  return deck;
}

export function shuffleDeck(deck, randomIntFn = (max) => Math.floor(Math.random() * max)) {
  const arr = deck.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomIntFn(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function rankToLabel(rank) {
  return RANK_LABELS[rank] || String(rank);
}

export function suitToSymbol(suit) {
  return SUIT_SYMBOLS[suit] || '';
}

export function isRedSuit(suit) {
  return suit === 'hearts' || suit === 'diamonds';
}

export function formatCardText(card) {
  if (!card || card.hidden) return '🂠';
  return `${rankToLabel(card.rank)}${suitToSymbol(card.suit)}`;
}
