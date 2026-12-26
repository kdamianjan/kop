/**
 * Computer players (bots) for Kop.
 *
 * Rules of play for bots:
 * - A bot only chooses among actions the rules allow (legalBids / legalCards).
 * - A bot never reads other players' hands. It uses its own hand, the list of played cards,
 *   the current trick, and teams only when they are public (revealed on the table).
 * - Difficulty changes thresholds and style, not the rules.
 */
import {
  Card,
  LedSuit,
  cardPoints,
  effectiveSuit,
  fullDeck,
  isTrump,
  trickStrength,
} from './cards';
import { BidAction, DealState, Seat, legalBids, legalCards } from './deal';

export type BotLevel = 'easy' | 'medium' | 'hard';

export const BOT_LEVELS: readonly BotLevel[] = ['easy', 'medium', 'hard'];

export const BOT_NAMES: Readonly<Record<BotLevel, string>> = {
  easy: 'Bot łatwy',
  medium: 'Bot średni',
  hard: 'Bot trudny',
};

/** How much one card helps in a solo game. Top trumps are near-certain tricks. */
const WEIGHT: Readonly<Record<string, number>> = {
  AH: 1.0, TC: 0.9, TS: 0.9, TH: 0.9, QC: 0.8, QS: 0.8, QH: 0.6, QD: 0.5,
  JC: 0.5, JS: 0.5, JH: 0.4, JD: 0.35, AD: 0.45, TD: 0.4, AC: 0.6, AS: 0.6,
};

const THRESHOLDS: Readonly<Record<BotLevel, { zolo: number; zoloDu: number; doubleOpp: number; doubleOwn: number }>> = {
  easy: { zolo: 3.6, zoloDu: 4.2, doubleOpp: 99, doubleOwn: 99 },
  medium: { zolo: 3.2, zoloDu: 3.8, doubleOpp: 2.9, doubleOwn: 3.2 },
  hard: { zolo: 3.2, zoloDu: 3.8, doubleOpp: 2.9, doubleOwn: 3.4 },
};

export function handStrength(cards: readonly Card[]): number {
  return cards.reduce((sum, c) => sum + (WEIGHT[c.id] ?? 0), 0);
}

/** Teams as the table knows them. Null while the sides are still hidden. */
export function revealedTeams(state: DealState): Seat[] | null {
  const c = state.contract;
  if (!c) return null;
  const played = (id: string) => state.playedIds.includes(id);
  if (c.kind === 'zwykla') return played('QC') || played('QS') ? c.sideA : null;
  if (c.kind === 'wesele') return c.partnerCardId && played(c.partnerCardId) ? c.sideA : null;
  if (c.kind === 'zolo' || c.kind === 'zoloDu') return c.sideA;
  // cicha is silent until the first card is played
  return state.playedIds.length > 0 ? c.sideA : null;
}

function sameAction(a: BidAction, b: BidAction): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'declare' && b.type === 'declare') return a.kind === b.kind;
  return true;
}

function pickBid(legal: BidAction[], want: BidAction): BidAction {
  return legal.find((a) => sameAction(a, want)) ?? { type: 'pass' };
}

/** Bidding. Hands hold four cards each, so the decision is about a few strong cards. */
export function botBid(state: DealState, seat: Seat, level: BotLevel): BidAction {
  const legal = legalBids(state, seat);
  if (legal.length === 0) throw new Error('No legal bid');
  const hand = state.hands[seat];
  const strength = handStrength(hand);
  const holdsBothQueens = hand.some((c) => c.id === 'QC') && hand.some((c) => c.id === 'QS');
  const t = THRESHOLDS[level];

  // Solo games when the hand is strong enough.
  if (strength >= t.zoloDu) return pickBid(legal, { type: 'declare', kind: 'zoloDu' });
  if (strength >= t.zolo) return pickBid(legal, { type: 'declare', kind: 'zolo' });
  // Two black queens: a wedding brings a partner, so declare it rather than play alone weakly.
  if (holdsBothQueens) return pickBid(legal, { type: 'declare', kind: 'wesele' });

  // Doubling an opponent's game when our own cards are strong.
  const c = state.contract;
  if (c && c.declarer !== null) {
    const ownSide = c.sideA.includes(seat);
    const want = ownSide ? t.doubleOwn : t.doubleOpp;
    if (strength >= want) return pickBid(legal, { type: 'double' });
  }

  // Easy bot makes occasional mistakes: it is still legal, just unwise.
  return pickBid(legal, { type: 'pass' });
}

/** Cards of the deal the bot can know about: everything except its own hand and played cards. */
function unseenCards(state: DealState, seat: Seat): Card[] {
  const known = new Set([...state.playedIds, ...state.hands[seat].map((c) => c.id)]);
  return fullDeck().filter((c) => !known.has(c.id));
}

function isMaster(card: Card, unseen: readonly Card[]): boolean {
  const led: LedSuit = effectiveSuit(card);
  const strength = trickStrength(card, led);
  return !unseen.some((u) => effectiveSuit(u) === led && trickStrength(u, led) > strength);
}

function leader(state: DealState): { seat: Seat; card: Card; strength: number; led: LedSuit } | null {
  if (state.trick.length === 0) return null;
  const led = effectiveSuit(state.trick[0].card);
  let best = state.trick[0];
  let bestStrength = trickStrength(best.card, led);
  for (const p of state.trick) {
    const st = trickStrength(p.card, led);
    if (st > bestStrength) {
      best = p;
      bestStrength = st;
    }
  }
  return { seat: best.seat, card: best.card, strength: bestStrength, led };
}

const pointsOf = (cards: readonly Card[]) => cards.reduce((s, c) => s + cardPoints(c), 0);
const byPoints = (a: Card, b: Card) => cardPoints(a) - cardPoints(b) || a.id.localeCompare(b.id);
const byStrength = (led: LedSuit) => (a: Card, b: Card) => trickStrength(a, led) - trickStrength(b, led);

function lowestPoints(cards: Card[]): Card {
  return [...cards].sort(byPoints)[0];
}
function highestPoints(cards: Card[]): Card {
  return [...cards].sort((a, b) => byPoints(b, a))[0];
}

/** Playing. Easy plays randomly among legal cards; medium and hard follow simple, sound principles. */
export function botPlay(state: DealState, seat: Seat, level: BotLevel, rng: () => number = Math.random): string {
  const legal = legalCards(state, seat);
  if (legal.length === 0) throw new Error('No legal card');
  if (legal.length === 1) return legal[0].id;
  if (level === 'easy') return legal[Math.floor(rng() * legal.length)].id;

  const teams = revealedTeams(state);
  const isAlly = (other: Seat) => (teams === null ? other === seat : teams.includes(seat) === teams.includes(other));
  const current = leader(state);
  const trickPoints = pointsOf(state.trick.map((p) => p.card));

  // Leading
  if (!current) {
    if (level === 'hard') {
      const unseen = unseenCards(state, seat);
      const masters = legal.filter((c) => isMaster(c, unseen));
      if (masters.length) return highestPoints(masters).id; // cash the points while they are safe
    }
    // Medium: lead a non-trump ace if we have one, else the strongest card.
    const nonTrump = legal.filter((c) => !isTrump(c));
    if (level === 'medium' && nonTrump.length) return highestPoints(nonTrump).id;
    // Hard without a master: keep top trumps, lead the weakest card.
    if (level === 'hard') return [...legal].sort(byStrength(effectiveSuit(legal[0])))[0].id;
    return [...legal].sort((a, b) => trickStrength(b, effectiveSuit(b)) - trickStrength(a, effectiveSuit(a)))[0].id;
  }

  const led = current.led;
  const winning = legal.filter((c) => trickStrength(c, led) > current.strength);

  // Partner is winning: feed points to them, or throw away the cheapest card.
  if (isAlly(current.seat)) {
    return highestPoints(legal).id;
  }

  // Opponent is winning: take the trick if it is worth the card, otherwise discard cheaply.
  const threshold = level === 'hard' ? 8 : 10;
  if (winning.length > 0 && trickPoints >= threshold) {
    return [...winning].sort(byStrength(led))[0].id; // cheapest winning card
  }
  return lowestPoints(legal).id;
}
