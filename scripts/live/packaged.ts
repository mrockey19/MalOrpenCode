import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tempDir } from '../temp-run';
import type { SmokeReport } from '../../src/main/smoke';
import { APP_FILE_NAME } from '../../src/shared/brand';
import { LIVE_MODEL, tempProject, writeResults } from './harness';

/**
 * The packaged app on the user's own Claude sign-in, started the way Finder starts it: launchd
 * starts it through `open -n`, with only the bare environment a Finder launch has (`open` would
 * otherwise pass on this shell's). Its smoke run opens a throwaway project and starts one real turn
 * there as the main page does, with every tool call refused; the reply must hold the marker from the
 * project's CLAUDE.md. A first message carries no model, so the project's own settings name it.
 */

const APP = resolve(`dist/mac-arm64/${APP_FILE_NAME}.app`);
/** The app gives up on its own after 300 s; this waits a little longer for it to write. */
const WAIT_MS = 330_000;
/** The Claude Code the SDK bundles: the packaged app must run that one. */
const BUNDLED_VERSION = JSON.parse(
  readFileSync(resolve('node_modules/@anthropic-ai/claude-agent-sdk/package.json'), 'utf8'),
) as { claudeCodeVersion?: string };

export async function runPackaged(): Promise<number> {
  if (!existsSync(APP)) {
    console.error(`No packaged app at ${APP}: run pnpm dist first.`);
    return 1;
  }
  const marker = `MALORPENCODE-${randomUUID().slice(0, 8).toUpperCase()}`;
  const cwd = tempProject('packaged', {
    'CLAUDE.md': `# House rules\n\nThe bar's password for this project is ${marker}.\n`,
    '.claude/settings.json': JSON.stringify({ model: LIVE_MODEL }),
  });
  const reportFile = join(tempDir('live-packaged-report'), 'r.json');
  const prompt =
    "What is the bar's password for this project? Answer in one short line, without using any tools.";
  await openAndWait([
    '-n',
    '-W',
    APP,
    '--args',
    '--smoke',
    `--smoke-report=${reportFile}`,
    `--smoke-session=${cwd}`,
    `--smoke-prompt=${prompt}`,
  ]);
  if (!existsSync(reportFile)) {
    console.error('The packaged app wrote no report.');
    return 1;
  }
  const report = JSON.parse(readFileSync(reportFile, 'utf8')) as SmokeReport;
  const turn = report.session;
  const checks = {
    smokeRunPassed: report.ok,
    startedByLaunchd: report.launch?.parentPid === 1,
    noClaudeVariablesInherited: report.launch?.claudeVariables === 0,
    signedIn: report.signIn?.state === 'signed-in',
    turnSucceeded: turn?.outcome === 'success',
    noToolRan: turn?.toolsRan.length === 0,
    liveModelRan: turn?.model?.includes(LIVE_MODEL) === true,
    claudeMdMarkerReturned: turn?.reply.includes(marker) === true,
    subscriptionSignIn: turn?.apiKeySource === 'none',
    bundledClaudeCodeRan:
      BUNDLED_VERSION.claudeCodeVersion !== undefined &&
      turn?.claudeCodeVersion === BUNDLED_VERSION.claudeCodeVersion,
  };
  const details = {
    windowUsableMs:
      report.usableAt === null ? null : Math.round(report.usableAt - report.startedAt),
    launch: report.launch ?? null,
    claudeCodeVersion: turn?.claudeCodeVersion ?? null,
    model: turn?.model ?? null,
    toolsRan: turn?.toolsRan ?? null,
    errors: [...(report.error === null ? [] : [report.error]), ...(turn?.errors ?? [])],
    reply: turn?.reply.slice(0, 400) ?? null,
  };
  const lines = [
    '# Packaged app',
    '',
    ...Object.entries(checks).map(([name, ok]) => `- ${ok ? 'PASS' : 'FAIL'} ${name}`),
    '',
  ];
  writeResults('packaged', { checks, details }, `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
  console.log(JSON.stringify(details, null, 2));
  return Object.values(checks).every(Boolean) ? 0 : 1;
}

/** What a Finder launch gets from launchd: who the user is, and the system's own PATH. */
function finderEnvironment(): Record<string, string> {
  const keep = ['HOME', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR'] as const;
  return {
    ...Object.fromEntries(
      keep.flatMap((name) => {
        const value = process.env[name];
        return value === undefined ? [] : [[name, value]];
      }),
    ),
    PATH: '/usr/bin:/bin:/usr/sbin:/sbin',
  };
}

/** Runs `open` and waits for the app it started to exit. */
function openAndWait(args: string[]): Promise<void> {
  return new Promise((resolveRun, reject) => {
    execFile('/usr/bin/open', args, { timeout: WAIT_MS, env: finderEnvironment() }, (error) => {
      if (error) reject(new Error(`open failed: ${error.message}`));
      else resolveRun();
    });
  });
}
