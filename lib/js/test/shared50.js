// Runs the shared cases of tests/engine and tests/notation on the format 50
// loader. The translator of tools/translate-shared-cases.js gives each case
// its format 50 source and its expectation. The files shared50-N.test.js run
// them under node --test. Run this file directly to print one line for each
// case:
//
//   node test/shared50.js engine|notation [START [COUNT]] [--twins]
//
// Without an argument it runs no case, because node --test starts each file
// in test/, this one too.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { GencmuError } from "../src/errors.js";
import { Loader50 } from "../src/format50/loader.js";
import { isRefusal } from "../src/format50/refusals.js";
import { loaderForNotation } from "../src/node.js";
import { validPipelineName } from "../src/resources.js";
import { propsJson, resultRecord } from "../src/format50/result.js";
import { nodeBrackets50 } from "../src/format50/render.js";
import { satellitesOf, unitFace } from "../src/format50/faces.js";
import { matches } from "./shared.js";
import { withOracle, withPhases, failedPhase, oracleProblems, oracleTotals } from "./oracle.js";
import { twinChecks, twinTotals } from "./oracle-twins.js";
import { translateSharedCase } from "../../../tools/translate-shared-cases.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const testsRoot = fileURLToPath(new URL("../../../tests/", import.meta.url));
const decoder = new TextDecoder("utf-8", { fatal: true });
const UNSUPPORTED = /cannot yet/;

function bundled(file) {
  try {
    return decoder.decode(fs.readFileSync(path.join(root, file)));
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
}

/**
 * The documents of a case under the names that the loader reads. An
 * include of ../grammars/ reaches the bundled sources of format 50,
 * unless the case has documents of its own under grammars/.
 * @param {any} fixture
 * @returns {Map<string, string>}
 */
function caseDocuments(fixture) {
  const documents = new Map();
  const ownGrammars = Object.keys(fixture.documents ?? {}).some(name => name.startsWith("grammars/"));
  for (const [name, text] of Object.entries(fixture.documents ?? {})) {
    documents.set(name.startsWith("data/") ? name : `case/${name}`, ownGrammars ? text : text.replaceAll("../grammars/", "../grammars50/"));
  }
  if (fixture.source) documents.set(`case/${fixture.pipelineDocument ?? "p.md"}`, ["```jbogenbau", ...fixture.source, "```", ""].join("\n"));
  return documents;
}

/**
 * The read function of a case. The reference names file is the pinned one
 * of the package, as the Node loaders map it, even where a case replaces
 * the standard names file. A custom Unicode core without its own property
 * file gets no bundled one, as in the Node loaders.
 * @param {Map<string, string>} documents
 * @returns {(file: string) => string | undefined}
 */
function caseRead(documents) {
  return file => {
    if (documents.has(file)) return documents.get(file);
    if (file === "data/unicode/unicode-properties.txt" && documents.has("data/unicode/unicode.txt")) return undefined;
    return bundled(file === "data/unicode/unicode-names-reference.txt" ? "data/unicode/unicode-names.txt" : file);
  };
}

/** The sorted case files of a family. */
export function sharedFiles(family) {
  return fs.readdirSync(path.join(testsRoot, family)).filter(file => file.endsWith(".json")).sort();
}

/** The translated outcome of one shared case. */
export function sharedOutcome(family, file) {
  const testCase = JSON.parse(fs.readFileSync(path.join(testsRoot, family, file), "utf8"));
  return translateSharedCase(family, file, testCase);
}

// The caller tokens of a case, with the spans and sources of the format 49
// runner: one token per spec, sources over the texts joined by spaces.
function callerTokens(specs) {
  let offset = 0;
  return specs.map((spec, index) => {
    const length = typeof spec.text === "string" ? [...spec.text].length : 0;
    const token = { ...spec };
    token.span ??= [index, index + 1];
    token.source ??= [offset, offset + length];
    offset += length + 1;
    return token;
  });
}

/**
 * The format 17 view of a format 50 result, for the patterns of the
 * reference expectations: visible keys as tags, splices flattened.
 */
export function format17View(result) {
  const visible = bag => bag.keys().filter(key => /^[A-Z_]/.test(key)).sort();
  // A left chain makes a tree as deep as its text, so the view is built
  // with its own stack, each node after its children.
  const tree = rootNode => {
    if (!rootNode) return null;
    const leaf = node => node.kind === "token" ? { kind: "token", terminal: node.terminal, token: node.token, span: node.span, source: node.source }
      : { kind: "elided", terminal: node.terminal, span: node.span, source: node.source, ...(node.default !== undefined ? { value: node.default } : {}) };
    const built = new Map();
    const stack = [[rootNode, false]];
    while (stack.length) {
      const [node, expanded] = stack.pop();
      if (built.has(node)) continue;
      if (node.kind === "token" || node.kind === "elided") {
        built.set(node, leaf(node));
        continue;
      }
      if (!expanded) {
        stack.push([node, true]);
        for (let index = node.children.length - 1; index >= 0; index--) stack.push([node.children[index], false]);
        continue;
      }
      const children = [];
      for (const child of node.children) {
        const view = built.get(child);
        // A splice shows its children in the sequence of its parent.
        if (child.kind === "splice") for (const inner of view.children) children.push(inner);
        else children.push(view);
      }
      built.set(node, { kind: "rule", rule: node.rule, span: node.span, source: node.source, children });
    }
    return built.get(rootNode);
  };
  const token = item => {
    const out = { text: item.text, value: item.value, image: item.image, tags: visible(item.props), span: item.span, source: item.source };
    if (item.insertedBy !== undefined) out.insertedBy = item.insertedBy;
    // The satellites that a decorated token shows beside its primary, with
    // the images that its stage stored when it published.
    const decorated = item.node ? satellitesOf(item.node) : null;
    if (decorated?.before.length) out.before = decorated.before.map(unit => ({ image: unitFace(unit).image }));
    if (decorated?.after.length) out.after = decorated.after.map(unit => ({ image: unitFace(unit).image }));
    if (item.errors?.length) out.errors = item.errors;
    if (item.warnings?.length) out.warnings = item.warnings;
    return out;
  };
  const error = result.error ? { ...result.error } : null;
  const failed = result.stages.find(stage => stage.error);
  if (error && failed?.readings) error.readings = failed.readings.map(tree);
  return {
    format: 17,
    ok: result.ok,
    stages: result.stages.map(stage => ({
      name: stage.name, verdict: stage.verdict ?? null,
      ...(stage.witness && !stage.error?.reason?.startsWith("elision") ? { witness: stage.witness } : {}),
      ...(stage.output ? { output: stage.output.map(token) } : {}),
      // The reports that a stage keeps for want of a token.
      ...(stage.errors?.length ? { errors: stage.errors } : {}),
      tree: tree(stage.root),
    })),
    tree: result.ok || result.error?.kind === "reported" ? tree(result.stages.at(-1).root) : null,
    error,
    warnings: result.warnings ?? [],
  };
}

const pass = () => ({ status: "pass", detail: "" });
function fail(detail, view, complete = detail, firstDifference = complete) {
  return { status: "fail", detail, failure: view ? complete + "\nview " + JSON.stringify(view) : complete, firstDifference };
}

function withoutCasePrefix(name) {
  return typeof name === "string" && name.startsWith("case/") ? name.slice("case/".length) : name;
}

function withoutCaseInText(text) {
  return typeof text === "string" ? text.replace(/(^|[^A-Za-z0-9_/-])case\//g, "$1") : text;
}

/**
 * The unified observation of a load error or a parse error.
 * @param {"load" | "parse"} phase
 * @param {any} error
 * @param {import("../src/testing.js").PhaseEvent[]} [events]
 */
export function observedFault(phase, error, events = []) {
  if (phase === "load") {
    const at = error.where ?? {};
    return {
      phase: "load",
      kind: error.kind,
      document: withoutCasePrefix(at.document),
      line: at.line,
      column: at.column,
      stage: at.stage,
      description: withoutCaseInText(error.description),
      refusal: isRefusal(error),
    };
  }
  const message = String(error.message ?? "");
  const fullSite = /^([^\s:]+):(\d+):(\d+): /.exec(message);
  const lineSite = !fullSite ? /^([^\s:]+):(\d+): /.exec(message) : null;
  const docSite = !fullSite && !lineSite ? /^((?:case\/)?[^\s:]*\.[A-Za-z0-9]+): /.exec(message) : null;
  const site = fullSite ?? lineSite ?? docSite;
  return {
    phase: "parse",
    kind: error.kind,
    document: site ? withoutCasePrefix(site[1]) : undefined,
    line: fullSite || lineSite ? Number(site[2]) : undefined,
    column: fullSite ? Number(fullSite[3]) : undefined,
    stage: error.stage,
    description: withoutCaseInText(site ? message.slice(site[0].length) : message),
    refusal: events.some(event => event.edge === "exit" && event.failed !== false && Boolean(event.refused)),
  };
}

/**
 * The differences between an expected fault record and an observed fault.
 * @param {any} expected
 * @param {ReturnType<typeof observedFault>} observed
 * @returns {string[]}
 */
export function faultProblems(expected, observed) {
  const problems = [];
  const expectedPhase = expected.phase ?? "parse";
  if (observed.phase !== expectedPhase) problems.push(`phase ${observed.phase}, expected ${expectedPhase}`);
  if (observed.kind !== expected.kind) problems.push(`kind ${observed.kind}, expected ${expected.kind}`);
  const expectedRefusal = expected.refusal ?? false;
  if (observed.refusal !== expectedRefusal) problems.push(`refusal ${observed.refusal}, expected ${expectedRefusal}`);
  for (const key of /** @type {const} */ (["document", "line", "column", "stage"])) {
    if (expected[key] !== undefined && observed[key] !== expected[key]) {
      problems.push(`${key} ${observed[key] ?? "absent"}, expected ${expected[key]}`);
    }
  }
  if (expected.description !== undefined && observed.description !== expected.description) {
    problems.push(`description ${JSON.stringify(observed.description)}, expected ${JSON.stringify(expected.description)}`);
  }
  return problems;
}

function where(error) {
  return error.where ?? {};
}

function samePlace(error, expected, document) {
  const at = where(error);
  if (expected.document !== undefined && at.document !== (expected.document.startsWith("data/") ? expected.document : document(expected.document))) return false;
  if (expected.line !== undefined && at.line !== expected.line) return false;
  if (expected.column !== undefined && at.column !== expected.column) return false;
  return true;
}

function absentPipeline(name) {
  return validPipelineName(name) && bundled(`grammars/${name}/pipeline.md`) !== undefined &&
    bundled(`grammars50/${name}/pipeline.md`) === undefined;
}

function faultComparison(outcome, error, phase, negative, events = [], result) {
  const fault = error ? { ...observedFault(phase, error, events), phase: failedPhase(events) ?? phase } : null;
  const reference = Array.isArray(outcome.reference) ? outcome.reference[0]?.expect
    : outcome.reference?.parses?.[0] ?? outcome.reference;
  return {
    expected: negative ? outcome.expected : expectedComparison(reference ?? {}, outcome),
    actual: { kind: error?.kind ?? null, result: result ? format17View(result) : null, fault },
  };
}

/** Runs one translated shared case. */
export function runSharedOutcome(outcome) {
  const { status } = outcome;
  if (status === "retired" || status === "deferred") return { status: "skip", detail: `${status}: ${outcome.reason ?? outcome.pipeline ?? ""}` };
  // A fixture with documents and a pipeline document runs that pipeline. It
  // can keep the old notation document beside them for reference.
  const raw = outcome.fixture ?? { document: outcome.document };
  const fixture = raw.documents && raw.pipelineDocument ? { ...raw, document: undefined } : { ...raw };
  if (fixture.source) fixture.pipelineDocument ??= "p.md";
  // The documents of a case stand under case/, as in the format 49 runner,
  // so that an include of ../grammars50/... reaches the bundled sources.
  const documents = caseDocuments(fixture);
  const document = name => `case/${name}`;
  // A notation case reads one document. Its errors name notation.md.
  const single = outcome.expected?.document ?? "notation.md";
  if (fixture.document !== undefined) documents.set(document(single), fixture.document);
  const read = caseRead(documents);
  // The expectation of a negative case: an error at a site.
  const negative = outcome.expected && status !== "translated" && status !== "hand-migrated" && !outcome.expected.props;
  let loader, pipeline;
  try {
    loader = new Loader50(read);
    if (fixture.document !== undefined) {
      loader.documentDom(document(single), []);
      if (negative) return fail(`the document read; expected an error at ${outcome.expected.line}:${outcome.expected.column}`,
        faultComparison(outcome, null, "load", true));
      if (outcome.expectedSourceError !== undefined) return fail(`the document read; expected the error ${outcome.expectedSourceError}`,
        faultComparison(outcome, null, "load", false));
      return pass();
    }
    // A case of a bundled pipeline loads it through the bundle of notation
    // 50, which refuses a name of no bundled pipeline with a usage error.
    // A pipeline that has a format 49 grammar and no format 50 one waits.
    if (fixture.pipeline !== undefined) {
      const name = fixture.pipeline;
      if (absentPipeline(name)) {
        return { status: "skip", detail: `the bundled pipeline ${name} has no format 50 source` };
      }
      pipeline = loaderForNotation(50).loadPipeline(name);
    } else pipeline = loader.pipeline(document(fixture.pipelineDocument));
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    const missing = /^(grammars50\/[^\s]+) was not found(?: \([^\n]*\))?$/u.exec(error.description);
    const badLoad = (detail, first = detail) => fail(detail, faultComparison(outcome, error, "load", negative), detail, first);
    if (missing) {
      const pipeline = /^grammars50\/(.+)\/pipeline\.md$/u.exec(missing[1]);
      if (pipeline && absentPipeline(pipeline[1])) {
        return { status: "skip", detail: `a bundled pipeline has no format 50 source: ${error.message}` };
      }
      return { ...badLoad(`load error: ${error.message}`), recordable: false };
    }
    if (error.kind === "usage") return outcome.reference?.error === "usage" ? pass() : badLoad(`usage error at load: ${error.message}`);
    if (UNSUPPORTED.test(error.message)) return badLoad(`unsupported: ${error.message}`);
    // A migrated case names the error of format 50 and maps the site of the
    // reference to the site of the migrated document.
    if (outcome.expectedSourceError !== undefined) {
      const site = outcome.diagnostics?.[0]?.to ?? outcome.reference?.error ?? {};
      return error.message.endsWith(`: ${outcome.expectedSourceError}`) && samePlace(error, site, document) ? pass()
        : badLoad(`expected the error ${outcome.expectedSourceError} at ${site.line}:${site.column}: ${error.message}`);
    }
    if (negative) {
      if (status === "native-pending") {
        const problems = faultProblems(outcome.expected, observedFault("load", error));
        return problems.length ? badLoad(`${problems.join("; ")}: ${error.message}`,
          `load: ${problems[0]}: ${error.message}`) : pass();
      }
      return samePlace(error, outcome.expected, document) ? pass()
        : badLoad(`the error is at ${where(error).document}:${where(error).line}:${where(error).column}, expected ${outcome.expected.document ?? ""}:${outcome.expected.line}:${outcome.expected.column}: ${error.message}`);
    }
    if (status === "native-pending" && outcome.load) return badLoad(`expected a load: ${error.message}`);
    const reference = outcome.reference ?? {};
    if (reference.error === "grammar" && !reference.result && !reference.brackets) return pass();
    return badLoad(`load error: ${error.message}`);
  }
  if (negative) {
    // An error of a later phase stands in the parse result.
    const result = parse(pipeline, fixture, fixture.options ?? {});
    const error = result.usage ?? result.value?.error;
    const badParse = (detail, first = detail) =>
      fail(detail, faultComparison(outcome, error, "parse", true, result.events, result.value), detail, first);
    if (result.usage) return badParse(`usage error: ${result.usage.message}`);
    if (result.oracle?.length) return badParse(result.oracle.join("; "), `run 0, parse: ${result.oracle[0]}`);
    if (error?.kind === "grammar") {
      if (status === "native-pending") {
        const problems = faultProblems(outcome.expected, observedFault("parse", error, result.events));
        return problems.length ? badParse(`${problems.join("; ")}: ${error.message}`,
          `run 0, ${failedPhase(result.events) ?? "parse"}: ${problems[0]}: ${error.message}`) : pass();
      }
      const at = /([^\s:]+):(\d+):(\d+): /.exec(error.message);
      const expected = outcome.expected;
      if (!at) return badParse(`a grammar error without a site: ${error.message}`);
      // The document counts too, as for an error at load.
      if (samePlace({ where: { document: at[1], line: Number(at[2]), column: Number(at[3]) } }, expected, document)) return pass();
      return badParse(`the error is at ${at[1]}:${at[2]}:${at[3]}, expected ${expected.document ?? ""}:${expected.line}:${expected.column}: ${error.message}`);
    }
    return badParse(`expected an error at ${outcome.expected.line}:${outcome.expected.column}, got ${error ? error.kind : "success"}`);
  }
  if (status === "native-pending" && outcome.load) return pass();
  const runs = fixture.parses ?? [{ options: fixture.options, expect: outcome.reference }];
  // The translator keeps the runs of a case with several parses, each with
  // its expectation, as the reference.
  const references = fixture.parses ? (Array.isArray(outcome.reference) ? outcome.reference.map(run => run.expect) :
    outcome.reference?.parses ?? fixture.parses.map(run => run.expect)) : [outcome.reference];
  // Each failure names its run and the phase that failed in that run, by
  // the events that the engine reports as it enters and leaves each phase.
  // The load stands for every run.
  for (const [index, run] of runs.entries()) {
    const expect = references[index] ?? run.expect ?? {};
    const result = parse(pipeline, runFixture(fixture, run), run.options ?? {});
    if (result.usage) {
      if (expect.error === "usage") continue;
      return fail(`run ${index}, usage error: ${result.usage.message}`, {
        expected: expectedComparison(expect, outcome),
        actual: { kind: result.usage.kind, result: null, fault: observedFault("parse", result.usage, result.events) },
      });
    }
    // The chosen trees agree with the recognizer on the real bags.
    const evidence = {};
    const oracle = result.oracle ?? [];
    const problems = [...oracle, ...compare(result.value, expect, outcome, evidence)];
    if (problems.length) {
      const prefix = `run ${index}, ${failedPhase(result.events) ?? "parse"}: `;
      const complete = [...oracle, ...evidence.problems];
      return fail(prefix + problems.join("; "), {
        expected: expectedComparison(expect, outcome),
        actual: actualComparison(result.value, expect, outcome, evidence.view),
      }, prefix + complete.join("; "), prefix + complete[0]);
    }
  }
  return pass();
}

/**
 * The fixture of one run of a case. A run can give its own text or tokens,
 * so that one case pins several inputs.
 * @param {any} fixture
 * @param {any} run
 */
function runFixture(fixture, run) {
  if (run.input === undefined && run.tokens === undefined) return fixture;
  return { ...fixture, input: run.input, tokens: run.tokens };
}

/**
 * The text and the options of one parse of a case.
 * @param {any} fixture
 * @param {any} options
 */
function parseInput(fixture, options) {
  const parseOptions = {
    features: options.features ?? [],
    withoutFeatures: options.withoutFeatures ?? [],
    ...(options.until !== undefined ? { until: options.until } : {}),
    ...(options.elisionOnly !== undefined ? { elisionOnly: options.elisionOnly } : {}),
  };
  let text = fixture.input;
  if (fixture.tokens) {
    parseOptions.tokens = callerTokens(fixture.tokens);
    text ??= fixture.tokens.map(token => token.text).join(" ");
  }
  return { text: text ?? "", parseOptions };
}

/**
 * Loads the pipeline of a translated shared fixture and parses its input.
 * @param {any} fixture
 * @param {any} [options]
 */
export function parseSharedFixture(fixture, options = fixture.options ?? {}) {
  const documents = caseDocuments(fixture);
  const pipeline = new Loader50(caseRead(documents)).pipeline(`case/${fixture.pipelineDocument ?? "p.md"}`);
  const { text, parseOptions } = parseInput(fixture, options);
  return pipeline.parse(text, parseOptions);
}

/**
 * The negated twins of the conditions of a case's own documents, run with
 * the oracle (test/oracle-twins.js). A case without a pipeline of its own
 * documents has none.
 * @param {any} outcome
 */
export function sharedTwins(outcome) {
  if (outcome.status === "retired" || outcome.status === "deferred") return null;
  const raw = outcome.fixture ?? { document: outcome.document };
  const fixture = raw.documents && raw.pipelineDocument ? { ...raw, document: undefined } : { ...raw };
  if (fixture.source) fixture.pipelineDocument ??= "p.md";
  if (fixture.document !== undefined || fixture.pipeline !== undefined || !fixture.pipelineDocument) return null;
  const documents = caseDocuments(fixture);
  const document = (/** @type {string} */ name) => `case/${name}`;
  const read = caseRead(documents);
  const runs = (fixture.parses ?? [{ options: fixture.options }]).map((/** @type {any} */ run) => {
    const { text, parseOptions } = parseInput(runFixture(fixture, run), run.options ?? {});
    return { text, options: parseOptions };
  });
  const own = [...documents.keys()].filter(file => file.startsWith("case/") && file.endsWith(".md"));
  return twinChecks({ read, pipelinePath: document(fixture.pipelineDocument), own, runs });
}

function parse(pipeline, fixture, options) {
  const { text, parseOptions } = parseInput(fixture, options);
  /** @type {import("../src/testing.js").PhaseEvent[]} */
  let events = [];
  try {
    const { value: { value, checks }, events: seen } = withPhases(() => withOracle(() => pipeline.parse(text, parseOptions)));
    events = seen;
    return { value, oracle: oracleProblems(checks), events };
  } catch (error) {
    if (error instanceof GencmuError && error.kind === "usage") return { usage: error, events };
    throw error;
  }
}

function expectedComparison(expect, outcome) {
  return {
    kind: expect.error ?? null,
    ...(expect.brackets !== undefined && { brackets: expect.brackets }),
    ...(expect.warnings !== undefined && { warnings: expect.warnings }),
    ...(outcome.expected?.props !== undefined && { props: outcome.expected.props }),
    ...(expect.result !== undefined && { result: withoutRuleTags(withoutFormat(expect.result)) }),
    ...(outcome.expectedSourceError !== undefined && { description: outcome.expectedSourceError }),
  };
}

function resultBrackets(result) {
  const root = result.stages.at(-1)?.root;
  return root && (result.ok || result.error?.kind === "reported") ? nodeBrackets50(root) : "";
}

function publishedProps(result) {
  const props = result.stages.at(-1)?.output?.[0]?.props;
  return props && Object.fromEntries(props.keys().map(key => [key, props.value(key) ?? true]));
}

function actualComparison(result, expect, outcome, view) {
  const props = outcome.expected?.props ? publishedProps(result) : undefined;
  return {
    kind: result.error?.kind ?? null,
    ...(expect.brackets !== undefined && { brackets: resultBrackets(result) }),
    ...(expect.warnings !== undefined && { warnings: result.warnings ?? [] }),
    ...(outcome.expected?.props && { props: props
      ? Object.fromEntries(Object.entries(props).map(([key, value]) => [key, propsJson(value)]))
      : { missingToken: true } }),
    result: view ?? format17View(result),
  };
}

/**
 * The differences of a result from the expectation of one run, as the
 * runner reads them. The tools that list failing cases read each run so.
 * @param {any} result
 * @param {any} expect
 * @param {any} outcome
 * @param {{problems?: string[], view?: any}} [evidence]
 * @returns {string[]}
 */
export function compare(result, expect, outcome, evidence) {
  const problems = [];
  const complete = [];
  if (evidence) evidence.problems = complete;
  function problem(detail, full = detail) {
    problems.push(detail);
    complete.push(full);
  }
  const kind = result.error?.kind ?? null;
  if (expect.error !== undefined) {
    if (kind !== expect.error) problem(`expected the error ${expect.error}, got ${kind ?? "success"}${result.error ? `: ${result.error.message}` : ""}`);
  } else if (kind !== null) problem(`unexpected error ${kind}: ${result.error.message}`);
  if (problems.length) return problems;
  try {
    resultRecord(result);
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    problem(`the result does not serialize: ${error.message}`);
  }
  if (expect.brackets !== undefined) {
    const brackets = resultBrackets(result);
    if (brackets !== expect.brackets) problem(`brackets ${JSON.stringify(brackets)}, expected ${JSON.stringify(expect.brackets)}`);
  }
  if (expect.warnings !== undefined) {
    const actual = JSON.stringify(result.warnings ?? []);
    if (actual !== JSON.stringify(expect.warnings)) problem(`warnings ${actual}, expected ${JSON.stringify(expect.warnings)}`);
  }
  if (expect.result !== undefined) {
    const view = format17View(result);
    const pattern = withoutRuleTags(withoutFormat(expect.result));
    if (evidence) evidence.view = view;
    if (!matches(pattern, view)) {
      const prefix = "the result does not match the reference at ";
      problem(prefix + firstMismatch(pattern, view), prefix + firstMismatch(pattern, view, "", Infinity));
    }
  }
  if (outcome.expected?.props) {
    const props = publishedProps(result);
    if (!props || !matches(outcome.expected.props, props)) problem("the published props differ");
  }
  return problems;
}

// The path of the first member where a value does not match a pattern,
// with both values.
function firstMismatch(pattern, value, at = "", limit = 160) {
  if (Array.isArray(pattern)) {
    if (!Array.isArray(value) || value.length !== pattern.length) return `${at || "/"}: ${JSON.stringify(pattern).slice(0, limit)} vs ${JSON.stringify(value)?.slice(0, limit)}`;
    for (let index = 0; index < pattern.length; index++) {
      if (!matches(pattern[index], value[index])) return firstMismatch(pattern[index], value[index], `${at}/${index}`, limit);
    }
    return at;
  }
  if (pattern !== null && typeof pattern === "object") {
    if (value === null || typeof value !== "object") return `${at || "/"}: ${JSON.stringify(pattern).slice(0, limit)} vs ${JSON.stringify(value)?.slice(0, limit)}`;
    for (const key of Object.keys(pattern)) {
      if (!Object.hasOwn(value, key)) return `${at}/${key}: missing, expected ${JSON.stringify(pattern[key]).slice(0, limit)}`;
      if (!matches(pattern[key], value[key])) return firstMismatch(pattern[key], value[key], `${at}/${key}`, limit);
    }
    return at;
  }
  return `${at}: ${JSON.stringify(pattern)} vs ${JSON.stringify(value)}`;
}

// The tags of a rule node in a format 49 tree include the keys that a
// repetition passed from one item. Format 50 has no such inheritance (docs/notation.md, "Rule bags"), so
// the comparison leaves the tags of rule nodes out. Published tokens keep
// their tags.
function withoutRuleTags(pattern) {
  if (Array.isArray(pattern)) return pattern.map(withoutRuleTags);
  if (!pattern || typeof pattern !== "object") return pattern;
  const result = {};
  for (const [key, value] of Object.entries(pattern)) {
    if (key === "tags" && (pattern.kind === "rule" || pattern.rule !== undefined || pattern.children !== undefined)) continue;
    if (key === "output") {
      result.output = value;
      continue;
    }
    // The root of a tree is a rule node, also where its pattern names
    // nothing but its tags.
    if (key === "tree" && value && typeof value === "object" && !Array.isArray(value)) {
      const { tags, ...rest } = value;
      void tags;
      result.tree = withoutRuleTags(rest);
      continue;
    }
    result[key] = withoutRuleTags(value);
  }
  return result;
}

// The reference patterns name format 17. The view has that format too, so
// only a pattern with another format member would fail on it.
function withoutFormat(pattern) {
  if (!pattern || typeof pattern !== "object" || Array.isArray(pattern)) return pattern;
  const { format, ...rest } = pattern;
  void format;
  return rest;
}

if (process.argv.length > 2 && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const twins = process.argv.includes("--twins");
  const [family, startText, countText] = process.argv.slice(2).filter(arg => arg !== "--twins");
  const files = sharedFiles(family).slice(Number(startText ?? 0), Number(startText ?? 0) + Number(countText ?? Infinity));
  const counts = { pass: 0, fail: 0, skip: 0, crash: 0 };
  for (const file of files) {
    let outcome, run;
    try {
      outcome = sharedOutcome(family, file);
      run = runSharedOutcome(outcome);
    } catch (error) {
      run = { status: error instanceof GencmuError ? "fail" : "crash", detail: `crash: ${error.stack?.split("\n").slice(0, 3).join(" ")}` };
    }
    counts[run.status]++;
    console.log(`${run.status}\t${family}/${file}\t${outcome?.status ?? "?"}\t${run.detail.replace(/\s+/g, " ").slice(0, 400)}`);
    if (!twins || !outcome) continue;
    let stats;
    try {
      stats = sharedTwins(outcome);
    } catch (error) {
      console.log(`twins\t${family}/${file}\tcrash: ${String(/** @type {any} */ (error)?.stack ?? error).split("\n").slice(0, 3).join(" ")}`);
      continue;
    }
    if (stats?.twins) console.log(`twins\t${family}/${file}\t${stats.twins}\t${stats.runs}\t${JSON.stringify(stats.outcomes)}\t${stats.problems.join("; ").replace(/\s+/g, " ").slice(0, 600)}`);
  }
  console.log(JSON.stringify(counts));
  console.log(JSON.stringify({ oracle: { checked: oracleTotals.checked, disagreements: oracleTotals.disagreements,
    higher: { checked: oracleTotals.higherChecked, refused: oracleTotals.higherRefused, undecided: oracleTotals.higherUndecided },
    refused: Object.fromEntries(oracleTotals.refused), undecided: Object.fromEntries(oracleTotals.undecided) } }));
  if (twins) console.log(JSON.stringify({ twins: twinTotals }));
}
