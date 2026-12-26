'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from './socket';
import { sfx } from './sound';
import type { BidAction, BotLevel, RoomView, Seat } from './types';

export interface Emote {
  id: string;
  seat: Seat | null;
  emoji: string;
}

const NAME_KEY = 'kop-name';
const tokenKey = (roomId: string) => `kop-token-${roomId}`;

/**
 * Connects to a table, joins with the stored name and token, and exposes the player's view and actions.
 * Reconnects automatically: the server recognises the player by token.
 */
export function useRoom(roomId: string) {
  const [view, setView] = useState<RoomView | null>(null);
  const [seat, setSeat] = useState<Seat | null | undefined>(undefined); // undefined: not joined yet
  const [error, setError] = useState<string | null>(null);
  const [name, setNameState] = useState<string | null>(null);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [emotes, setEmotes] = useState<Emote[]>([]);

  const doJoin = useCallback(
    (playerName: string) => {
      const s = getSocket();
      const token = localStorage.getItem(tokenKey(roomId)) ?? undefined;
      s.emit('room:join', { roomId, name: playerName, token });
    },
    [roomId],
  );

  useEffect(() => {
    const s = getSocket();
    const stored = localStorage.getItem(NAME_KEY);
    setNameState(stored);

    const onState = (v: RoomView) => setView(v);
    const onJoined = (data: { roomId: string; seat: Seat | null; token: string | null }) => {
      if (data.token) localStorage.setItem(tokenKey(roomId), data.token);
      setSeat(data.seat);
    };
    const onError = (data: { message: string }) => {
      setError(data.message);
      if (errorTimer.current) clearTimeout(errorTimer.current);
      errorTimer.current = setTimeout(() => setError(null), 5000);
    };
    const onEmote = (e: Emote) => {
      setEmotes((list) => [...list.slice(-5), e]);
      sfx.emote();
      setTimeout(() => setEmotes((list) => list.filter((x) => x.id !== e.id)), 2800);
    };
    s.on('room:emote', onEmote);
    const onConnect = () => {
      const n = localStorage.getItem(NAME_KEY);
      if (n) doJoin(n);
    };

    s.on('room:state', onState);
    s.on('room:joined', onJoined);
    s.on('room:error', onError);
    s.on('connect', onConnect);
    if (s.connected && stored) doJoin(stored);

    return () => {
      s.off('room:state', onState);
      s.off('room:joined', onJoined);
      s.off('room:error', onError);
      s.off('room:emote', onEmote);
      s.off('connect', onConnect);
    };
  }, [roomId, doJoin]);

  const join = useCallback(
    (playerName: string) => {
      const clean = playerName.trim().slice(0, 20);
      if (!clean) return;
      localStorage.setItem(NAME_KEY, clean);
      setNameState(clean);
      doJoin(clean);
    },
    [doJoin],
  );

  const emit = useCallback((event: string, payload?: unknown) => {
    getSocket().emit(event, payload);
  }, []);

  return {
    view,
    seat,
    emotes,
    emote: (emoji: string) => emit('room:emote', { emoji }),
    name,
    error,
    join,
    start: () => emit('room:start'),
    setStake: (stake: number) => emit('room:stake', { stake }),
    bid: (action: BidAction) => emit('game:bid', { action }),
    play: (cardId: string) => emit('game:play', { cardId }),
    next: () => emit('game:next'),
    penalty: (offender: Seat) => emit('game:penalty', { offender }),
    addBot: (seat: number, level: BotLevel) => emit('room:addBot', { seat, level }),
    removeBot: (seat: number) => emit('room:removeBot', { seat }),
    fillBots: (level: BotLevel) => emit('room:fillBots', { level }),
  };
}
