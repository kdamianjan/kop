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

export interface RoomOptions {
  /** Show who plays with whom as soon as the cards reveal it (two black queens, the wedding jack, ...). */
  revealPartners: boolean;
}

/** One line of table chat. Kept only in memory and removed when the league ends. */
export interface ChatMessage {
  id: string;
  seat: Seat;
  name: string;
  text: string;
  at: number;
}

export interface Room {
  id: string;
  status: RoomStatus;
  options: RoomOptions;
  chat: ChatMessage[];
  chatLast: Map<Seat, number>;
  players: (Player | null)[];
  stake: number;
  /** Short bidding notes next to each seat ("pas", "zolo", ...). Cleared when the first card is played. */
  notes: (string | null)[];
  match: MatchState | null;
  log: string[];
  lastActivity: number;
  /** socketId -> seat (null for spectators) */
  sockets: Map<string, Seat | null>;
  botTimer?: NodeJS.Timeout;
  nextTimer?: NodeJS.Timeout;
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
  explain: string[];
}

/** What one connected player is allowed to see. Other hands are never sent. */
export interface RoomView {
  roomId: string;
  status: RoomStatus;
  you: Seat | null;
  stake: number;
  options: RoomOptions;
  seats: ({ name: string; connected: boolean; bot: BotLevel | null } | null)[];
  notes: (string | null)[];
  dealer: Seat | null;
  round: number;
  dealIndex: number;
  phase: 'lobby' | 'bidding' | 'playing' | 'finished' | 'between';
  turn: Seat | null;
  contract: {
    kind: string;
    level: number;
    declarer: Seat | null;
    teams: Seat[] | null; // revealed only when both sides are known and the table allows it
  } | null;
  hand: string[];
  handCounts: number[];
  legalBids: BidAction[];
  legalCards: string[];
  trick: { seat: Seat; cardId: string }[];
  tricksWon: number[];
  /** Finished tricks of the current deal, in play order. */
  tricks: TrickView[];
  /** The last finished deal, for the summary and history. */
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
  chat: ChatMessage[];
  chips: number[];
  roundSmall: number[];
  totalSmall: number[];
  totalBig: number[];
  log: string[];
}

export type { DealResult };
