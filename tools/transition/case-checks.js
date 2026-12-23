import assert from "node:assert/strict";
import { assertTreeEmissionValues } from "../tree-emission-assertions.js";
import { fixtureMarkdown } from "../tree-emission-pending.js";

// The compound captures that the reader rejects, by cause and diagnostic. A
// syntax error also has a pinned position (docs/notation.md, "Captures").
const compoundErrors = [
  [["A compound capture cannot carry the primary mark.",
    "a primary marks one ungrouped symbol or capture that is not a splice"], [
    "compound-target-sequence/malformed", "compound-target-choice/malformed", "compound-target-subset/malformed",
    "compound-target-ranked/malformed", "compound-target-optional/malformed", "compound-target-repetition/malformed",
    "compound-target-elidable/malformed", "compound-no-singleton-inheritance/malformed",
    "compound-sole-symbol-and-term/malformed", "compound-enclosing-children/malformed"
  ]],
  [["The filter on a compound capture is a load error.",
    "a test applies to one symbol"], [
    "compound-target-sequence/control/0", "compound-target-choice/control/0", "compound-target-subset/control/0",
    "compound-target-ranked/control/0", "compound-target-optional/control/0", "compound-target-repetition/control/0",
    "compound-target-elidable/control/0"
  ]],
  [["The value test on a compound capture is a load error.",
    "a test applies to one symbol"], [
    "compound-target-sequence/control/1", "compound-target-choice/control/1", "compound-target-subset/control/1",
    "compound-target-ranked/control/1", "compound-target-optional/control/1", "compound-target-repetition/control/1",
    "compound-target-elidable/control/1"
  ]],
  [["The value inequality on a compound capture is a load error.",
    "a test applies to one symbol"], [
    "compound-target-sequence/control/2", "compound-target-choice/control/2", "compound-target-subset/control/2",
    "compound-target-ranked/control/2", "compound-target-optional/control/2", "compound-target-repetition/control/2",
    "compound-target-elidable/control/2"
  ]],
  [["A test after a compound capture is a load error.",
    "a test applies to one symbol"], [
    "compound-target-symbol-controls/malformed"
  ]],
  [["An empty expression is no operand of a capture.",
    "a capture cannot label an empty expression or a remainder"], [
    "compound-empty-input/malformed"
  ]],
  [["A value test after a compound capture is a load error.",
    "a test applies to one symbol"], [
    "compound-zero-or-more/malformed", "compound-grouped-sequence/malformed"
  ]],
  [["A filter after a compound capture is a load error.",
    "a test applies to one symbol"], [
    "compound-ordered-separators/malformed", "compound-ordered-subset/malformed"
  ]],
  [["That alternative has no declaration.",
    "$x is absent from this expansion"], [
    "compound-alternative-scope/malformed"
  ]],
  [["An optional cannot contain a primary.",
    "a primary must mark a mandatory child that is not a splice"], [
    "compound-primary-placement/malformed"
  ]],
  [["The mark now targets a group.",
    "a primary marks one ungrouped symbol or capture that is not a splice"], [
    "compound-redundant-parentheses/malformed"
  ]],
  [["A written-head binder must precede the plus.",
    "an elidable optional starts with an ungrouped user terminal or parameter and can bind only its sole terminator"], [
    "compound-elidable-twins/malformed"
  ]],
  [["An inner binder requires a sole terminator.",
    'the syntax stage could not continue at token 48; expected "<", "=", "=‹U+0338›", "]", "≝"', [5, 23]], [
    "compound-written-head/malformed"
  ]],
  [["A binder in the tail is illegal.",
    "an elidable optional starts with an ungrouped user terminal or parameter and can bind only its sole terminator"], [
    "compound-elidable-tail/malformed"
  ]],
  [["A property selector cannot read origin.",
    "unknown or forbidden engine key _Elided"], [
    "compound-written-empty-string/malformed"
  ]],
  [["A chain must occupy its whole alternative.",
    "a capture cannot label a chain"], [
    "compound-chain-ownership/malformed"
  ]],
  [["A chain item cannot bind a capture directly.",
    "a chain item or separator cannot bind a capture directly"], [
    "compound-chain-item/malformed"
  ]],
  [["A query target cannot declare a capture.",
    "a query cannot declare captures"], [
    "compound-empty-target-query/malformed"
  ]],
  [["A label cannot wrap a direct chain.",
    "a capture cannot label a chain"], [
    "compound-chain-equality/malformed"
  ]],
  [["Patterns cannot declare bindings.",
    'the syntax stage could not continue at token 54; expected "(", "[", "_", "{", "·", "⁅", "⁆", "⋮", "⋯", "⋱", Call-Name, Constant, Emoji-Name, Engine-Tag, Lowercase-Name, Parameter, String, Uppercase-Name', [6, 21]], [
    "compound-inner-patterns/malformed"
  ]],
  [["The normalized target is a capture.",
    "a capture cannot label another capture or a primary"], [
    "compound-one-operand/malformed"
  ]],
  [["The normalized target is a primary.",
    "a capture cannot label another capture or a primary"], [
    "compound-one-operand/control/0"
  ]],
  [["Origin is unavailable as a bag key.",
    "unknown or forbidden engine key _Elided"], [
    "compound-omitted-origin-restoration/malformed"
  ]],
  [["A primary around a compound capture fails in the source too.",
    "a primary marks one ungrouped symbol or capture that is not a splice"], [
    "compound-normalized-dom/control/1"
  ]],
];

// Each row names the cause in the fixture and the diagnostic of the
// transition compiler. A syntax error also has a pinned position.
const sourceErrors = new Map([
  ["bare-and-zero/malformed", [/^Duplicate unconditional direct key (.+)\.$/u, match => `duplicate direct write for ${match[1]}`]],
  ["ordered-deletion/malformed", ["A deletion takes no value.",
    'the syntax stage could not continue at token 28; expected ",", "?", "}"', [5, 23]]],
  ["empty-term/malformed", ["A term must use a bag constructor.",
    'the syntax stage could not continue at token 30; expected "{"', [5, 16]]],
  ["singleton-repetition/malformed", ["A primary cannot occur inside a repetition.",
    "a primary must mark a mandatory child that is not a splice"]],
  ["synthetic-bare-read/malformed", ["The omission origin is not a bag key.", "unknown or forbidden engine key _Elided"]],
  ["guarded-defaults/malformed", ["A string literal is not a predicate or a function reference.", "a predicate requires an explicit binder"]],
  ["shared-capture-guard/control/3", ["The alternative term reads a capture declared only on another alternative.", "$x is absent from this expansion"]],
  ["shared-capture-guard/control/4", [/^The statement does not declare capture (.+)\.$/u, match => `$${match[1]} is captured by no alternative of text`]],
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
  ...compoundErrors.flatMap(([row, ids]) => ids.map(id => [id, row])),
]);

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
    assert.throws(() => compiler.compileDocument(markdown, document), error => {
      if (error.kind !== "grammar" || error.description !== description ||
          error.where?.document !== document || error.where.stage !== (site ? "syntax" : undefined)) return false;
      if (at && (error.where.line !== at.line + (entry.document === undefined ? 1 : 0) ||
          error.where.column !== at.column)) return false;
      return true;
    });
    return;
  }
  const dom = compiler.compileDocument(markdown, document);
  assert.equal(dom.format, 50);
  if (entry.expect.outcome === "dom") assertTreeEmissionValues(dom, entry.expect.assertions);
}
