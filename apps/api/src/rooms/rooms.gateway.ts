import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { BidAction, BotLevel, Seat } from '@kop/engine';
import { RoomsService } from './rooms.service';
import { Room } from './room.types';

/** Quick reactions a player can send to the table. Anything else is rejected. */
const EMOJI = ['👏', '😂', '😱', '🔥', '👀', '🙈'] as const;
const EMOTE_COOLDOWN_MS = 1200;

interface JoinBody {
  roomId: string;
  name: string;
  token?: string;
}

/**
 * Realtime gateway. Every player receives their own view ("room:state") after each change.
 * Invalid actions are answered with "room:error" and never change the state.
 */
@WebSocketGateway({ cors: { origin: true }, path: '/socket.io' })
export class RoomsGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly socketRoom = new Map<string, string>();
  private readonly lastEmote = new Map<string, number>();

  /** Broadcasts a quick reaction to everyone at the table (seated or watching). */
  @SubscribeMessage('room:emote')
  emote(@ConnectedSocket() client: Socket, @MessageBody() body: { emoji?: string }): void {
    this.run(client, () => {
      const roomId = this.socketRoom.get(client.id);
      if (!roomId) return;
      const room = this.rooms.get(roomId);
      const emoji = EMOJI.find((e) => e === body?.emoji);
      if (!emoji) return;
      const now = Date.now();
      if (now - (this.lastEmote.get(client.id) ?? 0) < EMOTE_COOLDOWN_MS) return;
      this.lastEmote.set(client.id, now);
      const seat = room.sockets.get(client.id) ?? null;
      const payload = { seat, emoji, id: `${now}-${client.id}` };
      for (const socketId of room.sockets.keys()) this.server.to(socketId).emit('room:emote', payload);
    });
  }

  constructor(private readonly rooms: RoomsService) {
    this.rooms.setOnChange((room) => this.broadcast(room));
  }

  @SubscribeMessage('room:join')
  join(@ConnectedSocket() client: Socket, @MessageBody() body: JoinBody): void {
    this.run(client, () => {
      const room = this.rooms.get(String(body?.roomId ?? ''));
      const previous = this.socketRoom.get(client.id);
      if (previous && previous !== room.id) this.leave(client, previous);
      this.socketRoom.set(client.id, room.id);
      const res = this.rooms.join(room, client.id, String(body?.name ?? ''), body?.token);
      client.emit('room:joined', { roomId: room.id, seat: res.seat, token: res.token });
    });
  }

  @SubscribeMessage('room:chat')
  chat(@ConnectedSocket() client: Socket, @MessageBody() body: { text?: string }): void {
    this.withRoom(client, (room, seat) => this.rooms.chat(room, seat, String(body?.text ?? '')));
  }

  @SubscribeMessage('room:stake')
  stake(@ConnectedSocket() client: Socket, @MessageBody() body: { stake: number }): void {
    this.withRoom(client, (room, seat) => this.rooms.setStake(room, seat, Number(body?.stake)));
  }

  @SubscribeMessage('room:start')
  start(@ConnectedSocket() client: Socket): void {
    this.withRoom(client, (room, seat) => this.rooms.start(room, seat));
  }

  @SubscribeMessage('room:addBot')
  addBot(@ConnectedSocket() client: Socket, @MessageBody() body: { seat: number; level: BotLevel }): void {
    this.withRoom(client, (room, seat) => this.rooms.addBot(room, seat, Number(body?.seat), body?.level));
  }

  @SubscribeMessage('room:removeBot')
  removeBot(@ConnectedSocket() client: Socket, @MessageBody() body: { seat: number }): void {
    this.withRoom(client, (room, seat) => this.rooms.removeBot(room, seat, Number(body?.seat)));
  }

  @SubscribeMessage('room:fillBots')
  fillBots(@ConnectedSocket() client: Socket, @MessageBody() body: { level: BotLevel }): void {
    this.withRoom(client, (room, seat) => this.rooms.fillBots(room, seat, body?.level));
  }

  @SubscribeMessage('game:bid')
  bid(@ConnectedSocket() client: Socket, @MessageBody() body: { action: BidAction }): void {
    this.withRoom(client, (room, seat) => this.rooms.bid(room, seat, body.action));
  }

  @SubscribeMessage('game:play')
  play(@ConnectedSocket() client: Socket, @MessageBody() body: { cardId: string }): void {
    this.withRoom(client, (room, seat) => this.rooms.play(room, seat, String(body?.cardId ?? '')));
  }

  @SubscribeMessage('game:next')
  next(@ConnectedSocket() client: Socket): void {
    this.withRoom(client, (room, seat) => this.rooms.nextDeal(room, seat));
  }

  @SubscribeMessage('game:penalty')
  penalty(@ConnectedSocket() client: Socket, @MessageBody() body: { offender: Seat }): void {
    this.withRoom(client, (room, seat) => this.rooms.penalty(room, seat, body.offender));
  }

  handleDisconnect(client: Socket): void {
    const roomId = this.socketRoom.get(client.id);
    this.socketRoom.delete(client.id);
    if (!roomId) return;
    try {
      this.rooms.disconnect(this.rooms.get(roomId), client.id);
    } catch {
      // Room expired; nothing to do.
    }
  }

  private withRoom(client: Socket, fn: (room: Room, seat: Seat | null) => void): void {
    this.run(client, () => {
      const roomId = this.socketRoom.get(client.id);
      if (!roomId) throw new Error('Najpierw dołącz do stołu');
      const room = this.rooms.get(roomId);
      const seat = room.sockets.get(client.id) ?? null;
      fn(room, seat);
    });
  }

  private leave(client: Socket, roomId: string): void {
    try {
      this.rooms.disconnect(this.rooms.get(roomId), client.id);
    } catch {
      // ignore
    }
  }

  private run(client: Socket, fn: () => void): void {
    try {
      fn();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nieznany błąd';
      client.emit('room:error', { message });
    }
  }

  private broadcast(room: Room): void {
    for (const [socketId, seat] of room.sockets) {
      this.server.to(socketId).emit('room:state', this.rooms.view(room, seat));
    }
  }
}
