import { expect, test } from '@playwright/test';
import {
  enginePid,
  killEngine,
  launch,
  openProjectAndNewSession,
  sendPrompt,
  waitUntilReady,
} from './app';
import { promptOf, scenarios } from '../fixtures/scenarios';

test('a message sent while the engine restarts reaches the new engine', async () => {
  const running = await launch();
  const { app, page } = running;
  await openProjectAndNewSession(running);

  // The first crash restarts the engine at once; a second one soon after waits a second.
  await killEngine(app);
  await expect(page.getByRole('alert')).toContainText("MalÖrpenCode's engine restarted");
  await page.getByRole('alert').click();
  await expect.poll(() => enginePid(app)).not.toBeNull();
  await killEngine(app);
  // Main tells the window once it has seen the exit; the restart itself waits a full second.
  await page.waitForTimeout(500);

  await sendPrompt(page, promptOf(scenarios.plainReply));
  await expect(page.getByTestId('assistant-text').last()).toContainText('Welcome to the bar');
  await waitUntilReady(page);
  await app.close();
});
