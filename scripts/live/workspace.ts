import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tempDir } from '../temp-run';
import { SESSION_TAG } from '../../src/shared/brand';
import { SdkEngine } from '../../src/engine/claude/sdk-engine';
import { Store } from '../../src/engine/store/store';
import { memorySettings } from '../../src/engine/workspace/settings-file';
import { Workspace } from '../../src/engine/workspace/workspace';
import { LIVE_MODEL, projectFilesGuard, tempProject, writeResults } from './harness';
import { LiveClient } from './live-client';

/** Short, so the check also rewinds through a Claude Code process that resumed the session. */
const IDLE_CLOSE_MS = 3_000;

/**
 * A real fork and a real rewind on a temp git repository, through the workspace the app runs,
 * on the user's own Claude sign-in. Claude writes a file in one turn and edits it in the next;
 * rewinding to the second prompt brings the first version back, and rewinding to the first
 * removes the file again. A fork from the second prompt remembers only the first turn.
 */
export async function runWorkspace(): Promise<number> {
  const cwd = tempProject('workspace', { 'README.md': '# A temp project for a live check\n' });
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Bartender', '-c', 'user.email=bar@example.com', ...args],
      {
        cwd,
        stdio: 'ignore',
      },
    );
  git('init', '--initial-branch=main');
  git('add', 'README.md');
  git('commit', '-m', 'Open a tab');
  const notes = join(cwd, 'notes.txt');

  const engine = await SdkEngine.create({ hooks: { PreToolUse: [projectFilesGuard(cwd)] } });
  const store = Store.open(join(tempDir('live-store'), 'openlort.db'));
  const workspace = new Workspace(engine, store, {
    settings: memorySettings({ warningAccepted: true }),
    idleCloseMs: IDLE_CLOSE_MS,
  });
  const client = new LiveClient(workspace);
  workspace.connect((message) => client.receive(message));

  try {
    await workspace.handle({ type: 'open-project', path: cwd });
    const projectId = client.latest('workspace')?.projects[0]?.id ?? '';
    // Sober, since this compares files word for word and drinking bends what he writes.
    await workspace.handle({ type: 'set-project-designated-driver', projectId, on: true });
    await workspace.handle({ type: 'new-session', projectId });
    const sessionId = client.latest('session-view')?.view.sessionId ?? '';
    await workspace.handle({ type: 'set-model', sessionId, model: LIVE_MODEL });

    await client.turn(
      sessionId,
      'Use the Write tool to create notes.txt in this folder containing exactly one line: ' +
        'first round\nDo nothing else, and answer in one short sentence.',
    );
    const afterWrite = read(notes);
    await client.turn(
      sessionId,
      'Use the Edit tool to change "first round" to "second round" in notes.txt. Do nothing ' +
        'else, and answer in one short sentence.',
    );
    const afterEdit = read(notes);
    const [first, second] = client.prompts(sessionId);
    if (!first || !second) throw new Error('The session has no two prompts.');

    await workspace.handle({ type: 'rewind-files', sessionId, turnId: second, dryRun: true });
    const preview = client.latest('rewind-result')?.result;
    await workspace.handle({ type: 'rewind-files', sessionId, turnId: second, dryRun: false });
    const afterRewind = read(notes);

    // The idle process closes; the next rewind resumes the session in a new one.
    await new Promise((resolve) => setTimeout(resolve, IDLE_CLOSE_MS + 2_000));
    await workspace.handle({ type: 'rewind-files', sessionId, turnId: first, dryRun: false });
    const afterResumedRewind = client.latest('rewind-result')?.result;
    const removed = !existsSync(notes);

    await workspace.handle({ type: 'fork-session', sessionId, turnId: second });
    const forked = client.latest('fork-created');
    const forkId = forked?.sessionId ?? '';
    const forkTranscript = await engine.transcript(forkId, cwd);
    const forkPrompts = forkTranscript.flatMap((e) => (e.kind === 'user-turn' ? [e.text] : []));
    await workspace.handle({ type: 'select-session', sessionId: forkId });
    await client.turn(
      forkId,
      'Without using any tools: what exact text did you write into notes.txt earlier in this ' +
        'conversation? Reply with only that text.',
    );
    const forkReply = client.replies(forkId).at(-1) ?? '';
    const listed = await engine.listSessions(cwd);

    const checks = {
      claudeWroteThenEdited: afterWrite === 'first round' && afterEdit === 'second round',
      dryRunNamesTheFile: preview?.canRewind === true && preview.filesChanged.includes(notes),
      rewindBringsBackTheWrite: afterRewind === 'first round',
      rewindAfterResumeRemovesTheNewFile: afterResumedRewind?.canRewind === true && removed,
      forkHoldsOnlyTheEarlierTurn:
        forkPrompts.length === 1 && forkPrompts[0]?.includes('Write tool') === true,
      forkDraftIsThePrompt: forked?.draft.text.includes('Edit tool') === true,
      forkRemembersOnlyTheFirstVersion:
        forkReply.includes('first round') && !forkReply.includes('second round'),
      forkIsTaggedAsOurs: listed.some((s) => s.sessionId === forkId && s.tag === SESSION_TAG),
    };
    const details = {
      afterWrite,
      afterEdit,
      preview,
      afterRewind,
      afterResumedRewind,
      forkPrompts,
      forkReply: forkReply.slice(0, 200),
    };
    const lines = [
      '# Workspace',
      '',
      ...Object.entries(checks).map(([name, ok]) => `- ${ok ? 'PASS' : 'FAIL'} ${name}`),
      '',
    ];
    writeResults('workspace', { checks, details }, `${lines.join('\n')}\n`);
    console.log(lines.join('\n'));
    console.log(JSON.stringify(details, null, 2));
    return Object.values(checks).every(Boolean) ? 0 : 1;
  } finally {
    await workspace.shutdown();
    store.close();
  }
}

function read(path: string): string | null {
  return existsSync(path) ? readFileSync(path, 'utf8').trim() : null;
}
