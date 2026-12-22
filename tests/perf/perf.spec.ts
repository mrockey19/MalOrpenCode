import { execFileSync, spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import {
  launch,
  newDataDir,
  newSessionOpen,
  openProjectAndNewSession,
  sendPrompt,
  tempProject,
  waitUntilReady,
  type RunningApp,
} from '../e2e/app';
import { APP_FILE_NAME } from '../../src/shared/brand';
import { LONG_SESSION_ROUNDS } from '../fixtures/perf';
import { promptOf, scenarios } from '../fixtures/scenarios';

/**
 * The performance targets, measured on this Mac: the packaged app's cold start, and on the test
 * build with the scripted engine, a send's round trip, input delay with six sessions working, a
 * 2,000-event transcript scrolling, and the app's memory. Claude Code's own processes aren't
 * part of any number here: the scripted engine stands in for them.
 */

const PACKAGED = resolve(`dist/mac-arm64/${APP_FILE_NAME}.app/Contents/MacOS/${APP_FILE_NAME}`);
const RESULTS = resolve('test-results/perf');
/** Each measure as it is taken: a failed test restarts the worker, which loses what it held. */
const TAKEN = join(RESULTS, 'measures.jsonl');
/** Sends a test makes: enough for a p95, short of Blackout at the veteran's tolerance. */
const SENDS = 15;
/**
 * How long the app is left alone before its memory is judged. Chromium's GPU process holds
 * extra tiles and buffers while content moves, and gives them back once it is still.
 */
const SETTLE_MS = 5_000;

interface Measure {
  label: string;
  value: number;
  unit: string;
  target: number;
  /** Whether the value must stay at or under the target (most), or reach it (frame rate). */
  atMost: boolean;
  detail: string;
  /** Reported for context, with no target to hold. */
  info?: true;
}

test.beforeAll(() => {
  mkdirSync(RESULTS, { recursive: true });
  if (test.info().workerIndex === 0) writeFileSync(TAKEN, '');
});

function holds(measure: Measure): boolean {
  return measure.atMost ? measure.value <= measure.target : measure.value >= measure.target;
}

function record(measure: Measure): void {
  appendFileSync(TAKEN, `${JSON.stringify(measure)}\n`);
  const verdict = measure.info === true ? 'INFO' : holds(measure) ? 'PASS' : 'FAIL';
  console.log(
    `${verdict}  ${measure.label}: ${measure.value.toFixed(1)} ${measure.unit} (target ${measure.atMost ? '≤' : '≥'} ${String(measure.target)}) ${measure.detail}`,
  );
  if (measure.info === true) return;
  if (measure.atMost) expect.soft(measure.value, measure.label).toBeLessThanOrEqual(measure.target);
  else expect.soft(measure.value, measure.label).toBeGreaterThanOrEqual(measure.target);
}

test.afterAll(() => {
  const measures = readFileSync(TAKEN, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Measure);
  writeFileSync(join(RESULTS, 'results.json'), `${JSON.stringify(measures, null, 2)}\n`);
  const rows = measures.map((m) => {
    const limit = m.info === true ? '—' : `${m.atMost ? '≤' : '≥'} ${String(m.target)} ${m.unit}`;
    const verdict = m.info === true ? 'for context' : holds(m) ? 'holds' : 'MISSED';
    return `| ${m.label} | ${m.value.toFixed(1)} ${m.unit} | ${limit} | ${verdict} | ${m.detail} |`;
  });
  writeFileSync(
    join(RESULTS, 'results.md'),
    ['| Target | Measured | Limit | | How |', '| -- | -- | -- | -- | -- |', ...rows, ''].join('\n'),
  );
});

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)] ?? NaN;
}

/**
 * The memory macOS charges the app's processes together (what Activity Monitor shows), in MB.
 * Summing each process's resident memory instead would count the Electron framework they share
 * once per process.
 */
async function appMemory(app: ElectronApplication): Promise<{ mb: number; parts: string }> {
  const processes = await app.evaluate(({ app: electronApp }) =>
    electronApp.getAppMetrics().map((metric) => ({
      pid: metric.pid,
      name:
        metric.serviceName === 'node.mojom.NodeService'
          ? (metric.name ?? 'utility')
          : metric.type === 'Utility'
            ? (metric.serviceName ?? 'utility').replace(/^.*\./, '')
            : metric.type,
    })),
  );
  const report = execFileSync(
    '/usr/bin/footprint',
    ['--format', 'bytes', '--noCategories', ...processes.flatMap(({ pid }) => ['-p', String(pid)])],
    { encoding: 'utf8' },
  );
  const mb = (bytes: string | undefined) => Number(bytes) / 2 ** 20;
  const total = /Summary Footprint: (\d+) B/.exec(report) ?? /Footprint: (\d+) B/.exec(report);
  if (!total?.[1]) throw new Error(`footprint gave no total:\n${report}`);
  const each = processes.map(({ pid, name }) => {
    const own = new RegExp(`\\[${String(pid)}\\]: 64-bit\\s+Footprint: (\\d+) B`).exec(report);
    return `${name} ${mb(own?.[1]).toFixed(0)}`;
  });
  return { mb: mb(total[1]), parts: each.join(', ') };
}

/** Keeps the window drawing frames at full speed while it is measured, even behind others. */
async function inFront(running: RunningApp): Promise<void> {
  await running.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win?.webContents.setBackgroundThrottling(false);
    win?.setAlwaysOnTop(true);
    win?.focus();
  });
  const cdp = await running.page.context().newCDPSession(running.page);
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
}

test('the packaged app starts to a usable window', async () => {
  expect(existsSync(PACKAGED), 'package the app first: pnpm dist').toBe(true);
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined && !/^(CLAUDE|ANTHROPIC|ELECTRON_RUN_AS_NODE)/.test(entry[0]),
    ),
  );
  /** Starts the packaged app's smoke run; how long it took to be usable, and to start its code. */
  const launchOnce = async (): Promise<{ usable: number; codeStarted: number }> => {
    const report = join(newDataDir(), 'smoke.json');
    const launchedAt = Date.now();
    const code = await new Promise<number | null>((done) => {
      const child = spawn(PACKAGED, ['--smoke', `--smoke-report=${report}`], {
        env,
        stdio: 'ignore',
      });
      child.on('exit', done);
    });
    expect(code).toBe(0);
    const { usableAt, startedAt } = JSON.parse(readFileSync(report, 'utf8')) as {
      usableAt: number;
      startedAt: number;
    };
    return { usable: usableAt - launchedAt, codeStarted: startedAt - launchedAt };
  };
  // pnpm dist just made a new app, which macOS checks once, before any of its code runs.
  const first = await launchOnce();
  record({
    label: "A new build's first launch, macOS's one-time check included",
    value: first.usable,
    unit: 'ms',
    target: 3_000,
    atMost: true,
    info: true,
    detail: `${String(Math.round(first.codeStarted))} ms passed before the app's own code started`,
  });
  const runs: number[] = [];
  for (let i = 0; i < 3; i++) runs.push((await launchOnce()).usable);
  record({
    label: 'Packaged cold start to a usable window',
    value: Math.max(...runs),
    unit: 'ms',
    target: 3_000,
    atMost: true,
    detail: `slowest of 3 launches (${runs.map((r) => String(Math.round(r))).join(', ')} ms) after that check, each on a new data folder: exec to the window holding the engine's snapshot`,
  });
});

test('a send reaches the engine quickly on a warm session', async () => {
  // Every send pours a shot; the veteran's tolerance keeps him awake through them all.
  const running = await launch({ stepDelayMs: 1, settings: { tolerance: 'veteran' } });
  const { page } = running;
  await inFront(running);
  await openProjectAndNewSession(running, tempProject());
  const prompt = promptOf(scenarios.plainReply);
  await sendPrompt(page, prompt);
  await waitUntilReady(page);

  const box = page.getByRole('textbox', { name: 'Message' });
  const samples: number[] = [];
  for (let i = 0; i < SENDS; i++) {
    await box.fill(prompt);
    await page.evaluate(() => {
      const turns = () => document.querySelectorAll('[data-testid="user-turn"]').length;
      const before = turns();
      const timing = window as unknown as { sendMs?: Promise<number> };
      timing.sendMs = new Promise((done) => {
        let pressedAt = 0;
        window.addEventListener(
          'keydown',
          (event) => {
            if (event.key === 'Enter') pressedAt = performance.now();
          },
          { capture: true },
        );
        const watch = new MutationObserver(() => {
          if (pressedAt > 0 && turns() > before) {
            watch.disconnect();
            done(performance.now() - pressedAt);
          }
        });
        watch.observe(document.body, { childList: true, subtree: true });
      });
    });
    await box.press('ControlOrMeta+Enter');
    samples.push(
      await page.evaluate(() => (window as unknown as { sendMs: Promise<number> }).sendMs),
    );
    await waitUntilReady(page);
  }
  record({
    label: 'Send to the engine taking it, warm session',
    value: percentile(samples, 95),
    unit: 'ms',
    target: 150,
    atMost: true,
    detail: `p95 of ${String(SENDS)} sends (median ${percentile(samples, 50).toFixed(1)} ms): keypress to the prompt coming back from the engine onto the screen, a round trip that includes the one-way send`,
  });
  await running.app.close();
});

test('typing stays responsive with six sessions working', async () => {
  const running = await launch({ stepDelayMs: 5 });
  const { page } = running;
  await inFront(running);
  const folder = tempProject();
  await openProjectAndNewSession(running, folder);
  const name = folder.split('/').pop() ?? '';
  const prompt = promptOf(scenarios.longReply);
  for (let i = 0; i < 6; i++) {
    if (i > 0) {
      const rows = await page.getByTestId('session-row').count();
      await page.getByRole('button', { name: `New session in ${name}` }).click();
      await expect(page.getByTestId('session-row')).toHaveCount(rows + 1);
      await newSessionOpen(page);
    }
    await sendPrompt(page, prompt);
  }
  await expect(page.getByLabel('working')).toHaveCount(6);

  const box = page.getByRole('textbox', { name: 'Message' });
  await box.click();
  await page.evaluate(() => {
    const delays: number[] = [];
    (window as unknown as { inputDelays: number[] }).inputDelays = delays;
    window.addEventListener(
      'keydown',
      (event) => delays.push(performance.now() - event.timeStamp),
      {
        capture: true,
      },
    );
  });
  await page.keyboard.type('Another round for the six of us, and put it on the tab please.', {
    delay: 25,
  });
  const delays = await page.evaluate(
    () => (window as unknown as { inputDelays: number[] }).inputDelays,
  );
  await expect(page.getByLabel('working')).toHaveCount(6);
  record({
    label: 'Input delay with 6 sessions working',
    value: percentile(delays, 95),
    unit: 'ms',
    target: 50,
    atMost: true,
    detail: `p95 of ${String(delays.length)} keystrokes (median ${percentile(delays, 50).toFixed(1)} ms, worst ${Math.max(...delays).toFixed(1)} ms) typed while six replies streamed`,
  });
  const working = await appMemory(running.app);
  record({
    label: 'App memory while 6 sessions stream',
    value: working.mb,
    unit: 'MB',
    target: 500,
    atMost: true,
    info: true,
    detail: `macOS's footprint of all MalÖrpenCode's processes together, mid-stream (${working.parts} MB)`,
  });
  await expect(page.getByLabel('working')).toHaveCount(0);
  await page.waitForTimeout(SETTLE_MS);
  const settled = await appMemory(running.app);
  record({
    label: "App memory after 6 sessions' long replies",
    value: settled.mb,
    unit: 'MB',
    target: 500,
    atMost: true,
    detail: `macOS's footprint of all MalÖrpenCode's processes together, settled ${String(SETTLE_MS / 1_000)} s after the replies (${settled.parts} MB); Claude Code's own processes come on top`,
  });
  await running.app.close();
});

test('a 2,000-event transcript scrolls smoothly', async () => {
  const dataDir = newDataDir();
  const folder = tempProject();
  const writing = await launch({
    dataDir,
    stepDelayMs: 0,
    bar: { startTab: { designatedDriver: true } },
  });
  await openProjectAndNewSession(writing, folder);
  await sendPrompt(writing.page, promptOf(scenarios.longSession));
  await waitUntilReady(writing.page);
  await writing.app.close();

  const running = await launch({ dataDir });
  const { page } = running;
  await inFront(running);
  const openedAt = Date.now();
  await page
    .getByTestId('session-row')
    .filter({ hasText: /long tab/ })
    .getByRole('button')
    .first()
    .click();
  // The prompt, then a call, its result and a reply per round: one item for the call and result.
  const events = 1 + 3 * LONG_SESSION_ROUNDS;
  const conversation = page.getByLabel('Conversation');
  await expect
    .poll(async () => Number(await conversation.getAttribute('data-items')))
    .toBeGreaterThanOrEqual(1 + 2 * LONG_SESSION_ROUNDS);
  await expect(page.getByTestId('assistant-text').last()).toBeInViewport();
  const openMs = Date.now() - openedAt;
  expect(events).toBeGreaterThanOrEqual(2_000);

  const frames = await page.evaluate(async (durationMs) => {
    const scroller = document.querySelector<HTMLElement>('[aria-label="Conversation"]');
    if (!scroller) throw new Error('no conversation on screen');
    scroller.scrollTop = scroller.scrollHeight;
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const distance = scroller.scrollHeight - scroller.clientHeight;
    const gaps: number[] = [];
    return new Promise<{ gaps: number[]; elapsed: number }>((done) => {
      const start = performance.now();
      let last = start;
      const step = (now: number) => {
        gaps.push(now - last);
        last = now;
        const t = Math.min(1, (now - start) / durationMs);
        scroller.scrollTop = distance * (1 - t);
        if (t < 1) requestAnimationFrame(step);
        else done({ gaps, elapsed: now - start });
      };
      requestAnimationFrame(step);
    });
  }, 4_000);
  const fps = frames.gaps.length / (frames.elapsed / 1_000);
  const slow = frames.gaps.filter((gap) => gap > 1_000 / 55).length;
  record({
    label: 'A 2,000-event transcript scrolling',
    value: fps,
    unit: 'fps',
    target: 55,
    atMost: false,
    detail: `${String(events)} events scrolled top to bottom over 4 s (${String(slow)} of ${String(frames.gaps.length)} frames over 18 ms; the session opened in ${String(openMs)} ms)`,
  });
  const scrolled = await appMemory(running.app);
  record({
    label: 'App memory right after scrolling a 2,000-event transcript',
    value: scrolled.mb,
    unit: 'MB',
    target: 500,
    atMost: true,
    info: true,
    detail: `macOS's footprint of all MalÖrpenCode's processes together (${scrolled.parts} MB)`,
  });
  await page.waitForTimeout(SETTLE_MS);
  const settled = await appMemory(running.app);
  record({
    label: 'App memory with a 2,000-event transcript open',
    value: settled.mb,
    unit: 'MB',
    target: 500,
    atMost: true,
    detail: `macOS's footprint of all MalÖrpenCode's processes together, settled ${String(SETTLE_MS / 1_000)} s after scrolling (${settled.parts} MB)`,
  });
  await running.app.close();
});
