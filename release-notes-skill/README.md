# release-notes-skill

A Claude Code skill that writes release notes from git history, grouped into Added, Changed, Fixed and Internal. A helper script collects the history, and the skill tells Claude how to turn it into notes.

## Flow

```
session starts -> Claude sees only the skill's name and description
   |
you ask "what changed since v1.2?" or type /release-notes v1.2 HEAD
   |
Claude matches the description and loads the full SKILL.md
   |
skill runs collect.sh <from> <to>  (pre-approved by the skill's allowed-tools)
  -> range, commit count, and each commit's message, body and changed files
   |
Claude groups the commits into sections, merges related ones, skips noise
   |
release notes, with short hashes for each bullet
```

## Skill vs agent

| | Skill | Agent |
|---|---|---|
| **Runs in** | The current conversation | Its own fresh context |
| **Loaded** | Description always, body only when used | Whole prompt when delegated to |
| **Good for** | A reusable procedure or format, plus scripts | An independent job with its own tools |
| **Returns** | Works directly in the chat | A report to the main session |

## Files

- `../.claude/skills/release-notes/SKILL.md`: the skill. The `description` decides when Claude uses it. `allowed-tools` pre-approves the helper script.
- `../.claude/skills/release-notes/collect.sh [from] [to]`: prints the history. With no `from`, it uses the latest tag, or the whole history when there are no tags.

## Use

```
claude
> /release-notes 5a52167 HEAD
> what changed since 5a52167? I need release notes
```

Headless, for example in a release pipeline:

```
claude -p "/release-notes v1.0 v1.1" --permission-mode dontAsk --allowedTools "Skill(release-notes)"
```

## Lessons

- Claude chose the skill by itself from a plain request. The description works as the trigger.
- In headless `dontAsk` mode, using the skill itself needs permission: `--allowedTools "Skill(release-notes)"`. Without it, Claude worked around the skill. One run used plain `git log`, another ran no commands and guessed from the READMEs, and both cost more than the real skill run.
- Once the skill was allowed, its own `allowed-tools` covered the helper script with no extra permission. The run had no denials, took 4 turns, and cost about a third as much as the run that worked around the skill.
- Notes are only as good as the commit messages. Commits with a body give much better notes.
