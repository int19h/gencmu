import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { PARTS, testSharedPart } from "./shared50-parts.js";

test("each part of the shared cases has its own test file", () => {
  const files = fs.readdirSync(new URL("./", import.meta.url)).filter(file => /^shared50.*\.test\.js$/.test(file)).sort();
  assert.deepEqual(files, Array.from({ length: PARTS }, (_, index) => `shared50-${index + 1}.test.js`).sort());
  for (const [index, file] of files.entries()) {
    const text = fs.readFileSync(new URL(file, import.meta.url), "utf8");
    assert.ok(text.includes(`\ntestSharedPart(${index + 1});\n`), file);
  }
});

testSharedPart(1);
