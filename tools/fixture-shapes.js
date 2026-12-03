// Shared fixture contracts. An object lists its required and optional members.
// All other members are errors. Rules describe combinations of members.
// Opaque payloads deliberately reach the library without a shape restriction.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { UnicodeTable } from "../lib/js/src/unicode.js";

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
const treeEmissionExpectation = object({
  outcome: choice("accept", "rejected", "ambiguous", "grammar", "dom", "invalid-dom", "invalid-result"),
}, {
  phase: choice("load", "lowering", "recognition", "publication", "decode"),
  cause: nonempty, at: object(coordinates), roundTrip: choice(true),
  assertions: caseList(treeEmissionAssertion), references: caseList(treeEmissionReference),
}, [
  together("phase", "cause"),
  (v) => ["grammar", "invalid-dom", "invalid-result"].includes(v.outcome) === has(v, "cause")
    ? [] : ["only error outcomes require phase and cause"],
  (v) => has(v, "at") && v.outcome !== "grammar"
    ? ["a source position requires a diagnostic that owns a position"] : [],
]);
const treeEmissionDomPaths = object({ json: string, cache: choice("hit", "miss") }, {
  supplied: treeEmissionExpectation,
}, [(v) => v.cache === "miss"
  ? v.supplied?.outcome === "invalid-dom" && v.supplied.phase === "load"
    ? [] : ["a cache miss needs a supplied DOM load error"]
  : has(v, "supplied") ? ["a cache hit uses the case expectation for the supplied DOM"] : [],
  (v) => v.supplied && ["assertions", "references", "roundTrip"].some((key) => has(v.supplied, key))
    ? ["a supplied DOM load error has no result"] : [],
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
  tokens: list(treeEmissionCaller), pending: nonempty,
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
  (v) => ["accept", "rejected", "ambiguous", "dom"].includes(v.valid.expect.outcome)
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
  const resultOutcome = ["accept", "rejected", "ambiguous"].includes(outcome);
  const compatible = parse
    ? resultOutcome || (outcome === "grammar" && phase !== "decode")
    : has(value, "document")
      ? outcome === "dom" || (outcome === "grammar" && phase === "load")
      : has(value, "domJson")
        ? outcome === "invalid-dom" && phase === "load"
        : outcome === "invalid-result" && phase === "decode";
  if (!compatible) return ["outcome or phase does not apply to the input"];

  const result = parse && (resultOutcome ||
    ["lowering", "recognition", "publication"].includes(phase));
  const problems = [];
  if (has(expect, "at") && !has(value, "source") && !has(value, "document")) {
    problems.push("a source position requires source or a document");
  }
  if (has(expect, "assertions") && !result && outcome !== "dom") problems.push("assertions need a result or DOM");
  if ((has(expect, "references") || has(expect, "roundTrip")) && !result) {
    problems.push("references and roundTrip need a result");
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
const sourceFile = (extension) => ({ pattern: new RegExp(`^[^/\\\\:\\x00]+\\.${extension}$`) });
const textManifest = object({ grammar_commit: { pattern: /^[0-9a-f]{40}$/ }, sources: caseList(object({
  id: string, title: string, url: string, fetched: { pattern: /^\d{4}-\d\d-\d\d$/ }, html: sourceFile("html"), html_sha256: digest,
  extracted: sourceFile("txt"), extracted_sha256: digest, location: either(object({ column: string, rows: list(positive) }),
    object({ chunk: string, paragraphs: list(positive) }, { heading: string })),
  variants: list(object({ name: string, changes: list(sourceChange), text_sha256: digest, cases: list(string, 1) })),
})) }, { audit_grammar_commit: { pattern: /^[0-9a-f]{40}$/ } });

// A directory's format applies to each member. Documentation is not a fixture.
// Text formats have their row rules below, next to the JSON descriptions.
export const fixtureShapes = {
  "tree-emission/prefix-requests.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), runs: caseList(object({
      input: nonempty, result: choice("ok", "rejected", "ambiguous", "grammar"),
    }, {route: string, both: boolean, detail: nonempty, matches: strings, publishedMatch: boolean, features: strings, warnings: strings})),
  }, {audit: boolean})), scalarStrings: true },
  "tree-emission/query-dependencies.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), input: string, marked: strings, independent: strings,
  })), scalarStrings: true },
  "tree-emission/ordinary-returns.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), tokens: strings, owner: nonempty, entry: natural, end: natural,
    returns: list(natural), failures: list(natural),
  })), scalarStrings: true },
  "tree-emission/unit-selection.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), runs: caseList(object({
      input: string, result: choice("ok", "rejected", "ambiguous", "grammar"),
    }, {detail: nonempty, tags: list(strings), features: strings, warnings: strings})),
  })), scalarStrings: true },
  "tree-emission/unit-offers.json": { shape: caseList(object({
    id: nonempty, tests: caseList(nonempty), masks: caseList(natural),
  })), scalarStrings: true },
  "tree-emission/unit-local-ranking.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), start: natural, target: nonempty, onlyQ: boolean, winners: list(strings, 2),
  }, { masks: list(list(natural), 2) })), scalarStrings: true },
  "tree-emission/unit-winning-proofs.json": { shape: caseList(object({
    id: nonempty, rules: caseList(string), tokens: caseList(caseList(nonempty)), lean: choice("greedy", "lazy", "none"), closes: strings,
  })), scalarStrings: true },
  "tree-emission/diagnostic-frontier.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), input: string, ok: boolean, trials: strings,
    diagnostics: list({tuple: [nonempty, natural, natural]}),
  }, {messages: strings, tags: list(strings), maxTraversals: natural, errorKind: choice("ambiguous","grammar")})), scalarStrings: true },
  "tree-emission/retained-child.json": { shape: object({
    id: nonempty, input: nonempty, lines: caseList(string), trials: strings,
    roles: caseList(object({owner: nonempty, bearer: nonempty, strict: nonempty}, {gate: nonempty})),
    warnings: caseList(object({code: nonempty, span: list(natural, 2), message: nonempty})),
  }), scalarStrings: true },
  "tree-emission/retained-returns.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), arm: natural, input: nonempty, trials: strings, warning: nonempty,
  }, {path: caseList(natural), warningError: nonempty})), scalarStrings: true },
  "tree-emission/retained-openings.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), roles: list(object({owner: nonempty, position: natural, bearer: nonempty, strict: nonempty})),
    runs: caseList(object({input: string, targets: strings})),
  })), scalarStrings: true },
  "tree-emission/word-view.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), input: nonempty, result: choice("ok", "rejected", "ambiguous"),
  })), scalarStrings: true },
  "tree-emission/result-format.json": { shape: object({
    grammar: caseList(string), cases: caseList(object({ input: string, ok: boolean, format: positive })), stored: record,
  }), scalarStrings: true },
  "tree-emission/unit-recognition.json": { shape: caseList(object({
    id: nonempty, lines: caseList(string), runs: caseList(object({ input: string, result: choice("accepted", "rejected", "growth", "refusal", "grammar") }, { allowRefusal: boolean, message: nonempty, erasures: natural, ...coordinates })),
  }, { refusalSite: nonempty })), scalarStrings: true },
  "tree-emission/unit-readers.json": { shape: caseList(object({ id: nonempty, lines: caseList(string) }, {
    documents: map(strings), ordinary: string, error: nonempty, phase: choice("specialization"), ...coordinates,
  }, [together("error", "line")])), scalarStrings: true },
  "tree-emission/eberban-joined-cases.jsonl": { format: "jsonl", scalarStrings: true, shape: object({
    id: nonempty, text: string, pipeline: choice("eberban/joined"), expect: choice("accept", "reject"),
    reason: nonempty, authority: nonempty,
  }, {
    errors: list(object({ code: nonempty })),
    episodes: list(object({ owner: choice("note", "quote"), fault: nonempty })),
  }) },
  "tree-emission/pairs.json": { shape: treeEmissionPairs, scalarStrings: true },
  "engine/*.json": { shape: engine },
  "notation/*.json": { shape: notation },
  "corpus/*.jsonl": { shape: corpus, format: "jsonl", scalarStrings: true },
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
  "cll-footnotes.json": { shape: object({ edition: string, index: object({ url: string, sha256: digest }), pages: map(page) }) },
  "unicode/property-digests.json": { shape: object({ unicode: string, algorithm: choice("fnv1a64"), scalars: positive, properties: map(hash) }) },
  "text-sources/manifest.json": { shape: textManifest,
    references: (v) => v.sources.flatMap((source) => [`text-sources/${source.html}`, `text-sources/${source.extracted}`]),
    audit: manifestProblems },
  "core.txt": { format: "text", rows: coreRows,
    audit: (text, context) => text.split(/\r\n|\r|\n/).filter(Boolean)
      .filter((id) => !context.corpus().has(id)).map((id) => `unknown corpus case ${id}`) },
  "quoted-allow.txt": { format: "text", rows: allowRows },
  "unicode/NormalizationTest.txt": { format: "text", rows: normalizationRows },
  "text-sources/*.html": { format: "text" },
  "text-sources/*.txt": { format: "text" },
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

// Hashes describe bytes, except for variant text, whose bytes are UTF-8.
// The context supplies files and corpus records without executing a case.
function manifestProblems(value, context) {
  const problems = [], corpus = context.corpus();
  const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
  for (const source of value.sources) {
    for (const field of ["html", "extracted"]) {
      const relative = `text-sources/${source[field]}`;
      if (!context.files.has(relative)) continue; // The reference check reports it.
      try {
        if (sha256(context.read(relative)) !== source[`${field}_sha256`]) problems.push(`${relative}: ${field}_sha256 differs from the file bytes`);
      } catch (error) { problems.push(`${relative}: cannot read the snapshot: ${error.message}`); }
    }
    for (const variant of source.variants) {
      const at = `${source.id}/${variant.name}`, texts = new Set();
      if (!variant.changes.length && variant.text_sha256 !== source.extracted_sha256) {
        problems.push(`${at}: an unchanged variant must use extracted_sha256`);
      }
      for (const id of variant.cases) {
        const records = corpus.get(id);
        if (!records) problems.push(`${at}: unknown corpus case ${id}`);
        else for (const text of records) texts.add(text);
      }
      if (texts.size > 1) problems.push(`${at}: the corpus cases must share one text`);
      for (const text of texts) if (sha256(text) !== variant.text_sha256) {
        problems.push(`${at}: text_sha256 differs from the corpus text`);
      }
    }
  }
  return problems;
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
