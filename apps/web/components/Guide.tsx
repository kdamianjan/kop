'use client';

import type { RoomView } from '@/lib/types';

/** Short, contextual hint for beginners: says what to do now. */
export function Guide({ view }: { view: RoomView }) {
  const who = (s: number | null) => (s === null ? '' : view.seats[s]?.name ?? `miejsce ${s + 1}`);
  let text: string;
  let tone: 'info' | 'action' = 'info';

  if (view.status === 'finished') {
    text = 'Gra zakończona. Sprawdź tabelę wyników poniżej.';
  } else if (view.status === 'lobby') {
    text = 'Poczekaj, aż wszyscy dołączą, potem rozpocznijcie grę.';
  } else if (view.phase === 'bidding') {
    if (view.turn === view.you) {
      text = 'Twoja kolej w licytacji. Jeśli nie masz mocnych kart, wybierz Pas.';
      tone = 'action';
    } else {
      text = `Licytuje ${who(view.turn)}.`;
    }
  } else if (view.phase === 'playing') {
    if (view.turn === view.you) {
      text = 'Twoja kolej. Kliknij podświetloną kartę, aby ją zagrać. Musisz dołożyć do koloru, jeśli możesz.';
      tone = 'action';
    } else {
      text = `Gra ${who(view.turn)}.`;
    }
  } else if (view.phase === 'between') {
    text = 'Rozdanie zakończone. Zobacz podsumowanie: kto co wziął i dlaczego taki wynik. Dalej ruszy po chwili albo kliknij „Dalej”.';
    tone = 'action';
  } else {
    text = '';
  }

  return (
    <div className={`guide guide-${tone}`} role="status">
      <span className="guide-icon" aria-hidden="true">
        {tone === 'action' ? '👉' : 'ℹ️'}
      </span>
      {text}
    </div>
  );
}
