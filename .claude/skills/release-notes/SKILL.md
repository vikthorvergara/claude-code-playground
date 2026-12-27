---
name: release-notes
description: Writes release notes from git history between two refs, grouped into Added, Changed, Fixed and Internal. Use when asked for release notes, a changelog, or a summary of what changed between versions, tags, or commits.
argument-hint: "[from-ref] [to-ref]"
allowed-tools: Bash("${CLAUDE_SKILL_DIR}/collect.sh" *)
---

Write release notes for the git range the user asked for.

## Steps

1. Pick the range. Use the refs given as arguments: `$ARGUMENTS`. With no arguments, the script uses the latest tag up to `HEAD`, or the whole history when there are no tags.
2. Collect the history with exactly this command, adding the refs if there are any:
   `"${CLAUDE_SKILL_DIR}/collect.sh" <from-ref> <to-ref>`
3. Write the notes from that output only. Don't run other commands and don't read other files.

## Format

```
## Release notes: <from>..<to> (<date of the last commit>)

### Added
- <change people can use>, in plain words (<short hash>)

### Changed
### Fixed
### Internal
```

- **Added** is new features, **Changed** is changes to existing behavior, **Fixed** is bug fixes, and **Internal** is tests, docs, tooling, and refactoring.
- Leave out any empty section.
- One bullet per change, not per commit. Merge commits that belong to the same change and list all their hashes.
- Use the commit body and the changed files to understand a commit. Describe what changed for the reader, not which files changed.
- Skip commits with no meaning, such as `tmp` or `wip`.
- Never invent changes that aren't in the output.
- End with one line: `<N> commits by <authors>`.

Reply with the notes only. Write them to a file only if the user asks.
