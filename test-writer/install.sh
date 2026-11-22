#!/bin/bash
set -e

SOURCE="$(cd "$(dirname "$0")/.." && pwd)/.claude/agents/test-writer.md"
TARGET="$HOME/.claude/agents"

mkdir -p "$TARGET"
cp "$SOURCE" "$TARGET/test-writer.md"
echo "Installed test-writer agent to $TARGET/test-writer.md"
