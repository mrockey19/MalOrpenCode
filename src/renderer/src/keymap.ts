import { KEYMAP_ACTIONS, type KeymapAction } from '../../shared/settings';

/**
 * The app's keyboard shortcuts. A combination is written like `Mod+Shift+P`: Mod is ⌘ on the
 * Mac and Ctrl elsewhere. Overrides from settings.json replace the defaults action by action.
 */
export const DEFAULT_KEYMAP: Record<KeymapAction, string> = {
  palette: 'Mod+K',
  'new-session': 'Mod+N',
  send: 'Enter',
  stop: 'Escape',
  settings: 'Mod+,',
  'search-sessions': 'Mod+Shift+F',
  'left-panel': 'Mod+B',
  'right-panel': 'Mod+Shift+B',
};

export const ACTION_LABELS: Record<KeymapAction, string> = {
  palette: 'Open the command palette',
  'new-session': 'New session',
  send: 'Send the message',
  stop: 'Stop the running turn',
  settings: 'Open settings',
  'search-sessions': 'Search sessions',
  'left-panel': 'Show or hide the left panel',
  'right-panel': 'Show or hide the right panel',
};

/** The shortcuts the user set, from settings.json. */
type Overrides = Partial<Record<KeymapAction, string>>;

export type Platform = 'mac' | 'other';

export interface KeyPress {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Shift', 'Alt', 'CapsLock', 'Fn']);

export function currentPlatform(): Platform {
  return /Mac/.test(navigator.platform) ? 'mac' : 'other';
}

export function keymapFor(overrides: Overrides): Record<KeymapAction, string> {
  return Object.fromEntries(
    KEYMAP_ACTIONS.map((action) => [action, overrides[action] ?? DEFAULT_KEYMAP[action]]),
  ) as Record<KeymapAction, string>;
}

/** The modifiers a press holds, in combination order, and its key. */
function partsOf(press: KeyPress, platform: Platform): string[] {
  const mod = platform === 'mac' ? press.metaKey : press.ctrlKey;
  return [
    ...(mod ? ['Mod'] : []),
    ...(platform === 'mac' && press.ctrlKey ? ['Ctrl'] : []),
    ...(platform !== 'mac' && press.metaKey ? ['Meta'] : []),
    ...(press.altKey ? ['Alt'] : []),
    ...(press.shiftKey ? ['Shift'] : []),
    keyName(press.key),
  ];
}

/** A key as a combination names it; + is spelled Plus, since + joins the parts. */
function keyName(key: string): string {
  if (key === '+') return 'Plus';
  return key.length === 1 ? key.toUpperCase() : key;
}

export function matchesCombo(press: KeyPress, combo: string, platform: Platform): boolean {
  if (MODIFIER_KEYS.has(press.key)) return false;
  return normalize(combo) === partsOf(press, platform).join('+');
}

/**
 * Whether a key press in the message box sends the message. Mod+Enter sends as well as Enter,
 * until the user sets a shortcut of their own; then only that one does.
 */
export function sendsMessage(press: KeyPress, overrides: Overrides, platform: Platform): boolean {
  const combos =
    overrides.send === undefined ? [DEFAULT_KEYMAP.send, 'Mod+Enter'] : [overrides.send];
  return combos.some((combo) => matchesCombo(press, combo, platform));
}

/**
 * The line under a message box, which names @ and / where they offer something. Where Enter alone
 * doesn't send, it breaks the line.
 */
export function sendHint(overrides: Overrides, platform: Platform, offersLists: boolean): string {
  const { send } = keymapFor(overrides);
  const newLine = normalize(send) === 'Enter' ? 'Shift+Enter' : 'Enter';
  const keys = `${comboLabel(send, platform)} send · ${comboLabel(newLine, platform)} new line`;
  return offersLists ? `${keys} · @ files · / commands` : keys;
}

/** The combination a key press makes, or null for a modifier pressed alone. */
export function comboFromEvent(press: KeyPress, platform: Platform): string | null {
  if (MODIFIER_KEYS.has(press.key)) return null;
  return partsOf(press, platform).join('+');
}

const ORDER = ['Mod', 'Ctrl', 'Meta', 'Alt', 'Shift'];

function normalize(combo: string): string {
  const parts = combo.split('+').filter((p) => p.length > 0);
  const key = parts.pop() ?? '';
  const modifiers = parts.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
  return [...modifiers, keyName(key)].join('+');
}

const MAC_SYMBOLS: Record<string, string> = { Ctrl: '⌃', Alt: '⌥', Shift: '⇧', Mod: '⌘' };
const KEY_SYMBOLS: Record<string, string> = {
  Plus: '+',
  Enter: '↵',
  Escape: 'Esc',
  ArrowUp: '↑',
  ArrowDown: '↓',
};

/** How a combination reads on screen: `⇧⌘P` on the Mac, `Ctrl+Shift+P` elsewhere. */
export function comboLabel(combo: string, platform: Platform): string {
  const parts = normalize(combo).split('+');
  const key = parts.pop() ?? '';
  const shown = KEY_SYMBOLS[key] ?? key;
  if (platform !== 'mac') return [...parts.map((p) => (p === 'Mod' ? 'Ctrl' : p)), shown].join('+');
  const macOrder = ['Ctrl', 'Alt', 'Shift', 'Mod'];
  return [
    ...parts
      .sort((a, b) => macOrder.indexOf(a) - macOrder.indexOf(b))
      .map((p) => MAC_SYMBOLS[p] ?? p),
    shown,
  ].join('');
}
