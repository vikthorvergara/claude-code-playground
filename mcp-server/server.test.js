const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const path = require("node:path");
const readline = require("node:readline");

let server;
let nextId = 1;
const pending = new Map();
const received = [];

before(() => {
  server = spawn(process.execPath, [path.join(__dirname, "server.js")]);
  readline.createInterface({ input: server.stdout }).on("line", (line) => {
    const message = JSON.parse(line);
    received.push(message);
    pending.get(message.id)?.(message);
  });
});

after(() => server.kill());

function request(method, params) {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
  });
}

function call(name, args) {
  return request("tools/call", { name, arguments: args }).then((response) => response.result);
}

test("initialize echoes the protocol version and declares tools", async () => {
  const response = await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test", version: "1" },
  });
  assert.equal(response.result.protocolVersion, "2025-06-18");
  assert.deepEqual(response.result.capabilities, { tools: {} });
  assert.equal(response.result.serverInfo.name, "playground");
});

test("notifications get no response", async () => {
  const count = received.length;
  server.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  await request("ping", {});
  assert.equal(received.length, count + 1);
});

test("tools/list returns the three tools", async () => {
  const response = await request("tools/list", {});
  assert.deepEqual(response.result.tools.map((tool) => tool.name), ["list_pocs", "read_readme", "run_tests"]);
});

test("list_pocs includes every POC folder with a summary", async () => {
  const result = await call("list_pocs", {});
  assert.match(result.content[0].text, /^hook-guardrails: Claude Code hooks/m);
  assert.match(result.content[0].text, /^mcp-server: /m);
});

test("read_readme returns the README", async () => {
  const result = await call("read_readme", { name: "ci-fixer" });
  assert.match(result.content[0].text, /^# ci-fixer/);
});

test("unknown POC is a tool error, not a protocol error", async () => {
  const result = await call("read_readme", { name: "missing" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /Unknown POC "missing"/);
});

test("path traversal is rejected", async () => {
  const result = await call("read_readme", { name: "../claude-code-playground" });
  assert.equal(result.isError, true);
});

test("run_tests reports a passing suite", async () => {
  const result = await call("run_tests", { name: "hook-guardrails" });
  assert.match(result.content[0].text, /^PASS: bash test.sh in hook-guardrails/);
});

test("run_tests reports a POC without tests", async () => {
  const result = await call("run_tests", { name: "pr-reviewer" });
  assert.equal(result.content[0].text, "pr-reviewer has no tests.");
});

test("unknown method returns method not found", async () => {
  const response = await request("resources/list", {});
  assert.equal(response.error.code, -32601);
});
