'use client';

import { useState } from 'react';
import type { BotLevel, RoomView } from '@/lib/types';
import { BOT_LABEL } from '@/lib/types';

const LEVELS: BotLevel[] = ['easy', 'medium', 'hard'];

export function Lobby({
  view,
  onStart,
  onStake,
  onAddBot,
  onRemoveBot,
  onFillBots,
}: {
  view: RoomView;
  onStart: () => void;
  onStake: (stake: number) => void;
  onAddBot: (seat: number, level: BotLevel) => void;
  onRemoveBot: (seat: number) => void;
  onFillBots: (level: BotLevel) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [level, setLevel] = useState<BotLevel>('medium');
  const filled = view.seats.filter(Boolean).length;
  const humans = view.seats.filter((s) => s && !s.bot).length;
  const link = typeof window !== 'undefined' ? window.location.href : '';
  const seated = view.you !== null;

  const copy = async () => {
    await navigator.clipboard.writeText(link);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const canStart = filled === 4 && humans >= 1;

  return (
    <section className="panel lobby">
      <h2>Stół przed grą</h2>
      <p>
        Wyślij link znajomym albo dodaj komputerowych graczy (botów). Gra wymaga czterech osób, a przynajmniej
        jedna musi być człowiekiem. Obecnie: <strong>{filled}/4</strong> (ludzi: {humans}).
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
            <span className="seat-label">
              {s ? s.name : 'wolne miejsce'}
              {view.you === i && <span className="tag">Ty</span>}
              {s?.bot && <span className="tag tag-bot">bot</span>}
            </span>
            {seated && s?.bot && (
              <button type="button" className="btn btn-ghost btn-small" onClick={() => onRemoveBot(i)}>
                Usuń bota
              </button>
            )}
            {seated && !s && (
              <button type="button" className="btn btn-ghost btn-small" onClick={() => onAddBot(i, level)}>
                Dodaj bota ({BOT_LABEL[level]})
              </button>
            )}
          </li>
        ))}
      </ul>

      {seated && filled < 4 && (
        <div className="bot-controls">
          <span className="small muted">Poziom botów:</span>
          <div className="level-picker" role="radiogroup" aria-label="Poziom bota">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={level === l}
                className={`btn btn-small ${level === l ? 'btn-gold' : 'btn-ghost'}`}
                onClick={() => setLevel(l)}
              >
                {BOT_LABEL[l]}
              </button>
            ))}
          </div>
          <button type="button" className="btn btn-gold btn-small" onClick={() => onFillBots(level)}>
            Uzupełnij wolne miejsca botami
          </button>
        </div>
      )}

      <label className="stake">
        Stawka (żetony za punkt):
        <input
          type="number"
          min={1}
          max={100}
          value={view.stake}
          onChange={(e) => onStake(Number(e.target.value))}
          disabled={!seated}
        />
      </label>
      <p className="muted small">Każdy zaczyna z 1000 żetonów. Wynik gry zmienia ich liczbę.</p>

      {seated && (
        <button type="button" className="btn btn-gold btn-large" disabled={!canStart} onClick={onStart}>
          {filled < 4
            ? 'Czekamy na graczy'
            : humans < 1
              ? 'Potrzebny jest co najmniej jeden człowiek'
              : 'Rozpocznij grę'}
        </button>
      )}
      {!seated && <p className="muted">Oglądasz stół. Miejsca są już zajęte.</p>}
    </section>
  );
}
