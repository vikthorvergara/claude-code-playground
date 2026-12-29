# agent-sdk-app

A small Node app built on the Claude Agent SDK. It runs its own agent that checks the health of every POC in this repo: it lists them, runs their tests, and saves a Markdown report. The app decides which tools exist and which calls are allowed.

## Flow

```
node agent-sdk-app/health.js [--yes]
   |
query() starts an agent session with:
  settingSources: []   no CLAUDE.md, settings, hooks or plugins from your machine
  tools: []            no built-in tools: no Bash, no file edits
  mcpServers:
    playground  stdio, the mcp-server POC  -> list_pocs, read_readme, run_tests
    report      in-process, defined in the app with tool() -> save_report
  canUseTool:   every tool call goes to the app's policy
   |
agent: list_pocs -> run_tests for each POC -> save_report
   |
policy:
  list_pocs, read_readme, run_tests -> allow
  save_report:
    --yes            -> allow
    terminal         -> ask "Save a N-line report? [y/N]"
    no terminal / no -> deny, and tell Claude to show the report in its reply
  anything else -> deny
   |
app prints each tool call as it streams, then the result, turns and cost
```

## Files

- `health.js`: the agent run.
- `policy.js`: the permission policy and the report writer, kept apart so they can be tested without API calls.
- `policy.test.js`: tests for the policy.
- `reports/`: saved reports, ignored by git.

## Use

```
cd agent-sdk-app
npm install
cd ..
node agent-sdk-app/health.js
```

`--yes` saves the report without asking.

## Run tests

```
bash agent-sdk-app/test.sh
```

## Lessons

- The SDK runs the same agent loop as Claude Code, so a few lines of options give an app its own agent. Your program decides the tools, the permissions and what to do with each message.
- Tools can live in a separate MCP server (stdio) or inside the app (`tool()` with a zod schema). In-process tools can use the app's own state and code.
- `allowedTools` only pre-approves tools; it doesn't restrict them. `tools: []` is what removes the built-in tools.
- `canUseTool` is the human-in-the-loop hook. It only runs in `default` permission mode, for calls no allow rule already approved. The first version also listed the read-only tools in `allowedTools`, and the SDK warned that those calls would never reach the callback. Now the callback makes every decision in one place. A deny message tells Claude what to do instead.
- It works with an existing Claude Code login. No `ANTHROPIC_API_KEY` was set in the test runs.
- The health check calls a POC "PASS" when its test command succeeds. `test-writer` passes with zero tests, since its tests are what the test-writer agent is meant to write.
- By default the SDK loads your user and project settings, CLAUDE.md files, agents and skills. `settingSources: []` makes the app behave the same on every machine.
- The SDK package bundles its own Claude Code binary, so `node_modules` is about 375 MB.
