import { create } from 'zustand';
import type { Popup, PrankAnswer, PrankTrigger, Receipt, Toast } from '../../../shared/pranks';
import { CHAOS_LEVELS, type ChaosLevel } from '../../../shared/settings';
import { sendToEngine } from '../engine-link';
import { useApp } from '../state';
import { routeAnswer } from './holds';
import { currentHold } from './world';

/**
 * The window's side of the Bartender: it asks him when something happens (a click on a gag
 * target, a minute gone by, a turn over), unless a hold says not now, and shows what he answers.
 */

export interface ShownToast extends Toast {
  id: number;
}

interface PranksState {
  /** A gag waiting on its answer (with the click it holds up), or a joke card. */
  popup: (Popup & { goAhead?: () => void }) | null;
  toasts: ShownToast[];
  receipt: { sessionId: string; receipt: Receipt } | null;
  hallOfShame: boolean;
  complaint: boolean;
}

export const usePranks = create<PranksState>()(() => ({
  popup: null,
  toasts: [],
  receipt: null,
  hallOfShame: false,
  complaint: false,
}));

/** How long a toast stays; a fake error dismisses itself sooner, last call stays longer. */
const TOAST_MS: Record<Toast['kind'], number> = {
  roast: 7_000,
  rename: 8_000,
  badge: 7_000,
  'fake-error': 4_000,
  'last-call': 9_000,
};

/** A gag holds up its click this long at most; then the click goes ahead without one. */
const GAG_WAIT_MS = 400;

const waiting = new Map<string, (answer: PrankAnswer | null) => void>();
let toastIds = 0;

/** Tells the Bartender something happened; whatever he answers shows when it may. */
export function tellBartender(
  trigger: PrankTrigger,
  extra: { sessionId?: string; active?: boolean; detail?: string; count?: number } = {},
): void {
  sendToEngine({
    type: 'prank-trigger',
    trigger,
    requestId: null,
    held: currentHold() !== null,
    ...extra,
  });
}

/**
 * An answer came from the engine: a waiting click takes it, one nobody asked for shows, and a
 * late answer to a click that already went ahead is dropped.
 */
export function receivePrank(answer: PrankAnswer): void {
  const route = routeAnswer(answer, (id) => waiting.has(id));
  if (route === 'waiting' && answer.requestId !== null) waiting.get(answer.requestId)?.(answer);
  if (route === 'show') show(answer);
}

/**
 * Runs a click on a gag target: now and then the Bartender asks "are you sure?" first, and the
 * click goes ahead only if the user says so. Neither answer ever approves anything else.
 */
export function gagged(action: () => void): void {
  const held = currentHold() !== null;
  if (held) {
    sendToEngine({ type: 'prank-trigger', trigger: 'gag-click', requestId: null, held: true });
    action();
    return;
  }
  const requestId = crypto.randomUUID();
  const done = (answer: PrankAnswer | null) => {
    if (!waiting.delete(requestId)) return;
    // A card or dialog may have come up while the answer was on its way: then no gag either.
    if (answer?.popup?.kind === 'gag' && currentHold() === null) {
      usePranks.setState({ popup: { ...answer.popup, goAhead: action } });
    } else action();
  };
  waiting.set(requestId, done);
  setTimeout(() => done(null), GAG_WAIT_MS);
  sendToEngine({ type: 'prank-trigger', trigger: 'gag-click', requestId, held: false });
}

/** The user answered a gag. */
export function answerGag(yes: boolean): void {
  const popup = usePranks.getState().popup;
  usePranks.setState({ popup: null });
  sendToEngine({ type: 'gag-answered', yes });
  if (yes) popup?.goAhead?.();
}

/** "Another one" on a joke card. */
export function anotherJoke(): void {
  const requestId = crypto.randomUUID();
  waiting.set(requestId, (answer) => {
    waiting.delete(requestId);
    usePranks.setState({ popup: answer?.popup ?? null });
  });
  sendToEngine({ type: 'another-joke', requestId });
}

export function neverAgain(line: { deck: string; id: string }): void {
  sendToEngine({ type: 'never-again', deck: line.deck, lineId: line.id });
}

/** Turns the chaos dial down one notch, and says where it is now. */
export function dialItDown(): ChaosLevel {
  const at = CHAOS_LEVELS.indexOf(useApp.getState().settings.chaos);
  const chaos = CHAOS_LEVELS[Math.max(0, at - 1)] ?? 'off';
  sendToEngine({ type: 'update-settings', settings: { chaos } });
  return chaos;
}

export function dismissToast(id: number): void {
  usePranks.setState((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
}

function show(answer: PrankAnswer): void {
  // An answer that arrives after a hold began waits for nothing: it is dropped.
  if (currentHold() !== null) return;
  if (answer.popup !== null && usePranks.getState().popup === null) {
    usePranks.setState({ popup: answer.popup });
  }
  for (const toast of answer.toasts) {
    const id = ++toastIds;
    usePranks.setState((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));
    setTimeout(() => dismissToast(id), TOAST_MS[toast.kind]);
  }
}
