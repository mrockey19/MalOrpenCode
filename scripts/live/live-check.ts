import { runBar } from './bar';
import { runFirstPour } from './first-pour';
import { runPackaged } from './packaged';
import { runProbe } from './probe';
import { runWorkspace } from './workspace';

/** Live checks on the real Claude Code. Run through scripts/live-check.sh. */
const checks: Record<string, () => Promise<number>> = {
  probe: runProbe,
  'first-pour': runFirstPour,
  workspace: runWorkspace,
  bar: runBar,
  packaged: runPackaged,
};

const name = process.argv[2] ?? '';
const check = checks[name];
if (!check) {
  console.error(`Usage: scripts/live-check.sh <${Object.keys(checks).join('|')}>`);
  process.exit(2);
}
check().then(
  (code) => process.exit(code),
  (error: unknown) => {
    console.error(error);
    process.exit(1);
  },
);
