#!/bin/sh
# Stands in for a user's login shell: prints a banner the way a noisy profile does, exports
# variables a profile might set, then runs the command it was given with -ilc.
echo "Welcome back, banner from a profile"
export PATH="/profile/bin:/usr/bin:/bin"
export EDITOR="vim"
export MULTILINE="line one
line two"
export CLAUDE_CODE_FROM_PROFILE="set by a profile"
export ANTHROPIC_API_KEY="sk-from-profile"
exec /bin/sh -c "$2"
