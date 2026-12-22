import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { BarState } from '../../shared/bar';
import type { EffortLevel, PermissionMode, Usage } from '../../shared/transcript';
import type { Project, ProjectKind, SessionInfo } from '../../shared/workspace';
import { MIGRATIONS } from './migrations';

const UNTITLED = 'New session';

export interface NewSession {
  id: string;
  projectId: string;
  permissionMode: PermissionMode;
  parentId?: string;
  /** A title the session's first prompt may still replace. */
  title?: string;
  /** True when Claude Code already has a transcript for it (a fork of a conversation). */
  started?: boolean;
  model?: string | null;
  effort?: EffortLevel | null;
  costTotalUsd?: number;
}

export interface ImportedSession {
  id: string;
  projectId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  readOnly: boolean;
}

/** Something the bar did in a session, kept so the transcript can show it again. */
export interface StoredBarEvent {
  id: string;
  sessionId: string;
  /** The prompt whose turn it happened in, or the latest one before it. */
  turnId: string | null;
  type: string;
  label: string;
  detail: string | null;
  /** For a message's pour: the tab as it was before, which a fork from that message starts at. */
  tabBefore: unknown;
  /** The state a pour left him in, which the display effects of what follows go by. */
  state?: BarState | null;
}

/** A prank the Bartender showed, as the chaos dial counts them. */
export interface LoggedPrank {
  at: number;
  channel: string;
  kind: string;
}

export type SessionSettings = Partial<Pick<SessionInfo, 'permissionMode' | 'model' | 'effort'>>;

/**
 * MalÖrpenCode's own data: projects, the index of its sessions and their tree, and what each turn
 * used. Conversations stay in Claude Code's transcripts; this only points at them by session id.
 * Deleting a session removes it from the index (it stays known, so it is never imported again);
 * Claude Code's transcript is never touched.
 */
export class Store {
  private inSoberFolder: (path: string) => boolean = () => false;

  private constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => number,
  ) {}

  static open(path: string, now: () => number = Date.now): Store {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    migrate(db);
    return new Store(db, now);
  }

  close(): void {
    this.db.close();
  }

  schemaVersion(): number {
    return userVersion(this.db);
  }

  /** Opens a folder as a project, or brings a removed one back to the sidebar. */
  openProject(
    path: string,
    { name = basename(path) || path, kind = 'folder' }: { name?: string; kind?: ProjectKind } = {},
  ): Project {
    this.db
      .prepare(
        `INSERT INTO projects (id, path, name, opened_at, kind) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(path) DO UPDATE SET opened_at = excluded.opened_at, removed = 0,
           kind = excluded.kind`,
      )
      .run(randomUUID(), path, name, this.now(), kind);
    return this.toProject(this.db.prepare('SELECT * FROM projects WHERE path = ?').get(path));
  }

  /** Shows a loose project as one of the user's own, under the name they gave it. */
  makeProject(id: string, name: string): Project {
    this.db
      .prepare("UPDATE projects SET kind = 'folder', name = ?, opened_at = ? WHERE id = ?")
      .run(name, this.now(), id);
    return this.toProject(this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id));
  }

  /** Whether a project is at this path, removed ones included, in whatever case it is spelled. */
  hasProjectAt(path: string): boolean {
    return (
      this.db.prepare('SELECT 1 FROM projects WHERE path = ? COLLATE NOCASE').get(path) !==
      undefined
    );
  }

  /**
   * From now on, projects whose folder `inSoberFolder` finds read as sober, whatever their own
   * switches say. Those are turned off, so a project that leaves its sober folder leaves with
   * neither on.
   */
  keepSober(inSoberFolder: (path: string) => boolean): void {
    this.inSoberFolder = inSoberFolder;
    for (const project of this.listProjects()) {
      if (!project.inSoberFolder) continue;
      this.setProjectDesignatedDriver(project.id, false);
      this.setPranksHeld(project.id, false);
    }
  }

  /** Whether the project's new sessions start with the designated driver on. */
  setProjectDesignatedDriver(id: string, on: boolean): void {
    this.db.prepare('UPDATE projects SET designated_driver = ? WHERE id = ?').run(on ? 1 : 0, id);
  }

  /** Whether pranks and flavor lines stay out of the project. */
  setPranksHeld(id: string, held: boolean): void {
    this.db.prepare('UPDATE projects SET pranks_held = ? WHERE id = ?').run(held ? 1 : 0, id);
  }

  /** Shows the project under a roast name; its folder, remote and files are never touched. */
  setRoastName(id: string, roastName: string): void {
    this.db
      .prepare('UPDATE projects SET roast_name = ?, roast_named_at = ? WHERE id = ?')
      .run(roastName, this.now(), id);
  }

  /** Shows the project's real name again. When it was renamed is kept, so it rests a while. */
  restoreName(id: string): void {
    this.db.prepare('UPDATE projects SET roast_name = NULL WHERE id = ?').run(id);
  }

  removeProject(id: string): void {
    this.db.prepare('UPDATE projects SET removed = 1 WHERE id = ?').run(id);
  }

  /** Every project, removed ones included, most recently opened first. */
  listProjects(): Project[] {
    return this.db
      .prepare('SELECT * FROM projects ORDER BY opened_at DESC')
      .all()
      .map((row) => this.toProject(row));
  }

  getProject(id: string): Project | undefined {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
    return row === undefined ? undefined : this.toProject(row);
  }

  createSession(session: NewSession): SessionInfo {
    const now = this.now();
    this.db
      .prepare(
        `INSERT INTO sessions (id, project_id, title, created_at, updated_at, permission_mode,
           parent_id, started, model, effort, cost_total_usd)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        session.id,
        session.projectId,
        session.title ?? UNTITLED,
        now,
        now,
        session.permissionMode,
        session.parentId ?? null,
        session.started === true ? 1 : 0,
        session.model ?? null,
        session.effort ?? null,
        session.costTotalUsd ?? 0,
      );
    return this.requireSession(session.id);
  }

  /**
   * Adds a session Claude Code has that the index doesn't, unless the index has ever known it:
   * a session deleted from MalÖrpenCode stays deleted.
   */
  importSession(session: ImportedSession): void {
    this.db
      .prepare(
        `INSERT INTO sessions (id, project_id, title, created_at, updated_at, permission_mode,
           auto_title, read_only, started)
         VALUES (?, ?, ?, ?, ?, 'bypassPermissions', 0, ?, 1)
         ON CONFLICT(id) DO NOTHING`,
      )
      .run(
        session.id,
        session.projectId,
        session.title.trim().slice(0, 200) || UNTITLED,
        session.createdAt,
        session.updatedAt,
        session.readOnly ? 1 : 0,
      );
  }

  /** Notes a prompt sent in a session: the first one titles it, unless it was named. */
  recordPrompt(sessionId: string, prompt: string): SessionInfo {
    const title = prompt.split('\n')[0]?.trim().slice(0, 80) || UNTITLED;
    this.db
      .prepare(
        `UPDATE sessions SET updated_at = ?, auto_title = 0,
           title = CASE WHEN auto_title = 1 THEN ? ELSE title END
         WHERE id = ?`,
      )
      .run(this.now(), title, sessionId);
    return this.requireSession(sessionId);
  }

  /** Notes that Claude Code has a transcript for the session: a turn of it has ended. */
  markStarted(id: string): SessionInfo {
    this.db.prepare('UPDATE sessions SET started = 1 WHERE id = ?').run(id);
    return this.requireSession(id);
  }

  /** A joke shown after a made-up title; null takes it off. */
  setTitleSuffix(id: string, suffix: string | null): void {
    this.db.prepare('UPDATE sessions SET title_suffix = ? WHERE id = ?').run(suffix, id);
  }

  renameSession(id: string, title: string): void {
    this.db
      .prepare('UPDATE sessions SET title = ?, auto_title = 0 WHERE id = ?')
      .run(title.trim().slice(0, 200) || UNTITLED, id);
  }

  setArchived(id: string, archived: boolean): void {
    this.db.prepare('UPDATE sessions SET archived = ? WHERE id = ?').run(archived ? 1 : 0, id);
  }

  setExpired(id: string, expired: boolean): void {
    this.db.prepare('UPDATE sessions SET expired = ? WHERE id = ?').run(expired ? 1 : 0, id);
  }

  /** Takes a session out of MalÖrpenCode's index. Claude Code's transcript stays where it is. */
  removeSession(id: string): void {
    this.db.prepare('UPDATE sessions SET deleted = 1 WHERE id = ?').run(id);
    this.db.prepare('UPDATE sessions SET parent_id = NULL WHERE parent_id = ?').run(id);
  }

  /** Whether the index has ever had this session, deleted ones included. */
  knowsSession(id: string): boolean {
    return this.db.prepare('SELECT 1 FROM sessions WHERE id = ?').get(id) !== undefined;
  }

  updateSession(id: string, settings: SessionSettings): SessionInfo {
    const columns: [string, SQLInputValue][] = [];
    if (settings.permissionMode !== undefined)
      columns.push(['permission_mode', settings.permissionMode]);
    if (settings.model !== undefined) columns.push(['model', settings.model]);
    if (settings.effort !== undefined) columns.push(['effort', settings.effort]);
    if (columns.length > 0) {
      this.db
        .prepare(`UPDATE sessions SET ${columns.map(([c]) => `${c} = ?`).join(', ')} WHERE id = ?`)
        .run(...columns.map(([, v]) => v), id);
    }
    return this.requireSession(id);
  }

  recordTurnUsage(sessionId: string, turnId: string, usage: Usage): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO turn_usage (session_id, turn_id, input_tokens, output_tokens,
           cache_read_tokens, cache_write_tokens, cost_usd, total_cost_usd)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        sessionId,
        turnId,
        usage.inputTokens,
        usage.outputTokens,
        usage.cacheReadTokens,
        usage.cacheWriteTokens,
        usage.costUsd,
        usage.totalCostUsd,
      );
    if (reportsNoTotal(usage)) return;
    this.db
      .prepare('UPDATE sessions SET cost_total_usd = ? WHERE id = ?')
      .run(usage.totalCostUsd, sessionId);
  }

  /** What each turn of a session used, by the id of the prompt that started the turn. */
  turnUsage(sessionId: string): Map<string, Usage> {
    const rows = this.db.prepare('SELECT * FROM turn_usage WHERE session_id = ?').all(sessionId);
    return new Map(
      rows.map((row) => [
        String(row.turn_id),
        {
          inputTokens: Number(row.input_tokens),
          outputTokens: Number(row.output_tokens),
          cacheReadTokens: Number(row.cache_read_tokens),
          cacheWriteTokens: Number(row.cache_write_tokens),
          costUsd: Number(row.cost_usd),
          totalCostUsd: Number(row.total_cost_usd),
        },
      ]),
    );
  }

  /** Keeps how long a finished turn took, beside what it used. */
  recordTurnTime(sessionId: string, turnId: string, durationMs: number): void {
    this.db
      .prepare('UPDATE turn_usage SET duration_ms = ? WHERE session_id = ? AND turn_id = ?')
      .run(Math.round(durationMs), sessionId, turnId);
  }

  /** How long each finished turn took, by its prompt's id. Stopped and older turns have none. */
  turnTimes(sessionId: string): Map<string, number> {
    const rows = this.db
      .prepare(
        'SELECT turn_id, duration_ms FROM turn_usage WHERE session_id = ? AND duration_ms IS NOT NULL',
      )
      .all(sessionId);
    return new Map(rows.map((row) => [String(row.turn_id), Number(row.duration_ms)]));
  }

  /** A session's bar tab as it was last saved, or undefined before its first. */
  barTab(sessionId: string): unknown {
    const row = this.db.prepare('SELECT tab FROM bar_tabs WHERE session_id = ?').get(sessionId);
    return row === undefined ? undefined : JSON.parse(String(row.tab));
  }

  saveBarTab(sessionId: string, tab: unknown): void {
    this.db
      .prepare(
        `INSERT INTO bar_tabs (session_id, tab, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET tab = excluded.tab, updated_at = excluded.updated_at`,
      )
      .run(sessionId, JSON.stringify(tab), this.now());
  }

  /** Every saved tab of a session still in the index. */
  listBarTabs(): { sessionId: string; tab: unknown }[] {
    return this.db
      .prepare(
        `SELECT b.session_id, b.tab FROM bar_tabs b JOIN sessions s ON s.id = b.session_id
         WHERE s.deleted = 0 ORDER BY b.session_id`,
      )
      .all()
      .map((row) => ({
        sessionId: String(row.session_id),
        tab: JSON.parse(String(row.tab)) as unknown,
      }));
  }

  recordBarEvent(event: StoredBarEvent): void {
    this.db
      .prepare(
        `INSERT INTO bar_events
           (id, session_id, turn_id, at, type, label, detail, tab_before, state)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        event.id,
        event.sessionId,
        event.turnId,
        this.now(),
        event.type,
        event.label,
        event.detail,
        event.tabBefore === null || event.tabBefore === undefined
          ? null
          : JSON.stringify(event.tabBefore),
        event.state ?? null,
      );
  }

  barEvents(sessionId: string): StoredBarEvent[] {
    return this.db
      .prepare('SELECT * FROM bar_events WHERE session_id = ? ORDER BY at, rowid')
      .all(sessionId)
      .map((row) => ({
        id: String(row.id),
        sessionId: String(row.session_id),
        turnId: textOrNull(row.turn_id),
        type: String(row.type),
        label: String(row.label),
        detail: textOrNull(row.detail),
        tabBefore:
          typeof row.tab_before === 'string' ? (JSON.parse(row.tab_before) as unknown) : null,
        state: textOrNull(row.state) as BarState | null,
      }));
  }

  /** The tab as it was before a message's pour, or undefined when none was kept. */
  tabBeforeMessage(sessionId: string, turnId: string): unknown {
    const row = this.db
      .prepare(
        `SELECT tab_before FROM bar_events WHERE session_id = ? AND turn_id = ?
           AND tab_before IS NOT NULL ORDER BY at, rowid LIMIT 1`,
      )
      .get(sessionId, turnId);
    return row === undefined ? undefined : JSON.parse(String(row.tab_before));
  }

  /** The lines of a deck seen since it was last shuffled, and those never to show again. */
  deckState(deck: string): { seen: Set<string>; neverAgain: Set<string> } {
    const rows = this.db.prepare('SELECT * FROM deck_seen WHERE deck = ?').all(deck);
    return {
      seen: new Set(rows.filter((r) => r.seen === 1).map((r) => String(r.line_id))),
      neverAgain: new Set(rows.filter((r) => r.never_again === 1).map((r) => String(r.line_id))),
    };
  }

  markSeen(deck: string, lineId: string): void {
    this.db
      .prepare(
        `INSERT INTO deck_seen (deck, line_id, seen) VALUES (?, ?, 1)
         ON CONFLICT(deck, line_id) DO UPDATE SET seen = 1`,
      )
      .run(deck, lineId);
  }

  markNeverAgain(deck: string, lineId: string): void {
    this.db
      .prepare(
        `INSERT INTO deck_seen (deck, line_id, never_again) VALUES (?, ?, 1)
         ON CONFLICT(deck, line_id) DO UPDATE SET never_again = 1`,
      )
      .run(deck, lineId);
  }

  /** Forgets what was seen of a deck, so every line can come up again. */
  reshuffle(deck: string): void {
    this.db.prepare('UPDATE deck_seen SET seen = 0 WHERE deck = ?').run(deck);
  }

  /** Adds one to a counter, for a day (YYYY-MM-DD) or for all time (''), and gives its value. */
  bump(name: string, day: string): number {
    const row = this.db
      .prepare(
        `INSERT INTO counters (name, day, value) VALUES (?, ?, 1)
         ON CONFLICT(name, day) DO UPDATE SET value = value + 1 RETURNING value`,
      )
      .get(name, day);
    return Number(row?.value ?? 0);
  }

  counter(name: string, day: string): number {
    const row = this.db
      .prepare('SELECT value FROM counters WHERE name = ? AND day = ?')
      .get(name, day);
    return Number(row?.value ?? 0);
  }

  /** Records a merit badge; false when it was already earned. */
  earnBadge(id: string): boolean {
    const result = this.db
      .prepare('INSERT INTO badges (id, earned_at) VALUES (?, ?) ON CONFLICT(id) DO NOTHING')
      .run(id, this.now());
    return result.changes > 0;
  }

  badges(): { id: string; earnedAt: number }[] {
    return this.db
      .prepare('SELECT * FROM badges ORDER BY earned_at, id')
      .all()
      .map((row) => ({ id: String(row.id), earnedAt: Number(row.earned_at) }));
  }

  logPrank(channel: string, kind: string, lineId: string | null): void {
    this.db
      .prepare('INSERT INTO prank_log (at, channel, kind, line_id) VALUES (?, ?, ?, ?)')
      .run(this.now(), channel, kind, lineId);
  }

  /** The pranks shown since `since`, oldest first. */
  prankLog(since: number): LoggedPrank[] {
    return this.db
      .prepare('SELECT at, channel, kind FROM prank_log WHERE at >= ? ORDER BY at, rowid')
      .all(since)
      .map((row) => ({ at: Number(row.at), channel: String(row.channel), kind: String(row.kind) }));
  }

  /** A session in the index; deleted ones are not. */
  getSession(id: string): SessionInfo | undefined {
    const row = this.db.prepare('SELECT * FROM sessions WHERE id = ? AND deleted = 0').get(id);
    return row === undefined ? undefined : toSession(row);
  }

  listSessions(projectId: string): SessionInfo[] {
    return this.db
      .prepare(
        'SELECT * FROM sessions WHERE project_id = ? AND deleted = 0 ORDER BY updated_at DESC',
      )
      .all(projectId)
      .map(toSession);
  }

  listAllSessions(): SessionInfo[] {
    return this.db
      .prepare('SELECT * FROM sessions WHERE deleted = 0 ORDER BY updated_at DESC')
      .all()
      .map(toSession);
  }

  private toProject(row: Row): Project {
    if (!row) throw new Error('Missing project row');
    const path = String(row.path);
    const inSoberFolder = this.inSoberFolder(path);
    return {
      id: String(row.id),
      kind: String(row.kind) as ProjectKind,
      path,
      name: String(row.name),
      openedAt: Number(row.opened_at),
      removed: row.removed === 1,
      inSoberFolder,
      designatedDriver: inSoberFolder || row.designated_driver === 1,
      roastName: textOrNull(row.roast_name),
      roastNamedAt: typeof row.roast_named_at === 'number' ? row.roast_named_at : null,
      pranksHeld: inSoberFolder || row.pranks_held === 1,
    };
  }

  private requireSession(id: string): SessionInfo {
    const session = this.getSession(id);
    if (!session) throw new Error(`No session ${id}`);
    return session;
  }
}

function migrate(db: DatabaseSync): void {
  const current = userVersion(db);
  MIGRATIONS.slice(current).forEach((sql, i) => {
    db.exec('BEGIN');
    try {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${String(current + i + 1)}`);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  });
}

function userVersion(db: DatabaseSync): number {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;
  return row?.user_version ?? 0;
}

type Row = Record<string, unknown> | undefined;

function toSession(row: Row): SessionInfo {
  if (!row) throw new Error('Missing session row');
  return {
    id: String(row.id),
    projectId: String(row.project_id),
    title: String(row.title),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
    permissionMode: String(row.permission_mode) as PermissionMode,
    model: textOrNull(row.model),
    effort: textOrNull(row.effort) as EffortLevel | null,
    parentId: textOrNull(row.parent_id),
    archived: row.archived === 1,
    readOnly: row.read_only === 1,
    expired: row.expired === 1,
    started: row.started === 1,
    costTotalUsd: Number(row.cost_total_usd),
    titleSuffix: textOrNull(row.title_suffix),
  };
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

/**
 * A run that failed to start reports a zeroed result: no tokens and a total of zero, which is no
 * running total at all. Every turn that reached the model used some tokens.
 */
export function reportsNoTotal(usage: Usage): boolean {
  return (
    usage.totalCostUsd === 0 &&
    usage.inputTokens === 0 &&
    usage.outputTokens === 0 &&
    usage.cacheReadTokens === 0 &&
    usage.cacheWriteTokens === 0
  );
}
