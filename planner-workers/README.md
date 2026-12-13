# planner-workers

Splits one feature across parallel Claude Code agents. A planner agent divides the work, workers build the tasks at the same time in separate git worktrees, and the pr-reviewer agent checks the merged result. A plain Node script with no libraries runs the whole thing.

## Flow

```
orchestrate.js "<feature>"
   |
planner (read-only), instructions from planner.md, JSON output checked against a schema
   -> 2 to 5 tasks, each owning a list of files
   -> no plan: retry once, then stop
   |
script checks the plan: unique ids, files inside the module,
no file owned by two tasks -> otherwise stop
   |
one git worktree + branch per task: .worktrees/<run>-<id>, plan/<run>/<id>
   |
workers run in parallel, one per worktree
  - tools: Read, Glob, Grep, Edit, Write, and only "mvn -q test -f <pom>"
   |
script checks each worker:
  changed a file it doesn't own -> rejected, worktree kept for inspection
  no changes                    -> failed
  otherwise                     -> commit on its branch, remove worktree
   |
integration worktree + branch plan/<run>/integration
  merge every committed branch, abort and flag any conflict
   |
mvn test on the merged result
   |
pr-reviewer agent reviews plan/<run>/integration against the starting branch
   |
report: task status, test result, review, clean-up commands
```

## Files

- `../.claude/agents/planner.md`: splits the feature. Read-only.
- `../.claude/agents/worker.md`: builds one task, with tests.
- `../.claude/agents/pr-reviewer.md`: from the pr-reviewer POC.
- `orchestrate.js`: runs the flow.
- `orchestrate.test.js`: tests the plan checks without calling Claude.
- `textkit/`: an empty Maven module for the workers to build in.

## Use

From the repo root, on a clean working tree:

```
node planner-workers/orchestrate.js
```

The default feature asks for three text utilities: `Slugifier`, `WordCounter` and `Truncator`. To build something else:

```
node planner-workers/orchestrate.js "<feature>" [module] [budget-usd-per-agent]
```

Your current branch is never changed. The result lives on `plan/<run>/integration` in `.worktrees/`, and the script prints the commands to clean up.

## Run tests

```
node --test planner-workers/orchestrate.test.js
```

## Lessons

- Worktrees give each worker its own folder and branch, so parallel agents can't overwrite each other's files.
- The plan is the contract. Exclusive file ownership, checked by the script before any worker starts, is what makes merges conflict-free.
- `--json-schema` makes the planner return data that a script can check, instead of prose.
- Each worker sees only its own task, so the planner's instructions must be complete on their own.
- `--agent <name>` runs a headless session as a project agent. Combined with `--json-schema`, the schema was ignored and the planner answered in prose, likely because the agent's tool list leaves out the tool Claude uses for structured output. So the planner runs without `--agent`, with its agent file's instructions passed through `--append-system-prompt`.
- Structured output can still come back empty, so the script retries the planner once and stops if there is still no plan.
