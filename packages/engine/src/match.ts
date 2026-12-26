import { RULES } from './rules';
import {
  DealResult,
  DealState,
  Seat,
  BidAction,
  CompletedTrick,
  bid,
  createDeal,
  next,
  play,
} from './deal';

export interface LastDeal {
  round: number;
  dealIndex: number;
  dealer: Seat;
  contract: NonNullable<DealState['contract']>;
  tricks: CompletedTrick[];
  result: DealResult;
}

export interface MatchState {
  stake: number; // chips per small point
  round: number; // 0-based, 0..RULES.rounds-1
  dealIndex: number; // 0-based within round
  dealer: Seat;
  deal: DealState | null;
  roundSmall: number[]; // small points in the current round
  roundDealsWon: number[]; // deals won by each seat in the current round (tie-breaker)
  totalSmall: number[];
  totalBig: number[]; // big points (4-3-2-1) summed over rounds
  chips: number[];
  lastResult: DealResult | null;
  /** The most recently finished deal, with its tricks, kept for the summary and history. */
  lastDeal: LastDeal | null;
  status: 'playing' | 'finished';
}

const zeros = (): number[] => [0, 0, 0, 0];

export function createMatch(stake: number = RULES.defaultStake, dealer: Seat = 0): MatchState {
  return {
    stake,
    round: 0,
    dealIndex: 0,
    dealer,
    deal: null,
    roundSmall: zeros(),
    roundDealsWon: zeros(),
    totalSmall: zeros(),
    totalBig: zeros(),
    chips: [RULES.startChips, RULES.startChips, RULES.startChips, RULES.startChips],
    lastResult: null,
    lastDeal: null,
    status: 'playing',
  };
}

export function startDeal(m: MatchState, rng: () => number = Math.random): MatchState {
  if (m.status !== 'playing') throw new Error('Match finished');
  if (m.deal && m.deal.phase !== 'finished') throw new Error('Deal already running');
  return { ...m, deal: createDeal(m.dealer, rng) };
}

export function applyBid(m: MatchState, seat: Seat, action: BidAction, rng: () => number = Math.random): MatchState {
  if (!m.deal) throw new Error('No deal running');
  const deal = bid(m.deal, seat, action);
  if (deal.phase === 'redeal') {
    // Hand with a forbidden cicha pattern: redeal with the same dealer.
    return { ...m, deal: createDeal(m.dealer, rng) };
  }
  return settleIfFinished({ ...m, deal });
}

export function applyPlay(m: MatchState, seat: Seat, cardId: string): MatchState {
  if (!m.deal) throw new Error('No deal running');
  const deal = play(m.deal, seat, cardId);
  return settleIfFinished({ ...m, deal });
}

/** Records the small points of the finished deal and advances dealer, deal and round counters. */
function settleIfFinished(m: MatchState): MatchState {
  const result = m.deal?.result;
  if (!m.deal || m.deal.phase !== 'finished' || !result) return m;
  return applyResult(m, result);
}

export function applyResult(m: MatchState, result: DealResult): MatchState {
  const roundSmall = m.roundSmall.map((v, i) => v + result.deltas[i]);
  const totalSmall = m.totalSmall.map((v, i) => v + result.deltas[i]);
  const chips = m.chips.map((v, i) => v + result.deltas[i] * m.stake);
  const winners = result.winner === 'A' ? result.sideA : result.sideB;
  const roundDealsWon = m.roundDealsWon.map((v, i) => v + (winners.includes(i as Seat) ? 1 : 0));

  return advance({
    ...m,
    roundSmall,
    totalSmall,
    chips,
    roundDealsWon,
    lastResult: result,
    lastDeal: m.deal?.contract
      ? { round: m.round, dealIndex: m.dealIndex, dealer: m.dealer, contract: m.deal.contract, tricks: m.deal.tricks, result }
      : m.lastDeal,
    deal: null,
  });
}

/** Applies penalty points to a seat (unsportsmanlike conduct or breaking the rules). */
export function applyPenalty(m: MatchState, offender: Seat): MatchState {
  const deltas = [0, 0, 0, 0].map((_, i) => (i === offender ? RULES.penaltyOffender : RULES.penaltyOther));
  return {
    ...m,
    roundSmall: m.roundSmall.map((v, i) => v + deltas[i]),
    totalSmall: m.totalSmall.map((v, i) => v + deltas[i]),
    chips: m.chips.map((v, i) => v + deltas[i] * m.stake),
  };
}

function advance(m: MatchState): MatchState {
  let dealIndex = m.dealIndex + 1;
  let dealer = next(m.dealer);
  let round = m.round;
  let roundSmall = m.roundSmall;
  let roundDealsWon = m.roundDealsWon;
  let totalBig = m.totalBig;
  let status: MatchState['status'] = m.status;

  if (dealIndex >= RULES.dealsPerRound) {
    const big = rankRound(roundSmall, roundDealsWon);
    totalBig = totalBig.map((v, i) => v + big[i]);
    round++;
    dealIndex = 0;
    roundSmall = zeros();
    roundDealsWon = zeros();
    if (round >= RULES.rounds) status = 'finished';
  }
  return { ...m, dealIndex, dealer, round, roundSmall, roundDealsWon, totalBig, status };
}

/**
 * Big points for a round: 4, 3, 2, 1 by small points.
 * Ties on small points are broken by deals won in the round, then by seat order.
 */
export function rankRound(small: readonly number[], dealsWon: readonly number[]): number[] {
  const order = [0, 1, 2, 3].sort(
    (a, b) => small[b] - small[a] || dealsWon[b] - dealsWon[a] || a - b,
  );
  const big = zeros();
  order.forEach((seat, place) => (big[seat] = RULES.bigPoints[place]));
  return big;
}

/** King of the league: most big points, then most small points. */
export function leagueKing(m: MatchState): Seat {
  return ([0, 1, 2, 3] as Seat[]).sort(
    (a, b) => m.totalBig[b] - m.totalBig[a] || m.totalSmall[b] - m.totalSmall[a] || a - b,
  )[0];
}
