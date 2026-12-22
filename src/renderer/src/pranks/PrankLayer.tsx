import bartenderMark from '../../../../assets/brand/bartender.svg';
import { useState } from 'react';
import { CHAOS_LABELS, type ChaosLevel } from '../../../shared/settings';
import { fillLine } from '../../../shared/text';
import { panelOpen, useApp, useCopyLine } from '../state';
import { Dialog } from '../components/Dialog';
import app from '../components/app.module.css';
import ui from '../components/workspace.module.css';
import {
  answerGag,
  anotherJoke,
  dialItDown,
  dismissToast,
  neverAgain,
  usePranks,
  type ShownToast,
} from './bartender';
import styles from './pranks.module.css';

/** Everything the Bartender puts on screen: a gag or joke card, toasts, a receipt, the Hall of Shame. */
export function PrankLayer() {
  return (
    <>
      <PopupCard />
      <Toasts />
      <ReceiptSlip />
      <HallOfShame />
      <ComplaintForm />
    </>
  );
}

/** What the user can do about a line they've had enough of, or about all of them. */
function HadEnough({ line }: { line: { deck: string; id: string } }) {
  const [never, setNever] = useState(false);
  const [dialedTo, setDialedTo] = useState<ChaosLevel | null>(null);
  return (
    <div className={styles.hadEnough}>
      {never ? (
        <span>Never again. Noted.</span>
      ) : (
        <button
          type="button"
          onClick={() => {
            neverAgain(line);
            setNever(true);
          }}
        >
          Never show this again
        </button>
      )}
      {dialedTo === null ? (
        <button type="button" onClick={() => setDialedTo(dialItDown())}>
          Dial it down
        </button>
      ) : (
        <span>The chaos dial's at {CHAOS_LABELS[dialedTo]} now. Settings has the rest.</span>
      )}
    </div>
  );
}

function PopupCard() {
  const popup = usePranks((s) => s.popup);
  const bartender = useCopyLine('titles', 'bartender');
  const jokeTitle = useCopyLine('titles', 'joke');
  if (popup === null) return null;
  if (popup.kind === 'gag') {
    const buttons = popup.line.buttons ?? [];
    return (
      <Dialog label="The Bartender" onCancel={() => answerGag(false)}>
        <p className={styles.who}>
          <img src={bartenderMark} alt="" width={22} height={22} />
          {bartender}
        </p>
        <p className={styles.line} data-testid="gag-line">
          {popup.line.text}
        </p>
        <div className={styles.gagButtons}>
          {buttons.map((button) => (
            <button
              key={button.label}
              type="button"
              className={`${app.button} ${styles.gagButton} ${button.does === 'go-ahead' ? app.primary : ''}`}
              data-does={button.does}
              onClick={() => answerGag(button.does === 'go-ahead')}
            >
              {button.label}
              <small>
                {button.does === 'go-ahead' ? 'goes ahead with the click' : 'cancels it'}
              </small>
            </button>
          ))}
        </div>
        <HadEnough line={popup.line} />
      </Dialog>
    );
  }
  return (
    <Dialog label={jokeTitle || 'Joke card'} onCancel={() => usePranks.setState({ popup: null })}>
      <p className={styles.who}>{jokeTitle}</p>
      <p className={styles.line} data-testid="joke-line" data-line={popup.line.id}>
        {popup.line.text}
      </p>
      <div className={styles.gagButtons}>
        <button
          type="button"
          className={app.button}
          onClick={() => usePranks.setState({ popup: null })}
        >
          Make it stop
        </button>
        <button type="button" className={`${app.button} ${app.primary}`} onClick={anotherJoke}>
          Another one
        </button>
      </div>
      <HadEnough key={popup.line.id} line={popup.line} />
    </Dialog>
  );
}

function Toasts() {
  const toasts = usePranks((s) => s.toasts);
  // They sit over the left panel, and fold away with it: elsewhere they could cover a card.
  const leftOpen = useApp((s) => panelOpen(s, 'left'));
  if (toasts.length === 0 || !leftOpen) return null;
  return (
    <div className={styles.toasts} aria-label="The Bartender">
      {toasts.map((toast) => (
        <ToastCard key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function ToastCard({ toast }: { toast: ShownToast }) {
  const tone =
    toast.kind === 'last-call'
      ? styles.lastCall
      : toast.kind === 'fake-error'
        ? styles.toastRed
        : '';
  return (
    <div
      className={`${styles.toast} ${tone}`}
      role="status"
      data-testid="toast"
      data-kind={toast.kind}
    >
      <b>{toast.title}</b>
      {toast.text}
      <button
        type="button"
        className={styles.close}
        aria-label="Dismiss"
        onClick={() => dismissToast(toast.id)}
      >
        ×
      </button>
      {toast.line !== undefined && toast.kind === 'roast' && <HadEnough line={toast.line} />}
    </div>
  );
}

function ReceiptSlip() {
  const shown = usePranks((s) => s.receipt);
  const receiptLines = useApp((s) => s.copy.lines.receipt);
  // Over the left panel, like the toasts, and away with it.
  const leftOpen = useApp((s) => panelOpen(s, 'left'));
  if (shown === null || !leftOpen) return null;
  const lines = receiptLines ?? {};
  const { receipt } = shown;
  const close = () => usePranks.setState({ receipt: null });
  const line = (id: string, values: Record<string, string | number> = {}) =>
    fillLine(lines[id]?.text ?? '', values);
  const row = (id: string, value: string) => {
    const label = (lines[id]?.text ?? '').replace(/\{\w+\}.*$/, '').trim();
    return (
      <>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </>
    );
  };
  return (
    <section className={styles.receipt} aria-label="Bar tab receipt" data-testid="receipt">
      <h2>{line('header')}</h2>
      <p>{line('place')}</p>
      <p>{receipt.title}</p>
      <dl>
        {row('shots', String(receipt.shots))}
        {row('tokens', receipt.tokens.toLocaleString('en-US'))}
        {row('time', `${String(receipt.minutes)} min`)}
        {row('stops', String(receipt.stops))}
        {row('dignity', String(receipt.dignity))}
      </dl>
      <div className={styles.tips}>
        <span>{line('tip')}</span>
        {['tip-15', 'tip-20', 'tip-watch'].map((id) => (
          <button key={id} type="button" onClick={close}>
            {line(id)}
          </button>
        ))}
      </div>
      <p>
        <small>{line('fine-print')}</small>
      </p>
    </section>
  );
}

function HallOfShame() {
  const open = usePranks((s) => s.hallOfShame);
  const badges = useApp((s) => s.badges);
  const title = useCopyLine('titles', 'hall-of-shame') || 'Hall of Shame';
  if (!open) return null;
  const close = () => usePranks.setState({ hallOfShame: false });
  const earned = badges.filter((b) => b.earnedAt !== null).length;
  return (
    <Dialog label={title} onCancel={close}>
      <h2 className={ui.dialogTitle}>{title}</h2>
      <p className={ui.dialogBody}>
        {earned} of {badges.length} merit badges. Nothing to be proud of.
      </p>
      <ul className={styles.badges} aria-label="Merit badges">
        {badges.map((badge) => (
          <li key={badge.id} className={badge.earnedAt === null ? styles.locked : undefined}>
            <span aria-hidden="true">{badge.earnedAt === null ? '·' : '🏅'}</span>
            <strong>{badge.name}</strong>
            <small>
              {badge.how}
              {badge.earnedAt !== null &&
                ` Earned ${new Date(badge.earnedAt).toLocaleDateString()}.`}
            </small>
          </li>
        ))}
      </ul>
      <div className={ui.dialogActions}>
        <button type="button" className={app.button} onClick={close}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function ComplaintForm() {
  const open = usePranks((s) => s.complaint);
  const title = useCopyLine('complaint', 'title');
  const placeholder = useCopyLine('complaint', 'placeholder');
  const shred = useCopyLine('complaint', 'button');
  const [text, setText] = useState('');
  const [shredding, setShredding] = useState(false);
  if (!open) return null;
  const close = () => {
    setText('');
    setShredding(false);
    usePranks.setState({ complaint: false });
  };
  return (
    <Dialog label={title} onCancel={close}>
      <h2 className={ui.dialogTitle}>{title}</h2>
      <div className={styles.complaint}>
        {shredding ? (
          <div className={styles.shredding} aria-label="Shredding">
            {Array.from({ length: 12 }, (_, i) => (
              <span
                key={i}
                className={styles.strip}
                style={{ animationDelay: `${String(i * 40)}ms` }}
                onAnimationEnd={i === 11 ? close : undefined}
              />
            ))}
          </div>
        ) : (
          <textarea
            aria-label="Your complaint"
            placeholder={placeholder}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        )}
      </div>
      <div className={ui.dialogActions}>
        <button
          type="button"
          className={`${app.button} ${app.danger}`}
          disabled={shredding}
          onClick={() => setShredding(true)}
        >
          {shred}
        </button>
      </div>
    </Dialog>
  );
}
