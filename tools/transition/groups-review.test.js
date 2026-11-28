import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { fixtureProblems } from "../check-fixtures.js";
import { createTransitionCompiler } from "../transition-compiler.js";
import { checkPendingGroup, fixtureMarkdown } from "../tree-emission-pending.js";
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
const ruleClauses = new Set(["%conditions", "%emit", "%erased", "%error", "%warning", "%suppress-warnings"]);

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
  ["a header after an unknown directive", ["%rule text", '%warning "ok"', "%unknown", '%group: | "y"']],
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
    assert.deepEqual(error.where, { document, line: 5, column: 1, stage: "syntax" });
    assert.throws(() => requirePending(grouped), assertionError);
  });
}

for (const [description, source] of [
  ["a one-line group", markdown('%rule text %group: | "y"')],
  ["a preheader clause", markdown("%rule text → {Result}", '%warning "example"', '%group: | "y"')],
]) {
  test(`pending reads the original and rejects unexpected success with ${description}`, () => {
    const inputs = [];
    const compileDocument = (...args) => { inputs.push(args); };
    const actual = { ...compiler, compileDocument };
    assert.throws(() => requirePending(source, { compiler: actual, read: actual.compileDocument }),
      /the original document must fail/);
    assert.deepEqual(inputs, [[source, document]]);
  });
}

test("pending reads the original tilde fence and its multiline string", () => {
  const source = [
    "# Example", "", "~~~jbogenbau", '%rule text %group: | "x"',
    '%const $EXAMPLE "a', '```', 'b"', "~~~",
  ].join("\r\n");
  const inputs = [];
  const readOriginal = (input, path) => {
    inputs.push([input, path]);
    return compiler.compileDocument(input, path);
  };
  requirePending(source, { read: readOriginal });
  assert.deepEqual(inputs, [[source, document]]);
});

test("pending accepts an inline header in an indented tilde fence", () => {
  const draft = pair("groups-outside-header");
  const document = '# Example\r\n\r\n   ~~~jbogenbau\r\n%rule text %group: | "x"\r\n   ~~~';
  draft.valid = { document, pending: "groups", expect: { outcome: "dom" } };
  assert.deepEqual(problems(draft), []);
  requirePending(document);
});

test("pending rejects the original clause failure before a group header", () => {
  const source = markdown("%rule text → {Result}", '%warning "example"', '%group: | "x"');
  const inputs = [];
  const readOriginal = (input, path) => {
    inputs.push([input, path]);
    return compiler.compileDocument(input, path);
  };
  assert.throws(() => requirePending(source, { read: readOriginal }), /the original document must fail/);
  assert.deepEqual(inputs, [[source, document]]);
});

function fixtureCases({ valid, malformed, controls = [] }) {
  return [valid, malformed, ...controls];
}

test("each preheader case stops at a clause before its original header", () => {
  const entries = pairs.flatMap(fixtureCases).filter(entry => entry.pending === "groups-preheader");
  assert.ok(entries.length > 0);
  for (const entry of entries) {
    const source = fixtureMarkdown(entry);
    const error = diagnostic(source);
    assert.equal(error.where.stage, "syntax");
    const { tokens, positions } = compiler.lexDocument(source, document);
    const site = tokens.findIndex(token => {
      const [line, column] = positions[token.source[0]];
      return line === error.where.line && column === error.where.column;
    });
    const header = tokens.findIndex(token => token.tags.has("Keyword") && ["%group", "%try"].includes(token.text));
    assert.ok(site >= 0 && site < header && ruleClauses.has(tokens[site].text), error.description);
  }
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
    requirePending(source);
    for (const mutate of mutations) {
      const compileDocument = (input, name) => {
        assert.deepEqual([input, name], [source, document]);
        const { description, where } = diagnostic(input);
        const changed = mutate(description);
        assert.notEqual(changed, description);
        throw { kind: "grammar", where, description: changed };
      };
      const actual = { ...compiler, compileDocument };
      for (const options of [{ compiler: actual, read: actual.compileDocument },
        { compiler: actual }, { read: actual.compileDocument }]) {
        assert.throws(() => requirePending(source, options), /the original document must fail/);
      }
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

function tryBars(source) {
  const { tokens } = compiler.lexDocument(source, document);
  assert.ok(tokens, "the reader must supply tokens for the tier audit");
  const rules = new Map();
  const ruleHeads = new Set(["%rule", "%extend-rule", "%redefine-rule"]);
  const opening = new Set(["(", "[", "{", "⁅", "<"]);
  const closing = new Set([")", "]", "}", "⁆", ">"]);
  let rule, tiers, depth;

  for (const [index, token] of tokens.entries()) {
    const { text, tags } = token;
    const keyword = text.startsWith("%") && (tags.has("Keyword") || [...tags].some(tag => tag.startsWith("KW-")));
    if (keyword) {
      if (ruleHeads.has(text)) {
        rule = tokens[index + 1]?.value;
        tiers = undefined;
      } else if (text === "%try" && rule !== undefined) {
        if (!tiers) {
          assert.ok(!rules.has(rule), `the audit rule ${rule} must identify one tier list`);
          tiers = [];
          rules.set(rule, tiers);
        }
        tiers.push(0);
        depth = 0;
      } else if (ruleClauses.has(text)) {
        depth = undefined;
      } else {
        rule = tiers = undefined;
      }
    } else if (tiers && depth !== undefined) {
      if (opening.has(text)) depth++;
      else if (closing.has(text)) depth--;
      else if (depth === 0 && text === "|") tiers[tiers.length - 1]++;
    }
  }
  return rules;
}

function checkTierAudit(entry) {
  const ordinary = entry.expect.audit?.filter(record => record.reason === "try-tier") ?? [];
  if (ordinary.length === 0) return;
  const rules = tryBars(fixtureMarkdown(entry));
  for (const { rule, unit, producers, consults } of ordinary) {
    const bars = rules.get(rule)?.[unit];
    assert.ok(bars > 0, `the audit must name a try tier of ${rule} with bars`);
    if (unit === 0) {
      assert.deepEqual(producers, Array.from({ length: bars }, (_, bar) => ({ unit, bar })));
    } else {
      assert.deepEqual(consults, Array.from({ length: unit }, (_, index) => index));
    }
  }
}

test("saved ordinary tier entries match the grammar of each fixture", () => {
  const entries = pairs.flatMap(fixtureCases).filter(entry =>
    entry.expect.audit?.some(record => record.reason === "try-tier"));
  assert.ok(entries.length > 0);
  for (const entry of entries) checkTierAudit(entry);
});

test("removing a first-tier bar breaks the producer comparison", () => {
  const { valid } = pair("groups-mixed-headers");
  checkTierAudit(valid);
  const bar = valid.source.indexOf('  | "a"');
  assert.ok(bar >= 0);
  valid.source.splice(bar, 1);
  assert.throws(() => checkTierAudit(valid), assertionError);
});

for (const control of [2, 4]) {
  test(`the saved producer must exist in groups-mixed-headers/control/${control}`, () => {
    const draft = pair("groups-mixed-headers");
    const entry = draft.controls[control];
    entry.expect.audit.reverse();
    checkTierAudit(entry);
    const first = entry.expect.audit.find(record => record.reason === "try-tier" && record.unit === 0);
    first.producers[0].bar = 99;
    assert.deepEqual(problems(draft), []);
    assert.throws(() => checkTierAudit(entry), assertionError);
  });
}

test("ordinary tier entries resolve by rule and tier across nested bars", () => {
  const { valid } = pair("groups-mixed-headers");
  valid.source.push("%rule other", '%warning "example"', '%try | ("x" | "z")', '%try | "w"');
  valid.expect.audit.unshift(
    { rule: "other", unit: 1, status: "listed", reason: "try-tier", consults: [0] },
  );
  valid.expect.audit.push(
    { rule: "other", unit: 0, status: "listed", reason: "try-tier", producers: [{ unit: 0, bar: 0 }] },
  );
  checkTierAudit(valid);
  valid.expect.audit.at(-1).rule = "piece";
  assert.throws(() => checkTierAudit(valid), assertionError);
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

for (const [name, role, from, to] of [
  ["false-guard-after-splat", "malformed", "0? n: 1", "#A? n: 1"],
  ["truth-conversions", "control/2", "#A? Seen", "0? Seen"],
]) {
  test(`a truth error distinguishes operand kinds in ${name}/${role}`, () => {
    const draft = pair(name);
    const entry = role === "malformed" ? draft.malformed : draft.controls[2];
    const id = `${name}/${role}`;
    checkCompilerCase(compiler, entry, id);
    const before = diagnostic(fixtureMarkdown(entry));
    entry.source = entry.source.map(line => line.replace(from, to));
    assert.ok(entry.source.some(line => line.includes(to)));
    assert.deepEqual(diagnostic(fixtureMarkdown(entry)), before);
    assert.throws(() => checkCompilerCase(compiler, entry, id), /operand at the error site/);
  });
}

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
