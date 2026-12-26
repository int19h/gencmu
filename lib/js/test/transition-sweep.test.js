import assert from "node:assert/strict";
import test from "node:test";
import { coverBatch, parseSweepArgs, planPart, runPart } from "../../../tools/transition/sweep.js";

test("the parts cover each planned batch exactly once", () => {
  for (const total of [0, 1, 29, 30, 31, 60, 61, 274]) {
    const expected = Array.from({ length: Math.ceil(total / 30) }, (_, i) => 30 * i);
    for (let n = 1; n <= 9; n++) {
      const parts = Array.from({ length: n }, (_, i) => planPart(total, 30, i + 1, n));
      assert.deepEqual(parts.flat().sort((a, b) => a - b), expected);
      for (const [i, starts] of parts.entries()) {
        assert.deepEqual(starts, expected.filter((_, batch) => batch % n === i));
      }
    }
  }
  assert.deepEqual(planPart(91, 5, 3, 6), [10, 40, 70]);
});

function fixture(total, timeoutAtZero = false) {
  return (_suite, start, count) => timeoutAtZero && start === 0 && count === 30 ? null
    : { start, total, cases: Math.min(count, total - start) };
}

test("a split counts its contiguous leaves under the original start", () => {
  const requests = [];
  const summary = runPart("engine", 1, 1, (suite, start, count) => {
    requests.push([start, count]);
    return fixture(31, true)(suite, start, count);
  });
  assert.deepEqual(requests, [[0, 1], [0, 30], [0, 15], [15, 15], [30, 1]]);
  assert.deepEqual(summary, { part: "1/1", suite: "engine", total: 31, starts: [0, 30], cases: 31 });
  assert.deepEqual(coverBatch("engine", 0, 30, fixture(16, true)), { start: 0, total: 16, cases: 16 });
  assert.deepEqual(coverBatch("engine", 0, 30, fixture(14, true)), { start: 0, total: 14, cases: 14 });
});

test("an empty part reports discovery without counting it as coverage", () => {
  assert.deepEqual(runPart("written", 5, 5, fixture(5)),
    { part: "5/5", suite: "written", total: 5, starts: [], cases: 0 });
});

test("coverage rejects inconsistent totals, missing leaves and duplicate starts", () => {
  for (const [right, message] of [
    [{ start: 15, cases: 15, total: 31 }, /inconsistent total/],
    [undefined, /incomplete coverage/],
    [{ start: 0, cases: 15, total: 30 }, /incomplete coverage/],
    [{ start: 15, cases: 14, total: 30 }, /incomplete coverage/],
  ]) {
    assert.throws(() => coverBatch("engine", 0, 30, (suite, start, count) =>
      start === 15 ? right : fixture(30, true)(suite, start, count)), message);
  }
  assert.throws(() => coverBatch("engine", 0, 1, () => null), /incomplete coverage/);
  assert.throws(() => coverBatch("engine", 0, 1, () => { throw new Error("child failed"); }), /child failed/);
});

test("part syntax rejects invalid numbers, suite lists, slice arguments and mutation windows", () => {
  for (const args of [
    ["--part"], ["--part", "0/5"], ["--part", "1/0"], ["--part", "1.5/5"], ["--part", "1/5.0"],
    ["--part", "2/1"], ["--part", "1/9007199254740992"], ["--part", "01/3"], ["--part", "1/3\n"],
    ["--part", "1/3", "engine", "engine"], ["--part", "1/3", "other"], ["--part", "1/3", "engine", "0"],
    ["engine", "0", "1", "--part"],
  ]) assert.throws(() => parseSweepArgs(args, {}));
  assert.throws(() => parseSweepArgs(["--part", "1/2"], { GENCMU_DIFFERENTIAL_MUTATION_START: "0" }), /mutation window/);
  assert.throws(() => parseSweepArgs(["--part", "1/2"], { GENCMU_DIFFERENTIAL_MUTATION_COUNT: "1" }), /mutation window/);
  assert.deepEqual(parseSweepArgs(["--part", "3/5", "written"], {}),
    { part: { k: 3, n: 5 }, names: ["written"] });
});

test("positional invocations keep their whole-suite and slice defaults", () => {
  const { runs } = parseSweepArgs([], {});
  assert.deepEqual(runs.map(run => run.name), ["engine", "notation", "matrix", "catalog", "written"]);
  assert.ok(runs.every(run => run.whole && run.start === 0));
  assert.deepEqual(parseSweepArgs(["matrix"], {}).runs, [{ name: "matrix", start: 0, count: 120, whole: true }]);
  assert.deepEqual(parseSweepArgs(["engine", "30"], {}).runs, [{ name: "engine", start: 30, count: 30, whole: false }]);
  assert.deepEqual(parseSweepArgs(["written", "90", "1"], {}).runs, [{ name: "written", start: 90, count: 1, whole: false }]);
});
