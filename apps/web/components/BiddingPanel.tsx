'use client';

import type { BidAction, RoomView } from '@/lib/types';

const HELP: Record<string, string> = {
  pass: 'Nie zgłaszasz gry w tej kolejce.',
  wesele: 'Masz obie czarne damy: bierzesz partnera (właściciela najwyższego waleta, którego nie masz).',
  zolo: 'Grasz sam przeciwko trzem pozostałym. Musisz zdobyć co najmniej 53 punkty.',
  zoloDu: 'Grasz sam i musisz wziąć wszystkie cztery lewy. Najmocniejsza zapowiedź.',
  kontra: 'Podwajasz stawkę. Przeciwna strona może zareagować rejem.',
  rej: 'Kolejne podwojenie stawki.',
  bok: 'Najwyższe podwojenie.',
};

function label(action: BidAction, level: number): { text: string; help: string } {
  if (action.type === 'pass') return { text: 'Pas', help: HELP.pass };
  if (action.type === 'declare') {
    const text = action.kind === 'wesele' ? 'Wesele' : action.kind === 'zolo' ? 'Zolo' : 'Zolo Du';
    return { text, help: HELP[action.kind === 'zoloDu' ? 'zoloDu' : action.kind] };
  }
  const names = ['Kontra', 'Rej', 'Bok'];
  const text = names[level] ?? 'Podwój';
  return { text, help: HELP[text.toLowerCase()] ?? '' };
}

export function BiddingPanel({ view, onBid }: { view: RoomView; onBid: (a: BidAction) => void }) {
  if (view.phase !== 'bidding' || view.turn !== view.you) return null;
  const level = view.contract?.level ?? 0;
  return (
    <div className="bidding" role="group" aria-label="Licytacja">
      <div className="bidding-title">Twoja licytacja</div>
      <div className="bidding-buttons">
        {view.legalBids.map((action, i) => {
          const { text, help } = label(action, level);
          const danger = action.type === 'pass';
          return (
            <button
              key={`${action.type}-${i}`}
              type="button"
              className={`btn ${danger ? 'btn-ghost' : 'btn-gold'}`}
              title={help}
              onClick={() => onBid(action)}
            >
              {text}
            </button>
          );
        })}
      </div>
      <p className="muted small">Najedź na przycisk, aby zobaczyć, co oznacza.</p>
    </div>
  );
}
