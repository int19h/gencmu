// Runs the cases of tests/tree-emission/pairs.json on the format 50 loader.
// tree-emission.test.js runs them under node --test. Run this file directly
// to print one line for each case, or for each case whose ID starts with ID:
//
//   node test/tree-emission.js --all|ID [--twins]
//   node test/tree-emission.js --transparency [ID]
//
// Without an argument it runs no case, because node --test starts each file
// in test/, this one too.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { GencmuError } from "../src/errors.js";
import { Loader50, BUNDLE_50 } from "../src/format50/loader.js";
import { resultRecord, decodeResult50 } from "../src/format50/result.js";
import { fnv1a64 } from "../src/hash.js";
import { isRefusal } from "../src/format50/refusals.js";
import { checkPendingGroup } from "../../../tools/tree-emission-pending.js";
import { withOracle, withPhases, failedPhase, oracleProblems, oracleTotals } from "./oracle.js";
import { twinChecks, twinTotals } from "./oracle-twins.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const fixtures = fileURLToPath(new URL("../../../tests/tree-emission/pairs.json", import.meta.url));
const decoder = new TextDecoder("utf-8", { fatal: true });
// The loader names a construct that it cannot handle yet with this phrase.
// Such an error never counts as the expected error of a case.
const UNSUPPORTED = /cannot yet/;
const CAUSES = JSON.parse(fs.readFileSync(fileURLToPath(new URL("./tree-emission-causes.json", import.meta.url)), "utf8"));

function failure(detail, view, firstDifference = detail) {
  return { status: "fail", detail, failure: view === undefined ? detail : detail + "\nview " + JSON.stringify(view), firstDifference };
}

function pathFailure(path, outcome) {
  const prefix = `${path} path: `;
  return { ...outcome, detail: prefix + outcome.detail,
    ...(outcome.failure !== undefined && { failure: prefix + outcome.failure, firstDifference: prefix + outcome.firstDifference }) };
}

function bundled(file) {
  // The reference names file is the pinned one, as the Node loaders map it.
  if (file === "data/unicode/unicode-names-reference.txt") file = "data/unicode/unicode-names.txt";
  try {
    return decoder.decode(fs.readFileSync(path.join(root, file)));
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

/** Each case of the fixture file with its identifier. */
export function treeEmissionCases() {
  const pairs = JSON.parse(fs.readFileSync(fixtures, "utf8"));
  const cases = [];
  for (const pair of pairs) {
    for (const kind of ["valid", "malformed"]) if (pair[kind]) cases.push({ id: `${pair.id}/${kind}`, pair, item: pair[kind] });
    (pair.controls ?? []).forEach((item, index) => cases.push({ id: `${pair.id}/control/${index}`, pair, item }));
  }
  return cases;
}

/** The document of a bundled pipeline of notation 50. */
function pipelineDocument(name) {
  return `grammars50/${name}/pipeline.md`;
}

/** The tokens that a case supplies, with the spans and sources of the fixture rules. */
function callerTokens(tokens) {
  let offset = 0;
  return tokens.map((token, index) => {
    const length = [...token.text].length;
    const made = { text: token.text, props: token.props, span: [index, index + 1], source: [offset, offset + length] };
    offset += length + 1;
    return made;
  });
}

function pointer(value, path) {
  if (path === "") return { found: true, value };
  let current = value;
  for (const raw of path.split("/").slice(1)) {
    const part = raw.replaceAll("~1", "/").replaceAll("~0", "~");
    if (current === null || typeof current !== "object" || !Object.hasOwn(current, part)) return { found: false };
    current = current[part];
  }
  return { found: true, value: current };
}

function matches(actual, expected) {
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length && expected.every((item, index) => matches(actual[index], item));
  }
  if (expected !== null && typeof expected === "object") {
    return actual !== null && typeof actual === "object" && !Array.isArray(actual) &&
      Object.entries(expected).every(([key, item]) => Object.hasOwn(actual, key) && matches(actual[key], item));
  }
  return actual === expected;
}

function checkAssertions(record, assertions, problems) {
  for (const assertion of assertions ?? []) {
    const at = pointer(record, assertion.path);
    const show = value => JSON.stringify(value);
    if ("equals" in assertion) {
      if (!at.found || show(at.value) !== show(assertion.equals)) problems.push(`${assertion.path}: expected ${show(assertion.equals)}, got ${at.found ? show(at.value) : "nothing"}`);
    } else if ("matches" in assertion) {
      if (!at.found || !matches(at.value, assertion.matches)) problems.push(`${assertion.path}: expected a match of ${show(assertion.matches)}, got ${at.found ? show(at.value) : "nothing"}`);
    } else if ("contains" in assertion) {
      if (!at.found || !Array.isArray(at.value) || !at.value.some(item => matches(item, assertion.contains))) problems.push(`${assertion.path}: no item matches ${show(assertion.contains)}`);
    } else if ("excludes" in assertion) {
      if (at.found && Array.isArray(at.value) && at.value.some(item => matches(item, assertion.excludes))) problems.push(`${assertion.path}: an item matches ${show(assertion.excludes)}`);
    } else if ("absent" in assertion) {
      if (at.found) problems.push(`${assertion.path}: expected no member, got ${show(at.value)}`);
    }
  }
}

function resolveReference(record, target) {
  const [stage, reading, id] = target;
  if (stage === -1) return record.input.tokens[id];
  const table = reading === 0 ? record.stages[stage].nodes : record.stages[stage].readings?.[reading - 1]?.nodes;
  return table?.find(node => node.id === id);
}

/** The document that a case reads, or undefined where it supplies none. */
function caseMarkdown(item) {
  // A case of a bundled pipeline reads its pipeline document, with the
  // lines of its overlay after the declarations of that document.
  if (item.pipeline) {
    const overlay = item.overlay ? ["", "```jbogenbau", ...item.overlay, "```", ""].join("\n") : "";
    return bundled(pipelineDocument(item.pipeline)) + overlay;
  }
  if (item.document) return item.document;
  return item.source && ["```jbogenbau", ...item.source, "```", ""].join("\n");
}

// The pending cases of plain documents share one loader, which builds the
// notation reader once. Each case has a document name of its own.
const pendingSources = new Map();
const pendingLoader = new Loader50(file => pendingSources.get(file) ?? bundled(file));

/**
 * A case of groups or tries, which the loader cannot load yet. The loader
 * refuses the document with a marked error, at the place and with the
 * message of the notation reader (tests/tree-emission/README.md, "Pending
 * feature").
 */
function pendingGroup({ id, item }) {
  const document = item.pipeline ? pipelineDocument(item.pipeline) : `${id}/pipeline.md`;
  const markdown = caseMarkdown(item);
  if (!item.pipeline) pendingSources.set(document, markdown);
  const loader = item.pipeline ? new Loader50(file => file === document ? markdown : bundled(file)) : pendingLoader;
  let refused = false;
  const read = () => {
    try {
      loader.pipeline(document);
    } catch (error) {
      refused = isRefusal(error);
      throw error;
    }
  };
  try {
    checkPendingGroup(markdown, document, { read, pending: item.pending });
  } catch (error) {
    if (error.code !== "ERR_ASSERTION") throw error;
    return failure(error.message);
  }
  return refused ? { status: "pending", detail: "the loader refuses groups and tries" } :
    failure("the error of the loader has no refusal mark");
}

/**
 * Runs one case.
 */
export function runCase({ id, item }) {
  const expect = item.expect;
  if (item.pending) return pendingGroup({ id, item });
  if (item.pipeline && bundled(pipelineDocument(item.pipeline)) === undefined) {
    return { status: "pending", detail: `the bundled pipeline ${item.pipeline} has no format 50 source yet` };
  }
  if (item.resultJson) {
    try {
      decodeResult50(item.resultJson);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return expect.outcome === "invalid-result" ? { status: "pass", detail: error.message } : failure(error.message);
    }
    return failure("the decoder accepted the result");
  }
  if (item.domJson) return runPath(id, item, expect, "supplied", item.domJson);
  const first = runPath(id, item, expect, "source");
  if (!item.domPaths || first.status !== "pass") return first;
  // The same case through an optional cache entry and a supplied DOM.
  const { json, cache, supplied } = item.domPaths;
  const cached = runPath(id, item, expect, "cache", json, cache);
  if (cached.status !== "pass") return pathFailure("cache", cached);
  const given = runPath(id, item, cache === "hit" ? expect : supplied, "supplied", json);
  if (given.status !== "pass") return pathFailure("supplied", given);
  for (const [path, other] of [["cache", cached], ["supplied", given]]) {
    if (first.dom && other.dom) {
      const source = JSON.stringify(first.dom), compared = JSON.stringify(other.dom);
      if (source !== compared) return failure("the DOM paths give different records", { source, [path]: compared });
    }
  }
  return first;
}

/**
 * Runs a case through one way of getting its DOM: its source, an optional
 * cache entry, or a supplied DOM.
 */
function runPath(id, item, expect, path, json, cache) {
  const sources = new Map();
  const document = item.pipeline ? pipelineDocument(item.pipeline) : "case/pipeline.md";
  sources.set(document, caseMarkdown(item) ?? "");
  const read = file => sources.get(file) ?? bundled(file);
  const causeKey = path === "supplied" && expect !== item.expect ? `${id}#supplied` : id;
  const loadFailure = error => {
    if (!(error instanceof GencmuError)) throw error;
    if (UNSUPPORTED.test(error.message)) return failure(`unsupported: ${error.message}`);
    if ((expect.outcome === "grammar" || expect.outcome === "invalid-dom") && expect.phase === "load") {
      const pattern = CAUSES[causeKey];
      if (pattern && new RegExp(pattern).test(error.message)) {
        // A source position counts from the first grammar line, and the
        // document adds the opening fence.
        if (expect.at && path !== "supplied") {
          const line = expect.at.line + (item.source ? 1 : 0);
          if (error.where?.line !== line || error.where?.column !== expect.at.column) {
            return failure(`the error is at ${error.where?.line}:${error.where?.column}, the case expects ${line}:${expect.at.column}: ${error.message}`);
          }
        }
        return { status: "pass", detail: error.message };
      }
      return failure(`the cause differs: ${error.message} (expected: ${expect.cause})`);
    }
    return failure(`load error: ${error.message}`);
  };
  let loader, pipeline, dom;
  try {
    loader = new Loader50(read);
    if (path === "cache") {
      loader.usePreparsed({
        format: 50, bootstrap: loader.bootstrapHash, unicode: loader.unicodeHash, properties: loader.propertiesHash,
        documents: { [document]: { hash: fnv1a64(sources.get(document)), dom: JSON.parse(json) } },
      });
    }
    if (path === "supplied") loader.supplyDom(document, json);
    if (item.document || path === "supplied" && !item.source) {
      dom = loader.documentDom(document, []);
    } else {
      pipeline = loader.pipeline(document);
      dom = loader.documentDom(document, []);
    }
  } catch (error) {
    return loadFailure(error);
  }
  if (path === "cache") {
    const hit = loader.cacheHits.includes(document);
    if (hit !== (cache === "hit")) return failure(`expected a cache ${cache}, got a ${hit ? "hit" : "miss"}`);
  }
  if (expect.phase === "load" && expect.outcome !== "dom") return failure("the document loaded");
  if (!pipeline) {
    if (expect.outcome !== "dom") return failure(`the document read, but the case expects ${expect.outcome}`);
    const problems = [];
    checkAssertions(dom, expect.assertions, problems);
    return problems.length ? failure(problems.join("; "), dom, problems[0]) : { status: "pass", detail: "", dom };
  }
  let result;
  const options = { ...(item.options ?? {}) };
  if (item.tokens) options.tokens = callerTokens(item.tokens);
  let checks;
  /** @type {import("../src/testing.js").PhaseEvent[]} */
  let events = [];
  try {
    ({ value: { value: result, checks }, events } = withPhases(() => withOracle(() => pipeline.parse(item.input, options))));
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    return failure(`parse error: ${error.kind}: ${error.message}`);
  }
  let record;
  try {
    record = resultRecord(result, { stageTrees: options.stageTrees });
  } catch (error) {
    return { status: "crash", detail: `crash at serialization: ${error.message}` };
  }
  // The chosen trees agree with the recognizer on the real bags.
  const problems = oracleProblems(checks);
  const outcome = result.ok ? "accept" : result.error.kind;
  if (outcome !== expect.outcome) problems.push(`expected ${expect.outcome}, got ${outcome}${result.error ? `: ${result.error.message}` : ""}`);
  // A refusal of a construct that the engine cannot handle yet is never the
  // expected error of a case, at load or in a parse.
  else if (outcome === "grammar" && UNSUPPORTED.test(result.error.message)) problems.push(`unsupported: ${result.error.message}`);
  if (outcome === "grammar" && expect.outcome === "grammar") {
    // The phase that failed, by the events that the engine reports. A
    // failure of the static answers of the invocation is a lowering one.
    const phase = failedPhase(events);
    const observed = phase === "specialization" ? "lowering" : phase;
    if (["lowering", "recognition", "publication"].includes(expect.phase) && observed !== expect.phase) {
      problems.push(`expected a ${expect.phase} error, got one in ${observed ?? "no phase"}`);
    }
    const where = /:(\d+):(\d+): /.exec(result.error.message);
    if (expect.at && path !== "supplied") {
      const line = expect.at.line + (item.source ? 1 : 0);
      if (!where || Number(where[1]) !== line || Number(where[2]) !== expect.at.column) {
        problems.push(`the error is at ${where ? `${where[1]}:${where[2]}` : "no position"}, the case expects ${line}:${expect.at.column}: ${result.error.message}`);
      }
    }
  }
  checkAssertions(record, expect.assertions, problems);
  if (expect.roundTrip) {
    try {
      const decoded = decodeResult50(JSON.stringify(record));
      checkAssertions(decoded, expect.assertions, problems);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      problems.push(`the decoder rejected the result: ${error.message}`);
    }
  }
  for (const reference of expect.references ?? []) {
    const at = pointer(record, reference.path);
    const target = resolveReference(record, reference.target);
    if (!at.found || target === undefined) problems.push(`${reference.path}: the reference does not resolve`);
  }
  return problems.length ? failure(problems.join("; "), record, problems[0]) : { status: "pass", detail: "", dom };
}

// A label before an optional, braces, or parentheses around more than one
// symbol. A label on parentheses around one symbol binds that symbol.
const COMPOUND_LABEL = /\$([a-z][a-z0-9_]*):(?=[[{]|\((?![^()\s]*\)))/g;

/**
 * The two copies of a grammar for the transparency comparison of compound
 * labels (docs/notation.md, "Ambiguity"). Both drop each condition, emission line and term that reads a
 * compound label of its rule. The second copy also drops the labels.
 * @param {string[]} source
 * @returns {[string[], string[]] | null} null when the grammar has no compound label
 */
export function transparencyCopies(source) {
  /** @type {string[][]} */
  const blocks = [];
  for (const line of source) {
    if (line.startsWith("%rule ") || line.startsWith("%const ") || !blocks.length) blocks.push([line]);
    else blocks[blocks.length - 1].push(line);
  }
  const kept = [];
  const plain = [];
  let found = false;
  for (const block of blocks) {
    const names = new Set();
    for (const line of block) {
      if (line.startsWith("%conditions") || line.startsWith("%emit")) continue;
      for (const match of line.matchAll(COMPOUND_LABEL)) names.add(match[1]);
    }
    if (names.size) found = true;
    const reads = (/** @type {string} */ line) => [...names].some(name => new RegExp(`\\$${name}(?![a-z0-9_])`).test(line.replace(COMPOUND_LABEL, "")));
    for (let line of block) {
      if ((line.startsWith("%conditions") || line.startsWith("%emit")) && reads(line)) continue;
      // A term that reads a label goes, and the body before it stays.
      const term = line.indexOf(" → ");
      if (term >= 0 && reads(line.slice(term))) line = line.slice(0, term);
      kept.push(line);
      plain.push(line.startsWith("%conditions") || line.startsWith("%emit") ? line : line.replace(COMPOUND_LABEL, ""));
    }
  }
  return found ? [kept, plain] : null;
}

/** The working bag of an occurrence, with private keys and payloads. */
export function bagDigest(node) {
  let bag;
  try {
    bag = node.bag();
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    return `error: ${error.message}`;
  }
  const show = value => value instanceof Set ? [...value].sort() : value instanceof Map ? [...value] : value;
  return bag.keys().map(key => {
    try {
      return [key, bag.hasValue(key) ? JSON.stringify(show(bag.value(key))) : "bare"];
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return [key, `error: ${error.message}`];
    }
  });
}

/** Each occurrence of a tree with its kind, rule, span, primary and bag. */
function treeDigest(root) {
  const lines = [];
  const visit = (node, depth) => {
    const primary = node.primary ? node.children.indexOf(node.primary) : null;
    lines.push(JSON.stringify([depth, node.kind, node.rule ?? node.terminal ?? null, node.span, primary,
      node.kind === "token" || node.kind === "rule" || node.kind === "splice" ? bagDigest(node) : null]));
    for (const child of node.children ?? []) visit(child, depth + 1);
  };
  if (root) visit(root, 0);
  return lines;
}

/** The verdict, result record and working bags of a grammar on a case. */
function observed(id, item, source) {
  const document = "case/pipeline.md";
  const text = ["```jbogenbau", ...source, "```", ""].join("\n");
  const loader = new Loader50(file => (file === document ? text : bundled(file)));
  const pipeline = loader.pipeline(document);
  const options = { ...(item.options ?? {}) };
  if (item.tokens) options.tokens = callerTokens(item.tokens);
  const result = pipeline.parse(item.input, options);
  let record;
  try {
    record = JSON.stringify(resultRecord(result, { stageTrees: options.stageTrees }));
  } catch (error) {
    throw new Error(`crash at serialization: ${error.message}`, { cause: error });
  }
  const trees = result.stages.map(stage => [treeDigest(stage.root), ...(stage.readings ?? []).map(treeDigest)]);
  return { verdict: result.ok ? "accept" : result.error.kind, record, trees: JSON.stringify(trees) };
}

export function transparencySources(item) {
  if (item.pending || !item.source || !["accept", "rejected", "ambiguous"].includes(item.expect?.outcome)) return null;
  return transparencyCopies(item.source);
}

export function transparencyDifference(key, labeled, unlabeled) {
  const prefix = `the ${key} differs: `;
  const detail = prefix + labeled.slice(0, 400) + " | " + unlabeled.slice(0, 400);
  const whole = prefix + labeled + " | " + unlabeled;
  return { status: "fail", detail, failure: whole, firstDifference: whole };
}

/**
 * The transparency comparison of compound labels for a case that a grammar
 * accepts or rejects: the copies with and without compound labels give the
 * same verdict, result record and working bags.
 * @returns {{status: "pass" | "fail", detail: string} | null} null where it does not apply
 */
export function transparencyCase({ id, item }, copies = transparencySources(item)) {
  if (!copies) return null;
  let labeled, unlabeled;
  try {
    labeled = observed(id, item, copies[0]);
    unlabeled = observed(id, item, copies[1]);
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    return failure(`a copy fails: ${error.message}`);
  }
  for (const key of ["verdict", "record", "trees"]) {
    if (labeled[key] !== unlabeled[key]) return transparencyDifference(key, labeled[key], unlabeled[key]);
  }
  return { status: "pass", detail: "" };
}

/**
 * The negated twins of the conditions of a case's own document, run with
 * the oracle (test/oracle-twins.js). A case that holds no text has none.
 */
export function fixtureTwins({ item }) {
  if (item.pending || item.resultJson || item.domJson || item.input === undefined && !item.tokens) return null;
  if (item.pipeline && bundled(pipelineDocument(item.pipeline)) === undefined) return null;
  const sources = new Map();
  const document = item.pipeline ? pipelineDocument(item.pipeline) : "case/pipeline.md";
  const markdown = caseMarkdown(item);
  if (!markdown) return null;
  sources.set(document, markdown);
  const read = file => sources.get(file) ?? bundled(file);
  const options = { ...(item.options ?? {}) };
  if (item.tokens) options.tokens = callerTokens(item.tokens);
  // A bundled pipeline's own document holds the overlay, whose conditions
  // the twins negate with those of the document.
  return twinChecks({ read, pipelinePath: document, own: [document], runs: [{ text: item.input ?? "", options }] });
}

if (process.argv.length > 2 && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // With --transparency, the run makes the transparency comparison instead.
  // With --twins, it also runs the negated twins of each case.
  const twins = process.argv.includes("--twins");
  const args = process.argv.slice(2).filter(arg => arg !== "--twins" && arg !== "--all");
  const transparency = args[0] === "--transparency";
  const only = args[transparency ? 1 : 0];
  const counts = { pass: 0, fail: 0, pending: 0, crash: 0 };
  for (const entry of treeEmissionCases()) {
    if (only && !entry.id.startsWith(only)) continue;
    const outcome = transparency ? transparencyCase(entry) : runCase(entry);
    if (!outcome) continue;
    counts[outcome.status]++;
    console.log(`${outcome.status}\t${entry.id}\t${outcome.detail.split("\n")[0].slice(0, 300)}`);
    if (!twins || transparency) continue;
    const stats = fixtureTwins(entry);
    if (stats?.twins) console.log(`twins\t${entry.id}\t${stats.twins}\t${stats.runs}\t${JSON.stringify(stats.outcomes)}\t${stats.problems.join("; ").replace(/\s+/g, " ").slice(0, 600)}`);
  }
  console.log(JSON.stringify(counts));
  console.log(JSON.stringify({ oracle: { checked: oracleTotals.checked, disagreements: oracleTotals.disagreements,
    higher: { checked: oracleTotals.higherChecked, refused: oracleTotals.higherRefused, undecided: oracleTotals.higherUndecided },
    refused: Object.fromEntries(oracleTotals.refused), undecided: Object.fromEntries(oracleTotals.undecided) } }));
  if (twins) console.log(JSON.stringify({ twins: twinTotals }));
}

export { BUNDLE_50, oracleTotals };
