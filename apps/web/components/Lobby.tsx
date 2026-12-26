'use client';

import { useState } from 'react';
import type { RoomView } from '@/lib/types';

export function Lobby({
  view,
  onStart,
  onStake,
}: {
  view: RoomView;
  onStart: () => void;
  onStake: (stake: number) => void;
}) {
  const [copied, setCopied] = useState(false);
  const filled = view.seats.filter(Boolean).length;
  const link = typeof window !== 'undefined' ? window.location.href : '';

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="panel lobby">
      <h2>Stół oczekuje na graczy</h2>
      <p>
        Wyślij ten link przyjaciołom. Gra wymaga czterech osób. Obecnie: <strong>{filled}/4</strong>.
      </p>

      <div className="invite">
        <code>{link}</code>
        <button type="button" className="btn btn-gold" onClick={copy}>
          {copied ? 'Skopiowano' : 'Kopiuj link'}
        </button>
      </div>

      <ul className="seat-list">
        {view.seats.map((s, i) => (
          <li key={i} className={s ? 'taken' : 'free'}>
            <span className="seat-number">{i + 1}</span>
            {s ? s.name : 'wolne miejsce'}
            {view.you === i && <span className="tag">Ty</span>}
          </li>
        ))}
      </ul>

      <label className="stake">
        Stawka (żetony za punkt):
        <input
          type="number"
          min={1}
          max={100}
          value={view.stake}
          onChange={(e) => onStake(Number(e.target.value))}
          disabled={view.you === null}
        />
      </label>
      <p className="muted small">Każdy zaczyna z 1000 żetonów. Wynik gry zmienia ich liczbę.</p>

      {view.you !== null && (
        <button type="button" className="btn btn-gold btn-large" disabled={filled < 4} onClick={onStart}>
          {filled < 4 ? 'Czekamy na graczy' : 'Rozpocznij grę'}
        </button>
      )}
      {view.you === null && <p className="muted">Oglądasz stół. Miejsca są już zajęte.</p>}
    </section>
  );
}
