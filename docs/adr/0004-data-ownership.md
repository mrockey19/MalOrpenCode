# Claude Code owns conversations; OpenLört owns only its own index

Claude Code owns conversations, file checkpoints, credentials and its settings, all under
`~/.claude`. OpenLört reads conversations through the SDK (`getSessionMessages`,
`listSessions`) and writes nothing there itself; it never copies a transcript into its own
store. Its own data lives in `~/Library/Application Support/OpenLort/openlort.db` (SQLite through
`node:sqlite`, numbered migrations): projects and the index of sessions it started, keyed by
Claude Code's own session id, which OpenLört picks when it creates a session.

So there is one writer per data set, and losing `openlort.db` loses only OpenLört's own data. To
rebuild its index from Claude Code's transcripts, OpenLört tags each session it starts with the
session tag `openlort` (through the SDK's `tagSession`) once Claude Code has written the
transcript. Context added by hooks is not kept in a stored transcript, so a per-turn marker in
hook context could not be read back; the session tag can.

## Consequences

- A conversation Claude Code has deleted (after `cleanupPeriodDays`, 30 days by default) is gone
  from OpenLört too; its index entry stays and the transcript reads back empty.
- Sessions without the tag were not started by OpenLört and must open read-only, so two
  programs never write one transcript.

## Forks and removed sessions

Forking a session asks Claude Code to make the copy: the SDK's `forkSession` writes a new
session holding the conversation up to the message before the chosen prompt, and OpenLört tags
it like any session it starts. OpenLört's own code still writes nothing under `~/.claude`, and
the fork is a new transcript with one writer, never a second writer on the source. Claude Code
doesn't copy file checkpoints into a fork, so a fork can't rewind files to messages it inherited.

Deleting a session from OpenLört keeps its row in the index, marked removed, so rescanning the
project doesn't bring it back. Its transcript stays in Claude Code. Losing `openlort.db` loses
that mark too: a removed session that carries the tag comes back with the rest.
