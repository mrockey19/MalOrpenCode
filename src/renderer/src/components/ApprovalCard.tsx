import { useState } from 'react';
import type { Item } from '../conversation/items';
import { describeTool, inputDetail } from '../conversation/tool-display';
import { sendToEngine } from '../engine-link';
import { tellBartender } from '../pranks/bartender';
import type { PermissionDecision } from '../../../shared/transcript';
import app from './app.module.css';
import styles from './conversation.module.css';

type PermissionItem = Extract<Item, { type: 'permission' }>;

const RESOLVED_TEXT: Record<PermissionDecision['behavior'], string> = {
  'allow-once': 'Allowed once',
  'always-allow': 'Always allowed',
  deny: 'Denied',
};

/** An Allow once sooner than this after the card came up was given without reading it. */
const QUICK_ALLOW_MS = 2_000;

/** Claude Code asking before a tool call. A sober zone: plain words, real buttons only. */
export function ApprovalCard({ item, sessionId }: { item: PermissionItem; sessionId: string }) {
  const [note, setNote] = useState('');
  // When the card came up, for the roast of an Allow that came too quick to have read it.
  const [shownAt] = useState(() => Date.now());
  const { request, decision } = item;
  const display = describeTool(request.toolName, request.input);

  if (decision !== null) {
    const extra = decision.behavior === 'deny' && decision.note ? `: ${decision.note}` : '';
    return (
      <div className={styles.resolved} data-testid="approval-resolved">
        {RESOLVED_TEXT[decision.behavior]} · {display.name} {display.target}
        {extra}
      </div>
    );
  }

  const decide = (choice: PermissionDecision) =>
    sendToEngine({
      type: 'decide-permission',
      sessionId,
      requestId: request.requestId,
      decision: choice,
    });
  const offer = request.alwaysAllow;
  const alwaysLabel =
    offer === null
      ? null
      : `Always allow ${offer.rules
          .map(({ rule, savedTo }) =>
            savedTo === 'session'
              ? `${rule} in this session`
              : `${rule} in this project (saved to its local settings)`,
          )
          .join('; ')}`;

  return (
    <section className={styles.card} data-testid="approval-card" aria-label="Approval">
      <h2 className={styles.cardTitle}>{request.title ?? `Claude wants to use ${display.name}`}</h2>
      {request.description !== undefined && (
        <p className={styles.cardReason}>{request.description}</p>
      )}
      <pre className={styles.cardDetail}>{inputDetail(request.toolName, request.input)}</pre>
      {request.blockedPath !== undefined && (
        <p className={styles.cardReason}>
          Outside the folders Claude Code may use: {request.blockedPath}
        </p>
      )}
      {request.decisionReason !== undefined && (
        <p className={styles.cardReason}>{request.decisionReason}</p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={`${app.button} ${request.defaultToNo ? '' : app.primary}`}
          onClick={() => {
            decide({ behavior: 'allow-once' });
            if (Date.now() - shownAt < QUICK_ALLOW_MS)
              tellBartender('quick-approve', { sessionId });
          }}
        >
          Allow once
        </button>
        {alwaysLabel !== null && (
          <button
            type="button"
            className={app.button}
            onClick={() => decide({ behavior: 'always-allow' })}
          >
            {alwaysLabel}
          </button>
        )}
        <input
          className={styles.note}
          aria-label="Note for Claude"
          placeholder="Optional note for Claude"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button
          type="button"
          className={`${app.button} ${app.danger}`}
          autoFocus={request.defaultToNo}
          onClick={() =>
            decide(note.trim() ? { behavior: 'deny', note: note.trim() } : { behavior: 'deny' })
          }
        >
          Deny
        </button>
      </div>
    </section>
  );
}
