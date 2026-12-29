# dependency-auditor

A read-only Claude Code agent that audits the Maven dependencies and plugins of every `pom.xml` in the repo. A script collects the facts and the agent judges them: what is urgent, which version to move to, and how risky the change is.

## Flow

```
agent runs: python dependency-auditor/scan.py .
   |
scan.py, Python standard library only:
  find every pom.xml (skips target/ and .worktrees/)
  read dependencies and plugins, resolve ${properties}
  Maven Central metadata -> latest stable version of the same flavor
                            (no milestones or RCs, -jre stays -jre)
  OSV database           -> known vulnerabilities, severity, fix version
                         -> minimum_safe: lowest version that fixes all of them
   |
JSON report
   |
agent judges:
  priority      urgent / soon / optional, by severity and scope
  target        minimum_safe in the same major, latest as an option
  breaking risk major version change = breaking
   |
one table + next steps
```

## Files

- `../.claude/agents/dependency-auditor.md`: the agent.
- `scan.py`: collects the data.
- `test_scan.py`: tests for parsing, version picking and fix versions, with no network.
- `legacy/pom.xml`: a pom with old libraries that have known vulnerabilities, such as log4j-core 2.14.1 (Log4Shell) and commons-text 1.9 (Text4Shell). It's never built.

## Use

```
claude
> use the dependency-auditor agent to audit this repo
```

Headless:

```
claude -p "Audit the dependencies of this repo." --agent dependency-auditor \
  --permission-mode dontAsk \
  --allowedTools Read Glob Grep "Bash(python dependency-auditor/scan.py *)" "PowerShell(python dependency-auditor/scan.py *)"
```

## Run tests

```
cd dependency-auditor
python -m unittest test_scan
```

## Lessons

- Raw tool output is noisy. `versions-maven-plugin` suggested a milestone (`6.2.0-M1`) and older plugin versions as updates. A small script that returns clean facts is more reliable than asking the agent to filter noise.
- Facts come from the script, judgment from the agent. The agent is told never to guess versions from memory.
- Real data needs real checks. The first scans suggested switching Guava from `-jre` to `-android`, once for the latest version and once for the fix version. Both are covered by tests now.
- `minimum_safe` lets the agent recommend the smallest safe change instead of always jumping to the newest version.
