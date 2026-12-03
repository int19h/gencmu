import { BoundaryRecords } from "../boundary.js";
import { GencmuError } from "../errors.js";
import { ParseContext, StructuralReads, readerFaults50 } from "../earley.js";
import { Token } from "../tokens.js";
import { Bag } from "./bag.js";
import { Occurrence } from "./evaluate.js";
/** A token that a stage hands on, or a token of the origin table. */
export declare class Token50 {
    text: string;
    props: Bag;
    span: [number, number];
    source: [number, number];
    node: Occurrence | null;
    insertedBy: string | undefined;
    value: any;
    image: any;
    /**
     * @param {object} fields
     * @param {string} fields.text
     * @param {Bag} fields.props the public bag, with `value` and `image`
     * @param {[number, number]} fields.span
     * @param {[number, number]} fields.source
     * @param {Occurrence | null} [fields.node] the node that the token publishes
     * @param {string} [fields.insertedBy]
     */
    constructor({ text, props, span, source, node, insertedBy }: {
        text: string;
        props: Bag;
        span: [number, number];
        source: [number, number];
        node?: Occurrence | null;
        insertedBy?: string;
    });
    /**
     * The token as the recognizer reads it: its visible keys and its value.
     * @param {(key: string, value: any) => string | null} [unread] the failure of a payload that the recognizer cannot read, by its name
     * @param {(key:string, read:()=>any)=>string} [defer] a payload marker for a selected face
     */
    recognizerToken(unread?: (key: string, value: any) => string | null, defer?: (key: string, read: () => any) => string): Token;
}
/**
 * The capture slots of an alternative: whether each capture is one node or
 * a list of nodes (engine §3.5).
 * @param {any} body
 * @returns {Map<string, "one" | "list">}
 */
export declare function captureKinds(body: any): Map<string, "one" | "list">;
/**
 * Whether an alternative is one plain symbol (docs/notation.md, "Rule bags").
 * @param {any} node
 */
export declare function isPlainSymbol(node: any): any;
export declare class Stage50 {
    name: string;
    runs: any;
    origins: Map<string, any>;
    /** @internal Collect failed slots only for a stage that declares a trial. */
    hasTrials: boolean;
    hasLateQualifiedNeighbors: boolean;
    constants: Map<string, any[]>;
    makeGrammar: any;
    publishes: boolean;
    /** @type {Map<string, any>} the recognizer grammar for each outcome of the closed conditions */
    grammars: Map<string, any>;
    /** @type {any[]} */
    closed: any[];
    /** @type {Set<string>} */
    latePatternChoices: Set<string>;
    /** @type {string[]} the origins of the constant versions that wait for the invocation */
    staged: string[];
    /** @type {Map<string, any>} the placeholder of each of those versions, which gives its kind */
    placeholders: Map<string, any>;
    /** @type {any[] | undefined} the %features directives, with their documents */
    featureDeclarations: any[] | undefined;
    /** @type {Map<string, {failure: GencmuError | null, mask: Set<string> | null, constants?: any}>} the specialization of each input interface and gate vector */
    specializations: Map<string, {
        failure: GencmuError | null;
        mask: Set<string> | null;
        constants?: any;
    }>;
    /** @type {Map<string, {shown: string, document?: string, at?: any}>} each early read of a value, by its name */
    reads50: Map<string, {
        shown: string;
        document?: string;
        at?: any;
    }>;
    /** @type {Map<string, string>} each supplier of a value status, by its name */
    suppliers50: Map<string, string>;
    /** @type {Map<string, GencmuError>} the failure of each part of a clause that the bridge did not lower, by its name */
    failures50: Map<string, GencmuError>;
    /** @type {Map<string, any[]>} the values that the writes of the stage give each key whose values a recognizer test enumerates */
    domains50: Map<string, any[]>;
    /** @type {any} the stitched grammar, which the pipeline checks for its features */
    probe: any;
    instanceNames: {
        grammar: any;
        origins: Map<any, any>;
        names: Map<any, any>;
    } | undefined;
    /**
     * @param {string} name
     * @param {any} runs the bridged runs of the stage
     * @param {Map<string, any>} origins the format 50 records of each bridged alternative
     * @param {Map<string, any[]>} constants the versions of each constant of the stage
     * @param {any} makeGrammar
     */
    constructor(name: string, runs: any, origins: Map<string, any>, constants: Map<string, any[]>, makeGrammar: any);
    /** @param {ParseContext} context */
    needsNeighborPreparation(context: ParseContext): boolean;
    /**
     * Index facts read at a unit's entry. Late bag readers need these facts
     * on the same request, even when ordinary dominance never reads them.
     * @param {ParseContext} context @param {any} data
     * @param {BoundaryRecords|null} [entry] the caller's boundary table
     */
    prepareUnits(context: ParseContext, data: any, entry?: BoundaryRecords | null): void;
    /**
     * Rank all ends before the terminal applies its own filter.
     * @param {ParseContext} context @param {any} data @param {string} family
     * @param {number} start @param {bigint} left @param {Map<number,bigint>} lateRight
     * @param {(faults: NonNullable<ReturnType<typeof readerFaults50>>) => void} keepFaults
     */
    selectUnit(context: ParseContext, data: any, family: string, start: number, left: bigint, lateRight: Map<number, bigint>, keepFaults: (faults: NonNullable<ReturnType<typeof readerFaults50>>) => void): {
        failed: import("../earley.js").Chart;
        finished?: undefined;
    } | {
        failed: import("../earley.js").Chart;
        finished: boolean;
    } | {
        producer: any;
        core: any;
        end: number;
        lexical: any;
        counted: boolean;
        last: bigint;
        failed?: undefined;
        finished?: undefined;
        token: Token;
    } | null;
    /**
     * The runs with each closed condition replaced by its truth, and each
     * constant version that waits replaced by its exact value.
     * @param {any} truth
     * @param {Map<string, any>} [literals] the recognizer literal of each version that waits, by its origin
     * @returns {any}
     */
    folded(truth: any, literals?: Map<string, any>): any;
    /**
     * The failure of a payload of an input token that the recognizer cannot
     * read, by its name, or null: a payload that is not a string or a number,
     * or a value that the writes of the stage do not list where a test
     * enumerates the values of the key.
     * @param {string} key
     * @param {any} value
     * @returns {string | null}
     */
    unreadPayload(key: string, value: any): string | null;
    /**
     * The stage-local %features declarations, in their order (engine §13).
     * A declaration with conditions turns its features on where every
     * condition holds on the input span. A declaration without conditions
     * turns them on always. Returns a failed report on a conflict with a
     * feature that the caller turns off.
     * @param {any} tokens
     * @param {any} sourceText
     * @param {any} features
     * @param {any} off
     * @param {any} inputKeys
     */
    declareFeatures(tokens: any, sourceText: any, features: any, off: any, inputKeys: any): {
        name: string;
        verdict: null;
        root: null;
        output: null;
        errors: never[];
        warnings: never[];
        input: any;
        error: import("../types.js").ParseError;
    } | {
        name: string;
        verdict: null;
        root: null;
        output: null;
        errors: never[];
        warnings: never[];
        input: any;
        error: {
            kind: string;
            stage: string;
            feature: any;
            message: string;
        };
    } | null;
    /**
     * The specialization of one invocation (docs/engine.md, "Load and specialization"):
     * the final roles of the stage, evaluated with the features and the
     * permission set of the invocation. The defaults are a function, and the
     * output mask is a key set, whose keys and the two strings the stage
     * publishes. A failure fails the stage before recognition, even on empty
     * input. The answers depend only on the features and the input keys, so
     * another invocation with the same ones reuses them.
     * @param {any} data
     */
    specialize(data: any): {
        failure: GencmuError | null;
        mask: Set<string> | null;
        constants?: any;
    };
    /**
     * The written place of the final version of a constant.
     * @param {string} name
     * @returns {{document?: string, line?: number, column?: number}}
     */
    finalPlace(name: string): {
        document?: string;
        line?: number;
        column?: number;
    };
    /**
     * Checks the role of the final version of $DEFAULTS: a function of a node.
     * Its result is checked where the stage applies it.
     * @param {any} data
     */
    defaultsRole(data: any): void;
    /**
     * The recognizer grammar, with each closed condition replaced by its
     * truth for these features and this input interface, and each constant
     * version that waits replaced by its exact value.
     * @param {any} data
     * @param {any} special the specialization of the invocation
     * @param {{call:any,document:string}} [trial] a newly demanded instance
     */
    grammarFor(data: any, special: any, trial?: {
        call: any;
        document: string;
    }): any;
    /**
     * The pattern that a closed conditional of a pattern constant selects
     * for this invocation, from the patterns of its branches.
     * @param {any} choice a lowered pattern, or a test with the choices of its branches
     * @param {any} data
     * @param {string} document
     * @param {any} owner the place of the constant declaration
     * @returns {any}
     */
    chosenPattern(choice: any, data: any, document: string, owner: any): any;
    /**
     * The value of each constant version that the recognizer reads through a
     * placeholder, as a literal of the form of the placeholder, for this
     * invocation. A value that fails, or that has no literal of its form,
     * keeps the placeholder, and the failure of the final version of its name
     * waits for a read of the constant (earley.js, the term of a constant).
     * @param {any} data
     * @returns {{literals: Map<string, any>, failures: Map<string, GencmuError>, filters:Map<string,import("../grammar.js").FilterConstant50>, nonPatterns:Set<string>, key: string}}
     */
    constantLiterals(data: any): {
        literals: Map<string, any>;
        failures: Map<string, GencmuError>;
        filters: Map<string, import("../grammar.js").FilterConstant50>;
        nonPatterns: Set<string>;
        key: string;
    };
    /**
     * Read a closed bound argument within the current invocation.
     * @param {string} name @param {any} data
     */
    argumentValue(name: string, data: any): {
        set: import("../types.js").TagSet;
        string?: undefined;
    } | {
        set?: undefined;
        string: string;
    } | {
        set: import("../types.js").TagSet;
        failures: {
            error: GencmuError;
            key?: string;
            payload?: boolean;
        }[];
        keys: any[];
    };
    /**
     * Runs the stage over its input tokens.
     * @param {Token50[]} tokens
     * @param {string[]} sourceText
     * @param {any} unicode
     * @param {{features: Set<string>, inputKeys: Set<string>, elisionOnly?: boolean, stageErrors?: number}} options
     */
    run(tokens: Token50[], sourceText: string[], unicode: any, options: {
        features: Set<string>;
        inputKeys: Set<string>;
        elisionOnly?: boolean;
        stageErrors?: number;
    }): any;
    /**
     * @param {Token50[]} tokens
     * @param {string[]} sourceText
     * @param {any} unicode
     * @param {{features: Set<string>, inputKeys: Set<string>, elisionOnly?: boolean, stageErrors?: number}} options
     * @param {StructuralReads} structuralReads
     */
    runWithStructuralReads(tokens: Token50[], sourceText: string[], unicode: any, options: {
        features: Set<string>;
        inputKeys: Set<string>;
        elisionOnly?: boolean;
        stageErrors?: number;
    }, structuralReads: StructuralReads): any;
    /** @param {Occurrence} root @param {any} data */
    wordView(root: Occurrence, data: any): {
        words: {
            family: string;
            terminal: any;
            tags: string[];
            value: any;
            image: any;
            coreSpan: any;
            advanceSpan: [number, number] | undefined;
            producer: any;
        }[];
        events: {
            kind: any;
            owner: any;
            span: any;
            bodySpan: any;
            coreSpans: any;
            occurrence: Occurrence;
        }[];
        partial: boolean;
    };
    /**
     * Use the named ordinary arm to replay the selected request. Only a
     * reached site on its frontier can demand a diagnostic.
     * @param {any} opening @param {any} data
     * @returns {{trials:any[], reason?:any, children?:any[]}}
     */
    retainedTrials(opening: any, data: any): {
        trials: any[];
        reason?: any;
        children?: any[];
    };
    /**
     * The check of elision-only (engine §7), run by the format 49 checker on
     * the chosen derivation. Its readings become occurrence trees.
     * @param {any} report
     * @param {any} derivation
     * @param {any} root
     * @param {any} context
     * @param {any} lowered
     * @param {any} options
     */
    elisionOnly(report: any, derivation: any, root: any, context: any, lowered: any, options: any): void;
    /**
     * A query after the choice of a parse: its truth or its keys, by the
     * recognizer's evaluator on the derivation of the occurrence that the
     * query reads. The query's receiver starts at a capture or at `$`.
     * @param {any} data
     * @param {any} kind
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    lateQuery(data: any, kind: any, node: any, scope: any): any;
    /** @param {any} data @param {any} node @param {any} scope */
    lateRequest(data: any, node: any, scope: any): boolean;
    /** @param {any} data @param {any} chart @param {any} [grammar] */
    readingData(data: any, chart: any, grammar?: any): any;
    /** @param {any} data @param {any} site @param {number} limit */
    rankDiagnosticTrial(data: any, site: any, limit: number): {
        verdict: string;
        tree?: undefined;
        reading?: undefined;
    } | {
        verdict: "resolved" | "unique";
        tree: any;
        reading: any;
    };
    /**
     * The messages of the chosen tree (engine §12.1): each %error, and each
     * %warning whose code is on and not suppressed, in preorder. Erased
     * subtrees evaluate no message. Where a message fails, the found list
     * keeps the reports before it.
     * @param {any} root
     * @param {any} data
     * @param {any[]} [found] the list that receives the reports
     * @param {Set<string>} [alreadySuppressed]
     * @param {boolean} [defer] retain each message as an unopened expression
     */
    diagnostics(root: any, data: any, found?: any[], alreadySuppressed?: Set<string>, defer?: boolean): any[];
    /** @param {any} node @param {any} data @param {any} written */
    readDiagnosticMessage(node: any, data: any, written: any): string;
    /**
     * Competitor rejection evidence (engine §12.1, as in format 49): an error
     * whose rule is itself one ranked option gets the expected terminals of
     * the other options of its definition, up to the end of the error.
     * @param {any[]} found
     * @param {any} root
     * @param {any} data
     */
    competitorEvidence(found: any[], root: any, data: any): void;
    /**
     * Gives each report an owner among the output tokens (engine §11.4). The
     * support of a node is the set of live input leaves under it.
     *
     * 1. The first token whose support meets the support of the report.
     * 2. Else the nearest emission among the raising node and its ancestors
     *    that yields tokens. Its first token whose support ends at or after
     *    the start of the report, else its last token.
     * 3. Else the first token that starts at or after the report, else the
     *    last token.
     *
     * An input token's reports are carried, and the leaf that reads the
     * token raises them. A report with no output token stays on the stage.
     * @param {any} report
     * @param {any} root
     * @param {any} data
     */
    assignDiagnostics(report: any, root: any, data: any): void;
    /**
     * @param {any} tokens
     * @param {any} sourceText
     * @param {any} options
     */
    stageData(tokens: any, sourceText: any, options: any): any;
    /** @param {any} data */
    inputKeySet(data: any): any;
    /**
     * The occurrence tree of a derivation.
     * @param {any} root
     * @param {any} data
     * @param {any} context
     */
    tree(root: any, data: any, context: any): any;
    /**
     * The effective name of a rule: an unnamed instance takes the canonical
     * spelling of its format 50 call (engine §2.3). A call whose arguments
     * still hold parameters keeps the recognizer's spelling.
     * @param {any} name
     * @param {any} data
     */
    effectiveName(name: any, data: any): any;
    /**
     * The records of a written alternative, by its definition and index.
     * @param {any} production
     * @param {any} source
     * @param {any} data
     */
    writtenOrigin(production: any, source: any, data: any): any;
    /**
     * The records of an alternative of a template instance: the template's
     * records with each parameter replaced by its argument.
     * @param {any} production
     * @param {any} source
     * @param {any} data
     * @param {any} [entry] the calls that led to this occurrence
     * @param {any} [proof] the selected occurrence
     * @returns {any}
     */
    instanceOrigin(production: any, source: any, data: any, entry?: any, proof?: any): any;
    /**
     * @param {any} derivation
     * @param {any} data
     */
    leaf(derivation: any, data: any): Occurrence;
    /**
     * @param {any} derivation
     * @param {any} parts
     * @param {any} made
     * @param {any} data
     * @param {any} entry
     */
    ruleOccurrence(derivation: any, parts: any, made: any, data: any, entry: any): Occurrence;
    /**
     * A compound binding (docs/notation.md, "Captures"): one node for each visit, over the
     * working children of its visit. It has no result record of its own.
     * @param {any} binding
     * @param {any[]} children the working children of the enclosing node
     * @param {any} origin
     * @param {any} data
     * @param {Occurrence} owner
     */
    compoundOccurrence(binding: any, children: any[], origin: any, data: any, owner: Occurrence): Occurrence;
    /**
     * The bag of a compound binding: that of a termless splice of its operand,
     * from the stage defaults and its primary or sole symbol (docs/notation.md, "Rule bags").
     * @param {any} node
     * @param {any[]} children
     * @param {any} binding
     * @param {any} data
     * @param {Occurrence} owner
     */
    compoundBag(node: any, children: any[], binding: any, data: any, owner: Occurrence): Bag;
    /**
     * @param {any} occurrence
     * @param {any} data
     */
    ruleBag(occurrence: any, data: any): Bag;
    /**
     * @param {any} tokens
     * @param {any} start
     * @param {any} end
     */
    sourceOf(tokens: any, start: any, end: any): any[];
    /**
     * @param {any} tokens
     * @param {any} at
     */
    emptySource(tokens: any, at: any): any;
    /**
     * The tokens that the root hands on (docs/notation.md, "Emission").
     * @param {any} root
     * @param {any} data
     */
    publish(root: any, data: any): ({
        span: any;
        source: any;
    } & {
        node: any;
    })[];
    /**
     * The keys of the effective output mask of an invocation: the members of
     * the final version of $OUTPUTS, which the runtime evaluator computes with
     * the features and the permission set of the invocation, and the two
     * strings. The mask is a key set: a valued entry fails at its writer,
     * whose payload stays dormant.
     * @param {any} data
     * @returns {Set<string>}
     */
    maskKeys(data: any): Set<string>;
    /**
     * @param {any} node
     * @param {any} place
     * @param {any} data
     * @param {any} mask
     * @param {any} [insertedBy]
     */
    token(node: any, place: any, data: any, mask: any, insertedBy?: any): Token50;
}
/**
 * The reports of one reading in preorder (engine §12.1): each live rule
 * node supplies its own reports, and each live input leaf the reports
 * that its token carries. Erased subtrees supply nothing.
 * @param {any} root
 * @param {any[]} input the input tokens of the stage
 * @param {{kind: string, node: any, diagnostic: any}[]} own
 * @returns {{kind: string, diagnostic: {own: boolean, record: any}}[]}
 */
export declare function readingCollection(root: any, input: any[], own: {
    kind: string;
    node: any;
    diagnostic: any;
}[]): {
    kind: string;
    diagnostic: {
        own: boolean;
        record: any;
    };
}[];
export type SelectedRule50 = import("../types.js").DerivationRule;
export type SelectedItem50 = import("../types.js").Item;
export type SelectedEdge50 = {
    waiter: SelectedItem50;
    returned: SelectedItem50;
};
export type SelectedRequest50 = {
    owner: SelectedRule50;
    position: number;
    edges: SelectedEdge50[];
    parent: SelectedRequest50 | null;
};
export type FrontierStep50 = {
    item: any;
    hidden: boolean;
    boundary: any;
    progress: number;
    pos: number;
    site: boolean;
    parents: Map<any, Set<FrontierStep50>>;
    root: boolean;
};
