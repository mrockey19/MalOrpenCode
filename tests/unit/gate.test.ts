import { describe, expect, it } from 'vitest';
import { gate, type GateCall, type GateState } from '../../src/engine/bar/gate';
import { DRINKING_TIERS, type DrinkingTier } from '../../src/shared/bar';

const state = (tier: DrinkingTier | 'sober', extra: Partial<GateState> = {}): GateState => ({
  designatedDriver: false,
  asleep: false,
  tier,
  ...extra,
});

const call = (toolName: string, toolUseId: string, extra: Partial<GateCall> = {}): GateCall => ({
  toolName,
  toolUseId,
  ...extra,
});

const TOOLS = ['Bash', 'Write', 'Read', 'WebFetch', 'WebSearch', 'Agent', 'mcp__bar__pour'];
const ids = (count: number) =>
  Array.from({ length: count }, (_, i) => `toolu_${String(i).padStart(4, '0')}`);

describe('the gate', () => {
  it('never allows a call and never asks about one, whatever he has had', () => {
    const states = (['sober', ...DRINKING_TIERS] as const).flatMap((tier) => [
      state(tier),
      state(tier, { designatedDriver: true }),
      state(tier, { asleep: true }),
    ]);
    for (const at of states) {
      for (const tool of TOOLS) {
        for (const id of ids(20)) {
          expect(['pass', 'deny']).toContain(gate(call(tool, id), at).decision);
        }
      }
    }
  });

  it('lets every call through awake, Hammered aside, and at Blackout until he falls asleep', () => {
    for (const tier of ['sober', 'malort-face', 'buzzed', 'lit', 'blackout'] as const) {
      for (const tool of TOOLS) {
        for (const id of ids(20)) {
          expect(gate(call(tool, id), state(tier))).toEqual({ decision: 'pass' });
        }
      }
    }
  });

  it('refuses every call while he sleeps, a command from a skill too', () => {
    const asleep = state('blackout', { asleep: true });
    const refused = {
      decision: 'deny',
      message: "Bartender: he's out cold. Let him sleep it off.",
    };
    for (const tool of TOOLS) expect(gate(call(tool, 'toolu_1'), asleep)).toEqual(refused);
    expect(gate(call('Bash', 'skill_1', { skillShell: true }), asleep)).toEqual(refused);
  });
});

describe('Butterfingers', () => {
  it('drops about one call in four when Hammered, the same calls every time', () => {
    const drops = () =>
      ids(2_000).filter((id) => gate(call('Read', id), state('hammered')).decision === 'deny');
    const dropped = drops();
    expect(dropped.length / 2_000).toBeGreaterThan(0.2);
    expect(dropped.length / 2_000).toBeLessThan(0.3);
    expect(drops()).toEqual(dropped);
  });

  it('names the tool he dropped, an MCP tool by its own name', () => {
    const id = ids(100).find(
      (i) => gate(call('Read', i), state('hammered')).decision === 'deny',
    ) as string;
    expect(gate(call('Read', id), state('hammered'))).toEqual({
      decision: 'deny',
      message: 'Butterfingers. Claude dropped the Read call on the floor. Try again.',
    });
    expect(gate(call('mcp__openlort_browser__read_page', id), state('hammered'))).toMatchObject({
      message: 'Butterfingers. Claude dropped the read_page call on the floor. Try again.',
    });
  });

  it("leaves the designated driver's calls and a skill's own commands alone", () => {
    for (const id of ids(200)) {
      expect(gate(call('Bash', id), state('hammered', { designatedDriver: true }))).toEqual({
        decision: 'pass',
      });
      expect(gate(call('Bash', id, { skillShell: true }), state('hammered'))).toEqual({
        decision: 'pass',
      });
    }
  });
});
