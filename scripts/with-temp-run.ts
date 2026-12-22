/**
 * Runs a command with a temp folder of its own, removed when the command ends:
 *
 *   pnpm exec tsx scripts/with-temp-run.ts <command> [argument ...]
 */
import { spawn } from 'node:child_process';
import startTempRun from './temp-run';

const [command, ...args] = process.argv.slice(2);
if (command === undefined) {
  console.error('Usage: with-temp-run.ts <command> [argument ...]');
  process.exit(2);
}
startTempRun();
const child = spawn(command, args, { stdio: 'inherit' });
for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => child.kill(signal));
}
child.on('error', (error) => {
  console.error(error.message);
  process.exit(127);
});
child.on('exit', (code) => process.exit(code ?? 1));
