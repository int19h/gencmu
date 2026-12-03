/** @type {(fault: string) => string[]} */
export declare const sitesOf: (fault: string) => string[];
export declare const FAULTS: string[];
/** @type {Set<string>} */
export declare const faults: Set<string>;
/**
 * How often each site of a fault was entered while that fault was on, by
 * the fault's name, or its name and the site's after an @, for a fault
 * with several sites. The fault test asserts that its named cases enter
 * every declared site (tests/README.md).
 * @type {Map<string, number>}
 */
export declare const hits: Map<string, number>;
export type ElisionCheckRun = {
    /**
     * D, the chosen
     * derivation of the main parse
     */
    chosen: import("./types.js").Derivation;
    /**
     * the recognition of R
     */
    chart: import("./earley.js").Chart;
    /**
     * the completed items of
     * `text` over R
     */
    roots: import("./types.js").Item[];
    /**
     * for each token of R, whether it is
     * synthetic, by its provenance
     */
    synthetic: boolean[];
    /**
     * for each token of the stage's input, its
     * index in R
     */
    originalAt: number[];
    /**
     * for each restoration record, the index of
     * its synthetic token in R
     */
    recordAt: number[];
};
export type ElisionCheckWatch = {
    ranked: (outcome: {
        ranking: import("./rank.js").Ranking | null;
        counted: boolean;
        representative?: import("./types.js").Rope | null;
    }) => void;
};
export type WorkCounts = {
    /**
     * distinct family summaries taken by items
     */
    familySummaries: number;
    /**
     * deletion automaton transitions and relation rows
     */
    familySteps: number;
    /**
     * shared close and cycle summaries interned
     */
    closeStates: number;
    /**
     * shared close sequence links interned
     */
    closeSequences: number;
    /**
     * finite structural states interned
     */
    structuralStates: number;
    /**
     * structural transitions computed
     */
    structuralTransitions: number;
    /**
     * subtraction rows with a matching ancestor
     */
    projectionWithAncestor: number;
    /**
     * subtraction rows without a matching ancestor
     */
    projectionWithoutAncestor: number;
    /**
     * reused subtraction rows with a matching ancestor
     */
    projectionCacheWithAncestor: number;
    /**
     * reused subtraction rows without a matching ancestor
     */
    projectionCacheWithoutAncestor: number;
    /**
     * distinct packed forest edges
     */
    packedEdges: number;
    /**
     * summary results stored per traversal
     */
    summaryContexts: number;
    /**
     * distinct boundary records used in recognitions
     */
    boundaryRecords: number;
    /**
     * the items that the recognizer made
     */
    items: number;
    /**
     * the captured parts that the recognizer made
     */
    captures: number;
    /**
     * the steps that find a captured part from
     * the last one, or that list every part at once
     */
    captureSteps: number;
    /**
     * the entries of a production's captures
     * that an advance or a formatter reads to find the capture at a position
     */
    captureLookups: number;
    /**
     * the ways of building an item that the
     * recognizer compares with a new way, to find it already there, or that
     * it indexes for that
     */
    edgeChecks: number;
    /**
     * the conditions that an advance reads to
     * find those ready at its dot
     */
    conditions: number;
    /**
     * the nodes of conditions and terms that an
     * evaluation visits, each counted before it is evaluated, also where the
     * evaluation halts for a nested parse
     */
    visits: number;
    /**
     * the tokens that a value test or value()
     * visits
     */
    valueSteps: number;
    /**
     * the tags that a union of tag sets or an entry of
     * a classifier adds to a set or copies, and those that an intersection,
     * a difference, a comparison or a test of tag sets reads
     */
    tags: number;
    /**
     * the implications, and their tags and
     * the token's, that the closure of a token's tags reads
     */
    implications: number;
    /**
     * the steps of the readers and walks of a
     * document, of its notation's tree and of its DOM, in the library and in
     * the tools, plus candidate lookups and enumeration in competitor evidence
     */
    walkSteps: number;
    /**
     * the symbols and captures that lowering and
     * the checks of a definition add to a sequence or copy, the helpers
     * that lowering moves on its list of those waiting, and the positions,
     * captures and conditions of a production that it indexes
     */
    lowering: number;
    /**
     * the productions, alternatives and symbols
     * that the closures over a grammar's rules read: the nullable rules, the
     * rules that can read, and those that can emit
     */
    closures: number;
    /**
     * the items of an emission and the alternatives
     * of a rule that the checks of a definition and the audit read, and the
     * nodes of the expressions that the audit walks
     */
    clauses: number;
    /**
     * the items, edges, rules and arcs that the
     * grouping of rules for the cycle context of a ranking reads
     */
    groups: number;
    /**
     * the steps, edges, dependencies and rules
     * of a context that a traversal of a forest for a ranking reads
     */
    traversal: number;
    /**
     * the names, stages and documents that a splice
     * of a pipeline checks or copies
     */
    splice: number;
    /**
     * the characters, words, lines and cells that the
     * formatters of diagnostics and the tools' scans of a text read
     */
    text: number;
    /**
     * the constant versions inspected for flat splats
     */
    splatPreparations: number;
    /**
     * the writer and guarded writer copies made during flat splat preparation
     */
    splatWriters: number;
    /**
     * the definitions of template instances that the build expands
     */
    templateExpansions: number;
    /**
     * the definitions that the build expands to check template calls
     */
    templateValidations: number;
    /**
     * the supports of entry faults that a
     * recognition records: callers that wait for a failed entry with open
     * neighbour obligations
     */
    entryRequests: number;
    /**
     * distinct ordinary returns offered to a marked waiting edge
     */
    entryDeliveries: number;
    /**
     * the supports that settle by an inquiry
     * of their continuation, after their run
     */
    entryInquiries: number;
    /**
     * the inquiries of a continuation symbol
     * that an earlier inquiry answers
     */
    entryMemoHits: number;
    /**
     * the chart items that the inquiries examine
     */
    entryStates: number;
    /**
     * the most supports that wait for an
     * inquiry at one time
     */
    entryPeakSupports: number;
    /**
     * the most of each
     * count that the work may reach
     */
    budget?: Partial<Record<WorkKind, number>>;
};
export type WorkKind = "boundaryRecords" | "familySummaries" | "familySteps" | "closeStates" | "closeSequences" | "structuralStates" | "structuralTransitions" | "projectionWithAncestor" | "projectionWithoutAncestor" | "projectionCacheWithAncestor" | "projectionCacheWithoutAncestor" | "packedEdges" | "summaryContexts" | "items" | "captures" | "captureSteps" | "captureLookups" | "edgeChecks" | "conditions" | "visits" | "valueSteps" | "tags" | "implications" | "walkSteps" | "lowering" | "closures" | "clauses" | "groups" | "traversal" | "splice" | "text" | "splatPreparations" | "splatWriters" | "templateExpansions" | "templateValidations" | "entryDeliveries" | "entryRequests" | "entryInquiries" | "entryMemoHits" | "entryStates" | "entryPeakSupports";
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
export declare const WORK_KINDS: readonly WorkKind[];
/**
 * Counts of every kind at zero, for a test to set as `hooks.work`.
 * @param {Partial<Record<WorkKind, number>>} [budget]
 * @returns {WorkCounts}
 */
export declare function newWork(budget?: Partial<Record<WorkKind, number>>): WorkCounts;
/**
 * A count of `hooks.work` past its budget. It is no GencmuError, so no
 * handler of the library's catches it.
 */
export declare class WorkBudget extends Error {
}
/**
 * Counts one or more of `work`, and throws a WorkBudget if that passes its
 * budget.
 * @param {WorkCounts} work
 * @param {WorkKind} kind
 * @param {number} [steps]
 */
export declare function countWork(work: WorkCounts, kind: WorkKind, steps?: number): void;
export type QueryWindow50 = {
    site: {
        document?: string;
        at: [number, number];
    } | undefined;
    rule: string;
    kind: string;
    ambient: [number, number];
    coverage: [number, number];
    priorityEnd: number;
    restored: boolean;
};
/**
 * @typedef {{site: { document?: string, at: [number, number] } | undefined,
 *   rule: string, kind: string, ambient: [number, number],
 *   coverage: [number, number], priorityEnd: number, restored: boolean}} QueryWindow50
 */
/** @type {{diagnosticMessage:((node:import("./types.js").DerivationRule,recipe:import("./types.js").Recipe)=>void)|null,boundaryAdmission:((splits:any[],chart:any)=>void)|null, familyAlignment: ((summary:boolean, direct:boolean) => void)|null, elisionCheck: ((run: ElisionCheckRun) => ElisionCheckWatch) | null, work: WorkCounts | null, slotAdmission: ((statistics: {chartFacts:number,groups:number,candidateEdges:number,retainedEdges:number,boundarySplits?:any[]}) => void) | null, memoLimit: number | null, memoInsert: ((key: string) => void) | null, memoHit: ((key: string, alignedActive: number) => void) | null, alignedQuery: ((change: number) => void) | null, oracle50: ((check: any) => void) | null, queryContext50: ((window: QueryWindow50) => [number, number] | undefined) | null, queryFailure50: ((window: QueryWindow50, error: import("./errors.js").GencmuError) => void) | null, queryAnswer50: ((window: QueryWindow50, result: boolean | import("./types.js").TagSet) => void) | null, phase50: ((event: PhaseEvent) => void) | null}} */
export declare const hooks: {
    diagnosticMessage: ((node: import("./types.js").DerivationRule, recipe: import("./types.js").Recipe) => void) | null;
    boundaryAdmission: ((splits: any[], chart: any) => void) | null;
    familyAlignment: ((summary: boolean, direct: boolean) => void) | null;
    elisionCheck: ((run: ElisionCheckRun) => ElisionCheckWatch) | null;
    work: WorkCounts | null;
    slotAdmission: ((statistics: {
        chartFacts: number;
        groups: number;
        candidateEdges: number;
        retainedEdges: number;
        boundarySplits?: any[];
    }) => void) | null;
    memoLimit: number | null;
    memoInsert: ((key: string) => void) | null;
    memoHit: ((key: string, alignedActive: number) => void) | null;
    alignedQuery: ((change: number) => void) | null;
    oracle50: ((check: any) => void) | null;
    queryContext50: ((window: QueryWindow50) => [number, number] | undefined) | null;
    queryFailure50: ((window: QueryWindow50, error: import("./errors.js").GencmuError) => void) | null;
    queryAnswer50: ((window: QueryWindow50, result: boolean | import("./types.js").TagSet) => void) | null;
    phase50: ((event: PhaseEvent) => void) | null;
};
/**
 * Whether a fault is on, at one of its sites. A fault that is on counts the
 * site as entered.
 * @param {string} name
 * @param {string} [site] the site, for a fault with several
 * @returns {boolean}
 */
export declare function fault(name: string, site?: string): boolean;
export type PhaseEvent = {
    phase: "load" | "lowering" | "specialization" | "recognition" | "messages" | "publication";
    stage: string | null;
    edge: "enter" | "exit";
    failed?: boolean;
    refused?: boolean;
};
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
export declare function inPhase<T>(phase: PhaseEvent["phase"], stage: string | null, run: () => T, failed?: (value: T) => boolean): T;
