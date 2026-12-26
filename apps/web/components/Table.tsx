'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Emote } from '@/lib/useRoom';
import type { RoomView, Seat, TrickView } from '@/lib/types';
import { GAME_NAME } from '@/lib/types';
import { sfx } from '@/lib/sound';
import { CardBack, CardView } from './CardView';

const POSITIONS = ['bottom', 'left', 'top', 'right'] as const;
type Pos = (typeof POSITIONS)[number];

/** Where a player's cards land on the table (relative to the centre), in px. */
const LANDING: Record<Pos, [number, number]> = {
  bottom: [0, 52],
  left: [-78, 0],
  top: [0, -52],
  right: [78, 0],
};
/** Where the cards start and end when a trick is taken: the player's own side of the table. */
const FAR: Record<Pos, [number, number]> = {
  bottom: [0, 190],
  left: [-260, 0],
  top: [0, -170],
  right: [260, 0],
};
/** How long the finished trick stays visible before it is swept to its winner. */
export const SWEEP_MS = 1800;
const TILT = [-5, 4, -3, 6];

/** Maps a seat to a screen position relative to the viewer (viewer is always at the bottom). */
function positionOf(seat: number, you: Seat | null): Pos {
  const base = you ?? 0;
  return POSITIONS[(seat - base + 4) % 4];
}

function trickStyle(seatPos: Pos, winnerPos: Pos | null, i: number): React.CSSProperties {
  const [sx, sy] = FAR[seatPos];
  const [fx, fy] = LANDING[seatPos];
  const [wx, wy] = winnerPos ? FAR[winnerPos] : [0, 0];
  return {
    ['--sx' as string]: `${sx}px`,
    ['--sy' as string]: `${sy}px`,
    ['--fx' as string]: `${fx}px`,
    ['--fy' as string]: `${fy}px`,
    ['--wx' as string]: `${wx}px`,
    ['--wy' as string]: `${wy}px`,
    ['--rot' as string]: `${TILT[i % TILT.length]}deg`,
  };
}

/** Cards a player has taken in the given tricks (face up, in the order they were won). */
function takenBy(tricks: TrickView[], seat: number): { cards: string[]; points: number } {
  const won = tricks.filter((t) => t.winner === seat);
  return {
    cards: won.flatMap((t) => t.plays.map((p) => p.cardId)),
    points: won.reduce((sum, t) => sum + t.points, 0),
  };
}

export function Table({
  view,
  onPlay,
  onHistory,
  emotes,
}: {
  view: RoomView;
  onPlay: (cardId: string) => void;
  onHistory: (seat: Seat | null) => void;
  emotes: Emote[];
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
  // Keyed on the count only: the view object is replaced on every update, which must not cancel the timer.
  const [sweep, setSweep] = useState<TrickView | null>(null);
  const seenTricks = useRef(view.tricks.length);
  const sweepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const tricksCount = view.tricks.length;
  useLayoutEffect(() => {
    if (tricksCount < seenTricks.current) {
      seenTricks.current = tricksCount;
      setSweep(null);
      return;
    }
    if (tricksCount > seenTricks.current && tricksCount > 0) {
      setSweep(view.tricks[tricksCount - 1]);
      clearTimeout(sweepTimer.current);
      sweepTimer.current = setTimeout(() => setSweep(null), SWEEP_MS);
    }
    seenTricks.current = tricksCount;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tricksCount]);
  useEffect(() => () => clearTimeout(sweepTimer.current), []);

  // Clicking a card that cannot be played explains why, instead of doing nothing.
  const [hint, setHint] = useState<string | null>(null);
  useEffect(() => {
    if (!hint) return;
    const id = setTimeout(() => setHint(null), 2600);
    return () => clearTimeout(id);
  }, [hint]);
  const onCardClick = (id: string) => {
    if (playable.has(id)) {
      onPlay(id);
      return;
    }
    if (view.phase !== 'playing') setHint('Teraz nie ma gry kartą.');
    else if (view.turn !== you) setHint('Czekaj na swoją kolej.');
    else setHint('Tej karty nie zagrasz teraz. Musisz dołożyć do koloru, jeśli możesz.');
  };

  // Sounds: a card on the table, a trick taken, a bid announced, a new deal dealt.
  const dealKey = `${view.round}.${view.dealIndex}`;
  const played = view.tricks.length * 4 + view.trick.length;
  const bidCount = view.notes.filter(Boolean).length;
  const seenSounds = useRef({ played, tricks: view.tricks.length, bids: bidCount, deal: dealKey });
  useLayoutEffect(() => {
    const prev = seenSounds.current;
    if (played > prev.played) sfx.card();
    if (view.tricks.length > prev.tricks && view.tricks.length > 0) sfx.win();
    if (bidCount > prev.bids) sfx.bid();
    if (dealKey !== prev.deal && view.phase === 'bidding') sfx.deal();
    seenSounds.current = { played, tricks: view.tricks.length, bids: bidCount, deal: dealKey };
  }, [played, view.tricks.length, bidCount, dealKey, view.phase]);

  const shown = sweep ? sweep.plays.map((p) => ({ seat: p.seat, cardId: p.cardId })) : view.trick;
  const sweepWinnerPos = sweep ? positionOf(sweep.winner, you) : null;
  const trickNo = Math.min(view.tricks.length + 1, 4);
  const hasHistory = view.tricks.length > 0 || view.lastDeal !== null;

  // Piles: the current deal while it runs, the previous deal once it is over.
  const pileTricks = view.phase === 'between' ? (view.lastDeal?.tricks ?? []) : view.tricks;
  const pileLabel = view.phase === 'between' ? 'w poprzednim rozdaniu' : 'w tym rozdaniu';

  return (
    <div className="table-wrap">
      <div className="felt">
        {view.seats.map((info, seat) => {
          const pos = positionOf(seat, you);
          const isTurn = view.turn === seat;
          const note = view.notes[seat];
          const won = takenBy(pileTricks, seat);
          const isSweepWinner = sweep !== null && sweep.winner === seat;
          return (
            <div
              key={seat}
              className={`seat seat-${pos} ${isTurn ? 'seat-turn' : ''} ${isSweepWinner ? 'seat-winner' : ''}`}
            >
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
              {isSweepWinner && <span className="pts-float">+{sweep!.points}</span>}
              {emotes
                .filter((e) => e.seat === seat)
                .map((e) => (
                  <span key={e.id} className="emote">
                    {e.emoji}
                  </span>
                ))}
              {view.phase !== 'lobby' && (
                <button
                  type="button"
                  className="pile-btn"
                  onClick={() => onHistory(seat as Seat)}
                  title={`Lewy zebrane przez tego gracza ${pileLabel}`}
                >
                  lewy: {view.phase === 'between' ? won.cards.length / 4 : view.tricksWon[seat] ?? 0}
                  {won.cards.length > 0 && <span className="pile-pts"> · {won.points} pkt</span>}
                </button>
              )}
              {won.cards.length > 0 && (
                <div className="won-pile" aria-label={`Zdobyte karty ${pileLabel}: ${won.cards.length}`}>
                  {won.cards.map((id, i) => (
                    <span key={`${id}-${i}`} className="won-card" style={{ ['--k' as string]: i }}>
                      <CardView id={id} size="xs" />
                    </span>
                  ))}
                </div>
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
          {view.phase === 'playing' && <div className="trick-counter">lewa {trickNo} z 4</div>}
          <div className="trick" aria-live="polite">
            {view.phase === 'bidding' && shown.length === 0 && (
              <div className="deck" aria-hidden="true">
                <CardBack size="md" />
                <CardBack size="md" />
                <CardBack size="md" />
              </div>
            )}
            {shown.map((p, i) => {
              const seatPos = positionOf(p.seat, you);
              const sweeping = sweep !== null;
              return (
                <div
                  key={`${dealKey}-${sweeping ? 'sweep' : 'live'}-${p.cardId}`}
                  className={`trick-card trick-${seatPos} ${sweeping ? `sweep sweep-to-${sweepWinnerPos}` : ''}`}
                  style={trickStyle(seatPos, sweepWinnerPos, i)}
                >
                  <CardView id={p.cardId} size="sm" />
                </div>
              );
            })}
          </div>
          {emotes
            .filter((e) => e.seat === null)
            .map((e) => (
              <span key={e.id} className="emote emote-center">
                {e.emoji}
              </span>
            ))}
          {hasHistory && (
            <button type="button" className="history-btn" onClick={() => onHistory(null)}>
              Historia rozdania
            </button>
          )}
        </div>

        {you !== null && view.phase !== 'lobby' && (
          <div className="hand" aria-label="Twoje karty">
            {hint && (
              <div className="table-hint" role="status">
                {hint}
              </div>
            )}
            {view.hand.map((id, i) => (
              <div key={`${dealKey}-${id}`} className="hand-card" style={{ ['--i' as string]: `${i * 70}ms` }}>
                <CardView
                  id={id}
                  selectable={playable.has(id)}
                  dimmed={view.phase === 'playing' && !playable.has(id)}
                  onClick={() => onCardClick(id)}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
