# MalÖrpenCode

![The page the app opens on: a message box, projects on the left, and a lit neon sign that says ÖPEN](docs/app.png)

A Malört-themed Mac app for working with Claude Code: projects, sessions, every tool call on
screen, Changes, Files, a terminal and a browser Claude can drive. It runs the real Claude Code
through the Claude Agent SDK, on your own Claude sign-in, settings, skills, hooks and CLAUDE.md.
Claude drinks as the session goes on, and does the job worse with every shot.

Not connected to Jeppson's, OpenCode or Anthropic.

## Before you let him in

**He runs anything, anywhere on your Mac, without asking: commands, files, your email, your repos.**
Nothing stops him but you. Anthropic says to run Claude Code this way only in a container or a
virtual machine ([why this app doesn't](docs/adr/0006-no-cards-and-no-walls.md)). The first screen
says the same, and nothing is sent to Claude until you agree to it.

## Build it and install it

There is no download: you build it yourself, for your own Mac. You need a Mac with Apple silicon,
git, [pnpm](https://pnpm.io/installation), and
[Claude Code](https://code.claude.com/docs/en/setup) with a Claude plan or an API key.

1. Sign in to Claude Code, if you haven't: `claude auth login`
2. Get the code and build the app:

   ```bash
   git clone https://github.com/mrockey19/MalOrpenCode.git
   cd MalOrpenCode
   pnpm install
   pnpm dist
   ```

3. Drag `dist/mac-arm64/MalOrpenCode.app` into Applications and open it from there. To update, quit
   the app, run `git pull`, `pnpm install` and `pnpm dist`, and replace the old one.

The build is signed for the Mac it was made on, so macOS will object to it on another.

## Claude Code and your sign-in

MalÖrpenCode runs Claude Code exactly as Anthropic publishes it. `pnpm install` fetches it from npm
onto your Mac, under Anthropic's own terms; none of it is in this repository. You sign in to Claude
Code yourself, in Terminal. The app only asks Claude Code whether it's signed in: it never sees or
stores the sign-in.

It takes any sign-in Claude Code takes: a Claude plan, an API key or a cloud provider. For an API key,
run `claude auth login --console`, or put the key, or your provider's variables, under `env` in
`~/.claude/settings.json`. Variables from your shell are left out, so a key you keep there for
something else can't run up a bill. With a key, `"showCost": true` in the app's own settings.json
shows what each turn costs.

This app is built on Anthropic's Agent SDK, and for apps like it Anthropic recommends an API key. See
its [legal page](https://code.claude.com/docs/en/legal-and-compliance) and its
[Agent SDK page](https://code.claude.com/docs/en/agent-sdk/overview).

## Where things go

- New projects go in `~/MalOrpenCode/Projects`, or wherever Settings says. Each starts as a git
  repository.
- A session without a project gets a folder of its own in `~/MalOrpenCode/Napkins`. It goes when you
  delete the session, if nothing is in it.
- Settings can name sober folders. Sessions in projects there start sober, with no pranks.
- The app's own data is in `~/Library/Application Support/OpenLort`, under the name the app used to
  have. Conversations stay with Claude Code.

## Work on it

- `pnpm dev` runs the app with hot reload.
- `scripts/check.sh` runs every check: lint, format, types, unit and end-to-end tests, and the
  release build.
- `scripts/perf-check.sh` measures the performance targets on this Mac.
- `scripts/live-check.sh <check>` runs a check against the real Claude Code on your own plan
  (it costs plan usage).

See `CLAUDE.md` for how the code is laid out and the rules it keeps.

## About this repository

This is a copy of a private repository, without its history. Work happens there and comes over in one
commit at a time. Issues are welcome. A pull request is read here, but its change goes in there first
and arrives with the next copy, with credit.

The code is under the [MIT License](LICENSE). That covers what's in this repository, not Claude Code,
and not Malört, whose name belongs to its owners.
