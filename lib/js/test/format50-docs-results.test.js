import assert from "node:assert/strict";
import test from "node:test";
import { GencmuError } from "../src/errors.js";
import { Loader50 } from "../src/format50/loader.js";
import { isRefusal } from "../src/format50/refusals.js";
import { fence, read } from "./format50-demand-support.js";
import { failedPhase, withPhases } from "./oracle.js";

const stage = "%stage main\n%ambiguity-resolution greedy\n";
const outputs = "%const $OUTPUTS {}\n";
const defaults = "%const $DEFAULTS $n ↦ {X}\n";
const rulesAB = "\n%rule a A\n%rule b B";
const include = fence(["%rule text ^_ → {f? K} %emit"]);
const documents = {};
const loader = new Loader50(read(documents));
const paths = new Map();

function pipelineFor(grammar) {
  let path = paths.get(grammar);
  if (path === undefined) {
    const directory = `docs-${paths.size}`;
    path = `${directory}/p.md`;
    paths.set(grammar, path);
    documents[path] = fence([stage + grammar]);
    documents[`${directory}/i.md`] = include;
  }
  return loader.pipeline(path);
}

function check(grammar, input, expected, options) {
  if (expected.load) {
    assert.throws(() => pipelineFor(grammar), error => {
      assert.ok(error instanceof GencmuError);
      assert.equal(error.kind, "grammar");
      assert.equal(isRefusal(error), false);
      assert.match(error.message, expected.load);
      return true;
    });
    return;
  }
  const { value, events } = withPhases(() => pipelineFor(grammar).parse(input, options));
  if (expected === "accept" || expected.output !== undefined) {
    assert.equal(value.ok, true, value.error?.message ?? JSON.stringify({ grammar, input }));
    if (expected.output !== undefined) {
      assert.deepEqual(value.stages.at(-1).output.map(token => token.image), expected.output);
    }
    return;
  }
  assert.equal(value.error?.kind, expected.kind ?? expected, value.error?.message ?? JSON.stringify({ grammar, input }));
  assert.equal(failedPhase(events), expected.phase ?? null, value.error?.message);
  assert.equal(events.some(event => event.failed && event.refused), expected.refused ?? false);
  if (expected.message) assert.match(value.error.message, expected.message);
  if (expected.reason) assert.equal(value.error.reason, expected.reason);
  if (expected.reason === "elision-only") assert.equal(value.stages.at(-1).verdict, "unique");
  if (expected.phase === "publication") assert.equal(value.stages.at(-1).output, null);
}

function tokenOptions(input, extra = { a: { K: true, _L: true } }) {
  return {
    tokens: [...input].map((text, index) => ({
      text, span: [index, index + 1], source: [index, index + 1],
      props: { [text.toUpperCase()]: true, ...extra[text] },
    })),
  };
}

function condition(body, expression) {
  return `%rule text ${body} %conditions ${expression}`;
}

function publication(body, expression, clauses = "") {
  return `%rule text ${body} → {value:image:(${expression} ? "yes" | "no")}${clauses} %emit`;
}

function defaultRefusal(phase, target = "a compound query") {
  return {
    kind: "grammar", phase, refused: true,
    message: new RegExp(`the format 50 recognizer cannot yet read the keys of ${target}, because the stage defaults can give it the key X, which its tags in recognition do not hold$`, "u"),
  };
}

const flags = (body, key = "K") => `$.parse(${body}).flags.has(${key})`;
const anyKey = (body, key = "K") => `$.parse(${body}).any(.has(${key}))`;

test("query roots inherit keys from a sole symbol", () => {
  const options = tokenOptions("a");
  for (const body of [
    "A", "a", "A<K>", 'A="a"', "a<K>", "_", '"a"', '"a".."z"', "_L", "*a", "^A",
    "A | B", "A<K> …", "… A<K>", "… A<K> …",
  ]) {
    check(condition("_", flags(body)) + rulesAB, "a", "accept", options);
  }
  for (const body of ["[A]", "A ≻ B", "A ε", "A | B C", "A<Missing>"]) {
    check(condition("_", flags(body)) + rulesAB, "a", "rejected", options);
  }
  check(condition("_", flags("A<K>", "Z")), "a", "accept", tokenOptions("a", { a: { K: true, Z: true } }));
  for (const writer of ["K,J", 'K,$.source-text = "a"? J']) {
    check(condition("_", flags("a<K>", "J")) + `\n%rule a _ → {${writer}}`, "a", "accept");
  }
  for (const predicate of [".any(.has(K))", ".any('n = 2)", ".flags.has(K)"]) {
    check(condition("_", `$.parse(a<K>)${predicate}`) + '\n%rule a "a" → {K,n:2}', "a", "accept");
  }
  for (const body of ["a", "a<K>", "a | b", "A<K>"]) {
    check(outputs + publication("_", anyKey(body)) + rulesAB, "a", { output: ["yes"] }, options);
  }
  for (const [argument, expected] of [["A<K>", "accept"], ["(A | B)", "accept"], ["(A ε)", "rejected"], ["[A]", "rejected"]]) {
    const grammar = `%rule text t(${argument})\n%rule t(@X) _ %conditions ${flags("@X")}`;
    check(grammar, "a", expected, options);
  }
  for (const [tail, expected] of [["", "accept"], [" [+T]", "rejected"]]) {
    const grammar = condition("$x:a", "$x.without-elision.parse(A<K>).flags.has(K)") + `\n%rule a A${tail}`;
    check(grammar, "a", expected, options);
  }
});

test("compound query keys refuse where the defaults would be needed", () => {
  for (const [expression, definition] of [
    [flags('"a" "b"', "X"), defaults],
    [flags('"a" "b"', "Y"), "%const $DEFAULTS $n ↦ {X,Y}\n"],
    [flags('"b" "b"', "X"), defaults],
    [anyKey('"a" "b"', "X"), defaults],
    [flags('"a" "b"', "X"), "%const $DEFAULTS $n ↦ {X,¬X}\n"],
  ]) {
    check(definition + condition('"a" "b"', expression), "ab", defaultRefusal("recognition"));
  }
  const options = tokenOptions("a");
  for (const expression of [
    flags("A | B", "X"), `¬${flags("A | B", "X")}`, anyKey("A | B", "X"),
    "$.parse(A | B).error-free.flags.has(X)", flags("A | B"),
    flags("a | b", "X"), flags("[A]", "X"), flags("A | B …", "X"),
  ]) {
    check(defaults + condition("_", expression) + rulesAB, "a", defaultRefusal("recognition"), options);
  }
  check(defaults + "%rule text t((A | B))\n%rule t(@X) _ %conditions " + flags("@X", "X"),
    "a", defaultRefusal("recognition"), options);
  check(defaults + condition('"a" "b"', flags("pair", "X")) + '\n%rule pair "a" "b"',
    "ab", defaultRefusal("recognition", "pair"));
  for (const expression of [flags("A | B", "X"), anyKey("A | B", "X"), flags("A ε", "X"), flags("pair", "X")]) {
    const target = expression.includes("pair") ? "pair" : undefined;
    check(outputs + defaults + publication("_", expression) + "\n%rule pair A ε",
      "a", defaultRefusal("publication", target), options);
  }
  const skipped = `$.source-text = "a" ∨ ${flags("A | B", "X")}`;
  for (const expression of ["$.parse(A | B)", skipped]) {
    check(defaults + condition("_", expression) + rulesAB, "a", "accept", options);
  }
  check(outputs + defaults + publication("_", skipped), "a", { output: ["yes"] }, options);
  for (const body of ['"a"', "A", "A<K>"]) {
    check(defaults + condition("_", flags(body, "X")), "a", "rejected", options);
  }
  check('%const $DEFAULTS $n ↦ {value:"v"}\n' + condition("_", flags("A ε")), "a", "rejected", options);
});
