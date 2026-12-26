import type { BidAction, BotLevel, DealResult, MatchState, Seat } from '@kop/engine';

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface Player {
  seat: Seat;
  name: string;
  /** Empty for bots. */
  token: string;
  /** Set for computer players. */
  bot?: BotLevel;
}

export interface Room {
  id: string;
  status: RoomStatus;
  players: (Player | null)[];
  stake: number;
  match: MatchState | null;
  log: string[];
  lastActivity: number;
  /** socketId -> seat (null for spectators) */
  sockets: Map<string, Seat | null>;
  botTimer?: NodeJS.Timeout;
  nextTimer?: NodeJS.Timeout;
}

/** What one connected player is allowed to see. Other hands are never sent. */
export interface RoomView {
  roomId: string;
  status: RoomStatus;
  you: Seat | null;
  stake: number;
  seats: ({ name: string; connected: boolean; bot: BotLevel | null } | null)[];
  dealer: Seat | null;
  round: number;
  dealIndex: number;
  phase: 'lobby' | 'bidding' | 'playing' | 'finished' | 'between';
  turn: Seat | null;
  contract: {
    kind: string;
    level: number;
    declarer: Seat | null;
    teams: Seat[] | null; // revealed only when both sides are known
  } | null;
  hand: string[];
  handCounts: number[];
  legalBids: BidAction[];
  legalCards: string[];
  trick: { seat: Seat; cardId: string }[];
  tricksWon: number[];
  lastResult: {
    winner: 'A' | 'B';
    sideA: Seat[];
    sideB: Seat[];
    boki: boolean;
    category: string | null;
    value: number;
    pointsA: number;
    pointsB: number;
    deltas: number[];
  } | null;
  chips: number[];
  roundSmall: number[];
  totalSmall: number[];
  totalBig: number[];
  log: string[];
}

export type { DealResult };
