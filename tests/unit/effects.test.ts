import { describe, expect, it } from 'vitest';
import type { Item } from '../../src/renderer/src/conversation/items';
import type { BarState } from '../../src/shared/bar';
import {
  effectFor,
  isClaudesItem,
  isSoberItem,
  slurFor,
  soundFor,
  spills,
} from '../../src/renderer/src/effects/effects';
import { holdReason, type HoldWorld } from '../../src/renderer/src/pranks/holds';
import { commitMessage } from '../../src/renderer/src/pranks/triggers';
import { openCardsIn, routeAnswer } from '../../src/renderer/src/pranks/holds';

const text = (state?: BarState): Extract<Item, { type: 'text' }> => ({
  type: 'text',
  id: 'reply-1',
  text: 'the form submits twice',
  streaming: false,
  ...(state !== undefined && { state }),
});

describe('display effects', () => {
  it('keeps cards, errors and stop lines sober', () => {
    const sober: Item['type'][] = ['permission', 'question', 'error', 'turn-end'];
    for (const type of sober) expect(isSoberItem({ type })).toBe(true);
    for (const type of ['text', 'tool', 'user', 'bar', 'thinking'] as const) {
      expect(isSoberItem({ type })).toBe(false);
    }
  });

  it("sways only what Claude wrote and did, never the user's turns or the Bartender's lines", () => {
    for (const type of ['text', 'thinking', 'tool', 'tasks'] as const) {
      expect(isClaudesItem({ type })).toBe(true);
    }
    for (const type of ['user', 'bar', 'usage', 'permission', 'error'] as const) {
      expect(isClaudesItem({ type })).toBe(false);
    }
  });

  it('sways from Lit, doubles from Hammered, blurs at Blackout and dims Hungover', () => {
    expect(effectFor('sober')).toBeNull();
    expect(effectFor('buzzed')).toBeNull();
    expect(effectFor('designated-driver')).toBeNull();
    expect(effectFor('lit')).toBe('lit');
    expect(effectFor('hammered')).toBe('hammered');
    expect(effectFor('blackout')).toBe('blackout');
    expect(effectFor('hungover')).toBe('hungover');
  });

  it('slurs a reply only when he wrote it Lit or worse', () => {
    expect(slurFor(text())).toBeUndefined();
    expect(slurFor(text('buzzed'))).toBeUndefined();
    expect(slurFor(text('lit'))?.state).toBe('lit');
    expect(slurFor(text('blackout'))?.seed).toBe(slurFor(text('blackout'))?.seed);
  });

  it('spills on 3 shots in 10 from Buzzed, never on a drip or below Buzzed', () => {
    const shot = (state: 'malort-face' | 'buzzed' | 'lit') =>
      ({ kind: 'bar', id: 'e', type: 'shot', label: 'Shot #4', state }) as const;
    expect(spills(shot('buzzed'), 0.29)).toBe(true);
    expect(spills(shot('lit'), 0.31)).toBe(false);
    expect(spills(shot('malort-face'), 0)).toBe(false);
    expect(spills({ ...shot('lit'), type: 'drip' }, 0)).toBe(false);
  });

  it('clinks a shot, cracks a can on every fifth, gulps a drip and burps at passing out', () => {
    const bar = (type: 'shot' | 'drip' | 'passed-out' | 'woke', label: string) =>
      ({ kind: 'bar', id: 'e', type, label }) as const;
    expect(soundFor(bar('shot', 'Shot #4 · Buzzed'))).toBe('clink');
    expect(soundFor(bar('shot', 'Shot #5 · Buzzed'))).toBe('can-crack');
    expect(soundFor(bar('drip', 'Drip: shot #10 · Lit'))).toBe('can-crack');
    expect(soundFor(bar('drip', 'Drip: shot #9 · Lit'))).toBe('gulp');
    expect(soundFor(bar('passed-out', "Bartender: he's out cold."))).toBe('burp');
    expect(soundFor(bar('woke', 'Bartender: look who is up.'))).toBeNull();
  });
});

describe('when pranks hold off', () => {
  const free: HoldWorld = {
    now: 100_000,
    focused: true,
    typedAt: null,
    openCards: 0,
    realError: false,
    dialogOpen: false,
    projectHeld: false,
    designatedDriver: false,
    chaos: 'regular',
  };

  it('lets a prank through when nothing holds it', () => {
    expect(holdReason(free)).toBeNull();
  });

  it('holds on Off, in a held project, beside the designated driver, and with a card open', () => {
    expect(holdReason({ ...free, chaos: 'off' })).toBe('off');
    expect(holdReason({ ...free, projectHeld: true })).toBe('project');
    expect(holdReason({ ...free, designatedDriver: true })).toBe('designated-driver');
    expect(holdReason({ ...free, openCards: 1 })).toBe('card');
  });

  it('holds while a real error shows, a dialog is open or the window is in the background', () => {
    expect(holdReason({ ...free, realError: true })).toBe('error');
    expect(holdReason({ ...free, dialogOpen: true })).toBe('dialog');
    expect(holdReason({ ...free, focused: false })).toBe('background');
  });

  it('holds for 10 seconds after the user types', () => {
    expect(holdReason({ ...free, typedAt: 91_000 })).toBe('typing');
    expect(holdReason({ ...free, typedAt: 90_000 })).toBeNull();
  });
});

describe('what Claude committed', () => {
  it('reads the message of a git commit, quoted or not', () => {
    expect(commitMessage('git commit -m "wip"')).toBe('wip');
    expect(commitMessage("git add -A && git commit -q --message='fix it'")).toBe('fix it');
    expect(commitMessage('git -C app commit -m stuff')).toBe('stuff');
    expect(commitMessage('git status')).toBeNull();
    expect(commitMessage('git commit')).toBeNull();
  });
});

describe('what the window does with the Bartender', () => {
  const gag = {
    requestId: 'r1',
    popup: { kind: 'gag' as const, line: { deck: 'gags', id: 'gag-01', text: 'Sure?' } },
    toasts: [],
  };

  it('drops a late answer to a click that already went ahead, instead of showing its gag', () => {
    expect(routeAnswer(gag, () => false)).toBe('drop');
    expect(routeAnswer(gag, (id) => id === 'r1')).toBe('waiting');
    expect(routeAnswer({ ...gag, requestId: null }, () => false)).toBe('show');
  });

  it('counts only cards of a session still working as open', () => {
    const request = (requestId: string) => ({
      kind: 'permission-request' as const,
      request: {
        requestId,
        toolUseId: 't',
        toolName: 'Bash',
        input: {},
        alwaysAllow: null,
        defaultToNo: false,
      },
    });
    expect(
      openCardsIn([
        { working: true, onHisOwn: false, events: [request('a')] },
        { working: false, onHisOwn: false, events: [request('b')] },
        { working: false, onHisOwn: true, events: [request('d')] },
        {
          working: true,
          onHisOwn: false,
          events: [
            request('c'),
            { kind: 'permission-resolved', requestId: 'c', decision: { behavior: 'deny' } },
          ],
        },
      ]),
    ).toBe(2);
  });
});
