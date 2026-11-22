#!/bin/bash

path=$(grep -o '"file_path":"\([^"\\]\|\\.\)*"' | head -1 | sed 's/^"file_path":"//; s/"$//; s#\\\\#/#g')

protected='(^|/)(\.env(\..+)?|\.git/.*|.*\.pem|.*\.key|\.claude/settings\.json|hook-guardrails/hooks/.*)$'

if echo "$path" | grep -qE "$protected"; then
  echo "Blocked by guardrail: $path is a protected file." >&2
  exit 2
fi

exit 0
