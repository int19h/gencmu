import { queryReferences } from "./query-forms.js";
import { RANGE_ORIGINS50, WRITTEN_AT50 } from "./methods.js";
import {neighbourGuards,neighbourGuardProblem} from "./guarded-tags.js";
// Complete-tree neighbours, represented by finite records (engine §4.2).
import { BOUNDARY_METHODS, boundaryAtoms, clauseChildren, expressionChildren, productionClauses } from "./clause-walk.js";

export {BOUNDARY_METHODS,boundaryAtoms} from "./clause-walk.js";
/** @type {WeakMap<object, any>} */
export const boundaryLocations = new WeakMap();
/** Preserve positions when constants or patterns copy a clause.
 * @param {object} from @param {object} to */
export function copyBoundaryLocation(from,to) {
  const location = boundaryLocations.get(from);
  if (location) boundaryLocations.set(to,location);
  // The written place of a lowered record of format 50 (methods.js).
  const range = RANGE_ORIGINS50.get(from);
  if (range) RANGE_ORIGINS50.set(to, range);
  const written = WRITTEN_AT50.get(from);
  if (written && !WRITTEN_AT50.has(to)) WRITTEN_AT50.set(to,written);
}
/** @param {any} rule @returns {{problem:string,node:any}|null} */
export function boundaryProblem(rule) {
  const allowed = new Set();
  for (const condition of rule.conditions) {
    const atoms = boundaryAtoms(condition);
    if (atoms.length > 1) return {problem:"a condition item accepts only one boundary atom",node:atoms[1]};
    if (!atoms.length) continue;
    const atom = atoms[0];
    allowed.add(atom);
    const receiver = atom.receiver.capture;
    if (typeof receiver === "string" && receiver !== "") {
      const pending = [condition];
      while (pending.length) {
        const part = pending.pop();
        const capture = part?.capture ?? part?.captured;
        if (typeof capture === "string" && capture !== receiver) return {problem:"a boundary condition with a captured receiver reads only that capture",node:atom};
        for (const child of clauseChildren(part)) pending.push(child);
      }
    }
  }
  for (const term of [rule.tags,...rule.alternatives.map((/** @type {any} */ alternative)=>alternative.tags)]) {
    const problem=neighbourGuardProblem(term);
    if (problem) return problem;
    for (const {atom} of neighbourGuards(term)) allowed.add(atom);
  }
  for (const item of rule.emit?.items ?? []) for (const atom of boundaryAtoms(item.tags)) allowed.add(atom);
  // Include bodies, tests, and recipes as forbidden surfaces too.
  const pending = [rule];
  while (pending.length) {
    const part = pending.pop();
    if (!part || typeof part !== "object") continue;
    if (BOUNDARY_METHODS.has(part.method) && !allowed.has(part)) return {problem:"a boundary atom stands only in conditions or guarded tag terms",node:part};
    for (const child of Object.values(part)) if (child && typeof child === "object") pending.push(child);
  }
  return null;
}

/**
 * The rules and the terminals that body references reach from some roots,
 * independently of gates and conditions.
 * @param {any} grammar
 * @param {string[]} roots
 */
export function bodyReach(grammar, roots) {
  const rules = new Set(), terminals = new Set(), pending = [...roots];
  while (pending.length) {
    const name = /** @type {string} */ (pending.pop());
    if (/^[A-Z]/.test(name)) { terminals.add(name); continue; }
    if (rules.has(name)) continue;
    rules.add(name);
    for (const alternative of grammar.rules.get(name)?.alternatives ?? []) {
      const stack = [alternative.expr];
      while (stack.length) {
        const expr = stack.pop();
        if (expr.ref) {
          if (/^[A-Z]/.test(expr.ref)) terminals.add(expr.ref);
          else if (!expr.ref.startsWith("_")) pending.push(expr.ref);
        }
        for (const child of expressionChildren(expr)) stack.push(child);
      }
    }
  }
  return {rules,terminals};
}

/**
 * The boundary atoms and the query targets of the clauses of a grammar.
 * @param {any} grammar
 */
export function boundaryClauses(grammar) {
  const queries = [], atoms = [], seen = new Set();
  for (const rule of grammar.rules.values()) for (const alternative of rule.alternatives) {
    const clauses = alternative.clauses;
    if (seen.has(clauses)) {
      for (const atom of boundaryAtoms(alternative.tags)) atoms.push({rule:rule.name,alternative,atom});
      const pending = [alternative.tags];
      while (pending.length) {
        const part = pending.pop();
        if (part?.method === "parse") for (const target of queryReferences(part.args[0].body)) queries.push({rule:rule.name,alternative,target});
        for (const child of clauseChildren(part)) pending.push(child);
      }
      continue;
    }
    seen.add(clauses);
    for (const atom of boundaryAtoms([clauses.conditions,clauses.emit,clauses.tags,alternative.tags])) atoms.push({rule:rule.name,alternative,atom});
    const pending = [clauses,alternative.tags];
    while (pending.length) {
      const part = pending.pop();
      if (part?.method === "parse") for (const target of queryReferences(part.args[0].body)) queries.push({rule:rule.name,alternative,target});
      for (const child of clauseChildren(part)) pending.push(child);
    }
  }
  return {queries,atoms};
}

/** Body reachability, independently of gates and conditions. @param {any} grammar */
export function boundaryReachability(grammar) {
  /** @param {string[]} roots */
  const reach = roots => bodyReach(grammar, roots);
  const {queries,atoms} = boundaryClauses(grammar);
  // Grammars with no atoms need no boundary reachability or query closure.
  // In particular, do not build one transitive closure per nested query.
  if (!atoms.length) {
    const empty = {rules:new Set(),terminals:new Set()};
    return {text:empty,all:empty,queries:[],atoms:[]};
  }
  const text = reach(["text"]), all = reach(["text",...queries.map(query => query.target)]);
  return {text,all,queries:queries.map(query => ({...query,reached:reach([query.target])})),atoms};
}

/** @type {WeakMap<BoundaryRecord,{plain:BoundaryRecord,tests:{row: BoundaryRecord | null, fits: boolean}[]}>} */
const silentBoundaries50 = new WeakMap();

/**
 * Keep the boundary contexts in which this silent reading wins. Every
 * test describes a competitor on the same exterior proof.
 * @internal
 * @param {BoundaryRecords} machine @param {BoundaryRecord} record
 * @param {{row: BoundaryRecord | null, fits: boolean}[]} tests @returns {BoundaryRecord | null}
 */
export function guardSilentBoundary50(machine,record,tests) {
  const own = silentBoundaries50.get(record);
  const plain = own?.plain ?? record;
  const pending = new Map();
  for (const {row,fits} of [...own?.tests ?? [],...tests]) {
    if (row === null || row === plain) {
      if (fits !== (row !== null)) return null;
      continue;
    }
    if (pending.has(row) && pending.get(row) !== fits) return null;
    pending.set(row,fits);
  }
  if (!pending.size) return plain;
  const ordered = [...pending].sort(([a],[b]) => a.id - b.id);
  return internSilentBoundary50(machine,plain,ordered.map(([row,fits]) => ({row,fits})));
}

/** @param {BoundaryRecords} machine @param {BoundaryRecord} plain @param {{row: BoundaryRecord | null, fits: boolean}[]} tests */
function internSilentBoundary50(machine,plain,tests) {
  const key = `s/${plain.id}/${tests.map(({row,fits}) => `${row?.id}/${fits}`).join("/")}`;
  let guarded = machine.records.get(key);
  if (!guarded) {
    guarded = {...plain,id:machine.records.size};
    machine.records.set(key,guarded);
    silentBoundaries50.set(guarded,{plain,tests});
  }
  return guarded;
}

/** @internal @param {BoundaryRecord} record */
export function hasSilentBoundaryTests50(record) {
  return silentBoundaries50.has(record);
}

/** @param {BoundaryRecord} record */
function plainBoundary50(record) {
  return silentBoundaries50.get(record)?.plain ?? record;
}

/**
 * Use the same boundary operation on the real return and its peers.
 * A peer sees the adjoining constituent's actual offers and obligations.
 * @param {BoundaryRecords} machine @param {BoundaryRecord | null} result
 * @param {BoundaryRecord} record @param {(row:BoundaryRecord)=>BoundaryRecord|null} transform
 */
function moveSilentBoundary50(machine,result,record,transform) {
  const tests = silentBoundaries50.get(record)?.tests;
  return result && tests ? guardSilentBoundary50(machine,result,
    tests.map(({row,fits}) => ({row:row && transform(row),fits}))) : result;
}

// BigInt sets have no fixed maximum width. A literal carries only direction,
// target, and sign. Source information lives outside records for diagnostics.
/** @typedef {{bit:bigint,direction:string,target:bigint,positive:boolean}} BoundaryLiteral */
/** @typedef {{id:number,empty:boolean,start:bigint,first:bigint,end:bigint,last:bigint}} BoundaryRecord */
export class BoundaryRecords {
  /** @param {any[]} productions */
  constructor(productions) {
    this.names = new Map();
    this.forward = 0n;
    this.backward = 0n;
    /** @type {Map<bigint,BoundaryLiteral>} */
    this.literals = new Map();
    /** @type {Map<string,BoundaryLiteral>} */
    this.literalKeys = new Map();
    /** @type {Map<string,BoundaryRecord>} */
    this.records = new Map();
    this.empty = this.intern(true,0n,0n,0n,0n);
    const seen = new Set();
    for (const production of productions) for (const {condition} of [...production.conditions, ...production.rankedConditions ?? []]) {
      if (seen.has(condition)) continue;
      seen.add(condition);
      for (const atom of boundaryAtoms(condition)) this.demand(atom);
    }
  }
  /** @param {string} name */
  name(name) {
    let bit = this.names.get(name);
    if (bit === undefined) this.names.set(name,bit = 1n << BigInt(this.names.size));
    return bit;
  }
  /** @param {any} atom */
  demand(atom) {
    const mask = atom.args.reduce((/** @type {bigint} */ bits,/** @type {any} */ arg) => bits | this.name(arg.rule ?? arg.terminal),0n);
    if (atom.method === "followed-by") this.forward |= mask;
    else this.backward |= mask;
  }
  /** @param {any} atom @param {boolean} positive */
  literal(atom,positive) {
    const direction = atom.method === "followed-by" ? "f" : "p";
    const target = atom.args.reduce((/** @type {bigint} */ bits,/** @type {any} */ arg) => bits | this.name(arg.rule ?? arg.terminal),0n);
    const key = `${direction}/${target}/${positive}`;
    let literal = this.literalKeys.get(key);
    if (!literal) {
      literal = {bit:1n << BigInt(this.literals.size),direction,target,positive};
      this.literalKeys.set(key,literal);
      this.literals.set(literal.bit,literal);
    }
    return literal;
  }
  /** @param {boolean} empty @param {bigint} start @param {bigint} first @param {bigint} end @param {bigint} last */
  intern(empty,start,first,end,last) {
    const key = `${empty}/${start}/${first}/${end}/${last}`;
    let record = this.records.get(key);
    if (!record) this.records.set(key,record = {id:this.records.size,empty,start,first,end,last});
    return record;
  }
  /** @param {bigint} literals @param {bigint} offers @param {string} direction @param {boolean} final @param {(literal:any)=>void} fail */
  meet(literals,offers,direction,final,fail) {
    let remaining = literals, failed = false;
    for (let pending = literals; pending; pending &= pending-1n) {
      const literal = /** @type {BoundaryLiteral} */ (this.literals.get(pending & -pending));
      if (literal.direction !== direction) continue;
      const hit = !!(literal.target & offers);
      if (!hit && !final) continue;
      if (hit !== literal.positive) { fail(literal); failed = true; }
      remaining &= ~literal.bit;
    }
    return failed ? null : remaining;
  }
  /** @param {BoundaryRecord} record @param {bigint} bits */
  append(record,bits) {
    if (!bits) return record;
    const plain = this.intern(record.empty,record.start,record.first,record.end|bits,record.last);
    const tests = silentBoundaries50.get(record)?.tests;
    return tests ? internSilentBoundary50(this,plain,tests.map(/** @returns {{row: BoundaryRecord | null, fits: boolean}} */ ({row,fits}) =>
      ({row:row && this.append(row,bits),fits}))) : plain;
  }
  /** @param {string} name @param {boolean} empty */
  leaf(name,empty) {
    const bit = this.names.get(name) ?? 0n;
    return empty ? this.empty : this.intern(false,0n,bit & this.forward,0n,bit & this.backward);
  }
  /** @param {BoundaryRecord} prefix @param {BoundaryRecord} child @param {(literal:any)=>void} fail */
  advance(prefix,child,fail) {
    const before = plainBoundary50(prefix), after = plainBoundary50(child);
    let result = advancePlain50(this,before,after,fail);
    result = moveSilentBoundary50(this,result,prefix,/** @returns {BoundaryRecord | null} */ row => this.advance(row,after,() => {}));
    return moveSilentBoundary50(this,result,child,/** @returns {BoundaryRecord | null} */ row => this.advance(before,row,() => {}));
  }
  /** @param {BoundaryRecord} record @param {string|null} name @param {bigint} backward @param {bigint} forward @param {(literal:any)=>void} fail */
  complete(record,name,backward,forward,fail) {
    const result = completePlain50(this,plainBoundary50(record),name,backward,forward,fail);
    return moveSilentBoundary50(this,result,record,/** @returns {BoundaryRecord | null} */ row => this.complete(row,name,backward,forward,() => {}));
  }
  /** @param {BoundaryRecord} record @param {(literal:any)=>void} fail */
  accepts(record,fail = () => {}) {
    let accepted = true;
    for (let pending = record.start|record.end; pending; pending &= pending-1n) {
      const literal = /** @type {BoundaryLiteral} */ (this.literals.get(pending & -pending));
      if (literal.positive) { fail(literal); accepted = false; }
    }
    if (!accepted) return false;
    for (const {row,fits} of silentBoundaries50.get(record)?.tests ?? []) {
      if (!!(row && this.accepts(row)) !== fits) return false;
    }
    return true;
  }
  /** The option's facts after qualification, without the prefix's facts.
   * @param {BoundaryRecord} prefix @param {BoundaryRecord} child @returns {BoundaryRecord|null} */
  open(prefix,child) {
    if (silentBoundaries50.has(prefix) || silentBoundaries50.has(child)) return this.advance(prefix,child,() => {});
    if (child.empty) {
      const end = prefix.empty ? child.end : this.meet(child.end,prefix.last,"p",false,() => {});
      return end === null ? null : this.intern(true,0n,0n,end,0n);
    }
    return prefix.empty ? child : this.intern(false,0n,0n,child.end,child.last);
  }
}

/** @param {BoundaryRecords} machine @param {BoundaryRecord} prefix @param {BoundaryRecord} child @param {(literal:any)=>void} fail */
function advancePlain50(machine,prefix,child,fail) {
  if (child.empty) {
    if (prefix.empty) return machine.append(prefix,child.end);
    // Rule 2 meets only the empty child's backward literals. The prefix's
    // own literals must reach the next nonempty constituent unchanged.
    const end = machine.meet(child.end,prefix.last,"p",false,fail);
    return end === null ? null : machine.append(prefix,end);
  }
  if (prefix.empty) {
    const start = machine.meet(prefix.end|child.start,child.first,"f",false,fail);
    return start === null ? null : machine.intern(false,start,child.first,child.end,child.last);
  }
  const middle = prefix.end|child.start;
  const forward = machine.meet(middle,child.first,"f",true,fail);
  const backward = machine.meet(middle,prefix.last,"p",true,fail);
  return forward === null || backward === null ? null : machine.intern(false,prefix.start,prefix.first,child.end,child.last);
}

/** @param {BoundaryRecords} machine @param {BoundaryRecord} record @param {string|null} name
 * @param {bigint} backward @param {bigint} forward @param {(literal:any)=>void} fail */
function completePlain50(machine,record,name,backward,forward,fail) {
  if (record.empty) return machine.append(record,backward|forward);
  const bit = machine.names.get(name) ?? 0n;
  const first = record.first|(bit & machine.forward), last = record.last|(bit & machine.backward);
  const start = machine.meet(record.start,first,"f",false,fail);
  if (start === null) return null;
  const end = machine.meet(record.end,last,"p",false,fail);
  return end === null ? null : machine.intern(false,start|backward,first,end|forward,last);
}

/** A higher proof must preserve every continuation of the lower proof.
 * @param {BoundaryRecord|null} higher @param {BoundaryRecord|null} lower */
export function boundaryDominates(higher,lower) {
  if (higher === null || lower === null) return higher === lower;
  if (silentBoundaries50.has(higher) && higher !== lower) return false;
  return higher.empty === lower.empty && higher.first === lower.first && higher.last === lower.last &&
    (higher.start & ~lower.start) === 0n && (higher.end & ~lower.end) === 0n;
}

/** @type {WeakMap<object,any[]>} */
const cachedAtoms = new WeakMap();
/** @param {any} condition */
export function firstBoundaryAtom(condition) {
  let found = cachedAtoms.get(condition);
  if (!found) cachedAtoms.set(condition,found=boundaryAtoms(condition));
  return found[0];
}
/** @type {WeakMap<any[],BoundaryRecords|null>} */
const machines = new WeakMap();
/** @param {any[]} productions */
export function boundaryMachine(productions) {
  if (!machines.has(productions)) {
    const machine = new BoundaryRecords(productions);
    machines.set(productions,machine.forward || machine.backward ? machine : null);
  }
  return machines.get(productions) ?? null;
}

/** A cached document needs source positions only when it raises an error.
 * @type {WeakMap<object,{document:string,node:object}>} */
export const boundaryDocumentErrors = new WeakMap();
/** @param {any} document @returns {any[]} */
function writtenTreeComparisons(document) {
    const found=[], pending=document.rules.flatMap((/** @type {any} */ rule)=>[rule.conditions,rule.tags,...(rule.alternatives ?? []).map((/** @type {any} */ alt)=>alt.tags)]);
    while(pending.length) {
      const node=pending.pop();
      if(node?.op==='≅' || node?.op==='≇')found.push(node);
      else for (const child of clauseChildren(node)) pending.push(child);
    }
    return found;
}
/** @param {any} dom */
export function needsTreeLocations(dom) {
  return writtenTreeComparisons(dom).some(node=>(typeof node.right?.capture==='string' || node.right?.param) && !boundaryLocations.has(node));
}
/** Recover positions through the same reader as an uncached document.
 * @param {any} dom @param {any} source */
export function restoreBoundaryLocations(dom,source) {
  const compared=writtenTreeComparisons(dom), originalsCompared=writtenTreeComparisons(source);
  if(compared.length===originalsCompared.length)compared.forEach((/** @type {any} */ node,/** @type {number} */ index)=>copyBoundaryLocation(originalsCompared[index],node));
  const collect = (/** @type {any} */ document) => document.rules.flatMap((/** @type {any} */ rule) => boundaryAtoms([
    rule.conditions,rule.tags,...(rule.alternatives ?? []).map((/** @type {any} */ alt)=>alt.tags),rule.emit,
  ]));
  const atoms = collect(dom), originals = collect(source);
  if (atoms.length !== originals.length) return;
  atoms.forEach((/** @type {any} */ atom,/** @type {number} */ index) => {
    const original = originals[index];
    copyBoundaryLocation(original,atom);
    atom.args.forEach((/** @type {any} */ argument,/** @type {number} */ target) => copyBoundaryLocation(original.args[target],argument));
  });
}

/** @type {WeakMap<object,Set<string>>} */
const emissionDemands = new WeakMap();
/** @param {any[]} productions */
export function emissionTargets(productions) {
  let names = emissionDemands.get(productions);
  if (!names) {
    names = new Set(productions.flatMap(p => boundaryAtoms(p.emit).flatMap(a => a.args.map((/** @type {any} */ target) => target.rule ?? target.terminal))));
    emissionDemands.set(productions,names);
  }
  return names;
}
