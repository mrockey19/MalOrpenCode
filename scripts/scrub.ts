/**
 * Takes the person and their Mac out of a recording: who they are, their folders, their setup and
 * their sign-in's expiry date. What Claude Code streams comes in pieces cut anywhere, so a path
 * can run across several of them, where no search of the file would see it.
 */
import { BUILTIN_TOOL_NAMES } from '@anthropic-ai/claude-agent-sdk';
import type { Scenario, ScenarioStep } from '../src/engine/claude/scripted/scenario';
import type { Person } from './this-mac';

/** The folder every recorded conversation seems to have taken place in. */
const PROJECT = '/tmp/openlort-fixture';
/** The expiry date every recorded sign-in has. */
export const CREDENTIAL_EXPIRES_AT = '2027-01-01T00:00:00.000Z';

/** What to look for, and what goes in its place. */
type Rule = [RegExp, string];

/** Claude Code names the folder it keeps a project's records in after the project's path. */
const dashed = (path: string) => path.replace(/[^A-Za-z0-9]/g, '-');

const literally = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function rulesFor({ user, home, nameParts }: Person): Rule[] {
  return [
    // The temp folder of any Mac, with the folder a run of the scripts has in it.
    [
      /(?:\/private)?\/var\/folders\/[^/"\\\s]+\/[^/"\\\s]+\/T(?:\/malorpencode-\w{6})?(?![\w-])/g,
      '/tmp',
    ],
    [
      /(?:-private)?-var-folders-\w+-[A-Za-z0-9-]+?-T(?:-malorpencode-\w{6})?(?![A-Za-z0-9])/g,
      '-tmp',
    ],
    // The throwaway project a recording is made in.
    [/\/tmp\/(?:\w+-)?live-fixture-[a-z-]+-\w{6}(?!\w)/g, PROJECT],
    [/-tmp-(?:\w+-)?live-fixture-[a-z-]+-\w{6}(?!\w)/g, dashed(PROJECT)],
    [new RegExp(literally(home), 'g'), '/Users/someone'],
    [
      /(?!bar@example\.com)\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
      'someone@example.com',
    ],
    [new RegExp(literally(user), 'gi'), 'someone'],
    ...nameParts.map((part): Rule => [new RegExp(literally(part), 'gi'), 'friend']),
  ];
}

/** Removes personal details and the parts of the user's setup a fixture doesn't need. */
export function scrub(steps: ScenarioStep[], person: Person): ScenarioStep[] {
  const rules = rulesFor(person);
  const kept = structuredClone(steps.filter((step) => !isHook(step)).map(withoutSetup));
  for (const pieces of streams(kept)) {
    const cleaned = replaceAcross(
      pieces.map((piece) => piece.get()),
      rules,
    );
    pieces.forEach((piece, i) => piece.set(cleaned[i] ?? ''));
  }
  const [text = ''] = replaceAcross([JSON.stringify(kept)], rules);
  return JSON.parse(
    text.replace(/(?<="credential_expires_at":")[^"]*/g, CREDENTIAL_EXPIRES_AT),
  ) as ScenarioStep[];
}

function isHook(step: ScenarioStep): boolean {
  return (
    'sdk' in step &&
    step.sdk.type === 'system' &&
    (step.sdk.subtype === 'hook_started' ||
      step.sdk.subtype === 'hook_progress' ||
      step.sdk.subtype === 'hook_response')
  );
}

function withoutSetup(step: ScenarioStep): ScenarioStep {
  if (!('sdk' in step) || step.sdk.type !== 'system' || step.sdk.subtype !== 'init') return step;
  const init = step.sdk;
  const builtins = new Set<string>(BUILTIN_TOOL_NAMES);
  const ownServer = (name: string) => name === 'bar';
  return {
    sdk: {
      ...init,
      tools: (init.tools ?? []).filter((t) => builtins.has(t) || t.startsWith('mcp__bar__')),
      mcp_servers: (init.mcp_servers ?? []).filter((s) => ownServer(s.name ?? '')),
      slash_commands: ['compact', 'context', 'cost', 'example-skill'],
      skills: ['example-skill'],
      plugins: [],
      ...(init.agents !== undefined && { agents: ['general-purpose', 'Explore', 'Plan'] }),
    },
  };
}

/** One piece of a streamed block, wherever its text is kept. */
interface Piece {
  get: () => string;
  set: (text: string) => void;
}

/** The pieces of each block Claude Code streamed, in the order they came. */
function streams(steps: ScenarioStep[]): Piece[][] {
  const blocks: Piece[][] = [];
  const open = new Map<string, Piece[]>();
  for (const step of steps) {
    if (!('sdk' in step) || step.sdk.type !== 'stream_event') continue;
    const { event, parent_tool_use_id: parent } = step.sdk;
    if (event?.type !== 'content_block_start' && event?.type !== 'content_block_delta') continue;
    const key = `${parent ?? ''} ${String(event.index)}`;
    let block = open.get(key);
    if (block === undefined || event.type === 'content_block_start') {
      block = [];
      blocks.push(block);
      open.set(key, block);
    }
    if (event.type !== 'content_block_delta') continue;
    const delta = event.delta as Record<string, unknown>;
    for (const field of ['text', 'thinking', 'partial_json']) {
      const text = delta[field];
      if (typeof text !== 'string') continue;
      block.push({ get: () => text, set: (cleaned) => (delta[field] = cleaned) });
    }
  }
  return blocks;
}

/** What each block of a recording says once its pieces are put together. */
export function streamedTexts(scenario: Scenario): string[] {
  return streams(scenario.steps).map((pieces) => pieces.map((piece) => piece.get()).join(''));
}

/**
 * Applies the rules to the pieces as if they were one text. Each piece keeps what it had of the
 * rest, and what is put in goes to the piece where the match began.
 */
function replaceAcross(pieces: string[], rules: Rule[]): string[] {
  return rules.reduce((before, [pattern, replacement]) => {
    const whole = before.join('');
    const after = before.map(() => '');
    /** Hands the text between two places back to the pieces it came from. */
    const keep = (from: number, to: number) => {
      let start = 0;
      before.forEach((piece, i) => {
        const end = start + piece.length;
        if (from < end && to > start)
          after[i] += whole.slice(Math.max(from, start), Math.min(to, end));
        start = end;
      });
    };
    const pieceAt = (place: number) => {
      let end = 0;
      return before.findIndex((piece) => (end += piece.length) > place);
    };
    let done = 0;
    for (const match of whole.matchAll(pattern)) {
      keep(done, match.index);
      after[pieceAt(match.index)] += replacement;
      done = match.index + match[0].length;
    }
    keep(done, whole.length);
    return after;
  }, pieces);
}
