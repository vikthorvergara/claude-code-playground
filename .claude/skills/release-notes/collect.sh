#!/bin/bash
set -e

from="$1"
to="${2:-HEAD}"

if [ -z "$from" ]; then
  from="$(git describe --tags --abbrev=0 "$to" 2>/dev/null || true)"
fi

if [ -n "$from" ]; then
  range="$from..$to"
else
  range="$to"
fi

echo "range: ${from:-start of history}..$to"
echo "commits: $(git rev-list --count --no-merges "$range")"
echo "date: $(git log -1 --format=%as "$to")"
echo

git log --reverse --no-merges --format='=== %h %as %an%n%s%n%n%b' --stat=100 "$range"
