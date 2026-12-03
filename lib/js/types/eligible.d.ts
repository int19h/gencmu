import type { Edge, Item } from "./types.js";
import type { Chart } from "./earley.js";
export type QueryProofState = {
    raw: number;
    rawPermits: number;
    eligible: number;
    permits: number;
};
export type QueryProof = {
    item: Item;
    edge: Edge;
    previous: QueryProof | null;
    child: QueryProof | null;
    state: QueryProofState;
    size: number;
};
export type QueryProofStep = (item: Item, edge: Edge, previous: QueryProof | null, child: QueryProof | null, spend: () => void) => QueryProofState;
/**
 * The two eligibility channels for one producing edge. Each value is zero
 * for no proof, 1 for clean, or 2 for carried blame.
 * @typedef {{raw:number, rawPermits:number, eligible:number, permits:number}} QueryProofState
 */
/**
 * A finite proof of a dotted item. The state belongs to this edge and
 * this pair of child proofs, even when the chart packs other alternatives.
 * @typedef {{item:Item, edge:Edge, previous:QueryProof|null, child:QueryProof|null, state:QueryProofState, size:number}} QueryProof
 */
/** @typedef {(item:Item, edge:Edge, previous:QueryProof|null, child:QueryProof|null, spend:()=>void)=>QueryProofState} QueryProofStep */
/**
 * The completed items of the queried rule with an eligible proof tree in
 * the chart (engine §4). An omission is an advance over the
 * empty helper of an elidable optional at its position p. It is forbidden
 * where the prefix that the proof tree holds fixed can go on and read the
 * optional as written:
 *
 * - Where the optional has a constituent Y, the prefix is the item before Y
 *   in the same proof tree. The omission is forbidden when the chart advances
 *   that item over Y to some p' ≥ p, and the item so made advances over the
 *   optional's nonempty alternative.
 * - Otherwise the prefix is the item before the optional, and the omission
 *   is forbidden when the chart advances that item over the nonempty
 *   alternative.
 *
 * The chart is the whole recognition of the query, before any filtering,
 * so an attempt that never completes the rule can forbid an omission.
 *
 * Each item has two states, computed together to the least fixpoint: it has
 * an eligible proof tree (E), and an eligible proof tree that permits
 * the optional after it to be empty (P). P follows the proof tree,
 * so a permitted omission never combines with another proof tree's prefix.
 * @param {Chart} chart
 * @param {Item[]} witnesses
 * @param {boolean} [errorFree]
 * @param {(step:QueryProofStep)=>void} [retain] receives the eligibility step for a concrete proof
 * @returns {Item[]}
 */
export declare function eligibleWitnesses(chart: Chart, witnesses: Item[], errorFree?: boolean, retain?: (step: QueryProofStep) => void): Item[];
