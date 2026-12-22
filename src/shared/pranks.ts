/**
 * The Bartender's pranks as windows see them. The engine decides what comes and when, by the
 * chaos dial and what was shown today; a window decides whether it may show anything now (the
 * holds) and shows it.
 */

import type { BarState } from './bar';

/** What can prompt a prank, or tell the Bartender something he roasts the user for. */
export const PRANK_TRIGGERS = [
  /** The window opened. */
  'launch',
  /** A button marked as a gag target was clicked. */
  'gag-click',
  /** A minute went by with the window open. */
  'minute',
  'turn-finished',
  'turn-failed',
  /** A real error reached the window: no fake one follows it within two minutes. */
  'real-error',
  'settings-opened',
  /** An Allow once came within two seconds of its card. */
  'quick-approve',
  /** A commit Claude made, its message in `detail`. */
  'commit',
  /** Claude changed a file in the small hours. */
  'late-edit',
  /** The browser has `count` tabs. */
  'browser-tabs',
] as const;
export type PrankTrigger = (typeof PRANK_TRIGGERS)[number];

/** Browser tabs enough for the Bartender to say something about the RAM. */
export const MANY_BROWSER_TABS = 6;

/** The small hours, when a message or an edit gets the Bartender's attention: midnight to 5. */
export const SMALL_HOURS = { from: 0, to: 5 } as const;

export interface GagButtonView {
  label: string;
  /** What pressing it does, shown in small print under the label. */
  does: 'go-ahead' | 'cancel';
}

/** A line from a deck, as a pop-up or toast shows it. */
export interface DeckLineView {
  deck: string;
  id: string;
  text: string;
  buttons?: GagButtonView[];
}

/** A pop-up: an "are you sure?" gag on a click, or a joke card. */
export type Popup = { kind: 'gag'; line: DeckLineView } | { kind: 'joke'; line: DeckLineView };

export const TOAST_KINDS = ['roast', 'rename', 'badge', 'fake-error', 'last-call'] as const;
export type ToastKind = (typeof TOAST_KINDS)[number];

export interface Toast {
  kind: ToastKind;
  title: string;
  text: string;
  /** The deck line it came from, for "never show this again". */
  line?: { deck: string; id: string };
}

/** The Bartender's answer to a trigger: at most one pop-up, and any toasts due. */
export interface PrankAnswer {
  /** The trigger's request id, so a gag can be matched to its click. */
  requestId: string | null;
  popup: Popup | null;
  toasts: Toast[];
}

/** A merit badge in the Hall of Shame. */
export interface BadgeView {
  id: string;
  name: string;
  /** How it is earned. */
  how: string;
  earnedAt: number | null;
}

/** A session's bar tab receipt, shown when it is archived. Nothing is ever charged. */
export interface Receipt {
  title: string;
  shots: number;
  tokens: number;
  minutes: number;
  stops: number;
  dignity: number;
}

/** A fixed line, and the state it belongs to when its deck goes by how drunk he is. */
export interface BarCopyLine {
  text: string;
  tier?: BarState;
}

/** The fixed lines windows show, by deck and line id, and this launch's tagline. */
export interface BarCopy {
  lines: Record<string, Record<string, BarCopyLine>>;
  tagline: string;
}
