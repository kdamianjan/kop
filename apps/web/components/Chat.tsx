'use client';

import { useEffect, useRef, useState } from 'react';
import type { ChatMessage, Seat } from '@/lib/types';

/**
 * Table chat. Messages live only in the server's memory for the league being played:
 * they are not stored anywhere and disappear when the league ends.
 */
export function Chat({
  messages,
  you,
  onSend,
}: {
  messages: ChatMessage[];
  you: Seat | null;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const send = () => {
    const clean = text.trim();
    if (!clean) return;
    onSend(clean);
    setText('');
  };

  return (
    <section className="panel chat" aria-label="Czat przy stole">
      <div className="chat-head">
        <h3>Czat stołu</h3>
        <span className="muted small">tylko na czas ligi · nie jest zapisywany</span>
      </div>
      <div className="chat-list" ref={listRef} aria-live="polite">
        {messages.length === 0 && (
          <p className="muted small">Brak wiadomości. Napisz coś do stołu.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`chat-msg ${you === m.seat ? 'chat-mine' : ''}`}>
            <div className="chat-who">
              <strong>{m.name}</strong>
              <span className="chat-time">
                {new Date(m.at).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
            <div className="chat-text">{m.text}</div>
          </div>
        ))}
      </div>
      {you !== null ? (
        <form
          className="chat-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input
            value={text}
            maxLength={200}
            onChange={(e) => setText(e.target.value)}
            placeholder="Napisz do stołu…"
            aria-label="Wiadomość do stołu"
          />
          <button type="submit" className="btn btn-gold btn-small" disabled={!text.trim()}>
            Wyślij
          </button>
        </form>
      ) : (
        <p className="muted small">Czytasz czat. Pisać mogą gracze przy stole.</p>
      )}
    </section>
  );
}
