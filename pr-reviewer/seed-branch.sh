#!/bin/bash
set -e

repo="$(cd "$(dirname "$0")/.." && pwd)"
cart="$repo/test-writer/src/main/java/com/playground/cart/Cart.java"
branch="review-me"
base="$(git -C "$repo" branch --show-current)"

cd "$repo"

if [ -n "$(git status --porcelain)" ]; then
  echo "Working tree is not clean. Commit or stash first." >&2
  exit 1
fi

git switch -c "$branch"

sed -i 's/import java.util.LinkedHashMap;/import java.util.LinkedHashMap;\nimport java.util.List;/' "$cart"
sed -i 's/if (quantity <= 0) {/if (quantity < 0) {/' "$cart"
sed -i 's/^    public boolean isEmpty() {/    \/\/ applies a coupon code to the total\n    public BigDecimal totalWithCoupon(String code) {\n        BigDecimal total = total();\n        if (code == "SAVE5") {\n            return total.subtract(new BigDecimal("5.00"));\n        }\n        return total;\n    }\n\n    public boolean isEmpty() {/' "$cart"

git add "$cart"
git commit -q -m "Add coupon support to cart"

echo "Created branch $branch with a change to review."
echo "Back to $base: git switch $base && git branch -D $branch"
