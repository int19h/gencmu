import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { createDifferential, operandMutations } from "./differential.js";
import { createTransitionCompiler } from "../transition-compiler.js";
import { validateDefinitionNullability50, validateDocument50 } from "../../lib/js/src/format50/validate.js";
import path from "node:path";
import { bundledGrammarsDirectory, loaderForNotation } from "../../lib/js/src/node.js";
import { Loader50 } from "../../lib/js/src/format50/loader.js";

const createObserved = observeDocument => createTransitionCompiler(undefined, { observeDocument });
const differential = createDifferential();
after(() => differential.finish("validation inputs"));
const compiler = differential.compiler();
const fenced = source => "\x60\x60\x60jbogenbau\n" + source + "\n\x60\x60\x60";
const read = source => compiler.compileDocument(fenced(source), "probe.md");
const loaders50 = loaderForNotation(50);

/**
 * The outcome of a parse of a probe, whose lines keep the numbers that read
 * gives them: a pipeline document includes the probe under one stage. The
 * probe gets a resolution, a start rule text that reads r, an output mask
 * that publishes k and K, and default strings, where it has none of its own.
 * @param {string} source
 * @param {string | object[]} input a text, or the keys of each caller token
 */
function run50(source, input, options = {}) {
  const pipeline = loaders50.loadPipelineSources({
    "pipeline.md": fenced('%stage s\n%include "probe.md"'),
    "probe.md": fenced(probeText(source)),
  }, "pipeline.md");
  return parsed(pipeline, input, options);
}

/**
 * The text of a probe with the declarations that run50 adds.
 * @param {string} source
 */
function probeText(source) {
  const extra = [
    ...(/^%ambiguity-resolution/m.test(source) ? [] : ["%ambiguity-resolution greedy"]),
    ...(/^%rule text\b/m.test(source) ? [] : ["%rule text r"]),
    ...(/\$OUTPUTS/.test(source) ? [] : ["%const $OUTPUTS {k, K}"]),
    ...(/\$DEFAULTS/.test(source) ? [] : ['%const $DEFAULTS $n ↦ {value: "v", image: "i"}']),
  ];
  return source + "\n" + extra.join("\n");
}

/**
 * The outcome of a parse of a pipeline.
 * @param {any} pipeline
 * @param {string | object[]} input
 * @param {object} options
 */
function parsed(pipeline, input, options) {
  if (!Array.isArray(input)) {
    const result = pipeline.parse(input, options);
    return result.ok ? "ok" : `${result.error.kind}: ${result.error.message}`;
  }
  const tokens = input.map((props, index) => ({ text: "t", props, span: [index, index + 1], source: [index * 2, index * 2 + 1] }));
  const result = pipeline.parse(tokens.map(token => token.text).join(" "), { tokens, ...options });
  return result.ok ? "ok" : `${result.error.kind}: ${result.error.message}`;
}

/**
 * The outcome of a parse of a probe whose DOM is supplied in place of its
 * source (Loader50, supplyDom).
 * @param {string} source
 * @param {any} dom the DOM of the probe text
 * @param {string | object[]} input
 */
function runDom50(source, dom, input) {
  const texts = new Map([["pipeline.md", fenced('%stage s\n%include "probe.md"')], ["probe.md", fenced(probeText(source))]]);
  const root = path.dirname(bundledGrammarsDirectory());
  /** @param {string} file */
  const bundled = file => {
    const name = path.join(root, file === "data/unicode/unicode-names-reference.txt" ? "data/unicode/unicode-names.txt" : file);
    return fs.existsSync(name) ? fs.readFileSync(name, "utf8") : undefined;
  };
  const loader = new Loader50(/** @type {any} */ (file => texts.get(file) ?? bundled(file)), file => texts.has(file));
  loader.supplyDom("probe.md", JSON.stringify(dom));
  return parsed(loader.pipeline("pipeline.md"), input, {});
}

/**
 * Asserts that a document loads and that a parse that reaches its fault
 * reports the fault at its written place (docs/engine.md, "Load and specialization").
 * @param {string} source
 * @param {string | object[]} input
 * @param {RegExp} message
 * @param {number} [line]
 * @param {number} [column]
 */
function assertReached(source, input, message, line, column, options = {}) {
  read(source);
  const outcome = run50(source, input, options);
  const at = /^grammar: probe\.md:(\d+):(\d+): (.*)$/.exec(outcome);
  assert.ok(at, `${source}: ${outcome}`);
  assert.match(at[3], message, source);
  if (line !== undefined) assert.equal(Number(at[1]), line, `${source}: ${outcome}`);
  if (column !== undefined) assert.equal(Number(at[2]), column, `${source}: ${outcome}`);
}

/**
 * assertReached with the place as one pair.
 * @param {string} source
 * @param {string | object[]} input
 * @param {RegExp} message
 * @param {[number, number]} place
 */
function assertReachedAt(source, input, message, [line, column]) {
  assertReached(source, input, message, line, column);
}

/** The line and column of the first line of a source that holds an anchor. */
function placeOf(/** @type {string} */ source, /** @type {string} */ anchor, first = 2) {
  const lines = source.split("\n");
  const index = lines.findIndex(line => line.includes(anchor));
  return [index + first, lines[index].indexOf(anchor) + 1];
}

for (const source of [
  '%const $K (1 = 1 ? {A} | {a: 1})',
  '%const $K (1 = 1 ? {} | {a: "x"})',
  '%const $K [{}, {a: 1}]',
  '%const $X [["a"]] ∖ ["a"]',
  '%const $X [["a"], ["b"]] ∖ ["a"]',
  '%rule r\n  | $x:"a"\n  | "b" → {(["a"].all($x ↦ $x = "a"))? k: "yes"}',
  '%rule r $x:"a"\n%conditions $x.followed-by(r) ∧ ["a"].all($y ↦ $y = "a")',
  '%rule r → {value: 1}\n  | "a" → {value: "ok"}',
  '%rule r → {image: 1}\n  | "a" → {¬image}',
  '%rule 😀 "a"',
  '%rule r $x:"a"\n%conditions $x\'_White_Space',
]) {
  test(`valid document ${source}`, () => {
    const dom = read("%stage s\n" + source);
    assert.equal(validateDocument50(dom), dom);
    assert.equal(validateDocument50(dom, { unicode: compiler.unicode }), dom);
  });
}

test("requirement and target actuals have transparent wrappers at the depth limit", () => {
  const calls = [
    { tag: "A" }, { expression: { string: "a" } },
    { requirements: [{ negated: false, value: { tag: "T" } }] },
    { targets: [{ rule: "a" }, { rule: "b" }] },
  ];
  for (const arg of calls) {
    const dom = read("%rule r f(A)");
    const alt = dom.rules[0].alternatives[0];
    let body = { call: "f", args: [{ ...arg, at: [2, 11] }], at: [2, 9] };
    for (let depth = 0; depth < 255; depth++) body = { seq: [{ ref: "A" }, body] };
    alt.expr = body;
    assert.equal(validateDocument50(dom), dom);
    alt.expr = { seq: [{ ref: "A" }, body] };
    assert.throws(() => validateDocument50(dom), /nested more than 256 deep/);
  }
});

// A read in the own term of an alternative that lacks the capture fails
// the binding rule at load. A read in a shared term, message or emission
// loads, and fails where a parse reaches it (docs/engine.md, "Load and specialization").
for (const [source, anchor, reach] of [
  ['%rule r\n  | [$b:"b"] → {$b? *$c.flags}\n  | $c:"c"', ".flags"],
  ['%rule r\n  | $b:"b" → {(1 = 1)? *$c.flags}\n  | $c:"c"', ".flags"],
  ['%rule r\n  | $b:"b" → {k: ($b\'F ? $c\'v | "x")}\n  | $c:"c"', "'v"],
  ['%rule r\n  | [$b:"b"]\n  | $c:"c"\n%error ($b ? $c\'v | "x")', "'v", ['%rule r\n  | $b:"b"\n  | $c:"c"\n%error ($b ? $c\'v | "x")', "b"]],
  ['%rule r → {($b ∧ $c\'F)? K}\n  | [$b:"b"]\n  | $c:"c"', "'F", ['%rule text → {($b ∧ $c\'F)? K}\n  | [$b:"b"]\n  | $c:"c"\n%emit', "b"]],
  ['%rule r\n  | $b:"b"\n  | $c:"c"\n%emit (1 = 1)? ${*$c.flags}', ".flags", ['%rule r\n  | $b:"b"\n  | $c:"c"\n%emit (1 = 1)? ${*$c.flags}', "b"]],
]) {
  test(`missing capture behind a guard in ${source}`, () => {
    if (reach) {
      assert.ok(read("%stage s\n" + source));
      const [written, input] = /** @type {[string, string]} */ (reach);
      assertReachedAt(written, input, /^\$c is absent from this expansion$/, placeOf(written, anchor));
      return;
    }
    const lines = source.split("\n");
    const index = lines.findIndex(line => line.includes(anchor));
    assert.throws(() => read("%stage s\n" + source), error => {
      assert.equal(error.description, "$c is absent from this expansion");
      assert.deepEqual(error.where, { document: "probe.md", line: index + 3, column: lines[index].indexOf(anchor) + 1 });
      return true;
    });
  });
}

// Each of these faults is a load error under its written form, its binding
// or a duplicate direct entry (docs/engine.md, "Load and specialization").
for (const [source, message, column] of [
  ["%rule r A %conditions $.keys()", /omits parentheses/, 24],
  ['%const $A ["x"].join', /requires parentheses/, 16],
  ["%const $N $x ↦ {($x'key)}", /copy ends with a property selector/, 17],
  ["%const $N $row ↦ [1].all($)", /predicate requires an explicit binder/],
  ["%const $N $row ↦ [1].all(($row))", /predicate requires an explicit binder/],
  ["%const $N $row ↦ [1]!($)", /predicate requires an explicit binder/],
  ["%const $N $row ↦ [1]!.join", /requires parentheses/],
  ["%rule r A %conditions $.value", /unknown method .value/],
  ...["[+(T)]", "[+|T]", "[+&T]", "[+(T A)]", "[+$x:T]", "[+T $x:A]"].map(body =>
    ["%rule r " + body, /ungrouped user terminal/]),
  ...["^(T)", "^($x:A)"].map(body =>
    ["%rule r " + body, /ungrouped symbol or capture/]),
  ...["^*sub", "^$x:*sub"].map(body =>
    ["%rule r " + body, /primary must mark a mandatory child/, 1]),
  ["%rule r [^A]", /primary must mark a mandatory child/],
  ["%rule r { ... $a:A / $b:B }", /chain item or separator cannot bind/],
  ["%rule r f(= $.span)", /argument cannot read or declare captures/],
  ["%rule r f(= $x ↦ [1]!($x ↦ $x))", /cannot hide a live name/],
  ["%const $K {K,K}", /duplicate direct write/, 14],
  ["%rule r ^A → {k:1,k:2}", /duplicate direct write/, 19],
  ["%const $K $x ↦ {k,$x'k}", /duplicate direct write/],
  ["%const $K {f? k:k:1}", /duplicate direct write/],
  ["%const $N 256", /count literal/, 1],
  ["%rule r A %conditions $.at-most(256)", /count literal/],
  ["%const $INPUTS {}", /supplied by the engine/],
  ["%redefine-const $INPUTS {}", /supplied by the engine/],
  ["%rule r T %suppress-warnings a_b", /invalid warning code/],
  ["%rule r _Bogus<A><B>", /once in that order/, 18],
  ["%rule f(A) = g(A)", /plain rule name/, 7],
  ['%const $K {K,K}\n%rule f(A) = g(A)', /duplicate direct write/],
  ["%rule r $x:A %conditions $x ≅ $x", /compare a binding with itself/],
  ["%rule r A %conditions $.followed-by(_White_Space)", /boundary target must be/],
  ["%rule r $x:A %conditions $x.span.tokens.all($x ↦ $x'B)", /cannot hide a live name/],
  ["%rule r {$a:A} %conditions $a.all($n ↦ $a.any($n ↦ $n'B))", /cannot hide a live name/],
  ['%rule r A → {_White_Space: "x"}', /a constructor cannot write an engine key/],
  ["%features f %conditions $x'A", /a feature condition cannot read a named capture/],
]) {
  test(source, () => assert.throws(() => read(source), error =>
    error.kind === "grammar" && message.test(error.description) &&
      (column === undefined || error.where.column === column), message.source));
}

// Each of these documents loads. Its fault waits for the operation that
// reaches it: a route that recognition completes, a ranking pattern that
// specialization selects, or a read, conversion or output item that a parse
// demands (docs/engine.md, "Load and specialization").
for (const [source, input, message, line, column] of [
  ["%rule r ^A ^B", [{ A: true }, { B: true }], /^a route has more than one primary$/, 2, 1],
  ["%rule r (^A | B)", [{ B: true }], /^each route must have one primary or every route must have none$/, 2, 1],
  ["%rule r [$x:A] $x:B", [{ A: true }, { B: true }], /^a route binds \$x twice$/, 2, 1],
  ["%ambiguity-resolution most #r\n%rule r A", [{ A: true }], /^a key step needs an exact local pattern$/, 2, 29],
  ["%rule r [$x:A] B %conditions $x ⟹ $x.onward.parse(A …)", [{ A: true }, { B: true }], /^a method has the wrong receiver or arguments$/, 2, 37],
  ['%rule r {$x:A} %conditions $x\'value = "a"', [{ A: true }], /^a property read needs a node or bag$/, 2, 30],
  ["%rule text {$x:A} %emit $x{K}", [{ A: true }], /^a braced output item needs a node$/],
  ['%rule r A %conditions "x"', [{ A: true }], /^this operand does not have a truth value$/, 2, 1],
  ["%rule r A %conditions ¬1", [{ A: true }], /^this operand does not have a truth value$/, 2, 23],
  ["%const $K {a: $x ↦ $x}\n%rule r A %conditions $K'a = 1", [{ A: true }], /^a key cannot store a function$/, 2, 15],
  ['%rule text → {*$a.flags}\n  | $b:"b"\n  | $a:"a"\n%emit', "b", /^\$a is absent from this expansion$/, 2, 18],
  ['%rule r A %conditions "x" ∧ ("a" = 1)', [{ A: true }], /^this operand does not have a truth value$/, 2, 27],
]) {
  test(`a reached fault in ${source}`, () => assertReached(source, input, message, line, column));
}

// A conditional evaluates only the branch that its test selects, so the
// other branch needs no compatible type (docs/engine.md, "Operators and truth").
test("a conditional checks only its selected branch", () => {
  const source = '%const $K (1 = 1 ? "a" | 2)\n%rule r A %conditions $K = "a"';
  assert.ok(read(source));
  assert.equal(run50(source, [{ A: true }]), "ok");
  assertReached(source.replace("1 = 1", "1 = 2"), [{ A: true }], /^= requires comparable operands of one type$/, 3, 26);
});

test("grouped arguments keep the terminal or rule class of the symbol", () => {
  const { rules } = read("%rule t(@X) @X\n%rule r t((A)) t((a)) t(A) t((_White_Space))\n%rule a B");
  const args = rules[1].alternatives[0].expr.seq.map(call => call.args[0]);
  assert.deepEqual(args.map(({ at, ...symbol }) => symbol), [
    { tag: "A" }, { rule: "a" }, { tag: "A" }, { tag: "_White_Space" },
  ]);
});

test("a parameter atom defers both forms of the origin test to substitution", () => {
  for (const sign of ["", "¬"]) {
    const dom = read(`%rule f(@T) $x:@T\n%conditions $x ≅ #@T<${sign}_Elided>`);
    const { pattern } = dom.rules[0].conditions[0].right;
    assert.equal(pattern.expr.param, "T");
    assert.equal(pattern.requirements[0].negated, sign === "¬");
  }
  assert.throws(() => read("%rule f $x:A\n%conditions $x ≅ #f<_Elided>"), /origin test applies only to a terminal/);
});

test("a DOM fault in a capture read uses its selector in both readers", () => {
  const source = "%rule r $b:A → {*$b.flags}";
  const dom = read(source);
  const value = dom.rules[0].alternatives[0].term.bag[0].value;
  value.receiver.capture = "a";
  const expected = { document: "probe.md", line: value.at[0], column: value.at[1] };
  const matches = error => {
    assert.match(error.description, /\$a is captured by no alternative/);
    assert.deepEqual(error.where, expected);
    return true;
  };
  assert.throws(() => read(source.replace("$b.flags", "$a.flags")), matches);
  assert.throws(() => validateDocument50(dom, { document: "probe.md", unicode: compiler.unicode }), matches);
});

test("a reserved key argument uses the method position in both readers", () => {
  for (const method of ["has", "has-value"]) {
    const source = `%rule r A\n%conditions $.${method}(key)`;
    const dom = read(source);
    const [condition] = dom.rules[0].conditions;
    condition.args[0].key = "_Elided";
    const matches = error => {
      assert.match(error.description, /unknown or forbidden engine key _Elided/);
      assert.deepEqual(error.where, { document: "probe.md", line: condition.at[0], column: condition.at[1] });
      return true;
    };
    assert.throws(() => read(source.replace("key", "_Elided")), matches);
    assert.throws(() => validateDocument50(dom, { document: "probe.md", unicode: compiler.unicode }), matches);
  }
});

test("stored declarations receive the same shape checks as source declarations", () => {
  const dom = read("%rule r $x:A");
  const directive = (name, args) => ({ name, args, at: [2, 1] });
  const cases = [
    [directive("names", ["names.txt"]), /must precede all other declarations/],
    [directive("stage", ["a", "b"]), /takes one stage name/],
    [directive("include", []), /takes one quoted path/],
    [directive("features", ["_f"]), /takes feature names/],
    [directive("elision-only", ["x"]), /takes no operands/],
    [{ name: "ambiguity-resolution", steps: [{ step: "most" }], at: [2, 1] }, /invalid resolution step operand/],
    [{ name: "ambiguity-resolution", steps: [{ step: "greedy" }, { step: "lazy" }], at: [2, 1] }, /invalid resolution policy/],
  ];
  for (const [record, description] of cases) {
    const invalid = { ...dom, directives: [{ ...record, at: [3, 1] }] };
    assert.throws(() => validateDocument50(invalid, { unicode: compiler.unicode }), description);
  }
});

// The own term of an alternative that reads a capture of another
// alternative fails the binding rule at load. A rule term is shared, so its
// read waits for a parse that reaches it.
test("an alternative term fails at load and a rule term waits for a parse", () => {
  const source = '%rule r → {*$a.flags}\n  | $b:"b" → {*$c.flags}\n  | $a:"a"\n  | $c:"c"';
  assert.throws(() => read(source), error => {
    assert.equal(error.description, "$c is absent from this expansion");
    assert.deepEqual(error.where, { document: "probe.md", line: 3, column: 18 });
    return true;
  });
  assertReached('%rule text → {*$a.flags}\n  | $b:"b"\n  | $a:"a"\n  | $c:"c"\n%emit', "b", /^\$a is absent from this expansion$/, 2, 18);
});

test("nullability uses the first expanded production with an error source", () => {
  const warning = { at: [2, 1] };
  const first = { at: [3, 1] };
  const second = { at: [7, 1] };
  const productions = [
    { warning, empty: true },
    { errorSource: second, empty: false },
    { errorSource: first, empty: true },
    { errorSource: second, empty: true },
  ];
  const fault = {};
  assert.throws(() => validateDefinitionNullability50(productions, production => production.empty, (record, description) => {
    assert.equal(record, first);
    assert.match(description, /error production can derive an empty sequence/);
    throw fault;
  }), error => error === fault);
});

test("an explicit function actual can read its own parameter", () => {
  const actual = read("%rule r f(= [1] !($n ↦ $n + 1))").rules[0].alternatives[0].expr.args[0];
  assert.deepEqual(actual.at, [2, 13]);
  assert.deepEqual(actual.expression.by, {
    lambda: "n", body: { op: "+", left: { capture: "n" }, right: { integer: "1" }, at: [2, 27] }, at: [2, 19],
  });
  assert.doesNotThrow(() => read("%rule r A %conditions $.parse(f(= [1] !($n ↦ $n + 1)))"));
});

test("an elidable head keeps its filter, value, and default when omission passes", () => {
  const { optional, elidable, default: value } = read('%rule r [+T<T>="t"≝"t" B]').rules[0].alternatives[0].expr;
  assert.equal(elidable, true);
  assert.deepEqual(value, { string: "t" });
  assert.equal(optional.seq[0].expr.requirements[0].value.tag, "T");
  assert.deepEqual(optional.seq[0].value, { string: "t" });
  assert.throws(() => read('%rule r [+T<A>="t"≝"t" B]'), /default does not pass the omission predicate/);
});

test("an n-gram width has no count bound", () =>
  assert.equal(read('%const $N "a".ngrams(12345678901234567890123456789)').constants[0].value.args[0].integer,
    "12345678901234567890123456789"));

test("terminal classification in origin tests survives a custom emoji table", () => {
  const core = "unicode 15.1.0\nwhite-space 0009 000D\nwhite-space 0020 0020\nemoji-presentation 0041 0041\n";
  const custom = differential.compiler(file => file === "data/unicode/unicode.txt" ? core : undefined);
  for (const [text, negated] of [["A<_Elided>", false], ["A<¬_Elided>", true]]) {
    const { expr } = custom.compileDocument(fenced("%rule text " + text)).rules[0].alternatives[0];
    assert.deepEqual(expr.requirements, [{ negated, value: { tag: "_Elided" } }]);
    assert.deepEqual(expr.expr, { ref: "A" });
  }
});

test("explicit Unicode resources depend on presence, including identical bytes", () => {
  const core = "data/unicode/unicode.txt";
  const properties = "data/unicode/unicode-properties.txt";
  const resource = file => fs.readFileSync(new URL("../../" + file, import.meta.url), "utf8");
  const bundledCore = resource(core);
  const bundledProperties = resource(properties);
  const supplied = differential.compiler(file => file === core ? bundledCore + "\n" :
    file === properties ? bundledProperties : undefined);
  assert.deepEqual(supplied.compileDocument(fenced("%rule text _Alphabetic")).rules[0].alternatives[0].expr,
    { ref: "_Alphabetic" });
  const coreOnly = differential.compiler(file => file === core ? bundledCore : undefined);
  assert.throws(() => coreOnly.compileDocument(fenced("%rule text _Alphabetic")), /unknown or forbidden engine key/);
});

function assertFault(action, description, line, column) {
  assert.throws(action, error => {
    assert.equal(error.kind, "grammar");
    assert.match(error.description, description);
    assert.equal(error.where.line, line);
    assert.equal(error.where.column, column);
    return true;
  });
}

// Recognition runs a condition before publication reads a term, so the
// condition fails first. A term fails where publication reads it.
test("recognition reaches a condition before publication reads a term", () => {
  const source = '%rule text → {k: "a" = 1}\n  | "a"\n%conditions "x"\n%emit';
  assertReached(source, "a", /^this operand does not have a truth value$/, 2, 1);
  assertReachedAt(source.replace('"x"', "1 = 1"), "a", /^= requires comparable operands of one type$/, placeOf(source, "= 1"));
});

for (const [body, description, line, anchor] of [
  ['%rule r\n  | $a:"a"\n  | "b" → {*$a.flags}\n%conditions "x"', /\$a is absent/, 5, ".flags"],
  ['%rule r "a"\n%conditions $.followed-by(_White_Space) ∧ ("a" = 1)', /boundary target must be/, 4, ".followed-by"],
  ['%rule r → {k:k:1}\n  | ^"a" ^"b"', /duplicate direct write/, 3, "k:k"],
]) {
  test(`reader chooses its first written fault in ${body}`, () => {
    const source = "%stage s\n" + body;
    const column = source.split("\n")[line - 2].indexOf(anchor) + 1;
    assertFault(() => read(source), description, line, column);
    if (anchor !== "k:k") return;
    const dom = read('%stage s\n%rule r → {k:1}\n  | ^"a" "b"');
    const rule = dom.rules[0];
    rule.term.bag[0].keys.push("k");
    const { seq } = rule.alternatives[0].expr;
    seq[1] = { primary: seq[1] };
    assertFault(() => validateDocument50(dom), description, line, column);
  });
}

const shape = ['%const $SHAPE {k:k:1}', /duplicate direct write/, "k:k"];
const delimiter = ['%const $DELIMITER "a".split("")', /delimiter cannot be empty/, ".split"];
const name = ['%rule named "r" %conditions $missing', /captured by no alternative/, "%rule"];
const types = ['%const $TYPES "a" + 1', /requires number operands/, "+ 1"];
const boundary = ['%rule boundary "a" %conditions $.followed-by(_White_Space)', /boundary target must be/, ".followed-by"];
const depth = ['%const $DEPTH ' + "[".repeat(257) + '""' + "]".repeat(257), /nested more than 256 deep/, "%const"];
const native = [
  ['%extend-rule missing "a"', "stitching"],
  ['%rule empty ε %error "empty"', "nullability"],
  ['%const $OUTPUTS {}\n%rule overlap $a:a $b:b %emit $b, $a\n%rule a "a" %emit\n%rule b "b" %emit', "overlap"],
];
const writtenOperands = [name, types, boundary];
const steps = [shape, delimiter, ...writtenOperands, depth];
// A constant that no parse reads stays dormant, and a zero-width error
// production and a cover conflict fail where a parse reaches them. So none
// of these decides the load (docs/engine.md, "Load and specialization"). A read of one
// document does not stitch, so the stitching fault waits for the pipeline.
const waiting = new Set([delimiter, types, ...native]);

for (const [index, earlier] of steps.entries()) {
  for (const later of [...steps.slice(index + 1), ...native]) {
    const [source, description, anchor] = earlier;
    // Names and other operands share written order across declarations.
    const first = writtenOperands.includes(earlier) && writtenOperands.includes(later) ?
      source + "\n" + later[0] : later[0] + "\n" + source;
    const line = first.split("\n").findIndex(part => part === source) + 3;
    test(`definition order ${anchor} precedes ${later[2] ?? later[1]}`, () => {
      const document = "%stage s\n" + first;
      if (!waiting.has(earlier)) return assertFault(() => read(document), description, line, source.indexOf(anchor) + 1);
      if (waiting.has(later)) return assert.ok(read(document));
      if (steps.includes(later)) {
        const [laterSource, laterDescription, laterAnchor] = later;
        const laterLine = first.split("\n").findIndex(part => part === laterSource) + 3;
        return assertFault(() => read(document), laterDescription, laterLine, laterSource.indexOf(laterAnchor) + 1);
      }
      assert.throws(() => read(document), error => error.kind === "grammar" && !description.test(error.description));
    });
  }
}

// A dormant constant fails where a parse reads it.
test("a constant with an empty split delimiter fails where a parse reads it", () => {
  const source = '%const $DELIMITER "a".split("")\n%rule r A %conditions $DELIMITER = ["a"]';
  assert.ok(read(source));
  assertReachedAt(source, [{ A: true }], /^split has an empty delimiter$/, placeOf(source, ".split"));
});

for (const [expression, message, anchor, rule] of [
  ...['"a" + "b"', '"a" < "b"', '{A} ≤ {B}', '1 > "x"', '1 ≥ {A}'].map(expr =>
    [expr, /requires number operands/, expr.split(" ")[1]]),
  ...["children", "source-text", "decomposed-source-text", "verbatim-text", "keys", "union", "error-free",
    "has(A)", "has-value(A)", "select({A})", "overlaps({A})", 'classify("x")', 'all($x ↦ $x = "a")',
    "at-most(3)", "any()", "tokens-after-first"].map(method => ['"a".' + method,
    // A classifier table that is not a bag keeps its own diagnostic.
    method.startsWith("classify") ? /^a computed table is not a bag, so it cannot classify$/ : /wrong receiver or arguments/, "."]),
  ["$.span.present", /wrong receiver or arguments/, ".present", '%rule r "a"'],
  ['("a").followed-by(r)', /wrong receiver or arguments/, ".followed-by", '%rule r "a"'],
  ["($.span).preceded-by(r)", /wrong receiver or arguments/, ".preceded-by", '%rule r "a"'],
  ["$y.all($x)", /wrong receiver or arguments/, ".all", '%rule r $x:"a" {$y:"b"}'],
  ["$y.any($x)", /wrong receiver or arguments/, ".any", '%rule r $x:"a" {$y:"b"}'],
  ["[$x ↦ $x]", /list cannot store a function/, "$x"],
  ["$x ↦ $y ↦ $y", /function cannot return a function/, "$y"],
  ['{_White_Space: "x"}', /cannot write an engine key/, "_White_Space"],
  ["{_White_Space}", /cannot write an engine key without provenance/, "_White_Space", '%rule r "a" →'],
]) {
  test(`closed type and owner of ${expression}`, () => {
    const clause = rule?.endsWith("→") ? rule + " " : rule ? rule + "\n%conditions " : "%const $X ";
    const line = rule && !rule.endsWith("→") ? 4 : 3;
    const column = clause.split("\n").at(-1).length + expression.indexOf(anchor) + 1;
    // A constructor cannot write an engine key: a written restriction.
    if (/_White_Space/.test(expression)) return assertFault(() => read("%stage s\n" + clause + expression), message, line, column);
    // The document loads. A parse that reaches the operation reports the
    // fault at its owner, the constant or the rule that holds it.
    assert.ok(read("%stage s\n" + clause + expression));
    if (rule) {
      assertReached(clause + expression, rule.includes("{$y") ? "ab" : "a", message, line - 1, column);
      return;
    }
    const call = expression.startsWith("$x ↦ $y");
    const source = `${clause}${expression}\n%rule r A\n%conditions ${call ? "$X(1) = 1" : "$X = $X"}`;
    // A call that returns a function fails at the call.
    if (call) assertReachedAt(source, [{ A: true }], message, placeOf(source, "$X(1)"));
    else assertReached(source, [{ A: true }], message, line - 1, column);
  });
}

for (const [source, anchor] of [
  ["%const $P #a<T>⁅ b ⁆", "<"],
  ['%const $P #a="x"⁅ b ⁆', "="],
  ["%const $P #f(X)<T>⁅ b ⁆", "<"],
  ['%rule g(@P) "x"\n%conditions $ ≅ #@P<T>⁅ b ⁆', "<"],
]) {
  test(`tested pattern cannot have children in ${source}`, () => {
    const lines = source.split("\n");
    assertFault(() => read("%stage s\n" + source), /only an untested rule atom/, lines.length + 2,
      lines.at(-1).indexOf(anchor) + 1);
  });
}

const queryWithTwoPrimaries = '%rule r "a"\n%conditions $.parse(^"a" ^"b")';
test(`body or method fault at its DOM owner in ${queryWithTwoPrimaries}`, () => {
  const reached = queryWithTwoPrimaries.replace('%rule r "a"', '%rule r "a" "b"');
  assert.ok(read("%stage s\n" + queryWithTwoPrimaries));
  assertReached(reached, "ab", /more than one primary/, 2, 1);
});

for (const [body, message, line, column] of [
  ['%rule f(@X) @X\n%rule r f((^"a" ^"b"))', /more than one primary/, 4, 11],
  ['%rule r "a"\n%conditions $.parse([^"a"])', /primary must mark/, 4, 14],
  ['%rule r "a"\n%conditions $.parse([+_White_Space])', /elidable optional/, 4, 14],
  ...["", "… ", " …"].map(remainder =>
    [`%rule r "a"\n%conditions $.parse(${remainder.startsWith("…") ? remainder : ""}{... "a" / ","}${remainder.endsWith("…") && !remainder.startsWith("…") ? remainder : ""})`,
      /chain cannot be the query target/, 4, 14]),
  ['%rule r ' + Array.from({ length: 17 }, () => '"a"').join(" & "), /at most sixteen operands/, 3, 1],
  ['%rule r {... $x:"a" / ","}', /chain item or separator cannot bind/, 3, 1],
  ['%rule r ({... "a" / ","})', /chain must occupy a whole alternative/, 3, 10],
  ['%rule r [^"a"]', /primary must mark/, 3, 1],
  ["%rule r ^*sub", /primary must mark/, 3, 1],
  ...['[+_White_Space]', '[+"a"]', '[+sub]', '[+T $x:"a"]'].map(body => ["%rule r " + body, /elidable optional/, 3, 1]),
  ["%const $N 01", /count literal/, 3, 1],
  ['%rule r "a"\n%conditions $.parse("a").at-most(01)', /count literal/, 4, 25],
  ['%const $X "a".ngrams(0)', /width must be positive/, 3, 14],
  ['%rule r {$x:"a"}\n%conditions $x.all()', /wrong number of arguments/, 4, 15],
  ['%rule r "a"\n%conditions $.parse($fooBar:"a")', /query cannot declare captures/, 4, 14],
  ['%rule r f(($fooBar:"a"))', /argument cannot read or declare captures/, 3, 11],
]) {
  test(`body or method fault at its DOM owner in ${body}`, () =>
    assertFault(() => read("%stage s\n" + body), message, line, column));
}

test("stored query and template body arguments receive the same shape checks", () => {
  const dom = read('%rule r f((^"a" "b")) %conditions $.parse(… "a" …)');
  const rule = dom.rules[0];
  const argument = rule.alternatives[0].expr.args[0];
  const query = rule.conditions[0].args[0];
  const [line, column] = rule.conditions[0].at;
  const atom = { literal: { string: "a" } };
  const primary = { primary: atom };
  for (const [body, message, reached = false] of [
    [{ seq: [primary, primary] }, /more than one primary/, true],
    [{ choice: [primary, atom] }, /each route must have one primary/, true],
    [{ and: Array(17).fill(atom) }, /at most sixteen operands/],
    [{ optional: primary }, /primary must mark/],
    [{ optional: { ref: "_White_Space" }, elidable: true }, /elidable optional/],
  ]) {
    const valid = argument.body;
    argument.body = body;
    assertFault(() => validateDocument50(dom), message, 2, 11);
    argument.body = valid;
    query.body = { seq: [{ remainder: true }, body, { remainder: true }] };
    // Query routes check primary coverage when recognition completes them.
    if (reached) assert.doesNotThrow(() => validateDocument50(dom));
    else assertFault(() => validateDocument50(dom), message, line, column);
  }
  const chain = { repeat: atom, separator: { literal: { string: "," } }, chain: "left" };
  for (const body of [chain, { seq: [{ remainder: true }, chain] }, { seq: [chain, { remainder: true }] }]) {
    query.body = body;
    assertFault(() => validateDocument50(dom), /chain cannot be the query target/, line, column);
  }
  query.body = { seq: [{ remainder: true }, atom, { remainder: true }, { remainder: true }] };
  assertFault(() => validateDocument50(dom), /remainder only at each outer edge/, line, column);
});

test("an exact edit charges one depth level for its arguments", () => {
  const list = count => "[".repeat(count) + '"x"' + "]".repeat(count);
  const source = count => `%extend-rule f(= ${list(count)}) "a"`;
  assert.equal(read(source(255)).format, 50);
  assertFault(() => read(source(256)), /nested more than 256 deep/, 2, 1);
});

test("stored names use the canonical spelling of their name class", () => {
  for (const [source, mutate, description] of [
    ['%rule r "a"', dom => { dom.rules[0].name = "a--b"; }, /rule name/],
    ['%features normal', dom => { dom.directives[0].args[0] = "a--b"; }, /feature names/],
    ['%const $NAME {}', dom => { dom.constants[0].name = "lower"; }, /constant name/],
    ['%rule r A', dom => { dom.rules[0].alternatives[0].expr.ref = "_lu"; }, /tag name/],
    ['%const $X {A}', dom => { dom.constants[0].value.bag[0].key = "_lu"; }, /key name/],
    ['%const $X {A}', dom => { dom.constants[0].value.bag[0].key = "a--b"; }, /key name/],
  ]) {
    const dom = read(source);
    mutate(dom);
    assert.throws(() => validateDocument50(dom), description);
  }
});

for (const source of [
  '%const $V [["a"]]!($row ↦ $row.join())',
  '%const $V [["a"]]!.join()',
  '%const $V [["a"]]!.all($item ↦ $item = "a")',
  '%const $V [[{A}]]!($row ↦ $row.union)',
  '%const $V ["a"] ∈ [["a"]]',
  '%const $V [[1]] ∖ [1]',
  '%const $V [[1]] ∖ [[1]]',
  '%const $V (1 = 1 ? [["a"]] | [["b"]])↓.join()',
  '%const $V [[["a"]]]!($row ↦ $row↓.join())',
  '%const $V [*[], []]!.join()',
  '%const $V [f? 1, ¬f? "a"]',
  '%const $V [$UNRESOLVED, "a"].join()',
  '%const $V {¬(1 = 2)? Flag}',
  '%rule r → {value: 1}\n  | "a" → {*{value: "ok"}}',
  '%rule r → {value: 1}\n  | "a" → {({value: "ok"})\'value}',
  '%rule r → {image: 1}\n  | "a" → {({image: "ok"})\'image}',
  '%rule r\n  | "a" → {value: 1, *{value: "ok"}}',
  '%rule r "a" → {image: 1, *{*{image: "ok"}}}',
  '%rule r "a" → {value: 1, *$SUPPLIER}',
  '%rule r → {value: 1}\n  | "a" → {*$SUPPLIER}',
  '%rule r "a" → {f? value: 1}',
  '%rule r → {($b ∧ ¬$b)? *$c.flags}\n  | [$b:A]\n  | $c:C',
  '%rule r → {($b ∧ $c)? *$c.flags}\n  | [$b:A]\n  | $c:C',
  '%rule r → {(1 = 2)? *$c.flags}\n  | [$b:A]\n  | $c:C',
  '%rule r → {({})? *$c.flags}\n  | [$b:A]\n  | $c:C',
  '%rule r → {({A}.has(B))? *$c.flags}\n  | [$b:A]\n  | $c:C',
  '%rule r → {((1 + 2) ≥ 4)? *$c.flags}\n  | [$b:A]\n  | $c:C',
  '%rule r → {($b ∧ $d)? *$c.flags}\n  | ($b:A | $d:B)\n  | $c:C',
  '%rule r → {k: ($b ? ($b ? "a" | $c\'value) | "b")}\n  | [$b:A]\n  | $c:C',
  '%rule r\n  | [$b:A]\n  | $c:C\n%emit ($b ∧ ¬$b)? ${*$c.flags}',
  '%const $GUARD {}\n%rule r → {($GUARD)? *$c.flags}\n  | [$b:A]\n  | $c:C',
]) {
  test(`closed types and applicable captures accept ${source}`, () => {
    const dom = read(source);
    assert.equal(validateDocument50(dom), dom);
  });
}

// A name with no declaration fails the binding rule at load. A constant
// binds in the stitched stage, so its fault waits for the pipeline.
test("an unknown constant fails the binding rule where the pipeline loads", () => {
  const source = '%const $V [$UNKNOWN, 1, "a"].join()\n%rule r A';
  assert.ok(read(source));
  assert.throws(() => run50(source, [{ A: true }]), error => {
    assert.equal(error.description, "the constant $UNKNOWN is not defined");
    assert.deepEqual([error.where.line, error.where.column], [2, 12]);
    return true;
  });
});

for (const [source, message, line, anchor] of [
  ['%rule r → {($b ∧ ¬$b)? *$never.flags}\n  | [$b:A]\n  | $c:C', /captured by no alternative/, 2, ".flags"],
]) {
  test(`binding fault in ${source}`, () => {
    assertFault(() => read(source), message, line, source.split("\n")[line - 2].indexOf(anchor) + 1);
  });
}

// A type or scope fault fails where a parse reaches its operation. A
// constant reports at its own place where a condition reads it. A node
// string fails where publication reads it.
for (const [source, message, anchor, input] of [
  ['%const $V [1,"a"].join()', /^a list needs one common element type$/, ".join"],
  ['%const $V [1] ∈ [["a"]]', /^∈ requires compatible operands$/, "∈"],
  ['%const $V [[1]] ∖ ["a"]', /^∖ requires compatible operands$/, "∖"],
  ['%rule r $x:A %conditions $x ∈ [$x]', /^∈ requires compatible operands$/, "∈", [{ A: true }]],
  ['%rule r $x:A %conditions [$x] ∖ $x', /^∖ requires compatible operands$/, "∖", [{ A: true }]],
  ['%const $V [{a:1}] ∖ {a:1}', /^∖ requires compatible operands$/, "∖"],
  ['%const $V [["a"]]!.all($item ↦ $item.at-most(3))', /^a method has the wrong receiver or arguments$/, ".at-most"],
  ['%const $V [[1]]!.join()', /^\.join\(\) needs a list of strings$/, ".join"],
  ['%const $V [["a"]]↓.union', /^a method has the wrong receiver or arguments$/, ".union"],
  ['%const $V (¬(1=2)) + 1', /^\+ requires number operands$/, "+ 1"],
  ['%const $V (1=1 ∧ 2=2) + 1', /^\+ requires number operands$/, "+ 1"],
  ['%const $V (1=1 ∨ 2=2) + 1', /^\+ requires number operands$/, "+ 1"],
  ['%const $V (¬(1=2)).split("x")', /^a method has the wrong receiver or arguments$/, ".split"],
  ['%const $V 1 = (¬(1=2))', /^= requires comparable operands of one type$/, "= ("],
  // A node string fails at the writer that wins the key.
  ['%rule text A → {value: ¬(1=2)}\n%emit', /^a value or image needs a string$/, "value: ¬", [{ A: true }]],
  ['%rule text → {value: 1}\n  | "a" → {({})\'value}\n%emit', /^a value or image needs a string$/, "value: 1", "a"],
  ['%rule text "a" → {value: 1, *{value: "ok", ¬value}}\n%emit', /^a value or image needs a string$/, "value: 1", "a"],
  ['%rule text → {value: "ok"}\n  | "a" → {*{value: 1}}\n%emit', /^the splat gives the node's string key value a value that is not a string$/, "*", "a"],
  // A copy keeps the original valued entry, which is the writer.
  ['%rule text → {value: "ok"}\n  | "a" → {({value: 1})\'value}\n%emit', /^a value or image needs a string$/, "value: 1}", "a"],
  ['%rule text → {($b ∨ $c)? *$c.flags}\n  | [$b:A]\n  | $c:C\n%emit', /^\$c is absent from this expansion$/, ".flags", [{ A: true }]],
]) {
  test(`reached type or scope fault in ${source}`, () => {
    if (input) return assertReachedAt(source, input, message, placeOf(source, anchor));
    const reach = source + "\n%rule r A\n%conditions $V = $V";
    assertReachedAt(reach, [{ A: true }], message, placeOf(reach, anchor));
  });
}

test("independent guards use separate presence witnesses", () => {
  const names = Array.from({ length: 24 }, (_, index) => "x" + index);
  const entries = names.map(name => `($${name} ∧ ¬$${name})? *$c.flags`).join(", ");
  const optionals = names.map(name => `[$${name}:A]`).join(" ");
  const source = `%rule r → {${entries}}\n  | ${optionals}\n  | $c:C`;
  assert.equal(read(source).format, 50);
});

// An input that takes each route that leaves $b absent.
/** @type {Record<string, object[]>} */
const ROUTE_INPUTS = {
  "[$b:+B]": [], "[$b:B]": [], "[$b:+B=\"b\"]": [], "A [D [$b:B]]": [{ A: true }], "(D | $b:B)": [{ D: true }],
  "(D ≻ $b:B)": [{ D: true }], "D & $b:B": [{ D: true }], "[{$b:B}]": [], "{($b:B | D)}": [{ D: true }], "{D / $b:B}": [{ D: true }],
};

for (const present of ["$b", "$b.present"]) {
  for (const [body, missing] of [
    ["[$b:+B]", true],
    ["[$b:B]", true],
    ["$b:B", false],
    ["[$b:+B<¬_Elided>]", false],
    ["[$b:+B≠\"\"]", false],
    ["[$b:+B=\"b\"]", true],
    ["A [D [$b:B]]", true],
    ["(D | $b:B)", true],
    ["(D ≻ $b:B)", true],
    ["D & $b:B", true],
    ["[{$b:B}]", true],
    ["{($b:B | D)}", true],
    ["{D / $b:B}", true],
    ["{$b:B}", false],
  ]) {
    test(`scope follows the structural routes of ${body} with ${present}`, () => {
      const head = `%rule text → {(¬${present})? *$c.flags}`;
      const source = head + "\n | " + body + "\n | $c:C\n%emit";
      assert.equal(read(source).format, 50);
      // A route that can leave $b absent reads $c where it lacks it.
      if (missing) assertReached(source, ROUTE_INPUTS[body], /^\$c is absent from this expansion$/, 2, head.indexOf(".flags") + 1);
    });
  }
}

// A read in the own term of the alternative fails the binding rule at load.
// A shared read fails where a parse takes the route that lacks the
// capture: the input of each row takes it.
for (const [head, first, after, capture, line, anchor, input] of [
  ["%rule text → {k: ($b ? $c'k | $d'k)}", "[$b:B]", "", "d", 2, "$d'", []],
  ["%rule text → {k: (¬$b ? $d'k | $c'k)}", "[$b:B]", "", "d", 2, "$d'", []],
  // Two alternatives that read one token B tie, so the first one reads E.
  ["%rule text → {k: ($b ? $c'k | $d'k)}", "E\n | $b:B", "", "d", 2, "$d'", [{ E: true }]],
  ["%rule text → {$b? *$c.flags, (¬$b)? *$d.flags}", "[$b:B]", "", "d", 2, "$d.", []],
  ["%rule text → {$b? *$c.flags}", "[$b:B] → {(¬$b)? *$d.flags}", "", "d", 3, "$d."],
  ["%rule text → {$b? *$c.flags}", "A [$b:B]", "\n%error ($b ? \"ok\" | $d'k)", "d", 5, "$d'", [{ A: true }]],
  ["%rule text", "A [$b:B]", "\n%emit $b? ${*$c.flags}, (¬$b)? ${*$d.flags}", "d", 5, "$d.", [{ A: true }]],
  ["%rule text → {$first? *$c.flags, $second? *$d.flags}", "[$first:F] [$second:S] B", "", "d", 2, "$d.", [{ S: true }, { B: true }]],
  ["%rule text → {$q? *$c.flags, $b? *$d.flags}", "$b:B & $q:Q", "", "d", 2, "$d.", [{ B: true }]],
  ["%rule text → {$b? *$c.flags, (¬$b)? *$d.flags}", "($b:B | A)", "", "c", 2, "$c.", [{ B: true }]],
  ["%rule text → {($a ∧ $b)? *$c.flags, $b? *$d.flags}", "{($a:A | $b:B)}", "", "d", 2, "$d.", [{ B: true }]],
  ["%rule text → {($a ∧ $b)? *$c.flags}", "{($a:A | $b:B)}", "", "c", 2, "$c.", [{ A: true }, { B: true }]],
  ["%rule text → {$b? *$c.flags, (¬$b)? *$d.flags}", "{A / $b:B}", "", "d", 2, "$d.", [{ A: true }]],
  ["%rule text → {(¬$b)? *$c.flags, (¬$b)? *$d.flags}", "[$b:B]", "", "c", 2, "$c.", []],
]) {
  const source = `${head}\n | ${first}\n | $c:C $d:D${after || "\n%emit"}`;
  test(`the first failing expansion of ${source} reads $${capture}`, () => {
    const row = source.split("\n")[line - 2];
    const message = new RegExp(`^\\$${capture} is absent from this expansion$`);
    if (!input) return assertFault(() => read(source), message, line, row.indexOf(anchor) + 3);
    assertReached(source, /** @type {object[]} */ (input), message, line, row.indexOf(anchor) + 3);
  });
}

// A bag applies its guards and splats in order, and a valued entry waits
// until a reader forces it (docs/notation.md, "Bags").
test("a bag applies its entries in order and forces a payload where it is read", () => {
  const head = '%rule text → {k: "x" + 1, (¬$b)? *$c.flags}';
  const source = head + "\n | [$b:B]\n | $c:C\n%emit";
  assertReached(source, [], /^\$c is absent from this expansion$/, 2, head.indexOf(".flags") + 1);
  assertReached(source, [{ C: true }], /^\+ requires number operands$/, 2, head.indexOf("+") + 1);
  const guarded = '%rule text → {($d\'k)? *("x" + 1)}';
  assertReached(guarded + "\n | A\n | $d:D\n%emit", [{ A: true }], /^\$d is absent from this expansion$/, 2, guarded.indexOf("'") + 1);
});

test("a capture of an empty rule still binds a node", () => {
  const source = '%rule r → {(¬$b.present)? *$c.flags}\n | $b:empty\n | $c:C\n%rule empty ε';
  assert.equal(read(source).format, 50);
});

for (const expr of [
  '[].all($x ↦ $x = "a")',
  '["a"].all($x ↦ $x = "a")',
  '[]!($x ↦ $x ≠ 1)',
  '[1]!($x ↦ $x ≠ 1)',
  '[].any($x ↦ $x < 1)',
  '[].any($x ↦ 1 ≥ $x)',
  '[].all($x ↦ $x ⊆ {A})',
  '[].all($x ↦ {A} ⊈ $x)',
  '[].all($x ↦ $x ∈ [[1]])',
  '[].all($x ↦ 1 ∉ $x)',
  '[].all($x ↦ ¬($x ∖ {A}))',
  '[].all($x ↦ ¬([1] ∖ $x))',
  '[].all($x ↦ ($x ∪ {A}) = {A})',
  '[].all($x ↦ ($x ∩ {A}) = {A})',
  '[].all($x ↦ $x ≅ #a)',
]) {
  test(`an empty list element takes its type from ${expr}`, () => {
    assert.equal(read("%const $V " + expr).format, 50);
  });
}

// A comparison checks the operands that it gets. A predicate on an empty
// list calls nothing, so it compares nothing (docs/engine.md, "Operators and truth").
for (const [expr, anchor, empty] of [
  ['[1].all($x ↦ $x = "a")', " = "],
  ['[].all($x ↦ $x = [1])', " = ", '[[2]].all($x ↦ $x = [1])'],
  ['[] = [1]', " = "],
  ['[].all($x ↦ $x ∈ [{a: 1}])', " ∈ ", '[1].all($x ↦ $x ∈ [{a: 1}])'],
]) {
  test(`a comparable operand is still required in ${expr}`, () => {
    const reach = (/** @type {string} */ written) => `%const $V ${written}\n%rule r A\n%conditions $V`;
    if (empty) assert.equal(run50(reach(expr), [{ A: true }]), "ok");
    const source = reach(empty ?? expr);
    assertReached(source, [{ A: true }], /^(= requires comparable operands of one type|∈ requires compatible operands)$/,
      2, source.indexOf(anchor) + 2);
  });
}

function reverseMembers(value) {
  if (Array.isArray(value)) return value.map(reverseMembers);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, reverseMembers(child)]));
}

function compareDiagnostics(source, dom, message, [line, column]) {
  let expected;
  assert.throws(() => read(source), error => {
    assert.match(error.description, message);
    assert.deepEqual(error.where, { document: "probe.md", line, column });
    expected = error;
    return true;
  });
  for (const record of [JSON.parse(JSON.stringify(dom)), reverseMembers(dom)]) {
    assert.throws(() => validateDocument50(record, { document: "probe.md", unicode: compiler.unicode }), error => {
      assert.equal(error.kind, expected.kind);
      assert.equal(error.description, expected.description);
      assert.deepEqual(error.where, expected.where);
      return true;
    });
  }
}

/**
 * Asserts that a source and its supplied DOM, in both member orders, load
 * and fail at the same place where a parse reaches the fault.
 * @param {string} source
 * @param {any} dom the DOM of the probe text of the source
 * @param {string | object[]} input
 * @param {RegExp} message
 * @param {[number, number]} place
 */
function compareReached(source, dom, input, message, [line, column]) {
  assertReached(source, input, message, line, column);
  const expected = run50(source, input);
  for (const record of [JSON.parse(JSON.stringify(dom)), reverseMembers(dom)]) {
    assert.equal(validateDocument50(record, { document: "probe.md", unicode: compiler.unicode }), record);
    assert.equal(runDom50(source, record, input), expected);
  }
}

for (const [name, term] of [
  ["conditional", "{k: ($.span.starts-input ? $c'k | $d'k)}"],
  ["conditional test and branches", "{k: ($c'k ? $d'k | $d'k)}"],
  ["implication", "{($c'k ⟹ $d'k)? k}"],
  ["comparison", "{($c'k = $d'k)? k}"],
  ["addition", "{k: $c'k + $d'k}"],
  ["concatenation", "{k: $c'k ++ $d'k}"],
  ["conjunction", "{($c'k ∧ $d'k)? k}"],
  ["disjunction", "{($c'k ∨ $d'k)? k}"],
  ["union", "{k: $c'k ∪ $d'k}"],
  ["intersection", "{k: $c'k ∩ $d'k}"],
  ["difference", "{k: $c'k ∖ $d'k}"],
  ["method receiver and argument", "{k: $c'k.join($d'k)}"],
  ["map receiver and short selector", "{k: $c'k!.select($d'k)}"],
  ["map receiver and named binder", "{k: $c'k!($each ↦ $d'k)}"],
  ["guard and copy source", "{($c'k)? $d'k}"],
  ["guard and written value", "{($c'k)? k: $d'k}"],
  ["guard and list item", "{k: [($c'k)? $d'k]}"],
  ["guard and splat", "{($c'k)? *$d'k}"],
  ["bag entries", "{k: $c'k, j: $d'k}"],
  ["list items", "{k: [$c'k, $d'k]}"],
]) {
  test(`source and supplied DOM agree on the operand order of ${name}`, () => {
    const head = "%rule text → " + term;
    const dom = read(probeText(head + "\n | $c:C $d:D\n | $c:C $d:D\n%emit"));
    dom.rules[0].alternatives[0].expr = { ref: "A" };
    compareReached(head + "\n | A\n | $c:C $d:D\n%emit", dom, [{ A: true }], /^\$c is absent from this expansion$/, [2, head.indexOf("$c'k") + 3]);
  });
}

test("a supplied output guard precedes the output term", () => {
  const emit = "%emit ($c'k)? ${k: $d'k}";
  const dom = read(probeText("%rule text\n | $c:C $d:D\n | $c:C $d:D\n" + emit));
  dom.rules[0].alternatives[0].expr = { ref: "A" };
  compareReached("%rule text\n | A\n | $c:C $d:D\n" + emit, dom, [{ A: true }], /^\$c is absent from this expansion$/, [5, emit.indexOf("$c'k") + 3]);
});

test("a supplied method visits the receiver before it infers a predicate binder", () => {
  const leaf = '%const $A ["x"].all($x ↦ $x = "a")\n%rule r A\n%conditions $A';
  const dom = read(probeText(leaf));
  const comparison = dom.constants.find((/** @type {any} */ constant) => constant.name === "A").value.args[0].body;
  dom.constants.find((/** @type {any} */ constant) => constant.name === "A").value.receiver.list[0].value = { integer: "123" };
  compareReached(leaf.replace('"x"', "123"), dom, [{ A: true }], /^= requires comparable operands of one type$/, comparison.at);
});

for (const [name, source, getOperands] of [
  ["a body repeat", "%rule r {f(= 255) / g(= 254)}", dom => {
    const { repeat, separator } = dom.rules[0].alternatives[0].expr;
    return [repeat, separator];
  }],
  ["a pattern call", "%const $P #f(= 255)⁅ g(= 254) ⁆", dom => {
    const pattern = dom.constants[0].value.pattern;
    return [pattern, pattern.children[0].child];
  }],
  ["a pattern repeat", "%const $P #⁅ {f(= 255) / g(= 254)} ⁆", dom => {
    const [{ repeat, separator }] = dom.constants[0].value.pattern.children;
    return [repeat[0].child, separator[0].child];
  }],
  ["two call arguments", "%rule r f(= 255, = 254)", dom => {
    const { args } = dom.rules[0].alternatives[0].expr;
    return args.map(arg => ({ args: [arg] }));
  }],
]) {
  test(`source and supplied DOM agree on operands of ${name}`, () => {
    const dom = read(source);
    const [first, second] = getOperands(dom).map(call => call.args[0]);
    first.expression.integer = "256";
    second.expression.integer = "257";
    compareDiagnostics(source.replace("255", "256").replace("254", "257"), dom, /count literal/, first.at);
  });
}

test("a supplied exact edit visits its head before its statement term and body", () => {
  const source = "%extend-rule f(= 255) → {k: 254}\n | g(= 253)";
  const dom = read(source);
  const rule = dom.rules[0];
  rule.args[0].expression.integer = "256";
  rule.term.bag[0].value.integer = "257";
  rule.alternatives[0].expr.args[0].expression.integer = "258";
  compareDiagnostics(source.replace("255", "256").replace("254", "257").replace("253", "258"),
    dom, /count literal/, rule.args[0].at);
});

test("supplied names use the first unknown read in semantic order", () => {
  const head = "%rule r → {k: ($c'k ? $d'k | $e'k)}";
  const body = "\n | $c:C $d:D $e:E";
  const dom = read(head + body);
  const { value } = dom.rules[0].term.bag[0];
  value.if.receiver.capture = "x";
  value.then.receiver.capture = "y";
  value.else.receiver.capture = "z";
  compareDiagnostics(head.replace("$c", "$x").replace("$d", "$y").replace("$e", "$z") + body,
    dom, /\$x is captured by no alternative/, value.if.at);
});

test("supplied type faults use the written operand order", () => {
  const source = "%const $N ((123 + 1) = (2 + 123))\n%rule r A\n%conditions $N";
  const dom = read(probeText(source));
  const { left, right } = dom.constants.find((/** @type {any} */ constant) => constant.name === "N").value;
  left.left = { string: "x" };
  right.right = { string: "y" };
  compareReached(source.replace("123", '"x"').replace("123", '"y"'),
    dom, [{ A: true }], /^\+ requires number operands$/, left.at);
});

for (const [name, source, getSymbol] of [
  ["body test", '%rule r f(= 255)<A>="x"', dom => dom.rules[0].alternatives[0].expr],
  ["pattern test", '%const $P #f(= 255)<A>="x"', dom => dom.constants[0].value.pattern],
]) {
  test(`a supplied ${name} retains the tested symbol fault with both tests`, () => {
    const dom = read(source);
    const filter = getSymbol(dom).expr;
    const [actual] = filter.expr.args;
    actual.expression.integer = "256";
    compareDiagnostics(source.replace("255", "256"), dom, /count literal/, actual.at);
  });
}

test("a supplied elidable optional visits its body with the written default present", () => {
  const source = '%rule r [+T ≝ "end" f(= 255)]';
  const dom = read(source);
  const [actual] = dom.rules[0].alternatives[0].expr.optional.seq[1].args;
  actual.expression.integer = "256";
  compareDiagnostics(source.replace("255", "256"), dom, /count literal/, actual.at);
});

test("the elidable head's default precedes the tail in both DOM orders", () => {
  const dom = read("%rule r [+T=$H ≝ $D f(= $S)]");
  const optional = dom.rules[0].alternatives[0].expr;
  optional.default.const = "badDefault";
  optional.optional.seq[1].args[0].expression.const = "badTail";
  for (const record of [dom, reverseMembers(dom)]) {
    assertFault(() => validateDocument50(record), /invalid constant name/, 2, 18);
  }
});

for (const [source, message, line, column] of [
  ["%rule r f(= {A, A}, = $x)", /duplicate direct write for A/, 2, 17],
  ["%rule r A\n%conditions $.span.parse($x:A).parse($y:B)", /a query cannot declare captures/, 3, 19],
  ['%const $V "x".xxxxx().yyyyy()', /unknown method \.xxxxx/, 2, 14],
]) {
  test(`source and DOM validate the earlier operand in ${source}`, () => {
    let dom;
    const reader = createObserved(reading => {
      differential.observe(reading);
      dom = reading.dom;
    });
    assertFault(() => reader.compileDocument(fenced(source), "probe.md"), message, line, column);
    assert.ok(dom);
    for (const record of [dom, reverseMembers(dom)]) {
      assertFault(() => validateDocument50(record), message, line, column);
    }
  });
}

for (const name of ["names", "include", "stage", "features", "elision-only",
  "ambiguity-resolution", "extend-stage", "redefine-stage"]) {
  test(`directive spelling ${name} can name a rule template and feature`, () => {
    const dom = read([
      '%names "data/unicode/unicode-names.txt"',
      "%stage main",
      `%features ${name}`,
      "%ambiguity-resolution greedy",
      `%rule ${name}(@X) @X`,
      `%extend-rule ${name}(A) B`,
      `%redefine-rule ${name}(C) D`,
      `%rule text ${name}(A)`,
    ].join("\n"));
    assert.deepEqual(dom.directives.map(directive => directive.name),
      ["names", "stage", "features", "ambiguity-resolution"]);
    assert.deepEqual(dom.directives[2].args, [name]);
    assert.deepEqual(dom.rules.slice(0, 3).map(rule => [rule.name, rule.op]),
      [[name, "define"], [name, "extend"], [name, "redefine"]]);
    assert.deepEqual(dom.rules[0].params, ["X"]);
    assert.deepEqual([dom.rules[1].args[0].tag, dom.rules[2].args[0].tag], ["A", "C"]);
    for (const reading of [dom, reverseMembers(dom)]) {
      assert.equal(validateDocument50(reading, { unicode: compiler.unicode }), reading);
    }
  });
}

test("the names directive still needs the preamble after a names instance edit", () => {
  const rules = "%rule names(@X) @X\n%extend-rule names(A) B";
  const directive = '%names "data/unicode/unicode-names.txt"';
  assertFault(() => read(rules + "\n" + directive), /%names must precede/, 4, 1);
  const dom = read(rules);
  dom.directives.push({ name: "names", args: ["data/unicode/unicode-names.txt"], at: [4, 1] });
  assertFault(() => validateDocument50(dom), /%names must precede/, 4, 1);
});

const directiveExamples = [
  { name: "names", args: ["names.txt"] },
  { name: "include", args: ["rules.md"] },
  ...["stage", "extend-stage", "redefine-stage"].map(name => ({ name, args: ["s"] })),
  { name: "elision-only", args: [] },
  { name: "features", args: ["f"], conditions: [{ bag: [{ kind: "bare", key: "A", gates: [], at: [1, 12] }] }] },
  { name: "ambiguity-resolution", steps: [{ step: "leftmost-longest", pattern: { name: "r", exact: true, at: [1, 22] } }] },
];

// Include discriminants, scalar identifiers and operand containers from the
// structural records. Only directives admit these members as extensions.
const otherFields = (`annotation format rules directives constants op params instance term alternatives emit conditions error warning
  suppressWarnings erased gates expr value feature kind negated args steps step pattern items capture insert guard expression
  rule call param tag literal range wildcard splice test body targets requirements terminal seq choice ranked and optional
  elidable default repeat separator chain ref empty remainder primary if then else lambda any all not left right union difference
  intersection concat flatten property receiver method map by const apply arg string integer emptySet item bag list key keys source
  name at constant exact children path child siblings`).trim().split(/\s+/);

for (const example of directiveExamples) {
  test(`a ${example.name} directive retains opaque extensions`, () => {
    const directive = { ...example, at: [1, 1] };
    const dom = { format: 50, rules: [], directives: [directive], constants: [] };
    const mutations = operandMutations(dom);
    const deep = { const: "not-a-constant", at: [1, 9] };
    let operand = deep;
    for (let i = 0; i < 257; i++) operand = { not: operand, at: [9, 9] };
    for (const key of otherFields) {
      if (Object.hasOwn(example, key) || key === "at") continue;
      const value = ["call", "method", "property", "capture", "ref", "lambda", "name"].includes(key) ? "invalid name!" :
        ["steps", "conditions", "alternatives", "params", "keys", "suppressWarnings"].includes(key) ? [operand] : operand;
      const reading = { ...dom, directives: [{ ...directive, [key]: value }] };
      for (const candidate of [reading, reverseMembers(reading)]) {
        const before = structuredClone(candidate);
        assert.equal(validateDocument50(candidate), candidate, key);
        assert.deepEqual(candidate, before, key);
        assert.deepEqual(operandMutations(candidate), mutations, key);
      }
    }
  });
}

test("the directive walks still inspect real feature and resolution operands", () => {
  const dom = { format: 50, rules: [], constants: [], directives: [{
    name: "features", args: ["f"], at: [1, 1], conditions: [{ method: "unknown", receiver: { capture: "" }, args: [], at: [1, 20] }],
  }] };
  assertFault(() => validateDocument50(dom), /unknown method \.unknown/, 1, 20);
  // A ranking pattern is checked where specialization selects it.
  dom.directives[0] = { name: "ambiguity-resolution", at: [1, 1],
    steps: [{ step: "leftmost-longest", pattern: { name: "r", at: [1, 20] } }] };
  assert.equal(validateDocument50(dom), dom);
  assertReached("%rule r A\n%ambiguity-resolution leftmost-longest #r", [{ A: true }], /^a key step needs an exact local pattern$/, 3, 41);
});

for (const subject of ["", "text"]) {
  for (const actual of ['["a"].all($n ↦ $n = "a")', '1 = 1']) {
    test(`a pattern ${subject || "bare child list"} keeps the scope of ${actual}`, () => {
      const call = `f(= ${actual})`;
      const dom = read(`%rule f(@X) "a" %conditions @X\n%rule text ${call} → {($ ≅ #${subject}⁅ ${call} ⁆)? Ok}`);
      assert.equal(validateDocument50(dom), dom);
      const reversed = reverseMembers(dom);
      assert.equal(validateDocument50(reversed), reversed);
    });
  }
}

test("a Boolean operation and a bare child list reject each other's written payload", () => {
  const logical = read('%const $V (1 = 1) ∨ (2 = 2)');
  logical.constants[0].value.any = true;
  assert.throws(() => validateDocument50(logical), /invalid operand "any" on a disjunction/);
  const pattern = read('%const $P #⁅ A ⁆');
  pattern.constants[0].value.pattern.any = [];
  assert.throws(() => validateDocument50(pattern), /"any" must be true on a bareChildren/);
});

const originHeader = "%rule r A\n%rule f(@X) @X\n";
for (const [declaration, column] of [
  ["%rule text f(r<¬_Elided>)", 15],
  ["%const $P #f(r<¬_Elided>)", 15],
  ["%const $P #f((r<¬_Elided> A))", 16],
  ["%const $P #f(r<_Elided>)", 15],
  ["%const $P #f(A<¬_Elided>)"],
  ["%const $P #r<¬_Elided>"],
  ["%const $P #f(= #r<¬_Elided>)"],
  ["%const $P #f(= #r<_Elided>)", 18],
]) {
  test(`origin follows the test slot in ${declaration}`, () => {
    const source = originHeader + declaration;
    if (column) {
      let stored;
      const observed = createObserved(reading => { stored = reading.dom; });
      const message = /the _Elided origin test applies only to a terminal/;
      assertFault(() => observed.compileDocument(fenced(source), "probe.md"), message, 4, column);
      assert.ok(stored);
      compareDiagnostics(source, stored, message, [4, column]);
    } else {
      const dom = read(source);
      for (const reading of [dom, reverseMembers(dom)]) {
        assert.equal(validateDocument50(reading, { unicode: compiler.unicode }), reading);
      }
    }
  });
}

test("a resolution step applies its origin rule to its pattern", () => {
  assert.ok(read(originHeader + "%ambiguity-resolution leftmost-longest #·f(A<_Elided>)"));
  // Specialization checks the pattern that it selects.
  assertReached("%rule r A\n%ambiguity-resolution leftmost-longest #·A<_Elided>", [{ A: true }],
    /^a leftmost-longest pattern cannot require _Elided$/, 3, 1);
});

test("an origin requirement does not grant a sibling slot access to _Elided", () => {
  const valid = read(originHeader + "%const $P #f(A<_Elided>, A)");
  valid.constants[0].value.pattern.args[1].tag = "_Elided";
  assert.throws(() => validateDocument50(valid), /unknown or forbidden engine key _Elided/);
  assert.throws(() => read(originHeader + "%const $P #f(A<_Elided>, _Elided)"),
    /unknown or forbidden engine key _Elided/);
});

test("a child repetition permits a gap only in a separate child list", () => {
  assert.ok(read("%const $P #⁅ {⁅ ⋯ ⁆ A} ⁆"));
  assert.throws(() => read("%const $P #⁅ {A [⋯]} ⁆"), /a repeated child list cannot contain a sibling gap/);
});

test("a query body and a template actual select their own capture restrictions", () => {
  assert.throws(() => read('%rule f(@X) @X\n%rule text A %conditions $.parse(f(($x:A B)))'),
    /an argument cannot read or declare captures/);
  assert.throws(() => read('%rule f(@X) A %conditions @X\n%rule text f(= [1].all($x ↦ $x.parse($cap:A)))'),
    /a query cannot declare captures/);
  assert.throws(() => read('%rule f(@X) A %conditions @X\n%rule text f(= $x.parse(A))'),
    /an argument cannot read or declare captures/);
});

test("a body actual starts a separate recognition route", () => {
  assert.ok(read(originHeader + '%rule text [f((^A B))]'));
  assert.ok(read(originHeader + '%rule text A f({... B / ","})'));
  assert.ok(read(originHeader + '%rule text {... f(B) / ","}'));
  assert.throws(() => read(originHeader + '%rule text [+T≝"v" f(A≝"a")]'),
    /only an elidable head takes a default value/);
  assert.throws(() => read(originHeader + "%rule text [^A]"), /a primary must mark a mandatory child/);
});

test("an n-gram width leaves the count range of its sibling intact", () => {
  const source = '%rule text A %conditions "a".ngrams(256).any($w ↦ $w = "a") ∧ (1 + 0).at-most(255) = 1';
  assert.ok(read(source));
  assertFault(() => read(source.replace("255", "256")), /a count literal must be between 0 and 255/,
    2, source.indexOf(".at-most") + 1);
});

test("permission for an implicit binder belongs to the predicate slot", () => {
  const dom = read("%const $P [{A}].all('A)\n%const $V 1");
  dom.constants[1].value = structuredClone(dom.constants[0].value.args[0]);
  assert.throws(() => validateDocument50(dom), /a predicate requires an explicit binder/);
});

test("a marked actual starts its own binding and type scope", () => {
  const header = '%rule f(@X) A %conditions @X\n';
  const predicate = '["a"].all($x ↦ $x = "a")';
  for (const declaration of [
    `%const $P $x ↦ #f(= ${predicate})`,
    `%rule text $x:A → {($ ≅ #f(= ${predicate}))? Test}`,
    '%rule text A %conditions $ ≅ #f(= "a")',
  ]) {
    const dom = read(header + declaration);
    assert.equal(validateDocument50(dom), dom);
  }
  assert.throws(() => read(header + `%const $P $x ↦ ${predicate}`),
    /a function binder cannot hide a live name/);
  assert.throws(() => read(header + "%const $P $x ↦ #f(= 'k)"),
    /an implicit receiver needs a function binding/);
  assert.throws(() => read(header + "%const $P $x ↦ #f(= $x)"),
    /an argument cannot read or declare captures/);
  // The callback result is a truth where the pattern reads it. No
  // recognition read reaches the guard, and the stage evaluates it where it
  // publishes the node. A parse that enters the template runs the callback
  // where the template reads the actual, at its condition.
  for (const [callback, result] of [['$x ↦ "a"', "grammar: probe.md:3:21: this operand does not have a truth value"], ['$x ↦ $x = "a"', "ok"]]) {
    const source = header + `%rule text $x:A → {($ ≅ #f(= ["a"].all(${callback})))? K}\n%emit`;
    assert.ok(read(source));
    assert.equal(run50(source, [{ A: true }]), "ok");
    const entered = header + `%rule text f(= ["a"].all(${callback}))\n%emit`;
    assert.equal(run50(entered, [{ A: true }]), result);
  }
});

test("a feature condition keeps its input span separate from a rule condition", () => {
  const source = "%stage s\n%features feature %conditions $.classes\n%rule text $x:A %conditions $x'Flag ∧ $'Flag";
  assert.ok(read(source));
  // A feature condition reads the input span, which has no properties. The
  // fault waits for the decision of the feature.
  const property = source.replace("$.classes", () => "$'Flag").replace("%stage s\n", "");
  assertReached(property, [{ A: true, Flag: true }], /^a property read needs a node or bag$/, 2, 32, { features: ["feature"] });
  assert.throws(() => read(source.replace("$.classes", "$x'Flag")), /a feature condition cannot read a named capture/);
});

test("a closed actual does not add a boundary atom to its containing condition", () => {
  const header = "%rule f(@X) A\n";
  assert.ok(read(header + "%rule text $x:A %conditions $x.followed-by(f(= $n ↦ $n.preceded-by(A)))"));
  assert.throws(() => read(header + "%rule text $x:A %conditions $x.followed-by(A) ∧ $x.preceded-by(A)"),
    /a condition item cannot have more than one boundary atom/);
});

test("a message and a template actual use separate expression contexts", () => {
  const header = "%rule f(@X) A\n";
  assert.ok(read(header + '%rule text A %error ($ ≅ #f(= $n ↦ $n.parse(A)) ? "one" | "two")'));
  // A message runs where the parse chooses its production.
  assertReached(header + '%rule text A %error ($.parse(A) ? "one" | "two")', [{ A: true }], /^a message cannot read a query$/, 3, 23);
});

test("a node term checks its own string fields and leaves nested bags independent", () => {
  assert.ok(read("%rule text A → {k: {value: 1}}"));
  // A node string fails where publication reads it.
  assertReached("%rule text A → {value: 1}\n%emit", [{ A: true }], /^a value or image needs a string$/, 2, 17);
  assertReached("%rule text $x:A %emit $x{value: 1}", [{ A: true }], /^a value or image needs a string$/, 2, 26);
});

test("logical depth follows a pattern call into its actual and starts again at the next root", () => {
  const list = count => "[".repeat(count) + '"a"' + "]".repeat(count);
  const source = count => originHeader + `%const $P #f(= ${list(count)})\n%const $V ${list(256)}`;
  assert.ok(read(source(254)));
  assertFault(() => read(source(255)), /nested more than 256 deep/, 4, 1);
});
