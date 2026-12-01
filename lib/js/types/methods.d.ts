export declare const SPAN_METHODS: Set<string>;
export declare const QUERY_METHODS: Set<string>;
export declare const INPUT_STRINGS: Set<string>;
export declare const TARGET_METHODS: Set<string>;
/**
 * The condition of the bridge that stands for a closed part whose early
 * evaluation failed: the recognizer raises that failure where the condition
 * reaches the part, as a short circuit asks (docs/engine.md, "Static
 * evaluation"). Its argument names the part. It stands only in a document
 * of the bridge.
 */
export declare const NATIVE_FAILS = "native50:fails";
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
