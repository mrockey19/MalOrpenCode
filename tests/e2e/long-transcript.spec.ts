import { expect, test } from '@playwright/test';
import { launch, openProjectAndNewSession, sendPrompt, tempProject } from './app';
import { promptOf, scenarios } from '../fixtures/scenarios';

/**
 * A long transcript is windowed: only what's around the screen is on the page, and it still
 * follows the newest message and scrolls back to the first.
 */
test('a long transcript renders only around the screen, follows the newest and scrolls back', async () => {
  const running = await launch({ stepDelayMs: 0, bar: { startTab: { designatedDriver: true } } });
  const { page } = running;
  await openProjectAndNewSession(running, tempProject());
  await sendPrompt(page, promptOf(scenarios.longishSession));
  const status = page.getByTestId('status-line');
  await expect(status).toHaveAttribute('data-phase', /idle/, { timeout: 60_000 });

  const conversation = page.getByLabel('Conversation');
  await expect(conversation).toHaveAttribute('data-items', /^\d+$/);
  expect(Number(await conversation.getAttribute('data-items'))).toBeGreaterThan(400);
  const rendered = await page.getByTestId('tool-card').count();
  expect(rendered).toBeGreaterThan(0);
  expect(rendered).toBeLessThan(100);
  await expect(page.getByTestId('assistant-text').last()).toBeInViewport();

  await conversation.evaluate((el) => (el.scrollTop = 0));
  const first = page.getByTestId('user-turn').first();
  await expect(first).toContainText('longish tab');
  await expect(first).toBeInViewport();

  await conversation.evaluate((el) => (el.scrollTop = el.scrollHeight));
  // Back at the newest, the first prompt has left the page again.
  await expect(page.getByTestId('user-turn')).toHaveCount(0);
  await sendPrompt(page, promptOf(scenarios.plainReply));
  await expect(status).toHaveAttribute('data-phase', /idle/, { timeout: 20_000 });
  const newest = page.getByTestId('assistant-text').last();
  await expect(newest).toContainText('Welcome to the bar');
  await expect(newest).toBeInViewport();
  await running.app.close();
});

test('scrolling up holds when a message lands before the page hears of the scroll', async () => {
  const running = await launch({ stepDelayMs: 1, bar: { startTab: { designatedDriver: true } } });
  const { page } = running;
  await openProjectAndNewSession(running, tempProject());
  await sendPrompt(page, promptOf(scenarios.longishSession));
  const conversation = page.getByLabel('Conversation');
  const undone = await conversation.evaluate(async (el) => {
    const frame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 0)));
    while (el.scrollHeight < el.clientHeight * 3) await frame();
    let count = 0;
    for (let i = 0; i < 20; i++) {
      el.scrollTop = el.scrollHeight;
      await frame();
      let heardAt = 0;
      el.addEventListener('scroll', () => (heardAt = el.scrollTop), { once: true });
      el.scrollTop = 0;
      // Busy for a moment, so what arrives meanwhile is drawn before the scroll is heard of.
      const until = performance.now() + 30;
      while (performance.now() < until);
      await frame();
      if (heardAt > 0) count += 1;
    }
    return count;
  });
  expect(undone).toBe(0);
  await running.app.close();
});

test('sending a message goes back to the newest, where what he asks can be seen', async () => {
  const running = await launch({ stepDelayMs: 0, bar: { startTab: { designatedDriver: true } } });
  const { page } = running;
  await openProjectAndNewSession(running, tempProject());
  await sendPrompt(page, promptOf(scenarios.longishSession));
  const status = page.getByTestId('status-line');
  await expect(status).toHaveAttribute('data-phase', /idle/, { timeout: 60_000 });
  await page.getByLabel('Conversation').evaluate((el) => (el.scrollTop = 0));
  await expect(page.getByTestId('user-turn').first()).toBeInViewport();
  await expect(status).not.toBeInViewport();

  const box = page.getByRole('textbox', { name: 'Message' });
  await box.fill(promptOf(scenarios.askQuestion));
  await box.press('Enter');
  await expect(page.getByTestId('question-card')).toBeInViewport();
  await expect(status).toBeInViewport();
  await running.app.close();
});

test('a long transcript keeps following the newest while he writes', async () => {
  // Just fast enough for messages to land while the page is still measuring the last ones.
  for (const stepDelayMs of [1, 4, 8]) {
    const running = await launch({ stepDelayMs, bar: { startTab: { designatedDriver: true } } });
    const { page } = running;
    await openProjectAndNewSession(running, tempProject());
    await sendPrompt(page, promptOf(scenarios.longishSession));
    const status = page.getByTestId('status-line');
    await expect(status).toHaveAttribute('data-phase', /idle/, { timeout: 60_000 });
    const conversation = page.getByLabel('Conversation');
    expect(Number(await conversation.getAttribute('data-items'))).toBeGreaterThan(300);
    const left = () =>
      conversation.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
    await expect.poll(left, `${String(stepDelayMs)} ms apart`).toBeLessThan(2);
    await running.app.close();
  }
});
