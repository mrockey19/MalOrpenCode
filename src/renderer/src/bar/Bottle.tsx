import { useId } from 'react';
import type { BarState } from '../../../shared/bar';
import { bottleLook } from './bottle-look';

const GLASS =
  'M27 14 H37 V26 C37 34 56 36 56 50 V84 Q56 92 48 92 H16 Q8 92 8 84 V50 C8 36 27 34 27 26 Z';
const CAP = 'M26 3 H38 V14 H26 Z';
const INK = '#17130f';
const RED = '#c8302b';

/** Where the liquid's surface is in a full bottle, and how far it falls to the bottom. */
const SURFACE = 14;
const DEPTH = 78;

/**
 * The bottle, which says how drunk he is: it drains as he drinks, leans at Hammered and lies
 * down empty at Blackout. The designated driver's holds water. It is the app's mark too
 * (assets/brand/app-icon.svg). A drawing only: whatever shows it says the state in words.
 */
export function Bottle({
  state = 'sober',
  height,
  face = false,
  className,
}: {
  state?: BarState;
  /** How tall it stands; lying down, this is how long it is. */
  height: number;
  /** Draws the Lört Face on the label, where the bottle is big enough to see it. */
  face?: boolean;
  className?: string | undefined;
}) {
  const clip = useId();
  const { full, pose, water } = bottleLook(state);
  const surface = SURFACE + DEPTH * (1 - full);
  const lying = pose === 'lying';
  const short = (height * 2) / 3;
  const turn = {
    standing: undefined,
    leaning: 'rotate(14 32 92)',
    lying: 'rotate(90 32 60)',
  }[pose];
  return (
    <svg
      className={className}
      width={lying ? height : short}
      height={lying ? short : height}
      viewBox={lying ? '-16 28 96 64' : '0 0 64 96'}
      overflow="visible"
      aria-hidden="true"
      data-bottle={state}
    >
      <clipPath id={clip}>
        <path d={GLASS} />
      </clipPath>
      <g transform={turn}>
        <path d={GLASS} fill="#7a6847" fillOpacity="0.5" />
        <rect
          x="4"
          y={surface}
          width="56"
          height={96 - surface}
          fill={water ? '#bfe3ee' : '#f9c80e'}
          clipPath={`url(#${clip})`}
        />
        <rect
          x="16"
          y="55"
          width="32"
          height="26"
          rx="2"
          fill="#f6eee1"
          stroke={INK}
          strokeWidth="2.4"
        />
        {face ? <FaceLabel /> : <SmallLabel ink={water ? '#3f7f9c' : RED} />}
        <path d={GLASS} fill="none" stroke={INK} strokeWidth="4" strokeLinejoin="round" />
        <path
          d={CAP}
          fill={water ? '#5f8fa6' : RED}
          stroke={INK}
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/** An Ö: all that reads at the size of a line of text. */
function SmallLabel({ ink }: { ink: string }) {
  return (
    <>
      <circle cx="32" cy="72" r="6.2" fill="none" stroke={ink} strokeWidth="4.4" />
      <circle cx="27.6" cy="61" r="2.5" fill={ink} />
      <circle cx="36.4" cy="61" r="2.5" fill={ink} />
    </>
  );
}

function FaceLabel() {
  return (
    <>
      <circle cx="28.2" cy="60" r="1.8" fill={RED} />
      <circle cx="35.8" cy="60" r="1.8" fill={RED} />
      <circle cx="32" cy="71.4" r="7.4" fill="#e9b54a" stroke={RED} strokeWidth="2.6" />
      <path
        d="M27.8 67.8 L30.3 69.2 L27.8 70.6 M36.2 67.8 L33.7 69.2 L36.2 70.6 M28 74.8 L29.6 73.6 L31.2 75.1 L32.8 73.6 L34.4 75.1 L36 73.8"
        fill="none"
        stroke={INK}
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}
