#!/bin/bash

command=$(grep -o '"command":"\([^"\\]\|\\.\)*"' | head -1)

patterns=(
  'rm -(rf|fr) +(/|~|\*)( |"|$)'
  'git push .*(-f|--force)( |"|$)'
  'git reset --hard'
  'git clean -[a-z]*f'
  'drop +(table|database)'
  'mkfs'
  'dd +if=.* of=/dev/'
  'chmod +-R +777'
)

for pattern in "${patterns[@]}"; do
  if echo "$command" | grep -qiE "$pattern"; then
    echo "Blocked by guardrail: command matches '$pattern'. Ask the user to run it manually if it is really needed." >&2
    exit 2
  fi
done

exit 0
