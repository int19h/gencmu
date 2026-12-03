// Switches and hooks for the library's own tests. Nothing here is part of
// the API, and index.js does not export it.
//
// `faults` holds the faults that a test turns on, one at a time, to show
// which shared cases catch each (tests/README.md). An empty set is the
// engine as specified. The names F1 to F32 are those of the fault list of
// the check of elision-only. Each fault is defined by exactly what
// it reads, and a variant of a fault is a switch of its own, so that every
// catch that the fault table names is shown by injection:
//
// - "F1:<observer>", such as "F1:head", computes the observer over the
//   tokens of R behind its argument, and projects afterwards. The tokens
//   behind a function of a span are exact: one token for head and last,
//   and from the first original token for tail, from and after. from and
//   after have no such fault, since they give the same span before the
//   projection or after it.
// - "F1pos:<observer>" reads R at the positions that it is handed, which
//   for a function of a span are positions of the stage's input.
// - "F7:restoration" gives a restoration the synthetic token's tags,
//   "F7:capture" gives them to a capture of the terminal that reads it and
//   to a production that inherits from that terminal, and "F7:union" adds
//   the synthetic tokens' tags inside the exact span of R behind a span to
//   the union of its tokens' tags.
// - "F26:lost" loses an error of the grammar that the check meets, and
//   "F26:relabel" reports it as elision-witness-lost, which the runner
//   invariant of tests/README.md fails.
// - "F27:order" reverses the records at one position, and "F27:bare" shows
//   a read of a synthetic token as a token.
// - "F30" takes the greatest answer of "can read" (engine §7.4), "F31"
//   makes the item after the T of route 3 ordinary where a strict item read
//   T. "F32:queue" leaves an item that an ordinary step reaches as it was
//   processed while strict, and "F32:predict" never predicts again a rule
//   that a strict prediction predicted first.
// - "omission:skip" skips the predicate that records an allowed omission.
// - "lost:roots" and "lost:count" lose the witness after recognition
//   (engine §7.9).
// - "lost:rank" gives a restoration no derivation in the ranking, so the
//   check's ranking does not count W(D) though its chart holds it. Most
//   cases see it through the result too, since the readings change or none
//   is left. reparse-witness-sibling-last sees it through the hook alone.
// - "lost:context" makes the check's count skip the last edge of an item
//   that has two or more, and "lost:select" makes its candidates skip it.
//   In the sibling cases that edge is W(D)'s. The count channel of the
//   witness hook alone sees lost:context, where the readings stay; the
//   selection channel sees lost:select, where W(D) was a reading.
// - "witness:project" leaves the witness of an error of elision-only over
//   R, unmapped: a read keeps its index in R, and a close its span there.
// - "order:tags" evaluates a completing item's tag term before its
//   conditions, and "order:conditions" evaluates the conditions that read
//   only captures before those that read `$`, against the order of one step
//   of the recognizer (engine §4). Both apply to every parse, the main parse
//   as well as the check.
//
// F25 finds no query cycle at all while the check runs. A detector that
// finds only some cycles gives the same public result, because the
// recursion meets the same rule and span one level deeper, and only the
// message differs, which no pattern pins. The switch ends the recursion at
// a bound, with an error that is not the library's, and faults.json images
// that catch "bound".
//
// A fault with several sites names the site where it is checked, and
// `hits` counts each site that a run enters while the fault is on. The
// fault test asserts that the named cases enter every declared site.
//
// A strict and an ordinary prediction of one symbol at one position share
// their items (engine §7.4). So a fault of the strict path (F16, F29, F31,
// F32) shows only where that path is the only one at its position, or
// comes first, and a case that catches it says so. A case for a fault that
// depends on the order of processing comes in both orders.
//
// `hooks.elisionCheck`, when set, receives each check that recognized R
// and met no error of the grammar, before the check ranks, for the witness
// test of tests/README.md. It returns a ranking observer. Runtime tracking
// supplies witness marks independently of that observer.
//
// `hooks.work`, when set, counts work for the tests that it grows with the
// input as it should: the items that the recognizer makes, in parses and
// nested parses alike (tests/growth.json). Each step counts through
// countWork, which throws a WorkBudget at the first count past the budget
// that `hooks.work.budget` gives it, if any, so that a regression to
// quadratic work stops at once. Unset, a parse counts nothing.
//
// The other kinds count the steps of reads, scans, checks and formatters
// whose work must grow linearly with their input, each where a loop takes
// the step. A loop that rescanned or copied a growing list would count
// the square of the input, so the tests that read these kinds fail on it.
// Tools outside the library count through the same hook.

import { isRefusal } from "./format50/refusals.js";
import { StructuralPlanRequest } from "./pattern-shapes.js";

// The faults, one switch each. F1 has two per observer,
// one for the tokens of R behind its argument and one for positions, except
// that from and after have only the second: applied before the projection
// or after it, they give the same span. F7, F26, F27 and F32 have one
// switch for each of their variants. faults.json records how each case
// catches each fault: F28 and lost:rank, for example, through the result
// and the hook together in most cases, and lost:context through the hook
// alone.
const OBSERVERS = ["following-tokens", "onward", "first-token", "tokens-after-first", "last-token", "starts-input", "source-text", "value", "classes", "tags"];
// The order of one step of the recognizer (engine §4), which the check
// meets on its own competing routes as the main parse does.
const ORDER = ["order:tags", "order:conditions"];
// A ranking that does not count W(D) though the chart holds it.
const LOST = ["lost:roots", "lost:count", "lost:rank", "lost:context", "lost:select"];
// A witness of elision-only that is not mapped to the stage's input.
const WITNESS = ["witness:project"];
const VARIANTS = { F7: ["restoration", "capture", "union"], F26: ["lost", "relabel"], F27: ["order", "bare"], F32: ["queue", "predict"] };

// The sites of each fault that has several: the named
// cases must enter every one while the fault is on. A fault not listed
// has one site.
const SITES = {
  F11: ["restore", "test"],
  F16: ["predict", "item", "empty"],
  F17: ["items", "diagnostic"],
  F29: ["predict", "reading"],
  "order:tags": ["predict", "advance"],
  "lost:rank": ["candidates", "count"],
};
/** @type {(fault: string) => string[]} */
export const sitesOf = (fault) => {
  if (fault in SITES) return SITES[/** @type {keyof typeof SITES} */ (fault)].map((site) => `${fault}@${site}`);
  // An F1 fault of a function of a span, head, tail or last, applies the
  // function before the projection, and so do the F1pos faults of the
  // functions with from and after. The other observers read their
  // argument's tokens or positions.
  const functions = ["first-token", "tokens-after-first", "last-token", "onward", "following-tokens"];
  const [family, observer] = fault.split(":");
  if (family === "F1") return [`${fault}@${functions.includes(observer) ? "function" : "argument"}`];
  if (family === "F1pos") return [`${fault}@${functions.includes(observer) ? "observe" : "argument"}`];
  return [fault];
};
export const FAULTS = [
  ...OBSERVERS.flatMap((name) => name === "onward" || name === "following-tokens" ? [`F1pos:${name}`] : [`F1:${name}`, `F1pos:${name}`]),
  ...Array.from({ length: 31 }, (_, index) => `F${index + 2}`)
    .filter((name) => !["F5", "F6", "F20"].includes(name))
    .flatMap((name) => name in VARIANTS ? VARIANTS[/** @type {keyof typeof VARIANTS} */ (name)].map((variant) => `${name}:${variant}`) : [name]),
  "omission:skip",
  ...ORDER,
  ...LOST,
  ...WITNESS,
].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));


/** @type {Set<string>} */
export const faults = new Set();

/**
 * How often each site of a fault was entered while that fault was on, by
 * the fault's name, or its name and the site's after an @, for a fault
 * with several sites. The fault test asserts that its named cases enter
 * every declared site (tests/README.md).
 * @type {Map<string, number>}
 */
export const hits = new Map();

/**
 * What the check of engine §7 hands its test hook.
 * @typedef {object} ElisionCheckRun
 * @property {import("./types.js").Derivation} chosen D, the chosen
 *   derivation of the main parse
 * @property {import("./earley.js").Chart} chart the recognition of R
 * @property {import("./types.js").Item[]} roots the completed items of
 *   `text` over R
 * @property {boolean[]} synthetic for each token of R, whether it is
 *   synthetic, by its provenance
 * @property {number[]} originalAt for each token of the stage's input, its
 *   index in R
 * @property {number[]} recordAt for each restoration record, the index of
 *   its synthetic token in R
 */

/**
 * The independent witness test's ranking observer.
 * @typedef {object} ElisionCheckWatch
 * @property {(outcome: {ranking: import("./rank.js").Ranking | null, counted: boolean,representative?:import("./types.js").Rope|null}) => void} ranked
 */

/**
 * The counts of `hooks.work`.
 * @typedef {object} WorkCounts
 * @property {number} familySummaries distinct family summaries taken by items
 * @property {number} familySteps deletion automaton transitions and relation rows
 * @property {number} closeStates shared close and cycle summaries interned
 * @property {number} closeSequences shared close sequence links interned
 * @property {number} structuralStates finite structural states interned
 * @property {number} structuralTransitions structural transitions computed
 * @property {number} projectionWithAncestor subtraction rows with a matching ancestor
 * @property {number} projectionWithoutAncestor subtraction rows without a matching ancestor
 * @property {number} projectionCacheWithAncestor reused subtraction rows with a matching ancestor
 * @property {number} projectionCacheWithoutAncestor reused subtraction rows without a matching ancestor
 * @property {number} packedEdges distinct packed forest edges
 * @property {number} summaryContexts summary results stored per traversal
 * @property {number} boundaryRecords distinct boundary records used in recognitions
 * @property {number} items the items that the recognizer made
 * @property {number} captures the captured parts that the recognizer made
 * @property {number} captureSteps the steps that find a captured part from
 *   the last one, or that list every part at once
 * @property {number} captureLookups the entries of a production's captures
 *   that an advance or a formatter reads to find the capture at a position
 * @property {number} edgeChecks the ways of building an item that the
 *   recognizer compares with a new way, to find it already there, or that
 *   it indexes for that
 * @property {number} conditions the conditions that an advance reads to
 *   find those ready at its dot
 * @property {number} visits the nodes of conditions and terms that an
 *   evaluation visits, each counted before it is evaluated, also where the
 *   evaluation halts for a nested parse
 * @property {number} valueSteps the tokens that a value test or value()
 *   visits
 * @property {number} tags the tags that a union of tag sets or an entry of
 *   a classifier adds to a set or copies, and those that an intersection,
 *   a difference, a comparison or a test of tag sets reads
 * @property {number} implications the implications, and their tags and
 *   the token's, that the closure of a token's tags reads
 * @property {number} walkSteps the steps of the readers and walks of a
 *   document, of its notation's tree and of its DOM, in the library and in
 *   the tools, plus candidate lookups and enumeration in competitor evidence
 * @property {number} lowering the symbols and captures that lowering and
 *   the checks of a definition add to a sequence or copy, the helpers
 *   that lowering moves on its list of those waiting, and the positions,
 *   captures and conditions of a production that it indexes
 * @property {number} closures the productions, alternatives and symbols
 *   that the closures over a grammar's rules read: the nullable rules, the
 *   rules that can read, and those that can emit
 * @property {number} clauses the items of an emission and the alternatives
 *   of a rule that the checks of a definition and the audit read, and the
 *   nodes of the expressions that the audit walks
 * @property {number} groups the items, edges, rules and arcs that the
 *   grouping of rules for the cycle context of a ranking reads
 * @property {number} traversal the steps, edges, dependencies and rules
 *   of a context that a traversal of a forest for a ranking reads
 * @property {number} splice the names, stages and documents that a splice
 *   of a pipeline checks or copies
 * @property {number} text the characters, words, lines and cells that the
 *   formatters of diagnostics and the tools' scans of a text read
 * @property {number} splatPreparations the constant versions inspected for flat splats
 * @property {number} splatWriters the writer and guarded writer copies made during flat splat preparation
 * @property {number} templateExpansions the definitions of template instances that the build expands
 * @property {number} templateValidations the definitions that the build expands to check template calls
 * @property {number} entryRequests the supports of entry faults that a
 *   recognition records: callers that wait for a failed entry with open
 *   neighbour obligations
 * @property {number} entryDeliveries distinct ordinary returns offered to a marked waiting edge
 * @property {number} entryInquiries the supports that settle by an inquiry
 *   of their continuation, after their run
 * @property {number} entryMemoHits the inquiries of a continuation symbol
 *   that an earlier inquiry answers
 * @property {number} entryStates the chart items that the inquiries examine
 * @property {number} entryPeakSupports the most supports that wait for an
 *   inquiry at one time
 * @property {Partial<Record<WorkKind, number>>} [budget] the most of each
 *   count that the work may reach
 */

/** @typedef {"boundaryRecords" | "familySummaries" | "familySteps" | "closeStates" | "closeSequences" | "structuralStates" | "structuralTransitions" | "projectionWithAncestor" | "projectionWithoutAncestor" | "projectionCacheWithAncestor" | "projectionCacheWithoutAncestor" | "packedEdges" | "summaryContexts" | "items" | "captures" | "captureSteps" | "captureLookups" | "edgeChecks" | "conditions" | "visits" | "valueSteps" | "tags" | "implications" | "walkSteps" | "lowering" | "closures" | "clauses" | "groups" | "traversal" | "splice" | "text" | "splatPreparations" | "splatWriters" | "templateExpansions" | "templateValidations" | "entryDeliveries" | "entryRequests" | "entryInquiries" | "entryMemoHits" | "entryStates" | "entryPeakSupports"} WorkKind */

/** @type {readonly WorkKind[]} */
export const WORK_KINDS = ["boundaryRecords","familySummaries", "familySteps", "closeStates", "closeSequences", "structuralStates", "structuralTransitions", "projectionWithAncestor", "projectionWithoutAncestor", "projectionCacheWithAncestor", "projectionCacheWithoutAncestor", "packedEdges", "summaryContexts", "items", "captures", "captureSteps", "captureLookups", "edgeChecks", "conditions", "visits", "valueSteps", "tags", "implications", "walkSteps", "lowering", "closures", "clauses", "groups", "traversal", "splice", "text", "splatPreparations", "splatWriters", "templateExpansions", "templateValidations", "entryDeliveries", "entryRequests", "entryInquiries", "entryMemoHits", "entryStates", "entryPeakSupports"];

/**
 * Counts of every kind at zero, for a test to set as `hooks.work`.
 * @param {Partial<Record<WorkKind, number>>} [budget]
 * @returns {WorkCounts}
 */
export function newWork(budget) {
  const work = /** @type {WorkCounts} */ ({ budget });
  for (const kind of WORK_KINDS) work[kind] = 0;
  return work;
}

/**
 * A count of `hooks.work` past its budget. It is no GencmuError, so no
 * handler of the library's catches it.
 */
export class WorkBudget extends Error {}

/**
 * Counts one or more of `work`, and throws a WorkBudget if that passes its
 * budget.
 * @param {WorkCounts} work
 * @param {WorkKind} kind
 * @param {number} [steps]
 */
export function countWork(work, kind, steps = 1) {
  const counted = (work[kind] += steps);
  const most = work.budget?.[kind];
  if (most !== undefined && counted > most) throw new WorkBudget(`${counted} ${kind}, past the budget of ${most}`);
}

/**
 * @typedef {{site: { document?: string, at: [number, number] } | undefined,
 *   rule: string, kind: string, ambient: [number, number],
 *   coverage: [number, number], priorityEnd: number, restored: boolean}} QueryWindow50
 */
/** @type {{diagnosticMessage:((node:import("./types.js").DerivationRule,recipe:import("./types.js").Recipe)=>void)|null,boundaryAdmission:((splits:any[],chart:any)=>void)|null, familyAlignment: ((summary:boolean, direct:boolean) => void)|null, elisionCheck: ((run: ElisionCheckRun) => ElisionCheckWatch) | null, work: WorkCounts | null, slotAdmission: ((statistics: {chartFacts:number,groups:number,candidateEdges:number,retainedEdges:number,boundarySplits?:any[]}) => void) | null, memoLimit: number | null, memoInsert: ((key: string) => void) | null, memoHit: ((key: string, alignedActive: number) => void) | null, alignedQuery: ((change: number) => void) | null, oracle50: ((check: any) => void) | null, queryContext50: ((window: QueryWindow50) => [number, number] | undefined) | null, queryFailure50: ((window: QueryWindow50, error: import("./errors.js").GencmuError) => void) | null, queryAnswer50: ((window: QueryWindow50, result: boolean | import("./types.js").TagSet) => void) | null, phase50: ((event: PhaseEvent) => void) | null}} */
export const hooks = { diagnosticMessage:null, boundaryAdmission:null, elisionCheck: null, work: null, slotAdmission: null,
  /** @type {((summary:boolean, direct:boolean) => void)|null} */ familyAlignment: null,
  // The bound of the shared memos (engine §4.3), or null for the default.
  // A bound of 0 turns them off. memoInsert sees the key of each answer
  // that enters a shared memo, and memoHit the key of each answer that one
  // serves, with the number of aligned queries active then. alignedQuery
  // sees 1 where the nested parse of an aligned query starts, and -1 where
  // it ends.
  memoLimit: null, memoInsert: null, memoHit: null, alignedQuery: null,
  // A function that takes the check of each chosen tree of a format 50
  // stage, from format50/oracle.js, or null.
  oracle50: null,
  // The comparison can replace the ambient interval of a nominated query.
  // Its coverage, written priority and close constraints stay as before.
  queryContext50: null, queryAnswer50: null, queryFailure50: null,
  // A function that takes each phase that the format 50 engine enters and
  // leaves (inPhase), or null.
  phase50: null };

/**
 * Whether a fault is on, at one of its sites. A fault that is on counts the
 * site as entered.
 * @param {string} name
 * @param {string} [site] the site, for a fault with several
 * @returns {boolean}
 */
export function fault(name, site = "") {
  if (faults.size === 0 || !faults.has(name)) return false;
  const key = site === "" ? name : `${name}@${site}`;
  hits.set(key, (hits.get(key) || 0) + 1);
  return true;
}

/**
 * @typedef {{phase: "load" | "lowering" | "specialization" | "recognition" | "messages" | "publication", stage: string | null, edge: "enter" | "exit", failed?: boolean, refused?: boolean}} PhaseEvent
 *   a phase of the format 50 engine that a run enters or leaves, with its stage, and on exit whether the phase failed, and whether it failed with a precise refusal
 */

/**
 * Runs one phase of the format 50 engine, and reports its entry and its
 * exit to hooks.phase50. The exit says whether the phase failed, by an
 * exception or by a failure that the run returns (docs/engine.md, "Failure
 * order").
 * @template T
 * @param {PhaseEvent["phase"]} phase
 * @param {string | null} stage
 * @param {() => T} run
 * @param {(value: T) => boolean} [failed] whether a returned value is a failure
 * @returns {T}
 */
export function inPhase(phase, stage, run, failed = () => false) {
  const watch = hooks.phase50;
  if (!watch) return run();
  watch({ phase, stage, edge: "enter" });
  let outcome = true;
  let refused = false;
  try {
    const value = run();
    outcome = failed(value);
    return value;
  } catch (error) {
    if (error instanceof StructuralPlanRequest) outcome = false;
    refused = isRefusal(error);
    throw error;
  } finally {
    watch({ phase, stage, edge: "exit", failed: outcome, ...(refused ? { refused } : {}) });
  }
}
