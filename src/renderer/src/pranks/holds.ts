import type { SessionView } from '../../../shared/ports/protocol';
import type { ChaosLevel } from '../../../shared/settings';
import { isBusy } from '../conversation/busy';

/**
 * When the Bartender keeps his pranks to himself. A pop-up or toast never comes while the user
 * is typing or deciding something, nor anywhere the jokes are switched off.
 */

export interface HoldWorld {
  now: number;
  /** Whether the app's window has the focus. */
  focused: boolean;
  /** When the user last typed in a field. */
  typedAt: number | null;
  /** Approval and question cards waiting for an answer, in any session. */
  openCards: number;
  /** A real error is on screen. */
  realError: boolean;
  /** One of MalÖrpenCode's own dialogs is open. */
  dialogOpen: boolean;
  /** The project on screen, or picked on the main page, holds pranks. A sober folder's all do. */
  projectHeld: boolean;
  /** The session on screen has the designated driver on, or one the main page starts would. */
  designatedDriver: boolean;
  chaos: ChaosLevel;
}

export type HoldReason =
  'off' | 'project' | 'designated-driver' | 'card' | 'error' | 'dialog' | 'background' | 'typing';

/** How long after a keystroke pranks wait. */
export const TYPING_HOLD_MS = 10_000;

/** Why pranks hold off now, or null when one may come. */
export function holdReason(world: HoldWorld): HoldReason | null {
  if (world.chaos === 'off') return 'off';
  if (world.projectHeld) return 'project';
  if (world.designatedDriver) return 'designated-driver';
  if (world.openCards > 0) return 'card';
  if (world.realError) return 'error';
  if (world.dialogOpen) return 'dialog';
  if (!world.focused) return 'background';
  if (world.typedAt !== null && world.now - world.typedAt < TYPING_HOLD_MS) return 'typing';
  return null;
}

/**
 * What to do with the Bartender's answer: hand it to the click waiting on it, show it, or drop
 * it. An answer to a click that already went ahead without it is dropped: its gag would ask
 * "are you sure?" about something already done.
 */
export function routeAnswer(
  answer: { requestId: string | null },
  waitingFor: (requestId: string) => boolean,
): 'waiting' | 'show' | 'drop' {
  if (answer.requestId === null) return 'show';
  return waitingFor(answer.requestId) ? 'waiting' : 'drop';
}

/**
 * Approval and question cards waiting for an answer. Only a session where he is at it can have
 * one: a card whose run died without a word of it ending must not hold pranks off for good.
 */
export function openCardsIn(
  views: readonly Pick<SessionView, 'working' | 'onHisOwn' | 'events'>[],
) {
  let open = 0;
  for (const view of views) {
    if (!isBusy(view)) continue;
    const waiting = new Set<string>();
    for (const event of view.events) {
      if (event.kind === 'permission-request' || event.kind === 'question-request') {
        waiting.add(event.request.requestId);
      } else if (event.kind === 'permission-resolved' || event.kind === 'question-resolved') {
        waiting.delete(event.requestId);
      }
    }
    open += waiting.size;
  }
  return open;
}
