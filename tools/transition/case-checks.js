import assert from "node:assert/strict";
import { assertTreeEmissionValues } from "../tree-emission-assertions.js";
import { fixtureMarkdown, isDirective, isRuleClause, isRuleHead } from "../tree-emission-pending.js";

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

const inText = (pattern, starts = true) => ["%rule text", pattern, undefined, starts];
const inConditions = (pattern, rule = "text") => ["%conditions", pattern, rule, true];
const compoundTargets = new Map([
  ["sequence", "( A B )"], ["choice", "( A | B )"], ["subset", "( A & B )"],
  ["ranked", "( A ≻ B )"], ["optional", "[ A ]"], ["repetition", "{ A }"],
  ["elidable", "[ + JI ]"],
]);

// Check the offending operand in its declaration. Some distinct fixtures
// have the same offending operand, with different surrounding declarations.
const sourceOperands = new Map([
  ["ordered-deletion/malformed", [inText('¬ A : 1', false)]],
  ["empty-term/malformed", [inText('→ $INPUTS', false)]],
  ["singleton-repetition/malformed", [["%rule run", '{ ^ A }']]],
  ["synthetic-bare-read/malformed", [inConditions('$t ∧ $t . has ( _Elided )', "c")]],
  ["guarded-defaults/malformed", [["%const $DEFAULTS", '( $n . children . any ( "x" ) ) ? Mark']]],
  ["shared-capture-guard/control/3", [inText('| ^ $x : "a" | ^ "b" → { saved : $x \' value }', false)]],
  ["eberban-omitted-cai/malformed", [inConditions('$x . has ( _Elided )')]],
  ...[["malformed", 257, '"x"'], ["control/1", 256, '( 0 = 0 ) ? "x"']]
    .map(([id, depth, inner]) => [`expression-depth/${id}`, [
      ["%const $DATA", "[ ".repeat(depth) + inner + " ]".repeat(depth)],
    ]]),
  ["truth-conversions/malformed", [inConditions("$x ' value ,")]],
  ["truth-conversions/control/2", [inText('→ { # A ? Seen ,', false)]],
  ["truth-conversions/control/3", [inText('→ { $F ? Seen ,', false), ["%const $F", '$x ↦ "x"']]],
  ["truth-conversions/control/4", [inConditions('$x . span . present ,')]],
  ...["r", "select ( A )", "* r"].flatMap((target, i) => ["", "¬ "].map((sign, j) => [
    `origin-filter-on-rule/${i === 0 && j === 0 ? "malformed" : `control/${2 * i + j - 1}`}`,
    [inText(`${target} < ${sign}_Elided >`)],
  ])),
  ...["¬ ", ""].map((sign, i) => [`origin-filter-on-rule/control/${i + 5}`, [
    inText("select ( r )"), ["%rule select", `@P < ${sign}_Elided >`],
  ]]),
  ["origin-filter-on-rule/control/8", [inConditions('$x ≅ # r < _Elided >')]],
  ...[...compoundTargets].flatMap(([name, operand]) => [
    [`compound-target-${name}/malformed`, [inText(`^ $x : ${operand}`)]],
    ...['< K >', '= "a"', '≠ "a"'].map((test, i) =>
      [`compound-target-${name}/control/${i}`, [inText(`$x : ${operand} ${test}`)]]),
  ]),
  ["compound-target-symbol-controls/malformed", [inText('$x : ( A B ) < K > $y : Y')]],
  ["compound-empty-input/malformed", [inText('$x : ε')]],
  ["compound-zero-or-more/malformed", [inText('$x : [ { A } ] = "a"')]],
  ["compound-grouped-sequence/malformed", [inText('$x : ( A = "a" B ) ≠ "a"')]],
  ["compound-ordered-separators/malformed", [inText('$x : { A / S } < K >')]],
  ["compound-ordered-subset/malformed", [inText('$x : ( A & B ) < K >')]],
  ["compound-alternative-scope/malformed", [inText('| $x : ( A A ) | B → { ( $x . span ) ? K }')]],
  ["compound-primary-placement/malformed", [inText('P $x : [ ^ A ]')]],
  ["compound-no-singleton-inheritance/malformed", [inText('^ $x : { A }')]],
  ["compound-sole-symbol-and-term/malformed", [inText('^ $x : ( a | b ) → { }')]],
  ["compound-enclosing-children/malformed", [inText('^ $x : ( A B )'),
    ["%const $DEFAULTS", "$n . children . any ( ' A ) ? Seen"]]],
  ["compound-redundant-parentheses/malformed", [inText('^ $x : ( A | B )'), ["%emit", '$x { }', "text"]]],
  ["compound-elidable-twins/malformed", [inText('[ + $x : JI ≝ "jie" ]')]],
  ["compound-written-head/malformed", [inText('$g : [ $j : + JI A ]')]],
  ["compound-elidable-tail/malformed", [inText('$g : [ + JI $j : A ]')]],
  ["compound-written-empty-string/malformed", [inConditions("$g ' _Elided")]],
  ["compound-chain-ownership/malformed", [inText('$x : { ... A / S }')]],
  ["compound-chain-item/malformed", [inText('{ ... $x : { P A } / S }')]],
  ["compound-empty-target-query/malformed", [inConditions('$g . following-tokens . parse ( $n : A )')]],
  ["compound-chain-equality/malformed", [inText('$x : { ... A } $y : r')]],
  ["compound-inner-patterns/malformed", [inConditions('$g ≅ # ⁅ $a : A B ⁆')]],
  ["compound-one-operand/malformed", [inText('$x : ( $y : A )')]],
  ["compound-one-operand/control/0", [inText('$x : ( ^ A )')]],
  ["compound-omitted-origin-restoration/malformed", [inConditions('$o . has ( _Elided )', "twin")]],
  ["compound-normalized-dom/control/1", [inText('^ $x : ( a | b ) $y : a')]],
]);

function checkSourceOperands(compiler, markdown, document, checks) {
  const { tokens, positions } = compiler.lexDocument(markdown, document);
  assert.ok(tokens, `${document} must supply tokens for its source operand check`);
  const starts = tokens.flatMap((token, i) => isDirective(token) ? [i] : []);
  let rule;
  const declarations = starts.map((start, i) => {
    const head = tokens[start];
    if (isRuleHead(head)) rule = tokens[start + 1]?.text;
    else if (!isRuleClause(head)) rule = undefined;
    return { rule, start, texts: tokens.slice(start, starts[i + 1]).map(token => token.text) };
  });
  return checks.map(([head, operand, owner, starts]) => {
    const prefix = head.split(" ");
    const matching = declarations.filter(({ rule, texts }) =>
      (owner === undefined || owner === rule) && prefix.every((text, i) => texts[i] === text));
    assert.equal(matching.length, 1, `${document} must identify one source declaration ${head}`);
    const [declaration] = matching;
    const pattern = operand.split(" ");
    const matches = declaration.texts.flatMap((_, i) =>
      i >= prefix.length && (!starts || i === prefix.length) &&
      pattern.every((text, j) => declaration.texts[i + j] === text) ? [i] : []);
    assert.equal(matches.length, 1,
      `${document} has a different source operand in ${head}: expected ${operand}`);
    const offset = declaration.start + matches[0];
    return tokens.slice(offset, offset + pattern.length).map(token => positions[token.source[0]]);
  });
}

export function checkCompilerCase(compiler, entry, id) {
  const markdown = fixtureMarkdown(entry);
  if (markdown === undefined) return;
  const document = `${id}.md`;
  const sourceError = sourceErrors.get(id);
  let operands = sourceOperands.get(id);
  if (id === "bare-and-zero/malformed") {
    const key = /^Duplicate unconditional direct key (.+)\.$/u.exec(entry.expect.cause)?.[1];
    if (key) operands = [inText(`${key} : 0 , ${key}`, false)];
  } else if (id === "shared-capture-guard/control/4") {
    const capture = /^The statement does not declare capture (.+)\.$/u.exec(entry.expect.cause)?.[1];
    if (capture) operands = [inText(`→ { $${capture} ? Missing }`)];
  }
  const positions = operands && checkSourceOperands(compiler, markdown, document, operands);
  const checkSite = id === "guarded-defaults/malformed" || id.startsWith("truth-conversions/") ||
    id.startsWith("shared-capture-guard/control/");
  const atOperand = (line, column) => positions?.[0].some(([l, c]) => l === line && c === column);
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
      if (checkSite) assert.ok(atOperand(error.where.line, error.where.column),
        `${document} reports a different source operand`);
      return true;
    });
    return;
  }
  const dom = compiler.compileDocument(markdown, document);
  if (checkSite && positions && entry.expect.at) {
    const { line, column } = entry.expect.at;
    assert.ok(atOperand(line + (entry.document === undefined ? 1 : 0), column),
      `${document} expects a different source operand`);
  }
  assert.equal(dom.format, 50);
  if (entry.expect.outcome === "dom") assertTreeEmissionValues(dom, entry.expect.assertions);
}
