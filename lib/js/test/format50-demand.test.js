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
test("template targets: a family that an argument passes", { todo: "substituted targets move to their readers" }, () => {
  for (const instances of [[], ["%rule t1 = tail(A)"], ["%rule t1 = tail(A)", "%rule t2 = tail(B)"]]) {
    const lines = ["%rule p(@T) A %conditions $.parse(… @T)", "%rule text p(tail) | B", "%rule tail(@X) @X", ...instances];
    assert.equal(outcome(lines, "b"), "ok");
    assert.match(outcome(lines, "a"), /^recognition: grammar: p\.md:5:\d+: .*a bare template reference must name one instance/);
  }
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
  ["a dormant type fault, then a warning code of another spelling", [...DORMANT_TYPE, ...WARNING_CODE], "load: p.md:10:1: stage second: a warning code must be a feature name", "the types of constants move to their readers"],
  ["a dormant type fault, then an undeclared suppression code", [...DORMANT_TYPE, ...SUPPRESSION], "load: p.md:9:1: stage second: suppression code unknown is not a warning of stage second", "the types of constants move to their readers"],
  ["a dormant type fault and a valid warning, then a bad closed mask", [...DORMANT_TYPE, ...BAD_MASK], "load: p.md:9:18: $OUTPUTS cannot give the key K a value", "the types of constants move to their readers"],
  ["a dormant growing template, then a warning code of another spelling", [...DORMANT_GROWTH, ...WARNING_CODE], "load: p.md:10:1: stage second: a warning code must be a feature name", "template growth moves to the demanded call"],
])) {
  test(`mixed faults: ${name}`, { todo: todo ?? undefined }, () => {
    assert.deepEqual(bothWays(lines, "a"), { fromSource: expected, fromDom: expected });
  });
}

export { outcome, run, bothWays, fence, read };
