// The strict oracle checks the candidate that the recognizer took, by its
// exact identity: rule, alternative, template arguments, capture intervals
// and ranked option. It counts a higher option as checked only after a
// Boolean answer, and it gives a typed reason for each refusal.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { withOracle } from "./oracle.js";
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
  const { value, checks } = withOracle(() => pipelineOf(lines).parse(text));
  const sum = { checked: 0, disagreements: /** @type {string[]} */ ([]), reasons: new Set(), higher: { checked: 0, refused: 0, undecided: 0 } };
  for (const check of checks) {
    sum.checked += check.checked;
    for (const item of check.disagreements) sum.disagreements.push(item.detail);
    for (const item of [...check.refused, ...check.undecided]) sum.reasons.add(item.reason);
    for (const key of /** @type {const} */ (["checked", "refused", "undecided"])) sum.higher[key] += check.higher[key];
  }
  return { tree: value.ok ? shape(value.stages[0].root) : value.error.kind, ...sum };
}

test("ranked calls of one template keep the instance of the winner", () => {
  for (const [text, winner] of [["a", "f(\"a\")"], ["b", "f(\"b\")"]]) {
    const result = checked(["%rule f(@X) @X", "%rule text (f(\"a\") ≻ f(\"b\"))"], text);
    assert.equal(result.tree, `(text (${winner} "${text}"))`);
    assert.deepEqual(result.disagreements, []);
    assert.ok(result.checked > 0);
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
