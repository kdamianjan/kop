'use client';

import { useMemo, useState } from 'react';
import type { RoomView, Seat, TrickView } from '@/lib/types';
import { CardView } from './CardView';

const seatName = (view: RoomView, s: number) => view.seats[s]?.name ?? `Miejsce ${s + 1}`;

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="btn btn-ghost btn-small" onClick={onClose}>
            Zamknij
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** One finished trick: the four cards in play order and who took it. */
function TrickTile({
  view,
  trick,
  number,
  highlight,
}: {
  view: RoomView;
  trick: TrickView;
  number: number;
  highlight: Seat | null;
}) {
  return (
    <div className={`trick-tile ${highlight !== null && trick.winner === highlight ? 'trick-tile-mine' : ''}`}>
      <div className="trick-tile-head">
        <span>Lewa {number}</span>
        <span className="muted small">
          wzięła: <strong>{seatName(view, trick.winner)}</strong> · {trick.points} pkt
        </span>
      </div>
      <div className="mini-row">
        {trick.plays.map((p) => (
          <div key={p.cardId} className={`mini-card ${p.seat === trick.winner ? 'mini-card-win' : ''}`}>
            <CardView id={p.cardId} size="sm" />
            <span className="mini-name">{seatName(view, p.seat)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tricks of the current deal (or of the last finished one), optionally only those won by one player. */
export function HistoryModal({
  view,
  source,
  initialSeat,
  onClose,
}: {
  view: RoomView;
  source: 'current' | 'last';
  initialSeat: Seat | null;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<Seat | null>(initialSeat);
  const tricks = source === 'last' ? (view.lastDeal?.tricks ?? []) : view.tricks;
  const numbered = tricks.map((t, i) => ({ t, n: i + 1 }));
  const visible = filter === null ? numbered : numbered.filter(({ t }) => t.winner === filter);
  const filterPoints = filter === null ? null : visible.reduce((sum, { t }) => sum + t.points, 0);

  return (
    <Modal title={source === 'last' ? 'Historia poprzedniego rozdania' : 'Historia tego rozdania'} onClose={onClose}>
      <p className="muted small">
        Kliknij gracza, żeby zobaczyć tylko lewy, które zebrał. Karty z lew są jawne dla wszystkich.
      </p>
      <div className="seat-tabs" role="group" aria-label="Filtr graczy">
        <button type="button" aria-pressed={filter === null} onClick={() => setFilter(null)}>
          Wszystkie
        </button>
        {view.seats.map((s, i) =>
          s ? (
            <button
              key={i}
              type="button"
              aria-pressed={filter === i}
              onClick={() => setFilter(i as Seat)}
            >
              {s.name} ({view.tricksWon[i] ?? 0})
            </button>
          ) : null,
        )}
      </div>
      {filterPoints !== null && (
        <p className="small">
          Zebrane lewy: {visible.length}, punkty w lewach: <strong>{filterPoints}</strong>
        </p>
      )}
      {visible.length === 0 ? (
        <p className="muted">Brak lew do pokazania.</p>
      ) : (
        <div className="tricks-grid">
          {visible.map(({ t, n }) => (
            <TrickTile key={n} view={view} trick={t} number={n} highlight={filter} />
          ))}
        </div>
      )}
    </Modal>
  );
}

/** Falling confetti for the end of the league. Purely decorative. */
export function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 80 }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.6,
        dur: 2.6 + Math.random() * 2.2,
        color: ['#e7b84f', '#c8362d', '#7fd49a', '#6fa8ff', '#fff4d6'][i % 5],
        drift: (Math.random() - 0.5) * 120,
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            ['--drift' as string]: `${p.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/** Summary after a deal: what happened, who took which trick, and why the result is what it is. */
export function DealSummary({
  view,
  canNext,
  onNext,
  onClose,
}: {
  view: RoomView;
  canNext: boolean;
  onNext: () => void;
  onClose: () => void;
}) {
  const last = view.lastDeal;
  if (!last) return null;
  const r = last.result;
  const teamA = last.teams.map((s) => seatName(view, s)).join(' i ');
  const teamB = view.seats
    .map((_, i) => i as Seat)
    .filter((s) => !last.teams.includes(s))
    .map((s) => seatName(view, s))
    .join(' i ');
  const winnersText = r.winner === 'A' ? teamA : teamB;

  return (
    <Modal title={`Rozdanie ${last.dealIndex + 1} z 32 · podsumowanie`} onClose={onClose}>
      <div className="summary-banner">
        Wygrali: <strong>{winnersText}</strong>
        {r.boki && <span className="tag tag-bok">boki 52:52</span>}
      </div>

      <div className="score-pair">
        <div className="score-box">
          <span className="muted small">Grający</span>
          <strong>{teamA}</strong>
          <span className="score-num">{r.pointsA}</span>
          <span className="muted small">pkt w lewach</span>
        </div>
        <div className="score-box">
          <span className="muted small">Przeciwnicy</span>
          <strong>{teamB}</strong>
          <span className="score-num">{r.pointsB}</span>
          <span className="muted small">pkt w lewach</span>
        </div>
      </div>

      <h3>Dlaczego taka punktacja</h3>
      <ul className="explain">
        {r.explain.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>

      <h3>Rozliczenie</h3>
      <div className="deltas">
        {r.deltas.map((d, s) => (
          <div key={s} className="delta">
            <span>{seatName(view, s)}</span>
            <span className={d > 0 ? 'delta-pos' : d < 0 ? 'delta-neg' : 'muted'}>
              {d > 0 ? '+' : ''}
              {d} pkt
            </span>
            <span className="muted small">
              {d * view.stake > 0 ? '+' : ''}
              {d * view.stake} żetonów
            </span>
          </div>
        ))}
      </div>

      <h3>Lewy tego rozdania</h3>
      <div className="tricks-grid">
        {last.tricks.map((t, i) => (
          <TrickTile key={i} view={view} trick={t} number={i + 1} highlight={null} />
        ))}
      </div>

      {canNext && (
        <div className="summary-actions">
          <button type="button" className="btn btn-gold btn-large" onClick={onNext}>
            Dalej
          </button>
        </div>
      )}
    </Modal>
  );
}
