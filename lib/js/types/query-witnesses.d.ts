/**
 * @import {DerivationRule, Item} from "./types.js"
 * @import {QueryProof, QueryProofStep} from "./eligible.js"
 */
import type { DerivationRule, Item } from "./types.js";
import type { QueryProof, QueryProofStep } from "./eligible.js";
/**
 * A completed proof and its dot prefixes, in order. Copies of the same
 * subproof on different edges receive separate occurrences.
 * @param {QueryProof} proof
 * @returns {DerivationRule}
 */
export declare function witnessDerivation(proof: QueryProof): DerivationRule;
/**
 * Expand the eligible edges of a query when a predicate demands a proof.
 * The shared prefixes have their own E/P states. A cycle needs a further
 * summary before the traversal can claim that it visited all proofs.
 * @param {Item[]} roots
 * @param {QueryProofStep} step
 * @param {boolean} errorFree
 * @returns {{proofs:QueryProof[], incomplete:"cycle"|"work"|null}}
 */
export declare function witnessProofs(roots: Item[], step: QueryProofStep, errorFree: boolean): {
    proofs: QueryProof[];
    incomplete: "cycle" | "work" | null;
};
