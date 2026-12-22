import type { Item } from '../conversation/items';
import { browserNote, describeTool, toolState } from '../conversation/tool-display';
import { toolEditHunks } from '../panes/diff';
import { DiffView } from './DiffView';
import { BarStateContext, ItemView } from './ItemView';
import type { SessionInfo } from '../../../shared/workspace';
import styles from './conversation.module.css';

type ToolItem = Extract<Item, { type: 'tool' }>;

const QUIET_RESULTS = new Set(['Read', 'TodoWrite']);
const EDIT_TOOLS = new Set(['Edit', 'MultiEdit']);

const textOf = (value: unknown) => (typeof value === 'string' ? value : '');

export function ToolCard({
  item,
  session,
  working,
}: {
  item: ToolItem;
  session: SessionInfo;
  working: boolean;
}) {
  const display = describeTool(item.name, item.input);
  const state = toolState(item.result, working) || (item.subagent ? 'done' : '');
  const output = item.result?.content ?? '';
  const lines = output.split('\n').length;
  const note = display.name === 'Browser' ? browserNote(output) : '';
  const pictures = item.result?.images ?? [];

  return (
    <div
      className={styles.tool}
      data-testid="tool-card"
      data-tool={item.name}
      data-state={item.result === null ? 'running' : item.result.isError ? 'error' : 'done'}
    >
      <div className={styles.toolHead}>
        <span className={styles.toolName}>{display.name}</span>
        <span className={styles.toolTarget} data-tip={display.target}>
          {display.target}
        </span>
        {note && (
          <span className={styles.toolNote} data-testid="tool-note">
            {note}
          </span>
        )}
        {state && (
          <span className={`${styles.toolState} ${item.result?.isError ? styles.toolError : ''}`}>
            {state}
          </span>
        )}
      </div>
      {pictures.length > 0 && (
        <div className={styles.thumbnails}>
          {pictures.map((picture, i) => (
            <img
              key={i}
              className={styles.thumbnail}
              src={`data:${picture.mediaType};base64,${picture.data}`}
              alt={`Picture ${String(i + 1)} from ${display.name}`}
            />
          ))}
        </div>
      )}
      {EDIT_TOOLS.has(item.name) && (
        <div className={styles.editDiff}>
          <DiffView
            hunks={toolEditHunks(item.input)}
            path={textOf(item.input.file_path)}
            numbered={false}
            label={`The change to ${textOf(item.input.file_path)}`}
          />
        </div>
      )}
      {item.children.length > 0 && (
        <div className={styles.children} aria-label="Subagent work">
          <BarStateContext.Provider value={null}>
            {item.children.map((child) => (
              <ItemView key={child.id} item={child} session={session} working={working} />
            ))}
          </BarStateContext.Provider>
        </div>
      )}
      {output && !item.subagent && (
        <details open={!QUIET_RESULTS.has(item.name) && lines <= 14}>
          <summary className={styles.outputSummary}>
            {lines} line{lines === 1 ? '' : 's'} of output
          </summary>
          <pre
            className={`${styles.output} ${item.result?.isError ? styles.toolError : ''}`}
            data-testid="tool-output"
          >
            {output}
          </pre>
        </details>
      )}
    </div>
  );
}
