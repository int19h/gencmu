// The local CI command (tools/ci.js) and its reader of the CI workflow
// (tools/ci-workflow.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readYaml, workflowChains } from "../../../tools/ci-workflow.js";
import { exitCode, runChains, selectChains, SHARED_COMMAND, STEP_PROGRAMS, stepEnvironment, summary, threadLimits } from "../../../tools/ci.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const workflow = fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8");

const step = (name, run, more = {}) => ({ name, run, directory: ".", pipefail: false, env: {}, ...more });
const chain = (name, steps, toolchains = []) => ({ name, job: name, steps, toolchains });

/** Runs chains in a new folder, and removes it after the test. */
function start(t, chains, options = {}) {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-ci-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  return { out, ...runChains(chains, { jobs: 2, threads: () => 1, out, root: out, env: process.env, ...options }) };
}

const outcomes = (results) => results.map(({ chain, step, outcome }) => `${chain} ${step}: ${outcome}`);

// This test reads the workflow by lines, apart from the reader under test.
test("the command runs every step that the CI workflow names", () => {
  const expected = new Map();
  let job;
  for (const line of workflow.slice(workflow.indexOf("\njobs:")).split("\n")) {
    const name = /^ {2}([\w-]+):$/.exec(line)?.[1];
    if (name) expected.set(job = name, []);
    const named = /^ {6}- name: (.*)$/.exec(line)?.[1];
    if (named) expected.get(job).push(named);
  }
  const chains = workflowChains(workflow);
  assert.deepEqual([...new Set(chains.map((each) => each.job))], [...expected.keys()]);
  for (const [name, steps] of expected) {
    const run = new Set(chains.filter((each) => each.job === name).flatMap((each) => each.steps.map((one) => one.name)));
    assert.deepEqual([...run].sort(), steps.sort(), name);
  }
  assert.equal(workflow.match(/^ +(- )?run: /gm).length, [...expected.values()].flat().length, "every command has a name");
  for (const name of Object.keys(STEP_PROGRAMS)) {
    assert.ok([...expected.values()].flat().includes(name), `STEP_PROGRAMS names a step that is not in the workflow: ${name}`);
  }
  const sharing = chains.filter((each) => each.steps.some((one) => one.run === SHARED_COMMAND));
  assert.ok(sharing.length >= 2, `fewer than two chains run ${SHARED_COMMAND}`);
});

test("transition CI compares every sample part and runs full refgram in part 5", () => {
  const chains = workflowChains(workflow).filter(({ job }) => job === "transition");
  const compare = "node tools/transition/corpus-compare.js tests/corpus tests/corpus-extra";
  const accepted = "--accepted tests/corpus-differences.json";
  assert.equal(chains.length, 5);
  for (const [index, { steps }] of chains.entries()) {
    const part = index + 1;
    const expected = [
      step("Sampled corpus comparison", `${compare} --pipelines paired ${accepted} --step 20 --max-chars 600 --part ${part}/5`),
    ];
    if (part === 5) expected.push(step("Full Eberban refgram corpus comparison", `${compare} --pipelines eberban/refgram ${accepted} --workers 4`));
    assert.deepEqual(steps.filter(({ run }) => run.startsWith(compare)), expected);
    assert.equal(steps.some(({ name }) => name === "Cutover driver checks"), part === 1);
  }
});

const smallWorkflow = (stepText, matrix = "[\"1.75\", stable]") => `
jobs:
  rust:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        # A comment.
        rust: ${matrix}
    defaults:
      run:
        working-directory: lib/rust
    steps:
      - uses: dtolnay/rust-toolchain@abc # v1
        with:
          toolchain: \${{ matrix.rust }}
${stepText}
`;

test("a job becomes one chain for each matrix value", () => {
  const chains = workflowChains(smallWorkflow(`
      - name: Both
        env:
          LEVEL: "3"
        run: |
          echo \${{ matrix.rust }}

            echo indented
      - name: One
        if: matrix.rust == 'stable'
        shell: bash
        working-directory: tests
        run: 'echo "it''s"'`));
  const both = (version) => step("Both", `echo ${version}\n\n  echo indented\n`, { directory: "lib/rust", env: { LEVEL: "3" } });
  assert.deepEqual(chains, [
    { name: "rust-1.75", job: "rust", toolchains: [{ tool: "rust", version: "1.75" }], steps: [both("1.75")] },
    {
      name: "rust-stable", job: "rust", toolchains: [{ tool: "rust", version: "stable" }],
      steps: [both("stable"), step("One", 'echo "it\'s"', { directory: "tests", pipefail: true })],
    },
  ]);
});

test("a workflow form that the command cannot follow is an error", () => {
  const cases = [
    ["      - name: A\n        run: echo\n        continue-on-error: true", /unknown key continue-on-error/],
    ["      - name: A\n        run: echo ${{ github.sha }}", /cannot expand/],
    ["      - name: A\n        run: |\n          echo ${{ matrix.rust == 'stable' &&\n            github.ref }}", /cannot expand/],
    ["      - uses: actions/setup-go@v1\n        with:\n          go-version: stable\n          cache: ${{ matrix.rust == 'stable' }}", /cannot expand/],
    ["      - name: A\n        run: test \"$GITHUB_EVENT_NAME\" = push", /does not set GITHUB_EVENT_NAME/],
    ["      - name: A\n        run: |\n          echo\n          echo ${CI:-}", /does not set CI/],
    ["      - name: A\n        env:\n          B: $RUNNER_TEMP_X\n        run: echo", /does not set RUNNER_TEMP_X/],
    ["      - name: A\n        if: always()\n        run: echo", /unknown condition/],
    ["      - uses: actions/setup-java@v1", /unknown action/],
    ["      - run: echo", /needs a name/],
    ["      - name: A\n        run: >\n          echo", /unknown YAML form/],
    ["      - name: A\n          run: echo", /unknown YAML form/],
    ["      - name: A\n        env:\n          B: ${{ matrix.rust }}\n        run: echo", /cannot expand/],
    ["      - uses: actions/checkout@v1\n        env:\n          B: 1", /unknown key env/],
    ["      - uses: actions/checkout@v1\n        with:\n          ref: main", /unknown key ref/],
  ];
  for (const [text, message] of cases) assert.throws(() => workflowChains(smallWorkflow(text)), message);
  const mutations = [
    [/^jobs:/m, "env:\n  B: 1\njobs:", /the workflow: unknown key env/],
    [/^ {4}defaults:/m, "    env:\n      B: 1\n    defaults:", /job rust: unknown key env/],
    [/^ {4}defaults:/m, "    defaults:\n      other: 1", /job rust: unknown key other/],
    [/^ {6}run:/m, "      run:\n        shell: bash", /job rust: unknown key shell/],
    [/^ {6}matrix:/m, "      max-parallel: 1\n      matrix:", /job rust: unknown key max-parallel/],
    [/^ {6}matrix:/m, "      matrix:\n        include:\n          - rust: beta", /exactly one list/],
    [/working-directory: .*/, "working-directory: ${{ matrix.rust }}", /cannot expand/],
  ];
  const good = smallWorkflow("      - name: A\n        run: node tools/ci.js $RUNNER_TEMP $GENCMU_CI_X");
  assert.equal(workflowChains(good).length, 2);
  for (const [place, text, message] of mutations) assert.throws(() => workflowChains(good.replace(place, () => text)), message);
  assert.throws(() => readYaml("a: 1\nb: {c: 2}\n"), /line 2/);
});

test("chains are chosen by name or by job, with the longest jobs first", () => {
  const chains = [chain("types", []), { ...chain("go-1.22", []), job: "go" }, { ...chain("go-stable", []), job: "go" }, chain("corpus", [])];
  const names = (only) => selectChains(chains, only).map((each) => each.name);
  assert.deepEqual(names([]), ["corpus", "go-1.22", "go-stable", "types"]);
  assert.deepEqual(names(["go"]), ["go-1.22", "go-stable"]);
  assert.deepEqual(names(["types", "go-stable"]), ["go-stable", "types"]);
  assert.throws(() => names(["perl"]), /named perl/);
});

test("the smallest thread limit holds", () => {
  const limits = (threads) => threadLimits(threads, step("a", "", { env: { GENCMU_CORPUS_WORKERS: "3" } }), { GOMAXPROCS: "2" });
  assert.equal(limits(4).GENCMU_CORPUS_WORKERS, "3");
  assert.equal(limits(1).GENCMU_CORPUS_WORKERS, "1");
  assert.equal(limits(4).GOMAXPROCS, "2");
  assert.equal(limits(4).CARGO_BUILD_JOBS, "4");
});

test("the caller's project switches do not reach a step", async (t) => {
  const own = { PATH: "p", GENCMU_CORPUS_PIPELINE: "lojban/cll", GENCMU_FAULTS_WRITE: "1", RUST_TEST_THREADS: "2" };
  assert.deepEqual(stepEnvironment(own), { PATH: "p", RUST_TEST_THREADS: "2" });

  const show = 'echo "$GENCMU_CORPUS $GENCMU_CORPUS_PIPELINE $GENCMU_CORPUS_WORKERS" > seen';
  const { out, done } = start(t, [chain("a", [step("one", show, { env: { GENCMU_CORPUS: "full" } })])], {
    threads: () => 4, env: { ...process.env, GENCMU_CORPUS_PIPELINE: "lojban/cll", GENCMU_CORPUS_WORKERS: "2" },
  });
  await done;
  assert.equal(fs.readFileSync(path.join(out, "seen"), "utf8"), "full  2\n");
});

test("at most the given number of chains run at once, each in order", async (t) => {
  // Each chain waits until the other one of its pair is there.
  const meet = (own, other) => `touch ${own}; for i in $(seq 100); do test -e ${other} && exit 0; sleep 0.1; done; exit 1`;
  const pair = [
    chain("a", [step("one", "echo a1 >> order"), step("two", meet("a", "b")), step("three", "echo a3 >> order")]),
    chain("b", [step("one", meet("b", "a"))]),
  ];
  const parallel = start(t, pair);
  assert.equal(exitCode(await parallel.done), 0);
  assert.equal(fs.readFileSync(path.join(parallel.out, "order"), "utf8"), "a1\na3\n");

  const alone = ["a", "b", "c"].map((name) => chain(name, [step("one", "mkdir lock && sleep 0.1 && rmdir lock")]));
  assert.equal(exitCode(await start(t, alone, { jobs: 1 }).done), 0);
});

test("a failed step ends its chain and fails the run", async (t) => {
  const reported = [];
  const { out, done } = start(t, [
    chain("bad", [step("before", "true"), step("breaks", "echo reason; false; true"), step("after", "true")]),
    chain("pipe", [step("quiet", "false | true"), step("strict", "false | true", { pipefail: true })]),
    chain("good", [step("runs", "true")]),
  ], { report: (result) => reported.push(result) });
  const results = await done;
  assert.deepEqual(outcomes(results), [
    "bad before: passed", "bad breaks: failed", "bad after: not run",
    "pipe quiet: passed", "pipe strict: failed",
    "good runs: passed",
  ]);
  assert.equal(reported.length, results.length);
  assert.equal(exitCode(results), 1);
  assert.equal(results[1].note, path.join(out, "bad", "logs", "2-breaks.log"));
  assert.match(fs.readFileSync(results[1].note, "utf8"), /^reason$/m);
  assert.match(summary(results), /failed +0:00 +bad +breaks +\/.*2-breaks\.log\n/);
  assert.match(summary(results), /Steps: 3 passed, 2 failed, 1 not run\. Some steps did not run to the end\.\n$/);
});

test("a missing toolchain and a step left out are skipped, never passed", async (t) => {
  const { out, done } = start(t, [
    chain("old", [step("one", "true"), step("two", "false")], [{ tool: "node", version: "9999" }]),
    chain("part", [step("slow", "false"), step("fast", "true")]),
  ], { skipSteps: ["slow"] });
  const results = await done;
  assert.deepEqual(outcomes(results), ["old one: skipped", "old two: skipped", "part slow: skipped", "part fast: passed"]);
  assert.deepEqual(fs.readdirSync(path.join(out, "old", "logs")), []);
  assert.match(results[0].note, /^Node 9999 .* is not installed$/);
  assert.match(summary(results), /Steps: 1 passed, 3 skipped\./);
  assert.equal(exitCode(results), 0);
});

test("chains share one install of the JavaScript dependencies", async (t) => {
  const install = step("install", "npm ci");
  const fake = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-ci-npm-"));
  t.after(() => fs.rmSync(fake, { recursive: true, force: true }));
  fs.writeFileSync(path.join(fake, "npm"), "#!/bin/sh\necho run >> installs\nsleep 0.2\n", { mode: 0o755 });
  const { out, done } = start(t, [
    chain("a", [install, step("use", "cat installs")]), chain("b", [install, step("use", "cat installs")]),
  ], { env: { ...process.env, PATH: `${fake}${path.delimiter}${process.env.PATH}` } });
  const results = await done;
  assert.equal(exitCode(results), 0);
  assert.deepEqual(results.map(({ note }) => note), ["", "", "ran once, in a", ""]);
  assert.equal(fs.readFileSync(path.join(out, "installs"), "utf8"), "run\n");
});

test("a stop ends every child process", async (t) => {
  const { out, done, stop } = start(t, [
    chain("a", [step("waits", "sleep 300 & echo $! > pid.new; mv pid.new pid; wait"), step("after", "true")]),
    chain("b", [step("one", "true")]),
  ], { jobs: 1 });
  const file = path.join(out, "pid");
  while (!fs.existsSync(file)) await new Promise((resolve) => setTimeout(resolve, 20));
  await stop();
  const results = await done;
  assert.deepEqual(outcomes(results), ["a waits: stopped", "a after: not run", "b one: not run"]);
  assert.equal(exitCode(results), 1);
  assert.throws(() => process.kill(Number(fs.readFileSync(file, "utf8")), 0), { code: "ESRCH" });
});

test("a stop before the first step starts no chain", async (t) => {
  const { out, done, stop } = start(t, [chain("a", [step("one", "touch ran")]), chain("b", [step("one", "touch ran")])]);
  await stop();
  assert.deepEqual(outcomes(await done), ["a one: not run", "b one: not run"]);
  assert.deepEqual(fs.readdirSync(out), []);
});
