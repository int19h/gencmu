import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { PARTS, testEngineCases } from "./engine-cases.js";

test("each part of the shared engine cases has its own test file", () => {
  const files = fs.readdirSync(new URL("./", import.meta.url)).filter(file => /^engine-cases.*\.test\.js$/.test(file)).sort();
  assert.deepEqual(files, Array.from({ length: PARTS }, (_, index) => `engine-cases-${index + 1}.test.js`).sort());
  for (const [index, file] of files.entries()) {
    const text = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok(text.includes(`\ntestEngineCases(${index + 1});\n`), file);
  }
});

testEngineCases(1);
