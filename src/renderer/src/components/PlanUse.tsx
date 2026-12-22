import { useApp } from '../state';
import { formatPlanUsage } from '../workspace/usage';

/** "Your tab": how much of the user's Claude plan is used, once Claude Code has said. */
export function PlanUse({ className }: { className?: string | undefined }) {
  const used = formatPlanUsage(useApp((s) => s.planUsage));
  if (used === null) return null;
  return (
    <span
      className={className}
      data-testid="your-tab"
      data-tip="How much of your Claude plan is used"
    >
      {used}
    </span>
  );
}
