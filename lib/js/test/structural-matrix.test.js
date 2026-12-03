import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import test from "node:test";
import { fixtureCases, known, replay } from "./structural-matrix/matrix.js";
import { entry, leaf, reference, rule, atom } from "./structural-matrix/oracle.js";
import { contextCosts, finiteTrees, quoteContexts } from "./structural-matrix/trees.js";

const cells = fixtureCases();

test("structural conformance matrix", () => {
  const records = replay(cells);
  const ids = new Set(records.map(record => record.id));
  assert.equal(ids.size, records.length, "Every cell needs a unique name");
  for (const id of Object.keys(known)) assert.ok(ids.has(id), "Unknown failing cell " + id);
  const unexpected = records.filter(record => record.status === "fail" || record.status === "unexpected-pass");
  const report = process.env.GENCMU_STRUCTURAL_MATRIX_REPORT;
  if (report) writeFileSync(report, records.map(record => JSON.stringify(record)).join("\n") + "\n");
  assert.equal(unexpected.length, 0, unexpected.slice(0, 15).map(record => JSON.stringify(record)).join("\n"));
});

test("structural reference agrees on ordered trees with shared children", () => {
  assert.equal(finiteTrees(), 1176);
  quoteContexts();
});

test("structural context baseline separates contexts from transitions", () => {
  const measurements = contextCosts();
  const expected = JSON.parse(readFileSync(new URL("structural-matrix/context-baseline.json", import.meta.url), "utf8"));
  assert.deepEqual(measurements, expected);
});

test("structural reference reads one key and defers its payload", () => {
  const oracle = reference();
  const named = rule("r", [leaf("a")], { K: { ...entry("v"), fault: "bad payload" }, Unused: { fault: "unused" } });
  const view = oracle.subtract(named, atom("z"));
  assert.equal(oracle.field(view, "K", "valued"), true);
  assert.deepEqual(oracle.reads, [["r", "K", "valued"]]);
  assert.throws(() => oracle.field(view, "K", "value"), { message: "bad payload" });
  assert.deepEqual(oracle.reads, [["r", "K", "valued"], ["r", "K", "value"]]);
});

test("a changed skipped-field expectation fails in both document forms", () => {
  const original = cells.find(cell => cell.id === "selector/direct/skip-payload/publication");
  const changed = { ...original, expected: { result: "accept", output: 0 } };
  assert.deepEqual(replay([original]).map(record => record.status), ["pass", "pass"]);
  assert.deepEqual(replay([changed]).map(record => record.status), ["fail", "fail"]);
});
