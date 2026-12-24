// The version of a constant in an expression that leaves the constant
// (docs/notation.md, "Constants", and docs/engine.md, "Identity and names").
// Inside version k, the name of the constant selects version k − 1. A
// template argument, a classifier and a walk of written values each read the
// expression in another place, where the name selects the final version.
// Each case writes the earlier version as $T and as an alias of its value.
import { test } from "node:test";
import assert from "node:assert/strict";
import { audit } from "../src/diagnostics.js";
import { loaderForNotation } from "../src/node.js";

const loader = loaderForNotation(50);
const seen = 'ε{Seen, value:image:"s"}';
/** @param {string[]} lines */
const load = lines => loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The outcome of a pipeline on "a": the number of tokens that it publishes,
 * or the kind and the message of its error.
 * @param {any} pipeline
 */
function outcome(pipeline) {
  const result = pipeline.parse("a");
  return result.ok ? result.stages.at(-1).output.length : `${result.error.kind}: ${result.error.message}`;
}

/** The instances of the last stage: the public name and the key of each. @param {any} pipeline */
const instances = pipeline => pipeline.stages.at(-1).probe.instances.map((/** @type {any} */ instance) => [instance.name ?? instance.canonical, instance.key]);

/**
 * A stage whose rule text reads $T of a node r, in recognition or in the
 * emission.
 * @param {string} phase
 * @param {string} name $T or the alias $Old
 * @param {string} value the first version
 * @param {(name: string) => string} body the final version of $T, a function of $n
 * @param {string[]} rules
 */
const stage = (phase, name, value, body, rules) => [
  `%const $T ${value}`, `%const $Old ${value}`, `%redefine-const $T $n ↦ ${body(name)}`,
  "%rule text $x:r", ...(phase === "recognition" ? ["%conditions $T($x)", `%emit ${seen}`] : [`%emit ($T($x))? ${seen}`]), ...rules];

const holds = "$n ↦ $n.has(One)";
const chosen = (/** @type {string} */ name) => `$n.has(Two) ∨ ($n.has(K) ∧ $n.parse(w(= (${name}({Two}) ? "z" | "a"))))`;
const leaf = ['%rule r l → {K, value:"a"}', '%rule l "a" → {R, value:"a"}', '%rule q "b"'];

/** @type {[string, string, (name: string) => string, string[]][]} */
const actuals = [
  ["a string in a value test", holds, chosen, ["%rule w(@S) l=@S"]],
  ["a string that the body forwards", holds, chosen, ["%rule w(@S) u(@S)", "%rule u(@S) l=@S"]],
  ["a string in a nested call", holds, name => `$n.has(Two) ∨ $n.parse(w(u(= (${name}({Two}) ? "z" | "a"))))`, ["%rule w(@S) @S", "%rule u(@S) l=@S"]],
  ["a key set in a requirement", holds, name => `$n.has(Two) ∨ $n.parse(w(= (${name}({Two}) ? {Z} | {R})))`, ["%rule w(@S) l<@S>"]],
  ["a pattern in a comparison", holds, name => `$n.has(Two) ∨ $n.parse(w(= (${name}({Two}) ? #q | #l)))`, ["%rule w(@S) $y:l", "%conditions $y ≅ @S"]],
  ["a function", holds, name => `$n.has(Two) ∨ $n.parse(w(= ${name}))`, ["%rule w(@S) $y:l", "%conditions [{One}].any(@S)"]],
  ["a call in the body of a function", holds, name => `$n.has(Two) ∨ $n.parse(w(= $i ↦ ¬${name}($i)))`, ["%rule w(@S) $y:l", "%conditions [{Two}].any(@S)"]],
  ["a table that the template classifies by", '{Q:["a"]}', name => `$n.parse(w(= ${name}))`, ["%rule w(@S) $y:l", "%conditions @S.classify($y'value).has(Q)"]],
  ["a table in the term of the template", '{Q:["a"]}', name => `$n.parse(w(= ${name})).any($m ↦ $m.has(Q))`, ["%rule w(@S) $y:l → {*@S.classify($y'value)}"]],
];

for (const [what, value, body, rules] of actuals) {
  for (const phase of ["recognition", "the emission"]) {
    test(`a template argument keeps the earlier version of the constant around it: ${what}, in ${phase}`, () => {
      assert.equal(outcome(load(stage(phase, "$Old", value, body, [...rules, ...leaf]))), 1);
      assert.equal(outcome(load(stage(phase, "$T", value, body, [...rules, ...leaf]))), 1);
    });
  }
}

test("the key and the canonical name of an instance hold the version", () => {
  const called = load(stage("recognition", "$T", holds, chosen, ["%rule w(@S) l=@S", ...leaf]));
  assert.deepEqual(instances(called), [['w(= ($T@0({Two}) ? "z" | "a"))',
    '{"args":[{"expression":{"else":{"string":"a"},"if":{"apply":"T@0","arg":{"bag":[{"gates":[],"key":"Two","kind":"bare"}]}},"then":{"string":"z"}}}],"call":"w"}']]);
  const read = load(stage("recognition", "$T", holds, name => `$n.parse(w(= ${name}))`, ["%rule w(@S) $y:l", "%conditions [{One}].any(@S)", ...leaf]));
  assert.deepEqual(instances(read), [["w(= $T@0)", '{"args":[{"expression":{"const":"T@0"}}],"call":"w"}']]);
  const names = (/** @type {string} */ value, /** @type {string} */ argument, /** @type {string[]} */ rules) =>
    instances(load(stage("the emission", "$T", value, name => `$n.parse(w(${argument.replace("$T", () => name)}))`, [...rules, ...leaf])));
  assert.deepEqual(names('"a"', "$T", ["%rule w(@S) @S"]), [["w($T@0)", '{"args":[{"literal":{"const":"T@0"}}],"call":"w"}']]);
  assert.deepEqual(names("#l", "= #$T", ["%rule w(@S) $y:l", "%conditions $y ≅ @S"]), [["w(= #$T@0)", '{"args":[{"expression":{"pattern":{"constant":"T@0"}}}],"call":"w"}']]);
});

test("each version names its own predecessor, and a rule names the final version", () => {
  // Version 1 holds of a node with One through version 0, and version 2
  // holds of a node with Two through version 1.
  const pipeline = load(["%const $T $n ↦ $n.has(One)",
    '%redefine-const $T $n ↦ $n.has(Two) ∨ ($n.has(K) ∧ $n.parse(w(= ($T({Two}) ? "z" | "a"))))',
    '%redefine-const $T $n ↦ $n.has(Three) ∨ ($n.has(K) ∧ $T($n) ∧ $n.parse(w(= ($T({Two}) ? "a" | "z"))))',
    '%rule text $x:r [w(= ($T({Two}) ? "z" | "b"))]', "%conditions $T($x)", `%emit ${seen}`,
    '%rule w(@S) l=@S', ...leaf]);
  assert.equal(outcome(pipeline), 1);
  assert.deepEqual(instances(pipeline).map(([name]) => name).sort(),
    ['w(= ($T({Two}) ? "z" | "b"))', 'w(= ($T@0({Two}) ? "z" | "a"))', 'w(= ($T@1({Two}) ? "a" | "z"))']);
});

/** @type {[string, string][]} */
const forwarded = [["the name alone", "= $T"], ["a call in the body of a function", "= $i ↦ $T($i)"], ["the guard of a branch", "= $i ↦ ($T($i) ? $i.has(X) | $i.has(Never))"]];
for (const [what, argument] of forwarded) {
  for (const phase of ["recognition", "the emission"]) {
    test(`the third version reads the second one and not the first or its own: ${what}, in ${phase}`, () => {
      // Only version 1 holds of {Two}, so only the last version accepts it.
      const accepted = ["One", "Two", "Three"].filter(tag => {
        const call = `$n.parse(w(${argument.replace("X", tag)}))`;
        const pipeline = load(["%const $T $n ↦ $n.has(One)",
          `%redefine-const $T $n ↦ $n.has(Two) ∨ ($n.has(K) ∧ ${call})`, `%redefine-const $T $n ↦ $n.has(Three) ∨ ($n.has(K) ∧ ${call})`,
          "%rule text $x:r", ...(phase === "recognition" ? ["%conditions $T($x)", `%emit ${seen}`] : [`%emit ($T($x))? ${seen}`]),
          "%rule w(@S) $y:l", `%conditions [{${tag}}].any(@S)`, ...leaf]);
        return outcome(pipeline) === 1;
      });
      assert.deepEqual(accepted, ["Two"]);
    });
  }
}

test("the same written argument in a constant and in a rule names two instances", () => {
  // The first version gives "a" and the final version gives "z", so an exact
  // edit of the instance in the rule leaves the instance in the constant.
  const pipeline = load([...stage("recognition", "$T", holds, chosen, ["%rule w(@S) l=@S", ...leaf]),
    '%rule other w(= ($T({Two}) ? "z" | "a"))', '%redefine-rule w(= ($T({Two}) ? "z" | "a")) q']);
  assert.deepEqual(instances(pipeline).map(([name]) => name).sort(), ['w(= ($T({Two}) ? "z" | "a"))', 'w(= ($T@0({Two}) ? "z" | "a"))']);
  assert.equal(outcome(pipeline), 1);
});

test("an argument outside its own constant keeps the name alone", () => {
  const pipeline = load(['%const $S "z"', '%redefine-const $S "a"', "%const $F $n ↦ $n.parse(w(= $S))",
    "%rule text $x:r", "%conditions $F($x)", `%emit ${seen}`, "%rule w(@S) l=@S", ...leaf]);
  assert.deepEqual(instances(pipeline).map(([name]) => name), ["w(= $S)"]);
  assert.equal(outcome(pipeline), 1);
});

test("the notation does not read the written version of a name", () => {
  assert.throws(() => load(['%const $T "a"', "%rule text l=$T@0", '%rule l "a"']), /p\.md:6:/);
});

/** @type {[string, string, (name: string) => string, string][]} */
const refused = [
  ["a value test", '"a"', name => `$n.parse(w(l=${name}))`, "%rule w(@S) @S"],
  ["a requirement", "{R}", name => `$n.parse(w(l<${name}>))`, "%rule w(@S) @S"],
  ["a value test of the query itself", '"a"', name => `$n.parse(l=${name})`, "%rule w(@S) @S"],
  ["a terminal of the query itself", '"a"', name => `$n.parse(${name})`, "%rule w(@S) @S"],
  ["a requirement of the query itself", "{R}", name => `$n.parse(l<${name}>)`, "%rule w(@S) @S"],
  ["a pattern atom", "#l", name => `$n.parse(w(= #${name}))`, "%rule w(@S) $y:l\n%conditions $y ≅ @S"],
];
for (const phase of ["recognition", "the emission"]) {
  for (const [what, value, body, rule] of refused) {
    test(`a query refuses the read of an earlier version in ${what} with the name of the constant, in ${phase}`, () => {
      const lines = [...rule.split("\n"), ...leaf];
      assert.equal(outcome(load(stage(phase, "$Old", value, body, lines))), 1);
      assert.match(String(outcome(load(stage(phase, "$T", value, body, lines)))),
        /^grammar: .*the format 50 recognizer cannot yet read an earlier version of the constant \$T in this place$/);
    });
  }
}

// A function can return a forest to a caller that writes the predicate. The
// predicate then stands outside the function, where the name selects the
// final version. The parse publishes nothing in place of a wrong answer.
test("a predicate of the caller on the result of a query in a function is refused in the emission", () => {
  const pipeline = load(["%const $NEXT $n ↦ $n.has(R)", "%redefine-const $NEXT $n ↦ $n.following-tokens.parse(l …)",
    "%rule text $x:anchor l [l]", `%emit ($NEXT($x).any($m ↦ $NEXT($m)))? ${seen}`,
    '%rule anchor "x"', '%rule l "a" → {R} | "b" → {S}']);
  for (const text of ["xa", "xb", "xaa", "xba"]) {
    const result = pipeline.parse(text);
    assert.equal(result.ok, false, text);
    assert.equal(result.error.kind, "grammar", text);
    assert.match(result.error.message, /the format 50 recognizer cannot yet read a root of a forest through \$m here$/, text);
    assert.deepEqual(result.stages.flatMap((/** @type {any} */ stage) => stage.output ?? []), [], text);
  }
});

for (const phase of ["recognition", "the emission"]) {
  for (const [what, table, sign] of [["a table with the class", '{Q:["a"]}', ""], ["a table without the class", '{Q:["b"]}', "¬"]]) {
    test(`a classification by the earlier version reads that table: ${what}, in ${phase}`, () => {
      for (const name of ["$Old", "$T"]) {
        assert.equal(outcome(load(stage(phase, name, table, read => `${sign}${read}.classify($n'value).has(Q)`, ['%rule r "a" → {K, value:"a"}']))), 1, name);
      }
    });
  }
}

test("a classification by a version that is no bag names the constant without the version", () => {
  const lines = stage("recognition", "$T", '"a"', name => `${name}.classify($n'value).has(Q)`, ['%rule r "a" → {K, value:"a"}']);
  assert.match(String(outcome(load(lines))), /^grammar: .*\$T is not a bag, so it cannot classify$/);
});

// A constant that extends its own earlier version. Each walk of the written
// value reads the earlier version at the splat.
/** @type {[string, (name: string) => string[]][]} */
const extended = [
  ["a list in the guard of an entry", name => ['%const $T ["a"]', '%const $Old ["a"]', `%redefine-const $T [*${name}, "b"]`,
    "%rule text $x:r", "%conditions $x'k = \"a\"", `%emit ${seen}`, "%rule r $y:l → {$y'value ∈ $T? k:$y'value}"]],
  ["a table whose classes a term takes", name => ['%const $T {Q:["a"]}', '%const $Old {Q:["a"]}', `%redefine-const $T {*${name}, W:["b"]}`,
    "%rule text $x:r", "%conditions $x'value = \"a\" ∧ $x.has(Q)", `%emit ${seen}`, "%rule r $y:l → {value:\"a\", *$T.classify($y'value)}"]],
  ["a bag after the value of a root", name => ["%const $T {W}", "%const $Old {W}", `%redefine-const $T {*${name}, Z}`,
    "%rule text $x:l", "%conditions $x.parse(r).any($m ↦ $m'value = \"a\")", `%emit ${seen}`, "%rule r $y:l → {value:\"a\", *$T}"]],
];
for (const [what, lines] of extended) {
  test(`a constant can extend its earlier version: ${what}`, () => {
    for (const name of ["$Old", "$T"]) assert.equal(outcome(load([...lines(name), '%rule l "a" → {R, value:"a"}'])), 1, name);
  });
}

test("a list that extends its earlier version holds the items of both versions", () => {
  // A second alternative reads "b", which only the later version holds, and
  // "c" is in neither version.
  for (const name of ["$Old", "$T"]) {
    const pipeline = load([...extended[0][1](name).map(line => line.replace("$x'k = \"a\"", "$x.has(k)")),
      '%rule l "a" → {R, value:"a"} | "b" → {R, value:"b"} | "c" → {R, value:"c"}']);
    assert.deepEqual(["a", "b", "c"].map(text => pipeline.parse(text).ok), [true, true, false], name);
  }
});

test("a cycle of lists in the guard of an entry loads, and its read fails", () => {
  const pipeline = load(["%const $T [*$V]", "%const $V [*$T]", "%rule text $x:r", "%conditions $x.has(k)", `%emit ${seen}`,
    "%rule r $y:l → {$y'value ∈ $T? k:$y'value}", '%rule l "a" → {R, value:"a"}']);
  assert.match(String(outcome(pipeline)), /^grammar: .*a cycle of constants reaches \$[TV]$/);
});

test("the audit follows a table of an earlier version into a template", () => {
  const notes = (/** @type {string} */ name) => audit(load(['%const $T {*$TABLE}', '%const $Old {*$TABLE}', "%const $TABLE {Q: {Missing}}",
    `%redefine-const $T $n ↦ $n.parse(w(= ${name}))`, "%rule text $x:r", "%conditions $T($x)", `%emit ${seen}`,
    "%rule w(@S) $y:l", "%conditions @S.classify($y'value).has(Q)", ...leaf])).flatMap(stage => stage.notes50 ?? []).map((/** @type {any} */ note) => note.name);
  assert.deepEqual(notes("$Old"), ["Missing"]);
  assert.deepEqual(notes("$T"), ["Missing"]);
});
