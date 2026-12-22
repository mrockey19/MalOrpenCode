import { expect, test } from '@playwright/test';
import { promptOf, scenarios } from '../fixtures/scenarios';
import {
  askQuestion,
  dismissQuestion,
  launch,
  openProjectAndNewSession,
  pickMode,
  sendPrompt,
  waitUntilReady,
} from './app';

test('a conversation: streaming, a command, a question, Stop, and a relaunch', async () => {
  const first = await launch({ stepDelayMs: 40 });
  const { page } = first;
  await openProjectAndNewSession(first);

  // Streamed text grows in place, then settles.
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await expect(page.locator('[data-testid="assistant-text"][data-streaming="true"]')).toBeVisible();
  await waitUntilReady(page);
  await expect(page.getByTestId('assistant-text').last()).toContainText(/welcome/i);
  await expect(page.locator('[data-streaming="true"]')).toHaveCount(0);

  // A Bash command just runs.
  await sendPrompt(page, promptOf(scenarios.bashPermission));
  await expect(page.locator('[data-tool="Bash"]').getByTestId('tool-output')).toContainText(
    'one Malört, neat',
  );
  await waitUntilReady(page);

  // A question card holds the turn, and takes an answer.
  const question = await askQuestion(page);
  await expect(page.getByTestId('status-line')).toHaveAttribute('data-phase', 'waiting');
  await question.getByRole('button', { name: /Shot glass/ }).click();
  await question.getByRole('button', { name: 'Answer' }).click();
  await expect(page.getByTestId('question-resolved')).toContainText('Shot glass');
  await waitUntilReady(page);

  // Stop ends a turn mid-stream.
  await sendPrompt(page, promptOf(scenarios.interrupted));
  await expect(page.locator('[data-testid="assistant-text"][data-streaming="true"]')).toBeVisible();
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByTestId('turn-end').last()).toHaveAttribute('data-outcome', 'interrupted');
  await expect(page.getByTestId('status-line')).toHaveAttribute('data-phase', 'stopped');
  await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0);
  expect(first.consoleErrors).toEqual([]);
  await first.app.close();

  // After a relaunch, the session and its transcript are back.
  const second = await launch({ dataDir: first.dataDir });
  const sessionButton = second.page.getByRole('button', { name: /Pour me a first round/ });
  await sessionButton.click();
  await expect(second.page.getByTestId('user-turn')).toHaveCount(4);
  await expect(second.page.getByTestId('assistant-text').first()).toContainText(/welcome/i);
  await expect(second.page.locator('[data-tool="Bash"]')).toContainText('tab.txt');
  await expect(second.page.getByTestId('turn-end')).toHaveAttribute('data-outcome', 'interrupted');
  expect(second.consoleErrors).toEqual([]);
  await second.app.close();
});

test('messages sent while Claude works wait in a queue', async () => {
  const running = await launch({ stepDelayMs: 40 });
  const { page } = running;
  await openProjectAndNewSession(running);
  await askQuestion(page);
  await sendPrompt(page, promptOf(scenarios.plainReply), { queued: true });
  await expect(page.getByTestId('queued')).toContainText('Pour me a first round');

  await dismissQuestion(page);
  await expect(page.getByTestId('queued')).toHaveCount(0);
  await expect(page.getByTestId('user-turn')).toHaveCount(2);
  await waitUntilReady(page);
  await expect(page.getByTestId('assistant-text').last()).toContainText(/welcome/i);
  await running.app.close();
});

test('Stop hands queued messages back to the composer instead of sending them', async () => {
  const running = await launch({ stepDelayMs: 40 });
  const { page } = running;
  await openProjectAndNewSession(running);
  await askQuestion(page);
  await sendPrompt(page, 'pour the next round later', { queued: true });

  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByTestId('turn-end').last()).toHaveAttribute('data-outcome', 'interrupted');
  await expect(page.getByTestId('queued')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Message' })).toHaveValue(
    'pour the next round later',
  );
  await expect(page.getByTestId('user-turn')).toHaveCount(1);
  await running.app.close();
});

test('a kill mid-stream loses no conversation', async () => {
  const first = await launch({ stepDelayMs: 150 });
  await openProjectAndNewSession(first);
  await sendPrompt(first.page, promptOf(scenarios.interrupted));
  await expect(
    first.page.locator('[data-testid="assistant-text"][data-streaming="true"]'),
  ).toBeVisible();
  first.app.process().kill('SIGKILL');

  const second = await launch({ dataDir: first.dataDir });
  await second.page.getByRole('button', { name: /Write a 400-word story/ }).click();
  await expect(second.page.getByTestId('user-turn')).toContainText('Write a 400-word story');
  await expect(second.page.getByRole('textbox', { name: 'Message' })).toBeEnabled();
  expect(second.consoleErrors).toEqual([]);
  await second.app.close();
});

test('Always allow on a card saves only what the card says', async () => {
  const running = await launch({ settings: { showModePicker: true } });
  const { page } = running;
  await openProjectAndNewSession(running);
  await pickMode(page, 'Ask first');
  await sendPrompt(page, promptOf(scenarios.gitPush));
  const card = page.getByTestId('approval-card');
  const always = card.getByRole('button', { name: /^Always allow/ });
  await expect(always).toContainText('in this project (saved to its local settings)');
  await always.click();
  await expect(page.getByTestId('approval-resolved')).toContainText('Always allowed');
  await waitUntilReady(page);
  await running.app.close();
});

test('a signed-out Claude Code gets a card that says how to sign in', async () => {
  const running = await launch({ signIn: 'signed-out' });
  const card = running.page.getByRole('region', { name: 'Sign in to Claude Code' });
  await expect(card).toContainText(
    "Claude Code isn't signed in. Open Terminal, paste this and sign in. Then come back.",
  );
  await expect(card).toContainText('claude auth login');
  await expect(card.getByRole('button', { name: 'Copy' })).toHaveCount(2);
  await expect(card).toContainText('Using an API key or a cloud provider?');
  await expect(card.getByRole('button', { name: 'Check again' })).toBeVisible();
  await running.app.close();
});
