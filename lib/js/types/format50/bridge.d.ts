import { GencmuError } from "../errors.js";
export declare const NEVER: Readonly<{
    not: {
        op: string;
        left: {
            string: string;
        };
        right: {
            string: string;
        };
    };
}>;
/**
 * The capture name that marks a primary without a written label. The
 * bridge adds underscores until no capture of the rule has the name.
 */
export declare const PRIMARY_CAPTURE = "primary_";
export declare const SYMBOL_KEYS: string[];
/**
 * A visible key: a capitalized key or an engine key.
 * @param {any} key
 */
export declare function isVisibleKey(key: any): boolean;
/**
 * A lowered copy keeps what the expansion of templates notes beside the
 * written record (expand.js).
 * @template T
 * @param {any} written
 * @param {T} lowered
 * @returns {T}
 */
export declare function keepExpansionMarks50<T>(written: any, lowered: T): T;
export type CaptureFacts = {
    /**
     * the captures that bind at most one node on every route
     */
    atMostOne: Set<string>;
    /**
     * the other captures
     */
    repeated: Set<string>;
    /**
     * the captures inside flat braces
     */
    braceCaptures: Set<string>;
    /**
     * the compound labels
     */
    compounds: Set<string>;
    /**
     * the symbol of each capture
     */
    captureSymbols: Map<string, any>;
    /**
     * the rules of each capture
     */
    captureRules: Map<string, any>;
    /**
     * the symbols that each capture binds
     */
    captureTargets: Map<string, any[]>;
    /**
     * the slots that decide the type faults
     */
    typedSlots: Map<string, boolean>;
    /**
     * the captures that bind a list on some alternative
     */
    listSlots: Set<string>;
};
/**
 * The format 49 records of one DOM 50 document, for recognition.
 * @param {any} dom a valid DOM 50
 * @param {string} path the document
 * @returns {any} a DOM 49 with the extra members `format50` and `origins`
 * @param {any} origins
 * @param {HiddenKeys} [hidden] the hidden keys of the stage of the document,
 * where they are not those of the document alone
 * @param {StageContext} [stage] the stitched stage that the document is lowered in
 */
export declare function bridgeDocument(dom: any, path: string, origins: any, hidden?: HiddenKeys, stage?: StageContext): any;
export type StageContext = {
    constants: Map<string, {
        record: any;
        document: string;
    }[]>;
    siteOf: (record: any) => import("./versions.js").VersionSite | null;
    defaults?: {
        gates: any[];
        form: string;
    }[];
    defaultsKeys?: string | null;
    instances?: Map<any, import("./expand.js").InstanceRule50>;
    failures?: Map<string, GencmuError>;
    queryLinks?: QueryLinks50;
    places: WeakMap<any, string>;
};
export type LexicalScope = {
    definingSite: import("./versions.js").VersionSite | null;
    path: string;
    ownerAt: any;
};
export type QueryLinks50 = {
    bodies: Map<any, number>;
    failures: Map<number, GencmuError>;
};
export type HiddenKeys = {
    demanded: Set<string>;
    valued?: Set<string>;
    domains: Map<string, any[]>;
    roots: Map<string, Set<string>>;
};
export declare class Bridge {
    dom: any;
    /** The document of the written part in hand, which each diagnostic names (inVersion). */
    path: any;
    /** The document that the bridge lowers. The names that it gives begin with it, so no other bridge of the stage gives them. */
    home: any;
    origins: any;
    stageHidden: HiddenKeys | undefined;
    /** @type {StageContext} */
    stage: StageContext;
    writtenOperands: WeakMap<object, {
        node: any;
        owner?: any;
        slot: string | undefined;
        use: string;
    }[]>;
    /** @type {Map<string, any>} the constants that a lowered classification reads, with the place of the first read */
    classifierReads: Map<string, any>;
    /** @type {Map<string, Set<any>>} the written records that read each of those constants */
    classifierReaders: Map<string, Set<any>>;
    /** @type {any} the written record that the bridge lowers */
    reader: any;
    /** @type {HiddenKeys} the hidden keys that recognizer tests read */
    hidden: HiddenKeys;
    /** @type {string | undefined} the rule at the root of the forest of the predicate being lowered */
    forestRootRule: string | undefined;
    /** @type {string[] | undefined} the reads of the value of a root in the predicate being lowered */
    rootValueReads: string[] | undefined;
    /** @type {Map<string, GencmuError>} the failure of each part of a clause that fails where the recognizer reaches it */
    failures50: Map<string, GencmuError>;
    /** Whether the bridge lowers a clause of a rule, whose faults wait for the recognizer. */
    dormant: boolean;
    /** @type {Map<any, any> | undefined} the body of each alternative of the rule being lowered */
    bodies: Map<any, any> | undefined;
    /** @type {Map<any, object>} the owner of each alternative of the rule being lowered (clauseOwners) */
    owners: Map<any, object>;
    /** @type {WeakMap<object, Map<string, boolean>>} the capture slots of each body (slotsOf) */
    slots: WeakMap<object, Map<string, boolean>>;
    /** @type {WeakMap<object, import("./validate.js").UnitSlots50>} the capture slots of the units of each body (unitsOf) */
    units: WeakMap<object, import("./validate.js").UnitSlots50>;
    /** @type {Map<any, Map<string, boolean>[]>} the slots of each option of the ranked choices of the body being lowered */
    optionSlots: Map<any, Map<string, boolean>[]>;
    /** @type {Set<string>} the compound labels of the rule being lowered */
    compounds: Set<string>;
    /** @type {Set<string>} the captures that bind at most one node on every route of the alternatives in hand, and the other ones */
    atMostOne: Set<string>;
    repeated: Set<any>;
    /** @type {Map<string, any[]>} the written targets of each rule by its place (writtenUses50) */
    writtenTargetsByRule50: Map<string, any[]>;
    /** @type {Map<string, (() => void)[]>} for each compound label of the rule in hand, what gives each of its bindings a value status */
    compoundStatuses: Map<string, (() => void)[]>;
    /** @type {Set<string>} the compound labels of the rule in hand whose value an early read or a copy reaches */
    valuedCompounds: Set<string>;
    /** @type {Set<string>} the captures whose value status the alternative in hand inherits through a copy */
    inherited: Set<string>;
    /** @type {Map<any, import("./validate.js").TypeFault50>} the type faults of the clauses or terms in hand (validate.js, typeFaults50) */
    typeFaults: Map<any, import("./validate.js").TypeFault50>;
    /** @type {Map<string, boolean>} the capture slots that decide them */
    typedSlots: Map<string, boolean>;
    /** @type {Set<string>} the captures of the clauses or terms in hand that bind a list on some alternative */
    listSlots: Set<string>;
    /** @type {string[]} the calls being inlined, each by its function and its argument */
    inlining: string[];
    /** @type {WeakMap<object, {method:string, receiver:any, args:any[]}>} */
    argumentSlots50: WeakMap<object, {
        method: string;
        receiver: any;
        args: any[];
    }>;
    /** @type {((body: any) => any) | undefined} the body of a query that runs after the choice of a parse (stage.js, linkedQuery) */
    linkedBody: ((body: any) => any) | undefined;
    /** @type {((node: any) => boolean) | undefined} the truth of a closed part of a query that runs after the choice of a parse, in the scope in hand (stage.js, lateQuery) */
    closedTruth: ((node: any) => boolean) | undefined;
    /** @type {WeakMap<object, LexicalScope>} the scope of each predicate that stands in another scope than the query that it reads (stage.js, lateQuery) */
    predicateScopes: WeakMap<object, LexicalScope>;
    nextArgument50: number;
    nextComparison50: number;
    /** @type {any} the place of the body in hand, for its nodes that have none */
    bodyAt: any;
    /** @type {any} the place of the clause or entry in hand, for its nodes that have none */
    ownerAt: any;
    /** @type {Set<string>} the captures of the rule in hand that bind inside flat braces */
    braceCaptures: Set<string>;
    /** @type {Set<string>} the captures that the predicate in hand reads as one item of a list (itemTruth) */
    itemScope: Set<string>;
    /** @type {string | null} the list whose binding tests hold on the visit in hand (boundCases) */
    boundList: string | null;
    /** @type {WeakMap<object, ItemResult>} the parts that hold the result of a predicate for one item (itemResult) */
    itemResults: WeakMap<object, ItemResult>;
    /** @type {Map<string, GencmuError>} the rules whose keys have no tag term */
    untranslated: Map<string, GencmuError>;
    /** @type {Map<string, any[] | typeof SPLAT_LIMIT50 | null>} the entries that a splat of each constant version gives (flatEntries) */
    flatBags: Map<string, any[] | typeof SPLAT_LIMIT50 | null>;
    /** @type {Set<string>} the constant versions whose own lowering runs (constantSplat) */
    activeSplats: Set<string>;
    /** The lowerings of constant splats since the outermost one began (constantSplat). */
    splatWork: number;
    /** @type {GencmuError[]} the conditions that the recognizer cannot test */
    deferred: GencmuError[];
    /** @type {Set<string>} the rules whose keys a recognizer test reads */
    keyReaders: Set<string>;
    /** @type {{capture: string, rule: string}[]} the compound bindings whose keys a recognizer test reads */
    compoundKeyReads: {
        capture: string;
        rule: string;
    }[];
    /** @type {Map<string, Set<string>>} */
    tagSources: Map<string, Set<string>>;
    /** @type {Map<string, Set<string>>} */
    captureRules: Map<string, Set<string>>;
    /** @type {Set<string>} the constants that the recognizer gets a placeholder for */
    opaque: Set<string>;
    /** @type {Map<string, GencmuError>} */
    constantReads: Map<string, GencmuError>;
    /** @type {Set<string>} */
    untaggedPayloads: Set<string>;
    /** @type {Map<string, GencmuError>} */
    nativeReads: Map<string, GencmuError>;
    /** @type {{key: string, at: any}[]} */
    domainReads: {
        key: string;
        at: any;
    }[];
    /** @type {{targets: any[], shown: string, at: any, term: string | null}[]} */
    valueReads: {
        targets: any[];
        shown: string;
        at: any;
        term: string | null;
    }[];
    /** @type {{rule: string, copy: any, choice: any, sole: string | null, wrap: boolean, symbols: string[]}[]} the value status of each alternative, which the loader gives the rules that an early read reaches */
    valueStatuses: {
        rule: string;
        copy: any;
        choice: any;
        sole: string | null;
        wrap: boolean;
        symbols: string[];
    }[];
    /** @type {Map<string, {shown: string, document: string, at: any}>} each early or stored read of a value, by its name */
    reads50: Map<string, {
        shown: string;
        document: string;
        at: any;
    }>;
    /** @type {Map<string, string>} each supplier of a value status, by its name */
    suppliers50: Map<string, string>;
    /** @type {WeakSet<object>} the reads handed to the recognizer that have a row of the table */
    observed: WeakSet<object>;
    /** @type {Map<string, any[]>} the symbols that each capture of the rule in hand binds */
    captureTargets: Map<string, any[]>;
    /** @type {string | null} the rule whose tag term is being lowered */
    inTagTerm: string | null;
    /** @type {Map<string, Set<string>>} */
    constantDeps: Map<string, Set<string>>;
    /** @type {string | null} */
    defining: string | null;
    /** @type {import("./versions.js").VersionSite | null} the version of the constant being lowered */
    definingSite: import("./versions.js").VersionSite | null;
    /** @type {Map<string, string>} the symbol of each capture of the rule in hand */
    captureSymbols: Map<string, string>;
    loweringClosed: boolean | undefined;
    currentRule: any;
    shownRule: any;
    structural: Set<any> | undefined;
    hasClosed: boolean | undefined;
    forestRoot: any;
    /**
     * @param {any} dom
     * @param {any} path
     * @param {any} origins
     * @param {HiddenKeys} [stageHidden]
     * @param {StageContext} [stage] the stitched stage, which every fold reads
     */
    constructor(dom: any, path: any, origins: any, stageHidden?: HiddenKeys, stage?: StageContext);
    /** @param {any} record */
    origin(record: any): string;
    /**
     * @param {any} description
     * @param {any} at
     * @returns {never}
     */
    fail(description: any, at: any): never;
    document(): {
        format: number;
        rules: any;
        directives: any;
        constants: {
            name: any;
            op: any;
            value: any;
            at: any;
            origin50: string;
        }[];
        classifiers: {
            name: string;
            entries: never[];
            at: any;
        }[];
        implications: never[];
        untranslated: Map<string, GencmuError>;
        deferred: GencmuError[];
        keyReaders: Set<string>;
        compoundKeyReads: {
            capture: string;
            rule: string;
        }[];
        tagSources: Map<string, Set<string>>;
        writtenTargets50: Map<string, any[]>;
        opaque: Set<string>;
        constantDeps: Map<string, Set<string>>;
        definedConstants: Set<any>;
        constantReads: Map<string, GencmuError>;
        untaggedPayloads: Set<string>;
        nativeReads: Map<string, GencmuError>;
        domainReads: {
            key: string;
            at: any;
            document: any;
        }[];
        valueReads: {
            targets: any[];
            shown: string;
            at: any;
            term: string | null;
            document: any;
        }[];
        valueStatuses: {
            rule: string;
            copy: any;
            choice: any;
            sole: string | null;
            wrap: boolean;
            symbols: string[];
        }[];
        failures50: Map<string, GencmuError>;
        domains: Map<string, any[]>;
        reads50: Map<string, {
            shown: string;
            document: string;
            at: any;
        }>;
        suppliers50: Map<string, string>;
    };
    /** The versions of each constant of the stitched stage. */
    get constants(): Map<string, {
        record: any;
        document: string;
    }[]>;
    /**
     * The written form of the value of a constant, by the version that a
     * read in this document selects (formOf).
     * @param {string} name
     */
    constantForm(name: string): "keys" | "other" | "pattern" | "string" | "strings";
    /** The environment of a fold: the version of the constant being lowered. */
    foldEnv(): {
        self: import("./versions.js").VersionSite | null;
        document: any;
    };
    lowerDocument(): {
        format: number;
        rules: any;
        directives: any;
        constants: {
            name: any;
            op: any;
            value: any;
            at: any;
            origin50: string;
        }[];
        classifiers: {
            name: string;
            entries: never[];
            at: any;
        }[];
        implications: never[];
        untranslated: Map<string, GencmuError>;
        deferred: GencmuError[];
        keyReaders: Set<string>;
        compoundKeyReads: {
            capture: string;
            rule: string;
        }[];
        tagSources: Map<string, Set<string>>;
        writtenTargets50: Map<string, any[]>;
        opaque: Set<string>;
        constantDeps: Map<string, Set<string>>;
        definedConstants: Set<any>;
        constantReads: Map<string, GencmuError>;
        untaggedPayloads: Set<string>;
        nativeReads: Map<string, GencmuError>;
        domainReads: {
            key: string;
            at: any;
            document: any;
        }[];
        valueReads: {
            targets: any[];
            shown: string;
            at: any;
            term: string | null;
            document: any;
        }[];
        valueStatuses: {
            rule: string;
            copy: any;
            choice: any;
            sole: string | null;
            wrap: boolean;
            symbols: string[];
        }[];
        failures50: Map<string, GencmuError>;
        domains: Map<string, any[]>;
        reads50: Map<string, {
            shown: string;
            document: string;
            at: any;
        }>;
        suppliers50: Map<string, string>;
    };
    /**
     * The recognizer's value of a pattern constant: its written pattern, a set
     * of patterns, or a reference to another constant.
     * @param {any} constant
     * @param {{remaining: number}} [budget]
     * @returns {any}
     */
    patternConstant(constant: any, budget?: {
        remaining: number;
    }, value?: any): any;
    /**
     * The lowered form of a closed part, which the recognizer evaluates only
     * where the stage cannot evaluate the part early. Its lowering leaves no
     * record in the document, since the recognizer reads the form only then.
     * A form whose lowering records anything but constant reads is dropped.
     * The reads go with the form, and the loader drops a form that reads a
     * constant with a placeholder (loader.js).
     * @param {any} node
     * @returns {{lowered: any, reads: string[]}}
     */
    closedFallback(node: any): {
        lowered: any;
        reads: string[];
    };
    /**
     * A snapshot of the records of the document, for a lowering whose form
     * the recognizer does not read, or reads only in part (restoreRecords).
     */
    snapshot(): {
        sizes: any[];
        constantReads: number;
        nested: [Map<any, any>, Map<any, any>][];
    };
    /**
     * The size of each record that lowering adds to, other than the constant
     * reads: each grows only.
     */
    records(): any[];
    /**
     * Copies of the records whose values are collections.
     * @returns {[Map<any, any>, Map<any, any>][]}
     */
    nestedRecords(): [Map<any, any>, Map<any, any>][];
    /**
     * Takes back what a lowering added to the records since a snapshot. The
     * records grow in insertion order. With readsOnly, only the records of
     * reads in recognition go: of constants, values, payloads and keys. A
     * lowered form that the recognizer keeps for its own checks keeps the
     * other records, such as the classifiers that it names.
     * @param {{sizes: number[], constantReads: number, nested: [Map<any, any>, Map<any, any>][]}} snapshot
     * @param {{readsOnly?: boolean}} [options]
     */
    restoreRecords(snapshot: {
        sizes: number[];
        constantReads: number;
        nested: [Map<any, any>, Map<any, any>][];
    }, options?: {
        readsOnly?: boolean;
    }): void;
    /**
     * A recognizer read of a constant in a position of one form: a string, a
     * list of strings, a key set or a pattern. A constant whose written form
     * is another one cannot stand there in recognition, and the read refuses
     * where the recognizer reaches it.
     * @param {any} node
     * @param {string} [form]
     */
    constantRead(node: any, form?: string): {
        const: any;
        at?: any;
    };
    /**
     * Refuses a read of an earlier version of a constant. The recognizer holds
     * the final version of each name. A pattern constant reads its own earlier
     * version, which the grammar finds by itself.
     * @param {string} name
     * @param {any} at
     */
    finalRead(name: string, at: any): void;
    /**
     * The version of a constant that a read selects, with each alias followed
     * to its value, and the site of that version. Null for a cycle.
     * @param {string} name
     * @returns {{value: any, site: {name: string, index: number}, document: string} | null}
     */
    writtenVersion(name: string): {
        value: any;
        site: {
            name: string;
            index: number;
        };
        document: string;
    } | null;
    /**
     * The error of a read of a name whose versions refer to each other in a
     * cycle: the reference that closes the cycle, as the evaluator meets it
     * (evaluate.js, constant).
     * @param {string} name
     * @returns {GencmuError}
     */
    cycleError(name: string): GencmuError;
    /**
     * The recognizer's string of a concatenation or a constant reference,
     * with its constants as references, or null.
     * @param {any} value
     */
    stringData(value: any): any;
    /**
     * The recognizer's term for a key set of visible keys or a list of
     * strings, with its constants as references, or null. A splat of a
     * constant and a set operation keep their operands.
     * @param {any} value
     * @param {"keys" | "strings"} kind
     * @returns {any}
     */
    setTerm(value: any, kind: "keys" | "strings"): any;
    /**
     * Notes a fault that the loader reports once it has read the stage.
     * @param {string} description
     * @param {any} at
     */
    deferFault(description: string, at: any): void;
    /**
     * Notes a read of the run-time value tag of a payload.
     * @param {string} key
     * @param {any} at
     */
    noteNativeRead(key: string, at: any): void;
    /**
     * Notes a recognizer read of a constant. Every form that hands a constant
     * to the recognizer notes it: a string, a key set, a requirement, a
     * pattern and an argument of a template.
     * @param {string} name
     * @param {any} at
     */
    noteConstantRead(name: string, at: any): void;
    /**
     * Lowers a written record with that record as the reader of what it
     * reads.
     * @template T
     * @param {any} record
     * @param {() => T} run
     * @returns {T}
     */
    reading<T>(record: any, run: () => T): T;
    /** @param {any} directive */
    directive(directive: any): any;
    /** @param {any} rule */
    rule(rule: any): any;
    /**
     * Lowers a definition of a template instance, or gives null where the
     * definition has no valid form. The instance then fails where recognition
     * enters it (docs/engine.md, "Load and specialization").
     * @param {any} rule
     */
    instanceRule(rule: any): any;
    /** @param {any} rule */
    ownRule(rule: any): any;
    /**
     * The facts about captures that the lowering of a clause or a term reads,
     * for some alternatives of a rule. The bindings of these alternatives alone
     * decide them (docs/engine.md, "3.6 Clauses").
     *
     * A clause can guard a read of a name that these alternatives lack. The
     * production folds that read away, but the bridge lowers it. So the read
     * takes its symbol and its slot from the facts of the rule, and it binds
     * no node.
     * @param {any} rule
     * @param {any[]} alternatives
     * @param {CaptureFacts} [wide] the facts of the rule
     * @returns {CaptureFacts}
     */
    captureFacts(rule: any, alternatives: any[], wide?: CaptureFacts): CaptureFacts;
    /**
     * Runs a lowering with the facts of some alternatives, and puts the
     * earlier ones back.
     * @template T
     * @param {CaptureFacts} facts
     * @param {() => T} lower
     * @returns {T}
     */
    withFacts<T>(facts: CaptureFacts, lower: () => T): T;
    /**
     * Marks a read handed to the recognizer with its row of the table of
     * observations, or refuses it.
     * @template T
     * @param {string} id
     * @param {string} kind the kind of the receiver
     * @param {T} emitted
     * @param {any} [at]
     * @returns {T}
     */
    observe<T>(id: string, kind: string, emitted: T, at?: any): T;
    /**
     * Fails on a read of a capture in a recognizer record that has no row of
     * the table of observations: a presence test, a method on a capture, and
     * a structural comparison of a capture.
     * @param {any} node
     */
    assertObserved(node: any): undefined;
    /**
     * The capture slots of the body of an alternative (validate.js,
     * captureSlots50). Each clause of the rule reads them.
     * @param {any} alternative
     * @returns {Map<string, boolean>}
     */
    slotsOf(alternative: any): Map<string, boolean>;
    /**
     * The capture slots of the body of an alternative, by the units that
     * declare them (validate.js, unitSlots50).
     * @param {any} alternative
     * @returns {import("./validate.js").UnitSlots50}
     */
    unitsOf(alternative: any): import("./validate.js").UnitSlots50;
    /**
     * Whether a unit of a rule can admit a shared clause.
     * @param {any} rule
     * @param {any} condition the written clause
     * @returns {boolean}
     */
    admitted(rule: any, condition: any): boolean;
    /**
     * @param {any} alternative
     * @param {any} rule
     * @param {Map<string, any>} used the captures of every alternative of the rule
     * @param {CaptureFacts} facts the facts of the rule
     */
    alternative(alternative: any, rule: any, used: Map<string, any>, facts: CaptureFacts): any;
    /**
     * Marks the lowered body of an alternative with its primary rule: where
     * the alternative has a primary, each route needs exactly one. A route
     * that breaks the rule fails where recognition completes it.
     * @param {any} copy the lowered alternative
     * @param {{name: any}} primary
     * @param {any} written the body of the alternative
     * @param {any} alternative
     * @param {any} rule
     * @returns {any}
     */
    markRoutes(copy: any, primary: {
        name: any;
    }, written: any, alternative: any, rule: any): any;
    /**
     * The first neighbour guard of the written terms of an alternative that
     * is not one boundary atom on $ with optional negation, as the error that
     * recognition raises where the production completes.
     * @param {any[]} terms
     * @param {any} at the place of the rule
     * @returns {GencmuError | null}
     */
    neighbourGuardFault(terms: any[], at: any): GencmuError | null;
    /**
     * The place of a node of the body in hand: its own, or else that of the
     * nearest record around it that has one, as a written diagnostic gives
     * it (validate.js, withOwner50).
     * @param {any} node
     */
    bodySite(node: any): {
        document: string;
        line?: number;
        column?: number;
    };
    /**
     * @param {any} alternative
     * @param {any} rule
     * @param {any} primary
     */
    alternativeTags(alternative: any, rule: any, primary: any): any;
    /**
     * @param {any} alternative
     * @param {any} rule
     * @param {any} primary
     */
    writtenTags(alternative: any, rule: any, primary: any): any;
    /**
     * @param {any} term
     * @param {any} tags
     */
    bagTags(term: any, tags: any): any;
    /**
     * The tags that a splat gives a bag, hidden key groups included. A nested
     * bag goes through the same steps as the bag around it. A selection of a
     * node by a mask takes each hidden group that the mask names, and the
     * visible tags of the mask. Every other value gives its tags.
     * @param {any} value
     * @param {any} at
     * @param {(key: string) => boolean} hidden
     * @returns {any}
     */
    splatTags(value: any, at: any, hidden: (key: string) => boolean): any;
    /**
     * The test of a conditional entry: its gates, its guard, and the
     * negation of each later deletion of its key that a constant splat
     * leaves out of the bag around it (flatEntries).
     * @param {any} entry
     * @param {boolean} [gates] whether the test holds the gates of the entry
     * @returns {any}
     */
    entryTest(entry: any, gates?: boolean): any;
    /**
     * Runs the lowering of a splat of a constant version that keeps its own
     * bag. A version that its own lowering reaches again is in a cycle,
     * which fails where a reader reads the splat, as the evaluator reports
     * it. The work of these lowerings has a limit, past which the splat
     * refuses at its reader (docs/engine.md, "Load and specialization").
     * @param {{value: any, site: {name: string, index: number}, document: string}} version
     * @param {any} at the place of the read
     * @param {(error: GencmuError) => any} failed the part that raises an error
     * @param {() => any} lower
     * @returns {any}
     */
    constantSplat(version: {
        value: any;
        site: {
            name: string;
            index: number;
        };
        document: string;
    }, at: any, failed: (error: GencmuError) => any, lower: () => any): any;
    /** @param {any} at */
    splatLimit(at: any): GencmuError;
    /**
     * The lowered form of a part of a bag entry or of a branch of a
     * conditional splat. A part runs only where its guard holds or its test
     * selects it (docs/engine.md, "Load and specialization"). So a part whose lowering
     * fails gives the fact of its failure, which a reader of the tags raises
     * (methods.js, refuseFact), and a part under a false guard gives nothing.
     * A guard whose lowering fails raises its failure where the recognizer
     * evaluates it.
     * @param {() => any} lower
     * @param {"tags" | "condition"} [kind]
     * @param {import("../methods.js").Reach} [reach] the keys whose reads the fact of a part of a bag concerns (methods.js, keyedRefuseFact)
     * @returns {any}
     */
    loweredPart(lower: () => any, kind?: "tags" | "condition", reach?: import("../methods.js").Reach): any;
    /**
     * The keys of a mask that the stitched stage fixes, as its static
     * evaluator gives them: a key set whose keys stand on every route, through
     * constants by the version that each use selects. A cycle gives no keys.
     * Null for any other mask.
     * @param {any} mask
     * @param {{name: string, index: number} | null} [self] the version of a constant that holds the mask
     * @returns {string[] | null}
     */
    closedKeys(mask: any, self?: {
        name: string;
        index: number;
    } | null): string[] | null;
    /**
     * Whether an entry writes, copies, splats or deletes a key that the tag
     * term holds.
     * @param {any} entry
     * @param {(key: string) => boolean} hidden
     */
    entryReadsKeys(entry: any, hidden: (key: string) => boolean): any;
    /**
     * The query of a written `parse`, for its link to a target. A term, an
     * emission item and the function that either calls run after the choice
     * of a parse, so recognition does not meet these queries. The target
     * reads the body alone, and the receiver says which observations of its
     * captures the query needs. A receiver that recognition cannot read, or
     * the item of a function, stands for the node itself.
     * @param {any} rule
     * @param {any} query a `parse` with its receiver bound (writtenUses50)
     * @returns {any}
     */
    queryTerm(rule: any, query: any): any;
    /**
     * The links of the queries of a rule that run after the choice of a
     * parse. The number of a link belongs to the written body of its query,
     * which each reader finds again (stage.js, lateQuery). A body that has no
     * recognizer form keeps its failure, which the query raises.
     * @param {any} rule
     * @param {{query: any, body: any}[]} queries
     * @returns {{link: number, term: any}[]}
     */
    queryLinks(rule: any, queries: {
        query: any;
        body: any;
    }[]): {
        link: number;
        term: any;
    }[];
    /**
     * The written operands of a rule that can name a splice target, before
     * lowering: the bodies and terms of its alternatives, the conditions that
     * an alternative admits, its messages and its emission items. A call of a
     * written function adds the body of the version that it selects, with its
     * argument bound. A function reference in the slot of `all`, `any` or a
     * map counts as that call on an item (docs/notation.md, "Lists,
     * functions and numbers"). A Boolean test cannot hide a written use, so
     * both arms of a conditional count. Only a conditional that produces a
     * pattern selects its target. One whose guard folds keeps the arm that it
     * selects. Another keeps both arms as a choice, so that a name counts as
     * definite only where both arms name it (written.js, boundPatternUses50).
     * The same walk finds each query that a term or an emission item reaches,
     * with its written body and with its receiver bound by the calls.
     * @param {any} rule
     * @returns {{targets: any[], queries: {query: any, body: any}[]}}
     */
    writtenUses50(rule: any): {
        targets: any[];
        queries: {
            query: any;
            body: any;
        }[];
    };
    /**
     * The late structural comparisons of a rule with a pattern on the right.
     * The recognizer compiles only the patterns that its records name, so
     * each such comparison rides to lowering on an emission item that the
     * format 50 stage never runs (engine §4).
     * @param {any} rule
     */
    comparisonCarriers(rule: any): {
        condition: any;
        captures: any[];
        marker: string;
    }[];
    /**
     * @param {any} key
     * @param {any} value
     * @param {any} guard
     * @param {any} [at] the place of the entry
     */
    hiddenWrite(key: any, value: any, guard: any, at?: any): {
        union: any[];
    };
    /**
     * A recognizer condition that holds where an expression has one value:
     * true, false, or a condition record.
     * @param {any} node
     * @param {any} value
     * @param {any} [guard]
     * @returns {any}
     */
    valueTest(node: any, value: any, guard?: any): any;
    /**
     * @param {any} node
     * @param {any} [at]
     * @returns {any}
     */
    tagsOf(node: any, at?: any): any;
    /**
     * The tag term of a written expression (tagsOf).
     * @param {any} node
     * @param {any} at
     * @returns {any}
     */
    tagsHere(node: any, at: any): any;
    /**
     * The union of the keys of the nodes of a list, as a tag term. An optional
     * capture binds one node at most, so its keys are the union. No step of the
     * recognizer holds all the nodes of a list in flat braces, so a read of
     * their union refuses, also inside a predicate on an item of that list.
     * @param {any} node the union of an ordered map of `.flags` or `.classes` over a capture
     * @param {any} [at] the place of the part around it
     * @returns {any}
     */
    listKeys(node: any, at?: any): any;
    /**
     * The written value of a constant, where the build can find it
     * without running an operation: a call of a written function whose own
     * argument is a written value, a conditional whose closed guard folds, and
     * the read of a constant version. A result that is no written value keeps
     * the value as it is written. An operation that can fail stays where it
     * is, and runs where a reader reads the constant.
     * @param {any} node
     * @param {number} [depth]
     * @returns {any}
     */
    resolvedValue50(node: any, depth?: number): any;
    /** @param {any} target */
    target(target: any): any;
    /** @param {any} item */
    requirementItem(item: any): {
        negated: any;
        value: any;
    };
    /**
     * @param {any} node
     * @param {any} primary
     * @returns {any}
     */
    body(node: any, primary: any): any;
    /**
     * The internal form of a compound capture.
     * @param {any} node
     * @param {{name: any, synthetic: string, found?: boolean, used?: Set<string>}} primary
     * @returns {any}
     */
    compoundCapture(node: any, primary: {
        name: any;
        synthetic: string;
        found?: boolean;
        used?: Set<string>;
    }): any;
    /**
     * The type faults of the shared clauses of a rule, by the capture slots
     * that the alternatives in hand share.
     * @param {any} rule
     * @returns {Map<any, import("./validate.js").TypeFault50>}
     */
    clauseFaults(rule: any): Map<any, import("./validate.js").TypeFault50>;
    /**
     * Notes the type faults of an expression, by the capture slots of the
     * clause or the term in hand. The body of a call is such an expression too,
     * where its argument stands in the place of its parameter.
     * @param {Map<any, import("./validate.js").TypeFault50>} faults
     * @param {any} root
     * @param {{truth?: boolean, nodeTerm?: boolean, constantType?: (name: string) => string | undefined}} [options]
     */
    noteFaults(faults: Map<any, import("./validate.js").TypeFault50>, root: any, options?: {
        truth?: boolean;
        nodeTerm?: boolean;
        constantType?: (name: string) => string | undefined;
    }): void;
    /**
     * The type faults of the terms of an alternative, by its capture slots.
     * @param {any} rule
     * @param {any} alternative
     * @param {any} written the body of the alternative
     * @returns {Map<any, import("./validate.js").TypeFault50>}
     */
    termFaults(rule: any, alternative: any, written: any): Map<any, import("./validate.js").TypeFault50>;
    /**
     * The type of a constant that a read in a rule selects, where its written
     * form fixes it: a string or a pattern. Undefined for any other form.
     * @param {string} name
     * @returns {string | undefined}
     */
    constantType(name: string): string | undefined;
    /**
     * Raises the type fault of an operation that the typing walk knows, where
     * recognition reaches it (validate.js, typeFaults50).
     * @param {any} node
     */
    checkTypes(node: any): void;
    /**
     * Gives each binding of a compound label of the rule in hand a value
     * status, where an early read or a copy of its value reaches it.
     * @param {string} capture
     */
    valueCompound(capture: string): void;
    /**
     * Why the recognizer cannot match a compound binding against a written
     * pattern: one that lists children.
     * A constant or a function can give the pattern in any of its versions.
     * Null where it can match it.
     * @param {any} node
     * @param {Set<string>} [seen]
     * @returns {string | null}
     */
    compoundPatternProblem(node: any, seen?: Set<string>): string | null;
    /** @param {any} value */
    requirement(value: any): any;
    /** @param {any} node */
    stringOperand(node: any): {
        const: any;
        at?: any;
    } | {
        string: any;
    };
    /**
     * Bind the pattern's fields and record the facts its atoms request.
     * @param {any} node
     * @param {string} [slot]
     * @returns {any}
     */
    pattern(node: any, slot?: string): any;
    /**
     * The recognizer clauses of one written clause. A conjunction stays one
     * clause. A universal predicate on a capture inside
     * a repetition becomes the predicate on the capture: the recognizer
     * checks a clause that names such a capture on each of its items, and an
     * empty list has none, as `.all` requires (docs/notation.md, "Conditions").
     * @param {any} node
     * @returns {any[]}
     */
    clauses(node: any): any[];
    /**
     * Lowers a part of a written record, whose place a node with no place of
     * its own takes (checkTypes).
     * @template T
     * @param {any} at
     * @param {() => T} run
     * @returns {T}
     */
    owned<T>(at: any, run: () => T): T;
    /**
     * The lowered parts of a condition (clauses).
     * @param {any} node
     * @returns {any[]}
     */
    clauseParts(node: any): any[];
    /** @param {any} node */
    inline(node: any): any;
    /**
     * Lowers a part of the value of a constant version. A read inside it
     * selects from that version, and a diagnostic names the document and the
     * place of the version (docs/notation.md, "Constants").
     * @template T
     * @param {{site: import("./versions.js").VersionSite, document: string}} version
     * @param {() => T} run
     * @returns {T}
     */
    inVersion<T>(version: {
        site: import("./versions.js").VersionSite;
        document: string;
    }, run: () => T): T;
    /**
     * Lowers a part of an expression in the scope where the part is written.
     * @template T
     * @param {LexicalScope} scope
     * @param {() => T} run
     * @returns {T}
     */
    inScope<T>(scope: LexicalScope, run: () => T): T;
    /**
     * The rest of a comparison of the caller, which the body of a function
     * runs for each pattern that it returns. The caller writes the rest, so it
     * runs in the scope of the caller. The call in hand is no cycle for it.
     * @param {(pattern: any) => any} read
     * @returns {(pattern: any) => any}
     */
    inPlace(read: (pattern: any) => any): (pattern: any) => any;
    /**
     * An expression that moves from the scope in hand to another one, where
     * each name keeps the version that it selects here (versions.js).
     * @param {any} node
     * @param {import("./versions.js").VersionSite | null} to
     * @returns {any}
     */
    pinned(node: any, to: import("./versions.js").VersionSite | null): any;
    /**
     * Lowers the body of an inlined call, with the call on the stack of the
     * calls being inlined.
     * @param {{site: import("./versions.js").VersionSite, document:string, key:string, arg:any, body:any}} call
     * @param {(body:any) => any} lower
     * @param {boolean} [truth]
     * @returns {any}
     */
    inlinedCall(call: {
        site: import("./versions.js").VersionSite;
        document: string;
        key: string;
        arg: any;
        body: any;
    }, lower: (body: any) => any, truth?: boolean): any;
    /**
     * A term that evaluates an argument for its faults, where the call keeps
     * the written form of the argument in its body. A written value, a
     * capture, a pattern and a bag, whose fields stay lazy, need none. A call
     * runs with its own argument. A form that the recognizer cannot compute
     * refuses where the call runs.
     * @param {any} node
     * @returns {any} a term, or null where the argument cannot fail
     */
    argumentDemand(node: any): any;
    /**
     * @param {any} node
     * @returns {any}
     */
    truth(node: any): any;
    /**
     * The site of a diagnostic at a place: the document that writes the
     * place, or the document in hand for a place that the loader makes.
     * @param {any} [at]
     * @returns {{document: string, line?: number, column?: number}}
     */
    siteAt(at?: any): {
        document: string;
        line?: number;
        column?: number;
    };
    /**
     * Keeps a failure for the part of the grammar that raises it.
     * @param {GencmuError} error
     * @returns {string} its name in the stage
     */
    keepFailure(error: GencmuError): string;
    /**
     * The private fact of a node whose keys have no tag form here: a reader
     * of its tags raises the error (methods.js, refuseFact).
     * @param {GencmuError} error
     * @param {import("../methods.js").Reach} [reach] the keys whose reads raise it, where not every key
     */
    refuseTag(error: GencmuError, reach?: import("../methods.js").Reach): string;
    /**
     * A condition that raises a failure where the recognizer reaches it. It
     * reads the captures that its written part reads or tests, so it becomes
     * ready where the part would.
     * @param {GencmuError} error
     * @param {any} node the written part
     * @returns {any}
     */
    failing(error: GencmuError, node: any): any;
    /**
     * The owner of each alternative of a rule: one object for each alternative
     * that binds a name of a clause, and one object for all the others. The
     * clauses have the same form for each of the others, because they read no
     * binding of them.
     * @param {any} rule
     * @returns {Map<any, object>}
     */
    clauseOwners(rule: any): Map<any, object>;
    /**
     * The lowered shared clauses of a rule, once for each owner, with the facts
     * of the alternatives of that owner (docs/engine.md, "3.6 Clauses" and "4.
     * Recognition"). ownConditions in methods.js selects the parts of an
     * alternative.
     * @param {any} copy the lowered rule, with its lowered alternatives
     * @param {any} rule the written rule
     * @param {CaptureFacts} facts the facts of the rule
     * @returns {any[]}
     */
    ownedConditions(copy: any, rule: any, facts: CaptureFacts): any[];
    /**
     * Why no visit of flat braces can run a part of a clause, or null.
     * @param {any} rule the lowered rule
     * @param {any} part
     * @returns {string | null}
     */
    visitProblem(rule: any, part: any): string | null;
    /**
     * The conditions of the visits that decide a binding test (docs/engine.md,
     * "4. Recognition"). A visit that binds a list makes each test of it true
     * for the rest of the proof. So the clause with that test true is a
     * universal over the list, whose result reads no item. The clause keeps its
     * own scope, because no written function binds a name here. The clause
     * itself still waits for the list. So a part that the visit cannot run, or
     * a clause that can fail there, gets no condition here.
     * @param {any} copy the lowered rule, with its lowered alternatives
     * @param {any} node the written condition
     * @param {any[]} parts its lowered parts
     * @returns {any[]}
     */
    boundCases(copy: any, node: any, parts: any[]): any[];
    /**
     * The conditions of a written clause, from its lowered conjuncts in their
     * order (docs/engine.md, "3.6 Clauses"). A universal predicate over a list
     * of flat braces runs on each visit, where it can prune, after the earlier
     * parts of the clause. The other parts run once, in order, after the
     * braces, whatever the predicate answers. They owe their answer also where
     * no visit binds an item.
     *
     * A visit cannot run each earlier part, since a part can read a capture
     * that binds after the braces, a whole list or the items of the same
     * braces. Where neither part can fail, the predicate runs on the visits
     * without it (docs/engine.md, "4. Recognition"). Otherwise the recognizer
     * refuses, at the place of the predicate in the clause.
     * @param {any} copy the lowered rule, with its lowered alternatives
     * @param {any} node the written condition
     * @param {any[]} parts
     * @returns {any[]}
     */
    orderedClause(copy: any, node: any, parts: any[]): any[];
    /**
     * The refusal of a universal predicate that no visit of its braces can run.
     * @param {string} problem
     * @param {any} node the written condition
     * @returns {any}
     */
    refusedItems(problem: string, node: any): any;
    /**
     * The binding test of a capture. The item of a predicate is bound. A
     * capture inside flat braces binds a list over all the visits, which no
     * single visit can test (list-presence.js).
     * @param {string} kind the kind of the receiver
     * @param {string} name
     * @param {any} [at]
     * @returns {any}
     */
    presence(kind: string, name: string, at?: any): any;
    /**
     * The truth of a predicate on a capture whose result has one truth for
     * every item: .all needs it where there is an item, and .any needs an
     * item too.
     * @param {any} node
     * @param {any} test the truth of the result
     * @returns {any}
     */
    predicateTruth(node: any, test: any): any;
    /**
     * Notes that a part holds the result of a predicate for one item, so all
     * of it runs on the items.
     * @param {any} part
     * @param {ItemResult} result
     * @returns {any}
     */
    itemResult(part: any, result: ItemResult): any;
    /**
     * A test that holds on each visit that binds an item. It reads the item,
     * so a result under it stays with the visit where a constant decides it.
     * @param {string} name
     * @returns {any}
     */
    itemBound(name: string): any;
    /**
     * The lowered parts of a universal predicate over a list. Its result runs
     * on each item, where it can prune, also where it reads nothing of the
     * item (docs/engine.md, "4. Recognition"). A part that tests a list waits
     * for the end of that list.
     * @param {any} node
     * @returns {any[]}
     */
    itemPredicate(node: any): any[];
    /**
     * The truth of a predicate on each item of a captured list, where the
     * capture stands for the item. Inside it, a part that waits for a
     * reader waits for the item.
     * @param {any} predicate
     * @param {string} name
     * @returns {any}
     */
    itemTruth(predicate: any, name: string): any;
    /**
     * The body of a predicate or a function with its argument bound. An
     * operation that reads the argument keeps its written type fault, its
     * argument slot and the scope of its predicate.
     * @param {any} argument
     * @param {any} written the function
     * @returns {any}
     */
    boundBody(argument: any, written: any): any;
    /**
     * @param {any} node
     * @returns {any}
     */
    truthOf(node: any): any;
    /**
     * The truth of a selector of a visible key of a captured node
     * (docs/engine.md, "Operators and truth"): false where the key is absent, true where it
     * is bare, and the truth of its payload where it has one. A list is true
     * where it has an item. A string or a number has no truth value, so it
     * fails at the selector. A payload that recognition cannot read refuses
     * there.
     * @param {any} node
     * @param {string} key
     * @param {any} present the test that the node has the key
     * @param {any} tags the tags of the node
     * @returns {any}
     */
    selectorTruth(node: any, key: string, present: any, tags: any): any;
    /**
     * The key set of a captured node by .classes, as a tag term.
     * @param {string} method
     * @param {string} capture
     */
    nodeKeys(method: string, capture: string): {
        method: string;
        receiver: {
            capture: string;
        };
        args: never[];
    };
    /**
     * Notes a recognition read of the value of a node, with the symbols that
     * its receiver can bind.
     * @param {any} receiver
     * @param {any} at
     */
    noteValueRead(receiver: any, at: any): undefined;
    /**
     * Names a read of a value, which its diagnostic names.
     * @param {string} shown
     * @param {any} at
     * @returns {string}
     */
    valueRead(shown: string, at: any): string;
    /**
     * Names a supplier of a value status.
     * @param {string} text
     * @returns {string}
     */
    valueSupplier(text: string): string;
    /**
     * The value status of an alternative (methods.js, NATIVE_VALUE_STATUS):
     * the term of the effective writer of value, from the last entry of its
     * terms back, then its primary or its sole symbol, then the stage
     * defaults. An erased rule has the empty string. A writer that the
     * recognizer cannot compute gives no status, and a read of it refuses
     * where it runs.
     * @param {any} rule
     * @param {any} alternative
     * @param {string | null} primary the capture of the primary
     * @param {string | null} sole the capture of the sole symbol
     * @param {string} supplier
     * @returns {any}
     */
    valueChoice(rule: any, alternative: any, primary: string | null, sole: string | null, supplier: string): any;
    /**
     * The value status that the stage defaults give a node: the writers of
     * value from the last back. A gated writer gives way to the one below it
     * where its gate is off.
     * @param {(mode: string, operand?: any) => any} status
     * @returns {any}
     */
    defaultsStatus(status: (mode: string, operand?: any) => any): any;
    /**
     * The status of a copy of the value of a capture: that of the captured
     * node. A compound binding gets its own status, and the loader gives the
     * captured rules theirs.
     * @param {string} capture
     * @param {(mode: string, operand?: any) => any} status
     * @returns {any}
     */
    inheritStatus(capture: string, status: (mode: string, operand?: any) => any): any;
    /**
     * The value status of the entries of a bag up to an index, from the last
     * back: the status of the effective writer of value, guarded where its
     * entry has a guard, or the status of the layer below.
     * @param {any[]} entries
     * @param {number} index
     * @param {() => any} bottom the status of the layer below
     * @param {(mode: string, operand?: any) => any} status
     * @returns {any}
     */
    valueLayers(entries: any[], index: number, bottom: () => any, status: (mode: string, operand?: any) => any, source?: boolean): any;
    /**
     * The status of a written value: the input join of the node is equal,
     * and a string that the recognizer computes is compared at completion.
     * @param {any} value
     * @param {(mode: string, operand?: any) => any} status
     */
    storedStatus(value: any, status: (mode: string, operand?: any) => any): any;
    /**
     * The status of a splat whose value stands in a constant. The caller
     * writes the layer below the splat, so that layer is lowered after the
     * constant, in the scope of the caller. It then takes the place that the
     * status of the constant left for it.
     * @param {() => any} below the status of the layer below the splat
     * @param {(place: () => any) => any} lower the status of the splat, from the place of the layer below
     * @returns {any}
     */
    aboveLayer(below: () => any, lower: (place: () => any) => any): any;
    /**
     * The status of a splat that can give value: that of the writer of value
     * in a written bag, in the version of a constant that it reads, or in the
     * branch of a conditional that its test selects. A splat that gives no
     * value leaves the layer below.
     * @param {any} value
     * @param {(mode: string, operand?: any) => any} status
     * @param {() => any} below the status of the layer below the splat
     * @returns {any}
     */
    splatStatus(value: any, status: (mode: string, operand?: any) => any, below: () => any): any;
    /**
     * Whether a written classifier table can have a class of a name: a bag
     * that writes it, or a splat, a constant or another form that can.
     * @param {any} table
     * @param {string} name
     * @param {Set<string>} [seen] the versions of constants on the path
     * @returns {boolean}
     */
    tableNames(table: any, name: string, seen?: Set<string>, none?: Set<any>): boolean;
    /**
     * The entries that a splat of a constant version gives, where its
     * written bag holds only bare entries, writes of closed values,
     * deletions and unguarded splats of such versions, with guards that read
     * no constant. A key takes its last entry whose guard and gates hold. So
     * an entry without a guard or a gate hides the entries of its key before
     * it, and an entry that comes again counts only where it comes last. The
     * answer keeps, for each key, its entries from the last one without a
     * guard or a gate, each once, in order. Null for any other version. The
     * answer of each version is kept, so a bag that splats one constant twice
     * reads it once.
     * @param {{value: any, site: {name: string, index: number}, document: string}} version
     * @returns {any[] | typeof SPLAT_LIMIT50 | null}
     */
    flatEntries(version: {
        value: any;
        site: {
            name: string;
            index: number;
        };
        document: string;
    }): any[] | typeof SPLAT_LIMIT50 | null;
    /**
     * The kind of a receiver of a read (observations.js).
     * @param {any} receiver
     * @returns {string}
     */
    receiverKind(receiver: any): string;
    /** @param {any} receiver */
    shownReceiver(receiver: any): string;
    /** @param {any} receiver */
    receiverTags(receiver: any): {
        forestRoot: boolean;
    } | {
        method: string;
        receiver: {
            capture: string;
        };
        args: never[];
    };
    /**
     * A membership or valued-membership read. A selection passes the same
     * key to its source if its mask admits that key.
     * @param {any} use
     * @param {any} receiver
     * @returns {any}
     */
    keyObservation(use: any, receiver: any): any;
    /** @param {any} forest @param {string} [method] */
    forestTags(forest: any, method?: string): {
        method: string;
        receiver: any;
        args: never[];
    };
    /** @param {string} name */
    readKeysOf(name: string): void;
    /** @param {string} rule @param {string} source */
    addTagSource(rule: string, source: string): void;
    /** @param {string} capture @param {any} [at] the place of the read */
    notForestRoot(capture: string, at?: any): void;
    /**
     * @param {string} capture
     * @param {boolean} [union] whether the read is the union of the keys of a list (listKeys)
     */
    capturedTags(capture: string, union?: boolean): {
        method: string;
        receiver: {
            capture: string;
        };
        args: never[];
    };
    /** @param {any} node */
    payloadComparison(node: any): Readonly<{
        not: {
            op: string;
            left: {
                string: string;
            };
            right: {
                string: string;
            };
        };
    }> | {
        op: string;
        actual50: any;
        key50: string;
        site50: {
            document: string;
            line?: number;
            column?: number;
        };
        member50: any;
        left: {
            forestRoot: boolean;
        } | {
            method: string;
            receiver: {
                capture: string;
            };
            args: never[];
        } | {
            tag: string;
        };
        right: {
            forestRoot: boolean;
        } | {
            method: string;
            receiver: {
                capture: string;
            };
            args: never[];
        } | {
            tag: string;
        };
        all?: undefined;
    } | {
        op: string;
        left: {
            tag: string;
        };
        right: {
            forestRoot: boolean;
        } | {
            method: string;
            receiver: {
                capture: string;
            };
            args: never[];
        };
    } | {
        actual50?: undefined;
        key50?: undefined;
        site50?: undefined;
        member50?: undefined;
        op: string;
        left: {
            method: string;
            receiver: any;
            args: {
                string: string;
            }[];
        };
        right: {
            forestRoot: boolean;
        } | {
            method: string;
            receiver: {
                capture: string;
            };
            args: never[];
        };
        all?: undefined;
    } | {
        actual50?: undefined;
        key50?: undefined;
        site50?: undefined;
        member50?: undefined;
        op?: undefined;
        left?: undefined;
        right?: undefined;
        all: ({
            op: string;
            left: {
                tag: string;
            };
            right: {
                forestRoot: boolean;
            } | {
                method: string;
                receiver: {
                    capture: string;
                };
                args: never[];
            };
        } | {
            op: string;
            left: {
                method: string;
                receiver: any;
                args: {
                    string: string;
                }[];
            };
            right: {
                forestRoot: boolean;
            } | {
                method: string;
                receiver: {
                    capture: string;
                };
                args: never[];
            };
            not?: undefined;
        } | {
            if: {
                op: string;
                left: {
                    tag: string;
                };
                right: {
                    forestRoot: boolean;
                } | {
                    method: string;
                    receiver: {
                        capture: string;
                    };
                    args: never[];
                };
            } | {
                not: {
                    op: string;
                    left: {
                        tag: string;
                    };
                    right: {
                        forestRoot: boolean;
                    } | {
                        method: string;
                        receiver: {
                            capture: string;
                        };
                        args: never[];
                    };
                };
            } | {
                any: ({
                    op: string;
                    left: {
                        tag: string;
                    };
                    right: {
                        forestRoot: boolean;
                    } | {
                        method: string;
                        receiver: {
                            capture: string;
                        };
                        args: never[];
                    };
                } | {
                    not: {
                        op: string;
                        left: {
                            tag: string;
                        };
                        right: {
                            forestRoot: boolean;
                        } | {
                            method: string;
                            receiver: {
                                capture: string;
                            };
                            args: never[];
                        };
                    };
                })[];
            };
            then: any;
        } | {
            op?: undefined;
            left?: undefined;
            right?: undefined;
            not: {
                op: string;
                left: {
                    tag: string;
                };
                right: {
                    forestRoot: boolean;
                } | {
                    method: string;
                    receiver: {
                        capture: string;
                    };
                    args: never[];
                };
            } | {
                op: string;
                left: {
                    method: string;
                    receiver: any;
                    args: {
                        string: string;
                    }[];
                };
                right: {
                    forestRoot: boolean;
                } | {
                    method: string;
                    receiver: {
                        capture: string;
                    };
                    args: never[];
                };
            };
        })[];
    } | {
        any: {
            op: string;
            left: {
                tag: string;
            };
            right: {
                forestRoot: boolean;
            } | {
                method: string;
                receiver: {
                    capture: string;
                };
                args: never[];
            };
        }[] | {
            all: {
                op: string;
                left: {
                    tag: string;
                };
                right: {
                    forestRoot: boolean;
                } | {
                    method: string;
                    receiver: {
                        capture: string;
                    };
                    args: never[];
                };
            }[];
        }[];
    } | {
        actual50?: undefined;
        key50?: undefined;
        site50?: undefined;
        member50?: undefined;
        op?: undefined;
        left?: undefined;
        right?: undefined;
        all: (Readonly<{
            not: {
                op: string;
                left: {
                    string: string;
                };
                right: {
                    string: string;
                };
            };
        }> | {
            op: string;
            left: {
                tag: string;
            };
            right: {
                forestRoot: boolean;
            } | {
                method: string;
                receiver: {
                    capture: string;
                };
                args: never[];
            };
        } | {
            all: {
                op: string;
                left: {
                    tag: string;
                };
                right: {
                    forestRoot: boolean;
                } | {
                    method: string;
                    receiver: {
                        capture: string;
                    };
                    args: never[];
                };
            }[];
        } | {
            any: {
                op: string;
                left: {
                    tag: string;
                };
                right: {
                    forestRoot: boolean;
                } | {
                    method: string;
                    receiver: {
                        capture: string;
                    };
                    args: never[];
                };
            }[] | {
                all: {
                    op: string;
                    left: {
                        tag: string;
                    };
                    right: {
                        forestRoot: boolean;
                    } | {
                        method: string;
                        receiver: {
                            capture: string;
                        };
                        args: never[];
                    };
                }[];
            }[];
        } | {
            if: any;
            then: any;
        })[];
    } | null;
    /**
     * @param {any} node
     * @returns {any}
     */
    forestPredicate(node: any): any;
    /** @param {any} node */
    comparison(node: any): any;
    /**
     * The alternatives of a pattern operand. Preparation gives each chosen
     * expression the same consumer. Recognition runs only the chosen arm.
     * @param {any} node
     * @param {(pattern: any) => any} read
     * @param {{remaining: number}} budget
     * @returns {any}
     */
    patternChoice(node: any, read: (pattern: any) => any, budget: {
        remaining: number;
    }): any;
    /**
     * One chosen value of a conditional. A failure in the other arm waits
     * there, and the guard reads its facts once.
     * @param {any} node
     * @param {(part: any) => any} lower
     */
    chooseOperand(node: any, lower: (part: any) => any): any;
    /** @param {() => any} read */
    operandTerm(read: () => any): any;
    /** @param {any} node */
    strings(node: any): any;
    /** @param {any} node */
    keySet(node: any): any;
    /**
     * @param {any} node
     * @returns {any}
     */
    string(node: any): any;
    /**
     * @param {any} node
     * @returns {any}
     */
    expression(node: any): any;
}
/**
 * Whether a recognizer key is a private fact that the bridge adds, which no
 * public name can spell (methods.js, PRIVATE_TAG).
 * @param {any} key
 */
export declare function isHiddenKey(key: any): boolean;
/** The private fact of every written token. */
export declare const WRITTEN = "native50:written";
/**
 * An identity for a bound comparison that survives shifts in an instance's
 * carrier list. A comparison folded during binding keeps its result.
 * @type {WeakMap<object, {marker:string} | {result:boolean}>}
 */
export declare const CARRIED: WeakMap<object, {
    marker: string;
} | {
    result: boolean;
}>;
/**
 * The hidden recognizer key for a payload of a key, or for one value.
 * @param {any} key
 * @param {any} [value]
 */
export declare function payloadTag(key: any, value?: any): string;
/**
 * The hidden recognizer key for the presence of a key, bare or valued.
 * @param {any} key
 */
export declare function presentTag(key: any): string;
export type ItemResult = {
    list: string;
    node: any;
    guard?: any;
    once?: any;
};
export type KeyValues = Map<string, any[] | null>;
export type KnownValues = {
    /**
     * the values of each key that has a finite set of them
     */
    domains: Map<string, any[]>;
    /**
     * the keys whose values are not known
     */
    unknown: Set<string>;
    /**
     * the versions of each constant
     */
    constants: Map<string, {
        record: any;
        document: string;
    }[]>;
    /**
     * the values of each version that a read reached
     */
    versions: Map<string, any[] | null>;
};
/**
 * The name of a classifier for the recognizer, which needs a lowercase name.
 * @param {any} name
 */
export declare function classifierName(name: any): string;
/**
 * The constant that a recognizer classifier reads: the inverse of
 * classifierName. A constant name starts with a capital, so the two names
 * map one to one.
 * @param {string} name
 */
export declare function classifierConstant(name: string): string;
/**
 * The key of an alternative in the origin table: its document, the
 * position of its definition, its effective rule and its index there. The
 * instances of one template share its position.
 * @param {any} document
 * @param {{name: string, at: any}} rule
 * @param {any} index
 */
export declare function alternativeKey(document: any, { name, at }: {
    name: string;
    at: any;
}, index: any): string;
/**
 * @param {any} node
 * @returns {any}
 */
export declare function isClosed(node: any, bound?: Set<any>): any;
/**
 * The name of the termless rule that a compound binding stands for in the
 * value statuses.
 * @param {string} rule
 * @param {string} capture
 */
export declare function compoundRuleName(rule: string, capture: string): string;
/**
 * Whether the evaluation of a recognizer form cannot fail and has no
 * effect, so that a fold can erase it.
 * @param {any} node
 * @returns {boolean}
 */
export declare function foldSafe(node: any): boolean;
/**
 * A conjunction or a disjunction with its constant parts folded in their
 * order (docs/engine.md, "Load and specialization"). The parts after a decisive
 * part do not run, and a part that decides nothing goes. The parts before
 * a decisive part run first, so they stay up to the last one that can
 * fail, since an earlier part can stop the operation before it.
 * @param {"all" | "any"} key
 * @param {any[]} parts
 * @param {any} [base] the other fields of the written form
 * @returns {any}
 */
export declare function orderedFold(key: "all" | "any", parts: any[], base?: any): any;
/**
 * The truth of a universal predicate whose result does not read its item.
 * It needs that result only where the list has an item.
 * @param {any} bound the test of the list
 * @param {any} test the truth of the result
 * @returns {any}
 */
export declare function universalTruth(bound: any, test: any): any;
/**
 * Whether a visit can drop its proof or fail. The visit of a predicate that
 * a constant cuts off reads no item, and one that holds for each item needs
 * no test.
 * @param {any} visit the folded condition of the visit
 * @param {string} list
 * @returns {boolean}
 */
export declare function visitDecides(visit: any, list: string): boolean;
/**
 * An implication with its constant parts folded: the antecedent runs first,
 * so one that can fail stays before a consequent that holds.
 * A failure term reads as a term under a guard, whose absent value is the
 * empty set (dom.js, isCondition). A failing consequent therefore stands in
 * a conjunction, which raises the failure where it runs.
 * @param {any} test the folded antecedent
 * @param {() => any} consequent the folded consequent, which runs only where the antecedent can hold
 * @param {any} [base] the other fields of the written form
 * @returns {any}
 */
export declare function orderedImplication(test: any, consequent: () => any, base?: any): any;
/**
 * One pattern of the recognizer for a set of patterns. Keep every
 * operand so that an empty intersection still binds and reads its fields.
 * @param {any} node
 * @returns {any}
 */
export declare function patternSet(node: any): any;
/**
 * The value record of the version of a constant that a read selects, with
 * each alias followed to its value: the version before a version for a
 * read of its own name inside it, and the final version otherwise. Null
 * for a missing or cyclic name.
 * @param {string} name
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {{name: string, index: number} | null} [self] the version that holds the read
 * @returns {any}
 */
export declare function followConstant(name: string, constants: Map<string, {
    record: any;
    document: string;
}[]>, self?: {
    name: string;
    index: number;
} | null): any;
/**
 * The written form of a value: "string", "strings" for a list, "keys" for
 * a key set, "pattern", or "other" for a form that the recognizer cannot
 * hold, such as a function, a number or a conditional of two forms. A
 * constant has the form of the version that the read selects. The form
 * reads only the written expressions, never a value.
 * @param {any} node
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {{name: string, index: number} | null} [self]
 * @returns {"string" | "strings" | "keys" | "pattern" | "other"}
 */
export declare function formOf(node: any, constants: Map<string, {
    record: any;
    document: string;
}[]>, self?: {
    name: string;
    index: number;
} | null): "string" | "strings" | "keys" | "pattern" | "other";
declare const SPLAT_LIMIT50: unique symbol;
export {};
