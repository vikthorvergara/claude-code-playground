#!/bin/bash
set -e

SOURCE="$(cd "$(dirname "$0")/.." && pwd)/.claude/agents/pr-reviewer.md"
TARGET="$HOME/.claude/agents"

mkdir -p "$TARGET"
cp "$SOURCE" "$TARGET/pr-reviewer.md"
echo "Installed pr-reviewer agent to $TARGET/pr-reviewer.md"
