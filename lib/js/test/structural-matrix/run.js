import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { Loader50 } from "../../src/format50/loader.js";
import { auditNotes50 } from "../../src/format50/audit.js";
import { isRefusal } from "../../src/format50/refusals.js";
import { GencmuError, runtimeErrorLocations } from "../../src/errors.js";
import { PatternMachine } from "../../src/patterns.js";
import { TreeIdentities } from "../../src/tree-identities.js";
import { fnv1a64 } from "../../src/pipeline.js";
import { hooks } from "../../src/testing.js";

const resources = new Map();
function bundled(path) {
  if (!resources.has(path)) {
    try {
      resources.set(path, readFileSync(new URL("../../" + path.replace("unicode-names-reference.txt", "unicode-names.txt"), import.meta.url), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      resources.set(path, undefined);
    }
  }
  return resources.get(path);
}

export function runner() {
  let documents = {};
  const read = path => documents[path] ?? bundled(path);
  const written = new Loader50(read);
  const supplied = new Loader50(read);
  const cached = new Loader50(read);
  let preceding;

  return function run(cell, mode) {
    // Adjacent phases often read the same document. Reuse the notation
    // bootstrap and clear per-document entries at the document boundary.
    if (cell.source !== preceding?.source || cell.documents !== preceding?.documents) {
      documents = { ...cell.documents, "p.md": cell.source };
      for (const loader of [written, supplied, cached]) {
        loader.documents.clear();
        for (const name of Object.keys(documents)) {
          loader.supplied.delete(name);
          loader.preparsed.delete(name);
        }
      }
      preceding = cell;
    }
    const phases = [];
    const oldPhase = hooks.phase50;
    const measure = cell.cost ? counter() : null;
    hooks.phase50 = event => {
      if (event.stage === "main" && event.edge === "exit" && event.failed) phases.push(event);
    };
    let loaded = false;
    try {
      if (mode === "dom") {
        for (const path of Object.keys(documents)) {
          if (!supplied.supplied.has(path)) supplied.supplyDom(path, JSON.stringify(written.documentDom(path, [], true)));
        }
      }
      if (mode === "cache") warm(cached, documents, written);
      const loader = mode === "dom" ? supplied : mode === "cache" ? cached : written;
      const pipeline = loader.pipeline("p.md");
      if (mode === "cache" && Object.keys(documents).some(path => !cached.cacheHits.includes(path))) return { result: "crash", phase: "binding", message: "the cache gave no entry" };
      loaded = true;
      if (cell.phase === "binding") {
        const definitions = cell.bindings?.map(name => {
          const rule = pipeline.stages.at(-1).probe.rules.get(name);
          return [name, rule?.alternatives.map(alternative => [alternative.at.line, alternative.at.column])];
        });
        return { result: "bound", ...(definitions && { definitions }) };
      }
      if (cell.phase === "audit") {
        const notes = auditNotes50(pipeline.stages.at(-1)).filter(note => note.kind === "class-reference")
          .map(note => ({ kind: note.kind, name: note.name ?? null, document: note.document, at: [note.line ?? null, note.column ?? null], use: note.use }));
        const star = cell.expected.star === undefined ? {} : { star: observe(pipeline.parse(cell.input, cell.options), phases).result };
        return { result: "audit", notes, ...star };
      }
      measure?.start();
      const result = observe(pipeline.parse(cell.input, cell.options), phases);
      return measure ? { ...result, counters: measure.read() } : result;
    } catch (error) {
      if (!(error instanceof GencmuError)) return { result: "crash", phase: loaded ? "parse" : "binding", message: error.message };
      return diagnostic(error, phases, loaded);
    } finally {
      measure?.stop();
      hooks.phase50 = oldPhase;
    }
  };
}

/**
 * Gives a loader a cache entry for each document of a cell, as the file of
 * a build holds it.
 */
function warm(loader, documents, written) {
  loader.cacheHits.length = 0;
  loader.documents.clear();
  loader.usePreparsed(JSON.parse(JSON.stringify({
    format: 50, bootstrap: loader.bootstrapHash, unicode: loader.unicodeHash, properties: loader.propertiesHash,
    documents: Object.fromEntries(Object.entries(documents).map(([path, text]) => [path, { hash: fnv1a64(text), dom: written.documentDom(path, [], true) }])),
  })));
}

function observe(result, phases) {
  if (result.error?.kind === "rejected") return { result: "reject" };
  if (result.error?.kind === "ambiguous") return { result: "tie", reason: result.error.reason };
  if (result.error?.kind === "reported") return { result: "reported", message: result.errors?.[0]?.message };
  if (!result.ok) return diagnostic(result.error, phases, true);
  const output = result.stages.at(-1)?.output;
  const first = output?.[0];
  return {
    result: "accept",
    ...(output && { output: output.length }),
    ...(first && { token: [first.props.value("value"), first.props.value("image")] }),
  };
}

function diagnostic(error, phases, loaded) {
  const event = phases[0];
  const message = error.message ?? "";
  const match = /(?:^|\s)([\w./-]+\.md):(\d+):(\d+):\s*(.*)$/u.exec(message);
  const place = error.where ?? runtimeErrorLocations.get(error) ?? error;
  const refused = isRefusal(error) || phases.some(phase => phase.refused);
  const normalized = match?.[4] ?? message;
  return {
    result: refused ? "refusal" : "error",
    phase: loaded ? event?.phase ?? "recognition" : "binding",
    message: /splic.*(?:pattern|target)|(?:pattern|target).*splic/iu.test(normalized) && !refused ? "splice" : normalized,
    document: match?.[1] ?? place.document ?? null,
    site: match ? [Number(match[2]), Number(match[3])] : [place.line ?? null, place.column ?? null],
  };
}

export function agrees(expected, actual) {
  return Object.entries(expected).every(([key, value]) => {
    if (key === "message" && typeof value === "object") return new RegExp(value.pattern, "u").test(actual.message ?? "");
    if (key === "notes") {
      return value.length === actual.notes?.length && value.every(note => actual.notes.some(other => agrees(note, other)));
    }
    return isDeepStrictEqual(actual[key], value);
  });
}

function counter() {
  const compile = PatternMachine.prototype.compile;
  const node = PatternMachine.prototype.node;
  const identity = TreeIdentities.prototype.rule;
  const counted = { prepare: 0, node: 0, identity: 0 };
  return {
    start() {
      PatternMachine.prototype.compile = function (pattern, anchor) {
        counted.prepare++;
        return compile.call(this, pattern, anchor);
      };
      PatternMachine.prototype.node = function (name, children, leaf, tags, value, typed, source) {
        counted.node++;
        return node.call(this, name, children, leaf, tags, value, typed, source);
      };
      TreeIdentities.prototype.rule = function (name, children) {
        counted.identity++;
        return identity.call(this, name, children);
      };
    },
    read: () => counted,
    stop() {
      PatternMachine.prototype.compile = compile;
      PatternMachine.prototype.node = node;
      TreeIdentities.prototype.rule = identity;
    },
  };
}
