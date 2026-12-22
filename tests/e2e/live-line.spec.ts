import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type { BarState } from '../../src/shared/bar';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  askQuestion,
  dismissQuestion,
  launch,
  openProjectAndNewSession,
  sendPrompt,
  waitUntilReady,
} from './app';

/**
 * What he mutters while he works, what each thinking block settles into, and what he says when
 * a turn is done: by how drunk he is, plain for the designated driver, and the same once the
 * conversation is opened again.
 */

function deckLines(deck: 'status' | 'done', state: BarState): string[] {
  const file = resolve(import.meta.dirname, `../../src/engine/bar/decks/${deck}.json`);
  const { lines } = JSON.parse(readFileSync(file, 'utf8')) as {
    lines: { text: string; tier: BarState }[];
  };
  return lines.filter((line) => line.tier === state).map((line) => line.text);
}

/** A deck's done lines as a pattern each: any time, then the tokens and nothing after them. */
function doneLines(state: BarState): RegExp[] {
  return deckLines('done', state).map((line) => {
    const [before = '', after = ''] = line
      .split('{time}')
      .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return new RegExp(`^${before}(\\d+m )?\\d+s${after} · [\\d.]+k? tokens$`);
  });
}

/** What stays said: his own thinking only, since Claude Code keeps no subagent's to open again. */
async function saidForGood(page: Page): Promise<{ thinking: string[]; done: string[] }> {
  const thinking = page.locator('[data-testid="thinking"]:not([data-tool] *)');
  return {
    thinking: await thinking.locator('summary').allTextContents(),
    done: await page.getByTestId('turn-usage').allTextContents(),
  };
}

test('phrases run while he works, settle into a done line, and read the same after a relaunch', async () => {
  const first = await launch({ stepDelayMs: 180 });
  const { page } = first;
  await openProjectAndNewSession(first);
  const line = page.getByTestId('status-line');
  const phrase = page.getByTestId('live-phrase');

  await sendPrompt(page, promptOf(scenarios.webfetch));
  await expect(line).toHaveAttribute('data-phase', 'working');
  await expect(phrase).toBeInViewport();
  const phrases = deckLines('status', 'malort-face');
  await expect.poll(async () => phrases.includes((await phrase.textContent()) ?? '')).toBe(true);
  const before = (await phrase.textContent()) ?? '';
  await expect(line).toContainText(/… \(\d+s · Esc to stop\)/);
  // Screen readers hear what he's doing, never the phrases.
  await expect(line.getByRole('status')).toHaveText('Working…');
  // Another phrase takes its place while the same turn runs.
  await expect(phrase).not.toHaveText(before, { timeout: 8_000 });
  expect(phrases).toContain(await phrase.textContent());

  await waitUntilReady(page, { timeout: 60_000 });
  await expect(phrase).toHaveCount(0);
  const live = await saidForGood(page);
  expect(live.done).toHaveLength(1);
  expect(doneLines('malort-face').some((pattern) => pattern.test(live.done[0] ?? ''))).toBe(true);
  expect(live.thinking.length).toBeGreaterThan(0);
  for (const said of live.thinking) expect(phrases).toContain(said);
  expect(first.consoleErrors).toEqual([]);
  await first.app.close();

  const second = await launch({ dataDir: first.dataDir });
  await second.page.getByTestId('session-row').getByRole('button').first().click();
  await expect(second.page.getByTestId('turn-usage')).toHaveCount(1);
  expect(await saidForGood(second.page)).toEqual(live);
  await second.app.close();
});

test('the designated driver works, thinks and finishes without the act', async () => {
  const running = await launch({
    stepDelayMs: 20,
    bar: { startTab: { designatedDriver: true } },
  });
  const { page } = running;
  await openProjectAndNewSession(running);
  await sendPrompt(page, promptOf(scenarios.webfetch));
  await expect(page.getByTestId('live-phrase')).toHaveText(
    /^(Working|Being responsible \(gross\))$/,
  );
  await waitUntilReady(page, { timeout: 60_000 });
  const said = await saidForGood(page);
  for (const thinking of said.thinking) expect(thinking).toBe('Thinking');
  expect(said.done).toEqual([expect.stringMatching(/^Done in (\d+m )?\d+s · [\d.]+k? tokens$/)]);
  await running.app.close();
});

test('the line is plain while a question waits, and gone once the turn is over', async () => {
  const running = await launch();
  const { page } = running;
  await openProjectAndNewSession(running);
  await askQuestion(page);
  const line = page.getByTestId('status-line');
  await expect(line).toHaveAttribute('data-phase', 'waiting');
  await expect(line).toHaveText('Waiting for you');
  await expect(line).toBeInViewport();
  await dismissQuestion(page);
  await waitUntilReady(page);
  expect((await line.boundingBox())?.height).toBeLessThan(2);
  await running.app.close();
});

test('costs show only when the settings ask for them', async () => {
  const running = await launch({ settings: { showCost: true } });
  const { page } = running;
  await openProjectAndNewSession(running);
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await waitUntilReady(page);
  await expect(page.getByTestId('turn-usage')).toContainText(/tokens · <?\$\d/);
  await running.app.close();
});

test('what he goes on to do by himself shows on the live line, and Stop ends it', async () => {
  for (const how of ['button', 'key'] as const) {
    const running = await launch({ stepDelayMs: 5 });
    const { app, page } = running;
    await openProjectAndNewSession(running);
    await sendPrompt(page, promptOf(scenarios.goesOn));
    const card = page.getByTestId('question-card');
    await expect(card).toBeVisible();
    await expect(page.getByTestId('status-line')).toHaveAttribute('data-phase', 'waiting');
    await expect(page.getByTestId('tool-card').last()).not.toContainText("didn't finish");
    await expect(page.getByLabel('working', { exact: true })).toBeVisible();
    // His turn is over, so a message would go to him at once: only Stop is back.
    const stop = page.getByRole('button', { name: 'Stop', exact: true });
    await expect(stop).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeVisible();

    if (how === 'button') await stop.click();
    else {
      await page.getByRole('textbox', { name: 'Message' }).focus();
      await page.keyboard.press('Escape');
    }
    await expect(stop).toHaveCount(0);
    await expect(page.getByTestId('status-line')).toHaveAttribute('data-phase', 'stopped');
    await expect(card.getByRole('button', { name: 'Dismiss' })).toHaveCount(0);

    await sendPrompt(page, promptOf(scenarios.plainReply));
    await waitUntilReady(page);
    await expect(page.getByTestId('assistant-text').last()).toContainText('Welcome to the bar');
    expect(running.consoleErrors).toEqual([]);
    await app.close();
  }
});
