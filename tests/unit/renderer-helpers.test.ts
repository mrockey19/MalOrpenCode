import { describe, expect, it } from 'vitest';
import { exportHtml, exportMarkdown } from '../../src/renderer/src/conversation/export';
import { completeTrigger, findTrigger } from '../../src/renderer/src/conversation/triggers';
import { formatPlanUsage, formatTurnUsage } from '../../src/renderer/src/workspace/usage';
import {
  comboFromEvent,
  comboLabel,
  keymapFor,
  matchesCombo,
  sendHint,
  sendsMessage,
} from '../../src/renderer/src/keymap';
import type { TranscriptEvent } from '../../src/shared/transcript';

const key = (
  k: string,
  mods: Partial<Record<'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey', boolean>> = {},
) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('the key that sends', () => {
  const enter = key('Enter', {});
  const shiftEnter = key('Enter', { shiftKey: true });
  const modEnter = key('Enter', { metaKey: true });

  it('is Enter, and Mod+Enter as well; Shift+Enter is left to break the line', () => {
    expect(sendsMessage(enter, {}, 'mac')).toBe(true);
    expect(sendsMessage(modEnter, {}, 'mac')).toBe(true);
    expect(sendsMessage(key('Enter', { ctrlKey: true }), {}, 'other')).toBe(true);
    expect(sendsMessage(shiftEnter, {}, 'mac')).toBe(false);
    expect(sendsMessage(key('Enter', { altKey: true }), {}, 'mac')).toBe(false);
    expect(sendsMessage(key('a', {}), {}, 'mac')).toBe(false);
  });

  it('is only the one the user set, when they set one', () => {
    expect(sendsMessage(modEnter, { send: 'Mod+Enter' }, 'mac')).toBe(true);
    expect(sendsMessage(enter, { send: 'Mod+Enter' }, 'mac')).toBe(false);
    expect(sendsMessage(shiftEnter, { send: 'Shift+Enter' }, 'mac')).toBe(true);
    expect(sendsMessage(modEnter, { send: 'Shift+Enter' }, 'mac')).toBe(false);
  });

  it('is what the hint under the message box says', () => {
    expect(sendHint({}, 'mac', true)).toBe('↵ send · ⇧↵ new line · @ files · / commands');
    expect(sendHint({}, 'mac', false)).toBe('↵ send · ⇧↵ new line');
    expect(sendHint({ send: 'Mod+Enter' }, 'mac', true)).toBe(
      '⌘↵ send · ↵ new line · @ files · / commands',
    );
  });
});

describe('the keymap', () => {
  it('has a default for every action, and overrides from the settings win', () => {
    const keymap = keymapFor({ palette: 'Mod+P' });
    expect(keymap.palette).toBe('Mod+P');
    expect(keymap['new-session']).toBe('Mod+N');
    expect(keymap['left-panel']).toBe('Mod+B');
    expect(keymap['right-panel']).toBe('Mod+Shift+B');
  });

  it('matches key presses, with Mod as ⌘ on the Mac', () => {
    expect(matchesCombo(key('k', { metaKey: true }), 'Mod+K', 'mac')).toBe(true);
    expect(matchesCombo(key('K', { metaKey: true, shiftKey: true }), 'Mod+K', 'mac')).toBe(false);
    expect(matchesCombo(key('k', { ctrlKey: true }), 'Mod+K', 'mac')).toBe(false);
    expect(matchesCombo(key('k', { ctrlKey: true }), 'Mod+K', 'other')).toBe(true);
    expect(matchesCombo(key('Escape'), 'Escape', 'mac')).toBe(true);
    expect(matchesCombo(key('Enter', { metaKey: true }), 'Mod+Enter', 'mac')).toBe(true);
  });

  it('records a pressed combination and labels it the Mac way', () => {
    expect(comboFromEvent(key('p', { metaKey: true, shiftKey: true }), 'mac')).toBe('Mod+Shift+P');
    expect(comboFromEvent(key('Meta', { metaKey: true }), 'mac')).toBeNull();
    expect(comboLabel('Mod+Shift+P', 'mac')).toBe('⇧⌘P');
    expect(comboLabel('Mod+Enter', 'mac')).toBe('⌘↵');
  });
});

describe('the composer triggers', () => {
  it('finds an @-mention or a slash command being typed at the caret', () => {
    expect(findTrigger('look at @src/ap', 15)).toEqual({
      kind: 'mention',
      query: 'src/ap',
      start: 8,
    });
    expect(findTrigger('/comp', 5)).toEqual({ kind: 'command', query: 'comp', start: 0 });
    expect(findTrigger('mail me@example.com', 19)).toBeNull();
    expect(findTrigger('a/b', 3)).toBeNull();
    expect(findTrigger('@done ', 6)).toBeNull();
  });

  it('puts the chosen file or command in place of what was typed', () => {
    const text = 'look at @src/ap please';
    expect(
      completeTrigger(text, { kind: 'mention', query: 'src/ap', start: 8 }, 'src/app.ts'),
    ).toEqual({
      text: 'look at @src/app.ts please',
      caret: 20,
    });
    expect(
      completeTrigger('/comp', { kind: 'command', query: 'comp', start: 0 }, 'compact'),
    ).toEqual({
      text: '/compact ',
      caret: 9,
    });
  });
});

describe('usage', () => {
  it('says how much of the plan is used, the 5-hour window first', () => {
    expect(
      formatPlanUsage({
        fiveHour: { utilization: 0.41, resetsAt: null },
        sevenDay: { utilization: 0.2, resetsAt: null },
      }),
    ).toBe('41% of 5-hr · 20% of week');
    expect(
      formatPlanUsage({ fiveHour: null, sevenDay: { utilization: 0.2, resetsAt: null } }),
    ).toBe('20% of week');
    expect(formatPlanUsage(null)).toBeNull();
  });

  it("sums a turn's tokens, and rounds its cost when costs are shown", () => {
    const cached = {
      inputTokens: 3,
      outputTokens: 120,
      cacheReadTokens: 2_000,
      cacheWriteTokens: 0,
      costUsd: 0.0312,
      totalCostUsd: 1,
    };
    expect(formatTurnUsage(cached, true)).toBe('2.1k tokens · $0.03');
    expect(formatTurnUsage(cached, false)).toBe('2.1k tokens');
    const tiny = { ...cached, outputTokens: 4, cacheReadTokens: 0, costUsd: 0.0004 };
    expect(formatTurnUsage(tiny, true)).toBe('7 tokens · <$0.01');
  });
});

describe('exporting a conversation', () => {
  const events: TranscriptEvent[] = [
    { kind: 'user-turn', id: 'u1', text: 'fix <the> form' },
    { kind: 'text', itemId: 'm:0', parentToolUseId: null, text: 'Found **two** handlers.' },
    {
      kind: 'tool-call',
      toolUseId: 't1',
      name: 'Bash',
      input: { command: 'pnpm test' },
      parentToolUseId: null,
    },
    { kind: 'tool-result', toolUseId: 't1', isError: false, content: 'ok', parentToolUseId: null },
  ];

  it('writes Markdown with each prompt, reply and tool call', () => {
    const md = exportMarkdown('Fix the form', events);
    expect(md).toContain('# Fix the form');
    expect(md).toContain('## You\n\nfix <the> form');
    expect(md).toContain('Found **two** handlers.');
    expect(md).toContain('**Bash** `pnpm test`');
    expect(md).toContain('```\nok\n```');
  });

  it('writes a standalone HTML page with every bit of text escaped', () => {
    const html = exportHtml('Fix <the> form', events);
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('<title>Fix &lt;the&gt; form</title>');
    expect(html).toContain('fix &lt;the&gt; form');
    expect(html).not.toContain('<the>');
    expect(html).not.toMatch(/<script/i);
  });
});

describe('shortcuts on the plus key', () => {
  it('records, matches and shows a combination on +', () => {
    const plus = key('+', { metaKey: true, shiftKey: true });
    const combo = comboFromEvent(plus, 'mac');
    expect(combo).toBe('Mod+Shift+Plus');
    expect(matchesCombo(plus, combo ?? '', 'mac')).toBe(true);
    expect(comboLabel(combo ?? '', 'mac')).toBe('⇧⌘+');
  });
});
