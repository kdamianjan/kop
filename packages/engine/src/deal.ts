import {
  Card,
  JACK_ORDER,
  LedSuit,
  cardFromId,
  cardPoints,
  effectiveSuit,
  fullDeck,
  isTrump,
  shuffle,
  trickStrength,
} from './cards';
import {
  Category,
  DECLARE_STRENGTH,
  GameKind,
  MAX_LEVEL,
  RULES,
  tableValue,
} from './rules';

export type Seat = 0 | 1 | 2 | 3;
export type Side = 'A' | 'B';
export type Phase = 'bidding' | 'playing' | 'finished' | 'redeal';

export type BidAction =
  | { type: 'pass' }
  | { type: 'declare'; kind: 'wesele' | 'zolo' | 'zoloDu' }
  | { type: 'double' };

export interface Contract {
  kind: GameKind;
  declarer: Seat | null;
  /** Seats of the declaring side. Side B is everyone else. */
  sideA: Seat[];
  /** Wedding partner (declarer's side) and the jack that reveals them. */
  partnerCardId: string | null;
  level: number;
  lastDoubler: Seat | null;
  /** Cicha is silent: other players do not see the game type until the first card is played. */
  hidden: boolean;
}

export interface Play {
  seat: Seat;
  card: Card;
}

/** A finished trick. Public information: every player may review it later. */
export interface CompletedTrick {
  plays: Play[];
  winner: Seat;
  points: number;
}

export interface DealResult {
  kind: GameKind;
  level: number;
  category: Category | null;
  winner: Side;
  sideA: Seat[];
  sideB: Seat[];
  pointsA: number;
  pointsB: number;
  tricksA: number;
  boki: boolean;
  value: number;
  /** Small points per seat. Zero-sum for a deal. */
  deltas: number[];
  /** Human-readable reasons for the result, in Polish, from the engine (the source of truth). */
  explain: string[];
}

export interface DealState {
  dealer: Seat;
  hands: Card[][];
  phase: Phase;
  turn: Seat;
  passesInRow: number;
  contract: Contract | null;
  trick: Play[];
  tricksWon: number[];
  pointsWon: number[];
  completedTricks: number;
  /** Every finished trick of this deal, in play order. */
  tricks: CompletedTrick[];
  /** Ids of all cards played so far in this deal (public information). */
  playedIds: string[];
  result: DealResult | null;
}

export class RuleError extends Error {}

export function next(seat: Seat): Seat {
  return ((seat + 1) % 4) as Seat;
}

export function sideOf(contract: Contract, seat: Seat): Side {
  return contract.sideA.includes(seat) ? 'A' : 'B';
}

export function seatsOf(side: Side, contract: Contract): Seat[] {
  const all: Seat[] = [0, 1, 2, 3];
  return side === 'A' ? contract.sideA : all.filter((s) => !contract.sideA.includes(s));
}

function findHolder(hands: readonly Card[][], cardId: string): Seat | null {
  for (let s = 0; s < 4; s++) {
    if (hands[s].some((c) => c.id === cardId)) return s as Seat;
  }
  return null;
}

function holdsBothBlackQueens(hand: readonly Card[]): boolean {
  return hand.some((c) => c.id === 'QC') && hand.some((c) => c.id === 'QS');
}

function hasForbiddenCicha(hand: readonly Card[]): boolean {
  return RULES.cichaForbiddenSets.some((set) => set.every((id) => hand.some((c) => c.id === id)));
}

/** Builds a deal with the given hands. Used by tests and by replay tools. */
export function createDealWithHands(dealer: Seat, hands: readonly (readonly string[])[]): DealState {
  const all = hands.flat();
  if (all.length !== 16 || new Set(all).size !== 16) throw new RuleError('Deal needs 16 distinct cards');
  return {
    dealer,
    hands: hands.map((h) => h.map(cardFromId)),
    phase: 'bidding',
    turn: next(dealer),
    passesInRow: 0,
    contract: null,
    trick: [],
    tricksWon: [0, 0, 0, 0],
    pointsWon: [0, 0, 0, 0],
    completedTricks: 0,
    tricks: [],
    playedIds: [],
    result: null,
  };
}

/** Shuffles the deck and deals 4 cards to each seat, one card at a time, starting to the dealer's left. */
export function createDeal(dealer: Seat, rng: () => number = Math.random): DealState {
  const deck = shuffle(fullDeck(), rng);
  const hands: string[][] = [[], [], [], []];
  const start = next(dealer);
  deck.forEach((card, i) => hands[(start + i) % 4].push(card.id));
  return createDealWithHands(dealer, hands);
}

function assertPhase(state: DealState, phase: Phase): void {
  if (state.phase !== phase) throw new RuleError(`Wrong phase: ${state.phase}, expected ${phase}`);
}

function assertTurn(state: DealState, seat: Seat): void {
  if (state.turn !== seat) throw new RuleError('Not your turn');
}

function clone(state: DealState): DealState {
  return structuredClone(state);
}

/** Auction. A declaration is only legal if it is strictly stronger than the current one. */
export function bid(state: DealState, seat: Seat, action: BidAction): DealState {
  assertPhase(state, 'bidding');
  assertTurn(state, seat);
  const s = clone(state);

  switch (action.type) {
    case 'pass': {
      s.passesInRow++;
      // Four passes with no declaration: plain game. Three passes after any raise: auction ends.
      const ends = s.contract === null ? s.passesInRow === 4 : s.passesInRow === 3;
      if (ends) return finishAuction(s);
      s.turn = next(seat);
      return s;
    }

    case 'declare': {
      const kind = action.kind;
      const current = s.contract ? DECLARE_STRENGTH[s.contract.kind] : 0;
      if (DECLARE_STRENGTH[kind] <= current) throw new RuleError('Declaration not higher than current');
      if (kind === 'wesele') {
        if (s.contract !== null) throw new RuleError('Wedding must be declared in the first bidding');
        if (!holdsBothBlackQueens(s.hands[seat])) throw new RuleError('Wedding needs both black queens');
      }
      const partner = kind === 'wesele' ? weddingPartner(s.hands, seat) : null;
      if (kind === 'wesele' && partner === null) throw new RuleError('No jack available for a partner');
      s.contract = {
        kind,
        declarer: seat,
        sideA: kind === 'wesele' ? [seat, partner!.seat] : [seat],
        partnerCardId: partner?.cardId ?? null,
        level: 0,
        lastDoubler: null,
        hidden: false,
      };
      s.passesInRow = 0;
      s.turn = next(seat);
      return s;
    }

    case 'double': {
      const c = s.contract;
      if (c === null || c.declarer === null) throw new RuleError('Nothing to double');
      if (c.level >= MAX_LEVEL[c.kind]) throw new RuleError('Maximum doubling reached');
      // Declarer may only double a wedding (rule from regulation), not own zolo or zolo du.
      if (c.declarer === seat && c.kind !== 'wesele') throw new RuleError('Declarer cannot double own game');
      // Consecutive doubles by the same side count as one double.
      if (c.lastDoubler !== null && sideOf(c, seat) === sideOf(c, c.lastDoubler)) {
        throw new RuleError('Consecutive doubles by the same side');
      }
      c.level++;
      c.lastDoubler = seat;
      s.passesInRow = 0;
      s.turn = next(seat);
      return s;
    }
  }
}

function weddingPartner(hands: readonly Card[][], declarer: Seat): { seat: Seat; cardId: string } | null {
  const own = hands[declarer];
  for (const jack of JACK_ORDER) {
    if (!own.some((c) => c.id === jack)) {
      const holder = findHolder(hands, jack);
      if (holder !== null) return { seat: holder, cardId: jack };
    }
  }
  return null;
}

function finishAuction(state: DealState): DealState {
  const s = state;
  if (s.contract === null) {
    const holder = findBothBlackQueens(s.hands);
    if (holder !== null) {
      // Holder of both black queens who did not announce plays silently (cicha).
      if (hasForbiddenCicha(s.hands[holder])) {
        s.phase = 'redeal';
        return s;
      }
      s.contract = {
        kind: 'cicha',
        declarer: holder,
        sideA: [holder],
        partnerCardId: null,
        level: 0,
        lastDoubler: null,
        hidden: true,
      };
    } else {
      const qc = findHolder(s.hands, 'QC') as Seat;
      const qs = findHolder(s.hands, 'QS') as Seat;
      s.contract = {
        kind: 'zwykla',
        declarer: null,
        sideA: [qc, qs],
        partnerCardId: null,
        level: 0,
        lastDoubler: null,
        hidden: false,
      };
    }
  }
  s.phase = 'playing';
  s.passesInRow = 0;
  s.turn = next(s.dealer); // first lead is to the dealer's left
  s.trick = [];
  return s;
}

function findBothBlackQueens(hands: readonly Card[][]): Seat | null {
  for (let s = 0; s < 4; s++) if (holdsBothBlackQueens(hands[s])) return s as Seat;
  return null;
}

/** Legal cards for the seat to play, following the Kop rules. */
export function legalCards(state: DealState, seat: Seat): Card[] {
  if (state.phase !== 'playing' || state.turn !== seat) return [];
  const hand = state.hands[seat];
  if (state.trick.length === 0) return hand.slice();

  const led: LedSuit = effectiveSuit(state.trick[0].card);
  const best = Math.max(...state.trick.map((p) => trickStrength(p.card, led)));

  // 1) Follow the led suit. Must beat the highest card if able.
  const follow = hand.filter((c) => effectiveSuit(c) === led);
  if (follow.length > 0) {
    const beat = follow.filter((c) => trickStrength(c, led) > best);
    return beat.length > 0 ? beat : follow;
  }

  // 2) No card of the led suit: must trump, and overtrump if able.
  const trumps = hand.filter(isTrump);
  if (trumps.length > 0) {
    const beat = trumps.filter((c) => trickStrength(c, led) > best);
    return beat.length > 0 ? beat : trumps;
  }

  // 3) No trump and no led suit: any card.
  return hand.slice();
}

export function play(state: DealState, seat: Seat, cardId: string): DealState {
  assertPhase(state, 'playing');
  assertTurn(state, seat);
  const legal = legalCards(state, seat);
  const card = legal.find((c) => c.id === cardId);
  if (!card) throw new RuleError(`Card ${cardId} is not playable now`);

  const s = clone(state);
  s.hands[seat] = s.hands[seat].filter((c) => c.id !== cardId);
  s.playedIds.push(cardId);
  s.trick.push({ seat, card });

  if (s.trick.length < 4) {
    s.turn = next(seat);
    return s;
  }

  // Trick complete: highest strength wins and leads the next trick.
  const led = effectiveSuit(s.trick[0].card);
  let winner = s.trick[0].seat;
  let bestStrength = trickStrength(s.trick[0].card, led);
  for (const p of s.trick) {
    const st = trickStrength(p.card, led);
    if (st > bestStrength) {
      bestStrength = st;
      winner = p.seat;
    }
  }
  const trickPoints = s.trick.reduce((sum, p) => sum + cardPoints(p.card), 0);
  s.tricksWon[winner]++;
  s.pointsWon[winner] += trickPoints;
  s.tricks.push({ plays: s.trick.slice(), winner, points: trickPoints });
  s.trick = [];
  s.completedTricks++;
  s.turn = winner;

  if (s.completedTricks === 4) {
    s.phase = 'finished';
    s.result = scoreDeal(s);
  }
  return s;
}

/** Tries each action and returns the ones that the rules allow right now. */
export function legalBids(state: DealState, seat: Seat): BidAction[] {
  if (state.phase !== 'bidding' || state.turn !== seat) return [];
  const candidates: BidAction[] = [
    { type: 'pass' },
    { type: 'declare', kind: 'wesele' },
    { type: 'declare', kind: 'zolo' },
    { type: 'declare', kind: 'zoloDu' },
    { type: 'double' },
  ];
  return candidates.filter((a) => {
    try {
      bid(state, seat, a);
      return true;
    } catch {
      return false;
    }
  });
}

/** Scores a finished deal: winner, boki, multiplier and the small points for every seat. */
export function scoreDeal(state: DealState): DealResult {
  const c = state.contract;
  if (!c) throw new RuleError('No contract');
  const sideA = c.sideA;
  const sideB = [0, 1, 2, 3].filter((s) => !sideA.includes(s as Seat)) as Seat[];

  const pointsA = sideA.reduce<number>((sum, s) => sum + state.pointsWon[s], 0);
  const pointsB = sideB.reduce<number>((sum, s) => sum + state.pointsWon[s], 0);
  const tricksA = sideA.reduce<number>((sum, s) => sum + state.tricksWon[s], 0);

  let winner: Side;
  let boki = false;
  if (c.kind === 'zoloDu') {
    winner = tricksA === 4 ? 'A' : 'B';
  } else if (pointsA >= RULES.winThreshold) {
    winner = 'A';
  } else if (pointsA < RULES.winThreshold - 1) {
    winner = 'B';
  } else {
    // 52:52 "boki": the side that made the last double loses. Without doubles the declaring side loses.
    boki = true;
    if (c.lastDoubler !== null) {
      winner = sideOf(c, c.lastDoubler) === 'A' ? 'B' : 'A';
    } else {
      winner = 'B';
    }
  }

  const losers = winner === 'A' ? sideB : sideA;
  const winners = winner === 'A' ? sideA : sideB;

  let category: Category | null = null;
  if (c.kind === 'zwykla' || c.kind === 'wesele') {
    const loserTricks = losers.reduce<number>((sum, s) => sum + state.tricksWon[s], 0);
    const loserPoints = losers.reduce<number>((sum, s) => sum + state.pointsWon[s], 0);
    if (loserTricks === 0) category = 'bez-bitki';
    else if (loserPoints >= RULES.wyjscieThreshold) category = 'z-wyjsciem';
    else category = 'bez-wyjscia';
  }

  const value = tableValue(c.kind, c.level, category);
  const deltas = [0, 0, 0, 0];
  for (const w of winners) for (const l of losers) {
    deltas[w] += value;
    deltas[l] -= value;
  }

  const explain = explainDeal({ kind: c.kind, level: c.level, category, winner, pointsA, pointsB, boki, value, tricksA, sideA, lastDoubler: c.lastDoubler, zoloDu: c.kind === 'zoloDu' });

  return {
    kind: c.kind,
    level: c.level,
    category,
    winner,
    sideA,
    sideB,
    pointsA,
    pointsB,
    tricksA,
    boki,
    value,
    deltas,
    explain,
  };
}

const LEVEL_WORD = ['bez kontry', 'kontra', 'rej', 'bok'];
const KIND_WORD: Record<GameKind, string> = {
  zwykla: 'zwykła gra',
  wesele: 'wesele',
  cicha: 'cicha',
  zolo: 'zolo',
  zoloDu: 'zolo du',
};

/** Builds the reasons for a result. Side A is the declaring side ("grający"), side B the opponents. */
function explainDeal(x: {
  kind: GameKind; level: number; category: Category | null; winner: Side; pointsA: number; pointsB: number;
  boki: boolean; value: number; tricksA: number; sideA: Seat[]; lastDoubler: Seat | null; zoloDu: boolean;
}): string[] {
  const lines: string[] = [];
  const lone = x.kind === 'cicha' || x.kind === 'zolo' || x.kind === 'zoloDu';
  const playersWord = lone ? 'zolista' : 'grający';
  const oppWord = lone ? 'pozostali' : 'przeciwnicy';
  const winnerWord = x.winner === 'A' ? playersWord : oppWord;

  lines.push(`Gra: ${KIND_WORD[x.kind]}, ${LEVEL_WORD[x.level]}.`);
  if (x.zoloDu) {
    lines.push(
      x.tricksA === 4
        ? 'Zolo du: zolista wziął wszystkie cztery lewy, więc wygrywa.'
        : 'Zolo du: zolista nie wziął wszystkich lew, więc przegrywa.',
    );
  } else if (x.boki) {
    lines.push(`Wynik ${x.pointsA}:${x.pointsB} to boki (52:52).`);
    lines.push(
      x.lastDoubler === null
        ? 'Bez kontry przegrywa strona grająca.'
        : `Przegrywa strona, która dała ostatnią kontrę, rej lub bok: ${x.winner === 'A' ? oppWord : playersWord}.`,
    );
  } else {
    lines.push(`${playersWord[0].toUpperCase()}${playersWord.slice(1)} ${lone ? 'zebrał' : 'zebrali'} ${x.pointsA} pkt, ${oppWord} ${x.pointsB} pkt (razem 104).`);
    lines.push(`Do wygranej potrzeba 53 pkt, więc wygrywa: ${winnerWord}.`);
  }

  if (x.category === 'bez-bitki') {
    lines.push('Przegrani nie wzięli ani jednej lewy: bez bitki (mnożnik najwyższy).');
  } else if (x.category === 'z-wyjsciem') {
    lines.push('Przegrani mieli co najmniej 26 pkt: z wyjściem.');
  } else if (x.category === 'bez-wyjscia') {
    lines.push('Przegrani mieli mniej niż 26 pkt: bez wyjścia.');
  }

  lines.push(`Wartość rozliczenia: ${x.value} pkt małych za każdą parę ${lone ? 'zolisty z przeciwnikiem' : 'przegrany-wygrany'}.`);
  return lines;
}
