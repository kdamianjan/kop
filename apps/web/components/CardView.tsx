'use client';

/**
 * Traditional playing cards drawn as vector graphics: classic suit symbols (not Unicode glyphs,
 * which some devices show as emoji), a serif index in each corner, pips in the classic layout,
 * and figures for the queen (D) and jack (W). Only A, 10, D and W are used in this game.
 */

type Suit = 'H' | 'D' | 'C' | 'S';
type Rank = 'A' | 'T' | 'Q' | 'J';

const SUIT: Record<Suit, { name: string; red: boolean; path?: string }> = {
  H: { name: 'kier', red: true, path: 'M0,-6 C-2,-12 -10,-12 -10,-4 C-10,3 -3,7 0,11 C3,7 10,3 10,-4 C10,-12 2,-12 0,-6Z' },
  D: { name: 'karo', red: true, path: 'M0,-11 L8,0 L0,11 L-8,0Z' },
  C: { name: 'trefl', red: false },
  S: {
    name: 'pik',
    red: false,
    path: 'M0,-11 C-3,-6 -11,-3 -10,3 C-9,8 -3,8 0,4 C0,8 -1,10 -4,11 L4,11 C1,10 0,8 0,4 C3,8 9,8 10,3 C11,-3 3,-6 0,-11Z',
  },
};

const RANK_LABEL: Record<Rank, string> = { A: 'A', T: '10', Q: 'D', J: 'J' };
const RANK_NAME: Record<Rank, string> = { A: 'as', T: '10', Q: 'dama', J: 'walet' };
const INK = '#1b1b1b';
const RED = '#b3261e';
const GOLD = '#b98a2a';
const SERIF = 'Georgia, "Times New Roman", serif';

/** One suit symbol centred on (x, y). */
function Pip({ suit, x, y, s = 1, turn = false }: { suit: Suit; x: number; y: number; s?: number; turn?: boolean }) {
  const color = SUIT[suit].red ? RED : INK;
  const transform = `translate(${x} ${y}) ${turn ? 'rotate(180) ' : ''}scale(${s})`;
  if (suit === 'C') {
    return (
      <g transform={transform} fill={color}>
        <circle cx={0} cy={-5} r={4.5} />
        <circle cx={-4.8} cy={3} r={4.5} />
        <circle cx={4.8} cy={3} r={4.5} />
        <path d="M-1.4,3 L1.4,3 L3.2,11.5 L-3.2,11.5Z" />
      </g>
    );
  }
  return <path transform={transform} d={SUIT[suit].path} fill={color} />;
}

/** Pip positions for the ten (two columns, classic layout). The lower half is turned around. */
const TEN: [number, number, boolean][] = [
  [32, 38, false], [68, 38, false], [50, 54, false], [32, 66, false], [68, 66, false],
  [32, 84, true], [68, 84, true], [50, 96, true], [32, 112, true], [68, 112, true],
];

/** Ornamental court figure in full colour: a patterned robe, a crown or cap, and a face in profile-style. */
function Court({ rank, suit }: { rank: 'Q' | 'J'; suit: Suit }) {
  const accent = SUIT[suit].red ? RED : '#1d3f8a';
  const pid = `pat-${rank}-${suit}`;
  const hair = rank === 'Q' ? '#4a2a10' : '#2c1d12';
  return (
    <g>
      <defs>
        <pattern id={pid} width={10} height={10} patternUnits="userSpaceOnUse">
          <rect width={10} height={10} fill="#f5c63a" />
          <path d="M5,1 L9,5 L5,9 L1,5Z" fill={accent} />
          <circle cx={5} cy={5} r={1.1} fill="#fff4c2" />
        </pattern>
      </defs>
      {/* robe with ornament */}
      <path d="M22,150 L24,84 C28,74 72,74 76,84 L78,150Z" fill={`url(#${pid})`} stroke="#1d3f8a" strokeWidth={1.2} />
      {/* central band */}
      <rect x={43} y={84} width={14} height={66} fill="#2a4f9e" />
      <rect x={45} y={86} width={10} height={62} fill="#d4302a" />
      <path d="M50,96 L53,104 L50,112 L47,104Z" fill="#f5c63a" />
      <path d="M50,120 L53,128 L50,136 L47,128Z" fill="#f5c63a" />
      {/* sleeves */}
      <path d="M22,80 C14,92 14,108 20,118 L30,112 C26,102 28,90 32,82Z" fill="#2a4f9e" stroke="#f5c63a" strokeWidth={1} />
      <path d="M78,80 C86,92 86,108 80,118 L70,112 C74,102 72,90 68,82Z" fill="#2a4f9e" stroke="#f5c63a" strokeWidth={1} />
      <circle cx={18} cy={120} r={3.5} fill="#f5c63a" />
      <circle cx={82} cy={120} r={3.5} fill="#f5c63a" />
      {/* hair behind the head */}
      <ellipse cx={50} cy={52} rx={17} ry={19} fill={hair} />
      {/* face */}
      <ellipse cx={50} cy={56} rx={11} ry={13} fill="#f3c9a0" />
      <circle cx={45} cy={55} r={1.2} fill="#1b1b1b" />
      <circle cx={55} cy={55} r={1.2} fill="#1b1b1b" />
      <path d="M46,63 Q50,66 54,63" fill="none" stroke="#b3261e" strokeWidth={1.2} strokeLinecap="round" />
      <path d="M38,50 Q50,38 62,50 L62,46 Q50,34 38,46Z" fill={hair} />
      {rank === 'Q' ? (
        <g>
          {/* crown */}
          <path d="M37,43 L39,30 L44,38 L50,27 L56,38 L61,30 L63,43 Z" fill="#f5c63a" stroke="#b98a2a" strokeWidth={0.8} />
          <circle cx={50} cy={34} r={1.8} fill="#b3261e" />
          <circle cx={39} cy={39} r={1.2} fill="#2a4f9e" />
          <circle cx={61} cy={39} r={1.2} fill="#2a4f9e" />
          {/* flower held in hand */}
          <circle cx={84} cy={100} r={4} fill="#f5c63a" />
          <circle cx={84} cy={100} r={1.6} fill="#d4302a" />
        </g>
      ) : (
        <g>
          {/* cap with a feather */}
          <path d="M36,44 C36,30 64,30 64,44 Z" fill="#d4302a" stroke="#f5c63a" strokeWidth={1} />
          <path d="M60,38 C68,28 74,26 76,18 C70,24 66,30 62,36Z" fill="#f5c63a" />
          <rect x={36} y={42} width={28} height={3} fill="#2a4f9e" />
        </g>
      )}
    </g>
  );
}

/** Full card face in a 100 x 150 view box. */
function Face({ id }: { id: string }) {
  const rank = (id[0] === 'T' ? 'T' : id[0]) as Rank;
  const suit = id[1] as Suit;
  const color = SUIT[suit].red ? RED : INK;
  const label = RANK_LABEL[rank];
  const corner = (
    <g>
      <text x={7} y={22} fontFamily={SERIF} fontSize={label.length > 1 ? 14 : 17} fontWeight={700} fill={color}>
        {label}
      </text>
      <Pip suit={suit} x={11} y={31} s={0.42} />
    </g>
  );

  return (
    <svg viewBox="0 0 100 150" width="100%" height="100%" role="img" aria-hidden="true">
      <rect x={1} y={1} width={98} height={148} rx={9} fill="#fffdf7" stroke="#b9ae92" strokeWidth={1.2} />
      <rect x={4.5} y={4.5} width={91} height={141} rx={6} fill="none" stroke="#e6dcc3" strokeWidth={0.8} />

      {rank === 'A' && (
        <g>
          <Pip suit={suit} x={50} y={75} s={3.4} />
        </g>
      )}

      {rank === 'T' && TEN.map(([x, y, turn], i) => <Pip key={i} suit={suit} x={x} y={y} s={0.95} turn={turn} />)}

      {(rank === 'Q' || rank === 'J') && (
        <g>
          <rect x={1.5} y={1.5} width={97} height={147} rx={8} fill="none" stroke="#1d3f8a" strokeWidth={2.2} />
          <Court rank={rank} suit={suit} />
        </g>
      )}
      {/* corners last, so the court figures never cover them */}
      {corner}
      <g transform="rotate(180 50 75)">{corner}</g>
    </svg>
  );
}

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
  const rank = id[0] === 'T' ? 'T' : (id[0] as Rank);
  const suit = SUIT[id[1] as Suit];
  const classes = [
    'card',
    'card-face',
    suit.red ? 'card-red' : 'card-black',
    `card-${size}`,
    selectable ? 'card-selectable' : '',
    dimmed ? 'card-dimmed' : '',
  ].join(' ');
  return (
    <button
      type="button"
      className={classes}
      aria-disabled={!selectable}
      onClick={onClick}
      aria-label={`${RANK_NAME[rank]} ${suit.name}`}
      title={`${RANK_NAME[rank]} ${suit.name}`}
    >
      <Face id={id} />
    </button>
  );
}

export function CardBack({ size = 'sm' }: { size?: 'xs' | 'sm' | 'md' }) {
  return <span className={`card card-back card-${size}`} aria-hidden="true" />;
}
