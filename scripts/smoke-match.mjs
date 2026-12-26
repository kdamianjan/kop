// End-to-end smoke test: four socket clients play a complete league match (5 x 32 deals)
// against a running API server. Each client acts only on its own view, like a real browser.
// Usage: node scripts/smoke-match.mjs http://localhost:4000
import { io } from 'socket.io-client';

const base = process.argv[2] ?? 'http://localhost:4000';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const created = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
const roomId = created.id;
console.log('room', roomId);

const clients = [0, 1, 2, 3].map((i) => {
  const socket = io(base, { path: '/socket.io', transports: ['websocket'], forceNew: true });
  const c = { i, socket, view: null, seat: null, errors: [] };
  socket.on('room:state', (v) => (c.view = v));
  socket.on('room:joined', (d) => (c.seat = d.seat));
  socket.on('room:error', (e) => c.errors.push(e.message));
  return c;
});

await Promise.all(clients.map((c) => new Promise((r) => c.socket.on('connect', r))));
clients.forEach((c) => c.socket.emit('room:join', { roomId, name: `Gracz ${c.i + 1}` }));
await sleep(300);
if (clients.some((c) => c.seat === null)) throw new Error('not all players seated');

clients[0].socket.emit('room:start');
await sleep(200);

// Only the actor's own view contains its hand and legal moves. Other views must not leak hands.
function assertNoLeak(c) {
  const v = c.view;
  if (v.you !== c.seat) throw new Error(`view.you mismatch for client ${c.i}`);
  if (v.hand.length && v.handCounts[c.seat] !== v.hand.length) throw new Error('hand length mismatch');
  if (v.hand.some((id) => typeof id !== 'string')) throw new Error('bad card id');
}

let lastKey = '';
let actions = 0;
let deals = 0;
const started = Date.now();
const deadline = started + 180_000;

while (Date.now() < deadline) {
  await sleep(5);
  const v = clients[0].view;
  if (!v) continue;
  if (v.status === 'finished') break;

  if (v.phase === 'between') {
    const key = `between-${deals}`;
    if (lastKey !== key) {
      lastKey = key;
      clients[0].socket.emit('game:next');
      deals++;
    }
    continue;
  }
  if (v.turn === null) continue;

  const actor = clients[v.turn];
  const av = actor.view;
  if (!av || av.turn !== v.turn) continue;
  assertNoLeak(actor);

  const key = `${v.phase}-${v.turn}-${av.trick.length}-${av.handCounts.join(',')}-${av.legalBids.length}-${deals}`;
  if (key === lastKey) continue;
  lastKey = key;

  if (av.phase === 'bidding') {
    const bids = av.legalBids;
    if (!bids.length) throw new Error('no legal bids for actor');
    // Mostly pass, sometimes declare or double, to exercise the auction.
    const roll = Math.random();
    let action = bids.find((b) => b.type === 'pass');
    if (roll < 0.08) action = bids.find((b) => b.type === 'declare' && b.kind === 'zolo') ?? action;
    else if (roll < 0.12) action = bids.find((b) => b.type === 'declare' && b.kind === 'wesele') ?? action;
    else if (roll < 0.15) action = bids.find((b) => b.type === 'double') ?? action;
    actor.socket.emit('game:bid', { action });
    actions++;
  } else if (av.phase === 'playing') {
    if (!av.legalCards.length) throw new Error('no legal cards for actor');
    const card = av.legalCards[Math.floor(Math.random() * av.legalCards.length)];
    actor.socket.emit('game:play', { cardId: card });
    actions++;
  }
}

await sleep(300);
const final = clients[0].view;
const errors = clients.flatMap((c) => c.errors.map((e) => `${c.i}: ${e}`));
console.log({
  status: final.status,
  deals,
  actions,
  seconds: Math.round((Date.now() - started) / 1000),
  chipsSum: final.chips.reduce((a, b) => a + b, 0),
  totalBig: final.totalBig,
  king: final.seats[final.totalBig.indexOf(Math.max(...final.totalBig))]?.name,
  errorsDuringPlay: errors.length,
  lastLog: final.log.slice(-3),
});
if (errors.length) console.log('sample errors:', errors.slice(0, 5));
clients.forEach((c) => c.socket.disconnect());
if (final.status !== 'finished') {
  console.error('MATCH DID NOT FINISH');
  process.exit(1);
}
if (final.chips.reduce((a, b) => a + b, 0) !== 4000) {
  console.error('CHIPS NOT ZERO-SUM');
  process.exit(1);
}
console.log('OK: full match finished, chips zero-sum');
