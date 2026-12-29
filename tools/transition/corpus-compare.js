import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual as equal, parseArgs } from "node:util";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import * as api from "../../lib/js/src/node.js";
import { compareFields, fields, firstStage, leadingNaiGroups, project, wordsOf, wordStages } from "./corpus-outcome.js";

const root = fileURLToPath(new URL("../../", import.meta.url));
const file = fileURLToPath(import.meta.url);
const native = api.loaderForNotation(50);

function mainOptions() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      pipelines: { type: "string", default: "all" }, part: { type: "string", default: "1/1" },
      step: { type: "string", default: "1" }, "max-chars": { type: "string" },
      workers: { type: "string", default: "1" }, accepted: { type: "string" },
      "expect-ids": { type: "string" }, checkpoint: { type: "string" },
    },
  });
  if (!positionals.length) throw new Error("give one or more corpus folders");
  const integer = (value, option, minimum = 1) => {
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < minimum) {
      throw new Error(`${option} needs an integer of at least ${minimum}`);
    }
    return Number(value);
  };
  const part = /^([1-9]\d*)\/([1-9]\d*)$/.exec(values.part);
  if (!part) throw new Error("use --part K/N");
  const k = integer(part[1], "K"), n = integer(part[2], "N");
  if (k > n) throw new Error("part K must be at most N");
  const step = integer(values.step, "--step");
  const workers = integer(values.workers, "--workers");
  const max = values["max-chars"] === undefined ? Infinity : integer(values["max-chars"], "--max-chars", 0);
  return { ...values, folders: positionals, k, n, step, workers, max };
}

function readCases(folders) {
  const ids = new Map();
  for (const folder of folders) {
    const files = fs.readdirSync(folder).filter(name => name.endsWith(".jsonl")).sort();
    if (!files.length) throw new Error(`no corpus files in ${folder}`);
    for (const name of files) {
      const filename = path.join(folder, name);
      const text = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(filename));
      for (const [index, line] of text.split("\n").entries()) {
        if (!line.trim()) continue;
        const row = JSON.parse(line);
        const where = `${filename}:${index + 1}`;
        if (!row.id || typeof row.id !== "string" || typeof row.pipeline !== "string" || typeof row.text !== "string") {
          throw new Error(`invalid case at ${where}`);
        }
        if (ids.has(row.id)) throw new Error(`duplicate case ${row.id} at ${where}`);
        ids.set(row.id, row);
      }
    }
  }
  if (!ids.size) throw new Error("no corpus cases");
  return ids;
}

function readAccepted(filename, ids) {
  const result = new Map();
  if (!filename) return result;
  const list = JSON.parse(fs.readFileSync(filename, "utf8"));
  if (!list || Array.isArray(list) || typeof list !== "object") throw new Error("expected accepted differences by case ID");
  for (const [id, entries] of Object.entries(list)) {
    if (!ids.has(id)) throw new Error(`stale accepted entry for missing case ${id}`);
    if (!Array.isArray(entries) || !entries.length) throw new Error(`empty accepted entry for ${id}`);
    for (const entry of entries) {
      if (!entry || !["notation", "pin49"].includes(entry.comparison) || !fields.includes(entry.field)
          || !Object.hasOwn(entry, "old") || !Object.hasOwn(entry, "new")) {
        throw new Error(`invalid accepted difference for ${id}`);
      }
      const key = JSON.stringify([id, entry.comparison, entry.field]);
      if (result.has(key)) throw new Error(`duplicate accepted difference for ${id} ${entry.field}`);
      result.set(key, entry);
    }
  }
  return result;
}

function checkRun(directory, parts, sample) {
  // Pin the code and resources that ran, even for an uncommitted source edit.
  const sampleSignature = createHash("sha256").update(JSON.stringify(sample)).digest("hex");
  const hash = createHash("sha256").update(process.version);
  for (const directory of ["src", "data", "grammars", "grammars50"]) {
    const location = path.join(root, "lib/js", directory);
    const files = fs.readdirSync(location, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile())
      .map(entry => path.join(entry.parentPath, entry.name)).sort();
    for (const filename of files) hash.update(path.relative(root, filename) + "\0").update(fs.readFileSync(filename));
  }
  const engine = hash.update(fs.readFileSync(file))
    .update(fs.readFileSync(new URL("corpus-outcome.js", import.meta.url))).digest("hex");
  const contents = JSON.stringify({ sample: sampleSignature, parts, engine }) + "\n";
  const manifest = path.join(directory, "run.json");
  if (!fs.existsSync(manifest)) {
    // Publish a complete manifest once, even if several parts start together.
    const scratch = fs.mkdtempSync(path.join(directory, ".run-"));
    try {
      const draft = path.join(scratch, "run.json");
      fs.writeFileSync(draft, contents);
      try {
        fs.linkSync(draft, manifest);
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
    } finally {
      fs.rmSync(scratch, { recursive: true });
    }
  }
  if (fs.readFileSync(manifest, "utf8") !== contents) throw new Error(`checkpoint inputs changed for ${manifest}`);
}

function opensCheckpoint(directory, k, n, sample, rows) {
  if (!directory) return { completed: new Map(), save() {} };
  fs.mkdirSync(directory, { recursive: true });
  checkRun(directory, n, sample);
  const journal = path.join(directory, `part-${k}-of-${n}.jsonl`);
  if (!fs.existsSync(journal)) fs.writeFileSync(journal, "", { flag: "wx" });
  const bytes = fs.readFileSync(journal);
  const end = bytes.lastIndexOf(10) + 1;
  if (end !== bytes.length) fs.truncateSync(journal, end);
  const completed = new Map();
  const ids = new Set(rows.map(row => row.id));
  for (const line of bytes.subarray(0, end).toString().split("\n").slice(0, -1)) {
    const entry = JSON.parse(line);
    if (!ids.has(entry.id) || completed.has(entry.id) || !Array.isArray(entry.differences)) {
      throw new Error(`invalid checkpoint entry ${entry.id} in ${journal}`);
    }
    completed.set(entry.id, entry);
  }
  return {
    completed,
    save(entry) {
      fs.appendFileSync(journal, JSON.stringify(entry) + "\n");
      completed.set(entry.id, entry);
    },
  };
}

const loaders = new Map();
function getPipelines(name) {
  if (!loaders.has(name)) {
    loaders.set(name, [api.loadPipeline(name), native.loadPipeline(name)]);
  }
  return loaders.get(name);
}

const render49 = stage => stage.tree ? api.nodeBrackets(stage.tree, stage.input, { showElided: false }) : "";
const render50 = stage => stage.root ? native.nodeBrackets(stage.root, { showElided: false }) : "";
function compare(row) {
  const [pipeline49, pipeline50] = getPipelines(row.pipeline);
  const options = { features: row.features ?? [], withoutFeatures: row.withoutFeatures ?? [] };
  const result49 = pipeline49.parse(row.text, options);
  const result50 = pipeline50.parse(row.text, options);
  const old = project(result49, row.pipeline, render49);
  const current = project(result50, row.pipeline, render50);
  const pinDiffs = compareFields(row, row, old);
  const runDiffs = compareFields(row, old, current);
  let first = null;
  if (runDiffs.length) {
    // Keep complete roots to find the first changed rendering.
    const full = { ...options, stageTrees: "all" };
    first = firstStage(pipeline49.parse(row.text, full), pipeline50.parse(row.text, full), render49, render50);
  }
  const attach = (difference, comparison, firstStage) => ({
    id: row.id, pipeline: row.pipeline, ...difference, firstStage, comparison,
  });
  const differences = pinDiffs.map(difference => {
    const { field } = difference;
    const stage = field === "words" || field === "values" ? wordStages.get(row.pipeline)
      : field === "warnings" || field === "errors" ? difference.old?.[0]?.stage ?? difference.new?.[0]?.stage
      : old.stage ?? row.stage ?? result49.stages.at(-1)?.name;
    return attach(difference, "pin49", stage ?? null);
  });
  for (const difference of runDiffs) {
    const record = attach(difference, "notation", first);
    if (difference.field === "brackets" && typeof difference.old === "string"
        && typeof difference.new === "string" && equal(old.words, current.words) && row.pipeline.startsWith("lojban/")) {
      const groups = leadingNaiGroups(difference.old, difference.new, wordsOf(result49, row.pipeline));
      if (groups.length) record.leadingNai = groups;
    }
    differences.push(record);
  }
  const words = Object.hasOwn(row, "words");
  return {
    id: row.id, differences, words,
    imageMatch: words && equal(row.words, current.words),
    valueMatch: words && equal(row.values ?? row.words, current.values),
  };
}

function runWorker(rows, onResult) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(file);
    let index = 0;
    let pending;
    const send = () => {
      pending = rows[index++];
      worker.postMessage(pending ?? null);
    };
    worker.on("message", entry => {
      try {
        if (!pending || entry.id !== pending.id) throw new Error(`missing result for ${pending?.id}`);
        if (entry.failure) throw new Error(`${pending.id}: ${entry.failure}`);
        onResult(entry);
        send();
      } catch (error) {
        reject(error);
        void worker.terminate();
      }
    });
    worker.on("error", reject);
    worker.on("exit", code => {
      if (code || pending) reject(new Error(`worker stopped at ${pending?.id ?? "exit"} (status ${code})`));
      else resolve();
    });
    send();
  });
}

function report(rows, completed, accepted, counts) {
  let failed = false;
  for (const row of rows) {
    const entry = completed.get(row.id);
    const count = counts.get(row.pipeline);
    if (!entry) {
      failed = true;
      count.missing++;
      continue;
    }
    count.checked++;
    if (entry.words) count.words++;
    if (entry.imageMatch) count.images++;
    if (entry.valueMatch) count.values++;
    const runDiffs = entry.differences.filter(difference => difference.comparison === "notation");
    if (runDiffs.length) count.raw++;
    if (runDiffs.some(difference => !difference.leadingNai)) count.adjusted++;
    if (entry.differences.some(difference => difference.comparison === "pin49")) count.pin49++;
    for (const difference of entry.differences) {
      const key = JSON.stringify([row.id, difference.comparison, difference.field]);
      const approval = accepted.get(key);
      if (!approval || !equal(approval.old, difference.old) || !equal(approval.new, difference.new)) {
        failed = true;
        count.unaccepted++;
      } else accepted.delete(key);
      console.log(JSON.stringify(difference));
    }
  }
  for (const key of accepted.keys()) {
    const [id, comparison, field] = JSON.parse(key);
    console.error(`stale accepted difference: ${id} ${comparison} ${field}`);
    failed = true;
  }
  const columns = ["checked", "missing", "words", "images", "values", "raw", "adjusted", "pin49", "unaccepted"];
  console.error(["pipeline", ...columns, "support"].join("\t"));
  for (const [pipeline, count] of counts) {
    console.error([pipeline, ...columns.map(key => count[key]), count.support].join("\t"));
  }
  return failed;
}

async function main() {
  const options = mainOptions();
  const ids = readCases(options.folders);
  const pipelines = options.pipelines === "all" ? new Set([...ids.values()].map(row => row.pipeline))
    : new Set(options.pipelines.split(","));
  for (const name of pipelines) {
    if (!wordStages.has(name)) throw new Error(`no word rule for ${name}`);
    if (![...ids.values()].some(row => row.pipeline === name)) throw new Error(`no cases for ${name}`);
  }
  const old = new Set(api.bundledPipelines()), current = new Set(native.bundledPipelines());
  const counts = new Map([...pipelines].sort().map(name => [name, {
    checked: 0, missing: 0, words: 0, images: 0, values: 0, raw: 0, adjusted: 0, pin49: 0, unaccepted: 0,
    support: old.has(name) && current.has(name) ? "both" : old.has(name) ? "49 only" : current.has(name) ? "50 only" : "neither",
  }]));
  const sample = [...ids.values()].filter(row => pipelines.has(row.pipeline))
    .filter((row, index) => index % options.step === 0 && [...row.text].length <= options.max);
  const sampleIds = new Set(sample.map(row => row.id));
  if (options["expect-ids"]) {
    for (const id of fs.readFileSync(options["expect-ids"], "utf8").split(/\s+/).filter(Boolean)) {
      if (!sampleIds.has(id)) throw new Error(`missing case ${id} in the selected sample`);
    }
  }
  if (!sample.length) throw new Error("the selection has no cases");
  const rows = sample.filter((_, index) => index % options.n === options.k - 1);
  const partIds = new Set(rows.map(row => row.id));
  const accepted = readAccepted(options.accepted, ids);
  for (const key of accepted.keys()) {
    const [id] = JSON.parse(key);
    if (!partIds.has(id)) accepted.delete(key);
  }
  const journal = opensCheckpoint(options.checkpoint, options.k, options.n, sample, rows);
  const tasks = rows.filter(row => counts.get(row.pipeline).support === "both" && !journal.completed.has(row.id));
  const batches = Array.from({ length: Math.min(tasks.length, options.workers) }, () => []);
  tasks.forEach((row, index) => batches[index % batches.length].push(row));
  const outcomes = await Promise.allSettled(batches.map(batch => runWorker(batch, entry => {
    journal.save(entry);
    journal.completed.set(entry.id, entry);
  })));
  for (const result of outcomes) {
    if (result.status === "rejected") console.error(result.reason.message);
  }
  const failed = report(rows, journal.completed, accepted, counts);
  if (failed || outcomes.some(entry => entry.status === "rejected") || [...counts.values()].some(count => count.support !== "both")) {
    process.exitCode = 1;
  }
}

if (isMainThread) {
  await main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
} else {
  parentPort.on("message", row => {
    if (row === null) { parentPort.close(); return; }
    try {
      parentPort.postMessage(compare(row));
    } catch (error) {
      parentPort.postMessage({ id: row.id, failure: error.stack ?? String(error) });
    }
  });
}
