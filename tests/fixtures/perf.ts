import type { Scenario, ScenarioStep } from '../../src/engine/claude/scripted/scenario';
import bashPermission from './engine/bash-permission';
import plainReply from './engine/plain-reply';

/**
 * Long scenarios for the performance checks, made from the recordings by repeating their
 * messages with fresh ids: a reply that streams for a while, and a session long enough to hold
 * about 2,000 transcript events. Nothing here is recorded by hand; only the counts are chosen.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The text deltas in the long reply: about 9 s of streaming at 5 ms a step. */
export const LONG_REPLY_DELTAS = 1_800;
/** Tool calls in the long session; each adds a call, its result and a reply to the transcript. */
export const LONG_SESSION_ROUNDS = 700;
/** Tool calls in a session just long enough to be windowed on screen. */
const LONGISH_SESSION_ROUNDS = 200;

function sdkOf(step: ScenarioStep | undefined): Record<string, unknown> {
  if (step === undefined || !('sdk' in step)) throw new Error('expected a recorded SDK message');
  return step.sdk;
}

/** A copy of recorded steps with every id in `ids` and every uuid made unique to round `n`. */
function renumber(steps: ScenarioStep[], ids: string[], n: number): ScenarioStep[] {
  return JSON.parse(JSON.stringify(steps), (key, value: unknown) => {
    if (typeof value !== 'string') return value;
    if (ids.includes(value)) return `${value}_${String(n)}`;
    if (key === 'uuid' && UUID.test(value))
      return `${value.slice(0, 24)}${n.toString(16).padStart(12, '0')}`;
    return value;
  }) as ScenarioStep[];
}

function withPrompt(steps: ScenarioStep[], prompt: string): ScenarioStep[] {
  return steps.map((step) => ('userTurn' in step ? { userTurn: prompt } : step));
}

function deltas(steps: ScenarioStep[]): ScenarioStep[] {
  return steps.filter((step) => {
    const event =
      'sdk' in step ? (step.sdk as { event?: { delta?: { type?: string } } }).event : undefined;
    return event?.delta?.type === 'text_delta';
  });
}

/** The plain reply, its text streamed over and over. */
function longReply(): Scenario {
  const steps = plainReply.steps;
  const streamed = deltas(steps);
  const firstDelta = steps.indexOf(streamed[0] as ScenarioStep);
  const lastDelta = steps.indexOf(streamed[streamed.length - 1] as ScenarioStep);
  const rounds = Math.ceil(LONG_REPLY_DELTAS / streamed.length);
  const repeated = Array.from({ length: rounds }, (_, n) => renumber(streamed, [], n + 1)).flat();
  const text = streamed
    .map((step) => (sdkOf(step) as { event: { delta: { text: string } } }).event.delta.text)
    .join('');
  const final = JSON.parse(JSON.stringify(steps[lastDelta + 1])) as ScenarioStep;
  const message = (sdkOf(final) as { message: { content: { type: string; text?: string }[] } })
    .message;
  message.content = message.content.map((block) =>
    block.type === 'text' ? { ...block, text: text.repeat(rounds) } : block,
  );
  return {
    name: 'long-reply',
    description: `${plainReply.description} (its text streamed ${String(rounds)} times)`,
    steps: withPrompt(
      [...steps.slice(0, firstDelta), ...repeated, final, ...steps.slice(lastDelta + 2)],
      'Pour a long one for the bar',
    ),
  };
}

/** The Bash recording's call, result and reply, over and over in one turn, with no card. */
function longSession(name: string, prompt: string, times: number): Scenario {
  const steps = bashPermission.steps;
  const kinds = steps.map((step) => ('sdk' in step ? (step.sdk as { type?: string }).type : ''));
  const call = kinds.indexOf('assistant');
  const result = kinds.indexOf('user');
  const reply = kinds.lastIndexOf('assistant');
  const round = [steps[call], steps[result], steps[reply]] as ScenarioStep[];
  const ids = round.flatMap((step) => {
    const message = (sdkOf(step) as { message?: { id?: string; content?: { id?: string }[] } })
      .message;
    return [message?.id, ...(message?.content ?? []).map((block) => block.id)].filter(
      (id): id is string => typeof id === 'string',
    );
  });
  const rounds = Array.from({ length: times }, (_, n) => renumber(round, ids, n + 1)).flat();
  const init = steps
    .filter((step) => 'sdk' in step && kinds[steps.indexOf(step)] === 'system')
    .slice(0, 1);
  return {
    name,
    description: `${bashPermission.description} (its call, result and reply ${String(times)} times, no card)`,
    steps: withPrompt(
      [{ userTurn: '' }, ...init, ...rounds, steps[steps.length - 1] as ScenarioStep],
      prompt,
    ),
  };
}

export const perf = {
  longReply: longReply(),
  longSession: longSession('long-session', 'Run up the long tab for the bar', LONG_SESSION_ROUNDS),
  longishSession: longSession(
    'longish-session',
    'Run up a longish tab for the bar',
    LONGISH_SESSION_ROUNDS,
  ),
} satisfies Record<string, Scenario>;
