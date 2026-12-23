import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { caseOutcome } from "../src/cases.js";
import { Words, analyse, checkTwin, compareResults, makeTwin, parseWith, shapeOf } from "../../../tools/twin.js";
import { ALL, readings, root, twinOf, wordFile, wordList } from "./twins.js";

const CLL = readings("cll");
const wordsOf = (text) => text.split(/[\s.]+/).filter(Boolean);
// A corpus case with the right expectation.
const caseOf = (id, text, more) => ({ id, ...CLL[0], text, ...caseOutcome(parseWith(CLL[0], text)), ...more });

test("a twin holds no predicate variable and no word of the list", () => {
  const text = "mi klama le zarci", words = new Words(analyse(text, [parseWith(CLL[0], text)]), wordList, CLL), seen = new Set();
  for (let draw = 0; draw < 1000; draw++) for (const entry of words.entries.values()) {
    assert.ok(words.draw(entry));
    seen.add(entry.drawn.join(""));
  }
  const listed = fs.readFileSync(wordFile, "utf8").split("\n").filter(Boolean).map((line) => line.split("\t")[0]);
  for (const word of [...listed, "broda", "brode", "brodi", "brodo", "brodu"]) assert.ok(!seen.has(word), word);
  assert.equal(makeTwin("broda brode", CLL, wordList).twin, "broda brode");
});

test("a letter word fixes the first letter of the words that it names, and of no other", () => {
  for (let run = 0; run < 5; run++) {
    const [, gerku, , , , xekri, , , klama, , zdani] = wordsOf(twinOf("le gerku goi gy. cu xekri .i gy. klama le zdani", CLL).twin);
    assert.equal(gerku[0], "g");
    for (const word of [xekri, klama, zdani]) assert.notEqual(word[0], "g");
  }
});

test("one word gets one new word, and two words get two", () => {
  const [, first, , market, , again, , house] = wordsOf(twinOf("mi klama le zarci gi'e klama le zdani", CLL).twin);
  assert.equal(first, again);
  assert.equal(new Set([first, market, house]).size, 3);
});

test("a content word that delimits a quotation stays equal at both ends", () => {
  const { twin } = twinOf("mi klama zoi gerku. foo 12 bar .gerku.");
  const [, first, second] = /zoi (\S+)\. .* \.(\S+)\.$/.exec(twin);
  assert.equal(first, second);
  assert.notEqual(first, "gerku");
});

test("raw text keeps its length and the marks at its edges", () => {
  const { twin } = twinOf("mi cusku zoi gy. \"(foo, bar 12)!\" .gy.");
  assert.match(twin, / zoi gy\. "\(.{11}\)!" \.gy\.$/);
  assert.ok(!twin.includes("foo, bar 12"));
});

test("a word of a small class takes another shape", () => {
  const { twin, report } = twinOf("mi nitcu ny."), word = wordsOf(twin)[1];
  assert.equal(report.reshaped, 1);
  assert.equal(word[0], "n");
  assert.notEqual(shapeOf([...word]).signature, shapeOf([..."nitcu"]).signature);
});

test("a pipeline that divides a name gets no twin", () => {
  const text = "la .nikolas. cu klama", made = makeTwin(text, readings("cll", "bpfk"), wordList);
  assert.deepEqual(made.readings, readings("bpfk"));
  assert.deepEqual(made.report.leftOut, [{ pipeline: "lojban/cll", offsets: [[4, 11]] }]);
  assert.equal(checkTwin(text, made.twin, made.readings), null);
  assert.deepEqual(makeTwin(text, CLL, wordList).report.failure, { kind: "divided-name", offsets: [4, 11] });
});

// The first node of a tree that satisfies `wanted`.
function nodeWhere(tree, wanted) {
  const stack = [tree];
  while (stack.length) {
    const node = stack.pop();
    if (wanted(node)) return node;
    for (const child of node.children ?? []) stack.push(child);
  }
  assert.fail("no such node");
}

test("the comparison finds a planted difference of each level", () => {
  const text = "le atkuila poi mi viska cu vofli", [reading] = readings("experimental"), original = parseWith(reading, text), analysis = analyse(text, [original]);
  const { twin } = twinOf(text, [reading]), syntax = (result) => result.stages.find(({ name }) => name === "syntax");
  const levelOf = (change) => {
    const changed = structuredClone(parseWith(reading, twin));
    change(changed);
    return compareResults(original, changed, analysis)?.level;
  };
  assert.equal(levelOf(() => {}), undefined);
  assert.equal(levelOf((result) => { syntax(result).verdict = "ambiguous"; }), "syntax.verdict");
  assert.equal(levelOf((result) => { result.warnings[0].source[0]++; }), "warnings");
  assert.equal(levelOf((result) => { nodeWhere(syntax(result).tree, ({ rule }) => rule === "sumti").rule = "selbri"; }), "syntax.tree.rule");
  assert.equal(levelOf((result) => { nodeWhere(syntax(result).tree, ({ rule }) => rule === "sumti").tags = new Set(["Other"]); }), "syntax.tree.tags");
  assert.equal(levelOf((result) => { result.stages.find(({ name }) => name === "words").output[0].tags.add("OTHER"); }), "words.output.tags");
  assert.equal(levelOf((result) => {
    const parent = nodeWhere(syntax(result).tree, ({ children }) => children?.some(({ kind }) => kind === "elided"));
    parent.children = parent.children.filter(({ kind }) => kind !== "elided");
  }), "syntax.tree.children");
  assert.equal(levelOf((result) => { result.features = result.features.filter((_, index) => index); }), "features");
  assert.equal(levelOf((result) => { result.ok = false; }), "ok");
  assert.equal(levelOf((result) => { result.stages.pop(); }), "stages");
});

test("the check compares the kept characters, the delimiters and not the inside of raw text", () => {
  const text = "mi klama zoi gerku. foo bar .gerku.";
  assert.equal(checkTwin(text, "mi klama zoi gerku. a bcdef .gerku.", ALL), null);
  assert.notEqual(checkTwin(text, "mi klama zoi gerku. foo bar .gerki.", ALL), null);
  assert.equal(checkTwin(text, "do klama zoi gerku. foo bar .gerku.", ALL).level, "kept");
  assert.equal(checkTwin(text, "mi klama zoi gerku. foo bars .gerku.", ALL).level, "length");
});

test("a name never gets another shape, and the check counts the other words that do", () => {
  const report = {};
  assert.equal(checkTwin("mi klama gi'e klama", "mi zarci gi'e zarci", CLL, report), null);
  assert.equal(report.reshaped, 1);
  assert.equal(checkTwin("la .djan. cu klama", "la .mark. cu klama", CLL).level.split(".")[0], "phonemes");
});

test("two runs give two twins", () => {
  const twins = [1, 2, 3].map(() => makeTwin("mi klama le zarci le zdani", CLL, wordList).twin);
  assert.ok(new Set(twins).size > 1);
});

test("a wrong expectation stops the tool", () => {
  const text = "mi klama le zarci";
  assert.equal(makeTwin(text, [caseOf("a.b", text)], wordList).report.result, "twin");
  const { failure } = makeTwin(text, [caseOf("a.b", text, { verdict: "ambiguous" })], wordList).report;
  assert.deepEqual(failure, { kind: "expectation", pipeline: "lojban/cll", field: "verdict" });
});

test("a text without a content word is its own twin", () => {
  const text = "li ny. du li vo", { twin, report } = makeTwin(text, ALL, wordList);
  assert.equal(twin, text);
  assert.equal(report.result, "unchanged");
});

test("the commands write cases and reports without a word of the original", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-twin-"));
  try {
    const run = (...given) => spawnSync(process.execPath, [path.join(root, "tools", "twin.js"), ...given], { encoding: "utf8" });
    const file = (name, cases) => { fs.writeFileSync(path.join(folder, name), cases.map((entry) => `${JSON.stringify(entry)}\n`).join("")); return path.join(folder, name); };
    const accepted = caseOf("a.good", "mi klama le zarci", { reason: "It holds klama." });
    // The text has another verdict than this case expects, so it gets no twin.
    const hopeless = caseOf("a.bad", "mi pilno zoi gy. Qw Wq gy. klama", { verdict: "ambiguous" });
    const made = run("make", wordFile, file("cases.jsonl", [accepted, hopeless]));
    assert.equal(made.status, 1);
    // No draw can make one of these: a listed word is never drawn, and no
    // Lojban word holds the letters of the quotation.
    for (const word of ["klama", "zarci", "pilno", "Qw", "Wq"]) assert.ok(!(made.stdout + made.stderr).includes(word), word);
    const twins = made.stdout.trim().split("\n").map((line) => JSON.parse(line));
    assert.deepEqual(twins.map(({ id }) => id), ["a.good"]);
    assert.equal(made.stderr.trim().split("\n").map((line) => JSON.parse(line))[1].failure.kind, "expectation");
    const originals = file("originals.jsonl", [accepted]);
    assert.equal(run("check", originals, file("twins.jsonl", twins)).status, 0);
    const other = run("check", originals, file("other.jsonl", [{ ...twins[0], text: twins[0].text.replace("mi", "do") }]));
    assert.equal(other.status, 1);
    assert.equal(JSON.parse(other.stdout).level, "kept");
    const changed = run("check", originals, file("changed.jsonl", [{ ...twins[0], features: ["cbm"] }]));
    assert.equal(changed.status, 1);
    assert.deepEqual(JSON.parse(changed.stdout), { ids: ["a.good"], result: "different", level: "case", id: "a.good", member: "features" });
    assert.equal(run("make").status, 2);
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
