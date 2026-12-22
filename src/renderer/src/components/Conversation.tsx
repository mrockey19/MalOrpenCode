import { useEffect, useMemo, useRef } from 'react';
import { isBusy } from '../conversation/busy';
import { buildItems, sessionStatus } from '../conversation/items';
import { sendToEngine } from '../engine-link';
import { currentPlatform, keymapFor, matchesCombo } from '../keymap';
import { useApp } from '../state';
import { useCatalog } from '../workspace/catalog';
import type { SessionInfo } from '../../../shared/workspace';
import { Composer } from './Composer';
import { LiveLine } from './LiveLine';
import { SessionHeader } from './SessionHeader';
import { Transcript, type TranscriptHandle } from './Transcript';
import styles from './conversation.module.css';
import ui from './workspace.module.css';
import { APP_NAME } from '../../../shared/brand';

export function Conversation({ session }: { session: SessionInfo }) {
  const transcript = useRef<TranscriptHandle>(null);
  const view = useApp((s) => s.views[session.id]);
  const bar = useApp((s) => s.bars[session.id]);
  const stopKey = useApp((s) => keymapFor(s.settings.keymap).stop);
  const events = useMemo(() => view?.events ?? [], [view?.events]);
  const working = view?.working ?? false;
  const busy = isBusy(view);
  const items = useMemo(() => buildItems(events), [events]);
  const status = useMemo(() => sessionStatus(events, busy), [events, busy]);

  useCatalog(session.projectId);

  useEffect(() => {
    const platform = currentPlatform();
    const onKey = (event: KeyboardEvent) => {
      // A menu, dialog or field that took the key for itself (Escape to close) isn't a Stop.
      if (event.defaultPrevented) return;
      if (busy && matchesCombo(event, stopKey, platform)) {
        event.preventDefault();
        sendToEngine({ type: 'stop', sessionId: session.id });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session.id, busy, stopKey]);

  return (
    <div className={styles.column}>
      <SessionHeader session={session} status={status} />
      <Transcript
        ref={transcript}
        session={session}
        items={items}
        loading={view === undefined}
        working={busy}
        barState={bar?.state ?? null}
      >
        <LiveLine
          status={status}
          workingSince={view?.workingSince ?? null}
          state={bar?.state ?? 'sober'}
        />
      </Transcript>
      {session.readOnly || session.expired ? (
        <div className={ui.locked} role="note" data-testid="session-locked">
          {session.expired
            ? 'Claude Code has deleted the transcript of this session (it keeps them 30 days by default).'
            : `This session was started outside ${APP_NAME}, so it is read-only here. Fork it from a message to carry on.`}
        </div>
      ) : (
        <Composer
          session={session}
          working={working}
          busy={busy}
          queued={view?.queued ?? []}
          waitingForSlot={view?.waitingForSlot ?? false}
          status={status}
          asleepUntil={bar?.asleepUntil ?? null}
          passingOut={bar?.passingOut ?? false}
          hammered={bar?.state === 'hammered'}
          onSend={() => transcript.current?.showNewest()}
        />
      )}
    </div>
  );
}
