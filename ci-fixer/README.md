# ci-fixer

Runs Claude Code headless (`claude -p`) to fix a failing Maven build with no human in the loop. The script, not the agent, decides whether the fix is accepted.

## Flow

```
mvn test -> green -> exit 0
   |
  red
   |
fingerprint src/test + pom.xml, and src/main
   |
claude -p with the last 60 log lines
  - permission mode dontAsk: anything not allowed is denied
  - tools: Read, Grep, Glob, Edit, and only "mvn -q test -f <pom>"
  - spending cap: --max-budget-usd
   |
src/test or pom.xml changed? -> REJECTED, exit 1
src/main unchanged?          -> FAILED, exit 1
mvn test again
   |
green -> FIXED, exit 0
red   -> FAILED, exit 1
```

## Files

- `inventory/`: a small Maven module with passing tests.
- `break-build.sh`: creates a `ci-broken` branch with two bugs in `Inventory.java`.
- `fix-build.sh <module> [budget-usd]`: the fixer. The default budget is 1.00.
- `test.sh`: tests the fixer's checks with a fake `claude` command, so no API calls.

## Use

From the repo root:

```
bash ci-fixer/break-build.sh
bash ci-fixer/fix-build.sh ci-fixer/inventory
git diff
```

Clean up:

```
git switch develop
git branch -D ci-broken
```

## Run tests

```
bash ci-fixer/test.sh
```

## GitHub Actions

The same script can run as a step after a failing build. It needs an `ANTHROPIC_API_KEY` secret. This repo doesn't enable it.

```yaml
- run: npm install -g @anthropic-ai/claude-code
- run: bash ci-fixer/fix-build.sh ci-fixer/inventory 1.00
  env:
    ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
```

## Lessons

- `dontAsk` mode plus an allowlist gives the agent exact permissions. In the first run, `Bash(mvn:*)` was allowed but the agent's test commands were still denied. Naming the exact command in the prompt and allowing that command for both Bash and PowerShell fixed it.
- Never trust the agent's own "fixed" claim. Rerun the tests in the script.
- Compare files before and after the agent runs, not against the last commit, or uncommitted work confuses the checks.
