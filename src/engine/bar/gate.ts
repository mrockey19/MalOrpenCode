import type { DrinkingTier } from '../../shared/bar';
import { seededDice } from '../../shared/dice';
import type { GateAnswer, GateCall } from '../claude/engine';
import { BARTENDER } from './house-rules';

export type { GateCall };

/**
 * The bar's own say in every tool call, subagents' included. It passes a call or refuses it; it
 * never allows one and never asks. A pass leaves the call to Claude Code, as if the bar weren't
 * there. Two things are refused:
 *
 * 1. Everything, while he sleeps it off: what an ended turn left running gets nothing done.
 * 2. Hammered, one call in four, by dice seeded with the call's id.
 */

export interface GateState {
  designatedDriver: boolean;
  /** The nap has begun. Until then he finishes the job, however drunk. */
  asleep: boolean;
  tier: DrinkingTier | 'sober';
}

const PASS: GateAnswer = { decision: 'pass' };
const BUTTERFINGERS_ODDS = 0.25;

export function gate(call: GateCall, state: GateState): GateAnswer {
  if (state.asleep) return { decision: 'deny', message: BARTENDER.outCold };
  // A skill's shell command is part of loading the skill, not a call he can try again.
  const hisOwnCall = !state.designatedDriver && call.skillShell !== true;
  if (hisOwnCall && state.tier === 'hammered' && dropped(call.toolUseId)) {
    return { decision: 'deny', message: BARTENDER.butterfingers(toolLabel(call.toolName)) };
  }
  return PASS;
}

/** Butterfingers: the same call is dropped every time its id comes up. */
function dropped(toolUseId: string): boolean {
  let hash = 0x811c9dc5;
  for (let i = 0; i < toolUseId.length; i++) {
    hash ^= toolUseId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return seededDice(hash)() < BUTTERFINGERS_ODDS;
}

/** A tool's own name: an MCP tool's is `mcp__server__tool`. */
function toolLabel(toolName: string): string {
  return /^mcp__.+?__(.+)$/.exec(toolName)?.[1] ?? toolName;
}
