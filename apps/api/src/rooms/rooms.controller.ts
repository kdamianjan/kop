import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { RoomsService } from './rooms.service';

@Controller('api/rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  /** Creates an empty table and returns its id. Players join with a link: /room/?id=<id> */
  @Post()
  create(@Body() body: { revealPartners?: unknown } = {}): { id: string } {
    return { id: this.rooms.create({ revealPartners: body?.revealPartners === true }).id };
  }

  @Get(':id')
  info(@Param('id') id: string): { id: string; status: string; seatsTaken: number } {
    const room = this.rooms.get(id);
    return {
      id: room.id,
      status: room.status,
      seatsTaken: room.players.filter((p) => p !== null).length,
    };
  }
}
