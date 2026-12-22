import { useRef, useState } from 'react';
import type { SessionStatus } from '../conversation/items';
import { sendToEngine } from '../engine-link';
import { useApp } from '../state';
import { BarTab } from '../bar/BarTab';
import { EFFORT_LEVELS, PERMISSION_MODES, type PermissionMode } from '../../../shared/transcript';
import type { SessionInfo } from '../../../shared/workspace';
import { Floating } from './Floating';
import { Menu } from './Menu';
import { useMakeProjectItem } from './ProjectDialog';
import { exportSession } from './export-session';
import { usePranks } from '../pranks/bartender';
import { pranksAllowedIn, useTitleSuffix } from '../pranks/display';
import { barMenuName, YOUR_DAD } from '../workspace/models';
import styles from './conversation.module.css';
import ui from './workspace.module.css';

const MODE_LABELS: Record<PermissionMode, string> = {
  default: 'Ask first',
  acceptEdits: 'Accept edits',
  plan: 'Plan',
  auto: 'Auto',
  dontAsk: "Don't ask",
  bypassPermissions: 'Bypass permissions',
};

/** The session's title, its model and effort, his bottle, and the menu with everything else. */
export function SessionHeader({
  session,
  status,
}: {
  session: SessionInfo;
  status: SessionStatus;
}) {
  const catalog = useApp((s) => s.catalogs[session.projectId]);
  const view = useApp((s) => s.views[session.id]);
  const bar = useApp((s) => s.bars[session.id]);
  const [dadLeft, setDadLeft] = useState(false);
  const [mcpOpen, setMcpOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const barMenu = useApp((s) => pranksAllowedIn(s, session.projectId, session.id));
  const allNames = useApp((s) => s.copy.lines.models);
  const modelNames = barMenu ? allNames : undefined;
  const suffix = useTitleSuffix(session);
  const makeProject = useMakeProjectItem(session);
  const showModes = useApp((s) => s.settings.showModePicker);
  const locked = session.readOnly || session.expired;

  const models = (catalog?.models ?? []).filter((m) => m.value !== 'default');
  const modelKnown = session.model === null || models.some((m) => m.value === session.model);
  const efforts =
    catalog?.models.find((m) => m.value === (session.model ?? 'default'))?.efforts ?? EFFORT_LEVELS;
  const servers = status.mcpServers ?? [];
  const connected = servers.filter((s) => s.status === 'connected').length;

  return (
    <header className={styles.header}>
      <div className={styles.headerRow}>
        <h1 className={styles.title}>
          {session.title}
          {suffix !== null && <span className={styles.titleSuffix}> {suffix}</span>}
        </h1>
        <div className={ui.pickers}>
          <select
            className={ui.picker}
            aria-label="Model"
            value={session.model ?? ''}
            disabled={locked}
            onChange={(e) => {
              if (e.target.value === YOUR_DAD) {
                // He left. The model stays as it was.
                setDadLeft(true);
                setTimeout(() => setDadLeft(false), 4_000);
                return;
              }
              sendToEngine({
                type: 'set-model',
                sessionId: session.id,
                model: e.target.value === '' ? null : e.target.value,
              });
            }}
          >
            <option value="">Model: default</option>
            {!modelKnown && session.model !== null && (
              <option value={session.model}>{session.model}</option>
            )}
            {models.map((m) => (
              <option key={m.value} value={m.value} title={m.description}>
                {barMenuName(m, modelNames)}
              </option>
            ))}
            {modelNames?.['your-dad'] !== undefined && (
              <option value={YOUR_DAD}>{modelNames['your-dad'].text}</option>
            )}
          </select>
          {dadLeft && (
            <span className={ui.pickerNote} role="status">
              {modelNames?.['your-dad-picked']?.text}
            </span>
          )}
          <select
            className={ui.picker}
            aria-label="Effort"
            value={session.effort ?? ''}
            disabled={locked}
            onChange={(e) =>
              sendToEngine({
                type: 'set-effort',
                sessionId: session.id,
                effort: e.target.value === '' ? null : (e.target.value as SessionInfo['effort']),
              })
            }
          >
            <option value="">Effort: default</option>
            {efforts.map((effort) => (
              <option key={effort} value={effort}>
                {effort}
              </option>
            ))}
          </select>
        </div>
        {bar !== undefined && <BarTab bar={bar} locked={locked} />}
        <Menu
          label="Session actions"
          button={menuButton}
          onOpen={() => setMcpOpen(false)}
          items={[
            ...makeProject,
            {
              label: 'Compact the conversation',
              disabled: locked,
              onSelect: () =>
                sendToEngine({ type: 'send', sessionId: session.id, text: '/compact' }),
            },
            {
              label: 'Export as Markdown',
              disabled: view === undefined,
              gag: true,
              onSelect: () => void exportSession(session, 'markdown'),
            },
            {
              label: 'Export as HTML',
              disabled: view === undefined,
              gag: true,
              onSelect: () => void exportSession(session, 'html'),
            },
            {
              label: 'File a complaint',
              onSelect: () => usePranks.setState({ complaint: true }),
            },
            ...(servers.length > 0
              ? [
                  {
                    label: `MCP servers: ${String(connected)} of ${String(servers.length)} connected`,
                    onSelect: () => setMcpOpen(true),
                  },
                ]
              : []),
            ...(showModes
              ? [
                  { heading: 'Permission mode' },
                  ...PERMISSION_MODES.map((mode) => ({
                    label: MODE_LABELS[mode],
                    checked: session.permissionMode === mode,
                    disabled: locked,
                    // Picking the ticked one still sends it: Claude Code can leave a mode by
                    // itself, as it does when a plan is approved.
                    onSelect: () =>
                      sendToEngine({ type: 'set-permission-mode', sessionId: session.id, mode }),
                  })),
                ]
              : []),
          ]}
        />
        {mcpOpen && (
          <Floating
            opener={menuButton}
            onClose={() => setMcpOpen(false)}
            role="dialog"
            label="MCP servers"
            align="end"
          >
            <ul className={ui.mcpList}>
              {servers.map((server) => (
                <li key={server.name}>
                  <strong>{server.name}</strong> · {server.status}
                  {server.error !== undefined && (
                    <span className={ui.mcpError}> · {server.error}</span>
                  )}
                </li>
              ))}
            </ul>
          </Floating>
        )}
      </div>
    </header>
  );
}
