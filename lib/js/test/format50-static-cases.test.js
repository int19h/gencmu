// The cases of static evaluation in format 50: each input with the outcome
// that the rules of static evaluation give it (docs/engine.md, "Static
// evaluation"). One test stands for each group of inputs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loaderForNotation } from "../src/node.js";
import { Loader50 } from "../src/format50/loader.js";

const loaders = loaderForNotation(50);
const HEAD = ["%stage main", "%ambiguity-resolution greedy"];
/** @param {string[]} lines */
const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The outcome of a pipeline on each text: "accept", "reject", the kind and
 * message of another failed parse, or the load error.
 * @param {Record<string, string>} files
 * @param {string} main
 * @param {string[]} texts
 * @param {(text: string) => any} [options]
 */
function outcomes(files, main, texts, options = text => ({ tokens: [{ text, span: [0, 1], source: [0, 1], props: { value: text } }] })) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources(files, main);
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return texts.map(text => {
    const result = pipeline.parse(text, options(text));
    return `${text}: ${result.ok ? "accept" : result.error.kind === "rejected" ? "reject" : `${result.error.kind}: ${result.error.message}`}`;
  }).join(" | ");
}

/** @param {string[]} lines @param {string[]} texts */
const single = (lines, texts) => outcomes({ "p.md": fence([...HEAD, ...lines]) }, "p.md", texts);

test("a redefinition in a later document gives every read its final version", () => {
  /** @param {boolean} unused @param {string[]} [extra] */
  const a = (unused, extra = []) => fence(['%const $A "a"', "%const $B $A", ...(unused ? ['%const $UNUSED ($B = "q")'] : []), ...extra,
    '%const $L $B.split(":")', "%rule text $x:_", "  %conditions $x'value ∈ $L"]);
  for (const unused of [true, false]) {
    const redefined = { "p.md": fence([...HEAD, '%include "a.md"', '%include "b.md"']), "a.md": a(unused), "b.md": fence(['%redefine-const $A "b"']) };
    const alone = { "p.md": fence([...HEAD, '%include "a.md"']), "a.md": a(unused) };
    assert.equal(outcomes(redefined, "p.md", ["a", "b"]), "a: reject | b: accept", `redefined, unused ${unused}`);
    assert.equal(outcomes(alone, "p.md", ["a", "b"]), "a: accept | b: reject", `alone, unused ${unused}`);
  }
  // A delayed field reads the final version too.
  const field = (/** @type {boolean} */ redefine) => ({
    "p.md": fence([...HEAD, '%include "a.md"', ...(redefine ? ['%include "b.md"'] : [])]),
    "a.md": fence(['%const $A "a"', "%const $BOX {k: $A}", "%const $L $BOX'k.split(\":\")", "%rule text $x:_", "  %conditions $x'value ∈ $L"]),
    "b.md": fence(['%redefine-const $A "b"']),
  });
  assert.equal(outcomes(field(true), "p.md", ["a", "b"]), "a: reject | b: accept");
  assert.equal(outcomes(field(false), "p.md", ["a", "b"]), "a: accept | b: reject");
  // One loader reads the documents cold and then warm, and each stage gives
  // the same answers.
  const files = new Map(Object.entries({ "p.md": fence([...HEAD, '%include "a.md"', '%include "b.md"']), "a.md": a(true), "b.md": fence(['%redefine-const $A "b"']) }));
  const loader = new Loader50(path => files.get(path) ?? readFileSync(new URL("../" + path, import.meta.url), "utf8"), path => files.has(path));
  for (let round = 0; round < 2; round++) {
    const pipeline = loader.pipeline("p.md");
    const got = ["a", "b"].map(text => pipeline.parse(text, { tokens: [{ text, span: [0, 1], source: [0, 1], props: { value: text } }] }).ok);
    assert.deepEqual(got, [false, true], `round ${round}`);
  }
  // A self-use in the first definition fails, even where a later version follows.
  assert.match(single(["%const $A $A", '%redefine-const $A "x"', '%rule text "a"'], ["a"]), /^load: .*\$A calls itself, a cycle of constants/);
});

test("a constant delimiter is checked at load by its exact string, and a computed one where it runs", () => {
  const TEMPLATE = ["%rule f(@P) @P", '  %conditions "a" ∈ "a".split($E)', '%rule text "a"'];
  const EMPTY = /^load: .*a split delimiter cannot be empty/;
  assert.match(single(['%const $E "x".ngrams(3).join()', ...TEMPLATE], ["a"]), EMPTY, "n-grams joined, in an uncalled template");
  assert.match(single(['%const $E "x".ngrams(3).join()', '%rule text "a"', '  %conditions "a" ∈ "a".split($E)'], ["a"]), EMPTY, "the same on the rule");
  assert.match(single(['%const $E (1 = 1 ? "" | $D)', '%const $D ["q"].join("")', ...TEMPLATE], ["a"]), EMPTY, "a closed conditional");
  assert.match(single(['%const $E ""', "%rule f(@P) @P", '  %conditions "a" ∈ "a".split(($E))', '%rule text "a"'], ["a"]), EMPTY, "a grouped constant");
  // A computed delimiter keeps its demand: an uncalled template loads, and a
  // reached split fails at its evaluation.
  assert.equal(single(['%const $E ""', "%rule f(@P) @P", '  %conditions "a" ∈ "a".split($E ++ $E)', '%rule text "a"'], ["a", "b"]), "a: accept | b: reject");
  assert.match(single(['%const $E ""', '%rule text "a"', '  %conditions "a" ∈ "a".split($E ++ $E)'], ["a"]), /^a: grammar: .*empty delimiter/);
  // A parameter is a computed use, so a reached call fails where it runs.
  assert.match(single(['%const $F $d ↦ "a".split($d)', "%rule text $x:_", '  %conditions "a" ∈ $F("")'], ["a"]), /^a: grammar: .*empty delimiter/);
});

/**
 * The values that a pipeline publishes on each text, or the load error.
 * @param {string[]} lines
 * @param {string[]} texts
 */
function published(lines, texts) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence([...HEAD, ...lines]) }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return texts.map(text => {
    const result = pipeline.parse(text);
    if (!result.ok) return `${text}: ${result.error.kind === "rejected" ? "reject" : `${result.error.kind}: ${result.error.message}`}`;
    return `${text}: ${(result.stages.at(-1).output ?? []).map((/** @type {any} */ token) => token.props.value("value")).join(",")}`;
  }).join(" | ");
}

test("each combination of the possible types of a key must fit the operation, also beside a good route", () => {
  /** @param {string} value @param {string} [other] */
  const extended = (value, other = '["bad"]') => ["%const $OUTPUTS {}", '%rule r "a" → {k:"ok"}', `%extend-rule r "b" → {k:${other}}`,
    `%rule text $x:r → {value:${value},image:"display"}`, "  %emit"];
  assert.match(published(extended('($x\'k = "ok" ? "yes" | "no")'), ["a", "b"]), /^load: .*= requires comparable operands of one type/);
  assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"ok"}', '%extend-rule r "b" → {k:["bad"]}', "%rule text $x:r", '  %conditions $x\'k = "ok"'], ["a"]),
    /^load: .*= requires comparable operands of one type/);
  assert.match(published(extended("$x'k"), ["a", "b"]), /^load: .*a value or image needs a string/);
  assert.match(published(extended('$x\'k ++ ""'), ["a", "b"]), /^load: .*an operand of concatenation is of type list/);
  assert.equal(published(extended('($x\'k = "ok" ? "yes" | "no")', '"stored"'), ["a", "b"]), "a: yes | b: no");
  assert.equal(published(extended("$x'k", '"stored"'), ["a", "b"]), "a: ok | b: stored");
  // A test of one key does not refine another key.
  assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"ok",S} | "b" → {k:["bad"]}', '%rule text $x:r → {value:($x\'S ? $x\'k ++ "" | "n"),image:"d"}', "  %emit"], ["a"]),
    /^load: .*an operand of concatenation is of type list/);
  // Two reads of one node, and one key with itself, take every pair of types.
  for (const condition of ["$x'k = $x'm", "$x'k = $x'k"]) {
    assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"s",m:"t"} | "b" → {k:1,m:2}', "%rule text $x:r", `  %conditions ${condition}`], ["a"]),
      /^load: .*= requires comparable operands of one type/, condition);
  }
  assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"s",m:"t"} | "b" → {k:1,m:2}', "%rule text $x:r $y:r", "  %conditions $x'k = $y'm"], ["aa"]),
    /^load: .*= requires comparable operands of one type/);
  // A replaced definition leaves the shape, and the replacement supplies k.
  assert.match(published(['%const $DEFAULTS $n ↦ {value:"a",image:"a"}', "%const $OUTPUTS {}", '%rule r "a" → {k:"z"}', '%redefine-rule r "a" → {k:["z"]}',
    "%rule text $x:r → {memo:$x'k ++ \"\"}"], ["a"]), /^load: .*an operand of concatenation is of type list/);
  // A function keeps its bound argument.
  assert.equal(published(["%const $MAKE $q ↦ {k:$q}", '%const $B $MAKE("stored")', "%const $OUTPUTS {}", '%rule text "a" → {value:$B\'k, image:"display"}', "  %emit"], ["a"]), "a: stored");
});

test("a closed conditional test selects the type of its branch, and both branches must fit", () => {
  const read = (/** @type {string} */ constant) => ["%const $OUTPUTS {}", constant, '%rule text "a" → {value:$C\'k ++ "", image:"d"}', "  %emit"];
  assert.equal(published(read('%const $C (1 = 1 ? {k:"s"} | {k:["l"]})'), ["a"]), "a: s");
  assert.match(published(read('%const $C (1 = 1 ? {k:"s"} | 3)'), ["a"]), /^load: .*a conditional requires compatible branch types/);
  // A test that fails gives no truth value, so the branch types join, and
  // the failure of its split stays dormant.
  assert.match(published(['%const $E ""', ...read('%const $C ("a" ∈ "a".split($E ++ $E) ? {k:"s"} | {k:["l"]})')], ["a"]), /^load: .*an operand of concatenation is of type list/);
});
