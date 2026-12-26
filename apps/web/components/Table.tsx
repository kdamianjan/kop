'use client';

import type { RoomView, Seat } from '@/lib/types';
import { GAME_NAME } from '@/lib/types';
import { CardBack, CardView } from './CardView';

const POSITIONS = ['bottom', 'left', 'top', 'right'] as const;

/** Maps a seat to a screen position relative to the viewer (viewer is always at the bottom). */
function positionOf(seat: number, you: Seat | null): (typeof POSITIONS)[number] {
  const base = you ?? 0;
  return POSITIONS[(seat - base + 4) % 4];
}

export function Table({ view, onPlay }: { view: RoomView; onPlay: (cardId: string) => void }) {
  const you = view.you;
  const playable = new Set(view.legalCards);
  const contractText = view.contract
    ? `${GAME_NAME[view.contract.kind]}${view.contract.level > 0 ? ` · ${['', 'kontra', 'rej', 'bok'][view.contract.level]}` : ''}`
    : view.phase === 'bidding'
      ? 'Licytacja'
      : '';

  return (
    <div className="table-wrap">
      <div className="felt">
        {view.seats.map((info, seat) => {
          const pos = positionOf(seat, you);
          const isTurn = view.turn === seat;
          return (
            <div key={seat} className={`seat seat-${pos} ${isTurn ? 'seat-turn' : ''}`}>
              <div className="seat-name">
                {info?.name ?? `Miejsce ${seat + 1}`}
                {you === seat && <span className="tag">Ty</span>}
                {view.dealer === seat && <span className="tag tag-dealer" title="Rozdający">R</span>}
                {info?.bot && <span className="tag tag-bot" title="Komputer">bot</span>}
                {info && !info.bot && !info.connected && <span className="tag tag-off">offline</span>}
              </div>
              <div className="seat-meta">
                {view.phase !== 'lobby' && <span>lewy: {view.tricksWon[seat] ?? 0}</span>}
              </div>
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
          <div className="trick">
            {view.trick.map((p) => (
              <div key={p.cardId} className={`trick-card trick-${positionOf(p.seat, you)}`}>
                <CardView id={p.cardId} size="sm" />
              </div>
            ))}
          </div>
        </div>

        {you !== null && view.phase !== 'lobby' && (
          <div className="hand" aria-label="Twoje karty">
            {view.hand.map((id) => (
              <div key={id} className="hand-card">
                <CardView
                  id={id}
                  selectable={playable.has(id)}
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
