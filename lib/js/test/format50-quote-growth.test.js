// The work of a delimited quote in the format 50 word stream. The quote
// ends at the first run that equals its opening word, so the words stage
// reads the text after it once, and each run of its body once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hooks } from "../src/testing.js";
import { loaderForNotation } from "../src/node.js";
import { countedWork } from "./linear.js";

const pipeline = loaderForNotation(50).loadPipeline("lojban/experimental");
const words = (/** @type {number} */ n, word = "broda") => Array.from({ length: n }, () => word).join(" ");

/** @type {[string, boolean, (n: number) => string][]} */
const quotes = [
  ["the text after a zoi quote", true, (n) => `zoi gy. one two .gy ${words(n)}`],
  ["the text after a la'o quote", true, (n) => `la'o gy. one two .gy ${words(n)}`],
  ["the text after a mu'oi quote", true, (n) => `mu'oi gy. one two .gy ${words(n)}`],
  ["the text after a quote with a y letteral as its delimiter", true, (n) => `zoi ybu one two ybu ${words(n)}`],
  ["the body of a zoi quote", true, (n) => `zoi gy. ${words(n, "one")} .gy`],
  ["the body of a quote with a y letteral as its delimiter", true, (n) => `zoi ybu ${words(n, "one")} ybu`],
  ["a zoi quote without an end", false, (n) => `zoi gy. ${words(n, "one")}`],
  ["a la'o quote without an end", false, (n) => `la'o gy. ${words(n, "one")}`],
  ["a quote with a y letteral as its delimiter and without an end", false, (n) => `zoi ybu ${words(n, "one")}`],
];

const kinds = /** @type {const} */ (["items", "captures", "captureSteps", "captureLookups", "conditions", "visits"]);
/** A budget for each kind of work. @param {(kind: typeof kinds[number]) => number} most */
const budget = most => Object.fromEntries(kinds.map(kind => [kind, Math.ceil(most(kind))]));

for (const [what, ok, text] of quotes) {
  test(`the words stage does linear work in ${what}`, () => {
    const parse = (/** @type {number} */ n) => () => assert.equal(pipeline.parse(text(n), { until: "words" }).ok, ok);
    // The first parse prepares the grammar, which costs work once.
    parse(1)();
    const small = countedWork(parse(40));
    for (const kind of kinds) assert.ok(small[kind] > 0, `no ${kind} counted`);
    // Twice the words can cost little more than twice the work. The budget
    // stops a larger cost at its first count past it.
    const middle = countedWork(parse(80), budget(kind => 2.1 * small[kind]));
    // The fixed cost of a parse can hide a small quadratic part there, and
    // the difference of two counts leaves it out. So twice the added words
    // can cost little more than twice the added work.
    countedWork(parse(160), budget(kind => middle[kind] + 2.05 * (middle[kind] - small[kind])));
    assert.equal(hooks.work, null);
  });
}

test("an error after a closed quote stands at its own word, not at the end of the text", () => {
  const text = "zoi gy a gy Ω b c";
  const { error } = pipeline.parse(text);
  assert.equal(error?.kind, "rejected");
  assert.deepEqual(error.source, [text.indexOf("Ω"), text.indexOf("Ω") + 1]);
});

test("a cmavo in the body of a quote gives no warning, and each delimiter gives its own", () => {
  const cll = loaderForNotation(50).loadPipeline("lojban/cll");
  const warnings = (/** @type {string} */ text) => cll.parse(text, { features: ["y-cmavo"] }).warnings.map((/** @type {any} */ warning) => warning.source);
  assert.deepEqual(warnings("zoi gy. a ky'a .gy"), []);
  assert.deepEqual(warnings("zoi ky'a. a .ky'a"), [[4, 8], [13, 17]]);
});
