// The order of the operations of a condition (docs/engine.md, "4.
// Recognition" and "Operators and truth"). An operand runs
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

test("a predicate with a constant answer keeps the step of its visits and of its list", () => {
  // The separator "!" raises ≠, and the key of the head "a" raises =. The word "b" has R, and "c" does not.
  const rules = ['%const $C {Plain}', '%rule head "a" | "n" → {k:1}', '%rule word "b" → {R} | "c"', '%rule sep $m:mark', "%conditions $m'kind ≠ 2", '%rule mark "," → {kind:1} | "!"'];
  const yes = "$C.has(Plain)", no = "$C.has(Strict)", item = "$i.has(R)", key = "$z'k = 1";
  /** @param {string} result */
  const all = result => `$v.all($i ↦ ${result})`;
  const some = "$z:head {$v:word / sep}", optional = "$z:head [{$v:word / sep}]", gap = '$z:head {($v:word | "x") / sep}';
  // With no word, the braces of the first body do not end. So no part that waits for the list runs on "n" and "a".
  /** @type {[string, string, string][]} */
  const rows = [
    // The answer alone. A visit that fails lets no separator start.
    [some, all(`${yes} ∨ ${item}`), "nb ok, nc ok, nc! ≠, n rejected"],
    [some, all(`${no} ∧ ${item}`), "nb rejected, nb! rejected, nc! rejected"],
    [some, all(`${item} ∧ ${no}`), "nb rejected, nb! rejected, nc! rejected"],
    [some, all(no), "nb rejected, nb! rejected"],
    [some, all(item), "nb ok, nc rejected, nb! ≠, nc! rejected, nb,c! rejected"],
    [some, `${no} ⟹ ${all(item)}`, "nb ok, nc ok, nc! ≠"],
    [some, `${no} ∧ ${all(item)}`, "nb rejected, nb! rejected"],
    // A part after the predicate waits for the list, but a predicate that a constant cuts off has none.
    [some, `${all(`${yes} ∨ ${item}`)} ∧ ${key}`, "nb ok, nc! ≠, a rejected, ab =, ab! ="],
    [some, `${all(`${no} ∧ ${item}`)} ∧ ${key}`, "nb rejected, a rejected, ab! rejected"],
    [some, `${all(item)} ∧ ${key}`, "nb ok, a rejected, ab =, ac! rejected"],
    [some, `(${no} ⟹ ${all(item)}) ∧ ${key}`, "nb ok, nc ok, a =, ac! ="],
    [some, `(${yes} ⟹ ${all(`${yes} ∨ ${item}`)}) ∧ ${key}`, "nc ok, a rejected, ac ="],
    // A constant around the predicate, or in the part after it.
    [some, `${yes} ∧ ${all(`${yes} ∨ ${item}`)} ∧ ${key}`, "nc ok, a rejected, ac ="],
    [some, `${no} ∧ ${all(item)} ∧ ${key}`, "nb rejected, a rejected, ab! rejected"],
    [some, `${all(item)} ∧ (${yes} ∨ ${key})`, "ab ok, ac! rejected, ab! ≠"],
    [some, `${all(`${yes} ∨ ${item}`)} ∧ ${no} ∧ ${key}`, "nb rejected, a rejected, nb! ≠"],
    // A guard before the predicate runs on the visits, also where the answer is constant.
    [some, `${key} ∧ ${all(`${yes} ∨ ${item}`)}`, "nc ok, a rejected, ab! ="],
    [some, `${key} ∧ ${all(`${no} ∧ ${item}`)}`, "nc rejected, a rejected, ab! ="],
    // A second clause on the list does not change the first one.
    [some, `${all(`${yes} ∨ ${item}`)} ∧ ${key}, ${all(item)}`, "nb ok, a rejected, ab! =, ac! rejected"],
    [some, `${all(`${no} ∧ ${item}`)} ∧ ${key}, ${all(item)}`, "nb rejected, a rejected, ab! rejected"],
    [some, `(${no} ⟹ ${all(item)}) ∧ ${key}, ${all(item)}`, "nb ok, a =, ac! ="],
    // A result that reads no item.
    [some, all(key), "nb ok, nc! ≠, a rejected, ab! ="],
    [some, `${all(`${yes} ∨ ${key}`)} ∧ ${key}`, "nb ok, a rejected, ab! ="],
    [`{$v:word / sep} $z:head`, all(key), "bn ok, ba =, b!n ≠"],
    [`{$v:word / sep} $z:head`, all(`${no} ∧ ${key}`), "bn rejected, b!n rejected"],
    // A route with no item, and a visit with no item.
    [optional, all(`${no} ∧ ${item}`), "n ok, nb rejected, nb! rejected"],
    [optional, `${all(`${no} ∧ ${item}`)} ∧ ${key}`, "n ok, a =, nb rejected"],
    [gap, all(no), "nx ok, nx! ≠, nb! rejected, nx,b! rejected"],
    [gap, `${all(`${yes} ∨ ${item}`)} ∧ ${key}`, "nx ok, a rejected, ax! ="],
    // The route decides the binding test inside the predicate.
    [`[$y:head ";"] ${some}`, all(`$y ∧ ${item}`), "n;nb ok, n;nc! rejected, nb rejected, nb! rejected, nc! rejected"],
    [`[$y:head ";"] ${some}`, `($y ⟹ ${all(item)}) ∧ ${key}`, "n;nb ok, n;a rejected, n;ab =, nc ok, a ="],
  ];
  // An option of a ranked choice takes the same steps as a rule.
  for (const rule of [(/** @type {string} */ body) => body, (/** @type {string} */ body) => `(${body} ≻ "q")`]) {
    table(rows.map(([body, condition, expected]) => [[`%rule q# ${rule(body)}`, `%conditions ${condition}`], expected]), rules);
  }
});

test("a compound item has its visit where the item ends", () => {
  // The mark "!" raises ≠. An item of two symbols has no keys.
  const rules = ['%const $C {Plain}', '%rule word "b" | "c"', '%rule sep $m:mark', "%conditions $m'kind ≠ 2", '%rule mark "," → {kind:1} | "!"'];
  const no = "$v.all($i ↦ $C.has(Strict))", end = "$v.all($i ↦ $i.ends-input)";
  /** @type {[string, string, string][]} */
  const rows = [
    ['{$v:(word "g")}', no, "bg rejected, bgcg rejected"],
    ['{$v:(word "g")}', end, "bg ok, bgcg rejected"],
    ['{$v:(word "g") / sep}', no, "bg rejected, bg! rejected, b! rejected"],
    ['{$v:(word "g") / sep}', end, "bg ok, bg! rejected, bg,cg rejected"],
    // Each end of an item has its own visit.
    ['{$v:(word ["g"]) / sep}', end, "b ok, bg ok, bg! rejected, b,cg rejected"],
    ['{$v:(["g"] word) sep}', no, "gb! rejected, b! rejected"],
    ['{$v:(word "g") sep}', end, "bg! rejected, bg,cg! rejected"],
    // The visit of an option without the item runs no test.
    ['{($v:(word "g") | "x") / sep}', no, "x ok, x! ≠, bg! rejected, x,bg! rejected"],
    ['{($v:(word "g") ≻ "x") / sep}', no, "x ok, bg rejected, bg! rejected, x,bg! rejected"],
  ];
  for (const rule of [(/** @type {string} */ body) => body, (/** @type {string} */ body) => `(${body} ≻ "q")`]) {
    table(rows.map(([body, condition, expected]) => [[`%rule q# ${rule(body)}`, `%conditions ${condition}`], expected]), rules);
  }
});

test("a constant and the route decide a guard together", () => {
  // Without y and without a constant that holds, the clause has no wait for the list. The word "!" fails in its own rule.
  const rules = ['%const $C {Plain}', '%rule head "a" | "n" → {k:1}', '%rule word "b" → {R} | "c" | bad', "%rule bad $m:mark", "%conditions $m'kind ≠ 2", '%rule mark "!"', '%rule tail "t"'];
  const item = "$v.all($i ↦ $i.has(R))", yes = "$C.has(Plain)", no = "$C.has(Strict)";
  const flagged = '[$y:head ";"] $z:head {$v:word}', tailed = "$z:head {$v:word} [$w:tail]";
  /** @type {[string, string, string][]} */
  const rows = [
    ...[`${no} ∨ $y`, `$y ∨ ${no}`, `${yes} ∧ $y`, `$y ∧ ${yes}`, `¬(${yes} ⟹ ¬$y)`].map(guard => /** @type {[string, string, string]} */ (
      [flagged, `((${guard}) ⟹ ${item}) ∧ $z.has(k)`, "nb ok, nc ok, ac rejected, a! rejected, n! ≠, n;nb ok, n;nc rejected, n;a! ≠"])),
    ...[`${yes} ∨ $y`, `$y ∨ ${yes}`].map(guard => /** @type {[string, string, string]} */ (
      [flagged, `((${guard}) ⟹ ${item}) ∧ $z.has(k)`, "nb ok, nc rejected, a! ≠, n;a! ≠"])),
    // Two guards on one list, of which one can still hold.
    [flagged, `((${no} ∨ $y) ⟹ ${item}) ∧ ((${no} ∧ $y) ⟹ ${item}) ∧ $z.has(k)`, "nc ok, a! rejected, n;a! ≠"],
    [flagged, `((${no} ∨ $y) ⟹ ${item}) ∧ ((${no} ∨ ¬$y) ⟹ ${item}) ∧ $z.has(k)`, "nc rejected, a! ≠, n;a! ≠"],
    // A part that the route makes false waits for the list only after a predicate that the clause reaches.
    [flagged, `${item} ∧ $y`, "nb rejected, n! ≠, nc! rejected"],
    [flagged, `$y ∧ ${item}`, "nb rejected, n! rejected, n;n! ≠"],
    [tailed, `${item} ∧ ¬$w ∧ ${no}`, "nb rejected, n! ≠"],
    [tailed, `¬($w ∨ ¬$w) ∧ ${item}`, "nb rejected, n! rejected"],
  ];
  for (const rule of [(/** @type {string} */ body) => body, (/** @type {string} */ body) => `(${body} ≻ "q")`]) {
    table(rows.map(([body, condition, expected]) => [[`%rule q# ${rule(body)}`, `%conditions ${condition}`], expected]), rules);
  }
  // The longer head drops before it reads the written T, so the shorter head can omit T.
  const spelled = (/** @type {string} */ text) => [...text].map((letter, at) => ({ text: letter, props: { [letter.toUpperCase()]: true }, span: [at, at + 1], source: [2 * at, 2 * at + 1] }));
  for (const [guard, text, expected] of [[`${no} ∨ $y`, "abt", true], [`$y ∨ ${no}`, "abt", true], [`${no} ∨ $y`, "yabt", "rejected"], [`${yes} ∨ $y`, "abt", "rejected"], [`${yes} ∧ $y`, "abt", true]]) {
    const pipeline = load(["%const $C {Plain}", "%rule text [Y] A B T", "%conditions $.parse(r)", '%emit ε{Seen, value:image:"s"}', "%rule r [$y:Y] $z:head [+T] {$v:word}",
      `%conditions ((${guard}) ⟹ ${item}) ∧ $z.has(R)`, "%rule head A → {R} | A B", "%rule word B → {R} | T → {R}"]);
    const result = pipeline.parse([.../** @type {string} */ (text)].join(" "), /** @type {any} */ ({ tokens: spelled(/** @type {string} */ (text)) }));
    assert.equal(result.ok || result.error.kind, expected, `${guard} on ${text}`);
  }
});

test("a part that a constant or the route takes out does not hold the clause", () => {
  // A constant takes out the only test of `$w`, so the options have no part in the clause. The step of the head drops the longer head, which else forbids the omission of the terminator.
  const words = ['%rule head "a" → {R} | "a" "b"', '%rule word "b" | T', '%rule tail "c"', '%rule any "a" | "b" | "c" | "o" | "y" | T'];
  const parse = (/** @type {import("../src/types.js").Pipeline} */ pipeline, /** @type {string} */ text) => pipeline.parse(text, /** @type {any} */ ({ tokens: [...text].map((letter, at) =>
    ({ text: letter, props: letter === "T" ? { T: true } : {}, span: [at, at + 1], source: [at, at + 1] })) })).ok;
  for (const tail of ['($w:tail ≻ "o")', '($w:tail | "o")', '("o" ≻ $w:tail)']) for (const condition of ["$z.has(R)", "(1 = 2 ⟹ $w) ∧ $z.has(R)", "(1 = 1 ∨ $w) ∧ $z.has(R)", "(1 = 2 ⟹ $v.all($i ↦ ¬$w)) ∧ $z.has(R)", "(($OUTPUTS.has(Lost) ∧ ¬$w) ⟹ $v.all($i ↦ $i.has(R))) ∧ $z.has(R)"]) {
    const pipeline = load(["%rule text {any}", "%conditions $.parse(inner)", `%rule inner $z:head [+T] {$v:word} ${tail}`, `%conditions ${condition}`, ...words]);
    for (const text of ["abTo", "abTc", "aTbo"]) assert.equal(parse(pipeline, text), true, `${text} on ${tail} with ${condition}`);
  }
  // The clause needs the option of the outer choice, but not the one of the inner choice.
  for (const condition of ["$z.has(R)", "$z.has(R) ∧ (1 = 1 ∨ $w)"]) {
    const pipeline = load(["%rule text {any}", "%conditions $.parse(inner)", '%rule inner ($z:head [+T] {$v:word} ($w:tail ≻ "o") ≻ "q")', `%conditions ${condition}`, ...words]);
    for (const text of ["abTo", "abTc", "aTbo"]) assert.equal(parse(pipeline, text), true, `${text} in an option with ${condition}`);
  }
  // The item test waits for `$w`, so the recognizer refuses it. The route without `$y` never reaches it, so the refusal does not hold that route.
  for (const guard of ["$w.ends-input ∧ $y", "$y ∧ $w.ends-input"]) {
    const pipeline = load(["%rule text {any}", "%conditions $.parse(inner)", '%rule inner [$y:"y"] $z:head [+T] {$v:word} $w:tail', `%conditions $z.has(R) ∧ (${guard} ⟹ $v.all($i ↦ $i.has(R)))`, ...words]);
    for (const text of ["abTc", "aTbc"]) assert.equal(parse(pipeline, text), true, `${text} with ${guard}`);
  }
  // A written test of `$w` in the refused part holds the route that binds `$w`. There the longer head stays and forbids the omission.
  for (const refused of ["(¬$y ⟹ $v.all($i ↦ ¬$w ∨ $i.has(R)))", "($y ∨ $v.all($i ↦ ¬$w ∨ $i.has(R)))"]) {
    const pipeline = load(["%rule text {any}", "%conditions $.parse(inner)", '%rule inner [$y:"y"] $z:head [+T] {$v:word} [$w:tail]', `%conditions $z.has(R) ∧ ${refused}`, ...words]);
    assert.deepEqual(["yabTc", "yaTbc", "yabT"].map(text => parse(pipeline, text)), [false, true, true], refused);
  }
  // A clause with a guard that tests the list itself waits for the list too, also where the route decides the result. So the longer head stays.
  for (const predicate of ["$v.all($i ↦ ¬$y)", "($v ⟹ $v.all($i ↦ ¬$y))"]) {
    const pipeline = load(["%rule text {any}", "%conditions $.parse(inner)", '%rule inner [$y:"y"] $z:head [+T] {$v:word}', `%conditions $z.has(R) ∧ ${predicate}`, ...words]);
    assert.deepEqual(["abTb", "aTb"].map(text => parse(pipeline, text)), [false, true], predicate);
  }
});

/**
 * The answers of many rules in one pipeline. A letter of its own before each
 * text selects the rule. A query reads the rule over the text after that
 * letter, and shows the step of a condition.
 * @param {{body: string, condition: string, texts: string[]}[]} rows
 * @param {string[]} more the other rules, with `any` for a query
 * @param {boolean} [query]
 * @returns {string[][]} for each rule, the answer to each text
 */
const answersOf = (rows, more, query = false) => {
  const mark = (/** @type {number} */ at) => String.fromCodePoint(0x4e00 + at);
  const pipeline = load([`%rule text ${rows.map((_, at) => `"${mark(at)}" ${query ? "q" : "r"}${at}`).join(" | ")}`,
    ...rows.flatMap(({ body, condition }, at) => [...query ? [`%rule q${at} {any}`, `%conditions $.parse(r${at})`] : [], `%rule r${at} ${body}`, `%conditions ${condition}`]), ...more]);
  return rows.map(({ texts }, at) => texts.map(text => {
    const tokens = [mark(at), ...text].map((letter, place) => ({ text: letter, props: letter === "T" ? { T: true } : {}, span: [place, place + 1], source: [place, place + 1] }));
    const result = pipeline.parse(mark(at) + text, /** @type {any} */ ({ tokens }));
    return result.ok ? "ok" : /recognizer cannot yet/.test(result.error.message) ? "refused" : result.error.kind;
  }));
};

test("a ranked option and a plain alternative with the same captures admit the same clauses", () => {
  // The first option binds `$prefix`, and only the last alternative binds `$root`. So a test of `$prefix` can open or close the read of `$root`.
  /** @type {[string, string, string][]} */
  const rows = [
    ["$prefix ⟹ $root.has(Marked)", "p ok, o rejected, px rejected, py rejected", "p ok, o ok, px ok, py rejected"],
    ["$prefix ∧ $root.has(Marked)", "p ok, o rejected, px rejected, py rejected", "p ok, o rejected, px ok, py rejected"],
    ["$prefix.present ⟹ $root.has(Marked)", "p ok, o rejected, px rejected, py rejected", "p ok, o ok, px ok, py rejected"],
    ["¬$prefix ∨ $root.has(Marked)", "p ok, o rejected, px rejected, py rejected", "p ok, o ok, px ok, py rejected"],
    // The test closes the read, so the option without `$prefix` skips the clause.
    ["¬$prefix ⟹ $root.has(Marked)", "p rejected, o ok, px rejected, py rejected", "p ok, o ok, px ok, py ok"],
    ["$prefix ∨ $root.has(Marked)", "p rejected, o ok, px rejected, py rejected", "p ok, o ok, px ok, py ok"],
    // Each option lacks `$root`, so the choice decides nothing and skips the clause.
    ["$root.has(Marked)", "p ok, o ok, px rejected, py rejected", "p ok, o ok, px ok, py rejected"],
    ["$prefix", "p rejected, o rejected, px rejected, py rejected", "p ok, o rejected, px ok, py ok"],
  ];
  const units = rows.flatMap(([condition, ...expected]) => ["Standard", "Extended"].flatMap((mode, index) =>
    ['($prefix:particle ≻ "o")', '$prefix:particle | "o"', '("o" ≻ $prefix:particle)', '(($prefix:particle ≻ "o") ≻ "q")'].flatMap(body => [`$${mode}.has(Extended) ∧ (${condition})`, `(${condition}) ∧ $${mode}.has(Extended)`]
      .map(written => ({ body: `${body} | $prefix:particle $root:stem`, condition: written, texts: ["p", "o", "px", "py"], expected: expected[index] })))));
  answersOf(units, ["%const $Standard {Standard}", "%const $Extended {Extended}", '%rule stem "x" → {Marked} | "y"', '%rule particle "p"']).forEach((given, at) => {
    const { body, condition, texts, expected } = units[at];
    assert.equal(texts.map((text, index) => `${text} ${given[index]}`).join(", "), expected, `${body} with ${condition}`);
  });
});

test("an item test does not run in a ranked option that skips its clause", () => {
  // The option with `$w` lacks `$m`, so it skips the clause. The helper of the braces does not know the option.
  const rules = ['%rule head "a"', '%rule word "b" → {R} | "r"', '%rule tail "c"'], item = "$v.all($i ↦ $i.has(R))", texts = ["arc", "aro", "abc", "abo"];
  for (const condition of [`${item} ∧ ($w ⟹ $m.has(k))`, `($w ⟹ $m.has(k)) ∧ ${item}`]) {
    for (const [tail, expected] of [['($w:tail | "o")', "ok rejected ok ok"], ['($w:tail ≻ "o")', "refused refused refused refused"]]) {
      const plain = tail.includes("|") ? '$z:head {$v:word} $w:tail | $z:head {$v:word} "o"' : `$z:head {$v:word} ${tail}`;
      const pipeline = load([`%rule text ${plain} | ";" $w:tail $m:tail`, `%conditions ${condition}`, ...rules]);
      assert.equal(texts.map(text => { const result = pipeline.parse(text); return result.ok ? "ok" : /cannot yet/.test(result.error.message) ? "refused" : result.error.kind; }).join(" "), expected, `${tail} with ${condition}`);
    }
  }
});

test("an item test and a ranked choice beside its braces never drop each other", () => {
  // The helper of the braces does not know the option. So a clause that needs both gives its answer or a refusal.
  const rules = ['%rule head "a" | "n" → {k:1}', '%rule word "b" → {R} | "c"'], item = "$v.all($i ↦ $i.has(R))";
  const refused = (/** @type {string} */ text) => text.split(" ").map(each => `${each} refused`).join(", ");
  /** @type {[string, string, string][]} */
  const rows = [
    ...[`${item} ∧ $z.has(k)`, `$z.has(k) ∧ ${item}`, `$z ⟹ ${item}`, "$v.all($i ↦ ¬$z ∨ $i.has(R))"].map(condition => /** @type {[string, string, string]} */ (
      ['($z:head ≻ "x") {$v:word}', condition, refused("nb nc xb xc")])),
    ['{$v:word} ($z:head ≻ "x")', `${item} ∧ $z.has(k)`, refused("bn cn bx cx")],
    ['{$v:word} ($z:head ≻ "x")', `${item} ∧ $z`, "bn ok, cn rejected, bx rejected, cx rejected"],
    ['{$v:word} ($z:head ≻ "x")', `$z ⟹ ${item}`, "bn refused, cn refused, bx ok, cx ok"],
    ['{$v:word} ($z:head | "x")', `${item} ∧ $z`, "bn ok, cn rejected, bx rejected, cx rejected"],
    ['($z:head {$v:word} ≻ "x")', `$z.has(k) ∧ ${item}`, "nb ok, nc rejected, ab rejected, x ok"],
  ];
  for (const [body, condition, expected] of rows) {
    const pipeline = load([`%rule text ${body}`, `%conditions ${condition}`, ...rules]);
    assert.equal(expected.split(", ").map(row => row.split(" ")[0]).map(text => {
      const result = pipeline.parse(text);
      return `${text} ${result.ok ? "ok" : /recognizer cannot yet/.test(result.error.message) ? "refused" : result.error.kind}`;
    }).join(", "), expected, `${body} with ${condition}`);
  }
});

test("a constant in a predicate leaves the other readings of a text", () => {
  const top = ["%const $C {Plain}", '%rule text special | "a" "!"', '%emit ε{Seen, value:image:"s"}'];
  // The first visit fails, so the separator that fails never starts.
  assert.deepEqual(answers([...top, "%rule special {$v:word / sep}", "%conditions $v.all($i ↦ $C.has(Strict) ∧ $i.has(R))",
    '%rule word "a" | "r" → {R}', "%rule sep $m:mark", "%conditions $m'kind = 1", '%rule mark "!" | "," → {kind:1}'], "a! r!"), { "a!": "s", "r!": "rejected" });
  // No word can start after the head without k, so the list never ends there.
  for (const second of ["", ", $v.all($i ↦ $i.has(R))"]) assert.deepEqual(answers([...top, "%rule special $z:head {$v:word}", `%conditions $v.all($i ↦ $C.has(Plain) ∨ $i.has(R)) ∧ $z'k = 1${second}`,
    '%rule word "b" → {R}', '%rule head plain | "n" → {k:1}', '%rule plain "a"', '%conditions $.following-tokens.parse("!" …)'], "a! nb ab"), { "a!": "s", nb: "s", ab: "rejected" });
  // An error that reads a list and a node waits for both.
  for (const condition of ["$w'k = $z'k", "$z'k = $w'k"]) {
    const given = answers([...top, "%rule special $z:head {$w:word}", `%conditions ${condition}`, '%rule head "a" → {k:1}', '%rule word "b"'], "a! ab");
    assert.equal(given["a!"], "s", condition);
    assert.match(given.ab, /a property read needs a node or bag$/, condition);
  }
});

test("a list that fails its item test blocks no omission of a written terminator", () => {
  // Without the item test, the list "a b" reads the written T, and this
  // forbids the omission of T after "a".
  const tokens = ["a", "b", "t"].map((text, at) => ({ text, props: { [text.toUpperCase()]: true }, span: [at, at + 1], source: [2 * at, 2 * at + 1] }));
  for (const [terminator, condition, expected] of [["[+T]", "$z.has(Strict) ∧ $v.all($i ↦ $i.has(R))", true], ["[+T]", "$z.has(Strict)", false],
    ["[T]", "$z.has(Strict) ∧ $v.all($i ↦ $i.has(R))", true], ["[T]", "$z.has(Strict)", true]]) {
    const pipeline = load(["%rule text A B T", "%conditions $.parse(r)", '%emit ε{Seen, value:image:"s"}', `%rule r {$v:word} ${terminator} $z:close`, `%conditions ${condition}`,
      "%rule word A → {R} | B", "%rule close B T → {Strict}"]);
    const result = pipeline.parse("a b t", /** @type {any} */ ({ tokens }));
    assert.equal(result.ok || result.error.kind, expected || "rejected", `${terminator} with ${condition}`);
  }
});

test("a binding test that the route cuts off holds a clause for an optional capture, but not for a list", () => {
  // The example of docs/engine.md, "4. Recognition". While the clause waits, the longer head reads the written T and forbids the omission after "s".
  const parse = (/** @type {string} */ tail, /** @type {string} */ condition) => load(["%rule text {any}", "%conditions $.parse(r)", `%rule r [$y:"y"] $z:head [+T] {term} ${tail}`, `%conditions ${condition}`,
    '%rule head "s" → {R} | "s" "u"', '%rule term "u" | T', '%rule fin "f"', '%rule any "s" | "u" | "f" | "y" | T']).parse("suTf", /** @type {any} */ ({ tokens: [..."suTf"].map((letter, at) =>
    ({ text: letter, props: letter === "T" ? { T: true } : {}, span: [at, at + 1], source: [at, at + 1] })) })).ok;
  for (const test of ["$w", "$w.present"]) {
    assert.equal(parse("[$w:fin]", `($y ⟹ ${test}) ∧ $z.has(R)`), false);
    assert.equal(parse("[{$w:fin}]", `($y ⟹ ${test}) ∧ $z.has(R)`), true);
    for (const tail of ["[$w:fin]", "[{$w:fin}]"]) assert.equal(parse(tail, `($OUTPUTS.has(Lost) ⟹ ${test}) ∧ $z.has(R)`), true, tail);
  }
});

test("a refusal of a clause in one alternative leaves the other alternatives as they are", () => {
  const marked = "$root.all($i ↦ $i.has(Marked))", item = "$v.all($i ↦ $i.has(R))", choice = '($prefix:particle ≻ "o")', plain = '$prefix:particle | "o"';
  const beside = '"a" ($w:tail ≻ "o") ', twin = (/** @type {string} */ list) => `"a" $w:tail ${list} | "a" "o" ${list}`;
  // Each row has the ranked form and its twin without a ranked choice, the condition, the answers of the twin, and the texts that the ranked form refuses.
  /** @type {[string, string, string, string, string][]} */
  const rows = [
    // The first alternative has no braces, so it has no item test and no refusal.
    [`${choice} | "b" [$prefix:particle] {$root:stem}`, `${plain} | "b" [$prefix:particle] {$root:stem}`, `$prefix ⟹ ${marked}`, "p ok, o ok, bpx ok, bpy rejected, bx ok, by ok", ""],
    [`${choice} | $prefix:particle {$root:stem}`, `${plain} | $prefix:particle {$root:stem}`, `$prefix ⟹ ${marked}`, "p ok, o ok, px ok, py rejected", ""],
    [`${choice} | "b" [$prefix:particle] {$root:stem}`, `${plain} | "b" [$prefix:particle] {$root:stem}`, `$prefix ∧ ${marked}`, "p ok, o rejected, bpx ok, bpy rejected, bx rejected", ""],
    // The first alternative has a refusal, and the last one keeps its item test.
    [`${beside}{$v:word} | "x" [$w:tail] {$v:word}`, `${twin("{$v:word}")} | "x" [$w:tail] {$v:word}`, `$w ⟹ ${item}`, "acb ok, acr rejected, aob ok, aor ok, xcb ok, xcr rejected, xb ok, xr ok", "acb acr aob aor"],
    // A splice keeps the refusal of the rule that it copies.
    ["*spliced", "*ordinary", "$.present", "acb ok, acr rejected, aob ok, aor ok, xcb ok, xcr rejected, xb ok, xr ok", "acb acr aob aor"],
    // Outside braces, the predicate reads an optional capture after the choice. Its test does not vanish.
    [`${beside}[$v:word] | "x" [$w:tail] {$v:word}`, `${twin("[$v:word]")} | "x" [$w:tail] {$v:word}`, `$w ⟹ ${item}`, "acb ok, acr rejected, aob ok, aor ok, xcb ok, xcr rejected, xb ok, xr ok", "acb acr aob aor"],
  ];
  const units = rows.flatMap(([ranked, ordinary, condition, expected, refused]) => {
    const texts = expected.split(", ").map(row => row.split(" ")[0]), verdicts = expected.split(", ").map(row => row.split(" ")[1]);
    return [{ body: ordinary, condition, texts, verdicts }, { body: ranked, condition, texts, verdicts: verdicts.map((verdict, index) => refused.split(" ").includes(texts[index]) ? "refused" : verdict) }];
  });
  answersOf(units, ['%rule stem "x" → {Marked} | "y"', '%rule particle "p"', '%rule word "b" → {R} | "r"', '%rule tail "c"',
    `%rule spliced ${beside}{$v:word} | "x" [$w:tail] {$v:word}`, `%conditions $w ⟹ ${item}`, `%rule ordinary ${twin("{$v:word}")} | "x" [$w:tail] {$v:word}`, `%conditions $w ⟹ ${item}`])
    .forEach((given, at) => assert.deepEqual(given, units[at].verdicts, `${units[at].body} with ${units[at].condition}`));
});

test("one more alternative does not move a clause of the other alternatives", () => {
  // A query shows the step of the clause. While the clause waits, the longer head reads the written T and forbids the omission after "a".
  const body = "$z:head [+T] {$v:word} [$w:tail]", list = "{$w:tail} $z:head", ranked = '$z:head [+T] {$v:word} ($w:tail ≻ "o") $m:tail';
  /** @type {[string, string, string, string, string][]} */
  const rows = [
    // Only the added alternative binds `$w` in braces. In the other one, the clause waits for the node `$w`.
    [body, list, "$w ⟹ $z.has(R)", "abTc", "rejected"],
    [body, list, "¬$w ∨ $z.has(R)", "abTc", "rejected"],
    [body, list, "$w ⟹ $z'k = 1", "a", "rejected"],
    ['$z:head [+T] ($w:tail ≻ "o")', list, "$w ⟹ $z.has(R)", "abTc", "rejected"],
    // Without `$w`, the clause does not reach the predicate, so it does not wait for its list.
    [body, list, "($w ⟹ $v.all($i ↦ $C.has(Plain))) ∧ $z.has(R)", "abT", "ok"],
    // The result of the predicate reads no item, but the clause still waits for its list.
    [body, list, "$v.all($i ↦ ¬$w) ∧ $z.has(R)", "abT", "rejected"],
    // The choice of the added alternative decides which options have the clause. The choice of the other one does not.
    [ranked, '$z:head ($w:tail ≻ "o")', "($C.has(Strict) ⟹ ($w ⟹ $m.has(k))) ∧ $z.has(R)", "abTcc", "ok"],
  ];
  const units = rows.flatMap(([rule, added, condition, text, expected]) => [rule, `${rule} | ";" ${added}`, `";" ${added} | ${rule}`].map(written => ({ body: written, condition, texts: [text], expected })));
  answersOf(units, ["%const $C {Plain}", '%rule head "a" → {R} | "a" "b"', '%rule word "b" → {R} | T', '%rule tail "c" → {k:1}', '%rule any "a" | "b" | "c" | "o" | ";" | T'], true)
    .forEach(([given], at) => assert.equal(given, units[at].expected, `${units[at].body} with ${units[at].condition}`));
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
