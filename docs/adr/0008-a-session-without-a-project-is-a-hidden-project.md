# A session without a project is a hidden project

Claude Code runs in a folder and keeps its transcripts by folder, so a session always has one. A
session started without a project gets a folder of its own, dated, in `~/MalOrpenCode/Napkins`, and
a row in `projects` like any other, marked by a new column: `projects.kind` is `folder` for a
project the user opened or made, `loose` for the folder behind a session without one. Everything
that takes a project (runs, forks, the Files tab, terminals, the bar) works on a loose one with no
case of its own.

A loose project differs in five ways, and nothing else asks for its kind:

- the window lists its sessions under "No project" and never shows the project itself, in the
  sidebar or among the recent folders;
- the Bartender gives it no joke name;
- it is checked against Claude Code's records when one of its sessions is opened, not at launch,
  since there may be hundreds;
- a missing folder is made again before Claude Code runs in it, because the app made it in the
  first place;
- its folder goes with its last session, and only when there is nothing at all in it.

"Make this a project" changes the kind and the name, and starts a git repository if there is none.
The folder stays where it is: Claude Code finds a session's transcript by the folder's path, so
moving it would lose the conversation.

## Considered options

- **Sessions with no project row.** `sessions.project_id` would become nullable, and every reader
  of a session's folder, in the engine, the ports and the window, would need a second way to find
  it.
- **One shared folder for all of them.** Nothing to clean up, but each session would see and change
  the files of the others, and one couldn't become a project without the rest.
- **The system's temporary folder.** macOS empties it, and what Claude made there is the user's.

## Consequences

- MalÖrpenCode now makes folders in the user's home folder, and removes one: `rmdir` on a loose
  project's folder, which fails if anything is in it. It still deletes no file.
- A loose project's row stays after its folder is gone, so its path is never given to another
  session, whose list would then hold the old one's transcripts.
- An older copy of the app reads a loose project as an ordinary one.
