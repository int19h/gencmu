// The check of the linear-calls tests: that no function of the library, and
// no block of one, runs much more than four times as often on an input of
// four times the size. The counts are those of the precise coverage of V8.
// They are exact, and they need no count in the library, so they show a scan
// that `hooks.work` (src/testing.js) does not count. They do not show a scan
// inside a built-in function, such as `includes`.
//
// V8 counts a function exactly only where the coverage starts before the
// function first runs. So a test file imports this module before any module
// of the library.
import assert from "node:assert/strict";
import { Session } from "node:inspector";

const session = new Session();
session.connect();

/** @type {(method: string, params?: object) => any} */
function post(method, params) {
  let answer;
  session.post(/** @type {any} */ (method), params, (error, result) => {
    if (error) throw error;
    answer = result;
  });
  return answer;
}

post("Profiler.enable");
post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });

/**
 * The blocks of each function of the library that a call runs, with their
 * counts.
 * @param {() => unknown} call
 * @returns {Map<string, {place: string, ranges: {startOffset: number, endOffset: number, count: number}[]}>}
 */
function countedCalls(call) {
  post("Profiler.takePreciseCoverage");
  call();
  const functions = new Map();
  for (const { url, functions: found } of post("Profiler.takePreciseCoverage").result) {
    const at = url.indexOf("/lib/js/src/");
    if (at === -1) continue;
    const file = url.slice(at + 1);
    for (const { functionName, ranges } of found) functions.set(`${file}:${ranges[0].startOffset}`, { place: `${file} ${functionName || "(anonymous)"}`, ranges });
  }
  return functions;
}

/**
 * Asserts that no block of the library runs more than `factor` times as
 * often at 4n as at n. Only the call that `setup` returns is counted. The
 * engine can drop the counts of a function between two calls, so a block
 * also passes with fewer than 160n runs. One run for each pair of parts is
 * 16 n² runs, which is over that limit from an n of 15.
 * @param {string} what
 * @param {number} n
 * @param {(n: number) => () => unknown} setup makes the call for a size
 * @param {{factor?: number}} [options]
 */
export function assertLinearCalls(what, n, setup, { factor = 5 } = {}) {
  // The first call also runs the code that runs once in a process.
  setup(n)();
  const small = countedCalls(setup(n));
  const large = countedCalls(setup(4 * n));
  assert.ok(large.size > 0, `${what}: no call counted`);
  /** @type {string[]} */
  const problems = [];
  for (const [key, { place, ranges }] of large) {
    const before = small.get(key)?.ranges ?? [];
    for (const { startOffset, endOffset, count } of ranges) {
      // V8 leaves out a block with the count of the block around it. The
      // blocks stand in order, so the last one around this one is the
      // innermost.
      const around = before.findLast((range) => range.startOffset <= startOffset && range.endOffset >= endOffset)?.count ?? 0;
      if (count > factor * around + 160 * n) problems.push(`${place}, offsets ${startOffset} to ${endOffset}: ${around} at ${n}, ${count} at ${4 * n}`);
    }
  }
  assert.deepEqual(problems, [], what);
}
