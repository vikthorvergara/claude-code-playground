# pr-reviewer

A read-only Claude Code subagent that reviews the changes on the current branch. It checks them against your CLAUDE.md rules and for bugs, missing tests, and needless complexity. It reports findings with a verdict and never edits code.

## Files

- `../.claude/agents/pr-reviewer.md`: the agent definition.
- `seed-branch.sh`: creates a `review-me` branch with a flawed change to `Cart.java`, so the agent has something to review.
- `install.sh`: copies the agent to `~/.claude/agents` so it works in every project.

## Use

From the `claude-code-playground` root:

```
bash pr-reviewer/seed-branch.sh
claude
> use the pr-reviewer agent to review this branch
```

Headless, for CI or a git hook:

```
claude -p "use the pr-reviewer agent to review this branch against develop"
```

Clean up afterwards:

```
git switch develop
git branch -D review-me
```

## What the seeded change should trigger

| Problem | Where |
|---------|-------|
| Comment, against the CLAUDE.md "no comments" rule | `totalWithCoupon` |
| Unused import `java.util.List`, against the "no unnecessary imports" rule | imports |
| `==` used to compare strings | `totalWithCoupon` |
| Total can go negative with the coupon | `totalWithCoupon` |
| Regression: `add` now accepts a quantity of zero | `add` |
| New behavior with no tests | `totalWithCoupon` |

## Install globally

```
bash pr-reviewer/install.sh
```
