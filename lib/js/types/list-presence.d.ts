export type TestedLists = {
    /**
     * the bit of each tested list
     */
    bits: Map<string, bigint>;
    /**
     * the lists that no clause tests under a negation
     */
    rises: bigint;
    /**
     * the lists that every clause tests under a negation
     */
    falls: bigint;
};
export type ProductionLists = {
    /**
     * at each dot, the bits of the bindings that the production completes there
     */
    own: bigint[];
    /**
     * the first position whose helper can bind the list
     */
    from: Map<string, number>;
    /**
     * the last position whose helper can bind the list
     */
    reach: Map<string, number>;
    /**
     * whether the route ends with this production. No later step can test its bits, and a caller numbers its own lists. So the completed item publishes only its tags, which can depend on the bits and are part of its identity in their place
     */
    settles: boolean;
};
export type ListBits = TestedLists & ProductionLists;
/**
 * The names of the lists whose presence a clause tests.
 * @param {any} clause
 * @returns {Set<string>}
 */
export declare function listedNames(clause: any): Set<string>;
/**
 * Whether a clause needs all the visits of a list. A constant can take the
 * test of a list out of a clause, so its mark also names the lists of the
 * written clause.
 * @param {any} clause
 * @returns {boolean}
 */
export declare function awaitsList(clause: any): boolean;
/**
 * The lists that the clauses of an alternative test.
 * @param {any[]} conditions
 * @param {any[]} terms
 * @param {{has(name: string): boolean}} lists the names of the lists of the alternative
 * @returns {TestedLists | null} null where the clauses test no list
 */
export declare function testedLists(conditions: any[], terms: any[], lists: {
    has(name: string): boolean;
}): TestedLists | null;
/**
 * Whether each later test of a list that holds for the lower proof holds for
 * the higher proof too (docs/engine.md, "6.1 Ranked admission before ranking").
 * @param {TestedLists | undefined} tested
 * @param {bigint} higher
 * @param {bigint} lower
 * @returns {boolean}
 */
export declare function listsDominate(tested: TestedLists | undefined, higher: bigint, lower: bigint): boolean;
/**
 * What is known of a name where no production decides the test of a list.
 * @param {(name: string) => boolean} has
 * @returns {(name: string, list?: boolean) => any}
 */
export declare function openLists(has: (name: string) => boolean): (name: string, list?: boolean) => any;
/**
 * What a production knows of a name before recognition, as simplify asks
 * (dom.js). The test of a list that a helper can bind stays undecided.
 * @param {(name: string) => boolean} has
 * @param {any} production
 * @returns {(name: string, list?: boolean) => any}
 */
export declare function listPresence(has: (name: string) => boolean, production: any): (name: string, list?: boolean) => any;
/**
 * The position at which the tests of lists in a condition are ready: the
 * last helper that can bind one of them.
 * @param {any} condition
 * @param {any} production
 * @returns {number}
 */
export declare function listsReadyAt(condition: any, production: any): number;
/**
 * The lists that the helpers before a dot can bind, with those that can
 * bind before the production starts.
 * @param {any} production
 * @param {number} dot
 * @param {Set<string> | undefined} outer
 * @returns {Set<string> | undefined}
 */
export declare function listsBefore(production: any, dot: number, outer: Set<string> | undefined): Set<string> | undefined;
/**
 * The bits of an item of the chart, or of a frame.
 * @param {any} item
 * @returns {bigint}
 */
export declare function listsOf50(item: any): bigint;
/**
 * The bits of an item after a step.
 * @param {ListBits} lists
 * @param {number} dot the dot of the item
 * @param {any} previous the item before the step
 * @param {any} child the completed item of the step
 * @returns {bigint}
 */
export declare function listsAfter(lists: ListBits, dot: number, previous: any, child: any): bigint;
