'use client';

import type { RoomView, Seat } from '@/lib/types';

export function Scoreboard({
  view,
  onPenalty,
}: {
  view: RoomView;
  onPenalty: (offender: Seat) => void;
}) {
  const names = view.seats.map((s, i) => s?.name ?? `Miejsce ${i + 1}`);
  const canPenalize = view.you !== null && view.status === 'playing';
  const r = view.lastResult;

  return (
    <aside className="panel scoreboard" aria-label="Wyniki">
      <h2>Wyniki</h2>
      <p className="muted small">
        Stawka: {view.stake} żetonów za punkt · runda {view.round + 1} z 5 · rozdanie {view.dealIndex + 1} z 32
      </p>
      <table>
        <thead>
          <tr>
            <th>Gracz</th>
            <th title="Żetony">Żetony</th>
            <th title="Punkty małe w tej rundzie">Runda</th>
            <th title="Punkty małe w całej grze">Razem</th>
            <th title="Punkty duże (4-3-2-1 za miejsca w rundzie)">Duże</th>
          </tr>
        </thead>
        <tbody>
          {names.map((n, i) => (
            <tr key={i}>
              <td>{n}</td>
              <td className="num">{view.chips[i] ?? '-'}</td>
              <td className="num">{view.roundSmall[i] ?? 0}</td>
              <td className="num">{view.totalSmall[i] ?? 0}</td>
              <td className="num">{view.totalBig[i] ?? 0}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {r && (
        <div className="last-result">
          <strong>Ostatnie rozdanie:</strong> wygrała{' '}
          {r.winner === 'A' ? 'pierwsza strona' : 'druga strona'}
          {r.boki && ' (boki 52:52)'}, punkty {r.pointsA} : {r.pointsB}, mnożnik {r.value}.
        </div>
      )}

      {canPenalize && (
        <details className="penalty">
          <summary>Zgłoś naruszenie zasad</summary>
          <p className="small muted">
            Kara: -15 pkt małych dla gracza, po +5 dla każdego z pozostałych. Używaj tylko przy jasnym
            przewinieniu.
          </p>
          <div className="penalty-buttons">
            {names.map((n, i) =>
              view.seats[i] ? (
                <button
                  key={i}
                  type="button"
                  className="btn btn-danger"
                  onClick={() => {
                    if (window.confirm(`Ukarać ${n} karą -15 pkt?`)) onPenalty(i as Seat);
                  }}
                >
                  {n}
                </button>
              ) : null,
            )}
          </div>
        </details>
      )}
    </aside>
  );
}
