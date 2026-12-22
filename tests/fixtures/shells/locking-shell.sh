#!/bin/bash
# A login shell whose profile runs a tool that holds a lock, and never finishes.
trap 'rm -f "$HOME/tool.lock"' EXIT
: > "$HOME/tool.lock"
: > "$HOME/started"
/bin/sleep 30
