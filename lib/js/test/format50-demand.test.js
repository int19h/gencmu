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
 * `load: …`, `ok`, or `PHASE: KIND: …`.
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
  return value.startsWith("load: ") || value === "ok" ? value : `${failedPhase(events) ?? "none"}: ${value}`;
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
  assert.equal(outcome([...chain(253), "%const $Bad #a⁅ $P253 | A ⁆", "%rule text A"], "a"), "ok");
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
  assert.equal(outcome(failed, "b c"), "recognition: grammar: p.md:7:14: the format 50 recognizer cannot yet decide whether a failed pattern names r, which this splice splices");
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
