import { useEffect, useState } from 'react';
import type { BarState } from '../../../shared/bar';
import { Bottle } from '../bar/Bottle';
import { useNow } from '../bar/nap';
import { formatDuration, linesFor, PhraseDeck } from '../bar/phrases';
import type { Phase, SessionStatus } from '../conversation/items';
import { comboLabel, currentPlatform, keymapFor } from '../keymap';
import { useApp } from '../state';
import styles from './conversation.module.css';

/** What each phase is called where it isn't a joke, and what screen readers hear of it. */
const PHASE_TEXT: Record<Phase, string> = {
  idle: 'Ready',
  working: 'Working…',
  waiting: 'Waiting for you',
  compacting: 'Compacting the conversation…',
  retrying: 'Retrying…',
  stopped: 'Stopped',
  failed: 'Something went wrong',
};

/** How long each phrase shows before the next. */
const PHRASE_MS = 6_000;

/** One deck for the window, so a phrase stays used from one turn, and session, to the next. */
const deck = new PhraseDeck();

/**
 * The last line of the conversation, saying what the session is doing. While Claude works it
 * says it his way, by how drunk he is, with how long he has been at it; anything that needs the
 * user (a card, an error) stays plain. It isn't drawn once a turn is over: the transcript says
 * how that ended.
 */
export function LiveLine({
  status,
  workingSince,
  state,
}: {
  status: SessionStatus;
  workingSince: number | null;
  state: BarState;
}) {
  const { phase, detail } = status;
  const plain =
    detail !== undefined && (phase === 'retrying' || phase === 'failed')
      ? `${PHASE_TEXT[phase]}: ${detail}`
      : PHASE_TEXT[phase];
  const quiet = phase === 'idle' || phase === 'stopped';
  return (
    <div
      className={quiet ? styles.srOnly : styles.liveLine}
      data-testid="status-line"
      data-phase={phase}
    >
      <span className={phase === 'working' ? styles.srOnly : toneOf(phase)} role="status">
        {plain}
      </span>
      {phase === 'working' && <Bottle state={state} height={24} className={styles.tipping} />}
      {phase === 'working' && <Mutter key={state} state={state} since={workingSince} />}
    </div>
  );
}

function toneOf(phase: Phase): string | undefined {
  if (phase === 'failed') return styles.liveFailed;
  return phase === 'waiting' ? undefined : styles.liveQuiet;
}

/** A phrase for his state, a new one every few seconds, and how long the turn has run. */
function Mutter({ state, since }: { state: BarState; since: number | null }) {
  const lines = useApp((s) => s.copy.lines.status);
  const stopKey = useApp((s) => keymapFor(s.settings.keymap).stop);
  const now = useNow(true);
  const [phrase, setPhrase] = useState(() => deck.next(state, linesFor(lines, state)));
  useEffect(() => {
    const timer = setInterval(() => setPhrase(deck.next(state, linesFor(lines, state))), PHRASE_MS);
    return () => clearInterval(timer);
  }, [state, lines]);
  const time = formatDuration(Math.max(0, now - (since ?? now)));
  return (
    <span aria-hidden="true">
      <span data-testid="live-phrase">{(phrase ?? 'Working').replace(/…$/, '')}</span>…{' '}
      <span className={styles.liveQuiet}>
        ({time} · {comboLabel(stopKey, currentPlatform())} to stop)
      </span>
    </span>
  );
}
