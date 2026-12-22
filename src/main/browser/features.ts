import type { CommandLine } from 'electron';

/**
 * Chromium runs a sandboxed frame whose page is written into it (`srcdoc`) in a process of its
 * own, and starts it before the tab's driver can take peer connections and WebTransport away.
 * With this off, the frame runs in the process of the page that made it, where the driver has
 * been already. It keeps an origin of its own, so it still can't reach into that page.
 */
const INLINE_FRAMES_APART = 'IsolateSandboxedIframes';

/** Counts only before the app is ready. Keeps what is turned off already: one switch holds all. */
export function guardInlineFrames(commandLine: CommandLine): void {
  const off = commandLine.getSwitchValue('disable-features').split(',').filter(Boolean);
  commandLine.appendSwitch('disable-features', [...off, INLINE_FRAMES_APART].join(','));
}
