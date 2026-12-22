import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BAR_SETTINGS,
  cutOff,
  afterToolCall,
  endTurn,
  forkTab,
  newTab,
  pourMessage,
  setDesignatedDriver,
  settle,
  stateOf,
  type BarSettings,
  type BarTab,
  type Draws,
} from '../../src/engine/bar/tab';
import { CUT_OFF_BLOCK } from '../../src/engine/bar/house-rules';
import { seededDice, type Dice } from '../../src/shared/dice';

const MINUTE = 60_000;
const T0 = Date.UTC(2026, 11, 21, 20, 0);

/** Dice that roll the given numbers in order, then keep rolling the last one. */
function rolls(...values: number[]): Dice {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)] as number;
}

function draws(dice: Dice): Draws & { cards: string[]; accents: string[] } {
  const cards: string[] = [];
  const accents: string[] = [];
  return {
    dice,
    cards,
    accents,
    orderCard() {
      const card = `card ${String(cards.length + 1)}`;
      cards.push(card);
      return card;
    },
    accent() {
      const accent = `accent ${String(accents.length + 1)}`;
      accents.push(accent);
      return accent;
    },
  };
}

const settings: BarSettings = DEFAULT_BAR_SETTINGS;

/** Sends `count` messages, each ending its turn a second later, with dice that never deal. */
function drink(tab: BarTab, count: number, at = T0): BarTab {
  let current = tab;
  for (let i = 0; i < count; i++) {
    current = pourMessage(current, at + i * 1000, settings, draws(rolls(0.99))).tab;
    current = endTurn(current, at + i * 1000 + 500, settings).tab;
  }
  return current;
}

describe('pouring', () => {
  it('pours one shot per message and tells Claude which shot and tier it is', () => {
    const first = pourMessage(newTab(T0), T0, settings, draws(rolls(0.99)));
    expect(first.tab.level).toBe(1);
    expect(first.pour).toMatchObject({ kind: 'shot', number: 1, tier: 'malort-face' });
    expect(first.pour.block).toBe(
      [
        '<bar-tab>',
        "The bartender slides you shot #1. You take it. You're now: Malört Face.",
        'That went down like a burnt tire soaked in grapefruit rind. Wince about it in one line, then do the work exactly as well as you would sober. Light roasting only.',
        '</bar-tab>',
      ].join('\n'),
    );
  });

  it('walks the tiers at the thresholds of the tolerance', () => {
    const tiers = (s: BarSettings) => {
      let tab = newTab(T0);
      const seen: string[] = [];
      for (let i = 0; i < 12; i++) {
        const { tab: next, pour } = pourMessage(tab, T0 + i, s, draws(rolls(0.99)));
        seen.push(pour.kind === 'shot' ? pour.tier : pour.kind);
        tab = endTurn(next, T0 + i, s).tab;
        if (tab.out) break;
      }
      return seen;
    };
    expect(tiers(settings)).toEqual([
      'malort-face',
      'malort-face',
      'buzzed',
      'buzzed',
      'buzzed',
      'lit',
      'lit',
      'lit',
      'hammered',
      'hammered',
      'hammered',
      'blackout',
    ]);
    expect(tiers({ ...settings, tolerance: 'lightweight' })).toEqual([
      'malort-face',
      'buzzed',
      'lit',
      'lit',
      'hammered',
      'hammered',
      'blackout',
    ]);
  });

  it('deals order cards at the odds of the tier, and only on message blocks', () => {
    // Malört Face: 3 in 4.
    const dealt = pourMessage(newTab(T0), T0, settings, draws(rolls(0.74)));
    expect(dealt.pour).toMatchObject({ card: 'card 1' });
    expect(dealt.pour.block).toContain(
      'Order card (new jobs only; a follow-up keeps your twist): card 1',
    );
    const missed = pourMessage(newTab(T0), T0, settings, draws(rolls(0.75)));
    expect(missed.pour).toMatchObject({ card: null });

    // Lit: 9 in 10; Hammered: always.
    const lit = { ...newTab(T0), level: 6 };
    expect(pourMessage(lit, T0, settings, draws(rolls(0.89, 0.99))).pour).toMatchObject({
      tier: 'lit',
      card: 'card 1',
    });
    expect(pourMessage(lit, T0, settings, draws(rolls(0.9, 0.99))).pour).toMatchObject({
      card: null,
    });
    const hammered = { ...newTab(T0), level: 9 };
    expect(pourMessage(hammered, T0, settings, draws(rolls(0.999))).pour).toMatchObject({
      tier: 'hammered',
      card: 'card 1',
    });
  });

  it('starts an accent from Buzzed up, 1 in 4, and keeps it for 4 shots', () => {
    const buzzed = { ...newTab(T0), level: 2 };
    // Card roll, then accent roll.
    const started = pourMessage(buzzed, T0, settings, draws(rolls(0.99, 0.2)));
    expect(started.pour).toMatchObject({ tier: 'buzzed', accent: 'accent 1' });
    expect(started.pour.block).toContain('Accent: talk like accent 1.');

    let tab = endTurn(started.tab, T0, settings).tab;
    const blocks: string[] = [];
    for (let i = 0; i < 4; i++) {
      const next = pourMessage(tab, T0 + i, settings, draws(rolls(0.99)));
      blocks.push(next.pour.block);
      tab = endTurn(next.tab, T0 + i, settings).tab;
    }
    expect(blocks.map((b) => b.includes('Accent: talk like accent 1.'))).toEqual([
      true,
      true,
      true,
      false,
    ]);

    const malortFace = pourMessage(newTab(T0), T0, settings, draws(rolls(0.99, 0)));
    expect(malortFace.pour).toMatchObject({ tier: 'malort-face', accent: null });
  });

  it('starts accents on drips too, but deals cards only on messages', () => {
    const buzzed = { ...newTab(T0), level: 3, toolCalls: 7 };
    const drip = afterToolCall(buzzed, T0, settings, draws(rolls(0)), true);
    expect(drip.poured).toMatchObject({ kind: 'shot', source: 'drip', card: null });
    expect(drip.poured?.kind === 'shot' && drip.poured.accent).toBe('accent 1');
  });
});

describe('the drip', () => {
  it('pours a shot every 8 tool calls, subagents included, and delivers it on a main-thread call', () => {
    let tab: BarTab = { ...newTab(T0), level: 1 };
    for (let i = 0; i < 7; i++) {
      const after = afterToolCall(tab, T0, settings, draws(rolls(0.99)), true);
      expect(after.poured).toBeNull();
      expect(after.deliver).toBeNull();
      tab = after.tab;
    }
    // The eighth call is a subagent's: the shot is poured, its block waits.
    const eighth = afterToolCall(tab, T0, settings, draws(rolls(0.99)), false);
    expect(eighth.tab.level).toBe(2);
    expect(eighth.poured).toMatchObject({ kind: 'shot', source: 'drip', number: 2 });
    expect(eighth.deliver).toBeNull();
    const next = afterToolCall(eighth.tab, T0, settings, draws(rolls(0.99)), true);
    expect(next.deliver).toContain('The bartender slides you shot #2.');
    expect(next.tab.dripBlock).toBeNull();
  });

  it('pours nothing while he is Hungover or the designated driver', () => {
    for (const tab of [
      { ...newTab(T0), toolCalls: 7, hungoverLeft: 2 },
      { ...newTab(T0), toolCalls: 7, designatedDriver: true },
    ]) {
      const after = afterToolCall(tab, T0, settings, draws(rolls(0)), true);
      expect(after.poured).toBeNull();
      expect(after.tab.level).toBe(0);
    }
  });

  it('drops a block the turn never delivered', () => {
    const tab = { ...newTab(T0), dripBlock: 'pending' };
    expect(endTurn(tab, T0, settings).tab.dripBlock).toBeNull();
  });
});

describe('sobering', () => {
  it('takes a shot off for every 6 minutes with no turn running', () => {
    const tab = drink(newTab(T0), 4);
    const ended = (tab.idleSince ?? 0) + 0;
    expect(settle(tab, ended + 5 * MINUTE, settings).tab.level).toBe(4);
    expect(settle(tab, ended + 6 * MINUTE, settings).tab.level).toBe(3);
    expect(settle(tab, ended + 25 * MINUTE, settings).tab.level).toBe(0);
    expect(settle(tab, ended + 25 * MINUTE, settings).tab.hungoverLeft).toBe(0);
  });

  it('does not sober while a turn runs', () => {
    const running = pourMessage(drink(newTab(T0), 3), T0 + 10_000, settings, draws(rolls(0.99)));
    expect(settle(running.tab, T0 + 60 * MINUTE, settings).tab.level).toBe(4);
  });

  it('leaves him Hungover for 2 messages after sobering from Lit down to nothing', () => {
    const lit = drink(newTab(T0), 6);
    const dry = settle(lit, (lit.idleSince ?? 0) + 36 * MINUTE, settings).tab;
    expect(dry.level).toBe(0);
    expect(dry.hungoverLeft).toBe(2);
    expect(dry.wakeLine).toBe(false);
    expect(stateOf(dry, settings)).toBe('hungover');
  });

  it('keeps sobering while he is the designated driver, and picks up from there after', () => {
    const tab = setDesignatedDriver(drink(newTab(T0), 4), true);
    const later = settle(tab, (tab.idleSince ?? 0) + 12 * MINUTE, settings).tab;
    expect(later.level).toBe(2);
    const off = setDesignatedDriver(later, false);
    expect(pourMessage(off, T0 + 13 * MINUTE, settings, draws(rolls(0.99))).pour).toMatchObject({
      number: 3,
    });
  });
});

describe('passing out', () => {
  const nearlyOut = (): BarTab => ({ ...newTab(T0), level: 11, accent: null });

  it('passes out at Blackout: no card, no accent, and asleep once the turn ends', () => {
    const blackout = pourMessage(
      { ...nearlyOut(), accent: { text: 'a pirate captain', shotsLeft: 3 } },
      T0,
      settings,
      draws(rolls(0)),
    );
    expect(blackout.pour).toMatchObject({ tier: 'blackout', card: null, accent: null });
    expect(blackout.pour.block).not.toContain('Order card');
    expect(blackout.pour.block).not.toContain('Accent');
    expect(blackout.tab.out).toEqual({ since: T0, until: null });
    expect(stateOf(blackout.tab, settings)).toBe('blackout');

    const asleep = endTurn(blackout.tab, T0 + 20_000, settings);
    expect(asleep.fellAsleep).toBe(true);
    expect(asleep.tab.out).toEqual({ since: T0, until: T0 + 20_000 + 15 * MINUTE });
  });

  it('refuses a message while he sleeps', () => {
    const asleep = endTurn(
      pourMessage(nearlyOut(), T0, settings, draws(rolls(0.99))).tab,
      T0,
      settings,
    ).tab;
    expect(() => pourMessage(asleep, T0 + MINUTE, settings, draws(rolls(0.99)))).toThrow(/asleep/);
  });

  it('wakes after the nap at level 0, Hungover for 2 messages with the wake line on the first', () => {
    let tab = endTurn(
      pourMessage(nearlyOut(), T0, settings, draws(rolls(0.99))).tab,
      T0,
      settings,
    ).tab;
    expect(settle(tab, T0 + 14 * MINUTE, settings).woke).toBe(false);
    const woke = settle(tab, T0 + 15 * MINUTE, settings);
    expect(woke.woke).toBe(true);
    tab = woke.tab;
    expect(tab).toMatchObject({ level: 0, hungoverLeft: 2, wakeLine: true, out: null });

    const first = pourMessage(tab, T0 + 16 * MINUTE, settings, draws(rolls(0)));
    expect(first.pour).toMatchObject({ kind: 'no-shot', state: 'hungover', wakeLine: true });
    expect(first.pour.block).toBe(
      [
        '<bar-tab>',
        "No shot this time. You're: Hungover.",
        "You're hungover: short, grumpy, competent answers. Do exactly what they ask, and finish anything you left half-done before you passed out. Complain about the light and the noise, regret everything, no energy for roasts.",
        "You just woke up from passing out. If they haven't asked for something else, finish the job you were on.",
        '</bar-tab>',
      ].join('\n'),
    );
    tab = endTurn(first.tab, T0 + 16 * MINUTE, settings).tab;
    const second = pourMessage(tab, T0 + 17 * MINUTE, settings, draws(rolls(0)));
    expect(second.pour).toMatchObject({ kind: 'no-shot', state: 'hungover', wakeLine: false });
    tab = endTurn(second.tab, T0 + 17 * MINUTE, settings).tab;
    const third = pourMessage(tab, T0 + 18 * MINUTE, settings, draws(rolls(0.99)));
    expect(third.pour).toMatchObject({ kind: 'shot', number: 1 });
  });

  it('gives him the job his last shot came with, and has him pass out after it', () => {
    const last = pourMessage(nearlyOut(), T0, settings, draws(rolls(0.99)));
    expect(last.pour).toMatchObject({ kind: 'shot', tier: 'blackout' });
    expect(last.pour.block).toContain(
      "You're blackout drunk and running on fumes. Do the job in front of you, as badly as Hammered, in as few words as you can. Then say good night: you pass out the second this turn ends.",
    );
    expect(CUT_OFF_BLOCK.split('\n').slice(0, 2)).toEqual([
      '<bar-tab>',
      "No shot this time. The bartender cut you off at closing time: finish this job and you're out cold.",
    ]);
  });

  it('pours no drip while passing out or asleep', () => {
    const passing = pourMessage(
      { ...nearlyOut(), toolCalls: 7 },
      T0,
      settings,
      draws(rolls(0.99)),
    ).tab;
    expect(afterToolCall(passing, T0, settings, draws(rolls(0)), true).poured).toBeNull();
  });
});

describe('the designated driver', () => {
  it('pours no shot, deals no card and starts no accent', () => {
    let tab = { ...newTab(T0), level: 9 };
    tab = setDesignatedDriver(tab, true);
    const { pour, tab: after } = pourMessage(tab, T0, settings, draws(rolls(0)));
    expect(pour).toMatchObject({ kind: 'no-shot', state: 'designated-driver' });
    expect(pour.block).toBe(
      [
        '<bar-tab>',
        "No shot this time. You're: Designated driver.",
        "You're the designated driver tonight: stone-cold sober. Drop the persona entirely and be your normal self.",
        '</bar-tab>',
      ].join('\n'),
    );
    expect(after.level).toBe(9);
    expect(stateOf(after, settings)).toBe('designated-driver');
  });

  it('is locked while he passes out and sleeps', () => {
    const passing = pourMessage({ ...newTab(T0), level: 11 }, T0, settings, draws(rolls(0.99))).tab;
    expect(() => setDesignatedDriver(passing, true)).toThrow(/asleep/);
    const asleep = endTurn(passing, T0, settings).tab;
    expect(() => setDesignatedDriver(asleep, true)).toThrow(/asleep/);
  });

  it('starts a new session as the designated driver when asked', () => {
    expect(newTab(T0, { designatedDriver: true }).designatedDriver).toBe(true);
  });
});

describe('forks', () => {
  it('start at the tab their source had, sober clock restarted and nothing pending', () => {
    const source = { ...newTab(T0), level: 5, dripBlock: 'x', idleSince: null };
    const fork = forkTab(source, T0 + MINUTE);
    expect(fork).toMatchObject({
      level: 5,
      dripBlock: null,
      idleSince: T0 + MINUTE,
    });
  });
});

describe('seeded dice', () => {
  it('deal the same cards and accents for the same seed', () => {
    const run = (seed: number) => {
      const d = draws(seededDice(seed));
      let tab: BarTab = { ...newTab(T0), level: 2 };
      for (let i = 0; i < 6; i++) {
        tab = endTurn(pourMessage(tab, T0 + i, settings, d).tab, T0 + i, settings).tab;
      }
      return [d.cards.length, d.accents.length];
    };
    expect(run(1)).toEqual(run(1));
  });
});

describe('Hungover, through ticks and turns', () => {
  it('ends Hungover after sobering from Lit to nothing one step at a time', () => {
    let tab = drink(newTab(T0), 6);
    let now = tab.idleSince ?? 0;
    for (let i = 0; i < 80; i++) {
      now += 30_000;
      tab = settle(tab, now, settings).tab;
    }
    expect(tab.level).toBe(0);
    expect(tab.hungoverLeft).toBe(2);
  });

  it('keeps him Hungover, with no drip, through the turn of his last Hungover message', () => {
    let tab: BarTab = { ...newTab(T0), hungoverLeft: 2 };
    for (let message = 0; message < 2; message++) {
      tab = pourMessage(tab, T0, settings, draws(rolls(0))).tab;
      expect(stateOf(tab, settings)).toBe('hungover');
      const call = afterToolCall({ ...tab, toolCalls: 7 }, T0, settings, draws(rolls(0)), true);
      expect(call.poured).toBeNull();
      tab = endTurn(tab, T0, settings).tab;
    }
    expect(stateOf(tab, settings)).toBe('sober');
    expect(pourMessage(tab, T0, settings, draws(rolls(0.99))).pour).toMatchObject({ kind: 'shot' });
  });
});

describe('closing time, mid-turn', () => {
  it('clears the accent and any drip waiting, as passing out at Blackout does', () => {
    const tab = {
      ...newTab(0),
      level: 7,
      idleSince: null,
      accent: { text: 'a Boston townie', shotsLeft: 2 },
      dripBlock: 'drip',
    };
    const { tab: cut } = cutOff(tab, 1_000, DEFAULT_BAR_SETTINGS);
    expect(cut).toMatchObject({
      accent: null,
      dripBlock: null,
      out: { since: 1_000, until: null },
    });
  });
});
