import { z } from 'zod';
import { PROTOCOL_VERSION, type WithoutVersion } from './protocol';

/**
 * Messages between the renderer and the pty process, over a MessagePort of their own: each
 * terminal tab's keystrokes and size one way, its output and exit the other. The renderer
 * acknowledges output once xterm.js has drawn it, so a shell that floods the tab is paused
 * until the tab catches up.
 */

const version = z.literal(PROTOCOL_VERSION);
const tabId = z.string().min(1).max(100);
const cols = z.number().int().min(2).max(1_000);
const rows = z.number().int().min(1).max(500);

/** The most text one keystroke message carries: a large paste. */
export const MAX_INPUT_LENGTH = 1_000_000;

export const rendererToPty = z.discriminatedUnion('type', [
  z.object({
    v: version,
    type: z.literal('open'),
    tabId,
    cwd: z.string().min(1).max(4_096),
    cols,
    rows,
  }),
  z.object({ v: version, type: z.literal('input'), tabId, data: z.string().max(MAX_INPUT_LENGTH) }),
  z.object({ v: version, type: z.literal('resize'), tabId, cols, rows }),
  /** This many characters of the tab's output have been drawn. */
  z.object({ v: version, type: z.literal('ack'), tabId, chars: z.number().int().min(0) }),
  z.object({ v: version, type: z.literal('close'), tabId }),
]);

export const ptyToRenderer = z.discriminatedUnion('type', [
  z.object({ v: version, type: z.literal('opened'), tabId, shell: z.string(), cwd: z.string() }),
  z.object({ v: version, type: z.literal('output'), tabId, data: z.string() }),
  z.object({
    v: version,
    type: z.literal('exited'),
    tabId,
    exitCode: z.number(),
    signal: z.number().nullable(),
  }),
  z.object({ v: version, type: z.literal('error'), tabId: tabId.nullable(), message: z.string() }),
]);

export type TerminalCommand = WithoutVersion<z.infer<typeof rendererToPty>>;
export type TerminalMessage = WithoutVersion<z.infer<typeof ptyToRenderer>>;
