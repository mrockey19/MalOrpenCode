import type { Scenario } from '../src/engine/claude/scripted/scenario';

/** A recording as it is kept in tests/fixtures/engine/: a module that holds one JSON value. */
const FIXTURE = /^(export default defineScenario\()(\{.*\})(\);\n)$/ms;

export function fixtureFile(scenario: Scenario, claudeCodeVersion: string): string {
  return [
    `// Recorded from Claude Code ${claudeCodeVersion} by scripts/record-fixture.ts; do not edit by hand.`,
    "import { defineScenario } from '../../../src/engine/claude/scripted/scenario';",
    '',
    `export default defineScenario(${JSON.stringify(scenario, null, 2)});`,
    '',
  ].join('\n');
}

/** The recording in a file, or null when the file isn't one. */
export function recordingIn(file: string): Scenario | null {
  const body = FIXTURE.exec(file)?.[2];
  return body === undefined ? null : (JSON.parse(body) as Scenario);
}

/** The same file with another recording in it. */
export function withRecording(file: string, scenario: Scenario): string {
  return file.replace(
    FIXTURE,
    (_whole, before: string, _body, after: string) =>
      `${before}${JSON.stringify(scenario, null, 2)}${after}`,
  );
}
