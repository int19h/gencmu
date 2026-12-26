// A condition or a term that reads a whole list in braces, with no predicate
// on its items (docs/engine.md, "4. Recognition" and "10. Results"). No step
// of the recognizer holds all the nodes of such a list. So each answer of the
// recognizer is the answer of the evaluator after the parse, or a refusal, or
// the located fault of the part.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loader = loaderForNotation(50);
const HEAD = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", "%const $ID $v ↦ $v", "%const $KEYS $l ↦ $l!.flags.union"];
const WORDS = ['%rule w "a" → {K,value:"a"} | "b" → {value:"b"}', '%rule z "z" → {K,Z,value:"a"} | "y" → {value:"b"}'];
/** @param {string[]} lines */
const load = lines => loader.loadPipelineSources({ "p.md": ["```jbogenbau", ...HEAD, ...lines, ...WORDS, "```", ""].join("\n") }, "p.md");

const REFUSED = "the format 50 recognizer cannot yet ";
const JOIN = `${REFUSED}join the keys of the items of $c, which binds in braces`;

/** @param {ReturnType<typeof load>} pipeline @param {string} text */
const verdict = (pipeline, text) => {
  const result = pipeline.parse(text);
  return result.ok ? "yes" : result.error.kind === "rejected" ? "no" : result.error.message;
};
/** @param {ReturnType<typeof load>} pipeline @param {string} text */
const value = (pipeline, text) => {
  const result = pipeline.parse(text), stage = /** @type {any} */ (result.stages?.at(-1));
  return result.ok ? stage.output.map((/** @type {any} */ token) => token.props.value("value")).join(" ") : `error: ${result.error.message}`;
};

/** The parts that read a list, by the way that they read it. */
const PARTS = [
  "$ID($c)", "$ID($c).has(K)", "$c = $c", "$c.any($i ↦ $i.has(K))", "$c!'K", "$c!.flags.any($k ↦ $k = {K})", "$c!'value.join() = \"aa\"", "\"a\" ∈ $c!'value",
  "$c!.flags.union", "$c!.classes.union.overlaps({K})", "$c!.flags.union = {}", "$KEYS($c)", "($c!.flags.union ∩ $z.flags)", "$c.all($i ↦ $i.flags ⊆ $c!.flags.union)",
];
/** The places of a part in a clause. @type {((part: string) => string)[]} */
const PLACES = [
  part => part, part => `¬(${part})`, part => `(${part}) ∨ $z.has(Z)`, part => `$z.has(Z) ∨ (${part})`, part => `(${part}) ⟹ $z.has(Z)`, part => `$z.has(Z) ⟹ (${part})`,
  part => `(${part}) ∧ $z.has(Z)`, part => `$z.has(Z) ∧ (${part})`, part => `$c.all($j ↦ $j.has(value)) ∧ (${part})`, part => `(${part}) ∧ $c.all($j ↦ $j.has(K))`,
];
/** The terms of a rule, each with the test that its caller makes. @type {[(part: string) => string, string][]} */
const TERMS = [[part => `{(${part}) ? Q}`, "$t.has(Q)"], [part => `{(¬(${part})) ? Q}`, "$t.has(Q)"], [part => `{*(${part})}`, "$t.has(K)"], [part => `{Q:(${part})}`, "$t'Q"]];

/** The first token of a text, which selects the row. @param {number} index */
const mark = index => String.fromCharCode(65 + index);
/**
 * One grammar for all the rows of a part.
 * @param {string[][]} rows the rules of each row, where the first has the name `r` and the number of the row
 */
const joined = rows => load([`%rule text ${rows.map((_, index) => `"${mark(index)}" r${index}`).join(" | ")}`, ...rows.flat()]);

/**
 * Compares the recognizer with the evaluator on each row.
 * @param {string} shape the symbols of the rule
 * @param {string[]} texts
 */
const compare = (shape, texts) => {
  const seen = { equal: 0, refused: 0, faults: 0 };
  /** @type {string[]} */
  const wrong = [];
  /** @param {string} test */
  const emitted = test => `%emit ε{Seen,value:((${test}) ? "yes" | "no"),image:""}`;
  for (const part of PARTS) {
    /** @type {[string, string, string, string[]][]} */
    const rows = [...PLACES.map((place, index) => /** @type {[string, string, string, string[]]} */ ([place(part), shape, place(part), []])),
      ...TERMS.map(([term, test], index) => /** @type {[string, string, string, string[]]} */ ([`${term(part)} with ${test}`, `$t:t${index}`, test, [`%rule t${index} ${shape} → ${term(part)}`]]))];
    const early = joined(rows.map(([, body, test, more], index) => [`%rule r${index} ${body}`, `%conditions ${test}`, ...more]));
    const late = joined(rows.map(([, body, test, more], index) => [`%rule r${index} ${body}`, emitted(test), ...more]));
    for (const [index, [label]] of rows.entries()) for (const text of texts) {
      const got = verdict(early, mark(index) + text), want = value(late, mark(index) + text);
      if (got === want) seen.equal++;
      else if (got.includes(REFUSED)) seen.refused++;
      else if (/^p\.md:\d+:\d+: /.test(got)) seen.faults++;
      else wrong.push(`${shape} | ${label} | ${text} | ${got} | ${want}`);
    }
  }
  assert.deepEqual(wrong, []);
  return seen;
};

test("a part that reads a list in braces gives the answer of the evaluator or an error", () => {
  assert.deepEqual(compare("{$c:w} $z:z", ["az", "abz", "by"]), { equal: 88, refused: 411, faults: 89 });
});

test("a part that reads a list that can be empty gives the answer of the evaluator or an error", () => {
  assert.deepEqual(compare("$z:z [{$c:w}]", ["z", "zab", "yb"]), { equal: 94, refused: 405, faults: 89 });
});

test("a union of the keys of a list in braces refuses at its place", () => {
  for (const [rule, condition, column] of /** @type {[string, string, number][]} */ ([
    ["{$c:w}", "$c!.flags.union", 22], ["{$c:w}", "¬$c!.flags.union", 23], ["{$c:w}", "($c!.classes.union ∩ {K})", 25], ["{$c:w}", "$c.present ∧ $c!.flags.union = {}", 35],
    ["{$c:w} {$d:w}", "($c!.flags.union ∩ $d!.flags.union)", 23],
  ])) assert.equal(verdict(load([`%rule text ${rule}`, `%conditions ${condition}`]), "ab"), `p.md:8:${column}: ${JOIN}`, condition);
  assert.equal(verdict(load(["%rule text $t:t", "%conditions $t.has(K)", "%rule t {$c:w} → {*$c!.flags.union}"]), "ab"), `p.md:9:29: ${JOIN}`);
});

test("each term that reads the union of a list in braces refuses at the parse", () => {
  for (const shape of ["{$c:w}", "[{$c:w}]"]) for (const term of ["*$c!.flags.union", "*$c!.classes.union", "*$c!.flags.union ∩ {K}", "$c!.flags.union.overlaps({K}) ? K"]) {
    const pipeline = load(["%rule text $t:t $z:z", "%conditions $t.has(K)", `%rule t ${shape} → {${term}}`]);
    assert.equal(verdict(pipeline, "abz").replace(/^p\.md:\d+:\d+: /, ""), JOIN, `${shape} ${term}`);
  }
});

test("a call that gives a list back is no read of one node", () => {
  for (const shape of ["{$c:w}", "[$c:w]"]) {
    assert.match(verdict(load([`%rule text ${shape}`, "%conditions $ID($c).has(K)"]), "a"), /cannot yet read the list \$c as one node$/, shape);
    for (const [term, wanted] of /** @type {[string, RegExp][]} */ ([
      ["{*$ID($c)}", /cannot yet read the list \$c as one node$/], ["{*$c.select({K})}", /cannot yet read the list \$c as one node$/], ["{K:$c'K}", /a property read needs a node or bag$/],
    ])) assert.match(verdict(load(["%rule text $t:t", `%conditions ${term.startsWith("{K") ? "$t'K" : "$t.has(K)"}`, `%rule t ${shape} → ${term}`]), "a"), wanted, `${shape} ${term}`);
  }
});

test("a clause that does not reach the union of a list has no refusal", () => {
  const pipeline = load(["%rule text {$c:w} $z:z", "%conditions $z.has(Z) ∧ $c!.flags.union"]);
  assert.deepEqual(["ay", "az"].map(text => verdict(pipeline, text).replace(/^p\.md:\d+:\d+: /, "")), ["no", JOIN]);
});

test("the union of an optional capture is the keys of its node", () => {
  const condition = load(["%rule text [$c:w] $z:z", "%conditions $c!.flags.union = {K}"]);
  assert.deepEqual(["az", "bz", "z"].map(text => verdict(condition, text)), ["yes", "no", "no"]);
  const term = load(["%rule text $t:t $z:z", "%conditions $t.has(K)", "%rule t [$c:w] → {*$c!.flags.union}"]);
  assert.deepEqual(["az", "bz", "z"].map(text => verdict(term, text)), ["yes", "no", "no"]);
});
