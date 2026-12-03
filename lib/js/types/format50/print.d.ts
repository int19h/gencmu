/**
 * The canonical spelling of an expression.
 * @param {any} node
 * @param {any} unicode
 * @returns {any}
 */
export declare function printExpression(node: any, unicode: any): any;
/**
 * The canonical spelling of a template call of format 50.
 * @param {any} call a call record of a DOM 50
 * @param {any} unicode
 */
export declare function printCall(call: any, unicode: any): string;
/** @param {any} n @param {any} unicode @returns {string} */
export declare function canonicalArgument(n: any, unicode: any): string;
/** @param {any} n @param {any} unicode @param {string} [parent] @returns {string} */
export declare function templateBodyText(n: any, unicode: any, parent?: string): string;
