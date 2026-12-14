import { HAND_RANK_NAMES_RU } from './constants.js';

const BASE = 15;
const POW4 = BASE ** 4;
const POW3 = BASE ** 3;
const POW2 = BASE ** 2;
const POW1 = BASE;
const POW5 = BASE ** 5;

const RANK_SINGULAR_RU = {
  14: 'Туз',
  13: 'Король',
  12: 'Дама',
  11: 'Валет',
};

const RANK_GENITIVE_PLURAL_RU = {
  14: 'тузов',
  13: 'королей',
  12: 'дам',
  11: 'валетов',
  10: 'десяток',
  9: 'девяток',
  8: 'восьмёрок',
  7: 'семёрок',
  6: 'шестёрок',
  5: 'пятёрок',
  4: 'четвёрок',
  3: 'троек',
  2: 'двоек',
};

const RANK_NOM_PLURAL_RU = {
  14: 'тузы',
  13: 'короли',
  12: 'дамы',
  11: 'валеты',
  10: 'десятки',
  9: 'девятки',
  8: 'восьмёрки',
  7: 'семёрки',
  6: 'шестёрки',
  5: 'пятёрки',
  4: 'четвёрки',
  3: 'тройки',
  2: 'двойки',
};

function rankShortRu(r) {
  return RANK_SINGULAR_RU[r] || String(r);
}

function rankGenPluralRu(r) {
  return RANK_GENITIVE_PLURAL_RU[r] || String(r);
}

function rankNomPluralRu(r) {
  return RANK_NOM_PLURAL_RU[r] || String(r);
}

function encodeScore(tier, tiebreakers) {
  const [k0 = 0, k1 = 0, k2 = 0, k3 = 0, k4 = 0] = tiebreakers;
  return tier * POW5 + k0 * POW4 + k1 * POW3 + k2 * POW2 + k3 * POW1 + k4;
}

function getStraightHigh(ranksDesc) {
  const unique = [];
  for (const r of ranksDesc) {
    if (unique.length === 0 || unique[unique.length - 1] !== r) {
      unique.push(r);
    }
  }
  if (unique.length !== 5) return 0;
  if (unique[0] - unique[4] === 4) return unique[0];
  // Wheel straight: A-5-4-3-2
  if (
    unique[0] === 14 &&
    unique[1] === 5 &&
    unique[2] === 4 &&
    unique[3] === 3 &&
    unique[4] === 2
  ) {
    return 5;
  }
  return 0;
}

function evaluateFiveCards(cards) {
  const sorted = cards.slice().sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);
  const isFlush = sorted.every((c) => c.suit === sorted[0].suit);
  const straightHigh = getStraightHigh(ranks);

  if (isFlush && straightHigh > 0) {
    const tier = straightHigh === 14 ? 9 : 8;
    const tiebreakers = [straightHigh];
    const detailRu =
      tier === 9 ? 'Роял-флеш' : `Стрит-флеш до ${rankShortRu(straightHigh)}`;
    return {
      tier,
      score: encodeScore(tier, tiebreakers),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu,
      bestCards: sorted,
      activeCards: sorted,
      tiebreakers,
    };
  }

  const countMap = new Map();
  for (const r of ranks) {
    countMap.set(r, (countMap.get(r) || 0) + 1);
  }

  const groups = Array.from(countMap.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });

  const counts = groups.map((g) => g[1]);
  const groupRanks = groups.map((g) => g[0]);

  if (counts[0] === 4) {
    const tier = 7;
    return {
      tier,
      score: encodeScore(tier, groupRanks),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu: `Каре ${rankGenPluralRu(groupRanks[0])}`,
      bestCards: sorted,
      activeCards: sorted.filter((c) => c.rank === groupRanks[0]),
      tiebreakers: groupRanks,
    };
  }

  if (counts[0] === 3 && counts[1] === 2) {
    const tier = 6;
    return {
      tier,
      score: encodeScore(tier, groupRanks),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu: `Фулл-хаус: ${rankNomPluralRu(groupRanks[0])} и ${rankNomPluralRu(groupRanks[1])}`,
      bestCards: sorted,
      activeCards: sorted,
      tiebreakers: groupRanks,
    };
  }

  if (isFlush) {
    const tier = 5;
    return {
      tier,
      score: encodeScore(tier, ranks),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu: `Флеш (${rankShortRu(ranks[0])}-хай)`,
      bestCards: sorted,
      activeCards: sorted,
      tiebreakers: ranks,
    };
  }

  if (straightHigh > 0) {
    const tier = 4;
    const tiebreakers = [straightHigh];
    return {
      tier,
      score: encodeScore(tier, tiebreakers),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu: `Стрит до ${rankShortRu(straightHigh)}`,
      bestCards: sorted,
      activeCards: sorted,
      tiebreakers,
    };
  }

  if (counts[0] === 3) {
    const tier = 3;
    return {
      tier,
      score: encodeScore(tier, groupRanks),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu: `Сет ${rankGenPluralRu(groupRanks[0])}`,
      bestCards: sorted,
      activeCards: sorted.filter((c) => c.rank === groupRanks[0]),
      tiebreakers: groupRanks,
    };
  }

  if (counts[0] === 2 && counts[1] === 2) {
    const tier = 2;
    return {
      tier,
      score: encodeScore(tier, groupRanks),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu: `Две пары: ${rankNomPluralRu(groupRanks[0])} и ${rankNomPluralRu(groupRanks[1])}`,
      bestCards: sorted,
      activeCards: sorted.filter((c) => c.rank === groupRanks[0] || c.rank === groupRanks[1]),
      tiebreakers: groupRanks,
    };
  }

  if (counts[0] === 2) {
    const tier = 1;
    return {
      tier,
      score: encodeScore(tier, groupRanks),
      nameRu: HAND_RANK_NAMES_RU[tier],
      detailRu: `Пара ${rankGenPluralRu(groupRanks[0])}`,
      bestCards: sorted,
      activeCards: sorted.filter((c) => c.rank === groupRanks[0]),
      tiebreakers: groupRanks,
    };
  }

  const tier = 0;
  return {
    tier,
    score: encodeScore(tier, ranks),
    nameRu: HAND_RANK_NAMES_RU[tier],
    detailRu: `Старшая карта: ${rankShortRu(ranks[0])}`,
    bestCards: sorted,
    activeCards: sorted.slice(0, 1),
    tiebreakers: ranks,
  };
}

export function evaluateHand(cards) {
  if (!Array.isArray(cards) || cards.length < 5) {
    throw new Error('evaluateHand requires at least 5 cards');
  }
  if (cards.length === 5) {
    return evaluateFiveCards(cards);
  }

  let best = null;
  const n = cards.length;
  for (let a = 0; a < n - 4; a++) {
    for (let b = a + 1; b < n - 3; b++) {
      for (let c = b + 1; c < n - 2; c++) {
        for (let d = c + 1; d < n - 1; d++) {
          for (let e = d + 1; e < n; e++) {
            const res = evaluateFiveCards([cards[a], cards[b], cards[c], cards[d], cards[e]]);
            if (!best || res.score > best.score) {
              best = res;
            }
          }
        }
      }
    }
  }
  return best;
}

export function evaluateBestAvailable(cards) {
  if (!Array.isArray(cards) || cards.length === 0) return null;
  if (cards.length >= 5) return evaluateHand(cards);

  const sorted = cards.slice().sort((a, b) => b.rank - a.rank);
  const countMap = new Map();
  for (const c of sorted) {
    countMap.set(c.rank, (countMap.get(c.rank) || 0) + 1);
  }
  const groups = Array.from(countMap.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return b[0] - a[0];
  });
  const counts = groups.map((g) => g[1]);
  const groupRanks = groups.map((g) => g[0]);

  let tier = 0;
  let detailRu = `Старшая карта: ${rankShortRu(groupRanks[0])}`;
  let activeCards = sorted.slice(0, 1);

  if (counts[0] === 4) {
    tier = 7;
    detailRu = `Каре ${rankGenPluralRu(groupRanks[0])}`;
    activeCards = sorted.filter((c) => c.rank === groupRanks[0]);
  } else if (counts[0] === 3) {
    tier = 3;
    detailRu = `Сет ${rankGenPluralRu(groupRanks[0])}`;
    activeCards = sorted.filter((c) => c.rank === groupRanks[0]);
  } else if (counts[0] === 2 && counts[1] === 2) {
    tier = 2;
    detailRu = `Две пары: ${rankNomPluralRu(groupRanks[0])} и ${rankNomPluralRu(groupRanks[1])}`;
    activeCards = sorted.filter((c) => c.rank === groupRanks[0] || c.rank === groupRanks[1]);
  } else if (counts[0] === 2) {
    tier = 1;
    detailRu = `Пара ${rankGenPluralRu(groupRanks[0])}`;
    activeCards = sorted.filter((c) => c.rank === groupRanks[0]);
  }

  return {
    tier,
    score: encodeScore(tier, groupRanks),
    nameRu: HAND_RANK_NAMES_RU[tier],
    detailRu,
    bestCards: sorted,
    activeCards,
    tiebreakers: groupRanks,
  };
}

export function compareEvaluations(a, b) {
  return a.score - b.score;
}
