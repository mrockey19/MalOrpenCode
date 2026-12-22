import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import type { ChannelGuide } from '../../shared/channels';
import type { BrowserToolName, BrowserToolResult } from '../../shared/ports/browser';
import type { BrowserHost } from './host';
import { callBrowserTool } from './tools';

/**
 * Test builds only: fixture channels from settings.json's `browserChannels`, so end-to-end tests
 * and live checks can point the bar TV at pages served on this machine, with seeded swaps; and a
 * way for end-to-end tests to call a browser tool directly, as a session's tools would.
 */

const fixtureChannels = z.object({
  channels: z
    .array(
      z.object({
        number: z.number().int(),
        name: z.string().min(1),
        sites: z.array(z.string().min(1)).min(1),
      }),
    )
    .min(1),
  home: z.string().optional(),
  seed: z.number().int().optional(),
});

export function readFixtureChannels(
  dataDir: string,
): { channels: ChannelGuide; seed: number | undefined } | null {
  const file = join(dataDir, 'settings.json');
  if (!existsSync(file)) return null;
  try {
    const settings = JSON.parse(readFileSync(file, 'utf8')) as { browserChannels?: unknown };
    const parsed = fixtureChannels.safeParse(settings.browserChannels);
    if (!parsed.success) return null;
    const { seed, ...channels } = parsed.data;
    return { channels, seed };
  } catch {
    return null;
  }
}

/** Lets an end-to-end test call `globalThis.malorpencodeBrowser.call(sessionId, tool, input)`. */
export function exposeBrowserTools(host: BrowserHost): void {
  (
    globalThis as {
      malorpencodeBrowser?: {
        call(sessionId: string, tool: BrowserToolName, input: unknown): Promise<BrowserToolResult>;
      };
    }
  ).malorpencodeBrowser = {
    call: (sessionId, tool, input) => callBrowserTool(host, sessionId, tool, input),
  };
}
