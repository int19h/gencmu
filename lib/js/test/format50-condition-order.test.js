// The order of the operations of a condition (docs/engine.md, "Prediction,
// ready conditions and queries" and "Operators and truth"). An operand runs
// after each operand before it, and a decided answer keeps the errors of the
// operations that it still needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { hooks } from "../src/testing.js";

const loader = loaderForNotation(50);
/** @param {string[]} lines */
const load = lines => loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The values that a pipeline publishes for each text, or the kind of its
 * failure. A grammar error gives its place and its message.
 * @param {string[]} lines
 * @param {string} texts
 */
const answers = (lines, texts) => {
  const pipeline = load(lines);
  return Object.fromEntries(texts.split(" ").map(text => {
    const result = pipeline.parse(text);
    if (result.ok) return [text, result.stages.at(-1).output.map((/** @type {any} */ token) => token.props.value("value")).join(" ")];
    assert.deepEqual(result.stages.flatMap((/** @type {any} */ stage) => stage.output ?? []), [], text);
    return [text, result.error.kind === "grammar" ? result.error.message.replace("p.md:", "") : result.error.kind];
  }));
};

// The query of a forest predicate gives the roots, so it runs before the
// predicate, once, also where the predicate reads no root.
const types = "= requires comparable operands of one type";
/** @type {[string, string, any, any][]} the condition, and its answers in the emission and in recognition */
const forests = [
  ["a false part first", "FOREST.any($m ↦ $Options.has(Strict) ∧ $m.has(Hit))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["a filter", "FOREST.error-free.any($m ↦ $Options.has(Strict) ∧ $m.has(Hit))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["the root first", "FOREST.any($m ↦ $m.has(Hit) ∧ $Options.has(Strict))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["a false guard outside", "$Options.has(Strict) ∧ FOREST.any($m ↦ $m.has(Hit))", ["no", "no", "no"], ["rejected", "rejected", "rejected"]],
  ["a true part first", "FOREST.any($m ↦ $Options.has(Plain) ∧ $m.has(Hit))", ["error", "yes", "no"], ["error", "yes", "rejected"]],
  ["a predicate with no root read", "FOREST.any($m ↦ $Options.has(Strict))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["two alternatives of the predicate", "FOREST.any($m ↦ $Options.has(Strict) ∨ $m.has(Miss))", ["error", "no", "no"], ["error", "rejected", "rejected"]],
  ["a negation", "¬FOREST.any($m ↦ $Options.has(Strict))", ["error", "yes", "yes"], ["error", "yes", "yes"]],
  ["a predicate that fails", "FOREST.any($m ↦ $Options'k = \"a\")", ["error", "error", "no"], ["error", "error", "rejected"]],
];
for (const [what, condition, late, early] of forests) {
  test(`the query of a forest runs before its predicate: ${what}`, () => {
    const guard = condition.replace("FOREST", "$x.following-tokens.parse(scan …)");
    const rules = ['%rule anchor "x"', '%rule word "a" → {kind:"ok"} | "b" → {Other}', "%rule scan $w:word → {Hit}", "%conditions $w'kind = \"ok\""];
    const kinds = (/** @type {string[]} */ lines) => Object.values(answers(["%const $Options {Plain}", "%rule text $x:anchor [word]", ...lines, ...rules], "xb xa x"))
      .map(answer => String(answer).endsWith(types) ? "error" : answer);
    assert.deepEqual(kinds([`%emit ε{Seen, value:(${guard} ? "yes" | "no"), image:"s"}`]), late, "in the emission");
    assert.deepEqual(kinds([`%conditions ${guard}`, '%emit ε{Seen, value:"yes", image:"s"}']), early, "in recognition");
  });
}

/**
 * The steps that reach a condition of a rule, in their order and each once:
 * the rule and its dot, the end of the item, and the answer. An error gives
 * no answer.
 * @param {string[]} lines
 * @param {string} texts
 */
const steps = (lines, texts) => {
  const pipeline = load(lines);
  return Object.fromEntries(texts.split(" ").map(text => {
    /** @type {string[]} */
    const seen = [];
    hooks.conditionStep = ({ production, dot, end, held }) => {
      if (held !== undefined) seen.pop();
      seen.push(`${production.owner ?? production.lhs}.${dot} at ${end} ${held ?? "error"}`);
    };
    try {
      pipeline.parse(text);
    } finally {
      hooks.conditionStep = null;
    }
    return [text, [...new Set(seen)].join(", ")];
  }));
};

// Each control has a body with two captures. The steps of a ranked option
// are those of the plain alternative.
const seen = ['%rule text part | "a" "b"', '%emit ε{Seen, value:image:"s"}'];
/** @type {[string, string, string[], Record<string, [string, string]>][]} the body, the condition, more rules, and the answer and the steps for each text */
const controls = [
  // One condition waits for all its reads, so the rule that fails starts first.
  ['$x:"a" $y:bad', "$x.ends-input ∧ $y.ends-input", ['%rule bad "b"', '%conditions 1 = "s"'], { ab: ["error", "bad.0 at 1 error"], ac: ["error", "bad.0 at 1 error"] }],
  ['$x:"a" $y:bad', "$y.ends-input ∧ $x.ends-input", ['%rule bad "b"', '%conditions 1 = "s"'], { ab: ["error", "bad.0 at 1 error"], ac: ["error", "bad.0 at 1 error"] }],
  // Two conditions have a step each, and the first one drops the item.
  ['$x:"a" $y:bad', "$x.ends-input, $y.ends-input", ['%rule bad "b"', '%conditions 1 = "s"'], { ab: ["s", "part.1 at 1 false"], ac: ["rejected", "part.1 at 1 false"] }],
  // The comparison fails on a head with no key, but only where the clause is ready.
  ['$x:head $y:"c"', "$x'k = 1 ∧ $y.ends-input", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:"c"', "$y.ends-input ∧ $x'k = 1", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:"c"', "$x'k = 1, $y.ends-input", [], { ab: ["error", "part.1 at 1 error"], ac: ["error", "part.1 at 1 error"], nc: ["s", "part.1 at 1 true, part.2 at 2 true"] }],
  // An advance at zero width binds the capture.
  ['$x:head $y:none "c"', "$x'k = 1 ∧ $y.starts-input", ["%rule none ε"], { ab: ["error", "part.2 at 1 error"], nc: ["rejected", "part.2 at 1 false"] }],
  // A binding test waits for the binding, also where it leaves no part.
  ['$x:head $y:"c"', "$x'k = 1 ∧ $y", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:"c"', "$y ⟹ $x'k = 1", [], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nc: ["s", "part.2 at 2 true"] }],
  ['$x:head $y:none "c"', "$y ⟹ $x'k = 1", ["%rule none ε"], { ab: ["error", "part.2 at 1 error"], nc: ["s", "part.2 at 1 true"] }],
  ['$x:head $y:("c" "d")', "$x'k = 1 ∧ $y", [], { ab: ["s", ""], ac: ["rejected", ""], acd: ["error", "part.3 at 3 error"], ncd: ["s", "part.3 at 3 true"] }],
  ['$x:head $y:("c" "d")', "$y.present ⟹ $x'k = 1", [], { ab: ["s", ""], acd: ["error", "part.3 at 3 error"], ncd: ["s", "part.3 at 3 true"] }],
  // The route that omits the capture settles its absence.
  ['$x:head [$y:"c"] "d"', "$x'k = 1 ∧ $y", [], { ad: ["error", "part.1 at 1 error"], ncd: ["s", "part.1 at 1 false, part.2 at 2 true"] }],
  ['$x:head [$y:"c"] "d"', "$y ⟹ $x'k = 1", [], { ad: ["s", ""], acd: ["error", "part.2 at 2 error"], ncd: ["s", "part.2 at 2 true"] }],
  // The test of the symbol comes before a condition of the same advance.
  ['$x:head $y:tail<K>', "$x'k = 1 ∧ $y.ends-input", ['%rule tail "b" | "c" → {K}'], { ab: ["s", ""], ac: ["error", "part.2 at 2 error"], nb: ["rejected", ""] }],
];
for (const [body, condition, more, expected] of controls) {
  test(`a condition runs at the step of its last read: ${body} with ${condition}`, () => {
    for (const shown of [body, `(${body} ≻ "q")`]) {
      const lines = [...seen, `%rule part ${shown}`, `%conditions ${condition}`, ...more, '%rule head "a" | "n" → {k:1}'];
      const texts = Object.keys(expected).join(" ");
      const given = answers(lines, texts), reached = steps(lines, texts);
      assert.deepEqual(Object.fromEntries(Object.keys(expected).map(text => [text, [given[text].endsWith(types) ? "error" : given[text], reached[text]]])), expected, shown);
    }
  });
}

test("a private read with a binding test after the choice refuses where it can fail", () => {
  const refusal = /cannot yet decide whether this condition reads beyond what the options of its ranked choice share$/;
  for (const condition of ["$a'k = 1 ∧ $z", "$z ∧ $a'k = 1"]) {
    const lines = [...seen, '%rule part ($a:head ≻ $b:"b") $z:"d"', `%conditions ${condition}`, '%rule head "a" | "n" → {k:1}'];
    const given = answers(lines, "ab nd ad");
    // No route of ab binds $z, so the error of the comparison is not reached.
    assert.equal(given.ab, "s", condition);
    assert.match(given.nd, refusal, condition);
    assert.match(given.ad, refusal, condition);
  }
  const lines = [...seen, '%rule part ($a:head ≻ $b:"b") $z:"d"', "%conditions $z ∧ $a.starts-input", '%rule head "a" | "n"'];
  assert.deepEqual(answers(lines, "ab nd bd"), { ab: "s", nd: "s", bd: "s" });
});

/**
 * Answers in one word, where the comparisons of these rows give one error.
 * @param {string} body
 * @param {string} condition
 * @param {string} texts
 */
function visited(body, condition, texts) {
  const lines = [...seen, `%rule part ${body}`, `%conditions ${condition}`,
    '%rule head "a" | "n" → {k:1}', '%rule word "b" → {k:"s"} | "r" → {R, k:2} | "u" → {R}'];
  const given = answers(lines, texts);
  return texts.split(" ").map(text => `${text} ${given[text].endsWith(types) ? "error" : given[text].includes("cannot yet") ? "refused" : given[text]}`).join(", ");
}

const items = "$v.all($i ↦ $i.has(R))", values = "$v.all($i ↦ $i'k = 2)", key = "$z'k = 1";

test("the parts of a clause around a predicate over a list run in their order", () => {
  // The head "a" has no key, so its comparison fails where it is reached.
  // The word "b" has no R, and the predicate rejects it.
  for (const body of ["$z:head {$v:word}", '($z:head {$v:word} ≻ "q")']) {
    assert.equal(visited(body, `${items} ∧ ${key}`, "ab ar arb nr nb nrb"), "ab s, ar error, arb error, nr s, nb rejected, nrb rejected", body);
    assert.equal(visited(body, `${key} ∧ ${items}`, "ab ar nr nb nrb"), "ab error, ar error, nr s, nb rejected, nrb rejected", body);
    assert.equal(visited(body, `${key} ⟹ ${items}`, "ab ar nr nb"), "ab error, ar error, nr s, nb rejected", body);
    // An item that fails comes before a later item and a later part.
    assert.equal(visited(body, `${values} ∧ ${key}`, "ab arb nr nrb nu"), "ab error, arb error, nr s, nrb error, nu error", body);
    assert.equal(visited(body, `${items} ∧ ${key} ∧ $z.ends-input`, "ab ar nr"), "ab s, ar error, nr rejected", body);
  }
});

test("a list with no item does not cancel the parts around its predicate", () => {
  const body = "$z:head [{$v:word}] \"c\"";
  for (const condition of [`${items} ∧ ${key}`, `${key} ∧ ${items}`, `${key} ⟹ ${items}`]) {
    assert.equal(visited(body, condition, "ac nc nrc nbc"), "ac error, nc s, nrc s, nbc rejected", condition);
  }
  // A guard that is false needs no visit, and one that cannot fail owes nothing.
  assert.equal(visited(body, `$z.has(k) ⟹ ${items}`, "ac abc nc nbc nrc"), "ac s, abc s, nc s, nbc rejected, nrc s");
});

test("a part after a predicate waits for the end of the list", () => {
  // The first step is the visit, and the second one is the end of the braces.
  const lines = [...seen, "%rule part $z:head {$v:word}", `%conditions ${items} ∧ ${key}`,
    '%rule head "a" | "n" → {k:1}', '%rule word "b" | "r" → {R}'];
  assert.equal(steps(lines, "ab").ab, "part.1 at 2 false");
  assert.match(steps(lines, "ar").ar, /^part\.1 at 2 true, part\.2 at 2 error/);
  // An option inside the braces can bind the list, and it does not end it.
  for (const condition of [`${items} ∧ ${key}`, `${key} ∧ ${items}`]) {
    for (const body of ['$z:head {($v:word ≻ "q")}', '($z:head {($v:word ≻ "q")} ≻ "p")']) {
      assert.equal(visited(body, condition, "a nr nrq nbq aq"), "a rejected, nr s, nrq s, nbq rejected, aq error", body);
    }
  }
});

test("a constant in a clause leaves its list to the same owner", () => {
  for (const inner of ['$v:word', '($v:word ≻ "q")']) {
    for (const body of [`$z:head [{${inner}}] "c"`, `($z:head [{${inner}}] "c" ≻ "p")`]) {
      // The false constant rejects a route with no visit too.
      assert.equal(visited(body, "1 = 2 ∧ $v", "ac arc"), "ac rejected, arc rejected", body);
      // A predicate that no item satisfies still accepts the empty list.
      assert.equal(visited(body, "$v.all($i ↦ 1 = 2 ∧ $i.has(R))", "ac arc"), "ac s, arc rejected", body);
    }
    // No part needs the list after the constant, so nothing waits for it.
    for (const condition of [`${key} ∧ (1 = 1 ∨ $v)`, `${key} ∧ (1 = 2 ⟹ ${items})`, `${key} ∧ 1 = 2 ∧ $v`]) {
      assert.equal(visited(`$z:head {${inner}} "c"`, condition, "ac arc"), "ac error, arc error", condition);
    }
  }
});

test("a choice in braces leaves a condition to the owner of the later binding", () => {
  for (const inner of ['$v:word', '($v:word ≻ "q")']) {
    const body = `$z:head [{${inner}}] [$w:"c"] "d"`;
    assert.equal(visited(body, `$w ∧ ${key}`, "ad ard acd arcd nrcd"), "ad rejected, ard rejected, acd error, arcd error, nrcd s", body);
  }
});

test("two predicates over one list share their visits only where neither can fail", () => {
  const body = "$z:head [{$v:word}] \"c\"";
  assert.equal(visited(body, `${items} ∧ $v.all($i ↦ ¬$i.starts-input)`, "nc nrc nbc nrbc"), "nc s, nrc s, nbc rejected, nrbc rejected");
  assert.equal(visited(body, `${values} ∧ ${items}`, "nc nrc nbc"), "nc s, nrc refused, nbc error");
  assert.equal(visited(body, `${items} ∧ ${values}`, "nc nrc nbc"), "nc s, nrc refused, nbc rejected");
  // The braces of one list end before the braces of the other one start.
  const two = '$z:head {$v:word} "c" {$w:word}';
  assert.equal(visited(two, `${values} ∧ $w.all($i ↦ $i.has(R))`, "nrcr nrcb nucr"), "nrcr s, nrcb rejected, nucr error");
  assert.equal(visited(two, `$w.all($i ↦ $i.has(R)) ∧ ${values}`, "nrcr nrcb"), "nrcr refused, nrcb rejected");
});

test("a part that binds after the braces stays in its place", () => {
  const body = '$z:head [{$v:word}] [$w:"c"] "d"';
  assert.equal(visited(body, `$w ∧ ${items}`, "nd ncd nrcd nbcd nrd"), "nd rejected, ncd s, nrcd s, nbcd rejected, nrd rejected");
  assert.equal(visited(body, `$w ∧ ${values}`, "nd ncd nrcd nrd nbd"), "nd rejected, ncd s, nrcd refused, nrd rejected, nbd rejected");
  assert.equal(visited(body, `${values} ∧ $w`, "nd ncd nrcd nrd nbd"), "nd rejected, ncd s, nrcd s, nrd rejected, nbd error");
});

test("a predicate over a list prunes at each visit", () => {
  // The rule bad fails at its last "z". Only a proof whose predicate holds
  // reaches it.
  for (const body of ['{$v:"a" | "b"} bad', '({$v:"a" | "b"} bad ≻ "q")']) {
    const lines = ['%rule text part | "a" "a" "z"', '%emit ε{Seen, value:image:"s"}', `%rule part ${body}`, "%conditions $v.all($i ↦ $i.starts-input)", '%rule bad $x:end', "%conditions $x'k = 1", '%rule end "z"'];
    const given = answers(lines, "aaz baz az bz");
    assert.deepEqual([given.aaz, given.baz, given.az.endsWith(types), given.bz.endsWith(types)], ["s", "rejected", true, true], body);
  }
});

test("a query runs before a later part that the route decides", () => {
  // The rule bad fails on the text after "a". The route of ab binds no $y.
  const query = "$x.following-tokens.parse(bad)";
  for (const body of ['$x:"a" [$y:"c"] "b"', '($x:"a" [$y:"c"] "b" ≻ "q")']) {
    for (const [condition, ab, acb] of [
      [`${query} ∧ $y`, "error", "rejected"], [`¬${query} ∧ $y`, "error", "s"], [`${query} ∧ $y.any($i ↦ $i.ends-input)`, "error", "rejected"],
      [`${query} ⟹ $y`, "error", "s"], [`${query} ∨ $y`, "error", "s"], [`${query} ∧ 1 = 2`, "error", "rejected"],
      // A decided part before the query skips it. Two readings of ab hold in the last row.
      [`$y ∧ ${query}`, "s", "rejected"], [`$y ⟹ ${query}`, "ambiguous", "rejected"],
    ]) {
      const given = answers([...seen, `%rule part ${body}`, `%conditions ${condition}`, '%rule bad $q:end', "%conditions $q'k = 1", '%rule end "b"'], "ab acb");
      assert.deepEqual([given.ab.endsWith(types) ? "error" : given.ab, given.acb], [ab, acb], `${body} with ${condition}`);
    }
  }
});

// A quote with delimiters. The delimiters "<" and ">" and the word "n" have
// no key, so a comparison of their key is an error.
const quote = ['%rule opener "(" → {kind:"round"} | "[" → {kind:"square"} | "<"',
  '%rule closer ")" → {kind:"round"} | "]" → {kind:"square"} | ">"',
  '%rule word "a" → {k:"a"} | "b" → {k:"b"} | "r" → {k:"round"} | "n"'];

/**
 * Checks rows of rules, each on the texts of its row. One pipeline holds all
 * the rows, so "#" in a rule stands for the number of its row, and a
 * character of its own selects it. An error has the comparison or the read
 * that raises it.
 * @param {[string[], string][]} rows the rules of a row, with q# as the first one, and each text with its answer
 * @param {string[]} [rules] the rules that all the rows share
 */
function table(rows, rules = quote) {
  const mark = (/** @type {number} */ at) => String.fromCodePoint(0x4e00 + at);
  const pipeline = load([`%rule text ${rows.map((_, at) => `"${mark(at)}" q${at}`).join(" | ")}`, '%emit ε{Seen, value:"ok", image:"s"}',
    ...rows.flatMap(([lines], at) => lines.map(line => line.replaceAll("#", String(at)))), ...rules]);
  rows.forEach(([lines, expected], at) => {
    const given = expected.split(", ").map(row => row.split(" ")[0]).map(text => {
      const result = pipeline.parse(mark(at) + text);
      const message = result.ok ? "ok" : result.error.kind === "grammar" ? result.error.message : result.error.kind;
      return `${text} ${/ (?:([=≠]) requires comparable operands of one type|a (property) read needs a node or bag)$/.exec(message)?.slice(1).join("") ?? message}`;
    });
    assert.equal(given.join(", "), expected, lines.join(" "));
  });
}

const differ = "$w.all('k ≠ $o'kind)", close = "$o'kind = $c'kind";

test("each alternative and each option decides on a clause around its own list", () => {
  /** @type {[string, string, string][]} */
  const rows = [
    // The second alternative has no $c, so the first clause is not its own.
    ['$o:opener {$w:word} $c:closer | $o:opener "x" {$w:word}', `${differ} ∧ ${close}`, "(a) ok, (r) rejected, (n) ≠, (a> =, (xr ok, (xn ok"],
    ['$o:opener {$w:word} $c:closer | $o:opener "x" {$w:word}', `${differ} ∧ ($c ⟹ ${close})`, "(a) ok, (r) rejected, (a> =, (xa ok, (xr rejected, (xn ≠, (xrn rejected"],
    ['$o:opener ({$w:word} $c:closer ≻ "q")', `${differ} ∧ ${close}`, "(ab) ok, (rn) rejected, (n) ≠, (a> =, (q ok, <q ok"],
    ['$o:opener ({$w:word} $c:closer ≻ {$w:word} "!")', `${differ} ∧ ($c ⟹ ${close})`, "(ab) ok, (ar) rejected, (a> =, (ab! ok, (rn! rejected, <a! ≠"],
  ];
  table(rows.map(([body, condition, expected]) => [[`%rule q# ${body}`, `%conditions ${condition}`], expected]));
});

test("a constant inside a predicate keeps the visits and the end of the list", () => {
  const flag = "$T#.has(S)", item = "$i'k = \"a\"";
  /** @type {[string, string, string][]} the condition, and its answers where the constant holds and where it does not */
  const rows = [
    [`$w.all($i ↦ ${flag} ∧ ${item})`, "() ok, (a) ok, (b) rejected, (n) =", "() ok, (a) rejected, (n) rejected"],
    [`$w.all($i ↦ ${item} ∧ ${flag})`, "() ok, (a) ok, (b) rejected, (n) =", "() ok, (a) rejected, (n) ="],
    [`$w.all($i ↦ ${flag} ∨ ${item})`, "() ok, (b) ok, (n) ok", "() ok, (a) ok, (b) rejected, (n) ="],
    [`$w.all($i ↦ ${flag}) ∧ ${close}`, "() ok, (a) ok, (a> =", "() ok, (> =, (a) rejected, (a> rejected"],
    [`${flag} ∧ $w.all($i ↦ ${item}) ∧ ${close}`, "() ok, (b> rejected, (n> =, (a> =", "() rejected, (n> rejected, (> rejected"],
    [`$o'kind = "round" ∧ (${flag} ∨ $w)`, "() ok, [a] rejected, <> =", "() rejected, (a) ok, <a> ="],
  ];
  table(rows.flatMap(([condition, holds, fails]) => [["S", holds], ["R", fails]].map(([key, expected]) => /** @type {[string[], string]} */ (
    [[`%const $T# {${key}}`, "%rule q# $o:opener [{$w:word}] $c:closer", `%conditions ${condition}`], expected]))));
});

test("a query and a tree comparison on each item keep their place", () => {
  const rules = ['%rule word "a" → {k:"a"} | "b" → {k:"b"} | "n"', '%rule stop "." → {k:"a"} | "!"', '%rule bad $x:word', "%conditions $x'k = \"b\""];
  const body = "%rule q# $o:stop {$w:word} $c:stop";
  table([[[body, "%conditions $o.has(k) ∧ $w.all(¬.following-tokens.parse(word=\"b\" …) ∧ 'k ≠ $o'k) ∧ $c'k = $o'k"],
    ".b. ok, .bb. rejected, .a. rejected, .bn. ≠, .nb. rejected, .b! =, !b. rejected"],
  // The rule of the query fails on the text after an item, and the first item comes first.
  [[body, "%conditions $w.all(¬.following-tokens.parse(bad …)) ∧ $c'k = $o'k"],
    ".b. ok, .bb. rejected, .ba. ok, .bn. =, .b! =, .ab! rejected"],
  [['%rule q# $v:word {"," $w:word}', "%conditions $w.all(' ≅ $v) ∧ $v'k = \"a\""],
    "a,a ok, a,b rejected, n,n =, n,a rejected, b,b rejected"]], rules);
});

test("a compound capture, inner braces and a choice around a list keep its end", () => {
  /** @type {[string, string][]} */
  const rows = [
    ['$o:opener [$body:({$w:word | "-"} ".")] $c:closer', "(a-b.) ok, (-r.) rejected, (n.) ≠, (a.> =, () ok, (> =, (-.> ="],
    ['$o:opener {"<" [{$w:word}] ">"} $c:closer', "(<a><b>) ok, (<a><r>) rejected, (<a><n>) ≠, (<>) ok, (<><>> =, (<r><n>> rejected"],
    ['$o:opener ({$w:word} | "x" {$w:word} "y") $c:closer', "(a) ok, (xry) rejected, (xny) ≠, (xay> =, (r) rejected"],
  ];
  table(rows.map(([body, expected]) => [[`%rule q# ${body}`, `%conditions ${differ} ∧ ${close}`], expected]));
});

test("two proofs of one span keep the keys of their own lists", () => {
  // An "a" is an item $v or an item $w. So "a" has two proofs with different
  // keys, and three of the four proofs of "aa" bind $v.
  const one = "a ok, b rejected, ab ok, ba ok, aa ambiguous", other = "a ok, b ok, ab ok, ba ok, aa ok";
  /** @type {[string[], string, string][]} the start rule, the term of the rule, and the answers */
  const rows = [
    [["$q:p#", "$q.has(V)"], "{$v? V}", one], [["$q:p#", "¬$q.has(V)"], "{$v? V}", other],
    [["$q:*p#", "$q.has(V)"], "{$v? V}", one], [["$q:*p#", "¬$q.has(V)"], "{$v? V}", other],
    // A stored value and a failure are parts of the keys.
    [["$q:p#", "$q.has(V) ∧ $q'value = $q.source-text"], '{$v? V, value:($v ? $.source-text | "z")}', one],
    [["$q:p#", "$q.has(V) ∧ $q'k = 1"], '{$v? V, k:($v ? 1 | (1 = "s" ? 1 | 2))}', one],
  ];
  // In the first body the chart meets the proof of $v first, and in the second one it meets the proof of $w first.
  table(['{$w:any | $v:"a"}', '{$v:only | $w:"a" | $w:"b"}'].flatMap(body => [
    ...rows.map(([[start, condition], term, expected]) => /** @type {[string[], string]} */ ([[`%rule q# ${start}`, `%conditions ${condition}`, `%rule p# ${body} → ${term}`], expected])),
    /** @type {[string[], string]} */ ([['%rule q# $x:"x" {any}', "%conditions $x.following-tokens.parse(p# …).any('V)", `%rule p# ${body} → {$v? V}`], "xa ok, xb rejected, xba ok"]),
  ]), ['%rule any "a" | "b"', '%rule only "a"']);
});

test("a failure in the keys of a tested list gives one item on a cycle", () => {
  // The rule p contains itself over the same text. Each reading computes the
  // same failure, which no condition reads here.
  table([[['%rule q# p | "z" $x:p', "%conditions $x'k = 1", '%rule p {$v:only | $w:wrap} → {$v? V, k:(1 = "s" ? 1 | 2)}', '%rule only "a"', '%rule wrap $x:p | "b"'],
    "a ok, ab ok, za ="]], []);
});

test("an error of a part that reads only a list comes at the end of the list", () => {
  table(['"(" {$w:word} $c:closer "!"', '("(" {$w:word} $c:closer "!" ≻ "q")'].flatMap(body => {
    const rule = ['%rule q# part# | "(" "a" "y"', `%rule part# ${body}`];
    /** @type {[string[], string][]} */
    const rows = [
      // The second clause rejects at the closer, after the end of the list.
      [[...rule, "%conditions $w'k = \"a\", $c'kind = \"x\""], "(a)! property, (a>! property, (ay property"],
      // A later capture in the clause delays the error.
      [[...rule, "%conditions $c'kind = \"round\" ∧ $w'k = \"a\""], "(a)! property, (a]! rejected, (ay ok"],
    ];
    return rows;
  }));
});

test("a refusal of a predicate over a list names its reason", () => {
  const items = "the format 50 recognizer cannot yet run this predicate on the items of its braces, because the condition needs its answer for the whole list";
  const pair = "the format 50 recognizer cannot yet run this condition on the items of its braces, because a condition reads the items of a list after another part that reads items, so write the parts as two clauses";
  /** @type {[string, string][]} */
  const rows = [
    [`$w.all('k = "a") ∨ ${close}`, items], [`¬$w.all('k = "a")`, items], [`$w.any('k = "a")`, items],
    [`${differ} ∧ $w.all('k = "a")`, pair],
  ];
  for (const [condition, message] of rows) {
    const given = answers(["%rule text $o:opener {$w:word} $c:closer", `%conditions ${condition}`, ...quote], "(a)");
    assert.equal(given["(a)"].replace(/^[0-9]+:[0-9]+: /, ""), message, condition);
  }
  // The two clauses run.
  table([[["%rule q# $o:opener {$w:word} $c:closer", `%conditions ${differ}, $w.all('k = "a")`], "(a) ok, (b) rejected, (rn) rejected, (n) ≠"]]);
});
