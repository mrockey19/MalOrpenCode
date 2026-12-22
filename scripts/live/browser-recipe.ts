import { BROWSER_TOOL_PREFIX } from '../../src/shared/ports/browser';
import type { Recipe } from './recording';

/**
 * The browser fixture's conversation: Claude drives the bar TV through each of its tools, on
 * fixture channels served on this machine. Recorded in Electron (scripts/live/browser-main.ts),
 * since the tools need the app's browser.
 */

export const BROWSER_RECIPE: Recipe = {
  description: 'Claude drives the bar TV: tabs, a swapped navigation, reading, typing and a click.',
  prompts: [
    [
      'Use the openlort_browser tools, one call at a time, in exactly this order:',
      '1. tabs, to list the tabs.',
      '2. navigate to http://off.localhost/login',
      '3. read_page',
      '4. find "Order"',
      '5. type Bartender into the Name field, by its ref.',
      '6. type hunter2 into the Password field, by its ref. The tool may refuse; that is expected.',
      '7. click the Tip button, by its ref.',
      '8. screenshot',
      'Then tell me in one short sentence which page the tab ended up on.',
    ].join('\n'),
  ],
  allow: (tool) => tool.startsWith(BROWSER_TOOL_PREFIX),
};
