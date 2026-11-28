import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { createDifferential } from "./differential.js";
import { fixtureMarkdown, pendingGroupSyntax } from "../tree-emission-pending.js";

const fixture = new URL("../../tests/tree-emission/pairs.json", import.meta.url);
const pairs = JSON.parse(fs.readFileSync(fixture, "utf8"));
const differential = createDifferential();
after(() => differential.finish("compiler inputs"));
const compiler = differential.compiler();

test("a custom emoji rule name can also be an ASCII tag spelling", () => {
  const unicode = [
    "unicode 15.1.0",
    "white-space 0009 000D",
    "white-space 0020 0020",
    "emoji-presentation 0041 0041",
    "emoji-presentation 0061 0061",
  ].join("\n") + "\n";
  const custom = differential.compiler(file => file === "data/unicode/unicode.txt" ? unicode : undefined);
  const { rules } = custom.compileDocument(`\`\`\`jbogenbau
%rule A "a"
%rule a(@p) @p
%rule A(@p) @p
%rule text a(A) A(A)
\`\`\`\n`);
  assert.deepEqual(rules.map(rule => rule.name), ["A", "a", "A", "text"]);
  const calls = rules.at(-1).alternatives[0].expr.seq;
  assert.deepEqual(calls.map(call => [call.call, call.args[0].tag]), [["a", "A"], ["A", "A"]]);
});

function cases(pair) {
  return [
    ["valid", pair.valid], ["malformed", pair.malformed],
    ...(pair.controls ?? []).map((entry, index) => [`control/${index}`, entry]),
  ];
}

function selected(record, pointer) {
  return pointer.split("/").slice(1)
    .map(key => key.replaceAll("~1", "/").replaceAll("~0", "~"))
    .reduce((value, key) => value?.[key], record);
}

// These cases fail during source reading. The remaining grammar errors need
// the format 50 loader to validate the DOM, stitch the stage or run the parse.
const syntaxErrors = new Map([
  ["ordered-deletion/malformed", { line: 6, column: 23,
    cause: 'the syntax stage could not continue at token 28; expected ",", "?", "}"' }],
  ["empty-term/malformed", { line: 6, column: 16,
    cause: 'the syntax stage could not continue at token 30; expected "{"' }],
]);
const sourceErrors = new Map([
  ["bare-and-zero/malformed", /duplicate direct write/],
  ["false-guard-after-splat/malformed", /does not have a truth value/],
  ["singleton-repetition/malformed", /primary must mark a mandatory child/],
  ["synthetic-bare-read/malformed", /^unknown or forbidden engine key _Elided$/],
  ["guarded-defaults/malformed", /explicit binder/],
  ["truth-conversions/control/2", /does not have a truth value/],
  ["shared-capture-guard/malformed", /\$x is absent from this expansion/],
  ["shared-capture-guard/control/3", /\$x is absent from this expansion/],
  ["shared-capture-guard/control/4", /\$y is captured by no alternative/],
  ["truth-conversions/control/4", /wrong receiver or arguments/],
  ["eberban-omitted-cai/malformed", /^unknown or forbidden engine key _Elided$/],
  ["expression-depth/malformed", /nested more than 256 deep/],
  ["expression-depth/control/1", /nested more than 256 deep/],
  ...["malformed", "control/0", "control/1", "control/2", "control/3", "control/4", "control/8"]
    .map(name => [`origin-filter-on-rule/${name}`, /_Elided origin test/]),
]);

for (const pair of pairs) {
  for (const [name, entry] of cases(pair)) {
    const markdown = fixtureMarkdown(entry);
    if (!markdown) continue;
    const id = `${pair.id}/${name}`;
    const document = `${id}.md`;
    test(id, () => {
      if (entry.pending === "groups") {
        assert.throws(() => compiler.compileDocument(markdown, document), error =>
          pendingGroupSyntax(error, markdown, document));
        return;
      }
      const syntax = syntaxErrors.get(id);
      if (syntax) {
        assert.throws(() => compiler.compileDocument(markdown, document), error =>
          error.kind === "grammar" && error.description === syntax.cause &&
          error.where.stage === "syntax" && error.where.document === document &&
          error.where.line === syntax.line && error.where.column === syntax.column);
        return;
      }
      const pattern = sourceErrors.get(id);
      if (pattern) {
        assert.throws(() => compiler.compileDocument(markdown, document), error =>
          error.kind === "grammar" && error.where.document === document && pattern.test(error.description));
        return;
      }
      const dom = compiler.compileDocument(markdown, document);
      assert.equal(dom.format, 50);
      if (entry.expect.outcome === "dom") {
        for (const assertion of entry.expect.assertions ?? []) {
          assert.ok(Object.hasOwn(assertion, "equals"));
          assert.deepEqual(selected(dom, assertion.path), assertion.equals);
        }
      }
    });
  }
}
