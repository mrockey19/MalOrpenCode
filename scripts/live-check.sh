#!/bin/bash
# Live checks on the real Claude Code, signed in to the user's own Claude account.
#   scripts/live-check.sh probe       how the real engine treats hooks and permission prompts
#   scripts/live-check.sh first-pour  one real conversation through the app's engine
#   scripts/live-check.sh workspace   a real fork and a real rewind, through the workspace
#   scripts/live-check.sh browser     a real session drives the app's browser on fixture channels
#   scripts/live-check.sh bar         the bar on a real session: the shot number, no cards, his last job
#   scripts/live-check.sh packaged    the packaged app, started as Finder starts it, runs a real turn
# Each builds the test build, then runs the check under Electron's own Node, the runtime the
# app's engine process uses; the browser check runs in Electron itself, which the browser needs.
# Sessions run without asking, so a hook of the check's own refuses every call but the ones it
# needs: a single echo, (workspace) reading and changing that project's own files, (browser) the
# browser tools, or (bar) an echo and a fetch of example.com per session. All of them work only in
# throwaway projects under $TMPDIR, with settings of their own that accept the first screen's
# warning. The packaged check packages the app first, and its turn may run no tool.
# Answers land in test-results/live/.
set -euo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || pnpm install --frozen-lockfile
# Runs in a temp folder of its own, removed when it ends (scripts/temp-run.ts).
if [ "${1:-}" = "--in-temp-run" ]; then
  shift
else
  exec pnpm exec tsx scripts/with-temp-run.ts scripts/live-check.sh --in-temp-run "$@"
fi
pnpm exec electron-vite build --mode test >/dev/null
if [ "${1:-}" = "packaged" ]; then
  pnpm run --silent dist >/dev/null
fi
ELECTRON="$(pnpm exec node -e 'process.stdout.write(require("electron"))')"
if [ "${1:-}" = "browser" ]; then
  exec env -u ELECTRON_RUN_AS_NODE "$ELECTRON" out-test/main/live-browser.js check \
    "--user-data-dir=$TMPDIR/electron"
fi
ELECTRON_RUN_AS_NODE=1 exec "$ELECTRON" out-test/main/live-check.js "$@"
