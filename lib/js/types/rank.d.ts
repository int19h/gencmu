import { ErasedClasses } from "./erased-classes.js";
import { Measures } from "./measures.js";
import type { Action, Derivation, Item, KeyStep, Lean, Production, Rope, RopeLeaf, Token } from "./types.js";
export type Candidate = {
    seq: Rope;
    alts: Rope[];
    at: Count;
};
export type WinningProofs = {
    examples: Candidate[];
    count: number;
    parts?: WinningProofs[];
    choices?: WinningProofs[];
    edge?: {
        item: Item;
        indices: number[];
    };
};
export type Difference = {
    left: Action | null;
    right: Action | null;
    index: Count;
};
export type Count = number | bigint;
export type Ranking = {
    verdict: import("./types.js").Verdict;
    first: Rope;
    second: Rope | null;
    witness: [Action | null, Action | null] | null;
    profile: Profile;
    rawWitnessCounted: boolean | null;
    /**
     * with the runtime witness marks,
     * whether the count counted W(D); null without marks
     */
    witnessCounted: boolean | null;
};
/**
 * The rope of a sequence of actions, for a derivation that no ranking
 * built: the witness hook's W(D) (tests/README.md).
 * @param {Iterable<Action>} sequence
 * @returns {Rope}
 */
export declare function ropeOf(sequence: Iterable<Action>): Rope;
/**
 * @param {Action} action
 * @returns {RopeLeaf}
 */
declare function leaf(action: Action): RopeLeaf;
/**
 * @param {Rope} left
 * @param {Rope} right
 * @returns {Rope}
 */
declare function concat(left: Rope, right: Rope): Rope;
/**
 * The actions of a rope, in order.
 * @param {Rope} rope
 * @returns {Generator<Action>}
 */
declare function actions(rope: Rope): Generator<Action>;
/**
 * @param {Production} production
 * @returns {boolean}
 */
export declare function isTransparent(production: Production): boolean;
/**
 * @param {Action} action
 * @returns {boolean}
 */
declare function visible(action: Action): boolean;
/**
 * The first differing pair of two ropes' actions, visible ones only or all.
 * @param {Rope} left
 * @param {Rope} right
 * @param {boolean} onlyVisible
 * @returns {Difference | null}
 */
export declare function firstDifference(left: Rope, right: Rope, onlyVisible: boolean): Difference | null;
/**
 * @param {{left: Action, right: Action}} difference
 * @param {Lean} lean
 * @returns {number}
 */
declare function decide(difference: {
    left: Action;
    right: Action;
}, lean: Lean): number;
/**
 * @param {Rope} left
 * @param {Rope} right
 * @param {Lean} lean
 * @returns {number}
 */
export declare function totalOrder(left: Rope, right: Rope, lean: Lean): number;
export type TraversalContext = Set<string>;
export type CompletionEdge = Extract<import('./types.js').Edge, {
    kind: 'complete';
}>;
export type CountSummary = {
    all: number;
    measure: import('./measures.js').Measure | null;
    w: boolean;
    member: boolean;
};
export type WitnessFrame = {
    proof: import('./witness.js').WitnessProof;
    item: Item;
    context: TraversalContext;
    parts: (Rope | WitnessFrame)[] | null;
    result: Rope | null;
    before?: Rope;
    after?: Rope;
};
export type SummaryPair = {
    ordinary: ElisionSummary;
    canonical: ElisionSummary;
};
export type ActionPair = {
    ordinary: Candidate[];
    canonical: Candidate[];
    measure: import("./measures.js").Measure | null;
};
/** @typedef {Extract<import('./types.js').Edge,{kind:'complete'}>} CompletionEdge */
/** @typedef {{all:number,measure:import('./measures.js').Measure|null,w:boolean,member:boolean}} CountSummary */
/** @typedef {{proof:import('./witness.js').WitnessProof,item:Item,context:TraversalContext,parts:(Rope|WitnessFrame)[]|null,result:Rope|null,before?:Rope,after?:Rope}} WitnessFrame */
/** @typedef {{ordinary:ElisionSummary,canonical:ElisionSummary}} SummaryPair */
/** @typedef {{ordinary:Candidate[],canonical:Candidate[],measure:import("./measures.js").Measure|null}} ActionPair */
/**
 * Ranking in the chart's reading, including projected profiles in the check.
 * A local reader needs the original item identities to deliver its returns.
 * @param {import("./earley.js").Chart} chart @param {boolean} [local]
 */
export declare function rankerForChart(chart: import("./earley.js").Chart, local?: boolean): Ranker;
export declare class Ranker {
    /** @type {ReturnType<typeof import("./restoration-forest.js").restorationForest>} */ restorationForest: ReturnType<typeof import("./restoration-forest.js").restorationForest>;
    erasures: ErasedClasses;
    /** @type {Item[]} */ rankingRoots: Item[];
    /** @type {Item[]} */ bestRoots: Item[];
    /** @type {Item|null} */ witnessRoot: Item | null;
    /** @type {WitnessFrame|null} */ witnessTree: WitnessFrame | null;
    tokens: import("./tokens.js").Token[];
    measures: Measures;
    /** @type {Profiles} */
    space: Profiles;
    /** @type {(left: Item, right: Item) => boolean} */
    sameSpan: (left: Item, right: Item) => boolean;
    profiles: boolean;
    configured: boolean;
    /** @type {Set<Production>} */ profileProductions: Set<Production>;
    /** @type {any} */ interner: any;
    /** @type {number[] | null} */
    profileProject: number[] | null;
    /** @type {Lean} */
    lean: Lean;
    /** @type {{plain: Map<Item, SummaryPair>, contextual: Map<Item, Map<string, SummaryPair>>}} */
    summaries: {
        plain: Map<Item, SummaryPair>;
        contextual: Map<Item, Map<string, SummaryPair>>;
    };
    /** @type {Map<string, number>} */
    ruleGroups: Map<string, number>;
    /** @type {(rule: string) => number | undefined} */
    groups: (rule: string) => number | undefined;
    /** @type {{plain: Map<Item, ActionPair>, contextual: Map<Item, Map<string, ActionPair>>}} */
    memo: {
        plain: Map<Item, ActionPair>;
        contextual: Map<Item, Map<string, ActionPair>>;
    };
    /** @type {{plain:Map<Item,CountSummary>,contextual:Map<Item,Map<string,CountSummary>>}} */
    counts: {
        plain: Map<Item, CountSummary>;
        contextual: Map<Item, Map<string, CountSummary>>;
    };
    /** @type {Map<Item, RopeLeaf>} */
    closes: Map<Item, RopeLeaf>;
    /** @type {Map<string, RopeLeaf>} */
    reads: Map<string, RopeLeaf>;
    check: boolean;
    rawWitness: boolean;
    /**
     * The runtime witness marks (tests/README.md): for each item of W(D),
     * the indices of its edges that W(D) uses. With marks, the count also
     * says whether it counted a derivation made of marked edges only.
     * Every elision-only check supplies these marks, including without a test hook.
     * @type {Map<Item, Set<number>> | null}
     */
    marks: Map<Item, Set<number>> | null;
    /** @type {import("./ranked-admission.js").RankedAdmission | null} */
    admission: import("./ranked-admission.js").RankedAdmission | null;
    /**
     * @param {Token[]} tokens
     * @param {KeyStep[]} steps the key steps of the directive, in order
     * @param {Lean} lean
     * @param {number[] | null} [project] positions to find cycles over in
     *   place of the items' own, which only a fault of the check of engine
     *   §7 gives (F19)
     */
    constructor(tokens: Token[], steps: KeyStep[], lean: Lean, project?: number[] | null);
    /** @param {Item} item @returns {Candidate[]} */
    candidateSummary(item: Item): Candidate[];
    /** @param {Item} item @param {TraversalContext} [context] @returns {ActionPair} */
    candidatePair(item: Item, context?: TraversalContext): ActionPair;
    /**
     * Visit each profile and lean winner of the last ranking. A continuation
     * keeps the remaining comparison separate from the proof prefix.
     * @param {(item:Item, proofs:WinningProofs) => void} visit
     * @param {() => void} charge
     */
    visitWinningReturns(visit: (item: Item, proofs: WinningProofs) => void, charge: () => void): void;
    /**
     * Unit publication compares the bags of all winning proofs.
     * @param {(proof:Rope) => void} visit
     * @param {() => void} charge
     */
    visitWinningProofs(visit: (proof: Rope) => void, charge: () => void): void;
    /**
     * @param {WinningProofs} proofs
     * @param {() => void} charge
     * @returns {Generator<Rope>}
     */
    winningRopes(proofs: WinningProofs, charge: () => void): Generator<Rope>;
    /** @param {Rope} seq @returns {WinningProofs} */
    winningLeaf(seq: Rope): WinningProofs;
    /** @param {WinningProofs} prefix @param {WinningProofs} suffix @returns {WinningProofs} */
    winningProduct(prefix: WinningProofs, suffix: WinningProofs): WinningProofs;
    /** @param {WinningProofs[]} choices @returns {WinningProofs} */
    winningUnion(choices: WinningProofs[]): WinningProofs;
    /** @param {Candidate} before @param {Candidate} child @param {boolean} [canonical] @returns {Candidate} */
    joinCandidates(before: Candidate, child: Candidate, canonical?: boolean): Candidate;
    /** @param {Item[]} items @param {(item:Item)=>ActionPair} dependency @returns {Rope|null} */
    erasedChoice(items: Item[], dependency: (item: Item) => ActionPair): Rope | null;
    /** @param {Item} item @param {TraversalContext} [context] @returns {SummaryPair} */
    profileSummary(item: Item, context?: TraversalContext): SummaryPair;
    /** The external profile contains at most the named suppression boundary. @param {Item} item @returns {Profile} */
    boundaryProfile(item: Item): Profile;
    /**
     * The summaries of an item in the context that `key` names, which
     * profileSummary has already computed.
     * @param {Item} item
     * @param {string} key
     * @returns {SummaryPair}
     */
    summaryAt(item: Item, key: string): SummaryPair;
    /**
     * The edges of an item that attain the greatest profile in its context.
     * @param {Item} item
     * @param {string} key
     * @returns {import("./types.js").Edge[]}
     */
    keptEdges(item: Item, key: string): import("./types.js").Edge[];
    /**
     * The one leaf for closing an item: every sequence that closes it shares
     * it, rather than each making its own.
     * @param {Item} item
     * @returns {RopeLeaf}
     */
    closeLeaf(item: Item): RopeLeaf;
    /**
     * The one leaf for reading a token as a terminal.
     * @param {number} token
     * @param {string} terminal
     * @param {any} [unit]
     * @returns {RopeLeaf}
     */
    readLeaf(token: number, terminal: string, unit?: any): RopeLeaf;
    /**
     * An item's candidates, each ended by the item's own close.
     * @param {Item} item
     * @returns {Candidate[]}
     */
    full(item: Item): Candidate[];
    /** @param {Item} item @returns {Candidate} */
    silentCandidate(item: Item): Candidate;
    /**
     * @param {Candidate} entry
     * @param {Rope} alt
     * @param {Count} at
     * @returns {Candidate}
     */
    offer(entry: Candidate, alt: Rope, at: Count): Candidate;
    /**
     * @param {Candidate[]} kept
     * @param {Candidate} entry
     * @param {boolean} [canonical]
     * @returns {Candidate[]}
     */
    keep(kept: Candidate[], entry: Candidate, canonical?: boolean): Candidate[];
    /**
     * The number of derivations, capped at two.
     * @param {Item} item
     * @returns {number}
     */
    count(item: Item): number;
    /** @param {Item} item @param {TraversalContext} [context] @returns {CountSummary} */
    countOf(item: Item, context?: TraversalContext): CountSummary;
    /**
     * Check witness membership over the kept products and choices. An
     * erased class uses its incoming edge to identify the marked member.
     * @param {WinningProofs} root
     * @param {Map<Item, Set<number>>} marks
     */
    markedWinningProof(root: WinningProofs, marks: Map<Item, Set<number>>): boolean;
    /** @param {{item:Item,context:TraversalContext}} frame @param {Item} item @returns {TraversalContext} */
    contextBelow(frame: {
        item: Item;
        context: TraversalContext;
    }, item: Item): TraversalContext;
    /** @param {TraversalContext} context */
    contextKey(context: TraversalContext): string;
    /**
     * Replace only erased interiors of concrete W(D). Every outer choice
     * follows the walk's coherent proof, not a union of witness marks (§7.10).
     * @param {import('./witness.js').WitnessProof} proof
     * @returns {Rope|null}
     */
    witnessRepresentative(proof: import('./witness.js').WitnessProof): Rope | null;
    /**
     * T-first best class other than the admitted witness (§7.10). An outside
     * difference changes a root or one edge on its coherent proof. Shared
     * candidate summaries supply that edge's prefixes and children. Erased
     * interiors supply only their class representatives.
     * @param {Rope} witness @returns {Rope|null}
     */
    firstCompetitor(witness: Rope): Rope | null;
    /**
     * @template T
     * @param {Item} root
     * @param {{plain: Map<Item, T>, contextual: Map<Item, Map<string, T>>}} memo
     * @param {(item: Item, dependency: (item: Item) => T, key: string) => T} combine
     *   `key` names the item's context
     * @param {T} cut the value of a dependency that would close a cycle
     * @param {((item: Item, key: string) => import("./types.js").Edge[]) | null} [edgesOf]
     *   the edges whose children `combine` reads, if not all
     * @param {TraversalContext} [initialContext]
     * @returns {T}
     */
    traverse<T>(root: Item, memo: {
        plain: Map<Item, T>;
        contextual: Map<Item, Map<string, T>>;
    }, combine: (item: Item, dependency: (item: Item) => T, key: string) => T, cut: T, edgesOf?: ((item: Item, key: string) => import("./types.js").Edge[]) | null, initialContext?: TraversalContext): T;
    /**
     * @param {Item[]} roots
     */
    groupRules(roots: Item[]): void;
    /** @param {Candidate[]} candidates @returns {Candidate} */
    displayCandidates(candidates: Candidate[]): Candidate;
    /**
     * @param {Item[]} roots
     * @param {import("./unit-ranking.js").UnitResolution} [resolution] lexical edges for one ranking of producer roots
     * @returns {Ranking | null} null when every derivation is cyclic
     */
    rank(roots: Item[], resolution?: import("./unit-ranking.js").UnitResolution): Ranking | null;
}
/**
 * @param {Rope} rope
 * @returns {Derivation}
 */
export declare function derivationTree(rope: Rope): Derivation;
export type ElisionSeq = ElisionNode | {
    size: 0;
};
export type ElisionNode = {
    size: Count;
    first: number;
    last: number;
    left?: ElisionSeq;
    right?: ElisionSeq;
};
export type ElisionSummary = {
    /**
     * null when there is no derivation
     */
    profile: Profile | null;
    least: number;
    total: number;
    kept: Set<number>;
};
/**
 * @param {ElisionSeq} left
 * @param {ElisionSeq} right
 * @returns {ElisionSeq}
 */
declare function concatElisions(left: ElisionSeq, right: ElisionSeq): ElisionSeq;
/**
 * @param {ElisionSeq} left
 * @param {ElisionSeq} right
 * @returns {number}
 */
export declare function compareElisions(left: ElisionSeq, right: ElisionSeq): number;
export type ElisionCursor = {
    stack: ElisionSeq[];
    taken: Count;
};
export declare const internals: {
    actions: typeof actions;
    firstDifference: typeof firstDifference;
    totalOrder: typeof totalOrder;
    decide: typeof decide;
    visible: typeof visible;
    concat: typeof concat;
    leaf: typeof leaf;
    concatElisions: typeof concatElisions;
};
export type SpanVector = [number, number, Count][];
export type Component = SpanVector | Count | ElisionSeq;
export type Profile = [Count, Count, Count, ...Component[]];
/** @typedef {[number, number, Count][]} SpanVector */
/**
 * One component of a profile: the counts of one key step's pattern over
 * the spans, the sum of the counts, or the sequence of the starting
 * positions (engine §6).
 * @typedef {SpanVector | Count | ElisionSeq} Component
 */
/**
 * A derivation's measure followed by its grammar-key components (engine §6).
 * @typedef {[Count,Count,Count,...Component[]]} Profile
 */
/**
 * The profiles of one ranking: how the key steps of its directive count
 * occurrences, add profiles and compare them (engine §6).
 */
export declare class Profiles {
    steps: KeyStep[];
    /** @type {any} */ tokens: any;
    /** @type {import("./patterns.js").TerminalResolution50|null} */ resolveTerminal50: import("./patterns.js").TerminalResolution50 | null;
    /** @type {any} */ interner: any;
    /** @type {Map<string,boolean>} */ matches: Map<string, boolean>;
    /** @type {WeakMap<object,number>} */ tagIds: WeakMap<object, number>;
    nextTag: number;
    valueTests: boolean[];
    /** @internal */ structuralTests: boolean[];
    /** @internal @type {import("./earley.js").ParseContext|null} */ context: import("./earley.js").ParseContext | null;
    /** @type {import("./patterns.js").PatternMachine|null} */ patterns: import("./patterns.js").PatternMachine | null;
    /** @type {Map<string,string>|null} */ spanValues: Map<string, string> | null;
    /** @type {Map<string,number>} */ tagKeys: Map<string, number>;
    /** @type {Profile} */
    zero: Profile;
    /** @type {Measures|null} */ measures: Measures | null;
    /** @type {Map<number, ElisionSeq>} */
    leaves: Map<number, ElisionSeq>;
    /** @param {KeyStep[]} steps */
    constructor(steps: KeyStep[]);
    /** @param {any} node @returns {boolean} */
    possible(node: any): boolean;
    /**
     * @param {any} node @param {number} p @param {number} q
     * @param {import("./patterns.js").PatternMachine|null} [patterns]
     * @returns {Profile}
     */
    occurrence(node: any, p: number, q: number, patterns?: import("./patterns.js").PatternMachine | null): Profile;
    /**
     * One occurrence in the component of a step. An empty span counts
     * nothing under `leftmost-longest`.
     * @param {number} index
     * @param {number} p
     * @param {number} q
     * @returns {Component}
     */
    one(index: number, p: number, q: number): Component;
    /**
     * The one sequence of a single occurrence at a position.
     * @param {number} at
     * @returns {ElisionSeq}
     */
    leaf(at: number): ElisionSeq;
    /**
     * Adds profiles component by component. The positions of `left` precede
     * those of `right`.
     * @param {Profile} left
     * @param {Profile} right
     * @returns {Profile}
     */
    sum(left: Profile, right: Profile): Profile;
    /**
     * Compares two profiles step by step. A negative result means that the
     * left profile is the greater, so the left derivation wins (engine §6).
     * @param {Profile} left
     * @param {Profile} right
     * @returns {number}
     */
    compare(left: Profile, right: Profile): number;
    /** @param {Profile} profile @param {import("./measures.js").Measure} measure @returns {Profile} */
    charge(profile: Profile, measure: import("./measures.js").Measure): Profile;
    /**
     * Counts every completed nonempty occurrence in a chosen derivation,
     * and no elision (engine §7).
     * @param {Derivation} root
     * @param {any} [tokens]
     * @returns {Profile}
     * @param {import("./patterns.js").PatternMachine|null} [patterns]
     */
    derivationProfile(root: Derivation, tokens?: any, patterns?: import("./patterns.js").PatternMachine | null): Profile;
}
export {};
