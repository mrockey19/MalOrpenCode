import { describe, expect, it } from 'vitest';
import { plainUserAgent } from '../../src/main/browser/user-agent';

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36';

const electronSays = (app: string) =>
  CHROME.replace(' Chrome/', ` ${app} Chrome/`).replace(' Safari/', ' Electron/45.8.2 Safari/');

describe("the bar TV's user agent", () => {
  it("is Chrome's own, whatever the app is called", () => {
    // Electron leaves out letters that aren't ASCII, so the name arrives without its Ö.
    for (const app of ['MalrpenCode/0.2.0', 'MalOrpenCode/0.2.0', 'malorpencode/0.2.0', 'X/1']) {
      expect(plainUserAgent(electronSays(app))).toBe(CHROME);
    }
  });

  it("leaves Chrome's own user agent as it is", () => {
    expect(plainUserAgent(CHROME)).toBe(CHROME);
  });
});
