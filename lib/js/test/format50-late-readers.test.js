// The expressions that run after the choice of a parse: terms, emissions and
// messages (docs/engine.md, "3.6 Clauses" and "10. Results"). The bindings of
// another alternative do not change what such an expression reads. A wrong
// value changes no verdict, so each test compares the published tokens and
// the messages.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loader = loaderForNotation(50);
/** @param {string[]} lines */
const load = lines => loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", "%const $P #noun", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The published values and the messages of a parse, or its error without the place.
 * @param {ReturnType<typeof load>} pipeline
 * @param {string} text
 * @param {string[]} [features]
 */
const published = (pipeline, text, features = []) => {
  const result = pipeline.parse(text, { features }), stage = /** @type {any} */ (result.stages?.at(-1));
  const notes = [...stage?.errors ?? [], ...stage?.warnings ?? []].map(({ message }) => ` [${message}]`).join("");
  return (result.ok ? stage.output.map((/** @type {any} */ token) => token.props.value("value")).join(" ") : `${result.error.kind}: ${result.error.message.replace(/^p\.md:\d+:\d+: /, "")}`) + notes;
};

/**
 * Each row has its rules and the wanted answer to each text.
 * @param {[string, string[], Record<string, string>, string[]?][]} rows
 * @param {string[]} [words]
 */
const table = (rows, words = ['%rule noun "a" → {R}', '%rule verb "b"']) => {
  for (const [label, lines, wanted, features] of rows) {
    const pipeline = load([...lines, ...words]);
    assert.deepEqual(Object.fromEntries(Object.keys(wanted).map(text => [text, published(pipeline, text, features)])), wanted, label);
  }
};

const GOOD = '%emit ε{Seen,value:($x.has(Good) ? "good" | "bad"),image:"s"}', HEAD = ["%rule text $x:part", "%conditions $x.has(Good)", GOOD], FREE = ["%rule text $x:part", GOOD];
const TERM = '$v:noun "!" → {$v ≅ #noun ? Good}';

test("a term compares the capture of its own alternative with a pattern", () => {
  table([
    ["alone", [...HEAD, `%rule part ${TERM}`], { "a!": "good" }],
    ["before a list", [...HEAD, `%rule part ${TERM} | ";" {$v:noun}`], { "a!": "good" }],
    ["after a list", [...HEAD, `%rule part ";" {$v:noun} | ${TERM}`], { "a!": "good" }],
    ["beside an optional capture", [...HEAD, `%rule part ${TERM} | ";" [$v:noun]`], { "a!": "good" }],
    ["beside a list of another name", [...HEAD, `%rule part ${TERM} | ";" {$w:noun}`], { "a!": "good" }],
    ["in a splice", ["%rule text $x:outer", ...HEAD.slice(1), "%rule outer *part", `%rule part ${TERM} | ";" {$v:noun}`], { "a!": "good" }],
    ["beside a list in an extension", [...HEAD, `%rule part ${TERM}`, '%extend-rule part ";" {$v:noun}'], { "a!": "good" }],
    ["with a ranked choice", [...FREE, '%rule part ($v:noun ≻ $v:verb) "!" → {$v ≅ #noun ? Good} | ";" {$v:noun}'], { "a!": "good", "b!": "bad" }],
  ]);
});

test("a term of a template instance reads the captures of its own alternative", () => {
  table([
    ["a comparison", ["%rule text $x:one | $x:two", GOOD, '%rule t(@X) $v:@X "!" → {$v ≅ #noun ? Good} | ";" {$v:@X}', "%rule one t(noun)", '%rule two "2" t(verb)'], { "a!": "good", "2b!": "bad" }],
    ["a key test", [...FREE, '%rule t(@X) $v:@X "!" → {$v.has(R) ? Good} | ";" {$v:@X}', "%rule part t(noun)"], { "a!": "good" }],
  ]);
});

test("a condition that no production of a template instance runs is no fault", () => {
  const body = '"4" ($y:flag ≻ $w:tail) ($v:X ≻ "o") $z:head', clause = "%conditions ($y ∧ $w) ⟹ $z.has(R)";
  const words = ['%rule flag "y"', '%rule tail "c"', '%rule head "a" → {R} | "h"', '%rule word "b"'];
  const plain = load(["%rule text part", `%rule part ${body.replace("X", "word")}`, clause, ...words]);
  const instance = load(["%rule text t(word)", `%rule t(@X) ${body.replace("X", "@X")}`, clause, ...words]);
  for (const text of ["4cba", "4yba", "4yoh", "4coa"]) {
    assert.deepEqual([plain, instance].map(pipeline => pipeline.parse(text).ok), [true, true], text);
  }
  assert.deepEqual([plain, instance].map(pipeline => pipeline.parse("4ba").error?.kind), ["rejected", "rejected"]);
});

const LISTED = '%rule part $v:noun "!" | $m:";" {$v:noun}';
/** @param {string} condition */
const value = condition => `($m ? "many" | (${condition} ? "yes" | "no"))`;
/** @param {string} condition @param {string} [body] */
const emission = (condition, body = LISTED) => ["%rule text part", body, `%emit ε{Seen,value:${value(condition)},image:"s"}`];

test("an emission compares the capture of the selected alternative with a pattern", () => {
  const error = "grammar: a structural comparison needs a bound node on its left";
  table([
    ["≅", emission("$v ≅ #noun"), { "a!": "yes", ";aa": "many" }],
    ["≇", emission("$v ≇ #noun"), { "a!": "no" }],
    ["the rule around the capture", emission("$v ≅ #part"), { "a!": "no" }],
    ["a constant", emission("$v ≅ $P"), { "a!": "yes" }],
    ["the whole constituent", emission("$ ≅ #part"), { "a!": "yes" }],
    // The pattern choice reads the keys of the whole constituent, and not those of `$v`.
    ["a pattern choice", ["%rule text part", "%rule part → {K}", '  | $v:noun "!"', '  | $m:";" {$v:noun}', `%emit ε{Seen,value:${value("$v ≅ ($.has(K) ? #noun | #verb)")},image:"s"}`], { "a!": "yes" }],
    // A list is no operand of a comparison.
    ["no guard", ["%rule text part", '%rule part $v:noun "!" | ";" {$v:noun}', '%emit ε{Seen,value:($v ≅ #noun ? "yes" | "no"),image:"s"}'], { "a!": "yes", ";a": error }],
    ["two comparisons", emission("$v ≅ #noun ∧ $u ≅ #noun", '%rule part $v:noun $u:noun "!" | $m:";" {$u:noun}'), { "aa!": "yes" }],
    ["two nodes", emission("$v ≅ $u", '%rule part $v:noun $u:noun "!" | $m:";" {$u:noun}'), { "aa!": "yes" }],
  ]);
});

test("a message compares the capture of the selected alternative with a pattern", () => {
  const message = (/** @type {string} */ clause) => published(load(["%rule text part", LISTED, `${clause} ${value("$v ≅ #noun")}`, '%rule noun "a"']), "a!", ["part"]);
  assert.deepEqual(["%warning", "%error"].map(message), [" [yes]", "reported: the chosen derivation reports errors [yes]"]);
});

// A noun agrees in number with the word before it. The operand of the
// comparison then reads `$` or another capture, and not only `$n`.
const NUMBER = ['%rule one "s"', '%rule many "p"', "%rule noun singular | plural", '%rule singular "a"', '%rule plural "b"'];
const MANY = "$ ≅ #⁅ many ⋯ ⁆", AGREES = `$n ≅ (${MANY} ? #plural | #singular)`, LIST = '| {$n:noun / ","}', PICK = "%const $PICK $b ↦ ($b ? #plural | #singular)";
/** @param {string} body @param {string} condition @param {string} [sibling] @param {string[]} [constants] */
const agreement = (body, condition, sibling = "", constants = []) => [...constants, "%rule text $x:phrase", '%emit ε{Seen,value:($x.has(Agrees) ? "yes" | "no"),image:""}', `%rule phrase ${body} → {${condition} ? Agrees} ${sibling}`];
/** The answers to some texts, both as lists of words. @param {string} texts @param {string} answers */
const each = (texts, answers) => Object.fromEntries(texts.split(" ").map((text, at) => [text, answers.split(" ")[at]]));
const HEADED = "(one | many) $n:noun", WORDS4 = "sa sb pa pb";

test("the operand of a comparison reads the whole constituent beside a list of the same name", () => {
  const template = (/** @type {string} */ sibling) => ["%rule text $x:phrase(noun)", agreement("", "")[1], `%rule phrase(@N) (one | many) $n:@N → {${AGREES} ? Agrees} ${sibling}`];
  table([
    .../** @type {[string, string][]} */ ([["alone", ""], ["a list", LIST], ["an option", '| "-" [$n:noun]'], ["another name", '| {$other:noun / ","}']])
      .map(([label, sibling]) => /** @type {[string, string[], Record<string, string>]} */ ([label, agreement(HEADED, AGREES, sibling), each(WORDS4, "yes no no yes")])),
    ["a template", template(""), each(WORDS4, "yes no no yes")],
    ["a template beside a list", template('| {$n:@N / ","}'), each(WORDS4, "yes no no yes")],
  ], NUMBER);
});

test("each form of the operand keeps its reads of the whole constituent", () => {
  table(/** @type {[string, string, string[]?][]} */ ([
    [`$n ≇ (${MANY} ? #singular | #plural)`, "yes no no yes"],
    ["$n ≅ ($ ≇ #⁅ many ⋯ ⁆ ? #singular | #plural)", "yes no no yes"],
    [`$n ≅ (${MANY} ? ($ ≅ #⁅ ⋯ plural ⁆ ? #plural | #verb) | #singular)`, "yes no no yes"],
    [`$n ≅ (($ ≅ (${MANY} ? #phrase | #verb)) ? (${MANY} ? #plural | #singular) | #verb)`, "no no no yes"],
    // The guard and the first arm have the same pattern.
    [`$n ≅ (${MANY} ? #⁅ many ⋯ ⁆ | #singular)`, "yes no no no"],
    [`$n ≅ (${MANY} ∧ $ ≅ #phrase ? #plural | #singular)`, "yes no no yes"],
    [`$n ≅ ((${MANY} ? #plural | #singular) ∪ #verb)`, "yes no no yes"],
    // An argument of a function runs outside the guard of the choice.
    [`$n ≅ $PICK(${MANY})`, "yes no no yes", [PICK]],
    ["$n ≅ $AGREE($)", "yes no no yes", ["%const $AGREE $h ↦ ($h ≅ #⁅ many ⋯ ⁆ ? #plural | #singular)"]],
    [`$n ≅ $SAME((${MANY} ? #plural | #singular))`, "yes no no yes", ["%const $SAME $p ↦ $p"]],
    ["$n ≅ ($.parse(many …) ? #plural | #singular)", "yes no no yes"],
  ]).map(([condition, answers, constants]) => [condition, agreement(HEADED, condition, LIST, constants), each(WORDS4, answers)]), NUMBER);
});

test("a choice between a node and a pattern compares the selected capture", () => {
  for (const sibling of ["", '| "-" {$n:noun / ","} $k:noun']) {
    table([[sibling, agreement(`${HEADED} $k:noun`, `$n ≅ (${MANY} ? $k | #singular)`, sibling), each("saa sba paa pab pbb", "yes no yes no yes")]], NUMBER);
  }
});

/** A rule with a condition in its emission or in a message. @param {string} rule @param {string} clause @param {string} condition */
const hosted = (rule, clause, condition) => ["%rule text phrase", `%rule phrase ${rule}`, clause.replace("V", condition)];
const EMISSION = '%emit ε{Seen,value:(V),image:""}', REPORTED = "reported: the chosen derivation reports errors";

test("an emission and a message read the whole constituent in the operand", () => {
  const rule = `${HEADED} | $m:";" {$n:noun}`;
  table([
    ["an emission", hosted(rule, EMISSION, value(AGREES)), each(WORDS4, "yes no no yes")],
    ["an emission with ≇", hosted(rule, EMISSION, value(AGREES.replace("$n ≅", "$n ≇"))), each(WORDS4, "no yes yes no")],
    ["a warning", hosted(rule, "%warning (V)", value(AGREES)), { sa: " [yes]", sb: " [no]", pa: " [no]", pb: " [yes]" }, ["phrase"]],
    ["an error", hosted(rule, "%error (V)", value(AGREES)), { pa: `${REPORTED} [no]`, pb: `${REPORTED} [yes]` }],
  ], NUMBER);
});

test("the operand of a comparison tests a list, a node and a missing capture", () => {
  const condition = "$n ≅ ($d ? #plural | #singular)", shared = `${condition} ? "yes" | "no"`;
  // Each sibling lacks `$d`, or binds it in another way.
  const lacks = '| "-" $n:noun', wanted = each("pa pb -a -b", "no yes yes no");
  table([
    ...["$d:many", "{$d:many}", "[$d:many]"].flatMap(first => /** @type {[string, string[], Record<string, string>, string[]?][]} */ ([
      [`an emission with ${first}`, hosted(`${first} $n:noun ${lacks}`, EMISSION, shared), wanted],
      [`a term with ${first}`, ["%rule text $x:phrase", `%emit ε{Seen,value:$x'r,image:""}`, `%rule phrase → {r:(${shared})}`, `  | ${first} $n:noun`, `  ${lacks}`], wanted],
      [`a warning with ${first}`, hosted(`${first} $n:noun ${lacks}`, "%warning (V)", shared), Object.fromEntries(Object.entries(wanted).map(([text, answer]) => [text, ` [${answer}]`])), ["phrase"]],
      [`an error with ${first}`, hosted(`${first} $n:noun ${lacks}`, "%error (V)", shared), Object.fromEntries(Object.entries(wanted).map(([text, answer]) => [text, `${REPORTED} [${answer}]`]))],
    ])),
    ["a list of one or more", agreement("{$d:many} $n:noun", condition), each("pa pb ppb", "no yes yes")],
    ["a list that can be empty", agreement("[{$d:many}] $n:noun", condition, lacks), each("a b pa ppb", "yes no no yes")],
    ["an option", agreement("[$d:many] $n:noun", condition), each("a b pa pb", "yes no no yes")],
    ["a node beside a list", agreement("$d:many $n:noun", condition, '| "-" {$d:many} $n:noun'), each("pa pb", "no yes")],
    ["a list beside a node", agreement("{$d:many} $n:noun", condition, '| "-" $d:many $n:noun'), each("pa pb ppb", "no yes yes")],
  ], NUMBER);
});

// The first alternative stands alone, and beside each other alternative. They
// share one pipeline for each expression in each place, and one character
// before the text selects the rule.
const FIRST = "$v:noun $u:noun bang", TEXTS = ["aa!", "ae!", "ea!", "ee!"];
/** @type {[string, string[]][]} */
const SIBLINGS = [['";" {$v:noun}', [";", ";a", ";ae"]], ['";" [$v:noun]', [";", ";a"]], ['";" $v:verb', [";b"]], ['";" ($v:noun ≻ "o")', [";a", ";o"]], ['";" $v:(noun verb)', [";ab"]], ['";" {$u:noun}', [";a"]], ['";" {$v:noun} $u:noun', [";aa", ";ea", ";ae"]]];
const AGREEMENT = "$v ≅ ($ ≅ #⁅ noun ⋯ ⁆ ? #noun | #verb)", LIST_TEST = "$v ⟹ $u ≅ #noun";
// The operand reads `$u`. Beside a sibling that lacks `$u` or `$v`, or that binds `$u` to a list, the rule does not load.
const NODE_ARM = "$v ≅ ($ ≅ #⁅ noun ⋯ ⁆ ? $u | #verb)";
// PART stands for the rule of the alternatives.
const TESTS = ["$v ≅ #noun", "$v ≇ #noun", "$v ≅ #PART", "$ ≅ #PART", "$ ≅ #noun", "$v.has(K)", "$v'k = 1", "$v.parse(noun)", "$u.followed-by(bang)", "$v.followed-by(noun)", "$v", "$v ≅ $u", "$v ≅ $P",
  "$v ≅ ($.has(K) ? #verb | #noun)", "$v ≅ #noun ∧ $u ≅ #noun", "$v.ends-input", "$v.parse(noun) ∧ $v ≅ #noun",
  AGREEMENT, "$v ≅ $PICK($ ≅ #⁅ noun ⋯ ⁆)", NODE_ARM, LIST_TEST];
const EXPRESSIONS = [...TESTS.map(each => `(${each} ? "y" | "n")`), "$v'value"];
const FROM_TERM = `%emit ε{Seen,value:$x'r,image:"s"}`;
/** The rule of the alternatives with the expression in each place, and the clause of the rule around it. @type {Record<string, (name: string, alternatives: string[], expression: string) => {rule: string[], around: string[]}>} */
const PLACES = {
  emission: (name, alternatives, expression) => ({ rule: [`%rule ${name} ${alternatives.join(" | ")}`, `%emit ε{Seen,value:${expression},image:"s"}`], around: [] }),
  term: (name, alternatives, expression) => ({ rule: [`%rule ${name} ${alternatives.map(each => each === FIRST ? `${each} → {r:${expression}}` : each).join(" | ")}`], around: [FROM_TERM] }),
  "statement term": (name, alternatives, expression) => ({ rule: [`%rule ${name} → {r:${expression}}`, ...alternatives.map(each => `  | ${each}`)], around: [FROM_TERM] }),
  warning: (name, alternatives, expression) => ({ rule: [`%rule ${name} ${alternatives.join(" | ")}`, `%warning ${expression}`], around: [] }),
  // The verdict is the answer. The constant gives the statement a term that the loader resolves.
  condition: (name, alternatives, test) => ({ rule: [`%rule ${name} → {p:$KEPT}`, ...alternatives.map(each => `  | ${each}`), `%conditions ${test}`], around: ['%emit ε{Seen,value:"ok",image:"s"}'] }),
};
/** Each unit has a place, and an expression or a test for this place. */
const UNITS = Object.keys(PLACES).flatMap(place => (place === "condition" ? TESTS : EXPRESSIONS).map(expression => ({ place, expression })));
const names = (/** @type {string} */ source) => new Set(source.match(/\$[uv](?![a-z])/g));

/**
 * Compares each rule of two alternatives with each of its alternatives alone.
 * @param {string} place
 * @param {string} expression
 * @returns {number} the number of the answers
 */
const compare = (place, expression) => {
  /** @type {string[][]} */
  const rules = [[FIRST]];
  /** @type {{at: number, alone: number, texts: string[]}[]} */
  const pairs = [];
  for (const [sibling, texts] of SIBLINGS) {
    if (expression.includes(NODE_ARM) && (names(sibling).size < 2 || sibling.includes("{$u"))) continue;
    // A sibling without a name of the expression does not load alone. A term of the first alternative says nothing about a sibling.
    const loads = place !== "term" && [...names(expression)].every(name => names(sibling).has(name)), alone = rules.length;
    if (loads) rules.push([sibling]);
    for (const alternatives of [[FIRST, sibling], [sibling, FIRST]]) {
      pairs.push({ at: rules.length, alone: 0, texts: TEXTS });
      if (loads) pairs.push({ at: rules.length, alone, texts });
      rules.push(alternatives);
    }
  }
  const mark = (/** @type {number} */ at) => String.fromCodePoint(0x4e00 + at);
  const pipeline = load(['%const $KEPT "kept"', "%const $PICK $b ↦ ($b ? #noun | #verb)", `%rule text ${rules.map((_, at) => `"${mark(at)}" q${at}`).join(" | ")}`, ...rules.flatMap((alternatives, at) => {
    const { rule, around } = PLACES[place](`p${at}`, alternatives, expression.replaceAll("PART", `p${at}`));
    return [`%rule q${at} $x:p${at}`, ...around, ...rule];
  }), '%rule noun "a" → {K, k:1} | "e"', '%rule verb "b"', '%rule bang "!"']);
  const answer = (/** @type {number} */ at, /** @type {string} */ text) => published(pipeline, mark(at) + text, [`p${at}`]).replaceAll(mark(at), "").replaceAll(`p${at}`, "PART").replace(/^rejected: .*/, "rejected");
  let answers = 0;
  for (const { at, alone, texts } of pairs) for (const text of texts) {
    assert.equal(answer(at, text), answer(alone, text), `${expression} in ${place} of ${rules[at].join(" | ")} on ${text}`);
    answers++;
  }
  return answers;
};

// The whole list takes some minutes. So the test takes each unit at a multiple of STRIDE, and the units of ALWAYS.
const STRIDE = 17, ALWAYS = [["warning", AGREEMENT], ["emission", NODE_ARM], ["condition", LIST_TEST]];
test("an expression reads its own alternative after the choice and in a condition", () => {
  const chosen = UNITS.filter(({ place, expression }, index) => index % STRIDE === 0 || ALWAYS.some(([where, part]) => place === where && expression.includes(part)));
  const answers = chosen.reduce((sum, { place, expression }) => sum + compare(place, expression), 0);
  assert.deepEqual([UNITS.length, chosen.length, answers], [109, 10, 608]);
});
