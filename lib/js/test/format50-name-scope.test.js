// The scope of the names in a definition (docs/engine.md, "Definition
// checks"): the term of an alternative sees the captures of its own
// alternative, and a shared statement sees those of every alternative.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loader = loaderForNotation(50);

/**
 * The value that a stage publishes for each text, "rejected", or the error
 * of the load or of a parse.
 * @param {string[]} rule
 * @param {string} texts
 * @param {string} [value] the value of the emitted token
 */
function outcome(rule, texts, value = "$'k") {
  const emit = `%emit ε{Seen,value:${value},image:"s"}`;
  let pipeline;
  try {
    pipeline = loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", ...rule, emit, "```", ""].join("\n") }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return texts.split(" ").map(text => {
    const result = pipeline.parse(text);
    if (!result.ok) return `${text}: ${result.error?.kind === "rejected" ? "rejected" : result.error?.errors?.[0]?.message ?? result.error?.message}`;
    return `${text}: ${result.stages.at(-1)?.output?.[0].props.value("value")}`;
  }).join(", ");
}

const first = '[$v:"a"] "x"', second = '[$v:"a"] $w:"b"';
/** @param {string} term the term of the first alternative */
const inFirst = term => [`%rule text ${first} → {${term}} | ${second} → {k:"z"}`];
/** @param {string} term the term of the second alternative */
const inSecond = term => [`%rule text ${first} → {k:"z"} | ${second} → {${term}}`];

// Each term reads $w, which only the second alternative binds. The mark
// stands at the place of the error, the nearest part with a place.
for (const [what, term] of Object.entries({
  "a function that .any applies": 'k:($v.any(‸$i ↦ $w) ? "p" | "q")',
  "a function that .all applies": 'k:($v.all(‸$i ↦ $w) ? "p" | "q")',
  "a presence test in a function": 'k:($v.any($i ↦ $w‸.present) ? "p" | "q")',
  "a function that a map applies": "$v!(‸$i ↦ $w).present? K",
  "a direct guard": "‸$w? K",
  "a presence test in a guard": "$w‸.present? K",
  "a negated guard": "‸¬$w? K",
  "a guard that an earlier operand decides": "1 = 2 ‸∧ $w? K",
  "a value behind its own guard": "‸$w? k:$w'value",
  "a branch that a closed test skips": "k:(1 = 1 ? \"p\" | $w‸'value)",
  "a splat": "‸*$w",
  "a copy": "‸$w'k",
  "an item of a list": 'k:[‸$w? "p"]',
})) {
  test(`the term of an alternative cannot name a capture of another alternative: ${what}`, () => {
    const lines = inFirst(term.replace("‸", ""));
    const column = inFirst(term)[0].indexOf("‸") + 1;
    assert.equal(outcome(lines, "x"), `load: p.md:5:${column}: $w is absent from this expansion`);
    // The same term in the alternative that binds the name loads.
    assert.doesNotMatch(outcome(inSecond(term.replace("‸", "")), "b"), /^load: /);
  });
}

test("a name that no alternative binds keeps its own error in every scope", () => {
  const message = "$z is captured by no alternative of text";
  const term = 'k:($v.any($i ↦ $z) ? "p" | "q")';
  assert.equal(outcome(inFirst(term), "x"), `load: p.md:5:${inFirst(term)[0].indexOf("$i ↦ $z") + 1}: ${message}`);
  assert.equal(outcome([...inFirst("K"), "%conditions $v.any($i ↦ $z)"], "x"), `load: p.md:6:20: ${message}`);
});

test("the name of a function is in scope in its body alone", () => {
  assert.equal(outcome(inFirst('k:($v.any($w ↦ $w.present) ? "p" | "q")'), "x ax"), "x: q, ax: p");
  assert.match(outcome(inFirst('k:(($v.any($w ↦ $w.present) ∧ $w) ? "p" | "q")'), "x"), /^load: .*\$w is absent from this expansion$/);
  assert.match(outcome(inSecond('k:($v.any($w ↦ $w.present) ? "p" | "q")'), "b"), /^load: .*a function binder cannot hide a live name$/);
});

test("the scope is the whole alternative and not one route through it", () => {
  const term = '→ {k:($v.any($i ↦ $w) ? "p" | "q")}';
  assert.equal(outcome([`%rule text [$v:"a"] "x" [$w:"b"] ${term} | "y" → {k:"z"}`], "x ax axb y"), "x: q, ax: q, axb: p, y: z", "an optional");
  assert.equal(outcome([`%rule text [$v:"a"] ("x" | $w:"b") ${term}`], "x ax b ab"), "x: q, ax: q, b: q, ab: p", "a choice");
  assert.equal(outcome([`%rule text [$v:"a"] ("x" ≻ $w:"b") ${term}`], "x ax b ab"), "x: q, ax: q, b: q, ab: p", "a ranked choice");
  assert.match(outcome([`%rule text [$v:"a"] "x" ${term} | [$v:"a"] ("y" ≻ $w:"b")`], "x"), /^load: .*\$w is absent from this expansion$/, "a ranked choice of another alternative");
});

test("a shared statement sees the captures of every alternative", () => {
  const alternatives = [`  | ${first}`, `  | ${second}`];
  /** @type {[string, string][]} */
  const tests = [["$v.any($i ↦ $w)", "x: q, ax: q, b: q, ab: p"], ["$v.all($i ↦ $w)", "x: p, ax: q, b: p, ab: p"], ["$w", "x: q, ax: q, b: p, ab: p"], ["$w.present", "x: q, ax: q, b: p, ab: p"]];
  for (const [part, values] of tests) {
    assert.equal(outcome([`%rule text → {k:(${part} ? "p" | "q")}`, ...alternatives], "x ax b ab"), values, `the shared term, ${part}`);
  }
  assert.equal(outcome(["%rule text", ...alternatives, "%conditions $v.any($i ↦ $w)"], "x ax b ab", '"s"'), "x: rejected, ax: rejected, b: rejected, ab: s", "a condition");
  assert.equal(outcome(["%rule text", ...alternatives], "x b ab", '($v.any($i ↦ $w) ? "p" | "q")'), "x: q, b: q, ab: p", "an emission");
  const message = ["%rule wrong", ...alternatives, '  %error ($v.any($i ↦ $w) ? "p" | "q")', "%rule text wrong"];
  assert.equal(outcome(message, "x ab", '"s"'), "x: q, ab: p", "a message");
});
