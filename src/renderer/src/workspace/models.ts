import type { BarCopyLine } from '../../../shared/pranks';
import type { Catalog } from '../../../shared/workspace';
import { PACKAGE_NAME } from '../../../shared/brand';

/** The fake model at the bottom of the picker. Picking it changes nothing. */
export const YOUR_DAD = `${PACKAGE_NAME}:your-dad`;

const FAMILIES = ['fable', 'opus', 'sonnet', 'haiku'] as const;

/**
 * A model as the bar's menu lists it: the house name for its family (Top Shelf, Call drink, Well,
 * Shot of the day), with the real name after it. A model of no known family keeps its own name.
 */
export function barMenuName(
  model: Catalog['models'][number],
  names: Record<string, BarCopyLine> | undefined,
): string {
  const words = `${model.value} ${model.displayName}`.toLowerCase();
  const family = FAMILIES.find((f) => words.includes(f));
  const house = family === undefined ? undefined : names?.[family]?.text;
  return house === undefined ? model.displayName : `${house} · ${model.displayName}`;
}
