export type Suit = 'H' | 'D' | 'C' | 'S'; // hearts, diamonds, clubs, spades
export type Rank = 'A' | 'T' | 'Q' | 'J'; // ace, ten, queen, jack

export interface Card {
  readonly id: string; // e.g. "AH" = ace of hearts, "TC" = ten of clubs
  readonly rank: Rank;
  readonly suit: Suit;
}

export const SUITS: readonly Suit[] = ['H', 'D', 'C', 'S'];
export const RANKS: readonly Rank[] = ['A', 'T', 'Q', 'J'];

/** Card points ("oka"): 4 x (11 + 10 + 3 + 2) = 104 */
export const CARD_POINTS: Readonly<Record<Rank, number>> = { A: 11, T: 10, Q: 3, J: 2 };
export const TOTAL_POINTS = 104;

/**
 * Trump hierarchy of the "as-trzy dychy" variant (Wielkopolska Liga Kopa), strongest first.
 * 14 trumps: all hearts, all diamonds, and the clubs/spades 10, Q, J.
 * Non-trumps: only the ace of clubs and the ace of spades.
 */
export const TRUMP_ORDER: readonly string[] = [
  'AH', 'TC', 'TS', 'TH', 'QC', 'QS', 'QH', 'QD', 'JC', 'JS', 'JH', 'JD', 'AD', 'TD',
];

/** Holder of the highest jack that the declarer does not hold becomes the wedding partner. */
export const JACK_ORDER: readonly string[] = ['JC', 'JS', 'JH', 'JD'];

const TRUMP_SET = new Set(TRUMP_ORDER);
const RANK_VALUE: Readonly<Record<Rank, number>> = { A: 4, T: 3, Q: 2, J: 1 };

export type LedSuit = 'TRUMP' | Suit;

export function cardFromId(id: string): Card {
  return { id, rank: id[0] as Rank, suit: id[1] as Suit };
}

export function fullDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push(cardFromId(rank + suit));
  return deck;
}

export function isTrump(card: Card): boolean {
  return TRUMP_SET.has(card.id);
}

/** All trumps belong to one effective suit, regardless of their printed suit. */
export function effectiveSuit(card: Card): LedSuit {
  return isTrump(card) ? 'TRUMP' : card.suit;
}

/** Trick strength given the led effective suit. Higher wins. Off-suit discards are 0. */
export function trickStrength(card: Card, led: LedSuit): number {
  if (isTrump(card)) return 100 + (TRUMP_ORDER.length - TRUMP_ORDER.indexOf(card.id));
  if (card.suit === led) return 50 + RANK_VALUE[card.rank];
  return 0;
}

export function cardPoints(card: Card): number {
  return CARD_POINTS[card.rank];
}

export function shuffle<T>(items: readonly T[], rng: () => number = Math.random): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
