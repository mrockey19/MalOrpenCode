/**
 * Removes a run's temp folder when the run was killed and couldn't. `startTempRun` starts this
 * beside each run and writes it the folder's path; the line stays open for as long as the run's
 * process lives, however that ends.
 */
import { removeRun } from './temp-run';

let folder = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk: string) => (folder += chunk));
process.stdin.on('end', () => {
  if (folder !== '') removeRun(folder);
});
