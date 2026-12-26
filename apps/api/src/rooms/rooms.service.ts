import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  BidAction,
  DealResult,
  LEVEL_NAMES,
  Seat,
  applyBid,
  applyPenalty,
  applyPlay,
  createMatch,
  fullDeck,
  legalBids,
  legalCards,
  leagueKing,
  startDeal,
} from '@kop/engine';
import { Room, RoomView } from './room.types';

const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
const ALL_CARD_IDS = fullDeck().map((c) => c.id);

/** Cryptographically secure random in [0, 1). */
const secureRng = (): number => randomBytes(4).readUInt32BE(0) / 4294967296;

@Injectable()
export class RoomsService {
  private readonly rooms = new Map<string, Room>();

  constructor() {
    setInterval(() => this.sweep(), 10 * 60 * 1000).unref();
  }

  create(): Room {
    const id = randomBytes(5).toString('hex');
    const room: Room = {
      id,
      status: 'lobby',
      players: [null, null, null, null],
      stake: 10,
      match: null,
      log: [],
      lastActivity: Date.now(),
      sockets: new Map(),
    };
    this.rooms.set(id, room);
    return room;
  }

  get(id: string): Room {
    if (!/^[a-f0-9]{10}$/.test(id)) throw new BadRequestException('Invalid room id');
    const room = this.rooms.get(id);
    if (!room) throw new NotFoundException('Room not found');
    room.lastActivity = Date.now();
    return room;
  }

  /** Seats a player (new or returning with token). Late joiners and extra guests become spectators. */
  join(room: Room, socketId: string, name: string, token?: string): { seat: Seat | null; token: string | null } {
    const cleanName = name.trim().slice(0, 20);
    if (cleanName.length < 1) throw new BadRequestException('Podaj imię');

    const returning = token ? room.players.find((p) => p?.token === token) : undefined;
    if (returning) {
      room.sockets.set(socketId, returning.seat);
      return { seat: returning.seat, token: returning.token };
    }

    if (room.status === 'lobby') {
      const free = room.players.findIndex((p) => p === null);
      if (free >= 0) {
        const player = { seat: free as Seat, name: cleanName, token: randomBytes(16).toString('hex') };
        room.players[free] = player;
        room.sockets.set(socketId, player.seat);
        this.log(room, `${cleanName} dołącza do stołu (miejsce ${free + 1}).`);
        return { seat: player.seat, token: player.token };
      }
    }
    room.sockets.set(socketId, null);
    return { seat: null, token: null };
  }

  disconnect(room: Room, socketId: string): void {
    room.sockets.delete(socketId);
  }

  setStake(room: Room, seat: Seat | null, stake: number): void {
    this.requireSeat(seat);
    if (room.status !== 'lobby') throw new BadRequestException('Stawkę można zmienić tylko przed startem');
    if (!Number.isInteger(stake) || stake < 1 || stake > 100) throw new BadRequestException('Stawka 1-100');
    room.stake = stake;
    this.log(room, `Stawka: ${stake} żetonów za punkt.`);
  }

  start(room: Room, seat: Seat | null): void {
    this.requireSeat(seat);
    if (room.status !== 'lobby') throw new BadRequestException('Gra już trwa');
    if (room.players.some((p) => p === null)) throw new BadRequestException('Potrzeba czterech graczy');
    room.status = 'playing';
    room.match = startDeal(createMatch(room.stake, 0), secureRng);
    this.log(room, 'Gra rozpoczęta. Pierwsze rozdanie.');
  }

  bid(room: Room, seat: Seat | null, action: BidAction): void {
    this.requireSeat(seat);
    const m = this.requireMatch(room);
    if (!m.deal) throw new BadRequestException('Brak trwającego rozdania');
    const before = m.deal.contract?.kind ?? null;
    room.match = applyBid(m, seat!, action, secureRng);
    const after = room.match.deal?.contract ?? null;
    if (after && after.kind !== before) {
      this.log(room, `${this.name(room, seat!)} zgłasza: ${after.kind === 'zwykla' ? 'zwykła gra' : after.kind}.`);
    } else if (action.type === 'double') {
      this.log(room, `${this.name(room, seat!)} ${LEVEL_NAMES[room.match.deal?.contract?.level ?? 0]}.`);
    } else if (action.type === 'pass') {
      this.log(room, `${this.name(room, seat!)} pas.`);
    }
    this.afterDealUpdate(room);
  }

  play(room: Room, seat: Seat | null, cardId: string): void {
    this.requireSeat(seat);
    const m = this.requireMatch(room);
    room.match = applyPlay(m, seat!, cardId);
    this.afterDealUpdate(room);
  }

  nextDeal(room: Room, seat: Seat | null): void {
    this.requireSeat(seat);
    const m = this.requireMatch(room);
    if (room.status !== 'playing' || m.deal) throw new BadRequestException('Brak następnego rozdania do rozpoczęcia');
    room.match = startDeal(m, secureRng);
    this.log(room, `Rozdanie ${m.dealIndex + 1} z ${32}.`);
  }

  penalty(room: Room, by: Seat | null, offender: Seat): void {
    this.requireSeat(by);
    const m = this.requireMatch(room);
    room.match = applyPenalty(m, offender);
    this.log(room, `Kara dla ${this.name(room, offender)}: -15 pkt małych (zgłosił ${this.name(room, by!)}).`);
  }

  /** Builds the view for one player. Hands of other players are not included. */
  view(room: Room, you: Seat | null): RoomView {
    const m = room.match;
    const d = m?.deal ?? null;
    const contract = d?.contract ?? null;
    const played = d ? ALL_CARD_IDS.filter((id) => !d.hands.some((h) => h.some((c) => c.id === id))) : [];

    let teams: Seat[] | null = null;
    if (contract) {
      if (contract.kind === 'zwykla') {
        if (played.includes('QC') || played.includes('QS')) teams = contract.sideA;
      } else if (contract.kind === 'wesele') {
        if (contract.partnerCardId && played.includes(contract.partnerCardId)) teams = contract.sideA;
      } else {
        const revealed = !contract.hidden || (d?.completedTricks ?? 0) > 0 || (d?.trick.length ?? 0) > 0;
        if (revealed) teams = contract.sideA;
      }
    }
    const hiddenCicha = !!contract?.hidden && you !== contract.declarer && teams === null;

    const lr: DealResult | null = m?.lastResult ?? null;
    const phase: RoomView['phase'] =
      room.status === 'lobby' ? 'lobby'
      : room.status === 'finished' ? 'finished'
      : !d ? 'between'
      : d.phase === 'redeal' ? 'between'
      : d.phase;

    return {
      roomId: room.id,
      status: room.status,
      you,
      stake: room.stake,
      seats: room.players.map((p) => (p ? { name: p.name, connected: this.isConnected(room, p.seat) } : null)),
      dealer: m?.dealer ?? null,
      round: m?.round ?? 0,
      dealIndex: m?.dealIndex ?? 0,
      phase,
      turn: d && (d.phase === 'bidding' || d.phase === 'playing') ? d.turn : null,
      contract: contract
        ? {
            kind: hiddenCicha ? 'ukryta' : contract.kind,
            level: contract.level,
            declarer: hiddenCicha ? null : contract.declarer,
            teams,
          }
        : null,
      hand: you !== null && d ? d.hands[you].map((c) => c.id) : [],
      handCounts: d ? d.hands.map((h) => h.length) : [0, 0, 0, 0],
      legalBids: you !== null && d ? legalBids(d, you) : [],
      legalCards: you !== null && d ? legalCards(d, you).map((c) => c.id) : [],
      trick: d ? d.trick.map((p) => ({ seat: p.seat, cardId: p.card.id })) : [],
      tricksWon: d ? d.tricksWon : [0, 0, 0, 0],
      lastResult: lr
        ? {
            winner: lr.winner,
            sideA: lr.sideA,
            sideB: lr.sideB,
            boki: lr.boki,
            category: lr.category,
            value: lr.value,
            pointsA: lr.pointsA,
            pointsB: lr.pointsB,
            deltas: lr.deltas,
          }
        : null,
      chips: m?.chips ?? [],
      roundSmall: m?.roundSmall ?? [0, 0, 0, 0],
      totalSmall: m?.totalSmall ?? [0, 0, 0, 0],
      totalBig: m?.totalBig ?? [0, 0, 0, 0],
      log: room.log.slice(-40),
    };
  }

  private afterDealUpdate(room: Room): void {
    const m = room.match!;
    // A deal is settled exactly when the match has no running deal and holds its result.
    if (m.lastResult && !m.deal && m.status !== 'finished') {
      const r = m.lastResult;
      const winners = r.winner === 'A' ? 'pierwsza strona' : 'druga strona';
      this.log(room, `Rozdanie zakończone: wygrywa ${winners}${r.boki ? ' (boki)' : ''}, mnożnik ${r.value}.`);
    }
    if (m.status === 'finished' && room.status !== 'finished') {
      room.status = 'finished';
      const king = leagueKing(m);
      this.log(room, `Koniec gry. Król Ligi: ${this.name(room, king)}.`);
    }
  }

  private name(room: Room, seat: Seat): string {
    return room.players[seat]?.name ?? `Miejsce ${seat + 1}`;
  }

  private isConnected(room: Room, seat: Seat): boolean {
    for (const s of room.sockets.values()) if (s === seat) return true;
    return false;
  }

  private log(room: Room, message: string): void {
    room.log.push(message);
    if (room.log.length > 200) room.log.splice(0, room.log.length - 200);
  }

  private requireSeat(seat: Seat | null): asserts seat is Seat {
    if (seat === null) throw new BadRequestException('Tylko gracze mogą wykonać tę akcję');
  }

  private requireMatch(room: Room) {
    if (!room.match) throw new BadRequestException('Gra jeszcze się nie zaczęła');
    return room.match;
  }

  private sweep(): void {
    const now = Date.now();
    for (const [id, room] of this.rooms) {
      if (now - room.lastActivity > ROOM_TTL_MS && room.sockets.size === 0) this.rooms.delete(id);
    }
  }
}
