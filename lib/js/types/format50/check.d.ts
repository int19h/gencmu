import { GencmuError } from "../errors.js";
import { Definitions } from "./definitions.js";
import { Bag } from "./bag.js";
import { StaticEvaluator, WAITS } from "./static.js";
/**
 * The forms that the stage cannot yet run after the choice of a parse, in
 * the emission lists of a stage (lateForms). The check runs after the stage
 * builds its grammar, so that the recognizer's own errors come first.
 * @param {{rule: any, document: string}[]} rules
 * @param {StaticEvaluator} evaluator the static evaluator of the stage
 */
export declare function lateEmissionForms(rules: {
    rule: any;
    document: string;
}[], evaluator: StaticEvaluator): void;
/**
 * The reads of private ranked captures, which bind only where their option
 * wins (docs/notation.md, "Ranked choices"). A late expression can read a
 * private binding where its option wins (docs/engine.md §2.1). So a read
 * fails only on a route where the capture is absent. Each check runs after
 * the stage builds its grammar, so that the recognizer's own errors come
 * first.
 *
 * - A term of the rule or of an alternative, and an item of an emission
 *   list, serve the routes of every option. Each cannot read a capture
 *   that some option leaves absent, outside a guard of its presence. An
 *   item of the capture itself stands only where the capture is present.
 * - A condition applies where one option of each ranked choice declares
 *   all the private captures whose values it reads. A presence test of a
 *   capture simplifies to false where its option loses, so it reads no
 *   value (docs/engine.md §2.1, "Simplify each condition for capture
 *   presence in every virtual option expansion").
 * @param {{rule: any, document: string}[]} rules
 */
export declare function rankedPrivateReads(rules: {
    rule: any;
    document: string;
}[]): void;
/**
 * Each target of a neighbor test in an emission list is reachable, as the
 * recognizer requires of the targets that it reads (docs/engine.md,
 * "Definition checks"). A rule target must be reachable through body
 * references from text or from a query body, and a terminal target must
 * occur in such a body. The recognizer gives those sets, and the stage
 * reads the emission lists, which the recognizer does not.
 * @param {{rule: any, document: string}[]} rules
 * @param {any} grammar the recognizer's grammar of the stage
 */
export declare function emissionNeighborTargets(rules: {
    rule: any;
    document: string;
}[], grammar: any): void;
export declare class StageCheck {
    /** @type {Map<string, any[]>} */
    constants: Map<string, any[]>;
    /** @type {Definitions} */
    definitions: Definitions;
    /** @type {StaticEvaluator} the one reader of constant names, which every check of the stage reads */
    evaluator: StaticEvaluator;
    /** @type {Map<string, RuleBag>} the bag type of each rule of the stage */
    bags: Map<string, RuleBag>;
    /** @type {import("./static.js").StaticBag | null} the interface of the stage before, or null in the first stage, whose input tokens have their two strings and other keys only bare */
    inputShape: import("./static.js").StaticBag | null;
    /** @type {((checker: StageCheck) => void)[]} the roots whose checks wait for the invocation */
    waitingRoots: ((checker: StageCheck) => void)[];
    /** whether the rule bags are settling, when a rule with no node yet supplies none */
    settling: boolean;
    /** whether the alternative under way binds a capture or a primary to rules with no node yet */
    waiting: boolean;
    /**
     * @param {Map<string, {record: any, document: string}[]>} constants
     * @param {Definitions} [definitions] the definitions of the stage as they run
     */
    constructor(constants: Map<string, {
        record: any;
        document: string;
    }[]>, definitions?: Definitions);
    /**
     * Whether the gates of an entry hold: their exact answer in the
     * invocation, or WAITS at load.
     * @param {{feature: string, negated: boolean}[]} gates
     * @returns {Proof}
     */
    gatesHold(gates: {
        feature: string;
        negated: boolean;
    }[]): Proof;
    /**
     * The last entry of a bag that can write value and whose gates hold, or
     * WAITS where a gate that waits can make another entry win.
     * @param {any[]} bag
     * @returns {any}
     */
    lastValueWriter(bag: any[]): any;
    /** The written value of the final version of the stage defaults, if any. */
    defaultsValue(): any;
    /**
     * The environment of the static evaluator for a context of the checks:
     * the version of a constant that holds the expression, the binders of the
     * functions around it, its implicit item, and the captures of its rule as
     * nodes whose bags are the bag types of the rules that they bind.
     * @param {any} ctx
     * @returns {import("./static.js").Env}
     */
    envOf(ctx: any): import("./static.js").Env;
    /**
     * The value of a capture of a rule: a list of nodes, or one node whose bag
     * is the bag type of the rules that it binds.
     * @param {string} name
     * @param {any} ctx
     * @returns {import("./static.js").Value | undefined}
     */
    captureValue(name: string, ctx: any): import("./static.js").Value | undefined;
    /**
     * The shape of each rule and each instance of the stage (engine §10): for
     * each key, the states that it can have and the shape of its payloads, at
     * any depth of its lists and bags (valueShape). In an open bag, a key
     * that is not listed can have any payload. The static evaluator builds
     * the bag of each alternative that runs as the stage builds a node
     * (stage.js, ruleBag): the defaults, the primary or the sole symbol, the
     * statement term and the alternative term, each with the record that
     * wrote it. An instance has the alternatives of its template with its
     * arguments in place. The shape is the join over these alternatives. A
     * template that no call names, a call inside a body and a terminal give
     * an open bag.
     * @param {{rule: any, document?: string}[]} rules the records of the stage, whose first names the place of a refusal
     */
    ruleBags(rules: {
        rule: any;
        document?: string;
    }[]): Map<string, RuleBag>;
    /**
     * The rule shape that a name in a body reads: that of the ordinary rule,
     * or that of the instance that a binding names.
     * @param {string} name
     * @returns {RuleBag | undefined}
     */
    shapeOf(name: string): RuleBag | undefined;
    /**
     * The static bag of a node of one alternative, in the order in which the
     * stage builds it (stage.js, ruleBag): the defaults applied to the node,
     * the primary or the sole symbol, then the statement term and the
     * alternative term. An erased rule has empty strings.
     * @param {any} rule the record that wrote the alternative
     * @param {any} alternative
     * @returns {import("./static.js").StaticBag}
     */
    nodeBag(rule: any, alternative: any): import("./static.js").StaticBag;
    /**
     * The static bag of a node that one of several symbols gives: the bag
     * type of a rule, or the strings of a token or a call, whose other keys
     * come from outside this stage or from the template.
     * @param {any[]} symbols
     * @returns {import("./static.js").StaticBag}
     */
    symbolsBag(symbols: any[]): import("./static.js").StaticBag;
    /**
     * Runs the checks of every operation that an evaluation reaches, in the
     * static evaluator (docs/engine.md, "Static evaluation"). A fault that
     * reads no input and no gate fails at load. A fault that reads the
     * invocation, and a check that only the invocation decides, wait: the
     * stage runs the checks of this root again before recognition.
     * @param {(checker: StageCheck) => void} run the evaluation of the root, in the checker that runs it
     */
    checkRoot(run: (checker: StageCheck) => void): void;
    /**
     * The error of a fault of a check.
     * @param {import("./static.js").Obligation} fault
     * @returns {GencmuError}
     */
    faultError(fault: import("./static.js").Obligation): GencmuError;
    /**
     * The failures of the roots whose checks wait, in an invocation, where
     * the evaluator has the exact gates and permissions.
     * @param {((checker: StageCheck) => void)[]} [roots] the roots of the load
     * @returns {GencmuError[]}
     */
    rootFailures(roots?: ((checker: StageCheck) => void)[]): GencmuError[];
    /**
     * The checks of a condition, a guard or a feature condition: the
     * operations of its expression, and its truth.
     * @param {any} node
     * @param {any} ctx
     * @param {"truth" | "guard"} [what]
     */
    checkTruth(node: any, ctx: any, what?: "truth" | "guard"): void;
    /**
     * The checks of an expression in the environment of a rule.
     * @param {any} node
     * @param {any} ctx
     */
    checkValue(node: any, ctx: any): void;
    /**
     * Walks an expression for its written restrictions.
     * @param {any} node
     * @param {any} ctx
     * @param {any} document
     * @returns {any}
     */
    walk(node: any, ctx: any, document: any): any;
    /**
     * Checks a stage. Returns the truth positions that depend on the features.
     * @param {{rule: any, document: string}[]} rules the written rules of the stage
     */
    check(rules: {
        rule: any;
        document: string;
    }[]): void;
    /**
     * The final version of the stage defaults is a function, which the stage
     * applies to each rule node. A value that waits for the invocation gets
     * this check before recognition.
     * @param {{record: any, document: string}[]} versions
     */
    defaultsFunction(versions: {
        record: any;
        document: string;
    }[]): void;
    /**
     * @param {any} rules
     */
    instances(rules: any): void;
    /**
     * The bag of a token of the stage input (docs/engine.md, "Static
     * evaluation"): its two strings, and in the first stage other keys that
     * are absent or bare. A later stage reads the interface of the stage
     * before, and an invocation the interface of its own invocation of that
     * stage. The payloads of a token that the loader cannot tell hold no
     * evidence.
     * @returns {import("./static.js").StaticBag}
     */
    tokenBag(): import("./static.js").StaticBag;
    /**
     * The final version of the output mask (docs/notation.md, "Stage
     * interfaces"): its value in the static evaluator, with its version and
     * site, or null where the stage has no mask. The check of the mask, the
     * names of the next stage and the interface of the stage read it here.
     * @returns {{version: {record: any, document: string}, site: VersionSite, value: import("./static.js").Value} | null}
     */
    maskValue(): {
        version: {
            record: any;
            document: string;
        };
        site: VersionSite;
        value: import("./static.js").Value;
    } | null;
    /**
     * The names that the final mask can hold, without the two strings: the
     * possible permissions of the next stage (docs/engine.md, "Static
     * evaluation"). A stage without a mask hands on nothing.
     * @returns {(name: string) => boolean}
     */
    maskNames(): (name: string) => boolean;
    /**
     * The constructors of a record (docs/notation.md, "Emission"): the node of
     * each alternative, and each braced item and insertion of its emission
     * list. Each has the gates and the guard that it needs, its terms, its
     * place, whether it publishes a token, and a builder of its bag, which
     * the checker of the load or of an invocation runs. The checks of
     * strings, stored numbers, evidence and the stage interface read them.
     * @param {any} rule
     * @param {string} document
     * @returns {Constructor[]}
     */
    constructorsOf(rule: any, document: string): Constructor[];
    /**
     * The bag of a braced item or an insertion (docs/notation.md,
     * "Emission"): a projection starts with the two strings of its part,
     * where present, and an insertion with none.
     * @param {any} item
     * @param {any} ctx the context of the statement
     * @param {any} rule the record of the emission
     * @returns {import("./static.js").StaticBag}
     */
    itemBag(item: any, ctx: any, rule: any): import("./static.js").StaticBag;
    /**
     * The bag of the part of a braced item: the node of the record for $, or
     * the node that its capture binds.
     * @param {any} item
     * @param {any} ctx
     * @param {any} rule
     * @returns {import("./static.js").StaticBag}
     */
    partBag(item: any, ctx: any, rule: any): import("./static.js").StaticBag;
    /**
     * Whether a constructor runs (docs/engine.md, "Static evaluation"): false
     * where a gate or a guard that reads no input excludes it, and otherwise
     * whether that depends on the invocation. A guard is a truth of the
     * statement.
     * @param {Constructor} made
     * @returns {false | {staged: boolean}}
     */
    constructorRuns(made: Constructor): false | {
        staged: boolean;
    };
    /**
     * The definitions whose nodes a derivation of text can hold: those that
     * text names, and those that they name in turn. Each instance counts,
     * since the loader does not follow the arguments of a call.
     * @returns {Set<string>}
     */
    usedDefinitions(): Set<string>;
    /**
     * The interface of the stage (docs/engine.md, §10): the join of the shapes
     * of the tokens that it can publish, after its final mask. A token comes
     * from bare emission of a node, from a braced item or from an insertion,
     * of a rule that a derivation of text can hold. A rule that no derivation
     * holds, and a rule that does not emit, supply no token. A token under a
     * gate or a guard that waits stands only where the invocation decides.
     * The entries inside a payload lose their evidence at the boundary. Null
     * where the stage has no mask. The rule shapes must be settled.
     * @returns {import("./static.js").StaticBag | null}
     */
    tokenInterface(): import("./static.js").StaticBag | null;
    /**
     * The interface of the stage in an invocation: the rule shapes again with
     * the exact gates, permissions and input interface, then the tokens. An
     * interface that depends on nothing of the invocation stays.
     * @param {{rule: any, document: string}[]} rules
     * @param {import("./static.js").StaticBag | null} possible the interface at load
     * @returns {import("./static.js").StaticBag | null}
     */
    invocationInterface(rules: {
        rule: any;
        document: string;
    }[], possible: import("./static.js").StaticBag | null): import("./static.js").StaticBag | null;
    /**
     * The value certificate (docs/engine.md, "Proof for a rule value"): the rules whose value provably
     * equals the join of their input values. Returns each value test or
     * recognition read of a rule value that has no certificate, and whether
     * the proof of a read waits for the invocation. A writer that reads
     * $INPUTS or a gate waits, and the stage proves that read before
     * recognition (docs/engine.md, "Static evaluation"). A read that fails
     * for a reason that waits for nothing fails at load.
     * @param {any} rules
     * @returns {{failures: GencmuError[], waits: boolean}}
     */
    certificates(rules: any, readers?: Set<any>, valueReads?: any[]): {
        failures: GencmuError[];
        waits: boolean;
    };
    /**
     * Refuses a condition that reads a key, other than value and image, that
     * the stage defaults can write. Recognition reads the tags of a node from
     * its primary, its sole symbol and its terms, not from the defaults. The
     * loader refuses the other recognition reads of such a key, a body filter
     * on a rule and a read of a compound binding (docs/notation.md, "Rule
     * bags").
     * @param {{rule: any, document: string}[]} rules
     */
    defaultKeyReads(rules: {
        rule: any;
        document: string;
    }[]): void;
    /**
     * The keys other than value and image that the stage defaults can write,
     * and whether a splat of the defaults can write any key, or null where
     * they write none.
     * @returns {{written: Set<string>, open: boolean} | null}
     */
    defaultsWrites(): {
        written: Set<string>;
        open: boolean;
    } | null;
    /**
     * Whether the stage defaults give each node the join of the values of
     * its input tokens, as `value: $n.span.tokens!'value.join()`.
     */
    defaultsJoinInput(): "waits" | boolean;
    defaultsJoinChildren(): "waits" | boolean;
    /**
     * @param {any} term
     * @param {any} rule
     * @param {any} statementKinds
     * @param {any} document
     * @param {any} sharedTerm
     * @param {any} [own]
     */
    scope(term: any, rule: any, statementKinds: any, document: any, sharedTerm: any, own?: any): void;
    /**
     * @param {any} term
     * @param {any} document
     */
    termChecks(term: any, document: any): void;
    /**
     * A stored number must stay within 0 through 255 on every route
     * (docs/notation.md, "Numbers"). The interval of each key of a rule bag
     * comes from its possible writers, recursive steps included. A key whose
     * interval passes 255, or has no bound, fails at its writer.
     * @param {{rule: any, document: string}[]} rules
     */
    storedNumbers(rules: {
        rule: any;
        document: string;
    }[]): void;
    /**
     * The string requirement of a node (docs/notation.md, "Emission"): the
     * effective value and image of each node that an alternative builds,
     * after its defaults, its primary or sole symbol and its terms, are
     * strings. A braced item applies it to its projection or insertion. The
     * check fails where every route gives the key another kind, at the entry
     * that gives it. A route that the loader cannot tell, or that can give a
     * string, leaves the requirement to the stage.
     * @param {any} rule a written record
     * @param {string} document
     */
    nodeStrings(rule: any, document: string): void;
    /**
     * Fails where a possible winning state of the value or the image of a node
     * bag is known to be no string: a bare state, or a payload of another
     * kind (docs/engine.md, "Static evaluation"). A state that the loader cannot tell
     * takes no part.
     * @param {import("./static.js").StaticBag} bag
     * @param {any[]} terms the terms that build the bag, whose entries name the fault
     * @param {string} document
     * @param {string | null} [token] the rule whose token the bag is, which needs both strings on every route
     * @param {any} [at] the place of the constructor
     */
    stringKeys(bag: import("./static.js").StaticBag, terms: any[], document: string, token?: string | null, at?: any): void;
    /**
     * The engine memberships that a node can hold without evidence
     * (docs/engine.md, "Static evaluation"): a possible winning entry of an
     * engine key after all the layers of the constructor. A literal name, a
     * permission set and closed data give no evidence. An input token and a
     * node give it, and a copy, a splat, a key view and a selection keep the
     * evidence of their source. The first such entry, or the remainder of the
     * bag where a permission set can stand there.
     * @param {import("./static.js").StaticBag} bag the bag after all the layers
     * @returns {{key: string | null, state: import("./static.js").KeyState | null, untold: boolean} | null}
     */
    withoutEvidence(bag: import("./static.js").StaticBag): {
        key: string | null;
        state: import("./static.js").KeyState | null;
        untold: boolean;
    } | null;
    /**
     * Checks the installations of a constructor: the node of a rule
     * alternative, a braced item or an insertion. An installation whose source
     * reads $INPUTS, a gate, or in a later stage a payload of an input token,
     * waits for the invocation, where the stage checks it again.
     * @param {(checker: StageCheck) => import("./static.js").StaticBag | null} build the bag after all the layers, which the checker of the load or of an invocation builds, or null where the constructor does not run there
     * @param {string | undefined} document
     * @param {any} at the place of the constructor
     * @param {boolean} [staged] whether the constructor runs only where the invocation decides, as under a gate
     */
    installations(build: (checker: StageCheck) => import("./static.js").StaticBag | null, document: string | undefined, at: any, staged?: boolean): void;
    /**
     * @param {{key: string | null, state: import("./static.js").KeyState | null, untold: boolean}} found
     * @param {string | undefined} document
     * @param {any} at
     */
    installationError(found: {
        key: string | null;
        state: import("./static.js").KeyState | null;
        untold: boolean;
    }, document: string | undefined, at: any): GencmuError;
    /**
     * Checks the installations of the nodes of a rule: each alternative, with
     * its defaults, its primary or sole symbol and its terms, and each braced
     * item or insertion of its emission.
     * @param {any} rule
     * @param {string} document
     */
    memberships(rule: any, document: string): void;
    constantGraph(): void;
    /**
     * Checks one receiver of .classify, where the static evaluator reaches it
     * (docs/engine.md, "Classification"). A receiver that a call binds is
     * its actual, with the environment of the call, so each call gets the
     * check of its own table. A parameter with no actual gets it at each
     * call. A receiver that a parse occurrence gives is refused. A closed
     * table gets the check of its exact entries, class by class, in the phase
     * of the writer that wins each class. One that reads $INPUTS or a gate
     * waits for the invocation.
     * @param {any} receiver the written receiver
     * @param {import("./static.js").Value} value
     * @param {import("./static.js").Env} env
     * @param {any} node the method
     */
    classifierAt(receiver: any, value: import("./static.js").Value, env: import("./static.js").Env, node: any): void;
    /**
     * Whether a possible supplier of a receiver gives a name.
     * @param {any} receiver
     * @param {string | undefined} document
     * @param {string} name
     */
    supplied(receiver: any, document: string | undefined, name: string): boolean;
    /**
     * Checks the exact table of a closed receiver: each effective class holds a
     * string, a list of strings or a key set of bare references, and each
     * reference names a class of the vocabulary of the receiver. True where
     * the table passes, and WAITS where a class reads $INPUTS or a gate, which
     * the stage then checks at the invocation. A class whose evaluation fails
     * keeps its failure for the demand that reaches it.
     * @param {any} receiver
     * @param {{self: VersionSite | null, document: string | undefined}} env
     * @param {{name: string, scope: string}} label
     * @param {any} table the lazy runtime value
     * @returns {true | typeof WAITS}
     */
    exactTable(receiver: any, env: {
        self: VersionSite | null;
        document: string | undefined;
    }, label: {
        name: string;
        scope: string;
    }, table: any): true | typeof WAITS;
    /**
     * The fault of one class of an exact table, or null: a bare class, a
     * list of other than strings, a payload of another kind, a valued
     * reference, or a reference outside the vocabulary of the receiver.
     * @param {any} receiver
     * @param {string | undefined} document
     * @param {{name: string, scope: string}} label
     * @param {Bag} table
     * @param {string} key
     * @returns {GencmuError | null}
     */
    classFault(receiver: any, document: string | undefined, label: {
        name: string;
        scope: string;
    }, table: Bag, key: string): GencmuError | null;
    /**
     * Checks the effective entries of a classifier table that the symbolic
     * value gives, and its references against the vocabulary of its receiver.
     * @param {import("./static.js").Value} value
     * @param {{name: string, scope: string}} names how a message names the table
     * @param {(name: string) => boolean} supplied whether the vocabulary holds a name
     * @param {string | undefined} versionDocument
     * @param {any} versionAt
     */
    tableEntries(value: import("./static.js").Value, names: {
        name: string;
        scope: string;
    }, supplied: (name: string) => boolean, versionDocument: string | undefined, versionAt: any): void;
    /**
     * Whether a splat of a statement can give the key value, as the static
     * evaluator gives its source: an entry for value with some state, or keys
     * that the source does not list and that can hold values. A key set gives
     * its keys bare presence, which the string requirement checks. A tag
     * argument of an instance adds its own key, which is a tag.
     * @param {any} node
     * @param {string | undefined} document
     */
    splatMayWriteValue(node: any, document: string | undefined): "waits" | boolean;
    /**
     * The checks of the stage over the static evaluator of one invocation,
     * which give the proofs that wait for it.
     * @param {StaticEvaluator} evaluator
     * @returns {StageCheck}
     */
    specialized(evaluator: StaticEvaluator): StageCheck;
    /**
     * The checks of a %features condition that need the constants of the
     * stage: the types that a constant gives an operand.
     * @param {any} condition
     * @param {string} document
     */
    featureCondition(condition: any, document: string): void;
    /**
     * The scope checks of the rules whose simplification needs the value of a
     * constant: an intersection or a difference with a constant operand. A
     * document alone defers them (validate.js, emptyOperation50). The stage
     * runs them again with the final values, so that an empty constant
     * removes the reads of the other operands (docs/engine.md §3.6). A value
     * that the loader cannot know, such as one with gates, counts as not
     * empty. If the check then fails, the loader refuses the form precisely.
     * @param {{rule: any, document: string}[]} rules
     */
    constantScopes(rules: {
        rule: any;
        document: string;
    }[]): void;
    /**
     * Whether simplification with the final values of the constants empties
     * a set operation, so that it reads none of its operands
     * (validate.js, emptyOperation50). A value that the loader cannot know
     * counts as not empty.
     * @param {any} node
     */
    emptied(node: any): boolean;
    /**
     * The keys of a key set that the loader knows without the input or the
     * features, as the static evaluator gives them: a bag that holds each of
     * its keys on every route and no other key. Null for any other value.
     * @param {any} node
     * @param {{name: string, index: number} | null} self the constant version that holds the node
     * @returns {Set<string> | null}
     */
    knownKeys(node: any, self: {
        name: string;
        index: number;
    } | null): Set<string> | null;
    /**
     * The resolved depth of each pattern of the stage: in each version of a
     * constant, and in each clause of a rule (docs/engine.md, "Depth limits"). Each
     * pattern expression adds one level before its pattern, adjacent unions
     * and intersections flatten, and a bound constant gives its pattern
     * without another level. A redefinition reads the version before it.
     * @param {{rule: any, document: string}[]} rules
     */
    patternDepths(rules: {
        rule: any;
        document: string;
    }[]): void;
    /**
     * The place of the first reference past the depth limit in a pattern
     * term, undefined for a fault with no reference, or null for none.
     * @param {any} term
     * @param {{name: string, index: number} | null} self the constant version that holds the term
     * @returns {any}
     */
    resolvedDepthProblem(term: any, self: {
        name: string;
        index: number;
    } | null): any;
    outputs(): void;
}
export type Constructor = {
    kind: "node" | "projection" | "insertion";
    gates: any[];
    guard: any;
    ctx: any;
    terms: any[];
    at: any;
    publishes: boolean;
    build: (checker: StageCheck) => import("./static.js").StaticBag;
};
export type Proof = boolean | typeof WAITS;
export type RuleBag = {
    shape: import("./static.js").StaticBag;
    reached: boolean;
    signature: string;
};
export type VersionSite = import("./versions.js").VersionSite;
/**
 * Each constant that a clause of a stage reads has a definition in the
 * stage, as the loader rejects unknown names (docs/notation.md, "Constants"). The
 * recognizer checks the clauses that it reads, when the stage builds its
 * grammar. This check runs after that, and it also covers the clauses that
 * only the stage evaluates, such as the items of an emission list. The
 * first unknown read of a rule, in written order, fails.
 * @param {{rule: any, document: string}[]} rules
 * @param {Map<string, any>} constants the versions of each constant of the stage
 * @param {string} stage the name of the stage
 */
export declare function undefinedConstants(rules: {
    rule: any;
    document: string;
}[], constants: Map<string, any>, stage: string): void;
/**
 * Each argument for a parameter that stands in an expression is a marked
 * expression, a string, a constant or a parameter. A tag, a rule, a body
 * or a call has no form as an expression (docs/engine.md, "Arguments and
 * substitution"). A parameter that a template passes on to such a
 * parameter stands in an expression too. The calls are those of the rules,
 * the constants and the directives of a stage, patterns included.
 * @param {{rule: any, document: string}[]} rules
 * @param {{record: any, document: string}[]} constants
 * @param {{directive: any, document: string}[]} directives
 */
export declare function expressionArguments(rules: {
    rule: any;
    document: string;
}[], constants: {
    record: any;
    document: string;
}[], directives: {
    directive: any;
    document: string;
}[]): void;
/**
 * The covers of each emission list stand in the input order of their parts,
 * and no two overlap (docs/engine.md, "Emission overlap"). The check reads
 * the definitions that run: each rule and each instance, with the actual
 * arguments of its call in place, and each alternative with the emission
 * of the record that wrote it. A part can consume input by the least fixed
 * point over these definitions. Its selection is a cover where it can hand
 * on a token that consumes input. A pair fails only where both covers have
 * such a producer. Where the check cannot tell a producer, it refuses the
 * form precisely.
 * @param {Definitions} definitions
 */
export declare function emissionCovers(definitions: Definitions): void;
