import { sendToEngine } from '../engine-link';
import app from './app.module.css';
import styles from './conversation.module.css';
import { SignInHelp } from './SignInHelp';

/** Shown in place of a conversation when Claude Code isn't signed in. */
export function SignInCard() {
  return (
    <section className={`${styles.card} ${styles.signIn}`} aria-label="Sign in to Claude Code">
      <SignInHelp />
      <div className={styles.actions}>
        <button
          type="button"
          className={app.button}
          onClick={() => sendToEngine({ type: 'check-sign-in' })}
        >
          Check again
        </button>
      </div>
    </section>
  );
}
