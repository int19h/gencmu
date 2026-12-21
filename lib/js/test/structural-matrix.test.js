import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import test from "node:test";
import { fixtureCases, known, replay } from "./structural-matrix/matrix.js";
import { entry, leaf, reference, rule, atom } from "./structural-matrix/oracle.js";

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

test("the reference preserves field demand and ordered children", () => {
  const oracle = reference();
  const node = rule("r", [leaf("a"), leaf("b")], {
    K: { ...entry("v"), fault: "bad payload" }, Unused: { fault: "unused" },
  });
  const a = { terminal: "a" };
  const b = { terminal: "b" };
  assert.equal(oracle.matches(atom("r", [a, b]), node), true);
  assert.equal(oracle.matches(atom("r", [b, a]), node), false);
  assert.equal(oracle.field(node, "K", "valued"), true);
  assert.deepEqual(oracle.reads, [["r", "K", "valued"]]);
  assert.throws(() => oracle.field(node, "K", "value"), { message: "bad payload" });
  assert.deepEqual(oracle.reads, [["r", "K", "valued"], ["r", "K", "value"]]);
});

test("a changed expectation fails in both document forms", () => {
  const original = cells.find(cell => cell.id === "atom/direct/written/publication");
  const changed = { ...original, expected: { result: "accept", output: 0 } };
  assert.deepEqual(replay([original]).map(record => record.status), ["pass", "pass"]);
  assert.deepEqual(replay([changed]).map(record => record.status), ["fail", "fail"]);
});

// A mutation of a written target or of a binding must change the outcome
// that its cell expects, in both document forms. The mutant must also give
// its own ordinary outcome, so that a crash cannot pass as the change.
for (const [name, id, from, to, ordinary] of [
  ["a dropped written target", "review/inventory/an emission guard, target a", "($u ≅ #·a)", "($u ≅ #·z)", { result: "accept", output: 0 }],
  ["a substituted binding", "review/equality/splice route, R", "($x:*a | $x:b)", "($x:a | $x:b)", { result: "accept", output: 1 }],
]) {
  test(`the matrix catches ${name}`, () => {
    const original = cells.find(cell => cell.id === id);
    assert.ok(original?.source.includes(from), id);
    const mutated = { ...original, source: original.source.replace(from, to) };
    assert.deepEqual(replay([original]).map(record => record.status), ["pass", "pass"]);
    assert.deepEqual(replay([mutated]).map(record => record.status), ["fail", "fail"]);
    // An ordinary outcome has no site, so the place of a conflict in the DOM goes too.
    const { domSite, ...plain } = mutated;
    void domSite;
    assert.deepEqual(replay([{ ...plain, expected: ordinary }]).map(record => record.status), ["pass", "pass"]);
  });
}
