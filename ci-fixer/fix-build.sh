#!/bin/bash

module="${1:?usage: fix-build.sh <maven-module-dir> [budget-usd]}"
budget="${2:-1.00}"
module="$(cd "$module" && pwd)"
pom="$(cygpath -m "$module/pom.xml" 2>/dev/null || echo "$module/pom.xml")"
log="$(mktemp)"

fingerprint() {
  (cd "$module" && find "$@" -type f -exec md5sum {} + 2>/dev/null | sort | md5sum)
}

run_tests() {
  (cd "$module" && mvn -q test) > "$log" 2>&1
}

if run_tests; then
  echo "Build is green. Nothing to fix."
  exit 0
fi

echo "Build is red. Asking the agent to fix it."

guarded_before="$(fingerprint src/test pom.xml)"
main_before="$(fingerprint src/main)"

prompt="The Maven build in $module is failing. Fix the production code under src/main so that all tests pass.
Rules:
- Never change anything under src/test. The tests describe the expected behavior.
- Never change pom.xml.
- Make the smallest change that fixes the failure.
- Confirm the fix with exactly this command, without cd or other commands around it: mvn -q test -f \"$pom\"
- Reply with one line per change: file, what was wrong, what you changed.

Failing build output:
$(tail -n 60 "$log")"

claude -p "$prompt" \
  --permission-mode dontAsk \
  --allowedTools "Read" "Grep" "Glob" "Edit" "Bash(mvn -q test -f *)" "PowerShell(mvn -q test -f *)" \
  --max-budget-usd "$budget" \
  --output-format text

if [ "$(fingerprint src/test pom.xml)" != "$guarded_before" ]; then
  echo "REJECTED: the agent changed tests or pom.xml." >&2
  exit 1
fi

if [ "$(fingerprint src/main)" = "$main_before" ]; then
  echo "FAILED: the agent made no changes." >&2
  exit 1
fi

if run_tests; then
  echo "FIXED: build is green."
  exit 0
fi

echo "FAILED: build is still red." >&2
tail -n 30 "$log" >&2
exit 1
