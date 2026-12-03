export { canonicalArgument, templateBodyText } from "./format50/print.js";
export { hasUnresolved, argumentOfExpression, normalizeArgument } from "./template-nodes.js";
/**
 * The nominal category a reached selector requires from its argument.
 * @param {any} arg @param {string} param @param {string} method
 * @param {{has:(name:string)=>boolean}} families @param {any} unicode
 */
export declare function templateTargetProblem50(arg: any, param: string, method: string, families: {
    has: (name: string) => boolean;
}, unicode: any): string | null;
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
