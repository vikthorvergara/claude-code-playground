const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");

const root = path.resolve(__dirname, "..");

const tools = [
  {
    name: "list_pocs",
    description: "Lists the POCs in the playground with a one-line summary of each.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "read_readme",
    description: "Returns the README of one POC.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string", description: "POC folder name, from list_pocs" } },
      required: ["name"],
    },
  },
  {
    name: "run_tests",
    description: "Runs the tests of one POC and returns pass or fail with the end of the output.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string", description: "POC folder name, from list_pocs" } },
      required: ["name"],
    },
  },
];

function pocs() {
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && fs.existsSync(path.join(root, entry.name, "README.md")))
    .map((entry) => entry.name)
    .sort();
}

function pocDir(name) {
  if (!pocs().includes(name)) {
    throw new Error(`Unknown POC "${name}". Known: ${pocs().join(", ")}`);
  }
  return path.join(root, name);
}

function summary(name) {
  const lines = fs.readFileSync(path.join(root, name, "README.md"), "utf8").split(/\r?\n/);
  return lines.find((line) => line.trim() && !line.startsWith("#")) ?? "";
}

function testCommand(dir) {
  if (fs.existsSync(path.join(dir, "test.sh"))) return "bash test.sh";
  if (fs.existsSync(path.join(dir, "pom.xml"))) return "mvn -q test";
  return null;
}

function runTests(name) {
  const dir = pocDir(name);
  const command = testCommand(dir);
  if (!command) return `${name} has no tests.`;
  const result = spawnSync(command, { cwd: dir, shell: true, encoding: "utf8", timeout: 600000 });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.slice(-4000);
  const status = result.status === 0 ? "PASS" : "FAIL";
  return `${status}: ${command} in ${name} (exit ${result.status})\n\n${output}`;
}

function callTool(name, args) {
  switch (name) {
    case "list_pocs":
      return pocs().map((poc) => `${poc}: ${summary(poc)}`).join("\n");
    case "read_readme":
      return fs.readFileSync(path.join(pocDir(args.name), "README.md"), "utf8");
    case "run_tests":
      return runTests(args.name);
    default:
      throw new Error(`Unknown tool "${name}"`);
  }
}

function handle(request) {
  switch (request.method) {
    case "initialize":
      return {
        protocolVersion: request.params.protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: "playground", version: "1.0.0" },
      };
    case "ping":
      return {};
    case "tools/list":
      return { tools };
    case "tools/call":
      try {
        const text = callTool(request.params.name, request.params.arguments ?? {});
        return { content: [{ type: "text", text }] };
      } catch (error) {
        return { content: [{ type: "text", text: error.message }], isError: true };
      }
    default:
      return undefined;
  }
}

function send(message) {
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
}

readline.createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    send({ id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  if (request.id === undefined) return;
  const result = handle(request);
  if (result === undefined) {
    send({ id: request.id, error: { code: -32601, message: `Method not found: ${request.method}` } });
    return;
  }
  send({ id: request.id, result });
});
