import { useState } from 'react';
import { copyToClipboard } from '../effects/rehype-slur';
import { useApp } from '../state';
import styles from './first-screen.module.css';

const INSTALL_COMMAND = 'curl -fsSL https://claude.ai/install.sh | bash';

/**
 * How to sign Claude Code in, which only ever happens in Terminal: the app names the commands and
 * never runs one, so it can't touch the sign-in.
 */
export function SignInHelp() {
  const command = useApp((s) => s.signIn.command);
  return (
    <>
      <p>
        <strong>Claude Code isn't signed in.</strong> Open Terminal, paste this and sign in. Then
        come back.
      </p>
      <Command text={command} />
      <p className={styles.aside}>No claude command? Install Claude Code first:</p>
      <Command text={INSTALL_COMMAND} />
      <p className={styles.aside}>
        Using an API key or a cloud provider? Put its variables under "env" in
        ~/.claude/settings.json. The ones in your shell aren't used here.
      </p>
    </>
  );
}

/** A command to run in Terminal, with a button that copies it. */
export function Command({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.command}>
      <code>{text}</code>
      <button
        type="button"
        className={styles.copy}
        onClick={() => setCopied(copyToClipboard(text))}
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}
