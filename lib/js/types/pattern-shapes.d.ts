/** Source positions of pattern operands and tag requirements. */
export declare const patternLocations: WeakMap<object, any>;
/** A reached structural read needs one more observation in the chart. */
export declare class StructuralPlanRequest extends Error {
}
/** @param {any} source @param {any} target */
export declare function copyPatternLocation(source: any, target: any): void;
/**
 * @param {any} root
 * @param {{name?:(name:string)=>boolean, terminal?:(name:string)=>boolean, test?:(test:any)=>string|null, depth?:number, deferDepth?:boolean}} [inspect]
 * @returns {string|null}
 */
export declare function layeredPatternProblem(root: any, inspect?: {
    name?: (name: string) => boolean;
    terminal?: (name: string) => boolean;
    test?: (test: any) => string | null;
    depth?: number;
    deferDepth?: boolean;
}): string | null;
/**
 * @param {any} root
 * @param {(term:any)=>string} term
 * @param {boolean} [literal]
 * @returns {string}
 */
export declare function layeredPatternText(root: any, term: (term: any) => string, literal?: boolean): string;
