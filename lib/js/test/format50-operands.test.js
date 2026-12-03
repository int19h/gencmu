// Each fixture names its expected result independently of either phase.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { audit } from "../src/diagnostics.js";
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
  return { kind: result.error.kind, message: result.error.message,
    phase: failedPhase(events), refused: events.some(event => event.edge === "exit" && event.refused) };
}

/**
 * @param {string} name
 * @param {string[]} lines
 * @param {{ seen: number } | { rejected: boolean } | { error: RegExp, phase: string }} expected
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
          { input, todo: phase === "publication" });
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
      succeeds ? seen : { error: /split has an empty delimiter/, phase },
      { todo: !succeeds && phase === "recognition" });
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
            /a (?:malformed pattern requirement|pattern requirement needs)/,
          phase,
        };
        cell(`AG3 ${name}, ${skipped ? "skipped" : "reached"}, ${forwarded ? "forwarded" : "direct"} in ${phase}`,
          [...prefix, ...clauses(phase, guard), r], expected,
          { todo: name === "integer" && forwarded || phase === "publication" && (name !== "positive list" || !skipped) });
      }
      if (name === "integer") {
        cell(`AG4 unused ${forwarded ? "forwarded" : "direct"} integer in ${phase}`,
          [...prefix, ...clauses(phase, "1 = 1"), r], seen, { todo: forwarded });
      }
    }
  }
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
      target === "s" ? { seen: 0 } : { error: /a splice of r conflicts with a pattern or neighbour target/, phase: "recognition" },
      { todo: target === "r" && (place === "warning" || place === "error") });
  }
}

for (const [name, body, table, supplier, todo] of [
  ["one call", "$u", "$I({K:{Missing}})", false, false],
  ["nested calls", "$u", "$I($I({K:{Missing}}))", false, true],
  ["implicit item", "$", "$I($I({K:{Missing}}))", false, true],
  ["reference payload", "$u", "{K:$I($I({Missing}))}", false, true],
  ["independent supplier", "$u", "$I($I({K:{Missing}}))", true, false],
]) {
  for (const supplied of [false, true]) {
    test(`AG6 ${name}, ${supplied ? "supplied DOM" : "source"}`, { todo }, () => {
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
        [...entry, "%rule f(@P) $x:r", ...clauses(phase, `$x ≅ ${pattern}`), r], expected,
        { todo: phase === "publication" });
    }

    const root = matches ? r : r.replace("{K, ", "{");
    const conditional = '($x.has(K) ? #·r="a" | #·r="z")';
    cell(`atom and fields, conditional, match ${matches} in ${phase}`, [
      "%rule text $x:r", ...clauses(phase, `$x ≅ ${conditional}`), root,
    ], expected, { todo: true });
    for (const read of ["$u", "$"]) {
      cell(`atom and fields, function ${read}, match ${matches} in ${phase}`, [
        `%const $F $u ↦ (${read}.has(K) ? #·r="a" | #·r="z")`,
        "%rule text $x:r", ...clauses(phase, '$x ≅ $F($x)'), root,
      ], expected, { todo: true });
    }
  }
}
