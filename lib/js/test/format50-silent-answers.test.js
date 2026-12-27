import test from "node:test";
import assert from "node:assert/strict";
import { Loader50 } from "../src/format50/loader.js";
import { fence, read, tokens } from "./format50-demand-support.js";
import { failedPhase, withPhases } from "./oracle.js";
import { parseSharedFixture, runSharedOutcome, sharedOutcome } from "./shared50.js";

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

const wrongMethod = "a method has the wrong receiver or arguments";
const wordFlags = '%rule word "a" → {Word}';

for (const [name, expression, error, accepts = true] of [
  ["intersection", c => `${c} ∩ {Word}`, "∩ requires compatible operands"],
  ["union", c => `{Word} ∪ ${c}`, "∪ requires compatible operands"],
  ["difference", c => `(${c} ∖ {}) = {Word}`, "∖ requires compatible operands"],
  ["equality", c => `${c} = {Word}`, "= requires comparable operands of one type"],
  ["inclusion on left", c => `${c} ⊆ {Word}`, "⊆ requires key sets"],
  ["inclusion on right", c => `{Word} ⊆ ${c}`, "⊆ requires key sets"],
  ["overlap receiver", c => `${c}.overlaps({Word})`, wrongMethod],
  ["overlap argument", c => `{Word}.overlaps(${c})`, wrongMethod],
  ["nested choice", c => `($x ? ${c} | {}) ∩ {Word}`, "∩ requires compatible operands"],
  ["function argument", c => `$F(${c})`, "∩ requires compatible operands"],
  ["guard", c => `{(${c} ∩ {Word})? Yes}`, "∩ requires compatible operands"],
  ["empty intersection on right", c => `${c} ∩ {}`, "∩ requires compatible operands", false],
  ["empty intersection on left", c => `{} ∩ ${c}`, "∩ requires compatible operands", false],
  ["empty difference", c => `({} ∖ ${c}) = {}`, "∖ requires compatible operands"],
  ["empty overlap receiver", c => `${c}.overlaps({})`, wrongMethod, false],
  ["empty overlap argument", c => `{}.overlaps(${c})`, wrongMethod, false],
  ["equality with empty intersection", c => `(${c} ∩ {}) = {}`, "∩ requires compatible operands"],
]) {
  test(`conditional operand: ${name}`, () => {
    for (const arm of ["$x.parse(word)", "$x", "$x.flags"]) {
      const term = expression(`($x ? ${arm} | {})`);
      const actual = conditionalKeys(name, term);
      if (arm !== "$x.flags") assertFault(actual, error, arm);
      else if (accepts) assert.equal(actual, "ok", arm);
      else assert.match(actual, rejected, arm);
      const skipped = conditionalKeys(name, expression(`(¬$x ? ${arm} | {Word})`));
      if (accepts) assert.equal(skipped, "ok", arm);
      else assert.match(skipped, rejected, arm);
    }
  });
}

for (const [condition, token, message] of [
  ["($E ∩ $y.flags) ≠ {}", 0, "the main stage could not continue at token 0"],
  ["({} ∩ $y.flags) ≠ {}", 0, "the main stage could not continue at token 0"],
  ["($y.flags ∩ {}) ≠ {}", 0, "the main stage could not continue at token 0"],
  ["(($x.flags ∩ {Q}) ∪ ($E ∩ $y.flags)) ≠ {}", 0, "the main stage could not continue at token 0; expected A"],
]) {
  test(`an empty intersection of flags stops early: ${condition}`, () => {
    const result = parse(["%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A $y:C",
      `%conditions ${condition}`], "a c", { tokens: tokens("a c") });
    assert.equal(result.error?.kind, "rejected");
    assert.equal(result.error.token, token, result.error.message);
    assert.equal(result.error.message, message);
  });
}

test("conditional operands validate truth, string and list arms of an intersection", () => {
  for (const arm of ['$x.parse(word).error-free', '"a"', '["a"]']) {
    assertFault(conditionalKeys("intersection", `($x ? ${arm} | {}) ∩ {Word}`), "∩ requires compatible operands", arm);
  }
});

function conditionalKeys(kind, expression) {
  const lines = kind === "function argument" ? ["%const $F $k ↦ ($k ∩ {Word})"] : [];
  lines.push("%rule text $x:word");
  if (kind === "guard") lines.push(`→ ${expression}`, "%conditions $'Yes");
  else lines.push(`%conditions ${expression}`);
  return recognize([...lines, wordFlags], "a");
}

function assertFault(actual, description, input) {
  assert.match(actual, /^recognition: grammar:/, input);
  assert.ok(actual.endsWith(description), `${input}: ${actual}`);
}

checkShared("notation", "query-fault-guarded-value-method.json");

test("one token cannot reach the shared conditional intersection", () => {
  const { fixture } = sharedOutcome("notation", "query-fault-guarded-value-method.json");
  const result = parseSharedFixture({ ...fixture, tokens: fixture.tokens.slice(0, 1) });
  assert.equal(result.error?.kind, "rejected");
});

test("term guards short-circuit every Boolean form before a list receiver", async t => {
  const guards = ["$w ⟹ $w.has(Word)", "¬$w ∨ $w.has(Word)", "¬($w ∧ $w.has(Word))"];
  const entries = [
    ["flag", g => `{${g}? K}`],
    ["value", g => `{${g}? K:"abc"}`],
    ["splat", g => `{${g}? *{K}}`],
    ["copy", g => `{${g}? $b'K}`],
    ["deletion", g => `{K, ${g}? ¬K}`],
  ];
  for (const [name, bag] of entries) {
    await t.test(name, () => {
      for (const guard of guards) {
        const keyTest = name === "deletion" ? "¬$'K" : name === "value" ? "$.has(K) ∧ $'K = \"abc\"" : "$'K";
        const term = bag(`(${guard})`);
        assert.equal(termOutcome(term, keyTest, "b"), "ok", guard);
        assertFault(termOutcome(term, keyTest, "ab"), wrongMethod, guard);
      }
    });
  }
});

const implication = "$w ⟹ $w.has(Word)";
for (const [name, term, condition] of [
  ["payload", `{g: ((${implication}) ? "y" | "n")}`, `$'g = "y"`],
  ["splat", `{*((${implication}) ? {G} | {H})}`, "$.has(G)"],
]) {
  test(`a conditional term ${name} short-circuits`, () => {
    assert.equal(termOutcome(term, condition, "b"), "ok");
    assertFault(termOutcome(term, condition, "ab"), wrongMethod, term);
  });
}

test("a shared statement term short-circuits", () => {
  const shared = [`%rule text → {(${implication})? G}`, "  | $w:word $b:b", "  | $b:b",
    "%conditions $.has(G)", wordFlags, '%rule b "b" → {K}'];
  for (const input of ["b", "ab"]) assert.equal(recognize(shared, input), "ok");
});

test("a Boolean operand of a term faults only where it runs", () => {
  for (const [operand, fault] of [["$w.any('Word)", null], ['"a".split("")', "split has an empty delimiter"]]) {
    const term = `{($w ⟹ ${operand})? K}`;
    assert.equal(termOutcome(term, "$'K", "b"), "ok");
    const actual = termOutcome(term, "$'K", "ab");
    if (fault) assertFault(actual, fault, operand);
    else assert.equal(actual, "ok");
  }
  assert.throws(() => termOutcome("{($w ⟹ $missing.has(Word))? K}", "$'K", "b"), /missing/);
});

function termOutcome(term, condition, input) {
  return recognize([`%rule text [$w:word] $b:b → ${term}`, `%conditions ${condition}`,
    wordFlags, '%rule b "b" → {K}'], input);
}

checkShared("engine", "query-truthiness-guarded-implication.json");

test("late forest predicates demand the keys they read", async t => {
  const rows = [
    ["'k = 1", ["yes", "yes", "yes"], ["ok", "ok", "ok"]],
    ["$u ↦ $u.has(k)", ["yes", "yes", "yes"], ["ok", "ok", "ok"]],
    ["$u ↦ $u.has-value(k)", ["yes", "yes", "yes"], ["ok", "ok", "ok"]],
    ["$u ↦ $x'k = 1", ["yes", "no", /^publication: grammar: .*p\.md:6:48: = requires comparable operands of one type/], ["ok", rejected, /^recognition: grammar:/]],
    ["'k < 1", /^publication refusal: grammar:/, [rejected, rejected, rejected]],
  ];
  const header = ["%const $OUTPUTS {Seen}", "%rule text $x:r"];
  const rules = ['%rule r "a" → {k:1} | "b" → {k:2} | "c" → {k:"s"}',
    '%rule s "a" → {k:1} | "b" → {k:1} | "c" → {k:1}'];
  for (const [predicate, late, early] of rows) {
    await t.test(predicate, () => {
      const query = `$x.parse(s).any(${predicate})`;
      const emitted = [...header, `%emit ε{Seen,value:((${query}) ? "yes" | "no"),image:""}`, ...rules];
      if (Array.isArray(late)) {
        for (const [index, expected] of late.entries()) {
          if (expected instanceof RegExp) {
            assert.match(recognize(emitted, "abc"[index]), expected);
            continue;
          }
          const result = parse(emitted, "abc"[index]);
          assert.ok(result.ok, result.error?.message);
          const output = result.stages.at(-1).output.find(token => token.props.has("Seen"));
          assert.equal(output?.value, expected, "abc"[index]);
        }
      } else {
        for (const input of "abc") assert.match(recognize(emitted, input), late, input);
      }
      const conditioned = [...header, `%conditions ${query}`, ...rules];
      for (const [index, expected] of early.entries()) {
        const input = "abc"[index];
        const actual = recognize(conditioned, input);
        if (typeof expected === "string") assert.equal(actual, expected, input);
        else assert.match(actual, expected, input);
      }
    });
  }
});

const rankedList = "({$a:A | B} ≻ X)";
const listGuard = "$a.all($i ↦ $i.has(K))";
const falseTest = '"x" = "y"';

function routeOutcome(lines, word) {
  const caller = tokens([...word].join(" "), { U: { A: true, K: true } }).map((token, index) => ({
    ...token, source: [index, index + 1],
  }));
  return recognize(["%const $OUTPUTS {}", ...lines], word, { tokens: caller });
}

test("a skipped ranked list has its own route for admitting a clause", async t => {
  for (const [clause, accepted] of [
    ["$a", ["AZ", "UZ"]],
    ["$a.present", ["AZ", "UZ"]],
    [`¬$a ⟹ ${falseTest}`, ["AZ", "UZ"]],
    ["¬$a", ["BZ", "XZ", "Z"]],
    [`${listGuard}, $a`, ["UZ"]],
    [`$a ∧ ${listGuard}`, ["UZ"]],
    [`${listGuard} ∧ $a`, ["UZ", "XZ", "Z"]],
    [`${listGuard} ∧ ${falseTest}`, ["XZ", "Z"]],
    [`${listGuard}, ${falseTest}`, []],
  ]) {
    await t.test(clause, () => {
      for (const word of ["AZ", "UZ", "BZ", "XZ", "Z"]) {
        const actual = routeOutcome([`%rule text [${rankedList}] Z`, `%conditions ${clause}`], word);
        if (accepted.includes(word)) assert.equal(actual, "ok", word);
        else assert.match(actual, rejected, word);
      }
    });
  }
});

test("omission in ranked-list subsets and nested optionals keeps its own route", () => {
  for (const [body, words] of [
    [`[(${rankedList} & W)] Z`, ["WZ"]],
    [`[[${rankedList}] W] Z`, ["WZ", "Z"]],
    [`[[${rankedList}]] Z`, ["Z"]],
    [`$g:[${rankedList}] Z`, ["Z"]],
  ]) {
    for (const word of words) {
      assert.match(routeOutcome([`%rule text ${body}`, "%conditions $a"], word), rejected, body);
    }
  }
  assert.match(routeOutcome([`%rule text [[${rankedList}]] Z`, "%conditions ¬$a"], "Z"), rankedTie);
});

test("omitted ranked lists reject inside a splice and a template", () => {
  for (const [rule, body] of [
    ["%rule text *r", `%rule r [${rankedList}] Z`],
    ["%rule text r(A)", "%rule r(@T) [({$a:@T | B} ≻ X)] Z"],
  ]) {
    const lines = [rule, body, "%conditions $a"];
    assert.equal(routeOutcome(lines, "AZ"), "ok");
    assert.match(routeOutcome(lines, "Z"), rejected);
  }
});

test("a single ranked binding still tests presence across all routes", () => {
  for (const [clause, accepted] of [["$a", ["AZ"]], ["¬$a", ["XZ", "Z"]]]) {
    for (const word of ["AZ", "XZ", "Z"]) {
      const actual = routeOutcome(["%rule text [($a:A ≻ X)] Z", `%conditions ${clause}`], word);
      if (accepted.includes(word)) assert.equal(actual, "ok", word);
      else assert.match(actual, rejected, word);
    }
  }
});

test("skipping two ranked lists does not bind a shared name twice", () => {
  const lines = [`%rule text [${rankedList}] Q [({$a:A | B} ≻ W)] Z`];
  assert.equal(routeOutcome(lines, "QZ"), "ok");
  assertFault(routeOutcome(lines, "AQAZ"), "a route binds $a twice", "AQAZ");
});

test("conditional pattern sets count lowered leaves", async t => {
  const names = ["Noun", "Pronoun", "Verb", "Adjective", "Adverb", "Article", "Preposition", "Conjunction", "Interjection"];
  const arms = names.map(t => `($INPUTS.has(${t}) ? #${t} | ∅)`);
  const limit = /^recognition refusal: grammar: .*p\.md:4:1: .*pattern constant within its operand limit/;
  const check = (parts, use = true, defs = [], over = false) => {
    const grammar = [...defs, "%const $WORD " + parts.join(" ∪ "), "%rule text $x:(Noun | Punct)",
      ...(use ? ["%conditions $x ≅ $WORD"] : [])];
    for (const text of "a!") {
      const actual = recognize(grammar, text, { tokens: tokens(text, { a: { Noun: true }, "!": { Punct: true } }) });
      if (over) assert.match(actual, limit);
      else if (use && text === "!") assert.match(actual, rejected);
      else assert.equal(actual, "ok");
    }
  };
  for (const [name, parts, use, defs, over] of [
    ["eight switches", arms.slice(0, 8)],
    ["nine switches", arms],
    ["nine unused", arms, false],
    ["nine named switches", names.map((_, i) => "$P" + i), true, arms.map((part, i) => "%const $P" + i + " " + part)],
    ["nine plain patterns", names.map(name => "#" + name)],
    ["nested operators and named empty", [`((${arms[0]} ∪ $E) ∩ $N) ∖ ${arms[1]}`], true, ["%const $E ∅", "%const $N #Noun"]],
    ["predecessor redefinition", ["$A"], true, ["%const $A #Noun", "%redefine-const $A $A ∪ ({} ? #Punct | ∅)"]],
    ["128 pairs", Array(128).fill(arms[0])],
    ["129 reached pairs", Array(129).fill(arms[0]), true, [], true],
    ["129 unused pairs", Array(129).fill(arms[0]), false],
  ]) {
    await t.test(name, () => check(parts, use, defs, over));
  }
});

test("a late predicate checks the actual type of an outer key", async t => {
  const fault = /^publication: grammar: .*p\.md:6:71: [=≠] requires comparable operands of one type/;
  for (const [comparison, expected, bag = 'person:"1"', op = "∧", early = false] of [
    ["$x'person ≠ 1", fault],
    ["$x'person = 1", fault],
    ["1 ≠ $x'person", /^publication: grammar: .*p\.md:6:63: ≠ requires comparable operands of one type/],
    [`$x'person = "1"`, "yes"],
    [`$x'person ≠ "1"`, "no"],
    ["$x'person = 1", fault, "person"],
    ["$x'person = 1", fault, "Other"],
    ["$x'person ≠ 1", "yes", undefined, "∨"],
    ["$x'person ≠ 1", /^recognition: grammar: .*p\.md:6:62: ≠ requires comparable operands of one type/, undefined, "∧", true],
  ]) {
    await t.test(`${early ? "early" : "late"} ${comparison} with ${bag} under ${op}`, () => {
      const q = `$x.parse(verb).any($u ↦ $u.has(Past) ${op} ${comparison})`;
      const grammar = ["%const $OUTPUTS {Seen}", "%rule text $x:word",
        early ? "%conditions " + q : `%emit ε{Seen,value:((${q}) ? "yes" | "no"),image:""}`,
        `%rule word "a" → {${bag}}`, '%rule verb "a" → {Past}'];
      if (expected instanceof RegExp) assert.match(recognize(grammar, "a"), expected);
      else {
        const result = parse(grammar, "a");
        assert.ok(result.ok, result.error?.message);
        assert.equal(result.stages.at(-1).output.find(t => t.props.has("Seen"))?.value, expected);
      }
    });
  }
});
