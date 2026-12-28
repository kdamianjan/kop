import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import {
  BidAction,
  revealedTeams,
  BotLevel,
  BOT_LEVELS,
  BOT_NAMES,
  DealResult,
  LEVEL_NAMES,
  Seat,
  applyBid,
  applyPenalty,
  applyPlay,
  botBid,
  botPlay,
  createMatch,
  fullDeck,
  legalBids,
  legalCards,
  leagueKing,
  startDeal,
} from '@kop/engine';
import { Room, RoomOptions, RoomResult, RoomView, TrickView } from './room.types';


const ROOM_TTL_MS = 12 * 60 * 60 * 1000;
/** Bots "think" for a moment so that humans can follow the table. */
const BOT_DELAY_MS = Number(process.env.KOP_BOT_DELAY_MS ?? 900);
/** After a deal, the next one starts by itself if nobody clicks "Dalej". */
const AUTO_NEXT_MS = Number(process.env.KOP_AUTO_NEXT_MS ?? 25000);
const ALL_CARD_IDS = fullDeck().map((c) => c.id);

/** Cryptographically secure random in [0, 1). */
const secureRng = (): number => randomBytes(4).readUInt32BE(0) / 4294967296;

@Injectable()
export class RoomsService {
  private readonly rooms = new Map<string, Room>();
  private onChange: ((room: Room) => void) | null = null;

  constructor() {
    setInterval(() => this.sweep(), 10 * 60 * 1000).unref();
  }

  /** The gateway registers this to push fresh views to every connected player. */
  setOnChange(fn: (room: Room) => void): void {
    this.onChange = fn;
  }

  create(options: Partial<RoomOptions> = {}): Room {
    const id = randomBytes(5).toString('hex');
    const room: Room = {
      id,
      status: 'lobby',
      options: { revealPartners: options.revealPartners === true },
      chat: [],
      chatLast: new Map(),
      players: [null, null, null, null],
      notes: [null, null, null, null],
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
    const cleanName = normalizeName(name);

    // Coming back to the same seat: same browser (token) and the same name typed again.
    const returning = token
      ? room.players.find((p) => p?.token === token && sameName(p.name, cleanName))
      : undefined;
    if (returning) {
      room.sockets.set(socketId, returning.seat);
      this.done(room);
      return { seat: returning.seat, token: returning.token };
    }

    validateName(cleanName);
    if (room.players.some((p) => p && !p.bot && sameName(p.name, cleanName))) {
      throw new BadRequestException(
        'Przy tym stole ktoś już ma takie imię. Wybierz inne (albo wejdź z tej samej przeglądarki, którą użyłeś wcześniej).',
      );
    }

    if (room.status === 'lobby') {
      const free = room.players.findIndex((p) => p === null);
      if (free >= 0) {
        const player = { seat: free as Seat, name: cleanName, token: randomBytes(16).toString('hex') };
        room.players[free] = player;
        room.sockets.set(socketId, player.seat);
        this.log(room, `${cleanName} dołącza do stołu (miejsce ${free + 1}).`);
        this.done(room);
        return { seat: player.seat, token: player.token };
      }
    }
    room.sockets.set(socketId, null);
    this.done(room);
    return { seat: null, token: null };
  }

  /** Table chat, for seated players only. Nothing is stored outside the room's memory. */
  chat(room: Room, seat: Seat | null, text: string): void {
    if (seat === null) throw new BadRequestException('Czat jest dla graczy przy stole.');
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!clean) return;
    const now = Date.now();
    if (now - (room.chatLast.get(seat) ?? 0) < 800) throw new BadRequestException('Za szybko. Chwilę poczekaj.');
    room.chatLast.set(seat, now);
    room.chat.push({
      id: `${now}-${seat}-${Math.random().toString(36).slice(2, 7)}`,
      seat,
      name: this.name(room, seat),
      text: clean,
      at: now,
    });
    if (room.chat.length > 100) room.chat.splice(0, room.chat.length - 100);
    this.done(room);
  }

  disconnect(room: Room, socketId: string): void {
    room.sockets.delete(socketId);
    this.done(room);
  }

  /** Adds a computer player to an empty seat (lobby only). */
  addBot(room: Room, by: Seat | null, seat: number, level: BotLevel): void {
    this.requireSeat(by);
    this.requireLobby(room);
    if (!BOT_LEVELS.includes(level)) throw new BadRequestException('Nieznany poziom bota');
    if (!Number.isInteger(seat) || seat < 0 || seat > 3) throw new BadRequestException('Złe miejsce');
    if (room.players[seat]) throw new BadRequestException('Miejsce jest zajęte');
    room.players[seat] = { seat: seat as Seat, name: BOT_NAMES[level], token: '', bot: level };
    this.log(room, `${BOT_NAMES[level]} zajmuje miejsce ${seat + 1}.`);
    this.done(room);
  }

  /** Fills every empty seat with a bot of the same level (lobby only). */
  fillBots(room: Room, by: Seat | null, level: BotLevel): void {
    this.requireSeat(by);
    this.requireLobby(room);
    if (!BOT_LEVELS.includes(level)) throw new BadRequestException('Nieznany poziom bota');
    room.players.forEach((p, seat) => {
      if (!p) room.players[seat] = { seat: seat as Seat, name: BOT_NAMES[level], token: '', bot: level };
    });
    this.log(room, `Puste miejsca zajmują boty (${BOT_NAMES[level]}).`);
    this.done(room);
  }

  removeBot(room: Room, by: Seat | null, seat: number): void {
    this.requireSeat(by);
    this.requireLobby(room);
    const p = room.players[seat];
    if (!p?.bot) throw new BadRequestException('To nie jest bot');
    room.players[seat] = null;
    this.log(room, `Bot z miejsca ${seat + 1} odchodzi. Miejsce jest wolne.`);
    this.done(room);
  }

  setStake(room: Room, seat: Seat | null, stake: number): void {
    this.requireSeat(seat);
    this.requireLobby(room);
    if (!Number.isInteger(stake) || stake < 1 || stake > 100) throw new BadRequestException('Stawka 1-100');
    room.stake = stake;
    this.log(room, `Stawka: ${stake} żetonów za punkt.`);
    this.done(room);
  }

  start(room: Room, seat: Seat | null): void {
    this.requireSeat(seat);
    this.requireLobby(room);
    if (room.players.some((p) => p === null)) throw new BadRequestException('Potrzeba czterech graczy (ludzi lub botów)');
    if (room.players.every((p) => p?.bot)) throw new BadRequestException('Przy stole musi siedzieć przynajmniej jeden człowiek');
    room.status = 'playing';
    room.notes = [null, null, null, null];
    room.match = startDeal(createMatch(room.stake, 0), secureRng);
    this.log(room, 'Gra rozpoczęta. Pierwsze rozdanie.');
    this.done(room);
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
    room.notes[seat!] = bidNote(action);
    this.afterDealUpdate(room);
    this.done(room);
  }

  play(room: Room, seat: Seat | null, cardId: string): void {
    this.requireSeat(seat);
    const m = this.requireMatch(room);
    if (m.deal && m.deal.playedIds.length === 0) room.notes = [null, null, null, null];
    room.match = applyPlay(m, seat!, cardId);
    this.afterDealUpdate(room);
    this.done(room);
  }

  nextDeal(room: Room, seat: Seat | null): void {
    this.requireSeat(seat);
    this.requireMatch(room);
    this.startNextDeal(room);
  }

  penalty(room: Room, by: Seat | null, offender: Seat): void {
    this.requireSeat(by);
    const m = this.requireMatch(room);
    room.match = applyPenalty(m, offender);
    this.log(room, `Kara dla ${this.name(room, offender)}: -15 pkt małych (zgłosił ${this.name(room, by!)}).`);
    this.done(room);
  }

  private startNextDeal(room: Room): void {
    const m = this.requireMatch(room);
    if (room.status !== 'playing' || m.deal) throw new BadRequestException('Brak następnego rozdania do rozpoczęcia');
    room.notes = [null, null, null, null];
    room.match = startDeal(m, secureRng);
    this.log(room, `Rozdanie ${m.dealIndex + 1} z 32.`);
    this.done(room);
  }

  /** Every mutation ends here: schedule bots and the auto-next timer, then push views. */
  private done(room: Room): void {
    this.schedule(room);
    this.onChange?.(room);
  }

  private schedule(room: Room): void {
    const m = room.match;
    if (room.status !== 'playing' || !m) return;

    if (m.deal && (m.deal.phase === 'bidding' || m.deal.phase === 'playing')) {
      if (room.nextTimer) {
        clearTimeout(room.nextTimer);
        room.nextTimer = undefined;
      }
      const p = room.players[m.deal.turn];
      if (p?.bot && !room.botTimer) {
        room.botTimer = setTimeout(() => {
          room.botTimer = undefined;
          this.runBot(room);
        }, BOT_DELAY_MS);
      }
      return;
    }

    // Between deals: the next one starts by itself after a short pause.
    if (!m.deal && m.status !== 'finished' && !room.nextTimer) {
      room.nextTimer = setTimeout(() => {
        room.nextTimer = undefined;
        if (room.status === 'playing' && room.match && !room.match.deal) {
          this.startNextDeal(room);
        }
      }, AUTO_NEXT_MS);
    }
  }

  /** Makes one move for the bot whose turn it is. Bots use only public information (see @kop/engine). */
  private runBot(room: Room): void {
    const m = room.match;
    if (!m?.deal || room.status !== 'playing') return;
    const seat = m.deal.turn;
    const p = room.players[seat];
    if (!p?.bot) return;
    try {
      if (m.deal.phase === 'bidding') {
        this.bid(room, seat, botBid(m.deal, seat, p.bot));
      } else if (m.deal.phase === 'playing') {
        this.play(room, seat, botPlay(m.deal, seat, p.bot, secureRng));
      }
    } catch (err) {
      // A bot must never break the table. Log and let the table continue with a safe pass or card.
      console.error('Bot error', err);
      const legal = m.deal.phase === 'bidding' ? legalBids(m.deal, seat) : null;
      if (legal && legal.some((a) => a.type === 'pass')) this.bid(room, seat, { type: 'pass' });
      else if (m.deal.phase === 'playing') this.play(room, seat, legalCards(m.deal, seat)[0].id);
    }
  }

  /** Builds the view for one player. Hands of other players are not included. */
  view(room: Room, you: Seat | null): RoomView {
    const m = room.match;
    const d = m?.deal ?? null;
    const contract = d?.contract ?? null;

    // Teams are shown during the deal only when the table asked for it and the cards have revealed them.
    const publicTeams = d ? revealedTeams(d) : null;
    const hiddenCicha = !!contract?.hidden && you !== contract.declarer && publicTeams === null;
    const teams = room.options.revealPartners ? publicTeams : null;

    const lr: DealResult | null = m?.lastResult ?? null;
    const last = m?.lastDeal ?? null;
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
      options: { ...room.options },
      seats: room.players.map((p) =>
        p ? { name: p.name, connected: p.bot ? true : this.isConnected(room, p.seat), bot: p.bot ?? null } : null,
      ),
      notes: room.notes.slice(),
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
      tricks: d ? d.tricks.map(trickView) : [],
      lastDeal: last
        ? {
            round: last.round,
            dealIndex: last.dealIndex,
            dealer: last.dealer,
            kind: last.contract.kind,
            level: last.contract.level,
            teams: last.result.sideA,
            tricks: last.tricks.map(trickView),
            result: resultView(last.result),
          }
        : null,
      lastResult: lr ? resultView(lr) : null,
      chat: room.chat.slice(),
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
      // Chat belongs to the league that is being played; it is gone once the league is over.
      room.chat = [];
      room.chatLast.clear();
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

  private requireLobby(room: Room): void {
    if (room.status !== 'lobby') throw new BadRequestException('Ta zmiana jest możliwa tylko przed startem');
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

function trickView(t: { winner: Seat; points: number; plays: { seat: Seat; card: { id: string } }[] }): TrickView {
  return {
    winner: t.winner,
    points: t.points,
    plays: t.plays.map((p) => ({ seat: p.seat, cardId: p.card.id })),
  };
}

function resultView(r: DealResult): RoomResult {
  return {
    winner: r.winner,
    sideA: r.sideA,
    sideB: r.sideB,
    boki: r.boki,
    category: r.category,
    value: r.value,
    pointsA: r.pointsA,
    pointsB: r.pointsB,
    deltas: r.deltas,
    explain: r.explain,
  };
}

function bidNote(action: BidAction): string {
  if (action.type === 'pass') return 'pas';
  if (action.type === 'double') return 'kontra / rej / bok';
  return action.kind === 'zoloDu' ? 'zolo du' : action.kind;
}

/** Trims and collapses spaces; the same person is recognised by this normalised name. */
function normalizeName(name: string): string {
  return String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 20);
}

function sameName(a: string, b: string): boolean {
  return normalizeName(a).toLowerCase() === normalizeName(b).toLowerCase();
}

/** Names are shown to everyone at the table, so keep them readable and avoid the names of the computer players. */
function validateName(name: string): void {
  if (name.length < 2) throw new BadRequestException('Imię musi mieć co najmniej 2 znaki.');
  if (!/^[\p{L}\p{N} .'_-]+$/u.test(name)) {
    throw new BadRequestException('Imię może zawierać tylko litery, cyfry, spacje i znaki . \' _ -');
  }
  if (/^bot\b/i.test(name)) throw new BadRequestException('Imię „Bot” jest zarezerwowane dla komputera.');
}
