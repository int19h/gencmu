import { GencmuError } from "./errors.js";
/** The reader and use site of a lowered expression parameter. */
export declare const PARAMETER_READERS50: WeakMap<object, any>;
/** A closed expression whose reader needs the template's bound values. */
export declare const PARAMETER_TRUTHS50: WeakMap<object, any>;
/** @type {WeakMap<object,{document:string,at:number[]|undefined}>} */
export declare const ARGUMENT_SOURCE50: WeakMap<object, {
    document: string;
    at: number[] | undefined;
}>;
/** @param {any} root @param {string} document @param {number[]|undefined} at */
export declare function markArgumentSource50(root: any, document: string, at: number[] | undefined): void;
/** An expression operand and the call that supplied its template argument. */
export declare const EXPRESSION_ARGUMENTS50: WeakMap<object, any>;
/** The formal whose actual supplied an operand inside a marked expression. */
export declare const FORWARDED_EXPRESSION50: WeakMap<object, any>;
/**
 * Find the operand that gave an expression error its location.
 * @param {any} root @param {GencmuError} error @param {any} [origin]
 */
export declare function argumentErrorOrigin50(root: any, error: GencmuError, origin?: any): {
    instance: any;
    index: any;
    operandPath: string[];
} | null;
/** @param {any} root @param {string[]} path */
export declare function argumentOperand50(root: any, path: string[]): {
    from?: undefined;
    site?: undefined;
} | {
    from: any;
    site?: undefined;
} | {
    from?: undefined;
    site: {
        document: string;
        at: number[] | undefined;
    } | undefined;
};
/** @param {any} arg @param {boolean} format50 */
export declare function isBodyArgument(arg: any, format50: boolean): boolean;
/** @param {string} param @param {string} template */
export declare function expressionArgumentMessage(param: string, template: string): string;
/**
 * @param {string} reason
 * @param {{document:string, at:number[]}} actual
 * @param {{document:string, at:number[]}} use
 * @param {{document:string, at:number[]}} call
 * @param {string} instance
 */
export declare function templateArgumentError50(reason: string, actual: {
    document: string;
    at: number[];
}, use: {
    document: string;
    at: number[];
}, call: {
    document: string;
    at: number[];
}, instance: string): GencmuError;
/** @param {any} node @returns {string[]} */
export declare function sourceKeys(node: any): string[];
/** @param {any} root @returns {boolean} */
export declare function hasUnresolved(root: any): boolean;
/** @param {any} expr @returns {any} */
export declare function argumentOfExpression(expr: any): any;
/** The declaration namespace of a rule record. @param {any} rule */
export declare function templateDeclaration(rule: any): "alias" | "exact" | "family" | "rule";
/**
 * Bind a pattern parameter in its written position. An actual keeps its
 * category until this read, and the use supplies the node decorations.
 * @param {any} actual @param {any} use
 * @param {() => any} children @param {(message:string)=>any} fail
 * @param {boolean} [endpoint]
 */
export declare function bindPatternArgument(actual: any, use: any, children: () => any, fail: (message: string) => any, endpoint?: boolean): any;
/**
 * A test uses the prefix of its atom. Only an undecorated node atom, or a
 * tag test inside a value test, can sit inside a test.
 * @param {any} test @param {(message:string)=>any} fail
 */
export declare function bindPatternTest(test: any, fail: (message: string) => any): any;
/** @param {any} value @param {((source:any,target:any)=>void)|null} [copyLocation] @param {Set<string>} [patterns] @returns {any} */
export declare function normalizeArgument(value: any, copyLocation?: ((source: any, target: any) => void) | null, patterns?: Set<string>): any;
/** @param {any} root @returns {boolean} */
export declare function argumentReadsCapture(root: any): boolean;
/** @param {any} root @param {Set<string>} patterns @returns {boolean} */
export declare function patternTerm(root: any, patterns: Set<string>): boolean;
/** @param {any[]} definitions @returns {Set<string>} */
export declare function patternConstantNames(definitions: any[]): Set<string>;
/** A named target argument retains each alternative and its writer position.
 * @param {any} argument
 * @returns {any[]}
 */
export declare function argumentTargets(argument: any): any[];
/**
 * A positional target can name only the edge in the method's direction.
 * @param {string} method @param {any} target
 * @returns {string|undefined}
 */
export declare function markerTargetProblem(method: string, target: any): string | undefined;
