import assert from "node:assert/strict";
import { assertTreeEmissionValues } from "../tree-emission-assertions.js";
import { fixtureMarkdown } from "../tree-emission-pending.js";

// Each row names the cause in the fixture and the diagnostic of the
// transition compiler. The two syntax errors also have pinned positions.
const sourceErrors = new Map([
  ["bare-and-zero/malformed", [/^Duplicate unconditional direct key (.+)\.$/u, match => `duplicate direct write for ${match[1]}`]],
  ["ordered-deletion/malformed", ["A deletion takes no value.",
    'the syntax stage could not continue at token 28; expected ",", "?", "}"', [5, 23]]],
  ["empty-term/malformed", ["A term must use a bag constructor.",
    'the syntax stage could not continue at token 30; expected "{"', [5, 16]]],
  ["false-guard-after-splat/malformed", ["A number cannot serve as a guard.", "this operand does not have a truth value"]],
  ["singleton-repetition/malformed", ["A primary cannot occur inside a repetition.",
    "a primary must mark a mandatory child that is not a splice"]],
  ["synthetic-bare-read/malformed", ["The omission origin is not a bag key.", "unknown or forbidden engine key _Elided"]],
  ["guarded-defaults/malformed", ["A string literal is not a predicate or a function reference.", "a predicate requires an explicit binder"]],
  ["truth-conversions/control/2", ["A pattern does not convert to truth.", "this operand does not have a truth value"]],
  ["shared-capture-guard/malformed", ["The shared statement entry reaches a route without its capture.", "$x is absent from this expansion"]],
  ["shared-capture-guard/control/3", ["The alternative term reads a capture declared only on another alternative.", "$x is absent from this expansion"]],
  ["shared-capture-guard/control/4", [/^The statement does not declare capture (.+)\.$/u, match => `$${match[1]} is captured by no alternative of text`]],
  ["truth-conversions/control/4", ["A span has no presence method.", "a method has the wrong receiver or arguments"]],
  ["eberban-omitted-cai/malformed", ["The origin test cannot be used as a bag presence call.", "unknown or forbidden engine key _Elided"]],
  ["expression-depth/malformed", ["The string has more than 256 compound ancestors.",
    "an expression, term or condition is nested more than 256 deep"]],
  ["expression-depth/control/1", ["The guard operands have more than 256 compound ancestors.",
    "an expression, term or condition is nested more than 256 deep"]],
  ...["malformed", "control/0", "control/1", "control/2", "control/3", "control/4", "control/8"]
    .map(name => [`origin-filter-on-rule/${name}`, [
      name === "control/8" ? "A positive origin test cannot select a rule pattern atom." : "A body origin filter requires a terminal.",
      "the _Elided origin test applies only to a terminal",
    ]]),
]);

// The reader uses one diagnostic for several operand kinds. Its position
// identifies the operand that failed.
const truthOperands = new Map([
  ["A number cannot serve as a guard.", "number"],
  ["A pattern does not convert to truth.", "pattern"],
]);

function truthOperandAt(compiler, markdown, { document, line, column }) {
  const { tokens, positions } = compiler.lexDocument(markdown, document);
  const token = tokens?.find(token => {
    const at = positions[token.source[0]];
    return at[0] === line && at[1] === column;
  });
  if (token?.tags.has("Integer")) return "number";
  if (token?.text === "#") return "pattern";
}

export function checkCompilerCase(compiler, entry, id) {
  const markdown = fixtureMarkdown(entry);
  if (markdown === undefined) return;
  const document = `${id}.md`;
  const sourceError = sourceErrors.get(id);
  if (sourceError) {
    const [cause, diagnostic, site] = sourceError;
    const { expect } = entry;
    assert.equal(expect.outcome, "grammar");
    assert.equal(expect.phase, "load");
    const match = typeof cause === "string" ? expect.cause === cause : cause.exec(expect.cause);
    assert.ok(match, `unexpected fixture cause: ${expect.cause}`);
    const description = typeof diagnostic === "function" ? diagnostic(match) : diagnostic;
    const at = expect.at ?? (site && { line: site[0], column: site[1] });
    const operand = truthOperands.get(expect.cause);
    assert.throws(() => compiler.compileDocument(markdown, document), error => {
      if (error.kind !== "grammar" || error.description !== description ||
          error.where?.document !== document || error.where.stage !== (site ? "syntax" : undefined)) return false;
      if (at && (error.where.line !== at.line + (entry.document === undefined ? 1 : 0) ||
          error.where.column !== at.column)) return false;
      if (operand) assert.equal(truthOperandAt(compiler, markdown, error.where), operand, "operand at the error site");
      return true;
    });
    return;
  }
  const dom = compiler.compileDocument(markdown, document);
  assert.equal(dom.format, 50);
  if (entry.expect.outcome === "dom") assertTreeEmissionValues(dom, entry.expect.assertions);
}
