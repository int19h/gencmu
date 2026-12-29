import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { leadingNaiGroups, project } from "./corpus-outcome.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const run = (binary, args) => {
  const result = spawnSync(binary, args, { cwd: root, encoding: "utf8", timeout: 25_000 });
  assert.ifError(result.error);
  return result;
};

test("only new leading attitudinal groups can be removed", () => {
  const word = (image, ...tags) => ({ image, tags: new Set(tags) });
  const quote = word("zoi gy. (a b] .gy");
  const words = [word("lu", "LU"), word("ui", "UI", "Indicator"), word("nai", "NAI"), quote];
  assert.deepEqual(leadingNaiGroups("(lu ui nai zoi gy. (a b] .gy)", "(lu [ui nai] zoi gy. (a b] .gy)", words), [1]);
  assert.deepEqual(leadingNaiGroups("(lu ui nai zoi gy. (a b] .gy)", "(lu [ui nai] zoi gy. (a b] .gy)",
    [word("lu"), ...words.slice(1)]), []);
  assert.deepEqual(leadingNaiGroups("(lu ui nai zoi gy. (a b] .gy)", "([lu {ui nai}] zoi gy. (a b] .gy)", words), []);
});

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

function smallCorpus(context) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-select-"));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const row = { pipeline: "lojban/cll", text: "mi klama", expect: "accept",
    verdict: "unique", brackets: "(mi klama)", words: ["mi", "klama"] };
  const rows = [{ ...row, id: "first" }, { ...row, id: "longer", text: "mi klama vau" }, { ...row, id: "last" }];
  fs.writeFileSync(path.join(dir, "cases.jsonl"), rows.map(entry => JSON.stringify(entry)).join("\n") + "\n");
  const required = path.join(dir, "ids.txt");
  fs.writeFileSync(required, "longer\n");
  return { dir, required, args: ["tools/transition/corpus-compare.js", dir] };
}

test("a required case must survive the sampling step", context => {
  const { required, args } = smallCorpus(context);
  const result = run(process.execPath, [...args, "--step", "2", "--expect-ids", required]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing case longer in the selected sample/);
});

test("a second part cannot change the checkpoint selection", context => {
  const { dir, required, args } = smallCorpus(context);
  const checkpoint = path.join(dir, "checkpoint");
  const first = run(process.execPath, [...args, "--part", "1/2", "--checkpoint", checkpoint, "--expect-ids", required]);
  assert.equal(first.status, 0, first.stderr);
  const second = run(process.execPath, [...args, "--part", "2/2", "--checkpoint", checkpoint, "--max-chars", "8"]);
  assert.equal(second.status, 1);
  assert.match(second.stderr, /checkpoint inputs changed for .*run\.json/);
  assert.equal(fs.existsSync(path.join(checkpoint, "part-2-of-2.jsonl")), false);
});

test("a sample can use the full corpus acceptance list", context => {
  const { dir, args } = smallCorpus(context);
  const accepted = path.join(dir, "accepted.json");
  const entry = [{ comparison: "notation", field: "at", old: 5, new: 10 }];
  fs.writeFileSync(accepted, JSON.stringify({ longer: entry }));
  const sample = [...args, "--step", "2", "--accepted", accepted];
  const known = run(process.execPath, sample);
  assert.equal(known.status, 0, known.stderr);

  fs.writeFileSync(accepted, JSON.stringify({ absent: entry }));
  const missing = run(process.execPath, sample);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /stale accepted entry for missing case absent/);
});

test("the corpus comparison reports changed pins, a stale allowance and a missing case", context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-compare-"));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const cases = path.join(dir, "cases.jsonl");
  const accepted = path.join(dir, "accepted.json");
  const row = {
    id: "planted", pipeline: "lojban/cll", text: "mi klama", expect: "accept",
    verdict: "unique", brackets: "(mi [klama])", words: ["mi", "broda"],
  };
  fs.writeFileSync(cases, JSON.stringify(row) + "\n");
  fs.writeFileSync(accepted, JSON.stringify({
    planted: [{ comparison: "notation", field: "expect", old: "accept", new: "reject" }],
  }));
  const args = ["tools/transition/corpus-compare.js", dir];
  const checkpoint = path.join(dir, "checkpoint");
  const compare = [...args, "--accepted", accepted, "--workers", "2", "--checkpoint", checkpoint];
  const comparison = run(process.execPath, compare);
  assert.equal(comparison.status, 1, comparison.stderr);
  const diffs = comparison.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.ok(diffs.some(entry => entry.field === "words" && entry.comparison === "pin49"
    && entry.new[1] === "klama"), comparison.stdout);
  assert.ok(diffs.some(entry => entry.field === "brackets" && entry.comparison === "pin49"
    && entry.new === "(mi klama)"), comparison.stdout);
  assert.match(comparison.stderr, /stale accepted difference: planted notation expect/);

  fs.appendFileSync(path.join(checkpoint, "part-1-of-1.jsonl"), '{"interrupted":');
  fs.writeFileSync(accepted, JSON.stringify({ planted: diffs.map(({ comparison, field, old, new: current }) =>
    ({ comparison, field, old, new: current })) }));
  const resumed = run(process.execPath, compare);
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.equal(resumed.stdout, comparison.stdout);

  const ids = path.join(dir, "ids.txt");
  fs.writeFileSync(ids, "planted\nmissing\n");
  const missing = run(process.execPath, [...args, "--expect-ids", ids]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /missing case missing/);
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
