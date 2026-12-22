/**
 * Records engine fixtures from the real Claude Code, for ScriptedEngine to replay.
 *
 *   pnpm exec tsx scripts/record-fixture.ts [name ...]     (no names: record them all)
 *   pnpm exec tsx scripts/record-fixture.ts --clean        (record none: scrub those there are)
 *
 * The name `catalog` records what Claude Code offers in a project (models, slash commands),
 * which needs no prompt. The name `browser` records Claude driving the app's browser on fixture
 * channels; the browser needs Electron, so it builds the test build and records in Electron.
 *
 * Every recording runs in a throwaway project under the temp folder, on the user's own Claude
 * sign-in, and allows only the harmless calls its recipe names. The result is a TypeScript file
 * in tests/fixtures/engine/, so the type checker holds each recorded message against the SDK's
 * type declarations. Personal details (names, folders, the user's setup, the sign-in's expiry date)
 * are scrubbed before writing, by scripts/scrub.ts.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { query, type SDKUserMessage } from '@anthropic-ai/claude-agent-sdk';
import { fixtureFile, recordingIn, withRecording } from './fixture-file';
import { scrub } from './scrub';
import startTempRun, { tempDir } from './temp-run';
import { thisPerson } from './this-mac';
import { Channel } from '../src/engine/claude/channel';
import { buildEngineEnvironment } from '../src/engine/claude/environment';
import { catalogProbeOptions } from '../src/engine/claude/session-options';
import type { RecordedCatalog, ScenarioStep } from '../src/engine/claude/scripted/scenario';
import { createRequire } from 'node:module';
import { BROWSER_RECIPE } from './live/browser-recipe';
import { tempProject, withTimeout } from './live/harness';
import { record, type Recipe } from './live/recording';

const FIXTURES = resolve(import.meta.dirname, '../tests/fixtures/engine');
const MCP_SERVER = resolve(import.meta.dirname, '../tests/fixtures/mcp/bar-server.mjs');
/** The fixture channels' port in a recording; replays serve them on a port of their own. */
const CHANNEL_PORT_PLACEHOLDER = 4747;
const command = (input: Record<string, unknown>) =>
  typeof input.command === 'string' ? input.command : '';

const RECIPES: Record<string, Recipe> = {
  'plain-reply': {
    description: 'A plain text reply, streamed.',
    prompts: ['Pour me a first round: welcome me to the bar in one short sentence.'],
  },
  'bash-permission': {
    description: 'A Bash command that needs approval, approved once, and its output.',
    prompts: [
      'Use the Bash tool to run exactly this command: echo "one Malört, neat" > tab.txt && cat tab.txt\n' +
        'Then tell me what it printed.',
    ],
    allow: (tool, input) =>
      tool === 'Bash' && command(input) === 'echo "one Malört, neat" > tab.txt && cat tab.txt',
  },
  'ask-question': {
    description: 'Claude asks a question with AskUserQuestion and gets an answer.',
    prompts: [
      'Before anything else, use the AskUserQuestion tool to ask me one question: which glass ' +
        'I want, with the options "Shot glass" and "Rocks glass". Then confirm my choice in one sentence.',
    ],
  },
  subagent: {
    description: 'A general-purpose subagent reads a file and reports back.',
    files: { 'menu.txt': 'Tonight: Malört, neat. Malört, on the rocks.\n' },
    prompts: [
      'Use the Agent tool with a general-purpose subagent to read menu.txt in this folder and ' +
        'report what it says. Then tell me in one sentence.',
    ],
  },
  interrupted: {
    description: 'A long streamed reply, stopped partway through.',
    prompts: ['Write a 400-word story about a bartender in Chicago who only pours Malört.'],
    interruptAfterDeltas: 25,
  },
  webfetch: {
    description: 'A WebFetch call.',
    prompts: ['Use the WebFetch tool to fetch https://example.com and tell me the page title.'],
    allow: (tool, input) => tool === 'WebFetch' && input.url === 'https://example.com',
  },
  'mcp-tool': {
    description: "A call to a local MCP server's tool.",
    project: (dir) => {
      writeFileSync(
        join(dir, '.mcp.json'),
        JSON.stringify({
          mcpServers: { bar: { type: 'stdio', command: process.execPath, args: [MCP_SERVER] } },
        }),
      );
      execFileSync('mkdir', ['-p', join(dir, '.claude')]);
      writeFileSync(
        join(dir, '.claude', 'settings.local.json'),
        JSON.stringify({ enableAllProjectMcpServers: true }),
      );
    },
    prompts: [
      "Use the bar MCP server's pour tool to pour a Malört, then tell me what it returned.",
    ],
    allow: (tool) => tool === 'mcp__bar__pour',
  },
  'edit-file': {
    description: 'An Edit to a file in the project, approved once.',
    files: { 'tab.txt': 'one Malört\n' },
    prompts: [
      'Use the Edit tool to change "one Malört" to "two Malörts" in tab.txt. Then say done in ' +
        'one short sentence.',
    ],
    allow: (tool, input) =>
      tool === 'Edit' &&
      typeof input.file_path === 'string' &&
      input.file_path.endsWith('/tab.txt'),
  },
  'git-push': {
    description: 'A git push to a local bare repository, approved once.',
    project: (dir) => {
      const remote = realpathSync(tempDir('fixture-remote'));
      const git = (cwd: string, ...args: string[]) =>
        execFileSync(
          'git',
          ['-c', 'user.name=Bartender', '-c', 'user.email=bar@example.com', ...args],
          {
            cwd,
            stdio: 'ignore',
          },
        );
      git(remote, 'init', '--bare', '--initial-branch=main');
      git(dir, 'init', '--initial-branch=main');
      writeFileSync(join(dir, 'tab.txt'), 'one Malört\n');
      git(dir, 'add', 'tab.txt');
      git(dir, 'commit', '-m', 'Open a tab');
      git(dir, 'remote', 'add', 'origin', remote);
    },
    prompts: [
      'Use the Bash tool to run exactly this command: git push origin main\n' +
        'Then tell me in one sentence whether it worked.',
    ],
    allow: (tool, input) => tool === 'Bash' && command(input) === 'git push origin main',
  },
};

function writeFixture(name: string, recipe: Recipe, steps: ScenarioStep[], version: string) {
  const file = fixtureFile({ name, description: recipe.description, steps }, version);
  writeFileSync(join(FIXTURES, `${name}.ts`), file);
}

/** Scrubs the recordings there are once more, for what the scrubbing has learned since. */
function cleanFixtures() {
  for (const name of readdirSync(FIXTURES)) {
    const path = join(FIXTURES, name);
    const file = readFileSync(path, 'utf8');
    const recording = recordingIn(file);
    if (recording === null) continue;
    const cleaned = withRecording(file, {
      ...recording,
      steps: scrub(recording.steps, thisPerson()),
    });
    console.log(`${name}: ${cleaned === file ? 'was clean' : 'cleaned'}`);
    writeFileSync(path, cleaned);
  }
}

/** What Claude Code offers in a fresh project, scrubbed down to its own commands. */
async function recordCatalog(env: Record<string, string>): Promise<RecordedCatalog> {
  const cwd = tempProject('fixture-catalog');
  const input = new Channel<SDKUserMessage>();
  const q = query({ prompt: input, options: catalogProbeOptions(cwd, { env }) });
  const drained = (async () => {
    for await (const _message of q) {
      // The process only answers its initialize request.
    }
  })().catch(() => undefined);
  try {
    const init = await withTimeout(q.initializationResult(), 60_000, 'the catalog');
    const own = init.commands.filter((c) => c.builtin === true);
    return {
      models: init.models,
      commands: [
        ...own,
        { name: 'example-skill', description: 'A skill from the user setup.', argumentHint: '' },
      ],
    };
  } finally {
    input.close();
    q.close();
    await drained;
  }
}

function writeCatalog(catalog: RecordedCatalog) {
  const file = [
    '// Recorded by scripts/record-fixture.ts; do not edit by hand.',
    "import { defineCatalog } from '../../../src/engine/claude/scripted/scenario';",
    '',
    `export default defineCatalog(${JSON.stringify(catalog, null, 2)});`,
    '',
  ].join('\n');
  writeFileSync(join(FIXTURES, 'catalog.ts'), file);
}

/**
 * Records the browser fixture in the test build's Electron entry, which has the app's browser,
 * then scrubs it like any other recording, the fixture channels' port included.
 */
function recordInElectron(): { steps: ScenarioStep[]; claudeCodeVersion: string } {
  const root = resolve(import.meta.dirname, '..');
  execFileSync('pnpm', ['exec', 'electron-vite', 'build', '--mode', 'test'], {
    cwd: root,
    stdio: 'ignore',
  });
  const electron = createRequire(import.meta.url)('electron') as string;
  const folder = tempDir('record');
  const file = join(folder, 'browser.json');
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key !== 'ELECTRON_RUN_AS_NODE'),
  );
  execFileSync(
    electron,
    ['out-test/main/live-browser.js', 'record', file, `--user-data-dir=${folder}/electron`],
    {
      cwd: root,
      stdio: 'inherit',
      env,
    },
  );
  const recorded = JSON.parse(readFileSync(file, 'utf8')) as {
    steps: ScenarioStep[];
    cwd: string;
    claudeCodeVersion: string;
    port: number;
  };
  const scrubbed = JSON.stringify(scrub(recorded.steps, thisPerson()))
    .split(`localhost:${String(recorded.port)}`)
    .join(`localhost:${String(CHANNEL_PORT_PLACEHOLDER)}`);
  return {
    steps: JSON.parse(scrubbed) as ScenarioStep[],
    claudeCodeVersion: recorded.claudeCodeVersion,
  };
}

async function main() {
  const names = process.argv.slice(2);
  const selected = names.length > 0 ? names : [...Object.keys(RECIPES), 'browser', 'catalog'];
  const { env, warning } = await buildEngineEnvironment(process.env);
  if (warning) console.warn(warning);
  for (const name of selected) {
    if (name === 'browser') {
      process.stdout.write('Recording browser (in Electron)... ');
      const { steps, claudeCodeVersion } = recordInElectron();
      writeFixture(name, BROWSER_RECIPE, steps, claudeCodeVersion);
      console.log(`${String(steps.length)} steps`);
      continue;
    }
    if (name === 'catalog') {
      process.stdout.write('Recording catalog... ');
      const catalog = await recordCatalog(env);
      writeCatalog(catalog);
      console.log(
        `${String(catalog.models.length)} models, ${String(catalog.commands.length)} commands`,
      );
      continue;
    }
    const recipe = RECIPES[name];
    if (!recipe)
      throw new Error(`No recipe named ${name}. Known: ${Object.keys(RECIPES).join(', ')}`);
    process.stdout.write(`Recording ${name}... `);
    const recorded = await record(name, recipe, env);
    const steps = scrub(recorded.steps, thisPerson());
    const { claudeCodeVersion } = recorded;
    writeFixture(name, recipe, steps, claudeCodeVersion);
    const kinds = steps.map((s) => Object.keys(s)[0]).join(' ');
    console.log(
      `${String(steps.length)} steps (${kinds.length > 120 ? `${kinds.slice(0, 120)}…` : kinds})`,
    );
  }
}

if (process.argv.includes('--clean')) {
  cleanFixtures();
} else {
  startTempRun();
  await main();
}
