import type { GrammarDom } from "./types.js";
/** The steps of `%ambiguity-resolution` that take a pattern (engine §6). */
export declare const KEY_STEPS: Set<string>;
/** The steps of `%ambiguity-resolution` that compare actions (engine §6). */
export declare const LEANS: Set<string>;
/** @param {unknown} steps @returns {boolean} */
export declare function validSteps(steps: unknown): boolean;
export declare const CAPTURE_NAME: RegExp;
export declare const DOM_MAX_DEPTH = 256;
export declare const DOM_FORMAT = 49;
export declare const CONSTANT_NAME: RegExp;
export declare const CLASSIFIER_NAME: RegExp;
export declare const TEST_OPS: Set<string>;
/**
 * Whether a test's comparator is a value test, whose value is a string,
 * rather than a tag test, whose value is a tag set (engine §2).
 * @param {string} op
 * @returns {boolean}
 */
export declare function isSoundTest(op: string): boolean;
/**
 * What is wrong with a range (engine §1, §9), or null: visible endpoints
 * must each contain one scalar, with the start not above the end.
 * @param {unknown} range
 * @returns {string | null}
 */
export declare function rangeProblem(range: unknown): string | null;
/**
 * Why a value is not a grammar DOM, or null when it is one.
 * The loader's Unicode table supplies engine-tag and emoji-name identities.
 * @param {unknown} dom
 * @param {{isMark(code: number): boolean, changesInDocument?(code:number):boolean, isEmojiName(name:string):boolean, canonicalTag(name:string):string|null}} unicode
 * @param {boolean} [deferEmission] slot checks precede absent-carrier pruning
 * @returns {string | null}
 */
export declare function domProblem(dom: unknown, unicode: {
    isMark(code: number): boolean;
    changesInDocument?(code: number): boolean;
    isEmojiName(name: string): boolean;
    canonicalTag(name: string): string | null;
}, deferEmission?: boolean): string | null;
/** @param {any} term @returns {Set<string>} */
export declare function engineLiterals(term: any): Set<string>;
/**
 * Whether a value is a grammar DOM, by the loader's table.
 * @param {unknown} dom
 * @param {{isMark(code: number): boolean, changesInDocument?(code:number):boolean, isEmojiName(name:string):boolean, canonicalTag(name:string):string|null}} unicode
 * @param {boolean} [deferEmission] slot checks precede absent-carrier pruning
 * @returns {dom is GrammarDom}
 */
export declare function isDom(dom: unknown, unicode: {
    isMark(code: number): boolean;
    changesInDocument?(code: number): boolean;
    isEmojiName(name: string): boolean;
    canonicalTag(name: string): string | null;
}, deferEmission?: boolean): dom is GrammarDom;
/**
 * Whether a term, or a condition inside one, reads the tags of `$`, the
 * constituent whose tags it defines: `$.tags` or `$.classes`.
 * A string method such as `$.value` reads tokens, not tags.
 * The DOM's shape need not have been checked: anything malformed reads
 * nothing, and the check of its shape refuses it.
 * @param {unknown} node
 * @returns {boolean}
 */
export declare function readsOwnTags(node: unknown): boolean;
/** A condition that simplifies to true or false for a production. */
export declare const DOM_TRUE: Readonly<{
    constant: true;
}>;
export declare const DOM_FALSE: Readonly<{
    constant: false;
}>;
/**
 * Whether a node is one of the shared constants of simplification:
 * DOM_TRUE, DOM_FALSE or the empty set. The simplifier tests them by
 * identity, so a copy of a clause keeps each one as it is.
 * @param {unknown} node
 * @returns {boolean}
 */
export declare function isDomConstant(node: unknown): boolean;
/**
 * A clause simplified for a production that has the captures `has`: each
 * presence test becomes true or false, and guards and logic over them are
 * reduced (engine §3.6). A condition may become DOM_TRUE or DOM_FALSE; a term may
 * become the empty set. An undefined answer retains its presence test
 * for a partial assignment.
 * @param {any} node a condition or a term
 * @param {(name: string) => boolean | undefined} has
 * @returns {any}
 */
export declare function simplify(node: any, has: (name: string) => boolean | undefined): any;
/**
 * Whether a part of a condition holds a method of the format 50 bridge, or a
 * query or a split that the bridge marks, which can fail where it runs. No
 * part of format 49 is one of these. Two parts that cannot fail give the same
 * truth in both orders. But an item test that runs before another part can
 * drop a list early, and the list then blocks no other reading
 * (docs/engine.md, "4. Recognition").
 * @param {any} node
 * @returns {boolean}
 */
export declare function canFail50(node: any): boolean;
export declare const REACHED_TRUE: Readonly<{
    op: "=";
    left: Readonly<{
        string: "";
    }>;
    right: Readonly<{
        string: "";
    }>;
}>;
export declare const REACHED_FALSE: Readonly<{
    op: "≠";
    left: Readonly<{
        string: "";
    }>;
    right: Readonly<{
        string: "";
    }>;
}>;
/**
 * The truths that a lowered part can give where recognition reaches it. A
 * part that fails there gives none, and so does an operation that cannot
 * pass such a part.
 * @param {any} part
 * @returns {boolean[]}
 */
export declare function truthResults(part: any): boolean[];
export type PreparedClause = {
    /**
     * how the parts join, or
     * null for a clause alone
     */
    join: "union" | "all" | "any" | null;
    parts: any[];
    /**
     * whether the parts are the conditions of a list,
     * each of which is prepared in turn
     */
    list: boolean;
    /**
     * the parts that every production keeps, in
     * order: those that test no presence and do not vanish, and the others
     */
    fixed: number[];
    /**
     * each part's simplified value,
     * where it is the same for every production that keeps it
     */
    values: (any | undefined)[];
    /**
     * the parts that a production
     * keeps only if it has a capture, by that capture, each list in order
     */
    guards: Map<string, number[]>;
    /**
     * for a guarded clause alone, its value for a
     * production without the capture
     */
    absent: any;
};
export type CaptureNames = {
    size: number;
    keys(): Iterable<string>;
};
/**
 * A clause prepared for the productions of its definition, once for each
 * clause.
 * @param {any} node a condition or a term
 * @returns {PreparedClause}
 */
export declare function prepareClause(node: any): PreparedClause;
/**
 * A list of conditions prepared for the productions of its definition,
 * once for each list. A condition false for a production removes it, and
 * one true is dropped, as the items of an ∧ are. A condition that uses a
 * capture the production lacks is left out, which the caller would drop.
 * @param {any[]} conditions
 * @returns {PreparedClause}
 */
export declare function prepareConditions(conditions: any[]): PreparedClause;
/**
 * The indexes of the parts kept for a production, in order: those every
 * production keeps, and those under the captures it has.
 * @param {number[]} fixed
 * @param {Map<string, number[]>} guards
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {number[]}
 */
export declare function keptIndexes(fixed: number[], guards: Map<string, number[]>, has: (name: string) => boolean, names: CaptureNames): number[];
/**
 * The values of a prepared clause's parts that a production keeps, in
 * order: each simplified, without those its join drops.
 * @param {PreparedClause} prepared
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @param {any[] | null} [origins] receives the written part of each kept item, in order
 * @returns {any[]}
 */
export declare function partsFor(prepared: PreparedClause, has: (name: string) => boolean, names: CaptureNames, origins?: any[] | null): any[];
/**
 * The captures of the binding tests of a condition, which its simplified
 * form can lose where a production declares them.
 * @param {any} node
 * @param {Set<string>} [tested]
 * @returns {Set<string>}
 */
export declare function bindingTests50(node: any, tested?: Set<string>): Set<string>;
/**
 * A prepared clause simplified for a production, the same as simplify
 * gives (engine §3.6).
 * @param {PreparedClause} prepared
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {any}
 */
export declare function simplifyFor(prepared: PreparedClause, has: (name: string) => boolean, names: CaptureNames): any;
export type EmissionIndex = {
    fixed: number[];
    carriers: Map<string, number[]>;
    attached: Map<string, number[]>;
};
/**
 * The index of an emission's items, once for each list of items.
 * @param {any[]} items
 * @returns {EmissionIndex}
 */
export declare function emissionIndex(items: any[]): EmissionIndex;
/**
 * The indexes of the emission items that a production keeps, in order:
 * those whose carrier it has, and those with none (engine §3.6).
 * @param {any[]} items
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {number[]}
 */
export declare function presentItems(items: any[], has: (name: string) => boolean, names: CaptureNames): number[];
/**
 * The first emission item, in order, whose carrier a production lacks but
 * one of whose attachments it has (engine §9), or -1.
 * @param {any[]} items
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {number}
 */
export declare function strayAttachment(items: any[], has: (name: string) => boolean, names: CaptureNames): number;
/**
 * The captures a clause uses as values or spans, presence tests aside.
 * @param {unknown} node
 * @returns {string[]}
 */
export declare function capturesUsed(node: unknown): string[];
/**
 * The captures a clause mentions at all, presence tests included.
 * @param {unknown} node
 * @returns {string[]}
 */
export declare function capturesMentioned(node: unknown): string[];
/**
 * The item captures of an expression: the captures inside flat braces, each
 * with the innermost flat braces around it and the outermost ones (engine
 * §3.5). The production of the alternative reads the outermost braces as
 * one symbol, so the check of item conditions places them among its
 * captures. A chain holds no capture, which the reader makes sure of, so a
 * capture inside a chain's braces is not listed.
 * @param {any} expr
 * @returns {Map<string, {braces: any, outer: any}>} name to its innermost
 *   and outermost flat braces
 */
export declare function itemCaptures(expr: any): Map<string, {
    braces: any;
    outer: any;
}>;
/**
 * The sequences of captures that the productions of an expression read, as
 * `captureSequences` lists them, with each pair of flat braces that the
 * production reads as the braces node itself. The item captures inside the
 * braces stay out, as in every production. The check of item conditions
 * compares the place of the braces with the places of the captures a
 * condition reads (engine §3.6).
 * @param {any} expr
 * @returns {unknown[][]}
 */
export declare function bracesSequences(expr: any): unknown[][];
/**
 * Whether each production completes the braces of some item captures before
 * it starts the braces of others.
 * @param {any} rule
 * @param {string[]} first
 * @param {string[]} second
 * @returns {boolean}
 */
export declare function bracesPrecede(rule: any, first: string[], second: string[]): boolean;
/**
 * Why the item captures of a definition cannot be read (engine §3.6, §9),
 * or null. Only a condition reads an item capture. In each alternative
 * whose item captures it reads, such a condition reads the item captures
 * of one pair of braces, no `$`, and no capture that a production binds
 * after those braces. A pattern comparison names no item capture. Like
 * any condition, an item condition must apply to some production: here a
 * production of its braces' helper, with the captures that the enclosing
 * production binds before the braces.
 * @param {any} rule
 * @param {(clause: unknown) => boolean} waits whether a clause waits for
 *   the value of a constant
 * @param {Iterable<{kind: "a clause" | "condition" | "%emits", clause: any, names: string[]}>} [clauses]
 * @returns {string | null}
 */
export declare function itemCaptureProblem(rule: any, waits: (clause: unknown) => boolean, clauses?: Iterable<{
    kind: "a clause" | "condition" | "%emits";
    clause: any;
    names: string[];
}>): string | null;
/**
 * The captures of each production of an alternative, name to its place in
 * the order that the production reads them, with `$` at -1 (engine §3.5).
 * @param {any} alternative
 * @returns {Map<string, number>[]}
 */
export declare function alternativeCaptures(alternative: any): Map<string, number>[];
export type CaptureNode = {
    parent: CaptureNode | null;
    name: string;
    length: number;
    children: Map<string, CaptureNode> | null;
};
/**
 * A sequence of capture names, as a node of a trie of all the sequences
 * of one expression: one node for each distinct sequence, which shares its
 * prefix with the sequences it extends.
 * @typedef {{parent: CaptureNode | null, name: string, length: number, children: Map<string, CaptureNode> | null}} CaptureNode
 */
/**
 * The distinct sequences of captures that the productions of an expression
 * read, each in the order read (engine §3.2, §3.5): a choice gives each
 * branch's, an `&` each subsequence's, a plain optional none or its
 * content's, and braces and an elidable optional none. Productions that
 * read the same names in the same order are one sequence. Gates do not
 * matter, since they drop whole alternatives.
 *
 * The sequences are nodes of a trie, so that extending one by a capture
 * costs one step and two equal sequences are one node. A copy of each
 * growing prefix would cost the square of a sequence's length.
 * @param {any} expr
 * @returns {string[][]}
 */
export declare function captureSequences(expr: any): string[][];
/**
 * The captures that some production of an expression reads after a
 * capture of the same name (engine §3.5, §9), found from the structure
 * alone: two captures are read by one production exactly when they stand
 * in different items of one sequence or one &, since each item is read in
 * any of its expansions. So no production is listed. A choice's branches
 * never meet. Braces isolate item captures. An elidable optional exports only its terminator capture.
 * @param {any} expr
 * @returns {{capture: string}[]}
 */
export declare function duplicateCaptures(expr: any): {
    capture: string;
}[];
/**
 * The terminal at the head of an elidable optional's expression, or null
 * when the expression has no such head (engine §3.8, §9): a `ref` whose
 * name begins with a capital, or a declared parameter before expansion.
 * Only `=`, `≠`, and `tags` tests unwrap, after selecting the first `seq` item.
 * @param {any} expr
 * @returns {any}
 */
export declare function elidableHead(expr: any): any;
/** @param {object} rule */
export declare const deferredRecipeProblem: (rule: object) => string | undefined;
/** @param {object} rule @returns {string | undefined} */
export declare const deferredEmissionProblem: (rule: object) => string | undefined;
export type CaptureWitness = {
    count: number;
    names: any;
    key: any;
    mask?: number;
    present?: Set<string>;
};
/** @param {any} rule @param {any} alternative @returns {Map<string,number>[]} */
export declare function validationCaptures(rule: any, alternative: any): Map<string, number>[];
/**
 * Why a definition, a rule's alternatives with its own clauses, cannot be
 * read (engine §9), or null. The DOM's shape must already be checked. The
 * checks that simplification decides skip a clause that holds a constant
 * without its value.
 * @param {any} rule
 * @param {boolean} [deferEmission] slot checks precede absent-carrier pruning
 * @param {any[]} [templateConditions] per condition, its form as its
 *   template writes it, where it held a parameter (engine §3.6)
 * @returns {string | null}
 */
export declare function definitionProblem(rule: any, deferEmission?: boolean, templateConditions?: any[]): string | null;
/**
 * An emission item's attachment captures, before and after it, in order.
 * @param {any} item
 * @returns {string[]}
 */
export declare function attachmentsOf(item: any): string[];
export type TermType = "string" | "strings" | "tags" | "span" | "pattern" | "set" | "any" | "emitted" | "condition" | "forest";
export type ConstantTypes = (name: string) => TermType;
/**
 * The kind of sets joined by ∪, ∩ or ∖, or why they cannot be joined: each
 * is a set, and all whose kind is known have one kind. A constant whose
 * type is not known yet fits any set.
 * @param {TermType[]} types
 * @param {string} operator
 * @returns {{type: TermType} | {problem: string}}
 */
export declare function joinedType(types: TermType[], operator: string): {
    type: TermType;
} | {
    problem: string;
};
/**
 * Why a comparison's two sides do not fit its comparator, or null. A side
 * of type `any` fits, and the loader checks it again (engine §9).
 * @param {string} op
 * @param {TermType} left
 * @param {TermType} right
 * @returns {string | null}
 */
export declare function comparisonProblem(op: string, left: TermType, right: TermType): string | null;
/**
 * Why a term of type `type` cannot stand where `expected` is needed, or
 * null. A set of open kind takes the kind it is given, and a constant of
 * unknown type fits.
 * @param {TermType} type
 * @param {"string" | "tags" | "pattern"} expected
 * @returns {string | null}
 */
export declare function expectedProblem(type: TermType, expected: "string" | "tags" | "pattern"): string | null;
export type TypeFault = {
    problem: string;
    node: any;
};
/**
 * A disagreement of types, and the smallest construct that holds it.
 * @typedef {{problem: string, node: any}} TypeFault
 */
/**
 * The type of a term, or why its parts do not agree (engine §10), with the
 * smallest construct whose parts disagree. The term's shape must already
 * be checked. `constants` gives the type of each constant.
 * @param {any} term
 * @param {ConstantTypes} [constants]
 * @returns {{type: TermType} | TypeFault}
 */
export declare function termType(term: any, constants?: ConstantTypes): {
    type: TermType;
} | TypeFault;
/**
 * Why a condition's terms do not agree in type, with the smallest
 * construct that disagrees, or null (engine §10).
 * @param {any} condition
 * @param {ConstantTypes} [constants]
 * @returns {TypeFault | null}
 */
export declare function conditionTypeFault(condition: any, constants?: ConstantTypes): TypeFault | null;
/**
 * Why a condition's terms do not agree in type, or null (engine §10).
 * @param {any} condition
 * @returns {string | null}
 */
export declare function conditionTypeProblem(condition: any): string | null;
/**
 * Why a rule's terms and conditions do not agree in type, with the
 * construct at fault, or null.
 * @param {any} rule
 * @param {ConstantTypes} [constants]
 * @returns {TypeFault | null}
 */
export declare function ruleTypeFault(rule: any, constants?: ConstantTypes): TypeFault | null;
/**
 * The tested symbols of an expression, in the order written.
 * @param {any} expr
 * @returns {{test: string, value: any, expr: any}[]}
 */
export declare function testsIn(expr: any): {
    test: string;
    value: any;
    expr: any;
}[];
/**
 * The type of a constant's value, or why it cannot be one (engine §2,
 * §10): a string, a set of strings or a tag set. A redefinition keeps the
 * constant's type, which gives `∅` its kind, so its value can be of open
 * kind.
 * @param {any} value
 * @param {boolean} redefine
 * @param {ConstantTypes} [constants]
 * @returns {{type: TermType} | TypeFault}
 */
export declare function constantValueType(value: any, redefine: boolean, constants?: ConstantTypes): {
    type: TermType;
} | TypeFault;
/**
 * The first part of a term that is not closed (engine §10), or null: a
 * capture, a guarded term, or a call of anything but split and ngrams. The
 * shape of the term need not be checked.
 * @param {unknown} term
 * @returns {any}
 */
export declare function openPart(term: unknown): any;
/**
 * The references to constants in a term, a condition, a rule or any part
 * of a DOM, in the order written.
 * @param {unknown} node
 * @returns {import("./types.js").ConstantTerm[]}
 */
export declare function constantsIn(node: unknown): import("./types.js").ConstantTerm[];
/** @param {any[]} conditions @returns {string|null} */
export declare function inputConditionsProblem(conditions: any[]): string | null;
