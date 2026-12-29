import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { leadingNaiGroups } from "./corpus-outcome.js";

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

test("the measurement fails when a successful parse exceeds its limit", context => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-measure-"));
  context.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const worker = path.join(dir, "worker");
  fs.writeFileSync(worker, `#!/usr/bin/env python3
import json, sys, time
def send(phase, **fields):
    print(json.dumps(dict(phase=phase, **fields)), flush=True)
send("ready")
sys.stdin.readline()
send("loaded")
assert json.loads(sys.stdin.readline()) == "parse"
if sys.argv[2] == "50":
    time.sleep(0.15)
send("parsed")
assert json.loads(sys.stdin.readline()) == "output"
send("output", outcome=dict(expect="accept", verdict="unique", brackets="a"))
`, { mode: 0o700 });
  const texts = path.join(dir, "texts.jsonl");
  fs.writeFileSync(texts, JSON.stringify({ id: "slow", pipeline: "test/a", text: "a",
    expect: "accept", verdict: "unique", brackets: "a" }) + "\n");
  const result = run("python3", ["tools/transition/measure.py", root, root, "javascript", texts,
    "--pairs", "1", "--base-worker", worker, "--candidate-worker", worker,
    "--wall-ratio", "100000", "--rss-ratio", "100", "--max-seconds", "0.1"]);
  assert.equal(result.status, 1, result.stderr);
  const records = result.stdout.trim().split("\n").map(line => JSON.parse(line));
  assert.ok(records.some(record => record.phase === "parse" && record.metric === "seconds" && record.excess));
  assert.match(result.stdout, /"pair": 1, "side": "candidate"/);
});
