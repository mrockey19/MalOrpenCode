import { z } from 'zod';
import { seededDice } from '../../shared/dice';
import type { PrankServiceOptions } from './prank-service';
import type { BarServiceOptions } from './service';

/**
 * Test builds only: how the bar runs under end-to-end tests, from MALORPENCODE_TEST_BAR (JSON).
 * The dice are always seeded, so what a test sees is the same every run.
 */
const testBar = z.object({
  seed: z.number().int().optional(),
  tickMs: z.number().int().min(0).optional(),
  napMs: z.number().int().min(0).optional(),
  gateThrows: z.boolean().optional(),
  startTab: z
    .object({
      level: z.number().int().min(0).optional(),
      toolCalls: z.number().int().min(0).optional(),
      designatedDriver: z.boolean().optional(),
    })
    .optional(),
});

export function testBarOptions(
  env: Record<string, string | undefined>,
): Omit<BarServiceOptions, 'store' | 'settings'> {
  const options = testBar.parse(JSON.parse(env.MALORPENCODE_TEST_BAR ?? '{}'));
  return {
    dice: seededDice(options.seed ?? 1),
    ...(options.tickMs !== undefined && { tickMs: options.tickMs }),
    testing: {
      ...(options.startTab !== undefined && { startTab: options.startTab }),
      ...(options.napMs !== undefined && { napMs: options.napMs }),
      ...(options.gateThrows !== undefined && { gateThrows: options.gateThrows }),
    },
  };
}

/**
 * Test builds only: how the pranks run under end-to-end tests, from MALORPENCODE_TEST_PRANKS (JSON).
 * `always` makes every chance come up (a gag on every click, a rename on launch); `spacing`
 * false lets pranks come back to back, within the dial's count a day.
 */
const testPranks = z.object({
  seed: z.number().int().optional(),
  always: z.boolean().optional(),
  spacing: z.boolean().optional(),
});

export function testPrankOptions(
  env: Record<string, string | undefined>,
): Omit<PrankServiceOptions, 'store' | 'settings' | 'listener'> {
  const options = testPranks.parse(JSON.parse(env.MALORPENCODE_TEST_PRANKS ?? '{}'));
  return {
    dice: seededDice(options.seed ?? 1),
    testing: {
      ...(options.always !== undefined && { always: options.always }),
      ...(options.spacing !== undefined && { spacing: options.spacing }),
    },
  };
}
