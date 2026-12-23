// The strict oracle checks the candidate that the recognizer took, by its
// exact identity: rule, alternative, template arguments, capture intervals
// and ranked option. It counts a higher option as checked only after a
// Boolean answer, and it gives a typed reason for each refusal.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { withOracle } from "./oracle.js";
import { twinChecks } from "./oracle-twins.js";
import { readFileSync } from "node:fs";
import { REFUSED, UNDECIDED } from "../src/format50/oracle.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const pipelineOf = lines => loaders.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", ...lines, "```", ""].join("\n") }, "p.md");
/** @param {any} node @returns {string} */
const shape = node => node.kind === "rule" ? `(${node.rule} ${node.children.map(shape).join(" ")})` : node.terminal ?? node.kind;

/**
 * The tree and the summed oracle counts of one parse.
 * @param {string[]} lines
 * @param {string} text
 */
function checked(lines, text) {
  // The pipeline loads outside the oracle, which then sees only this parse.
  const pipeline = pipelineOf(lines);
  const { value, checks } = withOracle(() => pipeline.parse(text));
  const sum = { checked: 0, disagreements: /** @type {string[]} */ ([]), reasons: new Set(), refused: /** @type {string[]} */ ([]),
    higher: { checked: 0, refused: 0, undecided: 0 }, evaluated: /** @type {any[]} */ ([]) };
  for (const check of checks) {
    sum.checked += check.checked;
    for (const item of check.disagreements) sum.disagreements.push(item.detail);
    for (const item of [...check.refused, ...check.undecided]) sum.reasons.add(item.reason);
    for (const item of check.refused) sum.refused.push(item.reason);
    for (const key of /** @type {const} */ (["checked", "refused", "undecided"])) sum.higher[key] += check.higher[key];
    for (const item of check.evaluated) sum.evaluated.push(item);
  }
  return { tree: value.ok ? shape(value.stages[0].root) : value.error.kind, ...sum };
}

test("ranked calls of one template keep the instance of the winner", () => {
  for (const [text, winner, option] of /** @type {[string, string, number][]} */ ([["a", "f(\"a\")", 0], ["b", "f(\"b\")", 1]])) {
    const result = checked(["%rule f(@X) @X", "%rule text (f(\"a\") ≻ f(\"b\"))"], text);
    assert.equal(result.tree, `(text (${winner} "${text}"))`);
    assert.deepEqual(result.disagreements, []);
    // The oracle checked the occurrence of the winner's option.
    assert.ok(result.evaluated.some(item => item.kind === "ranked" && item.option === option && item.answer === true));
  }
});

test("a higher option over other children is refused with its reason", () => {
  const result = checked(["%rule f(@X) @X", "%rule text (f(\"a\") ≻ f(\"b\"))"], "b");
  assert.equal(result.higher.refused, 1);
  assert.equal(result.higher.checked, 0);
  assert.ok(result.reasons.has("higher-other-children"));
});

test("a higher option over the same children counts after its answer", () => {
  const result = checked(["%rule text ($x:_ ≻ _)", "  %conditions $x'value = \"b\""], "a");
  assert.equal(result.tree, "(text _)");
  assert.equal(result.higher.checked, 1);
  assert.deepEqual(result.disagreements, []);
});

test("every reason of a refusal is a typed one", () => {
  const result = checked(["%rule hi _", "  %conditions ¬$.parse(Written_token)", "%rule lo _", "%rule text (hi ≻ lo)"], "a");
  assert.equal(result.tree, "(text (hi _))");
  const typed = new Set([...Object.values(REFUSED), ...Object.values(UNDECIDED)]);
  assert.ok(result.reasons.size > 0);
  for (const reason of result.reasons) assert.ok(typed.has(reason), String(reason));
});

test("a recognizer form inside a function makes the bag a recognizer decision, as it does in place", () => {
  for (const [name, lines] of /** @type {[string, string[]][]} */ ([
    ["a query in place", ["%rule u \"a\" → { $.parse(\"a\")? K }"]],
    ["a query in a function", ["%const $F $n ↦ $n.parse(\"a\")", "%rule u \"a\" → { $F($)? K }"]],
    ["a comparison in place", ["%rule u \"a\" → { ($ ≅ #·u)? K }"]],
    ["a comparison in a function", ["%const $F $n ↦ ($n ≅ #·u)", "%rule u \"a\" → { $F($)? K }"]],
  ])) {
    const result = checked([...lines, "%rule text $x:u", "  %conditions $x'K"], "a");
    assert.equal(result.checked, 0, name);
    assert.deepEqual(result.refused, [REFUSED.bag], name);
  }
});

test("each higher option gets a result, also where a check of the winner is refused", () => {
  const result = checked(["%rule text ($x:_ ≻ _)", "  %conditions $x'value = \"b\", $.parse(_)"], "a");
  assert.deepEqual(result.higher, { checked: 1, refused: 0, undecided: 0 });
  const ranked = result.evaluated.filter(item => item.kind === "ranked").map(item => [item.option, item.answer]);
  assert.deepEqual(ranked.sort(), [[0, false], [1, true]]);
});

test("each evaluated record names its statement and the path of its operand", () => {
  const result = checked(["%rule text ((_ ≻ \"a\") ≻ \"a\")"], "a");
  const ranked = result.evaluated.filter(item => item.kind === "ranked");
  assert.equal(ranked.length, 2);
  assert.ok(ranked.every(item => Array.isArray(item.statement) && typeof item.path === "string"));
  assert.equal(new Set(ranked.map(item => item.path)).size, 2, "nested groups have distinct paths");
});

test("the twin of a ranked choice finds the option that it moved", () => {
  const documents = new Map([["p.md", ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%rule text (\"a\" ≻ \"b\")", "```", ""].join("\n")]]);
  /** @param {string} file */
  const read = file => {
    if (documents.has(file)) return documents.get(file);
    try { return readFileSync(new URL(`../${file}`, import.meta.url), "utf8"); } catch { return undefined; }
  };
  const stats = twinChecks({ read, pipelinePath: "p.md", own: ["p.md"], runs: [{ text: "b", options: {} }] });
  assert.equal(stats.twins, 1);
  assert.equal(stats.outcomes.ran, 1);
  assert.equal(stats.outcomes["not-run"], 0);
  assert.deepEqual(stats.problems, []);
});

test("the oracle matches each ranked option of the candidate to its written group", async () => {
  const { Stage50 } = await import("../src/format50/stage.js");
  // In the first rule, the outer option 0 wins with its left operand's
  // option 1. In the second, the outer option 1 wins with its right
  // operand's option 0. Each candidate has one option 0 and one option 1
  // over the one token.
  const first = "%rule text ((_<Missing> ≻ _) ≻ (_ ≻ _<Other>))";
  const second = "%rule text ((_<Missing> ≻ _<Absent>) ≻ (_ ≻ _<Other>))";
  /** @type {any} */
  let captured = null;
  /** @type {any} */
  let replacement = null;
  const original = Stage50.prototype.ruleOccurrence;
  /** @this {any} @param {any} derivation @param {any} parts @param {any} made @param {any} data */
  Stage50.prototype.ruleOccurrence = function (derivation, parts, made, data) {
    const occurrence = original.call(this, derivation, parts, made, data);
    if (occurrence.rule === "text") {
      captured = occurrence.recognized;
      if (replacement) occurrence.recognized = replacement;
    }
    return occurrence;
  };
  /** @param {string} rule @param {any} [candidate] */
  const run = (rule, candidate = null) => {
    replacement = candidate;
    try {
      const result = checked([rule], "a");
      return { ...result, ranked: result.evaluated.filter(item => item.kind === "ranked" && item.answer === true).map(item => `${item.path}#${item.option}`).sort() };
    } finally {
      replacement = null;
    }
  };
  try {
    const one = run(first);
    assert.deepEqual([one.disagreements, one.ranked], [[], ["alternatives/0/expr#0", "alternatives/0/expr/ranked/0#1"]]);
    const two = run(second);
    const candidate = captured;
    assert.deepEqual([two.disagreements, two.ranked], [[], ["alternatives/0/expr#1", "alternatives/0/expr/ranked/1#0"]]);
    // The second candidate under the first rule: its own groups are the
    // outer choice and the right operand, and the higher outer option holds.
    const replay = run(first, candidate);
    assert.deepEqual(replay.disagreements, ["the recognizer rejected option 1 of a ranked choice, and its tests and conditions hold on the children of option 2"]);
    assert.ok(replay.ranked.includes("alternatives/0/expr/ranked/1#0"));
    assert.ok(!replay.ranked.includes("alternatives/0/expr/ranked/0#1"));
    // A candidate that does not name its groups fits two assignments of the
    // first rule, so the check is undecided.
    const unnamed = { ...candidate, options: candidate.options.map((/** @type {any} */ { option, start, end }) => ({ option, start, end })) };
    const blind = run(first, unnamed);
    assert.ok(blind.reasons.has(UNDECIDED.group));
    assert.deepEqual([blind.checked, blind.ranked], [0, []]);
  } finally {
    Stage50.prototype.ruleOccurrence = original;
  }
});

test("the oracle matches each identity that survives, and missing evidence leaves the check undecided", async () => {
  const { Stage50 } = await import("../src/format50/stage.js");
  /** @type {((recognized: any) => any) | null} */
  let change = null;
  const original = Stage50.prototype.ruleOccurrence;
  /** @this {any} @param {any} derivation @param {any} parts @param {any} made @param {any} data */
  Stage50.prototype.ruleOccurrence = function (derivation, parts, made, data) {
    const occurrence = original.call(this, derivation, parts, made, data);
    if (occurrence.rule === "text" && change) occurrence.recognized = change(occurrence.recognized);
    return occurrence;
  };
  /** @param {((recognized: any) => any) | null} edit */
  const run = edit => {
    change = edit;
    try {
      const result = checked(["%rule text ((_<Missing> ≻ _) ≻ (_ ≻ _<Other>))"], "a");
      return { ...result, won: result.evaluated.filter(item => item.kind === "ranked" && item.answer === true).map(item => `${item.path}#${item.option}`).sort() };
    } finally {
      change = null;
    }
  };
  try {
    const WON = ["alternatives/0/expr#0", "alternatives/0/expr/ranked/0#1"];
    assert.deepEqual(run(null).won, WON, "the real candidate");
    // No candidate: the routes take other groups.
    const missing = run(() => undefined);
    assert.ok(missing.reasons.has(UNDECIDED.group));
    assert.deepEqual([missing.higher.checked, missing.won], [0, []]);
    // Options with no identity: option 1 implies one higher option, which is undecided.
    const none = run(recognized => ({ ...recognized, options: recognized.options.map((/** @type {any} */ { option, start, end }) => ({ option, start, end })) }));
    assert.ok(none.reasons.has(UNDECIDED.group));
    assert.deepEqual([none.higher, none.won], [{ checked: 0, refused: 0, undecided: 1 }, []]);
    // The identity of the outer option alone decides the route.
    const partial = run(recognized => ({ ...recognized,
      options: recognized.options.map((/** @type {any} */ choice) => choice.group === 0 ? choice : { option: choice.option, start: choice.start, end: choice.end }) }));
    assert.deepEqual([partial.disagreements, partial.won], [[], WON]);
    assert.ok(!partial.reasons.has(UNDECIDED.group));
  } finally {
    Stage50.prototype.ruleOccurrence = original;
  }
});

test("a ranked choice of a template instance keeps its written path", () => {
  /** @param {string[]} lines @param {string} text */
  const paths = (lines, text) => checked(lines, text).evaluated.filter(item => item.kind === "ranked").map(item => `${item.path}#${item.option}:${item.answer}`).sort();
  assert.deepEqual(paths(["%rule f(@P) (@P ≻ \"b\")", "%rule text f(\"a\")"], "a"), ["alternatives/0/expr#0:true"]);
  assert.deepEqual(paths(["%rule f(@P) (@P ≻ \"b\")", "%rule text f(\"a\")"], "b"), ["alternatives/0/expr#0:null", "alternatives/0/expr#1:true"]);
  assert.deepEqual(paths(["%rule f (\"a\" ≻ \"b\")", "%rule text f"], "b"), ["alternatives/0/expr#0:null", "alternatives/0/expr#1:true"]);
  const nested = paths(["%rule f(@P) ((_<Missing> ≻ @P) ≻ (_ ≻ _<Other>))", "%rule text f(_)"], "a");
  assert.ok(nested.length > 0 && nested.every(item => !item.startsWith("null")), nested.join(" "));
});
