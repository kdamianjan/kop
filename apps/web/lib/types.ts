/** Mirrors the view sent by apps/api (RoomView). Kept as plain types so the browser bundle stays small. */

export type Seat = 0 | 1 | 2 | 3;
export type BotLevel = 'easy' | 'medium' | 'hard';

export const BOT_LABEL: Record<BotLevel, string> = {
  easy: 'łatwy',
  medium: 'średni',
  hard: 'trudny',
};
export type GameKind = 'zwykla' | 'wesele' | 'cicha' | 'zolo' | 'zoloDu' | 'ukryta';

export type BidAction =
  | { type: 'pass' }
  | { type: 'declare'; kind: 'wesele' | 'zolo' | 'zoloDu' }
  | { type: 'double' };

export interface ChatMessage {
  id: string;
  seat: Seat;
  name: string;
  text: string;
  at: number;
}

export interface TrickView {
  winner: Seat;
  points: number;
  plays: { seat: Seat; cardId: string }[];
}

export interface RoomResult {
  winner: 'A' | 'B';
  sideA: Seat[];
  sideB: Seat[];
  boki: boolean;
  category: string | null;
  value: number;
  pointsA: number;
  pointsB: number;
  deltas: number[];
  /** Reasons for the result, written by the engine. */
  explain: string[];
}

export interface RoomView {
  roomId: string;
  status: 'lobby' | 'playing' | 'finished';
  you: Seat | null;
  stake: number;
  options: { revealPartners: boolean };
  seats: ({ name: string; connected: boolean; bot: BotLevel | null } | null)[];
  notes: (string | null)[];
  chat: ChatMessage[];
  dealer: Seat | null;
  round: number;
  dealIndex: number;
  phase: 'lobby' | 'bidding' | 'playing' | 'finished' | 'between';
  turn: Seat | null;
  contract: { kind: GameKind; level: number; declarer: Seat | null; teams: Seat[] | null } | null;
  hand: string[];
  handCounts: number[];
  legalBids: BidAction[];
  legalCards: string[];
  trick: { seat: Seat; cardId: string }[];
  tricksWon: number[];
  tricks: TrickView[];
  lastDeal: {
    round: number;
    dealIndex: number;
    dealer: Seat;
    kind: string;
    level: number;
    teams: Seat[];
    tricks: TrickView[];
    result: RoomResult;
  } | null;
  lastResult: RoomResult | null;
  chips: number[];
  roundSmall: number[];
  totalSmall: number[];
  totalBig: number[];
  log: string[];
}

export const SEAT_LABEL = ['Miejsce 1', 'Miejsce 2', 'Miejsce 3', 'Miejsce 4'] as const;

export const GAME_NAME: Record<GameKind, string> = {
  zwykla: 'Zwykła gra',
  wesele: 'Wesele',
  cicha: 'Cicha',
  zolo: 'Zolo',
  zoloDu: 'Zolo Du',
  ukryta: 'Ukryta (cicha)',
};

export const LEVEL_NAME = ['bez kontry', 'kontra', 'rej', 'bok'] as const;
