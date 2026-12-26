import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Kop Online · Wielkopolska Liga Kopa',
  description: 'Kop – wielkopolska gra karciana dla czterech osób online.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pl">
      <body>
        <header className="topbar">
          <a href="/" className="brand">
            <span className="brand-suit">♠</span> Kop <span className="brand-sub">online</span>
          </a>
          <nav>
            <a href="/zasady/">Zasady</a>
          </nav>
        </header>
        <main>{children}</main>
        <footer className="footer">
          Zasady oparte na regulaminie Wielkopolskiej Ligi Kopa Sportowego (wariant as-trzy dychy).
        </footer>
      </body>
    </html>
  );
}
