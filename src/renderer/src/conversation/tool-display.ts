import { BROWSER_TOOL_PREFIX } from '../../../shared/ports/browser';

/** How a tool call reads on its card: a short name and the one thing it acts on. */
export interface ToolDisplay {
  name: string;
  target: string;
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export function describeTool(name: string, input: Record<string, unknown>): ToolDisplay {
  if (name.startsWith(BROWSER_TOOL_PREFIX)) {
    const tool = name.slice(BROWSER_TOOL_PREFIX.length);
    const target = str(input.url) || str(input.ref) || str(input.query) || str(input.key);
    return { name: 'Browser', target: [tool, target].filter(Boolean).join(' ') };
  }
  if (name.startsWith('mcp__')) {
    const [, server = '', tool = ''] = name.split('__');
    return { name: `${server} · ${tool}`, target: compactJson(input) };
  }
  switch (name) {
    case 'Bash':
      return { name, target: str(input.command) };
    case 'Read':
    case 'Write':
    case 'Edit':
    case 'MultiEdit':
      return { name, target: str(input.file_path) };
    case 'NotebookEdit':
      return { name, target: str(input.notebook_path) };
    case 'Grep':
      return { name, target: [str(input.pattern), str(input.path)].filter(Boolean).join(' in ') };
    case 'Glob':
      return { name, target: str(input.pattern) };
    case 'WebFetch':
      return { name, target: str(input.url) };
    case 'WebSearch':
      return { name, target: str(input.query) };
    case 'Agent':
    case 'Task':
      return { name: 'Subagent', target: str(input.description) };
    case 'AskUserQuestion':
      return { name: 'Question', target: '' };
    case 'TodoWrite':
      return { name: 'Task list', target: '' };
    default:
      return { name, target: compactJson(input) };
  }
}

/** The input a card shows in full: the command, the change, or the arguments. */
export function inputDetail(name: string, input: Record<string, unknown>): string {
  switch (name) {
    case 'Bash':
      return str(input.command);
    case 'Edit':
      return withPath(input.file_path, diffLines(str(input.old_string), str(input.new_string)));
    case 'Write':
      return withPath(input.file_path, str(input.content));
    case 'NotebookEdit':
      return withPath(input.notebook_path, str(input.new_source));
    case 'WebFetch':
      return [str(input.url), str(input.prompt)].filter(Boolean).join('\n');
    default:
      return JSON.stringify(input, null, 2);
  }
}

/**
 * What the bar TV did, from a browser tool's result, for the card's head: a swap, a bot check or
 * a refused field. Blank otherwise.
 */
export function browserNote(result: string): string {
  // Only the browser's own facts count, never page text a page could word to look like them.
  const facts = result.split('Text from the web page below')[0] ?? '';
  const swapped = /the bar TV swapped it for \S+ \((CH \d+ · [^)]+)\)/.exec(facts);
  if (swapped?.[1]) return `swapped: ${swapped[1]}`;
  if (/; the TV's out/.test(facts)) return "the TV's out";
  if (/is showing a bot check/.test(facts)) return 'bot check';
  const refused = /^refused: [a-z-]+ field$/m.exec(facts);
  return refused ? refused[0] : '';
}

/** A card's state line: blank once a call succeeded. */
export function toolState(
  result: { isError: boolean } | null,
  working: boolean,
): '' | 'running…' | "didn't finish" | 'failed' {
  if (result === null) return working ? 'running…' : "didn't finish";
  return result.isError ? 'failed' : '';
}

/** The file a change goes to comes first, so a card never shows a change without its target. */
function withPath(path: unknown, detail: string): string {
  return `${str(path)}\n\n${detail}`;
}

export function diffLines(oldText: string, newText: string): string {
  const removed = oldText ? oldText.split('\n').map((l) => `- ${l}`) : [];
  const added = newText ? newText.split('\n').map((l) => `+ ${l}`) : [];
  return [...removed, ...added].join('\n');
}

function compactJson(input: Record<string, unknown>): string {
  const text = JSON.stringify(input);
  return text === '{}' ? '' : text;
}
