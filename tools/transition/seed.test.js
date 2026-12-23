import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../check-seed50.js", import.meta.url));
const seed = JSON.parse(fs.readFileSync(new URL("../../data/preparsed50/gencmu.json", import.meta.url)));
const document = (bootstrap, name) => bootstrap.documents[`grammars50/gencmu/jbogenbau/${name}.md`].dom;

function audit(t, change) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "seed-audit-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, "seed.json");
  const mutation = structuredClone(seed);
  change(mutation);
  fs.writeFileSync(file, JSON.stringify(mutation));
  const result = spawnSync(process.execPath, [script, file], { encoding: "utf8", timeout: 20000 });
  assert.ifError(result.error);
  return result;
}

const method = (method, receiver, at) => ({ method, receiver, args: [], at });
function replaceCondition(bootstrap, make) {
  const rules = document(bootstrap, "syntax").rules;
  const rule = rules.find(rule => rule.alternatives[0]?.expr.capture === "atom") ??
    rules.find(rule => rule.conditions.some(node => JSON.stringify(node).includes('"capture":"atom"')));
  assert.ok(rule);
  rule.conditions = [make(rule.at)];
}

// The document check of the audit follows the load rules of the engine
// (docs/engine.md, "Load and specialization"). A wrong receiver or a property read of a span
// is a fault that a parse reaches, so the check accepts the document. The
// sync check rebuilds the seed from its sources, so a changed seed differs.
for (const [name, edit] of [
  ["a list method on one bound node", seed => replaceCondition(seed, at => method("join", { capture: "atom" }, at))],
  ["a list method on a span", seed => replaceCondition(seed, at => method("present", method("span", { capture: "" }, at), at))],
  ["a list method on a constant string", seed => {
    const constant = document(seed, "lexical").constants.find(record => record.name === "KEYWORDS");
    constant.value = method("join", { string: "a" }, constant.at);
  }],
  ["a property read of the span of a directive", seed => {
    const directives = document(seed, "pipeline").directives;
    directives.push({ name: "features", args: ["f"], conditions: [{ property: "value", receiver: { capture: "" }, at: [1, 2] }], at: [1, 1] });
  }],
]) {
  test(`the seed audit leaves to a parse ${name}`, t => {
    const { stdout } = audit(t, edit);
    const rows = stdout.trim().split("\n").map(line => JSON.parse(line)).filter(row => row.validation);
    assert.ok(rows.length > 0);
    assert.ok(rows.every(row => row.ok), JSON.stringify(rows.find(row => !row.ok)));
  });
}

for (const [name, edit, message] of [
  ["a constant cannot store the origin key", seed => {
    const constant = document(seed, "lexical").constants[0];
    constant.value = { bag: [{ kind: "bare", key: "_Elided", gates: [], at: constant.at }] };
  }, /unknown or forbidden engine key _Elided/],
]) {
  test(`the seed audit rejects ${name}`, t => {
    const { status, stdout } = audit(t, edit);
    assert.equal(status, 1);
    const failure = stdout.trim().split("\n").map(line => JSON.parse(line)).find(row => row.validation && !row.ok);
    assert.match(failure?.message ?? "", message);
  });
}

for (const [name, edit, error] of [
  ["obsolete format", seed => { seed.format = 49; }, /invalid bootstrap format or Unicode fingerprints/],
  ["wrong property table", seed => { seed.properties = seed.unicode; }, /invalid bootstrap format or Unicode fingerprints/],
  ["missing names table", seed => { seed.bundledNames = {}; }, /invalid bundled names/],
  ["wrong names checksum", seed => { seed.bundledNames["data/unicode/unicode-names.txt"] = seed.unicode; }, /invalid bundled names fingerprint/],
  ["missing included document", seed => { delete seed.documents["grammars50/gencmu/jbogenbau/syntax.md"]; },
    /missing required bootstrap document/],
]) {
  test(`the seed audit rejects ${name}`, t => {
    const { status, stderr } = audit(t, edit);
    assert.equal(status, 1);
    assert.match(stderr, error);
  });
}

test("the seed audit accepts forwarding a list capture", t => {
  const { status, stdout } = audit(t, bootstrap => {
    const rules = document(bootstrap, "syntax").rules;
    rules.push({
      name: "forward-test", op: "define", at: [10000, 1], conditions: [],
      alternatives: [{ gates: [], expr: { repeat: { capture: "list", expr: { ref: "A" } } } }],
      emit: { items: [{ capture: "list", gates: [], at: [10001, 7] }] },
    });
  });
  assert.equal(status, 0);
  assert.match(stdout, /"capture":"list","consumer":"0","ok":true/);
});

test("the seed audit keeps a list truth test separate from a data operand", t => {
  const withCapture = bootstrap => {
    const rules = document(bootstrap, "syntax").rules;
    const rule = {
      name: "truth-test", op: "define", at: [10000, 1], conditions: [{ capture: "list" }],
      alternatives: [{ gates: [], expr: { repeat: { capture: "list", expr: { ref: "A" } } } }],
    };
    rules.push(rule);
    return rule;
  };
  const control = audit(t, withCapture);
  assert.equal(control.status, 0);
  const invalid = audit(t, bootstrap => {
    withCapture(bootstrap).conditions = [{
      list: [{ kind: "item", value: { capture: "list" }, gates: [], at: [10000, 20] }],
    }];
  });
  assert.equal(invalid.status, 1);
  assert.match(invalid.stdout, /"capture":"list","consumer":"value","ok":false/);
});

test("the seed audit rejects a self include at the directive", t => {
  const { status, stderr } = audit(t, bootstrap => {
    document(bootstrap, "pipeline").directives.push({ name: "include", args: ["pipeline.md"], at: [9999, 1] });
  });
  assert.equal(status, 1);
  assert.match(stderr, /pipeline\.md:9999:1: .*pipeline\.md includes itself/);
});

test("the seed audit rejects an include back edge at its source", t => {
  const { status, stderr } = audit(t, bootstrap => {
    document(bootstrap, "lexical").directives.push({ name: "include", args: ["pipeline.md"], at: [9999, 1] });
  });
  assert.equal(status, 1);
  assert.match(stderr, /lexical\.md:9999:1: .*pipeline\.md includes itself \(.*pipeline\.md → .*lexical\.md → .*pipeline\.md\)/);
});

test("the seed audit accepts two visits to a completed include", t => {
  const { status } = audit(t, bootstrap => {
    document(bootstrap, "pipeline").directives.push({ name: "include", args: ["lexical.md"], at: [9999, 1] });
  });
  assert.equal(status, 0);
});

test("the seed audit emits the same records after reordering members", t => {
  const reverseMembers = value => {
    if (Array.isArray(value)) return value.map(reverseMembers);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).reverse().map(([key, child]) => [key, reverseMembers(child)]));
  };
  const original = audit(t, () => {});
  const reordered = audit(t, bootstrap => {
    bootstrap.documents = reverseMembers(bootstrap.documents);
  });
  assert.equal(original.status, 0);
  assert.equal(reordered.status, 0);
  const records = result => result.stdout.slice(result.stdout.indexOf("\n") + 1);
  assert.equal(records(reordered), records(original));
});

test("the seed audit ignores directive extensions named after operands", t => {
  const original = audit(t, () => {});
  const extended = audit(t, bootstrap => {
    const stage = document(bootstrap, "pipeline").directives.find(directive => directive.name === "stage");
    Object.assign(stage, {
      annotation: { method: "unknown" },
      call: "metadata",
      method: "metadata",
      property: "metadata",
      value: { const: "not-a-constant", at: [1, 9] },
      steps: [{ step: "leftmost-longest" }],
      conditions: [{ property: "bad field", at: [1, 9] }],
    });
  });
  assert.equal(original.status, 0, original.stderr);
  assert.equal(extended.status, 0, extended.stderr);
  const records = result => result.stdout.slice(result.stdout.indexOf("\n") + 1);
  assert.equal(records(extended), records(original));
});

for (const [category, accepts] of [["directives", true], ["rules", false], ["constants", false]]) {
  test(`the seed audit handles the foreign method member on ${category}[0]`, t => {
    const expected = document(seed, "lexical")[category][0].at;
    const { status, stdout } = audit(t, bootstrap => {
      document(bootstrap, "lexical")[category][0].method = "metadata";
    });
    assert.equal(status, accepts ? 0 : 1);
    const rows = stdout.trim().split("\n").map(line => JSON.parse(line));
    const outcome = rows.find(row => row.validation && row.document.endsWith("/lexical.md"));
    assert.equal(outcome.ok, accepts);
    if (!accepts) {
      assert.match(outcome.message, /unknown member "method"/);
      assert.deepEqual([outcome.at.line, outcome.at.column], expected);
    }
    assert.ok(!rows.some(row => row.method === "metadata"));
  });
}
