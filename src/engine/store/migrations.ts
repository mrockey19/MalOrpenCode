/**
 * The store's schema, one migration per entry, applied in order. PRAGMA user_version records how
 * many have run. Append new migrations; never edit one that has shipped.
 */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE projects (
     id TEXT PRIMARY KEY,
     path TEXT NOT NULL UNIQUE,
     name TEXT NOT NULL,
     opened_at INTEGER NOT NULL
   );
   CREATE TABLE sessions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES projects(id),
     title TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     permission_mode TEXT NOT NULL
   );
   CREATE INDEX sessions_by_project ON sessions(project_id, updated_at);`,
  `ALTER TABLE projects ADD COLUMN removed INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE sessions ADD COLUMN parent_id TEXT REFERENCES sessions(id);
   ALTER TABLE sessions ADD COLUMN auto_title INTEGER NOT NULL DEFAULT 1;
   ALTER TABLE sessions ADD COLUMN archived INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE sessions ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE sessions ADD COLUMN read_only INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE sessions ADD COLUMN expired INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE sessions ADD COLUMN started INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE sessions ADD COLUMN model TEXT;
   ALTER TABLE sessions ADD COLUMN effort TEXT;
   ALTER TABLE sessions ADD COLUMN cost_total_usd REAL NOT NULL DEFAULT 0;
   UPDATE sessions SET started = 1, auto_title = 0 WHERE title <> 'New session';
   CREATE TABLE turn_usage (
     session_id TEXT NOT NULL REFERENCES sessions(id),
     turn_id TEXT NOT NULL,
     input_tokens INTEGER NOT NULL,
     output_tokens INTEGER NOT NULL,
     cache_read_tokens INTEGER NOT NULL,
     cache_write_tokens INTEGER NOT NULL,
     cost_usd REAL NOT NULL,
     total_cost_usd REAL NOT NULL,
     PRIMARY KEY (session_id, turn_id)
   );`,
  `ALTER TABLE projects ADD COLUMN designated_driver INTEGER;
   CREATE TABLE bar_tabs (
     session_id TEXT PRIMARY KEY REFERENCES sessions(id),
     tab TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   );
   CREATE TABLE bar_events (
     id TEXT PRIMARY KEY,
     session_id TEXT NOT NULL REFERENCES sessions(id),
     turn_id TEXT,
     at INTEGER NOT NULL,
     type TEXT NOT NULL,
     label TEXT NOT NULL,
     detail TEXT,
     tab_before TEXT
   );
   CREATE INDEX bar_events_by_session ON bar_events(session_id, at);
   CREATE TABLE deck_seen (
     deck TEXT NOT NULL,
     line_id TEXT NOT NULL,
     seen INTEGER NOT NULL DEFAULT 0,
     never_again INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (deck, line_id)
   );`,
  `ALTER TABLE projects ADD COLUMN roast_name TEXT;
   ALTER TABLE projects ADD COLUMN roast_named_at INTEGER;
   ALTER TABLE projects ADD COLUMN pranks_held INTEGER;
   ALTER TABLE sessions ADD COLUMN title_suffix TEXT;
   ALTER TABLE bar_events ADD COLUMN state TEXT;
   CREATE TABLE prank_log (
     at INTEGER NOT NULL,
     channel TEXT NOT NULL,
     kind TEXT NOT NULL,
     line_id TEXT
   );
   CREATE INDEX prank_log_by_time ON prank_log(at);
   CREATE TABLE badges (
     id TEXT PRIMARY KEY,
     earned_at INTEGER NOT NULL
   );
   CREATE TABLE counters (
     name TEXT NOT NULL,
     day TEXT NOT NULL,
     value INTEGER NOT NULL,
     PRIMARY KEY (name, day)
   );`,
  `ALTER TABLE turn_usage ADD COLUMN duration_ms INTEGER;`,
  `ALTER TABLE projects ADD COLUMN kind TEXT NOT NULL DEFAULT 'folder';`,
];
