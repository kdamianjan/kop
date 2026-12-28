'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from './socket';
import { sfx } from './sound';
import { safeGet, safeSet } from './storage';
import type { BidAction, BotLevel, RoomView, Seat } from './types';

export interface Emote {
  id: string;
  seat: Seat | null;
  emoji: string;
}

/**
 * Only a random seat token is stored per table (so a reload can get back to the same seat).
 * The name is never stored: it is typed every time and kept in memory for this page only.
 */
const tokenKey = (roomId: string) => `kop-token-${roomId}`;

/**
 * Connects to a table, joins with the typed name, and exposes the player's view and actions.
 * On a dropped connection it rejoins with the same name and token.
 */
export function useRoom(roomId: string) {
  const [view, setView] = useState<RoomView | null>(null);
  const [seat, setSeat] = useState<Seat | null | undefined>(undefined); // undefined: not joined yet
  const [error, setError] = useState<string | null>(null);
  const [name, setNameState] = useState<string | null>(null);
  const [emotes, setEmotes] = useState<Emote[]>([]);
  const errorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Name of the join in progress (until the server accepts it) and of the joined player (in memory only).
  const pendingName = useRef<string | null>(null);
  const joinedName = useRef<string | null>(null);

  const doJoin = useCallback(
    (playerName: string) => {
      const s = getSocket();
      const token = safeGet(tokenKey(roomId)) ?? undefined;
      s.emit('room:join', { roomId, name: playerName, token });
    },
    [roomId],
  );

  useEffect(() => {
    const s = getSocket();

    const onState = (v: RoomView) => setView(v);
    const onJoined = (data: { roomId: string; seat: Seat | null; token: string | null }) => {
      if (data.token) safeSet(tokenKey(roomId), data.token);
      setSeat(data.seat);
      if (pendingName.current) {
        joinedName.current = pendingName.current;
        setNameState(pendingName.current);
        pendingName.current = null;
      }
    };
    const showError = (message: string) => {
      setError(message);
      if (errorTimer.current) clearTimeout(errorTimer.current);
      errorTimer.current = setTimeout(() => setError(null), 6000);
    };
    const onError = (data: { message: string }) => {
      // A refused join keeps the join form open, with the reason shown there.
      if (pendingName.current) {
        pendingName.current = null;
        setNameState(null);
      }
      showError(data.message);
    };
    const onEmote = (e: Emote) => {
      setEmotes((list) => [...list.slice(-5), e]);
      sfx.emote();
      setTimeout(() => setEmotes((list) => list.filter((x) => x.id !== e.id)), 2800);
    };
    const onConnect = () => {
      // Reconnect after a network drop: rejoin with the name already typed on this page.
      if (joinedName.current) doJoin(joinedName.current);
    };

    s.on('room:state', onState);
    s.on('room:joined', onJoined);
    s.on('room:error', onError);
    s.on('room:emote', onEmote);
    s.on('connect', onConnect);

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
      const clean = playerName.trim().replace(/\s+/g, ' ').slice(0, 20);
      if (clean.length < 2) {
        setError('Imię musi mieć co najmniej 2 znaki.');
        return;
      }
      pendingName.current = clean;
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
    chat: (text: string) => emit('room:chat', { text }),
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
