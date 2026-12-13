const { spawn, spawnSync, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const defaultFeature =
  "Add text utilities to the textkit module in package com.playground.textkit: " +
  'Slugifier.slugify(String) turns "Hello, World!" into "hello-world"; ' +
  "WordCounter.count(String) counts words separated by whitespace and returns 0 for null or blank text; " +
  "Truncator.truncate(String text, int max) returns the text unchanged when it fits, otherwise cuts it and " +
  'appends "..." so the result is exactly max characters long, and rejects max below 3.';

const planSchema = {
  type: "object",
  properties: {
    tasks: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: {
        type: "object",
        properties: {
          id: { type: "string" },
          title: { type: "string" },
          instructions: { type: "string" },
          files: { type: "array", items: { type: "string" }, minItems: 1 },
        },
        required: ["id", "title", "instructions", "files"],
      },
    },
  },
  required: ["tasks"],
};

const reviewerCommands = ["git diff", "git log", "git status", "git ls-files", "git rev-parse", "git merge-base", "mvn -q test -f"];

function normalize(file) {
  return file.replace(/\\/g, "/").replace(/^\.\//, "");
}

function parsePlan(stdout) {
  const output = JSON.parse(stdout);
  if (output.is_error) throw new Error(`Planner failed: ${output.result ?? output.subtype}`);
  let plan = output.structured_output;
  if (!plan && output.result) {
    try {
      plan = JSON.parse(output.result);
    } catch {
      plan = undefined;
    }
  }
  if (!plan || !Array.isArray(plan.tasks)) {
    throw new Error(`Planner returned no plan: ${String(output.result).slice(0, 300)}`);
  }
  return plan;
}

function validatePlan(plan, module) {
  const errors = [];
  const owners = new Map();
  const ids = new Set();
  if (plan.tasks.length < 2 || plan.tasks.length > 5) errors.push(`expected 2 to 5 tasks, got ${plan.tasks.length}`);
  for (const task of plan.tasks) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(task.id)) errors.push(`invalid task id "${task.id}"`);
    if (ids.has(task.id)) errors.push(`duplicate task id "${task.id}"`);
    ids.add(task.id);
    for (const file of task.files.map(normalize)) {
      if (!file.startsWith(`${module}/`) || file.split("/").includes("..")) {
        errors.push(`${task.id}: file outside the module: ${file}`);
      }
      if (owners.has(file)) errors.push(`${file} is owned by both ${owners.get(file)} and ${task.id}`);
      owners.set(file, task.id);
    }
  }
  return errors;
}

function changedFiles(cwd) {
  return git(cwd, "status", "--porcelain", "--untracked-files=all")
    .split("\n")
    .filter(Boolean)
    .map((line) => normalize(line.slice(3)));
}

function git(cwd, ...args) {
  return execFileSync("git", ["-c", "core.longpaths=true", ...args], { cwd, encoding: "utf8" }).trimEnd();
}

function claude(cwd, prompt, args) {
  return new Promise((resolve) => {
    const child = spawn("claude", ["-p", ...args], { cwd });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (data) => (stdout += data));
    child.stderr.on("data", (data) => (stderr += data));
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(prompt);
  });
}

function log(message) {
  console.error(`[${new Date().toLocaleTimeString()}] ${message}`);
}

function pomPath(dir, module) {
  return normalize(path.join(dir, module, "pom.xml"));
}

function agentInstructions(repo, name) {
  return fs.readFileSync(path.join(repo, ".claude", "agents", `${name}.md`), "utf8").replace(/^---[\s\S]*?---\s*/, "");
}

async function askPlanner(repo, feature, module, budget) {
  const result = await claude(repo, `Feature: ${feature}\nModule: ${module}`, [
    "--append-system-prompt", agentInstructions(repo, "planner"),
    "--output-format", "json",
    "--json-schema", JSON.stringify(planSchema),
    "--permission-mode", "dontAsk",
    "--allowedTools", "Read", "Glob", "Grep",
    "--max-budget-usd", budget,
  ]);
  return parsePlan(result.stdout);
}

async function plan(repo, feature, module, budget) {
  log("planner: splitting the feature");
  let tasks;
  try {
    tasks = await askPlanner(repo, feature, module, budget);
  } catch (error) {
    log(`planner: ${firstLine(error)}, retrying once`);
    tasks = await askPlanner(repo, feature, module, budget);
  }
  const errors = validatePlan(tasks, module);
  if (errors.length) throw new Error(`Invalid plan:\n- ${errors.join("\n- ")}`);
  return tasks.tasks.map((task) => ({ ...task, files: task.files.map(normalize) }));
}

async function work(repo, base, run, module, task, budget) {
  const branch = `plan/${run}/${task.id}`;
  const dir = path.join(repo, ".worktrees", `${run}-${task.id}`);
  try {
    return await build(repo, base, module, task, budget, branch, dir);
  } catch (error) {
    const status = `failed: ${firstLine(error)}`;
    log(`worker ${task.id}: ${status}`);
    return { task, branch, dir, status, report: "" };
  }
}

function firstLine(error) {
  return error.message.split("\n")[0];
}

function removeWorktree(repo, dir) {
  try {
    git(repo, "worktree", "remove", "--force", dir);
  } catch (error) {
    log(`could not remove ${dir}: ${firstLine(error)}`);
  }
}

async function build(repo, base, module, task, budget, branch, dir) {
  git(repo, "worktree", "add", "-q", "-b", branch, dir, base);
  log(`worker ${task.id}: started in ${dir}`);

  const prompt =
    `Task: ${task.title}\n\n${task.instructions}\n\n` +
    `Files you own:\n${task.files.map((file) => `- ${file}`).join("\n")}\n\n` +
    `Test command: mvn -q test -f "${pomPath(dir, module)}"`;
  const result = await claude(dir, prompt, [
    "--agent", "worker",
    "--permission-mode", "dontAsk",
    "--allowedTools", "Read", "Glob", "Grep", "Edit", "Write",
    "Bash(mvn -q test -f *)", "PowerShell(mvn -q test -f *)",
    "--max-budget-usd", budget,
  ]);

  const changed = changedFiles(dir);
  const outside = changed.filter((file) => !task.files.includes(file));
  let status;
  if (result.code !== 0) status = `failed: agent exited with ${result.code}`;
  else if (!changed.length) status = "failed: no changes";
  else if (outside.length) status = `rejected: changed files it does not own: ${outside.join(", ")}`;
  else {
    git(dir, "add", "-A");
    git(dir, "commit", "-q", "-m", `${task.id}: ${task.title}`);
    removeWorktree(repo, dir);
    status = "committed";
  }
  log(`worker ${task.id}: ${status}`);
  return { task, branch, dir, status, report: result.stdout.trim() };
}

function integrate(repo, base, run, results) {
  const branch = `plan/${run}/integration`;
  const dir = path.join(repo, ".worktrees", `${run}-integration`);
  git(repo, "worktree", "add", "-q", "-b", branch, dir, base);
  for (const result of results.filter((r) => r.status === "committed")) {
    try {
      git(dir, "merge", "-q", "--no-ff", "-m", `Merge ${result.branch}`, result.branch);
      result.merged = true;
    } catch {
      git(dir, "merge", "--abort");
      result.status = "merge conflict";
    }
  }
  return { branch, dir };
}

function runTests(dir, module) {
  const result = spawnSync("mvn test", { cwd: path.join(dir, module), shell: true, encoding: "utf8" });
  const summary = (result.stdout.match(/Tests run: \d+, Failures: \d+, Errors: \d+, Skipped: \d+(?!,)/g) ?? []).pop();
  return { passed: result.status === 0, summary: summary ?? "no test summary found" };
}

async function review(dir, base, module, budget) {
  log("reviewer: checking the merged result");
  const prompt =
    `Review the changes on this branch against ${base}. ` +
    `Run the tests with exactly: mvn -q test -f "${pomPath(dir, module)}"`;
  const result = await claude(dir, prompt, [
    "--agent", "pr-reviewer",
    "--permission-mode", "dontAsk",
    "--allowedTools", "Read", "Glob", "Grep",
    ...reviewerCommands.flatMap((command) => [`Bash(${command} *)`, `PowerShell(${command} *)`]),
    "--max-budget-usd", budget,
  ]);
  return result.stdout.trim();
}

async function main() {
  const feature = process.argv[2] || defaultFeature;
  const module = normalize(process.argv[3] || "planner-workers/textkit");
  const budget = process.argv[4] || "1.00";
  const repo = git(process.cwd(), "rev-parse", "--show-toplevel");
  const base = git(repo, "branch", "--show-current");
  if (git(repo, "status", "--porcelain")) throw new Error("Working tree is not clean. Commit or stash first.");
  const run = new Date().toISOString().replace(/\D/g, "").slice(0, 14);

  const tasks = await plan(repo, feature, module, budget);
  tasks.forEach((task) => log(`plan: ${task.id} -> ${task.files.join(", ")}`));

  const results = await Promise.all(tasks.map((task) => work(repo, base, run, module, task, budget)));
  const integration = integrate(repo, base, run, results);
  const tests = runTests(integration.dir, module);
  log(`tests: ${tests.passed ? "PASS" : "FAIL"} ${tests.summary}`);
  const verdict = await review(integration.dir, base, module, budget);

  console.log(`## Tasks\n`);
  results.forEach((r) => console.log(`- ${r.task.id}: ${r.status}${r.merged ? ", merged" : ""}`));
  console.log(`\n## Tests\n\n${tests.passed ? "PASS" : "FAIL"}: ${tests.summary}`);
  console.log(`\n## Review\n\n${verdict}`);
  console.log(`\n## Result\n\nBranch ${integration.branch} in ${integration.dir}`);
  console.log(`\nClean up:\n  git worktree remove --force "${integration.dir}"`);
  results.filter((r) => r.status !== "committed" && !r.merged).forEach((r) => console.log(`  git worktree remove --force "${r.dir}"`));
  console.log(`  git branch -D ${[integration.branch, ...results.map((r) => r.branch)].join(" ")}`);
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}

module.exports = { parsePlan, validatePlan, normalize };
