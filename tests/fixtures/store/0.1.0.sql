-- A database as version 0.1.0 wrote it, before the app was renamed: sqlite3's .dump of one the
-- store made. It stands for the data already on disk, so it never changes with the schema.
PRAGMA foreign_keys=OFF;
BEGIN TRANSACTION;
CREATE TABLE projects (
     id TEXT PRIMARY KEY,
     path TEXT NOT NULL UNIQUE,
     name TEXT NOT NULL,
     opened_at INTEGER NOT NULL
   , removed INTEGER NOT NULL DEFAULT 0, designated_driver INTEGER, roast_name TEXT, roast_named_at INTEGER, pranks_held INTEGER);
INSERT INTO projects VALUES('34cf0a1e-e72e-4d83-b580-50bcfaa6bbb4','/Users/someone/Development/GoodTimes','GoodTimes',1770000001000,0,1,'BadTimes',1770000002000,1);
CREATE TABLE sessions (
     id TEXT PRIMARY KEY,
     project_id TEXT NOT NULL REFERENCES projects(id),
     title TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL,
     permission_mode TEXT NOT NULL
   , parent_id TEXT REFERENCES sessions(id), auto_title INTEGER NOT NULL DEFAULT 1, archived INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, read_only INTEGER NOT NULL DEFAULT 0, expired INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL DEFAULT 0, model TEXT, effort TEXT, cost_total_usd REAL NOT NULL DEFAULT 0, title_suffix TEXT);
INSERT INTO sessions VALUES('a1','34cf0a1e-e72e-4d83-b580-50bcfaa6bbb4','fix the double submit',1770000003000,1770000004000,'acceptEdits',NULL,0,0,0,0,0,0,'sonnet','high',0.05000000000000000277,NULL);
INSERT INTO sessions VALUES('a2','34cf0a1e-e72e-4d83-b580-50bcfaa6bbb4','Last call',1770000005000,1770000005000,'default',NULL,0,1,0,0,0,0,NULL,NULL,0.0,NULL);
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
   );
INSERT INTO turn_usage VALUES('a1','t1',3,40,1000,200,0.02000000000000000041,0.05000000000000000277);
CREATE TABLE bar_tabs (
     session_id TEXT PRIMARY KEY REFERENCES sessions(id),
     tab TEXT NOT NULL,
     updated_at INTEGER NOT NULL
   );
INSERT INTO bar_tabs VALUES('a1','{"level":41,"drinks":3}',1770000006000);
CREATE TABLE bar_events (
     id TEXT PRIMARY KEY,
     session_id TEXT NOT NULL REFERENCES sessions(id),
     turn_id TEXT,
     at INTEGER NOT NULL,
     type TEXT NOT NULL,
     label TEXT NOT NULL,
     detail TEXT,
     tab_before TEXT
   , state TEXT);
INSERT INTO bar_events VALUES('e1','a1','t1',1770000007000,'shot','Shot 3',NULL,'{"level":20,"drinks":2}',NULL);
CREATE TABLE deck_seen (
     deck TEXT NOT NULL,
     line_id TEXT NOT NULL,
     seen INTEGER NOT NULL DEFAULT 0,
     never_again INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (deck, line_id)
   );
INSERT INTO deck_seen VALUES('jokes','j1',1,0);
INSERT INTO deck_seen VALUES('jokes','j2',0,1);
CREATE TABLE prank_log (
     at INTEGER NOT NULL,
     channel TEXT NOT NULL,
     kind TEXT NOT NULL,
     line_id TEXT
   );
INSERT INTO prank_log VALUES(1770000009000,'popup','gag','g1');
CREATE TABLE badges (
     id TEXT PRIMARY KEY,
     earned_at INTEGER NOT NULL
   );
INSERT INTO badges VALUES('first-pour',1770000008000);
CREATE TABLE counters (
     name TEXT NOT NULL,
     day TEXT NOT NULL,
     value INTEGER NOT NULL,
     PRIMARY KEY (name, day)
   );
INSERT INTO counters VALUES('denies','2026-12-20',1);
CREATE INDEX sessions_by_project ON sessions(project_id, updated_at);
CREATE INDEX bar_events_by_session ON bar_events(session_id, at);
CREATE INDEX prank_log_by_time ON prank_log(at);
COMMIT;
PRAGMA user_version = 4;
