import type { Scenario, ScenarioStep } from '../../src/engine/claude/scripted/scenario';
import askQuestion from './engine/ask-question';
import bashPermission from './engine/bash-permission';
import browser from './engine/browser';
import editFile from './engine/edit-file';
import plainReply from './engine/plain-reply';
import subagent from './engine/subagent';

/**
 * Scenarios made from the recordings: the same conversation with another command, path or call id,
 * or with another recording's question in the middle.
 */

function promptOf(scenario: Scenario): string {
  const step = scenario.steps.find((s) => 'userTurn' in s);
  if (!step || !('userTurn' in step)) throw new Error(`${scenario.name} has no prompt`);
  return step.userTurn;
}

/** A recording with its prompt and other strings swapped wherever they appear. */
export function derive(
  base: Scenario,
  name: string,
  prompt: string,
  swaps: [string, string][] = [],
): Scenario {
  let text = JSON.stringify(base);
  for (const [from, to] of [[promptOf(base), prompt], ...swaps] as [string, string][]) {
    text = text.split(JSON.stringify(from).slice(1, -1)).join(JSON.stringify(to).slice(1, -1));
  }
  const scenario = JSON.parse(text) as Scenario;
  return { ...scenario, name, description: `${base.description} (derived as ${name})` };
}

/** A scenario that asks the recorded question once its first call has its result. */
function withAQuestion(base: Scenario): Scenario {
  const question = askQuestion.steps.find((step) => 'question' in step) as ScenarioStep;
  const result = base.steps.findIndex((step) => 'sdk' in step && step.sdk.type === 'user');
  return { ...base, steps: base.steps.toSpliced(result + 1, 0, question) };
}

/** A finished turn with what another recording did coming after it, unasked. */
function goingOn(turn: Scenario, next: Scenario): Scenario {
  const over = turn.steps.findIndex((step) => 'sdk' in step && step.sdk.type === 'result');
  const own = next.steps.filter((step) => !('userTurn' in step));
  return { ...turn, steps: [...turn.steps.slice(0, over + 1), { goesOn: true }, ...own] };
}

const ECHO = 'echo "one Malört, neat" > tab.txt && cat tab.txt';

export const derived = {
  /** A command far longer than a tooltip has room for. */
  longCommand: derive(bashPermission, 'long-command', 'Write the bar a long menu.', [
    [ECHO, `printf '%s' '${'one Malört, neat; '.repeat(80)}' > tab.txt`],
  ]),
  /** The edit recording, on a file outside the project. */
  editOutside: derive(editFile, 'edit-outside', 'Edit a file across the street.', [
    ['/tmp/openlort-fixture/tab.txt', '/etc/malorpencode-outside-the-bar.txt'],
  ]),
  /** The browser recording, holding after its first call for someone to step in. */
  browserWithAQuestion: withAQuestion(
    derive(browser, 'browser-with-a-question', 'Turn the TV on, then ask me something.'),
  ),
  /** A turn that ends, after which Claude goes on by himself and asks the recorded question. */
  goesOn: goingOn(
    derive(plainReply, 'goes-on', 'Start the build, then tell me when it is done.'),
    askQuestion,
  ),
  /** The subagent recording with call ids the Hammered dice don't drop. */
  steadySubagent: derive(
    subagent,
    'steady-subagent',
    'Steady hands: read menu.txt with a subagent.',
    [
      ['toolu_01PU8eJws4RDkcG4wBDxwN3D', 'toolu_01PU8eJws4RDkcG4wBDxwN3D_steady'],
      ['toolu_013LBkd7jCpvXnesB5NBmLyL', 'toolu_013LBkd7jCpvXnesB5NBmLyL_steady'],
      ['toolu_01ShfJZbACQuBuy8hfDNu4PG', 'toolu_01ShfJZbACQuBuy8hfDNu4PG_steady'],
    ],
  ),
} satisfies Record<string, Scenario>;
