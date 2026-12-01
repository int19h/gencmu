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
  assert.match(loads(['%rule text $x:a b → {value: "t", image: "t"}', "  %emit ${}, $x{}"]), OVERLAP, "a whole item beside a part");
  assert.match(loads(["%rule text ($x:a $y:b ≻ $y:b $x:a)", "  %emit $x{}, $y{}"]), ORDER, "a ranked pair");
});

test("two captures below one repetition can stand in either order across its visits", () => {
  const head = ["%const $OUTPUTS {}", "%rule a \"a\" → { value: \"a\", image: \"a\" }", "  %emit", "%rule b \"b\" → { value: \"b\", image: \"b\" }", "  %emit"];
  const VISITS = /lists its covers out of the input order of their parts on two visits of a repetition/;
  /** @param {string[]} lines */
  const loads = lines => { try { pipelineOf([...head, ...lines]); return "loads"; } catch (error) { return /** @type {Error} */ (error).message; } };
  // On aba, abab and ba, these publish out of order, so each fails at load.
  for (const body of ["{$x:a / $y:b}", "{$y:b / $x:a}", "{($x:a $y:b)}", "{($x:a | $y:b)}"]) {
    assert.match(loads([`%rule text ${body}`, "  %emit $x, $y"]), VISITS, body);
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
  assert.throws(() => pipelineOf([...head, "%rule fw $s:a", "  %emit $s", "%rule text $x:fw $y:b", "  %emit $y, $x"]), /lists its covers out of the input order of their parts$/);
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
    // The load check reads each effective class entry, so a number fails
    // at load and not at the first lookup.
    ["a class of a number", classifier("%const $T {K: 3}"), "a", /^load: .*the class K of \$T needs a string, a list of strings or a key set/, wordsOf("a")],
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

test("a static check reads the version of a name that its use selects", () => {
  const BAG = /a term cannot read the bag of \$/;
  const CHILDREN = /cannot yet compare the compound binding \$g with a pattern that lists children/;
  check([
    ["a redefined pattern with children, ≅", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%redefine-const $PAT ($PAT ∪ #·other)", "%rule other \"c\"", "%rule text $g:(\"a\" \"b\")", "%conditions $g ≅ $PAT"], "ab", CHILDREN],
    ["a redefined pattern with children, ≇", ["%const $PAT #⁅ \"a\" \"b\" ⁆", "%redefine-const $PAT ($PAT ∪ #·other)", "%rule other \"c\"", "%rule text $g:(\"a\" \"b\")", "%conditions $g ≇ $PAT"], "ab", CHILDREN],
    ["a redefined self pattern", ["%const $PAT #·text<T>", "%redefine-const $PAT ($PAT ∪ #·other)", "%rule other \"b\"", "%rule text \"a\" → { ($ ∨ $ ≅ $PAT)? T }"], "a", BAG],
    ["a redefined function", ["%const $F $n ↦ ($n ≅ #·text<T>)", "%redefine-const $F $n ↦ $F($n)", "%rule text \"a\" → { ($ ∨ $F($))? T }"], "a", BAG],
    ["a pattern through two calls", ["%const $ID $n ↦ $n", "%const $PAT #·text<T>", "%rule text \"a\" → { ($ ∨ $ ≅ $ID($ID($PAT)))? T }"], "a", BAG],
    ["a redefinition with no children", ["%const $OUTPUTS {*$INPUTS, T}", "%const $PAT #·other", "%redefine-const $PAT ($PAT ∪ #·more)", "%rule other \"c\"", "%rule more \"d\"", "%rule text $g:(\"a\" \"b\")", "%conditions $g ≇ $PAT"], "ab", "ok"],
    ["a redefinition of patterns of other rules", ["%const $OUTPUTS {*$INPUTS, T}", "%const $PAT #·other", "%redefine-const $PAT ($PAT ∪ #·more)", "%rule other \"b\"", "%rule more \"c\"", "%rule text \"a\" → { ($ ≅ $PAT)? T }"], "a", "ok"],
  ]);
});

test("the classifier check reads the suppliers of a table as its effective entries get them", () => {
  const NO_SUPPLIER = (/** @type {string} */ name) => new RegExp(`${name} has no supplier in any version of the classifier \\$T`);
  /** @param {string[]} table @param {string} condition @param {Record<string, string> | RegExp} expected @param {string} name */
  const classified = (table, condition, expected, name) => {
    const lines = [...table, "%rule text $x:_", `%conditions ${condition}`];
    if (expected instanceof RegExp) {
      assert.match(outcome(lines, "a", wordsOf("a")), expected, name);
      return;
    }
    for (const [text, want] of Object.entries(expected)) assert.match(outcome(lines, text, wordsOf(text)), new RegExp(`^${want}`), `${name}, on ${text}`);
  };
  classified(["%const $REF {Absent}", "%const $T {K: $REF}"], "¬($T.classify($x'value)'K)", NO_SUPPLIER("Absent"), "a reference through a constant to an absent class");
  classified(["%const $T {K: {Absent}}"], "$T.classify($x'value)'K", NO_SUPPLIER("Absent"), "a direct reference to an absent class");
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
  // The exact classification gives value bare, which the string check of
  // the node rejects at load, before recognition reads the value.
  const BARE_VALUE = /^load: .*the splat gives the node's string key value a value that is not a string/;
  assert.match(outcome(lines(["%const $T {value: [\"a\"]}"]), "a"), BARE_VALUE, "a class value in the table");
  assert.match(outcome(lines(["%const $BASE {value: [\"a\"]}", "%const $T {*$BASE}"]), "a"), BARE_VALUE, "a class value through a splat");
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

const VISITS = /^load: .*the emission of text lists its covers out of the input order of their parts on two visits of a repetition/;

test("the order proof reads the producers of each call with its arguments", () => {
  const head = ["%const $OUTPUTS {}", "%rule f(@P) @P", "%rule real \"b\" → {value:\"b\", image:\"b\"}", "  %emit"];
  answers([
    ["a literal argument forwards no token", [...head, "%rule text {$x:f(\"a\") $y:real}", "  %emit $x, $y"], { ab: "b/b@1-2", abab: "b/b@1-2 b/b@3-4" }],
    ["a literal argument, in the other order", [...head, "%rule text {$x:f(\"a\") $y:real}", "  %emit $y, $x"], { ab: "b/b@1-2", abab: "b/b@1-2 b/b@3-4" }],
    ["the writer alone", [...head, "%rule text {$x:f(\"a\") $y:real}", "  %emit $y"], { abab: "b/b@1-2 b/b@3-4", bb: /^rejected/ }],
    ["the literal in place", [...head, "%rule text {$x:\"a\" $y:real}", "  %emit $x, $y"], { abab: "b/b@1-2 b/b@3-4", bb: /^rejected/ }],
    ["a parenthesized argument", [...head, "%rule text {$x:f((\"a\")) $y:real}", "  %emit $x, $y"], { abab: "b/b@1-2 b/b@3-4" }],
    ["an argument that writes", [...head, "%rule text {$x:f(real) $y:real}", "  %emit $x, $y"], VISITS],
  ]);
});

test("the order proof reads every alternative of a rule, those of its extensions included", () => {
  const head = ["%const $OUTPUTS {}", "%rule real \"a\" → {value:\"a\",image:\"a\"}", "  %emit", "%rule b \"b\" → {value:\"b\",image:\"b\"}", "  %emit"];
  const text = ["%rule text {$x:child $y:b}", "  %emit $x, $y"];
  answers([
    ["an extension adds an alternative that writes nothing", [...head, "%rule child real", "%extend-rule child \"c\"", ...text], VISITS],
    ["the same alternatives in one statement", [...head, "%rule child real | \"c\"", ...text], VISITS],
    ["the writer added by the extension", [...head, "%rule child \"c\"", "%extend-rule child real", ...text], VISITS],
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
      VISITS],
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
  const NEVER = /^load: .*Never has no supplier in any version of the classifier \$T/;
  answers([
    ["a reference that a splat brings", ["%const $BASE {K:{Never}}", "%const $T {*$BASE}", ...classify], NEVER],
    ["a reference that an alias brings", ["%const $BASE {K:{Never}}", "%const $T $BASE", ...classify], NEVER],
    ["a reference in place", ["%const $T {K:{Never}}", ...classify], /^load: p\.md:4:15: Never has no supplier in any version of the classifier \$T/],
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
      /^load: .*the class K of \$T needs a string, a list of strings or a key set of classes, and Z has a value/],
  ]);
  const gated = pipelineOf(["%const $T {f? K:{Never}}", ...classify]);
  assert.match(gated.parse("a", { features: ["f"] }).error?.message ?? "", /Never has no supplier in any version of the classifier \$T/);
});

test("the checks of routes, permissions and interfaces read the definitions that run", () => {
  answers([
    ["a replaced definition gives no route", ["%rule r \"a\"", "%redefine-rule r \"a\" → {k:\"y\"}", "%rule text $x:r", "  %conditions $x'k = \"y\""], { a: "ok" }],
    ["a local extension of a bound instance gives a route", ["%rule f(@P) @P → {k:\"y\"}", "%rule g = f(\"a\")", "%extend-rule g \"b\"", "%rule text $x:g", "  %conditions $x'k = \"y\""],
      /^load: .*the read of 'k on \$x can reach an absent payload/],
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
    ["an alias gives a node a list image", ["%const $A {image: [\"x\"]}", "%const $B $A", "%rule text \"a\" → {*$B}"],
      /^load: .*the splat gives the node's string key image a value that is not a string/],
    ["a splat gives a node a list image", ["%const $A {image: [\"x\"]}", "%const $B {*$A}", "%rule text \"a\" → {*$B}"],
      /^load: .*the splat gives the node's string key image a value that is not a string/],
    ["a splat gives the output mask a valued entry", ["%const $A {k:\"x\"}", "%const $B {*$A}", "%const $OUTPUTS {*$B}", "%rule text \"a\""],
      /^load: p\.md:4:12: \$OUTPUTS cannot give the key k a value/],
  ]);
});

test("each statement of a template takes the arguments of each call, by position", () => {
  const defaults = ["%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  answers([
    ["an extension keeps the origin test of the definition", ["%rule r \"a\"", "%rule t(@X) @X<_Elided>", "%extend-rule t(@X) \"b\"", "%rule text t(r)"],
      /^load: .*the _Elided origin test applies only to a terminal, and the argument is a rule/],
    ["an extension keeps the term of the definition", ["%const $L [\"a\"]", "%const $OUTPUTS {}", "%rule t(@X) \"a\" → {value: @X, image: \"a\"}", "%extend-rule t(@X) \"b\"", "%rule text t(= $L)"],
      /^load: .*a value or image needs a string/],
    ["a renamed parameter keeps its expression position", ["%rule r \"a\"", "%const $OUTPUTS {}", "%rule t(@X) \"a\" → {value: @X, image: \"a\"}", "%extend-rule t(@Y) \"b\"", "%rule text t(r)"],
      /^load: .*the argument for @X of t stands in an expression/],
    ["a key read through a renamed parameter reads the actual of its position", [...defaults, "%rule text f(v)", "%rule f(@V) @V<K>", "%extend-rule f(@W) \"z\"",
      "%rule v $a:_ → {($a'value.split(\"x\").join(\"-\") = \"a\")? K}"], /^load: .*the format 50 recognizer cannot yet compute this string/],
    // The certificate of a binding reads each statement of its template.
    ["a binding has the alternatives of each statement of its template", [...defaults, "%rule t(@X) @X → {value: \"y\"}", "%extend-rule t(@X) \"c\"", "%rule a = t(\"x\")",
      "%rule v $x:a → {($x'value ≠ \"y\")? K}", "%rule text v<K>"], /^load: .*has no proof that the value equals the join of its input: a: alternative 1 writes or keeps a value/],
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
    ["no guard", [...head, "  %emit ${value:\"g\", image:\"G\"}", "%rule text {$x:ghost $y:b}", "  %emit $x, $y"], VISITS],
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
  const SPLAT = /^load: .*the splat gives the node's string key image a value that is not a string/;
  answers([
    ["a later write wins over a splat", ["%const $A {image:[\"bad\"]}", "%const $B $A", "%const $OUTPUTS {}", "%rule text \"a\" → {*$B,image:\"display\",value:\"stored\"}", "  %emit"],
      { a: "stored/display@0-1" }],
    ["the splat wins", ["%const $A {image:[\"bad\"]}", "%const $B $A", "%const $OUTPUTS {}", "%rule text \"a\" → {image:\"display\",value:\"stored\",*$B}", "  %emit"], SPLAT],
    // An ordinary constant is no node, so any payload can stand in it.
    ["an ordinary constant with a list image", ["%const $L [\"bad\"]", "%const $C {image:$L}", "%const $OUTPUTS {}", "%rule text \"a\" → {value:\"stored\", image:\"display\"}", "  %emit"],
      { a: "stored/display@0-1" }],
    // A capture read has the type of the rule bag of the definition that runs.
    ["a capture read of a list", ["%const $DEFAULTS $n ↦ {value:\"a\",image:\"a\"}", "%const $OUTPUTS {}", "%rule r \"a\" → {k:\"z\"}", "%redefine-rule r \"a\" → {k:[\"z\"]}",
      "%rule text $x:r → {value:$x'k, image:\"a\"}", "  %emit"], /^load: .*a value or image needs a string/],
    ["a capture read of a string", ["%const $DEFAULTS $n ↦ {value:\"a\",image:\"a\"}", "%const $OUTPUTS {}", "%rule r \"a\" → {k:\"z\"}",
      "%rule text $x:r → {value:$x'k, image:\"a\"}", "  %emit"], { a: "z/a@0-1" }],
    ["a concatenation of a capture read of a list", ["%const $DEFAULTS $n ↦ {value:\"a\",image:\"a\"}", "%const $OUTPUTS {}", "%rule r \"a\" → {k:\"z\"}",
      "%redefine-rule r \"a\" → {k:[\"z\"]}", "%rule text $x:r → {memo:$x'k ++ \"\"}"], /^load: .*an operand of concatenation is of type list/],
  ]);
});

test("the classifier check reads tables that copies, calls and set operations build", () => {
  const classify = ["%rule text $x:_", "  %conditions ¬($T.classify($x'value)'K)"];
  const NEVER = /^load: .*Never has no supplier in any version of the classifier \$T/;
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

test("a computed receiver of a classification has its table checked where the evaluator knows it", () => {
  const term = (/** @type {string} */ receiver) => `%rule text $a:A → {*${receiver}.classify("a")}`;
  answers([
    ["a bare class of a call", ["%const $F $n ↦ {K}", term("$F(1)"), "%emit"], /^load: .*the class K of \$F\(…\) has no value: an effective classifier entry cannot be bare/],
    ["a missing class of a call", ["%const $F $n ↦ {K: {M}}", term("$F(1)"), "%emit"], /^load: .*M has no supplier in the classifier \$F\(…\)/],
    ["a missing class of a property", ["%const $P {t: {K: {M}}}", term("$P't"), "%emit"], /^load: .*M has no supplier in the classifier \$P't/],
  ]);
  assert.doesNotThrow(() => pipelineOf(["%const $F $n ↦ {K: [\"a\"], L: {K}}", term("$F(1)"), "%emit"]));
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

test("a closed condition that reads a constant is checked at load, in a rule and in an uncalled template", () => {
  for (const [constant, condition, error] of [
    ['%const $K {A}', '"a" ∈ "a".split($K)', /^load: .*:6:29: a method has the wrong receiver or arguments/],
    ['%const $E ""', '"a" ∈ "a".split($E)', /^load: .*:6:29: a split delimiter cannot be empty/],
    ['%const $S "a"', '¬({A} ∩ $S)', /^load: .*∩ requires compatible operands/],
  ]) {
    assert.match(outcome([constant, '%rule text "a"', `%conditions ${condition}`], "a"), error, condition);
    assert.match(outcome([constant, "%rule unused(@X) @X", `%conditions ${condition}`, '%rule text "a"'], "a"), error, `${condition} in a template`);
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
    ["a call", ["%const $F $n ↦ {B}", "%rule text $a:A", "%conditions $F(1) = \"a\""], /^load: .*= requires comparable operands of one type/],
    ["a property of a constant", ["%const $P {k: {B}}", "%rule text $a:A", "%conditions $P'k = \"a\""], /^load: .*= requires comparable operands of one type/],
  ]);
  assert.doesNotThrow(() => pipelineOf(["%const $F $n ↦ \"a\"", "%rule text $a:A", "%conditions $F(1) = \"a\""]));
});

test("the output mask rejects a valued member that any form of an entry or a value gives", () => {
  const mask = (/** @type {string[]} */ lines) => [...lines, "%rule text A"];
  answers([
    ["a splat of a call", mask(["%const $F $n ↦ {K: \"v\"}", "%const $OUTPUTS {*$F(1)}"]), /^load: .*\$OUTPUTS cannot give the key K a value/],
    ["a splat of a bag", mask(["%const $OUTPUTS {*{K: \"v\"}}"]), /^load: .*\$OUTPUTS cannot give the key K a value/],
    ["an alias", mask(["%const $P {K: \"v\"}", "%const $OUTPUTS $P"]), /^load: .*\$OUTPUTS cannot give the key K a value/],
    ["a copy of a valued entry", mask(["%const $P {K: \"v\"}", "%const $OUTPUTS {$P'K}"]), /^load: .*\$OUTPUTS cannot give the key K a value/],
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

test("a mask folds through the version that each use selects, and a cycle is a diagnostic", () => {
  const mask = (/** @type {string[]} */ constants, /** @type {string} */ key) => [...constants, "%rule r $x:_ → {*$x.select($M)}", "%rule text $v:r", `  %conditions $v.has(${key})`];
  const token = { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props: { K: true, k: true } }] };
  /** @param {string[]} lines */
  const verdict = lines => {
    try {
      return pipelineOf(lines).parse("a", token).ok ? "accepted" : "rejected";
    } catch (error) {
      return `load: ${/** @type {Error} */ (error).message}`;
    }
  };
  assert.equal(verdict(mask(["%const $M {K}", "%redefine-const $M $M"], "K")), "accepted", "the version before keeps K");
  assert.equal(verdict(mask(["%const $M {K}", "%redefine-const $M $M"], "k")), "rejected", "the version before drops k");
  for (const key of ["K", "k"]) assert.match(verdict(mask(["%const $H $M", "%const $M $H"], key)), /^load: .*a cycle of constants reaches/, `a cycle, with ${key}`);
});
