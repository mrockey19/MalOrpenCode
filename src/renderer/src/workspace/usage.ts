import type { PlanUsage, Usage } from '../../../shared/transcript';

/** "Your tab": how much of the plan is used, the 5-hour window first. Null when unknown. */
export function formatPlanUsage(usage: PlanUsage | null): string | null {
  if (usage === null) return null;
  const parts = [
    ...(usage.fiveHour ? [`${percent(usage.fiveHour.utilization)} of 5-hr`] : []),
    ...(usage.sevenDay ? [`${percent(usage.sevenDay.utilization)} of week`] : []),
  ];
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** One turn's tokens, with its estimated cost when the user asked to see costs. */
export function formatTurnUsage(usage: Usage, showCost: boolean): string {
  const tokens =
    usage.inputTokens + usage.outputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
  const used = `${formatCount(tokens)} tokens`;
  return showCost ? `${used} · ${formatCost(usage.costUsd)}` : used;
}

export function formatCost(usd: number): string {
  return usd < 0.01 ? '<$0.01' : `$${usd.toFixed(2)}`;
}

function formatCount(n: number): string {
  return n < 1_000 ? String(n) : `${(n / 1_000).toFixed(1)}k`;
}

function percent(share: number): string {
  return `${String(Math.round(share * 100))}%`;
}
