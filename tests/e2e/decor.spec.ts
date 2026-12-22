import { expect, test, type Page } from '@playwright/test';
import {
  askQuestion,
  dismissQuestion,
  launch,
  openProjectAndNewSession,
  waitUntilReady,
} from './app';

/** The lights, the sign and the wall: there to be looked at, and never in the way. */

const decor = (page: Page) => page.locator('[data-decor]');
const sign = (page: Page) => page.getByTestId('open-sign');
const wall = (page: Page) => page.locator('[data-decor="wall"]');

async function pickTheme(page: Page, theme: string): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('combobox', { name: 'Theme' }).selectOption(theme);
  await page.getByRole('button', { name: 'Back' }).click();
}

/** What the page's decorations animate, as the browser runs it. */
function animated(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const properties = document
      .getAnimations()
      .filter((a) => {
        const { target } = a.effect as KeyframeEffect;
        return target?.closest('[data-decor]') != null && a.playState === 'running';
      })
      .flatMap((a) => (a.effect as KeyframeEffect).getKeyframes())
      .flatMap((frame) => Object.keys(frame));
    const timing = ['offset', 'computedOffset', 'easing', 'composite'];
    return [...new Set(properties)].filter((name) => !timing.includes(name));
  });
}

test('one sign, lit while anyone works, and the wall on empty screens, moving by opacity alone', async () => {
  const running = await launch();
  const { page } = running;
  await expect(page.getByTestId('main-page').locator(wall(page)).locator('svg')).toHaveCount(2);
  await openProjectAndNewSession(running);
  // An empty conversation has the wall behind it too, where there's room, until something is said.
  await page.getByRole('button', { name: 'Hide the right panel' }).click();
  await expect(wall(page).locator('svg').first()).toBeVisible();
  const left = page.getByRole('navigation', { name: 'Projects and sessions' });
  await expect(left.locator(sign(page))).toBeVisible();
  await expect(sign(page)).toHaveCount(1);
  await expect(sign(page)).toHaveAttribute('data-lit', 'false');
  expect(await animated(page)).toEqual(['opacity']);

  await askQuestion(page);
  await expect(wall(page)).toHaveCount(0);
  await expect(sign(page)).toHaveAttribute('data-lit', 'true');
  expect(await animated(page)).toEqual(['opacity']);
  await dismissQuestion(page);
  await waitUntilReady(page);
  await expect(sign(page)).toHaveAttribute('data-lit', 'false');
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('decorations take no clicks and are nothing to a screen reader', async () => {
  const running = await launch();
  const { page } = running;
  await expect(decor(page)).toHaveCount(3);
  const hit = await decor(page).evaluateAll((nodes) =>
    nodes.map((node) => {
      const { left, top, width, height } = node.getBoundingClientRect();
      const spots = [0.1, 0.3, 0.5, 0.7, 0.9].flatMap((x) =>
        [0.2, 0.5, 0.9].map((y) => document.elementFromPoint(left + width * x, top + height * y)),
      );
      return {
        hidden: node.getAttribute('aria-hidden'),
        clicked: spots.some((spot) => spot !== null && node.contains(spot)),
      };
    }),
  );
  expect(hit).toEqual(Array(3).fill({ hidden: 'true', clicked: false }));
  await running.app.close();
});

test('nothing moves under reduced motion, and the Enterprise theme has none of it', async () => {
  const running = await launch();
  const { page } = running;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openProjectAndNewSession(running);
  await askQuestion(page);
  await expect(decor(page).first()).toBeVisible();
  expect(await animated(page)).toEqual([]);
  await dismissQuestion(page);
  await waitUntilReady(page);

  await pickTheme(page, 'enterprise');
  await expect(decor(page)).toHaveCount(0);
  await pickTheme(page, 'back-label');
  await expect(decor(page)).toHaveCount(2);
  await running.app.close();
});

test('the lights reach the other end of the widest window', async () => {
  const running = await launch();
  const { page } = running;
  const short = await page.locator('[data-decor="lights"]').evaluate((lights) => {
    // Wider than the screen the test runs on may let its window be.
    (lights as HTMLElement).style.right = 'auto';
    (lights as HTMLElement).style.width = '5000px';
    const end = lights.getBoundingClientRect().right;
    return [...lights.children].filter((drawing) => drawing.getBoundingClientRect().right < end)
      .length;
  });
  expect(short).toBe(0);
  await page.screenshot({ path: 'test-results/window/lights.png' });
  await running.app.close();
});

test('the sign goes dark when the session that was working is deleted', async () => {
  const running = await launch();
  const { page } = running;
  await openProjectAndNewSession(running);
  await askQuestion(page);
  await expect(sign(page)).toHaveAttribute('data-lit', 'true');
  const row = page.getByTestId('session-row').first();
  await row.hover();
  await row.getByRole('button', { name: /actions/i }).click();
  await page.getByRole('menuitem', { name: /^Delete/ }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Delete/ })
    .click();
  await expect(page.getByTestId('session-row')).toHaveCount(0);
  await expect(sign(page)).toHaveAttribute('data-lit', 'false');
  await running.app.close();
});
