#!/bin/bash

command=$(grep -o '"command":"\([^"\\]\|\\.\)*"' | head -1)

patterns=(
  'rm -(rf|fr) +(/|~|\*|/\*|~/|~/\*)( |"|$)'
  'remove-item .*-recurse.*[ "](/|~|\*|[a-z]:(\\\\|/)?\*?|\$home|\$env:userprofile)( |\\"|"|$)'
  'remove-item +(/|~|\*|[a-z]:(\\\\|/)?\*?|\$home|\$env:userprofile) .*-recurse'
  'git( -C [^ ]+)? push .*(-f|--force)( |"|$)'
  'git( -C [^ ]+)? reset --hard'
  'git( -C [^ ]+)? clean -[a-z]*f'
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
