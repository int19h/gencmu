import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { project } from "./corpus-outcome.js";
import { selectCases } from "./corpus-compare.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const run = (binary, args) => {
  const result = spawnSync(binary, args, { cwd: root, encoding: "utf8", timeout: 25_000 });
  assert.ifError(result.error);
  return result;
};

test("the shared projection checks both source ends at exhaustion", () => {
  const error = { kind: "rejected", stage: "syntax", token: 1, source: [5, 5] };
  const result = { ok: false, error, stages: [{ name: "syntax", input: [{ source: [3, 5] }] }] };
  assert.equal(project(result, "lojban/cll").at, 5);
  for (const source of [[0, 0], [5, 6]]) {
    assert.throws(() => project({ ...result, error: { ...error, source } }, "lojban/cll"),
      { message: `rejection at exhaustion has source ${JSON.stringify(source)}, expected [5,5]` });
  }
});

test("the shared projection rejects a position on an ambiguity", () => {
  const error = { kind: "ambiguous", stage: "syntax", reason: "tie" };
  const result = { ok: false, error, stages: [{ name: "syntax", verdict: "tie" }] };
  assert.equal(project(result, "lojban/cll").at, undefined);
  assert.throws(() => project({ ...result, error: { ...error, source: [0, 1] } }, "lojban/cll"),
    /ambiguity has source \[0,1\].*expected no position/);
});

const lojban = { pipeline: "lojban/cll", text: "mi klama", expect: "accept",
  verdict: "unique", brackets: "(mi klama)", words: ["mi", "klama"] };
const eberban = {
  id: "eberban.morphology.a-mia-n", pipeline: "eberban/refgram", text: "a mia-n",
  expect: "accept", verdict: "unique", words: ["a", "mian"], brackets: "(a mian)",
  warnings: [{ stage: "forms", code: "hyphen-misplaced", at: 5 }],
};
const nai = {
  id: "adhoc.camxes-exp.indicators.two-nai-after-attitudinal.experimental",
  pipeline: "lojban/experimental", text: "ui nai nai mi klama", expect: "accept",
  verdict: "unique", words: ["ui", "nai", "nai", "mi", "klama"], brackets: "([ui nai nai] [mi klama])",
};

function smallCorpus(context, rows) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-compare-"));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "cases.jsonl");
  const accepted = path.join(dir, "accepted.json");
  const write = rows => fs.writeFileSync(file, rows.map(row => JSON.stringify(row)).join("\n") + "\n");
  write(rows);
  return {
    dir, write,
    compare: (args = [], approvals = []) => run(process.execPath, [
      "tools/transition/corpus-compare.js", dir, ...args, ...approvals,
    ]),
    approve: (...changes) => {
      fs.writeFileSync(accepted, JSON.stringify(changes.length ? [{ reason: "Test approval", changes }] : []));
      return ["--accepted", accepted];
    },
  };
}

test("a sample validates the full list and the IDs before splitting into parts", context => {
  const first = { ...lojban, id: "first" }, longer = { ...lojban, id: "longer", text: "mi klama  " };
  const { dir, write, compare, approve } = smallCorpus(context, [first, longer, { ...lojban, id: "last" }]);
  const entry = { id: longer.id, field: "at", new: 10 };
  const sample = ["--step", "2"];
  const noPin = compare(sample, approve(entry));
  assert.equal(noPin.status, 1);
  assert.match(noPin.stderr, /accepted.json: missing format 49 pin for longer lojban\/cll at/);
  const change = { id: longer.id, field: "words", new: ["other"] };
  const known = compare(sample, approve(change));
  assert.equal(known.status, 0, known.stderr);
  const missing = compare(sample, approve({ ...change, id: "absent" }));
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /accepted.json: missing case absent/);
  const required = path.join(dir, "ids.txt");
  fs.writeFileSync(required, "longer\n");
  const excluded = compare([...sample, "--expect-ids", required]);
  assert.equal(excluded.status, 1);
  assert.match(excluded.stderr, /missing case longer in the selected sample/);
  const checkpoint = path.join(dir, "checkpoint");
  const part = compare(["--part", "1/2", "--checkpoint", checkpoint, "--expect-ids", required]);
  assert.equal(part.status, 0, part.stderr);
  const changed = compare(["--part", "2/2", "--checkpoint", checkpoint, "--max-chars", "8"]);
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /checkpoint inputs changed for .*run\.json/);
  assert.equal(fs.existsSync(path.join(checkpoint, "part-2-of-2.jsonl")), false);

  write([first, longer, longer]);
  const duplicate = compare(sample);
  assert.equal(duplicate.status, 1);
  assert.match(duplicate.stderr, /duplicate case longer/);
});

test("a resumed comparison reapplies both approved Eberban fields to the same raw differences", context => {
  const { dir, compare, approve } = smallCorpus(context, [eberban, { ...lojban, id: "plain" }]);
  const checkpoint = path.join(dir, "checkpoint");
  const part = ["--part", "1/2", "--checkpoint", checkpoint];
  const words = { id: eberban.id, field: "words", new: ["a", "mia-n"] };
  const brackets = { id: eberban.id, field: "brackets", new: "(a mia-n)" };
  const good = compare(part, approve(words, brackets));
  assert.equal(good.status, 0, good.stderr);
  const diffs = good.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.deepEqual(diffs.map(({ field, old, new: value }) => ({ field, old, new: value })), [
    { field: "words", old: eberban.words, new: words.new },
    { field: "brackets", old: eberban.brackets, new: brackets.new },
  ]);
  assert.ok(diffs.every(diff => diff.comparison === "notation" && diff.firstStage && diff.pipeline === eberban.pipeline));
  const journal = path.join(checkpoint, "part-1-of-2.jsonl");
  fs.appendFileSync(journal, '{"interrupted":');

  const omitted = compare(part, approve(words));
  assert.equal(omitted.status, 1);
  assert.match(omitted.stderr, /new: eberban.morphology.a-mia-n eberban\/refgram brackets.*expected "\(a mian\)", observed "\(a mia-n\)"/);
  assert.equal(omitted.stdout, good.stdout);
  assert.ok(fs.readFileSync(journal, "utf8").endsWith("\n"));

  const changed = compare(part, approve(words, { ...brackets, new: "(wrong)" }));
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /changed: .* brackets \(Test approval\) at stage .*expected "\(wrong\)", observed "\(a mia-n\)"/);
  assert.doesNotMatch(changed.stderr, /stale:/);
  assert.equal(changed.stdout, good.stdout);

  const equalPin = compare(part, approve({ ...words, new: eberban.words }, brackets));
  assert.equal(equalPin.status, 1);
  assert.match(equalPin.stderr, /approved value equals the format 49 pin for .* words/);

  const otherPart = compare(["--part", "2/2", "--checkpoint", checkpoint], approve(words, brackets));
  assert.equal(otherPart.status, 0, otherPart.stderr);
  assert.equal(otherPart.stdout, "");
  fs.copyFileSync(journal, path.join(checkpoint, "part-2-of-2.jsonl"));
  const wrongPart = compare(["--part", "2/2", "--checkpoint", checkpoint]);
  assert.equal(wrongPart.status, 1);
  assert.match(wrongPart.stderr, /invalid checkpoint entry .*part-2-of-2/);
});

test("stale fields, wrong nai brackets and planted pins fail", context => {
  const { compare, approve } = smallCorpus(context, [
    nai, { ...eberban, words: ["a", "planted"], brackets: "(a planted)" },
  ]);
  const comparison = compare(["--workers", "2"], approve(
    { id: nai.id, field: "brackets", new: "([ui {nai nai}] [mi klama])" },
    { id: nai.id, field: "words", new: ["ui", "nai", "mi", "klama"] },
    { id: eberban.id, field: "words", new: ["a", "mia-n"] },
    { id: eberban.id, field: "brackets", new: "(a mia-n)" },
  ));
  assert.equal(comparison.status, 1);
  assert.match(comparison.stderr, /changed: .* brackets .*observed "\(\[\{ui nai\} nai\] \[mi klama\]\)"/);
  assert.match(comparison.stderr, /stale: .* words \(Test approval\).*observed absent \(engines agree\)/);
  assert.match(comparison.stderr, /pin49: .* eberban\/refgram words .*observed \["a","mian"\]/);
  assert.match(comparison.stderr, /pin49: .* eberban\/refgram brackets .*observed "\(a mian\)"/);
  assert.equal(comparison.stderr.match(/A new difference can come/g)?.length, 1);
});

test("paired selection samples before omitting either one-sided direction", context => {
  const oldOnly = { ...lojban, id: "old", pipeline: "lojban/zantufa" };
  const newOnly = { ...lojban, id: "new", pipeline: "eberban/joined" };
  const rows = [{ ...lojban, id: "first" }, oldOnly, { ...lojban, id: "last" }, newOnly, { ...newOnly, id: "new-2" }];
  const ids = new Map(rows.map(row => [row.id, row]));
  const old = new Set([lojban.pipeline, oldOnly.pipeline]);
  const current = new Set([lojban.pipeline, newOnly.pipeline]);
  const log = context.mock.method(console, "error", () => {});
  const options = { pipelines: "paired", max: Infinity, step: 1, accepted: "custom.json" };
  const select = (step, accepted = new Map()) => selectCases(ids, { ...options, step }, accepted, old, current).sample.map(row => row.id);
  assert.deepEqual(select(1), ["first", "last"]);
  assert.deepEqual(log.mock.calls.map(({ arguments: args }) => args[0]), [
    "omitted lojban/zantufa (49 only): 1 sampled cases",
    "omitted eberban/joined (50 only): 2 sampled cases",
  ]);
  assert.deepEqual(select(2), ["first", "last"]);
  const approvals = new Map([["old", new Map([["words", { new: ["other"], reason: "Test approval" }]])]]);
  assert.throws(() => select(2, approvals), /custom.json: approval for one-sided pipeline \(49 only\): old/);

  const { compare, approve } = smallCorpus(context, rows.slice(0, 3));
  const strict = compare(["--step", "2"], approve({ id: "old", field: "words", new: ["other"] }));
  assert.equal(strict.status, 1);
  assert.match(strict.stderr, /lojban\/zantufa.*49 only/);
  assert.doesNotMatch(strict.stderr, /approval for one-sided/);
  const explicit = compare(["--pipelines", "lojban/cll"], approve({ id: "old", field: "words", new: ["other"] }));
  assert.equal(explicit.status, 0, explicit.stderr);
});

test("paired selection checks bundling and word rules only in the sample", context => {
  const row = { ...lojban, id: "plain" };
  for (const [pipeline, error] of [
    ["test/unbundled", /pipeline test\/unbundled is bundled by neither notation/],
    ["gencmu/jbogenbau", /no word rule for gencmu\/jbogenbau/],
  ]) {
    const { compare } = smallCorpus(context, [row, { ...row, id: "other", pipeline }]);
    const included = compare(["--pipelines", "paired"]);
    assert.equal(included.status, 1);
    assert.match(included.stderr, error);
    const skipped = compare(["--pipelines", "paired", "--step", "2"]);
    assert.equal(skipped.status, 0, skipped.stderr);
  }
  const { compare } = smallCorpus(context, [{ ...row, pipeline: "lojban/zantufa" }]);
  const empty = compare(["--pipelines", "paired"]);
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /selection has no cases/);
});

function runMeasurement(context, cpuOnly) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-measure-"));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const worker = path.join(dir, "worker");
  fs.writeFileSync(worker, `#!/usr/bin/env python3
import json, sys, time
def send(phase, **fields):
    print(json.dumps(dict(phase=phase, **fields)), flush=True)
def burn(seconds):
    deadline = time.process_time() + seconds
    while time.process_time() < deadline:
        pass
send("ready")
assert json.loads(sys.stdin.readline())["warm"] == "short"
burn(0.04)
send("loaded")
assert json.loads(sys.stdin.readline()) == "first"
time.sleep(0.35)
send("first-parsed")
assert json.loads(sys.stdin.readline()) == "collect"
send("collected")
assert json.loads(sys.stdin.readline()) == "parse"
candidate = sys.argv[2] == "50"
if ${cpuOnly ? "True" : "False"}:
    burn(0.16 if candidate else 0.04)
elif candidate:
    time.sleep(0.30)
send("parsed")
assert json.loads(sys.stdin.readline()) == "output"
send("output", outcome=dict(expect="accept", verdict="unique", brackets="a"))
`, { mode: 0o700 });
  const texts = path.join(dir, "texts.jsonl");
  fs.writeFileSync(texts, JSON.stringify({ id: "slow", pipeline: "test/a", text: "a", warm: "short",
    expect: "accept", verdict: "unique", brackets: "a" }) + "\n");
  return run("python3", ["tools/transition/measure.py", root, root, "javascript", texts,
    "--pairs", "1", "--base-worker", worker, "--candidate-worker", worker,
    "--wall-ratio", cpuOnly ? "2" : "100000", "--rss-ratio", "100", "--max-seconds", "0.25"]);
}

test("the measurement fails when a successful parse exceeds its limit", context => {
  const result = runMeasurement(context, false);
  assert.equal(result.status, 1, result.stderr);
  const records = result.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.ok(records.some(record => record.phase === "parse" && record.metric === "seconds" && record.excess));
  assert.match(result.stdout, /"pair": 1, "side": "candidate"/);
});

test("the driver measures three phases and applies processor limits to the warmed parse", context => {
  const result = runMeasurement(context, true);
  assert.equal(result.status, 1, result.stderr);
  const records = result.stdout.trim().split("\n").map(line => JSON.parse(line));
  const trial = records.find(record => record.side === "candidate");
  for (const phase of ["load", "first", "parse"]) {
    assert.ok(trial[phase].seconds > 0 && trial[phase].cpu_seconds >= 0 && trial[phase].rss_kib > 0);
  }
  const first = records.filter(record => record.phase === "first");
  assert.equal(first.length, 3);
  assert.ok(trial.first.seconds > 0.25 && first.every(record => record.limit === null && !record.excess));
  assert.ok(records.some(record => record.phase === "parse" && record.metric === "cpu_seconds" && record.excess));
});
