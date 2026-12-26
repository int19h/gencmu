import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { format50Cases } from "./format50-cases.js";

const listFile = new URL("./known-failing50.json", import.meta.url);
const digest = failure => createHash("sha256").update(failure, "utf8").digest("hex");
const string = value => typeof value === "string" && value.length > 0;
const header = "//";

function encode(list) {
  const keys = Object.keys(list).filter(name => name !== header).sort();
  return JSON.stringify(Object.fromEntries([[header, list[header]], ...keys.map(name => [name, list[name]])]), null, 2) + "\n";
}

export function parseKnown(text, cases) {
  const list = JSON.parse(text);
  assert.ok(list && !Array.isArray(list) && typeof list === "object" && string(list[header]),
    "the known list needs a header");
  for (const [name, entry] of Object.entries(list)) {
    if (name === header) continue;
    const declared = cases.get(name);
    assert.ok(declared, `${name}: known case is no longer declared`);
    assert.ok(!declared.pending, `${name}: pending case has a known entry`);
    assert.ok(entry && typeof entry === "object" && !Array.isArray(entry), `${name}: invalid known entry`);
    const keys = Object.keys(entry).join(",");
    assert.ok(keys === "failure" && string(entry.failure) ||
      keys === "summary,digest" && string(entry.summary) && typeof entry.digest === "string" &&
      /^[0-9a-f]{64}$/u.test(entry.digest), `${name}: invalid known entry`);
  }
  assert.equal(encode(list), text, "the known list must have sorted, unique titles and canonical formatting");
  return list;
}

export function outcomeEntry(outcome) {
  const { detail, failure } = outcome;
  assert.ok(string(detail) && string(failure), "missing failure evidence");
  return failure === detail ? { failure } : { summary: detail, digest: digest(failure) };
}

export function gateOutcome(outcome, entry) {
  const { status, detail, failure } = outcome;
  if (status === "crash") return { status: "fail", detail };
  if (status === "pending") return { status: "fail", detail: `unmarked pending result: ${detail}` };
  if (status === "pass") return entry
    ? { status: "fail", detail: "the case passed and its known entry must be removed" }
    : { status };
  if (status === "skip") return entry
    ? { status: "fail", detail: `a known case became a skip: ${detail}` }
    : { status, detail };
  assert.equal(status, "fail", "unknown case outcome");
  if (!entry || outcome.recordable === false) return { status, detail };
  assert.ok(string(failure), "missing failure evidence");
  const equal = Object.hasOwn(entry, "failure") ? entry.failure === failure
    : entry.digest === digest(failure) && entry.summary === detail;
  if (equal) {
    return { status: "todo", detail };
  }
  if (Object.hasOwn(entry, "digest") && entry.summary === detail) {
    return {
      status: "fail",
      detail: `known failure changed: ${detail}\nThe summary is equal and only the compared view differs.\n` +
        "Run node test/known50.js --show NAMES from lib/js on both revisions and compare the failure texts.",
    };
  }
  return { status: "fail", detail: `known failure changed: ${detail}\nentry: ${JSON.stringify(entry)}` };
}

let known;

export function registerKnown(name, outcome, visible = outcome.detail?.slice(0, 200)) {
  known ??= parseKnown(fs.readFileSync(listFile, "utf8"), format50Cases());
  const result = gateOutcome(outcome, Object.hasOwn(known, name) ? known[name] : undefined);
  if (result.status === "todo") test(name, { todo: visible }, () => {});
  else if (result.status === "skip") test(name, { skip: visible }, () => {});
  else test(name, () => assert.ok(result.status === "pass", `${name}: ${result.detail}`));
}

function requestedCases(text, cases) {
  const names = text.split(/\r?\n/u);
  if (names.at(-1) === "") names.pop();
  assert.ok(names.length > 0 && new Set(names).size === names.length, "use unique exact test titles");
  return names.map(name => {
    assert.ok(name && name === name.trim(), "use one exact title per line");
    const selected = cases.get(name);
    assert.ok(selected, `${name}: missing fixture`);
    assert.ok(!selected.pending, `${name}: a pending case cannot be selected`);
    return [name, selected];
  });
}

function replaceKnown(file, text) {
  const temporary = new URL(`./.known-failing50.${randomUUID()}.tmp`, file);
  try {
    fs.writeFileSync(temporary, text, { flag: "wx", mode: fs.statSync(file).mode & 0o777 });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

// --show reads exact titles and prints their full outcomes in request order.
// Review those outcomes before --update writes a selected delta to the list.
export function runKnownCommand(mode, namesText, file = listFile, cases = format50Cases()) {
  assert.ok(mode === "--show" || mode === "--update", "use --show NAMES or --update NAMES");
  assert.ok(process.env.SHARED50_LIMIT === undefined, "unset SHARED50_LIMIT before selecting cases");
  const before = fs.readFileSync(file, "utf8");
  const list = parseKnown(before, cases);
  const selected = requestedCases(namesText, cases);
  const outcomes = selected.map(([name, { run }]) => {
    const result = run();
    const { status, failure, detail } = result;
    assert.ok(status === "pass" || status === "fail" && result.recordable !== false,
      `${name}: ${status}: ${detail}`);
    if (status === "fail") assert.ok(string(failure) && string(detail), `${name}: missing failure evidence`);
    return [name, result];
  });
  if (mode === "--show") return outcomes.map(([name, result]) => ({
    name, status: result.status, failure: result.failure ?? null,
    firstDifference: result.firstDifference ?? (result.status === "fail" ? result.failure : null),
  }));
  for (const [name, result] of outcomes) {
    if (result.status === "pass") delete list[name];
    else list[name] = outcomeEntry(result);
  }
  const after = encode(list);
  parseKnown(after, cases);
  assert.equal(fs.readFileSync(file, "utf8"), before, "the known list changed during the selected run");
  if (after !== before) replaceKnown(file, after);
  return outcomes.map(([name, result]) => [name, result.status, result.failure ?? null]);
}

if (process.argv.length > 2 && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, names, ...rest] = process.argv.slice(2);
    assert.ok((mode === "--show" || mode === "--update") && names && !rest.length,
      "use node test/known50.js --show NAMES or --update NAMES");
    for (const row of runKnownCommand(mode, fs.readFileSync(names, "utf8"))) console.log(JSON.stringify(row));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
