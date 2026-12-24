// The order of the operations of a condition (docs/engine.md, "Prediction,
// ready conditions and queries" and "Operators and truth"). An operand runs
// after each operand before it, and a decided answer keeps the errors of the
// operations that it still needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { hooks } from "../src/testing.js";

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

/**
 * The steps that reach a condition of a rule, in their order and each once:
 * the rule and its dot, the end of the item, and the answer. An error gives
 * no answer.
 * @param {string[]} lines
 * @param {string} texts
 */
const steps = (lines, texts) => {
  const pipeline = load(lines);
  return Object.fromEntries(texts.split(" ").map(text => {
    /** @type {string[]} */
    const seen = [];
    hooks.conditionStep = ({ production, dot, end, held }) => {
      if (held !== undefined) seen.pop();
      seen.push(`${production.owner ?? production.lhs}.${dot} at ${end} ${held ?? "error"}`);
    };
    try {
      pipeline.parse(text);
    } finally {
      hooks.conditionStep = null;
    }
    return [text, [...new Set(seen)].join(", ")];
  }));
};

// Each control has a body with two captures. The steps of a ranked option
// are those of the plain alternative.
const seen = ['%rule text part | "a" "b"', '%emit ε{Seen, value:image:"s"}'];
/** @type {[string, string, string[], Record<string, [string, string]>][]} the body, the condition, more rules, and the answer and the steps for each text */
const controls = [
  // One condition waits for all its reads, so the rule that fails starts first.
  ['$x:"a" $y:bad', "$x.ends-input ∧ $y.ends-input", ['%rule bad "b"', '%conditions 1 = "s"'], { ab: ["error", "bad.0 at 1 error"], ac: ["error", "bad.0 at 1 error"] }],
  ['$x:"a" $y:bad', "$y.ends-input ∧ $x.ends-input", ['%rule bad "b"', '%conditions 1 = "s"'], { ab: ["error", "bad.0 at 1 error"], ac: ["error", "bad.0 at 1 error"] }],
  // Two conditions have a step each, and the first one drops the item.
  ['$x:"a" $y:bad', "$x.ends-input, $y.ends-input", ['%rule bad "b"', '%conditions 1 = "s"'], { ab: ["s", "part.1 at 1 false"], ac: ["rejected", "part.1 at 1 false"] }],
  // The comparison fails on a head with no key, but only where the clause is ready.
  ['$x:head $y:"c"', "$x'k = 1 ∧ $y.ends-input", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:"c"', "$y.ends-input ∧ $x'k = 1", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:"c"', "$x'k = 1, $y.ends-input", [], { ab: ["error", "part.1 at 1 error"], ac: ["error", "part.1 at 1 error"], nc: ["s", "part.1 at 1 true, part.2 at 2 true"] }],
  // An advance at zero width binds the capture.
  ['$x:head $y:none "c"', "$x'k = 1 ∧ $y.starts-input", ["%rule none ε"], { ab: ["error", "part.2 at 1 error"], nc: ["rejected", "part.2 at 1 false"] }],
  // A binding test waits for the binding, also where it leaves no part.
  ['$x:head $y:"c"', "$x'k = 1 ∧ $y", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:"c"', "$y ⟹ $x'k = 1", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:none "c"', "$y ⟹ $x'k = 1", ["%rule none ε"], { ab: ["error", "part.2 at 1 error"], nc: ["s", "part.2 at 1 true"] }],
  ['$x:head $y:("c" "d")', "$x'k = 1 ∧ $y", [], { ab: ["s", ""], ac: ["rejected", ""], acd: ["error", "part.3 at 3 error"], ncd: ["s", "part.3 at 3 true"] }],
  ['$x:head $y:("c" "d")', "$y.present ⟹ $x'k = 1", [], { ab: ["s", ""], acd: ["error", "part.3 at 3 error"], ncd: ["s", "part.3 at 3 true"] }],
  // The route that omits the capture settles its absence.
  ['$x:head [$y:"c"] "d"', "$x'k = 1 ∧ $y", [], { ad: ["error", "part.1 at 1 error"], ncd: ["s", "part.1 at 1 false, part.2 at 2 true"] }],
  ['$x:head [$y:"c"] "d"', "$y ⟹ $x'k = 1", [], { ad: ["s", ""], acd: ["error", "part.2 at 2 error"], ncd: ["s", "part.2 at 2 true"] }],
  // The test of the symbol comes before a condition of the same advance.
  ['$x:head $y:tail<K>', "$x'k = 1 ∧ $y.ends-input", ['%rule tail "b" | "c" → {K}'], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nb: ["rejected", ""] }],
];
for (const [body, condition, more, expected] of controls) {
  test(`a condition runs at the step of its last read: ${body} with ${condition}`, () => {
    for (const shown of [body, `(${body} ≻ "q")`]) {
      const lines = [...seen, `%rule part ${shown}`, `%conditions ${condition}`, ...more, '%rule head "a" | "n" → {k:1}'];
      const texts = Object.keys(expected).join(" ");
      const given = answers(lines, texts), reached = steps(lines, texts);
      assert.deepEqual(Object.fromEntries(Object.keys(expected).map(text => [text, [given[text].endsWith(types) ? "error" : given[text], reached[text]]])), expected, shown);
    }
  });
}

test("a private read with a binding test after the choice refuses where it can fail", () => {
  const refusal = /cannot yet decide whether this condition reads beyond what the options of its ranked choice share$/;
  for (const condition of ["$a'k = 1 ∧ $z", "$z ∧ $a'k = 1"]) {
    const lines = [...seen, '%rule part ($a:head ≻ $b:"b") $z:"d"', `%conditions ${condition}`, '%rule head "a" | "n" → {k:1}'];
    const given = answers(lines, "ab nd ad");
    // No route of ab binds $z, so the error of the comparison is not reached.
    assert.equal(given.ab, "s", condition);
    assert.match(given.nd, refusal, condition);
    assert.match(given.ad, refusal, condition);
  }
  const lines = [...seen, '%rule part ($a:head ≻ $b:"b") $z:"d"', "%conditions $z ∧ $a.starts-input", '%rule head "a" | "n"'];
  assert.deepEqual(answers(lines, "ab nd bd"), { ab: "s", nd: "s", bd: "s" });
});
