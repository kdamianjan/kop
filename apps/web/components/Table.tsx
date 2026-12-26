'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import type { RoomView, Seat, TrickView } from '@/lib/types';
import { GAME_NAME } from '@/lib/types';
import { CardBack, CardView } from './CardView';

const POSITIONS = ['bottom', 'left', 'top', 'right'] as const;
type Pos = (typeof POSITIONS)[number];

/** Vector from the table centre to a player's side, in px. Used for the fly-in and collect animations. */
const OFFSET: Record<Pos, [number, number]> = {
  bottom: [0, 190],
  left: [-250, 0],
  top: [0, -170],
  right: [250, 0],
};
/** How long the last trick stays on the table before it is swept to its winner. */
export const SWEEP_MS = 1800;
const TILT = [-5, 4, -3, 6];

/** Maps a seat to a screen position relative to the viewer (viewer is always at the bottom). */
function positionOf(seat: number, you: Seat | null): Pos {
  const base = you ?? 0;
  return POSITIONS[(seat - base + 4) % 4];
}

function trickStyle(seatPos: Pos, winnerPos: Pos | null, i: number): React.CSSProperties {
  const [sx, sy] = OFFSET[seatPos];
  const [wx, wy] = winnerPos ? OFFSET[winnerPos] : [0, 0];
  return {
    ['--sx' as string]: `${sx}px`,
    ['--sy' as string]: `${sy}px`,
    ['--wx' as string]: `${wx}px`,
    ['--wy' as string]: `${wy}px`,
    ['--rot' as string]: `${TILT[i % TILT.length]}deg`,
  };
}

export function Table({
  view,
  onPlay,
  onHistory,
}: {
  view: RoomView;
  onPlay: (cardId: string) => void;
  onHistory: (seat: Seat | null) => void;
}) {
  const you = view.you;
  const playable = new Set(view.legalCards);
  const contractText = view.contract
    ? `${GAME_NAME[view.contract.kind as keyof typeof GAME_NAME] ?? view.contract.kind}${
        view.contract.level > 0 ? ` · ${['', 'kontra', 'rej', 'bok'][view.contract.level]}` : ''
      }`
    : view.phase === 'bidding'
      ? 'Licytacja'
      : '';

  // The last completed trick stays on the table for a moment, then slides to its winner.
  const [sweep, setSweep] = useState<TrickView | null>(null);
  const seen = useRef(view.tricks.length);
  useLayoutEffect(() => {
    const count = view.tricks.length;
    if (count < seen.current) {
      // A new deal started: nothing to sweep.
      seen.current = count;
      setSweep(null);
      return;
    }
    if (count > seen.current && count > 0) {
      seen.current = count;
      setSweep(view.tricks[count - 1]);
      const id = setTimeout(() => setSweep(null), SWEEP_MS);
      return () => clearTimeout(id);
    }
    seen.current = count;
  }, [view.tricks]);

  const shown = sweep
    ? sweep.plays.map((p) => ({ seat: p.seat, cardId: p.cardId }))
    : view.trick;
  const sweepWinner = sweep ? positionOf(sweep.winner, you) : null;
  const dealKey = `${view.round}.${view.dealIndex}`;
  const trickNo = Math.min(view.tricks.length + 1, 4);
  const hasHistory = view.tricks.length > 0 || view.lastDeal !== null;

  return (
    <div className="table-wrap">
      <div className="felt">
        {view.seats.map((info, seat) => {
          const pos = positionOf(seat, you);
          const isTurn = view.turn === seat;
          const note = view.notes[seat];
          return (
            <div key={seat} className={`seat seat-${pos} ${isTurn ? 'seat-turn' : ''}`}>
              <div className="seat-name">
                {info?.name ?? `Miejsce ${seat + 1}`}
                {you === seat && <span className="tag">Ty</span>}
                {view.dealer === seat && <span className="tag tag-dealer" title="Rozdający">R</span>}
                {info?.bot && <span className="tag tag-bot" title="Komputer">bot</span>}
                {info && !info.bot && !info.connected && <span className="tag tag-off">offline</span>}
              </div>
              {note && (
                <div className="bubble" role="status">
                  {note}
                </div>
              )}
              {view.phase !== 'lobby' && (
                <button
                  type="button"
                  className="pile-btn"
                  onClick={() => onHistory(seat as Seat)}
                  title="Zobacz lewy zebrane przez tego gracza"
                >
                  lewy: {view.tricksWon[seat] ?? 0}
                </button>
              )}
              {you !== seat && view.phase !== 'lobby' && (
                <div className="backs" aria-label={`${view.handCounts[seat] ?? 0} kart`}>
                  {Array.from({ length: view.handCounts[seat] ?? 0 }).map((_, i) => (
                    <CardBack key={i} />
                  ))}
                </div>
              )}
            </div>
          );
        })}

        <div className="center">
          {contractText && (
            <div className="contract-banner" role="status">
              {contractText}
              {view.contract?.teams && view.contract.kind !== 'zwykla' && (
                <span className="teams">
                  {' '}
                  · drużyna: {view.contract.teams.map((s) => view.seats[s]?.name ?? `M${s + 1}`).join(' i ')}
                </span>
              )}
            </div>
          )}
          {view.phase === 'playing' && (
            <div className="trick-counter">
              lewa {trickNo} z 4
            </div>
          )}
          <div className="trick" aria-live="polite">
            {shown.map((p, i) => {
              const seatPos = positionOf(p.seat, you);
              const sweeping = sweep !== null;
              return (
                <div
                  key={`${dealKey}-${sweeping ? 'sweep' : 'live'}-${p.cardId}`}
                  className={`trick-card trick-${seatPos} ${sweeping ? `sweep sweep-to-${sweepWinner}` : ''}`}
                  style={trickStyle(seatPos, sweepWinner, i)}
                >
                  <CardView id={p.cardId} size="sm" />
                </div>
              );
            })}
          </div>
          {hasHistory && (
            <button type="button" className="history-btn" onClick={() => onHistory(null)}>
              Historia rozdania
            </button>
          )}
        </div>

        {you !== null && view.phase !== 'lobby' && (
          <div className="hand" aria-label="Twoje karty">
            {view.hand.map((id, i) => (
              <div
                key={`${dealKey}-${id}`}
                className="hand-card"
                style={{ ['--i' as string]: `${i * 70}ms` }}
              >
                <CardView
                  id={id}
                  selectable={playable.has(id) && !sweep}
                  dimmed={view.phase === 'playing' && !playable.has(id)}
                  onClick={() => onPlay(id)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
