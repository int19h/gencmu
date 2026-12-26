import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const suites = {
  engine: { file: "test/transition-differential.test.js", size: 30, limit: 120 },
  notation: { file: "test/transition-differential.test.js", size: 30, limit: 120 },
  matrix: { file: "test/transition-context-matrix.test.js", size: 120, limit: 300 },
  catalog: { file: "test/transition-translator.test.js", size: 50, limit: 75,
    pattern: "^(?:§9\\.3 order )?(?:engine|notation)/.*\\.json$" },
  written: { file: "test/transition-translator.test.js", size: 5, limit: 10,
    pattern: "^each written migration has format 50 source or an expected source error$" },
};
const packageDirectory = fileURLToPath(new URL("../../lib/js/", import.meta.url));

function checkBatch(suite, start, count) {
  assert.ok(Object.hasOwn(suites, suite), "use engine, notation, matrix, catalog or written");
  assert.ok(Number.isSafeInteger(start) && start >= 0, "use a nonnegative case index");
  assert.ok(Number.isSafeInteger(count) && count >= 1 && count <= suites[suite].limit,
    `use a batch size from 1 through ${suites[suite].limit}`);
}

export function transitionBatch() {
  const request = process.env.GENCMU_TRANSITION_BATCH;
  if (request === undefined) return;
  const [suite, start, count] = JSON.parse(request);
  checkBatch(suite, start, count);
  return { suite, start, count };
}

function readBatch(suite, start, count) {
  const options = suites[suite];
  const selection = options.pattern ? [`--test-name-pattern=${options.pattern}`] : [];
  const result = spawnSync(process.execPath, ["--max-old-space-size=2048", "--test", "--test-isolation=none",
    "--test-reporter=spec", ...selection, options.file], {
    cwd: packageDirectory,
    env: { ...process.env, GENCMU_TRANSITION_BATCH: JSON.stringify([suite, start, count]) },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 16 * 1024 * 1024,
    timeout: 180_000,
    killSignal: "SIGKILL",
  });
  process.stdout.write(result.stdout ?? "");
  if (result.error?.code === "ETIMEDOUT" && count > 1) return null;
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${suite} batch ${start} ${count} failed (${result.signal ?? result.status})`);
  const line = result.stdout.split("\n").find(line => line.startsWith('{"differential":'));
  assert.ok(line, "the batch did not report its coverage");
  const { total, cases } = JSON.parse(line);
  assert.ok(Number.isSafeInteger(total) && cases === Math.min(count, total - start) && cases > 0,
    `incomplete coverage for ${suite} batch ${start} ${count}`);
  const passed = /^ℹ pass (\d+)$/m.exec(result.stdout);
  const expectedTests = suite === "matrix" ? cases + 1 : suite === "catalog" ? cases : 1;
  assert.equal(Number(passed?.[1]), expectedTests, "the batch did not run every selected test");
  return { start, total, cases };
}

export function coverBatch(suite, start, count, read = readBatch, total) {
  const result = read(suite, start, count);
  if (result === null && count > 1) {
    const left = Math.floor(count / 2);
    console.log(`Split timed-out ${suite} batch ${start} ${count}`);
    const first = coverBatch(suite, start, left, read, total);
    const right = Math.min(count - left, first.total - start - left);
    if (right <= 0) return first;
    const second = coverBatch(suite, start + left, right, read, first.total);
    return { start, total: first.total, cases: first.cases + second.cases };
  }
  assert.ok(result && result.start === start && Number.isSafeInteger(result.total) &&
    result.cases > 0 && result.cases === Math.min(count, result.total - start),
  `incomplete coverage for ${suite} batch ${start} ${count}`);
  assert.ok(total === undefined || result.total === total, `inconsistent total for ${suite} batch ${start}`);
  return result;
}

export function planPart(total, size, k, n) {
  assert.ok(Number.isSafeInteger(total) && total >= 0 && Number.isSafeInteger(size) && size > 0,
    "use a nonnegative total and a positive batch size");
  assert.ok(Number.isSafeInteger(k) && Number.isSafeInteger(n) && k >= 1 && k <= n, "use 1 ≤ K ≤ N");
  const starts = [];
  for (let batch = k - 1; batch < Math.ceil(total / size); batch += n) starts.push(batch * size);
  return starts;
}

export function runPart(suite, k, n, read = readBatch) {
  const { total } = coverBatch(suite, 0, 1, read);
  const { size } = suites[suite];
  const starts = planPart(total, size, k, n);
  let cases = 0;
  for (const start of starts) {
    cases += coverBatch(suite, start, Math.min(size, total - start), read, total).cases;
  }
  return { part: `${k}/${n}`, suite, total, starts, cases };
}

export function parseSweepArgs(args, env = process.env) {
  if (args[0] === "--part") {
    const [option, part, ...selected] = args;
    const match = /^([1-9][0-9]*)\/([1-9][0-9]*)$/u.exec(part ?? "");
    assert.ok(match, `use ${option} K/N [SUITE...]`);
    const [, first, last] = match;
    const k = Number(first), n = Number(last);
    assert.ok(Number.isSafeInteger(k) && Number.isSafeInteger(n) && k <= n, "use 1 ≤ K ≤ N");
    const names = selected.length ? selected : Object.keys(suites);
    assert.ok(names.every(name => Object.hasOwn(suites, name)) && new Set(names).size === names.length,
      "select distinct suites in part mode");
    assert.ok(env.GENCMU_DIFFERENTIAL_MUTATION_COUNT === undefined && env.GENCMU_DIFFERENTIAL_MUTATION_START === undefined,
      "mutation windows require a single shared fixture slice");
    return { part: { k, n }, names };
  }
  const [suite, first, size, ...rest] = args;
  assert.ok(!rest.length, "usage: sweep.js [SUITE [START [COUNT]]]");
  const runs = (suite ? [suite] : Object.keys(suites)).map(name => {
    const count = size === undefined ? suites[name]?.size : Number(size);
    const start = first === undefined ? 0 : Number(first);
    checkBatch(name, start, count);
    if (env.GENCMU_DIFFERENTIAL_MUTATION_COUNT !== undefined) {
      assert.ok((name === "engine" || name === "notation") && first !== undefined && count === 1,
        "select one shared fixture for a mutation window");
    }
    return { name, start, count, whole: first === undefined };
  });
  return { runs };
}

function main(args) {
  const request = parseSweepArgs(args);
  if (request.part) {
    const { k, n } = request.part;
    for (const name of request.names) console.log(JSON.stringify(runPart(name, k, n)));
    return;
  }
  for (const { name, start, count, whole } of request.runs) {
    const { total } = coverBatch(name, start, count);
    if (whole) {
      for (let next = count; next < total; next += count) {
        coverBatch(name, next, Math.min(count, total - next), readBatch, total);
      }
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
