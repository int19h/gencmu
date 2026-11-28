// Static checks of format 50 that read the meaning of an operand: the bag
// reads and structural comparisons through constants and calls, the order
// proof of an emission list, simplification with the value of a constant,
// classification and the scope of private ranked captures.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const pipelineOf = lines => loaders.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The outcome of a pipeline on a text: "ok" with the keys of each output
 * token, the kind of the error, or the load error.
 * @param {string[]} lines
 * @param {string} text
 * @param {any} [options]
 */
function outcome(lines, text, options) {
  let pipeline;
  try {
    pipeline = pipelineOf(lines);
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  const result = pipeline.parse(text, options);
  if (!result.ok) return `${result.error.kind}: ${result.error.message}`;
  return `ok ${(result.stages.at(-1).output ?? []).map((/** @type {any} */ token) => token.props.keys().filter((/** @type {string} */ key) => /^[A-Z]/.test(key)).sort().join(",")).join(" ")}`.trim();
}

/**
 * Caller tokens with the tag A, one for each word of a text.
 * @param {string} text
 */
function wordsOf(text) {
  let offset = 0;
  return { tokens: text.split(" ").map((word, index) => {
    const token = { text: word, props: { A: true, value: word }, span: [index, index + 1], source: [offset, offset + [...word].length] };
    offset += [...word].length + 1;
    return token;
  }) };
}

/**
 * @param {[string, string[], string, string | RegExp, any?][]} cases
 */
function check(cases) {
  for (const [name, lines, text, expected, options] of cases) {
    const got = outcome(lines, text, options);
    if (expected instanceof RegExp) assert.match(got, expected, name);
    else assert.equal(got, expected, name);
  }
}

test("a bag read and a comparison of children read the meaning of their operand", () => {
  const BAG = /a term cannot read the bag of \$/;
  const CHILDREN = /cannot yet compare the compound binding \$g with a pattern that lists children/;
  check([
    ["a literal self pattern", ["%rule text \"a\" → { ($ ∨ $ ≅ #·text<T>)? T }"], "a", BAG],
    ["a self pattern through a constant", ["%const $PAT #·text<T>", "%rule text \"a\" → { ($ ∨ $ ≅ $PAT)? T }"], "a", BAG],
    ["a self pattern through a function", ["%const $F $n ↦ ($n ≅ #·text<T>)", "%rule text \"a\" → { ($ ∨ $F($))? T }"], "a", BAG],
    ["a self pattern through a union constant", ["%const $PAT (#·text<T> ∪ #·other)", "%rule other \"b\"", "%rule text \"a\" → { ($ ∨ $ ≅ $PAT)? T }"], "a", BAG],
    ["the own value through a function", ["%const $F $n ↦ $n'value", "%rule text \"a\" → { value: $F($), image: \"a\" }"], "a", BAG],
    ["a child pattern of $ stays legal", ["%const $OUTPUTS {*$INPUTS, T}", "%const $PAT #text⁅ _ ⁆", "%rule text \"a\" → { ($ ≅ $PAT)? T }"], "a", "ok"],
    ["literal children of a compound binding", ["%rule text $g:(\"a\" \"b\")", "  %conditions $g ≅ #⁅ \"a\" \"b\" ⁆"], "ab", CHILDREN],
    ["children through a constant", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule text $g:(\"a\" \"b\")", "  %conditions $g ≅ $PAT"], "ab", CHILDREN],
    ["children through a constant, negated", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule text $g:(\"a\" \"b\")", "  %conditions $g ≇ $PAT"], "ab", CHILDREN],
    ["children through a pattern constant atom", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule x \"x\"", "%rule text $g:(\"a\" \"b\")", "  %conditions $g ≅ #($PAT ∪ ·x)"], "ab", CHILDREN],
    ["children in a term", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule text $g:(\"a\" \"b\") → { ($g ≅ $PAT)? T }"], "ab", CHILDREN],
  ]);
});

test("the order proof of an emission list holds for any number of routes", () => {
  const head = ["%const $OUTPUTS {}", "%rule a \"a\" → { value: \"a\", image: \"a\" }", "  %emit", "%rule b \"b\" → { value: \"b\", image: \"b\" }", "  %emit"];
  const ORDER = /lists its covers out of the input order/;
  const OVERLAP = /covers input that another of its items covers/;
  /** @param {string[]} lines */
  const loads = lines => { try { pipelineOf([...head, ...lines]); return "loads"; } catch (error) { return /** @type {Error} */ (error).message; } };
  for (const count of [0, 8, 20]) {
    const groups = " (\"c\" | \"d\")".repeat(count);
    assert.match(loads([`%rule text ($x:a $y:b | $y:b $x:a)${groups}`, "  %emit $x{}, $y{}"]), ORDER, `a reversed pair beside ${count} groups`);
    assert.equal(loads([`%rule text ($x:a $y:b | $x:a "c" $y:b)${groups}`, "  %emit $x{}, $y{}"]), "loads", `an ordered pair beside ${count} groups`);
    assert.equal(loads([`%rule text ($y:b | $x:a)${groups}`, "  %emit $x, $y"]), "loads", `an exclusive pair beside ${count} groups`);
    assert.match(loads([`%rule text $x:($y:b "c")${groups}`, "  %emit $x, $y"]), OVERLAP, `a nested pair beside ${count} groups`);
  }
  assert.match(loads(["%rule text $x:a b", "  %emit ${}, $x{}"]), OVERLAP, "a whole item beside a part");
  assert.equal(loads(["%rule text {$x:a / $y:b}", "  %emit $x, $y"]), "loads", "a repetition item before its separator");
  assert.match(loads(["%rule text {$y:b / $x:a}", "  %emit $x, $y"]), ORDER, "a repetition separator before its item");
  assert.match(loads(["%rule text ($x:a $y:b ≻ $y:b $x:a)", "  %emit $x{}, $y{}"]), ORDER, "a ranked pair");
});

test("an empty constant removes the reads of the other operands of an intersection", () => {
  const outputs = "%const $OUTPUTS {A, B, C, Y}";
  check([
    ["a term, where $E becomes empty", [outputs, "%const $E {B}", "%rule text → {Y, *($E ∩ $x.flags)}", "  | A", "  | B $x:A", "%redefine-const $E ($E ∖ {B})"], "a", "ok", wordsOf("a")],
    ["a term, where $E stays {B}", [outputs, "%const $E {B}", "%rule text → {Y, *($E ∩ $x.flags)}", "  | A", "  | B $x:A"], "a", /^load: .*\$x is absent from this expansion/, wordsOf("a")],
    ["a term, with a written empty operand", [outputs, "%rule text → {Y, *({} ∩ $x.flags)}", "  | A", "  | B $x:A"], "a", "ok", wordsOf("a")],
    ["a term, with a gated constant", [outputs, "%const $E {f? B}", "%rule text → {Y, *($E ∩ $x.flags)}", "  | A", "  | B $x:A"], "a", /^load: .*the format 50 loader cannot yet decide whether \$E is empty/, wordsOf("a")],
    ["a condition, where $E becomes empty", [outputs, "%const $E {B}", "%rule text", "  | $x:A", "  | $y:C", "%conditions (($x.flags ∪ ($E ∩ $y.flags)) ≠ {})", "%redefine-const $E {}"], "a", "ok", wordsOf("a")],
    ["a condition, where $E stays {B}", [outputs, "%const $E {B}", "%rule text", "  | $x:A", "  | $y:C", "%conditions (($x.flags ∪ ($E ∩ $y.flags)) ≠ {})"], "a", /^load: .*a condition applies to no alternative/, wordsOf("a")],
  ]);
});

test("the recognizer and the evaluator classify with one index of the effective table", () => {
  const outputs = "%const $OUTPUTS {A, K, L}";
  /** @param {string} table */
  const classifier = table => [outputs, table, "%rule text {w}", "%rule w ^$w:A → {¬A, *$T.classify($w'value)}", "%emit"];
  check([
    ["a computed class and a reference", [outputs, "%const $K \"a\" ++ \"b\"", "%const $T {K: $K, L: {K}}", "%rule text {w}", "%rule w ^$w:A → {¬A, *$T.classify($w'value)}", "%emit"], "ab", "ok K,L", wordsOf("ab")],
    ["a gated item, off", classifier("%const $T {K: [f? \"a\", \"b\"]}"), "a", "ok", wordsOf("a")],
    ["a gated item, on", classifier("%const $T {K: [f? \"a\", \"b\"]}"), "a", "ok K", { ...wordsOf("a"), features: ["f"] }],
    ["a repeated spelling", classifier("%const $T {K: [\"a\", \"a\"]}"), "a", "ok K", wordsOf("a")],
    ["a removed spelling", classifier("%const $T {K: [*([\"a\", \"b\"] ∖ \"a\")]}"), "a b", "ok  K", wordsOf("a b")],
    ["a class of a number", classifier("%const $T {K: 3}"), "a", /^grammar: .*the class K needs a string, a list of strings or a key set/, wordsOf("a")],
    ["a condition that classifies", [outputs, "%const $T {K: [\"a\"]}", "%rule text ^$w:A", "%conditions $T.classify($w'value)'K", "%emit"], "b", /^rejected/, wordsOf("b")],
  ]);
});

test("a private ranked capture fails only where an option leaves it absent", () => {
  const head = ["%const $OUTPUTS {}", "%rule a \"a\" → { value: \"a\", image: \"a\" }", "  %emit", "%rule b \"b\" → { value: \"b\", image: \"b\" }", "  %emit"];
  const ABSENT = /\$x is absent from this expansion/;
  /** @param {string[]} lines */
  const loads = lines => { try { pipelineOf([...head, ...lines]); return "loads"; } catch (error) { return /** @type {Error} */ (error).message; } };
  assert.equal(loads(["%rule text ($x:a ≻ $x:b)", "  %emit $x"]), "loads", "every option binds $x");
  assert.equal(loads(["%rule text ($x:a ≻ b)", "  %emit $x"]), "loads", "an item of $x stands only where $x is present");
  assert.match(loads(["%rule text ($x:a ≻ b)", "  %emit ${image: $x.span.tokens!'image.join(), value: \"\"}"]), ABSENT, "a read of $x on the route without it");
  assert.equal(loads(["%rule text ($x:a $y:b ≻ b)", "  %emit $x{image: $y.span.tokens!'image.join(), value: \"\"}"]), "loads", "$y stands wherever $x does");
  assert.match(loads(["%rule text ($x:a ≻ $y:b)", "%conditions $x.span.tokens!'value.join() = $y.span.tokens!'value.join()"]), /a condition applies to no alternative/, "a condition that reads the values of two options");
  assert.equal(loads(["%rule text ($x:a ≻ $y:b)", "%conditions $x.present ∨ $y.present"]), "loads", "presence tests of two options simplify on each route");
});
