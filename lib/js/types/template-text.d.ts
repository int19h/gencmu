/** @param {any} n @param {any} unicode @param {boolean} [inner] whether other text can follow the operand @returns {string} */
export declare function canonicalArgument(n: any, unicode: any, inner?: boolean): string;
/** @param {any} n @param {any} unicode @param {string} [parent] @returns {string} */
export declare function templateBodyText(n: any, unicode: any, parent?: string): string;
/**
 * The canonical spelling of an expression. It names an instance, so no text
 * can hold a position, and a record with no spelling is an error.
 * @param {any} node
 * @param {any} unicode
 * @returns {any}
 */
export declare function printExpression(node: any, unicode: any): any;
