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
