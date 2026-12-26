'use client';

import { useState } from 'react';
import { createTable } from '@/lib/socket';

export default function HomePage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [revealPartners, setRevealPartners] = useState(false);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const id = await createTable(revealPartners);
      window.location.href = `/room/?id=${id}`;
    } catch {
      setError('Nie udało się utworzyć stołu. Sprawdź, czy serwer działa.');
      setBusy(false);
    }
  };

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    const id = code.trim().split('id=').pop()?.trim() ?? '';
    if (id) window.location.href = `/room/?id=${id}`;
  };

  return (
    <div className="home">
      <section className="hero">
        <h1>Kop – karty po wielkopolsku</h1>
        <p>
          Czterech graczy, jeden stół i prosta zasada: zdobądź punkty, wygrywaj rozdania i zostań Królem
          Ligi. Zaproś przyjaciół linkiem.
        </p>
        <label className="option-row">
          <input
            type="checkbox"
            checked={revealPartners}
            onChange={(e) => setRevealPartners(e.target.checked)}
          />
          <span>
            <strong>Pokazuj, z kim gramy</strong>
            <br />
            <span className="muted small">
              Wspólnicy ujawnią się przy stole, gdy karty na to pozwolą (np. dwie damy czarne). Domyślnie wyłączone.
            </span>
          </span>
        </label>
        <div className="hero-actions">
          <button type="button" className="btn btn-gold btn-large" onClick={create} disabled={busy}>
            {busy ? 'Tworzę stół…' : 'Załóż stół'}
          </button>
          <a className="btn btn-ghost btn-large" href="/zasady/">
            Jak grać?
          </a>
        </div>
        {error && <p className="error">{error}</p>}
      </section>

      <section className="panel join">
        <h2>Masz link albo kod stołu?</h2>
        <form onSubmit={join}>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Wklej link lub kod stołu"
            aria-label="Link lub kod stołu"
          />
          <button type="submit" className="btn btn-gold">
            Dołącz
          </button>
        </form>
      </section>

      <section className="features">
        <article>
          <h3>Start z 1000 żetonów</h3>
          <p>Każdy gracz zaczyna z tą samą pulą. Punkty w grze zamieniają się w żetony według stawki ustalonej przy stole.</p>
        </article>
        <article>
          <h3>Podpowiedzi dla początkujących</h3>
          <p>Przy każdej decyzji widzisz, co teraz robić, a przyciski licytacji mają krótkie opisy.</p>
        </article>
        <article>
          <h3>Zasady z ligi</h3>
          <p>5 rund po 32 rozdania, punkty małe i duże, mnożniki, wesele, cicha, zolo i zolo du.</p>
        </article>
      </section>
    </div>
  );
}
