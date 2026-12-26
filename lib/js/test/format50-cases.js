import assert from "node:assert/strict";
import { GencmuError } from "../src/errors.js";
import { sharedFiles, sharedOutcome, runSharedOutcome } from "./shared50.js";
import { treeEmissionCases, runCase, transparencyCase, transparencySources } from "./tree-emission.js";
import { endpointOutcome } from "./format50-demand-support.js";

export const PARTS = 6;
export const endpointTitle = "site of a substituted endpoint in a pattern comparison";
const handCases = [[endpointTitle, { file: "format50-demand.test.js", run: endpointOutcome }]];

function runCaseSafely(run) {
  try {
    return run();
  } catch (error) {
    const detail = `crash: ${error?.message ?? String(error)}`;
    if (error instanceof GencmuError) return { status: "fail", detail, failure: detail };
    return { status: "crash", detail };
  }
}

export function sharedCases(limit = Infinity) {
  return ["engine", "notation"].flatMap(family =>
    sharedFiles(family).slice(0, limit).map(file => [`shared ${family}/${file}`, {
      run: () => runCaseSafely(() => runSharedOutcome(sharedOutcome(family, file))),
    }]));
}

export function sharedPart(part, limit = Infinity) {
  return sharedCases(limit).filter((_, i) => i % PARTS === part - 1);
}

export function* treeCases() {
  for (const entry of treeEmissionCases()) {
    yield [`tree emission ${entry.id}`, {
      pending: Boolean(entry.item.pending), run: () => runCaseSafely(() => runCase(entry)),
    }];
    if (!entry.id.startsWith("compound-")) continue;
    const copies = transparencySources(entry.item);
    if (copies) yield [`transparency ${entry.id}`, {
      run: () => runCaseSafely(() => transparencyCase(entry, copies)),
    }];
  }
}

export function declaredHandCases(file) {
  return handCases.filter(([, entry]) => entry.file === file);
}

export function format50Cases() {
  const entries = [...sharedCases(), ...treeCases(), ...handCases];
  const cases = new Map(entries);
  assert.equal(cases.size, entries.length, "each format 50 case needs a unique title");
  return cases;
}
