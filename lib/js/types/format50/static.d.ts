import { GencmuError } from "../errors.js";
import { Bag } from "./bag.js";
import { Evaluator } from "./evaluate.js";
export { versionIndex, versionKey } from "./versions.js";
export type VersionSite = import("./versions.js").VersionSite;
export type Place = {
    document: string | undefined;
    at: any;
};
export type KeyState = {
    kind: "valued" | "bare" | "unknown";
    payload?: () => Value;
    document: string | undefined;
    at: any;
    via?: Place;
    entry?: any;
    unevidenced?: boolean;
    staged?: boolean;
};
export type StaticKey = {
    states: KeyState[];
    absent: boolean;
};
export type StaticBag = {
    keys: Map<string, StaticKey>;
    open: boolean;
    permission: Permission;
    bare: boolean;
    foreign?: boolean;
    names: ((name: string) => boolean) | null;
    untold?: boolean;
    stagedRemainder?: boolean;
    staged?: boolean;
};
export type Permission = 0 | 1 | 2;
export type Possibility = {
    kind: "string";
    value?: string;
} | {
    kind: "number";
    value?: number;
    range?: Range | null;
} | {
    kind: "truth";
    value?: boolean;
} | {
    kind: "list";
    items: Value[] | null;
    element: Value;
} | {
    kind: "bag";
    bag: StaticBag;
} | {
    kind: "function";
    param: string;
    body: any;
    env: Env;
    site: VersionSite | null;
} | {
    kind: "pattern";
    meaning: any;
} | {
    kind: "node";
    bag: () => StaticBag;
} | {
    kind: "span";
} | {
    kind: "forest";
} | {
    kind: "unknown";
    reason: string;
    error?: GencmuError;
};
export type Value = Possibility[];
export type Env = {
    self: VersionSite | null;
    document?: string;
    names?: Map<string, Value>;
    items?: Value[];
    captures?: (name: string) => Value | undefined;
    node?: Value;
    via?: Place;
    refined?: Map<string, "present" | "valued">;
};
export type Obligation = {
    message: string;
    document: string | undefined;
    at: any;
    waits: boolean;
    refusal?: boolean;
    error?: GencmuError;
};
/**
 * @typedef {import("./versions.js").VersionSite} VersionSite
 * @typedef {{document: string | undefined, at: any}} Place a written place
 * @typedef {{kind: "valued" | "bare" | "unknown", payload?: () => Value, document: string | undefined, at: any, via?: Place, entry?: any,
 *   unevidenced?: boolean, staged?: boolean}} KeyState
 *   a state that a key of a bag can have: its payload, the place that writes it, the use of a constant that leads to it,
 *   the entry of the bag being built that gives it, for an engine membership whether it lacks evidence, and whether
 *   the state depends on the invocation, as under a gate or a guard that reads $INPUTS
 * @typedef {{states: KeyState[], absent: boolean}} StaticKey the states that a key can have, and whether a route leaves it out
 * @typedef {{keys: Map<string, StaticKey>, open: boolean, permission: Permission, bare: boolean, foreign?: boolean,
 *   names: ((name: string) => boolean) | null, untold?: boolean, stagedRemainder?: boolean, staged?: boolean}} StaticBag
 *   a bag: its keys, whether keys that it does not list can stand in it, whether those keys can hold an engine
 *   membership that no node gives, whether the payloads of those keys come from a token of the stage before, whose
 *   nested entries hold no evidence, whether a key that it does not list
 *   is bare where it stands, as in a key set, and the name class of the keys that it does not list, where
 *   not every name can stand there, whether those keys depend on the invocation, and for the shape of a
 *   token whether it stands only where the invocation decides, as under a gate
 * @typedef {0 | 1 | 2} Permission whether a value can hold an engine membership that no node gives: NONE, UNTOLD or HELD
 * @typedef {{kind: "string", value?: string} | {kind: "number", value?: number, range?: Range | null} | {kind: "truth", value?: boolean}
 *   | {kind: "list", items: Value[] | null, element: Value} | {kind: "bag", bag: StaticBag}
 *   | {kind: "function", param: string, body: any, env: Env, site: VersionSite | null}
 *   | {kind: "pattern", meaning: any} | {kind: "node", bag: () => StaticBag} | {kind: "span"} | {kind: "forest"}
 *   | {kind: "unknown", reason: string, error?: GencmuError}} Possibility
 * @typedef {Possibility[]} Value the possible values of an expression
 * @typedef {{self: VersionSite | null, document?: string, names?: Map<string, Value>, items?: Value[],
 *   captures?: (name: string) => Value | undefined, node?: Value, via?: Place, refined?: Map<string, "present" | "valued">}} Env
 *   the environment of an evaluation: the version that holds it, its document, the bound names and implicit items,
 *   the captures and the node of a rule, the use of a constant that leads to it, and the keys of captures that a
 *   test in scope proves present or valued
 * @typedef {{message: string, document: string | undefined, at: any, waits: boolean, refusal?: boolean, error?: GencmuError}} Obligation
 *   a fault that a check of an operation finds: its message and place, and whether it depends on the invocation,
 *   so that the stage decides it before recognition
 */
/** @param {string} reason @returns {Value} */
export declare const unknown: (reason: string) => Value;
/** The answer of a static question that waits for the invocation of the stage. */
export declare const WAITS: "waits";
/**
 * Whether an expression reads the constant of a name or calls it, in the
 * functions that it holds too.
 * @param {any} node
 * @param {string} name
 * @returns {boolean}
 */
export declare function readsOrCalls(node: any, name: string): boolean;
export declare const NONE = 0, UNTOLD = 1, HELD = 2;
/** @param {Possibility} possibility */
export declare const deferred: (possibility: Possibility) => boolean;
/** @returns {StaticBag} */
export declare function emptyBag(): StaticBag;
/**
 * @param {Permission} [permission]
 * @param {boolean} [bare] whether the bag is a key set
 * @param {((name: string) => boolean) | null} [names] the name class of the keys that the bag does not list
 * @returns {StaticBag}
 */
export declare function openBag(permission?: Permission, bare?: boolean, names?: ((name: string) => boolean) | null): StaticBag;
/**
 * The kinds of the possibilities of a value, as the checks name them.
 * @param {Value} value
 * @returns {Set<string>}
 */
export declare function kinds(value: Value): Set<string>;
/**
 * The truth of a value as the runtime converts it (evaluate.js, toTruth):
 * true, false, or undefined where it cannot tell.
 * @param {Value} value
 * @returns {boolean | undefined}
 */
export declare function truthValue(value: Value): boolean | undefined;
/**
 * The keys that a bag holds on every route, where the loader knows them
 * all: no open part and no key that a route can leave out. Null otherwise.
 * @param {StaticBag} bag
 * @returns {string[] | null}
 */
export declare function definiteKeys(bag: StaticBag): string[] | null;
export declare const SPAN_VALUED: Set<string>;
export declare const TRUTH_METHODS: Set<string>;
export declare const BAG_METHODS: Set<string>;
export declare const STRING_METHODS: Set<string>;
export type Range = [number, number];
/**
 * The inclusive interval of a natural number (docs/notation.md, "Numbers").
 * @typedef {[number, number]} Range
 */
/**
 * The interval that a value gives a number: the least interval that holds
 * each of its numbers. A known number gives its own value, and a number
 * of no known interval gives all naturals. Null where the value holds no
 * number yet, as a payload before the fixed point of the rule bags
 * reaches it.
 * @param {Value} value
 * @returns {Range | null}
 */
export declare function rangeOf(value: Value): Range | null;
export type SupplyEnv = {
    document?: string;
    names: Map<string, {
        node: any;
        env: SupplyEnv;
    }>;
    item?: {
        node: any;
        env: SupplyEnv;
    };
};
/**
 * The bindings of a supplier query: the document, each parameter of a
 * function body with its actual, and the item.
 * @typedef {{document?: string, names: Map<string, {node: any, env: SupplyEnv}>, item?: {node: any, env: SupplyEnv}}} SupplyEnv
 */
/**
 * The signal that an exact evaluation reached a fact of the invocation: the
 * permission set $INPUTS or a feature gate of the stage. Such a value waits
 * for specialization (docs/engine.md, "Static evaluation").
 */
export declare class Staged {
    reason: string;
    /** @param {string} reason */
    constructor(reason: string);
}
/**
 * The runtime evaluator over the stitched constants of a stage, before any
 * input (docs/engine.md, "Static evaluation"). It uses the concrete operators. A read of $INPUTS or of a gate
 * stops the evaluation as staged, and a version on a cycle stops it too.
 */
declare class ClosedEvaluator extends Evaluator {
    cyclic: Set<string>;
    /**
     * @param {Map<string, {record: any, document: string}[]>} constants
     * @param {Set<string>} cyclic the versions that no evaluation follows
     * @param {{features?: Set<string>, inputs?: () => Bag}} [specialization]
     */
    constructor(constants: Map<string, {
        record: any;
        document: string;
    }[]>, cyclic: Set<string>, specialization?: {
        features?: Set<string>;
        inputs?: () => Bag;
    });
    /**
     * @override
     * @param {string} name
     * @param {number} index
     * @param {any} node
     * @param {any} scope
     */
    constant(name: string, index: number, node: any, scope: any): any;
    /**
     * @override
     * @param {any} name
     * @param {any} node
     * @param {any} scope
     */
    constantReference(name: any, node: any, scope: any): any;
}
/**
 * Whether an expression is closed data: it reads no capture, no item, no
 * parameter and no occurrence outside the functions that it holds, and it
 * is no pattern and no query. Its value then follows from the constants of
 * the stage alone, and the runtime operators give it.
 * @param {any} root
 * @returns {boolean}
 */
export declare function isClosedData(root: any): boolean;
export declare class StaticEvaluator {
    constants: Map<string, {
        record: any;
        document: string;
    }[]>;
    /** @type {(name: string) => boolean} whether a name can stand in the permission set $INPUTS of the stage, in some invocation */
    inputNames: (name: string) => boolean;
    /** @type {{features: Set<string>, inputs: () => Bag, interface?: StaticBag | null} | undefined} the permissions, gates and input interface of one invocation, where the evaluator has them */
    specialization: {
        features: Set<string>;
        inputs: () => Bag;
        interface?: StaticBag | null;
    } | undefined;
    /** @type {Map<string, Value>} the value of each version */
    values: Map<string, Value>;
    /** @type {Set<string>} the versions whose value reads the invocation */
    stagedVersions: Set<string>;
    /** @type {Set<string>} the versions being evaluated */
    active: Set<string>;
    steps: number;
    /** @type {ClosedEvaluator | null} the runtime operators over the stitched constants */
    closed: ClosedEvaluator | null;
    /** @type {any} the expression whose exact value waits, which the symbolic path evaluates */
    noExact: any;
    /** @type {{staged: boolean}[]} the evaluations under way, each with whether it reads the invocation */
    frames: {
        staged: boolean;
    }[];
    /** @type {Obligation[] | null} the faults of the checks under way, in check mode */
    faults: Obligation[] | null;
    /** @type {number} the enclosing gates and guards that depend on the invocation */
    stagedContext: number;
    /** @type {WeakSet<Value>} the values that depend on the invocation, bound to a name or an item */
    stagedValues: WeakSet<Value>;
    /** @type {WeakMap<Value, {node: any, env: Env}>} the written actual of each bound value */
    sources: WeakMap<Value, {
        node: any;
        env: Env;
    }>;
    /** @type {Map<any, Map<string, {value?: Value, staged?: boolean}>>} the exact outcome of each closed form, in check mode */
    exactCache: Map<any, Map<string, {
        value?: Value;
        staged?: boolean;
    }>>;
    /** @type {((receiver: any, value: Value, env: Env, node: any) => void) | null} the check of a classifier receiver, which the stage check gives */
    classifierCheck: ((receiver: any, value: Value, env: Env, node: any) => void) | null;
    /** @type {Set<string>} the versions on or before a cycle, which no evaluation follows */
    cyclic: Set<string>;
    /** @type {GencmuError | null} the first cycle in written order */
    cycleError: GencmuError | null;
    /**
     * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant, in stage or document order
     */
    constructor(constants: Map<string, {
        record: any;
        document: string;
    }[]>);
    /**
     * The cycles of the versioned dependency graph (docs/notation.md,
     * "Constants"). Each version refers to the version that each of its uses
     * selects, function bodies included. A self-reference in the first
     * version has no version before it.
     * @returns {{cyclic: Set<string>, error: GencmuError | null}}
     */
    cycles(): {
        cyclic: Set<string>;
        error: GencmuError | null;
    };
    /**
     * The version that a use of a name selects, with its value and its
     * document. Undefined where the name has no such version. The current
     * trace records the name.
     * @param {string} name
     * @param {VersionSite | null | undefined} self
     * @returns {{value: any, site: VersionSite, document: string, cyclic: boolean} | undefined}
     */
    follow(name: string, self: VersionSite | null | undefined): {
        value: any;
        site: VersionSite;
        document: string;
        cyclic: boolean;
    } | undefined;
    /**
     * The value of a version of a constant. A function constant gives its
     * function, closed over the version.
     * @param {VersionSite} site
     * @param {any} value the written value of the version
     * @param {string} document
     * @returns {Value}
     */
    versionValue(site: VersionSite, value: any, document: string): Value;
    /**
     * The value of a use of a constant.
     * @param {string} name
     * @param {Env} env
     * @param {any} node the use, for the place of what it gives
     * @returns {Value}
     */
    constant(name: string, env: Env, node: any): Value;
    /**
     * Applies a function value to an argument, as the runtime does
     * (evaluate.js, applyFunction): the binder names the argument, and it is
     * the implicit item of the body.
     * @param {Value} fn
     * @param {Value} argument
     * @returns {Value}
     */
    applyFunction(fn: Value, argument: Value): Value;
    /**
     * Counts one step of the static evaluation of the stage, which the
     * evaluation and the supplier query share. A proof past the limit is a
     * precise refusal that names the count and the limit (docs/engine.md,
     * "Static evaluation").
     * @param {any} node
     * @param {string | undefined} document
     */
    step(node: any, document: string | undefined): void;
    /**
     * Evaluates an expression record in an environment.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    evaluate(node: any, env: Env): Value;
    /**
     * The exact outcome of a closed form, kept by the version that holds it
     * in check mode, where each closed part of an expression asks for it.
     * @param {any} node
     * @param {Env} env
     * @returns {{value?: Value, staged?: boolean}}
     */
    cachedExact(node: any, env: Env): {
        value?: Value;
        staged?: boolean;
    };
    /**
     * Evaluates an expression record, in the frame of its evaluation.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    dispatch(node: any, env: Env): Value;
    /**
     * The exact value of closed data, by the runtime operators. Null where
     * the value waits for the invocation, where its evaluation fails, and
     * where the runtime refuses the form. The symbolic path then gives its
     * types.
     * @param {any} node
     * @param {Env} env
     * @returns {Value | null}
     */
    exact(node: any, env: Env): Value | null;
    /**
     * The outcome of an exact evaluation of closed data: its value, or
     * whether it waits for the invocation, since it reads $INPUTS or a gate.
     * Neither holds where the evaluation fails or the runtime refuses the
     * form.
     * @param {any} node
     * @param {Env} env
     * @returns {{value?: Value, staged?: boolean}}
     */
    exactOutcome(node: any, env: Env): {
        value?: Value;
        staged?: boolean;
    };
    /**
     * The static evaluator of one invocation of the stage: the same stitched
     * constants, with the exact permissions and gates of the invocation, so
     * that no answer waits.
     * @param {{features: Set<string>, inputs: () => Bag, interface?: StaticBag | null}} specialization
     * @returns {StaticEvaluator}
     */
    specialized(specialization: {
        features: Set<string>;
        inputs: () => Bag;
        interface?: StaticBag | null;
    }): StaticEvaluator;
    /**
     * The value of $INPUTS: the exact permission set of an invocation, or at
     * load the permission set of the stage, which reads the invocation.
     * @returns {Value}
     */
    inputs(): Value;
    /** Notes that the evaluation under way reads the invocation. */
    noteStaged(): void;
    /**
     * Runs an evaluation in a frame of its own: its value, and whether it
     * read the invocation on its path, through the version that each use
     * selects, the field that it demands, the actual of each call and the
     * gates and guards around it. The enclosing evaluation reads what it
     * reads.
     * @template T
     * @param {() => T} run
     * @returns {{value: T, staged: boolean}}
     */
    tracked<T>(run: () => T): {
        value: T;
        staged: boolean;
    };
    /**
     * Runs an evaluation in a frame of its own, as tracked does, but its
     * reads of the invocation stay with it: the caller marks what depends on
     * them, such as the states that an entry writes.
     * @template T
     * @param {() => T} run
     * @returns {{value: T, staged: boolean}}
     */
    isolated<T>(run: () => T): {
        value: T;
        staged: boolean;
    };
    /**
     * Whether the gates of an entry hold: their exact answer in an
     * invocation, or WAITS at load.
     * @param {{feature: string, negated: boolean}[] | undefined} gates
     * @returns {boolean | typeof WAITS}
     */
    gatesHold(gates: {
        feature: string;
        negated: boolean;
    }[] | undefined): boolean | typeof WAITS;
    /**
     * Runs an evaluation inside an entry whose gate or guard reads the
     * invocation, where it does.
     * @template T
     * @param {boolean} staged
     * @param {() => T} run
     * @returns {T}
     */
    inContext<T>(staged: boolean, run: () => T): T;
    /**
     * Records the fault of a check of an operation, in check mode, with its
     * place and whether it depends on the invocation: the operands that the
     * check read so far, or a gate or guard around it.
     * @param {string} message
     * @param {any} node the operation, for its place
     * @param {Env} env
     * @param {boolean} [refused] whether the fault is a precise refusal
     */
    obligation(message: string, node: any, env: Env, refused?: boolean): void;
    /**
     * Records a check that the load cannot decide, since it needs the exact
     * value of an operand that reads the invocation, in check mode. The
     * stage decides it before recognition. Its message is empty.
     * @param {any} node
     * @param {Env} env
     */
    pending(node: any, env: Env): void;
    /**
     * The faults of the checks of every operation that an evaluation reaches
     * (docs/engine.md, "Static evaluation"). A call checks its body with its
     * actual, and a gated or guarded entry its value. A version that the
     * evaluation reads has the checks of its own definition.
     * @param {() => void} run
     * @returns {Obligation[]}
     */
    obligations(run: () => void): Obligation[];
    /**
     * Checks a truth position: each possible kind of the operand must convert
     * to truth.
     * @param {Value} value
     * @param {any} node
     * @param {Env} env
     * @param {"truth" | "guard"} [what]
     */
    truthPosition(value: Value, node: any, env: Env, what?: "truth" | "guard"): void;
    /**
     * Whether an expression can supply the key of a name: a possible supplier
     * of a classifier (docs/notation.md, "Classifiers"). The answer is an
     * upper bound before gates, guards, deletions and specialization, and the
     * least fixed point over constants, calls and payloads. A constant counts
     * each of its versions. A reference payload supplies no key of the bag
     * that holds it. The answer never gives a value.
     * @param {any} node
     * @param {SupplyEnv} env
     * @param {string} name
     * @param {Set<string>} [active] the queries under way, each an expression with its bindings, which a cycle reads as no supplier
     * @returns {boolean}
     */
    supplies(node: any, env: SupplyEnv, name: string, active?: Set<string>): boolean;
    /**
     * @param {any} node
     * @param {SupplyEnv} env
     * @param {string} name
     * @param {Set<any>} active
     * @returns {boolean}
     */
    suppliesForm(node: any, env: SupplyEnv, name: string, active: Set<any>): boolean;
    /**
     * The bodies of a call: the result body of each callable version of the
     * function, with the actual bound to the parameter and as the item. A
     * function alias follows the same rule.
     * @param {any} node
     * @param {SupplyEnv} env
     * @returns {{node: any, env: SupplyEnv}[]}
     */
    callBodies(node: any, env: SupplyEnv): {
        node: any;
        env: SupplyEnv;
    }[];
    /**
     * The bodies of a function expression for one actual: an inline function,
     * or each callable version of a function constant and of the aliases
     * that it follows. The actual is bound to the parameter and as the item.
     * @param {any} fn
     * @param {SupplyEnv} env
     * @param {{node: any, env: SupplyEnv} | undefined} actual
     * @returns {{node: any, env: SupplyEnv}[]}
     */
    functionBodies(fn: any, env: SupplyEnv, actual: {
        node: any;
        env: SupplyEnv;
    } | undefined): {
        node: any;
        env: SupplyEnv;
    }[];
    /**
     * The payload expressions that a property of an expression can read: each
     * possible valued writer of the key, through constants, calls, copies,
     * splats and conditionals.
     * @param {any} node
     * @param {string} key
     * @param {SupplyEnv} env
     * @param {Set<any>} [seen]
     * @returns {{node: any, env: SupplyEnv}[]}
     */
    payloadSources(node: any, key: string, env: SupplyEnv, seen?: Set<any>): {
        node: any;
        env: SupplyEnv;
    }[];
    /**
     * The element expressions of a list: its items and the elements of its
     * splats, through constants, calls, conditionals and the left side of a
     * list difference.
     * @param {any} node
     * @param {SupplyEnv} env
     * @param {Set<any>} [seen]
     * @returns {{node: any, env: SupplyEnv}[]}
     */
    listElements(node: any, env: SupplyEnv, seen?: Set<any>): {
        node: any;
        env: SupplyEnv;
    }[];
    /**
     * The writer that wins a key of closed data that is a bag, by the runtime
     * operators: its entry and place, or null where the key is absent. WAITS
     * where that writer reads $INPUTS or a gate. Undefined where the
     * evaluation fails or the value is no bag.
     * @param {any} node
     * @param {Env} env
     * @param {string} key
     * @returns {{entry: any, site: any} | null | typeof WAITS | undefined}
     */
    exactWinner(node: any, env: Env, key: string): {
        entry: any;
        site: any;
    } | null | typeof WAITS | undefined;
    /**
     * The outcome of a query of a lazy runtime value: true where it ends,
     * WAITS where it reads $INPUTS or a gate, and null where it fails.
     * @param {() => void} query
     * @returns {true | typeof WAITS | null}
     */
    settled(query: () => void): true | typeof WAITS | null;
    /**
     * The runtime value of closed data, with its parts still lazy: the
     * entries of a bag and the payloads of its keys. Null where the
     * evaluation fails, and `staged` where the whole reads $INPUTS or a gate.
     * @param {any} node
     * @param {Env} env
     * @returns {{value: any} | {staged: true} | null}
     */
    lazyValue(node: any, env: Env): {
        value: any;
    } | {
        staged: true;
    } | null;
    /**
     * The kind of closed data by the runtime operators, which the parts of a
     * bag do not change: "function", "bag", "list", "string", "number" or
     * "truth". Null where the evaluation fails, and `staged` where the kind
     * reads $INPUTS or a gate.
     * @param {any} node
     * @param {Env} env
     * @returns {string | {staged: true} | null}
     */
    exactKind(node: any, env: Env): string | {
        staged: true;
    } | null;
    /**
     * The members of closed data that is a bag, by the runtime operators.
     * Each member that it gives has the state of the writer that wins, where
     * the written entries fix that writer whatever the invocation. The
     * runtime bag is lazy, so a query of one member reads $INPUTS or a gate
     * only where that member depends on it. Such a member stays out, as does
     * a member whose evaluation fails, and the list is not complete then.
     * Null where the evaluation of the whole fails, and `staged` where the
     * whole reads $INPUTS or a gate.
     * @param {any} node
     * @param {Env} env
     * @param {Iterable<string>} candidates the members to ask first, in their order
     * @returns {{staged: true} | {other: true} | {members: {key: string, valued: boolean, site: any}[], complete: boolean} | null}
     */
    exactMembers(node: any, env: Env, candidates: Iterable<string>): {
        staged: true;
    } | {
        other: true;
    } | {
        members: {
            key: string;
            valued: boolean;
            site: any;
        }[];
        complete: boolean;
    } | null;
    /**
     * The symbolic value of closed data that waits for the invocation.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    symbolic(node: any, env: Env): Value;
    /**
     * The value that an exception of an exact evaluation gives: null for a
     * staged read, a refused form or an error of the grammar. The symbolic
     * path then gives the types: a closed conditional whose test fails joins
     * its branches, and the failure stays for the demand that reaches it at
     * run time.
     * @param {unknown} error
     * @returns {Value | null}
     */
    caught(error: unknown): Value | null;
    /**
     * The static value of a runtime value. A bag keeps the written place of
     * each winning entry, and its payloads stay lazy.
     * @param {any} value
     * @param {{document?: string, at?: any, via?: Place}} site the place of the expression
     * @returns {Value}
     */
    fromRuntime(value: any, site: {
        document?: string;
        at?: any;
        via?: Place;
    }): Value;
    /**
     * The static bag of a runtime bag: each present key with its one state.
     * @param {Bag} bag
     * @param {{document?: string, at?: any, via?: Place}} site
     * @returns {StaticBag}
     */
    bagFromRuntime(bag: Bag, site: {
        document?: string;
        at?: any;
        via?: Place;
    }): StaticBag;
    /**
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    /**
     * The value of an actual or an item: an evaluation that keeps, in the
     * value, whether it read the invocation, so that a read of its name in a
     * function body reads the invocation too.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    bound(node: any, env: Env): Value;
    /**
     * The written expression that a receiver stands for, with the
     * environment that holds it: the receiver itself, or for a name that a
     * call binds, the actual of that call, through each call around it. Null
     * for a parameter with no actual, whose checks run at each call.
     * @param {any} node
     * @param {Env} env
     * @returns {{node: any, env: Env} | null}
     */
    resolveActual(node: any, env: Env): {
        node: any;
        env: Env;
    } | null;
    /**
     * Records an error that a check of an operation finds, in check mode,
     * with whether it depends on the invocation.
     * @param {GencmuError} error
     * @param {Env} env
     * @param {boolean} [staged] whether its operand reads the invocation
     * @param {boolean} [framed] whether the reads of the evaluation under way count, or only the given ones and the gates and guards around
     */
    failure(error: GencmuError, env: Env, staged?: boolean, framed?: boolean): void;
    /**
     * The value of a capture: a bound name, a capture of the rule, or the
     * node of the rule for `$`.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    capture(node: any, env: Env): Value;
    /**
     * A list, with its gates and guards: a list whose length a gate or a
     * guard decides has no known items.
     * @param {any[]} items
     * @param {Env} env
     * @returns {Possibility}
     */
    list(items: any[], env: Env): Possibility;
    /**
     * The type of a comparison or a sum. Closed operands take the runtime
     * operators (exact), so this path gives the type alone.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    comparison(node: any, env: Env): Value;
    /**
     * A union or an intersection of key sets (evaluate.js, setOperation).
     * The result holds bare keys. A key stands in an intersection only where
     * it can stand in every operand.
     * @param {"union" | "intersection"} operation
     * @param {any[]} operands
     * @param {Env} env
     * @returns {Value}
     */
    keySetOperation(operation: "union" | "intersection", operands: any[], env: Env, site?: null): Value;
    /**
     * A difference: of lists where the left operand is a list, else of key
     * sets (evaluate.js, difference). The right operand removes keys and
     * supplies none.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    /**
     * Checks the kinds of the operands of a set operation: key sets and
     * lists do not unite, and no scalar is an operand, but a list difference
     * removes items.
     * @param {"union" | "intersection" | "difference"} operation
     * @param {Value[]} values
     * @param {Env} env
     * @param {any} node the operation, for the place
     */
    setOperationFault(operation: "union" | "intersection" | "difference", values: Value[], env: Env, node: any): void;
    /**
     * A difference: of lists where the left operand is a list, else of key
     * sets. The right operand removes keys and supplies none.
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    difference(node: any, env: Env): Value;
    /**
     * The bag that a value gives a splat, a copy or a set operation: a bag, or
     * the bag of a node. Several possibilities give their union, and any other
     * value gives an open bag.
     * @param {Value} value
     * @returns {StaticBag}
     */
    bagOfValue(value: Value): StaticBag;
    /**
     * A property of a value (evaluate.js, property): false for an absent key,
     * true for a bare one, else its payload.
     * @param {Value} receiver
     * @param {string} key
     * @param {"present" | "valued"} [fact] what a test in scope proves about the key
     * @param {{node: any, env: Env}} [site] the read in check mode, whose presence check runs here
     * @returns {Value}
     */
    property(receiver: Value, key: string, fact?: "present" | "valued", site?: {
        node: any;
        env: Env;
    }): Value;
    /**
     * The presence check of a read of a node's key (docs/engine.md, §10): a
     * read that needs a payload excludes absence and bare presence. A key
     * that some route gives a payload fails at the read that a test in scope
     * leaves with a route where it is absent or bare. A key with no valued
     * route is a flag, whose read is a truth. A state that the loader cannot
     * tell takes no part.
     * @param {StaticBag} bag the bag after the facts of the tests in scope
     * @param {string} key
     * @param {"present" | "valued" | undefined} fact
     * @param {any} node the property read
     * @param {Env} env
     */
    presence(bag: StaticBag, key: string, fact: "present" | "valued" | undefined, node: any, env: Env): void;
    /**
     * A method on a value, as the runtime runs it where the loader knows the
     * receiver, and by its signature elsewhere.
     * @param {Value} receiver
     * @param {any} node
     * @param {Env} env
     * @returns {Value}
     */
    method(receiver: Value, node: any, env: Env): Value;
    /**
     * The checks of a method in check mode (docs/engine.md, "Method
     * signatures"): each possible kind of its receiver and of its first
     * argument must fit the signature. A split delimiter that the text writes
     * as a string or a constant must not be empty, and one that reads the
     * invocation waits for it. A predicate gets the checks of its body on an
     * element of its receiver. A classifier receiver gets the checks of its
     * table.
     * @param {Value} receiver
     * @param {any} node
     * @param {Env} env
     */
    methodChecks(receiver: Value, node: any, env: Env): void;
    /**
     * A method on a bag (evaluate.js, bagMethod).
     * @param {StaticBag} bag
     * @param {any} node
     * @param {Env} env
     * @param {boolean} ofNode whether the bag is that of a node, whose keys a node gives
     * @returns {Value}
     */
    bagMethod(bag: StaticBag, node: any, env: Env, ofNode: boolean): Value;
    /**
     * The static reading of a bag constructor, in written order: writes,
     * bare entries, copies, splats and deletions. A gate makes an entry
     * conditional, and so does a guard whose truth the loader cannot tell. A
     * guard that is false drops its entry. The bag also records the keys that
     * it can supply before gates and deletions, and whether it can hold an
     * engine membership that no node gives (docs/notation.md, "Rule bags").
     * @param {any[]} entries
     * @param {Env} env
     * @param {StaticBag} [start] the bag that the entries apply to
     * @returns {StaticBag}
     */
    bag(entries: any[], env: Env, start?: StaticBag): StaticBag;
    /**
     * One entry of a bag constructor, in written order.
     * @param {StaticBag} bag
     * @param {any} entry
     * @param {Env} env
     * @param {boolean | undefined} guard
     * @param {boolean} conditional
     * @param {boolean} staged whether the entry depends on the invocation
     */
    entry(bag: StaticBag, entry: any, env: Env, guard: boolean | undefined, conditional: boolean, staged: boolean): void;
    /**
     * The meaning of an expression or a pattern: each constant, pattern
     * constant and call of a function replaced by its value, by the version
     * that each use selects, and each call with its binder bound to the
     * argument as the call resolves it. A parameter, and a name with no value
     * here, give UNRESOLVED in their place. A cycle gives UNRESOLVED too,
     * as the cycle check refuses it.
     * @param {any} node
     * @param {Env} env
     * @returns {any}
     */
    meaning(node: any, env: Env): any;
    /**
     * The body of a call of a function constant, with its binder bound to the
     * argument as it stands at the call, resolved there. Null where the name
     * gives no function, or where a walk is inside that version already.
     * @param {any} call the node that applies the function
     * @param {Env} env
     * @param {boolean} [resolveArgument] whether the argument takes its meaning at the call
     * @returns {{body: any, site: VersionSite, document: string, key: string, fn: any} | null}
     */
    calledBody(call: any, env: Env, resolveArgument?: boolean): {
        body: any;
        site: VersionSite;
        document: string;
        key: string;
        fn: any;
    } | null;
    /**
     * Visits an expression and every definition that it reaches through the
     * names that it uses, each with the version that holds it. A version is
     * visited once.
     * @param {any} root
     * @param {VersionSite | null} self
     * @param {(node: any, self: VersionSite | null) => boolean | void} visit returns true to stop the walk
     * @returns {boolean} whether a visit stopped the walk
     */
    reach(root: any, self: VersionSite | null, visit: (node: any, self: VersionSite | null) => boolean | void): boolean;
}
/** The meaning of an operand that a parameter supplies, unknown until an instance binds it. */
export declare const UNRESOLVED: Readonly<{
    unresolved: true;
}>;
/**
 * Whether a meaning holds UNRESOLVED anywhere.
 * @param {any} node
 * @returns {boolean}
 */
export declare function readsUnresolved(node: any): boolean;
/**
 * A function body with its binder replaced by the argument of a call. An
 * inner function that binds the same name hides it.
 * @param {any} node
 * @param {string} name
 * @param {any} argument
 * @returns {any}
 */
export declare function bindCapture(node: any, name: string, argument: any): any;
/**
 * The shape of a value that a bag stores or a stage publishes (docs/engine.md,
 * "Static evaluation"): one possibility for each kind. A string and a truth
 * keep their kind alone, so that a fixed point over shapes ends. A number
 * keeps its interval, which stops at 256, past the largest stored number. A
 * list keeps the shape of its elements, and a bag the shape of each key.
 * @param {Value} value
 * @param {number} depth the nesting of bags and lists around the value
 * @param {ShapeHooks} hooks
 * @returns {Value}
 */
export declare function valueShape(value: Value, depth: number, hooks: ShapeHooks): Value;
/**
 * The shape of a bag: each key with one state of each kind, the payload of
 * its valued state a shape, and its marks of evidence and of a read of the
 * invocation. The places of its first writers stay for the messages.
 * @param {StaticBag} bag
 * @param {number} depth
 * @param {ShapeHooks} hooks
 * @returns {StaticBag}
 */
export declare function bagShape(bag: StaticBag, depth: number, hooks: ShapeHooks): StaticBag;
/**
 * The join of two shapes: each key with the states that either gives it.
 * A key that one side does not list is absent there, or unknown where that
 * side is open.
 * @param {StaticBag} left
 * @param {StaticBag} right
 * @returns {StaticBag}
 */
export declare function joinShapes(left: StaticBag, right: StaticBag): StaticBag;
/**
 * The shape of a token that stands only where the invocation decides, as
 * under a gate: each of its states depends on the invocation, and so does
 * its remainder.
 * @param {StaticBag} shape
 * @returns {StaticBag}
 */
export declare function stagedShape(shape: StaticBag): StaticBag;
/**
 * A token shape after an output mask (docs/notation.md, "Stage
 * interfaces"): its two strings, and each key that the mask can hold. A
 * key that the mask can lack can be absent, and a key whose membership in
 * the mask depends on the invocation takes that mark.
 * @param {StaticBag} shape
 * @param {StaticBag} mask the shape of the final mask
 * @returns {StaticBag}
 */
export declare function maskedShape(shape: StaticBag, mask: StaticBag): StaticBag;
/**
 * A token shape after the stage boundary (docs/engine.md, "Static
 * evaluation"): the entries inside a published payload lose their
 * evidence, and the top-level memberships of the token keep it.
 * @param {StaticBag} shape
 * @returns {StaticBag}
 */
export declare function shapeAtBoundary(shape: StaticBag): StaticBag;
/**
 * A copy of a shape that a reader can build on without changing it.
 * @param {StaticBag} shape
 * @returns {StaticBag}
 */
export declare function cloneShape(shape: StaticBag): StaticBag;
/**
 * A text that two equal shapes share, for the fixed point: the kinds,
 * marks and intervals, without the places.
 * @param {StaticBag} shape
 * @returns {string}
 */
export declare function shapeSignature(shape: StaticBag): string;
/**
 * The first stored number of a bag that can pass 255, at any depth of its
 * lists and bags (docs/notation.md, "Numbers"): its key, its highest
 * value, the state that writes it and whether a state on its path depends
 * on the invocation. Null where every number fits.
 * @param {StaticBag} bag
 * @returns {{key: string, high: number, state: KeyState, staged: boolean} | null}
 */
export declare function numberFault(bag: StaticBag): {
    key: string;
    high: number;
    state: KeyState;
    staged: boolean;
} | null;
export type ShapeHooks = {
    deep: (depth: number) => void;
    force: (payload: () => Value) => {
        value: Value;
        staged: boolean;
    };
};
/**
 * The value that a key of a bag gives a property read.
 * @param {StaticBag} bag
 * @param {string} key
 * @returns {Value}
 */
export declare function readKey(bag: StaticBag, key: string): Value;
/**
 * Applies a splat of a source bag in written order: each key that the
 * source holds replaces the earlier states, and a key that the source can
 * leave out keeps them too.
 * @param {StaticBag} bag
 * @param {StaticBag} source
 * @param {boolean} conditional
 * @param {any} [entry] the splat that applies the source, which the states of its remainder name
 */
export declare function overlay(bag: StaticBag, source: StaticBag, conditional: boolean, entry?: any): void;
/**
 * The place that a diagnostic gives a state: the use of a constant that
 * leads to it, or else the place that writes it.
 * @param {KeyState} state
 * @returns {Place}
 */
export declare function placeOf(state: KeyState): Place;
