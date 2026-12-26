import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { BidAction, Seat } from '@kop/engine';
import { RoomsService } from './rooms.service';
import { Room } from './room.types';

interface JoinBody {
  roomId: string;
  name: string;
  token?: string;
}

/**
 * Realtime gateway. Every player receives their own view ("room:state").
 * Invalid actions are answered with "room:error" and never change the state.
 */
@WebSocketGateway({ cors: { origin: true }, path: '/socket.io' })
export class RoomsGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  constructor(private readonly rooms: RoomsService) {}

  private socketRoom = new Map<string, string>();

  @SubscribeMessage('room:join')
  join(@ConnectedSocket() client: Socket, @MessageBody() body: JoinBody): void {
    this.run(client, () => {
      const room = this.rooms.get(String(body?.roomId ?? ''));
      const previous = this.socketRoom.get(client.id);
      if (previous && previous !== room.id) this.leave(client, previous);
      const res = this.rooms.join(room, client.id, String(body?.name ?? ''), body?.token);
      this.socketRoom.set(client.id, room.id);
      client.emit('room:joined', { roomId: room.id, seat: res.seat, token: res.token });
      this.broadcast(room);
    });
  }

  @SubscribeMessage('room:stake')
  stake(@ConnectedSocket() client: Socket, @MessageBody() body: { stake: number }): void {
    this.withRoom(client, (room, seat) => this.rooms.setStake(room, seat, Number(body?.stake)));
  }

  @SubscribeMessage('room:start')
  start(@ConnectedSocket() client: Socket): void {
    this.withRoom(client, (room, seat) => this.rooms.start(room, seat));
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
      const room = this.rooms.get(roomId);
      this.rooms.disconnect(room, client.id);
      this.broadcast(room);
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
      this.broadcast(room);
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
