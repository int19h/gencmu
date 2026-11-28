import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { Loader } from "../../lib/js/src/node.js";
import { fixtureProblems } from "../check-fixtures.js";
import { createTransitionCompiler, readFile } from "../transition-compiler.js";
import { checkPendingGroup, fixtureMarkdown, isDirective, isRuleHead, isRuleClause } from "../tree-emission-pending.js";
import { checkCompilerCase } from "./case-checks.js";

const compiler = createTransitionCompiler();
const pairs = JSON.parse(fs.readFileSync(new URL("../../tests/tree-emission/pairs.json", import.meta.url)));
const pair = id => structuredClone(pairs.find(item => item.id === id));
const problems = entry => fixtureProblems("tree-emission/pairs.json", JSON.stringify([entry]));
const document = "groups-review.md";
const markdown = source => fixtureMarkdown({ source });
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
  ["a header after an unknown directive", ["%rule text", '%warning "ok"', "%unknown", '%group: | "y"']],
]) {
  test(`pending rejects ${description}`, () => {
    assert.throws(() => requirePending(markdown(source)), assertionError);
  });
}

for (const [description, next, body] of [
  ["a later rule", ["%rule text"], '%group: | "y"'],
  ["a later stage", ["%stage second", "%rule text"], '%try | "y"'],
]) {
  test(`pending rejects a missing body before a header in ${description}`, () => {
    const prefix = ["%stage main", "%ambiguity-resolution greedy", "%rule broken", "%conditions $.ends-input"];
    const grouped = markdown([...prefix, ...next, body]);
    const plain = markdown([...prefix, ...next.slice(0, -1), '%rule text "y"']);
    const error = diagnostic(grouped);
    assert.deepEqual(error, diagnostic(plain));
    assert.deepEqual(error.where, { document, line: 5, column: 1, stage: "syntax" });
    for (const pending of ["groups", "groups-preheader"]) {
      assert.throws(() => requirePending(grouped, { pending }), assertionError);
    }
  });
}

for (const { source, name, pending } of [
  { source: markdown(['%rule text %group: | "y"']), name: document, pending: "groups" },
  { source: fixtureMarkdown(pair("groups-single-shared").valid),
    name: "groups-single-shared/valid.md", pending: "groups-preheader" },
]) {
  test(`${pending} reads the original and rejects unexpected success`, () => {
    const inputs = [];
    const compileDocument = (...args) => { inputs.push(args); };
    const actual = { ...compiler, compileDocument };
    assert.throws(() => checkPendingGroup(source, name, { compiler: actual, read: actual.compileDocument, pending }),
      /the original document must fail/);
    assert.deepEqual(inputs, [[source, name]]);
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

test("only the preheader mark accepts the original clause failure", () => {
  const source = markdown(["%rule text → {Result}", '%warning "example"', '%group: | "x"']);
  const inputs = [];
  const readOriginal = (input, path) => {
    inputs.push([input, path]);
    return compiler.compileDocument(input, path);
  };
  assert.throws(() => requirePending(source, { read: readOriginal }), /the original document must fail/);
  requirePending(source, { read: readOriginal, pending: "groups-preheader" });
  assert.deepEqual(inputs, [[source, document], [source, document]]);
});

test("the preheader stop must belong to the rule that owns the first header", () => {
  for (const source of [
    markdown(["%rule text", '%warning "example"', "%unknown", '%group: | "x"']),
    markdown(["%conditions $.ends-input", '%group: | "x"']),
  ]) {
    assert.throws(() => requirePending(source, { pending: "groups-preheader" }), assertionError);
  }
});

function fixtureCases({ valid, malformed, controls = [] }) {
  return [valid, malformed, ...controls];
}

for (const [shape, pending, source, mutations] of [
  ["a rule head", "groups", markdown(["%rule text", '%group: | "y"']), [
    description => description.replace("token 2", "token 1"),
    description => description.replace('", "="', '"'),
  ]],
  ["a complete body", "groups", markdown(['%rule text | "z"', '%group: | "y"']), [
    description => description.replace(/expected .*/u, "expected KW-RULE"),
    description => description.replace(/expected .*/u, "expected Imaginary, KW-RULE"),
  ]],
  ["a shared condition", "groups-preheader", fixtureMarkdown(pair("groups-single-shared").valid), [
    () => "the syntax stage could not continue at token 999; expected Imaginary",
    description => description.replace(/expected .*/u, "expected Imaginary"),
  ]],
  ["a clause after a statement term", "groups-preheader", fixtureMarkdown(pair("groups-clause-position").valid), [
    description => description.replace(/token \d+/u, "token 999"),
    description => description.replace(/expected .*/u, "expected Imaginary"),
  ]],
]) {
  test(`pending rejects forged reader evidence after ${shape}`, () => {
    requirePending(source, { pending });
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
        assert.throws(() => requirePending(source, { ...options, pending }), /the original document must fail/);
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
    const document = "# Example\n\n" + outside + markdown([source]);
    draft.valid = { document, pending: "groups", expect: { outcome: "dom" } };
    assert.match(problems(draft).join("\n"), /needs a group or try header/);
    assert.throws(() => requirePending(document), assertionError);
  });
}

for (const [key, value, message] of [
  ["trees", [{ stage: 0, nodes: [{ rule: "missing", span: [0, 1] }] }], /tree expectations need a chosen or ambiguous reading/],
  ["audit", [{ rule: "missing", unit: 0, status: "listed", reason: "open-end", clause: 0 }], /audit expectations need a loaded pipeline/],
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

const bodyEntry = "tools/transition/ordinary-body.md";
let bodyReader;

function readTierBars(source) {
  bodyReader ??= new Loader(file => {
    const bundled = name => readFile(new URL(`../../${name}`, import.meta.url));
    if (file !== bodyEntry) return bundled(file);
    return bundled("tools/transition/pipeline.md") + "\n" +
      markdown(['%redefine-rule text "|" ordinary-body']);
  }).pipeline(bodyEntry);
  const result = bodyReader.run(source, { features: new Set() });
  assert.ok(result.ok, result.error?.message);
  const body = result.tree.children.find(child => child.rule === "ordinary-body");
  assert.ok(body, "the ordinary-body reader must return a body");
  return body.children.filter(child => child.rule === "alternative").length;
}

function tryBars(source) {
  const { text, tokens } = compiler.lexDocument(source, document);
  assert.ok(tokens, "the reader must supply tokens for the tier audit");
  const scalars = [...text];
  const directives = tokens.flatMap((token, index) => isDirective(token) ? [index] : []);
  const rules = new Map();
  let rule, tiers;

  for (const [i, index] of directives.entries()) {
    const token = tokens[index];
    if (isRuleHead(token)) {
      rule = tokens[index + 1]?.value;
      tiers = undefined;
    } else if (token.text === "%try" && rule !== undefined) {
      if (!tiers) {
        assert.ok(!rules.has(rule), `the audit rule ${rule} must identify one tier list`);
        tiers = [];
        rules.set(rule, tiers);
      }
      const end = tokens[directives[i + 1]]?.source[0] ?? scalars.length;
      tiers.push(readTierBars(scalars.slice(token.source[1], end).join("")));
    } else if (!isRuleClause(token)) {
      rule = tiers = undefined;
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

function auditRecord(entry, rule, unit, reason) {
  const records = entry.expect.audit.filter(record =>
    record.rule === rule && record.unit === unit && record.reason === reason);
  assert.equal(records.length, 1, `expected one ${reason} record for ${rule} unit ${unit}`);
  return records[0];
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
    const first = auditRecord(entry, "piece", 0, "try-tier");
    first.producers[0].bar = 99;
    assert.deepEqual(problems(draft), []);
    assert.throws(() => checkTierAudit(entry), assertionError);
  });
}

for (const order of ["saved", "reversed"]) {
  test(`a comparison in the first bar leaves both ordinary producers in the ${order} audit`, () => {
    const draft = pair("groups-mixed-headers");
    const { valid } = draft;
    if (order === "reversed") valid.expect.audit.reverse();
    valid.source.splice(2, 0, "%const $OUTPUTS {Marked}");
    const firstBar = valid.source.indexOf('  | "d"');
    assert.ok(firstBar >= 0);
    valid.source[firstBar] += " → {(1 < 2)? Marked}";
    assert.deepEqual(problems(draft), []);
    checkTierAudit(valid);
    const first = auditRecord(valid, "piece", 0, "try-tier");
    first.producers = first.producers.filter(producer => producer.bar !== 1);
    assert.deepEqual(problems(draft), []);
    assert.throws(() => checkTierAudit(valid), assertionError);
  });
}

test("a guarded bar before the pending producer keeps both ordinary bars in control 2", () => {
  const draft = pair("groups-mixed-headers");
  const entry = draft.controls[2];
  entry.source.splice(2, 0, "%const $OUTPUTS {Marked}");
  const preferred = entry.source.indexOf("  | preferred");
  assert.ok(preferred >= 0);
  entry.source.splice(preferred, 0, '  | "v" → {(1 < 2)? Marked}');
  const pending = auditRecord(entry, "piece", 1, "pending-forward-requirement");
  pending.producer.bar = 1;
  assert.deepEqual(problems(draft), []);
  assert.throws(() => checkTierAudit(entry), assertionError);
  const first = auditRecord(entry, "piece", 0, "try-tier");
  first.producers.push({ unit: 0, bar: 1 });
  assert.deepEqual(problems(draft), []);
  checkTierAudit(entry);
});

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
    draft.valid.expect.audit.reverse();
    auditRecord(draft.valid, "piece", 1, "try-tier")[field] = value;
    assert.match(problems(draft).join("\n"), new RegExp(`audit reason try-tier does not use ${field}`));
  });
}

test("a certified witness rejects pending-requirement evidence", () => {
  const draft = pair("groups-label-cycle");
  const entry = draft.controls[0];
  entry.expect.audit.reverse();
  const witness = auditRecord(entry, "choice", 1, "usable-witness");
  Object.assign(witness, { producer: { unit: 99, bar: 0 }, requirement: "P" });
  const errors = problems(draft).join("\n");
  assert.match(errors, /audit reason usable-witness does not use producer/);
  assert.match(errors, /audit reason usable-witness does not use requirement/);
});

test("each audit clause has one classification and a clause index", () => {
  const draft = pair("groups-label-cycle");
  const entry = draft.controls[0];
  const witness = auditRecord(entry, "choice", 1, "usable-witness");
  entry.expect.audit.push({ ...witness, status: "listed", reason: "open-end" });
  assert.match(problems(draft).join("\n"), /an audit clause has one classification reason and status/);
  entry.expect.audit.pop();
  delete witness.clause;
  assert.match(problems(draft).join("\n"), /a clause classification needs its clause index/);
});

test("an audit may give separate evidence under one classification", () => {
  const draft = pair("groups-opaque-values");
  const entry = draft.controls[6];
  const difference = auditRecord(entry, "head", 1, "different-exports");
  entry.expect.audit.push({ ...difference, key: "Other" });
  assert.deepEqual(problems(draft), []);
  entry.expect.audit.push({ ...difference });
  assert.match(problems(draft).join("\n"), /an audit entry appears more than once/);
});

test("a pending audit note requires its clause or tier classification", () => {
  const draft = pair("groups-mixed-headers");
  for (const control of [2, 3]) {
    const entry = draft.controls[control];
    const audit = entry.expect.audit;
    const note = auditRecord(entry, "piece", 1, "pending-forward-requirement");
    assert.deepEqual(problems(draft), []);
    entry.expect.audit = [note];
    assert.match(problems(draft).join("\n"), /a pending requirement needs its clause or tier classification/);
    entry.expect.audit = audit;
  }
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
