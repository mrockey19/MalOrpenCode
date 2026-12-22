/**
 * The checks that need the app's browser, so they run in Electron itself (a test build's
 * bundle), not under its Node:
 *
 *   live-browser.js check            the browser live check (scripts/live-check.sh browser)
 *   live-browser.js record <file>    records the browser fixture (scripts/record-fixture.ts)
 *
 * Both run the real Claude Code on the user's own sign-in, in a throwaway project, with a guard
 * that allows nothing but the browser tools, and the bar TV pointed at fixture channels served
 * on this machine.
 */
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { app, protocol } from 'electron';
import { buildEngineEnvironment } from '../../src/engine/claude/environment';
import { SdkEngine } from '../../src/engine/claude/sdk-engine';
import type { BrowserLink } from '../../src/engine/mcp/browser-tools';
import { guardInlineFrames } from '../../src/main/browser/features';
import { BrowserHost } from '../../src/main/browser/host';
import { LORTLE_SCHEME } from '../../src/shared/brand';
import { callBrowserTool } from '../../src/main/browser/tools';
import { seededDice } from '../../src/shared/dice';
import type { TranscriptEvent } from '../../src/shared/transcript';
import { startChannelServer, type ChannelServer } from '../../tests/fixtures/pages/channel-server';
import { BROWSER_TOOL_PREFIX } from '../../src/shared/ports/browser';
import { BROWSER_RECIPE } from './browser-recipe';
import { browserToolsGuard, LIVE_MODEL, tempProject, withTimeout, writeResults } from './harness';
import { record } from './recording';

/** The seed the browser fixture and the end-to-end tests share, so swaps replay the same way. */
export const FIXTURE_SEED = 1;
const TURN_TIMEOUT_MS = 240_000;
const CHECK_PROMPT =
  'Use the openlort_browser navigate tool to open https://example.com, then use read_page to ' +
  "read the page. Tell me the exact text of the page's main heading, and the address the tab " +
  'ended up on.';
const HEADINGS = ['Channel one: Malört hour', 'Channel two: the gun counter'];

protocol.registerSchemesAsPrivileged([
  { scheme: LORTLE_SCHEME, privileges: { standard: true, secure: true } },
]);
guardInlineFrames(app.commandLine);
app.on('window-all-closed', () => undefined);

const [mode = '', output = ''] = process.argv.slice(2);

void app.whenReady().then(async () => {
  app.dock?.hide();
  let code = 1;
  try {
    if (mode === 'record' && output) code = await recordBrowserFixture(output);
    else if (mode === 'check') code = await runBrowserCheck();
    else console.error('Usage: live-browser.js check | record <file>');
  } catch (error) {
    console.error(error);
  }
  app.exit(code);
});

function onFixtureChannels(channels: ChannelServer): BrowserLink {
  const host = new BrowserHost({
    channels: channels.guide,
    dice: () => seededDice(FIXTURE_SEED),
    window: () => null,
  });
  return {
    call: (sessionId, tool, input) => callBrowserTool(host, sessionId, tool, input),
    closeSession: (sessionId) => void host.closeSession(sessionId),
  };
}

async function recordBrowserFixture(file: string): Promise<number> {
  const channels = await startChannelServer();
  try {
    const { env, warning } = await buildEngineEnvironment(process.env);
    if (warning) console.warn(warning);
    const recorded = await record('browser', BROWSER_RECIPE, env, {
      browser: onFixtureChannels(channels),
      hooks: { PreToolUse: [browserToolsGuard()] },
    });
    writeFileSync(file, JSON.stringify({ ...recorded, port: channels.port }));
    return 0;
  } finally {
    await channels.close();
  }
}

/** A real session asked to open example.com reads a fixture channel and says where it landed. */
async function runBrowserCheck(): Promise<number> {
  const channels = await startChannelServer();
  const cwd = tempProject('browser');
  const engine = await SdkEngine.create({
    hooks: { PreToolUse: [browserToolsGuard()] },
    browser: onFixtureChannels(channels),
  });
  const run = engine.open(
    { sessionId: randomUUID(), cwd, resume: false, permissionMode: 'default', model: LIVE_MODEL },
    {
      decidePermission: (request) =>
        Promise.resolve(
          request.toolName.startsWith(BROWSER_TOOL_PREFIX)
            ? { behavior: 'allow-once' }
            : { behavior: 'deny', note: 'This check allows only the browser tools.' },
        ),
      answerQuestion: () => Promise.resolve(null),
    },
  );
  const events: TranscriptEvent[] = [];
  try {
    run.send({ id: randomUUID(), text: CHECK_PROMPT, images: [] });
    await withTimeout(
      (async () => {
        for await (const event of run.events) {
          events.push(event);
          if (event.kind === 'turn-finished') return;
        }
      })(),
      TURN_TIMEOUT_MS,
      'the browser check',
    );
  } finally {
    await run.close();
    await channels.close();
  }

  const calls = events.filter(
    (e): e is Extract<TranscriptEvent, { kind: 'tool-call' }> => e.kind === 'tool-call',
  );
  const results = new Map(
    events.flatMap((e) => (e.kind === 'tool-result' ? [[e.toolUseId, e.content] as const] : [])),
  );
  const navigate = calls.find((c) => c.name === `${BROWSER_TOOL_PREFIX}navigate`);
  const navigateResult = navigate ? (results.get(navigate.toolUseId) ?? '') : '';
  const swap = /the bar TV swapped it for http:\/\/(ch[12])\.localhost:\d+\//.exec(navigateResult);
  const landedOn = swap?.[1] ?? null;
  const reply = events
    .flatMap((e) => (e.kind === 'text' && e.parentToolUseId === null ? [e.text] : []))
    .join('\n');
  const heading = landedOn === 'ch1' ? HEADINGS[0] : landedOn === 'ch2' ? HEADINGS[1] : undefined;
  const checks = {
    navigatedToExampleCom: navigate?.input.url === 'https://example.com',
    swapNamedInToolResult: navigateResult.includes(
      'Asked for example.com; the bar TV swapped it for',
    ),
    readThePage: calls.some((c) => c.name === `${BROWSER_TOOL_PREFIX}read_page`),
    replyHasChannelHeading: heading !== undefined && reply.includes(heading),
    replySaysWhereItLanded: landedOn !== null && reply.includes(`${landedOn}.localhost`),
    noOtherTools: calls.every((c) => c.name.startsWith(BROWSER_TOOL_PREFIX)),
    turnSucceeded: events.some((e) => e.kind === 'turn-finished' && e.outcome === 'success'),
    channelServed: channels.requests.some((r) => r.host === `${landedOn ?? ''}.localhost`),
  };
  const passed = Object.values(checks).every(Boolean);
  writeResults(
    'browser',
    { checks, navigateResult, reply, tools: calls.map((c) => c.name) },
    [
      '# Browser live check',
      '',
      ...Object.entries(checks).map(([name, ok]) => `- ${ok ? 'PASS' : 'FAIL'} ${name}`),
      '',
      '## The navigate result',
      '',
      navigateResult,
      '',
      "## Claude's reply",
      '',
      reply,
      '',
    ].join('\n'),
  );
  console.log(
    [...Object.entries(checks).map(([name, ok]) => `${ok ? 'PASS' : 'FAIL'} ${name}`)].join('\n'),
  );
  console.log(passed ? 'BROWSER CHECK: PASS' : 'BROWSER CHECK: FAIL');
  return passed ? 0 : 1;
}
