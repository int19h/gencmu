import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { countTable, describeCase, readCases, readSources, sourceIndex, sourceProblems, withTables, workTable } from "../../../tools/case-source.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const data = { ...readSources(root), cases: readCases(root) };

test("each corpus case has exactly one source, and each claim names existing cases", () => {
  assert.deepEqual(sourceProblems(data.sources, data.cases.map((entry) => entry.id), data.readRecords), []);
});

test("the tables of tests/CORPUS.md follow the source records", () => {
  const document = fs.readFileSync(path.join(root, "tests", "CORPUS.md"), "utf8");
  assert.equal(document, withTables(document, data), "run `node tools/case-source.js --write`");
});

test("the counts of the sources add up to the corpus", () => {
  const cells = countTable(data).slice(2).map((row) => row.split("|").map((cell) => cell.trim()));
  const sum = (column) => cells.reduce((total, row) => total + Number(row[column]), 0);
  assert.equal(sum(3), data.cases.filter((entry) => entry.folder === "corpus").length);
  assert.equal(sum(4), data.cases.filter((entry) => entry.folder === "corpus-extra").length);
});

const small = [
  { id: "list", kind: "collection", title: "A list", cases: [{ prefix: "list.", numbers: [[0, 1], [3, 3]] }] },
  { id: "work", kind: "work", title: "A work", author: "An author", part_of: "list", cases: [{ prefix: "list.", numbers: [[2, 2]] }] },
  { id: "own", kind: "tests", title: "Own tests", cases: [{ prefix: "own." }] },
  { id: "quoted", kind: "collection", title: "Quotes", records: "quoted.json" },
];
const quoted = [{ id: "own.b", url: "https://example.org/b", author: "Another author", cases: ["own.b"] }];
const ids = ["list.0", "list.1.cll", "list.2", "list.3", "own.a.cll", "own.b"];

test("the most specific claim wins", () => {
  const { claims } = sourceIndex(small, () => quoted);
  assert.deepEqual(ids.map((id) => claims(id).map((claim) => claim.source.id).join()), ["list", "list", "work", "list", "own", "quoted"]);
  assert.deepEqual(claims("owner.a"), [], "a prefix ends at a point");
  assert.deepEqual(sourceProblems(small, ids, () => quoted), []);
});

test("the source check reports gaps, overlaps and claims without a case", () => {
  const problems = (change, cases = ids) => {
    const sources = structuredClone(small);
    change(sources);
    return sourceProblems(sources, cases, () => quoted).join("\n");
  };
  assert.match(problems(() => {}, [...ids, "list.4"]), /the case list\.4 has no source/);
  assert.match(problems((s) => { s[1].cases[0].numbers = [[1, 2]]; }), /the case list\.1\.cll has 2 sources: list, work/);
  assert.match(problems((s) => { s[0].cases[0].numbers[1] = [3, 9]; }), /list: no case has the number 4 of the range 3 to 9/);
  assert.match(problems((s) => { s[0].cases[0].numbers[1] = [3, 2]; }), /list: the range 3 to 2 is empty/);
  assert.match(problems((s) => { s[2].cases.push({ prefix: "gone." }); }), /own: no case starts with gone\./);
  assert.match(problems((s) => { s[1].part_of = "lists"; }), /work: unknown source lists/);
  assert.match(problems((s) => { s[2].id = "list"; }), /list: repeated source id/);
  assert.match(problems((s) => { s.push({ id: "empty", kind: "collection", title: "Nothing" }); }), /empty: the source has no case and no part/);
});

test("the table of works marks a place that has only twins", () => {
  const twin = [{ ...quoted[0], title: "A song", fetched: "2026-01-01", cases: ["own.b.twin.cll", "own.b.twin-repair.cll"] }];
  const rows = (last, excerpts) => workTable({ sources: small, readRecords: () => excerpts, cases: [{ id: last }, { id: "list.0" }] }).slice(2);
  const song = "| [A song](https://example.org/b) | Another author |  | ";
  assert.deepEqual(rows("list.2.twin", twin), [`${song}\`quoted\` (twin) |`, "| [A work](undefined) | An author |  | `list.` 2 to 2 (twin) |"]);
  assert.deepEqual(rows("list.2", [{ ...twin[0], cases: ["own.b.twin.cll", "own.b.twins.cll"] }]),
    [`${song}\`quoted\` |`, "| [A work](undefined) | An author |  | `list.` 2 to 2 |"]);
});

test("the command describes a case, its excerpt, its list and equal texts", () => {
  const cases = ids.map((id, index) => ({ id, text: index < 2 ? "coi" : id, folder: "corpus", place: `tests/corpus/a.jsonl:${index + 1}` }));
  const describe = (id) => describeCase(id, { sources: small, readRecords: () => quoted, cases });
  assert.deepEqual(describe("list.2"), ["list.2", "  case: tests/corpus/a.jsonl:3", "  entry: 2, from zero",
    "  source: work", "    title: A work", "    author: An author", "  part of: list", "    title: A list"]);
  assert.deepEqual(describe("own.b"), ["own.b", "  case: tests/corpus/a.jsonl:6", "  author: Another author", "  link: https://example.org/b",
    "  part of: quoted", "    title: Quotes"]);
  assert.equal(describe("list.0").at(-1), "  same text: list.1.cll");
  assert.equal(describe("list.9"), undefined);
});
