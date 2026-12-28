'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { BiddingPanel } from '@/components/BiddingPanel';
import { Guide } from '@/components/Guide';
import { Lobby } from '@/components/Lobby';
import { Scoreboard } from '@/components/Scoreboard';
import { Table } from '@/components/Table';
import { Chat } from '@/components/Chat';
import { Collapsible } from '@/components/Collapsible';
import { Confetti, DealSummary, HistoryModal } from '@/components/Modals';
import { isMuted, setMuted, sfx } from '@/lib/sound';
import type { Seat } from '@/lib/types';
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
  const [history, setHistory] = useState<{ seat: Seat | null; source: 'current' | 'last' } | null>(null);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [dismissedDeal, setDismissedDeal] = useState<string | null>(null);
  const [muted, setMutedUi] = useState(false);
  const [lastEmoteAt, setLastEmoteAt] = useState(0);
  useEffect(() => setMutedUi(isMuted()), []);
  const finished = room.view?.status === 'finished';
  useEffect(() => {
    if (finished) sfx.fanfare();
  }, [finished]);

  if (!room.name) {
    const nameOk = nameInput.trim().replace(/\s+/g, ' ').length >= 2;
    return (
      <form
        className="panel join-name"
        onSubmit={(e) => {
          e.preventDefault();
          if (nameOk) room.join(nameInput);
        }}
      >
        <h2>Jak mamy Cię nazywać?</h2>
        <p className="muted">
          Imię zobaczą inni przy stole. Musi być unikalne przy tym stole, a wpisujesz je za każdym razem.
        </p>
        <input
          autoFocus
          maxLength={20}
          value={nameInput}
          onChange={(e) => setNameInput(e.target.value)}
          placeholder="Twoje imię (2–20 znaków)"
          aria-label="Twoje imię"
          autoComplete="off"
        />
        {room.error && (
          <p className="error" role="alert">
            {room.error}
          </p>
        )}
        <button type="submit" className="btn btn-gold btn-large" disabled={!nameOk}>
          Wchodzę do stołu
        </button>
      </form>
    );
  }

  if (!room.view || room.seat === undefined) {
    return <div className="panel center-text">Łączenie ze stołem…</div>;
  }

  const view = room.view;
  const lastDealKey = view.lastDeal ? `${view.lastDeal.round}.${view.lastDeal.dealIndex}` : null;
  // The summary opens by itself after each deal, once per deal, and can be reopened from the button.
  const autoSummary = view.phase === 'between' && lastDealKey !== null && lastDealKey !== dismissedDeal;
  const showSummary = summaryOpen || autoSummary;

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
        <div className="table-tools" role="toolbar" aria-label="Reakcje przy stole">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              className="emoji-btn"
              aria-label={`Reakcja ${e}`}
              onClick={() => {
                if (Date.now() - lastEmoteAt < 1200) return;
                setLastEmoteAt(Date.now());
                sfx.emote();
                room.emote(e);
              }}
            >
              {e}
            </button>
          ))}
          <button
            type="button"
            className="emoji-btn"
            aria-label={muted ? 'Włącz dźwięk' : 'Wycisz dźwięk'}
            onClick={() => {
              setMuted(!muted);
              setMutedUi(!muted);
            }}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
        <Table
          view={view}
          onPlay={room.play}
          onHistory={(seat) => setHistory({ seat, source: view.phase === 'between' ? 'last' : 'current' })}
          emotes={room.emotes}
        />
        <BiddingPanel view={view} onBid={room.bid} />
        <Collapsible title="Czat stołu" hint="tylko na czas ligi" openOnWide>
          <Chat messages={view.chat} you={view.you} onSend={room.chat} />
        </Collapsible>

        {view.phase === 'between' && view.status === 'playing' && (
          <button type="button" className="btn btn-gold btn-large" onClick={room.next}>
            Dalej
          </button>
        )}
        {view.lastDeal && !showSummary && (
          <button type="button" className="btn btn-ghost" onClick={() => setSummaryOpen(true)}>
            Podsumowanie poprzedniego rozdania
          </button>
        )}
        {history && (
          <HistoryModal
            view={view}
            source={history.source}
            initialSeat={history.seat}
            onClose={() => setHistory(null)}
          />
        )}
        {showSummary && (
          <DealSummary
            view={view}
            canNext={view.phase === 'between' && view.status === 'playing' && view.you !== null}
            onNext={() => {
              setDismissedDeal(lastDealKey);
              setSummaryOpen(false);
              room.next();
            }}
            onClose={() => {
              setDismissedDeal(lastDealKey);
              setSummaryOpen(false);
            }}
          />
        )}
        {finished && <Confetti />}
        {view.status === 'finished' && (
          <div className="panel finished">
            <h2>Koniec gry</h2>
            <p>Król Ligi: {view.seats[indexOfMax(view.totalBig)]?.name ?? '—'}</p>
          </div>
        )}
      </div>
      <div className="room-side">
        <Collapsible title="Wyniki i przebieg" hint="wynik ligi i historia stołu" openOnWide>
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
        </Collapsible>
      </div>
    </div>
  );
}

const EMOJI = ['👏', '😂', '😱', '🔥', '👀', '🙈'] as const;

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
