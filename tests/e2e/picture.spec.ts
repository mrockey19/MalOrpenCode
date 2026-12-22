import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { computerNames, mentions, thisPerson } from '../../scripts/this-mac';
import { tempDir } from '../../scripts/temp-run';
import { promptOf, scenarios } from '../fixtures/scenarios';
import { launch, openProjectAndNewSession, sendPrompt, setWindowSize } from './app';

/**
 * The README's picture: the page the app opens on, with projects and sessions made up for it.
 * docs/app.png is a copy of what this writes, made by hand once somebody has looked at it.
 */

const PICTURE = 'test-results/picture/app.png';

const PROJECTS = {
  'taco-truck': ['Put the menu online', 'Why is the salsa page down?'],
  'mixtape-club': ['Swap lists by mail', 'Side B plays first'],
  'softball-league': ['Rainout texts', 'Fix the standings', 'Who has the bats?'],
};

test("the README's picture shows the main page, and nothing of whoever took it", async () => {
  // He is slow enough to be at work on his answer for as long as this takes: the sign is lit.
  const running = await launch({ stepDelayMs: 60_000 });
  const { app, page } = running;
  await setWindowSize(running, { width: 1280, height: 800 });
  const folders = tempDir('picture');
  for (const [project, titles] of Object.entries(PROJECTS)) {
    const folder = join(folders, project);
    mkdirSync(folder);
    for (const title of titles) {
      await openProjectAndNewSession(running, folder);
      await rename(page, 'New session', title);
    }
  }
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await page.getByRole('button', { name: 'New session', exact: true }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: 'Pull up a stool' })).toBeVisible();
  await page.mouse.move(0, 0);

  const text = await page.locator('body').innerText();
  expect(text).toContain('mixtape-club');
  const { user, home } = thisPerson();
  for (const folder of [home, tmpdir()]) expect(text).not.toContain(folder);
  const named = [user, ...computerNames()].filter((name) => mentions(text, name));
  expect(named).toEqual([]);

  await page.screenshot({ path: PICTURE });
  expect(running.consoleErrors).toEqual([]);
  await app.close();
});

async function rename(page: Page, from: string, to: string): Promise<void> {
  const row = page.getByTestId('session-row').filter({ hasText: from });
  await row.hover();
  await row.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  const input = page.getByLabel(`New name for ${from}`);
  await input.fill(to);
  await input.press('Enter');
  await expect(page.getByTestId('session-row').filter({ hasText: to })).toBeVisible();
}
