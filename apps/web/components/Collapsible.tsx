'use client';

import { useEffect, useRef } from 'react';

/**
 * A section that can be folded. Open on wide screens and folded on phones by default,
 * so the table and the hand of cards keep the screen on a small phone.
 */
export function Collapsible({
  title,
  hint,
  openOnWide = true,
  children,
}: {
  title: string;
  hint?: string;
  openOnWide?: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 721px)').matches;
    if (ref.current) ref.current.open = wide && openOnWide;
  }, [openOnWide]);
  return (
    <details ref={ref} className="collapsible">
      <summary className="collapsible-summary">
        <span>{title}</span>
        {hint && <span className="muted small">{hint}</span>}
      </summary>
      <div className="collapsible-body">{children}</div>
    </details>
  );
}
