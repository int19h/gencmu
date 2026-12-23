/** @param {any} body @returns {{body:any, mode:string, problem?:string}} */
export declare function queryBody(body: any): {
    body: any;
    mode: string;
    problem?: string;
};
/** @param {any} body @returns {any | null} */
export declare function queryCapture(body: any): any | null;
/** @param {any} body @returns {string} */
export declare function queryIdentity(body: any): string;
/** @param {any} body @returns {string[]} */
export declare function queryReferences(body: any): string[];
/** The `parse` of a query term, below each filter of its forest. @param {any} term @returns {any} */
export declare function queryOf(term: any): any;
/** @param {any} lowered @param {any} body @returns {string} */
export declare function bodyTarget(lowered: any, body: any): string;
