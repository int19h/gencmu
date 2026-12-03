// Qualify a producer forest against one resolution of its exposed edges.
// All roots share one ranking, including roots that end at different gaps.

/** @typedef {import("./types.js").Item} Item */
/** @typedef {import("./types.js").Edge} Edge */
/** @typedef {{before:bigint,first:bigint,last:bigint,after:bigint}} Offers */
/** @typedef {{machine:import("./boundary.js").BoundaryRecords,left:bigint,right:(gap:number)=>bigint,
 * physical:(at:number)=>bigint,scan:(edge:Edge)=>bigint,charge:()=>void}} UnitResolution */

/** @internal
 * @param {Item[]} roots the roots in the restoration and ranked helper views
 * @param {import("./ranked-admission.js").RankedAdmission|null} admission one fresh index over the entire chart
 * @param {UnitResolution} resolution
 */
export function qualifyUnitRoots(roots, admission, resolution) {
  const {machine, left, right, physical, scan, charge} = resolution;
  const choices = new Map();
  const groups = new Map();
  const copies = new Map();
  /** @type {Map<Item,Error>} */
  const faults = new Map();
  /** @type {{item:Item,copy:Item,offers:Offers}[]} */
  const work = [];
  /** @param {Offers} offers */
  const keyOf = offers => [offers.before, offers.first, offers.last, offers.after].join("/");

  /** @param {Item} item @param {Offers} offers @returns {Item} */
  function view(item, offers) {
    let variants = copies.get(item);
    if (!variants) copies.set(item, variants = new Map());
    const key = keyOf(offers);
    if (variants.has(key)) return variants.get(key);
    charge();
    const copy = Object.setPrototypeOf({...item}, Object.getPrototypeOf(item));
    Object.defineProperty(copy, "edges", {value:[]});
    variants.set(key, copy);
    work.push({item, copy, offers});
    return copy;
  }

  /** @param {Item} item @param {Item} copy @param {Offers} offers */
  function eligible(item, copy, {before, first, last, after}) {
    const record = item.boundary;
    if (!record) return true;
    let fault;
    /** @param {bigint} bits @param {string} direction @param {bigint} offers */
    const meets = (bits,direction,offers) => machine.meet(bits,offers,direction,true,() => {},
      error => { fault ??= error; }) !== null;
    const accepted = record.empty ? meets(record.end,"p",before) && meets(record.end,"f",after)
      : meets(record.start,"p",before) && meets(record.end,"f",after) &&
        meets(record.start,"f",first | record.first) && meets(record.end,"p",last | record.last);
    if (accepted && fault) faults.set(copy,fault);
    return accepted;
  }

  /** @param {Item} parent @param {Edge} edge @param {Offers} offers @returns {Edge} */
  function qualifyEdge(parent, edge, offers) {
    if (!("previous" in edge)) return edge;
    const previous = edge.previous;
    const child = edge.kind === "complete" ? edge.child : null;
    const childFirst = child?.boundary?.first ?? (edge.kind === "scan" ? scan(edge) : 0n);
    const name = parent.complete && !parent.production.helper ? machine.names.get(parent.production.lhs) ?? 0n : 0n;
    const first = offers.first | name, last = offers.last | name;
    const emptyPrefix = previous.origin === previous.end, emptyChild = previous.end === parent.end;
    // A positive sibling supplies the adjacent read. Empty siblings preserve
    // the enclosing names at the same gap.
    const prefixOffers = emptyChild ? {...offers, first, last} : {
      before:offers.before, first:emptyPrefix ? 0n : first, last:0n, after:childFirst | (emptyPrefix ? first : 0n),
    };
    const prefix = view(previous, prefixOffers);
    if (edge.kind === "scan") return {...edge, previous:prefix};
    const before = emptyPrefix ? offers.before : (previous.boundary?.last ?? 0n) | (emptyChild ? last : 0n);
    return {...edge, previous:prefix, child:view(edge.child, {before, first:emptyPrefix ? first : 0n, last, after:offers.after})};
  }

  /** @param {any[]} group @param {Offers} offers */
  function qualifyGroup(group, offers) {
    let variants = groups.get(group);
    if (!variants) groups.set(group, variants = new Map());
    const key = keyOf(offers);
    if (variants.has(key)) return variants.get(key);
    const peers = new Map();
    for (const peer of group) {
      charge();
      // Keep the original open record for the dominance test.
      peers.set(peer, {...peer, edge:qualifyEdge(peer.item, peer.edge, offers)});
    }
    const qualified = {peers, group:[...peers.values()]};
    variants.set(key, qualified);
    return qualified;
  }

  const result = roots.map(root => view(root, {
    before:left | physical(root.origin - 1), first:0n, last:0n, after:right(root.end) | physical(root.end),
  }));
  for (const {item, copy, offers} of work) {
    if (!eligible(item, copy, offers)) continue;
    for (const [index,edge] of item.edges.entries()) {
      charge();
      const choice = admission?.at.get(item)?.get(index);
      const group = choice && qualifyGroup(choice.group, offers);
      const peer = group?.peers.get(choice.candidate);
      if (peer) {
        let at = choices.get(copy);
        if (!at) choices.set(copy, at = new Map());
        at.set(copy.edges.length, {candidate:peer, group:group.group});
      }
      const next = peer?.edge ?? qualifyEdge(item, edge, offers);
      if (admission?.forest) admission.forest.rawIndices.set(next, admission.forest.rawIndices.get(edge) ?? index);
      copy.edges.push(next);
    }
  }
  if (faults.size) proveUnitFaults(result,work.map(state => state.copy),faults,charge);
  if (admission) admission.at = choices;
  return result;
}

/**
 * A fault at an exposed lexical edge needs a finite proof of that edge.
 * Propagate finite prefix support through the qualified forest, then walk
 * only its supported edges. A fault-free run needs no support pass here.
 * @param {Item[]} roots @param {Item[]} items @param {Map<Item,Error>} faults @param {()=>void} charge
 */
function proveUnitFaults(roots, items, faults, charge) {
  const ready = new Set(), waiters = new Map(), supported = new Map();
  /** @param {Item} parent @param {Edge} edge */
  function deliver(parent,edge) {
    let edges = supported.get(parent);
    if (!edges) supported.set(parent, edges = []);
    edges.push(edge);
    ready.add(parent);
  }
  for (const parent of items) for (const edge of parent.edges) {
    charge();
    if (!("previous" in edge)) {
      deliver(parent,edge);
      continue;
    }
    const parts = edge.kind === "complete" ? [edge.previous,edge.child] : [edge.previous];
    const pending = {parent,edge,remaining:parts.length};
    for (const part of parts) {
      let list = waiters.get(part);
      if (!list) waiters.set(part,list = []);
      list.push(pending);
    }
  }
  for (const item of ready) for (const pending of waiters.get(item) ?? []) {
    charge();
    if (--pending.remaining === 0) deliver(pending.parent,pending.edge);
  }
  const reached = new Set(roots.filter(root => ready.has(root)));
  for (const item of reached) {
    charge();
    const fault = faults.get(item);
    if (fault) throw fault;
    for (const edge of supported.get(item) ?? []) {
      if ("previous" in edge) reached.add(edge.previous);
      if (edge.kind === "complete") reached.add(edge.child);
    }
  }
}
