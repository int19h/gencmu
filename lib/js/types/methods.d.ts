export declare const SPAN_METHODS: Set<string>;
export declare const QUERY_METHODS: Set<string>;
export declare const INPUT_STRINGS: Set<string>;
export declare const TARGET_METHODS: Set<string>;
export type Reach = {
    all: boolean;
    keys: Set<string>;
};
/**
 * The condition of the bridge that stands for a closed part whose early
 * evaluation failed: the recognizer raises that failure where the condition
 * reaches the part, as a short circuit asks (docs/engine.md, "Load and
 * specialization"). Its argument names the part. It stands only in a
 * document of the bridge.
 */
export declare const NATIVE_FAILS = "native50:fails";
/**
 * The failures of format 50 that a pending call or a splice raises where a
 * caller enters it. Recognition returns such a failure to the callers that
 * request the entry (docs/engine.md, "4.2 Boundary obligations").
 * @type {WeakSet<object>}
 */
export declare const ENTRY_FAULTS50: WeakSet<object>;
/**
 * Whether a unit admits a shared clause of its owner in format 50
 * (docs/engine.md, "3.6 Clauses"). A unit is an alternative with the ranked
 * options on its path, each given by the slots that it declares. Without a
 * path, a clause that the options decide gives true. A clause with no mark
 * runs on every unit.
 * @param {any} condition
 * @param {Map<string, boolean>[]} [path]
 * @returns {boolean}
 */
export declare function admitsClause50(condition: any, path?: Map<string, boolean>[]): boolean;
/**
 * Whether a lowered shared clause belongs to an alternative. A clause with
 * no owner belongs to every alternative.
 * @param {any} condition
 * @param {any} alternative
 * @returns {boolean}
 */
export declare function ownsCondition(condition: any, alternative: any): boolean;
/**
 * The shared clauses of an alternative. In format 50, these are the clauses
 * of its owner that a unit of the alternative can admit. Each reader that applies the
 * scope of one alternative selects its clauses here. The array is the same
 * for each call, because clauses that share their array are prepared once.
 * @param {any[]} conditions
 * @param {any} alternative
 * @param {boolean} [whole] whether to leave out the clauses that only a
 *   ranked option admits
 * @returns {any[]}
 */
export declare function ownConditions(conditions: any[], alternative: any, whole?: boolean): any[];
/**
 * The number of the written condition of each condition of a statement
 * (docs/engine.md, "4.2 Boundary obligations"). One written condition of
 * format 50 can give no lowered part, or two or more.
 * @param {any[]} conditions
 * @returns {number[]}
 */
export declare function writtenNumbers(conditions: any[]): number[];
/**
 * The string of a constant version of format 50 that waits for the
 * invocation, which the grammar holds until specialization gives the
 * actual literal (bridge.js, stagedPlaceholder).
 */
export declare const STAGED_STRING50 = "\uE000";
/**
 * The written place of a lowered condition or tag term of format 50, which
 * a fault that recognition finds in it names, such as the form of a
 * neighbour guard (grammar.js, addRuleProduction).
 * @type {WeakMap<object, [number, number]>}
 */
export declare const WRITTEN_AT50: WeakMap<object, [number, number]>;
export type TemplateFlow50 = {
    from: string;
    to: string;
    document: string;
    at: [number, number];
    argument: string | null;
};
/** @typedef {{from:string, to:string, document:string, at:[number, number], argument:string|null}} TemplateFlow50 */
/** @type {WeakMap<object, TemplateFlow50[]>} */
export declare const TEMPLATE_FLOW50: WeakMap<object, TemplateFlow50[]>;
/**
 * Notes the written place of a lowered record, unless the record has one.
 * @template T
 * @param {any} written
 * @param {T} lowered
 * @returns {T}
 */
export declare function withWrittenAt50<T>(written: any, lowered: T): T;
/** The bridge's natives that the record check admits only in its documents. */
export declare const BRIDGE_NATIVES: Set<string>;
export declare const METHODS: Set<string>;
/**
 * Structural signatures do not read operand types or stage bindings (engine §9).
 * @param {unknown} name
 * @param {any} receiver
 * @param {any} args
 * @param {boolean} [recipe]
 * @returns {string | null}
 */
export declare function methodShapeProblem(name: unknown, receiver: any, args: any, recipe?: boolean): string | null;
/**
 * @param {string} name
 * @param {any} receiver
 * @param {any[]} args
 * @param {string} type
 * @param {string[]} argumentTypes
 * @param {boolean} [recipe]
 * @returns {string | null}
 */
export declare function methodProblem(name: string, receiver: any, args: any[], type: string, argumentTypes: string[], recipe?: boolean): string | null;
/** @param {string} name @returns {string} */
export declare function methodType(name: string): string;
