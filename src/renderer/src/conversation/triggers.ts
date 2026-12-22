/**
 * What the composer completes as you type: an @-mention of a project file anywhere in the
 * message, or a slash command at its very start.
 */
export interface Trigger {
  kind: 'mention' | 'command';
  /** What has been typed after the @ or /. */
  query: string;
  /** Where the @ or / is. */
  start: number;
}

export function findTrigger(text: string, caret: number): Trigger | null {
  for (let at = caret - 1; at >= 0; at -= 1) {
    const char = text[at] ?? '';
    if (/\s/.test(char)) return null;
    const query = text.slice(at + 1, caret);
    if (char === '@') {
      const before = at === 0 ? '' : (text[at - 1] ?? '');
      return before === '' || /\s/.test(before) ? { kind: 'mention', query, start: at } : null;
    }
    if (char === '/' && at === 0) return { kind: 'command', query, start: 0 };
  }
  return null;
}

/** The message with the chosen file or command in place of what was typed, and the caret after it. */
export function completeTrigger(
  text: string,
  trigger: Trigger,
  value: string,
): { text: string; caret: number } {
  const before = text.slice(0, trigger.start);
  const after = text.slice(trigger.start + 1 + trigger.query.length);
  const inserted = `${trigger.kind === 'mention' ? '@' : '/'}${value}`;
  const spaced = /^\s/.test(after) ? after : ` ${after}`;
  return { text: `${before}${inserted}${spaced}`, caret: before.length + inserted.length + 1 };
}

/** The message with a file mentioned at its end, and a space after it for what comes next. */
export function appendMention(text: string, path: string): string {
  const spacer = text === '' || /\s$/.test(text) ? '' : ' ';
  return `${text}${spacer}@${path} `;
}
