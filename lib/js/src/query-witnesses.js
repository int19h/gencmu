/**
 * @import {DerivationRule, Edge, Item} from "./types.js"
 * @import {QueryProof, QueryProofStep} from "./eligible.js"
 */

import { compareCodePoints } from "./tags.js";
import { addCount } from "./measures.js";

/**
 * A completed proof and its dot prefixes, in order. Copies of the same
 * subproof on different edges receive separate occurrences.
 * @param {QueryProof} proof
 * @param {boolean} [rootOnly] when the caller reads root facts only
 * @returns {DerivationRule}
 */
export function witnessDerivation(proof,rootOnly = false) {
  /** @param {QueryProof} part @returns {DerivationRule} */
  const node = ({item}) => ({item,production:item.production,children:[],start:item.origin,end:item.end});
  const root = node(proof);
  if (rootOnly) return root;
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
export const WITNESS_WORK_LIMIT = Symbol("query witness work limit");

export class WitnessWork {
  constructor() {
    this.left = PROOF_WORK_LIMIT;
  }

  spend(units = 1) {
    this.left -= units;
    if (this.left < 0) throw WITNESS_WORK_LIMIT;
  }
}

/**
 * @typedef {QueryProof & {previous:WitnessProof|null, child:WitnessProof|null,
 *   actions:number|bigint, id:number, prefix:number}} WitnessProof
 * @typedef {{proofs:Map<string,WitnessProof>, users:Link[], prefixes:Map<number,number>}} ItemStates
 * @typedef {{item:Item, edge:Edge, ordinal:number, out:ItemStates,
 *   before:ItemStates|null, child:ItemStates|null}} Link
 * @typedef {["read",string,number] | ["close",number,number,number]} ActionKey
 */

/**
 * The physical action order includes all closes and uses no ranking profile.
 * Walk the backpointers without copying their action sequences.
 * @param {WitnessProof} proof @param {WitnessWork} work
 * @returns {Generator<ActionKey>}
 */
function* actionsOf(proof,work) {
  /** @type {(WitnessProof|ActionKey)[]} */
  const pending = [proof];
  while (pending.length) {
    work.spend();
    const next = /** @type {WitnessProof|ActionKey} */ (pending.pop());
    if (Array.isArray(next)) {
      yield next;
      continue;
    }
    const {item,edge,previous,child} = next;
    if (item.complete) pending.push(["close",item.production.id,item.origin,item.end]);
    if (edge.kind === "scan" || edge.kind === "restore") pending.push(["read",edge.terminal,edge.token]);
    if (child) pending.push(child);
    if (previous) pending.push(previous);
  }
}

/** @param {WitnessProof} left @param {WitnessProof} right @param {WitnessWork} work */
function compareActions(left,right,work) {
  if (left === right) return 0;
  if (left.actions !== right.actions) return left.actions < right.actions ? -1 : 1;
  const other = actionsOf(right,work);
  for (const a of actionsOf(left,work)) {
    const b = /** @type {ActionKey} */ (other.next().value);
    if (a[0] !== b[0]) return a[0] === "read" ? -1 : 1;
    const order = a[0] === "read" && b[0] === "read"
      ? compareCodePoints(a[1],b[1]) || a[2] - b[2]
      : a[0] === "close" && b[0] === "close" ? a[1] - b[1] || a[2] - b[2] || a[3] - b[3] : 0;
    if (order) return order;
  }
  return 0;
}

/**
 * One forest has one written target, so its target ordinal is constant.
 * @param {WitnessProof} left @param {WitnessProof} right @param {WitnessWork} work
 */
export function compareWitnesses(left,right,work) {
  work.spend();
  return left.item.origin - right.item.origin || left.item.end - right.item.end || compareActions(left,right,work);
}

/**
 * Merge newly distinguished proofs into the pending error order.
 * @param {WitnessProof[]} proofs @param {WitnessWork} work
 */
export function witnessQueue(proofs,work) {
  const heap = proofs.sort((a,b) => compareWitnesses(a,b,work));
  return {
    /** @param {WitnessProof} proof */
    add(proof) {
      let index = heap.length;
      while (index > 0) {
        const parent = Math.floor((index - 1) / 2);
        if (compareWitnesses(heap[parent],proof,work) <= 0) break;
        heap[index] = heap[parent];
        index = parent;
      }
      heap[index] = proof;
    },
    /** @returns {WitnessProof|undefined} */
    next() {
      const first = heap[0], last = heap.pop();
      if (!last || !heap.length) return first;
      let index = 0;
      for (;;) {
        let child = index * 2 + 1;
        if (child >= heap.length) break;
        if (child + 1 < heap.length && compareWitnesses(heap[child+1],heap[child],work) < 0) child++;
        if (compareWitnesses(heap[child],last,work) >= 0) break;
        heap[index] = heap[child];
        index = child;
      }
      heap[index] = last;
      return first;
    },
  };
}

/**
 * Relax eligible proof states to a fixed point. A prefix keeps the earlier
 * dotted items that can affect written priority. A completed child only
 * lends its eligibility states to the caller. For a proof-sensitive reader,
 * keep distinct traces so that no observation can be lost by relaxation.
 * @param {Item[]} roots @param {QueryProofStep} step @param {boolean} errorFree
 * @param {WitnessWork} work @param {boolean} [traces]
 * @returns {WitnessProof[]}
 */
export function witnessProofs(roots,step,errorFree,work,traces = false) {
  /** @type {Map<Item,ItemStates>} */
  const items = new Map();
  /** @type {Set<Link>} */
  const pending = new Set();
  /** @param {Item} item @returns {ItemStates} */
  const statesOf = item => {
    let states = items.get(item);
    if (!states) {
      work.spend();
      states = {proofs:new Map(),users:[],prefixes:new Map()};
      items.set(item,states);
    }
    return states;
  };
  for (const root of roots) statesOf(root);
  // This map's iterator visits the dependencies that statesOf adds below.
  for (const [item,out] of items) {
    let ordinal = 0;
    for (const edge of item.edges) {
      work.spend();
      const before = "previous" in edge ? statesOf(edge.previous) : null;
      const child = edge.kind === "complete" ? statesOf(edge.child) : null;
      const link = {item,edge,ordinal:ordinal++,out,before,child};
      before?.users.push(link);
      if (child !== before) child?.users.push(link);
      if (!before && !child) pending.add(link);
    }
  }

  const spend = () => work.spend();
  let nextPrefix = 1, nextProof = 1;
  for (const link of pending) {
    pending.delete(link);
    work.spend();
    const {item,edge,ordinal,out,before,child} = link;
    // Snapshot any self dependency. A new state schedules another relaxation.
    if (before === out || child === out) work.spend(out.proofs.size);
    const snapshot = before === out || child === out ? [...out.proofs.values()] : [];
    const prefixes = before === out ? snapshot : before?.proofs.values() ?? [null];
    for (const previous of prefixes) {
      const children = child === out ? snapshot : child?.proofs.values() ?? [null];
      for (const completed of children) {
        work.spend();
        let prefix = 0;
        if (!item.complete && !traces) {
          const parent = previous?.prefix ?? 0;
          const saved = out.prefixes.get(parent);
          prefix = saved ?? nextPrefix++;
          if (saved === undefined) out.prefixes.set(parent,prefix);
        }
        const state = step(item,edge,previous,completed,spend);
        if (!state.raw && !state.eligible) continue;
        const key = traces ? `${ordinal}:${previous?.id ?? 0}:${completed?.id ?? 0}`
          : `${prefix}:${state.raw}${state.rawPermits}${state.eligible}${state.permits}`;
        const prior = out.proofs.get(key);
        if (traces && prior) continue;
        const local = Number(edge.kind === "scan" || edge.kind === "restore") + Number(item.complete);
        const actions = addCount(addCount(previous?.actions ?? 0,completed?.actions ?? 0),local);
        const size = Math.min(PROOF_WORK_LIMIT + 1,1 + (previous?.size ?? 0) + (completed?.size ?? 0));
        const proof = {item,edge,previous,child:completed,state,size,actions,id:nextProof,prefix};
        if (prior && compareActions(proof,prior,work) >= 0) continue;
        nextProof++;
        out.proofs.set(key,proof);
        for (const user of out.users) {
          work.spend();
          pending.add(user);
        }
      }
    }
  }

  /** @type {WitnessProof[]} */
  const proofs = [];
  for (const root of roots) {
    /** @type {WitnessProof|undefined} */
    let least;
    for (const proof of statesOf(root).proofs.values()) {
      work.spend();
      if (errorFree ? proof.state.eligible !== 1 : proof.state.eligible === 0) continue;
      if (traces) proofs.push(proof);
      else if (!least || compareActions(proof,least,work) < 0) least = proof;
    }
    if (least) proofs.push(least);
  }
  return proofs;
}
