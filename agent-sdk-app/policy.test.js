import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createPolicy, saveReport, SAVE_REPORT } from "./policy.js";

const yes = async () => true;
const no = async () => false;

test("allows saving the report when the user confirms", async () => {
  const input = { markdown: "# Report\nall good" };
  assert.deepEqual(await createPolicy(yes)(SAVE_REPORT, input), { behavior: "allow", updatedInput: input });
});

test("denies saving the report when the user declines, and tells Claude what to do", async () => {
  const result = await createPolicy(no)(SAVE_REPORT, { markdown: "x" });
  assert.equal(result.behavior, "deny");
  assert.match(result.message, /Show the report in your reply/);
});

test("asks the user with the report size", async () => {
  let asked;
  await createPolicy(async (question) => ((asked = question), true))(SAVE_REPORT, { markdown: "a\nb\nc" });
  assert.match(asked, /3-line report/);
});

test("allows the read-only playground tools without asking", async () => {
  let asked = false;
  const policy = createPolicy(async () => ((asked = true), false));
  for (const name of ["mcp__playground__list_pocs", "mcp__playground__read_readme", "mcp__playground__run_tests"]) {
    assert.equal((await policy(name, { name: "x" })).behavior, "allow");
  }
  assert.equal(asked, false);
});

test("denies every other tool without asking", async () => {
  let asked = false;
  const policy = createPolicy(async () => ((asked = true), true));
  for (const name of ["Bash", "Write", "mcp__playground__delete_everything"]) {
    assert.equal((await policy(name, {})).behavior, "deny");
  }
  assert.equal(asked, false);
});

test("saves the report with a timestamp in the name", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "reports-"));
  const file = saveReport(dir, "# Report", new Date("2026-12-29T21:48:19Z"));
  assert.equal(path.basename(file), "health-20261229214819.md");
  assert.equal(readFileSync(file, "utf8"), "# Report");
});
