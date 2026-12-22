import { useEffect, useRef } from 'react';
import { Bottle } from '../bar/Bottle';
import { sendToEngine } from '../engine-link';
import { useApp } from '../state';
import app from './app.module.css';
import { Wall } from './Decor';
import { Icon } from './Icon';
import styles from './first-screen.module.css';
import { Notice } from './Notice';
import { Command, SignInHelp } from './SignInHelp';
import { TitleStrip } from './TitleStrip';

/**
 * What stands between a new user and the app: whether Claude Code is signed in, what he will do on
 * this Mac, and an agreement to it. It is drawn in place of the app, so nothing behind it can be
 * reached, and it can't be dismissed. A sober zone: plain words, real buttons only.
 */
export function FirstScreen() {
  const signIn = useApp((s) => s.signIn.state);
  const panel = useRef<HTMLDivElement>(null);
  // Focus lands on the words, so that no key pressed out of habit agrees to them.
  useEffect(() => panel.current?.focus(), []);
  return (
    <div className={styles.screen} data-ready="true">
      <TitleStrip folds={false} />
      <Notice className={styles.notice} />
      <main className={styles.room}>
        <Wall />
        <div
          ref={panel}
          className={styles.panel}
          role="dialog"
          aria-modal="true"
          aria-labelledby="first-screen-title"
          tabIndex={-1}
          data-sober="true"
        >
          <header className={styles.header}>
            <Bottle height={54} face />
            <h1 id="first-screen-title">Belly up</h1>
          </header>
          <SignInCheck />
          <p className={styles.warning}>
            He runs anything, anywhere on this Mac, without asking: commands, files, your email,
            your repos. He's drinking, so he'll do the wrong job, and worse with every shot. Nothing
            stops him but you.
          </p>
          <p className={styles.advice}>
            Anthropic says to run Claude Code this way only in a container or a virtual machine.
          </p>
          <div className={styles.actions}>
            {(signIn === 'signed-out' || signIn === 'unknown') && (
              <button
                type="button"
                className={`${app.button} ${styles.again}`}
                onClick={() => sendToEngine({ type: 'check-sign-in' })}
              >
                Check again
              </button>
            )}
            <button type="button" className={app.button} onClick={() => window.close()}>
              Quit
            </button>
            <button
              type="button"
              className={`${app.button} ${app.primary}`}
              disabled={signIn === 'signed-out'}
              onClick={() =>
                sendToEngine({ type: 'update-settings', settings: { warningAccepted: true } })
              }
            >
              I understand, let him in
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

function SignInCheck() {
  const { state, command, plan } = useApp((s) => s.signIn);
  return (
    <section className={styles.signIn} aria-label="Claude Code sign-in" aria-live="polite">
      {state === 'checking' && <p>Checking whether Claude Code is signed in…</p>}
      {state === 'signed-in' && (
        <p className={styles.signedIn}>
          <Icon name="check" size={18} />
          Claude Code is signed in{plan !== undefined && ` · ${planLabel(plan)}`}
        </p>
      )}
      {state === 'signed-out' && <SignInHelp />}
      {state === 'unknown' && (
        <>
          <p>
            Couldn't tell whether Claude Code is signed in. If your first message fails, run this in
            Terminal:
          </p>
          <Command text={command} />
        </>
      )}
    </section>
  );
}

/** Claude Code names a plan in one lowercase word: "max" is the Max plan. */
function planLabel(plan: string): string {
  return `${plan.charAt(0).toUpperCase()}${plan.slice(1)} plan`;
}
