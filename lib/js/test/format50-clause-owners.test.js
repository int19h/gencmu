// The shared clauses of a rule with two or more alternatives (docs/engine.md,
// "3.6 Clauses" and "4. Recognition"). The bindings of one alternative do not
// change how a clause runs on another alternative.
import { test } from "node:test";
import assert from "node:assert/strict";
import { audit, loaderForNotation } from "../src/node.js";
import { BODY_MARKS50 } from "../src/methods.js";

const loader = loaderForNotation(50);
/** @param {string[]} lines */
const load = lines => loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The answer of a pipeline to a text, with one token for each letter. The
 * token T has a key. An error gives its message without its place.
 * @param {ReturnType<typeof load>} pipeline
 * @param {string} text
 */
const answer = (pipeline, text) => {
  const tokens = [...text].map((letter, place) => ({ text: letter, props: letter === "T" ? { T: true } : {}, span: [place, place + 1], source: [place, place + 1] }));
  const result = pipeline.parse(text, /** @type {any} */ ({ tokens }));
  if (result.ok) return "ok";
  if (result.error.kind !== "grammar") return result.error.kind === "rejected" ? "no" : result.error.kind;
  return /recognizer cannot yet/.test(result.error.message) ? "refused" : result.error.message.replace(/^p\.md:\d+:\d+: /, "");
};

/**
 * The answers of many rules in one pipeline. A letter of its own before each
 * text selects the rule. A query reads the rule over the text after that
 * letter, and shows the step of a condition.
 * @param {{body: string, condition: string, texts: string[]}[]} rows
 * @param {string[]} more the other rules, with `any` for a query
 * @param {boolean} query
 * @returns {string[][]} for each rule, the answer to each text
 */
const answersOf = (rows, more, query) => {
  const mark = (/** @type {number} */ at) => String.fromCodePoint(0x4e00 + at);
  const pipeline = load([`%rule text ${rows.map((_, at) => `"${mark(at)}" ${query ? "q" : "r"}${at}`).join(" | ")}`,
    ...rows.flatMap(({ body, condition }, at) => [...query ? [`%rule q${at} {any}`, `%conditions $.parse(r${at})`] : [], `%rule r${at} ${body}`, ...condition ? [`%conditions ${condition}`] : []]), ...more]);
  return rows.map(({ texts }, at) => texts.map(text => answer(pipeline, mark(at) + text)));
};

/**
 * Each row has a rule, its condition and its answers, such as "ab ok, b no".
 * @param {[string, string, string][]} rows
 * @param {string[]} more
 * @param {boolean} [query]
 */
const table = (rows, more, query = false) => {
  const units = rows.map(([body, condition, expected]) => ({ body, condition, texts: expected.split(", ").map(each => each.split(" ")[0]), expected }));
  answersOf(units, more, query).forEach((given, at) => {
    const { body, condition, texts, expected } = units[at];
    assert.equal(texts.map((text, index) => `${text} ${given[index]}`).join(", "), expected, `${body} with ${condition}`);
  });
};

// The first alternative takes one optional ending, and the second one takes a list of them.
const ENDINGS = ['%rule head "s" → {R} | "s" "u"', '%rule term "u" | T', '%rule fin "f" → {Marked} | "n"', '%rule any "s" | "u" | T | "f" | "n" | ";" | "!"',
  '%rule inner $z:head [+T] {term} [$v:fin] | ";" $z:head {$v:fin}', "%conditions $v.all($i ↦ $i.has(Marked)) ∧ $z.has(R)",
  '%rule ended $z:head [+T] {term} [$v:fin] "!" | ";" $z:head {$v:fin}', "%conditions $v.all($i ↦ $i.has(Marked)) ∧ $z.has(R)"];
const marked = "$v.all($i ↦ $i.has(Marked)) ∧ $z.has(R)";

test("the predicate of an optional capture waits with its clause beside an alternative with a list", () => {
  const all = "suTf no, suf ok, ;sf ok, suT ok, sun no, ;sn no, suTn no", first = "$z:head [+T] {term} [$v:fin]", second = '";" $z:head {$v:fin}';
  table([
    [`${first} | ${second}`, marked, all],
    [`${second} | ${first}`, marked, all],
    [`${first} | ${second}`, "$z.has(R) ∧ $v.all($i ↦ $i.has(Marked))", all],
    [`$z:head [+T] {$u:term} [$v:fin] | ${second}`, marked, all],
    ["*inner", "$.present", all],
    [`${first} "!" | ${second}`, marked, "suTf! no, suf! ok, sun! no, ;sf ok"],
    ["*ended", "$.present", "suTf! no, suf! ok, sun! no, ;sf ok"],
  ], ENDINGS, true);
});

test("the controls of an optional capture beside a list keep their answers", () => {
  table([
    ['$z:head [+T] {term} [$v:fin] | ";" $z:head [$v:fin]', marked, "suTf no, suf ok, ;sf ok"],
    ['$z:head [+T] {term} [$v:fin] | ";" $z:head {$extras:fin}', marked, "suTf no, suf ok, ;sf ok"],
    ['$z:head {term} [$v:fin] | ";" $z:head {$v:fin}', marked, "suTf ok, suf ok, suT ok, ;sf ok"],
  ], ENDINGS, true);
  // The rule stands in the text itself, so no query compares the omission with the written terminator.
  table([['$z:head [+T] {term} [$v:fin] | ";" $z:head {$v:fin}', marked, "suTf ok, suf ok, suT ok, ;sf ok"]], ENDINGS);
});

test("a list prunes at its visits beside an alternative with an optional capture", () => {
  const visit = "$v.all($i ↦ $i.has(R))", rules = ['%rule word "a" → {R} | "b"', '%rule close "b" T → {Strict}', '%rule any "a" | "b" | ";" | T'];
  table([
    ['{$v:word} [+T] $z:close | ";" [$v:word] $z:close', `$z.has(Strict) ∧ ${visit}`, "abT ok, aabT ok, bT no, ;abT ok, ;bT ok, ;bbT no"],
    ['{$v:word} [+T] $z:close | ";" [$v:word] $z:close', "$z.has(Strict)", "abT no"],
  ], rules, true);
});

const MODEL = ['%const $C {Plain}', '%rule flag "y"'];

test("a nested list in one alternative does not move the clause of the other alternative", () => {
  table([['$z:head [+T] {($v:(["g"] word) ≻ "x")} [$w:tail] | ";" $z:head [+T] {($v:("g" word) ≻ $w:word)} "d"',
    "(¬(($C.has(Strict) ∧ $C.has(Plain))) ⟹ $v.all($i ↦ ¬($w))) ∧ $z.has(R) ∧ (¬($w) ⟹ ¬($w))", "abT no, ab ok, ;aTgbd ok, ;agbd ok, ;abTd no"]],
  [...MODEL, '%rule head "a" → {R} | "a" "b" | "n" | "n" "r" → {R, k:1} | "a" "c" → {k:1}', '%rule word "b" → {R} | "r" → {k:1} | T → {R} | "a" | "b" "r"', '%rule tail "c" → {k:1} | "b"',
    `%rule any ${[..."abcdeghnorxy,;"].map(letter => `"${letter}"`).join(" | ")} | T`], true);
});

test("a refusal of one alternative stays with that alternative", () => {
  table([['[$y:flag] $z:head {($v:(["g"] word) "h")} [$w:tail] "d" | ";" [$y:flag] $z:head [{($v:(word ["g"]) ≻ $u:("g" word) ≻ $w:word)}]',
    "$z'k = 2 ∧ $w.any($i ↦ $i'k = 1) ∧ (¬(($y ∧ $C.has(Plain))) ⟹ $v.all($i ↦ $C.has(Plain)))", "ymgbhcd ok, mgbhcd ok, mbhcd ok, mcd no, ymd no, ;mt refused"]],
  [...MODEL, '%rule head "a" | "n" → {k:1} | "m" → {k:2}', '%rule word "b" → {k:"s"} | "r" → {R, k:2} | "u" → {R} | "t" → {k:1}', '%rule tail "c" → {k:1} | "e"']);
});

/**
 * The answers of a rule that `text` reads for its tag `Good`.
 * @param {[string[], string][]} rows the lines of the rule, and its answers
 * @param {string} [condition]
 */
const terms = (rows, condition = "$h.has(Good)") => {
  for (const [rule, expected] of rows) {
    const pipeline = load(["%rule text $h:r", `%conditions ${condition}`, ...rule, '%rule a "a" → {R}']);
    assert.equal(expected.split(", ").map(each => each.split(" ")[0]).map(text => `${text} ${answer(pipeline, text)}`).join(", "), expected, rule.join(" / "));
  }
};
const compared = "$v ≅ #a? Good", tested = "$v.all($i ↦ $i.has(R))? Good", unbound = "a structural comparison needs a bound node on its left";

test("a term reads the captures of its own alternative", () => {
  for (const more of [[], ["%conditions $v"]]) terms([
    [[`%rule r $v:a → {${compared}} | ";" {$v:a}`, ...more], "a ok, ;a no"],
    [[`%rule r ";" {$v:a} | $v:a → {${compared}}`, ...more], "a ok, ;a no"],
    [[`%rule r [$v:a] "b" → {${tested}} | ";" {$v:a}`, ...more], more.length ? "ab ok, b no" : "ab ok, b ok"],
  ]);
  // A term of the rule runs on each alternative with the captures of that alternative.
  terms([[[`%rule r → {${compared}}`, "  | $v:a", '  | ";" {$v:a}'], `a ok, ;a ${unbound}`]]);
});

test("a term keeps its answers beside an alternative with another name", () => {
  for (const more of [[], ["%conditions $v"]]) terms([
    [[`%rule r $v:a → {${compared}} | ";" {$w:a}`, ...more], "a ok, ;a no"],
    [[`%rule r ";" {$w:a} | $v:a → {${compared}}`, ...more], "a ok, ;a no"],
    [[`%rule r [$v:a] "b" → {${tested}} | ";" {$w:a}`, ...more], more.length ? "ab ok, b no" : "ab ok, b ok"],
  ]);
  terms([
    [[`%rule r ";" {$v:a} → {${compared}} | $v:a`], `a no, ;a ${unbound}`],
    [[`%rule r ";" {$v:a} → {${tested}} | [$v:a] "b"`], "ab no, ;a refused"],
  ]);
});

test("a guard in a value reads the captures of its own alternative", () => {
  const value = '[$v:a] "b" → {Good, value: ($v.all($i ↦ $i.has(R)) ? "p" | "q")}';
  const given = (/** @type {string} */ body) => {
    const pipeline = load(["%rule text $h:r", `%conditions $h'value = "p"`, `%rule r ${body}`, '%rule a "a" → {R}']);
    return ["ab", "b"].map(text => { try { return answer(pipeline, text); } catch (error) { return /** @type {Error} */ (error).message; } });
  };
  assert.deepEqual(given(`${value} | ";" {$v:a} → {value: "p"}`), given(value));
});

/**
 * The boundary of the rejection of a text.
 * @param {string[]} lines
 * @param {string} text
 */
const boundary = (lines, text) => load([...lines, '%rule a "a" → {R}', '%rule b "b" → {R}', '%rule c "c"', '%rule z "z"']).parse(text).error?.boundary;
const twice = "$y.all($i ↦ $i.has(R)) ∧ $x.has(R)";

test("the number of a condition counts the written conditions", () => {
  assert.deepEqual(boundary(["%rule text r [z]", "%rule r $x:a {$y:b}", `%conditions ${twice},`, "  $x.followed-by(z)"], "ab"), { rule: "r", condition: 1, at: 1 });
  // The conditions of an extension follow the written conditions of the base rule.
  for (const [first, more] of [[twice, 1], ["$C.has(Plain)", 1], [`${twice},\n  $C.has(Plain)`, 2]])
    assert.deepEqual(boundary(["%const $C {Plain}", "%rule text r [z]", "%rule r $x:a {$y:b}", `%conditions ${first}`, "%extend-rule r $x:c", "%conditions $x.followed-by(z)"], "c"), { rule: "r", condition: more, at: 1 }, String(first));
});

test("the conditions of an extension follow the written conditions before it", () => {
  const rows = ['%rule text r [z]', '%rule r "a"', "%conditions $.present"], last = ["%extend-rule r $x:c", "%conditions $x.followed-by(z)", '%rule b "b"', '%rule c "c"', '%rule z "z"'];
  const pipeline = load([...rows, ...last]);
  // The base rule has a written condition, but no part of it is left.
  assert.deepEqual(pipeline.parse("c").error?.boundary, { rule: "r", condition: 1, at: 1 });
  // An included document gives two definitions with one lowered statement, so each definition counts from its own start.
  const block = (/** @type {string[]} */ lines) => ["```jbogenbau", ...lines, "```", ""].join("\n");
  const twice = loader.loadPipelineSources({
    "p.md": block(["%stage main", "%ambiguity-resolution greedy", ...rows, '%include "e.md"', '%include "e.md"', ...last]),
    "e.md": block(["%extend-rule r $x:b", "%conditions $x.followed-by(z)"]),
  }, "p.md");
  assert.deepEqual(["b", "c"].map(text => twice.parse(text).error?.boundary?.condition), [1, 3]);
  const grammar = /** @type {any} */ (twice.stages[0]).probe;
  const numbers = grammar.rules.get("r").alternatives.map((/** @type {any} */ { clauses }) => clauses.conditions.map((/** @type {any} */ condition) => grammar.boundarySites.get(clauses).get(condition).condition));
  assert.deepEqual(numbers, [[], [1], [2], [3]]);
});

test("a constant in the term of one alternative keeps the numbers of the statement", () => {
  const base = ["%const $K {R}", "%rule text r [z]", '%rule r "a" | $x:b → {*$x.flags ∩ $K}'], more = ["%extend-rule r $x:c", "%conditions $x.followed-by(z)"];
  for (const [conditions, last, text, condition] of /** @type {[string, string[], string, number][]} */ ([
    ["$.present,\n  $.followed-by(z)", [], "a", 1], ["$.present,\n  $.followed-by(z)", [], "b", 1],
    ["$.followed-by(z)", [], "a", 0], ["$.followed-by(z)", [], "b", 0],
    ["$.present", more, "c", 1], ["$x ⟹ $x'R", more, "c", 1],
  ])) assert.deepEqual(boundary([...base, `%conditions ${conditions}`, ...last], text), { rule: "r", condition, at: 1 }, `${conditions} on ${text}`);
  // The audit reads the condition of the statement once.
  const notes = audit(load(["%const $K {R}", "%rule text r", "%conditions $.parse(z)", '%rule r "a" | $x:b → {*$x.flags ∩ $K}', "%conditions $.followed-by(z)", '%rule b "b" → {R}', '%rule z "z"']))[0].boundaryNotes;
  assert.deepEqual(notes.map((/** @type {any} */ note) => [note.kind, note.condition]), [["query-target", 0]]);
});

test("a bundled grammar gives the written number of a condition", () => {
  const error = loader.loadPipeline("lojban/experimental").parse("coi je mi klama").error;
  assert.deepEqual([error?.kind, error?.boundary?.rule, error?.boundary?.condition], ["rejected", "text", 1]);
});

test("two alternatives give one number to a condition", () => {
  for (const body of ["$x:a | $x:b", "$x:b | $x:a"]) {
    assert.deepEqual(boundary(["%rule text r [z]", `%rule r ${body}`, "%conditions $x.followed-by(z)"], "b"), { rule: "r", condition: 0, at: 1 }, body);
    const notes = audit(load(["%rule text r", "%conditions $.parse(z)", `%rule r ${body}`, "%conditions $x.followed-by(z)", '%rule a "a"', '%rule b "b"', '%rule z "z"']))[0].boundaryNotes;
    assert.deepEqual(notes.map((/** @type {any} */ note) => [note.kind, note.condition]), [["query-target", 0]], body);
  }
});

test("the audit reads a query only in the alternatives that run it", () => {
  // No alternative runs the query, because the first one lacks `$y` and the second one lacks `$x`.
  for (const [added, predicate] of [["[$y:b]", "$y.all($i ↦ $i.has(R))"], ["{$y:b}", "$y.all($i ↦ $i.has(R))"], ["$y:b", "$y.has(R)"]]) {
    const pipeline = load(["%rule text r", `%rule r $x:a | ";" ${added}`, `%conditions $x ⟹ ($.parse(z) ∧ ${predicate})`, '%rule a "a"', '%rule b "b"', '%rule z "a"']);
    assert.deepEqual(audit(pipeline)[0].unreachable, ["z"], added);
  }
});

/**
 * The pipeline of a rule whose value `text` reads.
 * @param {string} body
 * @param {boolean} read
 */
const valued = (body, read) => load(["%rule text $h:r", ...read ? [`%conditions $h'value = "a"`] : [], `%rule r ${body}`, "%conditions $v.any($i ↦ $i.has(R))", '%rule a "a"', '%rule b "b" → {R}', '%rule c "c"']);

test("an alternative whose value recognition reads keeps its own clauses", () => {
  // The first alternative lacks `$v`, so the clause does not run there.
  assert.equal(answer(valued('a | ";" [$v:b]', true), "a"), "ok");
  const pipeline = valued('a | c | ";" [$v:b]', true);
  assert.equal(answer(pipeline, "a"), "ok");
  const owners = /** @type {any} */ (pipeline.stages[0]).probe.rules.get("r").alternatives.map((/** @type {any} */ { expr }) => BODY_MARKS50.get(expr)?.routes?.owner);
  assert.ok(owners.every(Boolean), "each root has its route record");
  assert.deepEqual([owners[0] === owners[1], owners[0] === owners[2]], [true, false]);
});

test("an alternative with a capture and an unread value keep their answers", () => {
  assert.equal(answer(valued('a | ";" [$v:b]', false), "a"), "ok");
  assert.equal(answer(valued('$u:a | ";" [$v:b]', true), "a"), "ok");
});

const WORDS = ['%const $C {Plain}', '%rule head "a" → {R, k:1} | "a" "b" → {k:2}', '%rule word "b" → {R, k:1} | "r" | T → {R}', '%rule tail "c" → {k:1} | "e"', '%rule flag "y" → {k:1}', '%rule term "b" | T',
  `%rule any ${[..."abceory;123456789"].map(letter => `"${letter}"`).join(" | ")} | T`];
/** @param {string[][]} lists */
const texts = (...lists) => lists.reduce((all, list) => all.flatMap(text => list.map(next => text + next)), [""]);
const H = ["a", "ab"], M = ["", "b", "T", "Tb", "Tr", "bT"];

/**
 * The answers of an alternative alone are its answers beside another one.
 * @param {{alone: [string, string], beside: [string, string], texts: string[]}[]} pairs the rule and the condition in both forms
 * @param {string[]} more
 * @param {boolean} query
 */
const same = (pairs, more, query) => {
  const given = answersOf(pairs.flatMap(({ alone, beside, texts }) => [alone, beside].map(([body, condition]) => ({ body, condition, texts }))), more, query);
  pairs.forEach(({ beside, texts }, at) => assert.deepEqual(texts.map((text, index) => `${text} ${given[2 * at + 1][index]}`), texts.map((text, index) => `${text} ${given[2 * at][index]}`), beside.join(" with ")));
};

test("an alternative without a name of the clause runs the rest of it", () => {
  const item = "$v.all($i ↦ $i.has(R))", first = '"1" $z:head [+T] {term}', list = '"1" $z:head [+T] {$v:word}';
  const heads = texts(["1"], H, M);
  for (const query of [true, false]) same([
    // The twin has the clause as the first alternative reads it.
    { alone: [first, "$z.has(R)"], beside: [`${first} | ";" $z:head {$v:word}`, `($v ⟹ ${item}) ∧ $z.has(R)`], texts: heads },
    { alone: [list, item], beside: [`${list} | ";" $y:tail $z:head {$v:word}`, `($y ⟹ $y'k = 1) ∧ ${item}`], texts: heads },
    { alone: [first, ""], beside: [`${first} | ";" $z:head {$v:word}`, `${item} ∧ $z.has(R)`], texts: heads },
  ], WORDS, query);
});

test("a part that the bridge refuses keeps the binding test of its own alternative", () => {
  // The route without `$y` cuts the refused predicate off. The clause still waits for the node `$w`, so the longer head reads the written T.
  const body = "[$y:flag] $z:head [+T] {$v:word} $w:tail", condition = "($y ⟹ $v.all($i ↦ $w ∨ $i.has(R))) ∧ $z.has(R)", expected = "abTc no, abTbc no";
  table([[body, condition, expected], [`${body} | ";" {$w:tail} $z:head {$v:word}`, condition, expected]], WORDS, true);
});

test("a clause that no option admits runs on no option", () => {
  table([['($x:a ≻ $x:b) | ";" $m:a', "$x ⟹ $m.has(R)", "a ok, b ok, ;a ok"]], ['%rule a "a" → {R}', '%rule b "b"']);
});

test("one name has another kind in each alternative", () => {
  // Each row has two alternatives, the condition, and the texts of each alternative.
  /** @type {[string, string, string, string[], string[]][]} */
  const rows = [
    ['"1" {$v:word} "o"', '"2" $v:word', "$v'k = 1", ["1o", "1bo", "1bro"], ["2b", "2r"]],
    ['"1" $v:word', '"2" {$v:word}', "$v ≅ #word", ["1b", "1r"], ["2", "2b", "2bb"]],
    ['"1" $v:(word word)', '"2" $v:word', "$v.has(R)", ["1br", "1bb"], ["2b", "2r"]],
    ['"1" $v:"b"', '"2" $v:word', "$v.has(R)", ["1b"], ["2b", "2r"]],
    ['"1" $z:head [+T] [$v:word]', '"2" $z:head [+T] ($v:word ≻ $w:tail)', "$z.has(R) ∧ ($v ⟹ $v.has(R))", texts(["1"], H, ["", "T"], ["", "b", "r"]), texts(["2"], H, ["", "T"], ["b", "r", "c"])],
  ];
  same(rows.flatMap(([one, other, condition, first, second]) => [[one, `${one} | ${other}`, first], [one, `${other} | ${one}`, first], [other, `${one} | ${other}`, second]]
    .map(([alone, beside, texts]) => ({ alone: /** @type {[string, string]} */ ([alone, condition]), beside: /** @type {[string, string]} */ ([beside, condition]), texts: /** @type {string[]} */ (texts) }))), WORDS, false);
});

/** @type {[string, string[]][]} the alternatives of the pairs, and their texts */
const BODIES = [
  ["$z:head [+T] {$v:word} [$w:tail]", texts(H, M, ["", "c", "e"])],
  ['$z:head [+T] {$v:word} ($w:tail ≻ "o")', texts(H, M, ["c", "o"])],
  ["[$y:flag] $z:head [+T] {$v:word} $w:tail", texts(["", "y"], H, M, ["c", "e"])],
  ["{$w:tail} $z:head [+T] [$v:word]", texts(["", "c", "cc"], H, ["", "T"], ["", "b", "r"])],
  ['($w:tail ≻ "o") $z:head [+T] {$v:word}', texts(["c", "o"], H, M)],
  ['$z:head [+T] ({$v:word} ≻ "o") [$w:tail]', texts(H, ["o", "b", "T", "Tb", "Tr", "bT", "To"], ["", "c"])],
  ["{$y:flag} $z:head [+T] {$v:word}", texts(["", "y", "yy"], H, M)],
  ["$z:head [+T] $v:word {$w:tail}", texts(H, ["", "T"], ["b", "r"], ["", "c", "cc"])],
  ['[$y:flag] $z:head [+T] [{$v:word}] ($w:tail ≻ "o")', texts(["", "y"], H, M, ["c", "o"])],
];
const V = "$v.all($i ↦ $i.has(R))", Z = "$z.has(R)", K = "$z'k = 1";
const CLAUSES = [
  `$v.all($i ↦ $w ∨ $i.has(R)) ∧ ${Z}`, `$v.all($i ↦ ¬$w ∨ $i.has(R)) ∧ ${Z}`, `${Z} ∧ ($w ⟹ ${V})`, `($w ⟹ ${Z}) ∧ ${V}`,
  `${Z} ∧ ($v ⟹ $w)`, `($y ⟹ $w) ∧ ${Z}`, `${Z} ∧ ($v ⟹ $v.all($i ↦ ¬$y))`, `($w ∨ $v) ⟹ ${Z}`,
  `${Z} ∧ ¬$w`, `${V} ∧ ¬$w`, `($C.has(Strict) ∨ $y) ⟹ ${V}`, `$w ⟹ ${V}`,
  `${Z} ∧ $v.all($i ↦ $y ∨ $i.has(R))`, `($v ⟹ ${Z}) ∧ ($w ⟹ $w.has(k))`, `¬$v ∨ ${Z}`, `${Z} ∧ ($y ∨ $w)`,
  `$w ⟹ ${K}`, `($y ⟹ $w) ∧ ${K}`, `${K} ∧ ¬$w`, `${V} ∧ ($w ⟹ ${K})`,
  `(${K} ∧ $w) ⟹ ${V}`, `($w ∨ $y) ⟹ ${K}`, `${K} ∧ ($v ⟹ $w)`, `($w ⟹ ${V}) ∧ ${K}`,
];
const namesOf = (/** @type {string} */ source) => new Set(source.match(/\$[a-z]/g));
/** The pairs of alternatives with each condition. @type {{at: number, other: number, condition: string}[]} */
const PAIRS = CLAUSES.flatMap(condition => BODIES.flatMap(([body], at) => BODIES.flatMap((_, other) =>
  // An alternative that lacks a name of the condition does not load alone. `$i` is the item of a predicate, and `$C` is a constant.
  other === at || [...namesOf(condition)].some(name => name !== "$i" && !namesOf(body).has(name)) ? [] : [{ at, other, condition }])));

// The matrix takes many minutes, so each form takes one pair of 37. This number shares no factor with the number of the pairs.
const STRIDE = 37, CHUNK = 8;
for (const query of [true, false]) test(`each alternative answers as it does alone: ${query ? "a query" : "a rule"}`, () => {
  const written = (/** @type {number} */ at) => `"${at + 1}" ${BODIES[at][0]}`;
  const chosen = PAIRS.filter((_, index) => index % STRIDE === (query ? 0 : STRIDE >> 1)).map(({ at, other, condition }) => ({
    alone: /** @type {[string, string]} */ ([written(at), condition]),
    // In a query, the other alternative stands after this one.
    beside: /** @type {[string, string]} */ ([query ? `${written(at)} | ${written(other)}` : `${written(other)} | ${written(at)}`, condition]),
    texts: BODIES[at][1].map(text => `${at + 1}${text}`),
  }));
  assert.deepEqual([PAIRS.length, chosen.length], [1232, query ? 34 : 33]);
  for (let at = 0; at < chosen.length; at += CHUNK) same(chosen.slice(at, at + CHUNK), WORDS, query);
});
