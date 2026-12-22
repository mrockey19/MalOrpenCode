# Claude Code through the Agent SDK, on the user's own sign-in and environment

The app drives the real Claude Code through the Claude Agent SDK for TypeScript, pinned exactly,
running the Claude Code binary the SDK bundles, so the SDK and the binary always match. The binary
is packaged as Anthropic published it: `electron-builder.yml` leaves it out of the app's own signing,
and `pnpm dist` fails unless it is byte for byte the one npm delivered.

Sign-in is Claude Code's own, and happens in Terminal. The app never reads, stores, logs or sends
credentials. It asks Claude Code whether it is signed in (`claude auth status`), and when it isn't,
shows the command to run; it runs no sign-in itself. Every session loads the user's own setup
(`settingSources` user, project and local; Claude Code's own system prompt), so their CLAUDE.md
files, skills, hooks, plugins, MCP servers and permission rules apply.

Claude Code runs in the user's login-shell environment, read from a shell started with only
HOME, USER, LOGNAME, SHELL, TMPDIR and LANG, minus every `CLAUDE*` and `ANTHROPIC*` variable. A
Finder launch has a bare PATH, and a launch from inside another Claude session would pass on
variables that relabel requests (`CLAUDE_CODE_ENTRYPOINT`), switch billing to an API key
(`ANTHROPIC_API_KEY`) or make Claude Code think it is a child of that session. With them removed,
the SDK labels requests as its own (`sdk-ts`), and Claude Code uses the sign-in it was given, not a
key kept in a shell profile for something else. `scripts/live-check.sh first-pour` checks both on a
Claude plan.

## Every way to sign in still works

Anthropic's terms for running Claude Code say that "customers may not remove, disable, or restrict any
authentication method built into it"
([legal and compliance](https://code.claude.com/docs/en/legal-and-compliance)). Leaving shell
variables out keeps to that, because a shell is only one of the places Claude Code takes them from:

- a Claude plan, or an API key through `claude auth login --console`, is in its own sign-in, which
  the app doesn't touch;
- an API key, a gateway or a cloud provider set by variables goes under `env` in
  `~/.claude/settings.json`, which Claude Code reads itself, in this app as anywhere else.

So the rule changes where a variable is put and takes no way to sign in away. The first screen's
sign-in help and the README both say where that is.

## Considered options

- **Running the `claude` CLI directly with stream-json.** The permission callback and hook
  callbacks need the SDK's control protocol, which has no public specification.
- **The user's installed `claude`.** It can lag the SDK; the bundled binary is the one the SDK is
  tested with.
- **Signing the binary again with the rest of the app.** We did this, because electron-builder signs
  everything it packs. It changes the file, so what ran wasn't what Anthropic published.
- **Passing the shell's `ANTHROPIC_*` variables on.** Nobody would have to move a key, but one kept
  for other tools would start billing turns that the user thinks their plan covers, and nothing on
  screen would say so.
- **A button that signs in.** We did this too: it handed Terminal a script that ran `auth login`. A
  command to copy does the same and leaves the app with no part in it.
