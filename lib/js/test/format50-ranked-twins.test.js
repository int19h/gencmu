// The units of a shared clause (docs/engine.md, "3.6 Clauses"). A unit is an
// alternative with one option of each ranked choice on its path, so a clause
// runs on `(A ≻ B)` as it runs on `A | B`. Each twin below holds a ranked
// body and its plain alternatives.
// Both rules get the same clause and the same texts.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { audit } from "../src/diagnostics.js";
import { withOracle } from "./oracle.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const pipelineOf = lines => loaders.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The verdict of a parse: "ok", "rejected", "refused" for a form that the
 * recognizer cannot yet decide, or the message of another error.
 * @param {any} pipeline
 * @param {string} text
 */
function verdict(pipeline, text) {
  const result = pipeline.parse(text);
  if (result.ok) return "ok";
  if (result.error.kind === "rejected") return "rejected";
  if (/recognizer cannot yet/.test(result.error.message)) return "refused";
  return `${result.error.kind}: ${result.error.message.replace(/^p\.md:\d+:\d+: /, "")}`;
}

/**
 * The verdicts of one rule text.
 * @param {string} body
 * @param {string} clause
 * @param {string} texts
 */
const verdicts = (body, clause, texts) => {
  const pipeline = pipelineOf([`%rule text ${body}`, "%conditions", `  ${clause}`]);
  return texts.split(" ").map(text => `${text} ${verdict(pipeline, text)}`).join(", ");
};

const any = "$v.any($i ↦ $i.ends-input)";
const all = "$v.all($i ↦ $i.ends-input)";
// The parts of the generated clauses: a binding test, and a read of a node,
// a read of a list, a literal or the whole rule.
const TESTS = ["$a", "¬$a", "$c.present"];
const READS = ["$b.ends-input", "¬$b.ends-input", "$c.ends-input", any, all, "1 = 2", "$.ends-input"];
/** @type {((test: string, read: string) => string)[]} */
const FORMS = [
  (part, read) => `${part} ∧ ${read}`,
  (part, read) => `${read} ∧ ${part}`,
  (part, read) => `${part} ∨ ${read}`,
  (part, read) => `¬(${part} ∧ ${read})`,
  (part, read) => `${part} ⟹ ${read}`,
  (part, read) => `(${part} ? ${read} | $c.ends-input)`,
  (part, read) => `(${part} ∧ ${read}) ∨ (¬(${part}) ∧ $c.ends-input)`,
  (part, read) => `(¬(${part}) ∨ ${read}) ∧ (${part} ∨ ${all})`,
  (part, read) => `1 = 1 ∧ ${read}`,
];
const CLAUSES = FORMS.flatMap(form => TESTS.flatMap(part => READS.map(read => form(part, read))));

const first = '$a:"a" $b:"b" [$v:"v"]';
const second = '$c:"c" "z"';
const nodes = '$a:"a" $b:"b"';
// Each shape: the ranked body, its plain alternatives and the texts. Where
// the recognizer refuses some clauses that read past the choice, the count of
// the cases with a verdict follows, so a new refusal changes the count.
/** @type {Record<string, [ranked: string, plain: string, texts: string, decided?: number]>} */
const SHAPES = {
  "two options": [`(${first} ≻ ${second})`, `${first} | ${second}`, "ab abv c cz"],
  "an option with no capture": [`(${first} ≻ ${second} ≻ "y")`, `${first} | ${second} | "y"`, "ab abv cz y"],
  "a list in braces": [`(${nodes} {$v:"v"} ["w"] ≻ ${second})`, `${nodes} {$v:"v"} ["w"] | ${second}`, "ab abv abvv abvw cz"],
  "a choice beside a plain alternative": [`(${first} ≻ "y") | ${second}`, `${first} | "y" | ${second}`, "ab abv cz y"],
  "a choice in an optional": [`"y" [(${first} ≻ ${second})]`, `"y" | "y" ${first} | "y" ${second}`, "y yab yabv ycz"],
  "braces before a choice": [`[{$v:"v"}] (${nodes} ≻ ${second})`, `[{$v:"v"}] ${nodes} | [{$v:"v"}] ${second}`, "ab vab vvab cz vcz", 142],
  "braces after a choice": [`(${nodes} ≻ ${second}) [{$v:"v"}]`, `${nodes} [{$v:"v"}] | ${second} [{$v:"v"}]`, "ab abv abvv cz czv", 96],
  "a choice in an option": [`($a:"a" ($b:"b" ≻ $c:"c") ≻ "y") [$v:"v"]`, `$a:"a" $b:"b" [$v:"v"] | $a:"a" $c:"c" [$v:"v"] | "y" [$v:"v"]`, "ab abv ac acv y yv", 116],
  "a choice in an optional of an option": [`($a:"a" [($b:"b" ≻ $c:"c")] [$v:"v"] ≻ "y")`, `$a:"a" $b:"b" [$v:"v"] | $a:"a" $c:"c" [$v:"v"] | $a:"a" [$v:"v"] | "y"`, "ab ac a av abv y", 179],
  "two choices": [`($a:"a" ≻ $b:"b") ($c:"c" ≻ "d") [$v:"v"]`, `$a:"a" $c:"c" [$v:"v"] | $a:"a" "d" [$v:"v"] | $b:"b" $c:"c" [$v:"v"] | $b:"b" "d" [$v:"v"]`, "ac ad bc bd bdv", 63],
  "one name in both options": [`(${first} ≻ $a:"d" $c:"c" [$v:"v"])`, `${first} | $a:"d" $c:"c" [$v:"v"]`, "ab abv dc dcv"],
  "options that match one text": [`(${first} ≻ "a" $c:"b" ["v"])`, `${first} | "a" $c:"b" ["v"]`, "ab abv"],
};
// Each shape takes every fifth clause, from its own start, so that every
// clause runs on two shapes or more.
const STEP = 5;

for (const [index, [name, [ranked, plain, texts, count]]] of Object.entries(SHAPES).entries()) {
  test(`a clause runs on the options of a ranked choice as on plain alternatives: ${name}`, () => {
    const clauses = CLAUSES.filter((_, at) => at % STEP === index % STEP);
    /** @param {number} at */
    const mark = at => String.fromCodePoint(0x4e00 + at);
    // One grammar holds each clause in a rule behind its own first character.
    /** @param {string} body */
    const grammar = body => pipelineOf([`%rule text ${clauses.map((_, at) => `"${mark(at)}" r${at}`).join(" | ")}`,
      ...clauses.flatMap((clause, at) => [`%rule r${at} ${body}`, "%conditions", `  ${clause}`])]);
    const [options, alternatives] = [grammar(ranked), grammar(plain)];
    let decided = 0;
    clauses.forEach((clause, at) => {
      for (const text of texts.split(" ")) {
        const [left, both] = [options, alternatives].map(pipeline => verdict(pipeline, mark(at) + text));
        // Where both plain alternatives hold, the rank picks one of them.
        const right = both.startsWith("ambiguous") ? "ok" : both;
        if (count !== undefined && left === "refused") continue;
        assert.equal(left, right, `${clause} on ${text}`);
        decided++;
      }
    });
    assert.equal(decided, count ?? clauses.length * texts.split(" ").length, "the cases with a verdict");
  });
}

test("a clause that a binding test decides runs on the option", () => {
  const body = '($a:"x" $b:"q" "w" ≻ $c:"y" "z")';
  assert.equal(verdicts('($a:"x" $b:"q" ≻ "y")', "$a ∧ $b.ends-input", "xq y"), "xq ok, y rejected");
  assert.equal(verdicts(body, "$a.present ∧ $b.ends-input", "xqw yz"), "xqw rejected, yz rejected");
  assert.equal(verdicts(body, "($a ∧ $b.ends-input) ∨ (¬$a ∧ $c.ends-input)", "xqw yz"), "xqw rejected, yz rejected");
  assert.equal(verdicts(body, "(¬$a ∨ $b.ends-input) ∧ ($a ∨ $c.ends-input)", "xqw yz"), "xqw rejected, yz rejected");
  assert.equal(verdicts('($a:"x" $b:"q" "w" ≻ "y") | $c:"p" "z"', "($a ∧ $b.ends-input) ∨ (¬$a ∧ $c.ends-input)", "xqw y pz"), "xqw rejected, y ok, pz rejected");
  // The first option reads a capture that only another alternative
  // declares, and the second option reads its own.
  assert.equal(verdicts('($a:"a" "b" ≻ $c:"c") | $z:"p"', "($a ∧ $z.ends-input) ∨ (¬$a ∧ ¬$c.ends-input)", "ab c p"), "ab ok, c rejected, p ok");
});

test("an option that declares no list skips a clause that reads the list", () => {
  assert.equal(verdicts('([$v:"x"] "q" ≻ "y")', any, "xq q y"), "xq rejected, q rejected, y ok");
  assert.equal(verdicts('([$v:"x"] "q" ≻ "y")', `1 = 2 ∧ ${all}`, "xq q y"), "xq rejected, q rejected, y ok");
  assert.equal(verdicts('({$v:"x"} "q" ≻ "y")', all, "xq y"), "xq rejected, y ok");
});

test("a bare capture in the result of a predicate is a binding test", () => {
  const TWINS = [
    ['([$v:"a"] "x" ≻ [$v:"a"] $w:"b")', '[$v:"a"] "x" | [$v:"a"] $w:"b"', "ax x ab b"],
    ['([$v:"a"] "x" ≻ $w:"b")', '[$v:"a"] "x" | $w:"b"', "ax x b"],
    ['({$v:"a"} "x" ≻ {$v:"a"} $w:"b")', '{$v:"a"} "x" | {$v:"a"} $w:"b"', "ax aax ab aab"],
  ];
  const some = "rejected rejected ok ok";
  // Each group of clauses has one meaning. On the empty list of "x", an .all
  // holds and an .any does not hold.
  /** @type {[clauses: string[], optional: string, one: string, braces: string][]} */
  const rows = [
    [["$v.all($i ↦ $w)", "$v.all($i ↦ $w.present)"], "rejected ok ok ok", "rejected ok ok", "rejected rejected ok ok"],
    [["$v.any($i ↦ $w)", "$v.any($i ↦ $w.present)"], "rejected rejected ok rejected", "rejected rejected ok", some],
    // The predicate of an inner list, and the short form.
    [["$v.all($i ↦ $v.any($j ↦ $w))", "$v.all($i ↦ $v.all($j ↦ $w))"], "rejected ok ok ok", "rejected ok ok", some],
    [["$v.all(.starts-input ∧ $w)", "$v.all(¬.ends-input ∧ $w)"], "rejected ok ok ok", "rejected ok ok", ""],
    // The false result of an .any decides, so the unit reads no $w after it.
    [["$v.any($i ↦ $w) ∧ $w.ends-input"], "rejected rejected ok rejected", "rejected rejected ok", some],
    // A comparison and an argument read the value of the capture.
    [["$v.all($i ↦ $i.source-text = $w.source-text)"], "ok ok rejected ok", "ok ok ok", ""],
    [["$v.all($i ↦ $w.ends-input)"], "ok ok ok ok", "ok ok ok", "ok ok ok ok"],
  ];
  for (const [clauses, ...expected] of rows) {
    for (const clause of clauses) {
      for (const [index, [ranked, plain, texts]] of TWINS.entries()) {
        if (!expected[index]) continue;
        const answers = expected[index].split(" ");
        const shown = texts.split(" ").map((text, at) => `${text} ${answers[at]}`).join(", ");
        for (const body of [ranked, plain]) assert.equal(verdicts(body, clause, texts), shown, `${body} ${clause}`);
      }
    }
  }
  // An implication states the same as the .all.
  for (const body of TWINS[0].slice(0, 2)) assert.equal(verdicts(body, "$v ⟹ $w", "ax x ab b"), "ax rejected, x ok, ab ok, b ok");
});

test("a refused part keeps the clause on a unit that lacks a later capture", () => {
  // An .any that reads the items of a list in braces refuses. The first
  // alternative has no $w, which the part after the refused one reads.
  assert.equal(verdicts('{$v:"a"} "x" | {$v:"a"} $w:"b"', "$v.any($i ↦ ¬$w ∨ $i.has(Bad)) ∧ $w.ends-input", "ax ab"), "ax ok, ab refused");
  assert.equal(verdicts('{$v:"a"} $x:"x" | {$v:"a"} $w:"b"', "$v.any($i ↦ $x ∧ $i.has(Bad)) ∧ $x.ends-input", "ax ab"), "ax refused, ab refused");
});

test("both consequences of a binding test of a list count for the unit", () => {
  assert.equal(verdicts('[$v:"v"] "q" | $z:"z"', "$v ∧ 1 = 2 ∧ $z.ends-input", "vq q z"), "vq ok, q ok, z rejected");
  assert.equal(verdicts('[$v:"v"] "q" | $z:"z"', "$v ∧ 1 = 2", "vq q z"), "vq rejected, q rejected, z rejected");
});

test("a refused clause runs on each unit that admits it", () => {
  const body = '$a:"x" $b:"q" "w" | $c:"y" "z"';
  assert.equal(verdicts(body, "($a ? $b.ends-input | $c.ends-input)", "xqw yz x"), "xqw refused, yz refused, x rejected");
  assert.equal(verdicts(body, "($a ? 1 = 2 | $c.ends-input)", "xqw yz"), "xqw refused, yz refused");
  // The third alternative reads a capture that it does not declare.
  assert.equal(verdicts(`${body} | "p"`, "($a ? $b.ends-input | $c.ends-input)", "xqw yz p"), "xqw refused, yz refused, p ok");
});

test("a failure of one item of braces stays in the braces", () => {
  // The item "c" has no key k, so its comparison fails there. No other text
  // reaches the failure.
  for (const [body, last] of [['$d:mark {$c:item | "x"} "z"', "rejected"], ['($d:mark {$c:item | "x"} "z" ≻ "y")', "ok"], ['$d:mark {$c:item | "x"} "z" | "y"', "ok"]]) {
    const pipeline = pipelineOf([`%rule text ${body}`, "%conditions", "  $c.all('k ≠ $d'value)",
      '%rule mark $x:("a" | "b") → {value:$x.source-text}', "%rule item", '  | "p" $x:("a" | "b") → {k:$x.source-text}', '  | "c" → {C}']);
    const found = "axz apaz apbz apbpaz acz y".split(" ").map(text => verdict(pipeline, text));
    assert.deepEqual(found, ["ok", "rejected", "ok", "rejected", "grammar: ≠ requires comparable operands of one type", last], body);
  }
});

test("a condition on the captures of two ranked choices refuses", () => {
  const body = '($a:"a" ≻ "b") ($c:"c" ≻ "d")';
  assert.equal(verdicts(body, "$a ∧ $c", "ac ad bc bd"), "ac refused, ad refused, bc refused, bd refused");
  assert.equal(verdicts(body, "$a", "ac bd"), "ac ok, bd rejected");
  // A choice inside an option of the other one sees both options.
  assert.equal(verdicts('($a:"a" ($b:"b" ≻ "e") ≻ "y")', "$a ∧ $b", "ab ae y"), "ab ok, ae rejected, y rejected");
});

test("a ranked choice in a repetition declares its captures in every unit", () => {
  const body = '{($a:"a" ≻ $c:"c")}';
  assert.equal(verdicts(body, "$a.all($i ↦ ¬$i.ends-input)", "a c ac ca"), "a rejected, c ok, ac ok, ca rejected");
  assert.equal(verdicts(body, "1 = 2 ∧ $a.all($i ↦ $i.ends-input)", "a c"), "a rejected, c rejected");
  const pipeline = pipelineOf([`%rule text ${body}`, "%conditions", "  $a.all($i ↦ ¬$i.ends-input) ∧ $c.all($i ↦ ¬$i.starts-input)"]);
  assert.deepEqual(audit(pipeline).flatMap((/** @type {any} */ stage) => (stage.notes50 ?? []).filter((/** @type {any} */ note) => note.kind === "inert-clause")), []);
});

test("the oracle runs a clause on the units that admit it", () => {
  /** @type {[body: string, clause: string, texts: string][]} */
  const rows = [
    // Both options read the text, and the clause rejects the first one.
    ['($a:"x" ≻ $c:"x")', "$c", "x"],
    ['($a:"x" ≻ $c:"x")', "¬$a ∧ $c.ends-input", "x"],
    ['($a:"a" ($b:"b" ≻ $c:"b") ≻ "y")', "$a ∧ $c", "ab"],
    ['([$v:"x"] "q" ≻ "y")', any, "y"],
    // An earlier part reads a capture that the second alternative lacks.
    ['$a:"x" | $c:"y"', "$a.ends-input ∧ $c", "y"],
  ];
  for (const [body, clause, texts] of rows) {
    const pipeline = pipelineOf([`%rule text ${body}`, "%conditions", `  ${clause}`]);
    for (const text of texts.split(" ")) {
      const { value, checks } = withOracle(() => pipeline.parse(text));
      assert.equal(value.ok, true, `${body} ${clause} ${text}`);
      assert.deepEqual(checks.flatMap((/** @type {any} */ check) => check.disagreements ?? []), [], `${body} ${clause} ${text}`);
    }
  }
});

test("the oracle evaluates a clause that a predicate of a binding test decides", () => {
  /** @type {[body: string, clause: string, text: string][]} */
  const rows = [
    ['([$v:"a"] "x" ≻ [$v:"a"] $w:"b")', "$v.all($i ↦ $w)", "x"],
    ['([$v:"a"] "x" ≻ [$v:"a"] $w:"b")', "$v.all($i ↦ $w)", "ab"],
    ['([$v:"a"] "x" ≻ [$v:"a"] $w:"b")', "$v.all($i ↦ $w.present)", "x"],
    ['([$v:"a"] "x" ≻ [$v:"a"] $w:"b")', "$v.any($i ↦ $w)", "ab"],
    ['([$v:"a"] "x" ≻ [$v:"a"] $w:"b")', "$v.all($i ↦ $v.any($j ↦ $w))", "x"],
    ['([$v:"a"] "x" ≻ [$v:"a"] $w:"b")', "¬$v.any($i ↦ $w)", "ax"],
    ['[$v:"a"] "x" | [$v:"a"] $w:"b"', "$v.all($i ↦ $w)", "x"],
    ['[$v:"a"] "x" | [$v:"a"] $w:"b"', "$v.all(.starts-input ∧ $w)", "ab"],
  ];
  for (const [body, clause, text] of rows) {
    const pipeline = pipelineOf([`%rule text ${body}`, "%conditions", `  ${clause}`]);
    const { value, checks } = withOracle(() => pipeline.parse(text));
    assert.equal(value.ok, true, `${body} ${clause} ${text}`);
    const evaluated = checks.flatMap(check => check.evaluated).filter(item => item.kind === "condition");
    assert.deepEqual(evaluated.map(item => item.answer), [true], `${body} ${clause} ${text}`);
    assert.deepEqual(checks.flatMap(check => [...check.disagreements, ...check.refused.filter((/** @type {any} */ item) => item.kind === "condition")]), [], `${body} ${clause} ${text}`);
  }
});
