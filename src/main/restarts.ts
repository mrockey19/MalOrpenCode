/** A process that stays up this long before it exits is counted as having started fine. */
const STABLE_MS = 30_000;
/** The waits before each restart in a row of quick crashes; the last repeats. */
const DELAYS_MS = [0, 1_000, 5_000, 30_000];

/**
 * When to start a utility process again after it exits: at once the first time, then longer
 * and longer while it keeps exiting soon after it starts, so one that can't start at all (a
 * native module that won't load) is retried every half minute rather than in a tight loop.
 */
export class RestartPolicy {
  private quickExits = 0;

  /** How long to wait before restarting a process that started at `startedAt` and exited now. */
  delayAfterExit(startedAt: number, now: number): number {
    if (now - startedAt >= STABLE_MS) this.quickExits = 0;
    const delay = DELAYS_MS[Math.min(this.quickExits, DELAYS_MS.length - 1)] ?? 0;
    this.quickExits += 1;
    return delay;
  }
}
