// The corpus cases whose error stands at another place in format 50
// (tests/README.md, "Error places in format 50").
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { caseDifference, caseOutcome } from "../src/cases.js";
import { loaderForNotation } from "../src/node.js";

const tests = new URL("../../../tests/", import.meta.url);
/** @type {{reason: string, at: Record<string, number>}} */
const places = JSON.parse(fs.readFileSync(new URL("corpus-format50.json", tests), "utf8"));
// The listed cases stand in the main corpus and in the extra corpus.
const cases = ["corpus/", "corpus-extra/"].map(folder => new URL(folder, tests))
  .flatMap(folder => fs.readdirSync(folder).filter(name => name.endsWith(".jsonl")).sort().map(name => new URL(name, folder)))
  .flatMap(file => fs.readFileSync(file, "utf8").split("\n").filter(line => line.trim()).map(line => JSON.parse(line)))
  .filter(record => Object.hasOwn(places.at, record.id));

test("each listed case is a rejection of the corpus with an earlier place in format 50", () => {
  assert.deepEqual(cases.map(record => record.id).sort(), Object.keys(places.at).sort());
  for (const { id, expect, at } of cases) {
    assert.equal(expect, "reject", id);
    assert.ok(places.at[id] < at, id);
  }
});

test("each listed case has the outcome of the corpus in format 50, with the listed place", () => {
  const loader = loaderForNotation(50);
  const pipelines = new Map([...new Set(cases.map(record => record.pipeline))].map(name => [name, loader.loadPipeline(name)]));
  for (const record of cases) {
    const result = pipelines.get(record.pipeline).parse(record.text, { features: record.features ?? [], withoutFeatures: record.withoutFeatures ?? [] });
    assert.equal(caseDifference({ ...record, at: places.at[record.id] }, caseOutcome(result)), null, record.id);
  }
});
