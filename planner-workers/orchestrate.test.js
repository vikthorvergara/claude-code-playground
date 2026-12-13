const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parsePlan, validatePlan, normalize } = require("./orchestrate");

const moduleDir = "planner-workers/textkit";
const main = `${moduleDir}/src/main/java/com/playground/textkit`;
const tests = `${moduleDir}/src/test/java/com/playground/textkit`;

function task(id, ...files) {
  return { id, title: id, instructions: "build it", files };
}

test("parsePlan reads structured_output", () => {
  const plan = { tasks: [task("a", "x")] };
  assert.deepEqual(parsePlan(JSON.stringify({ structured_output: plan })), plan);
});

test("parsePlan falls back to JSON in result", () => {
  const plan = { tasks: [task("a", "x")] };
  assert.deepEqual(parsePlan(JSON.stringify({ result: JSON.stringify(plan) })), plan);
});

test("parsePlan fails when there is no plan", () => {
  assert.throws(() => parsePlan(JSON.stringify({ result: "I could not plan this" })), /no plan/);
});

test("parsePlan fails when the planner errored", () => {
  assert.throws(() => parsePlan(JSON.stringify({ is_error: true, result: "budget exceeded" })), /budget exceeded/);
});

test("validatePlan accepts disjoint tasks inside the module", () => {
  const plan = {
    tasks: [
      task("slugifier", `${main}/Slugifier.java`, `${tests}/SlugifierTest.java`),
      task("word-counter", `${main}/WordCounter.java`, `${tests}/WordCounterTest.java`),
    ],
  };
  assert.deepEqual(validatePlan(plan, moduleDir), []);
});

test("validatePlan rejects a file owned by two tasks", () => {
  const plan = { tasks: [task("a", `${main}/Shared.java`), task("b", `${main}/Shared.java`)] };
  assert.match(validatePlan(plan, moduleDir).join(), /owned by both a and b/);
});

test("validatePlan treats backslash paths as the same file", () => {
  const plan = { tasks: [task("a", `${main}/Shared.java`), task("b", `${main}/Shared.java`.replace(/\//g, "\\"))] };
  assert.match(validatePlan(plan, moduleDir).join(), /owned by both/);
});

test("validatePlan rejects files outside the module", () => {
  const plan = { tasks: [task("a", "test-writer/pom.xml"), task("b", `${moduleDir}/../secret.txt`)] };
  const errors = validatePlan(plan, moduleDir);
  assert.equal(errors.length, 2);
});

test("validatePlan rejects bad and duplicate ids", () => {
  const plan = { tasks: [task("Bad Id", `${main}/A.java`), task("dup", `${main}/B.java`), task("dup", `${main}/C.java`)] };
  const errors = validatePlan(plan, moduleDir).join();
  assert.match(errors, /invalid task id "Bad Id"/);
  assert.match(errors, /duplicate task id "dup"/);
});

test("validatePlan rejects too few tasks", () => {
  assert.match(validatePlan({ tasks: [task("a", `${main}/A.java`)] }, moduleDir).join(), /expected 2 to 5/);
});

test("normalize turns Windows paths into repo paths", () => {
  assert.equal(normalize(".\\planner-workers\\textkit\\pom.xml"), "planner-workers/textkit/pom.xml");
});
