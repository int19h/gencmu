import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { loadPipelineSources } from "../../lib/js/src/node.js";
import { fixtureProblems } from "../check-fixtures.js";
import { createTransitionCompiler } from "../transition-compiler.js";
import { checkPendingGroup, fixtureMarkdown, groupDocuments } from "../tree-emission-pending.js";
import { checkCompilerCase } from "./case-checks.js";

const compiler = createTransitionCompiler();
const pairs = JSON.parse(fs.readFileSync(new URL("../../tests/tree-emission/pairs.json", import.meta.url)));
const pair = id => structuredClone(pairs.find(item => item.id === id));
const problems = entry => fixtureProblems("tree-emission/pairs.json", JSON.stringify([entry]));
const document = "groups-review.md";
const markdown = (...source) => fixtureMarkdown({ source });
const read = source => compiler.compileDocument(source, document);
const requirePending = (source, options) => checkPendingGroup(source, document, { compiler, ...options });
const assertionError = { code: "ERR_ASSERTION" };

function diagnostic(source) {
  try { read(source); }
  catch (error) {
    assert.equal(error.kind, "grammar");
    return { description: error.description, where: error.where };
  }
  assert.fail("the source must fail to load");
}

for (const [description, source] of [
  ["a successful plain rule", ['%rule text "x"']],
  ["an unrelated keyword", ["%unknown", "%rule text", '%group: | "x"']],
  ["a missing bar operand", ["%rule text |", "%group:", '| "y"']],
  ["an unclosed parenthesis", ['%rule text ("x"', "%group:", '| "y"']],
  ["a header with no rule", ["%group:", '| "x"']],
  ["a header after a directive", ['%rule text "x"', "%stage main", '%group: | "y"']],
  ["a header after an unknown directive", ["%rule text", '%warning "ok"', "%unknown", '%group: | "y"']],
  ["a malformed declaration after the group", ['%rule text %group: | "y"', "%rule broken"]],
]) {
  test(`pending rejects ${description}`, () => {
    assert.throws(() => requirePending(markdown(...source)), assertionError);
  });
}

for (const [description, next, body] of [
  ["a later rule", ["%rule text"], '%group: | "y"'],
  ["a later stage", ["%stage second", "%rule text"], '%try | "y"'],
]) {
  test(`pending rejects a missing body before a header in ${description}`, () => {
    const prefix = ["%stage main", "%ambiguity-resolution greedy", "%rule broken", "%conditions $.ends-input"];
    const grouped = markdown(...prefix, ...next, body);
    const plain = markdown(...prefix, ...next.slice(0, -1), '%rule text "y"');
    const error = diagnostic(grouped);
    assert.deepEqual(error, diagnostic(plain));
    assert.deepEqual(error, diagnostic(groupDocuments(grouped, document, compiler).plain));
    assert.deepEqual(error.where, { document, line: 5, column: 1, stage: "syntax" });
    assert.throws(() => requirePending(grouped), assertionError);
  });
}

for (const [head, cause] of [
  ["%rule text(@x,@x)", "duplicate parameter @x"],
  ["%rule text(@P,@P)", "duplicate parameter @P"],
  ['%rule text "z" $x:("x" "y")', "a capture wraps one symbol"],
]) {
  test(`the plain twin exposes ${cause}`, () => {
    const grouped = markdown(head, '%group: | "y"');
    const plain = groupDocuments(grouped, document, compiler).plain;
    assert.equal(diagnostic(plain).description, cause);
    assert.throws(() => requirePending(grouped), /plain twin must load/);
  });
}

test("pending requires the exact expected plain twin failure", () => {
  const grouped = markdown('%rule text(@x,@x) %group: | "y"');
  const { description: cause, where: { line, column } } = diagnostic(groupDocuments(grouped, document).plain);
  const plainError = { cause, at: { line, column } };
  requirePending(grouped, { plainError });
  assert.throws(() => requirePending(grouped, { plainError: { ...plainError, cause: "duplicate parameter @P" } }),
    assertionError);
  assert.throws(() => requirePending(grouped, { plainError: { ...plainError, at: { line: line + 1, column } } }),
    assertionError);
  assert.throws(() => requirePending(grouped, { plainError: { ...plainError, stage: "syntax" } }),
    assertionError);
  assert.throws(() => requirePending(markdown('%rule text %group: | "y"'), { plainError }), assertionError);
});

test("pending rejects an unexpected reader success", () => {
  const source = markdown('%rule text %group: | "y"');
  const { plain } = groupDocuments(source, document, compiler);
  assert.throws(() => requirePending(source, { read: () => read(plain) }), /first-header diagnostic/);
});

test("a plain twin failure requires a marked load error and full evidence", () => {
  const draft = pair("groups-shared-label");
  const control = draft.controls[12];
  assert.ok(control.plainError, "the ordinary load failure must be recorded");
  assert.deepEqual(problems(draft), []);
  for (const key of ["cause", "at", "stage"]) {
    const missing = structuredClone(draft);
    delete missing.controls[12].plainError[key];
    assert.match(problems(missing).join("\n"), new RegExp(`plainError: missing ${key}`));
  }
  control.expect = { outcome: "accept" };
  assert.match(problems(draft).join("\n"), /plain twin load error needs a pending groups load error case/);
});

test("pending accepts an inline header in an indented tilde fence", () => {
  const draft = pair("groups-outside-header");
  const document = '# Example\r\n\r\n   ~~~jbogenbau\r\n%rule text %group: | "x"\r\n   ~~~';
  draft.valid = { document, pending: "groups", expect: { outcome: "dom" } };
  assert.deepEqual(problems(draft), []);
  requirePending(document);
});

test("pending accepts a clause after a complete statement term", () => {
  requirePending(markdown("%rule text → {Result}", '%warning "example"', '%group: | "x"'));
});

for (const [shape, head, mutations] of [
  ["a rule head", "%rule text", [
    description => description.replace("token 2", "token 1"),
    description => description.replace('", "="', '"'),
  ]],
  ["a complete body", '%rule text | "z"', [
    description => description.replace(/expected .*/u, "expected KW-RULE"),
    description => description.replace(/expected .*/u, "expected Imaginary, KW-RULE"),
  ]],
]) {
  test(`pending rejects forged reader evidence after ${shape}`, () => {
    const source = markdown(head, '%group: | "y"');
    const { grouped } = groupDocuments(source, document, compiler);
    requirePending(source);
    for (const mutate of mutations) {
      const readWithMutation = (input, name) => {
        if (input !== grouped) return compiler.compileDocument(input, name);
        const { description, where } = diagnostic(input);
        const changed = mutate(description);
        assert.notEqual(changed, description);
        throw { kind: "grammar", where, description: changed };
      };
      assert.throws(() => requirePending(source, { read: readWithMutation }), /first-header diagnostic/);
    }
  });
}

for (const [description, outside] of [
  ["prose", "%group:\n\n"],
  ["a non-grammar fence", "```text\n%group:\n```\n"],
  ["a comment or string", ""],
]) {
  test(`pending rejects a header in ${description}`, () => {
    const draft = pair("groups-outside-header");
    const source = outside ? '%rule text "x"' : '-- %group:\n%rule text "%try"';
    const document = "# Example\n\n" + outside + markdown(source);
    draft.valid = { document, pending: "groups", expect: { outcome: "dom" } };
    assert.match(problems(draft).join("\n"), /needs a group or try header/);
    assert.throws(() => requirePending(document), assertionError);
  });
}

function checkRawControls(draft) {
  const controls = draft.controls.slice(10, 12);
  assert.equal(controls.length, 2);
  assert.deepEqual(controls.map(({ input, expect }) => [input, expect.outcome]),
    [["zxy", "accept"], ["zxy", "rejected"]]);
  for (const item of controls) {
    const source = fixtureMarkdown(item);
    requirePending(source);
    const plain = groupDocuments(source, document, compiler).plain;
    // Format 49 uses a tag where format 50 uses the output term.
    const adapted = plain.replace("→ {Plain}", ":: Plain");
    assert.notEqual(adapted, plain);
    const pipeline = loadPipelineSources({ [document]: adapted }, document);
    const result = pipeline.parse(item.input);
    assert.equal(result.ok ? "accept" : result.error.kind, item.expect.outcome);
  }
}

test("the raw query controls give opposite outcomes with their own clauses", () => {
  checkRawControls(pair("groups-shared-label"));
});

test("both raw query controls are required", () => {
  const draft = pair("groups-shared-label");
  draft.controls.splice(10, 2);
  assert.throws(() => checkRawControls(draft), assertionError);
});

test("substituting the raw queries removes the rejection", () => {
  const draft = pair("groups-shared-label");
  for (const item of draft.controls.slice(10, 12)) {
    item.source = item.source.map(line => line.replace("$x.parse(choice<Plain> …)", "$.ends-input"));
  }
  assert.throws(() => checkRawControls(draft), { actual: "accept", expected: "rejected" });
});

test("the raw query controls reject a compound capture", () => {
  const draft = pair("groups-shared-label");
  for (const item of draft.controls.slice(10, 12)) {
    const source = fixtureMarkdown(item).replace("$x:pair", '$x:("x" "y")');
    assert.throws(() => requirePending(source), /compound|capture wraps one symbol/);
  }
});

for (const [key, value, message] of [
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
      assert.match(errors[0], message);
    });
  }
}

function checkTierAudit(draft) {
  assert.deepEqual(problems(draft), []);
  const { tiers } = groupDocuments(fixtureMarkdown(draft.valid), document, compiler);
  const { audit } = draft.valid.expect;
  assert.equal(audit.length, 2);
  assert.equal(tiers.length, audit.length);
  for (const [i, { rule, unit, bars }] of tiers.entries()) {
    const entry = audit[i];
    assert.deepEqual([entry.rule, entry.unit, entry.status, entry.reason], [rule, unit, "listed", "try-tier"]);
    if (unit === 0) {
      assert.deepEqual(entry.producers, Array.from({ length: bars }, (_, bar) => ({ unit, bar })));
    } else {
      assert.deepEqual(entry.consults, tiers.slice(0, i).filter(tier => tier.rule === rule).map(tier => tier.unit));
    }
  }
}

test("first-tier producers correspond to the actual bars", () => {
  const draft = pair("groups-mixed-headers");
  checkTierAudit(draft);
  const bar = draft.valid.source.indexOf('  | "a"');
  assert.ok(bar >= 0);
  draft.valid.source.splice(bar, 1);
  assert.throws(() => checkTierAudit(draft), assertionError);
});

for (const [field, value] of [["producer", { unit: 0, bar: 0 }], ["requirement", "P"], ["emptied", 99], ["key", "bogus"]]) {
  test(`an ordinary later tier rejects ${field} evidence`, () => {
    const draft = pair("groups-mixed-headers");
    draft.valid.expect.audit[1][field] = value;
    assert.match(problems(draft).join("\n"), new RegExp(`audit reason try-tier does not use ${field}`));
  });
}

test("a certified witness rejects pending-requirement evidence", () => {
  const draft = pair("groups-label-cycle");
  Object.assign(draft.controls[0].expect.audit[0], { producer: { unit: 99, bar: 0 }, requirement: "P" });
  const errors = problems(draft).join("\n");
  assert.match(errors, /audit reason usable-witness does not use producer/);
  assert.match(errors, /audit reason usable-witness does not use requirement/);
});

for (const phase of ["lowering", "recognition", "publication"]) {
  test(`a ${phase} error can retain the loaded pipeline audit`, () => {
    const draft = pair("groups-label-order");
    const expect = draft.controls[0].expect;
    expect.phase = phase;
    const audit = [{ rule: "text", unit: 1, status: "listed", reason: "uncertified-form", clause: 0 }];
    expect.audit = audit;
    assert.deepEqual(problems(draft), []);
    draft.controls[0].expect = { outcome: "rejected", audit };
    assert.deepEqual(problems(draft), []);
  });
}

test("a source error matches the diagnostic operand from the fixture", () => {
  const { malformed } = pair("bare-and-zero");
  const id = "bare-and-zero/malformed";
  checkCompilerCase(compiler, malformed, id);
  malformed.source = malformed.source.map(line => line.replace("{A, n: 0, n}", "{A, A: 0, A}"));
  assert.equal(diagnostic(fixtureMarkdown(malformed)).description, "duplicate direct write for A");
  assert.throws(() => checkCompilerCase(compiler, malformed, id), assertionError);
  malformed.expect.cause = "Duplicate unconditional direct key A.";
  checkCompilerCase(compiler, malformed, id);
});

test("a source error matches the saved position with the fence offset", () => {
  const { malformed } = pair("origin-filter-on-rule");
  const id = "origin-filter-on-rule/malformed";
  checkCompilerCase(compiler, malformed, id);
  const moved = structuredClone(malformed);
  moved.source.unshift("");
  assert.throws(() => checkCompilerCase(compiler, moved, id), assertionError);
  malformed.expect.at = { line: 99, column: 1 };
  assert.throws(() => checkCompilerCase(compiler, malformed, id), assertionError);
});

test("DOM assertions select JSON members and support every documented comparison", () => {
  const { valid } = pair("template-argument-position");
  const id = "template-argument-position/valid";
  const dom = read(fixtureMarkdown(valid));
  for (const [path, equals] of [["/format/toString/length", 1], ["/rules/length", dom.rules.length]]) {
    valid.expect.assertions = [{ path, equals }];
    assert.throws(() => checkCompilerCase(compiler, valid, id), assertionError);
  }
  valid.expect.assertions = [
    { path: "/format", equals: 50 },
    { path: "/rules", contains: { name: "atom" } },
    { path: "/rules", excludes: { name: "missing-rule" } },
    { path: "/rules/0", matches: { name: dom.rules[0].name } },
    { path: "/rules/length", absent: true },
  ];
  checkCompilerCase(compiler, valid, id);
});

test("an empty Markdown document still runs its DOM assertions", () => {
  for (const document of ["", " "]) {
    const expect = { outcome: "dom", assertions: [{ path: "/format", equals: 999 }] };
    assert.throws(() => checkCompilerCase(compiler, { document, expect }, "empty-document/valid"), assertionError);
    expect.assertions[0].equals = 50;
    checkCompilerCase(compiler, { document, expect }, "empty-document/valid");
  }
});
