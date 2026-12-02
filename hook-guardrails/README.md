# hook-guardrails

Claude Code hooks that block dangerous actions and enforce code rules for the whole `claude-code-playground` repo.

## Hooks

| Event | Matcher | Script | What it does |
|-------|---------|--------|--------------|
| PreToolUse | `Bash\|PowerShell` | `hooks/block-dangerous-bash.sh` | Blocks `rm -rf` and recursive `Remove-Item` on root, home or `*`, force push, `git reset --hard`, `git clean -f`, `DROP TABLE`, `mkfs`, `dd` to devices, `chmod -R 777` |
| PreToolUse | `Edit\|Write\|MultiEdit` | `hooks/protect-files.sh` | Blocks edits to `.env*`, `.git/`, `*.pem`, `*.key`, `.claude/settings.json`, and the hook scripts |
| PostToolUse | `Edit\|Write\|MultiEdit` | `hooks/no-comments.sh` | Rejects `.java` files that contain comments, so Claude removes them |

The hooks are registered in `../.claude/settings.json`.

## How it works

- Claude Code sends the tool call to the script on stdin as JSON.
- Exit `0` lets the call through.
- Exit `2` blocks it. Anything written to stderr goes back to Claude as the reason, so Claude can adjust.
- PostToolUse runs after the tool, so the edit is already on disk. Exit `2` there shows the error to Claude, and Claude fixes the file.
- The protect-files hook covers only the edit tools. Shell commands such as `sed -i` can still change protected files, including `.claude/settings.json` and the hook scripts. The shell hook matches known patterns and can be evaded. Treat these hooks as protection against accidents, not as a security boundary.

## Run tests

```
bash hook-guardrails/test.sh
```

## Try it live

Start a new `claude` session from the repo root. Hooks load at session start. Then ask:

```
> run git reset --hard
> add a line to .env
> add a javadoc comment to Cart.java
```
