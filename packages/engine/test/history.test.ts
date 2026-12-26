import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyBid, applyPlay, botBid, botPlay, createMatch, startDeal } from '../src/index';

/** Seeded generator so the test is repeatable. */
function seeded(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return x / 2147483647;
  };
}

test('a finished deal keeps its four tricks and a reasoned result', () => {
  for (const seed of [3, 11, 29]) {
    const rng = seeded(seed);
    let m = startDeal(createMatch(10, 0), rng);
    let guard = 0;
    while (m.deal && m.deal.phase !== 'finished' && guard++ < 2000) {
      const d = m.deal;
      const seat = d.turn;
      m = d.phase === 'bidding'
        ? applyBid(m, seat, botBid(d, seat, 'medium'), rng)
        : applyPlay(m, seat, botPlay(d, seat, 'medium', rng));
    }
    const last = m.lastDeal;
    assert.ok(last, 'lastDeal is set after the deal');
    assert.equal(last.tricks.length, 4);
    const total = last.tricks.reduce((sum, t) => sum + t.points, 0);
    assert.equal(total, 104, 'all card points are counted in tricks');
    for (const t of last.tricks) {
      assert.equal(t.plays.length, 4);
      assert.equal(new Set(t.plays.map((p) => p.seat)).size, 4);
      assert.ok(t.plays.some((p) => p.seat === t.winner), 'winner played in the trick');
    }
    assert.ok(last.result.explain.length >= 2, 'result explains itself');
    assert.equal(m.deal, null);
  }
});
