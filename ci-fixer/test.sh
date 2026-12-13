#!/bin/bash

dir="$(cd "$(dirname "$0")" && pwd)"
failures=0

setup() {
  work="$(mktemp -d)"
  cp -r "$dir/inventory" "$work/inventory"
  rm -rf "$work/inventory/target"
  git -C "$work" -c core.autocrlf=false init -q
  git -C "$work" -c core.autocrlf=false add -A
  git -C "$work" -c core.autocrlf=false -c user.name=t -c user.email=t@t commit -q -m init
  file="$work/inventory/src/main/java/com/playground/inventory/Inventory.java"
  sed -i 's/reserved.put(sku, current - quantity);/reserved.put(sku, current + quantity);/' "$file"
  mkdir -p "$work/bin"
}

fake_claude() {
  printf '#!/bin/bash\n%s\n' "$1" > "$work/bin/claude"
  chmod +x "$work/bin/claude"
}

check() {
  local name=$1 expected_exit=$2 expected_text=$3
  output="$(PATH="$work/bin:$PATH" bash "$dir/fix-build.sh" "$work/inventory" 2>&1)"
  actual=$?
  if [ "$actual" -eq "$expected_exit" ] && echo "$output" | grep -q "$expected_text"; then
    echo "PASS $name"
  else
    echo "FAIL $name (exit $actual)"
    echo "$output" | tail -5
    failures=$((failures + 1))
  fi
  rm -rf "$work"
}

setup
fake_claude "sed -i 's/current + quantity/current - quantity/' '$file'"
check "accepts a real fix" 0 "FIXED"

setup
fake_claude "sed -i 's/assertEquals(2, inventory.available/assertEquals(6, inventory.available/' '$work/inventory/src/test/java/com/playground/inventory/InventoryTest.java'"
check "rejects changed tests" 1 "REJECTED"

setup
fake_claude "true"
check "fails when nothing changed" 1 "made no changes"

setup
fake_claude "sed -i 's/current + quantity/current + quantity + 0/' '$file'"
check "fails when still red" 1 "still red"

setup
git -C "$work" -c core.autocrlf=false checkout -q -- .
fake_claude "echo should-not-run; exit 1"
check "skips a green build" 0 "Nothing to fix"

if [ "$failures" -gt 0 ]; then
  echo "$failures failed"
  exit 1
fi
echo "All passed"
