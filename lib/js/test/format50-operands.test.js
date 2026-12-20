// Each fixture names its expected result independently of either phase.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { audit } from "../src/diagnostics.js";
import { runtimeErrorLocations } from "../src/errors.js";
import { Loader50 } from "../src/format50/loader.js";
import { failedPhase, withPhases } from "./oracle.js";

const head = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {Seen}"];
const emitSeen = '${Seen, value:image:"s"}';
const file = "p.md";
const bundled = new Map();

/** @param {string} path */
function readBundled(path) {
  if (!bundled.has(path)) {
    const relative = path === "data/unicode/unicode-names-reference.txt" ? "data/unicode/unicode-names.txt" : path;
    try {
      bundled.set(path, readFileSync(new URL("../" + relative, import.meta.url), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      bundled.set(path, undefined);
    }
  }
  return bundled.get(path);
}

const notation = new Loader50(readBundled).notation();

/**
 * @param {string[]} lines
 * @param {boolean} supplied
 */
function pipeline(lines, supplied) {
  const source = ["~~~jbogenbau", ...head, ...lines, "~~~"].join("\n");
  const reader = new Loader50(path => path === file && !supplied ? source : readBundled(path));
  reader.notationPipeline = notation;
  if (supplied) reader.supplyDom(file, JSON.stringify(reader.readDocument(source, file, [], true).dom));
  return reader.pipeline(file);
}

/**
 * @param {string[]} lines
 * @param {string} input
 * @param {boolean} supplied
 */
function run(lines, input, supplied) {
  const parser = pipeline(lines, supplied);
  const { value: result, events } = withPhases(() => parser.parse(input));
  if (result.ok) {
    return { seen: result.stages.at(-1).output.filter(token => token.props.has("Seen")).length };
  }
  if (result.error.kind === "rejected") return { rejected: true };
  const at = runtimeErrorLocations.get(result.error);
  return { kind: result.error.kind, message: result.error.message,
    phase: failedPhase(events), refused: events.some(event => event.edge === "exit" && event.refused),
    line: at?.line, column: at?.column };
}

/**
 * @param {string} name
 * @param {string[]} lines
 * @param {{ seen: number } | { rejected: boolean } | { error: RegExp, phase: string, site?: [number, number] }} expected
 * @param {{ input?: string, todo?: boolean }} [options]
 */
function cell(name, lines, expected, { input = "a", todo = false } = {}) {
  for (const supplied of [false, true]) {
    test(`${name}, ${supplied ? "supplied DOM" : "source"}`, { todo }, () => {
      const result = run(lines, input, supplied);
      if ("error" in expected) {
        assert.equal(result.kind, "grammar", JSON.stringify(result));
        assert.equal(result.phase, expected.phase, result.message);
        assert.equal(result.refused, false, result.message);
        assert.match(result.message, expected.error);
        if (expected.site) assert.deepEqual([result.line, result.column], expected.site);
      } else {
        assert.deepEqual(result, expected);
      }
    });
  }
}

const seen = { seen: 1 };
const r = '%rule r "a" → {K, value:"a", image:"a"}';
const z = '%rule z "z"';

/**
 * @param {string} phase
 * @param {string} guard
 */
function clauses(phase, guard) {
  return phase === "recognition" ? [`%conditions (${guard})`, `%emit ${emitSeen}`] :
    [`%emit (${guard})? ${emitSeen}`];
}

/**
 * @param {string} phase
 * @param {string} guard
 * @param {string[]} [definitions]
 * @param {string} [body]
 */
function comparison(phase, guard, definitions = [], body = "[$y:z] $x:r") {
  return [...definitions, `%rule text ${body}`, ...clauses(phase, guard), r, z];
}

for (const phase of ["recognition", "publication"]) {
  for (const [label, empty] of [["literal", "∅"], ["intersection", "(#·r ∩ ∅)"]]) {
    for (const operator of ["≅", "≇"]) {
      const matched = operator === "≇";
      cell(`AG1 ${label}, ${operator}, bound in ${phase}`,
        comparison(phase, `$x ${operator} ${empty}`),
        matched ? seen : phase === "recognition" ? { rejected: true } : { seen: 0 });
      for (const [kind, body, input] of [["omitted", "[$y:z] $x:r", "a"], ["repeated", "{$y:r}", "aa"]]) {
        cell(`AG1 ${label}, ${operator}, ${kind} in ${phase}`,
          comparison(phase, `$y ${operator} ${empty}`, [], body),
          { error: /a structural comparison needs a bound node on its left/, phase },
          { input });
      }
    }
  }

  const ignore = ["%const $F $u ↦ (1 = 1)"];
  for (const [name, guard, succeeds] of [
    ["unused actual", '$F($x\'value.split(""))', false],
    ["valid actual", '$F($x\'value.split("b"))', true],
    ["skipped call", '1 = 1 ∨ $F($x\'value.split(""))', true],
  ]) {
    cell(`AG2 ${name} in ${phase}`, comparison(phase, guard, ignore),
      succeeds ? seen : { error: /split has an empty delimiter/, phase });
  }
  cell(`AG2 reused actual in ${phase}`, comparison(phase, '$F($x\'value.split("b"))',
    ["%const $F $u ↦ ($u.present ∧ '.present)"]), seen);
  cell(`AG2 nested actual in ${phase}`, comparison(phase, '$F($x\'value.split(""))',
    ["%const $F $u ↦ $G($u)", "%const $G $v ↦ (1 = 1)"]),
  { error: /split has an empty delimiter/, phase });
  const firstFault = comparison(phase, '$F($x\'value.split(""))',
    ['%const $F $u ↦ ("x".split("").present)']);
  const faultLine = firstFault.findIndex(line => line.includes("$F($x"));
  cell(`AG2 actual faults before the body in ${phase}`, firstFault,
    { error: /split has an empty delimiter/, phase, site: [faultLine + 5, [...firstFault[faultLine].split(".split")[0]].length + 1] });

  for (const separator of ["", "b"]) {
    const actual = `$n'value.split("${separator}")`;
    cell(`AG2 bag function, delimiter ${JSON.stringify(separator)} in ${phase}`, [
      "%const $F $u ↦ {K}",
      "%rule text $x:r", ...clauses(phase, "$x.has(K)"),
      `%rule r ^$n:"a" → {*$F(${actual})}`,
    ], separator ? seen : { error: /split has an empty delimiter/, phase });
  }

  for (const [name, other, error] of [
    ["empty list", "[]", false], ["string", '"bad"', true], ["bag", "{K}", true],
  ]) {
    for (const first of [true, false]) {
      const choose = first ? "$x.present" : "$x.has(Never)";
      cell(`selected list or ${name} in ${phase}, choose first ${first}`,
        comparison(phase, `(${choose} ? ["a"] | ${other}).present`),
        first ? seen : error ? { error: /a method has the wrong receiver or arguments/, phase } :
          phase === "recognition" ? { rejected: true } : { seen: 0 });
    }
  }

  for (const forwarded of [false, true]) {
    for (const [name, actual, field] of [
      ["negated list", "<Z>", "¬@P"], ["integer", "= 9", "@P"], ["positive list", "<K>", "@P"],
    ]) {
      const entry = forwarded ? [`%rule text outer(${actual})`, "%rule outer(@Q) f(@Q)"] :
        [`%rule text f(${actual})`];
      const prefix = [...entry, "%rule f(@P) $x:r"];
      for (const skipped of [false, true]) {
        const guard = `${skipped ? "1 = 1 ∨ " : ""}($x ≅ #·r<${field}>)`;
        const expected = skipped || name === "positive list" ? seen : {
          error: name === "negated list" ? /a requirement list cannot replace a negated requirement/ :
            /a pattern test needs a key set/,
          phase,
        };
        cell(`AG3 ${name}, ${skipped ? "skipped" : "reached"}, ${forwarded ? "forwarded" : "direct"} in ${phase}`,
          [...prefix, ...clauses(phase, guard), r], expected);
      }
      if (name === "integer") {
        cell(`AG4 unused ${forwarded ? "forwarded" : "direct"} integer in ${phase}`,
          [...prefix, ...clauses(phase, "1 = 1"), r], seen);
      }
    }
    for (const [name, actual, atom, error] of [
      ["whole pattern", "= #·r", "#@P", null],
      ["value test", "s", "#·r=@P", /a pattern test needs a string/],
      ["range endpoint", "s", "#(@P..\"z\")", /a range endpoint needs a string/],
    ]) {
      const entry = forwarded ? [`%rule text outer(${actual})`, "%rule outer(@Q) f(@Q)"] :
        [`%rule text f(${actual})`];
      for (const skipped of [false, true]) cell(`AG3 ${name}, skip ${skipped}, forward ${forwarded} in ${phase}`, [
        ...entry, "%rule f(@P) $x:r", ...clauses(phase, `${skipped ? "1 = 1 ∨ " : ""}($x ≅ ${atom})`), r, z, '%rule s "s"',
      ], !error || skipped ? seen : { error, phase });
    }
  }
}

for (const [target, expected] of [
  ["r", { error: /a splice of r conflicts with a pattern or neighbour target/, phase: "recognition" }],
  ["piece", { seen: 0 }],
]) {
  cell(`AG5 failed field retains the nominal target at *${target}`, [
    `%rule text *${target} check(<K>)`, '%rule r "a"', '%rule piece "a"',
    '%rule check(@P) $x:s', '%emit (1 = 1 ∨ $x ≅ #·r<¬@P>)? ${value:image:"s"}',
    '%rule s "b"',
  ], target === "piece" ? { seen: 0 } : expected, { input: "ab" });
}

cell("the absent alternative does not displace a selected comparison", [
  "%rule text $x:r | $y:z",
  `%emit ((1 = 1 ∨ $y ≅ #·z) ∧ $x ≅ #·r)? ${emitSeen}`,
  r, z,
], seen);

// A selected read uses the stored value. Recognition requires the
// certificate that the value equals the input join.
for (const phase of ["recognition", "publication"]) {
  const candidate = '%rule r "a" → {K, value:"different", image:"a"}';
  cell(`the ${phase} pattern value reader`, [
    "%rule text $x:r", ...clauses(phase, '$x ≅ #·r="different"'), candidate,
  ], phase === "publication" ? seen : {
    error: /the value test of the pattern atom r has no proof that the value equals the join of its input/,
    phase,
  });
  cell(`AG2 the ${phase} value reader of an unused actual`, [
    "%const $F $u ↦ (1 = 1)",
    "%rule text $x:r", ...clauses(phase, "$F($x'value)"), candidate,
  ], phase === "publication" ? seen : {
    error: /the read of the value of \$x in recognition has no proof that the value equals the join of its input/,
    phase,
  });
}

for (const place of ["condition", "emit", "warning", "error", "term"]) {
  for (const target of ["r", "s"]) {
    const pattern = `($x ≅ #·${target})`;
    const owner = "%rule helper $x:s";
    const term = place === "condition" ? [owner, `%conditions ${pattern}`] :
      place === "emit" ? [owner, `%emit ${pattern}? ${emitSeen}`] :
      place === "term" ? [`${owner} → {${pattern}? Seen}`] :
      [owner, `%${place} (${pattern} ? "yes" | "no")`];
    cell(`AG5 ${target} in ${place}`, ['%rule text *r', '%rule r "a"', '%rule s "z"', ...term],
      target === "s" ? { seen: 0 } : { error: /a splice of r conflicts with a pattern or neighbour target/, phase: "recognition" });
  }
}

for (const [name, body, table, supplier] of [
  ["one call", "$u", "$I({K:{Missing}})", false],
  ["nested calls", "$u", "$I($I({K:{Missing}}))", false],
  ["implicit item", "'", "$I($I({K:{Missing}}))", false],
  ["reference payload", "$u", "{K:$I($I({Missing}))}", false],
  ["independent supplier", "$u", "$I($I({K:{Missing}}))", true],
]) {
  for (const supplied of [false, true]) {
    test(`AG6 ${name}, ${supplied ? "supplied DOM" : "source"}`, () => {
      const declaration = `%const $LEX ${table}`;
      const parser = pipeline([`%const $I $u ↦ ${body}`, declaration, '%rule text ^$x:"a" → {*$LEX.classify($x\'value)}',
        ...(supplier ? ['%rule other "b" → {Missing}'] : [])], supplied);
      const notes = audit(parser).flatMap(stage => stage.notes50 ?? []);
      assert.deepEqual(notes, supplier ? [] : [{ kind: "class-reference", name: "Missing",
        document: file, line: 6, column: declaration.indexOf("Missing") + 1 }]);
      assert.equal(parser.parse("a").ok, true);
    });
  }
}

// Test both Boolean outcomes with an accepting publication grammar. Every
// supplier sets up the same named root and the same two possible patterns.
for (const phase of ["recognition", "publication"]) {
  for (const matches of [false, true]) {
    const atom = matches ? '#·r<K>="a"' : '#·r<K>="z"';
    const expected = matches ? seen : phase === "recognition" ? { rejected: true } : { seen: 0 };
    cell(`atom and fields, direct, match ${matches} in ${phase}`, comparison(phase, `$x ≅ ${atom}`), expected);
    cell(`atom and fields, splice, match ${matches} in ${phase}`, [
      "%rule text $x:r", ...clauses(phase, `$x ≅ ${atom}`),
      '%rule r *piece → {K, value:"a", image:"a"}', '%rule piece "a"',
    ], expected);

    for (const forwarded of [false, true]) {
      const entry = forwarded ? ["%rule text outer(<K>)", "%rule outer(@Q) f(@Q)"] : ["%rule text f(<K>)"];
      const pattern = atom.replace("<K>", "<@P>");
      cell(`atom and fields, ${forwarded ? "forwarded" : "formal"}, match ${matches} in ${phase}`,
        [...entry, "%rule f(@P) $x:r", ...clauses(phase, `$x ≅ ${pattern}`), r], expected);
    }

    const root = matches ? r : r.replace("{K, ", "{");
    const conditional = '($x.has(K) ? #·r="a" | #·r="z")';
    cell(`atom and fields, conditional, match ${matches} in ${phase}`, [
      "%rule text $x:r", ...clauses(phase, `$x ≅ ${conditional}`), root,
    ], expected);
    for (const read of ["$u", "'"]) {
      cell(`atom and fields, function ${read}, match ${matches} in ${phase}`, [
        `%const $F $u ↦ (${read}.has(K) ? #·r="a" | #·r="z")`,
        "%rule text $x:r", ...clauses(phase, '$x ≅ $F($x)'), root,
      ], expected);
    }
  }
}

/**
 * A grammar that fails at load, from its source and from its supplied DOM.
 * @param {string} name
 * @param {string[]} lines
 * @param {RegExp} error
 * @param {[number, number]} site
 */
function loadCell(name, lines, error, site) {
  for (const supplied of [false, true]) {
    test(`${name}, ${supplied ? "supplied DOM" : "source"}`, () => {
      assert.throws(() => pipeline(lines, supplied), thrown => {
        assert.match(/** @type {Error} */ (thrown).message, error);
        assert.deepEqual([/** @type {any} */ (thrown).where?.line, /** @type {any} */ (thrown).where?.column], site);
        return true;
      });
    });
  }
}

// Binding follows engine §2. The constant versions bind first, in written
// order, with the message of the binding rule for constants. The constant
// references in the rules follow in written order. The stage then checks
// its resolution directive and its start rule, and the final rule names
// bind last.
loadCell("binding: a constant before a later rule", ["%const $P #t($FIRST)", '%rule t(@X) "a"', "%rule text $SECOND"],
  /^p\.md:5:14: the constant \$FIRST is not defined$/, [5, 14]);
loadCell("binding: a rule before a later constant", ["%rule text $SECOND", "%const $P #t($FIRST)", '%rule t(@X) "a"'],
  /^p\.md:6:14: the constant \$FIRST is not defined$/, [6, 14]);
loadCell("binding: a constant in a constant", ['%const $V [$UNKNOWN, 1, "a"].join()', '%rule text "a"'],
  /^p\.md:5:12: the constant \$UNKNOWN is not defined$/, [5, 12]);
loadCell("binding: a rule reference before a later constant version", ["%rule text missing", "%const $V $UNKNOWN"],
  /^p\.md:6:11: the constant \$UNKNOWN is not defined$/, [6, 11]);
loadCell("binding: a rule reference before a later cycle", ["%rule text missing", "%const $A $A"],
  /^p\.md:6:1: \$A calls itself, a cycle of constants$/, [6, 1]);
loadCell("binding: a rule reference before a constant in a later rule", ["%rule text missing", "%rule other $X"],
  /^p\.md:6:13: \$X is not defined in stage main$/, [6, 13]);
loadCell("binding: a rule reference before a constant in its rule", ["%rule text missing $X"],
  /^p\.md:5:20: \$X is not defined in stage main$/, [5, 20]);

/**
 * A stage that fails at load, from its source and from its supplied DOM.
 * @param {string} name
 * @param {string[]} lines the whole stage after its fence
 * @param {string} message
 */
function stageLoadCell(name, lines, message) {
  for (const supplied of [false, true]) {
    test(`${name}, ${supplied ? "supplied DOM" : "source"}`, () => {
      const source = ["~~~jbogenbau", ...lines, "~~~"].join("\n");
      const reader = new Loader50(path => path === file && !supplied ? source : readBundled(path));
      reader.notationPipeline = notation;
      if (supplied) reader.supplyDom(file, JSON.stringify(reader.readDocument(source, file, [], true).dom));
      assert.throws(() => reader.pipeline(file), thrown => {
        assert.equal(/** @type {any} */ (thrown).description, message);
        return true;
      });
    });
  }
}

// The resolution directive and the start rule come before the final rule
// names.
stageLoadCell("binding: no start rule before an unknown rule reference", ["%stage main", "%ambiguity-resolution greedy", "%rule other missing"], "has no rule text");
stageLoadCell("binding: no resolution before an unknown rule reference", ["%stage main", "%rule text missing"], "has no %ambiguity-resolution");
stageLoadCell("binding: a second resolution before an unknown rule reference",
  ["%stage main", "%ambiguity-resolution greedy", "%ambiguity-resolution greedy", "%rule text missing"], "has a second %ambiguity-resolution");

// A pattern atom tests the name of a node. An atom that names no rule
// binds and matches no node.
for (const phase of ["recognition", "publication"]) {
  cell(`binding: an atom that names no rule, matched in ${phase}`, ['%rule text $x:"a"', ...clauses(phase, "$x ≅ #·missing")],
    phase === "recognition" ? { rejected: true } : { seen: 0 });
  cell(`binding: an atom that names no rule, negated in ${phase}`, ['%rule text $x:"a"', ...clauses(phase, "$x ≇ #·missing")], seen);
}

// A query target is a lookup. A receiver that fails only where the query
// runs cannot hide an unknown target.
loadCell("binding: an unknown query target behind a restored receiver", ['%rule text "a"', "%conditions $.onward.without-elision.parse(missing)"],
  /missing is not a rule of stage main/, [5, 1]);
cell("binding: a defined query target behind a restored receiver", ['%rule text "a"', "%conditions $.onward.without-elision.parse(text)"],
  { error: /a method has the wrong receiver or arguments/, phase: "recognition", site: [6, 21] });

// A function formal in a structural comparison is no capture of the rule.
// The formal reads each item of the list that the call receives.
for (const [input, expected] of /** @type {const} */ ([["b", { seen: 1 }], ["ab", { rejected: true }]])) {
  cell(`a formal compared with a pattern in a condition, on ${input}`,
    ['%rule text [$x:r] "b"', "%conditions $x.all($item ↦ ($item ≇ #·r))", `%emit ${emitSeen}`, r], expected, { input });
}

// Node equality rejects a splice capture. Bare $ is the rule's own
// occurrence, which is no splice capture even where a caller splices the
// rule.
for (const phase of ["recognition", "publication"]) {
  cell(`$ of a spliced rule differs from its child in ${phase}`,
    ["%rule text *q", "%rule q $x:r", ...clauses(phase, "$ ≇ $x"), r], seen);
  cell(`$ of a spliced rule equals no child in ${phase}`,
    ["%rule text *q", "%rule q $x:r", ...clauses(phase, "$ ≅ $x"), r], phase === "recognition" ? { rejected: true } : { seen: 0 });
  cell(`a splice capture beside $ in ${phase}`,
    ["%rule text *q", "%rule q $x:*r", ...clauses(phase, "$ ≇ $x"), r],
    { error: /node equality cannot compare the splice binding \$x/, phase, site: [7, phase === "recognition" ? 16 : 10] });
}

// A template actual keeps its category until a reader asks for it. An
// actual that no reader reads never fails, whatever its type or its range.
for (const [name, actual] of [["a key set as a pattern atom", "= #$T"], ["a reversed range", '= #$S.."a"'], ["a wide range endpoint", '= #$W.."z"']]) {
  cell(`an unread template actual: ${name}`,
    ['%const $T {K}', '%const $S "z"', '%const $W "ab"', '%rule f(@X) "a"', `%rule text f(${actual}) "b"`], { rejected: true }, { input: "a" });
}
// An instance that no parse calls reads none of its actuals. The scanner
// checks a range with a constant endpoint where it reads a token. A range
// with a written literal endpoint fails its own written form at load.
cell("an uncalled instance with a wide range actual",
  ['%const $W "ab"', '%const $T {K}', '%rule f(@A, @B) "a"', '%rule named = f($W.."z", = "a".split($T))', '%rule text "b"'],
  { rejected: true }, { input: "a" });
cell("a read range actual with a wide constant endpoint",
  ['%const $W "ab"', "%rule f(@X) @X", '%rule text f($W.."z")'],
  { error: /a range endpoint is one scalar/, phase: "recognition", site: [7, 14] });
loadCell("an unread range actual with a wide literal endpoint", ['%rule f(@X) "a"', '%rule text f("ab".."z") "b"'],
  /a range endpoint must be one scalar/, [6, 14]);
