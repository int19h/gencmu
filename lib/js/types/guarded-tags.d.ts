/** @param {any} term @returns {{node:any,atom:any,negated:boolean}[]} */
export declare function neighbourGuards(term: any): {
    node: any;
    atom: any;
    negated: boolean;
}[];
/**
 * The first neighbour guard of a tag term that is not one optionally
 * negated atom on $ (engine §3.7).
 * @param {any} term
 * @returns {{problem:string,node:any,guard:any}|null}
 */
export declare function neighbourGuardFormProblem(term: any): {
    problem: string;
    node: any;
    guard: any;
} | null;
/** @param {any} term @returns {{problem:string,node:any}|null} */
export declare function neighbourGuardProblem(term: any): {
    problem: string;
    node: any;
} | null;
/**
 * @param {any} term
 * @param {{nonliteral?: (guarded: any) => any}} [options] a consequent that
 *   is not a literal tag set takes the term that this gives, in each
 *   variant where its guard holds
 * @returns {{tags:any,conditions:any[]}[]}
 */
export declare function guardedTagVariants(term: any, options?: {
    nonliteral?: (guarded: any) => any;
}): {
    tags: any;
    conditions: any[];
}[];
