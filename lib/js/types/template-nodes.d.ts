/** @param {any} node @returns {string[]} */
export declare function sourceKeys(node: any): string[];
/** @param {any} root @returns {boolean} */
export declare function hasUnresolved(root: any): boolean;
/** @param {any} expr @returns {any} */
export declare function argumentOfExpression(expr: any): any;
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
