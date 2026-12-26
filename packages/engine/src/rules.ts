/**
 * Rule set: Wielkopolska Liga Kopa Sportowego, variant "as-trzy dychy".
 * Values marked ASSUMPTION are not stated in the league regulations and must be confirmed.
 */

export type GameKind = 'zwykla' | 'wesele' | 'cicha' | 'zolo' | 'zoloDu';
export type Category = 'z-wyjsciem' | 'bez-wyjscia' | 'bez-bitki';

export const RULES = {
  variant: 'as-trzy-dychy',
  players: 4,
  rounds: 5,
  dealsPerRound: 32,
  winThreshold: 53, // points needed to win a deal
  wyjscieThreshold: 26, // losing side with >= 26 points counts as "z wyjsciem"
  startChips: 1000,
  defaultStake: 10, // chips per small point (ASSUMPTION: league does not state chip values)
  penaltyOffender: -15, // small points, unsportsmanlike conduct
  penaltyOther: 5, // small points for each of the other three players
  bigPoints: [4, 3, 2, 1], // places in a round
  /**
   * ASSUMPTION: cicha cannot be played when the hand contains the ace of hearts and the ten of clubs.
   * The regulation gives this only as an example ("np.") with several patterns.
   */
  cichaForbiddenSets: [['AH', 'TC']] as const,
} as const;

/** Strength of declarations: a new declaration must be strictly stronger than the current one. */
export const DECLARE_STRENGTH: Readonly<Record<GameKind, number>> = {
  zwykla: 0,
  cicha: 1,
  wesele: 1,
  zolo: 2,
  zoloDu: 3,
};

/** Maximum doubling level per game. 0 none, 1 kontra, 2 rej, 3 bok. */
export const MAX_LEVEL: Readonly<Record<GameKind, number>> = {
  zwykla: 0, // ASSUMPTION: no doubling of the plain game; regulation table lists it but no rule
  wesele: 3,
  cicha: 2,
  zolo: 2,
  zoloDu: 1,
};

export const LEVEL_NAMES = ['bez kontry', 'kontra', 'rej', 'bok'] as const;

/** Multipliers from the league table, columns by doubling level. */
const TEAM_TABLE: Readonly<Record<Category, readonly number[]>> = {
  'z-wyjsciem': [1, 2, 4, 8],
  'bez-wyjscia': [2, 4, 8, 16],
  'bez-bitki': [3, 6, 12, 24],
};

const LONE_TABLE: Readonly<Record<'cicha' | 'zolo' | 'zoloDu', readonly number[]>> = {
  cicha: [12, 24, 48],
  zolo: [15, 30, 60],
  zoloDu: [30, 60],
};

/**
 * Value of one payment pair (loser -> winner, or lone player <-> opponent).
 * ASSUMPTION: league numbers are treated as points per pair. Pagat.com uses a different unit
 * for lone games (4x, 5x, 10x the basic stake), so this must be confirmed.
 */
export function tableValue(kind: GameKind, level: number, category: Category | null): number {
  if (kind === 'zwykla' || kind === 'wesele') {
    if (category === null) throw new Error('Team game requires a category');
    const v = TEAM_TABLE[category][level];
    if (v === undefined) throw new Error(`No table value for level ${level}`);
    return v;
  }
  const v = LONE_TABLE[kind][level];
  if (v === undefined) throw new Error(`No table value for ${kind} level ${level}`);
  return v;
}
