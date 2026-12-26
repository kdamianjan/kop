'use client';

import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BiddingPanel } from '@/components/BiddingPanel';
import { Guide } from '@/components/Guide';
import { Lobby } from '@/components/Lobby';
import { Scoreboard } from '@/components/Scoreboard';
import { Table } from '@/components/Table';
import { useRoom } from '@/lib/useRoom';

function RoomInner() {
  const roomId = useSearchParams().get('id') ?? '';
  if (!/^[a-f0-9]{10}$/.test(roomId)) {
    return (
      <div className="panel center-text">
        <h2>Nie ma takiego stołu</h2>
        <p>Sprawdź link albo załóż nowy stół.</p>
        <Link className="btn btn-gold" href="/">
          Strona główna
        </Link>
      </div>
    );
  }
  return <Room roomId={roomId} />;
}

function Room({ roomId }: { roomId: string }) {
  const room = useRoom(roomId);
  const [nameInput, setNameInput] = useState('');

  if (!room.name) {
    return (
      <form
        className="panel join-name"
        onSubmit={(e) => {
          e.preventDefault();
          room.join(nameInput);
        }}
      >
        <h2>Jak mamy Cię nazywać?</h2>
        <p className="muted">Imię zobaczą inni przy stole.</p>
        <input
          autoFocus
          maxLength={20}
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="Twoje imię"
          aria-label="Twoje imię"
        />
        <button type="submit" className="btn btn-gold btn-large" disabled={!nameInput.trim()}>
          Wchodzę do stołu
        </button>
      </form>
    );
  }

  if (!room.view || room.seat === undefined) {
    return <div className="panel center-text">Łączenie ze stołem…</div>;
  }

  const view = room.view;

  if (view.status === 'lobby') {
    return (
      <div className="room-lobby">
        {room.error && <p className="error toast">{room.error}</p>}
        <Lobby
          view={view}
          onStart={room.start}
          onStake={room.setStake}
          onAddBot={room.addBot}
          onRemoveBot={room.removeBot}
          onFillBots={room.fillBots}
        />
      </div>
    );
  }

  return (
    <div className="room-game">
      {room.error && <p className="error toast">{room.error}</p>}
      <div className="room-main">
        <Guide view={view} />
        <Table view={view} onPlay={room.play} />
        <BiddingPanel view={view} onBid={room.bid} />

        {view.phase === 'between' && view.status === 'playing' && (
          <button type="button" className="btn btn-gold btn-large" onClick={room.next}>
            Dalej
          </button>
        )}
        {view.status === 'finished' && (
          <div className="panel finished">
            <h2>Koniec gry</h2>
            <p>Król Ligi: {view.seats[indexOfMax(view.totalBig)]?.name ?? '—'}</p>
          </div>
        )}
      </div>
      <div className="room-side">
        <Scoreboard view={view} onPenalty={room.penalty} />
        <section className="panel log" aria-label="Historia stołu">
          <h2>Przebieg</h2>
          <ol>
            {view.log.slice(-12).map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
          <Link href="/zasady/" className="small">
            Zasady i pomoc →
          </Link>
        </section>
      </div>
    </div>
  );
}

function indexOfMax(values: number[]): number {
  let best = 0;
  values.forEach((v, i) => {
    if (v > values[best]) best = i;
  });
  return best;
}

export default function RoomPage() {
  return (
    <Suspense fallback={<div className="panel center-text">Ładowanie…</div>}>
      <RoomInner />
    </Suspense>
  );
}
