// The order of the operations of a condition (docs/engine.md, "Prediction,
// ready conditions and queries" and "Operators and truth"). An operand runs
// after each operand before it, and a decided answer keeps the errors of the
// operations that it still needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loader = loaderForNotation(50);
/** @param {string[]} lines */
const load = lines => loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The values that a pipeline publishes for each text, or the kind of its
 * failure. A grammar error gives its place and its message.
 * @param {string[]} lines
 * @param {string} texts
 */
const answers = (lines, texts) => {
  const pipeline = load(lines);
  return Object.fromEntries(texts.split(" ").map(text => {
    const result = pipeline.parse(text);
    if (result.ok) return [text, result.stages.at(-1).output.map((/** @type {any} */ token) => token.props.value("value")).join(" ")];
    assert.deepEqual(result.stages.flatMap((/** @type {any} */ stage) => stage.output ?? []), [], text);
    return [text, result.error.kind === "grammar" ? result.error.message.replace("p.md:", "") : result.error.kind];
  }));
};

// The query of a forest predicate gives the roots, so it runs before the
// predicate, once, also where the predicate reads no root.
const types = "= requires comparable operands of one type";
/** @type {[string, string, any, any][]} the condition, and its answers in the emission and in recognition */
const forests = [
  ["a false part first", "FOREST.any($m ↦ $Options.has(Strict) ∧ $m.has(Hit))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["a filter", "FOREST.error-free.any($m ↦ $Options.has(Strict) ∧ $m.has(Hit))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["the root first", "FOREST.any($m ↦ $m.has(Hit) ∧ $Options.has(Strict))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["a false guard outside", "$Options.has(Strict) ∧ FOREST.any($m ↦ $m.has(Hit))", ["no", "no", "no"], ["rejected", "rejected", "rejected"]],
  ["a true part first", "FOREST.any($m ↦ $Options.has(Plain) ∧ $m.has(Hit))", ["error", "yes", "no"], ["error", "yes", "rejected"]],
  ["a predicate with no root read", "FOREST.any($m ↦ $Options.has(Strict))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["two alternatives of the predicate", "FOREST.any($m ↦ $Options.has(Strict) ∨ $m.has(Miss))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["a negation", "¬FOREST.any($m ↦ $Options.has(Strict))", ["error", "yes", "yes"], ["error", "yes", "yes"]],
  ["a predicate that fails", "FOREST.any($m ↦ $Options'k = \"a\")", ["error", "error", "no"], ["error", "error", "rejected"]],
];
for (const [what, condition, late, early] of forests) {
  test(`the query of a forest runs before its predicate: ${what}`, () => {
    const guard = condition.replace("FOREST", "$x.following-tokens.parse(scan …)");
    const rules = ['%rule anchor "x"', '%rule word "a" → {kind:"ok"} | "b" → {Other}', "%rule scan $w:word → {Hit}", "%conditions $w'kind = \"ok\""];
    const kinds = (/** @type {string[]} */ lines) => Object.values(answers(["%const $Options {Plain}", "%rule text $x:anchor [word]", ...lines, ...rules], "xb xa x"))
      .map(answer => String(answer).endsWith(types) ? "error" : answer);
    assert.deepEqual(kinds([`%emit ε{Seen, value:(${guard} ? "yes" | "no"), image:"s"}`]), late, "in the emission");
    assert.deepEqual(kinds([`%conditions ${guard}`, '%emit ε{Seen, value:"yes", image:"s"}']), early, "in recognition");
  });
}
