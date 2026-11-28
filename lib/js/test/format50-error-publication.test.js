// One collection of the surviving reports decides both the priority of an
// elision-only stage and the publication of errors (src/format50/stage.js,
// readingCollection). An error that a token carries counts only where the
// chosen tree keeps its leaf.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * Two stages: the first raises the error e1 on its token "a" or not, and the
 * second erases the carrier of that token or not.
 * @param {boolean} error
 * @param {boolean} erased
 */
function sources(error, erased) {
  return {
    "p.md": fence(["%stage s1", "%include \"s1.md\"", "%stage s2", "%include \"s2.md\""]),
    "s1.md": fence(["%ambiguity-resolution greedy", "%const $OUTPUTS { A, KU }", "%rule bad \"a\" → { A, value: \"a\", image: \"a\" }",
      ...(error ? ["  %error \"e1\""] : []), "  %emit", "%rule k \"k\" → { KU, value: \"k\", image: \"k\" }", "  %emit", "%rule text { bad | k }"]),
    "s2.md": fence(["%elision-only", "%ambiguity-resolution greedy", "%rule gone A", ...(erased ? ["  %erased"] : []),
      "%rule left gone [+KU] gone", "%rule right gone KU gone", "%rule text left | right"]),
  };
}

test("an error counts only where the chosen tree keeps its carrier", () => {
  /** @type {[boolean, boolean, string][]} */
  const cases = [
    [true, true, "ambiguous elision-only"],
    [true, false, "reported"],
    [false, true, "ambiguous elision-only"],
    [false, false, "ambiguous elision-only"],
  ];
  for (const [error, erased, expected] of cases) {
    const result = loaders.loadPipelineSources(sources(error, erased), "p.md").parse("aa");
    const got = result.ok ? "ok" : `${result.error.kind}${result.error.reason ? ` ${result.error.reason}` : ""}`;
    assert.equal(got, expected, `error=${error} erased=${erased}`);
  }
});
