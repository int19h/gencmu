export { hasUnresolved, argumentOfExpression, normalizeArgument } from "./template-nodes.js";
/** @param {any} n @param {any} unicode @returns {string} */
export declare function canonicalArgument(n: any, unicode: any): string;
/** @param {any} n @param {any} unicode @param {string} [parent] @returns {string} */
export declare function templateBodyText(n: any, unicode: any, parent?: string): string;
/** @param {any[]} documents @param {any} unicode @param {{call:any,document:string}} [trial] @returns {any} */
export declare function expandTemplates(documents: any[], unicode: any, trial?: {
    call: any;
    document: string;
}): any;
/** @param {any} grammar @returns {{templates:any[],instances:any[]}} */
export declare function templateAudit(grammar: any): {
    templates: any[];
    instances: any[];
};
