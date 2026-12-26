// Reached checks of format 50 that read the meaning of an operand: the bag
// reads and structural comparisons through constants and calls, the covers
// of an emission list, shared clauses beside constants, classification and
// the scope of private ranked captures (docs/engine.md, "Load and specialization").
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { failedPhase, withPhases } from "./oracle.js";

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

test("a bag read and a comparison of children read the meaning of their operand where they run", () => {
  const BAG = /a term cannot read the bag of \$/;
  const CHILDREN = /cannot yet compare the compound binding \$g with a pattern that lists children/;
  const emitted = ["%const $OUTPUTS {T}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}"];
  check([
    // A true first disjunct skips the read of the bag of $.
    ["a literal self pattern", ["%rule text \"a\" → { ($ ∨ $ ≅ #·text<T>)? T }"], "a", "ok"],
    ["a self pattern through a constant", ["%const $PAT #·text<T>", "%rule text \"a\" → { ($ ∨ $ ≅ $PAT)? T }"], "a", "ok"],
    ["a self pattern through a function", ["%const $F $n ↦ ($n ≅ #·text<T>)", "%rule text \"a\" → { ($ ∨ $F($))? T }"], "a", "ok"],
    ["a self pattern through a union constant", ["%const $PAT (#·text<T> ∪ #·other)", "%rule other \"b\"", "%rule text \"a\" → { ($ ∨ $ ≅ $PAT)? T }"], "a", "ok"],
    // A read that the parse reaches fails there.
    ["a reached self pattern", [...emitted, "%rule text \"a\" → { (¬$ ∨ $ ≅ #·text<T>)? T }", "  %emit"], "a", /^grammar: /],
    ["the own value through a function", [...emitted, "%const $F $n ↦ $n'value", "%rule text \"a\" → { value: $F($), image: \"a\" }", "  %emit"], "a", BAG],
    ["the own value, read early", ["%const $F $n ↦ $n'value", "%rule r \"a\" → { value: $F($), image: \"a\" }", "%rule text $x:r", "  %conditions $x'value = \"a\""], "a", BAG],
    ["a child pattern of $ stays legal", ["%const $OUTPUTS {*$INPUTS, T}", "%const $PAT #text⁅ _ ⁆", "%rule text \"a\" → { ($ ≅ $PAT)? T }"], "a", "ok"],
    ["literal children of a compound binding", ["%rule text $g:(\"a\" \"b\")", "  %conditions $g ≅ #⁅ \"a\" \"b\" ⁆"], "ab", CHILDREN],
    ["children through a constant", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule text $g:(\"a\" \"b\")", "  %conditions $g ≅ $PAT"], "ab", CHILDREN],
    ["children through a constant, negated", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule text $g:(\"a\" \"b\")", "  %conditions $g ≇ $PAT"], "ab", CHILDREN],
    ["children through a pattern constant atom", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule x \"x\"", "%rule text $g:(\"a\" \"b\")", "  %conditions $g ≅ #($PAT ∪ ·x)"], "ab", CHILDREN],
    // A term runs its comparison only where a reader or the publication
    // demands its bag.
    ["children in a term", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule text $g:(\"a\" \"b\") → { ($g ≅ $PAT)? T }"], "ab", "ok"],
    ["children in a term that the stage publishes", [...emitted, "%const $PAT #⁅ \"a\" \"b\" ⁆", "%rule text $g:(\"a\" \"b\") → { ($g ≅ $PAT)? T }", "  %emit"], "ab", CHILDREN],
  ]);
});

test("the covers of an emission list stand in order on the route that the parse takes, for any number of routes", () => {
  const head = ["%const $OUTPUTS {}", "%rule a \"a\" → { value: \"a\", image: \"a\" }", "  %emit", "%rule b \"b\" → { value: \"b\", image: \"b\" }", "  %emit"];
  const ORDER = /^grammar: p\.md:\d+:\d+: the emission of text lists its covers out of the input order of their parts$/;
  const OVERLAP = /^grammar: p\.md:\d+:\d+: the emission of text covers input that another of its items covers$/;
  /** @param {string[]} lines @param {string} text */
  const parse = (lines, text) => published([...head, ...lines], text);
  // Twenty groups expand to a million productions where a parse lowers the
  // grammar, so that size only loads.
  const many = " (\"c\" | \"d\")".repeat(20);
  assert.doesNotThrow(() => pipelineOf([...head, `%rule text ($x:a $y:b | $y:b $x:a)${many}`, "  %emit $x{}, $y{}"]));
  for (const count of [0, 8]) {
    const groups = " (\"c\" | \"d\")".repeat(count);
    const tail = "c".repeat(count);
    const reversed = [`%rule text ($x:a $y:b | $y:b $x:a)${groups}`, "  %emit $x{}, $y{}"];
    assert.equal(parse(reversed, `ab${tail}`), "a/a@0-1 b/b@1-2", `the ordered route of a pair beside ${count} groups`);
    assert.match(parse(reversed, `ba${tail}`), ORDER, `the reversed route of a pair beside ${count} groups`);
    assert.equal(parse([`%rule text ($x:a $y:b | $x:a "c" $y:b)${groups}`, "  %emit $x{}, $y{}"], `acb${tail}`), "a/a@0-1 b/b@2-3", `an ordered pair beside ${count} groups`);
    assert.equal(parse([`%rule text ($y:b | $x:a)${groups}`, "  %emit $x, $y"], `b${tail}`), "b/b@0-1", `an exclusive pair beside ${count} groups`);
    assert.match(parse([`%rule text $x:($y:b "c")${groups}`, "  %emit $x, $y"], `bc${tail}`), OVERLAP, `a nested pair beside ${count} groups`);
  }
  assert.match(parse(['%rule text $x:a b → {value: "t", image: "t"}', "  %emit ${}, $x{}"], "ab"), OVERLAP, "a whole item beside a part");
  assert.match(parse(["%rule text ($x:a $y:b ≻ $y:b $x:a)", "  %emit $x{}, $y{}"], "ba"), ORDER, "a ranked pair");
});

test("two captures below one repetition can stand in either order across its visits", () => {
  const head = ["%const $OUTPUTS {}", "%rule a \"a\" → { value: \"a\", image: \"a\" }", "  %emit", "%rule b \"b\" → { value: \"b\", image: \"b\" }", "  %emit"];
  const VISITS = /^grammar: p\.md:\d+:\d+: the emission of text lists its covers out of the input order of their parts on two visits of a repetition$/;
  // Two visits publish out of order on aba, abab and ba, and in order on a
  // text with one visit of each.
  for (const [body, reversed, ordered] of [["{$x:a / $y:b}", "aba", "a"], ["{$y:b / $x:a}", "bab", "b"], ["{($x:a $y:b)}", "abab", "ab"], ["{($x:a | $y:b)}", "ba", "ab"]]) {
    assert.match(published([...head, `%rule text ${body}`, "  %emit $x, $y"], reversed), VISITS, body);
    assert.doesNotMatch(published([...head, `%rule text ${body}`, "  %emit $x, $y"], ordered), /^grammar/, `${body} on ${ordered}`);
  }
  // One list, two repetitions in order, and a conjunction stay legal.
  check([
    ["one list in a repetition", [...head, "%rule text {$x:a}", "  %emit $x"], "aa", "ok"],
    ["two repetitions in order", [...head, "%rule text {$x:a} {$y:b}", "  %emit $x, $y"], "aabb", "ok"],
    ["a conjunction", [...head, "%rule text ($x:a & $y:b)", "  %emit $x, $y"], "ab", "ok"],
  ]);
});

test("a forward of a part that hands on no token covers nothing", () => {
  const ghost = ["%const $OUTPUTS {}", "%rule sink \"a\"", "%rule ghost $s:sink", "  %emit $s", "%rule real \"b\" → { value: \"b\", image: \"b\" }", "  %emit"];
  /** @param {string[]} lines */
  const published = lines => pipelineOf(lines).parse("ab").stages.at(-1).output.map((/** @type {any} */ token) => `${token.props.value("value")}@${token.span.join("-")}`);
  for (const emit of ["  %emit $y, $x", "  %emit $x, $y", "  %emit $y"]) {
    assert.deepEqual(published([...ghost, "%rule text $x:ghost $y:real", emit]), ["b@1-2"], emit);
  }
  assert.deepEqual(published([...ghost.filter(line => line !== "  %emit $s"), "%rule text $x:ghost $y:real", "  %emit $y, $x"]), ["b@1-2"], "a ghost with no emission");
  // A forward of a part that does write a token keeps its place.
  const head = ["%const $OUTPUTS {}", "%rule a \"a\" → { value: \"a\", image: \"a\" }", "  %emit", "%rule b \"b\" → { value: \"b\", image: \"b\" }", "  %emit"];
  assert.match(pipelineOf([...head, "%rule fw $s:a", "  %emit $s", "%rule text $x:fw $y:b", "  %emit $y, $x"]).parse("ab").error?.message ?? "", /lists its covers out of the input order of their parts$/);
});

test("a shared term or clause reads each capture that it names, whatever a constant holds", () => {
  const outputs = "%const $OUTPUTS {A, B, C, Y}";
  const defaults = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}";
  const term = (/** @type {string} */ constant) => [outputs, constant, "%rule text → {Y, *($E ∩ $x.flags)}", "  | A", "  | B $x:A"];
  // A term that no reader demands stays dormant. A demand on the A
  // alternative reaches the missing x, whatever $E holds.
  for (const constant of ["%const $E {}", "%const $E {B}", "%const $E {f? B}"]) {
    assert.equal(outcome(term(constant), "a", wordsOf("a")), "ok", constant);
    assert.match(outcome([defaults, ...term(constant), "%emit"], "a", wordsOf("a")), /^grammar: p\.md:\d+:27: \$x is absent from this expansion$/, `${constant}, emitted`);
  }
  // The B A alternative binds x and reads its flags.
  assert.equal(outcome([defaults, ...term("%const $E {A}"), "%emit"], "b a", { tokens: [{ text: "b", props: { B: true, value: "b" }, span: [0, 1], source: [0, 1] }, { text: "a", props: { A: true, value: "a" }, span: [1, 2], source: [2, 3] }] }),
    "ok A,Y");
  // A clause that names both x and y runs on no alternative, so both
  // alternatives parse.
  for (const constant of ["%const $E {}", "%const $E {B}"]) {
    assert.equal(outcome([outputs, constant, "%rule text", "  | $x:A", "  | $y:C", "%conditions (($x.flags ∪ ($E ∩ $y.flags)) ≠ {})"], "a", wordsOf("a")), "ok", constant);
  }
});

test("a comparison of literals decides no unit of a shared clause, as one with a constant does not", () => {
  // Each comparison stands beside a read of $v, so a unit without $v never
  // runs the clause (docs/engine.md, "3.6 Clauses").
  const node = [["$v:\"x\" | \"y\"", "x", "y"], ["($v:\"x\" ≻ \"y\")", "x", "y"]];
  const more = [["($v:\"x\" ≻ \"y\") | \"z\"", "x", "y", "z"], ["{$v:\"x\"} \"q\" | \"y\"", "xq", "y"], ["([$v:\"x\"] \"q\" ≻ \"p\") | \"y\"", "xq", "y"]];
  /** @type {[string[], string[][], boolean?][]} */
  const cases = [[["1 = 2", "$N = 2"], [...node, ...more]], [["¬(1 = 1)", "¬($N = 1)"], node], [["\"a\" = \"b\"", "$S = \"b\""], node], [["1 = 1", "$N = 1"], node, true]];
  for (const [comparisons, bodies, holds] of cases) for (const comparison of comparisons) for (const [body, bound, ...others] of bodies) {
    const read = body.includes("\"q\"") ? "$v.any($i ↦ $i.ends-input)" : "$v.ends-input";
    const pipeline = pipelineOf(["%const $OUTPUTS {}", "%const $N 1", "%const $S \"a\"", `%rule text ${body}`, "%conditions", `  ${comparison} ∧ ${read}`]);
    const accepts = (/** @type {string} */ text) => { const result = pipeline.parse(text); return result.ok || result.error.kind; };
    // The unit with $v runs the clause, and no other unit does.
    assert.equal(accepts(bound), holds || "rejected", `${body}, ${comparison}, on ${bound}`);
    for (const text of others) assert.equal(accepts(text), true, `${body}, ${comparison}, on ${text}`);
  }
});

test("a binding test of a missing capture still decides a shared clause", () => {
  const clause = (/** @type {string} */ condition) => ["%const $OUTPUTS {}", "%rule text $v:\"x\" | \"y\"", "%conditions", `  ${condition}`];
  for (const condition of ["$v ∧ $v.ends-input", "$v.present ∧ $v.ends-input"]) assert.match(outcome(clause(condition), "y"), /^rejected/, condition);
  for (const condition of ["¬$v ∨ 1 = 2", "¬$v.present ∨ $v.ends-input"]) assert.equal(outcome(clause(condition), "y"), "ok", condition);
  for (const text of ["x", "y"]) assert.match(outcome(clause("1 = 2"), text), /^rejected/, `no read, on ${text}`);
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
    // The lookup reads each effective class entry, so a number fails at the
    // first lookup.
    ["a class of a number", classifier("%const $T {K: 3}"), "a", /^grammar: p\.md:5:12: the class K of \$T needs a string, a list of strings or a key set/, wordsOf("a")],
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
  const route = ["%rule text ($x:a ≻ b)", "  %emit ${image: $x.span.tokens!'image.join(), value: \"\"}"];
  assert.equal(loads(route), "loads", "a read of $x loads");
  assert.match(published([...head, ...route], "b"), ABSENT, "a read of $x on the route without it");
  assert.equal(published([...head, ...route], "a"), "/a@0-1", "a read of $x on the route with it");
  assert.equal(loads(["%rule text ($x:a $y:b ≻ b)", "  %emit $x{image: $y.span.tokens!'image.join(), value: \"\"}"]), "loads", "$y stands wherever $x does");
  // A clause that reads two options runs on no unit of the ranked choice.
  const options = ["%rule text ($x:a ≻ $y:b)", "%conditions $x.span.tokens!'value.join() = $y.span.tokens!'value.join()"];
  assert.equal(loads(options), "loads", "a condition that reads the values of two options");
  assert.equal(published([...head, ...options], "a"), "a/a@0-1", "the first option alone");
  assert.equal(published([...head, ...options], "b"), "b/b@0-1", "the second option alone");
  assert.equal(loads(["%rule text ($x:a ≻ $y:b)", "%conditions $x.present ∨ $y.present"]), "loads", "presence tests of two options simplify on each route");
});

test("a static check reads the version of a name that its use selects", () => {
  const BAG = /a term cannot read the bag of \$/;
  const CHILDREN = /cannot yet compare the compound binding \$g with a pattern that lists children/;
  check([
    ["a redefined pattern with children, ≅", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%redefine-const $PAT ($PAT ∪ #·other)", "%rule other \"c\"", "%rule text $g:(\"a\" \"b\")", "%conditions $g ≅ $PAT"], "ab", CHILDREN],
    ["a redefined pattern with children, ≇", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%redefine-const $PAT ($PAT ∪ #·other)", "%rule other \"c\"", "%rule text $g:(\"a\" \"b\")", "%conditions $g ≇ $PAT"], "ab", CHILDREN],
    // A true first disjunct skips the read of the bag of $.
    ["a redefined self pattern", ["%const $PAT #·text<T>", "%redefine-const $PAT ($PAT ∪ #·other)", "%rule other \"b\"", "%rule text \"a\" → { ($ ∨ $ ≅ $PAT)? T }"], "a", "ok"],
    ["a redefined function", ["%const $F $n ↦ ($n ≅ #·text<T>)", "%redefine-const $F $n ↦ $F($n)", "%rule text \"a\" → { ($ ∨ $F($))? T }"], "a", "ok"],
    ["a pattern through two calls", ["%const $ID $n ↦ $n", "%const $PAT #·text<T>", "%rule text \"a\" → { ($ ∨ $ ≅ $ID($ID($PAT)))? T }"], "a", "ok"],
    ["a redefinition with no children", ["%const $OUTPUTS {*$INPUTS, T}", "%const $PAT #·other", "%redefine-const $PAT ($PAT ∪ #·more)", "%rule other \"c\"", "%rule more \"d\"", "%rule text $g:(\"a\" \"b\")", "%conditions $g ≇ $PAT"], "ab", "ok"],
    ["a redefinition of patterns of other rules", ["%const $OUTPUTS {*$INPUTS, T}", "%const $PAT #·other", "%redefine-const $PAT ($PAT ∪ #·more)", "%rule other \"b\"", "%rule more \"c\"", "%rule text \"a\" → { ($ ≅ $PAT)? T }"], "a", "ok"],
  ]);
});

test("a classifier lookup reads the effective entries of its table, and an absent class gives no match", () => {
  /** @param {string[]} table @param {string} condition @param {Record<string, string> | RegExp} expected @param {string} name */
  const classified = (table, condition, expected, name) => {
    const lines = [...table, "%rule text $x:_", `%conditions ${condition}`];
    if (expected instanceof RegExp) {
      assert.match(outcome(lines, "a", wordsOf("a")), expected, name);
      return;
    }
    for (const [text, want] of Object.entries(expected)) assert.match(outcome(lines, text, wordsOf(text)), new RegExp(`^${want}`), `${name}, on ${text}`);
  };
  classified(["%const $REF {Absent}", "%const $T {K: $REF}"], "¬($T.classify($x'value)'K)", { a: "ok", b: "ok" }, "a reference through a constant to an absent class");
  classified(["%const $T {K: {Absent}}"], "$T.classify($x'value)'K", { a: "rejected", b: "rejected" }, "a direct reference to an absent class");
  classified(["%const $BASE {A: \"a\"}", "%const $T {*$BASE, K: {A}}"], "$T.classify($x'value)'K", { a: "ok", b: "rejected" }, "a class that a splat supplies");
  classified(["%const $BASE {A: \"a\"}", "%const $REF {A}", "%const $T {*$BASE, K: $REF}"], "$T.classify($x'value)'K", { a: "ok", b: "rejected" }, "a splat supplier through a constant");
  classified(["%const $T {A: \"a\", K: {A}}"], "$T.classify($x'value)'K", { a: "ok", b: "rejected" }, "a class of the table itself");
  classified(["%const $T {A: \"a\"}", "%redefine-const $T {*$T, K: {A}}"], "$T.classify($x'value)'K", { a: "ok", b: "rejected" }, "a class of an earlier version");
  classified(["%const $T {f? A: \"a\", K: {A}}"], "¬($T.classify($x'value)'K)", { a: "ok", b: "ok" }, "a class that a gate removes stays known");
  classified(["%const $T {K}"], "$T.classify($x'value)'K", /the class K of \$T has no value/, "a bare class");
  classified(["%const $T {K}", "%redefine-const $T {*$T, K: \"a\"}"], "$T.classify($x'value)'K", { a: "ok", b: "rejected" }, "a bare class that a later version gives a value");
  classified(["%const $BASE {K}", "%const $T {*$BASE}"], "$T.classify($x'value)'K", /the class K of \$T has no value/, "a bare class through a splat");
  classified(["%const $T {A: \"a\", K: {A: \"x\"}}"], "$T.classify($x'value)'K", /needs a string, a list of strings or a key set of classes/, "a valued entry in a reference");
});

test("a classification can write the value where some version supplies the class value, also through a splat", () => {
  const defaults = "%const $DEFAULTS $n ↦ { value: $n.children!'value.join(), image: $n.children!'image.join() }";
  /** @param {string[]} table */
  const lines = table => [defaults, ...table, "%rule u \"a\" → {*$T.classify(\"a\")}", "%rule text $x:u", "  %conditions $x'value = \"a\""];
  // The classification gives value bare, which the string check of the
  // node rejects where the stage publishes it.
  const published = (/** @type {string[]} */ table) => [defaults, ...table, "%const $OUTPUTS {}", "%rule text \"a\" → {*$T.classify(\"a\")}", "  %emit"];
  const BARE_VALUE = /^grammar: p\.md:\d+:19: the splat gives the node's string key value a value that is not a string$/;
  assert.match(outcome(published(["%const $T {value: [\"a\"]}"]), "a"), BARE_VALUE, "a class value in the table");
  assert.match(outcome(published(["%const $BASE {value: [\"a\"]}", "%const $T {*$BASE}"]), "a"), BARE_VALUE, "a class value through a splat");
  assert.equal(outcome(published(["%const $T {K: [\"a\"]}"]), "a"), "ok", "no class value, published");
  // Recognition cannot yet compute the stored value of a node that a table
  // with a class named value can give, so an early read refuses there.
  assert.match(outcome(lines(["%const $T {value: [\"a\"]}"]), "a"), /^grammar: p\.md:8:17: the format 50 recognizer cannot yet compute the stored value /, "a class value, read early");
  assert.equal(outcome(lines(["%const $T {K: [\"a\"]}"]), "a"), "ok", "no class value");
});

/**
 * The tokens that a pipeline publishes on a text, each as value/image@span,
 * the kind and message of a failed parse, or the load error.
 * @param {string[]} lines
 * @param {string} text
 */
function published(lines, text) {
  let pipeline;
  try {
    pipeline = pipelineOf(lines);
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  const result = pipeline.parse(text);
  if (!result.ok) return `${result.error.kind}: ${result.error.message}`;
  const output = result.stages.at(-1).output;
  if (!output) return "ok";
  return output.map((/** @type {any} */ token) => `${token.props.value("value")}/${token.props.value("image")}@${token.span.join("-")}`).join(" ");
}

/** @param {[string, string[], Record<string, string | RegExp> | RegExp][]} cases */
function answers(cases) {
  for (const [name, lines, expected] of cases) {
    if (expected instanceof RegExp) {
      assert.match(published(lines, ""), expected, name);
      continue;
    }
    for (const [text, want] of Object.entries(expected)) {
      if (want instanceof RegExp) assert.match(published(lines, text), want, `${name}, on ${text}`);
      else assert.equal(published(lines, text), want, `${name}, on ${text}`);
    }
  }
}

const VISITS = /^grammar: p\.md:\d+:13: the emission of text lists its covers out of the input order of their parts on two visits of a repetition$/;

test("the order proof reads the producers of each call with its arguments", () => {
  const head = ["%const $OUTPUTS {}", "%rule f(@P) @P", "%rule real \"b\" → {value:\"b\", image:\"b\"}", "  %emit"];
  answers([
    ["a literal argument forwards no token", [...head, "%rule text {$x:f(\"a\") $y:real}", "  %emit $x, $y"], { ab: "b/b@1-2", abab: "b/b@1-2 b/b@3-4" }],
    ["a literal argument, in the other order", [...head, "%rule text {$x:f(\"a\") $y:real}", "  %emit $y, $x"], { ab: "b/b@1-2", abab: "b/b@1-2 b/b@3-4" }],
    ["the writer alone", [...head, "%rule text {$x:f(\"a\") $y:real}", "  %emit $y"], { abab: "b/b@1-2 b/b@3-4", bb: /^rejected/ }],
    ["the literal in place", [...head, "%rule text {$x:\"a\" $y:real}", "  %emit $x, $y"], { abab: "b/b@1-2 b/b@3-4", bb: /^rejected/ }],
    ["a parenthesized argument", [...head, "%rule text {$x:f((\"a\")) $y:real}", "  %emit $x, $y"], { abab: "b/b@1-2 b/b@3-4" }],
    ["an argument that writes", [...head, "%rule text {$x:f(real) $y:real}", "  %emit $x, $y"], { bb: "b/b@0-1 b/b@1-2", bbbb: VISITS }],
  ]);
});

test("the order proof reads every alternative of a rule, those of its extensions included", () => {
  const head = ["%const $OUTPUTS {}", "%rule real \"a\" → {value:\"a\",image:\"a\"}", "  %emit", "%rule b \"b\" → {value:\"b\",image:\"b\"}", "  %emit"];
  const text = ["%rule text {$x:child $y:b}", "  %emit $x, $y"];
  answers([
    ["an extension adds an alternative that writes nothing", [...head, "%rule child real", "%extend-rule child \"c\"", ...text], { cbcb: "b/b@1-2 b/b@3-4", abab: VISITS }],
    ["the same alternatives in one statement", [...head, "%rule child real | \"c\"", ...text], { cbcb: "b/b@1-2 b/b@3-4", abab: VISITS }],
    ["the writer added by the extension", [...head, "%rule child \"c\"", "%extend-rule child real", ...text], { cbcb: "b/b@1-2 b/b@3-4", abab: VISITS }],
  ]);
});

test("the order proof reads the definitions that run", () => {
  const head = ["%const $OUTPUTS {}", "%rule real \"b\" → {value:\"b\", image:\"b\"}", "  %emit"];
  const text = ["%rule text {$x:g $y:real}", "  %emit $x, $y"];
  answers([
    ["an erased part forwards no token", [...head, "%rule g real", "  %erased", ...text], { bbbb: "b/b@1-2 b/b@3-4" }],
    // A later redefinition of the template replaces the local extension.
    ["a template redefinition removes a local extension", [...head, "%rule f(@P) @P", "%rule g = f(\"a\")", "%extend-rule g real", "%redefine-rule f(@P) @P", ...text],
      { abab: "b/b@1-2 b/b@3-4" }],
    // A later extension of the template reaches a locally redefined instance.
    ["a template extension reaches a locally redefined instance", [...head, "%rule f(@P) @P", "%rule g = f(\"a\")", "%redefine-rule g \"a\"", "%extend-rule f(@P) real", ...text],
      { abab: "b/b@1-2 b/b@3-4", bbbb: VISITS }],
  ]);
});

test("a property of a constant keeps the version that holds its payload", () => {
  const heads = {
    plain: ["%const $BOX {k:\"a\"}"],
    "a property of the version before": ["%const $BOX {k:\"a\"}", "%redefine-const $BOX {k:$BOX'k}"],
    "the version before as a payload": ["%const $BOX \"a\"", "%redefine-const $BOX {k:$BOX}"],
    "another constant": ["%const $PRE {k:\"a\"}", "%const $BOX {k:$PRE'k}"],
  };
  for (const [name, head] of Object.entries(heads)) {
    answers([
      [`${name}, in a value`, [...head, "%const $OUTPUTS {}", "%rule text \"a\" → {value: $BOX'k, image:\"a\"}", "  %emit"], { a: "a/a@0-1" }],
      [`${name}, in a feature condition`, [...head, "%features f", "  %conditions $BOX'k = \"a\"", "%rule text f? \"a\""], { a: "ok" }],
      [`${name}, unused`, [...head, "%rule text \"a\""], { a: "ok" }],
      [`${name}, in a constant`, [...head, "%const $C ($BOX'k ++ \"\")", "%rule text \"a\""], { a: "ok" }],
    ]);
  }
  answers([
    ["the version before gives the payload", ["%const $BOX \"stored\"", "%redefine-const $BOX {k:$BOX}", "%const $OUTPUTS {}", "%rule text \"a\" → {value:$BOX'k,image:\"display\"}", "  %emit"],
      { a: "stored/display@0-1" }],
    ["another constant gives the payload", ["%const $PRE \"stored\"", "%const $BOX {k:$PRE}", "%const $OUTPUTS {}", "%rule text \"a\" → {value:$BOX'k,image:\"display\"}", "  %emit"],
      { a: "stored/display@0-1" }],
  ]);
});

test("the classifier check reads the effective table of the version that each receiver selects", () => {
  const classify = ["%rule text $x:_", "  %conditions ¬($T.classify($x'value)'K)"];
  // A reference to an absent class gives no match, so the negated lookup
  // holds.
  const NEVER = { a: "ok", b: "ok" };
  answers([
    ["a reference that a splat brings", ["%const $BASE {K:{Never}}", "%const $T {*$BASE}", ...classify], NEVER],
    ["a reference that an alias brings", ["%const $BASE {K:{Never}}", "%const $T $BASE", ...classify], NEVER],
    ["a reference in place", ["%const $T {K:{Never}}", ...classify], NEVER],
    // A gated reference needs a supplier only in an invocation that keeps it.
    ["a gated reference", ["%const $T {f? K:{Never}}", ...classify], { a: "ok" }],
    ["a duplicate write", ["%const $T {K:{Never}, K:\"a\"}", ...classify], /^load: .*duplicate direct write for K/],
    // Deletions apply before the test of the effective payload.
    ["a valued entry that a deletion removes", ["%const $T {K:{Z: \"a\", ¬Z}}", ...classify], { a: "ok", b: "ok" }],
    ["an empty key set", ["%const $T {K:{}}", ...classify], { a: "ok", b: "ok" }],
    ["a deleted class", ["%const $T {K:{Never}, ¬K}", ...classify], { a: "ok", b: "ok" }],
    ["an empty difference", ["%const $T {K: ({Never} ∖ {Never})}", ...classify], { a: "ok", b: "ok" }],
    ["a splat and a deletion", ["%const $V {Z:\"payload\"}", "%const $T {K:{*$V, ¬Z}}", ...classify], { a: "ok" }],
    ["an explicit empty key set beside the splat source", ["%const $V {Z:\"payload\"}", "%const $T {K:{}}", ...classify], { a: "ok" }],
    ["a splat of a valued entry", ["%const $V {Z:\"payload\"}", "%const $T {K:{*$V}}", ...classify],
      { a: /^grammar: p\.md:4:12: the class K of \$T needs a string, a list of strings or a key set of classes, and Z has a value$/ }],
  ]);
  const gated = pipelineOf(["%const $T {f? K:{Never}}", ...classify]);
  assert.equal(gated.parse("a", { features: ["f"] }).ok, true);
});

test("the checks of routes, permissions and interfaces read the definitions that run", () => {
  answers([
    ["a replaced definition gives no route", ["%rule r \"a\"", "%redefine-rule r \"a\" → {k:\"y\"}", "%rule text $x:r", "  %conditions $x'k = \"y\""], { a: "ok" }],
    // On the route of b the key is absent, so the selector gives false,
    // which the equality cannot compare with a string.
    ["a local extension of a bound instance gives a route", ["%rule f(@P) @P → {k:\"y\"}", "%rule g = f(\"a\")", "%extend-rule g \"b\"", "%rule text $x:g", "  %conditions $x'k = \"y\""],
      { a: "ok", b: /^grammar: p\.md:8:20: = requires comparable operands of one type$/ }],
    ["a bound instance with one route", ["%rule f(@P) @P → {k:\"y\"}", "%rule g = f(\"a\")", "%rule text $x:g", "  %conditions $x'k = \"y\""], { a: "ok" }],
    ["a replaced version gives no permission", ["%const $X $INPUTS", "%redefine-const $X {}", "%rule text \"a\" → {*$X}"], { a: "ok" }],
  ]);
  // The input states of a stage come from the version that each splat of
  // the stage before it selects.
  const two = ["```jbogenbau", "%stage one", "%ambiguity-resolution greedy", "%const $B {k}", "%redefine-const $B {k:\"x\"}", "%const $OUTPUTS {k}", "%rule text {letter}",
    "%rule letter $c:_ → {value: $c'value, image: $c'image, *$B}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%rule text $t:_",
    "  %conditions $t.has(k) ∧ $t'k = \"x\"", "```", ""].join("\n");
  assert.equal(loaders.loadPipelineSources({ "p.md": two }, "p.md").parse("a").ok, true, "a replaced version gives the next stage no bare key");
});

test("a check of a splat reads the effective entries of its constant", () => {
  answers([
    // The string check of a node runs where the stage publishes it.
    ["an alias gives a node a list image", ["%const $OUTPUTS {}", "%const $A {image: [\"x\"]}", "%const $B $A", "%rule text \"a\" → {value: \"v\", *$B}", "  %emit"],
      { a: /^grammar: p\.md:\d+:\d+: the splat gives the node's string key image a value that is not a string$/ }],
    ["a splat gives a node a list image", ["%const $OUTPUTS {}", "%const $A {image: [\"x\"]}", "%const $B {*$A}", "%rule text \"a\" → {value: \"v\", *$B}", "  %emit"],
      { a: /^grammar: p\.md:\d+:\d+: the splat gives the node's string key image a value that is not a string$/ }],
    ["a node that the stage does not publish", ["%const $A {image: [\"x\"]}", "%const $B {*$A}", "%rule text \"a\" → {*$B}"], { a: "ok" }],
    // A mask that reads a name is checked at specialization.
    ["a splat gives the output mask a valued entry", ["%const $A {k:\"x\"}", "%const $B {*$A}", "%const $OUTPUTS {*$B}", "%rule text \"a\""],
      { a: /^grammar: p\.md:4:12: \$OUTPUTS cannot give the key k a value$/ }],
  ]);
});

test("each statement of a template takes the arguments of each call, by position", () => {
  const defaults = ["%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  answers([
    // The origin test fails where the recognizer applies it to the rule.
    ["an extension keeps the origin test of the definition", ["%rule r \"a\"", "%rule t(@X) @X<_Elided>", "%extend-rule t(@X) \"b\"", "%rule text t(r)"],
      { a: /^grammar: p\.md:5:15: the _Elided origin test applies only to a terminal, and the argument is a rule$/, b: "ok" }],
    ["an extension keeps the term of the definition", ["%const $L [\"a\"]", "%const $OUTPUTS {}", "%rule t(@X) \"a\" → {value: @X, image: \"a\"}", "%extend-rule t(@X) \"b\"", "%rule text t(= $L)", "  %emit"],
      { a: /^grammar: p\.md:6:20: a value or image needs a string$/ }],
    ["a renamed parameter keeps its expression position", ["%rule r \"a\"", "%const $OUTPUTS {}", "%rule t(@X) \"a\" → {value: @X, image: \"a\"}", "%extend-rule t(@Y) \"b\"", "%rule text t(r)"],
      /^load: .*the argument for @X of t stands in an expression/],
    // The filter reads the keys of v, whose term recognition cannot yet
    // compute, so the filter refuses where it runs.
    ["a key read through a renamed parameter reads the actual of its position", [...defaults, "%rule text f(v)", "%rule f(@V) @V<K>", "%extend-rule f(@W) \"z\"",
      "%rule v $a:_ → {($a'value.split(\"x\").join(\"-\") = \"a\")? K}"], { a: /^grammar: p\.md:9:37: the format 50 recognizer cannot yet compute this string$/ }],
    // A read of the value of a binding reads the statements of its
    // template: x stores y, and c joins its input.
    ["a binding has the alternatives of each statement of its template", [...defaults, "%rule t(@X) @X → {value: \"y\"}", "%extend-rule t(@X) \"c\"", "%rule a = t(\"x\")",
      "%rule v $x:a → {($x'value ≠ \"y\")? K}", "%rule text v<K>"], { x: /^rejected/, c: "" }],
  ]);
});

test("only an unguarded writer is a certain producer of the order proof", () => {
  const head = ["%const $OUTPUTS {}", "%rule b \"b\" → {value:\"b\", image:\"b\"}", "  %emit", "%rule ghost \"a\""];
  answers([
    // A false guard: no visit of ghost gives a token, and the stage checks
    // what an enabled guarded writer publishes.
    ["a false guard", [...head, "  %emit {}? $ {value:\"g\", image:\"G\"}", "%rule text {$x:ghost $y:b}", "  %emit $x, $y"], { abab: "b/b@1-2 b/b@3-4" }],
    ["a false guard, the writer alone", [...head, "  %emit {}? $ {value:\"g\", image:\"G\"}", "%rule text {$x:ghost $y:b}", "  %emit $y"], { abab: "b/b@1-2 b/b@3-4" }],
    ["a feature gate", [...head, "  %emit f? $ {value:\"g\", image:\"G\"}", "%rule text {$x:ghost $y:b}", "  %emit $x, $y"], { abab: "b/b@1-2 b/b@3-4" }],
    ["no guard", [...head, "  %emit ${value:\"g\", image:\"G\"}", "%rule text {$x:ghost $y:b}", "  %emit $x, $y"], { ab: "g/G@0-1 b/b@1-2", abab: VISITS }],
  ]);
});

test("a payload keeps the environment of the function that builds it", () => {
  const rule = ["%const $OUTPUTS {}", "%rule text \"a\" → {value:$B'k, image:\"display\"}", "  %emit"];
  answers([
    ["a named argument", ["%const $MAKE $q ↦ {k:$q}", "%const $B $MAKE(\"stored\")", ...rule], { a: "stored/display@0-1" }],
    ["the implicit item", ["%const $MAKE $q ↦ {k:'}", "%const $B $MAKE(\"stored\")", ...rule], { a: "stored/display@0-1" }],
    ["the payload in place", ["%const $B {k:\"stored\"}", ...rule], { a: "stored/display@0-1" }],
  ]);
});

test("the string requirement applies to the effective value and image of each node", () => {
  const SPLAT = { a: /^grammar: p\.md:7:50: the splat gives the node's string key image a value that is not a string$/ };
  answers([
    ["a later write wins over a splat", ["%const $A {image:[\"bad\"]}", "%const $B $A", "%const $OUTPUTS {}", "%rule text \"a\" → {*$B,image:\"display\",value:\"stored\"}", "  %emit"],
      { a: "stored/display@0-1" }],
    ["the splat wins", ["%const $A {image:[\"bad\"]}", "%const $B $A", "%const $OUTPUTS {}", "%rule text \"a\" → {image:\"display\",value:\"stored\",*$B}", "  %emit"], SPLAT],
    // An ordinary constant is no node, so any payload can stand in it.
    ["an ordinary constant with a list image", ["%const $L [\"bad\"]", "%const $C {image:$L}", "%const $OUTPUTS {}", "%rule text \"a\" → {value:\"stored\", image:\"display\"}", "  %emit"],
      { a: "stored/display@0-1" }],
    // A capture read has the type of the rule bag of the definition that runs.
    ["a capture read of a list", ["%const $DEFAULTS $n ↦ {value:\"a\",image:\"a\"}", "%const $OUTPUTS {}", "%rule r \"a\" → {k:\"z\"}", "%redefine-rule r \"a\" → {k:[\"z\"]}",
      "%rule text $x:r → {value:$x'k, image:\"a\"}", "  %emit"], { a: /^grammar: p\.md:8:20: a value or image needs a string$/ }],
    ["a capture read of a string", ["%const $DEFAULTS $n ↦ {value:\"a\",image:\"a\"}", "%const $OUTPUTS {}", "%rule r \"a\" → {k:\"z\"}",
      "%rule text $x:r → {value:$x'k, image:\"a\"}", "  %emit"], { a: "z/a@0-1" }],
    ["a concatenation of a capture read of a list", ["%const $DEFAULTS $n ↦ {value:\"a\",image:\"a\"}", "%const $OUTPUTS {memo}", "%rule r \"a\" → {k:\"z\"}",
      "%redefine-rule r \"a\" → {k:[\"z\"]}", "%rule text $x:r → {memo:$x'k ++ \"\"}", "  %emit"], { a: /^grammar: p\.md:8:27: an operand of concatenation is of type list$/ }],
    ["the same concatenation, unpublished", ["%const $DEFAULTS $n ↦ {value:\"a\",image:\"a\"}", "%const $OUTPUTS {}", "%rule r \"a\" → {k:\"z\"}",
      "%redefine-rule r \"a\" → {k:[\"z\"]}", "%rule text $x:r → {memo:$x'k ++ \"\"}"], { a: "" }],
  ]);
});

test("the classifier check reads tables that copies, calls and set operations build", () => {
  const classify = ["%rule text $x:_", "  %conditions ¬($T.classify($x'value)'K)"];
  // A reference to an absent class gives no match.
  const NEVER = { a: "ok", b: "ok" };
  answers([
    ["a copied entry", ["%const $BASE {K:{Never}}", "%const $T {$BASE'K}", ...classify], NEVER],
    ["a copied string entry", ["%const $BASE {K:\"a\"}", "%const $T {$BASE'K}", ...classify], { a: /^rejected/, b: "ok" }],
    ["a table that a call returns", ["%const $ID $q ↦ $q", "%const $T $ID({K:{Never}})", ...classify], NEVER],
    ["a table that a call builds", ["%const $MAKE $q ↦ {K:$q}", "%const $T $MAKE({Never})", ...classify], NEVER],
    // The right operand of a difference removes keys and supplies none.
    ["a difference supplies none of its right operand", ["%const $T {K:{Never}, *({} ∖ {Never})}", ...classify], NEVER],
    // A deletion in an operand leaves the key absent there.
    ["an intersection with an empty set", ["%const $T {K: ({Never} ∩ {Never, ¬Never})}", ...classify], { a: "ok", b: "ok" }],
    ["an intersection with a written empty set", ["%const $T {K: ({Never} ∩ {})}", ...classify], { a: "ok", b: "ok" }],
    ["a literal reference", ["%const $T {K:{Never}}", ...classify], NEVER],
  ]);
});

test("the index of a classifier checks every entry, and a reference to an absent class adds no match", async () => {
  const { ClassIndex } = await import("../src/format50/evaluate.js");
  const { Bag, BARE, valued } = await import("../src/format50/bag.js");
  const references = (/** @type {[string, any][]} */ ...entries) => valued(Bag.from(entries));
  // A reference to a name that the table does not hold gives no seed and no error.
  const table = Bag.from([["A", valued("a")], ["B", references(["A", BARE], ["Missing", BARE])], ["C", references(["Missing", BARE])]]);
  assert.deepEqual(new ClassIndex(table, "$T").classes("a"), ["A", "B"]);
  assert.deepEqual(new ClassIndex(Bag.from([["K", references(["Never", BARE])]]), "$T").classes("a"), []);
  // A bare class fails, even beside a reference to an absent class.
  assert.throws(() => new ClassIndex(Bag.from([["C", references(["Missing", BARE])], ["D", BARE]]), "$T"),
    /the class D of \$T has no value: an effective classifier entry cannot be bare/);
  assert.throws(() => new ClassIndex(Bag.from([["K", references(["A", valued("x")])]]), "$T"),
    /the class K of \$T needs a string, a list of strings or a key set of classes, and A has a value/);
});

test("a computed receiver of a classification has its table checked where the lookup runs", () => {
  const head = ["%const $OUTPUTS {*$INPUTS, K, L}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}"];
  const term = (/** @type {string} */ receiver) => `%rule text $a:A → {*${receiver}.classify("a")}`;
  assert.equal(outcome([...head, "%const $F $n ↦ {K}", term("$F(1)"), "%emit"], "a", wordsOf("a")),
    "grammar: p.md:6:17: the class K of $F(…) has no value: an effective classifier entry cannot be bare");
  // A reference to an absent class gives no match.
  assert.equal(outcome([...head, "%const $F $n ↦ {K: {M}}", term("$F(1)"), "%emit"], "a", wordsOf("a")), "ok");
  assert.equal(outcome([...head, "%const $P {t: {K: {M}}}", term("$P't"), "%emit"], "a", wordsOf("a")), "ok");
  assert.equal(outcome([...head, "%const $F $n ↦ {K: [\"a\"], L: {K}}", term("$F(1)"), "%emit"], "a", wordsOf("a")), "ok K,L");
});

test("a closed condition folds beside a condition that reads a constant", () => {
  const y = "$y.span.tokens!'value.join()";
  const W = '%const $W ["la", "le", "lo"]';
  const rule = "%rule text $x:A $y:A";
  const tokens = { tokens: [{ text: "x", span: [0, 1], source: [0, 1], props: { A: true, value: "lE" } }, { text: "y", span: [1, 2], source: [1, 2], props: { A: true, value: "mi" } }] };
  for (const [lines, accepted] of /** @type {[string[], boolean][]} */ ([
    [[W, rule, `%conditions (${y} ∉ $W), ¬($W ∖ ["lo", "le", "la"])`], true],
    [[W, rule, `%conditions (${y} ∉ $W), ¬($W ∖ ["la"])`], false],
    [['%const $S "la.le.lo".split(".")', rule, `%conditions (${y} ∉ $S), ¬($S ∖ "lo.le.la".split("."))`], true],
    [[W, rule, `%conditions (${y} ∈ $W) ∨ (1 = 1)`], true],
    [[W, rule, `%conditions (${y} ∈ $W) ∨ (1 = 2)`], false],
    [[W, rule, `%conditions (${y} ∉ $W), ¬(1 = 2)`], true],
    [['%const $M "mi"', rule, `%conditions (${y} = $M), (1 = 1)`], true],
  ])) assert.equal(pipelineOf(lines).parse("xy", tokens).ok, accepted, lines.join(" / "));
});

test("a closed condition that reads a constant is checked where it runs, so an uncalled template loads", () => {
  for (const [constant, condition, error] of [
    ['%const $K {A}', '"a" ∈ "a".split($K)', "grammar: p.md:6:29: a bag is not a string"],
    ['%const $E ""', '"a" ∈ "a".split($E)', "grammar: p.md:6:22: split has an empty delimiter"],
    ['%const $S "a"', '¬({A} ∩ $S)', "grammar: p.md:6:19: ∩ requires compatible operands"],
  ]) {
    assert.equal(outcome([constant, '%rule text "a"', `%conditions ${condition}`], "a"), error, condition);
    assert.equal(outcome([constant, "%rule unused(@X) @X", `%conditions ${condition}`, '%rule text "a"'], "a"), "ok", `${condition} in a template`);
  }
  // A computed empty delimiter fails only where its evaluation runs, so a
  // short circuit that skips it keeps the text.
  assert.equal(outcome(['%const $E ""', '%rule text "a"', "%conditions $'value = \"a\" ∨ \"a\" ∈ \"ab\".split($E ++ $E)"], "a"), "ok");
  assert.match(outcome(['%const $E ""', '%rule text "a"', "%conditions $'value = \"b\" ∨ \"a\" ∈ \"ab\".split($E ++ $E)"], "a"), /^grammar: .*empty delimiter/);
  // A valid closed condition of an uncalled template loads.
  for (const [constant, condition] of [['%const $L ["a"]', '"a" ∈ $L'], ['%const $D "."', '"a" ∈ "a".split($D)']]) {
    assert.equal(outcome([constant, "%rule unused(@X) @X", `%conditions ${condition}`, '%rule text "a"'], "a"), "ok", condition);
  }
  // A false closed condition of a called template removes its production.
  assert.match(outcome(['%const $E "."', "%rule t(@X) @X", '%conditions ¬("a" ∈ "a".split($E))', '%rule text t("a")'], "a"), /^rejected: /);
  // A closed guard of a bag entry folds in a template too.
  const guarded = (/** @type {string} */ member) => ['%const $W ["a"]', "%const $OUTPUTS {A, B}",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}",
    "%rule text {w}", `%rule t(@X) $x:@X → {("${member}" ∈ $W)? B}`, "%rule w t(A)", "%emit"];
  assert.equal(outcome(guarded("a"), "a", wordsOf("a")), "ok B");
  assert.equal(outcome(guarded("b"), "a", wordsOf("a")), "ok");
});

test("a comparison checks its operand types through calls and properties of constants", () => {
  answers([
    ["a call", ["%const $F $n ↦ {B}", "%rule text $a:A", "%conditions $F(1) = \"a\""], { a: /^grammar: p\.md:6:19: = requires comparable operands of one type$/ }],
    ["a property of a constant", ["%const $P {k: {B}}", "%rule text $a:A", "%conditions $P'k = \"a\""], { a: /^grammar: p\.md:6:18: = requires comparable operands of one type$/ }],
  ]);
  assert.doesNotThrow(() => pipelineOf(["%const $F $n ↦ \"a\"", "%rule text $a:A", "%conditions $F(1) = \"a\""]));
});

test("the output mask rejects a valued member that any form of an entry or a value gives", () => {
  const mask = (/** @type {string[]} */ lines) => [...lines, "%rule text A"];
  answers([
    // A mask that reads a name or a call is checked at specialization. A
    // closed mask fails at load.
    ["a splat of a call", mask(["%const $F $n ↦ {K: \"v\"}", "%const $OUTPUTS {*$F(1)}"]), { a: /^grammar: p\.md:4:17: \$OUTPUTS cannot give the key K a value$/ }],
    ["a splat of a bag", mask(["%const $OUTPUTS {*{K: \"v\"}}"]), /^load: .*\$OUTPUTS cannot give the key K a value/],
    ["an alias", mask(["%const $P {K: \"v\"}", "%const $OUTPUTS $P"]), { a: /^grammar: p\.md:4:12: \$OUTPUTS cannot give the key K a value$/ }],
    ["a copy of a valued entry", mask(["%const $P {K: \"v\"}", "%const $OUTPUTS {$P'K}"]), { a: /^grammar: p\.md:4:12: \$OUTPUTS cannot give the key K a value$/ }],
  ]);
  // Key sets, bare copies and the permission set are members without values.
  for (const lines of [
    ["%const $P {K: \"v\"}", "%const $Q {B}", "%const $OUTPUTS {*($P ∪ $Q)}"],
    ["%const $P {K: \"v\"}", "%const $OUTPUTS $P.keys"],
    ["%const $OUTPUTS {B, *$INPUTS}"],
    ["%const $P {K}", "%const $OUTPUTS {$P'K}"],
    ["%const $OUTPUTS {$INPUTS'B}"],
    ["%const $OUTPUTS {B}", "%redefine-const $OUTPUTS {*$OUTPUTS, *$INPUTS}"],
    ["%const $OUTPUTS $INPUTS"],
  ]) assert.doesNotThrow(() => pipelineOf(mask(lines)), lines.join(" / "));
});

test("a mask reads the version that each use selects, and a cycle fails at its closing read", () => {
  const mask = (/** @type {string[]} */ constants, /** @type {string} */ key) => [...constants, "%rule r $x:_ → {*$x.select($M)}", "%rule text $v:r", `  %conditions $v.has(${key})`];
  const token = { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props: { K: true, k: true } }] };
  const previous = ["%const $M {K}", "%redefine-const $M $M"];
  assert.equal(pipelineOf(mask(previous, "K")).parse("a", token).ok, true, "the version before keeps K");
  assert.equal(pipelineOf(mask(previous, "k")).parse("a", token).error?.kind, "rejected", "the version before drops k");

  const cycle = ["%const $H $M", "%const $M $H"];
  for (const key of ["K", "k"]) {
    const pipeline = pipelineOf(mask(cycle, key));
    const { value, events } = withPhases(() => pipeline.parse("a", token));
    assert.equal(value.error?.kind, "grammar", `a cycle with ${key}`);
    assert.equal(value.error.message, "p.md:4:11: a cycle of constants reaches $M");
    assert.equal(failedPhase(events), "recognition");
    assert.equal(events.some(event => event.failed && event.refused), false);
  }
});

test("a closed part of a version reads the version before it, for each vector of features", () => {
  // The feature changes the answer of the first version, so each vector has
  // its own grammar of recognition.
  const lines = ["%const $T $n ↦ $n.overlaps({One, f? Two})", "%redefine-const $T $n ↦ $n.has(K) ∧ ¬$T({Two})",
    "%redefine-const $T $n ↦ $n.has(Three) ∨ $T($n) ∧ ¬$T({Three})", "%rule text $x:r", "%conditions $T($x)", '%rule r "a" → {K,value:"a"}'];
  const pipeline = pipelineOf(lines);
  for (const [features, ok] of /** @type {[string[], boolean][]} */ ([[[], true], [["f"], false], [[], true]])) {
    assert.equal(pipeline.parse("a", { features }).ok, ok, `features ${features.join()}`);
  }
});
