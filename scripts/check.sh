#!/bin/bash
# scripts/check.sh — this project's checks: lint, formatting, types, unit tests, end-to-end
# tests on the scripted engine, and the release build.
#
# Run it before a change is done; CI runs it on every pull request.
# Rules for this file:
#   - Run every suite, even after one fails, then print the summary block at the end.
#   - A suite that runs zero tests, or can't import its code, must FAIL.
#   - Never deploy, push, or call cloud APIs from here. The live checks against the real
#     Claude Code are scripts/live-check.sh, never this file.
#   - It must finish within 10 minutes (aim for 5). Mark slow suites with "slow";
#     CHECK_QUICK=1 skips them.
#   - Test runners that start several processes get at most $JOBS of them (each can take
#     about 1 GB). CHECK_JOBS=4 raises it.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1

JOBS=${CHECK_JOBS:-2}

PASSED=()
FAILED=()

# suite <name> [slow] -- <command...>
suite() {
  local name=$1; shift
  local slow=0
  if [ "${1:-}" = "slow" ]; then slow=1; shift; fi
  if [ "${1:-}" = "--" ]; then shift; fi
  if [ "$slow" = 1 ] && [ "${CHECK_QUICK:-0}" = 1 ]; then
    echo "== skip: $name (slow; quick mode)"
    return 0
  fi
  echo
  echo "== $name: $*"
  if "$@"; then
    PASSED+=("$name")
  else
    FAILED+=("$name (exit $?)")
  fi
}

# A release build must not carry the scripted engine, its recordings, the fixture channels or the
# bar's test settings.
release_build_is_clean() {
  if grep -rlE 'MALORPENCODE_SCRIPTED|scripted-claude|Pour me a first round|browserChannels|MALORPENCODE_TEST_BAR' out/; then
    echo "The release build contains test-only code (files above)."
    return 1
  fi
}

# ---- dependencies (fresh worktrees don't have them) -------------------------
[ -d node_modules ] || { echo "== installing node deps"; pnpm install --frozen-lockfile >/dev/null || exit 1; }
# Electron fetches its binary on first use; fetch it now, before parallel test workers race for it.
pnpm exec node -e "require('electron')" >/dev/null || exit 1

# ---- suites -----------------------------------------------------------------
suite lint          -- pnpm exec eslint .
suite format        -- pnpm exec prettier --check .
suite types         -- pnpm run --silent typecheck
suite unit          -- pnpm exec vitest run --maxWorkers="$JOBS"
suite e2e      slow -- pnpm run --silent test:e2e --workers="$JOBS"
suite build    slow -- pnpm run --silent build
suite release  slow -- release_build_is_clean

# ---- summary ----------------------------------------------------------------
echo
echo "==== CHECK SUMMARY ===="
for s in ${PASSED[@]+"${PASSED[@]}"}; do echo "PASS  $s"; done
for s in ${FAILED[@]+"${FAILED[@]}"}; do echo "FAIL  $s"; done
if [ ${#PASSED[@]} -eq 0 ] && [ ${#FAILED[@]} -eq 0 ]; then
  echo "CHECK: FAIL (no suites ran)"
  exit 1
fi
if [ ${#FAILED[@]} -eq 0 ]; then
  echo "CHECK: PASS"
  exit 0
fi
echo "CHECK: FAIL"
exit 1
