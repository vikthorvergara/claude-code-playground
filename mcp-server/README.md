# mcp-server

A small MCP server in plain Node, with no libraries, that gives Claude Code tools for this playground: list the POCs, read a README, and run a POC's tests.

## Flow

```
claude starts in the repo root
   |
reads .mcp.json -> asks you once to approve the "playground" server
   |
starts "node mcp-server/server.js" as a child process
   |
stdin/stdout, one JSON-RPC message per line:
  initialize      -> server answers with its name and "tools" capability
  tools/list      -> list_pocs, read_readme, run_tests
  tools/call      -> server runs the tool and returns text
   |
Claude uses the tools like built-in ones: mcp__playground__run_tests
```

## Tools

| Tool | Input | Returns |
|------|-------|---------|
| `list_pocs` | none | Each POC folder that has a README, with its first line |
| `read_readme` | `name` | That POC's README |
| `run_tests` | `name` | `PASS` or `FAIL`, the command, and the last 4000 characters of output |

`run_tests` runs `test.sh` if the POC has one, otherwise `mvn -q test` if it has a `pom.xml`. `name` must match a POC folder exactly, so it can't reach paths outside the repo.

## Files

- `server.js`: the server.
- `server.test.js`: starts the server and talks to it the way Claude Code does.
- `../.mcp.json`: registers the server for every session in this repo.

## Use

Start `claude` from the repo root, approve the server, then ask:

```
> which POCs are in this repo?
> run the tests of hook-guardrails
```

`/mcp` shows the server's status and tools.

## Run tests

```
bash mcp-server/test.sh
```

## Lessons

- MCP over stdio is JSON-RPC, one message per line. stdout belongs to the protocol, so the server must never print anything else there.
- A failing tool returns `isError: true` inside a normal result. A JSON-RPC error is only for protocol problems such as an unknown method.
- Notifications have no `id` and get no response.
- Project servers in `.mcp.json` need your approval before they run.
