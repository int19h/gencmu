export type OwnerRoute = {
    /**
     * the position of the symbol that binds a name, or that completes `$`; -1 where the entry frame has the binding; undefined where this owner never has it
     */
    at: (name: string) => number | undefined;
    /**
     * whether the alternative binds the name in flat braces
     */
    listed: (name: string) => boolean;
    /**
     * whether some owner on the route binds the name
     */
    present?: (name: string) => boolean;
    /**
     * whether no outer owner can decide the clause
     */
    decides?: boolean;
    production: any;
};
/**
 * One route through an alternative, as the production of one owner reads it.
 * @typedef {object} OwnerRoute
 * @property {(name: string) => number | undefined} at the position of the symbol that binds a name, or that completes `$`; -1 where the entry frame has the binding; undefined where this owner never has it
 * @property {(name: string) => boolean} listed whether the alternative binds the name in flat braces
 * @property {(name: string) => boolean} [present] whether some owner on the route binds the name
 * @property {boolean} [decides] whether no outer owner can decide the clause
 * @property {any} production
 */
/**
 * The names whose binding tests a clause has in one alternative. The
 * alternatives of a rule share the clause, so the test of a list can name a
 * capture that this alternative binds outside its flat braces.
 * @param {any} clause
 * @param {(name: string) => boolean} listed whether the alternative binds a name in flat braces
 * @returns {Set<string>}
 */
export declare function testedBindings(clause: any, listed: (name: string) => boolean): Set<string>;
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
