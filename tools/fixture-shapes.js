// Shared fixture contracts. An object lists its required and optional members.
// All other members are errors. Rules describe combinations of members.
// Opaque payloads deliberately reach the library without a shape restriction.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { UnicodeTable } from "../lib/js/src/unicode.js";
import { fixtureMarkdown, hasPendingGroupHeader } from "./tree-emission-pending.js";
import { sourceProblems } from "./case-source.js";

const string = "string", boolean = "boolean", any = "any", record = "record";
const nonempty = { pattern: /\S/u };
const positive = "positive", natural = "natural";
const list = (item, min = 0) => ({ list: item, min });
const caseList = (item) => list(item, 1);
const object = (required, optional = {}, rules = []) => ({ required, optional, rules });
const map = (item) => ({ map: item });
const choice = (...values) => ({ choice: values });
const either = (...shapes) => ({ either: shapes });
const nullable = (shape) => either(shape, choice(null));
const strings = list(string), counts = list(positive, 1), pair = { tuple: [natural, natural] };
const has = (value, key) => Object.hasOwn(value, key);
const exactly = (...keys) => (value) => keys.filter((key) => has(value, key)).length === 1
  ? [] : [`supply exactly one of ${keys.join(", ")}`];
const together = (a, b) => (value) => has(value, a) === has(value, b) ? [] : [`${a} and ${b} must occur together`];
const position = object({ document: string }, { line: positive, column: positive });
const coordinates = { line: positive, column: positive };
const options = object({}, { features: strings, withoutFeatures: strings, until: { pattern: /./s }, elisionOnly: boolean });
const treeEmissionOptions = object({}, { ...options.optional, stageTrees: choice("compact", "all") });
const feature = object({ name: string, kind: choice("gate", "warning"), default: boolean });
const rejection = object({token:natural,source:pair,line:positive,column:positive,expected:list(object({terminal:string,rules:strings}))});
const warning = object({ stage: string, code: string, rule: string, span: pair, source: pair, message:string },{rejection});
const expectation = object({}, {
  result: {check:resultPatternProblems}, error: choice("grammar", "usage", "rejected", "reported", "ambiguous", "feature-conflict"), where: position, diagnostic: string, message: string,
  brackets: string, warnings: list(warning), features: list(feature), enabledFeatures: strings, bundledPipelines: strings,
}, [(v) => (has(v, "where") || has(v, "diagnostic") || has(v, "message")) && v.error !== "grammar"
  ? ["where, diagnostic and message require a grammar error"] : []]);
const parse = object({ expect: expectation }, { options });
const tokens = { check: tokenMembers };
const engine = object({}, {
  description: string, grammar: string, documents: map(string), pipelineDocument: string, pipeline: string,
  input: string, tokens, options, expect: expectation, parses: list(parse, 1),
  treeRendering: object({ aliases: strings, text: string, decodedError: string }),
}, [
  exactly("grammar", "documents", "pipeline"), together("documents", "pipelineDocument"),
  exactly("expect", "parses"),
  (v) => has(v, "parses") && has(v, "options") ? ["parses replaces options"] : [],
  // The main runners inspect token payloads and match result patterns.
]);
const notationError = object(coordinates, { message: string });
const notation = object({ document: string, expect: object({}, { dom: {check:domQueryPatternProblems}, error: notationError }, [exactly("dom", "error")]) },
  { description: string, cacheMisses: boolean }, [
    (v) => v.cacheMisses === true && !has(v.expect, "dom") ? ["cacheMisses requires a DOM expectation"] : [],
  ]);
const jsonPointer = { pattern: /^(?:\/(?:[^~/]|~[01])*)*$/u };
const memberPointer = { pattern: /^(?:\/(?:[^~/]|~[01])*)+$/u };
const treeEmissionAssertion = object({ path: jsonPointer }, {
  equals: any, matches: record, contains: record, excludes: record, absent: choice(true),
}, [exactly("equals", "matches", "contains", "excludes", "absent"),
  (v) => has(v, "absent") && !v.path ? ["absence requires a member pointer"] : []]);
const treeEmissionReference = object({
  path: memberPointer,
  target: { tuple: ["path-index", choice(0, 1, 2), natural] },
}, {}, [(v) => v.target[0] === -1 && v.target[1] !== 0 ? ["an origin reference uses reading zero"] : []]);
const treeEmissionNode = object({ span: pair }, { rule: nonempty, terminal: nonempty }, [
  exactly("rule", "terminal"),
]);
const treeEmissionEdge = object({ parent: treeEmissionNode, child: treeEmissionNode }, {
  relation: choice("descendant"),
});
const treeEmissionTree = object({ stage: natural, nodes: caseList(treeEmissionNode) }, {
  edges: caseList(treeEmissionEdge),
});
const treeEmissionProducer = object({ unit: natural, bar: natural });
const auditEvidence = new Map([
  ["usable-witness", ["clause"]],
  ["missing-neighbor-comparisons", ["clause"]],
  ["different-exports", ["clause", "key"]],
  ["uncertified-form", ["clause"]],
  ["open-end", ["clause"]],
  ["try-tier", ["producers", "consults"]],
  ["pending-forward-requirement", ["clause", "producer", "requirement"]],
  ["consumer-of-exclusion", ["clause", "emptied"]],
]);
const treeEmissionAudit = object({
  rule: nonempty, unit: natural, status: choice("certified", "listed"),
  reason: { choice: Array.from(auditEvidence.keys()) },
}, {
  clause: natural, producer: treeEmissionProducer,
  producers: caseList(treeEmissionProducer), consults: caseList(natural),
  requirement: nonempty, emptied: natural, key: nonempty,
}, [
  (v) => (v.status === "certified") === (v.reason === "usable-witness")
    ? [] : ["the audit reason must agree with its classification"],
  (v) => Object.keys(v).filter(key => !["rule", "unit", "status", "reason", ...auditEvidence.get(v.reason)].includes(key))
    .map(key => `audit reason ${v.reason} does not use ${key}`),
  (v) => !["try-tier", "pending-forward-requirement"].includes(v.reason) && !has(v, "clause")
    ? ["a clause classification needs its clause index"] : [],
  (v) => v.reason === "pending-forward-requirement" && (!has(v, "producer") || !has(v, "requirement"))
    ? ["a pending requirement needs its producer and name"] : [],
  (v) => v.reason === "consumer-of-exclusion" && !has(v, "emptied")
    ? ["a consumer entry needs the group that can become empty"] : [],
  (v) => v.reason === "different-exports" && !has(v, "key") ? ["an export difference needs its key"] : [],
  (v) => v.reason === "try-tier" ? tierAuditProblems(v) : [],
]);
const treeEmissionError = ["grammar", "invalid-dom", "invalid-result"];
const treeEmissionResults = ["accept", "rejected", "ambiguous", "reported"];
const treeEmissionExpectation = object({
  outcome: { choice: [...treeEmissionResults, ...treeEmissionError, "dom"] },
}, {
  phase: choice("load", "lowering", "recognition", "publication", "decode"),
  cause: nonempty, at: object(coordinates), roundTrip: choice(true),
  assertions: caseList(treeEmissionAssertion), references: caseList(treeEmissionReference),
  trees: caseList(treeEmissionTree), audit: caseList(treeEmissionAudit),
}, [
  (v) => treeEmissionError.includes(v.outcome)
    ? has(v, "phase") && has(v, "cause") ? [] : ["a negative case needs phase and cause"]
    : has(v, "phase") || has(v, "cause") ? ["only negative cases name phase and cause"] : [],
  (v) => has(v, "at") && v.outcome !== "grammar"
    ? ["a source position requires a diagnostic that owns a position"] : [],
  treeEmissionEvidenceProblems,
  (v) => auditClassificationProblems(v.audit ?? []),
]);
const treeEmissionDomPaths = object({ json: string, cache: choice("hit", "miss") }, {
  supplied: treeEmissionExpectation,
}, [(v) => v.cache === "miss"
  ? v.supplied?.outcome === "invalid-dom" && v.supplied.phase === "load"
    ? [] : ["a cache miss needs a supplied DOM load error"]
  : has(v, "supplied") ? ["a cache hit uses the case expectation for the supplied DOM"] : [],
]);
const treeEmissionCaller = object({ text: string, props: map(either(string, choice(true))) }, {}, [
  (v) => Object.entries(v.props).flatMap(([key, value]) => {
    if (key === "_Elided") return ["caller properties cannot include _Elided"];
    if (!treeEmissionCallerKey(key)) return [`invalid caller key ${JSON.stringify(key)}`];
    const stringKey = key === "value" || key === "image";
    return stringKey === (typeof value === "string") ? [] : [`invalid caller property ${key}`];
  }),
]);
const treeEmissionCase = object({ expect: treeEmissionExpectation }, {
  source: caseList(string), document: string, pipeline: nonempty, overlay: caseList(string),
  resultJson: string, domJson: string, domPaths: treeEmissionDomPaths, input: string, options: treeEmissionOptions,
  tokens: list(treeEmissionCaller),
  pending: choice("groups", "groups-preheader"),
}, [
  exactly("source", "document", "pipeline", "resultJson", "domJson"),
  (v) => has(v, "overlay") && !has(v, "pipeline") ? ["an overlay requires a bundled pipeline"] : [],
  (v) => (has(v, "source") || has(v, "pipeline")) === has(v, "input")
    ? [] : ["only source and pipeline cases require parse input"],
  (v) => (has(v, "tokens") || has(v, "options")) && !has(v, "input")
    ? ["tokens and options require parse input"] : [],
  (v) => v.tokens && [...v.tokens.map((token) => token.text).join(" ")].length > [...(v.input ?? "")].length
    ? ["caller token sources exceed the input text"] : [],
  (v) => has(v, "domPaths") && !has(v, "source") && !has(v, "document")
    ? ["alternate DOM paths require source or a document"] : [],
  (v) => has(v, "document") && v.domPaths?.cache === "hit" && v.expect.outcome !== "dom"
    ? ["a document cache hit requires a decoded DOM"] : [],
  (v) => has(v, "pending") && !hasPendingGroupHeader(fixtureMarkdown(v))
    ? ["a pending groups case needs a group or try header"] : [],
  treeEmissionOutcomeProblems,
]);
const treeEmissionPair = object({
  id: { pattern: /^[a-z][a-z0-9-]*$/ },
  description: nonempty,
  manuals: caseList(object({
    file: choice("docs/api.md", "docs/engine.md", "docs/notation.md", "docs/output.md"),
    heading: nonempty,
  })),
  valid: treeEmissionCase,
  malformed: treeEmissionCase,
}, { bundledSource: nonempty, controls: caseList(treeEmissionCase) }, [
  (v) => has(v, "bundledSource") && !has(v.valid, "pipeline") ? ["bundledSource requires a bundled pipeline"] : [],
  (v) => ["accept", "rejected", "ambiguous", "reported", "dom"].includes(v.valid.expect.outcome)
    ? [] : ["the valid case requires a valid grammar or document"],
  (v) => ["grammar", "invalid-dom", "invalid-result"].includes(v.malformed.expect.outcome)
    ? [] : ["the malformed case requires an invalid grammar, document or result"],
]);
const treeEmissionPairs = {
  ...caseList(treeEmissionPair),
  rules: [(pairs) => pairs.length === new Set(pairs.map((pair) => pair.id)).size ? [] : ["repeated pair id"]],
};

let callerUnicode;
function treeEmissionCallerKey(key) {
  if (!key.startsWith("_")) return /^(?!.*--)[A-Za-z][A-Za-z0-9_-]*$/u.test(key);
  callerUnicode ??= new UnicodeTable(
    readFileSync(new URL("../data/unicode/unicode.txt", import.meta.url), "utf8"),
    readFileSync(new URL("../data/unicode/unicode-properties.txt", import.meta.url), "utf8"),
  );
  return callerUnicode.canonicalTag(key) === key;
}

function treeEmissionOutcomeProblems(value) {
  const { expect } = value;
  const { outcome, phase } = expect;
  const parse = has(value, "source") || has(value, "pipeline");
  const resultOutcome = treeEmissionResults.includes(outcome);
  const compatible = parse
    ? resultOutcome || (outcome === "grammar" && phase !== "decode")
    : has(value, "document")
      ? outcome === "dom" || (outcome === "grammar" && phase === "load")
      : has(value, "domJson")
        ? outcome === "invalid-dom" && phase === "load"
        : outcome === "invalid-result" && phase === "decode";
  if (!compatible) return ["outcome or phase does not apply to the input"];

  return has(expect, "at") && !has(value, "source") && !has(value, "document")
    ? ["a source position requires source or a document"] : [];
}

function treeEmissionEvidenceProblems(expect) {
  const { outcome, phase } = expect;
  const resultOutcome = treeEmissionResults.includes(outcome);
  const result = resultOutcome || (outcome === "grammar" &&
    ["lowering", "recognition", "publication"].includes(phase));
  const problems = [];
  if (has(expect, "assertions") && !result && outcome !== "dom") problems.push("assertions need a result or DOM");
  if ((has(expect, "references") || has(expect, "roundTrip")) && !result) {
    problems.push("references and roundTrip need a result");
  }
  if (has(expect, "trees") && !["accept", "ambiguous", "reported"].includes(outcome)) {
    problems.push("tree expectations need a chosen or ambiguous reading");
  }
  if (has(expect, "audit") && !result) problems.push("audit expectations need a loaded pipeline");
  return problems;
}

function tierAuditProblems(entry) {
  if (entry.unit === 0) {
    return entry.producers?.every(producer => producer.unit === 0) &&
      new Set(entry.producers.map(producer => producer.bar)).size === entry.producers.length &&
      !has(entry, "consults")
      ? [] : ["the first tier lists its own producers"];
  }
  return entry.consults?.length === entry.unit &&
    entry.consults.every((tier, index) => tier === index) && !has(entry, "producers")
    ? [] : ["a later tier lists all earlier tiers in order"];
}

function auditClassificationProblems(entries) {
  const classifications = new Map();
  const notes = new Set();
  const problems = [];
  for (const entry of entries) {
    const { rule, unit, clause, reason, status, key, emptied, producer, requirement } = entry;
    const identity = JSON.stringify([rule, unit, clause]);
    if (reason !== "pending-forward-requirement") {
      const classification = JSON.stringify([reason, status]);
      const saved = classifications.get(identity);
      if (saved !== undefined && saved !== classification) {
        problems.push("an audit clause has one classification reason and status");
      }
      classifications.set(identity, classification);
    }
    const evidence = JSON.stringify([identity, reason, key, emptied, producer?.unit, producer?.bar, requirement]);
    if (notes.has(evidence)) problems.push("an audit entry appears more than once");
    notes.add(evidence);
  }
  for (const entry of entries) {
    if (entry.reason === "pending-forward-requirement" &&
        !classifications.has(JSON.stringify([entry.rule, entry.unit, entry.clause]))) {
      problems.push("a pending requirement needs its clause or tier classification");
    }
  }
  return problems;
}
const suppliedExpectation = object({}, { dom: record, error: object(coordinates), message: string }, [
  exactly("dom", "error"), (v) => has(v, "message") && !has(v, "error") ? ["message requires error"] : [],
]);
const suppliedNotation = object({ description: string, cases: caseList(object({
  id: string, description: string, aliases: list(object({ spelling: string, value: string, tags: strings })),
  document: string, expect: suppliedExpectation,
})) });
const bootstrapCase = object({ description: string, stage: nullable(string) }, {
  bootstrap: string, find: string, replace: string, line: nullable(positive), column: nullable(positive),
  at: { pattern: /./s }, context: string, message: string,
}, [exactly("bootstrap", "find"), together("find", "replace"), together("line", "column"),
  exactly("line", "at"), (v) => has(v, "at") && !has(v, "context") ? ["at requires context"] : [],
  (v) => (v.line === null) !== (v.column === null) ? ["line and column must both be null or both be numbers"] : [],
]);
const parameterStructure = object({ name: string }, {
  grammar: string, dom: any, argument: any, order: strings, instances: natural,
  cacheFallback: boolean, input: string, public: boolean,
}, [(v) => v.cacheFallback === true
  ? (has(v, "grammar") && has(v, "dom") && has(v, "input") ? [] : ["cacheFallback requires grammar, dom and input"])
  : exactly("grammar", "dom")(v),
(v) => v.public === true && (!has(v, "grammar") || !has(v, "order")) ? ["public requires grammar and order"] : [],
(v) => {
  const problems = [];
  if (v.public === true) {
    if (v.cacheFallback === true) problems.push("public forbids cacheFallback");
    for (const key of ["argument", "input"]) if (has(v, key)) problems.push(`public forbids ${key}`);
  }
  if (v.cacheFallback === true) {
    for (const key of ["argument", "order", "instances"]) if (has(v, key)) problems.push(`cacheFallback forbids ${key}`);
  } else if (has(v, "input")) problems.push("input requires cacheFallback");
  return problems;
}]);
const memo = object({ description: string, runs: caseList(object({ options: list(options, 1) }, {
  grammar: string, pipeline: string, inputs: list(tokens, 1), texts: list(string, 1),
}, [exactly("grammar", "pipeline"), exactly("inputs", "texts")])) });
const mutationPath = list(either(string, "path-index"), 1);
const mutant = object({ name: string, case: string, path: mutationPath }, {
  set: any, copy: mutationPath, keep: natural, remove: choice(true), append: any,
}, [exactly("set", "copy", "keep", "remove", "append"),
(v) => has(v, "remove") && typeof v.path.at(-1) !== "string" ? ["remove needs a member name at the end of path"] : []]);
const growthBounds = { nodesPerDepth: natural, slack: natural, maxCloseNodes: natural, maxCloseStates: natural, itemsPerUnit: natural };
const family = object({ case: string, strictCase: string }, {
  depths: counts, lengths: counts, ...growthBounds, equalsStrict: boolean, atMostStrict: boolean,
  overStrict: object({}, { itemsPercent: natural, itemsPercentPerUnit: natural, itemsSlack: natural, closeStatesPerUnit: natural }),
  strictBound: object({ closeStatesPerUnit: natural, closeStatesSlack: natural }),
  summaries: object({ perSquare: natural, slack: natural }), steps: object({ perCube: natural, slack: natural }),
}, [exactly("depths", "lengths"),
(v) => (has(v, "itemsPerUnit") || has(v, "nodesPerDepth")) && !has(v, "slack") ? ["a scaled bound requires slack"] : []]);
const families = Object.fromEntries([
  "familyOwnerChoice", "familyOwnerChoiceTags", "familyNestedCloses", "familyNestedAnchored", "familyNestedExtras",
  "familyIrrelevant", "familyPermittedExtras", "familyNullableCycle", "familySharedDoubleCloses",
  "familyUndemandedRankedSibling", "familyCallerScope", "familyImpossiblePrefix", "familyNestedTwoTerminals",
].map((name) => [name, family]));
const linearClose = object({ case: string, lengths: counts, maxCloseNodes: natural, maxCloseStates: natural, itemsPerUnit: natural, slack: natural });
const growth = object({ case: string, depths: counts, nodesPerDepth: natural, slack: natural, unusedCases: caseList(string) }, {
  rankedSibling: object({ case: string, depths: counts, maxCloseNodes: natural }),
  callerScope: linearClose, impossiblePrefix: linearClose, ...families,
});
const corpus = object({ id: string, text: string, pipeline: string, expect: choice("accept", "reject") }, {
  features: strings, withoutFeatures: strings, verdict: string, stage: string, at: natural,
  error: either(object({kind:choice("ambiguous"),reason:choice("tie","elision-only")}),object({kind:choice("reported")})),
  errors:list(object({code:string,at:natural},{stage:string}),1), warnings:list(object({stage:string,code:string,at:natural})),
  ties: { tuple: [{ pattern: /./s }] }, words: strings, brackets: string, seeded: choice("accept", "reject"), reason: string,
}, [(v) => {
  const problems = [];
  if (v.expect === "accept") {
    for (const key of ["verdict", "brackets"]) if (!has(v, key)) problems.push(`accept requires ${key}`);
    for (const key of ["stage", "at", "error", "ties"]) if (has(v, key)) problems.push(`accept forbids ${key}`);
  } else {
    if (!has(v, "stage")) problems.push("reject requires stage");
    if (has(v,"brackets")) problems.push("reject forbids brackets");
    if (v.error?.kind==="reported") {
      if (!["unique","resolved"].includes(v.verdict)) problems.push("reported requires a retained verdict");
      if (!v.errors?.length) problems.push("reported requires errors");
      if (v.at!==v.errors?.[0]?.at) problems.push("at must equal the first diagnostic position");
    } else {
      if (has(v,"verdict")) problems.push("reject forbids verdict");
      if(has(v,"at")&&has(v,"error"))problems.push("at and error cannot coexist");
    }
  }
  if(v.expect!=="reject"&&has(v,"errors"))problems.push("errors requires reject");
  if (has(v, "ties") && (v.error?.reason!=="tie" || v.ties[0] !== v.stage)) problems.push("ties must name stage");
  if (has(v, "seeded") && !has(v, "reason")) problems.push("seeded requires reason");
  return problems;
}]);
const location = object({ text: string, needle: string, line: nullable(positive), column: nullable(positive) }, {}, [
  (v) => (v.line === null) !== (v.column === null) ? ["line and column must both be null or both be numbers"] : [],
]);
const loadedOutcomes = either(string, strings);
const replacement = object({ description: string, find: either(string, strings), replace: either(string, strings), document: string, inputs: strings, expect: loadedOutcomes },
  { where: position }, [(v) => Array.isArray(v.expect) && v.expect.length !== v.inputs.length ? ["expect and inputs need equal lengths"] : [],
  (v) => has(v, "where") && typeof v.expect !== "string" ? ["where requires a load error"] : []]);
const digest = { pattern: /^[0-9a-f]{64}$/ }, hash = { pattern: /^[0-9a-f]{16}$/ };
const citation = object({ title: string }, { chapter: string, section: string, example: string, appendix: string });
const page = object({ sha256: digest, default: citation }, {
  anchors: map(citation), source: string, lines: positive,
  sections: list(object({ line: positive, title: string }, { section: string, appendix: string }, [exactly("section", "appendix")])),
  supports: list(object({ phrase: string, target: string, excerpt: string })),
}, [exactly("anchors", "source"), together("source", "lines"), together("source", "sections")]);
const sourceChange = object({}, { kind: string, description: string, before: string, after: string, count: positive }, [
  together("before", "after"),
  (v) => !has(v, "kind") && !has(v, "before") ? ["a change needs a kind or a replacement"] : [],
  (v) => has(v, "count") && !has(v, "before") ? ["count requires before and after"] : [],
]);
// The source records of texts by other people. The repository holds no copy of a source page.
const date = { pattern: /^\d{4}-\d\d-\d\d$/ }, address = { pattern: /^https:\/\/[^\s@]+$/ }, personName = { pattern: /^[^@]+$/ };
const excerptManifest = (id) => object({ excerpts: caseList(object({ id, url: address, cases: list(string, 1) }, {
  archive: address, date, fetched: date, place: string, author: personName, translator: personName, title: string, list: string, note: string, meant: string,
  marks: list(choice("no-merger", "soi-pair", "ce-ki-tau", "jboponei", "h-apostrophe", "dot-below", "jacu", "ajbo"), 1),
  changes: list(sourceChange, 1),
}, [(v) => has(v, "date") || has(v, "fetched") ? [] : ["an excerpt needs its date or the day of its download"]])) });

// The complete record: which source each corpus case has.
const caseSelector = object({ prefix: { pattern: /^[a-z0-9]+([.-][A-Za-z0-9-]+)*\.?$/ } }, { numbers: list(pair, 1) });
const sourceRecord = object({ sources: caseList(object({ id: { pattern: /^[a-z0-9]+(-[a-z0-9]+)*$/ }, kind: choice("collection", "work", "tests"), title: string }, {
  part_of: string, author: personName, translator: personName, collector: personName, url: address, archive: address, date: { pattern: /^\d{4}(-\d\d-\d\d)?$/ },
  cases: list(caseSelector, 1), records: { pattern: /^[a-z]+\.json$/ }, terms: string, changes: list(string, 1), note: string,
}, [(v) => has(v, "cases") && has(v, "records") ? ["supply cases or records, not both"] : []])) });

// A record of what one text means (tests/meanings/format.md).
// The member `undecided` says that no reader decided the value yet.
const undecided = choice(true);
const words = { pattern: /\S/ };
// No rule of the language fixes the target of these words, so a target is a guess.
const guessedWord = /^(?:ra|ru|go'[au]|d[ae]'[ue]|do'i)(?:\s*xi.*)?$/su;
// A pause dot or a space at the edge is not a part of a word or a target.
const looseEdge = /^[\s.]|[\s.]$/u;
const reference = object({ word: words, at: pair }, { to: pair, target: words, in: words, outside: words, none: words, undecided, guess: choice(true) }, [
  exactly("to", "outside", "none", "undecided"), together("to", "target"),
  (v) => has(v, "in") && !has(v, "to") ? ["in requires to"] : [],
  (v) => ["word", "target"].filter((key) => has(v, key) && looseEdge.test(v[key])).map((key) => `the ${key} begins or ends with a dot or a space`),
  (v) => has(v, "guess") === (guessedWord.test(v.word.toLowerCase().replaceAll(".", "")) && (has(v, "to") || has(v, "outside"))) ? []
    : [has(v, "guess") ? "guess belongs to a target that no rule fixes" : `the target of ${v.word} needs guess`],
]);
const compoundWord = { pattern: /^[a-z']{6,}$/ };
// Square brackets hold a generic word. A value from outside the words follows
// a colon, and the basis names where it comes from.
function bracketProblems(value) {
  const texts = [value.en, value.intended?.en, ...value.readings ?? [], ...(value.pipelines ?? []).map((item) => item.en)];
  const problems = [];
  let filled = false;
  for (const text of texts) {
    const rest = String(text ?? "").replace(/\[some(?:one|thing|where)(: [^[\]\s][^[\]]*)?\]/gi, (_, filler) => { filled ||= Boolean(filler); return ""; });
    if (/[[\]]/.test(rest)) problems.push("square brackets start with someone, something or somewhere");
  }
  if (filled && !(value.basis ?? []).some((basis) => ["context", "original", "translation"].includes(basis))) problems.push("a value in square brackets needs context, original or translation in basis");
  return problems;
}
const lojbanMeaning = object({ cases: caseList(words), text: words }, {
  part: pair, sense: choice("form", "random", "foreign"), en: words,
  intended: object({ en: words, change: words }, { text: words }), readings: caseList(words),
  pipelines: caseList(object({ pipelines: caseList(words), en: words })),
  refs: caseList(reference),
  notes: caseList(object({ about: choice("abstraction", "attitude", "connective", "context", "erasure", "grouping", "idiom", "math", "name", "negation", "place", "quantifier", "quote", "reference", "scope", "spelling", "tanru", "tense", "translation", "word"), note: words }, { word: compoundWord, parts: list(words, 2) }, [
    together("word", "parts"), (v) => has(v, "word") && v.about !== "word" ? ["word and parts belong in a note about word"] : [],
  ])),
  basis: caseList(choice("words", "context", "book", "collection", "translation", "original", "dictionary")),
  source: words, unsure: words, undecided,
}, [
  (v) => ["sense", "en", "intended", "notes", "unsure", "undecided"].some((key) => has(v, key)) ? [] : ["supply a meaning, a sense, a note, a question or undecided"],
  (v) => has(v, "undecided") && Object.keys(v).some((key) => !["cases", "text", "part", "undecided"].includes(key)) ? ["an undecided record has only its cases, text and part"] : [],
  (v) => has(v, "en") && ["form", "random", "foreign"].includes(v.sense) ? ["a text without a written meaning has no en"] : [],
  (v) => has(v, "sense") && has(v, "basis") ? ["a record with a sense has no basis"] : [],
  (v) => (v.notes ?? []).filter((note) => note.word && !v.text.toLowerCase().includes(note.word)).map((note) => `the text has no ${note.word}`),
  (v) => new Set((v.refs ?? []).map(({ at }) => at.join())).size === (v.refs ?? []).length ? [] : ["two references have the same at"],
  bracketProblems,
]);

// Eberban records name the values that predicates share.
const eberbanPlace = choice("E", "A", "O", "U");
const eberbanPredicateFields = ["apply", "property", "defaultA"];
const eberbanNameFields = [...eberbanPlace.choice, ...eberbanPredicateFields, "result"];
const eberbanLinks = ["from", "resume", "target"];
const referentName = { pattern: /^[xsupq][1-9][0-9]*$/ };
const scopeName = { pattern: /^[pqndcthmf][1-9][0-9]*$/ };
const eberbanPredicate = object({ word: words, at: pair }, {
  ...Object.fromEntries(eberbanPlace.choice.map((key) => [key, referentName])),
  ...Object.fromEntries(eberbanPredicateFields.map((key) => [key, { pattern: /^[pq][1-9][0-9]*$/ }])),
  ...Object.fromEntries(eberbanLinks.map((key) => [key, natural])),
  result: { pattern: /^q[1-9][0-9]*$/ },
  end: natural, in: scopeName, items: list(referentName), value: { pattern: /^-?\d+(?:\.\d+)?(?:e-?\d+)?$|^-?\d+:-?\d+$/ },
  open: choice(true), attempt: eberbanPlace, focus: words, modifier: words,
  role: choice("assign", "binder", "disable", "enable", "extract", "extractAll", "head", "inline",
    "missing", "modified", "namespace", "skip", "unassigned"),
}, [(v) => v.attempt && !has(v, v.attempt) ? [`attempt needs the place ${v.attempt}`] : []]);
const eberbanScope = object({
  kind: choice("body", "quote", "aside", "form", "claim", "bi", "zi", "de", "dei",
    "on", "oni", "onu", "oia", "o", "ohi", "an", "al", "ae", "ahu"),
  at: natural,
}, { in: scopeName, args: list(referentName), host: natural });
const eberbanMeaning = object({
  cases: caseList(words), text: string, en: words, predicates: list(eberbanPredicate),
  referents: map(either({ tuple: [natural, words] }, { tuple: [natural, words, scopeName] })),
  basis: caseList(words),
}, {
  scopes: map(eberbanScope), erased: list(pair), notes: list(object({ about: words, note: words })),
}, [eberbanMeaningProblems]);

const difference = (field, value) => object({ id: nonempty, field: choice(field), new: value });
const corpusDifferences = {
  ...list(object({ reason: nonempty, changes: caseList(either(
    difference("at", natural), difference("words", strings), difference("brackets", string),
  )) })),
  rules: [(groups) => {
    const seen = new Set(), problems = [];
    for (const { changes } of groups) for (const { id, field } of changes) {
      const key = JSON.stringify([id, field]);
      if (seen.has(key)) problems.push(`duplicate difference for ${id} ${field}`);
      seen.add(key);
    }
    return problems;
  }],
};

// A directory's format applies to each member. Documentation is not a fixture.
// Text formats have their row rules below, next to the JSON descriptions.
export const fixtureShapes = {
  "tree-emission/pairs.json": { shape: treeEmissionPairs, scalarStrings: true },
  "engine/*.json": { shape: engine },
  "notation/*.json": { shape: notation },
  "corpus/*.jsonl": { shape: corpus, format: "jsonl", scalarStrings: true },
  "corpus-extra/*.jsonl": { shape: corpus, format: "jsonl", scalarStrings: true, audit: extraCaseProblems },
  "parameters.json": { shape: caseList({ ...engine, required: { name: string } }) },
  "parameter-structure.json": { shape: caseList(parameterStructure) },
  "bootstrap-errors.json": { shape: object({ kind: string, document: string, cases: caseList(bootstrapCase) }) },
  "disk-names.json": { shape: caseList(object({ description: string, files: map(string), error: object({ document: string, ...coordinates }) })) },
  "dom-depth-source.json": { shape: caseList(object({ description: string, head: string, prefix: string, leaf: string, suffix: string, tail: string, atLimit: natural })) },
  "dom-depth.json": { shape: caseList(object({ description: string, dom: any, leaf: any, wrapper: any, atLimit: natural })) },
  "dom-malformed.json": { shape: caseList(object({ description: string, malformed: boolean }, {
    dom: any, rule: any, directive: any, unicode: string, code: string, message: string,
  }, [exactly("dom", "rule", "directive")])) },
  "growth.json": { shape: caseList(object({ description: string, pipeline: string, text: string, link: string, small: positive, large: positive, most: positive }, {}, [
    (v) => v.large > v.small ? [] : ["large must exceed small"],
  ])) },
  "notation-growth.json": { shape: caseList(object({ name: string, description: string, prefix: string, open: string, middle: string, close: string, suffix: string })) },
  "query-depth.json": { shape: caseList(object({ name: string, description: string, grammar: string, link: string, suffix: string, count: positive })) },
  "query-work.json": { shape: caseList(object({ name: string, description: string, head: string, item: string, joiner: string, tail: string, rule: string, text: string, count: positive, most: positive })) },
  "places.json": { shape: object({ description: string, positions: caseList(location), substitutions: caseList(object({ text: string, find: string, replace: string, places: natural, expect: nullable(string) })) }) },
  "recipe-diagnostics.json": { shape: object({ recipes: caseList(object({ source: string, at: string })), positions: caseList(object({ name: string, template: string })), ordinary: caseList(string) }) },
  "notation-shapes.json": { shape: object({ description: string, document: string, inputs: caseList(string), control: caseList(string), loads: map(loadedOutcomes), extraParts: caseList(replacement) }, {}, [
    (v) => v.control.length !== v.inputs.length || Object.values(v.loads).some((x) => Array.isArray(x) && x.length !== v.inputs.length)
      ? ["control and loaded outcomes need one entry per input"] : [],
  ]) },
  "notation-values.json": { shape: suppliedNotation },
  "json-keys.json": { shape: object({ grammar: string, cache: string,
    values: caseList(object({ description: string, json: string, expect: any })),
    bootstrap: caseList(object({ description: string, find: string, replace: string, loads: boolean }, { rustLoads: boolean, note: string })),
    preparsed: caseList(object({ description: string, find: string, replace: string }, {
      cached: boolean,
      rustCached: boolean, note: string, document: string, tags: strings, portable: boolean, sources: map(string), error: position, concurrent: boolean,
    }, [(v) => !has(v, "cached") && !has(v, "error") ? ["a cache case needs cached or error"] : []])),
  }) },
  "shared-memo.json": { shape: memo },
  "result-mutants.json": { shape: object({ mutants: list(mutant, 1) }, { description: string }), scalarStrings: true,
    references: (v) => v.mutants.map((m) => `engine/${m.case}`) },
  "without-elision-growth.json": { shape: growth,
    references: (v) => [v.case].concat(v.unusedCases.map((name) => `engine/${name}`),
      Object.values(v).filter((x) => x && typeof x === "object" && !Array.isArray(x))
        .flatMap((x) => x.strictCase ? [x.case, x.strictCase] : [x.case])) },
  "diagnostic-notation.json": { shape: caseList(object({ description: string, grammar: string, text: string, term: any }, { abbreviation: string })) },
  "playground-includes.json": { shape: caseList(object({ description: string, sources: map(string), documents: strings }, { stages: list(object({ name: string, documents: strings })) })) },
  "playground-names-paths.json": { shape: caseList(string) },
  "corpus-differences.json": { shape: corpusDifferences, scalarStrings: true,
    audit: (groups, context) => [...new Set(groups.flatMap(({ changes }) => changes.map(({ id }) => id)))]
      .filter((id) => !context.corpus().has(id)).map((id) => `unknown corpus case ${id}`) },
  "cll-footnotes.json": { shape: object({ edition: string, index: object({ url: string, sha256: digest }), pages: map(page) }) },
  "unicode/property-digests.json": { shape: object({ unicode: string, algorithm: choice("fnv1a64"), scalars: positive, properties: map(hash) }) },
  "text-sources/excerpts.json": { shape: excerptManifest({ pattern: /^(irc|mail|minutes|discord|nalvai|wiki|web)\.\d{3}(\.twin)?$/ }), audit: excerptProblems("real.") },
  "text-sources/literary.json": { shape: excerptManifest({ pattern: /^[a-z0-9-]+\.[a-z-]+$/ }), audit: excerptProblems("texts.") },
  "text-sources/borrowed.json": { shape: excerptManifest(string), audit: excerptProblems("") },
  "text-sources/sources.json": { shape: sourceRecord, audit: (value, context) => sourceProblems(value.sources, context.corpus().keys(),
    (name) => JSON.parse(context.read(`text-sources/${name}`)).excerpts) },
  "core.txt": { format: "text", rows: coreRows,
    audit: (text, context) => text.split(/\r\n|\r|\n/).filter(Boolean)
      .filter((id) => !context.main().has(id))
      .map((id) => context.extra().has(id) ? `the case ${id} is in the extra corpus, and this file names main cases only` : `unknown corpus case ${id}`) },
  "quoted-allow.txt": { format: "text", rows: allowRows },
  "twin-words.tsv": { format: "text", rows: wordRows },
  "unicode/NormalizationTest.txt": { format: "text", rows: normalizationRows },
  "meanings/*.jsonl": { shape: lojbanMeaning, format: "jsonl", scalarStrings: true, audit: lojbanMeaningProblems },
  "meanings/eberban.jsonl": { shape: eberbanMeaning, format: "jsonl", scalarStrings: true, auditRows: eberbanCoverageProblems },
  "meanings/format.md": { format: "text" },
  "meanings/format-eberban.md": { format: "text" },
};

function coreRows(text) {
  const seen = new Set(), problems = [];
  for (const [index, line] of text.split(/\r\n|\r|\n/).entries()) {
    if (!line) continue;
    if (!/^[^\s]+\.[^\s]+$/.test(line)) problems.push(`line ${index + 1}: expected a corpus case id`);
    if (seen.has(line)) problems.push(`line ${index + 1}: repeated corpus case id`);
    seen.add(line);
  }
  return problems;
}
// The word list of the twin tests: a word, a tab and its type in each line.
function wordRows(text) {
  const seen = new Set(), problems = [];
  for (const [index, line] of text.split(/\r\n|\r|\n/).entries()) {
    if (!line) continue;
    if (!/^[a-z']+\tgismu$/.test(line)) problems.push(`line ${index + 1}: expected a word, a tab and the type gismu`);
    if (seen.has(line)) problems.push(`line ${index + 1}: repeated word`);
    seen.add(line);
  }
  return problems;
}
// Quoted-text syntax is also used by the documentation tool. The checker
// supplies that parser without running its grammar or corpus checks.
function allowRows(text, parsers) { return parsers.readAllowList(text).problems; }
function normalizationRows(text) {
  const problems = [];
  for (const [index, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const line = raw.split("#", 1)[0].trim();
    if (!line || /^@Part[0-3]$/.test(line)) continue;
    const columns = line.split(";");
    if (columns.length !== 6 || columns[5].trim() || columns.slice(0, 5).some((column) => {
      if (!column.trim()) return true;
      return column.trim().split(/\s+/).some((hex) => !/^[0-9A-F]{4,6}$/.test(hex)
        || Number.parseInt(hex, 16) > 0x10ffff || (Number.parseInt(hex, 16) >= 0xd800 && Number.parseInt(hex, 16) <= 0xdfff));
    })) problems.push(`line ${index + 1}: expected five scalar-sequence columns and a final semicolon`);
  }
  return problems;
}

// Token fields are caller payloads. Their types remain the main runners' job,
// including intentional usage errors. Unknown members are always errors.
function tokenMembers(value) {
  if (!Array.isArray(value)) return ["expected an array of token objects"];
  const allowed = ["text", "tags", "span", "source", "value", "image", "before", "after", "errors", "warnings"];
  const pending = value.map((token, index) => [token, `[${index}]`]), problems = [];
  while (pending.length) {
    const [token, at] = pending.pop();
    if (token === null || typeof token !== "object" || Array.isArray(token)) {
      problems.push(`${at}: expected a token object`);
      continue;
    }
    for (const key of Object.keys(token)) if (!allowed.includes(key)) problems.push(`${at}: unknown token member ${key}`);
    for (const side of ["before", "after"]) if (Array.isArray(token[side])) {
      token[side].forEach((child, index) => pending.push([child, `${at}.${side}[${index}]`]));
    }
  }
  return problems;
}

// A case is in one corpus folder only. A case with a reason is a main case,
// and so is a case with `seeded`, which requires a reason.
function extraCaseProblems(value, context) {
  const problems = has(value, "reason") ? ["a case with a reason belongs in tests/corpus/"] : [];
  const main = context.main().get(value.id);
  if (main) problems.push(`the case ${value.id} is also in tests/${main}`);
  return problems;
}

// Offsets count code points, so the slices work on arrays of characters.
// An empty span, or one that leaves the text, has no slice.
function lojbanMeaningProblems(value, context) {
  const problems = [], corpus = context.corpus();
  const slice = (text, [start, end]) => {
    const points = Array.from(text);
    return start < end && end <= points.length ? points.slice(start, end).join("") : undefined;
  };
  for (const id of value.cases) {
    const texts = corpus.get(id);
    if (!texts) problems.push(`unknown corpus case ${id}`);
    else if (![...texts].some((text) => (value.part ? slice(text, value.part) : text) === value.text)) problems.push(`the text differs from the case ${id}`);
    else if (![...texts].some((text) => context.lojban().get(text)?.has(id))) problems.push(`the case ${id} is not a Lojban case`);
  }
  if (!value.part) for (const id of context.lojban().get(value.text) ?? []) {
    if (!value.cases.includes(id)) problems.push(`the case ${id} has the same text, and the record does not list it`);
  }
  if (has(value, "en") && value.cases.every((id) => context.rejected().has(id))) problems.push("all cases reject the text, so the record has no en");
  for (const reference of value.refs ?? []) {
    if (slice(value.text, reference.at) !== reference.word) problems.push(`no word ${reference.word} at ${reference.at.join("-")}`);
    if (!reference.to) continue;
    const texts = reference.in ? [...corpus.get(reference.in) ?? []] : [value.text];
    if (!texts.some((text) => slice(text, reference.to) === reference.target)) problems.push(`no target ${reference.target} at ${reference.to.join("-")}`);
  }
  return problems;
}

function eberbanMeaningProblems({ text, en, predicates, referents, scopes = {}, erased = [], notes = [] }) {
  const points = Array.from(text), problems = [];
  const byStart = new Map(predicates.map((p) => [p.at[0], p]));
  const namesOf = (p) => [...eberbanNameFields.filter((key) => has(p, key)).map((key) => p[key]), ...p.items ?? []];
  const usedNames = new Map(), usedScopes = new Set(), formal = new Set();
  const entryScopes = new Map(), firstInScope = new Map(), quoteOpeners = [];
  const ancestors = (name, at) => {
    const visible = new Set([undefined]);
    while (name !== undefined) {
      usedScopes.add(name);
      if (visible.has(name) || !has(scopes, name)) {
        problems.push(`${at}: invalid scope chain at ${name}`);
        break;
      }
      visible.add(name);
      name = scopes[name].in;
    }
    return visible;
  };
  const validSpan = ([start, end]) => start < end && end <= points.length;
  const occupied = ([start, end]) => predicates.some(({ at }) => start < at[1] && at[0] < end);
  const nonspace = (at) => /\S/u.test(points[at] ?? "");
  let previous = 0;
  for (const p of predicates) {
    const [start, end] = p.at;
    if (!validSpan(p.at) || points.slice(start, end).join("") !== p.word) problems.push(`no word ${p.word} at ${start}-${end}`);
    if (start < previous) problems.push(`predicate at ${start} overlaps an earlier entry or is out of text order`);
    previous = end;
    const word = p.word.toLowerCase().replace(/[-\u2010\r\n]/g, "");
    const isQuote = word === "ca";
    const isGroup = /^pe[aeiou]*(?:h[aeiou]+)*$/.test(word) && word !== "pei";
    if (isQuote) quoteOpeners.push(p);
    if ((isQuote || isGroup) && p.end === undefined) {
      problems.push(`missing phrase end for ${p.word} at ${start}`);
    }
    if (p.end !== undefined && (p.end < end || !nonspace(p.end - 1))) problems.push(`invalid phrase end for predicate at ${start}`);
    if (p.attempt && !notes.length) problems.push(`attempt at ${start} needs a note`);
    for (const key of eberbanLinks) {
      if (has(p, key) && !(p[key] < start && byStart.has(p[key]))) problems.push(`${key} at ${start} must point to an earlier predicate start`);
    }
    if (has(p, "from") && byStart.get(p.from)?.role !== "binder") problems.push(`from at ${start} must point to a binder`);
    const resumed = byStart.get(p.resume);
    if (resumed && eberbanPlace.choice.some((key) => has(p, key) && has(resumed, key) && p[key] !== resumed[key])) {
      problems.push(`resume at ${start} must keep the earlier places`);
    }
    const visible = ancestors(p.in, `predicate at ${start}`);
    entryScopes.set(p, visible);
    for (const name of visible) {
      if (name === undefined) continue;
      if (!firstInScope.has(name)) firstInScope.set(name, start);
      if (start < scopes[name].at) problems.push(`entry at ${start} starts before scope ${name}`);
    }
    for (const name of namesOf(p)) {
      usedNames.set(name, (usedNames.get(name) ?? 0) + 1);
      if (!has(referents, name)) problems.push(`undefined referent ${name} at ${start}`);
      else if (!visible.has(referents[name][2])) problems.push(`referent ${name} is out of scope at ${start}`);
    }
  }
  const quoteScopes = new Map(Object.entries(scopes).filter(([, scope]) => scope.kind === "quote")
    .map(([name, scope]) => [scope.at, name]));
  for (const opener of quoteOpeners) {
    const name = quoteScopes.get(opener.at[0]);
    for (const p of predicates) {
      const inside = name !== undefined && entryScopes.get(p).has(name);
      const between = opener.at[1] <= p.at[0] && p.at[0] < opener.end;
      if (inside && (p.end ?? p.at[1]) > opener.end) {
        problems.push(`quote ${name} at ${opener.at[0]} must reach the end of the entry at ${p.at[0]}`);
      } else if (inside !== between) {
        problems.push(`wrong quote membership for entry at ${p.at[0]} in quote at ${opener.at[0]}`);
      }
    }
  }
  previous = 0;
  for (const span of erased) {
    const [start, end] = span;
    if (!validSpan(span) || start < previous || !nonspace(start) || !nonspace(end - 1)
      || !/r[-\u2010]*[ai]$/i.test(points.slice(start, end).join("")) || occupied(span)) {
      problems.push(`invalid erased span ${span.join("-")}`);
    }
    previous = end;
  }
  for (const [name, [start, , scope]] of Object.entries(referents)) {
    if (!usedNames.has(name)) problems.push(`unused referent ${name}`);
    const entry = byStart.get(start);
    const bodyStart = scopes[name]?.kind === "body" && firstInScope.get(name) === start;
    if (!bodyStart && !(entry && namesOf(entry).includes(name))) problems.push(`referent ${name} is not introduced at ${start}`);
    ancestors(scope, `referent ${name}`);
  }
  for (const [name, scope] of Object.entries(scopes)) {
    const openers = { quote: ["ca"], aside: ["da"], claim: ["po", "a"], body: [], form: [] }[scope.kind] ?? [scope.kind];
    const startsWith = (word) => points.slice(scope.at, scope.at + word.length).join("").toLowerCase() === word;
    if (!scopeName.pattern.test(name) || !nonspace(scope.at) || openers.length && !openers.some(startsWith)) {
      problems.push(`invalid scope name or position for ${name}`);
    }
    for (const parent of ancestors(scope.in, `scope ${name}`)) {
      if (parent !== undefined && scope.at < scopes[parent].at) problems.push(`scope ${name} starts before scope ${parent}`);
    }
    if (scope.kind === "quote" && !quoteOpeners.includes(byStart.get(scope.at))) problems.push(`quote ${name} needs an opener at ${scope.at}`);
    for (const arg of scope.args ?? []) if (!has(referents, arg)) problems.push(`undefined argument ${arg} in ${name}`);
    if (scope.kind === "body") {
      if (!has(referents, name) || !/^[pq]/.test(name) || !scope.args || (name[0] === "q") !== (scope.args.length === 0)) {
        problems.push(`body ${name} must name a predicate or proposition with matching args`);
      }
      for (const arg of scope.args ?? []) formal.add(arg);
    }
    if (["aside", "de", "dei"].includes(scope.kind)) {
      usedScopes.add(name);
      const host = byStart.get(scope.host);
      const outsideEntry = nonspace(scope.host) && !occupied([scope.host, scope.host + 1]);
      if (!(scope.host < scope.at && (host ? host.in === scope.in : outsideEntry))) problems.push(`invalid host in ${name}`);
    } else if (has(scope, "host")) problems.push(`host requires an annotation scope in ${name}`);
  }
  for (const name of Object.keys(scopes)) if (!usedScopes.has(name)) problems.push(`unused scope ${name}`);
  const mentioned = new Set(en.match(/\b[xsupq]\d+\b/g));
  for (const name of mentioned) if (!usedNames.has(name)) problems.push(`unknown name ${name} in en`);
  for (const [name, count] of usedNames) {
    if (!mentioned.has(name) && !(formal.has(name) && count === 1)) problems.push(`missing name ${name} in en`);
  }
  for (const { note } of notes) for (const name of note.match(/\b[xsupqndcthmf]\d+\b/g) ?? []) {
    if (!usedNames.has(name) && !has(scopes, name)) problems.push(`unknown name ${name} in note`);
  }
  return problems;
}

function eberbanCoverageProblems(rows, context) {
  const cases = context.eberban();
  const order = new Map(Array.from(cases.keys(), (id, index) => [id, index]));
  const seen = new Set(), seenTexts = new Set(), problems = [];
  let previousRow = -1;
  for (const row of rows) {
    const first = order.get(row.cases[0]);
    if (first < previousRow) problems.push(`record for ${row.cases[0]} is out of corpus order`);
    if (first !== undefined) previousRow = first;
    let previousCase = -1;
    for (const id of row.cases) {
      const source = cases.get(id);
      if (!source) problems.push(`unknown Eberban corpus case ${id}`);
      else if (source.expect !== "accept") problems.push(`rejected case ${id} has a meaning record`);
      else if (source.text !== row.text) problems.push(`the text differs from the case ${id}`);
      if (seen.has(id)) problems.push(`repeated meaning case ${id}`);
      seen.add(id);
      const index = order.get(id);
      if (index < previousCase) problems.push(`case ${id} is out of corpus order in its record`);
      if (index !== undefined) previousCase = index;
    }
    if (seenTexts.has(row.text)) problems.push(`repeated meaning text for ${row.cases[0]}`);
    seenTexts.add(row.text);
  }
  return problems;
}

// Each excerpt lists its cases, and each case with the prefix has one excerpt.
// With a prefix, a case is the prefix, the excerpt id and the pipeline name.
// Without one, the excerpt id is the name of its one case.
function excerptProblems(prefix) {
  return (value, context) => {
    const pipeline = prefix ? /^\.(?!twin$)[a-z]+$/ : /^$/;
    const problems = [], corpus = context.corpus(), ids = new Set(), listed = new Set();
    for (const { id, cases } of value.excerpts) {
      if (ids.has(id)) problems.push(`${id}: repeated excerpt id`);
      ids.add(id);
      const texts = new Set();
      for (const name of cases) {
        if (!name.startsWith(prefix + id) || !pipeline.test(name.slice(prefix.length + id.length))) problems.push(`${id}: the case ${name} belongs to another excerpt`);
        if (!corpus.has(name)) problems.push(`${id}: unknown corpus case ${name}`);
        else for (const text of corpus.get(name)) texts.add(text);
        listed.add(name);
      }
      if (texts.size > 1) problems.push(`${id}: the corpus cases must share one text`);
    }
    if (prefix) for (const name of corpus.keys()) if (name.startsWith(prefix) && !listed.has(name)) problems.push(`no excerpt lists the corpus case ${name}`);
    return problems;
  };
}

// Result expectations are partial objects. New diagnostic fields still have
// known containers and member names, including nested rejection evidence.
function resultPatternProblems(value){
  const members={
    result:['format','ok','stages','tree','error','warnings'],
    stage:['name','verdict','witness','output','errors','warnings'],
    token:['text','value','image','tags','span','source','insertedBy','before','after','errors','warnings'],
    error:['kind','stage','feature','code','reason','token','source','line','column','expected','boundary','readings','witness','document','errors','warnings','message','chosen','completion'],
    diagnostic:['stage','code','rule','span','source','message','rejection'],
    rejection:['token','source','line','column','expected'],
  };
  const problems=[],pending=[{value,kind:'result',at:'result'}];
  while(pending.length){
    const {value,kind,at}=pending.pop();
    if(value===null&&kind==='error')continue;
    if(!value||typeof value!=='object'||Array.isArray(value)){problems.push(at+': expected an object');continue;}
    for(const [key,child]of Object.entries(value)){
      if(!members[kind].includes(key)){problems.push(at+': unknown member '+key);continue;}
      const childKind=key==='errors'||key==='warnings'?'diagnostic':kind==='result'&&key==='stages'?'stage':key==='output'||key==='before'||key==='after'?'token':null;
      if(childKind){
        if(!Array.isArray(child)){problems.push(at+'.'+key+': expected an array');continue;}
        child.forEach((value,index)=>pending.push({value,kind:childKind,at:at+'.'+key+'['+index+']'}));
      }else if(key==='error'&&kind==='result')pending.push({value:child,kind:'error',at:at+'.error'});
      else if(key==='rejection'&&kind==='diagnostic')pending.push({value:child,kind:'rejection',at:at+'.rejection'});
    }
  }
  return problems;
}

// DOM expectations stay partial. Body queries require their argument wrapper
// and permit a remainder at each outer edge. Malformed supplied DOMs
// remain opaque inputs to the libraries.
function domQueryPatternProblems(value){
  const problems=[],pending=[value];
  if(!value||typeof value!=='object'||Array.isArray(value))return ['expected a DOM object'];
  while(pending.length){
    const node=pending.pop();
    if(!node||typeof node!=='object')continue;
    if(node.method==='parse'&&has(node,'args')){
      if(!Array.isArray(node.args)||node.args.length!==1||!node.args[0]||typeof node.args[0]!=='object'||Object.keys(node.args[0]).some(key=>key!=='body')||!has(node.args[0],'body'))problems.push('parse requires one body argument');
      else{
        const body=node.args[0].body,work=[];
        if(!body||typeof body!=='object'||Array.isArray(body))problems.push('parse requires a body expression');
        if(body?.seq!==undefined){
          if(!Array.isArray(body.seq))problems.push('a body sequence requires an array');
          else body.seq.forEach((node,index)=>work.push({node,outer:(index===0||index===body.seq.length-1)&&body.seq.length>1}));
        }else work.push({node:body,outer:false});
        let remainders=0;
        while(work.length){
          const {node,outer}=work.pop();
          if(!node||typeof node!=='object')continue;
          if(has(node,'capture')&&has(node,'expr'))problems.push('a query body has no capture binder');
          if(has(node,'remainder')){
            if(!outer||node.remainder!==true||Object.keys(node).length!==1)problems.push('a remainder requires an outer query edge');
            remainders++;
          }else for(const child of Object.values(node))if(child&&typeof child==='object')for(const part of Array.isArray(child)?child:[child])work.push({node:part,outer:false});
        }
        if(remainders>2)problems.push('a query has at most one remainder at each outer edge');
      }
    }
    for(const child of Object.values(node))if(child&&typeof child==='object')for(const part of Array.isArray(child)?child:[child])pending.push(part);
  }
  return problems;
}
