import { createContext, useContext } from 'react';
import type { Item } from '../conversation/items';
import { effectFor, isClaudesItem, isSoberItem, slurFor } from '../effects/effects';
import fx from '../effects/effects.module.css';
import { copyToClipboard } from '../effects/rehype-slur';
import { useEffects } from '../effects/live';
import type { BarState } from '../../../shared/bar';
import { sendToEngine } from '../engine-link';
import { useApp } from '../state';
import { formatTurnUsage } from '../workspace/usage';
import type { SessionInfo } from '../../../shared/workspace';
import { ApprovalCard } from './ApprovalCard';
import bar from '../bar/bar.module.css';
import { Bottle } from '../bar/Bottle';
import { doneLine, thinkingPhrase } from '../bar/phrases';
import { Reply } from './Markdown';
import { QuestionCard } from './QuestionCard';
import { ToolCard } from './ToolCard';
import styles from './conversation.module.css';
import ui from './workspace.module.css';

/**
 * How drunk he is now, for the sway of the items under it. A tool card's nested items take
 * none of their own: they sway with their card.
 */
export const BarStateContext = createContext<BarState | null>(null);

export function ItemView(props: {
  item: Item;
  session: SessionInfo;
  /** Whether the session is working now, so an unfinished call can say it didn't finish. */
  working: boolean;
}) {
  const state = useContext(BarStateContext);
  const sober = isSoberItem(props.item);
  const effect = isClaudesItem(props.item) ? effectFor(state ?? undefined) : null;
  return (
    <div
      className={`${fx.item} ${sober ? fx.sober : effect !== null ? fx[effect] : ''}`}
      data-sober={sober || undefined}
      data-fx={effect ?? undefined}
      data-item-id={props.item.id}
    >
      <ItemBody {...props} />
    </div>
  );
}

function ItemBody({
  item,
  session,
  working,
}: {
  item: Item;
  session: SessionInfo;
  working: boolean;
}) {
  const sessionId = session.id;
  switch (item.type) {
    case 'user':
      return <UserTurn item={item} session={session} working={working} />;
    case 'usage':
      return <TurnUsage item={item} />;
    case 'text': {
      const slur = slurFor(item);
      return (
        <>
          <div
            className={`${styles.assistant} ${item.streaming ? styles.streaming : ''}`}
            data-testid="assistant-text"
            data-streaming={item.streaming}
            data-slurred={slur !== undefined || undefined}
          >
            <Reply
              text={item.text}
              streaming={item.streaming}
              {...(slur !== undefined && { slur })}
            />
          </div>
          {!item.streaming && (
            <button
              type="button"
              className={styles.copyReply}
              aria-label="Copy reply"
              data-tip="Copy what Claude wrote"
              onClick={() => copyToClipboard(item.text)}
            >
              Copy
            </button>
          )}
        </>
      );
    }
    case 'thinking':
      return <Thinking item={item} />;
    case 'tool':
      return <ToolCard item={item} session={session} working={working} />;
    case 'permission':
      return <ApprovalCard item={item} sessionId={sessionId} />;
    case 'question':
      return <QuestionCard item={item} sessionId={sessionId} />;
    case 'tasks':
      return (
        <ul className={styles.tasks} aria-label="Task list">
          {item.items.map((task, i) => (
            <li key={`${String(i)}-${task.content}`}>
              {task.status === 'completed' ? '☑' : task.status === 'in_progress' ? '◐' : '☐'}{' '}
              {task.content}
            </li>
          ))}
        </ul>
      );
    case 'turn-end':
      return (
        <div className={styles.turnEnd} data-testid="turn-end" data-outcome={item.outcome}>
          {item.outcome === 'interrupted'
            ? 'Stopped'
            : `Failed${item.message ? `: ${item.message}` : ''}`}
        </div>
      );
    case 'error':
      return (
        <div className={styles.error} role="alert">
          {item.message}
        </div>
      );
    case 'bar':
      return item.detail === undefined ? (
        <div className={bar.bartender} data-testid="bar-event" data-type={item.barType}>
          {item.label}
        </div>
      ) : (
        <details className={bar.pour} data-testid="bar-event" data-type={item.barType}>
          <summary>
            <Pour id={item.id} drip={item.barType === 'drip'} state={item.state} /> {item.label}
          </summary>
          <pre className={bar.pourDetail} aria-label="What Claude was told">
            {item.detail}
          </pre>
        </details>
      );
  }
}

/** What Claude thought, folded under a phrase for how drunk he was. */
function Thinking({ item }: { item: Extract<Item, { type: 'thinking' }> }) {
  const phrase = useApp((s) => thinkingPhrase(s.copy.lines, item));
  return (
    <details className={styles.thinking} data-testid="thinking">
      <summary aria-label={phrase === 'Thinking' ? undefined : `Thinking: ${phrase}`}>
        {phrase}
      </summary>
      <div className={styles.thinkingText}>{item.text}</div>
    </details>
  );
}

/** The line under a finished turn: how long it took, said his way, and the tokens it used. */
function TurnUsage({ item }: { item: Extract<Item, { type: 'usage' }> }) {
  const { durationMs } = item;
  const done = useApp((s) =>
    durationMs === undefined ? null : doneLine(s.copy.lines, { ...item, durationMs }),
  );
  const showCost = useApp((s) => s.settings.showCost);
  const used = formatTurnUsage(item.usage, showCost);
  return (
    <div className={ui.turnUsage} data-testid="turn-usage">
      {done !== null && <Bottle state={item.state} height={24} />}
      {done === null ? used : `${done} · ${used}`}
    </div>
  );
}

/** A prompt, its images, and what can be done from it: fork the session, or rewind files. */
function UserTurn({
  item,
  session,
  working,
}: {
  item: Extract<Item, { type: 'user' }>;
  session: SessionInfo;
  working: boolean;
}) {
  const startRewind = useApp((s) => s.startRewind);
  return (
    <div className={ui.userTurn}>
      <div className={styles.user} data-testid="user-turn">
        {item.text}
        {item.images !== undefined && (
          <div className={ui.thumbs}>
            {item.images.map((image, i) => (
              <img
                key={i}
                className={ui.thumb}
                alt={`Image ${String(i + 1)}`}
                src={`data:${image.mediaType};base64,${image.data}`}
              />
            ))}
          </div>
        )}
      </div>
      <div className={ui.turnActions}>
        <button
          type="button"
          className={ui.turnAction}
          disabled={session.expired}
          onClick={() =>
            sendToEngine({ type: 'fork-session', sessionId: session.id, turnId: item.id })
          }
        >
          Fork from here
        </button>
        <button
          type="button"
          className={ui.turnAction}
          disabled={session.readOnly || session.expired || working}
          data-tip={working ? 'Wait for the turn to finish' : undefined}
          onClick={() => startRewind(session.id, item.id)}
        >
          Rewind files to here
        </button>
      </div>
    </div>
  );
}

/** The bottle on a pour line: it slides in and gets knocked back when the shot was just poured. */
function Pour({ id, drip, state }: { id: string; drip: boolean; state: BarState | undefined }) {
  const fresh = useEffects((s) => s.fresh.has(id));
  return (
    <span className={fresh ? (drip ? fx.dripFresh : fx.pourFresh) : bar.poured}>
      <Bottle state={state} height={drip ? 18 : 21} />
    </span>
  );
}
