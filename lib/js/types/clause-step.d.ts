export type OwnerRoute = {
    /**
     * the position of the symbol that binds a name, or that completes `$`; -1 where the entry frame has the binding; undefined where this owner never has it
     */
    at: (name: string) => number | undefined;
    /**
     * whether some owner on the route binds the name
     */
    present?: (name: string) => boolean;
    production: any;
};
/**
 * One route through an alternative, as the production of one owner reads it.
 * @typedef {object} OwnerRoute
 * @property {(name: string) => number | undefined} at the position of the symbol that binds a name, or that completes `$`; -1 where the entry frame has the binding; undefined where this owner never has it
 * @property {(name: string) => boolean} [present] whether some owner on the route binds the name
 * @property {any} production
 */
/**
 * The position whose advance makes a condition ready, with -1 for the
 * prediction. The answer is null where this owner does not run the condition,
 * because the route lacks a capture that it reads or because another owner
 * has it.
 * @param {any} condition the condition as the route leaves it
 * @param {Iterable<string>} reads the names that it reads
 * @param {OwnerRoute} route
 * @param {any} [written] the clause of format 50 before the route decided any part of it
 * @returns {number | null}
 */
export declare function conditionStep(condition: any, reads: Iterable<string>, route: OwnerRoute, written?: any): number | null;
/**
 * The position that ends the last list which the parts of a clause that run
 * once wait for, or -1. They wait for the list of each universal predicate
 * that the clause reaches on the route, whatever the answer of its visits is.
 * @param {Map<string, any> | undefined} after the lists, each with the parts that decide whether the clause reaches its predicate
 * @param {OwnerRoute} route
 * @returns {number}
 */
export declare function awaitedAt(after: Map<string, any> | undefined, { at, present, production }: OwnerRoute): number;
