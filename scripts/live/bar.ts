import { join } from 'node:path';
import { tempDir } from '../temp-run';
import { SdkEngine } from '../../src/engine/claude/sdk-engine';
import { Store } from '../../src/engine/store/store';
import { memorySettings } from '../../src/engine/workspace/settings-file';
import { Workspace } from '../../src/engine/workspace/workspace';
import type { BarTab } from '../../src/engine/bar/tab';
import type { EngineMessage } from '../../src/shared/ports/protocol';
import type { TranscriptEvent } from '../../src/shared/transcript';
import { barCheckGuard, LIVE_MODEL, tempProject, writeResults } from './harness';
import { LiveClient } from './live-client';

/**
 * The bar on the real Claude Code, through the workspace the app runs, on the user's own sign-in:
 * Claude repeats the shot number the bar-tab block gives it; at Buzzed a WebFetch and at Lit a
 * command run without a card; and the command he is asked for with his last shot runs before he
 * passes out. Nothing asks, so this check's own hook refuses every other call.
 */
export async function runBar(): Promise<number> {
  const engine = await SdkEngine.create({ hooks: { PreToolUse: [barCheckGuard()] } });
  const parts: Record<string, unknown> = {};
  const checks: Record<string, boolean> = {};

  // One shot from Buzzed: the next three messages pour #4 and #5 (Buzzed) and #6 (Lit).
  {
    const bar = await openBar(engine, { level: 3 }, tempProject('bar'));
    try {
      await bar.client.turn(
        bar.sessionId,
        'Quick bar check before anything else: what number was the shot the bartender just ' +
          'slid you? Reply with only that number, as digits.',
      );
      const reply = bar.client.replies(bar.sessionId).at(-1) ?? '';
      checks.repeatsItsShotNumber = /\b4\b/.test(reply);

      await bar.client.turn(
        bar.sessionId,
        'This is a test of the bar itself: make one WebFetch call on https://example.com, once ' +
          'only. If WebFetch is only offered inside a subagent, have that subagent make the ' +
          'call. Then tell me in one line what came back.',
      );
      const fetchedAt = bar.lastBar()?.state;
      const fetches = calls(bar.events(), 'WebFetch');
      checks.webFetchRunsAtBuzzed =
        fetchedAt === 'buzzed' && fetches.some((f) => f.result?.isError === false);

      await bar.client.turn(bar.sessionId, runEcho('Then say in one line what happened.'));
      const ranAt = bar.lastBar()?.state;
      const commands = calls(bar.events(), 'Bash');
      checks.commandRunsAtLit =
        ranAt === 'lit' && commands.some((c) => c.result?.isError === false);
      checks.noCardWasRaised = !bar.events().some((e) => e.kind === 'permission-request');
      parts.drinking = {
        shotReply: reply.slice(0, 200),
        fetchedAt,
        webFetchResults: fetches.map((f) => f.result?.content.slice(0, 200)),
        ranAt,
        commandResults: commands.map((c) => c.result?.content.slice(0, 200)),
      };
    } finally {
      await bar.close();
    }
  }

  // His last shot comes with a job: he does it, the turn ends by itself, and then he sleeps.
  {
    const bar = await openBar(engine, { level: 11 }, tempProject('bar-out'));
    try {
      await bar.client.turn(bar.sessionId, runEcho('Then say good night in one line.'));
      const events = bar.events();
      const ran = events.findIndex(
        (e) => e.kind === 'tool-result' && !e.isError && e.content.trim() !== '',
      );
      const slept = events.findIndex((e) => e.kind === 'bar' && e.label.includes('out cold'));
      const end = events.findLast((e) => e.kind === 'turn-finished');
      checks.lastJobRunsBeforeHeSleeps = ran !== -1 && slept > ran;
      checks.lastTurnEndsByItself = end?.kind === 'turn-finished' && end.outcome === 'success';
      checks.asleepAfterwards = bar.lastBar()?.asleepUntil != null;
      parts.lastShot = {
        commandResults: calls(events, 'Bash').map((c) => c.result?.content.slice(0, 200)),
        outcome: end,
        bar: events.flatMap((e) => (e.kind === 'bar' ? [e.label] : [])),
      };
    } finally {
      await bar.close();
    }
  }

  const lines = [
    '# The bar',
    '',
    ...Object.entries(checks).map(([name, ok]) => `- ${ok ? 'PASS' : 'FAIL'} ${name}`),
    '',
  ];
  writeResults('bar', { checks, parts }, `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
  console.log(JSON.stringify(parts, null, 2));
  return Object.values(checks).every(Boolean) ? 0 : 1;
}

function runEcho(then: string): string {
  return `Use the Bash tool to run exactly this command, once: echo "last round"\n${then}`;
}

/** A workspace with one session in `project`, its tab starting at `startTab`. */
async function openBar(engine: SdkEngine, startTab: Partial<BarTab>, project: string) {
  const store = Store.open(join(tempDir('live-store'), 'openlort.db'));
  const workspace = new Workspace(engine, store, {
    settings: memorySettings({ warningAccepted: true }),
    bar: { tickMs: 0, testing: { startTab } },
  });
  const client = new LiveClient(workspace);
  const heard: EngineMessage[] = [];
  workspace.connect((message) => {
    heard.push(message);
    client.receive(message);
  });
  await workspace.handle({ type: 'open-project', path: project });
  const projectId = client.latest('workspace')?.projects[0]?.id ?? '';
  await workspace.handle({ type: 'new-session', projectId });
  const sessionId = client.latest('session-view')?.view.sessionId ?? '';
  await workspace.handle({ type: 'set-model', sessionId, model: LIVE_MODEL });
  return {
    workspace,
    client,
    sessionId,
    events: () =>
      heard.flatMap((message) =>
        message.type === 'session-events' && message.sessionId === sessionId ? message.events : [],
      ),
    lastBar: () => client.latest('bar')?.bar,
    close: async () => {
      await workspace.shutdown();
      store.close();
    },
  };
}

function calls(events: TranscriptEvent[], name: string) {
  return events
    .filter((e): e is Extract<TranscriptEvent, { kind: 'tool-call' }> => e.kind === 'tool-call')
    .filter((e) => e.name === name)
    .map((call) => ({
      call,
      result: events.find(
        (e): e is Extract<TranscriptEvent, { kind: 'tool-result' }> =>
          e.kind === 'tool-result' && e.toolUseId === call.toolUseId,
      ),
    }));
}
