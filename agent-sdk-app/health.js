import { createSdkMcpServer, query, tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { createPolicy, saveReport } from "./policy.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const autoApprove = process.argv.includes("--yes");

const prompt = `Check the health of every POC in this repo.
1. List the POCs.
2. Run the tests of every POC, one at a time.
3. Save one Markdown report with save_report: a table with POC, tests (PASS, FAIL or none), and a short note on any failure, then one line with the totals.
Reply with the totals and where the report was saved.`;

const systemPrompt = `You check the health of a repo of POCs. You can only use the tools you are given.
Report only what the tools return. Never guess a test result.`;

const report = createSdkMcpServer({
  name: "report",
  version: "1.0.0",
  alwaysLoad: true,
  tools: [
    tool(
      "save_report",
      "Saves the health report as a Markdown file and returns its path.",
      { markdown: z.string().describe("The full report in Markdown") },
      async ({ markdown }) => {
        const file = saveReport(path.join(here, "reports"), markdown);
        return { content: [{ type: "text", text: `Saved ${path.relative(repo, file)}` }] };
      },
    ),
  ],
});

async function confirm(question) {
  if (autoApprove) return true;
  if (!process.stdin.isTTY) return false;
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await terminal.question(`${question} [y/N] `);
  terminal.close();
  return answer.trim().toLowerCase() === "y";
}

const options = {
  cwd: repo,
  settingSources: [],
  tools: [],
  systemPrompt,
  mcpServers: {
    playground: {
      type: "stdio",
      command: "node",
      args: [path.join(repo, "mcp-server", "server.js")],
      timeout: 600000,
      alwaysLoad: true,
    },
    report,
  },
  canUseTool: createPolicy(confirm),
  permissionMode: "default",
  maxTurns: 40,
};

for await (const message of query({ prompt, options })) {
  if (message.type === "assistant") {
    for (const block of message.message.content) {
      if (block.type === "tool_use") {
        console.log(`-> ${block.name.replace(/^mcp__/, "")} ${JSON.stringify(block.input).slice(0, 80)}`);
      }
    }
  }
  if (message.type === "result") {
    console.log(`\n${message.result ?? message.subtype}`);
    console.log(`\n${message.subtype}, ${message.num_turns} turns, $${message.total_cost_usd.toFixed(3)}`);
    if (message.subtype !== "success") process.exitCode = 1;
  }
}
