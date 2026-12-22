import askQuestion from './engine/ask-question';
import browser from './engine/browser';
import bashPermission from './engine/bash-permission';
import editFile from './engine/edit-file';
import gitPush from './engine/git-push';
import interrupted from './engine/interrupted';
import mcpTool from './engine/mcp-tool';
import plainReply from './engine/plain-reply';
import subagent from './engine/subagent';
import webfetch from './engine/webfetch';
import type { Scenario } from '../../src/engine/claude/scripted/scenario';
import { derived } from './derived';
import { perf } from './perf';

export { default as recordedCatalog } from './engine/catalog';

/** Every recorded engine scenario, by name. */
export const scenarios = {
  askQuestion,
  bashPermission,
  browser,
  editFile,
  gitPush,
  interrupted,
  mcpTool,
  plainReply,
  subagent,
  webfetch,
  ...derived,
  ...perf,
} satisfies Record<string, Scenario>;

/** The prompt that starts a scenario: type it to replay the recording. */
export function promptOf(scenario: Scenario): string {
  const step = scenario.steps.find((s) => 'userTurn' in s);
  if (!step || !('userTurn' in step)) throw new Error(`${scenario.name} has no prompt`);
  return step.userTurn;
}
