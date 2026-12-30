import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fixtureShapes } from "../../../tools/fixture-shapes.js";
import { fixtureContext, fixtureFiles, fixtureKind, fixtureProblems, fixtureShapeProblems, shapeProblems } from "../../../tools/check-fixtures.js";
import { validateOptions, validateNotationCase } from "./shared.js";
import { duplicateMembers, illFormedStrings, numberProblems } from "../../../tools/fixture-json.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const files = fixtureFiles(root);
const read = (relative) => fs.readFileSync(path.join(root, "tests", relative));
const errors = (relative, value) => fixtureProblems(relative, JSON.stringify(value));

// One focused refusal test for each registered fixture kind. Mutate a copy
// of a real fixture, so every description must accept its actual input too.
for (const [kind, description] of Object.entries(fixtureShapes)) test(`${kind} refuses a mutated copy`, () => {
  const relative = files.find((file) => fixtureKind(file) === kind);
  assert.ok(relative, `no representative of ${kind}`);
  const bytes = read(relative);
  assert.deepEqual(fixtureProblems(relative, bytes), []);
  if (description.format === "text") {
    const bad = kind === "core.txt" ? `${bytes.toString()}\nnot an id\n`
      : kind === "quoted-allow.txt" ? `${bytes.toString()}\nnot an entry\n`
      : kind === "unicode/NormalizationTest.txt" ? `${bytes.toString()}\n0041;0041;\n` : Buffer.from([0xff]);
    assert.ok(fixtureProblems(relative, bad).length, "invalid text passed");
    return;
  }
  const text = bytes.toString(), jsonl = description.format === "jsonl";
  const lines = text.split("\n"), index = lines.findIndex((line) => line.trim());
  const value = JSON.parse(jsonl ? lines[index] : text);
  const target = Array.isArray(value) ? value[0] : value;
  if (target && typeof target === "object" && !Array.isArray(target)) target.misspelledControl = true;
  else value[0] = null;
  if (jsonl) lines[index] = JSON.stringify(value);
  const bad = jsonl ? lines.join("\n") : JSON.stringify(value);
  assert.match(fixtureProblems(relative, bad).join("\n"), /unknown member|expected string/);
});

test("each registered fixture and directory passes without executing cases", () => {
  assert.deepEqual(fixtureShapeProblems(root), []);
});

test("accepted differences require distinct case and field pairs in closed groups", () => {
  const name = "corpus-differences.json";
  const change = { id: "known", field: "at", new: 0 };
  const group = { reason: "Test cause", changes: [change] };
  assert.deepEqual(errors(name, []), []);
  assert.deepEqual(errors(name, [group]), []);
  for (const bad of [
    { ...group, changes: [] }, { ...group, reason: " " }, { ...group, note: "extra" },
    ...[
      { id: "" }, { field: "values" }, { new: "0" }, { old: 5 },
      { field: "words", new: [1] }, { field: "brackets", new: [] },
    ].map(fields => ({ ...group, changes: [{ ...change, ...fields }] })),
  ]) assert.ok(errors(name, [bad]).length, JSON.stringify(bad));
  assert.match(errors(name, [group, { ...group, reason: "Another cause" }]).join("\n"), /duplicate difference for known at/);
  assert.match(errors(name, [{ ...group, reason: "\ud800" }]).join("\n"), /not a Unicode scalar string/);
  const context = { corpus: () => new Map() };
  assert.match(fixtureProblems(name, JSON.stringify([group]), context).join("\n"), /unknown corpus case known/);
});

const eberbanMeanings = "meanings/eberban.jsonl";
const eberbanRows = read(eberbanMeanings).toString().trimEnd().split("\n").map((line) => JSON.parse(line));
const eberbanRow = (text) => structuredClone(eberbanRows.find((row) => row.text === text));

test("Eberban meanings check the entries, offsets and names", () => {
  const rows = eberbanRows;
  const withScope = rows.find((row) => row.scopes && row.predicates.some((p) => p.in));
  const withField = (key) => rows.find((row) => row.predicates.some((p) => Object.hasOwn(p, key)));
  const withHost = rows.find((row) => Object.values(row.scopes ?? {}).some((s) => Object.hasOwn(s, "host")));
  const withErasure = rows.find((row) => row.erased);
  const withPhrase = withField("end");
  const [first] = rows;
  const mutations = [
    [first, (row) => delete row.en, /missing en/],
    [first, (row) => { row.predicates[0].E = 1; }, /expected a string matching/],
    [first, (row) => { row.predicates[0].role = "unknown"; }, /role: expected one of/],
    [withScope, (row) => { row.scopes[Object.keys(row.scopes)[0]].kind = "unknown"; }, /kind: expected one of/],
    [first, (row) => { row.predicates[0].at[0]++; }, /no word .* at/],
    [withPhrase, (row) => { row.predicates.find((p) => p.end).end = row.text.length + 1; }, /invalid phrase end/],
    [withErasure, (row) => { row.erased[0][1] = row.text.length + 1; }, /invalid erased span/],
    [first, (row) => { row.predicates[0].E = "s999"; }, /undefined referent s999/],
    [first, (row) => { row.referents.s999 = [0, "unused"]; }, /unused referent s999/],
    [first, (row) => { row.referents.s1[0]++; }, /referent s1 is not introduced/],
    [withScope, (row) => { row.predicates.find((p) => p.in).in = "q999"; }, /invalid scope chain/],
    [withHost, (row) => { Object.values(row.scopes).find((s) => Object.hasOwn(s, "host")).host++; }, /invalid host/],
  ];
  for (const key of ["from", "resume", "target"]) mutations.push([
    withField(key),
    (row) => { row.predicates.find((p) => Object.hasOwn(p, key))[key]++; },
    new RegExp(`${key} .* must point to an earlier predicate start`),
  ]);
  for (const [original, mutate, expected] of mutations) {
    const row = structuredClone(original);
    assert.deepEqual(errors(eberbanMeanings, row), []);
    mutate(row);
    assert.match(errors(eberbanMeanings, row).join("\n"), expected);
  }
});

test("Eberban meaning case links match the corpus and allow uncovered cases", () => {
  const context = fixtureContext(root, ["corpus/eberban.jsonl"]);
  const check = (lines) => fixtureProblems(eberbanMeanings, lines.join("\n"), context).join("\n");
  const lines = read(eberbanMeanings).toString().trimEnd().split("\n");
  const [first, second, ...rest] = lines;
  const row = JSON.parse(first);
  const other = JSON.parse(second);
  const [rejected] = [...context.rejected()];
  assert.equal(check(lines), "");
  assert.equal(check(lines.slice(1)), "");
  assert.match(check([second, first, ...rest]), /record .* is out of corpus order/);
  assert.ok(check([...lines, first]).includes(`repeated meaning case ${row.cases[0]}`));
  assert.ok(check([JSON.stringify({ ...row, cases: [...row.cases, rejected] }), second, ...rest])
    .includes(`rejected case ${rejected} has a meaning record`));
  assert.ok(check([JSON.stringify({ ...row, cases: other.cases }), JSON.stringify({ ...other, cases: row.cases }), ...rest])
    .includes(`the text differs from the case ${other.cases[0]}`));
});

test("an Eberban text has at most one meaning record", () => {
  const context = fixtureContext(root, ["corpus/eberban.jsonl"]);
  const row = eberbanRow("er mian bjan jmu e");
  const split = row.cases.map((id) => JSON.stringify({ ...row, cases: [id] }));
  assert.deepEqual(fixtureProblems(eberbanMeanings, split[0], context), []);
  assert.deepEqual(fixtureProblems(eberbanMeanings, split.join("\n"), context), [
    `tests/${eberbanMeanings}: repeated meaning text for ${row.cases[1]}`,
  ]);
});

test("an Eberban quote reaches entries in nested scopes and their full spans", () => {
  const rows = eberbanRows;
  for (const [id, end, entry] of [
    ["elided-quote-two-paragraphs", 5, 9],
    ["elided-quote-in-quote", 11, 6],
  ]) {
    const row = rows.find((r) => r.cases.includes(`eberban.adhoc.${id}`));
    assert.deepEqual(errors(eberbanMeanings, row), []);
    row.predicates[0].end = end;
    assert.match(errors(eberbanMeanings, row).join("\n"), new RegExp(`quote t1 at 0 must reach the end of the entry at ${entry}`));
  }
  for (const [id, end] of [
    ["quotes.mi-dona-ca-mo-jvin", 10],
    ["recovery2.boundary-4", 17],
    ["adhoc.pa-through-elided-cai", 17],
    ["adhoc.vei-inside-quote-closes-inner-bind", 15],
  ]) {
    const row = rows.find((r) => r.cases.includes(`eberban.${id}`));
    assert.deepEqual(errors(eberbanMeanings, row), []);
    row.predicates.find((p) => p.word === "ca" && p.end > end).end = end;
    assert.match(errors(eberbanMeanings, row).join("\n"), /quote .* must reach the end of the entry/);
  }
});

test("Eberban annotations can attach to a word without an entry", () => {
  const row = {
    cases: ["eberban.adhoc.host-without-entry"], text: "mi bi de gali dona",
    en: "Speaker s1 does not like s2. An interjection leaves s3 and q1 open.",
    referents: { s1: [0, "speaker"], s2: [14, "liked", "n1"], s3: [9, "party", "m1"], q1: [9, "occasion", "m1"] },
    scopes: { n1: { kind: "bi", at: 3 }, m1: { kind: "de", at: 6, args: ["s3", "q1"], host: 3 } },
    predicates: [
      { word: "mi", at: [0, 2], E: "s1" },
      { word: "gali", at: [9, 13], in: "m1", E: "s3", A: "q1" },
      { word: "dona", at: [14, 18], in: "n1", E: "s1", A: "s2" },
    ],
    basis: ["words", "dictionary", "annotations", "transformations"],
  };
  assert.deepEqual(errors(eberbanMeanings, row), []);
  row.scopes.m1.host = 1;
  assert.match(errors(eberbanMeanings, row).join("\n"), /invalid host/);
  row.scopes.m1.host = 2;
  assert.match(errors(eberbanMeanings, row).join("\n"), /invalid host/);
  row.scopes.m1.host = 0;
  row.scopes.m1.in = "n1";
  assert.match(errors(eberbanMeanings, row).join("\n"), /invalid host/);
});

test("an Eberban body referent can start with its first entry", () => {
  for (const [text, name, start] of [
    ["mi katmi via sae tuli mo", "q1", 17],
    ["peho bu bi mian meon", "p1", 11],
  ]) {
    const row = eberbanRow(text);
    row.referents[name][0] = start;
    assert.deepEqual(errors(eberbanMeanings, row), []);
  }
  const row = eberbanRow("mi katmi via sae tuli mo");
  row.referents.q1[0] = 22;
  assert.match(errors(eberbanMeanings, row).join("\n"), /referent q1 is not introduced/);
});

test("Eberban meanings check scope anchors and the edges of word and phrase spans", () => {
  const mutations = [
    ["mi zi bure meon", (r) => { r.scopes.n1.at = 4; }, /invalid scope name or position/],
    ["mi zi bure meon", (r) => { r.scopes.n1.at = 5; }, /invalid scope name or position/],
    ["mi katmi via sae tuli mo", (r) => { r.scopes.q1.at = 20; }, /entry at 17 starts before scope/],
    ["ca mo a mi", (r) => { r.scopes.t1.at = 7; }, /scope c2 starts before scope t1/],
    ["a sune ra a sunu", (r) => { r.erased = [[1, 8]]; }, /invalid erased span/],
    ["a sune ra a sunu", (r) => { r.erased = [[1, 9]]; }, /invalid erased span/],
    ["a mi pe buri meon ri bure meon", (r) => { r.erased[0][0] = 2; }, /invalid erased span/],
    ["mi da ca mo a mi dai bjan", (r) => { r.predicates[1].end = 17; }, /invalid phrase end/],
    ["mi dona tcu mian", (r) => { r.predicates[1].word = "dona tcu"; r.predicates[1].at[1] = 11; }, /overlaps an earlier entry/],
  ];
  for (const [text, mutate, expected] of mutations) {
    const row = eberbanRow(text);
    assert.deepEqual(errors(eberbanMeanings, row), []);
    mutate(row);
    assert.match(errors(eberbanMeanings, row).join("\n"), expected);
  }
});

test("Eberban quotes hold exactly the entries in their extent", () => {
  let row = eberbanRow("ca mo a mi");
  delete row.scopes.c2.in;
  assert.match(errors(eberbanMeanings, row).join("\n"), /wrong quote membership.*entry at 8/);
  row = eberbanRow("ca mo a mi");
  row.predicates[0].in = "t1";
  assert.match(errors(eberbanMeanings, row).join("\n"), /wrong quote membership.*entry at 0/);
  row = eberbanRow("ca mo a mi");
  delete row.scopes;
  for (const p of row.predicates) delete p.in;
  for (const ref of Object.values(row.referents)) ref.splice(2);
  assert.match(errors(eberbanMeanings, row).join("\n"), /wrong quote membership.*entry at 3/);
  for (const word of ["ca", "pe"]) {
    const original = eberbanRows.find((r) => r.predicates.some((p) => p.word === word && p.end === p.at[1]));
    row = structuredClone(original ?? eberbanRows.find((r) => r.predicates.some((p) => p.word === word)));
    delete row.predicates.find((p) => p.word === word).end;
    assert.match(errors(eberbanMeanings, row).join("\n"), new RegExp(`missing phrase end for ${word}`));
  }
});

test("Eberban links and place annotations have the required types", () => {
  const binder = eberbanRow("mi dona va ke be mian etiansa ke");
  binder.predicates.find((p) => p.from).from = 0;
  assert.match(errors(eberbanMeanings, binder).join("\n"), /must point to a binder/);
  const resumed = eberbanRow("a mi duna meon pa duna vo mo");
  resumed.predicates.find((p) => p.resume).A = "s1";
  assert.match(errors(eberbanMeanings, resumed).join("\n"), /must keep the earlier places/);
  assert.deepEqual(errors(eberbanMeanings, eberbanRow("a mi 3 meon pa to vo mo")), []);
  for (const key of ["apply", "property", "defaultA", "result"]) {
    const row = structuredClone(eberbanRows.find((r) => r.predicates.some((p) => p[key])));
    row.predicates.find((p) => p[key])[key] = key === "result" ? "p1" : "s1";
    assert.match(errors(eberbanMeanings, row).join("\n"), new RegExp(`\\.${key}: expected a string matching`));
  }
  const attempt = eberbanRow("a mi mae mo");
  delete attempt.notes;
  assert.match(errors(eberbanMeanings, attempt).join("\n"), /attempt .* needs a note/);
  const note = eberbanRow("za ce bu o bu tco cei");
  note.notes = [{ about: "spelling", note: "The spelling BOB3 ends with B3." }];
  assert.deepEqual(errors(eberbanMeanings, note), []);
  note.notes[0].note += " There is no q9.";
  assert.match(errors(eberbanMeanings, note).join("\n"), /unknown name q9 in note/);
});

test("unknown files and absent fixture kinds cannot bypass the contract", () => {
  assert.match(fixtureProblems("misspelled.json", "{}").join("\n"), /no fixture shape/);
  assert.equal(fixtureKind("engine/nested/case.json"), undefined);
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "fixture-shape-"));
  try {
    fs.mkdirSync(path.join(base, "tests"));
    fs.writeFileSync(path.join(base, "tests", "unknown.txt"), "x");
    const problems = fixtureShapeProblems(base);
    assert.ok(problems.some((message) => message.includes("unknown.txt: no fixture shape")));
    assert.ok(problems.some((message) => message.includes("engine/*.json: required fixture is missing")));
    assert.ok(problems.some((message) => message.includes("bootstrap-errors.json: required fixture is missing")));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test("nested controls refuse unknown members and wrong types", () => {
  const mutations = [
    ["bootstrap-errors.json", ["cases", 0, "stage"], 5],
    ["disk-names.json", [0, "error", "line"], "1"],
    ["dom-depth-source.json", [0, "atLimit"], -1],
    ["dom-depth.json", [0, "atLimit"], null],
    ["dom-malformed.json", [0, "malformed"], "true"],
    ["growth.json", [0, "most"], false],
    ["notation-growth.json", [0, "open"], []],
    ["query-depth.json", [0, "count"], 1.5],
    ["query-work.json", [0, "most"], 0],
    ["places.json", ["positions", 0, "line"], "1"],
    ["recipe-diagnostics.json", ["recipes", 0, "source"], null],
    ["notation-shapes.json", ["extraParts", 0, "inputs"], "a"],
    ["notation-values.json", ["cases", 0, "expect", "unknown"], true],
    ["json-keys.json", ["preparsed", 0, "cached"], "false"],
    ["parameter-structure.json", [0, "instances"], "1"],
    ["parameters.json", [0, "options", "features"], "f"],
    ["shared-memo.json", ["runs", 0, "options"], {}],
    ["result-mutants.json", ["mutants", 0, "keep"], -1],
    ["without-elision-growth.json", ["familyCallerScope", "maxCloseStates"], null],
    ["diagnostic-notation.json", [0, "abbreviation"], false],
    ["playground-includes.json", [0, "documents"], {}],
    ["corpus-differences.json", [0, "changes", 0, "new"], 24],
    ["cll-footnotes.json", ["index", "sha256"], "not a digest"],
    ["unicode/property-digests.json", ["algorithm"], "sha256"],
    ["text-sources/literary.json", ["excerpts", 0, "place"], 1],
    ["text-sources/excerpts.json", ["excerpts", 0, "marks"], ["unknown"]],
    ["text-sources/excerpts.json", ["excerpts", 0, "meant"], ["a list"]],
  ];
  for (const [relative, steps, replacement] of mutations) {
    const value = JSON.parse(read(relative));
    let target = value;
    for (const step of steps.slice(0, -1)) {
      if (!Object.hasOwn(target, step)) target[step] = {};
      target = target[step];
    }
    target[steps.at(-1)] = replacement;
    assert.ok(errors(relative, value).length, `${relative}: ${steps.join(".")}`);
  }
});

test("member combinations describe sources, outcomes, locations and changes", () => {
  const engine = { grammar: '%rule text "a"', input: "a", expect: { brackets: "a" } };
  const notation = { document: "", expect: { dom: {} } };
  const mutations = [
    ["engine/case.json", { ...engine, pipeline: "lojban/cll" }],
    ["engine/case.json", { documents: {}, expect: {} }],
    ["engine/case.json", { ...engine, parses: [{ expect: {} }] }],
    ["engine/case.json", { ...engine, expect: { where: { document: "a.md" } } }],
    ["engine/case.json", { ...engine, expect: { diagnostic: "code" } }],
    ["notation/case.json", { ...notation, expect: { dom: {}, error: {} } }],
    ["notation-values.json", { description: "x", cases: [{ id: "x", description: "x", aliases: [], document: "", expect: { error: { message: "nested" } } }] }],
    ["notation-values.json", { description: "x", cases: [{ id: "x", description: "x", aliases: [], document: "", expect: { dom: {}, message: "error only" } }] }],
    ["shared-memo.json", { description: "x", runs: [{ grammar: "", inputs: [], texts: [], options: [] }] }],
    ["parameter-structure.json", [{ name: "x", cacheFallback: true, grammar: "", dom: {} }]],
    ["result-mutants.json", { mutants: [{ name: "x", case: "a.json", path: ["ok"], set: true, keep: 1 }] }],
    ["result-mutants.json", { mutants: [{ name: "x", case: "a.json", path: ["stages", 0], remove: true }] }],
    ["result-mutants.json", { mutants: [{ name: "x", case: "a.json", path: ["stages", -2], set: null }] }],
    ["places.json", { description: "x", positions: [{ text: "", needle: "", line: null, column: 1 }], substitutions: [] }],
  ];
  for (const [relative, value] of mutations) assert.ok(errors(relative, value).length, JSON.stringify(value));
  assert.deepEqual(errors("engine/case.json", engine), []);
  assert.deepEqual(errors("notation/case.json", notation), []);
  assert.deepEqual(errors("result-mutants.json", { mutants: [{ name: "x", case: "a.json", path: ["error", "readings", -1], set: null }] }), []);
  assert.ok(fixtureProblems("result-mutants.json", JSON.stringify({ mutants: [{ name: "x", case: "gone.json", path: ["ok"], set: true }] }), { files: new Set() }).length);
});

test("token member checks reach attachments and memo inputs", () => {
  const unknown = { text: "a", before: [{ after: [{ misspelled: true }] }] };
  assert.ok(errors("engine/case.json", { grammar: "", tokens: [unknown], expect: { error: "usage" } }).length);
  assert.ok(errors("shared-memo.json", { description: "x", runs: [{ grammar: "", inputs: [[unknown]], options: [] }] }).length);
  const usage = { grammar: "", tokens: [{ text: null, tags: false, span: "bad", before: null }], expect: { error: "usage" } };
  assert.deepEqual(errors("engine/case.json", usage), []);
});

test("corpus outcomes retain their required and forbidden controls", () => {
  const shape = fixtureShapes["corpus/*.jsonl"].shape;
  const accepted = { id: "a", text: "mi klama", pipeline: "lojban/cll", expect: "accept", verdict: "unique", words: ["mi", "klama"], brackets: "(mi klama)" };
  const rejected = { id: "r", text: "mi ku", pipeline: "lojban/cll", expect: "reject", stage: "syntax", at: 3, words: ["mi", "ku"] };
  const ambiguous = { id: "t", text: "x", pipeline: "lojban/cll", expect: "reject", stage: "syntax", error: { kind: "ambiguous", reason: "tie" } };
  for (const value of [accepted, rejected, ambiguous, { ...rejected, reason: "pipeline policy" }, { ...accepted, features: ["cbm"], seeded: "reject", reason: "why" }]) {
    assert.deepEqual(shapeProblems(shape, value), []);
  }
  for (const value of [null, [], 3, "x", true, { ...rejected, at: null }, { ...accepted, verdict: null },
    { ...accepted, note: "x" }, { ...accepted, at: 0 }, { ...ambiguous, at: 0 }, { ...rejected, at: "unknown" },
    { ...rejected, seeded: "accept" }, { ...rejected, reason: 1 }, { ...rejected, expect: "maybe" },
    { ...ambiguous, error: null }, { ...accepted, stage: "syntax" }, { ...rejected, verdict: "unique" }]) {
    assert.ok(shapeProblems(shape, value).length, JSON.stringify(value));
  }
});

test("JSON bytes and strings retain the shared readers' restrictions", () => {
  assert.deepEqual(duplicateMembers('{"id":"x","at":2,"at":5}'), ["at"]);
  assert.deepEqual(duplicateMembers('{"error":{"kind":"a","k\\u0069nd":"b"},"words":[{"a":1,"a":2}],"x":"\\"at\\""}'), ["error.kind", "words[0].a"]);
  assert.deepEqual(duplicateMembers('{"a":{"b":1},"c":{"b":1}}'), []);
  assert.deepEqual(illFormedStrings(JSON.parse('{"text":"mi \\ud800","\\udc00":"x","words":["\\ud83d\\ude00"]}')), ['"mi \\ud800"', '"\\udc00"']);
  assert.deepEqual(illFormedStrings(JSON.parse("[".repeat(20000) + '"\\ud800"' + "]".repeat(20000))), ['"\\ud800"']);
  assert.match(fixtureProblems("places.json", Buffer.from([0x7b, 0xff, 0x7d])).join("\n"), /not UTF-8/);
  assert.match(fixtureProblems("places.json", "{").join("\n"), /not JSON/);
  assert.match(fixtureProblems("notation/x.json", '{"document":"","document":"","expect":{"dom":{}}}').join("\n"), /repeated member document/);
  const corpus = '{"id":"s","text":"\\ud800","pipeline":"lojban/cll","expect":"reject","stage":"syntax","at":0}';
  assert.match(fixtureProblems("corpus/x.jsonl", `\n${corpus}\nnull\n`).join("\n"), /x.jsonl:2: not a Unicode scalar string/);
  assert.match(fixtureProblems("corpus/x.jsonl", "null\n").join("\n"), /expected an object/);
});

test("JSON fixtures refuse a byte order mark in bytes and strings", () => {
  const corpus = '{"id":"plain","text":"a","pipeline":"lojban/cll","expect":"reject","stage":"syntax","at":0}';
  for (const [relative, text] of [
    ["engine/case.json", '{"grammar":"%rule text A","expect":{}}'],
    ["notation/case.json", '{"document":"","expect":{"dom":{}}}'],
    ["corpus/case.jsonl", corpus + "\n"],
  ]) {
    assert.deepEqual(fixtureProblems(relative, text), []);
    assert.deepEqual(fixtureProblems(relative, Buffer.from(text)), []);
    const marked = "\ufeff" + text;
    const problems = fixtureProblems(relative, marked);
    assert.match(problems.join("\n"), /not JSON/);
    assert.deepEqual(fixtureProblems(relative, Buffer.from(marked)), problems);
  }
});

test("corpus indexing retains a byte order mark on the first record", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "fixture-bom-"));
  try {
    fs.mkdirSync(path.join(base, "tests", "corpus"), { recursive: true });
    const record = { id: "marked", text: "a", pipeline: "lojban/cll", expect: "reject", stage: "syntax", at: 0 };
    const text = "\ufeff" + JSON.stringify(record) + "\n" + JSON.stringify({ ...record, id: "plain" }) + "\n";
    fs.writeFileSync(path.join(base, "tests", "corpus", "case.jsonl"), text);
    const corpus = fixtureContext(base).corpus();
    assert.equal(corpus.has("marked"), false);
    assert.deepEqual(corpus.get("plain"), new Set(["a"]));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test("JSONL blank lines cannot hide a byte order mark", () => {
  const relative = "corpus/case.jsonl";
  const record = JSON.stringify({ id: "plain", text: "a", pipeline: "lojban/cll", expect: "reject", stage: "syntax", at: 0 });
  const valid = " \t\r\n\n" + record + "\n\t \r\n";
  assert.deepEqual(fixtureProblems(relative, valid), []);
  assert.deepEqual(fixtureProblems(relative, Buffer.from(valid)), []);
  for (const text of [
    "\ufeff\n" + record + "\n",
    "\ufeff \t\r\n" + record + "\n",
    "\n\ufeff\n" + record + "\n",
    "\n \ufeff\t\n" + record + "\n",
    record + "\n\ufeff\n",
    "\ufeff\n",
  ]) {
    const problems = fixtureProblems(relative, text);
    assert.match(problems.join("\n"), /not JSON/, JSON.stringify(text));
    assert.deepEqual(fixtureProblems(relative, Buffer.from(text)), problems);
  }
  for (const whitespace of ["\u00a0", "\u2028", "\u2029"]) {
    assert.match(fixtureProblems(relative, whitespace + "\n" + record).join("\n"), /not JSON/);
  }
  const embedded = JSON.stringify({ id: "embedded", text: "\ufeff", pipeline: "lojban/cll", expect: "reject", stage: "syntax", at: 0 });
  assert.deepEqual(fixtureProblems(relative, embedded + "\n"), []);
});

test("fixture numbers retain integer spellings before JSON decoding", () => {
  const growth = read("growth.json").toString();
  assert.ok(growth.includes('"small": 10'));
  for (const spelling of ["10.0", "10.00000000000000000001", "1e1", "1E+1", "100e-1"]) {
    const text = growth.replace('"small": 10', '"small": ' + spelling);
    const problems = fixtureProblems("growth.json", text);
    assert.match(problems.join("\n"), /needs an integer spelling/, spelling);
    assert.deepEqual(fixtureProblems("growth.json", Buffer.from(text)), problems);
  }
  const notation = '{"document":"","expect":{"error":{"line":1.0,"column":1}}}';
  assert.match(fixtureProblems("notation/case.json", notation).join("\n"), /needs an integer spelling/);
  const corpus = '{"id":"fraction","text":"a","pipeline":"lojban/cll","expect":"reject","stage":"syntax","at":0.0}';
  assert.match(fixtureProblems("corpus/case.jsonl", "\n" + corpus + "\n").join("\n"), /case.jsonl:2: number 0.0 needs an integer spelling/);
});

test("fixture numbers fit the shared integer range without constraining embedded text", () => {
  const payload = (number) => '[{"description":"integer encoding","malformed":true,"dom":{"probe":' + number + '}}]';
  for (const number of ["0", "-0", "9007199254740993", "-9223372036854775808", "9223372036854775807"]) {
    assert.deepEqual(fixtureProblems("dom-malformed.json", payload(number)), [], number);
  }
  for (const number of ["-9223372036854775809", "9223372036854775808"]) {
    assert.match(fixtureProblems("dom-malformed.json", payload(number)).join("\n"), /outside the signed 64-bit range/, number);
  }
  assert.match(fixtureProblems("dom-malformed.json", payload("1.5")).join("\n"), /needs an integer spelling/);
  const embedded = '{"number":1.5,"exponent":1e100,"large":9223372036854775808,"broken":01}';
  assert.deepEqual(fixtureProblems("dom-malformed.json", payload(JSON.stringify(embedded))), []);
  const strings = JSON.stringify({ '10.0': ['a\\"1e1', embedded], number: -1 });
  assert.deepEqual(numberProblems(strings), []);
  assert.deepEqual(numberProblems("[".repeat(20000) + strings + "]".repeat(20000)), []);
  assert.match(numberProblems("[".repeat(20000) + "1e0" + "]".repeat(20000)).join("\n"), /needs an integer spelling/);
});

test("corpus indexing omits unsupported number spellings", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "fixture-number-"));
  try {
    fs.mkdirSync(path.join(base, "tests", "corpus"), { recursive: true });
    const record = { id: "fraction", text: "a", pipeline: "lojban/cll", expect: "reject", stage: "syntax", at: 0 };
    const text = JSON.stringify(record).replace('"at":0', '"at":0.0') + "\n" + JSON.stringify({ ...record, id: "plain" }) + "\n";
    fs.writeFileSync(path.join(base, "tests", "corpus", "case.jsonl"), text);
    const corpus = fixtureContext(base).corpus();
    assert.equal(corpus.has("fraction"), false);
    assert.deepEqual(corpus.get("plain"), new Set(["a"]));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test("reader-required controls cannot disappear from fixture copies", () => {
  const failures = [];
  const missing = (relative, steps) => {
    const value = JSON.parse(read(relative));
    let owner = value;
    for (const step of steps.slice(0, -1)) owner = owner[step];
    delete owner[steps.at(-1)];
    failures.push([relative, value, steps.join(".")]);
  };
  missing("parameters.json", [0, "name"]);
  for (const coordinate of ["line", "column"]) {
    missing("disk-names.json", [0, "error", coordinate]);
    const supplied = JSON.parse(read("notation-values.json"));
    const index = supplied.cases.findIndex((c) => c.expect.error);
    missing("notation-values.json", ["cases", index, "expect", "error", coordinate]);
  }
  const cache = JSON.parse(read(files.find((p) => p.startsWith("notation/") && JSON.parse(read(p)).cacheMisses)));
  cache.expect = { error: { line: 1, column: 1 } };
  failures.push(["notation/cache.json", cache, "cacheMisses with an error"]);
  const structure = JSON.parse(read("parameter-structure.json"));
  const index = structure.findIndex((c) => c.public);
  missing("parameter-structure.json", [index, "order"]);
  missing("without-elision-growth.json", ["familyOwnerChoice", "slack"]);
  missing("without-elision-growth.json", ["familySharedDoubleCloses", "slack"]);
  failures.push(["parameter-structure.json", [{ name: "categories", dom: {}, categories: {} }], "categories without source"]);
  for (const [relative, value, label] of failures) assert.ok(errors(relative, value).length, `${relative}: ${label}`);
  cache.cacheMisses = false;
  assert.deepEqual(errors("notation/cache.json", cache), []);
  // Engine resource errors can omit an unknown coordinate.
  assert.deepEqual(errors("engine/position.json", { grammar: "", expect: { error: "grammar", where: { document: "g.md" } } }), []);
  assert.ok(errors("notation/position.json", { document: "", expect: { error: {} } }).length);
  for (const error of [{ line: 2 }, { column: 15 }, { line: 0, column: 15 }]) {
    assert.ok(errors("notation/position.json", { document: "", expect: { error } }).length);
  }
});

test("case collections and memo dimensions cannot be empty", () => {
  for (const [kind, description] of Object.entries(fixtureShapes)) {
    if (!description.shape?.list || kind === "corpus-differences.json") continue;
    assert.ok(shapeProblems(description.shape, []).length, kind);
  }
  for (const relative of ["notation-values.json", "bootstrap-errors.json"]) {
    const value = JSON.parse(read(relative));
    value.cases = [];
    assert.ok(errors(relative, value).length, relative);
  }
  const groups = [
    ["places.json", "positions"], ["places.json", "substitutions"],
    ["recipe-diagnostics.json", "recipes"], ["recipe-diagnostics.json", "positions"],
    ["json-keys.json", "values"], ["json-keys.json", "bootstrap"], ["json-keys.json", "preparsed"],
    ["recipe-diagnostics.json", "ordinary"], ["notation-shapes.json", "inputs"], ["notation-shapes.json", "control"],
    ["notation-shapes.json", "extraParts"], ["without-elision-growth.json", "unusedCases"],
  ];
  for (const [relative, field] of groups) {
    const value = JSON.parse(read(relative));
    value[field] = [];
    assert.ok(errors(relative, value).length, `${relative} ${field}`);
  }
  for (const field of ["runs", "options", "texts", "inputs"]) {
    const value = JSON.parse(read("shared-memo.json"));
    if (field === "runs") value.runs = [];
    else {
      if (field === "texts") value.runs = value.runs.filter((run) => run.texts);
      if (field === "inputs") value.runs = value.runs.filter((run) => run.inputs);
      value.runs[0][field] = [];
    }
    assert.ok(errors("shared-memo.json", value).length, field);
  }
});

test("expectation controls follow the strictest engine reader", () => {
  const value = { grammar: "", expect: { error: "misspelled-kind" } };
  assert.ok(errors("engine/kind.json", value).length);
  value.expect = { message: "a reason" };
  assert.ok(errors("engine/message.json", value).length);
  value.expect.error = "grammar";
  assert.deepEqual(errors("engine/message.json", value), []);
});

test("each real text has one excerpt with its address", () => {
  const original = JSON.parse(read("text-sources/excerpts.json"));
  const context = fixtureContext(root, files);
  const problems = (value) => fixtureProblems("text-sources/excerpts.json", JSON.stringify(value), context);
  assert.deepEqual(problems(original), []);
  const mutations = [
    [(v) => { v.excerpts[0].cases.push("real.irc.001.missing"); }, /unknown corpus case/],
    [(v) => { v.excerpts[0].cases.push(v.excerpts[1].cases[0]); }, /belongs to another excerpt[^]*must share one text/],
    [(v) => { v.excerpts[0].cases = []; }, /at least 1/],
    [(v) => { v.excerpts.find(({ id }) => id === "web.024.twin").id = "web.024"; }, /web\.024: the case real\.web\.024\.twin\.cll belongs to another excerpt/],
    [(v) => { v.excerpts.pop(); }, /no excerpt lists the corpus case/],
    [(v) => { v.excerpts.push(v.excerpts[0]); }, /repeated excerpt id/],
    [(v) => { delete v.excerpts[0].date; }, /needs its date/],
    [(v) => { v.excerpts[0].url = "https://example.org/someone@example.org"; }, /url: expected a string matching/],
    [(v) => { v.excerpts[0].author = "someone@example.org"; }, /author: expected a string matching/],
    [(v) => { v.excerpts[0].translator = "someone@example.org"; }, /translator: expected a string matching/],
    [(v) => { v.excerpts[0].id = "chat.001"; }, /id: expected a string matching/],
  ];
  for (const [change, message] of mutations) {
    const value = structuredClone(original);
    change(value);
    assert.match(problems(value).join("\n"), message);
  }
});

test("each literary case has one excerpt with its address", () => {
  const original = JSON.parse(read("text-sources/literary.json"));
  const context = fixtureContext(root, files);
  const problems = (value) => fixtureProblems("text-sources/literary.json", JSON.stringify(value), context);
  assert.deepEqual(problems(original), []);
  const mutations = [
    [(v) => { v.excerpts[0].cases = v.excerpts[1].cases; }, /belongs to another excerpt/],
    [(v) => { v.excerpts.pop(); }, /no excerpt lists the corpus case texts\./],
    [(v) => { v.excerpts[0].id = "irc.001"; }, /id: expected a string matching/],
    [(v) => { v.excerpts[0].html = "page.html"; }, /unknown member html/],
  ];
  for (const [change, message] of mutations) {
    const value = structuredClone(original);
    change(value);
    assert.match(problems(value).join("\n"), message);
  }
});

test("each borrowed sentence has the name of its case", () => {
  const original = JSON.parse(read("text-sources/borrowed.json")), context = fixtureContext(root, files);
  const problems = (change) => {
    const value = structuredClone(original);
    change(value.excerpts.find(({ id }) => id === "i197.review4.experimental.04.twin"));
    return fixtureProblems("text-sources/borrowed.json", JSON.stringify(value), context).join("\n");
  };
  assert.equal(problems(() => {}), "");
  // A case of any family can be borrowed.
  assert.equal(problems((excerpt) => { excerpt.id = "review-r3.opus2.bpfk.issue-emoji"; excerpt.cases = [excerpt.id]; }), "");
  assert.match(problems((excerpt) => { excerpt.id = "i197.review4.experimental.04"; }), /belongs to another excerpt/);
});

test("the repository gate applies excerpt audits and tolerates malformed corpus records", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "excerpt-shape-"));
  try {
    fs.mkdirSync(path.join(base, "tests", "text-sources"), { recursive: true });
    fs.mkdirSync(path.join(base, "tests", "corpus"));
    const manifest = JSON.parse(read("text-sources/literary.json"));
    fs.writeFileSync(path.join(base, "tests", "text-sources", "literary.json"), JSON.stringify(manifest));
    fs.writeFileSync(path.join(base, "tests", "corpus", "invalid.jsonl"), "not JSON\nnull\n");
    const problems = fixtureShapeProblems(base);
    assert.ok(problems.some((message) => message.includes("literary.json") && message.includes("unknown corpus case")));
    assert.ok(problems.some((message) => message.includes("invalid.jsonl:1: not JSON")));
    assert.ok(problems.some((message) => message.includes("invalid.jsonl:2:") && message.includes("expected an object")));
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});


test("meaning records restrict repairs, compound notes and square brackets", () => {
  const { shape } = fixtureShapes["meanings/*.jsonl"];
  const record = { cases: ["a"], text: "brebi'o", en: "[Someone: I] becomes ready for [something].", basis: ["words", "context"] };
  const problems = (change) => shapeProblems(shape, { ...record, ...change }).join("\n");
  assert.equal(problems({
    intended: { en: "[Someone] becomes ready.", text: "brebi'o", change: "a slip" },
    notes: [{ about: "word", note: "a note", word: "brebi'o", parts: ["bredi", "binxo"] }],
  }), "");
  assert.equal(problems({ intended: { en: "ready", change: "no repair is certain" } }), "");
  assert.match(problems({ intended: { en: "ready", text: "bredi" } }), /missing change/);
  for (const [note, message] of [
    [{ about: "word", word: "brebi'o" }, /occur together/],
    [{ about: "name", word: "brebi'o", parts: ["bredi", "binxo"] }, /about word/],
    [{ about: "word", word: "brebi'o", parts: ["bredi"] }, /parts/],
    [{ about: "word", word: "klagau", parts: ["klama", "gasnu"] }, /no klagau/],
  ]) assert.match(problems({ notes: [{ note: "a note", ...note }] }), message);
  assert.match(problems({ en: "[I] become ready." }), /square brackets start/);
  assert.match(problems({ basis: ["words"] }), /needs context/);
  assert.equal(problems({ en: "[Something] is ready.", basis: ["words"] }), "");
  assert.match(problems({ en: "[Something:  ] is ready." }), /square brackets start/);
});

test("the text members of a meaning record are not blank, and each word has one reference", () => {
  const { shape } = fixtureShapes["meanings/*.jsonl"];
  const reference = { word: "ri", at: [9, 11], in: "b", to: [0, 2], target: "mi" };
  const problems = (more) => shapeProblems(shape, { cases: ["a"], text: "mi viska ri", en: "I see it.", refs: [reference], ...more }).join("\n");
  assert.equal(problems({}), "");
  for (const blank of ["", " "]) {
    assert.match(problems({ en: blank }), /\$\.en/);
    for (const key of ["en", "text", "change"]) assert.match(problems({ intended: { en: "a", text: "b", change: "c", [key]: blank } }), new RegExp(`intended\\.${key}`));
    for (const key of ["word", "in", "target"]) assert.match(problems({ refs: [{ ...reference, [key]: blank }] }), new RegExp(`refs\\[0\\]\\.${key}`));
  }
  assert.match(problems({ refs: [reference, reference] }), /same at/);
});

test("each span of a meaning record is inside its text", () => {
  const context = fixtureContext(root, files);
  const records = read("meanings/alice.jsonl").toString().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const problems = (record) => fixtureProblems("meanings/alice.jsonl", JSON.stringify(record), context).join("\n");
  const length = (text) => Array.from(text).length;
  const caseLength = (id) => [...context.corpus().get(id)].reduce((longest, text) => Math.max(longest, length(text)), 0);
  // Each function gives a span that ends where its text ends, if the record
  // has one. A span with one more character, or with none, is wrong.
  const spans = {
    part: (record) => record.part?.[1] === caseLength(record.cases[0]) ? record.part : undefined,
    at: (record) => record.refs?.find(({ at }) => at[1] === length(record.text))?.at,
    to: (record) => record.refs?.find((entry) => entry.to && !entry.in && entry.to[1] === length(record.text))?.to,
  };
  for (const [name, find] of Object.entries(spans)) {
    const record = records.find(find), span = find(record);
    assert.equal(problems(record), "", name);
    for (const end of [span[1] + 1, span[0]]) {
      span[1] = end;
      assert.match(problems(record), name === "part" ? /the text differs/ : name === "at" ? /no word/ : /no target/, name);
    }
  }
});

test("a meaning record agrees with the cases of its text", () => {
  const context = fixtureContext(root, files);
  const records = read("meanings/cll.jsonl").toString().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const problems = (record, change) => {
    const value = structuredClone(record);
    change(value);
    return fixtureProblems("meanings/cll.jsonl", JSON.stringify(value), context).join("\n");
  };
  const rejected = (record) => record.cases.every((id) => context.rejected().has(id));
  const several = records.find((record) => record.cases.length > 1), last = several.cases.at(-1);
  assert.equal(problems(several, () => {}), "");
  assert.ok(problems(several, (value) => { value.cases.pop(); }).includes(`the case ${last} has the same text`));
  const wrong = records.find((record) => record.intended && rejected(record));
  assert.equal(problems(wrong, () => {}), "");
  assert.match(problems(wrong, (value) => { value.en = value.intended.en; }), /all cases reject the text/);
  // An Eberban case can have the text of a Lojban case, and no record lists it.
  const shared = records.find((record) => record.text === "coi");
  const [other] = [...context.corpus()].find(([id, texts]) => id.startsWith("eberban.") && texts.has("coi"));
  assert.equal(problems(shared, () => {}), "");
  assert.ok(problems(shared, (value) => { value.cases.push(other); }).includes(`the case ${other} is not a Lojban case`));
});

test("a meaning record with a sense has no basis, and its references have clean edges", () => {
  const { shape } = fixtureShapes["meanings/*.jsonl"];
  const problems = (more) => shapeProblems(shape, { cases: ["a"], text: "a text", ...more }).join("\n");
  assert.equal(problems({ sense: "form" }), "");
  assert.match(problems({ sense: "form", basis: ["book"] }), /has no basis/);
  const reference = { word: "ri", at: [0, 1], to: [0, 1], target: "la .alis" };
  assert.equal(problems({ en: "a meaning", refs: [reference] }), "");
  for (const [key, value] of [["word", ".abu"], ["word", "ri "], ["target", "la .alis."], ["target", " mi"]]) {
    assert.match(problems({ en: "a meaning", refs: [{ ...reference, [key]: value }] }), new RegExp(`the ${key} begins or ends`));
  }
});

test("a meaning record says that no reader decided it, or one of its references", () => {
  const { shape } = fixtureShapes["meanings/*.jsonl"];
  const record = { cases: ["a"], text: "mi viska ri" }, word = { word: "ri", at: [9, 11] };
  const problems = (more) => shapeProblems(shape, { ...record, ...more }).join("\n");
  assert.equal(problems({ undecided: true }), "");
  assert.match(problems({}), /supply a meaning/);
  assert.match(problems({ undecided: false }), /undecided/);
  assert.match(problems({ undecided: true, en: "I see it." }), /only its cases, text and part/);
  assert.equal(problems({ en: "I see it.", refs: [{ ...word, undecided: true }] }), "");
  assert.match(problems({ en: "I see it.", refs: [word] }), /exactly one/);
  assert.match(problems({ en: "I see it.", refs: [{ ...word, undecided: true, none: "no sumti" }] }), /exactly one/);
});

test("a reference has guess exactly when it has a target that no rule fixes", () => {
  const { shape } = fixtureShapes["meanings/*.jsonl"];
  const problems = (reference) => shapeProblems(shape, { cases: ["a"], text: "a text", en: "a meaning", refs: [{ at: [0, 1], ...reference }] }).join("\n");
  const target = { to: [0, 1], target: "a" };
  for (const word of ["ra", "ru", "go'a", "go'u", "de'u", "da'u", "de'e", "da'e", "do'i", "Ra", "ra xi pa", "raxire"]) {
    assert.equal(problems({ word, ...target, guess: true }), "", word);
    assert.equal(problems({ word, outside: "the poem", guess: true }), "", word);
    assert.match(problems({ word, ...target }), /needs guess/, word);
    assert.match(problems({ word, none: "a reason", guess: true }), /no rule fixes/, word);
    assert.equal(problems({ word, none: "a reason" }), "", word);
  }
  for (const word of ["ri", "go'i", "go'e", "di'u", "di'e", "dei", "ko'a", "ry", "da"]) {
    assert.equal(problems({ word, ...target }), "", word);
    assert.match(problems({ word, ...target, guess: true }), /no rule fixes/, word);
  }
  assert.match(problems({ word: "ra", ...target, guess: false }), /guess/);
});

test("core identifiers resolve to corpus records", () => {
  const context = fixtureContext(root, files);
  assert.deepEqual(fixtureProblems("core.txt", read("core.txt"), context), []);
  assert.match(fixtureProblems("core.txt", "no.such.case\n", context).join("\n"), /unknown corpus case/);
});

test("the audits keep the two corpus folders apart", () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "corpus-folders-"));
  const record = (id, more = {}) => JSON.stringify({ id, text: `text of ${id}`, pipeline: "lojban/cll", expect: "reject", stage: "syntax", at: 0, ...more });
  const problems = (extra, core) => {
    for (const [relative, lines] of [["corpus/a.jsonl", [record("a.main")]], ["corpus-extra/b.jsonl", extra], ["core.txt", core]]) {
      const file = path.join(base, "tests", relative);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, lines.join("\n") + "\n");
    }
    return fixtureShapeProblems(base).filter((message) => !message.endsWith("required fixture is missing"));
  };
  try {
    assert.deepEqual(problems([record("a.extra")], ["a.main"]), []);
    assert.deepEqual(problems([record("a.extra"), record("a.main")], ["a.main"]), [
      "tests/corpus-extra/b.jsonl:2: the case a.main is also in tests/corpus/a.jsonl"]);
    assert.deepEqual(problems([record("a.extra", { reason: "why" })], ["a.main"]), [
      "tests/corpus-extra/b.jsonl:1: a case with a reason belongs in tests/corpus/"]);
    assert.deepEqual(problems([record("a.extra", { seeded: "accept", reason: "why" })], ["a.main"]), [
      "tests/corpus-extra/b.jsonl:1: a case with a reason belongs in tests/corpus/"]);
    assert.deepEqual(problems([record("a.extra")], ["a.main", "a.extra", "a.none"]), [
      "tests/core.txt: the case a.extra is in the extra corpus, and this file names main cases only",
      "tests/core.txt: unknown corpus case a.none"]);
    // A source record can name a case of either folder.
    assert.deepEqual([...fixtureContext(base).corpus().keys()].sort(), ["a.extra", "a.main"]);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test("a corpus tie names exactly its one rejecting stage", () => {
  const original = read("corpus/i183-close-families.jsonl").toString().split("\n").filter(Boolean)
    .map((line) => JSON.parse(line)).find((c) => Object.hasOwn(c, "ties"));
  assert.ok(original);
  assert.deepEqual(errors("corpus/tie.jsonl", original), []);
  for (const ties of [[], ["syntax", "words"], [""], ["words"], [null], "syntax"]) {
    const value = structuredClone(original);
    value.ties = ties;
    assert.ok(errors("corpus/tie.jsonl", value).length, JSON.stringify(ties));
  }
  const accepted = { ...original, expect: "accept", verdict: "unique", brackets: "x" };
  delete accepted.stage;
  delete accepted.error;
  assert.match(errors("corpus/tie.jsonl", accepted).join("\n"), /accept forbids ties/);
  const noTies = structuredClone(original);
  delete noTies.ties;
  assert.deepEqual(errors("corpus/tie.jsonl", noTies), []);
  assert.match(fixtureProblems("corpus/empty.jsonl", "\n \r\n").join("\n"), /at least one corpus record/);
});

test("parameter structure refuses expectations outside the selected mode", () => {
  const cases = JSON.parse(read("parameter-structure.json"));
  const publicCase = cases.find(c => c.public);
  const cacheCase = cases.find(c => c.cacheFallback);
  const ordinary = cases.find(c => !c.public && !c.cacheFallback);
  assert.ok(publicCase && cacheCase && ordinary);
  for (const [base, patch] of [
    [publicCase,{argument:false}], [publicCase,{categories:{missing:[]}}], [publicCase,{input:"x"}],
    [cacheCase,{order:[]}], [cacheCase,{instances:0}], [cacheCase,{argument:null}],
    [cacheCase,{categories:{}}], [cacheCase,{public:true,order:[]}], [ordinary,{input:"x"}],
  ]) assert.notDeepEqual(errors("parameter-structure.json", [{...base,...patch}]), []);
});

test("bootstrap markers require at least one character", () => {
  const value = JSON.parse(read("bootstrap-errors.json"));
  const item = value.cases.find(c => Object.hasOwn(c,"at"));
  assert.ok(item);
  item.at = "";
  assert.match(errors("bootstrap-errors.json",value).join("\n"),/at/);
});

test("cache error expectations allow compared coordinates and refuse unused members", () => {
  const value = JSON.parse(read("json-keys.json"));
  const item = value.preparsed.find(item => item.error);
  assert.ok(item);
  item.error.column = 999;
  assert.deepEqual(errors("json-keys.json",value), []);
  for (const column of [0, -1, null, "999"]) {
    item.error.column = column;
    assert.ok(errors("json-keys.json",value).length);
  }
  item.error.column = 999;
  item.error.unobserved = true;
  assert.match(errors("json-keys.json",value).join("\n"),/unknown member unobserved/);
});

test("engine controls distinguish parameter names and nonempty stage names", () => {
  const original = JSON.parse(read("parameters.json"))[0];
  assert.deepEqual(errors("parameters.json", [original]), []);
  assert.match(errors("engine/named.json", original).join("\n"), /unknown member name/);
  const value = { grammar: '%rule text "a"', input: "a", options: { until: "" }, expect: { brackets: "a" } };
  assert.ok(errors("engine/until.json", value).length);
  const memo = JSON.parse(read("shared-memo.json"));
  memo.runs[0].options[0].until = "";
  assert.ok(errors("shared-memo.json", memo).length);
});


test("notation and parse controls retain the fixture contract in the JS runner", () => {
  for (const error of [{}, {line:2}, {column:15}, {line:0,column:15}]) {
    assert.throws(() => validateNotationCase({document:"",expect:{error}}), /positive integer/);
  }
  assert.throws(() => validateOptions({until:""}), /nonempty/);
  validateOptions({until:"main"});
});

test('deferred diagnostic patterns include carriers, stages, failures, and rejection evidence',()=>{
  const diagnostic={stage:'forms',code:'bad',rejection:{token:1,source:[1,1],line:1,column:2,expected:[]}};
  const fixture={grammar:'',expect:{result:{stages:[{errors:[diagnostic],warnings:[diagnostic],output:[{errors:[diagnostic],warnings:[diagnostic]}]}],error:{kind:'grammar',errors:[diagnostic],warnings:[diagnostic]}}}};
  assert.deepEqual(errors('engine/case.json',fixture),[]);
  for(const field of ['unknown','feature']){
    const copy=JSON.parse(JSON.stringify(fixture));copy.expect.result.error.errors[0][field]=true;
    assert.ok(errors('engine/case.json',copy).some(message=>message.includes('unknown member')));
  }
  const corpus={id:'deferred',text:'a',pipeline:'eberban/refgram',expect:'reject',stage:'syntax',at:0,errors:[{stage:'forms',code:'bad',at:0}]};
  assert.deepEqual(shapeProblems(fixtureShapes['corpus/*.jsonl'].shape,corpus),[]);
});

test('query expectations preserve body wrappers and an outer remainder at each edge',()=>{
  const fixture=body=>({document:'',expect:{dom:{rules:[{conditions:[{method:'parse',args:[body]}]}]}}});
  for(const body of [{body:{ref:'A'}},{body:{seq:[{ref:'A'},{remainder:true}]}},{body:{seq:[{remainder:true},{ref:'A'}]}},{body:{seq:[{remainder:true},{ref:'A'},{remainder:true}]}}])assert.deepEqual(errors('notation/case.json',fixture(body)),[]);
  for(const body of [{ref:'A'},{body:{remainder:true}},{body:{optional:{remainder:true}}},{body:{seq:3}},{body:null},{body:{capture:'x',expr:{ref:'A'}}}])assert.ok(errors('notation/case.json',fixture(body)).length,JSON.stringify(body));
});
