import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BotLevel,
  DealResult,
  DealState,
  Seat,
  bid,
  botBid,
  botPlay,
  createDeal,
  legalBids,
  legalCards,
  play,
} from '../src/index';

function rngFrom(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

/** Plays one deal where each seat is controlled by a bot of the given level. Asserts every bot move is legal. */
function botDeal(dealer: Seat, rng: () => number, levels: BotLevel[]): DealResult {
  let d: DealState = createDeal(dealer, rng);
  let guard = 0;
  while (d.phase !== 'finished') {
    if (++guard > 2000) throw new Error('deal did not finish');
    if (d.phase === 'redeal') {
      d = createDeal(dealer, rng);
      continue;
    }
    const seat = d.turn;
    if (d.phase === 'bidding') {
      const action = botBid(d, seat, levels[seat]);
      const legal = legalBids(d, seat).map((a) => JSON.stringify(a));
      assert.ok(legal.includes(JSON.stringify(action)), `illegal bid ${JSON.stringify(action)}`);
      d = bid(d, seat, action);
    } else {
      const id = botPlay(d, seat, levels[seat], rng);
      assert.ok(legalCards(d, seat).some((c) => c.id === id), `illegal card ${id}`);
      d = play(d, seat, id);
    }
  }
  return d.result!;
}

describe('bots: legality', () => {
  for (const level of ['easy', 'medium', 'hard'] as BotLevel[]) {
    test(`${level}: 300 deals, every move legal, points and deltas consistent`, () => {
      for (let seed = 1; seed <= 300; seed++) {
        const r = botDeal((seed % 4) as Seat, rngFrom(seed * 7 + 1), [level, level, level, level]);
        assert.equal(r.pointsA + r.pointsB, 104);
        assert.equal(r.deltas.reduce((a, b) => a + b, 0), 0);
      }
    });
  }
});

describe('bots: fairness (no peeking at other hands)', () => {
  test('hard bot choice does not change when other players hands are shuffled', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const rng = rngFrom(seed);
      let d: DealState = createDeal((seed % 4) as Seat, rng);
      // Play some random legal moves so the bot has public history.
      let guard = 0;
      while (d.phase !== 'playing' && d.phase !== 'finished' && guard++ < 50) {
        if (d.phase === 'redeal') d = createDeal((seed % 4) as Seat, rng);
        else {
          const s = d.turn;
          const opts = legalBids(d, s);
          d = bid(d, s, opts[Math.floor(rng() * opts.length)]);
        }
      }
      if (d.phase !== 'playing') continue;
      for (let k = 0; k < 6 && d.phase === 'playing'; k++) {
        const seat = d.turn;
        const choice = botPlay(d, seat, 'hard', () => 0.5);
        // Reshuffle other players' hands among themselves (same card counts, different cards).
        const swapped = structuredClone(d);
        const others = [0, 1, 2, 3].filter((s) => s !== seat) as Seat[];
        const hands = others.map((s) => d.hands[s]);
        others.forEach((s, i) => (swapped.hands[s] = hands[(i + 1) % hands.length]));
        assert.equal(botPlay(swapped, seat, 'hard', () => 0.5), choice, `seed ${seed} step ${k}`);
        d = play(d, seat, legalCards(d, seat)[Math.floor(rng() * legalCards(d, seat).length)].id);
      }
    }
  });
});

describe('bots: rationality (stronger level scores more points)', () => {
  /**
   * Edge of level a over level b, averaged over both seatings so the seat position cancels out.
   * Positive means a scores more small points than b across the same deals.
   */
  function edge(a: BotLevel, b: BotLevel, deals: number): number {
    let sum = 0;
    for (let seed = 1; seed <= deals; seed++) {
      const r1 = botDeal((seed % 4) as Seat, rngFrom(seed * 13 + 5), [a, b, a, b]);
      const r2 = botDeal((seed % 4) as Seat, rngFrom(seed * 13 + 5), [b, a, b, a]);
      sum += r1.deltas[0] + r1.deltas[2] + r2.deltas[1] + r2.deltas[3];
    }
    return sum / (2 * deals);
  }

  test('hard beats easy', () => {
    const e = edge('hard', 'easy', 800);
    assert.ok(e > 0, `hard edge over easy: ${e.toFixed(2)}`);
  });

  test('medium beats easy', () => {
    const e = edge('medium', 'easy', 800);
    assert.ok(e > 0, `medium edge over easy: ${e.toFixed(2)}`);
  });

  test('hard beats medium', () => {
    const e = edge('hard', 'medium', 800);
    assert.ok(e > 0, `hard edge over medium: ${e.toFixed(2)}`);
  });
});
