// Unit tests for observedFault and faultProblems in test/shared50.js.
import assert from "node:assert/strict";
import test from "node:test";
import { GencmuError } from "../src/errors.js";
import { refusal } from "../src/format50/refusals.js";
import { faultProblems, observedFault, parseSharedFixture, sharedOutcome } from "./shared50.js";

const baseObserved = () => ({
  phase: /** @type {"load" | "parse"} */ ("parse"),
  kind: "grammar",
  document: "main.md",
  line: 4,
  column: 22,
  stage: "main",
  description: "a method has the wrong receiver or arguments",
  refusal: false,
});

test("observedFault normalizes load and parse errors", () => {
  const loadError = new GencmuError("grammar", "%rule text is already defined, in case/a.md; %redefine-rule replaces a rule",
    { document: "case/a.md", line: 4, column: 1, stage: "main" });
  assert.deepEqual(observedFault("load", loadError), {
    phase: "load",
    kind: "grammar",
    document: "a.md",
    line: 4,
    column: 1,
    stage: "main",
    description: "%rule text is already defined, in a.md; %redefine-rule replaces a rule",
    refusal: false,
  });
  const refusedLoad = refusal(new GencmuError("grammar", "cannot yet", { document: "case/p.md", line: 2, column: 1 }));
  assert.equal(observedFault("load", refusedLoad.withLocation({ stage: "first" })).refusal, true);

  const parseError = { kind: "grammar", stage: "second", message: "case/p.md:13:44: suffix parse requires an ordinary span, not a restored span" };
  assert.deepEqual(observedFault("parse", parseError, [{ phase: "recognition", stage: "second", edge: "exit", failed: true }]), {
    phase: "parse",
    kind: "grammar",
    document: "p.md",
    line: 13,
    column: 44,
    stage: "second",
    description: "suffix parse requires an ordinary span, not a restored span",
    refusal: false,
  });
  assert.equal(observedFault("parse", parseError,
    [{ phase: "lowering", stage: "second", edge: "exit", failed: true, refused: true }]).refusal, true);
});

test("faultProblems checks phase", () => {
  assert.deepEqual(faultProblems({ kind: "grammar" }, baseObserved()), []);
  assert.equal(faultProblems({ kind: "grammar", phase: "load" }, baseObserved()).length, 1);
  assert.deepEqual(faultProblems({ kind: "grammar", phase: "load" }, { ...baseObserved(), phase: "load" }), []);
  assert.equal(faultProblems({ kind: "grammar" }, { ...baseObserved(), phase: "load" }).length, 1);
});

test("faultProblems checks kind", () => {
  assert.deepEqual(faultProblems({ kind: "grammar" }, baseObserved()), []);
  assert.equal(faultProblems({ kind: "usage" }, baseObserved()).length, 1);
});

test("faultProblems checks refusal", () => {
  assert.deepEqual(faultProblems({ kind: "grammar" }, baseObserved()), []);
  assert.equal(faultProblems({ kind: "grammar", refusal: true }, baseObserved()).length, 1);
  assert.deepEqual(faultProblems({ kind: "grammar", refusal: true }, { ...baseObserved(), refusal: true }), []);
  assert.equal(faultProblems({ kind: "grammar" }, { ...baseObserved(), refusal: true }).length, 1);
});

test("faultProblems checks document, line, column and stage when present", () => {
  const expected = { kind: "grammar", document: "main.md", line: 4, column: 22, stage: "main" };
  assert.deepEqual(faultProblems(expected, baseObserved()), []);
  assert.deepEqual(faultProblems({ kind: "grammar" }, baseObserved()), []);
  assert.equal(faultProblems({ ...expected, document: "other.md" }, baseObserved()).length, 1);
  assert.equal(faultProblems({ ...expected, line: 5 }, baseObserved()).length, 1);
  assert.equal(faultProblems({ ...expected, column: 23 }, baseObserved()).length, 1);
  assert.equal(faultProblems({ ...expected, stage: "second" }, baseObserved()).length, 1);
});

test("faultProblems checks description when present", () => {
  const description = "a method has the wrong receiver or arguments";
  assert.deepEqual(faultProblems({ kind: "grammar", description }, baseObserved()), []);
  assert.deepEqual(faultProblems({ kind: "grammar" }, baseObserved()), []);
  assert.equal(faultProblems({ kind: "grammar", description: "++ requires string operands" }, baseObserved()).length, 1);
});

test("backward-ends-uncalled-restored loads and parses both stages", () => {
  const outcome = sharedOutcome("engine", "backward-ends-uncalled-restored.json");
  const result = parseSharedFixture(outcome.fixture);
  assert.equal(result.ok, true);
  assert.equal(result.stages.length, 2);
});
