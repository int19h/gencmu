import test from "node:test";
import assert from "node:assert/strict";
import { Loader50 } from "../src/format50/loader.js";
import { fence, read, tokens } from "./format50-demand-support.js";
import { failedPhase, withPhases } from "./oracle.js";
import { runSharedOutcome, sharedOutcome } from "./shared50.js";

const stage = ["%stage main", "%ambiguity-resolution greedy"];

const documents = Object.create(null);
const loader = new Loader50(file => documents[file] ?? read({})(file));
const paths = new Map();

function parse(lines, input, options) {
  const source = fence([...stage, ...lines]);
  let path = paths.get(source);
  if (!path) {
    path = `case-${paths.size}/p.md`;
    paths.set(source, path);
    documents[path] = source;
  }
  return loader.pipeline(path).parse(input, options);
}

function recognize(lines, input, options) {
  const { value, events } = withPhases(() => parse(lines, input, options));
  if (value.ok) return "ok";
  const refused = events.some(event => event.edge === "exit" && event.refused);
  return `${failedPhase(events) ?? "none"}${refused ? " refusal" : ""}: ${value.error.kind}: ${value.error.message}`;
}

function checkShared(family, file) {
  test(`direct shared ${family}/${file}`, () => {
    assert.deepEqual(runSharedOutcome(sharedOutcome(family, file)), { status: "pass", detail: "" });
  });
}

const childJoin = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join()}";
const rankedTie = /^none: ambiguous: .*tie/;

function rankedParent(body, input, expected, writers = '"a" → {value: "x"}') {
  const fallback = [...input].map(letter => JSON.stringify(letter)).join(" ");
  const condition = expected === null ? "" : ` %conditions $'value = "${expected}"`;
  return recognize([
    childJoin,
    "%rule text x | fallback",
    `%rule fallback ${fallback}`,
    `%rule x ${body}${condition}`,
    `%rule w ${writers}`,
    '%rule y "b" → {value: "ab"}',
  ], input);
}

test("a final ranked group completes the parent's running value", () => {
  for (const value of ["xb", "ab"]) {
    assert.match(rankedParent('w ("b" ≻ "c")', "ab", value),
      /^recognition: grammar: .*p\.md:7:36: .*: w: alternative 1 writes or keeps a value/);
  }
  assert.match(rankedParent('w ("b" ≻ "c")', "ab", null), rankedTie);
  assert.match(rankedParent('w ("b" ≻ "c")', "ab", "ab", '"a" → {value: "a"}'), rankedTie);
  assert.match(rankedParent('w (y ≻ "c")', "ab", "ab", '"a" → {value: ""}'), rankedTie);
  assert.match(rankedParent('w ("b" ("z" ≻ "c") ≻ "c")', "abz", "xbz"), /^recognition: grammar: .*: w:/);
  assert.match(rankedParent('w ({"b"} ≻ "c")', "abb", "xbb"), /^recognition: grammar: .*: w:/);
  assert.match(recognize([
    childJoin, "%rule text x | fallback", '%rule fallback "a" "b" "b"',
    '%rule x w ({y} ≻ "c") %conditions $\'value = "aqq"',
    '%rule w "a" → {value: "a"}', '%rule y "b" → {value: "q"}',
  ], "abb"), /^recognition: grammar: .*: y:/);
});

test("ranked entry keeps its writer on each proof", () => {
  for (const values of [["a", "x"], ["x", "a"]]) {
    const writers = values.map(value => `"a" → {value: "${value}"}`).join(" | ");
    assert.match(rankedParent('w ("b" ≻ "c")', "ab", "xb", writers),
      new RegExp(`^recognition: grammar: .*: w: alternative ${values.indexOf("x") + 1} writes or keeps a value`));
  }
});

test("ranked whole-parent reads keep their locally bound captures", () => {
  for (const [body, input] of [['($x:k ≻ z)', "a"], ['$x:k', "a"], ['k ($x:"b" ≻ "c")', "ab"]]) {
    assert.match(recognize([
      childJoin, "%rule text d", `%rule d ${body} %conditions ($x ∧ $'value = "${input}")`,
      '%rule k "a" → {value: "ti"}', '%rule z "z"',
    ], input), /^recognition: grammar: .*the node of d in recognition has no proof/, body);
  }
});

test("ranked whole-parent reads check both writer orders in elision-only mode", () => {
  for (const values of [["no", "yes"], ["yes", "no"]]) {
    const writers = values.map(value => `"a" → {value: "${value}"}`).join(" | ");
    assert.match(recognize([
      childJoin, '%rule text w ("b" ("c" ≻ "d") ≻ "e")',
      '%conditions $\'value = "yesbc"', `%rule w ${writers}`,
    ], "abc", { elisionOnly: true }), /^recognition: grammar: .*p\.md:6:14: .*: w:/);
  }
});

checkShared("engine", "267-item-ranked-whole.json");

const patternRules = ['%rule word "a"', '%rule other "b"', '%rule last "c"'];
const patterns = ["%const $A #word", "%const $B #other"];
const rejected = /^none: rejected:/;

for (const [name, definitions, matches] of [
  ["empty", ["%const $C ∅"], ""],
  ["empty alias", ["%const $E ∅", "%const $C $E"], ""],
  ["empty redefinition", ["%const $C #word", "%redefine-const $C ∅"], ""],
  ["empty selected arm", ["%const $C ({A} ? ∅ | #word)"], ""],
  ["empty guard", ["%const $C ({} ? ∅ | #word)"], "a"],
  ["union", ["%const $C $A ∪ $B"], "ab"],
  ["intersection", ["%const $C $A ∩ $B"], ""],
  ["difference", ["%const $C $A ∖ $B"], "a"],
  ["nested difference", ["%const $C ($A ∪ $B) ∖ $B"], "a"],
  ["alias redefinition", ["%const $C $A", "%redefine-const $C $C ∖ $B"], "a"],
  ["choice inside union", ["%const $C ({A} ? #word | #last) ∪ #other"], "ab"],
]) {
  test(`pattern constant: ${name}`, () => {
    for (const sign of ["≅", "≇"]) {
      const lines = [...patterns, ...definitions,
        `%rule text $x:(word | other | last) %conditions $x ${sign} $C`, ...patternRules];
      for (const input of "abc") {
        const actual = recognize(lines, input);
        if (matches.includes(input) === (sign === "≅")) assert.equal(actual, "ok", `${sign} ${input}`);
        else assert.match(actual, rejected, `${sign} ${input}`);
      }
    }
  });
}

test("an empty named pattern does not enable an emission key", () => {
  const result = parse(["%const $OUTPUTS {A, B}", "%const $C ∅",
    "%rule text $x:word", "%emit $x{($x ≅ $C)? A, B}", ...patternRules], "a");
  assert.ok(result.ok, result.error?.message);
  const props = result.stages.at(-1).output[0].props;
  assert.deepEqual([props.has("A"), props.has("B")], [false, true]);
});

test("pattern arguments and unsupported pattern constants keep their outcomes", () => {
  assert.equal(recognize([
    "%const $ID $p ↦ $p", "%rule text $x:word %conditions $x ≅ $ID(#word)", ...patternRules,
  ], "a"), "ok");
  for (const definition of ["$ID(#word)", "#word ∪ {A}"]) {
    assert.match(recognize([
      "%const $ID $p ↦ $p", `%const $C ${definition}`,
      "%rule text $x:word %conditions $x ≅ $C", ...patternRules,
    ], "a"), /^recognition refusal: grammar:/, definition);
  }
});

for (const file of [
  "review-empty-redefine-difference-accept.json",
  "review-empty-redefine-difference-reject.json",
  "review-empty-redefine-intersection-accept.json",
  "review-empty-redefine-intersection-reject.json",
  "review-empty-redefine-nested-accept.json",
  "review-empty-redefine-nested-reject.json",
  "review-empty-redefine-union-accept.json",
  "review-empty-redefine-union-reject.json",
  "tree-pattern-empty-redefinition.json",
]) checkShared("engine", file);
