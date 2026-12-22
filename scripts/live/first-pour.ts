import { randomUUID } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';
import type { EngineHost } from '../../src/engine/claude/engine';
import { SESSION_TAG } from '../../src/shared/brand';
import { SdkEngine } from '../../src/engine/claude/sdk-engine';
import type { TranscriptEvent } from '../../src/shared/transcript';
import {
  LIVE_MODEL,
  isHarmlessEcho,
  liveCheckGuard,
  tempProject,
  withTimeout,
  writeResults,
} from './harness';

/**
 * One real conversation through SdkEngine on the user's own Claude sign-in: it must load the
 * project's CLAUDE.md, the user's skills and hooks, and run as the SDK entrypoint on the
 * subscription.
 */
export async function runFirstPour(): Promise<number> {
  const marker = `MALORPENCODE-${randomUUID().slice(0, 8).toUpperCase()}`;
  const cwd = tempProject('first-pour', {
    'CLAUDE.md': `# House rules\n\nThe house marker for this project is ${marker}.\n`,
  });
  const raw: SDKMessage[] = [];
  const engine = await SdkEngine.create({
    tap: (_id, message) => raw.push(message),
    hooks: { PreToolUse: [liveCheckGuard()] },
  });
  const host: EngineHost = {
    decidePermission: (request) =>
      Promise.resolve(
        request.toolName === 'Bash' && isHarmlessEcho(request.input)
          ? { behavior: 'allow-once' }
          : { behavior: 'deny', note: 'The live check only allows a single echo.' },
      ),
    answerQuestion: () => Promise.resolve(null),
  };

  const sessionId = randomUUID();
  const run = engine.open(
    { sessionId, cwd, resume: false, permissionMode: 'default', model: LIVE_MODEL },
    host,
  );
  const events: TranscriptEvent[] = [];
  run.send({
    id: randomUUID(),
    text:
      'What is the house marker for this project? Then use the Bash tool to run exactly this ' +
      'command: echo "entrypoint=$CLAUDE_CODE_ENTRYPOINT"\n' +
      'Finish with one line holding the marker and the command output.',
    images: [],
  });
  try {
    await withTimeout(
      (async () => {
        for await (const event of run.events) {
          events.push(event);
          if (event.kind === 'turn-finished') break;
        }
      })(),
      180_000,
      'the first-pour session',
    );
  } finally {
    await run.close();
  }

  const started = events.find((e) => e.kind === 'session-started');
  const replyText = events
    .filter((e): e is Extract<TranscriptEvent, { kind: 'text' }> => e.kind === 'text')
    .map((e) => e.text)
    .join('\n');
  const toolOutput = events
    .filter((e): e is Extract<TranscriptEvent, { kind: 'tool-result' }> => e.kind === 'tool-result')
    .map((e) => e.content)
    .join('\n');
  const userSkills = installedUserSkills();
  const sessionSkills = started?.kind === 'session-started' ? started.skills : [];
  const sessionStartHooks = raw.filter(
    (m) =>
      m.type === 'system' &&
      (m.subtype === 'hook_started' || m.subtype === 'hook_response') &&
      m.hook_event === 'SessionStart',
  ).length;
  const auth = await engine.authStatus();
  const stored = await engine.transcript(sessionId, cwd);
  const listed = await engine.listSessions(cwd);

  const checks = {
    claudeMdMarkerReturned: replyText.includes(marker),
    userSkillsListed: userSkills.length > 0 && userSkills.some((s) => sessionSkills.includes(s)),
    sessionStartHookFired: sessionStartHooks > 0,
    subscriptionSignIn:
      started?.kind === 'session-started' &&
      started.apiKeySource === 'none' &&
      auth.loggedIn &&
      auth.authMethod === 'claude.ai',
    entrypointIsSdkTs: toolOutput.includes('entrypoint=sdk-ts'),
    transcriptReadBack:
      stored.some((e) => e.kind === 'user-turn') && stored.some((e) => e.kind === 'text'),
    taggedAsOurs: listed.some((s) => s.sessionId === sessionId && s.tag === SESSION_TAG),
  };
  const results = {
    checks,
    details: {
      apiKeySource: started?.kind === 'session-started' ? started.apiKeySource : null,
      authMethod: auth.authMethod ?? null,
      subscriptionType: auth.subscriptionType ?? null,
      userSkillsFound: userSkills.filter((s) => sessionSkills.includes(s)),
      sessionStartHookEvents: sessionStartHooks,
      toolOutput: toolOutput.slice(0, 200),
      reply: replyText.slice(0, 400),
    },
  };
  const lines = [
    '# First pour',
    '',
    ...Object.entries(checks).map(([name, ok]) => `- ${ok ? 'PASS' : 'FAIL'} ${name}`),
    '',
  ];
  writeResults('first-pour', results, `${lines.join('\n')}\n`);
  console.log(lines.join('\n'));
  console.log(JSON.stringify(results.details, null, 2));
  return Object.values(checks).every(Boolean) ? 0 : 1;
}

/** Names of the skills in the user's own skills folder (~/.claude/skills/<name>/SKILL.md). */
function installedUserSkills(): string[] {
  const dir = join(homedir(), '.claude', 'skills');
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((name) => existsSync(join(dir, name, 'SKILL.md')));
}
