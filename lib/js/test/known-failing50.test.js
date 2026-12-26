import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { GencmuError } from "../src/errors.js";
import { Loader50 } from "../src/format50/loader.js";
import { hooks } from "../src/testing.js";
import { format50Cases, PARTS, sharedCases, sharedPart, treeCases } from "./format50-cases.js";
import { bothWays, run } from "./format50-demand-support.js";
import { gateOutcome, outcomeEntry, parseKnown, runKnownCommand } from "./known50.js";
import { parseSharedFixture, runSharedOutcome, sharedFiles, sharedOutcome } from "./shared50.js";
import { bagDigest, transparencyCopies, transparencyDifference, treeEmissionCases } from "./tree-emission.js";

const pass = { status: "pass", detail: "" };
const fail = { status: "fail", detail: "old error", failure: "old error" };
const skip = { status: "skip", detail: "a skip" };
const crash = { status: "crash", detail: "control" };
const entry = outcomeEntry(fail);

for (const [label, outcome, known, status, reason] of [
  ["pass", pass, undefined, "pass"],
  ["listed pass", pass, entry, "fail", /entry must be removed/],
  ["unlisted failure", fail, undefined, "fail", /old error/],
  ["equal failure", fail, entry, "todo", /old error/],
  ["changed failure", { status: "fail", detail: "new error", failure: "new error" }, entry, "fail", /new error.*\nentry: .*old error/],
  ["unlisted crash", crash, undefined, "fail", /control/],
  ["listed crash", crash, { failure: "control" }, "fail", /control/],
  ["skip", skip, undefined, "skip", /a skip/],
  ["listed skip", skip, entry, "fail", /became a skip/],
  ["unmarked pending", { status: "pending", detail: "refusal" }, undefined, "fail", /unmarked pending result/],
]) {
  test(`known failure rule handles a ${label}`, () => {
    const got = gateOutcome(outcome, known);
    assert.equal(got.status, status);
    if (reason) assert.match(got.detail, reason);
  });
}

test("a known failure checks the full text and its summary", () => {
  const detail = "x".repeat(200);
  const original = { status: "fail", detail, failure: detail + " first" };
  const known = outcomeEntry(original);
  assert.equal(gateOutcome(original, known).status, "todo");
  assert.deepEqual(gateOutcome({ ...original, failure: detail + " second" }, known), {
    status: "fail",
    detail: `known failure changed: ${detail}\nThe summary is equal and only the compared view differs.\n` +
      "Run node test/known50.js --show NAMES from lib/js on both revisions and compare the failure texts.",
  });
  assert.deepEqual(gateOutcome({ ...original, detail: "different summary" }, known), {
    status: "fail",
    detail: `known failure changed: different summary\nentry: ${JSON.stringify(known)}`,
  });
  const twoProblems = { status: "fail", detail: "first", failure: "first; second" };
  assert.equal(gateOutcome({ ...twoProblems, failure: "first; changed" }, outcomeEntry(twoProblems)).status, "fail");
});

test("the list is canonical and belongs to the unlimited case inventory", () => {
  const cases = format50Cases();
  const text = fs.readFileSync(new URL("./known-failing50.json", import.meta.url), "utf8");
  parseKnown(text, cases);
  const shared = sharedCases().map(([name]) => name);
  const expectedShared = ["engine", "notation"].flatMap(family =>
    sharedFiles(family).map(file => `shared ${family}/${file}`));
  const parts = Array.from({ length: PARTS }, (_, i) => sharedPart(i + 1).map(([name]) => name));
  assert.deepEqual(shared, expectedShared);
  assert.deepEqual(parts.flat().sort(), [...shared].sort());
  assert.deepEqual(parts.map((names, i) => names.every((name, j) => name === shared[j * PARTS + i])),
    Array(PARTS).fill(true));
  const trees = [...treeCases()];
  const expectedTrees = treeEmissionCases().flatMap(({ id, item }) => [
    [`tree emission ${id}`, Boolean(item.pending)],
    ...(!item.pending && id.startsWith("compound-") && item.source &&
        ["accept", "rejected", "ambiguous"].includes(item.expect?.outcome) &&
        transparencyCopies(item.source) ? [[`transparency ${id}`, false]] : []),
  ]);
  assert.deepEqual(trees.map(([name, { pending }]) => [name, Boolean(pending)]), expectedTrees);
  assert.equal(cases.size, shared.length + trees.length + 1);
});

test("the list rejects lost declarations, marked pending keys and malformed entries", () => {
  const cases = new Map([["a", {}], ["b", {}], ["pending", { pending: true }]]);
  const encode = entries => JSON.stringify({ "//": "header", ...entries }, null, 2) + "\n";
  for (const [entries, reason] of [
    [{ a: entry, missing: entry }, /missing: known case is no longer declared/],
    [{ pending: entry }, /pending: pending case has a known entry/],
    [{ a: { failure: "" } }, /invalid known entry/],
    [{ a: { summary: "old", digest: "0".repeat(63) } }, /invalid known entry/],
    [{ a: { summary: "old", digest: "F".repeat(64) } }, /invalid known entry/],
    [{ a: { failure: "old", summary: "extra" } }, /invalid known entry/],
    [{ b: entry, a: entry }, /canonical formatting/],
  ]) assert.throws(() => parseKnown(encode(entries), cases), reason);
  const canonical = encode({ a: entry });
  const duplicate = canonical.replace('  "a":', '  "a": {"failure":"other"},\n  "a":');
  assert.throws(() => parseKnown(duplicate, cases), /canonical formatting/);
});

test("the named command validates all requests before an atomic delta", t => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "known50-"));
  t.after(() => fs.rmSync(scratch, { recursive: true, force: true }));
  const file = pathToFileURL(path.join(scratch, "known-failing50.json"));
  const initial = '{\n  "//": "header",\n  "a": {\n    "failure": "old error"\n  },\n  "b": {\n    "failure": "old error"\n  }\n}\n';
  fs.writeFileSync(file, initial);
  let calls = 0;
  const changed = { status: "fail", detail: "changed", failure: "changed failure", firstDifference: "changed" };
  const cases = new Map([
    ["a", { run: () => (calls++, pass) }],
    ["b", { run: () => (calls++, fail) }],
    ["c", { run: () => (calls++, changed) }],
    ["error", { run: () => { throw new TypeError("control"); } }],
    ["pending", { pending: true }], ["skip", { run: () => skip }],
    ["missing source", { run: () => ({ ...fail, recordable: false }) }],
  ]);
  const command = (mode, names) => runKnownCommand(mode, names, file, cases);
  assert.throws(() => command("--update", "a\nmissing"), /missing: missing fixture/);
  assert.equal(calls, 0);
  for (const names of ["", "\n", "a\na", "a\npending", "a\nskip", "a\nmissing source", "a\nerror"]) {
    assert.throws(() => command("--update", names));
    assert.equal(fs.readFileSync(file, "utf8"), initial);
  }
  const before = calls;
  assert.deepEqual(command("--show", "c\na\n"), [
    { name: "c", status: "fail", failure: changed.failure, firstDifference: changed.firstDifference },
    { name: "a", status: "pass", failure: null, firstDifference: null },
  ]);
  assert.equal(calls - before, 2);
  assert.equal(fs.readFileSync(file, "utf8"), initial);
  assert.deepEqual(command("--update", "a\nc\n"), [["a", "pass", null], ["c", "fail", changed.failure]]);
  const written = fs.readFileSync(file, "utf8");
  assert.ok(written.includes('  "b": {\n    "failure": "old error"\n  }'));
  assert.deepEqual(parseKnown(written, cases), { "//": "header", b: entry, c: outcomeEntry(changed) });
});

const fence = (...lines) => "\x60\x60\x60jbogenbau\n" + lines.join("\n") + "\n\x60\x60\x60\n";

test("only a missing bundled pipeline with a format 49 counterpart can skip", () => {
  const original = sharedOutcome("engine", "cgv-onset-slots-27.json");
  assert.equal(runSharedOutcome(original).status, "pass");
  const broken = structuredClone(original);
  broken.fixture.documents["pipeline.md"] = broken.fixture.documents["pipeline.md"].replace(
    "lojban/cll/pipeline.md", "lojban/cll/pipeline-gone.md");
  const fault = "grammars50/lojban/cll/pipeline-gone.md was not found (case/pipeline.md → grammars50/lojban/cll/pipeline-gone.md)";
  const site = { document: "pipeline.md", line: 2, column: 1 };
  for (const expectation of [
    {},
    { expectedSourceError: fault, diagnostics: [{ to: site }] },
    { status: "native-pending", expected: { ...site, kind: "grammar", phase: "load" } },
    { status: "retained-negative", expected: site },
    { reference: { error: "grammar" } },
  ]) {
    const outcome = runSharedOutcome({ ...broken, ...expectation });
    assert.equal(outcome.status, "fail");
    assert.equal(outcome.recordable, false);
    assert.ok(outcome.detail.startsWith("load error: "));
    assert.ok(outcome.detail.endsWith(fault));
    assert.equal(gateOutcome(outcome, { failure: outcome.failure }).status, "fail");
  }
  for (const [target, status] of [
    ["../grammars/lojban/zantufa/pipeline.md", "skip"],
    ["../grammars/lojban/zantufa/other.md", "fail"],
    ["../grammars/lojban/unknown/pipeline.md", "fail"],
  ]) {
    const fixture = { pipelineDocument: "pipeline.md", documents: { "pipeline.md": fence(`%include "${target}"`) } };
    assert.equal(runSharedOutcome({ status: "translated", fixture }).status, status);
  }
  const local = { pipelineDocument: "pipeline.md", documents: { "pipeline.md": fence('%include "missing.md"') } };
  assert.equal(runSharedOutcome({
    status: "native-pending", fixture: local, expected: { ...site, phase: "load", kind: "grammar" },
  }).status, "pass");
  assert.equal(runSharedOutcome({
    status: "portable-negative", fixture: { pipeline: "lojban/unknown" }, reference: { error: "usage" },
  }).status, "pass");
});

test("shared failures retain the whole compared value after identical first problems", () => {
  const documents = { "p.md": fence("%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {A,B}",
    "%rule text $a:A $b:B", "%emit $a{}, $b{}") };
  const fixture = text => ({
    documents, pipelineDocument: "p.md", tokens: [{ text: "a", props: { A: true } }, { text, props: { B: true } }],
  });
  const check = (reference, text) => {
    const input = fixture(text);
    const parsed = parseSharedFixture(input);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.stages[0].verdict, "unique");
    return runSharedOutcome({ status: "translated", fixture: input, reference });
  };
  for (const reference of [{ result: { stages: [{ verdict: "resolved" }] } }, { error: "grammar" }]) {
    const results = ["b", "c"].map(text => check(reference, text));
    assert.ok(results.every(result => result.status === "fail"));
    assert.equal(results[0].detail, results[1].detail);
    assert.equal(results[0].firstDifference, results[1].firstDifference);
    assert.notEqual(results[0].failure, results[1].failure);
    assert.equal(gateOutcome(results[1], outcomeEntry(results[0])).status, "fail");
    for (const [i, result] of results.entries()) {
      const view = JSON.parse(result.failure.split("\nview ").at(-1));
      assert.equal(view.actual.result.stages[0].output[1].text, ["b", "c"][i]);
    }
  }
  const reference = { result: { stages: [{ output: [{ text: "a" }] }] } };
  const prefix = "b".repeat(300);
  const results = ["b", "c"].map(tail => check(reference, prefix + tail));
  assert.ok(results.every(result => result.status === "fail"));
  assert.equal(results[0].detail, results[1].detail);
  assert.notEqual(results[0].firstDifference, results[1].firstDifference);
  assert.equal(gateOutcome(results[1], outcomeEntry(results[0])).status, "fail");
});

test("a negative shared case records the observed failure phase", t => {
  const fixture = sharedOutcome("engine", "267-condition-guard.json");
  const recognition = runSharedOutcome(fixture);
  const previous = hooks.phase50;
  t.after(() => { hooks.phase50 = previous; });
  hooks.phase50 = event => {
    if (event.edge === "exit" && event.failed && event.phase === "recognition") event.phase = "publication";
  };
  const publication = runSharedOutcome(fixture);
  assert.equal(recognition.status, "fail");
  assert.equal(publication.status, "fail");
  assert.equal(publication.detail, recognition.detail);
  const fault = outcome => JSON.parse(outcome.failure.split("\nview ").at(-1)).actual.fault;
  assert.equal(fault(recognition).phase, "recognition");
  assert.deepEqual(fault(publication), { ...fault(recognition), phase: "publication" });
  assert.equal(gateOutcome(publication, outcomeEntry(recognition)).status, "fail");
});

test("transparency fingerprints include both tails omitted from its visible message", () => {
  const prefix = "v".repeat(400);
  const original = transparencyDifference("trees", prefix + "left", prefix + "right");
  for (const changed of [
    transparencyDifference("trees", prefix + "changed", prefix + "right"),
    transparencyDifference("trees", prefix + "left", prefix + "changed"),
  ]) {
    assert.equal(original.detail, changed.detail);
    assert.equal(gateOutcome(changed, outcomeEntry(original)).status, "fail");
  }
});

test("unexpected bag payload exceptions escape the transparency comparison", () => {
  const occurrence = error => ({
    bag: () => ({
      keys: () => ["A"], hasValue: () => true, value: () => { throw error; },
    }),
  });
  assert.throws(() => bagDigest(occurrence(new TypeError("control"))), /control/);
  assert.deepEqual(bagDigest(occurrence(new GencmuError("grammar", "a domain fault"))), [["A", "error: a domain fault"]]);
});

test("unexpected exceptions escape both demand load helpers", t => {
  assert.throws(() => run({ pipeline() { throw new TypeError("control"); } }, "a"), /control/);
  const pipeline = Loader50.prototype.pipeline;
  const documentDom = Loader50.prototype.documentDom;
  let sourceLoader;
  t.mock.method(Loader50.prototype, "pipeline", function (path) {
    sourceLoader = this;
    return pipeline.call(this, path);
  });
  t.mock.method(Loader50.prototype, "documentDom", function (path, inherited, stitched) {
    if (sourceLoader && this !== sourceLoader) throw new TypeError("control");
    return documentDom.call(this, path, inherited, stitched);
  });
  assert.throws(() => bothWays(["%stage main", "%ambiguity-resolution greedy", '%rule text "a"'], "a"), /control/);
});
