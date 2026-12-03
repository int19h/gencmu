import { PatternValue } from "./structural-views.js";
import { GencmuError } from "../errors.js";
import { Bag, KeyView } from "./bag.js";
export declare class Fn {
    param: any;
    body: any;
    scope: any;
    owner: any;
    /**
     * @param {any} param
     * @param {any} body
     * @param {any} scope
     * @param {any} [owner] the place of the record around the written
     *   function, which a fault in its body with no place of its own names
     */
    constructor(param: any, body: any, scope: any, owner?: any);
}
/**
 * The forest of a query after the choice of a parse. The stage answers its
 * tests on the chosen derivation through the recognizer's evaluator.
 */
export declare class Forest {
    node: any;
    scope: any;
    errorFree: boolean;
    /**
     * @param {any} node the query record
     * @param {any} scope the scope that produced the receiver and target
     * @param {boolean} [errorFree]
     */
    constructor(node: any, scope: any, errorFree?: boolean);
    filtered(): Forest;
    query(): any;
}
/** A half-open window on the input of a stage. */
export declare class Span {
    stage: StageData;
    start: number;
    end: number;
    ambient: [number, number];
    source: Occurrence | undefined;
    closeBinding: any;
    restored: {
        method: string;
        args: any[];
    } | undefined;
    /**
     * @param {StageData} stage
     * @param {number} start
     * @param {number} end
     * @param {[number,number]} [ambient]
     * @param {Occurrence} [source]
     * @param {{method:string,args:any[]}} [restored]
     */
    constructor(stage: StageData, start: number, end: number, ambient?: [number, number], source?: Occurrence, restored?: {
        method: string;
        args: any[];
    });
}
export type StageData = {
    /**
     * the input tokens of the stage, as format 50 tokens
     */
    tokens: any[];
    /**
     * the original text as code points
     */
    sourceText: string[];
    /**
     * the input leaf of a token
     */
    leaf: (token: any, index: number, ambient?: [number, number]) => any;
    /**
     * the features that are on
     */
    features: Set<string>;
    /**
     * the versions of each constant
     */
    constants: Map<string, any[]>;
    /**
     * runs a query after the choice of a parse
     */
    lateQuery?: (kind: string, node: any, scope: any) => any;
    /**
     * reads structural summaries of a chosen proof
     */
    readStructure?: (occurrence: any, masks: any[], test?: any, exact?: boolean) => any;
    bindPattern?: (pattern: any, document: string, at: [number, number]) => {
        pattern: any;
        check: (resolved: any) => void;
        range?: (nodes: any, values: any, at: any) => void;
    };
    unicode?: any;
    /**
     * the name of the stage, which a report of the oracle names
     */
    stageName?: string;
};
/**
 * What an expression can read of its stage.
 * @typedef {object} StageData
 * @property {any[]} tokens the input tokens of the stage, as format 50 tokens
 * @property {string[]} sourceText the original text as code points
 * @property {(token: any, index: number, ambient?: [number,number]) => any} leaf the input leaf of a token
 * @property {Set<string>} features the features that are on
 * @property {Map<string, any[]>} constants the versions of each constant
 * @property {(kind: string, node: any, scope: any) => any} [lateQuery] runs a query after the choice of a parse
 * @property {(occurrence:any,masks:any[],test?:any,exact?:boolean)=>any} [readStructure] reads structural summaries of a chosen proof
 * @property {(pattern:any,document:string,at:[number,number])=>{pattern:any,check:(resolved:any)=>void,range?:(nodes:any,values:any,at:any)=>void}} [bindPattern]
 * @property {any} [unicode]
 * @property {string} [stageName] the name of the stage, which a report of the oracle names
 */
/**
 * @param {any} description
 * @param {any} at
 * @param {any} document
 */
export declare function evaluationError(description: any, at: any, document: any): GencmuError;
/**
 * A refusal of the late path: a form that it cannot run after the choice
 * of a parse. The error carries its reason, which a test of the engine
 * reads (oracle.js), and which no result shows.
 * @param {string} description
 * @param {any} at
 * @param {any} document
 * @param {"late-form" | "late-restoration"} [reason]
 */
export declare function lateRefusal(description: string, at: any, document: any, reason?: "late-form" | "late-restoration"): GencmuError;
/**
 * Whether an expression is a set of patterns with at least one operator, such
 * as `#A ∖ ∅` or `#⁅ a b ⁆ ∪ $P` (docs/notation.md, "Pattern forms and
 * binding"). An operand can be a constant, but one operand at least is a
 * written pattern, so that a set of key-set constants stays a key set.
 * @param {any} node
 */
export declare function isPatternSet(node: any, nested?: boolean): any;
export declare class Evaluator {
    stage: StageData;
    /** @type {any} the place of the written record whose part runs (owned) */
    ownerAt: any;
    /** @type {Map<any, any>} */
    constantValues: Map<any, any>;
    /** @type {Set<any>} the constant versions whose values are being evaluated */
    evaluating: Set<any>;
    /** @type {{fn: Fn, argument: any}[]} the applications of functions that are running */
    applying: {
        fn: Fn;
        argument: any;
    }[];
    /** @type {() => Bag} the bag of the input keys of the stage */
    inputs: () => Bag;
    /** Whether the evaluator runs a message, which reads no query. */
    message: boolean;
    /** Whether the evaluator decides the features of its stage, which reads no gate and observes only the input (docs/engine.md, "Load and specialization"). */
    deciding: boolean;
    /** @type {Occurrence | undefined} */
    workingNode: Occurrence | undefined;
    /** @param {StageData} stage */
    constructor(stage: StageData);
    /**
     * @param {any} description
     * @param {any} node
     * @param {any} scope
     * @returns {never}
     */
    fail(description: any, node: any, scope: any): never;
    /**
     * Runs a part of a written record. A failure at a node with no place of
     * its own names the place of the nearest record around it, as a written
     * diagnostic does (validate.js, withOwner50).
     * @template T
     * @param {any} at
     * @param {() => T} run
     * @returns {T}
     */
    owned<T>(at: any, run: () => T): T;
    /**
     * The value of a constant version.
     * @param {string} name
     * @param {number} index
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    constant(name: string, index: number, node: any, scope: any): any;
    /**
     * @param {any} name
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    constantReference(name: any, node: any, scope: any): any;
    /**
     * Applies a function value to one argument.
     * @param {any} fn
     * @param {any} argument
     * @param {any} node
     * @param {any} [scope] the request at the call site
     * @returns {any}
     */
    applyFunction(fn: any, argument: any, node: any, scope?: any): any;
    /**
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    predicate(node: any, scope: any): any;
    /**
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    truth(node: any, scope: any): any;
    /**
     * @param {any} value
     * @param {any} node
     * @param {any} scope
     */
    toTruth(value: any, node: any, scope: any): any;
    /**
     * Evaluates an expression record.
     * @param {any} node
     * @param {any} scope
     * @param {boolean} [truthPosition] whether a missing capture gives false
     * @param {{accept: (value:any) => boolean, message:string, site:any}} [reader]
     * @returns {any}
     */
    evaluate(node: any, scope: any, truthPosition?: boolean, reader?: {
        accept: (value: any) => boolean;
        message: string;
        site: any;
    }): any;
    /**
     * A conversion belongs to the reached actual if a template supplied it.
     * @param {string} message
     * @param {any} node
     * @param {any} scope
     * @param {any} [site]
     */
    operandFault(message: string, node: any, scope: any, site?: any): never;
    /**
     * Evaluates an expression record inside the place of its owner.
     * @param {any} node
     * @param {any} scope
     * @param {boolean} [truthPosition]
     * @param {{accept: (value:any) => boolean, message:string, site:any}} [reader]
     * @returns {any}
     */
    evaluateHere(node: any, scope: any, truthPosition?: boolean, reader?: {
        accept: (value: any) => boolean;
        message: string;
        site: any;
    }): any;
    /**
     * Whether the gates of an entry or an item hold. A feature decision
     * reads no gate of its own stage, so it fails at the gate that it reaches.
     * @param {any[]} gates
     * @param {any} node
     * @param {any} scope
     */
    gatesHold(gates: any[], node: any, scope: any): boolean;
    /**
     * @param {any} node
     * @param {any} scope
     */
    item(node: any, scope: any): any;
    /**
     * @param {any} node
     * @param {any} scope
     * @param {any} truthPosition
     */
    capture(node: any, scope: any, truthPosition: any): any;
    /**
     * The receiver of a property read or a method. A capture has no place of
     * its own, so a read that fails on it stands at the read.
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    receiverOf(node: any, scope: any): any;
    /**
     * @param {any} entries
     * @param {any} scope
     */
    bag(entries: any, scope: any, bag?: Bag): Bag;
    /**
     * The payload of a written entry, which the store checks when a reader
     * forces it (docs/engine.md, "Load and specialization"): a string, a number up to
     * 255, a bag, or a list of these with one common type. A nested bag
     * checked its own entries at their own stores.
     * @param {any} node
     * @param {any} scope
     * @param {string} [key] the key that the entry writes, which a message names
     * @param {any} [writer] the written entry, where a fault stands
     */
    payload(node: any, scope: any, key?: string, writer?: any): any;
    /**
     * @param {any} node
     * @param {any} site
     * @param {any} scope
     * @param {string} message
     */
    readBag(node: any, site: any, scope: any, message: string): any;
    /**
     * @param {any} value
     * @param {any} node
     * @param {any} scope
     * @param {string} [message]
     */
    bagOf(value: any, node: any, scope: any, message?: string): Bag;
    /**
     * A list whose elements have one common type (docs/engine.md, "Operators and truth").
     * @param {any[]} list
     * @param {any} node
     * @param {any} scope
     */
    common(list: any[], node: any, scope: any): any[];
    /**
     * @param {any} items
     * @param {any} scope
     * @param {any} node the list, where a fault of its type stands
     * @returns {any}
     */
    list(items: any, scope: any, node: any): any;
    /**
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    string(node: any, scope: any): any;
    /**
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    comparison(node: any, scope: any): any;
    /** @param {any} node @param {any} scope */
    patternValue(node: any, scope: any): PatternValue;
    /** @param {any} node @param {any} scope */
    compareViews(node: any, scope: any): any;
    /**
     * The keys of a key set: a bag whose present entries have no value.
     * @param {any} value
     * @param {any} node
     * @param {any} scope
     * @param {string} message the diagnostic of another value
     * @param {any} [site]
     */
    keys(value: any, node: any, scope: any, message: string, site?: any): any;
    /**
     * A key view of a bag: its keys of a class, bare, each with the evidence
     * of its entry (docs/engine.md, "Engine-tag provenance").
     * @param {Bag} bag
     * @param {(key: string) => boolean} keep
     */
    view(bag: Bag, keep: (key: string) => boolean): KeyView;
    /**
     * The union or the intersection of key sets. A key keeps evidence where
     * an operand that holds it has evidence for it.
     * @param {any} kind
     * @param {any} operands
     * @param {any} scope
     * @param {any} node
     */
    setOperation(kind: any, operands: any, scope: any, node: any): Bag | PatternValue;
    /**
     * The difference of two key sets, or of a list and the items to remove:
     * a list of them, or one item. Where both fit, the right operand is a
     * list of items (docs/engine.md, "Operators and truth").
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    difference(node: any, scope: any): any;
    /**
     * @param {any} receiver
     * @param {any} key
     * @param {any} node
     * @param {any} scope
     */
    property(receiver: any, key: any, node: any, scope: any): any;
    /**
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    map(node: any, scope: any): any;
    /**
     * @param {any} receiver
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     */
    method(receiver: any, node: any, scope: any): any;
    /**
     * @param {any} bag
     * @param {any} node
     * @param {any} scope
     * @returns {any}
     * @param {Occurrence} [occurrence]
     */
    bagMethod(bag: any, node: any, scope: any, occurrence?: Occurrence): any;
    /**
     * @param {any} span
     * @param {any} node
     * @param {any} scope
     */
    spanMethod(span: any, node: any, scope: any): any;
}
/**
 * How a message names the table of a receiver of .classify.
 * @param {any} receiver
 * @returns {string}
 */
export declare function classifierLabel(receiver: any): string;
/**
 * The classes of a table that hold a string (docs/engine.md,
 * "Classification"): the keys whose string or list holds it, and the keys
 * whose key set names a class found.
 * @param {Bag} lexicon
 * @param {string} spelling
 * @param {string} label how a message names the table
 * @param {string} [document] the document of the receiver
 * @param {any} [at] the place of the receiver
 */
export declare function classify(lexicon: Bag, spelling: string, label: string, document?: string, at?: any): Bag;
/**
 * The index of an effective classifier table. The evaluator and the
 * recognizer both read it, so they give each string the same classes. The
 * index checks every entry of the table before it gives an answer.
 * @param {Bag} lexicon
 * @param {string} label how a message names the table
 * @param {string} [document] the document of the receiver
 * @param {any} [at] the place of the receiver
 */
export declare function classIndex(lexicon: Bag, label: string, document?: string, at?: any): ClassIndex;
/**
 * The inverse index of a table (docs/engine.md, "Classification"): each
 * string leads to the classes that hold it directly, and each class leads
 * to the classes whose key sets name it. A lookup follows these reverse
 * edges once from its seeds, and the index keeps its answer. A name that
 * the table does not hold is no seed, so a reference to it adds nothing.
 */
export declare class ClassIndex {
    /** @type {Map<string, string[]>} */
    direct: Map<string, string[]>;
    /** @type {Map<string, string[]>} */
    referrers: Map<string, string[]>;
    /** @type {Map<string, string[]>} */
    answers: Map<string, string[]>;
    /**
     * @param {Bag} lexicon
     * @param {string} label how a message names the table
     * @param {string} [document] the document of the receiver
     * @param {any} [at] the place of the receiver
     */
    constructor(lexicon: Bag, label: string, document?: string, at?: any);
    /**
     * The classes that hold a string, in code point order.
     * @param {string} spelling
     * @returns {string[]}
     */
    classes(spelling: string): string[];
}
/**
 * The fault of a value that an entry stores (docs/engine.md, "Load and
 * specialization"): "number" for a number past 255, "type" for a value that
 * no store holds, or null. A list needs one common type of its items.
 * @param {any} value
 * @returns {"number" | "type" | null}
 */
export declare function storeFault(value: any): "number" | "type" | null;
/**
 * Forces the payload of one of the two strings of a node. A payload that no
 * store can hold, such as a truth or a large number, is not a string
 * either, so it fails as a node string at the writer that wins the key
 * (docs/engine.md, "5. Values, images and text").
 * @param {Bag} bag the bag of the node
 * @param {string} key "value" or "image"
 * @param {any} entry the winning entry of the key
 * @returns {any}
 */
export declare function forceNodeString(bag: Bag, key: string, entry: any): any;
/**
 * The error of a node string that is not a string, at the writer that
 * wins it (docs/engine.md, "5. Values, images and text"). A splat in the node's own term
 * names itself.
 * @param {Bag} bag the bag of the node
 * @param {string} key "value" or "image"
 * @returns {GencmuError}
 */
export declare function nodeStringError(bag: Bag, key: string): GencmuError;
export type ConcreteType = string | {
    list: ConcreteType | null;
};
/**
 * The concrete type of a value (docs/engine.md, "Operators and truth"): the name of its
 * kind, or a list with the common type of its items. The items of an empty
 * list have no type yet, which fits any type. A bag whose entries have no
 * value is a key set, which also fits a bag. A list whose items have no
 * common type has no type: undefined.
 * @typedef {string | {list: ConcreteType | null}} ConcreteType
 * @param {any} value
 * @returns {ConcreteType | undefined}
 */
export declare function typeOf(value: any): ConcreteType | undefined;
/**
 * The common type of two types, or undefined where they have none. Null
 * stands for the open type of an item of an empty list.
 * @param {ConcreteType | null | undefined} a
 * @param {ConcreteType | null | undefined} b
 * @returns {ConcreteType | null | undefined}
 */
export declare function unify(a: ConcreteType | null | undefined, b: ConcreteType | null | undefined): ConcreteType | null | undefined;
/**
 * The fault of a comparison or a sum on its concrete operands, or
 * undefined where they fit its signature (docs/engine.md, "Operators and truth").
 * @param {string} op
 * @param {any} left
 * @param {any} right
 * @returns {string | undefined}
 */
export declare function concreteFault(op: string, left: any, right: any): string | undefined;
/**
 * Equality of strings, numbers, truths, key sets and lists of those.
 * @param {any} left
 * @param {any} right
 * @returns {any}
 */
export declare function equal(left: any, right: any): any;
/**
 * The name of the kind of a concrete value, which a message names.
 * @param {any} value
 * @returns {string}
 */
export declare function runtimeKind(value: any): string;
/** @param {any} value */
export declare function describe(value: any): "a bag" | "a function" | "a list" | "a node" | "a number" | "a span" | "a string" | "a truth value" | "a value";
/**
 * Checks the installation of a node's bag (docs/engine.md, "Engine-tag
 * provenance"). An engine membership is bare, and its winning entry has
 * evidence: it comes from an input token or a node, through copies, splats,
 * key views and selections. A literal, a permission set and a classifier
 * result give none. The two strings of a node are not bare. The check reads
 * only the entries of these keys, so other payloads stay dormant.
 * @param {Bag} bag
 */
export declare function checkInstallation(bag: Bag): void;
/**
 * One occurrence of a chosen tree, a projection or an insertion (engine §1).
 */
export declare class Occurrence {
    kind: any;
    /** @type {any} */ rule: any;
    /** @type {any} */ origin: any;
    /** @type {any} */ derivation: any;
    /** @type {any} the selected proof edge that supplies restoration evidence */ closeBinding: any;
    /** @type {Map<string,Occurrence|Occurrence[]>|undefined} */ closeCaptures: Map<string, Occurrence | Occurrence[]> | undefined;
    /** @type {[number,number]|undefined} */ ambient: [number, number] | undefined;
    /** @type {any} */ span: any;
    /** @type {any} */ source: any;
    /** @type {any} */ terminal: any;
    /** @type {string | undefined} */ family: string | undefined;
    /** @type {[number,number] | undefined} */ advance: [number, number] | undefined;
    /** @type {any} */ token: any;
    /** @type {any} */ input: any;
    /** @type {any} */ erased: any;
    /** @type {any} */ silent: any;
    /** @type {any} */ producer: any;
    /** @type {any} */ part: any;
    /** @type {any} */ item: any;
    /** @type {any} the chosen reading that holds a rule node */ reading: any;
    /** @type {Map<string, any> | undefined} */ captures: Map<string, any> | undefined;
    /** @type {{bindings: any[], options: any[]} | undefined} the candidate of the recognizer (stage.js) */ recognized: {
        bindings: any[];
        options: any[];
    } | undefined;
    /** @type {Occurrence | null | undefined} */ primary: Occurrence | null | undefined;
    /** @type {() => Bag} */ makeBag: () => Bag;
    computing: boolean;
    installed: boolean;
    installing: boolean;
    /** @type {Occurrence[]} */ children: Occurrence[];
    /** @type {Bag | null} */
    bagCache: Bag | null;
    /**
     * @param {any} kind
     * @param {any} fields
     */
    constructor(kind: any, fields: any);
    /**
     * The bag of the node. A node that the grammar builds installs its bag
     * here, which checks its engine memberships and its two strings before
     * any reader sees its keys (docs/engine.md, "Engine-tag provenance").
     * @param {string|null} [key] one observed key, or null to prepare the bag
     * @returns {Bag}
     */
    bag(key?: string | null): Bag;
    /** The children that a term reads through `.children`. */
    workingChildren(): Occurrence[];
}
