import type { Item } from '../conversation/items';
import type { BarState } from '../../../shared/bar';
import { seedOf } from '../../../shared/slur';
import type { TranscriptEvent } from '../../../shared/transcript';

/** What drinking does to the conversation's look, by state. Sober zones take none of it. */

type BarEvent = Extract<TranscriptEvent, { kind: 'bar' }>;
export type Effect = 'lit' | 'hammered' | 'blackout' | 'hungover';
export type Sound = 'clink' | 'gulp' | 'can-crack' | 'burp';

/** Approval and question cards, Stop and failure lines and real errors: never a joke on them. */
const SOBER: ReadonlySet<Item['type']> = new Set(['permission', 'question', 'error', 'turn-end']);

export function isSoberItem(item: Pick<Item, 'type'>): boolean {
  return SOBER.has(item.type);
}

/** What Claude wrote and did: only these sway. The user's turns and the Bartender's lines hold still. */
const CLAUDES: ReadonlySet<Item['type']> = new Set(['text', 'thinking', 'tool', 'tasks']);

export function isClaudesItem(item: Pick<Item, 'type'>): boolean {
  return CLAUDES.has(item.type);
}

export function effectFor(state: BarState | undefined): Effect | null {
  switch (state) {
    case 'lit':
    case 'hammered':
    case 'blackout':
    case 'hungover':
      return state;
    default:
      return null;
  }
}

/** How a reply is slurred: by how drunk he was when he wrote it, from Lit up. */
export function slurFor(
  item: Extract<Item, { type: 'text' }>,
): { state: BarState; seed: number } | undefined {
  const state = item.state;
  if (state !== 'lit' && state !== 'hammered' && state !== 'blackout') return undefined;
  return { state, seed: seedOf(item.id) };
}

const SPILL_CHANCE = 0.3;
const SPILL_STATES: ReadonlySet<BarState> = new Set(['buzzed', 'lit', 'hammered', 'blackout']);

/** Whether a shot just poured spills, for a roll in [0, 1). */
export function spills(event: BarEvent, roll: number): boolean {
  return (
    event.type === 'shot' &&
    event.state !== undefined &&
    SPILL_STATES.has(event.state) &&
    roll < SPILL_CHANCE
  );
}

/** The sound that goes with a bar event: every fifth shot comes with an Old Style. */
export function soundFor(event: BarEvent): Sound | null {
  if (event.type === 'passed-out') return 'burp';
  if (event.type !== 'shot' && event.type !== 'drip') return null;
  const number = Number(/#(\d+)/.exec(event.label)?.[1] ?? 0);
  if (number > 0 && number % 5 === 0) return 'can-crack';
  return event.type === 'shot' ? 'clink' : 'gulp';
}
