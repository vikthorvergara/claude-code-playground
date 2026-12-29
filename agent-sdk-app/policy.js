import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export const SAVE_REPORT = "mcp__report__save_report";
export const READ_ONLY = ["mcp__playground__list_pocs", "mcp__playground__read_readme", "mcp__playground__run_tests"];

export function createPolicy(confirm) {
  return async (toolName, input) => {
    if (READ_ONLY.includes(toolName)) {
      return { behavior: "allow", updatedInput: input };
    }
    if (toolName !== SAVE_REPORT) {
      return { behavior: "deny", message: `${toolName} is not allowed in this app.` };
    }
    const lines = String(input.markdown ?? "").split("\n").length;
    if (await confirm(`Save a ${lines}-line report to agent-sdk-app/reports?`)) {
      return { behavior: "allow", updatedInput: input };
    }
    return { behavior: "deny", message: "The user declined to save the report. Show the report in your reply instead." };
  };
}

export function saveReport(dir, markdown, now = new Date()) {
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `health-${now.toISOString().replace(/\D/g, "").slice(0, 14)}.md`);
  writeFileSync(file, markdown);
  return file;
}
