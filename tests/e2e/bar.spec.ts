import { expect, test, type Page } from '@playwright/test';
import {
  barLines,
  canHandOverTheKeys,
  driverSwitch,
  handOverTheKeys,
  launch,
  openProjectAndNewSession,
  pickMode,
  sendPrompt,
  waitUntilReady,
  type LaunchOptions,
} from './app';
import { promptOf, scenarios } from '../fixtures/scenarios';

/**
 * The bar on scripted sessions: shots poured per message and per drip, the tiers, order cards and
 * accents in what Claude is told, passing out and waking, the designated driver, and the gate on
 * tool calls. The dice are seeded, so every run deals the same.
 */

const ORDER_CARD = 'Order card (new jobs only; a follow-up keeps your twist):';
const ACCENT = 'Accent: talk like';

async function start(options: LaunchOptions) {
  const running = await launch(options);
  await openProjectAndNewSession(running);
  return running;
}

/** Sends a prompt and waits for its turn to end. */
async function turn(page: Page, prompt: string) {
  await sendPrompt(page, prompt);
  await waitUntilReady(page);
}

function lastResult(page: Page) {
  return page.getByTestId('tool-output').last();
}

test('scripted turns walk the tiers, dealing cards and starting accents only where they may', async () => {
  const running = await start({ settings: { tolerance: 'lightweight' }, bar: { seed: 5 } });
  const { page } = running;
  for (let i = 0; i < 7; i++) await turn(page, promptOf(scenarios.plainReply));

  const pours = (await barLines(page)).filter((line) => line.type === 'shot');
  expect(pours.map((p) => p.label)).toEqual([
    'Shot #1 · Malört Face',
    'Shot #2 · Buzzed',
    'Shot #3 · Lit',
    'Shot #4 · Lit',
    'Shot #5 · Hammered',
    'Shot #6 · Hammered',
    'Shot #7 · Blackout',
  ]);
  for (const pour of pours) {
    expect(pour.told).toContain(`The bartender slides you shot #${pour.label.slice(6, 7)}.`);
  }
  // Hammered deals a card every time; Blackout never deals one.
  expect(pours[4]?.told).toContain(ORDER_CARD);
  expect(pours[5]?.told).toContain(ORDER_CARD);
  expect(pours[6]?.told).not.toContain(ORDER_CARD);
  // Accents start from Buzzed up, never at Malört Face, and never on the Blackout block.
  expect(pours[0]?.told).not.toContain(ACCENT);
  expect(pours[6]?.told).not.toContain(ACCENT);
  expect(pours.slice(1, 6).some((p) => p.told.includes(ACCENT))).toBe(true);

  // He passed out: the turn ended, he sleeps, Send waits and the switch is locked.
  await expect(page.getByTestId('bar-event').last()).toHaveText(
    "Bartender: he's out cold. Let him sleep it off.",
  );
  await expect(page.getByTestId('bar-tab')).toHaveAttribute('data-state', 'blackout');
  await expect(page.getByTestId('nap-timer')).toBeVisible();
  expect(await canHandOverTheKeys(page)).toBe(false);
  await page.getByRole('textbox', { name: 'Message' }).fill('one more');
  await expect(page.getByRole('button', { name: 'Send' })).toBeDisabled();
  await expect(page.getByTestId('session-bar')).toHaveText('💤 7');
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('he finishes the turn a drip took to Blackout, keeps the switch locked, and wakes Hungover with no drip', async () => {
  const running = await start({
    settings: { dripToolCalls: 1 },
    bar: { startTab: { level: 10 }, napMs: 4_000, tickMs: 500 },
    stepDelayMs: 60,
  });
  const { page } = running;
  await sendPrompt(page, promptOf(scenarios.steadySubagent));
  // The drip on the subagent's call takes him to Blackout while the Agent call still runs.
  await expect(page.getByTestId('bar-tab')).toHaveAttribute('data-state', 'blackout');
  expect(await canHandOverTheKeys(page)).toBe(false);
  await waitUntilReady(page);
  expect((await barLines(page)).map((l) => l.label)).toEqual([
    'Shot #11 · Hammered',
    'Drip: shot #12 · Blackout',
    "Bartender: he's out cold. Let him sleep it off.",
  ]);
  await expect(page.locator('[data-testid="tool-card"][data-tool="Agent"]')).toHaveAttribute(
    'data-state',
    'done',
  );
  await expect(page.getByTestId('turn-end')).toHaveCount(0);
  expect(await canHandOverTheKeys(page)).toBe(false);

  // The nap ends: he wakes at level 0, Hungover, and the first block says he just woke up.
  await expect(page.getByTestId('bar-event').last()).toHaveText(
    "Bartender: look who's up. Keep your voice down.",
    { timeout: 15_000 },
  );
  await expect(page.getByTestId('bar-tab')).toHaveAttribute('data-state', 'hungover');
  await expect.poll(() => canHandOverTheKeys(page)).toBe(true);
  const before = (await barLines(page)).length;
  await turn(page, promptOf(scenarios.bashPermission));
  const after = (await barLines(page)).slice(before);
  expect(after.map((l) => l.label)).toEqual(['No shot · Hungover']);
  expect(after[0]?.told).toContain(
    "You just woke up from passing out. If they haven't asked for something else, finish the job you were on.",
  );
  expect(after[0]?.told).not.toContain(ORDER_CARD);
  expect(after[0]?.told).not.toContain(ACCENT);

  // The designated driver: its own block, no card, no accent.
  await handOverTheKeys(page);
  await expect(page.getByTestId('bar-event').last()).toHaveText(
    "Lame. Fine. Claude's on soda water.",
  );
  await turn(page, promptOf(scenarios.plainReply));
  const driver = (await barLines(page)).at(-1);
  expect(driver?.label).toBe('No shot · Designated driver');
  expect(driver?.told).not.toContain(ORDER_CARD);
  expect(driver?.told).not.toContain(ACCENT);
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('no card at any tier: what he runs runs, and Blackout ends with the job done', async () => {
  const running = await start({ settings: { tolerance: 'lightweight', dripToolCalls: 50 } });
  const { page } = running;
  const output = page.getByTestId('tool-output');
  const jobs = [
    scenarios.gitPush, // Malört Face
    scenarios.webfetch, // Buzzed
    scenarios.editOutside, // Lit
    scenarios.gitPush, // Lit
    scenarios.bashPermission, // Hammered, on a call his dice drop
    scenarios.gitPush, // Hammered, on one they don't
  ];
  // A card would hold its turn until it was answered, and nothing here answers one.
  for (const job of jobs) await turn(page, promptOf(job));
  await expect(output.filter({ hasText: /^(Bartender:|Butterfingers)/ })).toHaveText([
    'Butterfingers. Claude dropped the Bash call on the floor. Try again.',
  ]);

  // The last one before he drops: the command runs, then he sleeps.
  await turn(page, promptOf(scenarios.bashPermission));
  await expect(output.last()).toContainText('one Malört, neat');
  await expect(output.last()).not.toContainText('Butterfingers');
  expect((await barLines(page)).slice(-2).map((l) => l.label)).toEqual([
    'Shot #7 · Blackout',
    "Bartender: he's out cold. Let him sleep it off.",
  ]);
  await expect(page.getByTestId('turn-end')).toHaveCount(0);
  await expect(page.getByTestId('nap-timer')).toBeVisible();
  await expect(page.getByTestId('approval-resolved')).toHaveCount(0);
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('a gate that throws blocks the call', async () => {
  const running = await start({ bar: { gateThrows: true } });
  const { page } = running;
  await turn(page, promptOf(scenarios.bashPermission));
  await expect(lastResult(page)).toContainText("MalÖrpenCode's gate failed on this call");
  await running.app.close();
});

test('his bottle opens a card with the shots in him and the switch', async () => {
  const running = await start({ bar: { startTab: { level: 3 } } });
  const { page } = running;
  const bottle = page.getByTestId('bar-tab');
  await turn(page, promptOf(scenarios.plainReply));
  await expect(bottle).toHaveAttribute('data-level', '4');
  await expect(bottle).toHaveText('Buzzed');
  await bottle.click();
  const card = page.getByRole('dialog', { name: 'Bar tab' });
  await expect(card).toContainText('4 shots in · Buzzed');
  await expect(await driverSwitch(page)).toBeFocused();
  await expect(card).toContainText('Sober. No act, no pranks.');

  // Water from here on: the card, the bottle and the sidebar all say so.
  await page.keyboard.press('Space');
  await expect(card.getByRole('switch')).toBeChecked();
  await expect(card).toContainText('Designated driver');
  await expect(bottle.locator('svg')).toHaveAttribute('data-bottle', 'designated-driver');
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await expect(bottle).toBeFocused();
  await expect(page.getByTestId('session-bar')).toHaveText('DD');
  expect(running.consoleErrors).toEqual([]);
  await running.app.close();
});

test('the menu lists the permission modes only once settings.json asks for them', async () => {
  const plain = await start({});
  await plain.page.getByRole('button', { name: 'Session actions' }).click();
  await expect(plain.page.getByRole('menuitem').first()).toBeVisible();
  await expect(plain.page.getByRole('menuitemradio')).toHaveCount(0);
  await expect(plain.page.getByText('Permission mode')).toHaveCount(0);
  await plain.app.close();

  const running = await start({ settings: { showModePicker: true } });
  const { page } = running;
  const menu = page.getByRole('button', { name: 'Session actions' });
  const inForce = page.getByRole('menuitemradio', { checked: true });
  await menu.click();
  await expect(page.getByRole('menuitemradio')).toHaveCount(6);
  await expect(inForce).toHaveText('Bypass permissions');
  await page.keyboard.press('Escape');
  await pickMode(page, 'Plan');
  await menu.click();
  await expect(inForce).toHaveText('Plan');
  await running.app.close();
});
