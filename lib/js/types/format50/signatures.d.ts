export declare const methods50: Map<string, {
    min: number;
    max: number;
}>;
/**
 * @param {any} name
 * @param {any} unicode
 */
export declare function validProperty50(name: any, unicode: any): boolean;
/** The comparisons whose operands need one type, a list or key sets. */
export declare const COMPARED: Set<string>;
/**
 * The fault of a comparison or a sum on the possible types of its operands
 * (docs/engine.md, "Static evaluation"): each combination of the known
 * types must fit the signature. One type that fits and another that does
 * not is a fault. An unknown type takes no part.
 * @param {string} op
 * @param {Set<string>} left
 * @param {Set<string>} right
 * @returns {string | undefined}
 */
export declare function comparisonFault(op: string, left: Set<string>, right: Set<string>): string | undefined;
