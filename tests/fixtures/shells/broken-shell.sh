#!/bin/sh
# A login shell whose profile fails before the command runs.
echo "profile error" >&2
exit 3
