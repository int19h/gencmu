import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loaderForNotation } from "../src/node.js";

const library = loaderForNotation(50);
const fixture = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/result-format.json", import.meta.url), "utf8"));
const pipeline = library.loadPipelineSources({ "main.md": ["```jbogenbau", ...fixture.grammar, "```"].join("\n") }, "main.md");

for (const row of fixture.cases) test(`result format for input ${row.input}`, () => {
  const result = pipeline.parse(row.input);
  assert.equal(result.ok, row.ok);
  assert.equal(result.format, row.format);
  const record = library.decodeResult(library.resultJson(result));
  assert.equal(record.format, row.format);
  assert.equal(record.ok, row.ok);
  assert.equal(Object.hasOwn(record, "wordView"), false);
  assert.equal(Object.hasOwn(record.stages[0], "wordView"), false);
});

test("a stored result keeps its format and its original fields", () => {
  assert.deepEqual(library.decodeResult(JSON.stringify(fixture.stored)), fixture.stored);
  for (const format of [18, 19]) {
    const invalid = { ...fixture.stored, format, tree: [0, 0, 4] };
    assert.throws(() => library.decodeResult(JSON.stringify(invalid)), /no node with local ID 4/);
  }
  assert.throws(() => library.decodeResult(JSON.stringify({ ...fixture.stored, format: 20 })), /requires format 18 or 19/);
});
