// One human plays a full league (5 x 32 deals) against three hard bots. Bots act on their own.
// Usage: node scripts/smoke-bots.mjs http://localhost:4000
import { io } from 'socket.io-client';

const base = process.argv[2] ?? 'http://localhost:4000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { id: roomId } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();

const socket = io(base, { path: '/socket.io', transports: ['websocket'], forceNew: true });
let view = null;
let seat = null;
const errors = [];
let version = 0;
socket.on('room:state', (v) => { view = v; version++; });
socket.on('room:joined', (d) => (seat = d.seat));
socket.on('room:error', (e) => errors.push(e.message));
await new Promise((r) => socket.on('connect', r));

socket.emit('room:join', { roomId, name: 'Ja' });
await sleep(150);
socket.emit('room:fillBots', { level: 'hard' });
await sleep(150);
if (view.seats.filter(Boolean).length !== 4) throw new Error('bots did not fill the table');
socket.emit('room:start');

let moves = 0;
let lastKey = -1;
const deadline = Date.now() + 240_000;
while (Date.now() < deadline && view.status !== 'finished') {
  await sleep(5);
  if (view.phase === 'between') {
    // Human is passive here: the next deal starts by itself (auto-next).
    continue;
  }
  if (view.turn !== seat) continue;
  // Act once per server state: wait for the state that follows our own move.
  if (version === lastKey) continue;
  lastKey = version;
  if (view.phase === 'bidding') {
    const pass = view.legalBids.find((b) => b.type === 'pass');
    socket.emit('game:bid', { action: pass });
    moves++;
  } else if (view.phase === 'playing') {
    const card = view.legalCards[0];
    socket.emit('game:play', { cardId: card });
    moves++;
  }
}

const sum = view.chips.reduce((a, b) => a + b, 0);
console.log({
  status: view.status,
  seatsTaken: view.seats.map((s) => (s ? `${s.name}${s.bot ? ' [bot]' : ''}` : '-')),
  humanMoves: moves,
  chipsSum: sum,
  totalBig: view.totalBig,
  errors: errors.length,
  lastLog: view.log.slice(-2),
});
socket.disconnect();
if (view.status !== 'finished') {
  console.error('GAME DID NOT FINISH');
  process.exit(1);
}
if (sum !== 4000) {
  console.error('CHIPS NOT ZERO-SUM');
  process.exit(1);
}
console.log('OK: human + 3 bots finished a full league; chips zero-sum');
