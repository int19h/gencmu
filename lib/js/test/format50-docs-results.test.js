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
    if (expected.values !== undefined) {
      assert.deepEqual(value.stages.at(-1).output.map(token => token.value), expected.values);
    }
    return;
  }
  assert.equal(value.error?.kind, expected.kind ?? expected, value.error?.message ?? JSON.stringify({ grammar, input }));
  assert.equal(failedPhase(events), expected.phase ?? null, value.error?.message);
  assert.equal(events.some(event => event.failed && event.refused), expected.refused ?? false);
  if (expected.message) assert.match(value.error.message, expected.message);
  if (expected.reason) assert.equal(value.error.reason, expected.reason);
  if (expected.reason === "elision-only") assert.equal(value.stages.at(-1).verdict, "unique");
  if (expected.token !== undefined) assert.equal(value.error.token, expected.token);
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

test("query roots read the marked child on the selected route", () => {
  const cases = [
    ["^A B", "ab", true], ["^A ε", "a", true], ["^A B …", "ab", true],
    ["A ^B", "ab", true, "K", { b: { K: true } }], ["A ^B", "ab", false],
    ["A B", "ab", false], ["^A<K> B", "ab", true], ["^A<Missing> B", "ab", false],
    ["^A B", "ab", true, "_L"],
    ["^A B | B ^A", "ab", true], ["^A B | B ^A", "ba", true],
    ["^B A | A ^B", "ab", true, "K", { b: { K: true } }],
    ["^A B | B A", "ab", true], ["t(A)", "a", true],
  ];
  for (const [body, input, passes, key, extra] of cases) {
    const text = [...input].map(() => "_").join(" ");
    const matchingRules = body === "t(A)" ? "\n%rule t(@V) @V" : "";
    for (const expression of [flags(body, key), anyKey(body, key)]) {
      const options = tokenOptions(input, extra);
      check(condition(text, expression) + matchingRules, input, passes ? "accept" : "rejected", options);
      check(outputs + publication(text, expression) + matchingRules, input, { output: [passes ? "yes" : "no"] }, options);
    }
  }
  const choice = "^A B | A ^B";
  const options = tokenOptions("ab", { a: { K: true }, b: { Z: true } });
  for (const key of ["K", "Z"]) {
    for (const expression of [flags(choice, key), anyKey(choice, key)]) {
      check(condition("_ _", expression), "ab", "accept", options);
      check(outputs + publication("_ _", expression), "ab", { output: ["yes"] }, options);
    }
  }
});

test("invalid primary coverage fails when its query route completes", () => {
  for (const [body, input, message] of [
    ["^A B | B A", "ba", /each route must have one primary or every route must have none$/u],
    ["^A ^B", "ab", /a route has more than one primary$/u],
  ]) {
    for (const expression of [flags(body), anyKey(body)]) {
      const options = tokenOptions(input);
      check(condition("_ _", expression), input, { kind: "grammar", phase: "recognition", message }, options);
      check(outputs + publication("_ _", expression), input, { kind: "grammar", phase: "publication", message }, options);
    }
  }
  for (const expression of [flags("^A B"), anyKey("^A B")]) {
    check(defaults + condition("_ _", expression), "ab", defaultRefusal("recognition"), tokenOptions("ab"));
    check(outputs + defaults + publication("_ _", expression), "ab", defaultRefusal("publication"), tokenOptions("ab"));
  }
});

test("a query primary supplies private keys to root predicates", () => {
  const writer = '\n%rule a "a" → {hidden:2}';
  const numeric = "$.parse(^a ε).any('hidden = 2)";
  for (const [expression, visible] of [
    [numeric, true], [anyKey("^a ε", "hidden"), true], [flags("^a ε", "hidden"), false],
  ]) {
    check(condition("_", expression) + writer, "a", visible ? "accept" : "rejected");
    check(outputs + publication("_", expression, ` %conditions ${numeric}`) + writer,
      "a", { output: [visible ? "yes" : "no"] });
  }
});

test("a synthetic terminal exposes its omitted leaf in reconstruction", () => {
  const start = '%elision-only\n%rule text "a" [+T="x"] | "a" ';
  const ambiguous = { kind: "ambiguous", reason: "elision-only" };
  for (const [expression, expected] of [
    ["$v'value = \"x\"", ambiguous], ["$v'value = \"\"", "accept"],
    ["$v ≅ #T<_Elided>", ambiguous], ["$v ≅ #T", ambiguous], ["$v ≅ #·_", ambiguous],
    ["$v.has(T)", ambiguous], ["¬$v.span", ambiguous], ["$v.span.tokens!'value.join() = \"\"", ambiguous],
  ]) {
    check(start + `$v:T %conditions ${expression}`, "a", expected);
  }
  for (const [terminal, expected] of [
    ['T="x"', ambiguous], ["T<_Elided>", ambiguous], ["T<¬_Elided>", "accept"], ['T≠"x"', "accept"],
  ]) {
    check(start + terminal, "a", expected);
  }
  const withRest = '%elision-only\n%rule text "a" [+T ≝ "x"] "b" | "a" ';
  for (const body of [
    'r<T> "b"\n%rule r T', '$v:T "b" %conditions $v\'image = ""',
    '[$v:T] "b" %conditions $v.any(\'value = "x")', '[+T "b"]',
    'T "b" %conditions $ ≅ #·⁅ "a" T="x" "b" ⁆',
  ]) {
    check(withRest + body, "ab", ambiguous);
  }
  check(withRest + 'r="x" "b"\n%rule r T', "ab",
    { kind: "grammar", message: /the value test on r has no proof that the value equals the join of its input/u });

  for (const [terminal, expression, expected] of [
    ["T", "$v'value = \"x\", $w'value = \"y\", $v ≅ $w", ambiguous],
    ["T", "$v ≅ $w", ambiguous], ["S", "$v ≅ $w", "accept"],
  ]) {
    const body = `"a" [+T ≝ "x"] [+${terminal} ≝ "y"] | "a" $v:T $w:${terminal}`;
    check("%elision-only\n" + condition(body, expression), "a", expected);
  }
  check(start + '$v:T %conditions $v\'value = "x"', "ax",
    { kind: "ambiguous", reason: "tie" }, tokenOptions("ax", { x: { T: true } }));
  check('%elision-only\n%rule text "a" [+T] | "a" $v:T %conditions $v\'value = ""', "a", ambiguous);
  check('%elision-only\n%rule text "a" [$v:+T="x"] %conditions ¬$v', "a", "accept");
  for (const [terminal, expected] of [['T="x"', "accept"], ['T=""', "rejected"], ["T<_Elided>", "accept"]]) {
    check(condition('"a" [+T="x"]', `$ ≅ #·⁅ "a" ${terminal} ⁆`), "a", expected);
  }
});

for (const value of ["x", "y"]) {
  test(`a rival restoration of U sees the saved value when tested against "${value}"`, () => {
    const grammar = [
      "%elision-only",
      "%rule text first | second",
      '%rule first "a" [+T] [+U ≝ "x"]',
      '%rule second "a" T [+U ≝ "y"]',
      `%conditions $ ≅ #·⁅ "a" T U="${value}" ⁆`,
    ].join("\n");
    const result = pipelineFor(grammar).parse("a");
    const main = result.stages.at(-1);
    assert.equal(main.verdict, "unique");
    if (value === "x") {
      assert.equal(result.error?.kind, "ambiguous");
      assert.equal(result.error.reason, "elision-only");
      const readings = main.readings.map(reading => {
        const rule = reading.children[0];
        const restored = rule.children.at(-1);
        return [rule.rule, restored.kind, restored.terminal, restored.default];
      });
      assert.deepEqual(readings, [["first", "elided", "U", "x"], ["second", "elided", "U", "x"]]);
    } else {
      assert.equal(result.ok, true, result.error?.message);
    }
  });
}

test("the loader checks gates in surviving written rules and constants", () => {
  const next = "\n%stage next\n%ambiguity-resolution greedy\n%features f\n";
  const load = { load: /p\.md:\d+:1: stage next: stage main tests local feature f$/u };
  for (const body of [
    'f? "a"', '^"a" → {f? K}', '→ {f? K} | ^"a"', '^"a" → {k:{f? K}}',
    '^"a" → {k:[f? "a"]}', "$x:_ %emit f? $x{}", "$x:_ %emit $x{f? K}",
    '_ %warning ([f? "x"].join())', "_ %conditions ¬{f? K}", "_\n%const $C {f? K}",
    '_ %emit ε{value:image:"a",k:[f? "q"]}', "_ → {z:[{f? K}]}",
  ]) {
    check(outputs + `%rule text ${body}` + next + "%rule text [_]", "a", load);
  }
  for (const grammar of [
    '%rule text "b"\n%extend-rule text "a" → {f? K}',
    '%rule text q("a")\n%rule q(@T) @T → {f? K}',
    '%rule text q("a")\n%rule q(@T) @T\n%redefine-rule q("a") "a" → {f? K}',
    '%include "i.md"',
  ]) {
    check(outputs + grammar + next + "%rule text [_]", "a", load);
  }
  const usingGate = outputs + '%rule text ^"a" → {f? K} %emit' + next + "%rule text _";
  for (const options of [{ until: "main" }, { features: ["f"] }, { withoutFeatures: ["f"] }]) {
    check(usingGate, "a", load, options);
  }
  check(outputs + "%rule text ^_ → {f? A,g? B} %emit" + next.replace("%features f", "%features g f") + "%rule text _",
    "a", { load: /stage main tests local feature g$/u });
  for (const [diagnostic, wording] of [["warning", "feature"], ["error", "name"]]) {
    const writer = "%rule text ^f → {f? K}";
    const declaration = `%rule f "a" %${diagnostic} "message"`;
    const load = new RegExp(`the ${wording} f is used both as ${diagnostic} and gate$`, "u");
    for (const grammar of [`${writer}\n${declaration}`, `${declaration}\n${writer}`]) {
      check(grammar, "a", { load });
    }
  }
  const replaced = "%rule text _ → {f? K}\n%redefine-rule text _";
  check(outputs + replaced + next + "%rule text [_]", "a", "accept");
  check(outputs + replaced + next + "%rule text ε", "a", "accept");
  check(outputs + "%rule text _ → {f? K}\n%redefine-stage main\n%ambiguity-resolution greedy\n" +
    outputs + "%rule text _" + next + "%rule text [_]", "a", "accept");
  check('%features f\n%features f\n%rule text f? "a"', "a", "accept");
  check("%const $OUTPUTS {K}\n%rule text ^_ → {f? K} %emit" + next.replace("%features f\n", "") + "%rule text K",
    "a", "accept", { features: ["f"] });
});

test("feature conditions classify strings without reading stage gates", () => {
  const feature = expression => `%features f %conditions ${expression}\n%rule text f? _`;
  const skip = expression => feature(`$.source-text = "a" ∨ ${expression}`);
  for (const grammar of [
    skip('{A:"b"}.classify($.source-text).has(A)'),
    '%const $F $s ↦ {A:"b"}.classify($s)\n' + skip("$F($.source-text).has(A)"),
  ]) {
    check(grammar, "a", "accept");
    check(grammar, "b", "accept");
  }
  for (const grammar of [
    '%const $L {A:"a",B:{A}}\n' + feature("$L.classify($.source-text).has(B)"),
    '%const $C $x ↦ {A:$x}.classify("a")\n' + feature("$C($.source-text).has(A)"),
  ]) {
    check(grammar, "a", "accept");
    check(grammar, "b", "rejected");
  }
  const gated = skip('{f? A:"b"}.classify($.source-text).has(A)');
  check(gated, "a", "accept");
  check(gated, "b", { kind: "grammar", message: /a %features condition cannot read the gate f of its own stage$/u });
  const bare = '{A}.classify("a")';
  check(skip(bare), "a", "accept");
  for (const [grammar, input] of [[feature(bare), "a"], [skip(bare), "b"]]) {
    check(grammar, input, { kind: "grammar", message: /p\.md:4:\d+: .*effective classifier entry cannot be bare$/u });
  }
  check('%features f %conditions {A:"a"}.classify($.source-text).has(A)\n%rule text _',
    "a", "feature-conflict", { withoutFeatures: ["f"] });
  for (const expression of ["$.onward", "$.first-token.starts-input", "$.ends-input"]) {
    const grammar = skip(expression);
    check(grammar, "a", "accept");
    check(grammar, "b", { kind: "grammar", message: /a %features condition cannot use \.(?:onward|starts-input|ends-input)$/u });
  }
});

test("cycles in terminal operands fail only when a reader reaches them", () => {
  const cycle = "%const $X $Y\n%const $Y $X\n";
  const closesX = { kind: "grammar", phase: "recognition", message: /p\.md:5:11: a cycle of constants reaches \$X$/u };
  const closesY = { kind: "grammar", phase: "recognition", message: /p\.md:4:11: a cycle of constants reaches \$Y$/u };
  for (const operand of ["$X", '$X.."z"', "_=$X", "_≠$X", "_<$X>", "_<¬$X>", '"a"..$Y']) {
    const grammar = cycle + `%rule text "a" | "b" ${operand}`;
    check(grammar, "a", "accept");
    check(grammar, "b", "rejected");
    check(grammar, "bc", operand.endsWith("$Y") ? closesY : closesX);
  }
  for (const operand of ["[+T ≝ $X]", "[+T<U> ≝ $X]"]) {
    const grammar = cycle + `%rule text "a" | "b" ${operand}`;
    check(grammar, "a", "accept");
    check(grammar, "b", closesX);
  }
  for (const head of ["[+T<$X>]", "[+T=$X]", "[+T≠$X]", '[+T<$X> ≝ "x"]']) {
    const grammar = cycle + `%rule text "a" ${head} | "b"`;
    check(grammar, "a", closesX);
    check(grammar, "b", "accept");
  }
  for (const body of [
    '"a" | off? "b" $X', '"a"\n%rule unused $X', "_ | A=$X", "_ | _<No>=$X", "_ | _<No>≠$X",
  ]) {
    check(cycle + `%rule text ${body}`, "a", "accept");
  }
  check('%const $X "a"\n%redefine-const $X $X\n%rule text $X', "a", "accept");
  for (const body of ['"a" | "b" t($X)\n%rule t(@X) @X', '"a" | "b" r=$X\n%rule r "c"']) {
    const grammar = cycle + `%rule text ${body}`;
    check(grammar, "a", "accept");
    check(grammar, "bc", closesX);
  }
  check(cycle + '%rule text "a" | $X', "a", closesX);
  check("%const $X $X\n%rule text _", "a", { load: /\$X calls itself, a cycle of constants$/u });
});

test("omitted heads check their defaults and report a bad operand", () => {
  const head = '%const $X "x"\n%rule text "a" ';
  check(head + "[+T=$X]", "a", "accept");
  check(head + "[+T<$X>]", "a", "rejected");
  check(head + '[+T<$X> ≝ "x"]', "a", {
    kind: "grammar", phase: "recognition", message: /a default fails its head test$/u,
  });
  check('%const $B {K} ++ "a"\n%rule text "a" [+T=$B]', "a", {
    kind: "grammar", phase: "recognition", message: /an operand of concatenation is of type bag/u,
  });
});

test("stored terms simplify presence guards on the selected proof", () => {
  const writer = '\n%rule a "a" → {R} | "c"';
  const all = "$v.all($i ↦ $i.has(R))";
  const standard = `\n%rule t [$v:a] "b" → {Good,value:(${all} ? "p" | "q")}` + writer;
  const emit = '%rule text $x:t\n%emit ε{value:$x\'value,image:"s"}';
  const readValue = condition("$x:t", '$x\'value = "p"');
  for (const input of ["b", "ab", "cb"]) {
    check(outputs + emit + standard, input, { output: ["s"], values: [input === "cb" ? "q" : "p"] });
    check(condition("$x:t", "$x.has(Good)") + standard, input, "accept");
    for (const text of [readValue, '%rule text t="p"']) {
      check(text + standard, input, {
        kind: "grammar", phase: "recognition",
        message: /has no proof that the value equals the join of its input/u,
      });
    }
  }
  for (const term of [`(${all} ? "ab" | "cb")`, `(${all} ? "a" | "c") ++ "b"`]) {
    const grammar = `%rule text t="ab"\n%rule t [$v:a] "b" → {Good,value:${term}}` + writer;
    check(grammar, "ab", "accept");
    check(grammar, "cb", { kind: "rejected", token: 2 });
  }
  const some = '%rule text t="b"\n%rule t [$v:a] "b" → {Good,value:($v.any($i ↦ $i.has(R)) ? "ab" | "b")}' + writer;
  check(some, "b", "accept");
  check(some, "ab", { kind: "rejected", token: 2 });
  const splat = '%const $PACK $x ↦ {value:($x ? "ab" | "cb")}\n%rule text t="ab"\n' +
    `%rule t [$v:a] "b" → {Good,*$PACK(${all})}` + writer;
  check(splat, "ab", "accept");
  check(splat, "cb", { kind: "rejected", token: 2 });
  for (const input of ["b", "ab", "cb", "acb"]) {
    check(outputs + emit + standard.replace("[$v:a]", "[{$v:a}]"), input,
      { output: ["s"], values: [input.endsWith("cb") ? "q" : "p"] });
  }
  const keyed = condition("$x:t", '$x\'K = "pz"') +
    '\n%rule t [$v:a] "b" → {Good,K:($v ? "p" | "q") ++ "z"}' + writer;
  check(keyed, "b", { kind: "rejected", token: 1 });
  check(keyed, "ab", "accept");
  check(keyed, "cb", "accept");

  const joined = '"x" ++ ($v ? "a" | "b")';
  for (const grammar of [
    '%const $T {A:"xa"}\n' + condition('[$v:"a"] $w:"b"', `$T.classify(${joined})`),
    condition('[$v:"a"] "b"', `(${joined}) = "xa"`),
    condition('[$v:"a"] {$w:"b"}', `$w.all($i ↦ (${joined}) = "xa")`),
  ]) {
    check(grammar, "ab", "accept");
    check(grammar, "b", { kind: "rejected", token: 0 });
  }
  check(condition('[$v:"a"] {$w:"b"}', `$w.all($i ↦ (${joined}) = "xa")`), "abb", "accept");
  const query = condition('[$v:"a"] $s:rest', "$s.parse(q)") + '\n%rule rest {"b" | "c"}\n' +
    '%rule q [$v:"c"] "b" %conditions ("y" ++ ($v ? "c" | "d")) = "yd"';
  check(query, "ab", "accept");
  check(query, "b", "accept");
  check(query, "acb", { kind: "rejected", token: 3 });
  check(query, "cb", { kind: "rejected", token: 2 });
});
