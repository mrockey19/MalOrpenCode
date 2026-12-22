import type { TranscriptEvent } from '../../../shared/transcript';
import { buildItems, type Item } from './items';
import { describeTool } from './tool-display';

/**
 * A conversation written out as a file: Markdown, or a standalone HTML page that runs no
 * script and loads nothing. Prompts, replies, tool calls with their output, and how turns
 * ended; thinking and the cards' buttons stay out.
 */

type Block =
  | { kind: 'speaker'; who: 'you' | 'claude' }
  | { kind: 'text'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'tool'; name: string; target: string; output: string | null; depth: number }
  | { kind: 'tasks'; items: { content: string; done: boolean }[] };

function blocksOf(events: TranscriptEvent[]): Block[] {
  const blocks: Block[] = [];
  let speaker: 'you' | 'claude' | null = null;
  const say = (who: 'you' | 'claude') => {
    if (speaker !== who) blocks.push({ kind: 'speaker', who });
    speaker = who;
  };
  const walk = (items: Item[], depth: number) => {
    for (const item of items) {
      switch (item.type) {
        case 'user':
          say('you');
          blocks.push({ kind: 'text', text: item.text });
          if (item.images !== undefined) {
            blocks.push({ kind: 'note', text: `${String(item.images.length)} image(s) attached` });
          }
          break;
        case 'text':
          say('claude');
          blocks.push({ kind: 'text', text: item.text });
          break;
        case 'tool': {
          say('claude');
          const display = describeTool(item.name, item.input);
          blocks.push({
            kind: 'tool',
            name: display.name,
            target: display.target,
            output: item.result?.content ?? null,
            depth,
          });
          walk(item.children, depth + 1);
          break;
        }
        case 'tasks':
          blocks.push({
            kind: 'tasks',
            items: item.items.map((t) => ({ content: t.content, done: t.status === 'completed' })),
          });
          break;
        case 'turn-end':
          blocks.push({
            kind: 'note',
            text:
              item.outcome === 'interrupted'
                ? 'Stopped'
                : `Failed${item.message ? `: ${item.message}` : ''}`,
          });
          break;
        case 'error':
          blocks.push({ kind: 'note', text: `Error: ${item.message}` });
          break;
        default:
          break;
      }
    }
  };
  walk(buildItems(events), 0);
  return blocks;
}

export function exportMarkdown(title: string, events: TranscriptEvent[]): string {
  const out = [`# ${title}`, ''];
  for (const block of blocksOf(events)) {
    switch (block.kind) {
      case 'speaker':
        out.push(block.who === 'you' ? '## You' : '## Claude', '');
        break;
      case 'text':
        out.push(block.text, '');
        break;
      case 'note':
        out.push(`_${block.text}_`, '');
        break;
      case 'tool': {
        const indent = '  '.repeat(block.depth);
        const target = block.target ? ` ${codeSpan(block.target.split('\n')[0] ?? '')}` : '';
        out.push(`${indent}**${block.name}**${target}`, '');
        if (block.output) out.push(fence(block.output), '');
        break;
      }
      case 'tasks':
        out.push(...block.items.map((t) => `- [${t.done ? 'x' : ' '}] ${t.content}`), '');
        break;
    }
  }
  return `${out.join('\n').trimEnd()}\n`;
}

export function exportHtml(title: string, events: TranscriptEvent[]): string {
  const body: string[] = [`<h1>${escape(title)}</h1>`];
  for (const block of blocksOf(events)) {
    switch (block.kind) {
      case 'speaker':
        body.push(`<h2>${block.who === 'you' ? 'You' : 'Claude'}</h2>`);
        break;
      case 'text':
        body.push(`<div class="text">${escape(block.text)}</div>`);
        break;
      case 'note':
        body.push(`<p class="note">${escape(block.text)}</p>`);
        break;
      case 'tool':
        body.push(
          `<div class="tool" style="margin-left:${String(block.depth * 20)}px"><strong>${escape(block.name)}</strong> <code>${escape(block.target)}</code>${block.output ? `<pre>${escape(block.output)}</pre>` : ''}</div>`,
        );
        break;
      case 'tasks':
        body.push(
          `<ul>${block.items.map((t) => `<li>${t.done ? '☑' : '☐'} ${escape(t.content)}</li>`).join('')}</ul>`,
        );
        break;
    }
  }
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    `<title>${escape(title)}</title>`,
    '<style>body{font:15px/1.5 -apple-system,sans-serif;max-width:860px;margin:40px auto;padding:0 20px;color:#17130f}.text{white-space:pre-wrap}.note{color:#6b5d4a;font-style:italic}.tool{margin:8px 0;padding:8px 10px;border:1px solid #ddd;border-radius:6px}pre{white-space:pre-wrap;background:#f6eee1;padding:8px;border-radius:4px;overflow-x:auto}</style>',
    '</head>',
    '<body>',
    ...body,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function escape(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** A code span that holds any text, backticks included. */
function codeSpan(text: string): string {
  const longest = Math.max(0, ...[...text.matchAll(/`+/g)].map((m) => m[0].length));
  const ticks = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${ticks}${pad}${text}${pad}${ticks}`;
}

/** A fenced block that holds any text, fences included. */
function fence(text: string): string {
  const longest = Math.max(2, ...[...text.matchAll(/`{3,}/g)].map((m) => m[0].length));
  const ticks = '`'.repeat(longest + 1);
  return `${ticks}\n${text}\n${ticks}`;
}
