'use client';

const SUIT: Record<string, { sym: string; red: boolean; name: string }> = {
  H: { sym: '♥', red: true, name: 'kier' },
  D: { sym: '♦', red: true, name: 'karo' },
  C: { sym: '♣', red: false, name: 'trefl' },
  S: { sym: '♠', red: false, name: 'pik' },
};

const RANK: Record<string, string> = { A: 'A', T: '10', Q: 'D', J: 'W' };

export function CardView({
  id,
  selectable = false,
  dimmed = false,
  onClick,
  size = 'md',
}: {
  id: string;
  selectable?: boolean;
  dimmed?: boolean;
  onClick?: () => void;
  size?: 'xs' | 'sm' | 'md';
}) {
  const rank = RANK[id[0]] ?? id[0];
  const suit = SUIT[id[1]];
  const classes = [
    'card',
    suit.red ? 'card-red' : 'card-black',
    `card-${size}`,
    selectable ? 'card-selectable' : '',
    dimmed ? 'card-dimmed' : '',
  ].join(' ');
  return (
    <button
      type="button"
      className={classes}
      disabled={!selectable}
      onClick={onClick}
      aria-label={`${rank} ${suit.name}`}
      title={`${rank} ${suit.name}`}
    >
      <span className="card-corner">
        {rank}
        <br />
        {suit.sym}
      </span>
      <span className="card-center">{suit.sym}</span>
    </button>
  );
}

export function CardBack({ size = 'sm' }: { size?: 'xs' | 'sm' | 'md' }) {
  return <span className={`card card-back card-${size}`} aria-hidden="true" />;
}
