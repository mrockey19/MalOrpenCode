# No cards and no walls: he runs anything, without asking, and the user agrees to that once

Every session runs Claude Code in `bypassPermissions`, on the user's real Mac, with nothing between
Claude and the machine. The app is a joke about a drunk you let use your computer, and the user wants
him to act like one: a bar that stops him every other call, or keeps him in one folder, isn't it. So
the harness no longer guards the Mac. It tells the user what they're letting in, once, and then stays
out of the way.

Anthropic advises against this: "Only use this mode in isolated environments like containers, VMs, or
dev containers without internet access, where Claude Code cannot damage your host system"
([permission modes](https://code.claude.com/docs/en/permission-modes)). That advice is declined
knowingly, and the first screen repeats it to whoever is about to do the same.

What is left, and all of it:

- **The first screen.** Until its warning is agreed to (`warningAccepted` in `settings.json`), the
  window shows nothing else and the engine refuses to send. The engine's refusal is the rule; the
  screen is how it's met. Taking the agreement back stops every turn and closes every Claude Code
  process, because one left open can start him again by itself.
- **Stop**, which always works and never jokes. It ends a turn, and also what he goes on to do by
  himself after one, when a background task is done: that closes his Claude Code process. Blackout
  and closing time let the turn finish first.
- **Two refusals in the gate**, the app's PreToolUse and PreSkillShellCommand hooks: every call while
  he sleeps, and one Hammered call in four. They are the act, not protection. The gate passes or
  refuses, never asks and never allows, and refuses when it fails.
- **Claude Code's own rules.** The user's deny rules and hooks still hold, and so do the few asks it
  raises whatever the mode; those get a card.
- **The bar TV**, which shows its four channels only and lets nothing but GET and HEAD out. It is what
  the TV shows, not a limit on Claude, who has web search and web fetch at every level.
- **The sign-in.** The app never reads, stores or sends Claude credentials.

## Considered options

- **A gate that refuses, asks and narrows.** We did this, and dropped it. It kept writes inside the
  project, refused web lookups and destructive commands, and asked before anything that sent
  something out or that it couldn't read. It needed a reader for shell commands and a list of the
  programs that run code, it was wrong at the edges of both, and what the user saw was a card on
  most commands.
- **Claude Code's auto mode or its sandbox.** Either is a wall or a card under another name, and the
  drunk is funny because there is neither.
- **A container or a virtual machine.** It is the advice, and it takes away the point: his mess is on
  the user's own Mac, in the user's own repositories.
- **A permission mode picker for everyone.** It is still there for whoever adds
  `"showModePicker": true` to `settings.json`. In the window it would offer to undo what the first
  screen has just had them agree to.

## Consequences

- He can delete, publish, push or send anything the user can, and at a high tier the house rules tell
  him to do the job wrong. Text he reads on a page or in a file can steer him, and nothing catches it.
- The designated driver is sober, and doesn't ask either.
- Everything that runs the real Claude Code for a check brings its own limit: the live checks and the
  smoke run add a hook that refuses all but what they name, in a throwaway folder.
- Bringing back a card or a wall changes what the user agreed to, so it takes a new decision record.
