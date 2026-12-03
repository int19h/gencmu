/**
 * @import {DerivationRule, Edge, Item} from "./types.js"
 * @import {QueryProof, QueryProofStep} from "./eligible.js"
 */
import type { DerivationRule, Edge, Item } from "./types.js";
import type { QueryProof, QueryProofStep } from "./eligible.js";
/**
 * A completed proof and its dot prefixes, in order. Copies of the same
 * subproof on different edges receive separate occurrences.
 * @param {QueryProof} proof
 * @param {boolean} [rootOnly] when the caller reads root facts only
 * @returns {DerivationRule}
 */
export declare function witnessDerivation(proof: QueryProof, rootOnly?: boolean): DerivationRule;
export declare const WITNESS_WORK_LIMIT: unique symbol;
export declare class WitnessWork {
    left: number;
    constructor();
    spend(units?: number): void;
}
export type WitnessProof = QueryProof & {
    previous: WitnessProof | null;
    child: WitnessProof | null;
    actions: number | bigint;
    id: number;
    prefix: number;
};
export type ItemStates = {
    proofs: Map<string, WitnessProof>;
    users: Link[];
    prefixes: Map<number, number>;
};
export type Link = {
    item: Item;
    edge: Edge;
    ordinal: number;
    out: ItemStates;
    before: ItemStates | null;
    child: ItemStates | null;
};
export type ActionKey = ["read", string, number] | ["close", number, number, number];
/**
 * One forest has one written target, so its target ordinal is constant.
 * @param {WitnessProof} left @param {WitnessProof} right @param {WitnessWork} work
 */
export declare function compareWitnesses(left: WitnessProof, right: WitnessProof, work: WitnessWork): number;
/**
 * Merge newly distinguished proofs into the pending error order.
 * @param {WitnessProof[]} proofs @param {WitnessWork} work
 */
export declare function witnessQueue(proofs: WitnessProof[], work: WitnessWork): {
    /** @param {WitnessProof} proof */
    add(proof: WitnessProof): void;
    /** @returns {WitnessProof|undefined} */
    next(): WitnessProof | undefined;
};
/**
 * Relax eligible proof states to a fixed point. A prefix keeps the earlier
 * dotted items that can affect written priority. A completed child only
 * lends its eligibility states to the caller. For a proof-sensitive reader,
 * keep distinct traces so that no observation can be lost by relaxation.
 * @param {Item[]} roots @param {QueryProofStep} step @param {boolean} errorFree
 * @param {WitnessWork} work @param {boolean} [traces]
 * @returns {WitnessProof[]}
 */
export declare function witnessProofs(roots: Item[], step: QueryProofStep, errorFree: boolean, work: WitnessWork, traces?: boolean): WitnessProof[];
