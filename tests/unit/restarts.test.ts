import { describe, expect, it } from 'vitest';
import { RestartPolicy } from '../../src/main/restarts';

describe('restarting a utility process that exited', () => {
  it('restarts at once after a crash, then waits longer while it keeps crashing on start', () => {
    const policy = new RestartPolicy();
    let now = 0;
    const crashAfter = (ms: number) => {
      const started = now;
      now += ms;
      const delay = policy.delayAfterExit(started, now);
      now += delay;
      return delay;
    };
    expect([100, 100, 100, 100, 100, 100].map(crashAfter)).toEqual([
      0, 1_000, 5_000, 30_000, 30_000, 30_000,
    ]);
  });

  it('starts counting again once a process has stayed up a while', () => {
    const policy = new RestartPolicy();
    expect(policy.delayAfterExit(0, 100)).toBe(0);
    expect(policy.delayAfterExit(100, 200)).toBe(1_000);
    expect(policy.delayAfterExit(1_200, 61_200)).toBe(0);
  });
});
