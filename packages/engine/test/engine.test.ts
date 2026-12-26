import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBid,
  applyPenalty,
  applyPlay,
  applyResult,
  bid,
  createDeal,
  createDealWithHands,
  createMatch,
  DealState,
  DealResult,
  fullDeck,
  isTrump,
  legalBids,
  legalCards,
  leagueKing,
  MatchState,
  rankRound,
  scoreDeal,
  Seat,
  startDeal,
  RuleError,
  TOTAL_POINTS,
  play,
} from '../src/index';

/** Deterministic pseudo-random generator for reproducible simulations. */
function rngFrom(seed: number): () => number {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

describe('cards', () => {
  test('deck has 16 cards worth 104 points', () => {
    const deck = fullDeck();
    assert.equal(deck.length, 16);
    assert.equal(new Set(deck.map((c) => c.id)).size, 16);
    const points = deck.reduce((sum, c) => sum + ({ A: 11, T: 10, Q: 3, J: 2 } as const)[c.rank], 0);
    assert.equal(points, TOTAL_POINTS);
  });

  test('as-trzy-dychy has 14 trumps; only the aces of clubs and spades are non-trumps', () => {
    const deck = fullDeck();
    const nonTrumps = deck.filter((c) => !isTrump(c)).map((c) => c.id).sort();
    assert.deepEqual(nonTrumps, ['AC', 'AS']);
    assert.equal(deck.filter(isTrump).length, 14);
  });
});

// Hands used for several tests. Dealer 0 => first bidder seat 1.
const PLAIN_HANDS = [
  ['AH', 'QC', 'JC', 'AC'],
  ['TC', 'QS', 'JS', 'AS'],
  ['TS', 'QH', 'JH', 'TH'],
  ['AD', 'QD', 'JD', 'TD'],
];

describe('bidding', () => {
  test('four passes without declaration give a plain game with queens as partners', () => {
    let d = createDealWithHands(0, PLAIN_HANDS);
    for (const seat of [1, 2, 3, 0] as Seat[]) d = bid(d, seat, { type: 'pass' });
    assert.equal(d.phase, 'playing');
    assert.equal(d.contract?.kind, 'zwykla');
    assert.deepEqual(d.contract?.sideA, [0, 1]); // QC holder and QS holder
    assert.equal(d.turn, 1); // first lead to dealer's left
  });

  test('wedding: partner is the holder of the highest jack the declarer does not hold', () => {
    const hands = [
      ['QC', 'QS', 'AH', 'AC'],
      ['JC', 'TC', 'TS', 'AS'],
      ['JS', 'JH', 'TH', 'QH'],
      ['AD', 'TD', 'QD', 'JD'],
    ];
    let d = createDealWithHands(3, hands); // first bidder seat 0
    d = bid(d, 0, { type: 'declare', kind: 'wesele' });
    assert.equal(d.contract?.kind, 'wesele');
    assert.deepEqual(d.contract?.sideA, [0, 1]);
    assert.equal(d.contract?.partnerCardId, 'JC');
  });

  test('a second wedding or a weaker declaration is rejected; zolo du outranks zolo', () => {
    const hands = [
      ['QC', 'QS', 'AH', 'AC'],
      ['JC', 'TC', 'TS', 'AS'],
      ['JS', 'JH', 'TH', 'QH'],
      ['AD', 'TD', 'QD', 'JD'],
    ];
    let d = createDealWithHands(3, hands);
    d = bid(d, 0, { type: 'declare', kind: 'wesele' });
    d = bid(d, 1, { type: 'declare', kind: 'zolo' });
    assert.throws(() => bid(d, 2, { type: 'declare', kind: 'zolo' }), RuleError);
    d = bid(d, 2, { type: 'declare', kind: 'zoloDu' });
    assert.equal(d.contract?.kind, 'zoloDu');
    assert.equal(d.contract?.declarer, 2);
  });

  test('wedding cannot be declared without both black queens', () => {
    let d = createDealWithHands(0, PLAIN_HANDS);
    assert.throws(() => bid(d, 1, { type: 'declare', kind: 'wesele' }), RuleError);
  });

  test('declarer cannot double own zolo; same side cannot double twice in a row', () => {
    const hands = [
      ['QC', 'QS', 'AH', 'AC'],
      ['JC', 'TC', 'TS', 'AS'],
      ['JS', 'JH', 'TH', 'QH'],
      ['AD', 'TD', 'QD', 'JD'],
    ];
    let d = createDealWithHands(3, hands);
    d = bid(d, 0, { type: 'pass' });
    d = bid(d, 1, { type: 'declare', kind: 'zolo' }); // seat 1 plays alone
    assert.throws(() => bid(d, 1, { type: 'double' }), RuleError); // own zolo
    d = bid(d, 2, { type: 'double' }); // kontra by opponent
    assert.equal(d.contract?.level, 1);
    assert.throws(() => bid(d, 3, { type: 'double' }), RuleError); // same side as last doubler
  });

  test('zolo du can be doubled only once', () => {
    const hands = [
      ['QC', 'AH', 'TC', 'AC'],
      ['QS', 'JC', 'TS', 'AS'],
      ['JS', 'JH', 'TH', 'QH'],
      ['AD', 'TD', 'QD', 'JD'],
    ];
    let d = createDealWithHands(3, hands);
    d = bid(d, 0, { type: 'pass' });
    d = bid(d, 1, { type: 'pass' });
    d = bid(d, 2, { type: 'declare', kind: 'zoloDu' });
    d = bid(d, 3, { type: 'double' });
    assert.equal(d.contract?.level, 1);
    // Max level for zolo du is kontra: a further double by the other side is refused.
    assert.throws(() => bid(d, 0, { type: 'double' }), RuleError);
    assert.equal(legalBids(d, 0).some((a) => a.type === 'double'), false);
  });

  test('cicha: holder of both black queens who did not bid plays alone (silent)', () => {
    const hands = [
      ['QC', 'QS', 'TH', 'AC'],
      ['AH', 'JC', 'TS', 'AS'],
      ['TC', 'JS', 'JH', 'QH'],
      ['AD', 'TD', 'QD', 'JD'],
    ];
    let d = createDealWithHands(3, hands);
    for (const seat of [0, 1, 2, 3] as Seat[]) d = bid(d, seat, { type: 'pass' });
    assert.equal(d.phase, 'playing');
    assert.equal(d.contract?.kind, 'cicha');
    assert.equal(d.contract?.hidden, true);
    assert.deepEqual(d.contract?.sideA, [0]);
  });

  test('cicha with a forbidden pattern triggers a redeal', () => {
    const hands = [
      ['QC', 'QS', 'AH', 'TC'], // ace of hearts + ten of clubs is forbidden
      ['JC', 'TS', 'AS', 'TH'],
      ['JS', 'JH', 'QH', 'QD'],
      ['AD', 'TD', 'JD', 'AC'],
    ];
    let d = createDealWithHands(3, hands);
    for (const seat of [0, 1, 2, 3] as Seat[]) d = bid(d, seat, { type: 'pass' });
    assert.equal(d.phase, 'redeal');
  });

  test('applyBid redeals automatically on forbidden cicha', () => {
    const hands = [
      ['QC', 'QS', 'AH', 'TC'],
      ['JC', 'TS', 'AS', 'TH'],
      ['JS', 'JH', 'QH', 'QD'],
      ['AD', 'TD', 'JD', 'AC'],
    ];
    let m = { ...createMatch(10, 3), deal: createDealWithHands(3, hands) } as MatchState;
    for (const seat of [0, 1, 2, 3] as Seat[]) m = applyBid(m, seat, { type: 'pass' }, rngFrom(7));
    assert.equal(m.deal?.phase, 'bidding');
    assert.equal(m.dealer, 3);
  });
});

describe('playing', () => {
  test('a non-trump lead is only followed by the same effective suit; trumps do not count as spades', () => {
    // Dealer 0, plain game. Seat 1 leads the ace of spades.
    let d = createDealWithHands(0, PLAIN_HANDS);
    for (const seat of [1, 2, 3, 0] as Seat[]) d = bid(d, seat, { type: 'pass' });
    d = play(d, 1, 'AS');
    // Seat 2 holds only trumps (TS is a trump, so it does not follow spades).
    assert.deepEqual(legalCards(d, 2).map((c) => c.id).sort(), ['JH', 'QH', 'TH', 'TS'].sort());
  });

  test('must overtrump when able, otherwise any trump', () => {
    const hands = [
      ['AC', 'QS', 'JS', 'JD'], // seat 0
      ['AS', 'TC', 'JC', 'QC'], // seat 1
      ['TS', 'QH', 'TH', 'AH'], // seat 2
      ['AD', 'QD', 'TD', 'JH'], // seat 3
    ];
    let d = createDealWithHands(3, hands);
    for (const seat of [0, 1, 2, 3] as Seat[]) d = bid(d, seat, { type: 'pass' });
    // Dealer 3, leader seat 0 leads the ace of clubs (non-trump, suit C).
    d = play(d, 0, 'AC');
    // Seat 1 holds no clubs that are non-trumps (TC, JC, QC are trumps), so it must trump.
    assert.deepEqual(legalCards(d, 1).map((c) => c.id).sort(), ['JC', 'QC', 'TC'].sort());
    d = play(d, 1, 'TC'); // trump strength 113
    // Seat 2 must overtrump: only AH (114) beats TC. TS, TH, QH are weaker.
    assert.deepEqual(legalCards(d, 2).map((c) => c.id), ['AH']);
  });

  test('no card of the led suit and trumps in hand: must trump', () => {
    const hands = [
      ['AC', 'QS', 'JS', 'TH'],
      ['AS', 'TC', 'JC', 'QC'],
      ['AD', 'QD', 'TD', 'JD'],
      ['TS', 'QH', 'JH', 'AH'],
    ];
    let d = createDealWithHands(3, hands);
    for (const seat of [0, 1, 2, 3] as Seat[]) d = bid(d, seat, { type: 'pass' });
    d = play(d, 0, 'AC'); // non-trump, suit C
    assert.deepEqual(legalCards(d, 1).map((c) => c.id).sort(), ['JC', 'QC', 'TC'].sort());
  });

  test('illegal card is rejected', () => {
    let d = createDealWithHands(0, PLAIN_HANDS);
    for (const seat of [1, 2, 3, 0] as Seat[]) d = bid(d, seat, { type: 'pass' });
    assert.throws(() => play(d, 1, 'AC'), RuleError); // not in hand
    assert.throws(() => play(d, 2, 'TS'), RuleError); // not your turn
  });
});

describe('scoring', () => {
  function finished(over: Partial<DealState>): DealState {
    return {
      dealer: 0,
      hands: [[], [], [], []],
      phase: 'finished',
      turn: 0,
      passesInRow: 0,
      contract: null,
      trick: [],
      tricksWon: [0, 0, 0, 0],
      pointsWon: [0, 0, 0, 0],
      completedTricks: 4,
      tricks: [],
      playedIds: [],
      result: null,
      ...over,
    };
  }

  test('boki (52:52) without doubles: declaring side loses', () => {
    const d = finished({
      contract: { kind: 'zwykla', declarer: null, sideA: [0, 1], partnerCardId: null, level: 0, lastDoubler: null, hidden: false },
      pointsWon: [26, 26, 26, 26],
      tricksWon: [1, 1, 1, 1],
    });
    const r = scoreDeal(d);
    assert.equal(r.boki, true);
    assert.equal(r.winner, 'B');
    assert.equal(r.category, 'z-wyjsciem'); // losers took 52 points, >= 26
    assert.deepEqual(r.deltas, [-2, -2, 2, 2]);
  });

  test('bez bitki: plain game where losers took no trick is tripled', () => {
    const d = finished({
      contract: { kind: 'zwykla', declarer: null, sideA: [0, 1], partnerCardId: null, level: 0, lastDoubler: null, hidden: false },
      pointsWon: [60, 44, 0, 0],
      tricksWon: [2, 2, 0, 0],
    });
    const r = scoreDeal(d);
    assert.equal(r.winner, 'A');
    assert.equal(r.category, 'bez-bitki');
    assert.equal(r.value, 3);
    assert.deepEqual(r.deltas, [6, 6, -6, -6]);
  });

  test('cicha won with 60 points pays 12 from each opponent', () => {
    const d = finished({
      contract: { kind: 'cicha', declarer: 0, sideA: [0], partnerCardId: null, level: 0, lastDoubler: null, hidden: true },
      pointsWon: [60, 0, 44, 0],
      tricksWon: [2, 0, 2, 0],
    });
    const r = scoreDeal(d);
    assert.equal(r.winner, 'A');
    assert.deepEqual(r.deltas, [36, -12, -12, -12]);
  });

  test('zolo du lost with three tricks even if points are high', () => {
    const d = finished({
      contract: { kind: 'zoloDu', declarer: 0, sideA: [0], partnerCardId: null, level: 0, lastDoubler: null, hidden: false },
      pointsWon: [70, 0, 34, 0],
      tricksWon: [3, 0, 1, 0],
    });
    const r = scoreDeal(d);
    assert.equal(r.winner, 'B');
    assert.deepEqual(r.deltas, [-90, 30, 30, 30]);
  });

  test('small points of every deal sum to zero', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const r = simulateDeal(createDeal(0, rngFrom(seed)), rngFrom(seed * 31));
      assert.equal(r.deltas.reduce((a, b) => a + b, 0), 0);
    }
  });
});

describe('rounds and league', () => {
  test('big points go 4-3-2-1 by small points; ties broken by deals won', () => {
    assert.deepEqual(rankRound([5, 5, 1, -3], [1, 2, 0, 0]), [3, 4, 2, 1]);
    assert.deepEqual(rankRound([0, 0, 0, 0], [0, 0, 0, 0]), [4, 3, 2, 1]);
  });

  test('penalty: offender -15, others +5 each; chips stay constant', () => {
    const m = applyPenalty(createMatch(10, 0), 2);
    assert.deepEqual(m.totalSmall, [5, 5, -15, 5]);
    assert.equal(m.chips.reduce((a, b) => a + b, 0), 4000);
  });

  test('full league: 5 rounds of 32 deals finish with zero-sum chips', () => {
    const rng = rngFrom(2026);
    let m = createMatch(10, 0);
    let deals = 0;
    while (m.status !== 'finished') {
      m = startDeal(m, rng);
      m = playOutDeal(m, rng);
      deals++;
      assert.ok(deals <= 5 * 32, 'match must end after 160 deals');
    }
    assert.equal(deals, 160);
    assert.equal(m.totalBig.reduce((a, b) => a + b, 0), 5 * (4 + 3 + 2 + 1));
    assert.equal(m.chips.reduce((a, b) => a + b, 0), 4000);
    assert.ok([0, 1, 2, 3].includes(leagueKing(m)));
  });
});

describe('random deals are always consistent', () => {
  test('300 random deals: legal moves only, points sum to 104, deltas zero-sum', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = rngFrom(seed);
      const dealer = (seed % 4) as Seat;
      let m = startDeal({ ...createMatch(10, dealer) }, rng);
      m = playOutDeal(m, rng);
      const r = m.lastResult as DealResult;
      assert.ok(r, `seed ${seed} produced a result`);
      assert.equal(r.pointsA + r.pointsB, TOTAL_POINTS);
      assert.equal(r.deltas.reduce((a, b) => a + b, 0), 0);
    }
  });
});

// ---------- helpers ----------

/** Plays bidding and cards with random legal moves until the deal is settled. */
function playOutDeal(match: MatchState, rng: () => number): MatchState {
  let m = match;
  let guard = 0;
  while (m.deal && m.deal.phase !== 'finished') {
    if (++guard > 5000) throw new Error('Deal did not finish');
    const d = m.deal;
    if (d.phase === 'bidding') {
      const seat = d.turn;
      const options = legalBids(d, seat);
      assert.ok(options.length > 0, 'bidder must have a legal action');
      const action = options[Math.floor(rng() * options.length)];
      m = applyBid(m, seat, action, rng);
    } else if (d.phase === 'playing') {
      const seat = d.turn;
      const options = legalCards(d, seat);
      assert.ok(options.length > 0, 'player must have a legal card');
      for (const c of options) assert.ok(d.hands[seat].some((h) => h.id === c.id));
      const card = options[Math.floor(rng() * options.length)];
      m = applyPlay(m, seat, card.id);
    } else {
      throw new Error(`Unexpected phase ${d.phase}`);
    }
  }
  return m;
}

/** Plays a single deal and returns its result. */
function simulateDeal(deal: DealState, rng: () => number): DealResult {
  const m = { ...createMatch(10, 0), deal } as MatchState;
  const out = playOutDeal(m, rng);
  return out.lastResult ?? scoreDeal(out.deal as DealState);
}
