'use client';

import { io, Socket } from 'socket.io-client';

/** Empty in production (same origin as the API). Set NEXT_PUBLIC_API_URL when running `next dev`. */
const API_URL = process.env.NEXT_PUBLIC_API_URL || undefined;

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_URL, { path: '/socket.io', transports: ['websocket', 'polling'] });
  }
  return socket;
}

export async function createTable(revealPartners = false): Promise<string> {
  const res = await fetch(`${API_URL ?? ''}/api/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ revealPartners }),
  });
  if (!res.ok) throw new Error('Nie udało się utworzyć stołu');
  const data = (await res.json()) as { id: string };
  return data.id;
}
