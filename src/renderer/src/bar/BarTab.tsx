import { useId, useRef, useState } from 'react';
import { BAR_STATE_LABELS, type BarView } from '../../../shared/bar';
import { Floating } from '../components/Floating';
import { sendToEngine } from '../engine-link';
import { Bottle } from './Bottle';
import { tabHeading, talkingLike } from './bottle-look';
import { formatTimeLeft, useNow } from './nap';
import styles from './bar.module.css';

const LOCKED = "He's asleep. Can't drive like that.";

/**
 * The bar tab in the session header: a bottle that empties as he drinks, what state he's in, and
 * the time left while he sleeps. It opens a card with the shots in him, the accent he picked up
 * and the designated-driver switch.
 */
export function BarTab({ bar, locked }: { bar: BarView; locked: boolean }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const asleep = bar.asleepUntil !== null;
  const now = useNow(asleep);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={styles.tab}
        aria-label={`Bar tab: ${tabHeading(bar)}${asleep ? ', asleep' : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-testid="bar-tab"
        data-state={bar.state}
        data-level={bar.level}
        onClick={() => setOpen((o) => !o)}
      >
        <Bottle state={bar.state} height={31} />
        <span className={styles.state}>{BAR_STATE_LABELS[bar.state]}</span>
        {bar.asleepUntil !== null && (
          <span className={styles.nap} data-testid="nap-timer">
            💤 {formatTimeLeft(bar.asleepUntil, now)}
          </span>
        )}
      </button>
      {open && (
        <Floating
          opener={button}
          onClose={() => setOpen(false)}
          role="dialog"
          label="Bar tab"
          align="end"
          className={styles.card}
          takesFocus
        >
          <strong className={styles.cardTitle}>{tabHeading(bar)}</strong>
          {bar.accent !== null && <p className={styles.accent}>{talkingLike(bar.accent)}</p>}
          <DriverSwitch bar={bar} locked={locked} />
        </Floating>
      )}
    </>
  );
}

function DriverSwitch({ bar, locked }: { bar: BarView; locked: boolean }) {
  const note = useId();
  const out = bar.asleepUntil !== null || bar.passingOut;
  return (
    <label className={styles.driver}>
      <span>
        Designated driver
        <small id={note}>{out ? LOCKED : 'Sober. No act, no pranks.'}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label="Designated driver"
        aria-describedby={note}
        checked={bar.designatedDriver}
        disabled={locked || out}
        onChange={(e) =>
          sendToEngine({
            type: 'set-designated-driver',
            sessionId: bar.sessionId,
            on: e.target.checked,
          })
        }
      />
    </label>
  );
}
