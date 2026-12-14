import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateHand, compareEvaluations } from '../../shared/pokerEvaluator.js';

const c = (rank, suit) => ({ rank, suit });

test('evaluates all 10 poker hand ranks accurately', () => {
  const royal = evaluateHand([
    c(14, 'spades'), c(13, 'spades'), c(12, 'spades'), c(11, 'spades'), c(10, 'spades'),
    c(2, 'hearts'), c(3, 'clubs'),
  ]);
  assert.equal(royal.tier, 9);
  assert.equal(royal.nameRu, 'Роял-флеш');
  assert.equal(royal.detailRu, 'Роял-флеш');
  assert.equal(royal.activeCards.length, 5);

  const sf = evaluateHand([
    c(9, 'hearts'), c(8, 'hearts'), c(7, 'hearts'), c(6, 'hearts'), c(5, 'hearts'),
    c(14, 'clubs'), c(2, 'spades'),
  ]);
  assert.equal(sf.tier, 8);

  const quads = evaluateHand([
    c(11, 'spades'), c(11, 'hearts'), c(11, 'diamonds'), c(11, 'clubs'), c(14, 'spades'),
    c(4, 'hearts'), c(2, 'clubs'),
  ]);
  assert.equal(quads.tier, 7);

  const fh = evaluateHand([
    c(13, 'spades'), c(13, 'hearts'), c(13, 'diamonds'), c(9, 'clubs'), c(9, 'spades'),
    c(4, 'hearts'), c(2, 'clubs'),
  ]);
  assert.equal(fh.tier, 6);

  const flush = evaluateHand([
    c(14, 'diamonds'), c(11, 'diamonds'), c(8, 'diamonds'), c(5, 'diamonds'), c(2, 'diamonds'),
    c(13, 'clubs'), c(12, 'spades'),
  ]);
  assert.equal(flush.tier, 5);

  // Wheel straight A-2-3-4-5 must have high card 5, not 14
  const wheel = evaluateHand([
    c(14, 'spades'), c(2, 'hearts'), c(3, 'diamonds'), c(4, 'clubs'), c(5, 'spades'),
    c(13, 'hearts'), c(9, 'clubs'),
  ]);
  assert.equal(wheel.tier, 4);
  assert.equal(wheel.tiebreakers[0], 5);

  const sixHighStraight = evaluateHand([
    c(6, 'spades'), c(2, 'hearts'), c(3, 'diamonds'), c(4, 'clubs'), c(5, 'spades'),
    c(13, 'hearts'), c(9, 'clubs'),
  ]);
  assert.ok(compareEvaluations(sixHighStraight, wheel) > 0);

  const trips = evaluateHand([
    c(7, 'spades'), c(7, 'hearts'), c(7, 'diamonds'), c(14, 'clubs'), c(10, 'spades'),
    c(4, 'hearts'), c(2, 'clubs'),
  ]);
  assert.equal(trips.tier, 3);

  const twoPair = evaluateHand([
    c(12, 'spades'), c(12, 'hearts'), c(6, 'diamonds'), c(6, 'clubs'), c(14, 'spades'),
    c(4, 'hearts'), c(2, 'clubs'),
  ]);
  assert.equal(twoPair.tier, 2);

  const onePair = evaluateHand([
    c(10, 'spades'), c(10, 'hearts'), c(14, 'diamonds'), c(8, 'clubs'), c(3, 'spades'),
    c(4, 'hearts'), c(2, 'clubs'),
  ]);
  assert.equal(onePair.tier, 1);

  const highCard = evaluateHand([
    c(14, 'spades'), c(12, 'hearts'), c(9, 'diamonds'), c(6, 'clubs'), c(4, 'spades'),
    c(3, 'hearts'), c(2, 'clubs'),
  ]);
  assert.equal(highCard.tier, 0);

  assert.ok(royal.score > sf.score);
  assert.ok(sf.score > quads.score);
  assert.ok(quads.score > fh.score);
  assert.ok(fh.score > flush.score);
  assert.ok(flush.score > sixHighStraight.score);
  assert.ok(wheel.score > trips.score);
  assert.ok(trips.score > twoPair.score);
  assert.ok(twoPair.score > onePair.score);
  assert.ok(onePair.score > highCard.score);
});
