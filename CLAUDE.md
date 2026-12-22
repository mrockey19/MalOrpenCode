# MalÖrpenCode

Standards: work (enterprise standards: reviewed pull requests, no planning notes in code, decision records for choices that are hard to undo)

A Malört-themed Mac app for working with Claude Code: projects, sessions, every tool call on
screen. It drives the real Claude Code through the Claude Agent SDK, on the user's own Claude
sign-in and settings, in bypassPermissions: he runs anything without asking, which the first screen
has the user agree to (ADR 0006). People build it for their own Mac; nothing ready-made is handed
out.

## Layout

- `src/main/`: Electron main process. The window, the folder picker, the save dialog for
  exports, macOS notifications, and the two utility processes (the engine and the pty process),
  each wired to each window with a MessagePort and restarted if it dies. `smoke.ts` is the
  `--smoke` run that checks a build from the outside on a data folder of its own. `menu.ts` is the
  app's menu, without Reload: the window keeps what isn't sent yet. `browser/` is the bar
  TV: each session's tabs as views in an in-memory partition of their own, the checkpoint every
  request passes (`checkpoint.ts`), the local start page, and the CDP driver behind Claude's
  browser tools (`tools.ts`), reached by the engine over a port of its own.
- `src/engine/`: the engine utility process. `claude/` is the Engine seam (`engine.ts`) with
  two adapters, `SdkEngine` (the real Claude Code) and `ScriptedEngine` (recorded
  conversations, test builds only), and the bar's hooks both register (`bar-hooks.ts`); `bar/`
  is the bar: each session's tab (`tab.ts`, pure, with an injected clock and dice), what Claude
  is told (`house-rules.ts`), the gate on tool calls (`gate.ts`: passes or refuses), the decks of joke lines
  (`decks/`, with the content lint's `banned.txt`), the service that keeps the tabs (`service.ts`), and the Bartender's pranks: the chaos dial's rules
  (`pranks.ts`, pure) and the service that counts, earns badges and answers windows' triggers
  (`prank-service.ts`); `store/` is MalÖrpenCode's SQLite data (`node:sqlite`,
  numbered migrations); `workspace/` is projects, sessions, runs and the cards waiting on the user, the
  limit on sessions working at once, and `settings.json`; `workspace/folders.ts` makes the folders
  of new projects and of sessions without one, and says which are sober; `workspace/panes.ts` is a
  window's Changes and Files panes (git status and diffs, Revert file, the file viewer), whose git
  runs no program the repository's config names; `mcp/` is the in-process `openlort_browser` MCP
  server each session loads, which forwards its calls to the browser in main.
- `src/pty/`: the pty utility process. Terminal tabs' login shells on node-pty, started from
  who the user is and the system PATH, paused while a tab falls behind drawing their output.
- `src/renderer/`: React UI, sandboxed with no Node. `conversation/` turns transcript events into
  items and windows long transcripts (`window.ts`); `components/` draws them, in panels the title
  strip folds (`TitleStrip.tsx`), with the line that says what Claude is doing now last
  (`LiveLine.tsx`), or `FirstScreen.tsx` and nothing else until its warning is agreed to. With no
  session open it draws `MainPage.tsx`, whose message box (`MessageBox.tsx`) is the sessions' own;
  `workspace/first-message.ts` is what becomes of the page's message. `bar/` is his bottle
  (`Bottle.tsx`, the app's mark too), the card it opens and the words for his state (`phrases.ts`:
  the same turn always reads the same); `components/Decor.tsx` is what hangs in the bar: the lights,
  the ÖPEN sign, the wall behind empty screens; `floating/` places what opens over the page.
  `effects/` is what drinking does to the conversation's look (slurring, sway, spills, sounds);
  `pranks/` is the window's side of the pranks: the holds, the triggers it sends, and the pop-ups,
  toasts and pages it shows. It reaches the engine, the pty process and the browser only through
  their ports, and validates every message.
- `src/shared/`: the app's name and the ids that keep the old one (`brand.ts`, ADR 0007), the
  transcript event union (`transcript.ts`), the bar tab as windows see it
  (`bar.ts`), pranks as windows see them (`pranks.ts`), slurring (`slur.ts`), what the panes show (`panes.ts`), the bar TV's channels (`channels.json`,
  `channels.ts`), and the port protocols (`ports/protocol.ts` for the engine,
  `ports/terminal.ts` for the pty process, `ports/browser.ts` for the browser; zod schemas with
  `PROTOCOL_VERSION`), and how a window is handed its ports (`ports/handover.ts`). The renderer never sees SDK types.
- `tests/unit/` (Vitest), `tests/e2e/` (Playwright driving the test build), `tests/perf/` (the
  performance targets, run by `scripts/perf-check.sh`; `tests/fixtures/perf.ts` makes its long
  sessions from the recordings),
  `tests/fixtures/engine/` (recorded conversations; `tests/fixtures/derived.ts` makes more from
  them with another command or path), `tests/fixtures/pages/` (fixture channels
  served on *.localhost), `docs/adr/` (decision records).

## Commands

- `pnpm dev`: run the app with hot reload.
- `pnpm dist`: package `dist/mac-arm64/MalOrpenCode.app` (ad-hoc signed, Apple silicon; config in
  `electron-builder.yml`, icon drawn from `assets/brand/app-icon.svg` by `scripts/make-icon.mjs`).
  It fails unless the Claude Code inside is byte for byte the one npm delivered.
  `pnpm smoke` checks it: the window hears from the engine and the bundled Claude Code reads the
  sign-in, then it exits 0.
- `scripts/perf-check.sh`: packages the app and measures the performance targets (cold start, a
  send's round trip, input delay with six sessions working, a 2,000-event transcript scrolling,
  memory). Timings depend on the Mac's load; never put it in `check.sh` or CI.
- `scripts/check.sh`: every check (lint, format, types, unit, end-to-end, release build). Code
  isn't done until it passes. `CHECK_QUICK=1` skips the slow suites.
- `pnpm test:e2e [files]`: build the test build (`out-test/`) and run Playwright on it.
- `scripts/live-check.sh probe|first-pour|workspace|browser|bar|packaged`: checks against the real
  Claude Code on the user's own sign-in, in throwaway projects under `$TMPDIR`, with a hook of
  their own that refuses all but a single `echo` (the workspace check: reading and changing its
  own temp project's files, for a real fork and rewind; the browser check: the browser tools, on
  fixture channels, in Electron itself; the bar check: an echo and a fetch of example.com per
  session, which run without a card, his last job among them; the packaged check: the packaged
  app, started the way Finder starts it, runs one turn and no tool). They cost plan usage; never
  put them in `check.sh` or CI.
- `pnpm exec tsx scripts/record-fixture.ts [name]`: re-record engine fixtures from the real
  Claude Code (`catalog` records the models and commands it offers; `browser` records in the
  test build's Electron entry, which has the browser). Fixtures are generated and scrubbed of
  personal details (`scripts/scrub.ts`); never edit them by hand. `--clean` scrubs the ones there
  are again, without recording.
- `pnpm exec tsx scripts/public-copy.ts <folder> --message <message>`: make the public
  repository's next copy in an empty folder or a fresh clone of it; `--check HEAD` only says whether
  one could go out. What it looks for is in `scripts/private-details.ts` and, on the Mac that makes
  the copies, `.git/info/private-words`.
- `docs/app.png`, the README's picture, is a copy of what `tests/e2e/picture.spec.ts` leaves in
  `test-results/picture/`. Look at a new one before it goes in.

pnpm runs scripts on the Node in `.node-version` (through `devEngines`); leave the Mac's own
Node alone.

## Rules

- Claude Code's environment comes from `buildEngineEnvironment`: the login shell's, minus every
  `CLAUDE*` and `ANTHROPIC*` variable. Never pass the host's environment through.
- MalÖrpenCode never reads, stores, logs or sends Claude credentials, and writes nothing in
  `~/.claude`. Conversations are read through the SDK, never copied.
- Nothing is sent to Claude until the first screen's warning is agreed to (`warningAccepted`); the
  engine refuses, whatever the window does.
- Nothing is made for the main page's message until it is sent: no session, no folder. From then the
  window keeps it until Claude Code has it: by `start-session`'s request id until the engine
  answers, then by the id that answer gives it, until `session-started`. Whatever goes wrong puts it
  back in a message box, once, and nothing sends it again but the user.
- Claude Code runs what a folder's own settings name (hooks, MCP servers) as it starts there, even to
  list its commands. So the main page starts it for a folder only once a `/` is typed, never because
  the folder was opened or picked.
- Sessions run in bypassPermissions, and no card, wall or refusal comes back without a new decision
  record (ADR 0006). Stored modes and the mode picker count only with `showModePicker` in
  settings.json. So anything here that runs the real Claude Code (a live check, the smoke run)
  brings a hook that refuses all but what it needs, in a throwaway folder.
- Approval cards are Claude Code's own few asks. They may only add rules for the session or the
  project's local settings; never a mode change, never the user's own settings.
- A session without a project has a hidden one, of kind `loose` (ADR 0008): anything that lists
  projects by name, or acts on all of them, leaves those out.
- The app deletes no file. The one folder it removes is a loose project's, with its last session,
  when nothing is in it (`tests/unit/source-rules.test.ts`).
- A project in a sober folder is always sober. That is worked out from `soberFolders`, never stored,
  so the store's readers get it whatever the project's own switches say.
- Tests and scripts get temp folders from `tempDir` in `scripts/temp-run.ts` only: each run has one
  folder, removed when it ends. Anything else that fills the temp folder runs under
  `scripts/with-temp-run.ts`.
- Test builds make folders in a `home` of their own in the data folder, never in the real one. The
  end-to-end tests start the app with it as `HOME`, so no shell runs the user's own startup files.
- A shell is never cut short while it starts: a tab's is hung up 3 s after it opened at the
  earliest, and one the engine gives up on is asked to stop first. Killed there, the user's tools
  can leave locks behind.
- The app's name is written in `src/shared/brand.ts` only; code, house rules and decks (`{app}`)
  read it there. The data folder, the database, the session tag, the browser server's name and the
  bundle id keep the old name for good: they hold the user's data (ADR 0007).
- The gate passes or refuses, never asks and never allows, and fails closed. It refuses while he
  sleeps, and one Hammered call in four; nothing else.
- Nothing joking ever reaches a sober zone (the first screen's warning, cards, Stop, Deny, Send,
  Quit, real errors).
- The engine's system prompt and SDK options are built once per session and never change while
  it runs.
- Test-only code (the scripted engine, test environment variables, the fixture channels in
  settings.json) sits behind `__TEST_BUILD__`; the release build must not contain it
  (`check.sh` verifies).
- Menus, lists, cards and tooltips open through `components/Floating.tsx` (a tooltip is a
  `data-tip`, never `title`): the browser's view is drawn above the page and would hide them.
- Browser views get no preload, a sandbox and a partition of their own, and nothing but GET and
  HEAD leaves them. WebRTC and WebTransport would go past the checkpoint, so the driver takes them
  from every page, frame and worker before it runs: no web page loads in a tab before the tab is
  guarded, and no service or shared worker starts at all. Chromium's own process for sandboxed
  inline frames stays off (`browser/features.ts`): it starts them before the driver hears of them.
  Page text reaches Claude wrapped as untrusted. Never open a remote-debugging port: the browser
  is driven through `webContents.debugger`.
- The public repository takes only what `scripts/public-copy.ts` makes (ADR 0009). Never push to it
  from here, and never add it as a remote here: this repository's history isn't public.
