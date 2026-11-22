#!/bin/bash

path=$(grep -o '"file_path":"\([^"\\]\|\\.\)*"' | head -1 | sed 's/^"file_path":"//; s/"$//; s#\\\\#/#g')

case "$path" in
  *.java) ;;
  *) exit 0 ;;
esac

[ -f "$path" ] || exit 0

found=$(grep -nE '^\s*(//|/\*|\*)|;\s*//' "$path")

if [ -n "$found" ]; then
  echo "Comments are not allowed. Remove them from $path:" >&2
  echo "$found" >&2
  exit 2
fi

exit 0
