// The semantic checks of format 50 that wait for the operation that needs
// them: types of constants and rules, resolved pattern depth, patterns of
// erased rules, splices of named targets, template growth, template
// targets and omitted defaults. Each family has an input or a mode that
// never reaches the check, and one that does, with the phase and the site
// of the failure (docs/engine.md, "Load and specialization").
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Loader50 } from "../src/format50/loader.js";
import { withPhases, failedPhase } from "./oracle.js";
import { hooks, newWork } from "../src/testing.js";

/** @type {Map<string, string | undefined>} */
const bundledTexts = new Map();

/**
 * A file of this package, as the bundled loader reads it.
 * @param {string} file
 */
function readBundled(file) {
  if (!bundledTexts.has(file)) {
    const relative = file === "data/unicode/unicode-names-reference.txt" ? "data/unicode/unicode-names.txt" : file;
    let text;
    try {
      text = readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");
    } catch {
      text = undefined;
    }
    bundledTexts.set(file, text);
  }
  return bundledTexts.get(file);
}

/** @param {Record<string, string>} documents */
const read = documents => (/** @type {string} */ file) => documents[file] ?? readBundled(file);

/** @param {string[]} lines */
const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The caller tokens of a list of letters: each has the text of its letter
 * and the key of its capital, and the given keys.
 * @param {string} letters
 * @param {Record<string, Record<string, any>>} [props]
 */
function tokens(letters, props = {}) {
  return letters.split(" ").filter(Boolean).map((letter, index) => ({
    text: letter, props: props[letter] ?? { [letter.toUpperCase()]: true }, span: [index, index + 1], source: [index * 2, index * 2 + 1],
  }));
}

/**
 * The outcome of a pipeline on caller tokens, with the phase that failed:
 * `load: …`, `ok`, or `PHASE: KIND: …`. A precise refusal shows as
 * `PHASE refusal: KIND: …`.
 * @param {Loader50} loader
 * @param {string} letters
 * @param {any} [options]
 * @param {Record<string, Record<string, any>>} [props]
 */
function run(loader, letters, options = {}, props = {}) {
  const { value, events } = withPhases(() => {
    let pipeline;
    try {
      pipeline = loader.pipeline("p.md");
    } catch (error) {
      return `load: ${/** @type {Error} */ (error).message}`;
    }
    const list = tokens(letters, props);
    const result = pipeline.parse(list.map(token => token.text).join(" "), { ...options, tokens: list });
    return result.ok ? "ok" : `${result.error.kind}: ${result.error.message}`;
  });
  if (value.startsWith("load: ") || value === "ok") return value;
  const refused = events.some(event => event.edge === "exit" && event.refused);
  return `${failedPhase(events) ?? "none"}${refused ? " refusal" : ""}: ${value}`;
}

/**
 * The outcome from the source, and from its DOM supplied in its place.
 * @param {string[]} lines
 * @param {string} letters
 * @param {any} [options]
 */
function bothWays(lines, letters, options = {}) {
  const text = fence(lines);
  const fromSource = run(new Loader50(read({ "p.md": text })), letters, options);
  let json;
  try {
    json = JSON.stringify(new Loader50(read({ "p.md": text })).documentDom("p.md", [], true));
  } catch (error) {
    return { fromSource, fromDom: `load: ${/** @type {Error} */ (error).message}` };
  }
  const supplied = new Loader50(read({}));
  supplied.supplyDom("p.md", json);
  return { fromSource, fromDom: run(supplied, letters, options) };
}

/**
 * The outcome of a one-stage grammar on caller tokens.
 * @param {string[]} lines
 * @param {string} letters
 * @param {any} [options]
 * @param {Record<string, Record<string, any>>} [props]
 */
function outcome(lines, letters, options = {}, props = {}) {
  return run(new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines]) })), letters, options, props);
}

// A directly named template family in a body or a target is the wrong
// written category, at load, even where the parse stops before its stage.
// An exact call, a named instance and a family pattern are legal.
test("template targets: a directly named family", () => {
  const stages = ["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {*$INPUTS}", "%rule text A", "%emit",
    "%stage second", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text A"];
  const family = '%rule tail(@X) @X';
  const query = (target) => [...stages, `%conditions $.parse(… ${target})`, family];
  const direct = "load: p.md:11:14: stage second: a bare template reference must name one instance";
  assert.deepEqual(bothWays(query("tail"), "a"), { fromSource: direct, fromDom: direct });
  assert.equal(run(new Loader50(read({ "p.md": fence(query("tail")) })), "a", { until: "first" }), direct);
  assert.equal(run(new Loader50(read({ "p.md": fence([...stages, "%conditions $.followed-by(tail)", family]) })), "a"),
    "load: p.md:11:14: stage second: a bare template reference must name one instance");
  assert.equal(run(new Loader50(read({ "p.md": fence([...stages.slice(0, 8), "%rule text tail", family]) })), "a"),
    "load: p.md:10:1: stage second: a bare template reference must name one instance");
  assert.equal(run(new Loader50(read({ "p.md": fence(query("tail(A)")) })), "a"), "ok");
  assert.equal(run(new Loader50(read({ "p.md": fence([...query("t1"), "%rule t1 = tail(A)"]) })), "a"), "ok");
  assert.equal(run(new Loader50(read({ "p.md": fence([...stages.slice(0, 8), "%rule text $x:tail(A)", "%conditions ($x ≅ #tail)", family]) })), "a"), "ok");
});

// A template that passes a family to an exact target fails where its
// reader runs, at the actual, with the reader as context. A branch that
// never demands the target parses, with zero, one or two instances.
test("template targets: a family that an argument passes", () => {
  for (const instances of [[], ["%rule t1 = tail(A)"], ["%rule t1 = tail(A)", "%rule t2 = tail(B)"]]) {
    const lines = ["%rule p(@T) A %conditions $.parse(… @T)", "%rule text p(tail) | B", "%rule tail(@X) @X", ...instances];
    assert.equal(outcome(lines, "b"), "ok");
    assert.equal(outcome(lines, "a"), "recognition: grammar: p.md:6:14: a bare template reference must name one instance, in p(tail) called at p.md:6:12");
  }
});
// A constant whose operands have the wrong types, or whose value fails,
// fails where an operation reads it. A rule checks the types of its
// operands where it demands them. The first operand that fails reports.
test("types: constants and rules", () => {
  const badPattern = ['%const $S ["a", "b"]', "%const $P #$S"];
  assert.equal(outcome([...badPattern, "%rule text ε"], ""), "ok");
  assert.equal(outcome([...badPattern, "%rule text $x:A | B", "%conditions ($x ≅ $P)"], "b"), "ok");
  assert.equal(outcome([...badPattern, "%rule text $x:A | B", "%conditions ($x ≅ $P)"], "a"), "recognition: grammar: p.md:6:12: a pattern atom requires a string or pattern constant");
  const split = ['%const $E ""', '%const $S "a".split($E)'];
  assert.equal(outcome([...split, "%rule text A"], "a"), "ok");
  assert.equal(outcome([...split, "%rule text $x:A", '%conditions "a" ∈ $S'], "a"), "recognition: grammar: p.md:6:14: split has an empty delimiter");
  const template = ['%const $Bad "bad"', "%rule use(@T) $x:_", "%conditions ($x ≅ #_<@T $Bad>)"];
  assert.equal(outcome([...template, "%rule text Z use(_General_Category_Letter) | A"], "a"), "ok");
  assert.equal(outcome([...template, "%rule text Z use(_General_Category_Letter) | A"], "z a"), "recognition: grammar: p.md:7:25: a tag set is needed here, not a string");
  assert.equal(outcome([...template, "%rule text use(_General_Category_Letter) Q"], "a"), "recognition: grammar: p.md:7:25: a tag set is needed here, not a string");
  const both = (condition) => ['%const $E ""', '%const $Bad "bad"', "%rule use(@T) $x:_", `%conditions ${condition}`, "%rule text use(_General_Category_Letter)"];
  assert.equal(outcome(both('("a".split($E).present ∧ ($x ≅ #_<@T $Bad>))'), "a"), "recognition: grammar: p.md:8:17: split has an empty delimiter");
  assert.equal(outcome(both('(($x ≅ #_<@T $Bad>) ∧ "a".split($E).present)'), "a"), "recognition: grammar: p.md:8:26: a tag set is needed here, not a string");
  // An obligatory closed role keeps its load check.
  assert.equal(outcome(['%redefine-const $OUTPUTS ["a"]', "%rule text A"], "a"), "load: p.md:5:1: $OUTPUTS must be a key set");
});

// An omitted head whose explicit default fails its head test fails where
// recognition takes the omission, at the `≝`, also in a query and in a
// reconstruction. A default that passes permits the omission, and a written
// head tests its stored value. The failure waits for the neighbor
// obligations of its proof: it fires without them, goes away with a proof
// that breaks them, and survives ranking on a proof that meets them.
test("defaults: an elidable head", () => {
  const bad = ['%const $BAD "jei"'];
  assert.equal(outcome([...bad, '%rule text [+JI="jie" ≝ $BAD] → {value: $.span.tokens!\'value.join()}'], ""), "recognition: grammar: p.md:6:23: a default fails its head test");
  assert.equal(outcome([...bad, '%rule text [+JI="jie" ≝ $BAD] Q'], ""), "recognition: grammar: p.md:6:23: a default fails its head test");
  assert.equal(outcome([...bad, '%rule text B [+JI="jie" ≝ $BAD] | A'], "a"), "ok");
  assert.equal(outcome([...bad, '%rule text B [+JI="jie" ≝ $BAD] | A'], "b"), "recognition: grammar: p.md:6:25: a default fails its head test");
  assert.equal(outcome(['%rule text [+JI="jie" ≝ "jie"] → {value: $.span.tokens!\'value.join()}'], ""), "ok");
  assert.equal(outcome([...bad, "%rule text A", "%conditions $.parse(… r)", '%rule r [+JI="jie" ≝ $BAD]'], "a"), "recognition: grammar: p.md:8:20: a default fails its head test");
  const restored = (value) => [...bad, "%rule text $x:s", "%conditions $x.without-elision.parse(r2)", '%rule s A [+JI="jie"]', `%rule r2 A [+JI="jie" ≝ ${value}]`];
  assert.equal(outcome(restored("$BAD"), "a"), "recognition: grammar: p.md:9:23: a default fails its head test");
  assert.equal(outcome(restored('"jie"'), "a"), "ok");
  // A written head tests the stored value of its token, not its text.
  const written = ['%rule text [+JI="jie" ≝ "jie"] A'];
  assert.equal(outcome(written, "ji a", {}, { ji: { JI: true, value: "jie" } }), "ok");
  assert.equal(outcome(written, "ji a", {}, { ji: { JI: true, value: "ji" } }), 'none: rejected: the main stage could not continue at token 0; expected A, JI="jie"');
  // The three proofs of a neighbor obligation that is open where the
  // omission is reached: a proof that breaks it drops the failure, a proof
  // that meets it fails, also beside a competing alternative.
  const neighbor = (other) => [...bad, `%rule text $x:x [+JI="jie" ≝ $BAD] (b | c) | "a" ${other}`, "%conditions $x'Q", '%rule x "a" → {($.followed-by(b))? Q}', '%rule b "b"', '%rule c "c"'];
  assert.equal(outcome(neighbor('"c"'), "a c"), "ok");
  assert.equal(outcome(neighbor('"c"'), "a b"), "recognition: grammar: p.md:6:28: a default fails its head test");
  assert.equal(outcome(neighbor('"b"'), "a b"), "recognition: grammar: p.md:6:28: a default fails its head test");
  // One pipeline, both input orders.
  const loader = new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...neighbor('"c"')]) }));
  const pipeline = loader.pipeline("p.md");
  const parse = (/** @type {string} */ letters) => {
    const list = tokens(letters);
    const result = pipeline.parse(list.map(token => token.text).join(" "), { tokens: list });
    return result.ok ? "ok" : result.error.message;
  };
  assert.deepEqual(["a c", "a b", "a c", "a b"].map(parse), ["ok", "p.md:6:28: a default fails its head test", "ok", "p.md:6:28: a default fails its head test"]);
});

/** @param {number} n the depth of the last pattern constant of a chain */
const chain = n => ["%const $P0 #A", ...Array.from({ length: n }, (_, i) => `%const $P${i + 1} #($P${i} ∖ Y)`)];

/**
 * The outcome of a one-stage grammar with its own ranking directive.
 * @param {string} ranking
 * @param {string[]} lines
 * @param {string} letters
 */
function ranked(ranking, lines, letters) {
  return run(new Loader50(read({ "p.md": fence(["%stage main", ranking, "%const $OUTPUTS {}", ...lines]) })), letters);
}

// A resolved pattern deeper than 256 fails where a reader expands it: a
// comparison when it runs, a constant where an operation reads it, and a
// ranking pattern at specialization, on any input. An unread one is legal.
test("depth: resolved patterns", () => {
  assert.equal(outcome([...chain(253), "%const $Bad #a⁅ $P253 | A ⁆", "%rule text A", "%rule a A"], "a"), "ok");
  assert.equal(outcome([...chain(254), "%rule text $x:A", "%conditions ($x ≅ ($P254 ∖ #Y))"], "a"), "ok");
  const deep = [...chain(255), "%rule text $x:A Z | B", "%conditions ($x ≅ ($P255 ∖ #Y))"];
  assert.equal(outcome(deep, "b"), "ok");
  assert.equal(outcome(deep, "a"), "recognition: grammar: p.md:262:20: a resolved pattern is nested more than 256 deep");
  assert.equal(outcome([...chain(255), "%const $Q ($P255 ∖ #Y)", "%rule text $x:A", "%conditions ($x ≅ $Q)"], "a"), "recognition: grammar: p.md:261:12: a resolved pattern is nested more than 256 deep");
  assert.equal(outcome([...chain(255), "%rule text A", "%conditions $.parse(… r)", "%rule r $x:A", "%conditions ($x ≅ ($P255 ∖ #Y))"], "a"), "recognition: grammar: p.md:264:20: a resolved pattern is nested more than 256 deep");
  assert.equal(outcome([...chain(255), "%rule t(@X) $x:@X", "%conditions ($x ≅ ($P255 ∖ #Y))", "%rule text t(A)"], "a"), "recognition: grammar: p.md:262:20: a resolved pattern is nested more than 256 deep");
  assert.equal(ranked("%ambiguity-resolution fewest $Q", [...chain(255), "%const $Q ($P255 ∖ #Y)", "%rule text ε"], ""), "specialization: grammar: p.md:261:12: a resolved pattern is nested more than 256 deep");
});

// An attached child list other than ⁅ ⋯ ⁆ on a rule whose effective
// alternatives are all erased fails where a reader resolves the pattern. A
// family fails only where every instance is erased, and a family with no
// instance names nothing.
test("erased rules: patterns with child lists", () => {
  const erased = (pattern) => ["%rule text B $r:r2 C | A", `%conditions ($r ≅ ${pattern})`, "%rule r2 B", "%erased"];
  assert.equal(outcome(erased("#·r2⁅⁆"), "a"), "ok");
  assert.equal(outcome(erased("#·r2⁅⁆"), "b b c"), "recognition: grammar: p.md:6:21: a pattern of erased rule r2 permits only the child list ⁅ ⋯ ⁆");
  assert.equal(outcome(erased("#·r2⁅⁆"), "b b"), "recognition: grammar: p.md:6:21: a pattern of erased rule r2 permits only the child list ⁅ ⋯ ⁆");
  assert.equal(outcome(erased("#·r2⁅ ⋯ ⁆"), "b b c"), "ok");
  assert.equal(outcome(["%rule atom(@T) @T", "%erased", "%rule ia atom(A)", "%rule text $i:ia", "%conditions ($i ≅ #·atom⁅ A ⁆)"], "a"),
    "recognition: grammar: p.md:9:21: a pattern of erased rule atom permits only the child list ⁅ ⋯ ⁆");
  assert.equal(outcome(["%rule atom(@T) @T", "%erased", "%rule ia atom(A)", "%rule ib atom(B)", "%extend-rule atom(B) B", "%rule text $i:ib", "%conditions ($i ≅ #·atom⁅ B ⁆)"], "b"),
    "none: rejected: the main stage could not continue at token 1");
  assert.equal(outcome(["%rule atom(@T) @T", "%erased", "%rule text A", "%rule unused $t:text", "%conditions ($t ≅ #·atom⁅ A ⁆)"], "a"), "ok");
  assert.equal(ranked("%ambiguity-resolution fewest #·r2⁅⁆", ["%rule text ε | r2", "%rule r2 B", "%erased"], ""), "specialization: grammar: p.md:3:32: a pattern of erased rule r2 permits only the child list ⁅ ⋯ ⁆");
});

// A splice of a name that a pattern or a neighbour target of the stage
// names fails where recognition enters the splice, at that splice. A query
// alone names nothing, and neither does a clause that no unit admits. A
// literal pattern counts where no reader reads it, and a conditional counts
// its selected branch. Where a failed pattern hides the names it gives, the
// reached splice refuses.
test("splices: names that the stage names", () => {
  const splice = ["%rule text B *r | A", "%rule r C"];
  const neighbor = ["%rule text B *r | A", "%rule q A", "%conditions $.followed-by(r)", "%rule r C"];
  const conflict = (/** @type {string} */ at) => `recognition: grammar: p.md:${at}: a splice of r conflicts with a pattern or neighbour target`;
  assert.equal(outcome(neighbor, "a"), "ok");
  assert.equal(outcome(neighbor, "b c"), conflict("5:14"));
  assert.equal(outcome(neighbor, "b"), conflict("5:14"));
  assert.equal(outcome(["%rule text B *r | D *r", "%rule q A", "%conditions $.followed-by(r)", "%rule r C"], "d c"), conflict("5:21"));
  assert.equal(outcome(["%rule text B [*r] | A", "%rule q A", "%conditions $.followed-by(r)", "%rule r C"], "b c"), conflict("5:15"));
  assert.equal(outcome(["%rule text *r A", "%conditions $.followed-by(r)", "%rule r A"], "a"), conflict("5:12"));
  assert.equal(outcome(["%rule text B *r | A", "%conditions $.parse(… r)", "%rule r C"], "b c"), "ok");
  assert.equal(outcome([...splice, "%rule q $x:A | $y:B", "%conditions ($x'value = $y'value ∧ $.followed-by(r))"], "b c"), "ok");
  assert.equal(outcome(["%const $Q #r", ...splice], "b c"), conflict("6:14"));
  assert.equal(ranked("%ambiguity-resolution fewest #·r", splice, "b c"), conflict("5:14"));
  assert.equal(outcome(["%rule t(@X) @X", "%rule t1 = t(C)", "%const $Q #t", "%rule text B *t1 | A"], "b c"),
    "recognition: grammar: p.md:8:14: a splice of t1 conflicts with a pattern or neighbour target");
  const conditional = ["%const $Q (($INPUTS ∩ {K}).has(K) ? #r | #s)", ...splice, "%rule s A"];
  assert.equal(outcome(conditional, "b c"), "ok");
  assert.equal(outcome(conditional, "b c", {}, { b: { B: true, K: true } }), conflict("6:14"));
  const failed = ['%const $S ["a", "b"]', "%const $P #$S", ...splice];
  assert.equal(outcome(failed, "a"), "ok");
  assert.equal(outcome(failed, "b c"), "recognition refusal: grammar: p.md:7:14: the format 50 recognizer cannot yet decide whether a failed pattern names r, which this splice splices");
});

/**
 * The outcome of a one-stage grammar on caller tokens, with the counts of
 * template work at load.
 * @param {string[]} lines
 */
function expansions(lines) {
  const work = (hooks.work = newWork());
  try {
    new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines]) })).pipeline("p.md");
  } finally {
    hooks.work = null;
  }
  return { expanded: work.templateExpansions, validated: work.templateValidations };
}

// A call on a growing cycle of templates fails where recognition enters
// it, with its witness at the call that grows. The build stops there, so an
// unused cycle costs nothing, and equal calls share one instance. Finite
// recursion, a permutation and a replaced definition are legal.
test("growth: calls on a growing cycle", () => {
  const cycle = ["%rule zz(@X)", "  zz((@X @X))", "%rule aa(@X)", "  aa((@X @X))"];
  assert.equal(outcome([...cycle, '%rule text "x"'], "x"), "ok");
  assert.deepEqual(expansions([...cycle, '%rule text "x"']), { expanded: 0, validated: 0 });
  const prefixed = ["%rule zz(@X) A zz((@X @X))", "%rule text B zz(C) | A"];
  assert.equal(outcome(prefixed, "a"), "ok");
  assert.equal(outcome(prefixed, "b a"), "recognition: grammar: p.md:5:16: unbounded-instantiation: zz:0 → zz:0 at p.md:5:16, growing argument (@X @X)");
  assert.equal(outcome([...cycle, "%rule text zz(A) Z"], "a"), "recognition: grammar: p.md:6:3: unbounded-instantiation: zz:0 → zz:0 at p.md:6:3, growing argument (@X @X)");
  assert.equal(outcome([...cycle, "%rule text aa(A) Z"], "a"), "recognition: grammar: p.md:8:3: unbounded-instantiation: aa:0 → aa:0 at p.md:8:3, growing argument (@X @X)");
  assert.equal(outcome(["%rule rr(@X) @X | @X rr(@X)", "%rule text rr(A)"], "a a"), "ok");
  assert.equal(outcome(["%rule pp(@X, @Y) @X | @X pp(@Y, @X)", "%rule text pp(A, B)"], "a b a"), "ok");
  assert.equal(outcome(["%rule zz(@X) zz((@X @X))", "%redefine-rule zz(@X) @X", "%rule text zz(A)"], "a"), "ok");
  assert.deepEqual(expansions(["%rule t(@X) @X", "%rule text t(A) t(A) t(A)"]).expanded, 1);
  // One pipeline, both input orders.
  const pipeline = new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...prefixed]) })).pipeline("p.md");
  const parse = (/** @type {string} */ letters) => {
    const list = tokens(letters);
    const result = pipeline.parse(list.map(token => token.text).join(" "), { tokens: list });
    return result.ok ? "ok" : result.error.message;
  };
  const witness = "p.md:5:16: unbounded-instantiation: zz:0 → zz:0 at p.md:5:16, growing argument (@X @X)";
  assert.deepEqual(["a", "b a", "a", "b a"].map(parse), ["ok", witness, "ok", witness]);
});

// A call or a splice that fails at its entry waits for the neighbour
// obligations of the caller's prefix that reaches it. A callee whose entry
// fails returns the failure to each caller that requests it. A caller with
// no obligations raises it, also beside another caller, in either order.
// A caller with obligations raises it once one continuation of its own
// meets them: the first nonempty constituent after the operation, read
// whole. A continuation that breaks them drops it, and the end of the input
// meets only negative obligations. Neither a sibling alternative, nor a
// token alone, nor a constituent after a token that a splice read counts.
const GUARD = (/** @type {string} */ test) => `%rule x "a" → {(${test})? Q}`;
const FOLLOWS_B = "$.followed-by(b)";
const GROWS = "recognition: grammar: p.md:5:14: unbounded-instantiation: zz:0 → zz:0 at p.md:5:14, growing argument (@X @X)";
const CONFLICT = (/** @type {string} */ at) => `recognition: grammar: p.md:${at}: a splice of r conflicts with a pattern or neighbour target`;
/** A growing call as the first symbol of an instance, behind a guarded caller. */
const growing = (test = FOLLOWS_B, extra = "") => ["%rule zz(@X) zz((@X @X))", `%rule text $x:x zz(A) (b | c) | "a" "c" | "a" "b" | "a"${extra}`, "%conditions $x'Q", GUARD(test), '%rule b "b"', '%rule c "c"'];
/** A splice of a neighbour target behind a guarded caller. */
const spliced = (test = FOLLOWS_B, target = "Z", extra = "") => [`%rule text $x:x *r (b | c) | "a" "c" | "a" "b" | "a"${extra}`, "%conditions $x'Q", GUARD(test),
  "%rule q A", "%conditions $.followed-by(r)", `%rule r ${target}`, '%rule b "b"', '%rule c "c"'];

test("entry faults: the guarded caller of a failed entry", () => {
  for (const [lines, fails] of /** @type {[string[], string][]} */ ([[growing(), GROWS], [spliced(), CONFLICT("5:17")], [spliced(FOLLOWS_B, "ε"), CONFLICT("5:17")]])) {
    assert.equal(outcome(lines, "a c"), "ok");
    assert.equal(outcome(lines, "a b"), fails);
    assert.equal(outcome(lines, "a"), "ok");
    // A later token that nothing reads leaves the earlier fault.
    assert.equal(outcome(lines, "a b z"), fails);
    assert.equal(outcome(lines, "a c z"), "none: rejected: the main stage could not continue at token 2");
  }
  // A negative obligation reverses the outcomes, and the end of the input
  // meets it.
  for (const [lines, fails] of /** @type {[string[], string][]} */ ([[growing("¬$.followed-by(b)"), GROWS], [spliced("¬$.followed-by(b)"), CONFLICT("5:17")]])) {
    assert.equal(outcome(lines, "a c"), fails);
    assert.equal(outcome(lines, "a b"), "ok");
    assert.equal(outcome(lines, "a"), fails);
  }
  // A splice that reads a token first breaks the obligation there, and the
  // b after that token does not count.
  assert.equal(outcome(spliced(FOLLOWS_B, '"z"', ' | "a" "z" "b"'), "a z b"), "ok");
  // One pipeline, both input orders.
  for (const [lines, fails] of /** @type {[string[], string][]} */ ([[growing(), GROWS], [spliced(), CONFLICT("5:17")]])) {
    const pipeline = new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines]) })).pipeline("p.md");
    const parse = (/** @type {string} */ letters) => {
      const list = tokens(letters);
      const result = pipeline.parse(list.map(token => token.text).join(" "), { tokens: list });
      return result.ok ? "ok" : `recognition: grammar: ${result.error.message}`;
    };
    assert.deepEqual(["a c", "a b", "a c", "a b"].map(parse), ["ok", fails, "ok", fails]);
  }
});

test("entry faults: callers that share one prediction", () => {
  for (const order of [0, 1]) {
    const callers = ["$x:x zz(A) (b | c)", 'y zz(A) "d"'];
    if (order) callers.reverse();
    const lines = ["%rule zz(@X) zz((@X @X))", `%rule text ${callers.join(" | ")} | "a" "c" | "a" "b"`, "%conditions $x'Q", GUARD(FOLLOWS_B), '%rule y "a"', '%rule b "b"', '%rule c "c"'];
    // The caller with no obligations makes the failure live on its own.
    assert.equal(outcome(lines, "a c"), GROWS);
    assert.equal(outcome(lines, "a b"), GROWS);
  }
  // A call that stands first in a body fails where a live caller demands
  // it, though a later symbol of the body never matches. A prefix that
  // never matches and a false condition before the call demand nothing.
  assert.equal(outcome(["%rule zz(@X) zz((@X @X))", '%rule text zz(A) "q" | "a"'], "a"), GROWS);
  assert.equal(outcome(["%rule zz(@X) zz((@X @X))", '%rule text zz(A) | "a"'], ""), GROWS);
  assert.equal(outcome(["%rule zz(@X) zz((@X @X))", '%rule text "b" zz(A) | "a"'], "a"), "ok");
  assert.equal(outcome(["%rule zz(@X) zz((@X @X))", '%rule text "b" zz(A) | "a"'], "b"), "recognition: grammar: p.md:5:14: unbounded-instantiation: zz:0 → zz:0 at p.md:5:14, growing argument (@X @X)");
  const gate = (/** @type {string} */ value) => [`%const $ON "${value}"`, "%rule zz(@X) zz((@X @X))", '%rule text w | "a"', "%rule w zz(A)", '%conditions ($ON = "yes")'];
  assert.equal(outcome(gate("no"), "a"), "ok");
  assert.equal(outcome(gate("yes"), "a"), "recognition: grammar: p.md:6:14: unbounded-instantiation: zz:0 → zz:0 at p.md:6:14, growing argument (@X @X)");
});

test("entry faults: the continuation of the caller alone", () => {
  const stuck = ["%conditions $x'Q", GUARD(FOLLOWS_B), "%rule q A", "%conditions $.followed-by(r)", "%rule r Z"];
  // The faulting route can read rule b.
  assert.equal(outcome(['%rule text $x:x *r (b | c) | "a" "c" | "a" "b"', ...stuck, '%rule b "b"', '%rule c "c"'], "a b"), CONFLICT("5:17"));
  // The faulting route reads the token as c. Only a sibling route reads b.
  assert.equal(outcome(['%rule text $x:x *r c | "a" b', ...stuck, '%rule b "b"', '%rule c "b" | "c"'], "a b"), "ok");
  // Rule b needs a second token. Only c reads the single token.
  assert.equal(outcome(['%rule text $x:x *r (b | c) | "a" "b"', ...stuck, '%rule b "b" "d"', '%rule c "b" | "c"'], "a b"), "ok");
  // Two obligations hold on one occurrence only, never on two exclusive
  // ones.
  const two = (/** @type {string} */ c) => ['%rule text $x:x *r (b | c) | "a" "t"', "%conditions $x'Q ∧ $x'R", '%rule x "a" → {($.followed-by(b))? Q, ($.followed-by(c))? R}',
    "%rule q A", "%conditions $.followed-by(r)", "%rule r Z", "%rule b B", `%rule c ${c}`];
  const both = { t: { B: true, C: true } };
  assert.equal(outcome(two("C"), "a t", {}, both), "ok");
  assert.equal(outcome(two("b"), "a t", {}, both), CONFLICT("5:17"));
  // In a nested query.
  const nested = ['%rule text "a" ("b" | "c")', "%conditions $.parse(inner)", '%rule inner $x:x *r (b | c) | "a" "c" | "a" "b"', ...stuck, '%rule b "b"', '%rule c "c"'];
  assert.equal(outcome(nested, "a c"), "ok");
  assert.equal(outcome(nested, "a b"), CONFLICT("7:18"));
  // A restored optional reads no name: the obligation passes it to b.
  for (const [operation, fails] of [["*r", CONFLICT("8:18")], ["zz(A)", "recognition: grammar: p.md:5:14: unbounded-instantiation: zz:0 → zz:0 at p.md:5:14, growing argument (@X @X)"]]) {
    const restored = [...(operation === "zz(A)" ? ["%rule zz(@X) zz((@X @X))"] : []), "%rule text $y:s", "%conditions $y.without-elision.parse(inner)", '%rule s x [+JI="jie"] (b | c)',
      `%rule inner $x:x ${operation} [+JI="jie"] (b | c) | x [+JI="jie"] (b | c)`, ...(operation === "*r" ? stuck : stuck.slice(0, 2)), '%rule b "b"', '%rule c "c"'];
    assert.equal(outcome(restored, "a c"), "ok");
    assert.equal(outcome(restored, "a b"), fails);
  }
});

// A failed final call returns its open boundary to the caller. A callee
// that still needs to read can leave the inquiry undecided.
test("entry faults: exhausted and unfinished callees", () => {
  const callee = ['%rule text y (b | c) | "a" "b" | "a" "c"', "%rule y $x:x *r", "%conditions $x'Q", GUARD(FOLLOWS_B), "%rule q A", "%conditions $.followed-by(r)", "%rule r Z", '%rule b "b"', '%rule c "c"'];
  assert.equal(outcome(callee, "a b"), CONFLICT("6:14"));
  const reads = ["%rule zz(@X) zz((@X @X)) d", '%rule text $x:x zz(A) (b | c) | "a" "c" | "a" "b"', "%conditions $x'Q", GUARD(FOLLOWS_B), '%rule b "b"', '%rule c "c"', '%rule d "d"'];
  assert.equal(outcome(reads, "a b"), "recognition refusal: grammar: p.md:5:14: the format 50 recognizer cannot yet decide the neighbour obligations of this failed entry: a callee reads on after the failed operation");
});

// An ordinary return owns its meeting, even when the meeting drops it.
test("entry faults: the enclosing call returns at its real width", () => {
  for (const [target, input] of [["ε", "a d"], ['"e"', "a d e"], ["Z", "a d"]]) {
    for (const negative of [false, true]) {
      const literal = input.split(" ").map(letter => JSON.stringify(letter)).join(" ");
      const lines = ["%const $P #r", `%rule text x y | ${literal}`, '%rule x "a"', `%conditions ${negative ? "¬" : ""}$.followed-by(y)`, '%rule y "d" *r', `%rule r ${target}`];
      const counts = newWork();
      const previous = hooks.work;
      hooks.work = counts;
      try {
        assert.equal(outcome(lines, input), negative === (target === "Z") ? CONFLICT("9:13") : "ok");
      } finally {
        hooks.work = previous;
      }
      if (target !== "Z") {
        assert.equal(counts.entryInquiries, 0);
        assert.ok(counts.entryDeliveries > 0);
      }
    }
  }
});

test("entry faults: both boundaries of a nested request must hold", () => {
  for (const neighbor of ["z", "other"]) {
    const lines = ["%rule zz(@X) zz((@X @X))", '%rule text $u:u y | "a" "d" ("b" | "c")', "%conditions $u'P",
      `%rule u "a" → {($.followed-by(${neighbor}))? P}`, '%rule y $x:z zz(A) (b | c)', "%conditions $x'Q",
      '%rule z "d" → {($.followed-by(b))? Q}', '%rule other "d"', '%rule b "b"', '%rule c "c"'];
    for (const last of ["b", "c"]) assert.equal(outcome(lines, `a d ${last}`), neighbor === "z" && last === "b" ? GROWS : "ok");
  }
});

test("entry faults: returns retain their requesting proof", () => {
  for (const reverse of [false, true]) {
    const alternatives = (/** @type {string[]} */ parts) => (reverse ? parts.reverse() : parts).join(" | ");
    for (const negative of [false, true]) {
      const guard = `%conditions ${negative ? "¬" : ""}$.followed-by(y)`;
      // The clean production returns y. Its return has no edge through the
      // splice in the production that read d and then requested r.
      const branch = alternatives(['"d" *r', '"d"']);
      const lines = ["%const $P #r", '%rule text x y | "a" "d"', '%rule x "a"', guard, `%rule y ${branch}`, "%rule r Z"];
      const result = outcome(lines, "a d");
      if (negative) assert.equal(result, CONFLICT(`9:${lines[4].indexOf("*") + 1}`));
      else assert.match(result, /^(ok|none: ambiguous:)/);
      // A completed empty r can precede the second waiter. Both callers
      // request the same empty prediction at the same position.
      const callers = alternatives(["x y", '"a" r "z"']);
      const late = ["%const $P #r", `%rule text ${callers} | "a" "d"`, '%rule x "a"', guard, '%rule y *r "d"', "%rule r ε"];
      assert.equal(outcome(late, "a d"), negative ? "ok" : CONFLICT("9:9"));
      // Two real returns cover the same token. Only one offers b.
      const options = alternatives(["b", "c"]);
      const different = ["%const $P #r", '%rule text x y | "a" "d"', '%rule x "a"', guard.replace("(y)", "(b)"),
        '%rule y *r', `%rule r ${options}`, '%rule b "d"', '%rule c "d"'];
      assert.equal(outcome(different, "a d"), CONFLICT("9:9"));
    }
  }
});

// Follow-up 47: replay an earlier scan when the fault reuses a prediction.
test("entry faults: a shared prediction scanned before the request", () => {
  const refusal = "recognition refusal: grammar: p.md:9:9: the format 50 recognizer cannot yet decide the neighbour obligations of this failed entry: a callee reads on after the failed operation";
  for (const sign of ["", "¬"]) {
    const lines = ["%const $P #r", '%rule text "a" k | x y | "a" "b"', '%rule x "a"',
      `%conditions ${sign}$.followed-by(B)`, "%rule y *r k", "%rule r ε", "%rule k B Z"];
    assert.equal(outcome(lines, "a b"), refusal);
  }
});

test("entry faults: a continuation reads the original window", () => {
  for (const target of ["Z", "ε"]) for (const sign of ["", "¬"]) {
    const lines = ["%const $P #r", '%rule text x *r (b | c) | "a" "b"', '%rule x "a"',
      `%conditions ${sign}$.followed-by(b)`, `%rule r ${target}`, '%rule b "b"', "%conditions $.preceded-by(⊢)", '%rule c "b"'];
    assert.equal(outcome(lines, "a b"), sign ? CONFLICT("6:14") : "ok");
  }
});

test("demand sites: two source marks and their serialized owners", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}"];
  const defaults = [...head, '%const $BAD "bad"', '%rule text A [+JI="jie" ≝ $BAD] | B [+JI="jie" ≝ $BAD]'];
  const simple = [...head, "%const $P #r", "%rule text A *r | B *r", "%rule r Z"];
  const calls = [...head, "%const $P #r", "%rule text A *r(A) | B *r(A)", "%rule r(@T) @T"];
  for (const input of ["a", "b"]) {
    const first = input === "a";
    const headError = (/** @type {number} */ column) => `recognition: grammar: p.md:6:${column}: a default fails its head test`;
    assert.deepEqual(bothWays(defaults, input), { fromSource: headError(first ? 25 : 48), fromDom: headError(first ? 27 : 50) });
    assert.deepEqual(bothWays(simple, input), { fromSource: CONFLICT(first ? "6:14" : "6:21"), fromDom: CONFLICT("6:1") });
    const call = (/** @type {number} */ column) => CONFLICT(`6:${column}`).replace("of r ", "of r(A) ");
    assert.deepEqual(bothWays(calls, input), { fromSource: call(first ? 14 : 24), fromDom: call(first ? 15 : 25) });
  }
});

test("demand sites: the actual argument of each reached call", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}"];
  const lines = [...head, "%rule f(@T) $x:(@T)", "%rule text B f((a | b)) | C f((a | b)) | A", "%rule a A", "%rule b B"];
  assert.deepEqual(bothWays(lines, "a"), { fromSource: "ok", fromDom: "ok" });
  for (const [input, actual, call] of [["b", 16, 14], ["c", 31, 29]]) {
    const error = `recognition: grammar: p.md:6:${actual}: rule f((a | b)): a malformed capture at p.md:5:17, in f((a | b)) called at p.md:6:${call}`;
    assert.deepEqual(bothWays(lines, String(input)), { fromSource: error, fromDom: error });
  }
  const written = "load: p.md:5:12: a capture cannot label another capture or a primary";
  assert.deepEqual(bothWays([...head, "%rule text $x:$y:A"], "a"), { fromSource: written, fromDom: written });
});

test("template splat diagnostics follow the reached publication reader", () => {
  const head = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {MI, k}"];
  const term = '{value: "a", image: "a", *@Keys}';
  const template = `%rule tagged(@Keys) "a" → ${term}`;
  for (const [prefix, instance, actual, use, call, lines] of /** @type {[string, string, string, string, string, string[]][]} */ ([
    ["recognition", "tagged({MI})", "6:19", "5:52", "6:12", [template, "%rule text tagged({MI})<MI>"]],
    ["publication", "tagged({MI})", "7:19", "5:52", "7:12", [template, "%emit", "%rule text tagged({MI})"]],
    ["publication", 'tagged("a")', "7:20", "5:52", "7:13", [template, "%emit", '%rule text *tagged("a")']],
    ["publication", 'tagged("a")', "7:19", "6:34", "7:12", ['%rule tagged(@Keys) $x:"a"', `%emit $x${term}`, '%rule text tagged("a")']],
    ["publication", 'tagged("a")', "7:19", "6:33", "7:12", ['%rule tagged(@Keys) "a"', `%emit ε${term}`, '%rule text tagged("a")']],
  ])) {
    const error = `${prefix}: grammar: p.md:${actual}: a bag splat needs a bag or node at p.md:${use}, in ${instance} called at p.md:${call}`;
    assert.deepEqual(bothWays([...head, ...lines], "a"), { fromSource: error, fromDom: error });
  }
});

test("template publication uses the selected call and follows forwarding", () => {
  const lines = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {MI}",
    '%rule tagged(@Keys) "a" → {value: "a", image: "a", *@Keys}', "%emit",
    '%rule relay(@X) tagged(@X)', '%rule text "b" relay("x") | "a" relay(= "x")'];
  const error = 'publication: grammar: p.md:8:41: a bag splat needs a bag or node at p.md:5:52, in tagged("x") called at p.md:7:17';
  assert.deepEqual(bothWays(lines, "a a"), { fromSource: error, fromDom: error });
  const good = [...lines.slice(0, -1), '%rule text "a" relay(= {MI})'];
  assert.deepEqual(bothWays(good, "a a"), { fromSource: "ok", fromDom: "ok" });
});

test("template publication reads only the selected splat branch", () => {
  const head = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {MI}"];
  const grammar = (/** @type {number} */ right) => [...head,
    `%rule tagged(@X) "a" → {value: "a", image: "a", *(1 = ${right} ? @X | {MI})}`, "%emit", "%rule text tagged({MI})"];
  assert.deepEqual(bothWays(grammar(2), "a"), { fromSource: "ok", fromDom: "ok" });
  const error = 'publication: grammar: p.md:7:19: a bag splat needs a bag or node at p.md:5:49, in tagged({MI}) called at p.md:7:12';
  assert.deepEqual(bothWays(grammar(1), "a"), { fromSource: error, fromDom: error });
});

test("template string arguments keep the diagnostics of their readers", () => {
  const head = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {MI, k}"];
  const term = 'value: "a", image: "a"';
  for (const [reason, condition, recipe] of [
    ["this operand does not have a truth value", "%conditions @X", '@X? MI'],
    ["a list splat needs a list", '%conditions "x" ∈ [*@X]', "k: [*@X]"],
  ]) {
    const recognition = bothWays([...head, '%rule tagged(@X) "a"', condition, '%rule text tagged("x")'], "a");
    const publication = bothWays([...head, '%rule tagged(@X) "a"', `%emit ε{${term}, ${recipe}}`, '%rule text tagged("x")'], "a");
    for (const [phase, result] of /** @type {const} */ ([["recognition", recognition], ["publication", publication]])) {
      assert.equal(result.fromDom, result.fromSource);
      assert.ok(result.fromSource.startsWith(`${phase}: grammar: p.md:7:19: ${reason}`), result.fromSource);
      assert.ok(result.fromSource.endsWith('in tagged("x") called at p.md:7:12'), result.fromSource);
    }
  }

  const recognition = bothWays([...head, '%rule tagged(@X) "a"', '%conditions "a" ∈ "a".split(@X)', '%rule text tagged("")'], "a");
  const publication = bothWays([...head, '%rule tagged(@X) "a"', `%emit ε{${term}, k: "a".split(@X).join()}`, '%rule text tagged("")'], "a");
  assert.deepEqual(recognition, { fromSource: "recognition: grammar: p.md:6:22: split has an empty delimiter", fromDom: "recognition: grammar: p.md:6:22: split has an empty delimiter" });
  assert.deepEqual(publication, { fromSource: "publication: grammar: p.md:6:39: split has an empty delimiter", fromDom: "publication: grammar: p.md:6:39: split has an empty delimiter" });
});

test("demand sites: specialization reads only the selected ranking pattern", () => {
  for (const select of ["yes", "no"]) {
    const lines = ["%stage main", "%ambiguity-resolution fewest $Q", "%const $OUTPUTS {}", `%const $ON "${select}"`,
      '%const $Q (($ON = "yes") ? #·r⁅⁆ | #·r)', "%rule text A", "%rule r B", "%erased", "%rule zz(@X) zz((@X @X))"];
    const outcome = bothWays(lines, "");
    if (select === "yes") {
      const error = "specialization: grammar: p.md:6:30: a pattern of erased rule r permits only the child list ⁅ ⋯ ⁆";
      assert.deepEqual(outcome, { fromSource: error, fromDom: error });
    } else {
      assert.match(outcome.fromSource, /^none: rejected:/);
      assert.equal(outcome.fromDom, outcome.fromSource);
      assert.deepEqual(bothWays(lines, "a"), { fromSource: "ok", fromDom: "ok" });
    }
  }
});

test("entry faults: the work of the inquiries", () => {
  /** @param {string[]} lines */
  const work = lines => {
    const counts = newWork();
    const previous = hooks.work;
    hooks.work = counts;
    try { outcome(lines, "a c"); } finally { hooks.work = previous; }
    return counts;
  };
  const clean = work(['%rule text (b | c) | "a" "c"', '%rule b "b"', '%rule c "c"']);
  for (const count of [clean.entryRequests, clean.entryInquiries, clean.entryMemoHits, clean.entryStates, clean.entryPeakSupports]) assert.equal(count, 0);
  for (const lines of [growing(), spliced()]) {
    const counts = work(lines);
    assert.ok(counts.entryRequests > 0 && counts.entryPeakSupports <= counts.entryRequests);
    assert.ok(counts.entryInquiries > 0 && counts.entryStates > 0 && counts.entryStates < 64);
  }
  assert.equal(work(spliced(FOLLOWS_B, "ε")).entryInquiries, 0);
  const shared = ["%rule zz(@X) zz((@X @X))", '%rule text $x:x zz(A) e | $x:x zz(A) e "c" | "a" "c"', "%conditions $x'Q", GUARD(FOLLOWS_B), "%rule e b | c", '%rule b "b"', '%rule c "c"'];
  assert.ok(work(shared).entryMemoHits > 0);
});

// The written checks of every stage come first. A semantic fault that no
// operation reaches leaves the written error of a later stage to report,
// from the source and from the supplied DOM alike.
const DORMANT_TYPE = ["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", '%const $S ["a", "b"]', "%const $P #$S", "%rule text A"];
const DORMANT_GROWTH = ["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule zz(@X)", "  zz((@X @X))", "%rule text A"];
const WARNING_CODE = ["%stage second", "%ambiguity-resolution greedy", "%rule text *🆓", '%rule 🆓 A %warning "emoji"'];
const SUPPRESSION = ["%stage second", "%ambiguity-resolution greedy", "%rule text A %suppress-warnings unknown"];
const BAD_MASK = ["%stage second", "%ambiguity-resolution greedy", '%const $OUTPUTS {K:"bad"}', "%rule text w", '%rule w A %warning "fine"',
  "%stage third", "%ambiguity-resolution greedy", "%rule text A"];

for (const [name, lines, expected, todo] of /** @type {[string, string[], string, string?][]} */ ([
  ["a dormant type fault, then a warning code of another spelling", [...DORMANT_TYPE, ...WARNING_CODE], "load: p.md:11:1: stage second: a warning code must be a feature name", null],
  ["a dormant type fault, then an undeclared suppression code", [...DORMANT_TYPE, ...SUPPRESSION], "load: p.md:10:1: stage second: suppression code unknown is not a warning of stage second", null],
  ["a dormant type fault and a valid warning, then a bad closed mask", [...DORMANT_TYPE, ...BAD_MASK], "load: p.md:10:18: $OUTPUTS cannot give the key K a value", null],
  ["a dormant growing template, then a warning code of another spelling", [...DORMANT_GROWTH, ...WARNING_CODE], "load: p.md:11:1: stage second: a warning code must be a feature name", null],
])) {
  test(`mixed faults: ${name}`, { todo: todo ?? undefined }, () => {
    assert.deepEqual(bothWays(lines, "a"), { fromSource: expected, fromDom: expected });
  });
}

export { outcome, run, bothWays, fence, read };

test("range scans use the argument of the caller that reached the endpoint", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", '%rule bad(@L) "q" @L.."z"'];
  for (const forwarded of [false, true]) {
    const name = forwarded ? "wrap" : "bad";
    const lines = [...head, ...(forwarded ? ["%rule wrap(@L) bad(@L)"] : []),
      `%rule text "x" ${name}("zz") | "y" ${name}("zz")`];
    const loader = new Loader50(read({ "p.md": fence(lines) }));
    for (const [prefix, column] of [["x", forwarded ? 21 : 20], ["y", forwarded ? 38 : 36]]) {
      assert.match(run(loader, String(prefix)), /^none: rejected:/);
      const found = run(loader, `${prefix} q a`);
      assert.ok(found.startsWith(`recognition: grammar: p.md:${forwarded ? 6 : 5}:${column}: a range endpoint is one scalar at p.md:4:`), found);
      assert.ok(found.includes('in bad("zz") called at p.md:'), found);
    }
  }
});

test("pattern operands require strings when the comparison runs", () => {
  for (const pattern of ["#A=$S", "#A≠$S", '#$S.."z"']) {
    const lines = ['%const $S ["a","b"]', '%rule text $x:"a" | "b"', `%conditions ($x ≅ ${pattern})`];
    assert.equal(outcome(lines, "b"), "ok");
    const column = pattern.startsWith("#A") ? 22 : 20;
    assert.equal(outcome(lines, "a"), `recognition: grammar: p.md:7:${column}: a string is needed here, not a set of strings`);
  }
});

test("a substituted pattern endpoint reports its supplying actual", () => {
  const lines = ["%stage main", "%ambiguity-resolution greedy", '%rule text f("zz")',
    '%rule f(@L) $x:"a"', '%conditions ($x ≅ #@L.."z")'];
  const loader = new Loader50(read({ "p.md": fence(lines) }));
  assert.equal(run(loader, "a"),
    'recognition: grammar: p.md:4:14: a range endpoint is one scalar at p.md:6:20, in f("zz") called at p.md:4:12');
});

test("entry faults return through ordinary calls and span queries at the requesting gap", () => {
  for (const probe of ["zz(A)", "probe", "negated", "receiver"]) {
    const lines = ["%stage main", "%ambiguity-resolution greedy", probe === "receiver" ? "%rule i $x:x" : `%rule i $x:x ${probe}`,
      probe === "receiver" ? "%conditions $x'Q ∧ $x.parse(A) ∧ $x.parse(zz(A))" : "%conditions $x'Q",
      GUARD(FOLLOWS_B), "%rule zz(@X) zz((@X @X))", '%rule text i b | "a" "b" | "a" "c"', '%rule b "b"'];
    if (probe === "probe" || probe === "negated") lines.push(`%rule ${probe} ε`, `%conditions ${probe === "negated" ? "¬" : ""}$.parse(zz(A))`);
    const pipeline = new Loader50(read({ "p.md": fence(lines) })).pipeline("p.md");
    for (const input of ["ac", "ab", "aa", "ab", "ac"]) {
      const list = [...input].map((text, i) => ({ text, props: { [text.toUpperCase()]: true }, span: [i, i+1], source: [i, i+1] }));
      const result = pipeline.parse(input, { tokens: list });
      if (input === "ac") assert.equal(result.ok, true);
      else {
        assert.equal(result.ok, false);
        if (result.ok) continue;
        if (input === "aa") assert.equal(result.error.kind, "rejected");
        else assert.equal(result.error.message, "p.md:7:14: unbounded-instantiation: zz:0 → zz:0 at p.md:7:14, growing argument (@X @X)");
      }
    }
  }
});

for (const target of ["ε", "Z"]) for (const tail of ["k", "B Z"]) {
  for (const neighbor of ["B", "k"]) for (const negative of [false, true]) {
    const guard = `${negative ? "¬" : ""}$.followed-by(${neighbor})`;
    test(`entry faults on r ${target}, tail ${tail}, guard ${guard}`, () => {
      const lines = ["%const $P #r", `%rule text x *r ${tail} | "a" "b"`, '%rule x "a"',
        `%conditions ${guard}`, `%rule r ${target}`, "%rule k B Z"];
      assert.equal(outcome(lines, "a b"), (neighbor === "B") !== negative ? CONFLICT("6:14") : "ok");
    });
  }
}

test("entry faults keep the late waiter and the span query separate", () => {
  for (const target of ["ε", "Z"]) for (const negative of [false, true]) {
    const guard = `%conditions ${negative ? "¬" : ""}$.followed-by(B)`;
    const rules = ['%rule x "a"', guard, `%rule r ${target}`, "%rule k B Z"];
    for (const callers of ['"a" k | x *r k', 'x *r k | "a" k']) {
      const text = `%rule text ${callers} | "a" "b"`;
      const at = `6:${text.indexOf("*") + 1}`;
      assert.equal(outcome(["%const $P #r", text, ...rules], "a b"), negative ? "ok" : CONFLICT(at), text);
    }
    const span = ["%const $P #r", '%rule text "a" "b"', "%conditions $.parse(inner)",
      '%rule inner x *r k | "a" "b"', ...rules];
    assert.equal(outcome(span, "a b"), negative ? "ok" : CONFLICT("8:15"));
  }
});

test("entry faults distinguish the first terminal and the completed two-token neighbor", () => {
  for (const target of ["ε", "Z"]) for (const negative of [false, true]) {
    const lines = ["%const $P #r", '%rule text x *r k | "a" "b" | "a" "b" "z"', '%rule x "a"',
      `%conditions ${negative ? "¬" : ""}$.followed-by(k)`, `%rule r ${target}`, "%rule k B Z"];
    assert.equal(outcome(lines, "a b"), negative ? CONFLICT("6:14") : "ok");
    assert.equal(outcome(lines, "a b z"), negative ? "ok" : CONFLICT("6:14"));
  }
});

test("entry faults settle the first read's own outstanding neighbor", () => {
  for (const target of ["Z", "ε"]) for (const negative of [false, true]) {
    const lines = ["%const $P #r", '%rule text x *r k | "a" "b" "c"', '%rule x "a"',
      `%conditions ${negative ? "¬" : ""}$.followed-by(B)`, `%rule r ${target}`, "%rule k p C Z",
      "%rule p B", "%conditions $.followed-by(C)"];
    assert.equal(outcome(lines, "a b c"), negative ? "ok" : CONFLICT("6:14"));
  }
});

test("template growth requires the reached return through actual calls", () => {
  const lines = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%features f",
    "%rule text zz(A) | ¬f? B A", "%rule zz(@X) ww((@X @X))", '%rule ww(@X) "a" | f? back(@X)',
    '%rule back(@X) "b" zz(@X)'];
  const loader = new Loader50(read({ "p.md": fence(lines) }));
  const error = "recognition: grammar: p.md:7:14: unbounded-instantiation: zz:0 → ww:0 at p.md:7:14 then ww:0 → back:0 at p.md:8:23 then back:0 → zz:0 at p.md:9:20, growing argument (@X @X)";
  for (const [input, enabled, expected] of /** @type {[string, boolean, string][]} */ ([
    ["b a", false, "ok"], ["a", true, "ok"], ["b a", true, error], ["a", false, "ok"], ["b a", true, error],
  ])) {
    const options = enabled ? { features: ["f"] } : { withoutFeatures: ["f"] };
    assert.equal(run(loader, input, options), expected, `${input} with f ${enabled ? "on" : "off"}`);
  }
});

test("template growth waits for the return rule's condition and prefix", () => {
  for (const light of ["no", "yes"]) {
    const lines = [`%const $ON "${light}"`, "%rule text zz(A)", "%rule zz(@X) ww((@X @X))",
      '%rule ww(@X) "a" | back(@X)', '%rule back(@X) "b" zz(@X)', '%conditions ($ON = "yes")'];
    const loader = new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines]) }));
    assert.equal(run(loader, "a"), "ok");
    const result = run(loader, "b a");
    if (light === "yes") assert.match(result, /^recognition: grammar: p\.md:7:14: unbounded-instantiation:/);
    else assert.match(result, /^none: rejected:/);
    assert.equal(run(loader, "a"), "ok");
  }
});

test("template growth follows the parameters on the selected return", () => {
  const lines = ["%rule text zz(A)", "%rule zz(@X) ww((@X @X))",
    '%rule ww(@Y) "a" | B back(@Y)', '%rule back(@Z) zz(A) | Z zz(@Z)'];
  assert.equal(outcome(lines, "b a"), "ok");
  assert.match(outcome(lines, "b z a"), /^recognition: grammar: p\.md:6:14: unbounded-instantiation:/);
});

test("item 7 review keeps marked arguments bound and separate", () => {
  const lines = [
    "%stage main", "%ambiguity-resolution lazy", '%const $OUTPUTS {}',
    '%rule text relay("x") relay("y")',
    '%rule relay(@P) f(= @P ++ "")',
    '%rule f(@Q) "a" → {value:@Q,image:"A"}', "%emit",
    '%rule named = f(= "x" ++ "")', '%extend-rule f(= "x" ++ "") "c"',
  ];
  const source = read({ "p.md": fence(lines) });
  const fresh = new Loader50(source);
  const stored = new Loader50(source);
  stored.supplyDom("p.md", JSON.stringify(fresh.documentDom("p.md", [], true)));
  for (const loader of [fresh, stored]) {
    const result = loader.pipeline("p.md").parse("ca");
    assert.equal(result.ok, true, result.ok ? "" : result.error.message);
    if (!result.ok) continue;
    assert.deepEqual(result.stages[0].output.map(token => token.value), ["y"]);
    assert.deepEqual(result.stages[0].root?.children.map(relay => relay.children[0]?.rule), ["named", 'f(= "y" ++ "")']);
  }
});

test("item 7 review reads a selection mask and only its keys", () => {
  for (const phase of ["recognition", "publication"]) {
    for (const last of ["K", "¬K", "Q"]) {
      const term = "$n.select({K}).has(K)";
      const lines = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {}",
        '%rule text $n:f("z")',
        phase === "recognition" ? "%conditions " + term : '%emit (' + term + ') ? ε{value:"yes",image:"Y"}',
        '%rule f(@S) "a" → {*@S, ' + last + "}"];
      const result = new Loader50(read({ "p.md": fence(lines) })).pipeline("p.md").parse("a");
      if (last === "K" || last === "¬K" && phase === "publication") {
        assert.equal(result.ok, true, result.ok ? "" : result.error.message);
        if (result.ok && phase === "publication") assert.equal(result.stages[0].output.length, last === "K" ? 1 : 0);
      } else {
        assert.equal(result.ok, false);
        if (result.ok) continue;
        if (last === "¬K") assert.equal(result.error.kind, "rejected");
        else assert.match(result.error.message, /a bag splat needs a bag or node/);
      }
    }
  }
});

test("item 7 review keeps a deferred requirement in an emission query", () => {
  for (const [actual, ok] of [['"z"', false], ["= {K}", true]]) {
    const lines = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {}",
      "%rule text f(" + actual + ")", "%rule f(@P) $n:child",
      '%emit ($n.parse(child<@P>)) ? ε{value:"yes",image:"Y"}',
      '%rule child "a" → {K}'];
    const loader = new Loader50(read({ "p.md": fence(lines) }));
    const result = loader.pipeline("p.md").parse("a");
    assert.equal(result.ok, ok, result.ok ? "" : result.error.message);
    if (result.ok) assert.equal(result.stages[0].output.length, 1);
    else assert.match(result.error.message, /a tag set is needed here/);
  }
});

test("item 7 review keeps the winning key inside a marked bag", () => {
  for (const [key, last, expected] of [["K", "K", "ok"], ["Q", "K", "grammar"], ["K", "¬K", "rejected"]]) {
    const lines = ["%stage main", "%ambiguity-resolution lazy",
      '%rule text $n:f(= {*"z", ' + last + "})",
      "%conditions $n.has(" + key + ")",
      '%rule f(@P) "a" → {*@P}'];
    const source = read({ "p.md": fence(lines) });
    const fresh = new Loader50(source);
    const stored = new Loader50(source);
    stored.supplyDom("p.md", JSON.stringify(fresh.documentDom("p.md", [], true)));
    for (const loader of [fresh, stored]) {
      const result = loader.pipeline("p.md").parse("a");
      assert.equal(result.ok ? "ok" : result.error.kind, expected);
      if (!result.ok && expected === "grammar") assert.match(result.error.message, /a bag splat needs a bag or node/);
    }
  }
});

test("item 7 review settles the reached argument on its caller's boundary", () => {
  const lines = ["%stage main", "%ambiguity-resolution lazy",
    '%rule text $left:p f("z") | "a" "b" | "a" "c"',
    "%conditions $left.followed-by(b)",
    '%rule p "a"',
    "%rule f(@P) $x:b | $x:c",
    "%conditions $x.present ∧ @P",
    '%rule b "b"', '%rule c "c"'];
  const source = read({ "p.md": fence(lines) });
  const fresh = new Loader50(source);
  const stored = new Loader50(source);
  stored.supplyDom("p.md", JSON.stringify(fresh.documentDom("p.md", [], true)));
  for (const loader of [fresh, stored]) {
    const pipeline = loader.pipeline("p.md");
    for (const input of ["ac", "ab", "ac"]) {
      const result = pipeline.parse(input);
      if (input === "ac") assert.equal(result.ok, true, result.ok ? "" : result.error.message);
      else {
        assert.equal(result.ok, false);
        if (!result.ok) assert.match(result.error.message, /^p.md:4:22: this operand does not have a truth value/);
      }
    }
  }
});

test("item 7 review keeps the document of a marked argument's operation", () => {
  for (const clause of ["%conditions @P", '%emit @P ? ε{value:"yes",image:"Y"}']) {
    const source = read({
      "p.md": fence(["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {}",
        '%include "f.md"', '%rule text f(= "x".split(""))']),
      "f.md": fence(['%rule f(@P) "a"', clause]),
    });
    const loader = new Loader50(source);
    const result = loader.pipeline("p.md").parse("a");
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.error.message, /^p.md:6:\d+: split has an empty delimiter$/);
  }
});

test("item 7 review registers an emission query through a function", () => {
  const lines = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {}",
    '%const $ASK $part ↦ $part.parse("a")',
    "%rule text $n:child",
    '%emit $ASK($n) ? ε{value:"yes",image:"Y"}',
    '%rule child "a"'];
  const source = read({ "p.md": fence(lines) });
  const fresh = new Loader50(source);
  const stored = new Loader50(source);
  stored.supplyDom("p.md", JSON.stringify(fresh.documentDom("p.md", [], true)));
  for (const loader of [fresh, stored]) {
    const result = loader.pipeline("p.md").parse("a");
    assert.equal(result.ok, true, result.ok ? "" : result.error.message);
    if (result.ok) assert.equal(result.stages[0].output[0]?.value, "yes");
  }
});

test("a recorded condition fault waits for the caller's boundary", () => {
  for (const twoCallers of [false, true]) for (const skipFirst of [false, true]) {
    for (const neighbor of ["other", "foo"]) {
      const alternatives = skipFirst ? "skip | real" : "real | skip";
      const check = twoCallers ? "middle" : "check";
      const lines = [`%rule text ${alternatives}`, `%rule real pre ${check} "t"`, '%rule skip "p" "a" "t" | "p" "a" "q"',
        '%rule pre "p"', `%conditions $.followed-by(${neighbor})`, "%rule check $x:foo",
        '%conditions $x ≅ #(⋮ ·bar="a")', "%rule foo bar", '%rule bar "a" → {value:"wrong"}', '%rule other "a"'];
      if (twoCallers) lines.push("%rule middle check");
      const pipeline = new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines]) })).pipeline("p.md");
      for (const input of ["pat", "paq"]) {
        const list = [...input].map((text, i) => ({ text, props: { [text.toUpperCase()]: true }, span: [i, i + 1], source: [i, i + 1] }));
        const result = pipeline.parse(input, { tokens: list });
        const subject = `${alternatives}, ${check}, ${neighbor}, ${input}`;
        if (neighbor === "other") assert.equal(result.ok, true, subject);
        else {
          assert.equal(result.error?.kind, "grammar", subject);
          assert.equal(result.error?.message, "p.md:11:26: the value test of the pattern atom bar has no proof that the value equals the join of its input: bar: alternative 1 writes or keeps a value that is not the join of its input", subject);
        }
      }
    }
  }
});

test("a recorded fault needs compatible boundaries in both callers", () => {
  for (const outer of ["middle", "other"]) for (const inner of ["bar", "other"]) {
    const lines = ['%rule text pre middle "t" | "p" "b" "a" "t"', '%rule pre "p"',
      `%conditions $.followed-by(${outer})`, "%rule middle lead check", '%rule lead "b"',
      `%conditions $.followed-by(${inner})`, '%rule check bar="a"', '%rule bar "a" → {value:"wrong"}', '%rule other "a"'];
    const result = outcome(lines, "p b a t");
    if (outer === "middle" && inner === "bar") assert.match(result, /^recognition: grammar: .*has no proof that the value equals the join of its input/);
    else assert.equal(result, "ok", `outer ${outer}, inner ${inner}`);
  }
});
