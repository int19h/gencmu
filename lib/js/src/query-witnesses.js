/**
 * @import {DerivationRule, Item} from "./types.js"
 * @import {QueryProof, QueryProofStep} from "./eligible.js"
 */

/**
 * A completed proof and its dot prefixes, in order. Copies of the same
 * subproof on different edges receive separate occurrences.
 * @param {QueryProof} proof
 * @returns {DerivationRule}
 */
export function witnessDerivation(proof) {
  /** @param {QueryProof} part @returns {DerivationRule} */
  const node = ({item}) => ({item,production:item.production,children:[],start:item.origin,end:item.end});
  const root = node(proof);
  const pending = [{proof,node:root}];
  while (pending.length) {
    const frame = /** @type {{proof:QueryProof,node:DerivationRule}} */ (pending.pop());
    /** @type {Item[]} */
    const prefixes = [];
    frame.node.prefixes = prefixes;
    for (let link = /** @type {QueryProof|null} */ (frame.proof); link; link = link.previous) {
      const {item,edge,child} = link;
      prefixes[item.dot] = item;
      if (edge.kind === "scan" || edge.kind === "restore") {
        frame.node.children[edge.kind === "restore" ? 0 : item.dot - 1] = {
          read:{kind:"read",token:edge.token,terminal:edge.terminal},start:edge.token,end:edge.token + 1,
        };
      }
      if (child) {
        const next = node(child);
        frame.node.children[item.dot - 1] = next;
        pending.push({proof:child,node:next});
      }
    }
  }
  return root;
}

const PROOF_WORK_LIMIT = 131072;

/**
 * Expand the eligible edges of a query when a predicate demands a proof.
 * The shared prefixes have their own E/P states. A cycle needs a further
 * summary before the traversal can claim that it visited all proofs.
 * @param {Item[]} roots
 * @param {QueryProofStep} step
 * @param {boolean} errorFree
 * @returns {{proofs:QueryProof[], incomplete:"cycle"|"work"|null}}
 */
export function witnessProofs(roots, step, errorFree) {
  /** @type {Map<Item,QueryProof[]>} */
  const made = new Map();
  const active = new Set();
  let budget = PROOF_WORK_LIMIT;
  let cyclic = false;
  /** @param {Item} item */
  const frame = item => ({item,edges:item.edges,index:0,proofs:/** @type {QueryProof[]} */ ([])});
  for (const root of roots) {
    if (made.has(root)) continue;
    const pending = [frame(root)];
    active.add(root);
    while (pending.length) {
      if (--budget < 0) return {proofs:[],incomplete:"work"};
      const here = pending[pending.length - 1], edge = here.edges[here.index];
      if (!edge) {
        made.set(here.item,here.proofs);
        active.delete(here.item);
        pending.pop();
        continue;
      }
      const before = "previous" in edge ? edge.previous : null;
      const child = edge.kind === "complete" ? edge.child : null;
      const missing = before && !made.has(before) ? before : child && !made.has(child) ? child : null;
      if (missing) {
        if (active.has(missing)) {
          cyclic = true;
          here.index++;
        } else {
          pending.push(frame(missing));
          active.add(missing);
        }
        continue;
      }
      here.index++;
      const prefixes = before ? made.get(before) ?? [] : [null];
      const children = child ? made.get(child) ?? [] : [null];
      for (const previous of prefixes) for (const completed of children) {
        if (--budget < 0) return {proofs:[],incomplete:"work"};
        const state = step(here.item,edge,previous,completed);
        if (!state.raw && !state.eligible) continue;
        const size = 1 + (previous?.size ?? 0) + (completed?.size ?? 0);
        if (size > PROOF_WORK_LIMIT) return {proofs:[],incomplete:"work"};
        here.proofs.push({item:here.item,edge,previous,child:completed,state,size});
      }
    }
  }
  /** @type {QueryProof[]} */
  const proofs = [];
  let materialized = PROOF_WORK_LIMIT;
  for (const root of roots) for (const proof of made.get(root) ?? []) {
    if (errorFree ? proof.state.eligible !== 1 : proof.state.eligible === 0) continue;
    if ((materialized -= proof.size) < 0) return {proofs:[],incomplete:"work"};
    proofs.push(proof);
  }
  return {proofs,incomplete:cyclic ? "cycle" : null};
}
