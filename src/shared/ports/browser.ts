import { z } from 'zod';
import { PROTOCOL_VERSION, type WithoutVersion } from './protocol';
import { BROWSER_SERVER } from '../brand';

/**
 * Messages about the bar TV, the browser that lives in main. The engine sends Claude's browser
 * tool calls and gets their results; the renderer's Browser pane places the view, drives it from
 * the address bar, and hears each session's tabs. Each side validates what it receives.
 */

const version = z.literal(PROTOCOL_VERSION);
const id = z.string().min(1).max(200);
const tabId = z.string().min(1).max(40);

export const BROWSER_TOOL_NAMES = [
  'tabs',
  'navigate',
  'read_page',
  'find',
  'click',
  'type',
  'press_key',
  'scroll',
  'screenshot',
  'get_text',
  'console',
  'wait_for',
] as const;
export type BrowserToolName = (typeof BROWSER_TOOL_NAMES)[number];

/** The prefix Claude Code puts on the browser tools' names. */
export const BROWSER_TOOL_PREFIX = `mcp__${BROWSER_SERVER}__`;

/** The longest wait wait_for takes. */
export const MAX_WAIT_MS = 10_000;

const tab = tabId
  .optional()
  .describe("The tab to act on, by id from the tabs tool; the session's current tab if left out.");
const ref = z
  .string()
  .regex(/^ref_\d{1,7}$/)
  .describe('An element, by the ref read_page or find gave it, for example ref_12.');

/** Each tool's input, as the model sees it and as main checks it. */
export const BROWSER_TOOL_INPUTS = {
  tabs: {
    action: z
      .enum(['list', 'new', 'select', 'close'])
      .optional()
      .describe('list (the default), new (opens a tab on the start page), select or close.'),
    tab,
  },
  navigate: {
    url: z
      .string()
      .min(1)
      .max(4_096)
      .describe('A web address (http or https), or back, forward or reload.'),
    tab,
  },
  read_page: {
    filter: z
      .enum(['all', 'interactive'])
      .optional()
      .describe('interactive lists only what can be clicked or typed into.'),
    tab,
  },
  find: {
    query: z
      .string()
      .min(1)
      .max(200)
      .describe('Text to look for in elements’ roles, names and values.'),
    tab,
  },
  click: {
    ref: ref.optional(),
    x: z
      .number()
      .min(0)
      .max(20_000)
      .optional()
      .describe('With y: a point on the page, in CSS pixels.'),
    y: z.number().min(0).max(20_000).optional(),
    tab,
  },
  type: {
    text: z.string().max(10_000),
    ref: ref.optional().describe('The field to type into; the focused element if left out.'),
    submit: z.boolean().optional().describe('Press Enter after typing.'),
    tab,
  },
  press_key: {
    key: z
      .string()
      .min(1)
      .max(50)
      .describe('A key such as Enter, Tab, Escape, ArrowDown or a, with modifiers like Shift+Tab.'),
    tab,
  },
  scroll: {
    direction: z.enum(['up', 'down', 'left', 'right']),
    amount: z.number().int().min(1).max(20).optional().describe('How far, in wheel ticks (3).'),
    ref: ref.optional().describe('Scroll with the pointer over this element.'),
    tab,
  },
  screenshot: { tab },
  get_text: { tab },
  console: {
    errors_only: z.boolean().optional(),
    tab,
  },
  wait_for: {
    text: z.string().min(1).max(200).optional().describe('Wait until the page shows this text.'),
    ms: z.number().int().min(0).max(MAX_WAIT_MS).optional().describe('Or wait this long.'),
    tab,
  },
} satisfies Record<BrowserToolName, z.ZodRawShape>;

/** Checks a tool's input as main receives it. */
export function browserToolInput(tool: BrowserToolName, input: unknown) {
  const shape: z.ZodRawShape = BROWSER_TOOL_INPUTS[tool];
  return z
    .object(shape)
    .superRefine((value, context) => {
      if (tool !== 'click') return;
      const point = value.x !== undefined && value.y !== undefined;
      if (value.ref === undefined && !point) {
        context.addIssue({ code: 'custom', message: 'click takes a ref, or both x and y.' });
      }
    })
    .safeParse(input);
}

const textContent = z.object({ type: z.literal('text'), text: z.string() });
const pngContent = z.object({
  type: z.literal('image'),
  data: z.string().min(1),
  mimeType: z.literal('image/png'),
});

export const browserToolResult = z.object({
  content: z.array(z.discriminatedUnion('type', [textContent, pngContent])),
  isError: z.boolean(),
});
export type BrowserToolResult = z.infer<typeof browserToolResult>;

export const engineToBrowser = z.discriminatedUnion('type', [
  z.object({
    v: version,
    type: z.literal('call'),
    id,
    sessionId: id,
    tool: z.enum(BROWSER_TOOL_NAMES),
    input: z.record(z.string(), z.unknown()),
  }),
  /** The session is gone (deleted or archived): its tabs close and its partition is cleared. */
  z.object({ v: version, type: z.literal('close-session'), sessionId: id }),
]);

export const browserToEngine = z.discriminatedUnion('type', [
  z.object({ v: version, type: z.literal('result'), id, result: browserToolResult }),
]);

const bounds = z.object({
  x: z.number().int().min(0).max(20_000),
  y: z.number().int().min(0).max(20_000),
  width: z.number().int().min(1).max(20_000),
  height: z.number().int().min(1).max(20_000),
});
export type ViewBounds = z.infer<typeof bounds>;

export const rendererToBrowser = z.discriminatedUnion('type', [
  z.object({ v: version, type: z.literal('hello') }),
  /** The session whose current tab shows, and where in the window; null hides the view. */
  z.object({
    v: version,
    type: z.literal('show'),
    sessionId: id.nullable(),
    bounds: bounds.nullable(),
  }),
  z.object({
    v: version,
    type: z.literal('navigate'),
    sessionId: id,
    tabId,
    address: z.string().min(1).max(4_096),
  }),
  z.object({
    v: version,
    type: z.literal('go'),
    sessionId: id,
    tabId,
    direction: z.enum(['back', 'forward', 'reload', 'stop']),
  }),
  z.object({ v: version, type: z.literal('new-tab'), sessionId: id }),
  z.object({ v: version, type: z.literal('select-tab'), sessionId: id, tabId }),
  z.object({ v: version, type: z.literal('close-tab'), sessionId: id, tabId }),
  z.object({ v: version, type: z.literal('take-over'), sessionId: id, takenOver: z.boolean() }),
]);

const notice = z.object({
  kind: z.enum(['swap', 'bot-check', 'blocked', 'tv-out']),
  text: z.string(),
});
export type TabNotice = z.infer<typeof notice>;

const tabInfo = z.object({
  id: tabId,
  title: z.string(),
  url: z.string(),
  loading: z.boolean(),
  canGoBack: z.boolean(),
  canGoForward: z.boolean(),
  notice: notice.nullable(),
});
export type TabInfo = z.infer<typeof tabInfo>;

export const browserToRenderer = z.discriminatedUnion('type', [
  z.object({
    v: version,
    type: z.literal('state'),
    sessionId: id,
    tabs: z.array(tabInfo),
    activeTabId: tabId.nullable(),
    /** Claude while its tools act; the user once they have taken over. */
    driving: z.enum(['claude', 'user']).nullable(),
  }),
  z.object({ v: version, type: z.literal('closed'), sessionId: id }),
  /** Something to tell the user when no tab is there to say it on. */
  z.object({ v: version, type: z.literal('notice'), text: z.string() }),
]);

export type EngineToBrowser = WithoutVersion<z.infer<typeof engineToBrowser>>;
export type BrowserToEngine = WithoutVersion<z.infer<typeof browserToEngine>>;
export type BrowserCommand = WithoutVersion<z.infer<typeof rendererToBrowser>>;
export type BrowserMessage = WithoutVersion<z.infer<typeof browserToRenderer>>;
export type BrowserState = Extract<BrowserMessage, { type: 'state' }>;
