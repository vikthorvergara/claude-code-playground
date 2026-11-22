# test-writer

A Claude Code subagent that writes JUnit 5 tests for Java classes in Maven projects. It runs the tests and keeps fixing them until they pass. It never touches production code. When it finds a real bug, it reports the bug instead of changing the test to match it.

## Files

- `../.claude/agents/test-writer.md`: the agent definition. It's active automatically when Claude Code runs from the repo root.
- `src/main/java/com/playground`: classes with no tests yet, for the agent to work on.
- `install.sh`: copies the agent to `~/.claude/agents` so it works in every project.

## Use

From the `claude-code-playground` root:

```
claude
> use the test-writer agent to write tests for test-writer/src/main/java/com/playground/cart/Cart.java
```

Or headless:

```
claude -p "use the test-writer agent to write tests for every class in test-writer/src/main/java"
```

## Install globally

```
bash test-writer/install.sh
```

## Run tests

```
cd test-writer
mvn test
```
