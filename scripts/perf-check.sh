#!/bin/bash
# scripts/perf-check.sh — measures MalÖrpenCode against its performance targets on this Mac:
#   - the packaged app's cold start to a usable window (packages it first, with pnpm dist)
#   - a send's round trip to the engine on a warm session
#   - input delay while six sessions work at once
#   - a 2,000-event transcript scrolling
#   - the app's own memory (Claude Code's processes come on top)
# All but the cold start run on the test build with the scripted engine, so they cost no plan
# usage. Timings depend on what else the Mac is doing; the numbers land in test-results/perf/.
set -uo pipefail
cd "$(dirname "$0")/.."

[ -d node_modules ] || pnpm install --frozen-lockfile >/dev/null || exit 1
# Runs in a temp folder of its own, removed when it ends (scripts/temp-run.ts).
if [ "${1:-}" = "--in-temp-run" ]; then
  shift
else
  exec pnpm exec tsx scripts/with-temp-run.ts scripts/perf-check.sh --in-temp-run "$@"
fi
LOG="$TMPDIR/build.log"
if ! pnpm run --silent dist >"$LOG" 2>&1; then
  cat "$LOG"
  echo "Packaging failed."
  exit 1
fi
if ! pnpm exec electron-vite build --mode test >"$LOG" 2>&1; then
  cat "$LOG"
  echo "The test build failed."
  exit 1
fi

pnpm exec playwright test --config playwright.perf.config.ts
status=$?
echo
[ -f test-results/perf/results.md ] && cat test-results/perf/results.md
exit $status
