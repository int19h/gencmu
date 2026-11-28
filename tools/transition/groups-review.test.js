import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { fixtureProblems } from "../check-fixtures.js";
import { createTransitionCompiler } from "../transition-compiler.js";
import { fixtureMarkdown, pendingGroupSyntax } from "../tree-emission-pending.js";

const compiler = createTransitionCompiler();
const pairs = JSON.parse(fs.readFileSync(new URL("../../tests/tree-emission/pairs.json", import.meta.url)));
const pair = id => structuredClone(pairs.find(item => item.id === id));
const problems = entry => fixtureProblems("tree-emission/pairs.json", JSON.stringify([entry]));
const document = "groups-review.md";
function requirePending(markdown) {
  assert.throws(() => compiler.compileDocument(markdown, document), error =>
    pendingGroupSyntax(error, markdown, document, compiler));
}

for (const [description, source] of [
  ["a successful plain rule", ['%rule text "x"']],
  ["an unrelated keyword", ["%unknown", "%rule text", '%group: | "x"']],
  ["a missing bar operand", ["%rule text |", "%group:", '| "y"']],
  ["an unclosed parenthesis", ['%rule text ("x"', "%group:", '| "y"']],
  ["a header with no rule", ["%group:", '| "x"']],
  ["a header after a directive", ['%rule text "x"', "%stage main", '%group: | "y"']],
]) {
  test(`pending rejects ${description}`, () => {
    assert.throws(() => requirePending(fixtureMarkdown({ source })), { code: "ERR_ASSERTION" });
  });
}

test("pending accepts an inline header in an indented tilde fence", () => {
  const draft = pair("groups-outside-header");
  const markdown = '# Example\r\n\r\n   ~~~jbogenbau\r\n%rule text %group: | "x"\r\n   ~~~';
  draft.valid = { document: markdown, pending: "groups", expect: { outcome: "dom" } };
  assert.deepEqual(problems(draft), []);
  requirePending(markdown);
});

test("pending accepts a clause after a complete statement term", () => {
  requirePending(fixtureMarkdown({ source: [
    "%rule text → {Result}", '%warning "example"', '%group: | "x"',
  ] }));
});

test("pending rejects proof with the wrong token evidence at the same position", () => {
  const markdown = fixtureMarkdown({ source: ['%rule text %group: | "x"'] });
  assert.throws(() => compiler.compileDocument(markdown, document), error => {
    assert.ok(pendingGroupSyntax(error, markdown, document, compiler));
    for (const description of [
      error.description.replace("token 2", "token 1"),
      error.description.replace('", \"=\"', '"'),
    ]) {
      assert.notEqual(description, error.description);
      assert.equal(pendingGroupSyntax({ kind: error.kind, where: error.where, description },
        markdown, document, compiler), false);
    }
    return true;
  });
});

for (const [description, outside] of [
  ["prose", "%group:\n\n"],
  ["a non-grammar fence", "```text\n%group:\n```\n"],
  ["a comment or string", ""],
]) {
  test(`pending rejects a header in ${description}`, () => {
    const draft = pair("groups-outside-header");
    const source = outside ? '%rule text "x"' : '-- %group:\n%rule text "%try"';
    const markdown = "# Example\n\n" + outside + fixtureMarkdown({ source: [source] });
    draft.valid = { document: markdown, pending: "groups", expect: { outcome: "dom" } };
    assert.match(problems(draft).join("\n"), /needs a group or try header/);
    assert.throws(() => requirePending(markdown), { code: "ERR_ASSERTION" });
  });
}

test("the raw query controls capture a named rule", () => {
  for (const item of pair("groups-shared-label").controls.slice(10, 12)) {
    const grouped = fixtureMarkdown(item);
    requirePending(grouped);
    assert.throws(() => requirePending(grouped.replace("$x:pair", '$x:("x" "y")')),
      { code: "ERR_ASSERTION" });
    const start = item.source.indexOf("%rule choice");
    const counterpart = [...item.source.slice(0, start), '%rule choice "x" → {Plain}', item.source.at(-1)];
    const markdown = fixtureMarkdown({ source: counterpart });
    const dom = compiler.compileDocument(markdown, document);
    assert.ok(dom.rules.some(rule => rule.name === "pair"));
    assert.throws(() => compiler.compileDocument(markdown.replace("$x:pair", '$x:("x" "y")'), document),
      /a capture wraps one symbol/);
  }
});

for (const [key, value, diagnostic] of [
  ["trees", [{ stage: 0, nodes: [{ rule: "missing", span: [0, 1] }] }], /tree expectations need a chosen or ambiguous reading/],
  ["audit", [{ rule: "missing", unit: 0, status: "listed", reason: "open-end" }], /audit expectations need a loaded pipeline/],
]) {
  for (const location of ["main", "supplied"]) {
    test(`${location} load failure rejects ${key}`, () => {
      const draft = pair("expression-depth");
      const target = location === "main" ? draft.malformed.expect : draft.malformed.domPaths.supplied;
      target[key] = value;
      const errors = problems(draft);
      assert.equal(errors.length, 1);
      assert.match(errors[0], diagnostic);
    });
  }
}

test("first-tier bars and later tier consultations use distinct audit evidence", () => {
  const draft = pair("groups-mixed-headers");
  const [first, later] = draft.valid.expect.audit;
  assert.deepEqual(problems(draft), []);
  assert.deepEqual(first.producers, [{ unit: 0, bar: 0 }, { unit: 0, bar: 1 }]);
  assert.deepEqual(later.consults, [0]);
  later.producer = { unit: 0, bar: 0 };
  delete later.consults;
  assert.match(problems(draft).join("\n"), /a try tier uses producers or consulted tiers/);
});
