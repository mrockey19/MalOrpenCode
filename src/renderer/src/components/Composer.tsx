import { useMemo } from 'react';
import type { SessionStatus } from '../conversation/items';
import { sendToEngine } from '../engine-link';
import { currentPlatform, sendHint } from '../keymap';
import { useApp } from '../state';
import { commandList } from '../workspace/commands';
import type { QueuedMessage } from '../../../shared/ports/protocol';
import type { ImageAttachment } from '../../../shared/transcript';
import type { SessionInfo } from '../../../shared/workspace';
import { formatTimeLeft, useNow } from '../bar/nap';
import bar from '../bar/bar.module.css';
import fx from '../effects/effects.module.css';
import app from './app.module.css';
import { MessageBox } from './MessageBox';
import { PlanUse } from './PlanUse';
import styles from './conversation.module.css';
import ui from './workspace.module.css';

const NO_IMAGES: ImageAttachment[] = [];

/**
 * A session's message box: while Claude works, sent messages wait in a queue over it, and Stop is
 * beside it.
 */
export function Composer({
  session,
  working,
  busy,
  queued,
  waitingForSlot,
  status,
  asleepUntil = null,
  passingOut = false,
  hammered = false,
  onSend,
}: {
  session: SessionInfo;
  working: boolean;
  /** Whether there is anything to stop: a turn, or what he does by himself after one. */
  busy: boolean;
  queued: QueuedMessage[];
  waitingForSlot: boolean;
  status: SessionStatus;
  /** While he sleeps off a Blackout, nothing is sent; the draft waits. */
  asleepUntil?: number | null;
  passingOut?: boolean;
  /** While he's Hammered the message box sways a little; what is sent is what was typed. */
  hammered?: boolean;
  /** A message has left the box. */
  onSend?: () => void;
}) {
  const sessionId = session.id;
  const out = asleepUntil !== null || passingOut;
  const now = useNow(asleepUntil !== null);
  const draft = useApp((s) => s.drafts[sessionId] ?? '');
  const images = useApp((s) => s.attachments[sessionId] ?? NO_IMAGES);
  const catalog = useApp((s) => s.catalogs[session.projectId]);
  const keymapOverrides = useApp((s) => s.settings.keymap);
  const maxWorking = useApp((s) => s.settings.maxWorkingSessions);
  const unqueue = useApp((s) => s.unqueue);
  const setDraft = useApp((s) => s.setDraft);
  const setAttachments = useApp((s) => s.setAttachments);
  const messageLeft = useApp((s) => s.messageLeft);
  const commands = useMemo(
    () => commandList(catalog?.commands ?? [], status),
    [catalog?.commands, status],
  );

  const send = (text: string) => {
    sendToEngine({ type: 'send', sessionId, text, images });
    setDraft(sessionId, '');
    setAttachments(sessionId, []);
    messageLeft();
    onSend?.();
  };

  return (
    <MessageBox
      text={draft}
      images={images}
      onText={(text) => setDraft(sessionId, text)}
      onImages={(change) =>
        setAttachments(sessionId, change(useApp.getState().attachments[sessionId] ?? NO_IMAGES))
      }
      onSend={send}
      projectId={session.projectId}
      commands={commands}
      closed={out}
      sendLabel={working || waitingForSlot ? 'Queue' : 'Send'}
      textClassName={hammered ? fx.drunkBox : undefined}
      above={
        <>
          {waitingForSlot && (
            <div className={ui.waiting} role="status" data-testid="waiting-for-slot">
              Waiting for a free seat: {maxWorking}{' '}
              {maxWorking === 1 ? 'session is' : 'sessions are'} working, the most Settings allow at
              once.
            </div>
          )}
          {queued.length > 0 && (
            <ul className={styles.queue} aria-label="Queued messages">
              {queued.map(({ id, text, images: queuedImages }) => (
                <li key={id} className={styles.queued} data-testid="queued">
                  <span className={styles.queuedText}>
                    Queued: {text}
                    {queuedImages.length > 0 && ` (${String(queuedImages.length)} image(s))`}
                  </span>
                  <button
                    type="button"
                    className={app.iconButton}
                    aria-label="Remove from queue"
                    onClick={() => unqueue(sessionId, id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      }
      beside={
        <>
          {busy && (
            <button
              type="button"
              className={`${app.button} ${app.danger}`}
              onClick={() => sendToEngine({ type: 'stop', sessionId })}
            >
              Stop
            </button>
          )}
          {out && (
            <span className={bar.asleep} data-testid="asleep" role="status">
              {asleepUntil !== null
                ? `He's asleep. Back in ${formatTimeLeft(asleepUntil, now)}.`
                : "He's passing out."}
            </span>
          )}
        </>
      }
      below={
        <div className={styles.composerHint}>
          <span>{sendHint(keymapOverrides, currentPlatform(), true)}</span>
          <PlanUse />
          {status.model !== undefined && <span className={styles.hintModel}>{status.model}</span>}
        </div>
      }
    />
  );
}
