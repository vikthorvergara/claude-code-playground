#!/bin/bash
set -e

repo="$(cd "$(dirname "$0")/.." && pwd)"
file="$repo/ci-fixer/inventory/src/main/java/com/playground/inventory/Inventory.java"
branch="ci-broken"
base="$(git -C "$repo" branch --show-current)"

cd "$repo"

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree is not clean. Commit or stash first." >&2
  exit 1
fi

git switch -c "$branch"

sed -i 's/if (available(sku) < quantity) {/if (available(sku) <= quantity) {/' "$file"
sed -i 's/reserved.put(sku, current - quantity);/reserved.put(sku, current + quantity);/' "$file"

git add "$file"
git commit -q -m "Refactor inventory reservation checks"

echo "Created branch $branch with a broken build."
echo "Back to $base: git switch $base && git branch -D $branch"
