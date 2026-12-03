// Unit tests of the format 50 engine that the shared cases do not cover.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { nodeBrackets50 } from "../src/format50/render.js";

const loaders = loaderForNotation(50);

/** @param {string[]} lines */
function pipelineOf(lines) {
  return loaders.loadPipelineSources({ "p.md": ["```jbogenbau", ...lines, "```", ""].join("\n") }, "p.md");
}

/** @param {{text: string, props: object}[]} tokens */
function supplied(tokens) {
  return tokens.map((token, index) => ({ ...token, span: [index, index + 1], source: [index * 2, index * 2 + 1] }));
}

const A = { text: "a", props: { A: true } };
const EMPTY_T = { text: "t", props: { T: true, value: "" } };

test("an omitted-only head does not take a written token with an empty value", () => {
  const omitted = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text [+T<_Elided>] A"]);
  const written = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text [+T=\"\"] A"]);
  // With no T token, both heads stand for an omitted T.
  for (const pipeline of [omitted, written]) {
    const result = pipeline.parse("a", { tokens: supplied([A]) });
    assert.equal(result.ok, true);
  }
  // A written T with an empty value is not an omission.
  const rejected = omitted.parse("t a", { tokens: supplied([EMPTY_T, A]) });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.error.kind, "rejected");
  const accepted = written.parse("t a", { tokens: supplied([EMPTY_T, A]) });
  assert.equal(accepted.ok, true);
});

test("a long left-recursive run keeps the host stack and the copying bounded", () => {
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}",
    "%const $OUTPUTS {}", "%rule text $r:run → {image: value: $r'value}", "%emit", "%rule run A | run A"]);
  const size = 20000;
  const tokens = Array.from({ length: size }, () => A);
  const result = pipeline.parse(tokens.map(token => token.text).join(" "), { tokens: supplied(tokens) });
  assert.equal(result.ok, true);
  const value = result.stages[0].output[0].props.value("value");
  assert.equal(value.length, size);
  assert.equal(/^a*$/.test(value), true);
});

test("a neighbor test after the choice of a parse reads the chosen reading", () => {
  const flags = (/** @type {string} */ guard) => {
    const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {F}", "%rule text w w",
      `%rule w $t:A → {image: value: $t'value, ${guard}? F}`, "%emit"]);
    const result = pipeline.parse("a a", { tokens: supplied([A, A]) });
    assert.equal(result.ok, true);
    return result.stages[0].output.map((/** @type {any} */ token) => token.props.has("F"));
  };
  assert.deepEqual(flags("$.followed-by(w)"), [true, false]);
  assert.deepEqual(flags("$.preceded-by(w)"), [false, true]);
  assert.deepEqual(flags("$.followed-by(A)"), [true, false]);
});

test("$INPUTS of the first stage is the supported Unicode registry and the supplied user keys", () => {
  const holds = (/** @type {string} */ rule, /** @type {string} */ key, /** @type {any} */ options) => pipelineOf(["%stage main",
    "%ambiguity-resolution greedy", `%rule text ${rule}`, `%conditions $INPUTS'${key}`]).parse("a", options).ok;
  // Latin text still offers the Cyrillic membership.
  assert.equal(holds("_Script_Latin", "_Script_Cyrillic"), true);
  assert.equal(holds("_Script_Latin", "Foo"), false);
  const tokens = supplied([{ text: "a", props: { A: true, Foo: true } }]);
  assert.equal(holds("A", "Foo", { tokens }), true);
  assert.equal(holds("A", "_Script_Cyrillic", { tokens }), true);
});

test("a report that meets no token goes to the nearest emission that yields one", () => {
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}",
    "%const $OUTPUTS {}", "%rule text a b", "%rule a $y:A inner", "%emit $y{}", "%rule inner A %error \"boom\"", "%rule b A", "%emit"]);
  const result = pipeline.parse("a a a", { tokens: supplied([A, A, A]) });
  assert.equal(result.error.kind, "reported");
  const output = JSON.parse(loaders.resultJson(result)).stages[0].output;
  // The token of a, not the first token after the report, owns it.
  assert.deepEqual(output.map((/** @type {any} */ token) => [token.span, (token.errors ?? []).length]), [[[0, 1], 1], [[2, 3], 0]]);
});

test("a structural comparison of two captures runs after the choice of a parse", () => {
  const B = { text: "b", props: { B: true } };
  const flag = (/** @type {string} */ op, /** @type {any[]} */ input) => {
    const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy",
      "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}",
      "%const $OUTPUTS {Same}", "%rule text $x:a $y:a", "%emit ${(($x " + op + " $y))? Same}", "%rule a A | B"]);
    const result = pipeline.parse(input.map(token => token.text).join(" "), { tokens: supplied(input) });
    assert.equal(result.ok, true);
    return result.stages[0].output[0].props.has("Same");
  };
  // The comparison reads structure, so two nodes over A are alike.
  assert.equal(flag("≅", [A, A]), true);
  assert.equal(flag("≅", [A, B]), false);
  assert.equal(flag("≇", [A, B]), true);
});

test("a late structural comparison with a pattern uses the pattern that the recognizer compiled", () => {
  const flag = (/** @type {string} */ right, /** @type {string[]} */ extra = []) => {
    const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", ...extra, "%const $OUTPUTS {X}", "%rule text A",
      "%emit ${(($ ≅ " + right + "))? X}"]);
    const result = pipeline.parse("a", { tokens: supplied([A]) });
    assert.equal(result.ok, true);
    return result.stages[0].output[0].props.has("X");
  };
  assert.equal(flag("#A"), true);
  assert.equal(flag("#B"), false);
  assert.equal(flag("(#A ∖ ∅)"), true);
  assert.equal(flag("(#A ∩ ∅)"), false);
  assert.equal(flag("∅"), false);
  assert.equal(flag("$P", ["%const $P #A ∪ #B"]), true);
});

test("a wrapper of a decorated word of an earlier stage shows the word's satellites", () => {
  const defaults = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}";
  const pipeline = pipelineOf(["%stage a", "%ambiguity-resolution greedy", defaults, "%const $OUTPUTS {W}", "%rule text {item}",
    "%rule item ^word mark", "%emit", "%rule word W", "%emit", "%rule mark U", "%emit",
    "%stage b", "%ambiguity-resolution greedy", defaults, "%const $OUTPUTS {}", "%rule text {wrap}", "%rule wrap ^W", "%emit"]);
  const result = pipeline.parse("w u", { tokens: supplied([{ text: "w", props: { W: true } }, { text: "u", props: { U: true } }]) });
  assert.equal(result.ok, true);
  const stages = JSON.parse(loaders.resultJson(result)).stages;
  const item = stages[0].nodes.find((/** @type {any} */ node) => node.rule === "item");
  assert.equal(item.face.parts.length, 2);
  // The wrapper has no satellite of its own, so its one part is its primary,
  // which leads to the decorated face of stage a.
  const wrap = stages[1].nodes.find((/** @type {any} */ node) => node.rule === "wrap");
  assert.equal(wrap.face.parts.length, 1);
  assert.equal(wrap.face.primaryIndex, 0);
  assert.deepEqual(wrap.face.core, item.face.core);
});

test("a pattern constant can be a set of patterns and constants", () => {
  const flag = (/** @type {string[]} */ constants) => {
    const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", ...constants, "%const $OUTPUTS {X}", "%rule text A",
      "%emit ${(($ ≅ $P))? X}"]);
    const result = pipeline.parse("a", { tokens: supplied([A]) });
    assert.equal(result.ok, true);
    return result.stages[0].output[0].props.has("X");
  };
  // Each form gives the same pattern as one pattern literal.
  assert.equal(flag(["%const $Q #B", "%const $P #A ∪ $Q"]), true);
  assert.equal(flag(["%const $Q #A", "%const $P #A ∖ $Q"]), false);
  assert.equal(flag(["%const $P #(A ∖ B)"]), true);
});

test("a winning bare value or image fails where the stage publishes it, and so does a token that a deletion leaves without one", () => {
  const published = (/** @type {string[]} */ lines) => {
    const result = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines]).parse("a", { tokens: supplied([A]) });
    return result.ok ? "ok" : result.error.message;
  };
  assert.equal(published(["%rule text A → {value}", "%emit"]), "p.md:5:17: a value or image needs a string");
  assert.equal(published(["%rule text A → {image}", "%emit"]), "p.md:5:17: a value or image needs a string");
  // A published token has both strings. A node that the stage does not
  // publish can lack one (docs/notation.md, "Stage interfaces").
  assert.equal(published(["%rule text A → {value: \"x\", ¬value}", "%emit"]), "p.md:5:29: the token of text can have no value");
  assert.equal(published(["%rule text w", "%rule w A → {value: \"x\", ¬value}"]), "ok");
  // A braced item starts with the strings of its part, where present.
  assert.equal(published(["%rule text A → {image: \"i\"}", "%emit $ {k}"]), "p.md:6:7: the token of text can have no value");
  assert.equal(published(["%rule text A → {image: \"i\"}", "%emit $ {value: \"v\"}"]), "ok");
});

test("verbatim text extends each side through uncovered source, and two spans cannot claim the same text", () => {
  const image = (/** @type {string} */ text, /** @type {any[]} */ tokens, /** @type {string[]} */ rules) => {
    const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...rules]);
    const result = pipeline.parse(text, { tokens });
    if (!result.ok) return result.error.message;
    return result.stages[0].output.map((/** @type {any} */ token) => token.props.value("image")).join("|");
  };
  const a = { text: "a", props: { A: true }, span: [0, 1] };
  const word = ["%rule text {word}", "%rule word $t:A → {image: value: $t.span.verbatim-text}", "%emit"];
  // Both edges of one span, then the left edge alone.
  assert.equal(image(",a,", [{ ...a, source: [1, 2] }], word), ",a,");
  assert.equal(image(",a", [{ ...a, source: [1, 2] }], word), ",a");
  // Two words beside one gap both claim it.
  const b = { text: "b", props: { A: true }, span: [1, 2], source: [3, 4] };
  assert.match(image("a,,b", [{ ...a, source: [0, 1] }, b], word), /claim the same uncovered source text/);
  // .source-text claims nothing.
  assert.equal(image(",a,", [{ ...a, source: [1, 2] }], ["%rule text {word}", "%rule word $t:A → {image: value: $t.span.source-text}", "%emit"]), "a");
});

test("the record check of a stored DOM reads template calls only in their operand places", async () => {
  const { validateStoredDom } = await import("../src/format50/loader.js");
  // The annotation of a stage extension is not a template call.
  const annotated = { format: 50, rules: [], constants: [], directives: [{ name: "extend-stage", args: ["main"], annotation: { call: "f", args: ["s"] }, at: [1, 1] }] };
  assert.doesNotThrow(() => validateStoredDom(annotated, "p.md", undefined));
  // A real DOM with a template call, whose argument then loses its position.
  const { Loader50 } = await import("../src/format50/loader.js");
  const fs = await import("node:fs");
  const files = /** @type {Record<string, string>} */ ({ "p.md": "```jbogenbau\n%stage main\n%rule text f(A)\n%rule f(@P) @P\n```\n" });
  const loader = new Loader50(path => files[path] ?? (fs.existsSync(new URL("../" + path, import.meta.url)) ? fs.readFileSync(new URL("../" + path, import.meta.url), "utf8") : undefined));
  const call = structuredClone(loader.documentDom("p.md", undefined));
  delete call.rules[0].alternatives[0].expr.args[0].at;
  assert.throws(() => validateStoredDom(call, "p.md", undefined), /tagArgument record needs "at"/);
});

test("a rejection at a token with satellites points at the start of its core", () => {
  const defaults = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}";
  const pipeline = pipelineOf(["%stage a", "%ambiguity-resolution greedy", defaults, "%const $OUTPUTS {W}", "%rule text {item}",
    "%rule item mark ^word", "%emit", "%rule word W", "%emit", "%rule mark U", "%emit",
    "%stage b", "%ambiguity-resolution greedy", defaults, "%const $OUTPUTS {}", "%rule text Z", "%emit"]);
  const result = pipeline.parse("u w", { tokens: [{ text: "u", props: { U: true }, span: [0, 1], source: [0, 1] }, { text: "w", props: { W: true }, span: [1, 2], source: [2, 3] }] });
  assert.equal(result.error.kind, "rejected");
  // The source is the whole token. Line and column give the start of w.
  const error = JSON.parse(loaders.resultJson(result)).error;
  assert.deepEqual([error.source, error.line, error.column], [[0, 3], 1, 3]);
});

test("a predicate over an empty list holds, whatever its binder compares", () => {
  const holds = (/** @type {string} */ condition) => pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text A", "%conditions " + condition]).parse("a", { tokens: supplied([A]) }).ok;
  // The predicate runs on no item, so no comparison in its body runs.
  assert.equal(holds('[].all($x ↦ ($x = "a") ∧ ($x = 1))'), true);
  assert.equal(holds('[].all($x ↦ ($x = "a") ∨ ($x = 1))'), true);
  assert.equal(holds('[].all($x ↦ ($x = "a") ∧ ($x = "b"))'), true);
  assert.equal(holds('[].all($x ↦ ($x = 1) ∧ ($x = 2))'), true);
});

test("forms that the Eberban grammar needs load and give their results", () => {
  const run = (/** @type {string[]} */ lines, /** @type {any[]} */ tokens, text = tokens.map(token => token.text).join(" ")) =>
    pipelineOf(["%stage main", "%ambiguity-resolution greedy", ...lines]).parse(text, { tokens: supplied(tokens) });
  const A = { text: "A", props: { A: true } };
  const B = { text: "B", props: { B: true } };
  // A filtered forest in a truth position.
  assert.equal(run(["%rule text $a:A", "%conditions ¬$a.onward.parse(A …).error-free"], [A]).ok, false);
  // A tag test inside a tree pattern, in a template.
  assert.equal(run(["%rule text t(A)", "%rule t(@X) @X [+B]", "%conditions $ ≅ #⁅ ⋯ B<¬_Elided> ⁆ ∨ $.following-tokens.parse(⊣ …)"], [A]).ok, true);
  // A predicate on an optional capture as a guard in a shared term.
  const guard = ["%rule text r<K>", "%rule r → {$t.any('K)? K}", "  | A [$t:r]", "  | B [$t:r] → {K}"];
  assert.equal(run(guard, [A]).ok, false);
  assert.equal(run(guard, [A, B]).ok, true);
  // A string template parameter in a condition.
  const param = (/** @type {string} */ actual) => run(["%rule text m", `%rule m p(= "${actual}")`, "%rule p(@C) $c:A", "%conditions $c'value = @C"], [A]).ok;
  assert.equal(param("A"), true);
  assert.equal(param("B"), false);
  // A function applied to an expression that is not a bare capture.
  const raw = (/** @type {string} */ op) => run(["%const $RAW $x ↦ $x.tokens!'value.join()", "%rule text $a:A $b:B", `%conditions $RAW($a.last-token) ${op} $b'value`], [A, B]).ok;
  assert.equal(raw("≠"), true);
  assert.equal(raw("="), false);
  // A list constant with splats.
  const pairs = (/** @type {string} */ text) => run(['%const $M ["x", "y"]', '%const $I ["B"]', "%const $PAIRS [*$M, *$I]", "%rule text $a:A", "%conditions $a'value ∈ $PAIRS"],
    [{ text, props: { A: true } }]).ok;
  assert.deepEqual(["x", "B", "z"].map(pairs), [true, true, false]);
  // A value test on an instance whose template writes another value than
  // the join of its input fails where it runs.
  const letters = ["%rule text a=\"a\"", "%rule a = letter-of(A, = \"a\")", "%rule letter-of(@Chars, @Value)", "  {@Chars} → {image: value: @Value}"];
  assert.match(run(letters, [A, A]).error?.message ?? "", /^p\.md:4:13: the value test on a has no proof/);
  assert.equal(run(letters, [{ text: "a", props: { A: true } }]).ok, true);
});

test("the choice of full stage trees is an option of the parse", () => {
  const defaults = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}";
  const pipeline = pipelineOf(["%stage a", "%ambiguity-resolution greedy", defaults, "%const $OUTPUTS {}", "%rule text {w}", "%rule w A A", "%emit",
    "%stage b", "%ambiguity-resolution greedy", defaults, "%rule text {A}"]);
  const nodes = (/** @type {any} */ options) => JSON.parse(loaders.resultJson(pipeline.parse("a a a a", { tokens: supplied([A, A, A, A]), ...options }))).stages[0].nodes.length;
  assert.ok(nodes({ stageTrees: "all" }) > nodes({}));
  assert.throws(() => pipeline.parse("a", { stageTrees: "x" }), { kind: "usage" });
});

test("a guard on a capture that every alternative of the clause binds holds as the clause does", () => {
  const run = (/** @type {string} */ condition, /** @type {string[]} */ words) => pipelineOf(["%stage s", "%ambiguity-resolution greedy",
    "%rule text q", "%rule q $d:D {$c:A}", "  | [$e:E] B", "%conditions " + condition])
    .parse(words.join(" "), { tokens: supplied(words.map(word => ({ text: word, props: { [word === "y" || word === "z" ? "A" : word.toUpperCase()]: true } }))) }).ok;
  for (const condition of ['$d ⟹ $c.all($x ↦ $x\'value ≠ "z")', '$c.all($x ↦ $x\'value ≠ "z")']) {
    assert.equal(run(condition, ["d", "y"]), true);
    assert.equal(run(condition, ["d", "z"]), false);
  }
});

test("a hidden payload with a finite domain compares with the value of another node", () => {
  const run = (/** @type {string} */ op, /** @type {any[]} */ words) => pipelineOf(["%stage s", "%ambiguity-resolution greedy",
    "%rule text $a:r $b:B", "%conditions $a'last " + op + " $b'value", "%rule r $v:A → {last: \"x\"}", "  | $v:C → {last: \"y\"}"])
    .parse(words.map(word => word.text).join(" "), { tokens: supplied(words) }).ok;
  const [a, c, x] = [{ text: "a", props: { A: true } }, { text: "c", props: { C: true } }, { text: "x", props: { B: true } }];
  assert.equal(run("=", [a, x]), true);
  assert.equal(run("=", [c, x]), false);
  assert.equal(run("≠", [c, x]), true);
  assert.equal(run("≠", [a, x]), false);
});

test("a supplied DOM that breaks the record constraints of its forms fails", async () => {
  const { validateStoredDom } = await import("../src/format50/loader.js");
  const at = [1, 1];
  const rule = (extra = {}) => ({ name: "r", op: "define", alternatives: [{ gates: [], expr: { ref: "A" } }], conditions: [], at, ...extra });
  const doc = (rules, constants = []) => ({ format: 50, rules, directives: [], constants });
  const COND = c => doc([rule({ conditions: [c] })]);
  const cases = {
    "format 49": { ...doc([rule()]), format: 49 },
    "no format": (({ format, ...rest }) => rest)(doc([rule()])),
    "constant without value": doc([], [{ name: "C", op: "define", at }]),
    "constant op null": doc([], [{ name: "C", op: null, value: { string: "x" }, at }]),
    "rule without at": doc([(({ at, ...rest }) => rest)(rule())]),
    "rule with no alternatives": doc([rule({ alternatives: [] })]),
    "string term": doc([rule({ term: { string: "a" } })]),
    "gate negated null": doc([rule({ alternatives: [{ gates: [{ feature: "f", kind: "gate", negated: null }], expr: { ref: "A" } }] })]),
    "insert without term": doc([rule({ emit: { items: [{ insert: true, gates: [], at }] } })]),
    "write without keys": doc([rule({ term: { bag: [{ kind: "write", keys: [], value: { string: "x" }, gates: [], at }] } })]),
    "one-item sequence": doc([rule({ alternatives: [{ gates: [], expr: { seq: [{ ref: "A" }] } }] })]),
    "value test ?": doc([rule({ alternatives: [{ gates: [], expr: { test: "?", expr: { ref: "A" }, value: { string: "a" }, at } }] })]),
    "chain sideways": doc([rule({ alternatives: [{ gates: [], expr: { repeat: { ref: "A" }, separator: { ref: "B" }, chain: "sideways" } }] })]),
    "string 12": doc([rule({ conditions: [{ op: "=", left: { capture: "" }, right: { string: 12 }, at }] })]),
    "comparison ?": doc([rule({ conditions: [{ op: "?", left: { string: "a" }, right: { string: "a" }, at }] })]),
    "path sideways": doc([rule({ conditions: [{ op: "≅", left: { capture: "" }, right: { pattern: { path: "sideways", pattern: { name: "r" } } }, at }] })]),
    "rule without conditions": doc([(({ conditions, ...rest }) => rest)(rule())]),
    "filter around a sequence": doc([rule({ alternatives: [{ gates: [], expr: { test: "tags", requirements: [], expr: { seq: [{ ref: "A" }, { ref: "B" }] }, at } }] })]),
    "nested tag filters": doc([rule({ alternatives: [{ gates: [], expr: { test: "tags", requirements: [], expr: { test: "tags", requirements: [], expr: { ref: "A" }, at }, at } }] })]),
    // A label binds a symbol or a compound operand, but not a chain.
    "capture of a chain": doc([rule({ alternatives: [{ gates: [], expr: { capture: "x", expr: { repeat: { ref: "A" }, chain: "right" } } }] })]),
    "tag argument without at": doc([rule({ alternatives: [{ gates: [], expr: { call: "f", args: [{ tag: "A" }], at } }] })]),
    "one target": doc([rule({ alternatives: [{ gates: [], expr: { call: "f", args: [{ targets: [{ rule: "r" }], at }], at } }] })]),
    "empty union": COND({ op: "=", left: { union: [], at }, right: { string: "a" }, at }),
    "concat without at": COND({ op: "=", left: { concat: [{ string: "a" }, { string: "b" }] }, right: { string: "ab" }, at }),
    "nested union": COND({ op: "=", left: { union: [{ union: [{ capture: "" }, { capture: "" }], at }, { capture: "" }], at }, right: { capture: "" }, at }),
    "has with a string": COND({ method: "has", receiver: { capture: "" }, args: [{ string: "A" }], at }),
    "followed-by with a key": COND({ method: "followed-by", receiver: { capture: "" }, args: [{ key: "A" }], at }),
    "family with a query": COND({ method: "without-elision-except", receiver: { capture: "" }, args: [{ body: { ref: "r" } }], at }),
    "method without args": COND({ method: "span", receiver: { capture: "" }, at }),
    "structural comparison with a string": COND({ op: "≅", left: { string: "a" }, right: { pattern: { name: "r", at } }, at }),
    "pattern literal of a constant": COND({ op: "≅", left: { capture: "" }, right: { pattern: { literal: { const: "K", at }, at } }, at }),
    "nested pattern tag tests": COND({ op: "≅", left: { capture: "" }, right: { pattern: { test: "tags", requirements: [], expr: { test: "tags", requirements: [], expr: { name: "r", at }, at }, at } }, at }),
    "pattern without at": COND({ op: "≅", left: { capture: "" }, right: { pattern: { name: "r" } }, at }),
    "empty child choice": COND({ op: "≅", left: { capture: "" }, right: { pattern: { name: "r", children: [{ choice: [] }], at } }, at }),
    "child choice with an empty arm": COND({ op: "≅", left: { capture: "" }, right: { pattern: { name: "r", children: [{ choice: [[], [{ siblings: true }]] }], at } }, at }),
    "empty child repeat": COND({ op: "≅", left: { capture: "" }, right: { pattern: { name: "r", children: [{ repeat: [] }], at } }, at }),
    "nested pattern intersection": COND({ op: "≅", left: { capture: "" }, right: { pattern: { intersection: [{ intersection: [{ name: "r", at }, { name: "s", at }], at }, { name: "t", at }], at } }, at }),
  };
  for (const [name, dom] of Object.entries(cases)) {
    assert.throws(() => validateStoredDom(dom, "p.md", undefined), { kind: "grammar" }, name);
  }
  // The same document with every constraint met loads.
  assert.doesNotThrow(() => validateStoredDom(doc([rule()]), "p.md", undefined));
});

test("a requirement list and a target choice with a call pass to a template as written", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const verdicts = (/** @type {string[]} */ lines, /** @type {{text: string, props: object}[][]} */ inputs) => {
    const pipeline = pipelineOf([...head, ...lines]);
    return inputs.map(tokens => pipeline.parse(tokens.map(token => token.text).join(" "), { tokens: supplied(tokens) }).ok);
  };
  const B = { text: "b", props: { B: true } };
  const C = { text: "c", props: { C: true } };
  // The origin test in a requirement list reads the hidden written key, as
  // in a filter that the grammar writes.
  assert.deepEqual(verdicts(["%rule text filtered(A, <¬_Elided>)", "%rule filtered(@Char, @Excluded) @Char<@Excluded>"], [[A], [A, B]]), [true, false]);
  // A call in a target choice, as a template argument, in a template's own
  // condition, and written in a rule.
  const inputs = [[A, B], [A, C]];
  const next = ["%rule next B | C | g(D)", "%rule g(@T) @T"];
  assert.deepEqual(verdicts(["%rule text letter(A, C | g(D))", "%rule letter(@Char, @Forbidden) $c:@Char next", "%conditions ¬$c.followed-by(@Forbidden)", ...next], inputs), [true, false]);
  assert.deepEqual(verdicts(["%rule text letter(A)", "%rule letter(@Char) $c:@Char next", "%conditions ¬$c.followed-by(C | g(D))", ...next], inputs), [true, false]);
  assert.deepEqual(verdicts(["%rule text $c:A next", "%conditions ¬$c.followed-by(C | g(D))", ...next], inputs), [true, false]);
});

test("every recognizer read of the keys of a rule refuses where an untranslated term of that rule gives them", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const term = "%rule q $b:B → {($b'value.split(\"x\").join(\"-\") = \"b\")? K}";
  // A flag read on a capture, a flag read on a forest, and a read through
  // a primary. Each read the keys of q, whose guard has no translation.
  for (const lines of [
    ["%rule text $x:A $y:q", "%conditions $y.flags'K", term],
    ["%rule text $x:A $y:B", "%conditions $y.span.parse(q).flags'K", term],
    ["%rule text $x:A $y:s", "%conditions $y.flags'K", "%rule s ^q", term],
  ]) {
    const result = pipelineOf([...head, ...lines]).parse("a b", { tokens: supplied([A, { text: "b", props: { B: true } }]) });
    assert.match(result.error?.message ?? "", /cannot yet compute this string/, lines.join(" / "));
  }
  // The same reads of a term that translates load and hold.
  const B = { text: "b", props: { B: true } };
  for (const lines of [
    ["%rule text $x:A $y:B", "%conditions $y.span.parse(q).flags'K", "%rule q $b:B → {K}"],
    ["%rule text $x:A $y:s", "%conditions $y.flags'K", "%rule s ^q", "%rule q $b:B → {K}"],
  ]) {
    assert.equal(pipelineOf([...head, ...lines]).parse("a b", { tokens: supplied([A, B]) }).ok, true, lines.join(" / "));
  }
});

test("a redefinition in another document keeps the type of the constant, and hides it from recognizer reads", () => {
  const head = ["%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}"];
  const load = (/** @type {string[]} */ base, /** @type {string[]} */ extra) => loaders.loadPipelineSources({
    "p.md": ["```jbogenbau", "%stage main", '%include "base.md"', '%include "extra.md"', "```", ""].join("\n"),
    "base.md": ["```jbogenbau", ...head, ...base, "```", ""].join("\n"),
    "extra.md": ["```jbogenbau", ...extra, "```", ""].join("\n"),
  }, "p.md");
  // {*$OUTPUTS, B} splats a constant of the other document.
  const pipeline = load(["%const $OUTPUTS {A}", "%rule text {tok}", "%rule tok A | B → {A, B}", "%emit"], ["%redefine-const $OUTPUTS {*$OUTPUTS, B}"]);
  const result = pipeline.parse("b", { tokens: supplied([{ text: "b", props: { B: true } }]) });
  assert.equal(result.ok, true, result.error?.message);
  assert.deepEqual([...result.stages[0].output[0].props.keys()].filter(key => key === "A" || key === "B").sort(), ["A", "B"]);
  // A recognizer read in the base document sees the final version, which
  // keeps the reference to the version before it.
  const read = load(["%const $OUTPUTS {}", "%const $K {A}", "%rule text W<$K>"], ["%redefine-const $K {*$K, B}"]);
  const verdict = (/** @type {object} */ props) => read.parse("w", { tokens: supplied([{ text: "w", props }]) }).ok;
  assert.deepEqual([verdict({ W: true, A: true, B: true }), verdict({ W: true, A: true })], [true, false]);
  // The final version is the exact key set of the stitched stage, here {B}.
  const deleted = load(["%const $OUTPUTS {}", "%const $K {A}", "%rule text W<$K>"], ["%redefine-const $K {*$K, B, ¬A}"]);
  const reads = (/** @type {object} */ props) => deleted.parse("w", { tokens: supplied([{ text: "w", props }]) }).ok;
  assert.deepEqual([reads({ W: true, B: true }), reads({ W: true, A: true })], [true, false]);
});

test("a set of strings that the bridge writes has at least two operands or none", async () => {
  const { Loader50 } = await import("../src/format50/loader.js");
  const { bridgeDocument } = await import("../src/format50/bridge.js");
  const fs = await import("node:fs");
  const text = ["```jbogenbau", "%stage main", "%const $OUTPUTS {}", "%rule text W",
    `%conditions $'value.ngrams(1).any(' ≠ "y"), $'value ∈ ["y"], $'value ∉ []`, "```", ""].join("\n");
  const loader = new Loader50(path => path === "p.md" ? text : fs.readFileSync(new URL("../" + path, import.meta.url), "utf8"));
  const bridged = bridgeDocument(loader.documentDom("p.md", undefined), "p.md", new Map());
  /** @type {any[]} */
  const pending = [bridged.rules];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node.union)) assert.ok(node.union.length >= 2, JSON.stringify(node));
    for (const value of Object.values(node)) pending.push(value);
  }
});

test("a key set built from other constants stands in a filter and in a term that a filter reads", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}",
    "%const $BASE {A}", "%const $MORE $BASE ∪ {B}", "%const $LINK {*$BASE, C}"];
  const verdicts = (/** @type {string[]} */ lines, /** @type {object[]} */ inputs) => {
    const pipeline = pipelineOf([...head, ...lines]);
    return inputs.map(props => pipeline.parse("w", { tokens: supplied([{ text: "w", props }]) }).ok);
  };
  // W<¬$MORE> refuses a token with A or with B.
  assert.deepEqual(verdicts(["%rule text W<¬$MORE>"], [{ W: true }, { W: true, A: true }, { W: true, B: true }]), [true, false, false]);
  // The keys of $w in $LINK reach the filter of text.
  assert.deepEqual(verdicts(["%rule text r<C>", "%rule r $w:W → {*$w.flags ∩ $LINK}"], [{ W: true }, { W: true, C: true }]), [false, true]);
});

test("a set operation in a pattern of a template's condition loads and agrees with a written rule", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const verdicts = (/** @type {string[]} */ lines) => {
    const pipeline = pipelineOf([...head, ...lines, "%rule g A B | A C | A D"]);
    return ["B", "C", "D"].map(key => pipeline.parse("a x", { tokens: supplied([A, { text: "x", props: { [key]: true } }]) }).ok);
  };
  for (const [template, written] of [
    ["$w ≇ #⁅ A (@T ∖ ⁅ C ⁆) ⁆", "$w ≇ #⁅ A (B ∖ ⁅ C ⁆) ⁆"],
    ["$w ≇ #⁅ A (@T ∪ C) ⁆", "$w ≇ #⁅ A (B ∪ C) ⁆"],
  ]) {
    const expected = verdicts(["%rule text $w:g", `%conditions ${written}`]);
    // B always matches. C matches only the union. D never does.
    assert.deepEqual(expected, [false, !written.includes("∪"), true], written);
    assert.deepEqual(verdicts(["%rule text f(B)", "%rule f(@T) $w:g", `%conditions ${template}`]), expected, template);
  }
});

test("a condition reads a capture of a ranked option as one node of that option", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const pipeline = pipelineOf([...head, "%rule text (A ≻ $c:B $t:C)", "%conditions $c ≇ #B ∨ $t.first-token.parse(C)"]);
  const B = { text: "b", props: { B: true } };
  const C = { text: "c", props: { C: true } };
  assert.equal(pipeline.parse("a", { tokens: supplied([A]) }).ok, true);
  assert.equal(pipeline.parse("b c", { tokens: supplied([B, C]) }).ok, true);
});

test("a payload with no finite domain compares in recognition through the tag of its value", async () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const verdicts = (/** @type {string[]} */ lines) => {
    const pipeline = pipelineOf([...head, ...lines]);
    return [["x", "x"], ["x", "y"]].map(([a, b]) => pipeline.parse(`${a} ${b}`, {
      tokens: supplied([{ text: a, props: { A: true } }, { text: b, props: { B: true } }]),
    }).ok);
  };
  const run = "%rule run $c:B → {run: $c'value}";
  assert.deepEqual(verdicts(["%rule text $o:A $r:run", "%conditions $r'run = $o'value", run]), [true, false]);
  assert.deepEqual(verdicts(["%rule text $o:A $r:run", "%conditions $r'run ≠ $o'value", run]), [false, true]);
  // A forest predicate reads the value of each root.
  assert.deepEqual(verdicts(["%rule text $o:A $r:run", "%conditions $r.span.parse(run).any($x ↦ $x'run = $o'value)", run]), [true, false]);
  // A write of a number has no tag of a string value, so a comparison of
  // the payload refuses where the route with the number reaches it.
  const mixed = pipelineOf([...head, "%rule text $o:A $r:run", "%conditions $r'run = $o'value", "%rule run $c:B → {run: $c'value} | C → {run: 1}"]);
  const parse = (/** @type {string} */ key) => mixed.parse("x z", { tokens: supplied([{ text: "x", props: { A: true } }, { text: "z", props: { [key]: true } }]) });
  assert.match(parse("C").error?.message ?? "", /^p\.md:8:41: the format 50 recognizer cannot yet compute this string$/);
  assert.equal(parse("B").ok, false);
  // The method of the value tag is not a method of format 49.
  const { domProblem } = await import("../src/dom.js");
  const dom = { format: 49, rules: [{ name: "text", op: "define", alternatives: [{ gates: [], expr: { ref: "A" },
    tags: { method: "native50:payload", receiver: { string: "x" }, args: [{ string: "native50:payload:00:" }] } }], conditions: [], at: [1, 1] }],
    directives: [], constants: [], classifiers: [], implications: [] };
  // A native method of the bridge is no method of a written document.
  assert.equal(domProblem(dom, undefined), "unknown method native50:payload");
});

test("a comparison that reads a constant of the wrong type fails where it runs", () => {
  const head = ["%stage s", "%ambiguity-resolution greedy", "%const $T {A}", "%const $L [\"a\"]"];
  const message = (/** @type {string} */ condition) => pipelineOf([...head, "%rule text $a:A", `%conditions ${condition}`]).parse("a", { tokens: supplied([A]) }).error?.message;
  // The value of a node is a string, and a key set does not compare with
  // it.
  assert.equal(message("$a'value = $T"), "p.md:7:22: = requires comparable operands of one type");
  assert.equal(message("$L ∈ $L"), "p.md:7:16: ∈ requires compatible operands");
  assert.equal(message("$L ⊆ $T"), "p.md:7:16: ⊆ requires key sets");
  // The same constants in comparisons of their own types load.
  assert.doesNotThrow(() => pipelineOf([...head, "%rule text $a:A", "%conditions $a'value ∈ $L, $T ⊆ $a.flags"]));
});

test("a forest predicate reads its roots through their keys and written strings in recognition", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const body = "%rule body $b:B → {run: $b'value}";
  // The term of body writes neither the value nor the image, so a read of
  // either refuses where it runs. So does a read of the span or of the keys
  // of the binder as a capture.
  for (const read of ["$x'value = $o'value", "$x'image = $o'value", "$x.span.source-text = \"b\"", "$x.flags ⊆ {B}"]) {
    for (const negated of ["", "¬"]) {
      const result = pipelineOf([...head, "%rule text $o:A $c:B", `%conditions ${negated}$c.span.parse(body).any($x ↦ ${read})`, body])
        .parse("a b", { tokens: supplied([A, { text: "b", props: { B: true } }]) });
      assert.match(result.error?.message ?? "", /the format 50 recognizer cannot yet /, `${negated}${read}`);
    }
  }
  // A payload of the root compares through its tag.
  const pipeline = pipelineOf([...head, "%rule text $o:A $c:B", "%conditions ¬$c.span.parse(body).any($x ↦ $x'run = $o'value)", body]);
  const verdict = (/** @type {string} */ a, /** @type {string} */ b) => pipeline.parse(`${a} ${b}`,
    { tokens: supplied([{ text: a, props: { A: true } }, { text: b, props: { B: true } }]) }).ok;
  assert.deepEqual([verdict("x", "x"), verdict("x", "y")], [false, true]);
});

test("a term that reads a private ranked capture fails only where an early reader reads the keys of its rule", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const term = "%rule r ($x:A ≻ $x:B) → {($x'value = \"a\")? K}";
  assert.match(pipelineOf([...head, "%rule text r<K>", term]).parse("a", { tokens: supplied([A]) }).error?.message ?? "", /ranked-choice-export/);
  // A late read of the private capture needs no early proof.
  const pipeline = pipelineOf([...head, "%rule text r", term]);
  assert.equal(pipeline.parse("a", { tokens: supplied([A]) }).ok, true);
});

test("a stage with no final token keeps its surviving reports", () => {
  const head = ["%ambiguity-resolution greedy", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}"];
  const stagesOf = (/** @type {string[]} */ lines) => {
    const result = pipelineOf(lines).parse("a", { tokens: supplied([A]), features: ["w"] });
    return JSON.parse(loaders.resultJson(result)).stages.map((/** @type {any} */ stage) => (stage.warnings ?? []).map((/** @type {any} */ item) => item.message));
  };
  // An own report of the reporting stage, and a report carried from an
  // earlier stage, as format 49 gives them (engine §11.4, rule 4).
  assert.deepEqual(stagesOf(["%stage main", ...head, "%rule text w", "%rule w A", "%warning \"w found\""]), [["w found"]]);
  assert.deepEqual(stagesOf(["%stage first", ...head, "%const $OUTPUTS {A}", "%rule text {w}", "%rule w A", "%warning \"w found\"", "%emit",
    "%stage second", ...head, "%rule text A"]), [[], ["w found"]]);
});

test("an emission that forwards the output of a child yields that output for diagnostic assignment", () => {
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {A}",
    "%rule text {w}", "%rule w $a:a mark", "%emit $a", "%rule a A", "%emit", "%rule mark M", "%warning \"m\""]);
  const M = { text: "m", props: { M: true } };
  const result = pipeline.parse("a m a m", { tokens: supplied([A, M, A, M]), features: ["mark"] });
  assert.equal(result.ok, true, result.error?.message);
  // The report of the first M covers no final token. Its nearest emission,
  // w, forwards the first A, so that token owns it (engine §11.4, rule 2).
  const output = JSON.parse(loaders.resultJson(result)).stages[0].output;
  assert.deepEqual(output.map((/** @type {any} */ token) => (token.warnings ?? []).length), [1, 1]);
});

test("a constant built from another constant reads the final version of that constant in the stage", () => {
  const head = ["%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const fence = (/** @type {string[]} */ lines) => ["```jbogenbau", ...lines, "```", ""].join("\n");
  const load = (/** @type {string[]} */ base, /** @type {string[]} */ extra) => loaders.loadPipelineSources({
    "p.md": fence(["%stage main", '%include "base.md"', '%include "extra.md"']), "base.md": fence([...head, ...base]), "extra.md": fence(extra),
  }, "p.md");
  const passes = (/** @type {any} */ pipeline, /** @type {object} */ props, text = "w") => pipeline.parse(text, { tokens: supplied([{ text, props }]) }).ok;
  // $M names $Z, which the later document redefines. A filter on $M reads
  // the final $Z, as format 49 does.
  const filter = load(["%const $Z {A}", "%const $M $Z ∪ {B}", "%rule text W<¬$M>"], ["%redefine-const $Z {*$Z, C}"]);
  assert.deepEqual(["A", "B", "C"].map(key => passes(filter, { W: true, [key]: true })), [false, false, false]);
  // A list item that names a redefined constant reads its final string.
  const member = load(["%const $S \"a\"", "%rule text $a:W", "%conditions $a'value ∈ [$S, \"b\"]"], ["%redefine-const $S \"c\""]);
  assert.deepEqual(["a", "b", "c"].map(text => passes(member, { W: true }, text)), [false, true, true]);
  // A fold that recognition needs, the domain of a payload from a guard,
  // reads the final version of the stitched stage, whichever document
  // writes it: two documents give the answer of one.
  const rules = ["%rule text $x:r", "%conditions $x'run = \"c\"", "%rule r $y:W → {($y'value ∈ $L)? run: $y'value}"];
  /** @param {() => any} build */
  const answers = build => {
    let pipeline;
    try {
      pipeline = build();
    } catch (error) {
      return /** @type {Error} */ (error).message.replace(/^[a-z]+\.md:\d+:\d+: /, "");
    }
    return ["a", "b", "c"].map(text => {
      const result = pipeline.parse(text, { tokens: supplied([{ text, props: { W: true } }]) });
      return result.ok ? "ok" : result.error.message.replace(/^[a-z]+\.md:\d+:\d+: /, "");
    }).join(" | ");
  };
  assert.equal(answers(() => load(["%const $L [\"a\"]", ...rules], ["%redefine-const $L [\"a\", \"c\"]"])),
    answers(() => load(["%const $L [\"a\"]", "%redefine-const $L [\"a\", \"c\"]", ...rules], [])));
  // The keys of $INPUTS reach the stage as they are.
  assert.equal(passes(load(["%rule text W"], ["%redefine-const $OUTPUTS $INPUTS"]), { W: true }), true);
});

test("the certificate reads the terms of each rule whose keys a recognizer test reads", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const outcome = (/** @type {string[]} */ lines) => {
    let pipeline;
    try {
      pipeline = pipelineOf([...head, ...lines]);
    } catch (error) {
      return `load: ${/** @type {Error} */ (error).message}`;
    }
    const result = pipeline.parse("a", { tokens: supplied([A]) });
    return result.ok ? "ok" : `${result.error.kind}: ${result.error.message}`;
  };
  // lv writes its value. The guard of v reads the stored value, which a
  // tag term reads as it is, so v has no K.
  const term = "%rule v $x:lv → {($x'value ≠ \"y\")? K}";
  const uncertified = "%rule lv A → {value: \"y\"}";
  for (const lines of [
    ["%rule text v<K>", term, uncertified],
    ["%rule text f(v)", "%rule f(@V) @V<K>", term, uncertified],
    ["%rule text w<K>", "%rule w g(lv)", "%rule g(@C) $x:@C → {($x'value ≠ \"y\")? K}", uncertified],
  ]) {
    assert.equal(outcome(lines), "rejected: the main stage could not continue at token 1", lines.join(" / "));
  }
  // An early read in a condition compares the stored value with the join.
  assert.match(outcome(["%rule text $x:lv", "%conditions $x'value ≠ \"z\"", uncertified]),
    /^grammar: p\.md:7:15: the read of the value of \$x in recognition has no proof that the value equals the join of its input: lv: /);
  // A certified child, and a rule whose keys no test reads, are fine.
  assert.equal(outcome(["%rule text v<K>", term, "%rule lv A"]), "ok");
  assert.equal(outcome(["%rule text v", term, uncertified]), "ok");
});

test("a key read through a template parameter reads the keys of the actuals of its calls", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const untranslated = "%rule v $a:A → {($a'value.split(\"x\").join(\"-\") = \"a\")? K}";
  for (const lines of [
    ["%rule text f(v)", "%rule f(@V) @V<K>", untranslated],
    ["%rule text g(v)", "%rule g(@W) f(@W)", "%rule f(@V) @V<K>", untranslated],
    ["%rule text f(v)", "%rule f(@V) $x:@V", "%conditions $x.flags'K", untranslated],
  ]) {
    const result = pipelineOf([...head, ...lines]).parse("a", { tokens: supplied([A]) });
    assert.match(result.error?.message ?? "", /cannot yet compute this string/, lines.join(" / "));
  }
});

test("a group, ε or a call stands as the actual of a template", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%const $OUTPUTS {}"];
  const B = { text: "b", props: { B: true } };
  for (const [lines, tokens] of [
    // The certificate of the instance reads a group or ε as its body.
    [["%rule text v=\"a\"", "%rule v = t(([A]))", "%rule t(@X) @X [B]"], [A]],
    [["%rule text v=\"a\"", "%rule v = t(A, ε)", "%rule t(@X, @Y) @X @Y"], [A]],
    // A call keeps its position where it stands in the body.
    [["%rule text t(g(A), g(B))", "%rule t(@X, @Y) @X @Y", "%rule g(@Z) @Z"], [A, B]],
    [["%rule text v=\"ab\"", "%rule v = t(g(A), g(B))", "%rule t(@X, @Y) @X @Y", "%rule g(@Z) @Z"], [A, B]],
  ]) {
    const result = pipelineOf([...head, ...lines]).parse(tokens.map(token => token.text).join(" "), { tokens: supplied(tokens) });
    assert.equal(result.ok, true, `${lines.join(" / ")}: ${result.error?.message}`);
  }
});

test("a recognizer test reads a hidden key that another document of the stage writes", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%include \"q.md\"", "%rule text $w:w"];
  const writer = ["```jbogenbau", "%rule w", "  | A → {k: \"a\"}", "  | B → {k: \"b\"}", "```", ""].join("\n");
  /** @param {string} condition */
  const pipeline = condition => loaders.loadPipelineSources({
    "p.md": ["```jbogenbau", ...head, `%conditions ${condition}`, "```", ""].join("\n"), "q.md": writer }, "p.md");
  const B = { text: "b", props: { B: true } };
  /** @param {any} result */
  const verdict = result => result.ok ? "ok" : result.error.kind;
  // The value of k comes from q.md, so the domain of k in p.md is its domain
  // in the stage. Alone, p.md would know no value of k.
  assert.equal(verdict(pipeline('$w\'k = "a"').parse("a", { tokens: supplied([A]) })), "ok");
  assert.equal(verdict(pipeline('$w\'k = "a"').parse("b", { tokens: supplied([B]) })), "rejected");
  assert.equal(verdict(pipeline("$w.has(k)").parse("b", { tokens: supplied([B]) })), "ok");
  assert.equal(verdict(pipeline('$w\'k ≠ "a"').parse("b", { tokens: supplied([B]) })), "ok");
  assert.equal(verdict(pipeline('$w\'k ≠ "a"').parse("a", { tokens: supplied([A]) })), "rejected");
});

test("a closed constant with no item keeps the kind of its set", () => {
  // A key set and a list of strings that fold to no item still reach the
  // recognizer as an empty set of their kind, not as a placeholder.
  for (const [constant, condition] of [["({A} ∖ {A})", "_<¬$S>"], ['(["a"] ∖ ["a"])', '_ %conditions ¬("a" ∈ $S)']]) {
    const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", `%const $S ${constant}`, `%rule text ${condition}`]);
    assert.equal(pipeline.parse("a", { tokens: supplied([A]) }).ok, true, constant);
  }
});

test("a forest predicate reads the value of a root that each alternative writes in its term, with its certificate", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}"];
  const reader = ["%rule text $o:A $c:span", "%conditions $c.parse(body).any($x ↦ $x'value = $o'value)", "%rule span B B"];
  /** @param {Record<string, string[]>} documents */
  const load = documents => loaders.loadPipelineSources(Object.fromEntries(Object.entries(documents)
    .map(([name, lines]) => [name, ["```jbogenbau", ...lines, "```", ""].join("\n")])), "p.md");
  /** @param {any} pipeline @param {string} values */
  const verdict = (pipeline, values) => {
    const tokens = [...values].map((value, index) => ({ text: value, props: { [index ? "B" : "A"]: true, value } }));
    const result = pipeline.parse("a b c", { tokens: supplied(tokens) });
    return result.ok ? "ok" : result.error.kind;
  };
  // A recognition read of the value of a root compares its stored value
  // with the join of its input, as any early read of a rule value does
  // (docs/engine.md, "Recognition reads of a rule value").
  const child = load({ "p.md": [...head, ...reader, "%rule body → {value: $p'value}", "  | $p:B B", "  | B $p:B"] });
  assert.match(String(child.parse("a b c", { tokens: supplied([..."xyz"].map((value, index) => ({ text: value, props: { [index ? "B" : "A"]: true, value } }))) }).error?.message),
    /has no proof that the value equals the join of its input/);
  // The join of the input values has the certificate, also from another
  // document of the stage.
  /** @param {any} pipeline @param {string[]} values */
  const joined = (pipeline, values) => {
    const tokens = values.map((value, index) => ({ text: value, props: { [index ? "B" : "A"]: true, value } }));
    const result = pipeline.parse(values.join(" "), { tokens: supplied(tokens) });
    return result.ok ? "ok" : result.error.kind;
  };
  const included = load({ "p.md": [...head, '%include "q.md"', ...reader], "q.md": ["%rule body B B → {value: $.span.tokens!'value.join()}"] });
  assert.deepEqual([["xy", "x", "y"], ["zz", "x", "y"]].map(values => joined(included, values)), ["ok", "rejected"]);
  // The stage defaults give the recognizer no tag of the value, so the read
  // refuses where it runs.
  const defaults = load({ "p.md": [...head, ...reader, "%rule body $p:B B"] });
  assert.equal(verdict(defaults, "xyz"), "grammar");
});

test("a read of a payload of a captured node has the types of the key in the bags of its rules", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}"];
  /** @param {string[]} lines */
  const load = lines => pipelineOf([...head, ...lines]);
  // The rule of $x writes n as a number, through its own term, a primary, a
  // sole symbol or a copy.
  const message = (/** @type {string[]} */ lines) => load(lines).parse("a b", { tokens: supplied([A, { text: "b", props: { B: true } }]) }).error?.message ?? "";
  // Recognition cannot yet join a number payload into a string, so the
  // concatenation refuses where it runs.
  for (const rules of [["%rule x A → {n: 1}"], ["%rule x ^$y:y B", "%rule y A → {n: 1}"], ["%rule x y", "%rule y A → {n: 1}"],
    ["%rule x $y:y → {$y'n}", "%rule y A → {n: 1}"]]) {
    assert.match(message(["%rule text $x:x", '%conditions ($x\'n ++ "a") = "1a"', ...rules]), /^p\.md:7:16: the format 50 recognizer cannot yet compute this string$/, rules.join(" "));
  }
  assert.equal(message(["%rule text $x:x", '%conditions $x\'n = "1"', "%rule x A → {n: 1}"]), "p.md:7:18: = requires comparable operands of one type");
  assert.equal(message(["%rule text $x:x", "%conditions $x'k", '%rule x A → {k: "a"}']), "p.md:7:15: the format 50 recognizer cannot yet test this expression");
  // A string payload compares with a string, and a flag reads as truth. A
  // key of a first-stage token is absent or bare, so its read is a truth
  // too (docs/engine.md, "Load and specialization").
  load(["%rule text $x:x", '%conditions $x\'k = "a"', '%rule x A → {k: "a"}']);
  load(["%rule text $x:x", "%conditions $x'K", "%rule x A → {K}"]);
  assert.equal(message(["%rule text $x:A", '%conditions $x\'k = "a"']), "p.md:7:18: = requires comparable operands of one type");
});

test("a label on an optional, a flat repetition or a group binds the compound operand", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}",
    "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}"];
  /** @param {string} text @returns {any[]} */
  const tokensOf = text => supplied(text ? text.split(" ").map(tag => ({ text: tag.toLowerCase(), props: { [tag]: true, value: tag.toLowerCase() } })) : []);
  /** @param {string[]} lines @param {string} text */
  const verdict = (lines, text) => {
    const result = pipelineOf([...head, ...lines]).parse(text.toLowerCase(), { tokens: tokensOf(text) });
    return result.ok ? "ok" : result.error.kind;
  };
  // The label is transparent to recognition (docs/notation.md, "Ambiguity"): each body parses
  // as it does without the label.
  for (const [target, text] of [["(A B)", "A B"], ["(A | B)", "A"], ["(A & B)", "A B"], ["(A ≻ B)", "A"], ["[A]", "A"], ["{A}", "A A"], ["[+JI]", "JI"]]) {
    for (const input of [text, ""]) {
      assert.equal(verdict([`%rule text $x:${target}`], input), verdict([`%rule text ${target}`], input), `${target} on ${input || "ε"}`);
    }
    for (const marked of [`^$x:${target}`, `$x:${target}<K>`, `$x:${target}="a"`]) assert.throws(() => pipelineOf([...head, `%rule text ${marked}`]), /cannot yet|primary|test/, marked);
  }
  // A label on a chain, an empty expression, a capture or a primary fails.
  for (const [body, fault] of [["$x:{A ...}", /label a chain/], ["$x:ε", /label an empty expression/],
    ["$x:($y:A)", /label another capture/], ["$x:(^A)", /label another capture or a primary/]]) {
    assert.throws(() => pipelineOf([...head, `%rule text ${body}`]), fault, body);
  }
  // An inner label belongs to the enclosing alternative, and $x:(A) binds A.
  assert.equal(verdict(["%rule text $x:($y:A B)", '%conditions $y\'value = "a"'], "A B"), "ok");
  assert.equal(verdict(["%rule text $x:(A)", '%conditions $x\'value = "a"'], "A"), "ok");
  // A condition reads the binding: its span, its presence and its value.
  // In $x:[A], x is one node on omission too, and its span tests false.
  for (const [lines, text, expected] of [
    [["%rule text $x:(A B)", "%conditions $x.following-tokens.following-tokens.parse(⊣ …)"], "A B", "ok"],
    [["%rule text $x:(A B)", "%conditions ¬$x.preceding-tokens.parse(… ⊢)"], "A B", "rejected"],
    [["%rule text $x:[A] B", "%conditions $x.present"], "B", "ok"],
    [["%rule text $x:[A] B", "%conditions $x.span"], "B", "rejected"],
    [["%rule text $x:[A] B", "%conditions $x.span"], "A B", "ok"],
    [["%rule text $x:(A B)", '%conditions $x\'value = "ab"'], "A B", "ok"],
    [["%rule text $x:(A B)", '%conditions $x\'value = "ba"'], "A B", "rejected"],
    // The window of a binding before a later capture is its own, also in a
    // condition that is ready only after that capture.
    [["%rule text $x:(A B) $y:C", "%conditions $x.following-tokens.parse(⊣ …) ∧ $y.following-tokens.parse(⊣ …)"], "A B C", "rejected"],
    [["%rule text $x:(A B) $y:C", "%conditions ¬$x.following-tokens.parse(⊣ …) ∧ $y.following-tokens.parse(⊣ …)"], "A B C", "ok"],
    // A pattern reads a group as an anonymous node over its children, with
    // one seal at a ranked choice.
    [["%rule text $x:(a | b) $y:a", "%conditions $x ≅ #·a", "%rule a A", "%rule b B"], "A A", "rejected"],
    [["%rule text ($x:a | $x:b) $y:a", "%conditions $x ≅ #·a", "%rule a A", "%rule b B"], "A A", "ok"],
    [["%rule text $g:(hi | lo)", "%conditions $g ≅ #(⋮ ·hi)", "%rule hi A", "%rule lo B"], "A", "ok"],
    [["%rule text $g:(hi ≻ lo)", "%conditions $g ≅ #(⋮ ·hi)", "%rule hi A", "%rule lo B"], "A", "rejected"],
    // Conditions on a binding around a ranked choice hold or fail as written.
    [["%rule text $g:(hi ≻ lo)", "%conditions ¬$g.span", "%rule hi A", "%rule lo A"], "A", "rejected"],
    [["%rule text $g:(P (hi ≻ lo))", '%conditions $g\'value = "pa"', "%rule hi A", "%rule lo A"], "P A", "ok"],
    [["%rule text $g:(P (hi ≻ lo))", '%conditions $g\'value = "zz"', "%rule hi A", "%rule lo A"], "P A", "rejected"],
  ]) assert.equal(verdict(/** @type {string[]} */ (lines), /** @type {string} */ (text)), expected, `${lines.join(" / ")} on ${text}`);
});

// The frames of a ranked choice keep the item conditions out of the rule
// only for an alternative with a compound binding, so that format 49 keeps
// its answer. With no compound binding this waits for int19h/gencmu#347.
test("an item condition of braces holds beside a ranked choice", { todo: "int19h/gencmu#347" }, () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}"];
  /** @param {string} text @returns {any[]} */
  const tokensOf = text => supplied(text.split(" ").map(tag => ({ text: tag.toLowerCase(), props: { [tag]: true } })));
  /** @param {string} condition @param {string} text */
  const verdict = (condition, text) => {
    const result = pipelineOf([...head, "%rule text {$x:P} (hi ≻ lo)", `%conditions ${condition}`, "%rule hi A → {K}", "%rule lo A"])
      .parse(text.toLowerCase(), { tokens: tokensOf(text) });
    return result.ok ? "ok" : result.error.kind;
  };
  // The condition belongs to the helper of the braces. The rule and the
  // options of the ranked choice do not test it again without the items.
  assert.equal(verdict("$x.present", "P A"), "ok");
  assert.equal(verdict("$x.all(.present)", "P P A"), "ok");
  assert.equal(verdict("¬$x.present", "P A"), "rejected");
});

/** @param {any} result */
const codes = result => ({
  errors: (result.error?.errors ?? []).map((/** @type {any} */ item) => `${item.stage}/${item.code}`),
  warnings: (result.warnings ?? []).map((/** @type {any} */ item) => `${item.stage}/${item.code}`),
});
const JOINS = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}";

test("literal template instances share aliases and exact edits", () => {
  const lines = ["%stage main", "%ambiguity-resolution lazy",
    '%rule text f("a") f(= "a" ++ "")',
    '%rule f(@S) "a" → {value: @S}',
    '%rule named = f(= ("a"))',
    '%extend-rule f("a") "b" → {value: "changed"}'];
  const pipeline = pipelineOf(lines);
  const result = pipeline.parse("ba");
  assert.equal(result.ok, true);
  const [named, computed] = result.stages[0].root.children;
  assert.equal(named.rule, "named");
  assert.equal(named.bag().value("value"), "changed");
  assert.equal(computed.rule, 'f(= "a" ++ "")');
  assert.equal(computed.bag().value("value"), "a");
});

test("a nonexpression actual fails where a splat needs its bag", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", JOINS, "%const $OUTPUTS {*$INPUTS, T}", "%rule family(@X, @Tag) @X → {*@Tag}"];
  const direct = pipelineOf([...head, '%rule text family("a", T)<T>']).parse("a");
  assert.equal(direct.ok, false);
  assert.match(direct.error.message, /a bag splat needs a bag or node/);
  const dormant = pipelineOf([...head, '%rule text "x" family("a", T)<T> | "a"']).parse("a");
  assert.equal(dormant.ok, true);

  const forwarded = pipelineOf([...head, '%rule outer(@Y) family("a", @Y)<T>', "%rule text outer(T)"]).parse("a");
  assert.equal(forwarded.ok, false);
  assert.match(forwarded.error.message, /a bag splat needs a bag or node/);

  const marked = pipelineOf([...head, '%rule text family("a", ={T})', "%emit"]);
  const result = marked.parse("a");
  assert.equal(result.ok, true);
  assert.equal(result.stages[0].output[0].props.has("T"), true);
});

test("a value test on a template family compares the stored value of each instance", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", JOINS, "%const $OUTPUTS {*$INPUTS, T, U}"];
  // Recognition cannot yet give a status to a node whose term splats a
  // parameter, so the value test refuses where it runs.
  const joined = pipelineOf([...head, "%rule family(@X, @Tag) @X → {*@Tag}", "%rule text", "  | $x:family(\"a\", ={T})", "  | $x:family(\"a\", ={U})",
    "%conditions ($x ≅ #·family<T>=\"a\")"]);
  assert.match(joined.parse("a").error?.message ?? "", /the format 50 recognizer cannot yet compute the stored value for the value test of the pattern atom/);
  // An instance that writes its value passes where the value equals the
  // join of its input, and fails where it differs (docs/engine.md,
  // "Recognition reads of a rule value").
  const written = (/** @type {string} */ value) => pipelineOf([...head, "%rule family(@X, @V) @X → {value: @V}", `%rule text $x:family("a", "${value}")`, "%conditions ($x ≅ #·family=\"a\")"]).parse("a");
  assert.equal(written("a").ok, true);
  assert.match(written("b").error?.message ?? "", /the value test of the pattern atom family\("a", "b"\) has no proof/);
});

test("the chosen derivation gives its reports in preorder, own and carried", () => {
  // The carried report of B and the own report of fresh, in the preorder of
  // the last stage (docs/engine.md §12.1). The token keeps them by raising
  // stage (§11.4).
  const pipeline = pipelineOf(["%stage before", "%ambiguity-resolution greedy", JOINS, "%const $OUTPUTS {*$INPUTS, A, B, C}",
    "%rule text $a:A $b:old $c:C", "%emit $a{*$a}, $b{*$b}, $c{*$c}", "%rule old B", "%error \"old\"",
    "%stage last", "%ambiguity-resolution greedy", JOINS, "%const $OUTPUTS {*$INPUTS, A, B, C}",
    "%rule text $p:pair ^$w:word", "%emit", "%rule pair $x:fresh $y:B", "%emit $x{*$x}, $y{*$y}", "%rule fresh A", "%error \"new\"", "%rule word C"]);
  const result = pipeline.parse("a b c", { tokens: supplied([{ text: "a", props: { A: true } }, { text: "b", props: { B: true } }, { text: "c", props: { C: true } }]) });
  assert.equal(result.error?.kind, "reported");
  assert.deepEqual(codes(result).errors, ["last/fresh", "before/old"]);
  assert.deepEqual(result.stages[1].output[0].errors.map((/** @type {any} */ item) => `${item.stage}/${item.code}`), ["before/old", "last/fresh"]);
});

test("a grammar failure after the choice of a parse keeps the reports that its stage evaluated", () => {
  const pipeline = pipelineOf(["%features w", "%stage main", "%ambiguity-resolution greedy", JOINS, "%const $OUTPUTS {}",
    "%rule text A", "%warning \"w\"", "%emit ${image: \"x\".split($.following-tokens.source-text).join()}"]);
  const result = pipeline.parse("a", { tokens: supplied([A]), features: ["text"] });
  assert.equal(result.error?.kind, "grammar");
  assert.deepEqual(result.error.warnings?.map((/** @type {any} */ item) => item.code), ["text"]);
});

test("the check of elision-only reads the elided leaves under a splice and keeps the warnings", () => {
  const lines = ["%stage main", "%ambiguity-resolution late #·_<_Elided>", "%elision-only", "%const $OUTPUTS {*$INPUTS}", JOINS,
    "%rule text", "  | a", "  | b", "  | c", "%rule b A [+T] [+T]", "%rule c A T"];
  for (const call of ["*w", "w"]) {
    const pipeline = pipelineOf([...lines, `%rule a ${call}`, "%rule w A [+T]", "%warning \"warning w\""]);
    const result = pipeline.parse("a", { tokens: supplied([A]), features: ["w"] });
    assert.equal(result.error?.kind, "ambiguous", call);
    assert.equal(result.error.reason, "elision-only", call);
    assert.deepEqual(codes(result).warnings, ["main/w"], call);
  }
});

test("a projection shows the satellites of its part once", () => {
  const pipeline = pipelineOf(["%stage a", "%ambiguity-resolution greedy", "%const $OUTPUTS {X, W, B}", "%rule text {item}",
    "%rule item", "  | $b:bb ^$w:word", "  | ^$w:word", "%emit ε{image: value: \"\", X}, ${*$}",
    "%rule word ^\"w\" → {W}", "%rule bb ^\"b\" → {B}", "%emit"]);
  const result = pipeline.parse("bww");
  assert.equal(result.ok, true);
  assert.equal(result.stages[0].output.length, 4);
  // A count of the satellite twice would show ([b b w] w).
  assert.equal(nodeBrackets50(result.stages[0].root), "([b w] w)");
});

test("a splat of a constant with no definition fails as an undefined constant, in written order", () => {
  // The undefined constant in the condition stands first, so its error wins
  // over the splat of the undefined constant in the emission.
  assert.throws(() => pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule t(@X) \"a\"", "%rule text \"b\"",
    "%conditions $.parse(t(= $COND))", "%emit ${*$EMIT}"]), /\$COND is not defined/);
  assert.throws(() => pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text \"b\"", "%emit ${*$EMIT}"]), /\$EMIT is not defined/);
});

test("a guard that the bridge decides adds no test to the tags of a rule", () => {
  // $ is true, so its guards are constant. The recognizer gets the decided
  // tags and no constant truth.
  const head = ["%stage main", "%ambiguity-resolution greedy", JOINS, "%const $OUTPUTS {*$INPUTS, T, U}"];
  const keeps = pipelineOf([...head, "%rule text $w:w", "%conditions $w.has(T) ∧ ¬$w.has(U)", "%rule w \"a\" → {($)? T, (¬$)? U}"]);
  assert.equal(keeps.parse("a").ok, true);
  const drops = pipelineOf([...head, "%rule text $w:w", "%conditions $w.has(U)", "%rule w \"a\" → {($)? T, (¬$)? U}"]);
  assert.equal(drops.parse("a").error?.kind, "rejected");
});

test("a term cannot compare $ with a pattern that tests the bag of its root", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", JOINS, "%const $OUTPUTS {*$INPUTS, T, U}"];
  // A true first disjunct skips the read of the unfinished bag. A read that
  // runs fails there.
  assert.equal(pipelineOf([...head, "%rule text \"a\" → {(($ ∨ ($ ≅ #·text<T>)))? T}", "%emit"]).parse("a").ok, true);
  assert.match(pipelineOf([...head, "%rule text \"a\" → {((¬$ ∨ ($ ≅ #·text<T>)))? T}", "%emit"]).parse("a").error?.message ?? "", /a term cannot read the bag of \$/);
  // A pattern of the children reads no bag of the root.
  const children = pipelineOf([...head, "%rule text \"a\" → {($ ≅ #text⁅ _ ⁆)? U}", "%emit"]);
  assert.equal(children.parse("a").ok, true);
  // A test of a terminal follows the sole child, whose bag is finished, and
  // a value test reads the join of the input.
  const child = pipelineOf([...head, "%rule text A → {($ ≅ #A<T>)? U, ($ ≅ #text=\"a\")? T}", "%emit"]);
  assert.equal(child.parse("a", { tokens: supplied([{ text: "a", props: { A: true, T: true } }]) }).ok, true);
});

test("written steps retain grouping and endpoint order in canonical arguments", async () => {
  const { printExpression } = await import("../src/format50/print.js");
  const loader = loaders.loaderFromDirectory(".");
  const read = (/** @type {string} */ spelling) =>
    loader.readDocument(["```jbogenbau", "%const $P " + spelling, "```"].join("\n"), "p.md").dom.constants[0].value;
  for (const [source, canonical] of [
    ["#((A ↘ B) ↘⋮ (⋮ C))", "#((A↘B)↘⋮(⋮ C))"],
    ["#(B ↘ A)", "#(B↘A)"],
    ["#(⋮ (A ↘ (B ∪ C)))", "#(⋮ (A↘(B ∪ C)))"],
  ]) {
    assert.equal(printExpression(read(source), loader.unicode), canonical);
    assert.equal(printExpression(read(canonical), loader.unicode), canonical);
  }
});

test("written steps count either endpoint toward the pattern depth limit", async () => {
  const { validateStoredDom } = await import("../src/format50/loader.js");
  const loader = loaders.loaderFromDirectory(".");
  for (const side of ["left", "right"]) {
    let source = "A";
    for (let n = 0; n < 255; n++) source = side === "left" ? "(" + source + "↘B)" : "(B↘" + source + ")";
    const read = (/** @type {string} */ pat) => loader.readDocument(["```jbogenbau", "%const $P #" + pat, "```"].join("\n"), "p.md").dom;
    const dom = read(source);
    validateStoredDom(dom, "p.md", loader.unicode);
    const value = dom.constants[0].value;
    const base = { terminal: "B", at: [2, 13] };
    value.pattern = { step: "child", at: [2, 14], left: base, right: base, [side]: value.pattern };
    assert.throws(() => validateStoredDom(dom, "p.md", loader.unicode), /nested more than 256 deep/);
    assert.throws(() => read(side === "left" ? "(" + source + "↘B)" : "(B↘" + source + ")"), /nested more than 256 deep/);
  }
});

test("written steps bind rule names in the owning stage and substitute both template parameters", () => {
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text q(foo, bar) | q(bar, foo)",
    "%rule foo A", "%rule bar B", "%rule q(@X, @Y) $a:A", "%conditions $a ≅ #(@X↘@Y)"]);
  const rules = pipeline.stages[0].probe.rules;
  for (const [left, right] of [["foo", "bar"], ["bar", "foo"]]) {
    const rule = rules.get(`q(${left}, ${right})`);
    const pattern = rule.alternatives[0].clauses.conditions[0].right.pattern;
    assert.deepEqual(pattern, { step: "child", at: [8, 22], left: { name: left, at: [8, 20] }, right: { name: right, at: [8, 23] } });
  }
  assert.throws(() => pipelineOf(["%stage first", "%ambiguity-resolution greedy", "%rule text A", "%const $OUTPUTS {}",
    "%rule local A", "%stage second", "%ambiguity-resolution greedy", "%rule text B", "%const $P #(B↘local)"]),
    /p.md:10:15: local is not a rule of stage second/);
  assert.doesNotThrow(() => pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text A",
    "%const $WRONG [1]", "%const $UNUSED #($WRONG↘A)"]));
});

test("path steps keep fault sites and pack independent ancestor columns", async () => {
  const { PatternMachine } = await import("../src/patterns.js");
  const { auditNotes50 } = await import("../src/format50/audit.js");
  const lines = ["%stage main", "%ambiguity-resolution lazy", "%rule text $x:route",
    '%conditions $x ≅ #(⋮ (foo="a"↘bar))'];
  for (const [body, inputs] of [['foo "x" | other "y"', ["ax", "ay"]], ['other "y" | foo "x"', ["ay", "ax"]]]) {
    const pipeline = pipelineOf([...lines, "%rule route " + body,
      '%rule foo bar → {value: "changed"}', "%rule other bar", '%rule bar "a"']);
    for (const input of inputs) {
      const result = pipeline.parse(input);
      assert.equal(result.error.kind, input === "ax" ? "grammar" : "rejected");
      if (input === "ax") assert.match(result.error.message, /p\.md:5:26: the value test of the pattern atom foo has no proof/);
    }
  }

  const machine = new PatternMachine(Array.from({length:20}, (_, i) =>
    ({step:"below", left:{name:"q" + i}, right:{name:"bar"}})));
  assert.equal(machine.states[machine.empty].columns.filter(rows => rows.length === 2).length, 20);
  assert.equal(machine.states[machine.empty].columns.reduce((max, rows) => Math.max(max, rows.length), 0), 2);

  const pairs = Array.from({length:6}, (_, i) =>
    ["child", "below"].map(step => ({step, left:{name:"q" + i}, right:{name:"bar"}}))).flat();
  const paired = new PatternMachine([{union:pairs}]);
  assert.equal(paired.states[paired.empty].columns.reduce((max, rows) => Math.max(max, rows.length), 0), 729);

  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution fewest #(foo↘bar)",
    "%rule text foo | other", "%rule foo bar", "%rule other bar", '%rule bar "a"']);
  assert.deepEqual(auditNotes50(pipeline.stages[0]), [{kind:"step-at-root", use:"ranking step 1 (fewest)",
    document:"p.md", line:3, column:35}]);
});

test("subtraction keeps both quote contexts and resets them at each capture", async () => {
  const { hooks, newWork } = await import("../src/testing.js");
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy",
    "%const $ASIDES #·aside", "%const $MASK $ASIDES ∖ #(·quoted-text↘⋮$ASIDES)", "%rule text quoted-text",
    '%rule quoted-text $a:verb "p" $b:verb | quoted-leaf', "%conditions ($a ∖ $MASK) ≅ ($b ∖ $MASK)",
    '%rule verb "a" [aside] | "[" quoted-text "]"', '%rule quoted-leaf "a" [aside]', '%rule aside "d"']);
  for (const [input, accepts] of [["apad", true], ["[a]p[ad]", false], ["[ad]p[ad]", true]]) {
    const work = newWork();
    hooks.work = work;
    try {
      assert.equal(pipeline.parse(String(input)).ok, accepts);
    } finally {
      hooks.work = null;
    }
    assert.ok(work.projectionWithoutAncestor > 0);
    assert.equal(work.projectionWithAncestor, work.projectionWithoutAncestor);
    assert.ok(work.projectionCacheWithoutAncestor > 0);
    assert.equal(work.projectionCacheWithAncestor, work.projectionCacheWithoutAncestor);
  }
});

test("subtraction takes a template parameter as its mask", () => {
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy",
    '%rule text item(= #·"a")', '%rule item(@Mask) $x:"a"', "%conditions ¬($x ∖ @Mask).present"]);
  assert.equal(pipeline.parse("a").ok, true);
});

test("subtraction chooses the mask on the proof and preserves the first operand fault", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}",
    "%const $P #·r", "%const $Q #·unused", "%rule text $x:r"];
  const body = ['%rule r "a"', '%rule unused "u"'];
  for (const mask of ["($x.present ? #·r | #·unused)", "(1 = 1 ? #·r | #·unused)",
    '(($x.span.parse("a") ? #·r | #·unused) ∪ #·unused)', "($P ∪ $Q)"]) {
    const result = pipelineOf([...head, "%conditions ¬($x ∖ " + mask + ").present", ...body]).parse("a");
    assert.equal(result.ok, true, result.error?.message);
  }
  for (const predicate of ['("q".split("").join() ∖ #·r).present',
    '($x ∖ "q".split("").join()).present', '($x ∖ "q".split("")) ≅ ($x ∖ "q".split(""))']) {
    for (const clause of ["%conditions " + predicate, "%emit (" + predicate + ')? ${Seen,value: image:"s"}']) {
      const result = pipelineOf([...head, clause, ...body]).parse("a");
      assert.match(result.error?.message ?? "", /split has an empty delimiter/);
    }
  }
  const self = "($x ∖ #·unused) ≅ ($x ∖ #·unused)";
  for (const clause of ["%conditions " + self, "%emit (" + self + ')? ${Seen,value: image:"s"}']) {
    const result = pipelineOf([...head,clause,...body]).parse("a");
    assert.match(result.error?.message ?? "", /a structural comparison cannot compare a binding with itself/);
  }
});

test("subtraction reads survivor fields and only the keys that a mask tests", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", "%rule text $x:r"];
  for (const read of ["($x ∖ #·unused).flags.has(K)", "($x ∖ #·unused).has-value(K)",
    "($x ∖ #·unused).has-value(K) ∧ ¬($x ∖ #·unused).flags.has-value(K)",
    "($x ∖ #·unused)'K = \"kept\"", "¬($x ∖ #·r<K>).present", "¬($x ∖ #·r<¬Z>).present"]) {
    const body = ['%rule r "a" → {K:"kept",("q".split("").present)? Unused}', '%rule unused "u"'];
    const recognized = pipelineOf([...head, "%conditions " + read, ...body]).parse("a");
    assert.equal(recognized.ok, true, recognized.error?.message);
    const selected = pipelineOf([...head, "%emit (" + read + ')? ${Seen,value: image:"s"}', ...body]).parse("a");
    assert.equal(selected.ok, true, selected.error?.message);
    assert.equal(selected.stages[0].output.length, 1);
  }
});

test("subtraction gives the splice reader a conditional target or a located refusal", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", "%rule text $x:r"];
  const body = ["%rule r *a", '%rule a "a"', '%rule unused "u"'];
  for (const [test, yes, no, fault] of [
    ["$x.present", "unused", "a", null], ["$x.present", "a", "unused", /splice of a conflicts/],
    ['"q".split("").present', "a", "a", /splice of a conflicts/],
    ['"q".split("").present', "unused", "a", /cannot yet decide/],
    ['"q".split("").present', "unused", "unused", null]]) {
    const guard = "(1 = 2 ∧ ($x ∖ (" + test + " ? #·" + yes + " | #·" + no + ")).present)";
    const result = pipelineOf([...head, "%emit " + guard + '? ${Seen,value: image:"s"}', ...body]).parse("a");
    if (fault) assert.match(result.error?.message ?? "", fault);
    else assert.equal(result.ok, true, result.error?.message);
  }
});

test("format 50 structural binding keeps exact edits and orders body reads", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%rule f(@X) @X"];
  const edit = '%redefine-rule f("a") "b"';
  const text = '%rule text $x:f("a")\n%conditions $x ≅ #·f("a")';
  for (const definitions of [[edit,text],[text,edit]]) {
    assert.equal(pipelineOf([...head,...definitions]).parse("b").ok,true);
  }
  assert.throws(() => pipelineOf([...head,'%rule text z("a") missing']), /unknown template z/);
  assert.throws(() => pipelineOf([...head,'%rule text f($UNBOUND) missing']), /\$UNBOUND is not defined/);
  assert.throws(() => pipelineOf([...head,'%rule text missing f($UNBOUND)']), /missing is not a rule/);
});

test("format 50 structural binding keeps the pattern category of forwarded actuals", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}"];
  const emit = '%emit ($x ≅ #·@T)? ${Seen,value: image:"s"}';
  for (const call of ["f(r)", "relay(r)"]) {
    const result = pipelineOf([...head,"%rule text " + call,"%rule relay(@V) f(@V)",
      "%rule f(@T) $x:r",emit,'%rule r "a"']).parse("a");
    assert.equal(result.ok,true,result.error?.message);
    assert.equal(result.stages[0].output.length,1);
  }
});

test("format 50 structural binding uses the same tested atom at every reader", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}",
    "%rule text relay(r)", "%rule relay(@V) f(@V)", "%rule f(@T) $x:root"];
  for (const test of ["$x ≅ #root⁅ @T<K> ⁆", "¬($x ∖ #(root↘@T<K>) ≅ $x)"]) {
    const rules = [...head,"%conditions " + test,'%emit (' + test + ')? ${Seen,value: image:"s"}',
      "%rule root r",'%rule r "a" → {K}'];
    const result = pipelineOf(rules).parse("a");
    assert.equal(result.ok,true,result.error?.message);
    assert.equal(result.stages[0].output.length,1);
  }
});

test("format 50 structural binding leaves a bad endpoint on its reader", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}",
    "%rule text f(= 9)", "%rule f(@T) $x:r"];
  for (const phase of ["recognition", "publication"]) {
    for (const skip of [false,true]) {
      const test = (skip ? "1 = 1 ∨ " : "") + "($x ≅ #(r↘@T))";
      const clause = phase === "recognition" ? "%conditions " + test
        : "%emit (" + test + ')? ${Seen,value: image:"s"}';
      const result = pipelineOf([...head,clause,'%rule r "a"']).parse("a");
      assert.equal(result.ok,skip,result.error?.message);
      if (!skip) assert.match(result.error?.message ?? "", /path step needs two patterns/);
    }
  }
});

test("subtraction reads function results and independent masks on the reached proof", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}",
    '%const $FIRST $y ↦ ($y ∖ (\'.has(K) ? #·tail | #·word))',
    '%const $SECOND $y ↦ (\'.has(Z) ? #(·r⁅ ·word ⁆ ∪ ·r⁅ ·tail ⁆) | #·unused)',
    "%rule text $x:r"];
  const test = "($FIRST($x) ∖ $SECOND($x)).present";
  const alternatives = ["word tail → {K}", "word tail → {K,Z}", "word tail → {Z}"];
  for (const order of [alternatives,[...alternatives].reverse()]) {
    const lines = [...head,"%conditions " + test,'%emit (' + test + ')? ${Seen,value: image:"s"}',
      "%rule r " + order.join(" | "), '%rule word "a"', '%rule tail "b"', '%rule unused "u"'];
    const result = pipelineOf(lines).parse("ab");
    assert.equal(result.ok,true,result.error?.message);
    assert.equal(result.stages[0].output.length,1);
  }
});

test("subtraction keeps the selector diagnostic when the view is absent", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", "%rule text $x:r"];
  const rules = ['%rule r "a" → {K:"v",lower:"v",value:"a",image:"a"}'];
  for (const key of ["K","lower","value","image"]) {
    const test = "($x ∖ #·r)'" + key + ' = "v"';
    for (const clause of ["%conditions " + test, '%emit (' + test + ')? ${Seen,value: image:"s"}']) {
      const result = pipelineOf([...head,clause,...rules]).parse("a");
      const column = [...clause.slice(0,clause.indexOf("'"))].length + 1;
      assert.match(result.error?.message ?? "", new RegExp("p.md:[0-9]+:" + column + ": a property read needs a node or bag"));
    }
  }
});

test("subtraction demands identity only from the selected comparison source", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%rule text $x:r $y:s $z:r"];
  const body = ['%rule r "a" → {K}', '%rule s "a" | s', '%rule unused "u"'];
  for (const key of ["K","Z"]) {
    const guard = "(($x.has(" + key + ") ? $x | $y) ∖ #·unused) ≅ $z";
    const result = pipelineOf([...head,"%conditions " + guard,...body]).parse("aaa");
    assert.equal(result.ok,key === "K",result.error?.message);
    if (key === "Z") assert.match(result.error?.message ?? "", /tree comparison demands a cycle s → s/);
  }
});

test("subtraction audit follows mask constants and exempts direct roots", async () => {
  const { auditNotes50 } = await import("../src/format50/audit.js");
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}",
    "%const $MASK #·e", "%const $ALIAS $MASK", "%const $STEP #(root↘e)", "%const $CHOICE (1 = 2 ? #·unused | $ALIAS)"];
  const tail = ["%rule root e", '%rule e "a"', "%erased", '%rule unused "u"'];
  for (const mask of ["#·e", "$ALIAS", "#(root↘e)", "$STEP", "$CHOICE"]) {
    for (const phase of ["recognition", "publication"]) {
      const guard = "($x ∖ " + mask + ").present";
      const clause = phase === "recognition" ? "%conditions " + guard : "%emit (" + guard + ')? ${Seen,value: image:"s"}';
      const pipeline = pipelineOf([...head, "%rule text $x:root", clause, ...tail]);
      const notes = auditNotes50(pipeline.stages[0]);
      assert.deepEqual(notes.map(({kind, name, use}) => [kind, name, use]),
        [["erased-pattern", "e", "subtraction mask in alternative 1 of text"]]);
    }
  }
  for (const source of ["$x:e", "$x:root"]) {
    const mask = source === "$x:e" ? "$ALIAS" : "#(⋮ e)";
    const pipeline = pipelineOf([...head, "%rule text " + source, "%conditions ($x ∖ " + mask + ").present", ...tail]);
    const notes = auditNotes50(pipeline.stages[0]);
    assert.equal(notes.some(note => note.kind === "erased-pattern"), source !== "$x:e");
  }
  const pipeline = loaders.loadPipelineSources({
    "p.md": ["```jbogenbau", "%stage main", '%include "patterns.md"', ...head.slice(1,3),
      "%rule text $x:root", '%emit (($x ∖ $ALIAS).present)? ${Seen,value: image:"s"}', ...tail, "```"].join("\n"),
    "patterns.md": ["```jbogenbau", "%const $ALIAS $MASK", "%const $MASK #·e", "```"].join("\n"),
  }, "p.md");
  const [note] = auditNotes50(pipeline.stages[0]).filter(item => item.kind === "erased-pattern");
  assert.equal(note?.document, "patterns.md");
  assert.equal(note?.line, 3);
});

test("format 50 marker records round trip through both readers and supplied DOM", async () => {
  const { Loader50 } = await import("../src/format50/loader.js");
  const { canonicalArgument, templateBodyText } = await import("../src/templates.js");
  const { printCall, printExpression } = await import("../src/format50/print.js");
  const { createTransitionCompiler } = await import("../../../tools/transition-compiler.js");
  const { readFileSync } = await import("node:fs");
  const fence = "```";
  const markdown = (/** @type {string[]} */ lines) => [fence + "jbogenbau", ...lines, fence, ""].join("\n");
  const read = (/** @type {string} */ path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const doc = markdown([
    "%stage main",
    '%rule text ⊢ "⊣" A ⊣',
    "%conditions $.preceded-by(⊢ | prior), $.followed-by(next | (⊣)), $.parse(⊢ A ⊣ …)",
    "%rule calls f(⊢, A | ⊣, (⊣))",
    '%rule glyph "⊢" -- ⊢ and ⊣ stay in this comment',
  ]);
  const loader = new Loader50(path => path === "p.md" ? doc : read(path));
  const dom = loader.documentDom("p.md", []);
  const compiler = createTransitionCompiler();
  const serialized = JSON.parse(JSON.stringify(dom));
  assert.deepEqual(compiler.compileDocument(doc, "p.md"), serialized);
  const unicodeFile = "data/unicode/unicode.txt";
  const withEmojiMarkers = createTransitionCompiler(path => path === unicodeFile
    ? read(unicodeFile) + "emoji-presentation 22A2 22A3\n"
    : undefined);
  assert.deepEqual(withEmojiMarkers.compileDocument(doc, "p.md"), serialized);
  const rule = dom.rules[0];
  const body = rule.alternatives[0].expr;
  assert.deepEqual(body.seq[0], { marker: "⊢", at: [3, 12] });
  assert.deepEqual(body.seq[1], { literal: { string: "⊣" } });
  assert.deepEqual(body.seq[3], { marker: "⊣", at: [3, 20] });
  assert.deepEqual(rule.conditions[0].args[0], { marker: "⊢", at: [4, 27] });
  assert.equal(rule.conditions[1].args[1].marker, "⊣");
  const call = dom.rules[1].alternatives[0].expr;
  assert.deepEqual(call.args[0], { marker: "⊢", at: [5, 15] });
  assert.equal(call.args[1].targets[1].marker, "⊣");
  assert.equal(call.args[2].marker, "⊣");
  assert.equal(canonicalArgument(call.args[0], loader.unicode), "⊢");
  assert.equal(printCall(call, loader.unicode), "f(⊢, A | ⊣, ⊣)");
  const query = printExpression(rule.conditions[2], loader.unicode);
  assert.equal(query, "$.parse(⊢ A ⊣ …)");
  const printed = markdown(["%stage main", "%rule text " + templateBodyText(body, loader.unicode),
    "%conditions " + rule.conditions.map((/** @type {any} */ c) => printExpression(c, loader.unicode)).join(", "),
    "%rule calls " + printCall(call, loader.unicode)]);
  const reread = loader.readDocument(printed, "print.md").dom;
  const withoutPositions = (/** @type {any} */ value) => JSON.stringify(value, (key, item) => key === "at" ? undefined : item);
  assert.equal(withoutPositions(reread.rules), withoutPositions(dom.rules.slice(0, 2)));
  loader.supplyDom("supplied.md", JSON.stringify(dom));
  assert.deepEqual(JSON.parse(JSON.stringify(loader.documentDom("supplied.md", []))), JSON.parse(JSON.stringify(dom)));
});

test("format 50 marker records require a kind and positive position", async () => {
  const { validateStoredDom } = await import("../src/format50/loader.js");
  const assertFault = (/** @type {object} */ body, /** @type {RegExp} */ message) => {
    const doc = { format: 50, constants: [], directives: [], rules: [
      { name: "text", op: "define", alternatives: [{ gates: [], expr: body }], conditions: [], at: [2, 1] },
    ] };
    assert.throws(() => validateStoredDom(doc, "p.md", undefined), message);
  };
  assertFault({ marker: "end", at: [2, 12] }, /"marker" of a marker record cannot be "end"/);
  assertFault({ marker: "⊣" }, /marker record needs "at"/);
  assertFault({ marker: "⊣", at: [2, 0] }, /marker record has an invalid position/);
  assertFault({ marker: "⊣", at: [2, 12], ref: "A" }, /unknown member|overlapping/);
  assertFault({ capture: "x", expr: { marker: "⊣", at: [2, 15] } }, /capture|expr/);
});

test("format 50 marker selectors keep their written forms and error sites", async () => {
  const { Loader50, validateStoredDom } = await import("../src/format50/loader.js");
  const { printExpression } = await import("../src/format50/print.js");
  const { readFileSync } = await import("node:fs");
  const read = (/** @type {string} */ path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const fence = "```";
  const markdown = (/** @type {string} */ clause) =>
    [fence + "jbogenbau", "%stage main", '%rule text "a"', "%conditions " + clause, fence, ""].join("\n");
  const loader = new Loader50(read);
  const dom = loader.readDocument(markdown("$.isolated.parse(⊢ \"a\" ⊣)"), "p.md").dom;
  const condition = dom.rules[0].conditions[0];
  assert.deepEqual(condition.receiver, { method: "isolated", receiver: { capture: "" }, args: [], at: [4, 14] });
  assert.equal(printExpression(condition, loader.unicode), '$.isolated.parse(⊢ "a" ⊣)');
  for (const bad of ["$.isolated()", "$.isolated(1)"]) {
    assert.throws(() => loader.readDocument(markdown(bad), "p.md"), /p\.md:4:14: method \.isolated omits parentheses/);
  }
  assert.throws(() => loader.readDocument(markdown("$.followed-by(⊢)"), "p.md"),
    /p\.md:4:27: ⊢ cannot be a target of \.followed-by/);
  assert.throws(() => loader.readDocument(markdown("$.preceded-by(A | ⊣)"), "p.md"),
    /p\.md:4:31: ⊣ cannot be a target of \.preceded-by/);

  const supplied = loader.readDocument(markdown("$.followed-by(⊣)"), "targets.md").dom;
  supplied.rules[0].conditions[0].args[0].marker = "⊢";
  assert.throws(() => validateStoredDom(supplied, "targets.md", loader.unicode),
    /targets\.md:4:27: ⊢ cannot be a target of \.followed-by/);
});

test("format 50 marker selector retirement rejects warmed records and leaves format 49 valid", async () => {
  const { Loader50 } = await import("../src/format50/loader.js");
  const { loadPipelineSources } = await import("../src/node.js");
  const { createTransitionCompiler } = await import("../../../tools/transition-compiler.js");
  const { readFileSync } = await import("node:fs");
  const fence = "```";
  const source = [fence + "jbogenbau", "%stage main", "%ambiguity-resolution greedy", '%rule text "a"',
    "%conditions $.starts-input, $.ends-input", fence, ""].join("\n");
  const read = (/** @type {string} */ path) => path === "p.md" ? source : readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const compiler = createTransitionCompiler(path => path === "p.md" ? source : undefined);
  const message = /p\.md:5:14: format 50 retires \.starts-input; use the ⊢ marker/;
  assert.throws(() => compiler.compileDocument(source, "p.md"), message);
  const stored = compiler.pipelineReadings("p.md", { preserveRetiredSelectors: true }).get("p.md")[0].entry;
  const loader = new Loader50(read);
  for (const warm of [false, true]) {
    if (warm) loader.usePreparsed({ format: 50, bootstrap: loader.bootstrapHash, unicode: loader.unicodeHash,
      properties: loader.propertiesHash, documents: { "p.md": stored } });
    assert.throws(() => loader.documentDom("p.md", []), message);
  }
  assert.equal(loader.cacheHits.includes("p.md"), false);
  assert.equal(loadPipelineSources({ "p.md": source }, "p.md").parse("a").ok, true);
});

test("format 50 markers use the stage bounds on source and cached paths", async () => {
  const { Loader50 } = await import("../src/format50/loader.js");
  const { createTransitionCompiler } = await import("../../../tools/transition-compiler.js");
  const { readFileSync } = await import("node:fs");
  const document = "p.md";
  const source = ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy",
    '%rule text ⊢ "a" $x:"b" ("c" | "d") ⊣',
    '%conditions $x.parse(before), $x.isolated.parse(⊢ "b" ⊣), ¬$x.parse(⊢ "b" ⊣)',
    '%rule before "b"',
    '%conditions $.following-tokens.parse("c" …), $.preceding-tokens.parse(… "a")',
    "```", ""].join("\n");
  const read = (/** @type {string} */ name) => name === document ? source : readFileSync(new URL("../" + name, import.meta.url), "utf8");
  const compiler = createTransitionCompiler(name => name === document ? source : undefined);
  const stored = compiler.pipelineReadings(document).get(document)[0].entry;
  for (const path of ["source", "supplied", "warm"]) {
    const loader = new Loader50(read);
    if (path === "supplied") loader.supplyDom(document, JSON.stringify(stored.dom));
    if (path === "warm") loader.usePreparsed({ format: 50, bootstrap: loader.bootstrapHash, unicode: loader.unicodeHash,
      properties: loader.propertiesHash, documents: { [document]: stored } });
    const pipeline = loader.pipeline(document);
    for (const input of ["abc", "abd", "abd", "abc"]) {
      const result = pipeline.parse(input);
      assert.equal(result.ok, input === "abc", result.error?.message);
      if (result.ok) assert.deepEqual(result.stages[0].root.children.map((/** @type {any} */ child) => child.span), [[0,1],[1,2],[2,3]]);
    }
    if (path === "warm") assert.ok(loader.cacheHits.includes(document));
  }
});

test("format 50 markers distinguish coverage, isolation, and restored receiver kind", () => {
  const parses = (/** @type {string} */ body, /** @type {string[]} */ conditions, /** @type {string} */ input) =>
    pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text " + body,
      ...(conditions.length ? ["%conditions " + conditions.join(", ")] : []), '%rule other "b"']).parse(input);
  assert.equal(parses("⊢ ⊣ ⊣", [], "").ok, true);
  assert.equal(parses("⊢ _ ⊣", [], "").ok, false);
  assert.equal(parses('$x:"a" "b"', ['$x.isolated.parse(⊢ "a" ⊣)', '¬$x.parse(… "a" ⊣ …)',
    '$x.following-tokens.parse(… "b" ⊣)', '¬$x.following-tokens.parse(⊣ …)'], "ab").ok, true);
  assert.equal(parses('"a"', ["$.followed-by(⊣ | other)"], "a").ok, true);
  assert.equal(parses('$x:"a"', ['$x.present ∨ $x.without-elision.isolated.parse(… other)'], "a").ok, true);
  assert.match(parses('$x:"a"', ['$x.without-elision.isolated.parse(… other)'], "a").error?.message ?? "",
    /p\.md:5:40: suffix parse requires an ordinary span, not a restored span/);
});

test("format 50 marker templates keep the actual position of a wrong direction", () => {
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy",
    '%rule text "b" | "a" f(⊢)', '%rule f(@Edge) ε', "%conditions $.followed-by(@Edge)"]);
  const skipped = pipeline.parse("b");
  assert.equal(skipped.ok, true, skipped.error?.message);
  assert.match(pipeline.parse("a").error?.message ?? "", /p\.md:4:24: .*⊢ cannot be a target of \.followed-by/);
});

test("format 50 markers keep the written priority of restored queries", () => {
  for (const [receiver, next, expected] of [
    ["$x.without-elision", "T", false],
    ["$x", "T", true],
    ["$x.without-elision.isolated", "T", true],
    ["$x.without-elision", "U", true],
  ]) {
    const lines = ["%stage main", "%ambiguity-resolution greedy", "%rule text $x:c " + next,
      "%conditions " + receiver + ".parse(rival)", "%rule c X [+T]", "%rule rival X [+T]"];
    const tokens = ["X", next].map((key, index) => ({ text:key, props:{[key]:true},
      span:/** @type {[number,number]} */ ([index,index + 1]), source:/** @type {[number,number]} */ ([index,index + 1]) }));
    const result = pipelineOf(lines).parse("X" + next, {tokens});
    assert.equal(result.ok, expected, receiver + " on X " + next);
  }
});

test("format 50 marker J1 ends a comment at a line break or the physical end", async () => {
  const { readFileSync } = await import("node:fs");
  const lexical = readFileSync(new URL("../grammars50/gencmu/jbogenbau/lexical.md", import.meta.url), "utf8");
  const comment = lexical.slice(lexical.indexOf("%rule comment\n"), lexical.indexOf("\n```", lexical.indexOf("%rule comment\n")));
  assert.ok(comment.startsWith("%rule comment"));
  const lines = ["%stage main", "%ambiguity-resolution greedy", ...comment.split("\n")];
  const clipped = pipelineOf([...lines, '%rule text $x:("-" "-" "a" "b") _', '%conditions $x.parse(comment)']);
  assert.equal(clipped.parse("--abc").ok, false);
  assert.equal(clipped.parse("--ab\n").ok, true);
  assert.equal(clipped.parse("--ab\r").ok, true);
  const tokens = [..."--ab "].map((char, index) => ({ text:char, props:{ value:index === 4 ? "" : char },
    span:/** @type {[number,number]} */ ([index,index + 1]), source:/** @type {[number,number]} */ ([index,index + 1]) }));
  assert.equal(clipped.parse("--ab ", {tokens}).ok, false);
  assert.equal(pipelineOf([...lines, "%rule text comment"]).parse("--abc").ok, true);
});

test("marker queries settle restored completion faults in each coverage mode", () => {
  const tokens = supplied("abcd".split("").map(text => ({text, props: {[text.toUpperCase()]: true}})));
  for (const receiver of ["$x", "$x.without-elision", "$x.without-elision-except(term)", "$x.without-elision.isolated"]) {
    const whole = receiver + ".parse(short)";
    const prefix = receiver + ".parse(short …)";
    for (const [guard, fault] of [[whole, false], [prefix, true], [`¬${whole} ∧ ${prefix}`, true], [`${prefix} ∧ ¬${whole}`, true]]) {
      const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%rule text $x:cap D",
        `%conditions ${guard}`, "%rule cap A B C", "%rule short ^A ^B",
        "%conditions ¬$.followed-by(Z | ⊣)", "%rule term T"]);
      const result = pipeline.parse("a b c d", {tokens});
      assert.equal(result.error?.kind, fault ? "grammar" : "rejected", guard);
      if (fault) assert.match(result.error.message, /a route has more than one primary/);
    }
  }
});

test("marker token lists keep each occurrence's ambient interval", () => {
  const pipeline = pipelineOf(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}",
    "%rule text A $x:B C",
    '%emit $x.isolated.tokens.any($t ↦ $t.following-tokens.source-text = "" ∧ $t.span.preceding-tokens.source-text = "" ∧ $t.has(B)) ∧ $x.tokens.any($t ↦ $t.following-tokens.source-text = "c") ? ε{value:"yes",image:"Y"}']);
  const tokens = supplied("abc".split("").map(text => ({text, props: {[text.toUpperCase()]: true}})));
  const result = pipeline.parse("a b c", {tokens});
  assert.equal(result.ok, true);
  assert.equal(result.stages[0].output.length, 1);
  assert.equal(result.stages[0].output[0].props.value("value"), "yes");
});

test("marker template choices supply the same targets and bags to both readers", () => {
  const tokens = supplied("abc".split("").map(text => ({text, props: {[text.toUpperCase()]: true}})));
  for (const actual of ["⊣ | C","C | ⊣","⊣ | c","⊣","C"]) {
    const rules = ["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}",
      `%rule text A f(${actual}) c`,"%rule c C","%rule f(@M) B"];
    const recognition = pipelineOf([...rules,"%conditions $.followed-by(@M)"]).parse("a b c",{tokens});
    const publication = pipelineOf([...rules,'%emit $.followed-by(@M) ? ε{value:"yes",image:"Y"}']).parse("a b c",{tokens});
    assert.equal(recognition.ok, actual !== "⊣", actual);
    assert.equal(publication.ok, true, publication.error?.message);
    assert.equal(publication.stages[0].output.length, Number(actual !== "⊣"), actual);
  }
  const grammar = ["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:f(C | ⊣)",
    '%emit $x.has(A) ? ε{value:"yes",image:"Y"}',"%rule f(@M) A | @M"];
  const result = pipelineOf(grammar).parse("a",{tokens:tokens.slice(0,1)});
  assert.equal(result.ok, true, result.error?.message);
  assert.equal(result.stages[0].output.length, 0);
});

test("marker template faults locate the actual through waiting calls", () => {
  const head = ["%stage main","%ambiguity-resolution greedy"];
  const tokens = supplied([A]);
  const parse = rules => pipelineOf([...head,...rules]).parse("a",{tokens});
  const direct = parse(["%rule unused f(⊢)","%rule text f(⊢)","%rule f(@M) A","%conditions $.followed-by(@M)"]);
  assert.match(direct.error?.message ?? "", /^p\.md:5:14: ⊢ cannot be a target/);
  const forwarded = parse(["%rule unused g(B | ⊢)","%rule text g(B | ⊢)","%rule g(@M) f(@M)",
    "%rule f(@M) A","%conditions $.followed-by(@M)"]);
  assert.match(forwarded.error?.message ?? "", /^p\.md:5:18: ⊢ cannot be a target/);
  const embedded = actual => parse([`%rule unused g(${actual})`,`%rule text g(${actual})`,
    "%rule g(@M) h(C | @M)","%rule h(@M) f(B | @M)","%rule f(@M) A","%conditions $.followed-by(@M)"]);
  assert.match(embedded("Z | ⊢").error?.message ?? "", /^p\.md:5:18: ⊢ cannot be a target/);
  assert.equal(embedded("⊣").ok, true);
  const elidable = parse(["%rule text f(⊢)","%rule f(@M) [+@M]"]);
  assert.match(elidable.error?.message ?? "", /^p\.md:4:14: an elidable parameter head/);
});

test("marker queries in selected guards bind terminal and compound receivers", () => {
  const tokens = supplied("abc".split("").map(text => ({text, props: {[text.toUpperCase()]: true}})));
  const before = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}"];
  const marker = '%const $F $n ↦ $n.isolated.parse(⊢ B ⊣)';
  const functionGuard = '%rule text A $x:B C\n%emit $F($x) ? ε{value:"yes",image:"Y"}';
  const compoundGuard = '%rule text A $x:(B C)\n%emit $x.followed-by(Z | ⊣) ? ε{value:"yes",image:"Y"}';
  for (const body of [[marker,functionGuard],[compoundGuard]]) {
    const result = pipelineOf([...before,...body]).parse("a b c",{tokens});
    assert.equal(result.ok,true,result.error?.message);
    assert.equal(result.stages[0].output[0].props.value("value"),"yes");
  }
});

test("marker forest predicates read the selected outer bindings", () => {
  const tokens = supplied("abc".split("").map(text => ({text, props: {[text.toUpperCase()]: true}})));
  for (const capture of ["o","v"]) {
    const result = pipelineOf(["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}",
      "%const $DEFAULTS $n ↦ {value:$n.children!'value.join(),image:$n.children!'image.join()}",
      "%rule text $o:A $v:bb C",`%emit $v.isolated.parse(mark).any($r ↦ $r'run = $${capture}'value) ? ε{value:"yes",image:"Y"}`,
      "%rule bb B","%rule mark ⊢ $c:B ⊣ → {run:$c'value}"]).parse("a b c",{tokens});
    assert.equal(result.ok,true,result.error?.message);
    assert.equal(result.stages[0].output.length,Number(capture === "v"));
  }
});
