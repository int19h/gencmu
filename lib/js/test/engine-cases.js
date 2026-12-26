// The shared cases of tests/engine, split across PARTS test files so that each
// part runs in a process of its own: engine-cases-1.test.js runs part 1, and
// so on. A new case lands in a part by its place in the sorted list.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { repository, runEngineCase, loadEngineCase, parseEngineCase, checkEngineOutcome as check } from "./shared.js";

const directory = path.join(repository, "tests", "engine");

export const PARTS = 4;

/**
 * Declares the shared engine case tests of one part.
 * @param {number} part from 1 to PARTS
 */
export function testEngineCases(part) {
  const engineCases = fs.readdirSync(directory).filter((name) => name.endsWith(".json")).sort();
  assert.ok(engineCases.length > 0, "no shared engine cases");
  for (const file of engineCases.filter((_, index) => index % PARTS === part - 1)) {
    const testCase = JSON.parse(fs.readFileSync(path.join(directory, file), "utf8"));
    test(`engine: ${file}`, () => {
      // A case with `parses` parses its input several times with the one
      // loaded pipeline (tests/README.md).
      if (testCase.parses) {
        const loaded = loadEngineCase(testCase);
        if (loaded.loadError) throw loaded.loadError;
        testCase.parses.forEach((run, index) => check(run.expect, parseEngineCase(loaded.pipeline, testCase, run), `parse ${index}`));
        return;
      }
      check(testCase.expect, runEngineCase(testCase), "");
    });
  }
}
