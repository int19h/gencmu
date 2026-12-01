export type DocumentValidation = {
    document?: string;
    unicode?: import("../unicode.js").UnicodeTable;
    stitched?: boolean;
};
/**
 * @param {any} node
 * @param {any} fail
 * @param {any} pattern
 */
export declare function validateOrigin50(node: any, fail: any, pattern: any): void;
/**
 * @param {any} node
 * @param {any} fail
 */
export declare function validatePatternChildren50(node: any, fail: any): void;
/** @param {any} document */
export declare function documentFault50(document: any): (/** @type {any} */ node: any, /** @type {any} */ description: any) => never;
/**
 * @param {any} root
 * @param {any} fail
 * @param {any} owner
 * @param {any} category
 */
export declare function withOwner50(root: any, fail: any, owner: any, category: any, checkMembers?: boolean): (/** @type {any} */ node: any, /** @type {any} */ message: any) => any;
/**
 * @param {{ closed?: boolean, query?: boolean, bindings?: Iterable<string>, slot?: string }} [configuration]
 * @param {any} root
 * @param {any} fail
 */
export declare function validateBindings50(root: any, fail: any, configuration?: {
    closed?: boolean;
    query?: boolean;
    bindings?: Iterable<string>;
    slot?: string;
}): void;
/**
 * @param {any} argument
 * @param {any} fail
 */
export declare function validateArgument50(argument: any, fail: any): void;
/**
 * @param {any} method
 * @param {any} fail
 */
export declare function validateQuery50(method: any, fail: any): any;
export declare const elidableForm50 = "an elidable optional starts with an ungrouped user terminal or parameter and can bind only its sole terminator";
/**
 * @param {any} size
 * @param {any} node
 * @param {any} fail
 */
export declare function validateSubsetSize50(size: any, node: any, fail: any): void;
/** @param {any} body */
export declare function captureSlots50(body: any): any;
export type BodyContext50 = {
    blocked: boolean;
    chain: boolean;
    whole: boolean;
    query?: boolean;
    routes?: boolean;
};
/**
 * The routes of a body: each binds a name at most once, and each has one
 * primary or every route has none. The walk checks them after the body.
 * @param {any} body
 * @param {any} fail
 */
export declare function validateRoutes50(body: any, fail: any): void;
/**
 * @param {any} pattern
 * @param {any} fail
 */
export declare function validateExactPattern50(pattern: any, fail: any, { origin }?: {
    origin?: boolean | undefined;
}): void;
/**
 * @param {any} entries
 * @param {any} fail
 */
export declare function validateBag50(entries: any, fail: any): void;
/**
 * @param {any} rule
 * @param {any} slots
 * @param {any} fail
 */
export declare function validateDefinitionNames50(rule: any, slots: any, fail: any): void;
/**
 * Runs a check with the emptiness of the final values of the constants of
 * a stage, which the stage computes.
 * @template T
 * @param {(node: any) => boolean} emptiness
 * @param {() => T} check
 * @returns {T}
 */
export declare function withConstantEmptiness50<T>(emptiness: (node: any) => boolean, check: () => T): T;
/**
 * Whether a set operation needs none of its operands, because an operand
 * makes it empty: an operand of an intersection, or the left operand of a
 * difference. Simplification then removes the reads of the other operands
 * (docs/engine.md §3.6). The result is "empty" for a known empty operand.
 * It is "deferred" where the answer needs the value of a constant, which
 * waits until the stage knows that value (docs/engine.md, "Errors"). It is
 * null otherwise.
 * @param {any} node
 * @returns {"empty" | "deferred" | null}
 */
export declare function emptyOperation50(node: any): "empty" | "deferred" | null;
/**
 * @param {any} rule
 * @param {any} alternative
 * @param {any} slots
 * @param {any} fail
 * @param {any} afterTerms
 */
export declare function validateDefinitionExpansion50(rule: any, alternative: any, slots: any, fail: any, check: typeof validateClosedTypes | undefined, afterTerms: any): void;
/**
 * @param {any} rule
 * @param {any} fail
 */
export declare function validateDefinitionBoundaries50(rule: any, fail: any): void;
/**
 * @param {any} condition
 * @param {any} slots
 */
export declare function conditionApplies50(condition: any, slots: any): boolean;
/**
 * @param {any} rule
 * @param {any} slots
 * @param {any} fail
 */
export declare function validateDefinitionConditions50(rule: any, slots: any, fail: any, check?: typeof validateClosedTypes): void;
/**
 * @param {any} productions
 * @param {any} nullable
 * @param {any} fail
 */
export declare function validateDefinitionNullability50(productions: any, nullable: any, fail: any): void;
/**
 * The type of the first argument of a method, by the table of the closed
 * check, or undefined for a method that the table does not hold.
 * @param {string} name
 * @returns {string | undefined}
 */
export declare function methodArgument(name: string): string | undefined;
/**
 * The receiver kinds of a method, by the table of the closed check, or
 * undefined for a method that the table does not hold.
 * @param {string} name
 * @returns {any[] | undefined}
 */
export declare function methodReceivers(name: string): any[] | undefined;
/**
 * The type faults of a clause or a term that the walk can tell from its
 * written operands and the capture slots of its alternative: each faulty
 * operation with the diagnostic that it gives where it runs.
 * @param {any} root
 * @param {{slots?: Map<string, boolean>, truth?: boolean, nodeTerm?: boolean, hiddenKeys?: Set<string>, hiddenStrings?: Set<string>, constantType?: (name: string) => any}} options
 * @returns {Map<any, string>}
 */
export declare function typeFaults50(root: any, options: {
    slots?: Map<string, boolean>;
    truth?: boolean;
    nodeTerm?: boolean;
    hiddenKeys?: Set<string>;
    hiddenStrings?: Set<string>;
    constantType?: (name: string) => any;
}): Map<any, string>;
/**
 * The capture slots that every alternative of a rule shares: a name whose
 * slot is a list on one alternative and a node on another has none.
 * @param {Map<string, boolean>[]} slots
 * @returns {{shared: Map<string, boolean>, mixed: Set<string>}}
 */
export declare function sharedSlots50(slots: Map<string, boolean>[]): {
    shared: Map<string, boolean>;
    mixed: Set<string>;
};
/**
 * @param {any} root
 * @param {any} fail
 * @param {any} [options]
 */
declare function validateClosedTypes(root: any, fail: any, { closed, slots, truth, forwarding, message, nodeTerm, hiddenKeys, hiddenStrings, boundary, whole, slot, faults, constantType }?: any): void;
/**
 * @param {any} category
 * @param {any} declaration
 * @param {any} fail
 * @param {any} unicode
 * @param {any} emptyDelimiters
 */
export declare function validateDeclarationShape50(category: any, declaration: any, fail: any, unicode: any, emptyDelimiters?: any): void;
/**
 * @param {DocumentValidation} [configuration]
 * @param {any} dom
 */
export declare function validateDocumentShape50(dom: any, configuration?: DocumentValidation): void;
/**
 * Whether a declaration is a %features directive, whose checks wait until
 * stitching shows that it survives.
 * @param {string} category
 * @param {any} declaration
 */
export declare function featureDirective(category: string, declaration: any): boolean;
/**
 * @param {DocumentValidation} [configuration]
 * @param {any} dom
 */
export declare function validateDocumentDefinitions50(dom: any, configuration?: DocumentValidation): void;
/**
 * @param {DocumentValidation} [configuration]
 * @param {any} dom
 */
export declare function validateDocumentDepth50(dom: any, configuration?: DocumentValidation): void;
/**
 * The checks of the conditions of a %features declaration that survives
 * stitching: no named capture, and the closed operand types
 * (docs/engine.md §13: only surviving stage definitions undergo validation).
 * @param {any} declaration the DOM 50 directive
 * @param {string} document
 * @param {any} unicode
 */
export declare function validateFeatureDeclaration50(declaration: any, document: string, unicode: any): void;
/**
 * @param {DocumentValidation} [configuration]
 * @param {any} dom
 */
export declare function validateDocument50(dom: any, configuration?: DocumentValidation): any;
export {};
