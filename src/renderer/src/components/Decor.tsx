import type { ReactNode } from 'react';
import { isBusy } from '../conversation/busy';
import { useApp } from '../state';
import styles from './decor.module.css';

/**
 * What hangs in the bar: the lights across the top, the sign at the foot of the left panel, lit
 * while anyone works, and the wall behind empty screens. Decoration only: screen readers skip it,
 * clicks go through it, the Enterprise theme has none of it, and what moves does it by opacity
 * alone, which costs the page no layout and no repaint.
 */

const INK = '#17130f';

const useDecorated = () => useApp((s) => s.settings.theme !== 'enterprise');

/* ---- the lights ------------------------------------------------------- */
const BULB_COLORS = ['#e5484d', '#f5b83d', '#53b86b', '#4da3e0', '#e56ba8'];
const BULB_GAP = 32;
/** The bulbs twinkle in groups, one after the other. */
const GROUPS = 3;
/** After this many bulbs the colors, the groups and the ups and downs all start over together. */
const REPEAT = 30;
const REPEAT_WIDTH = REPEAT * BULB_GAP;

const bulbAt = (i: number) => ({ x: BULB_GAP / 2 + i * BULB_GAP, y: i % 2 === 0 ? 13.8 : 19.8 });

const BULBS = Array.from({ length: REPEAT }, (_, i) => ({
  ...bulbAt(i),
  color: i % BULB_COLORS.length,
  group: i % GROUPS,
}));

/** The wire passes the cap of every bulb, from the last one before the repeat to the next after. */
const WIRE = [bulbAt(-1), ...BULBS, bulbAt(REPEAT)]
  .map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'}${String(x)} ${String(y - 6.5)}`)
  .join(' ');

/** A drawing repeated along the whole strip, however wide the window is. */
function Strung({
  id,
  className,
  defs,
  children,
}: {
  id: string;
  className?: string | undefined;
  defs?: ReactNode;
  children: ReactNode;
}) {
  return (
    <svg className={className} width="100%" height="40">
      <defs>
        {defs}
        <pattern id={id} width={REPEAT_WIDTH} height="40" patternUnits="userSpaceOnUse">
          {children}
        </pattern>
      </defs>
      <rect width="100%" height="40" fill={`url(#${id})`} />
    </svg>
  );
}

/** Party lights along the title strip, between its two buttons. */
export function Lights() {
  if (!useDecorated()) return null;
  return (
    <div className={styles.lights} aria-hidden="true" data-decor="lights">
      {Array.from({ length: GROUPS }, (_, group) => (
        <Strung
          key={group}
          id={`glows-${String(group)}`}
          className={styles.glow}
          defs={
            group === 0 &&
            BULB_COLORS.map((color, i) => (
              <radialGradient key={color} id={`bulb-glow-${String(i)}`}>
                <stop offset="0" stopColor={color} stopOpacity="0.75" />
                <stop offset="0.45" stopColor={color} stopOpacity="0.25" />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </radialGradient>
            ))
          }
        >
          {BULBS.filter((bulb) => bulb.group === group).map(({ x, y, color }) => (
            <circle key={x} cx={x} cy={y} r="13" fill={`url(#bulb-glow-${String(color)})`} />
          ))}
        </Strung>
      ))}
      <Strung id="bulbs">
        <path d={WIRE} fill="none" stroke="#0c0a08" strokeWidth="1.5" />
        {BULBS.map(({ x, y, color }) => (
          <g key={x}>
            <rect x={x - 2} y={y - 7.5} width="4" height="4" rx="1" fill="#0c0a08" />
            <ellipse cx={x} cy={y} rx="3.3" ry="4.4" fill={BULB_COLORS[color]} />
          </g>
        ))}
      </Strung>
    </div>
  );
}

/* ---- the sign and the wall -------------------------------------------- */

/**
 * What hangs on the wall behind an empty screen, or, with `over`, in the space over what stands on
 * one; where there is room for it.
 */
export function Wall({ over = false }: { over?: boolean }) {
  if (!useDecorated()) return null;
  return (
    <div
      className={`${styles.room} ${over ? styles.over : ''}`}
      aria-hidden="true"
      data-decor="wall"
    >
      <div className={styles.wall}>
        <Dartboard />
        <Fish />
      </div>
    </div>
  );
}

function Knack({
  box: [width, height],
  tall,
  className,
  children,
}: {
  /** The drawing's own width and height. */
  box: [number, number];
  tall: number;
  className?: string | undefined;
  children: ReactNode;
}) {
  return (
    <svg
      className={className}
      width={(tall * width) / height}
      height={tall}
      viewBox={`0 0 ${String(width)} ${String(height)}`}
    >
      {children}
    </svg>
  );
}

/** The neon sign that hangs over the left panel's footer. */
export function OpenSign() {
  const decorated = useDecorated();
  const lit = useApp((s) => Object.values(s.views).some(isBusy));
  if (!decorated) return null;
  const tubes = (glow: boolean) => (
    <>
      <rect
        x="5.5"
        y="10.5"
        width="63"
        height="24"
        rx="5"
        fill="none"
        stroke={glow ? '#5cc9ea' : '#31505b'}
        strokeWidth="2"
      />
      <text
        x="38"
        y="30"
        textAnchor="middle"
        className={styles.neonText}
        fill={glow ? '#ff8794' : '#6b3a41'}
      >
        ÖPEN
      </text>
    </>
  );
  return (
    <div
      className={styles.sign}
      aria-hidden="true"
      data-decor="sign"
      data-lit={lit}
      data-testid="open-sign"
    >
      <Knack box={[74, 40]} tall={47}>
        <path d="M14 1 V7 M60 1 V7" stroke="#6b5a4a" strokeWidth="1.6" />
        <rect
          x="2"
          y="7"
          width="70"
          height="31"
          rx="7"
          fill="#1b0f12"
          stroke={INK}
          strokeWidth="2.5"
        />
        {tubes(false)}
      </Knack>
      <Knack box={[74, 40]} tall={47} className={styles.neon}>
        {tubes(true)}
      </Knack>
    </div>
  );
}

function Dartboard() {
  const wires = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * Math.PI) / 6;
    return `M26 26 L${(26 + 19 * Math.cos(angle)).toFixed(1)} ${(26 + 19 * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
  return (
    <Knack box={[52, 52]} tall={92}>
      <circle cx="26" cy="26" r="24" fill={INK} stroke="#0c0a08" strokeWidth="2" />
      <circle cx="26" cy="26" r="19" fill="#f6eee1" />
      <circle cx="26" cy="26" r="15" fill="#2f6b43" />
      <circle cx="26" cy="26" r="11" fill="#f6eee1" />
      <circle cx="26" cy="26" r="6.5" fill="#c8302b" />
      <circle cx="26" cy="26" r="2.4" fill={INK} />
      <path d={wires} stroke={INK} strokeWidth="0.9" />
      <path d="M36 13 L45 5" stroke="#e9b54a" strokeWidth="3" strokeLinecap="round" />
      <path d="M31 18 L36 13" stroke="#ddd" strokeWidth="1.8" />
    </Knack>
  );
}

function Fish() {
  return (
    <Knack box={[96, 48]} tall={88}>
      <ellipse cx="48" cy="24" rx="46" ry="22" fill="#6b3f26" stroke={INK} strokeWidth="2.6" />
      <ellipse cx="48" cy="24" rx="40" ry="17" fill="none" stroke="#8a5535" strokeWidth="1.5" />
      <path
        d="M14 25 C22 12 44 9 62 18 L78 9 C76 18 76 30 79 39 L62 31 C44 40 22 37 14 25 Z"
        fill="#7d9a5b"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path d="M18 28 C30 36 48 35 61 30" fill="none" stroke="#dfe3b8" strokeWidth="3" />
      <path d="M38 11 C42 4 50 5 54 13" fill="#5f7a44" stroke={INK} strokeWidth="2" />
      <circle cx="24" cy="21" r="3.4" fill="#fbf6ec" stroke={INK} strokeWidth="1.6" />
      <circle cx="24" cy="21" r="1.3" fill={INK} />
      <path d="M14 25 L23 27" stroke={INK} strokeWidth="2" />
    </Knack>
  );
}
