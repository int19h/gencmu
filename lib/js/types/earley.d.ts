import { TreeIdentities } from "./tree-identities.js";
import { BoundaryAnnotations } from "./boundary-annotations.js";
import { PatternMachine } from "./patterns.js";
import { CloseObservations } from "./close-observations.js";
import { FamilySummaries } from "./family-summaries.js";
import { GencmuError } from "./errors.js";
import { Sources } from "./tokens.js";
import { rankedFrameTable } from "./ranked-frame.js";
import type { Argument, Condition, Derivation, Edge, Expectation, LoweredGrammar, Production, Scope, Captured, SpanValue, SymbolTest, TagSet, TermValue } from "./types.js";
import type { CloseEvent, CloseObservation } from "./close-observations.js";
import type { Token } from "./tokens.js";
import type { UnicodeTable } from "./unicode.js";
export type Chart = {
    sets: ChartSet[];
    start: number;
    end: number;
    /**
     * reads a set without
     * making it: a set the recognizer never reached is empty
     */
    setAt: (position: number) => ChartSet;
    /**
     * the last position whose set holds an item
     */
    furthest: number;
    context: ParseContext;
    frames: ReturnType<typeof rankedFrameTable> | null;
    closeRequested?: boolean;
    boundaryFailures?: any[];
    rootRequest?: (item: Item) => boolean;
    slotFor50?: (item: Item, selected?: Item[]) => any;
    lexicalLeft50?: bigint;
    family?: FamilySummaries | null;
    familyTrace?: Map<Item, {
        event: CloseEvent;
        permitted: boolean;
    }[]> | null;
};
export type QualifiedObservation = {
    end: number;
    tags: TagSet;
    observation: CloseObservation | null;
    familyAligned: boolean | null;
    direct: boolean | null;
    proof?: Item;
};
/**
 * @import { Argument, CharacterClass, Condition, Derivation, DerivationRule, Edge, Expectation, GrammarSymbol, LoweredGrammar, Production, ReadyCondition, Scope, Captured, SpanValue, SymbolTest, TagSet, Term, TermValue } from "./types.js"
 * @import { CloseEvent, CloseObservation } from "./close-observations.js"
 * @import { Token } from "./tokens.js"
 * @import { UnicodeTable } from "./unicode.js"
 */
/**
 * A chart: one set per position of the span it was run over.
 * @typedef {object} Chart
 * @property {ChartSet[]} sets
 * @property {number} start
 * @property {number} end
 * @property {(position: number) => ChartSet} setAt reads a set without
 *   making it: a set the recognizer never reached is empty
 * @property {number} furthest the last position whose set holds an item
 * @property {ParseContext} context
 * @property {ReturnType<typeof rankedFrameTable>|null} frames
 * @property {boolean} [closeRequested]
 * @property {any[]} [boundaryFailures]
 * @property {(item:Item)=>boolean} [rootRequest]
 * @property {(item:Item, selected?:Item[])=>any} [slotFor50]
 * @property {bigint} [lexicalLeft50]
 * @property {FamilySummaries|null} [family]
 * @property {Map<Item,{event:CloseEvent,permitted:boolean}[]>|null} [familyTrace]
 */
/**
 * One eligible completion, detached from the chart and its proof edges.
 * Family qualification fixes the candidate, so its alignment is final here.
 * @typedef {{end:number, tags:TagSet, observation:CloseObservation|null, familyAligned:boolean|null, direct:boolean|null, proof?:Item}} QualifiedObservation
 */
export declare class TagInterner {
    /** @type {TagSet[]} */
    sets: TagSet[];
    /** @type {Map<bigint|string, number>} */
    ids: Map<bigint | string, number>;
    /** @type {Map<string,bigint>} */
    bits: Map<string, bigint>;
    /** @type {WeakMap<TagSet,number>} */
    identities: WeakMap<TagSet, number>;
    constructor();
    /**
     * @param {TagSet} tags
     * @returns {number}
     */
    intern(tags: TagSet): number;
    /**
     * @param {number} id
     * @returns {TagSet}
     */
    get(id: number): TagSet;
}
/** The structural reads reached so far in one stage invocation. */
export declare class StructuralReads {
    /** @type {Map<string, any>} */
    patterns: Map<string, any>;
    /** @type {Map<string, any[]>} */
    plans: Map<string, any[]>;
    size: number;
    work: number;
    /** @param {any[]} masks @param {any} pattern @param {any} reader @returns {never} */
    request(masks: any[], pattern: any, reader: any): never;
}
/** @param {Pick<Production,"elided"|"elidedTest"|"elidedValue">} production @returns {boolean} */
export declare function omissionAllowed(production: Pick<Production, "elided" | "elidedTest" | "elidedValue">): boolean;
/** @param {ParseContext} context @param {string} terminal @param {number} at @returns {number} */
export declare function structuralRead(context: ParseContext, terminal: string, at: number): number;
/** The definition's own post-selection clauses read its working root (§4.1).
 * @param {ParseContext} context @param {Item} item @returns {number} */
export declare function workingStructure(context: ParseContext, item: Item): number;
/**
 * @param {ParseContext} context
 * @param {string} terminal
 * @param {number} at
 * @returns {CloseObservation|null}
 */
export declare function terminalObservation(context: ParseContext, terminal: string, at: number): CloseObservation | null;
/**
 * Read close evidence from an already chosen proof. The table belongs to
 * publication. Recognition items, erased classes and the ranker never
 * read it. Ranked entries use the actual selected prefix and capture slots.
 * @param {ParseContext} context @param {Derivation} root
 * @returns {WeakMap<Derivation,{observation:CloseObservation,edges:CloseObservation[]}>}
 */
export declare function selectedCloses(context: ParseContext, root: Derivation): WeakMap<Derivation, {
    observation: CloseObservation;
    edges: CloseObservation[];
}>;
export declare class ParseContext {
    lowered: LoweredGrammar;
    /** @type {Map<string, any> | undefined} */
    unitFamilies50: Map<string, any> | undefined;
    /** @type {Set<string> | undefined} */
    unitLeftSensitive: Set<string> | undefined;
    /** @type {bigint} */
    unitLeftNames: bigint;
    /** @type {Map<string, import("./format50/unit-selectors.js").UnitSelector> | undefined} */
    unitNeighbors50: Map<string, import("./format50/unit-selectors.js").UnitSelector> | undefined;
    /** @type {Map<string,{terminal?:string,test:SymbolTest}>|undefined} */
    physicalNeighbors50: Map<string, {
        terminal?: string;
        test: SymbolTest;
    }> | undefined;
    /** @type {import("./format50/unit-vocabulary.js").DefaultUnitVocabulary | undefined} */
    unitDefault50: import("./format50/unit-vocabulary.js").DefaultUnitVocabulary | undefined;
    /** @type {Map<Production,import("./format50/unit-vocabulary.js").UnitVocabulary> | undefined} */
    unitOutput50: Map<Production, import("./format50/unit-vocabulary.js").UnitVocabulary> | undefined;
    /** @type {((production:Production,name:string)=>import("./format50/unit-vocabulary.js").UnitVocabulary)|undefined} */
    unitCaptured50: ((production: Production, name: string) => import("./format50/unit-vocabulary.js").UnitVocabulary) | undefined;
    /** @type {Map<string,()=>string> | undefined} */
    unitPayloads50: Map<string, () => string> | undefined;
    /** @type {((family: string, start: number, left: bigint, purpose: string, demand?: (source: EntryRun50, project?: EntryProjection50) => void) => any) | undefined} */
    unitAt50: ((family: string, start: number, left: bigint, purpose: string, demand?: (source: EntryRun50, project?: EntryProjection50) => void) => any) | undefined;
    /** @type {Map<string, string> | undefined} */
    unitTargets50: Map<string, string> | undefined;
    /** @type {((restored:ParseContext, originalAt:number[])=>void)|undefined} */
    restoreUnits50: ((restored: ParseContext, originalAt: number[]) => void) | undefined;
    boundaries: import("./boundary.js").BoundaryRecords | null;
    /** @type {any} */
    emissionBoundaries: any;
    structuralReads: StructuralReads | undefined;
    patterns: PatternMachine | null;
    closeRules: Set<string>;
    /** @type {CloseObservations|null} */
    closes: CloseObservations | null;
    /** @type {TreeIdentities|null} */ trees: TreeIdentities | null;
    /** @type {Map<string,number>|null} */ treeSeals: Map<string, number> | null;
    tokens: Token[];
    /** Where each run of the tokens lies in the text (engine §1). */
    sources: Sources;
    sourceText: string[];
    unicode: UnicodeTable;
    interner: TagInterner;
    /** @type {Map<string, NonNullable<Captured>>} */
    captured: Map<string, NonNullable<Captured>>;
    /**
     * How the recognizer reads elidable optionals: null as engine §4 says,
     * "reconstruction" in the mode of engine §7.4, or "mandatory", the old
     * contract, where an elidable optional is never empty (a fault).
     * @type {null | "reconstruction" | "mandatory"}
     */
    mode: null | "reconstruction" | "mandatory";
    /**
     * For each token, whether it is a synthetic token of engine §7.2, by
     * its provenance; null where none is.
     * @type {boolean[] | null}
     */
    synthetic: boolean[] | null;
    /**
     * On the context of the reconstructed input of engine §7, how its
     * observations reach the stage's input; null elsewhere.
     * @type {Reconstruction | null}
     */
    recon: Reconstruction | null;
    /** Whether the check of engine §7 is running over this context's input. */
    checking: boolean;
    /**
     * Each token's exact stored value, for symbol tests and value(),
     * cached on its first observation (engine §4, §5).
     * @type {(string | undefined)[]}
     */
    storedValues: (string | undefined)[];
    /**
     * For each position, the first token at or after it whose value is not
     * empty, made on the first value test. A test then skips a run of
     * silent tokens in one step, rather than walking it each time.
     * @type {Int32Array | null}
     */
    nextSounding: Int32Array | null;
    dots: number;
    /** @type {Map<string, QueryAnswer>} */
    nested: Map<string, QueryAnswer>;
    /** @type {Map<string, {held: boolean, demands: NestedDemand50[]}>} */
    prefixAnswers50: Map<string, {
        held: boolean;
        demands: NestedDemand50[];
    }>;
    /** @type {Map<string, QualifiedObservation[]>} */
    qualified: Map<string, QualifiedObservation[]>;
    /** @type {Set<string>} */
    inProgress: Set<string>;
    /** @internal Collect failure paths for an ordinary stage with diagnostic clauses. */
    diagnose50: boolean;
    /** @internal A query reached only by a private ordinary return. */
    privateReturn50: boolean;
    /** Where the input of the recognition now running begins. */
    inputStart: number;
    /** Where it ends. */
    inputEnd: number;
    /** @type {[number,number] | undefined} the bounds in original token coordinates */
    ambient: [number, number] | undefined;
    /**
     * When set, the recognizer records what happens at one position of the
     * top-level parse, for diagnostics (see diagnostics.js, trace).
     * @type {{position: number, events: TraceEvent[], depth: number} | null}
     */
    trace: {
        position: number;
        events: TraceEvent[];
        depth: number;
    } | null;
    /**
     * @param {LoweredGrammar} lowered
     * @param {Token[]} tokens
     * @param {string[]} sourceText the text's code points
     * @param {UnicodeTable} unicode
     * @param {TagInterner} [interner] the interner of another context whose
     *   tag numbers this one shares, as the check of engine §7 shares the
     *   main parse's
     * @param {StructuralReads} [structuralReads]
     */
    constructor(lowered: LoweredGrammar, tokens: Token[], sourceText: string[], unicode: UnicodeTable, interner?: TagInterner, structuralReads?: StructuralReads);
}
export type Reconstruction = {
    /**
     * the context of O, the main parse's,
     * whose memo and active queries the check shares
     */
    observed: ParseContext;
    /**
     * π: for each position of R, the number of
     * original tokens before it
     */
    project: number[];
    /**
     * whether observations read R itself, as the old
     * contract did (a fault)
     */
    raw: boolean;
    /**
     * whether the witness membership read ignores silent ranking
     */
    rawSilent?: boolean;
    /**
     * the contexts of queries
     * that a fault sends elsewhere, by fault
     */
    faulty: Map<string, ParseContext>;
};
export type TraceEvent = {
    kind: "predicted" | "advanced" | "completed" | "dropped";
    production: Production;
    /**
     * the dot of the item made, or of the item refused
     */
    dot: number;
    origin: number;
    /**
     * for a drop, the condition that failed
     */
    condition?: Condition;
    /**
     * for a drop, the test of the symbol the item
     * would have advanced over, which did not hold
     */
    test?: SymbolTest;
};
/**
 * How the recognition of the reconstructed input R observes the stage's
 * input O (engine §7.3, §7.5).
 * @typedef {object} Reconstruction
 * @property {ParseContext} observed the context of O, the main parse's,
 *   whose memo and active queries the check shares
 * @property {number[]} project π: for each position of R, the number of
 *   original tokens before it
 * @property {boolean} raw whether observations read R itself, as the old
 *   contract did (a fault)
 * @property {boolean} [rawSilent] whether the witness membership read ignores silent ranking
 * @property {Map<string, ParseContext>} faulty the contexts of queries
 *   that a fault sends elsewhere, by fault
 */
/**
 * Something the recognizer did at the traced position: an item predicted,
 * advanced or completed there, or an advance that a condition refused.
 * @typedef {object} TraceEvent
 * @property {"predicted" | "advanced" | "completed" | "dropped"} kind
 * @property {Production} production
 * @property {number} dot the dot of the item made, or of the item refused
 * @property {number} origin
 * @property {Condition} [condition] for a drop, the condition that failed
 * @property {SymbolTest} [test] for a drop, the test of the symbol the item
 *   would have advanced over, which did not hold
 */
export declare class Item {
    production: Production;
    dot: number;
    origin: number;
    slots: Captured;
    /** @type {any} */
    boundary: any;
    /** @type {BoundaryAnnotations|null} */
    boundaryAnnotations: BoundaryAnnotations | null;
    prefix: number;
    structure: number;
    /** @type {CloseObservation|null} */
    observationPrefix: CloseObservation | null;
    /** @type {CloseObservation|null} */
    observation: CloseObservation | null;
    /** @type {import("./family-summaries.js").FamilySummary|null} */
    familySummary: import("./family-summaries.js").FamilySummary | null;
    tagId: number;
    end: number;
    previous: Item | null;
    child: Item | null;
    /** @type {Edge[] | null} */
    more: Edge[] | null;
    strict: boolean;
    restores: boolean;
    queued: boolean;
    silentSettled50: boolean;
    /** @type {{proofs: import("./rank.js").WinningProofs, resolved: boolean} | undefined} */
    silentChoice50: {
        proofs: import("./rank.js").WinningProofs;
        resolved: boolean;
    } | undefined;
    status50: number;
    /**
     * @param {Production} production
     * @param {number} dot
     * @param {number} origin
     * @param {Captured} slots
     * @param {Item | null} previous
     * @param {Item | null} child
     */
    constructor(production: Production, dot: number, origin: number, slots: Captured, previous: Item | null, child: Item | null);
    get complete(): boolean;
    /**
     * Every way the item was built, in the order they were found.
     * @returns {Edge[]}
     */
    get edges(): Edge[];
}
export declare class ChartSet {
    position: number;
    /** @type {Item[]} */
    items: Item[];
    /** @type {Map<number | string, Item>} */
    index: Map<number | string, Item>;
    /** @type {Item[]} */
    queue: Item[];
    head: number;
    /** @type {Map<string, Item[]>} */
    waiting: Map<string, Item[]>;
    /** @type {Map<string, Item[]>} */
    nullable: Map<string, Item[]>;
    /**
     * The rules already predicted here, each with whether that prediction
     * was strict (engine §7.4).
     * @type {Map<string, boolean>}
     */
    predicted: Map<string, boolean>;
    /**
     * The rules predicted here with productions not made items, since they
     * begin with a terminal the next token does not carry; kept for saying
     * what could have come next (see expectedAt). A rule, not each of its
     * productions for ordinary rules: a long text skips millions. Bound
     * productions retain the lexical conditions that already passed.
     * @type {(string | Production)[]}
     */
    skipped: (string | Production)[];
    /** @param {number} position */
    constructor(position: number);
}
/**
 * A nested parse whose answer is not yet known, which the evaluation that
 * needs it halts for (engine §4). The recognizer then parses that span on a
 * stack of its own, so that a chain of nested parses costs heap and not the
 * call stack. The evaluation returns HALT. Each part of it that has more
 * to do adds a frame of what is left as HALT leaves it (pause). The answer
 * then goes through the frames, the innermost first, and the evaluation
 * goes on from where it halted. Starting it again would evaluate
 * the parts before the halt once for each query, the square of their number.
 */
declare class Pending {
    /** @type {any} */
    slot: any;
    context: ParseContext;
    kind: "prefix" | "suffix" | "tags" | "whole";
    rule: string;
    start: number;
    end: number;
    at: [number, number] | null;
    key: string;
    unseen: boolean;
    /** @type {[number,number] | undefined} */ ambient: [number, number] | undefined;
    receiverEnd: number;
    errorFree: boolean;
    /** @type {((items:Item[])=>void)|undefined} */
    proofs: ((items: Item[]) => void) | undefined;
    observeProofs: boolean;
    /** @type {((error: GencmuError) => void) | null} */
    failedRequest: ((error: GencmuError) => void) | null;
    /** @type {((source: EntryRun50) => void) | null} */
    readFaults: ((source: EntryRun50) => void) | null;
    /** @type {import("./testing.js").QueryWindow50 | undefined} */
    observedWindow: import("./testing.js").QueryWindow50 | undefined;
    /** The count of aligned queries when the query halted (engine §4.3). */
    asked: number;
    /** @type {import("./types.js").AlignedSpan|null} */
    aligned: import("./types.js").AlignedSpan | null;
    /** @type {string|null} */
    qualificationKey: string | null;
    /**
     * What the halted evaluation has left to do, the innermost part first.
     * Each frame takes the value of the part inside it and gives its own,
     * or HALT where it halts again.
     * @type {((value: any) => any)[]}
     */
    frames: ((value: any) => any)[];
    /**
     * @param {ParseContext} context
     * @param {"whole" | "prefix" | "suffix" | "tags"} kind
     * @param {string} rule
     * @param {number} start
     * @param {number} end
     * @param {[number, number] | null} at the span in R that fault F21 keys
     *   a query of the check by
     * @param {string} key what the answer is remembered by
     * @param {boolean} unseen whether fault F25 hides the parse from the
     *   check for parses already running
     */
    constructor(context: ParseContext, kind: "whole" | "prefix" | "suffix" | "tags", rule: string, start: number, end: number, at: [number, number] | null, key: string, unseen: boolean);
}
/**
 * What an evaluation returns where it halts for a nested parse. It is a
 * value, not a throw, since a long text halts hundreds of thousands of
 * times. A throw through each part that saves a frame costs far more than
 * a comparison in each.
 */
declare const HALT: unique symbol;
export type Halt = typeof HALT;
export type Run = {
    context: ParseContext;
    /**
     * goes
     * on, with the answer of the nested parse it halted for, if it did
     */
    resume: (answer?: boolean | TagSet | GencmuError) => Chart | Pending;
    query: Pending | null;
    /**
     * the bounds of the context's input before
     * the run, which it restores when it ends
     */
    outerStart: number;
    outerAmbient: [number, number] | undefined;
    outerEnd: number;
    /**
     * the supports of entry faults
     * that the run reached
     */
    entries50?: EntryRun50 | null;
    returnFaults50?: boolean;
};
/**
 * One recognition in progress, and the nested parse it answers, if it is
 * one. `resume` goes on until the chart is done, or until it halts for a
 * nested parse, which it returns.
 * @typedef {object} Run
 * @property {ParseContext} context
 * @property {(answer?: boolean | TagSet | GencmuError) => Chart | Pending} resume goes
 *   on, with the answer of the nested parse it halted for, if it did
 * @property {Pending | null} query
 * @property {number} outerStart the bounds of the context's input before
 *   the run, which it restores when it ends
 * @property {[number,number] | undefined} outerAmbient
 * @property {number} outerEnd
 * @property {EntryRun50 | null} [entries50] the supports of entry faults
 *   that the run reached
 * @property {boolean} [returnFaults50]
 */
/**
 * Runs the recognizer over tokens[start, end) with `rule` as the start rule.
 * @param {ParseContext} context
 * @param {string} rule
 * @param {number} start
 * @param {number} end
 * @param {boolean} [unit] collect lexical completions within the ambient interval
 * @param {bigint} [left] lexical offers for a unit's entry
 * @returns {Chart}
 */
export declare function recognize(context: ParseContext, rule: string, start: number, end: number, unit?: boolean, left?: bigint): Chart;
/**
 * Evaluates something outside any recognition, such as a tag term of an
 * emission (engine §11). A nested parse it needs runs first, and the
 * evaluation goes on from where it halted.
 * @template T
 * @param {() => T | Halt} evaluation
 * @returns {T}
 */
export declare function settled<T>(evaluation: () => T | Halt): T;
export type QueryAnswer = boolean | {
    accepted: boolean;
    tags: TagSet;
    proofs?: Item[];
};
export type Advanced = {
    dot: number;
    slots: Captured;
    tagId: number;
    obligations?: any[];
    status50?: number;
    fault50?: any;
};
/**
 * An item advanced: its new dot, its captured parts, and its tags if it is
 * complete, or -1.
 * @typedef {{dot: number, slots: Captured, tagId: number, obligations?:any[], status50?: number, fault50?: any}} Advanced
 */
/**
 * A symbol as the diagnostics write it: its name, followed by its test if
 * it has one, such as LE="la" (docs/output.md).
 * @param {{name: string, test?: SymbolTest | null}} symbol
 * @returns {string}
 */
export declare function writtenSymbol(symbol: {
    name: string;
    test?: SymbolTest | null;
}): string;
export type Reading = {
    last: Map<Production, number>;
};
/**
 * @param {LoweredGrammar} lowered
 * @returns {Reading}
 */
export declare function readingOf(lowered: LoweredGrammar): Reading;
/**
 * Whether a test holds of a symbol's own span, the tokens [from, to), and
 * its own tags (engine §4): a token's for a terminal, the completed item's
 * for a reference. An empty span sounds like the empty string.
 * @param {ParseContext} context
 * @param {SymbolTest} test
 * @param {number} from
 * @param {number} to
 * @param {TagSet} tags
 * @param {string|((part:SymbolTest)=>string|undefined)} [value] the stored value of a selected face
 * @returns {boolean}
 */
export declare function testHolds(context: ParseContext, test: SymbolTest, from: number, to: number, tags: TagSet, value?: string | ((part: SymbolTest) => string | undefined)): boolean;
/**
 * The completed items of `rule` spanning [start, end).
 * @param {Chart} chart
 * @param {string} rule
 * @returns {Item[]}
 */
export declare function rootItems(chart: Chart, rule: string): Item[];
export type StepScope = {
    scope: ChartScope | null;
    tree?: any;
    structure: number;
    prefix?: number;
    observation: CloseObservation | null;
    obligations?: any[];
    status50?: number;
    fault50?: any;
    slotRequest?: any;
    returnHead?: any;
    nestedFault50?: (demand: NestedDemand50) => void;
    blockedRead?: () => void;
    boundaryFault50?: () => boolean;
};
/** @implements {Scope} */
declare class ChartScope implements Scope {
    context: ParseContext;
    treeIdentity: number | undefined;
    production: Production;
    structure: number;
    prefix: number;
    observation: CloseObservation | null;
    invalidRestoration: boolean;
    slots: Captured;
    origin: number;
    end: number;
    /** @type {ParseContext | null} */
    reconstructed: ParseContext | null;
    observing: ParseContext;
    /** @type {SpanValue["space"]} */
    space: SpanValue["space"];
    /** @type {TagSet | null} the constituent's tags, once evaluated */
    tagSet: TagSet | null;
    /** @type {NonNullable<Captured>[] | null} every captured part by its index, once many are read */
    parts: NonNullable<Captured>[] | null;
    searched: number;
    status50: number;
    /** @type {string | null} */
    ownStatus50: string | null;
    termDepth: number;
    /** @type {any} */
    slotRequest: any;
    /** @type {any} */
    returnHead: any;
    /** @type {((demand: NestedDemand50) => void) | undefined} */
    nestedFault50: ((demand: NestedDemand50) => void) | undefined;
    /**
     * @param {ParseContext} context
     * @param {Production} production
     * @param {Captured} slots
     * @param {number} origin
     * @param {number} end
     * @param {number} structure
     * @param {CloseObservation|null} [observation]
     * @param {number} [prefix]
     */
    constructor(context: ParseContext, production: Production, slots: Captured, origin: number, end: number, structure: number, observation?: CloseObservation | null, prefix?: number);
    /**
     * The constituent's tags, from its production's tag term, evaluated at
     * most once, or HALT where the term halts for a nested parse.
     * @returns {TagSet | Halt}
     */
    constituent(): TagSet | Halt;
    /**
     * The tags of a format 50 production with a value status keep only the
     * status that it gives itself, not those of the children that it copies.
     * @param {TagSet} tags
     * @returns {TagSet}
     */
    ownTags(tags: TagSet): TagSet;
    /**
     * @param {string} name
     * @returns {SpanValue}
     */
    capture(name: string): SpanValue;
}
/**
 * A selected predicate reads the eligible witnesses themselves. The
 * ordinary query path supplies their close and tag observations.
 * @param {ParseContext} context @param {any} query @param {Scope} scope @param {boolean} errorFree
 * @param {boolean} observeProofs
 */
export declare function readQueryProofs(context: ParseContext, query: any, scope: Scope, errorFree: boolean, observeProofs: boolean): Item[];
/**
 * @param {ParseContext} context
 * @param {number} start
 * @param {number} end
 * @returns {string}
 */
export declare function textOf(context: ParseContext, start: number, end: number): string;
/**
 * A term's value (engine §10): a string, or a set, of strings or of tags.
 * The reader has made sure that the types agree, so a set's kind needs no
 * mark here. HALT where the term halts for a nested parse, and each part
 * that has more to do saves a frame that goes on after it (see Pending).
 * @param {ParseContext} context
 * @param {Argument} term
 * @param {Scope} scope
 * @returns {TermValue | Halt}
 */
export declare function evaluate(context: ParseContext, term: Argument, scope: Scope): TermValue | Halt;
export type EntryBoundary50 = import("./boundary.js").BoundaryRecord;
export type EntryPath50 = {
    item: Item;
    record: EntryBoundary50;
    position: number;
    next: number;
    virtual: boolean;
    blocked: boolean;
    choices?: EntryChoice50;
};
export type EntryRelay50 = (record: EntryBoundary50, position: number, complete: boolean, proof?: EntryProof50) => boolean | string;
export type EntryFault50 = {
    error: GencmuError;
    reason?: string;
};
export type EntryProjection50 = (record: EntryBoundary50, position: number) => number | string | null;
export type EntryChoice50 = {
    site: string;
    option: string;
    prior?: EntryChoice50;
};
export type EntryProof50 = {
    accept?: (choices?: EntryChoice50) => boolean | string;
    required?: Map<string, string>;
    pairs?: Map<Set<Item>, Item>;
};
export type EntryPair50 = (waiter: Item, entries: Set<Item>, choices?: EntryChoice50, incoming?: EntryProof50) => boolean | string;
export type NestedDemand50 = {
    source: EntryRun50;
    kind: "unit" | "predicate";
    where?: import("./types.js").ErrorLocation;
    inherited?: (accept?: EntryPair50) => EntryRelay50;
    project?: EntryProjection50;
};
export type EntrySupport50 = {
    record: EntryBoundary50;
    production: Production;
    next: number;
    position: number;
    run: EntryRun50;
    follow?: boolean;
    item: Item;
    proof?: EntryProof50;
    choices?: EntryChoice50;
    accepts: (record: EntryBoundary50, end: number, complete: boolean, choices?: EntryChoice50) => boolean | string;
};
/** @param {any} origin @param {any} call @param {GencmuError} error
 * @returns {{origin:any}|{error:GencmuError}} */
export declare function followActual50(origin: any, call: any, error: GencmuError): {
    origin: any;
} | {
    error: GencmuError;
};
/** @param {Chart} chart */
export declare function readerFaults50(chart: Chart): EntryRun50 | undefined;
declare class EntryRun50 {
    context: ParseContext;
    inputStart: number;
    callers: (item: Item) => Item[];
    predicted: (item: Item) => Item[];
    root: (item: Item) => boolean;
    end: () => number;
    closedRoot: (at: number, complete: boolean) => boolean;
    /** @type {Map<Item, Map<Item, Set<Item>>>} */
    receipts: Map<Item, Map<Item, Set<Item>>>;
    /** @type {Map<Item, Set<Item>>} */
    forward: Map<Item, Set<Item>>;
    /** @type {WeakSet<any>} */
    marked: WeakSet<any>;
    hasMarked: boolean;
    /** @type {Map<Item, Set<GencmuError>>} */
    seeds: Map<Item, Set<GencmuError>>;
    /** @type {Set<Item>} */
    growth: Set<Item>;
    /** @type {Map<Item, NestedDemand50[]>} */
    nested: Map<Item, NestedDemand50[]>;
    /** @type {Set<Item>} The order in which the run reaches each request. */
    requests: Set<Item>;
    /** @type {WeakMap<Item, "entry"|"advance"|"omission"|"query">} */
    steps: WeakMap<Item, "entry" | "advance" | "omission" | "query">;
    settled: boolean;
    work: number;
    edges: number;
    live: number;
    /** @type {Map<string, {record: EntryBoundary50, end: number, complete: boolean}[]>} */
    memo: Map<string, {
        record: EntryBoundary50;
        end: number;
        complete: boolean;
    }[]>;
    /** @param {ParseContext} context @param {number} inputStart @param {(item: Item) => Item[]} callers @param {(item: Item) => boolean} root @param {() => number} end @param {(at: number, complete: boolean) => boolean} closedRoot @param {(item: Item) => Item[]} predicted */
    constructor(context: ParseContext, inputStart: number, callers: (item: Item) => Item[], root: (item: Item) => boolean, end: () => number, closedRoot: (at: number, complete: boolean) => boolean, predicted: (item: Item) => Item[]);
    /** @param {Item} item @param {GencmuError} error @param {"entry"|"advance"|"omission"|"query"} step */
    request(item: Item, error: GencmuError, step: "entry" | "advance" | "omission" | "query"): void;
    /** @param {Item} item @param {NestedDemand50} demand */
    requestNested(item: Item, demand: NestedDemand50): void;
    /** @param {Item} item */
    requestGrowth(item: Item): void;
    /** @param {Item} waiter @param {Item} child */
    delivery(waiter: Item, child: Item): void;
    /** @param {Item} item @param {Item | null} previous @param {Item | null} child @param {boolean} marked */
    advanced(item: Item, previous: Item | null, child: Item | null, marked: boolean): void;
    charge(): void;
    /** @param {Item} start @returns {Set<Item>} */
    extensions(start: Item): Set<Item>;
    /** @param {Item[]} starts @returns {Set<Item> | string} */
    firstReads(starts: Item[]): Set<Item> | string;
    /** @param {Chart} chart */
    returnToReader(chart: Chart): void;
    /** @param {boolean} exhausted */
    settle(exhausted: boolean): void;
    /** @param {boolean} exhausted @param {EntryRelay50} [relay] @returns {EntryFault50 | null} */
    firstFault(exhausted: boolean, relay?: EntryRelay50): EntryFault50 | null;
    /** @param {Item} item @param {NestedDemand50} demand @param {boolean} exhausted @param {EntryRelay50} [relay] @returns {EntryFault50 | null} */
    nestedFault(item: Item, demand: NestedDemand50, exhausted: boolean, relay?: EntryRelay50): EntryFault50 | null;
    /** @param {EntryBoundary50} record @param {number} position @param {boolean} complete */
    closesFault(record: EntryBoundary50, position: number, complete: boolean): boolean;
    /** @param {Item} waiter @param {EntryBoundary50} record @param {number} position @param {boolean} complete @param {boolean} exhausted @param {EntryRelay50} [relay] @param {EntryProof50} [proof] */
    returnFault(waiter: Item, record: EntryBoundary50, position: number, complete: boolean, exhausted: boolean, relay?: EntryRelay50, proof?: EntryProof50): string | boolean;
    /** @param {Item} seed @param {boolean} exhausted @param {Map<Item,Item>} [edges] @param {boolean} [stuckEntry] @param {EntryRelay50} [relay] @param {EntryPath50} [initial] @param {EntryProof50} [proof] @returns {boolean | string} */
    prove(seed: Item, exhausted: boolean, edges?: Map<Item, Item>, stuckEntry?: boolean, relay?: EntryRelay50, initial?: EntryPath50, proof?: EntryProof50): boolean | string;
}
/**
 * @param {TermValue} value
 * @returns {Set<string>}
 */
export declare function asSet(value: TermValue): Set<string>;
export type ReadView = {
    state: number;
    machine: PatternMachine;
    present: boolean;
    identity?: number;
    span: SpanValue;
    masks: any[];
    capture: string;
};
/**
 * Whether a condition holds (engine §10). HALT where it halts for a
 * nested parse, and each part that has more to do saves a frame that goes
 * on after it (see Pending).
 * @param {ParseContext} context
 * @param {Condition} condition
 * @param {Scope} scope
 * @returns {boolean | Halt}
 */
export declare function holds(context: ParseContext, condition: Condition, scope: Scope): boolean | Halt;
export type Comparison = Extract<Condition, {
    op: unknown;
}>;
export type UnitOutput50 = import("./format50/unit-vocabulary.js").UnitVocabulary;
export type SuffixState = {
    answers: Map<number, boolean>;
    run: Run | null;
    dependent: boolean;
    extend: ((end: number) => void) | null;
};
/**
 * @param {Chart} chart
 * @returns {{position: number, expected: Expectation[], boundary?:any}}
 */
export declare function rejectionOf(chart: Chart, render?: typeof writtenSymbol): {
    position: number;
    expected: Expectation[];
    boundary?: any;
};
/**
 * The terminals the parse could have read at a position, each with the
 * rules whose items could have read it: the items there whose next symbol
 * is a terminal, and the predictions the lookahead did not make items of.
 * @param {Chart} chart
 * @param {number} position
 * @param {Production[]} [skipped]
 * @param {(symbol: any) => string} [render] the written form of a terminal
 * @returns {Expectation[]}
 */
export declare function expectedAt(chart: Chart, position: number, skipped?: Production[], render?: (symbol: any) => string): Expectation[];
/** Lookahead omissions that passed their entry conditions, as virtual entries.
 * @param {Chart} chart @param {number} position
 * @param {{name?:string,accept?:(production:Production)=>boolean,cache?:Map<Production,boolean>,candidates?:Iterable<string|Production>}} [selection]
 * @returns {Production[]} */
export declare function skippedProductions(chart: Chart, position: number, selection?: {
    name?: string;
    accept?: (production: Production) => boolean;
    cache?: Map<Production, boolean>;
    candidates?: Iterable<string | Production>;
}): Production[];
/**
 * @param {import("./types.js").Condition[]} conditions
 * @param {Token[]} tokens
 * @param {string[]} sourceText
 * @param {import("./unicode.js").UnicodeTable} unicode
 * @returns {boolean}
 */
export declare function inputConditionsHold(conditions: import("./types.js").Condition[], tokens: Token[], sourceText: string[], unicode: import("./unicode.js").UnicodeTable): boolean;
export type ValueStatus = {
    kind: "equal";
} | {
    kind: "differs";
    value: string;
    supplier: string;
} | {
    kind: "fails";
    error: Error;
} | {
    kind: "absent";
    supplier: string;
} | {
    kind: "none";
    supplier: string;
};
export {};
