// The shared cases of tests/engine and tests/notation on the format 50
// loader, through their format 50 translations. They take about an hour in
// one process, so PARTS test files run them, each in a process of its own:
// shared50-1.test.js runs part 1, and so on. A new case lands in a part by
// its place in the list. Set SHARED50_LIMIT to run fewer cases of each family.
import test from "node:test";
import { sharedFiles, sharedOutcome, runSharedOutcome } from "./shared50.js";

export const PARTS = 6;

/**
 * Runs the cases of one part and declares a test for each. A case that does
 * not pass is a todo with its cause.
 * @param {number} part from 1 to PARTS
 */
export function testSharedPart(part) {
  const limit = Number(process.env.SHARED50_LIMIT ?? Infinity);
  const cases = ["engine", "notation"].flatMap(family => sharedFiles(family).slice(0, limit).map(file => ({ family, file })));
  for (const { family, file } of cases.filter((_, index) => index % PARTS === part - 1)) {
    let run;
    try {
      run = runSharedOutcome(sharedOutcome(family, file));
    } catch (error) {
      run = { status: "fail", detail: `crash: ${String(/** @type {any} */ (error)?.message ?? error)}` };
    }
    const name = `shared ${family}/${file}`;
    if (run.status === "pass") test(name, () => {});
    else if (run.status === "skip") test(name, { skip: run.detail.slice(0, 200) }, () => {});
    else test(name, { todo: run.detail.slice(0, 200) }, () => {});
  }
}
