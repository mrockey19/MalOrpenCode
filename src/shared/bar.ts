/**
 * The bar tab as the app shows it: how drunk Claude is in a session, and what that state is
 * called. The engine owns the tab; the renderer only shows this view of it.
 */

/** How fast Claude gets drunk: the first level of each tier moves with it. */
export const TOLERANCES = ['lightweight', 'regular', 'veteran'] as const;
export type Tolerance = (typeof TOLERANCES)[number];

export const TOLERANCE_LABELS: Record<Tolerance, string> = {
  lightweight: 'Lightweight',
  regular: 'Regular',
  veteran: 'Old Style Veteran',
};

/** The tiers a level falls in, soberest first. */
export const DRINKING_TIERS = ['malort-face', 'buzzed', 'lit', 'hammered', 'blackout'] as const;
export type DrinkingTier = (typeof DRINKING_TIERS)[number];

/**
 * What the bar tab says about Claude: a drinking tier, sober (no shots in him), Hungover after
 * a nap or a long dry spell, or the designated driver.
 */
export type BarState = 'sober' | DrinkingTier | 'hungover' | 'designated-driver';

export const BAR_STATES: readonly BarState[] = [
  'sober',
  ...DRINKING_TIERS,
  'hungover',
  'designated-driver',
];

export const BAR_STATE_LABELS: Record<BarState, string> = {
  sober: 'Sober',
  'malort-face': 'Malört Face',
  buzzed: 'Buzzed',
  lit: 'Lit',
  hammered: 'Hammered',
  blackout: 'Blackout',
  hungover: 'Hungover',
  'designated-driver': 'Designated driver',
};

/** The first level of each drinking tier, by tolerance. */
export const TIER_THRESHOLDS: Record<Tolerance, Record<DrinkingTier, number>> = {
  lightweight: { 'malort-face': 1, buzzed: 2, lit: 3, hammered: 5, blackout: 7 },
  regular: { 'malort-face': 1, buzzed: 3, lit: 6, hammered: 9, blackout: 12 },
  veteran: { 'malort-face': 1, buzzed: 5, lit: 10, hammered: 15, blackout: 20 },
};

/** The drinking tier a level falls in, or sober below the first one. */
export function tierOf(level: number, tolerance: Tolerance): DrinkingTier | 'sober' {
  const thresholds = TIER_THRESHOLDS[tolerance];
  let tier: DrinkingTier | 'sober' = 'sober';
  for (const candidate of DRINKING_TIERS) {
    if (level >= thresholds[candidate]) tier = candidate;
  }
  return tier;
}

/** Whether a tier is at least as drunk as another. Sober is below every drinking tier. */
export function atLeast(tier: DrinkingTier | 'sober', floor: DrinkingTier): boolean {
  return tier !== 'sober' && DRINKING_TIERS.indexOf(tier) >= DRINKING_TIERS.indexOf(floor);
}

/** One session's bar tab, as the window shows it. */
export interface BarView {
  sessionId: string;
  /** Shots in him now: one per message and per drip, less what idle time sobered off. */
  level: number;
  state: BarState;
  tolerance: Tolerance;
  /** Who he talks like, and for how many more shots. */
  accent: { text: string; shotsLeft: number } | null;
  designatedDriver: boolean;
  /** Blackout was reached: he finishes the running turn, then sleeps. */
  passingOut: boolean;
  /** When the nap ends, while he sleeps. */
  asleepUntil: number | null;
  /** Messages still to come that he spends Hungover. */
  hungoverMessages: number;
}
