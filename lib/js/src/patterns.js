import { patternDocuments, patternLocations, patternBindingFaults, copyPatternLocation } from './pattern-shapes.js';
// Finite observations of structural trees (engine §4.1). A helper carries
// a sequence monoid: its relations concatenate without retaining trees.
import { countWork, hooks } from "./testing.js";
import { stringName } from "./tags.js";
import { run } from "./trampoline.js";
import { GencmuError } from "./errors.js";
import { isRefusal } from "./format50/refusals.js";

/** @param {any} test @param {string} input @param {{has:(key:string)=>boolean}} tags @returns {boolean} */
export function leafTest(test, input, tags) {
  if (test.test === "=") return input === test.value.string;
  if (test.test === "≠") return input !== test.value.string;
  for (const requirement of test.requirements) for (const tag of requirement.value.set) {
    if (tags.has(tag) === requirement.negated) return false;
  }
  return true;
}

/**
 * The value of a rule node that a value test of a pattern atom
 * cannot read: its stored value differs from the join of its input, or has
 * no form here (docs/engine.md, "Recognition reads of a rule value"). A
 * test that reads it poisons its bit, and a reader of the bit fails.
 */
export class UnreadValue {
  /** @param {(test: any) => Error} error the error of a test that reads the value */
  constructor(error) {
    this.error = error;
  }
}

/** @internal The selected proof's fields wait until a matching atom needs them. */
export class DeferredPatternFields {
  /** @param {(key:string)=>boolean} has @param {() => string | undefined} value */
  constructor(has, value) {
    this.has = has;
    this.value = value;
  }
}

// A selected read follows one dependency at a time. States and results for
// the other rows remain available for later reads of the same proof.
class PendingPatternRow {
  /** @param {() => any} calculate */
  constructor(calculate) {
    this.calculate = calculate;
  }
}

/** @template T @param {() => T} read @returns {T} */
function readPatternRow(read) {
  const pending = [read];
  for (;;) {
    try {
      const value = pending[pending.length - 1]();
      pending.pop();
      if (!pending.length) return value;
    } catch (error) {
      if (!(error instanceof PendingPatternRow)) throw error;
      pending.push(error.calculate);
    }
  }
}

/**
 * Whether a local node test reads the value of a node that it cannot read.
 * @param {any} pattern
 * @param {any} value
 * @returns {boolean}
 */
function readsUnread(pattern, value) {
  if (!(value instanceof UnreadValue)) return false;
  if (pattern.union || pattern.intersection) return (pattern.union ?? pattern.intersection).some((/** @type {any} */ p) => readsUnread(p, value));
  if (pattern.difference) return pattern.difference.some((/** @type {any} */ p) => readsUnread(p, value));
  if (pattern.test) return pattern.test !== "tags" || readsUnread(pattern.expr, value);
  return false;
}

/**
 * Whether a local node test reads the tags of its node.
 * @param {any} pattern
 * @returns {boolean}
 */
function readsTags(pattern) {
  if (pattern.union || pattern.intersection) return (pattern.union ?? pattern.intersection).some(readsTags);
  if (pattern.difference) return pattern.difference.some(readsTags);
  if (pattern.test) return pattern.test === "tags" || readsTags(pattern.expr);
  return false;
}

/** @param {any} pattern @param {any} leaf */
function hasUnitKey(pattern,leaf) {
  if (!leaf?.unitKey || pattern.test !== "tags" || pattern.expr.terminal !== leaf.terminal) return true;
  const key = pattern.requirements.flatMap((/** @type {any} */ req) =>
    req.negated ? [] : [...req.value.set]).find((/** @type {string} */ tag) => /^[A-Z]/.test(tag));
  return key === undefined || key === leaf.unitKey;
}

/** @typedef {(key:string)=>{family:string,ambiguous:boolean}|null} TerminalResolution50 */

/** @param {any} pattern @param {string|null} name @param {{has:(key:string)=>boolean}} tags @param {any} leaf
 * @param {string|undefined|DeferredPatternFields} [value] @param {TerminalResolution50|null} [resolveTerminal] @returns {boolean} */
export function localNodeMatches(pattern,name,tags,leaf,value=leaf?.value,resolveTerminal = null) {
  if (pattern.union) return pattern.union.some((/** @type {any} */ p)=>localNodeMatches(p,name,tags,leaf,value,resolveTerminal));
  if (pattern.intersection) return pattern.intersection.every((/** @type {any} */ p)=>localNodeMatches(p,name,tags,leaf,value,resolveTerminal));
  if (pattern.difference) return localNodeMatches(pattern.difference[0],name,tags,leaf,value,resolveTerminal) && !localNodeMatches(pattern.difference[1],name,tags,leaf,value,resolveTerminal);
  if (pattern.test) {
    if (resolveTerminal && leaf?.unitKey && pattern.test === "tags" && pattern.expr.terminal === "_" &&
        pattern.requirements.some((/** @type {any} */ req) => !req.negated && [...req.value.set].some(tag => /^[A-Z]/.test(tag)))) return false;
    if (!hasUnitKey(pattern,leaf) || !localNodeMatches(pattern.expr,name,tags,leaf,value,resolveTerminal)) return false;
    const fields = value instanceof DeferredPatternFields ? value : null;
    if (pattern.test === "tags") return leafTest(pattern, "", fields ?? tags);
    const read = value instanceof DeferredPatternFields ? value.value() : value;
    return read !== undefined && leafTest(pattern, read, tags);
  }
  if (pattern.name) return name === pattern.name;
  if (pattern.terminal && leaf) {
    const resolved = resolveTerminal?.(pattern.terminal);
    if (resolved?.ambiguous) {
      const at = pattern.at ?? patternLocations.get(pattern);
      throw new GencmuError("grammar",`ambiguous terminal ${pattern.terminal}: qualify terminal ${pattern.terminal} with its input or unit family`,{line:at?.[0],column:at?.[1]});
    }
    return resolved ? leaf.terminal === resolved.family && leaf.unitKey === pattern.terminal
      : pattern.terminal === "_" || leaf.terminal === pattern.terminal;
  }
  return !!pattern.any && (name !== null || !!leaf);
}

/** @param {any} node @returns {any[]} */
export function patternParts(node) {
  if (Array.isArray(node)) return node;
  if (node.union || node.intersection || node.difference) return node.union ?? node.intersection ?? node.difference;
  if (node.path) return [node.pattern];
  if (node.step) return [node.left, node.right];
  if (node.test) return node.expr ? [node.expr] : [];
  if (node.child) return [node.child];
  if (node.choice) return node.choice.flat();
  return [...(node.children ?? []), ...(node.optional ?? node.repeat ?? []), ...(node.separator ?? [])];
}

/**
 * Inspect substitution before copying values. The cache records the greatest
 * depth already visited for each shared node and flattening context.
 * @param {any} term
 * @param {(name:string, at:[number,number], endpoint?:boolean) => any} constant
 * @returns {{at?:[number,number]}|null}
 */
export function patternDepthProblem(term, constant) {
  const all = {any:true,children:[{siblings:true}]};
  const empty = {difference:[all,all]};
  /** @type {{node:any,depth:number,parent:string,term:boolean,at?:[number,number],endpoint?:boolean}[]} */
  const pending = [{node:term, depth:1, parent:"", term:true, at:undefined}];
  /** @type {WeakMap<object,Map<string,number>>} */
  const seen = new WeakMap();
  while (pending.length) {
    const entry = /** @type {NonNullable<ReturnType<typeof pending.pop>>} */ (pending.pop());
    const {node,depth,parent,at} = entry;
    if (Array.isArray(node)) {
      for (let i=node.length-1;i>=0;i--) pending.push({...entry,node:node[i]});
      continue;
    }
    const bindingFault = patternBindingFaults.get(node);
    if (bindingFault) throw bindingFault;
    const name = entry.term ? node.const : node.constant;
    if (name) {
      const value = constant(name,node.at,entry.endpoint);
      if ("pattern" in value) pending.push({...entry,node:value.pattern,term:false,at:at ?? node.at,endpoint:false});
      else if (entry.term && "set" in value && value.set.size === 0) pending.push({...entry,node:empty,term:false,at:at ?? node.at});
      else if (depth > 256) return {at};
      continue;
    }
    if (entry.term && node.emptySet) {
      pending.push({...entry,node:empty,term:false});
      continue;
    }
    if (entry.term && node.pattern) {
      pending.push({...entry,node:node.pattern,term:false});
      continue;
    }
    const operation = ["union","intersection","difference"].find(key => node[key]);
    const flat = operation !== undefined && operation !== "difference" && operation === parent;
    if (!flat && depth > 256) return {at};
    let visits = seen.get(node);
    if (!visits) seen.set(node,visits=new Map());
    const context = `${entry.term}:${parent}`;
    if ((visits.get(context) ?? -1) >= depth) continue;
    visits.set(context,depth);
    if (operation) {
      pending.push({...entry,node:node[operation],depth:depth+(flat?0:1),parent:operation});
    } else if (!entry.term) {
      const children = node.path ? [node.pattern] : patternParts(node);
      pending.push({...entry,node:children,depth:depth+1,parent:"",endpoint:!!node.step});
    }
  }
  return null;
}

/**
 * @param {any} root
 * @param {(name:string, at:[number,number], endpoint?:boolean) => any} constant
 * @param {(term:any, test:any) => any} value
 * @param {import("./unicode.js").UnicodeTable} unicode
 * @returns {any}
 */
export function resolvePattern(root, constant, value, unicode) {
  /** @param {any} atom @param {string} message @returns {never} */
  const fault=(atom,message)=>{throw new GencmuError('grammar',message,{line:atom.at?.[0],column:atom.at?.[1]});};
  /** @param {any} node @param {boolean} [endpoint] @returns {Generator<any,any,any>} */
  function* resolve(node, endpoint = false) {
    if (Array.isArray(node)) {
      const items=[];
      for(const child of node) items.push(yield resolve(child, endpoint));
      return items;
    }
    const bindingFault = patternBindingFaults.get(node);
    if (bindingFault) throw bindingFault;
    let result={...node};
    if (node.constant) {
      const resolved=constant(node.constant,node.at,endpoint);
      if ('pattern' in resolved) {
        if (node.exact || node.children) return fault(node,'a pattern-valued constant cannot carry node decorations');
        return resolved.pattern;
      }
      result={terminal:stringName(resolved.string,unicode),at:node.at,...(node.exact?{exact:true}:{})};
    } else if (node.literal || node.range || node.wildcard) {
      const terminal=node.literal ? stringName(value(node.literal,node).string,unicode)
        : node.range ? node.range.map((/** @type {any} */ end)=>stringName(value(end,node).string,unicode)).join('..') : '_';
      result={terminal,at:node.at,...(node.exact?{exact:true}:{})};
    } else if (node.test) {
      let base=node.expr;
      while(base?.test) base=base.expr;
      if(base?.constant && 'pattern' in constant(base.constant,base.at)) return fault(base,'a tested pattern atom requires a string constant');
      if (node.expr) result.expr=yield resolve(node.expr, endpoint);
      if (node.test==='tags') result.requirements=node.requirements.map((/** @type {any} */ requirement)=>({...requirement,value:value(requirement.value,node)}));
      else result.value=value(node.value,node);
      if (node.test === 'tags' && result.expr?.name) for(let i=0;i<result.requirements.length;i++) {
        const requirement=result.requirements[i];
        if (!requirement.negated && requirement.value.set.has('_Elided')) {
          const at=patternLocations.get(node.requirements[i].value) ?? result.expr.at;
          throw new GencmuError('grammar','a rule pattern cannot require _Elided',{line:at?.[0],column:at?.[1]});
        }
      }
      copyPatternLocation(node,result);
      return result;
    }
    for(const key of ['left','right','union','intersection','difference','choice','pattern','children','child','optional','repeat','separator']) {
      if(node[key]) result[key]=yield resolve(node[key], !!node.step || endpoint && ['union','intersection','difference'].includes(key));
    }
    for(const key of ['union','intersection']) if(result[key]) result[key]=result[key].flatMap((/** @type {any} */ part)=>part[key]??[part]);
    copyPatternLocation(node,result);
    return result;
  }
  return run(resolve(root));
}

/** @param {any} value @param {boolean} positioned @returns {any} */
function patternKey(value, positioned = false) {
  if (value instanceof Set) return [...value].sort();
  if (Array.isArray(value)) return value.map(item => patternKey(item, positioned));
  if (!value || typeof value !== 'object') return value;
  const fields = Object.entries(value).filter(([key]) => key !== 'at').map(([key,val]) => [key,patternKey(val, positioned)]);
  const at = positioned && value.test && (value.at ?? patternLocations.get(value));
  if (at) fields.push(['at', [patternDocuments.get(value), ...at]]);
  return Object.fromEntries(fields);
}

/** @internal @param {any[]} masks @param {any} test */
export function projectionKey(masks,test) {
  return JSON.stringify(patternKey([masks,test],true));
}

/** @internal @param {any} pattern @returns {boolean} */
export function hasPathStep(pattern) {
  return !!pattern.step || patternParts(pattern).some(hasPathStep);
}

/** @param {any} pattern @returns {boolean} */
function canFault(pattern) {
  return !!(pattern.test && (pattern.expr?.name || pattern.expr?.expr?.name)) ||
    patternParts(pattern).some(canFault);
}

/** @param {any} pattern @returns {boolean} */
function machineReadsNodeTags(pattern) {
  return pattern.test === 'tags' && (pattern.expr?.name || pattern.expr?.call) || patternParts(pattern).some(machineReadsNodeTags);
}

// Pattern set operations read both operands, including a poisoned test.
function patternEither(/** @type {number} */ left, /** @type {number} */ right) {
  return left < 0 || left > 1 ? left : right < 0 || right > 1 ? right : left || right;
}

function patternBoth(/** @type {number} */ left, /** @type {number} */ right) {
  return left < 0 || left > 1 ? left : right < 0 || right > 1 ? right : left && right;
}

/** @typedef {{own:number, first:number, last:number, any:number, relation?:bigint[]}} PatternColumn */
/** @typedef {{state:number, fault:number, present:boolean}} ProjectionRow */
/** @typedef {{count:number, columns:PatternColumn[][], projections:ProjectionRow[][], sequence?:number, identity?:number, trace?:number}} ContextualPatternState */
/** @typedef {(column:number) => number} AncestorContext */

export class PatternMachine {
  /** @param {any[]} roots @param {any[][]} [plans] ordered masks for each projected read @param {boolean} [projected] */
  constructor(roots, plans = [], projected = false, deferredRows = false) {
    this.deferredRows = deferredRows;
    /** @type {any[]} */ this.predicates = [];
    /** @type {any[]} */ this.machines = [];
    /** @type {Map<string,number>} */ this.ids = new Map();
    /** @type {any[]} */ this.states = [];
    /** @type {Map<string,number>} */ this.stateIds = new Map();
    /** @type {Map<string,number>} */ this.transitions = new Map();
    // Each column tracks one test of the direct parent or of all ancestors.
    /** @internal @type {{predicate:number, above:boolean, width:number}[]} */ this.ancestors = [];
    /** @internal @type {import("./tree-identities.js").TreeIdentities | null} */ this.trees = null;
    /** @internal @type {{node:(source:number,children:number)=>number,concat:(left:number,right:number)=>number}|null} */
    this.trace = null;
    /** @type {Map<string,number>} */ this.faultIds = new Map();
    /** @type {Error[]} */ this.faults = [];
    /** @type {Map<UnreadValue|DeferredPatternFields,number> | undefined} the name of each unread value in the keys of the states */ this.unreadValues = undefined;
    /** @type {TerminalResolution50|null} */ this.resolveTerminal50 = null;
    /** @type {((tag: string, key?: string) => Error | undefined) | null} the failure of a node whose tags have no form, by its fact (earley.js, checkRefusals) */ this.refusalOf = null;
    const observations = [...roots,...plans.flat()];
    this.nodeTags = observations.some(machineReadsNodeTags);
    this.nodeValues = observations.some(function reads(n) {return (n.test === "=" || n.test === "≠") && !!(n.expr?.name || n.expr?.expr?.name) || patternParts(n).some(reads);});
    /** @internal */ this.contextual = projected || plans.length !== 0 || roots.some(hasPathStep);
    roots.forEach(n => this.compile(n));
    /** @internal @type {{predicate:number, machine:PatternMachine}[]} */
    this.projections = [];
    /** @type {Map<number,any[][]>} */
    const steps = new Map();
    for (const [mask, ...after] of plans) {
      const id = this.compile(mask);
      const rest = steps.get(id) ?? [];
      if (after.length) rest.push(after);
      steps.set(id, rest);
    }
    for (const [predicate, after] of steps) this.projections.push({predicate, machine: new PatternMachine(roots, after, true, deferredRows)});
    this.empty = this.contextual ? this.contextualConstant(0)
      : this.intern({count:0, first:0n,last:0n,any:0n, poison:0n, relations:this.machines.map(m => m.epsilon)});
    // A seal contributes one nameless child even over an empty interval.
    this.seal = this.contextual ? this.contextualConstant(1) : this.nodeState(0n,false);
  }
  /** @param {any} n @param {boolean} [anchored] @returns {number} */
  compile(n, anchored = false) {
    const key = this.predicateKey(n, anchored);
    const old = this.ids.get(key); if (old !== undefined) return old;
    const p = {...n, ...(anchored ? {exact:true} : {})};
    // The predicate keeps the written place of its atom.
    copyPatternLocation(n, p);
    if (n.path) p.child = this.compile(n.pattern);
    for (const k of ['union','intersection','difference']) if (n[k]) p.operands = n[k].map((/** @type {any} */ x) => this.compile(x, anchored));
    if (n.step) {
      const predicate = this.compile(n.left, true);
      p.child = this.compile(n.right, true);
      const above = n.step === 'below';
      let column = this.ancestors.findIndex(entry => entry.predicate === predicate && entry.above === above);
      if (column < 0) {
        column = this.ancestors.length;
        this.ancestors.push({predicate, above, width:canFault(n.left) ? 3 : 2});
      }
      p.inherited = column;
    }
    if (n.children) { const m = this.sequence(n.children); p.machine = this.machines.length; this.machines.push(m); }
    const id = this.predicates.length;
    if (this.contextual) {
      const inputs = p.operands ?? (p.child === undefined ? [] : [p.child]);
      const edges = p.machine === undefined ? [] : this.machines[p.machine].edges.filter(
        (/** @type {any} */ edge) => edge.predicate !== null && edge.predicate >= 0).map((/** @type {any} */ edge) => edge.predicate);
      p.inputs = [...new Set([...inputs, ...edges])];
      const columns = new Set(p.inputs.flatMap((/** @type {number} */ input) => this.predicates[input].columns));
      if (p.inherited !== undefined) {
        columns.add(p.inherited);
        const left = this.ancestors[p.inherited].predicate;
        for (const column of this.predicates[left].columns) columns.add(column);
      }
      p.columns = [...columns].sort((a, b) => a - b);
      p.contexts = this.contextRows(p.columns);
      p.contextIds = new Map(p.contexts.map((/** @type {number[]} */ row, /** @type {number} */ index) =>
        [this.contextKey(p.columns, (column, offset) => row[offset]), index]));
    }
    this.predicates.push(p); this.ids.set(key,id); return id;
  }
  /** @internal @param {any} pattern @param {boolean} [anchored] */
  predicateKey(pattern, anchored = false) {
    // Identical text at two sites can have different fault locations.
    return JSON.stringify([anchored, patternKey(pattern, this.contextual)]);
  }
  /** @param {any} body @returns {any} */
  sequence(body) {
    /** @type {{from:number,to:number,predicate:number | null}[]} */ const edges=[];
    let size=0;
    const state=() => size++;
    const edge=(/** @type {number} */ from,/** @type {number} */ to,/** @type {number|null} */ predicate=null) => edges.push({from,to,predicate});
    const build=(/** @type {any} */ n,/** @type {number} */ from,/** @type {number} */ to) => {
      if (Array.isArray(n)) {
        if (!n.length) edge(from,to);
        let a=from;
        n.forEach((x,i) => { const b=i===n.length-1?to:state(); build(x,a,b);a=b; });
      } else if (n.child) edge(from,to,this.compile(n.child));
      else if (n.siblings) { const gap=state(); edge(from,gap); edge(gap,gap,-1); edge(gap,to); }
      else if (n.choice) n.choice.forEach((/** @type {any} */ arm) => build(arm,from,to));
      else if (n.optional) { edge(from,to); build(n.optional,from,to); }
      else if (n.repeat) {
        const a=state(),b=state(); edge(from,a); build(n.repeat,a,b); edge(b,to);
        if (n.separator) build(n.separator,b,a); else edge(b,a);
      }
    };
    const start=state(),end=state(); build(body,start,end);
    const epsilon=Array.from({length:size},(_,i) => 1n<<BigInt(i));
    edges.filter(e => e.predicate===null).forEach(e => epsilon[e.from] |= 1n<<BigInt(e.to));
    for (let k=0;k<size;k++) for (let i=0;i<size;i++) if (epsilon[i] & (1n<<BigInt(k))) epsilon[i] |= epsilon[k];
    return {size,start,end,edges,epsilon};
  }
  /**
   * @template T @param {any[]} contexts @param {(row:any,index:number)=>T} read
   * @returns {T[]}
   */
  rows(contexts, read) {
    if (!this.deferredRows) return contexts.map(read);
    const rows = new Array(contexts.length);
    for (const [index, context] of contexts.entries()) {
      const pending = new PendingPatternRow(() => {
        const value = read(context,index);
        Object.defineProperty(rows,index,{value,enumerable:true});
        return value;
      });
      Object.defineProperty(rows,index,{get:() => {throw pending;}, configurable:true, enumerable:true});
    }
    return rows;
  }

  /** @param {any} s @returns {number} */
  intern(s) {
    if (this.deferredRows) {
      if (hooks.work) countWork(hooks.work, "structuralStates");
      return this.states.push(s) - 1;
    }
    const key = s.columns ? JSON.stringify(s, (_, value) => typeof value === "bigint" ? value.toString() : value)
      : `${s.count}/${s.first}/${s.last}/${s.any}/${s.relations.map((/** @type {bigint[]} */ r) => r.join(',')).join(';')}/${s.bits??''}/${s.empty??''}/${s.poison ?? 0n}/${s.own ?? ''}`;
    const old=this.stateIds.get(key);if(old!==undefined)return old;
    if (hooks.work) countWork(hooks.work, "structuralStates");
    const id=this.states.length;this.states.push(s);this.stateIds.set(key,id);return id;
  }
  /** @param {bigint[]} a @param {bigint[]} b @returns {bigint[]} */
  compose(a,b) {
    return a.map(row => { let out=0n;for(let k=0;k<b.length;k++)if(row&(1n<<BigInt(k)))out|=b[k];return out; });
  }
  /** @param {number} left @param {number} right @returns {number} */
  concat(left,right) {
    const key=`c${left},${right}`;const old=this.transitions.get(key);if(old!==undefined)return old;
    const a=this.states[left],b=this.states[right];
    const count = Math.min(2,a.count+b.count);
    const id = this.intern(this.contextual ? {count, columns: this.concatColumns(a,b), projections:this.concatProjections(a,b),
      ...(this.trace && {trace:this.trace.concat(a.count ? a.trace ?? 0 : 0,b.count ? b.trace ?? 0 : 0)}),
      ...(this.trees && (a.sequence !== undefined || b.sequence !== undefined) && {sequence:this.trees.concat(a.sequence ?? 0,b.sequence ?? 0)}) } :
      {count,first:a.count?a.first:b.first,last:b.count?b.last:a.last,any:a.any|b.any,
        poison:(a.poison ?? 0n)|(b.poison ?? 0n),error:a.error ?? b.error,
        relations:a.relations.map((/** @type {bigint[]} */ r,/** @type {number} */ i) => this.compose(r,b.relations[i]))});
    if (hooks.work) countWork(hooks.work, "structuralTransitions");
    this.transitions.set(key,id);return id;
  }

  /** @internal @param {ContextualPatternState} a @param {ContextualPatternState} b */
  concatColumns(a,b) {
    return this.predicates.map((p, predicate) => this.rows(p.contexts, (_, row) => {
      const left = a.columns[predicate][row];
      const right = b.columns[predicate][row];
      return {
        own: 0,
        first: a.count ? left.first : right.first,
        last: b.count ? right.last : left.last,
        any: patternEither(left.any, right.any),
        relation: left.relation && right.relation && this.compose(left.relation, right.relation),
      };
    }));
  }

  /** @internal @param {number} count */
  contextualConstant(count) {
    const columns = this.predicates.map(predicate => predicate.contexts.map(() => ({
      own:0, first:0, last:0, any:0,
      relation: predicate.machine === undefined ? undefined : this.nodeRelation(this.machines[predicate.machine], 0n, count === 0),
    })));
    const projections = this.projections.map(({predicate,machine}) => this.predicates[predicate].contexts.map(() =>
      ({ state: count === 0 ? machine.empty : machine.seal, fault:0, present:false })));
    return this.intern({count, columns, projections});
  }

  /** @internal @param {number|undefined} identity @param {number} [source] */
  typedSeal(identity, source = undefined) {
    const sequence = identity === undefined ? undefined : this.trees?.append(0,identity);
    const base = this.states[this.seal];
    const projections = this.projections.map(({predicate,machine}) => {
      machine.trees = this.trees;
      machine.trace = this.trace;
      return this.predicates[predicate].contexts.map(() => ({state:machine.typedSeal(identity,source), fault:0, present:false}));
    });
    const trace = source === undefined ? undefined : this.trace?.node(source,0);
    return this.intern({...base,projections,identity,sequence,trace});
  }

  /** @internal @param {ContextualPatternState} left @param {ContextualPatternState} right */
  concatProjections(left,right) {
    return this.projections.map(({machine,predicate},i) => this.rows(this.predicates[predicate].contexts, (_,j) => {
      const a = left.count ? left.projections[i][j] : null;
      if (a?.fault) return {state:machine.empty, fault:a.fault, present:false};
      const b = right.count ? right.projections[i][j] : null;
      if (b?.fault) return {state:machine.empty, fault:b.fault, present:false};
      return {state:machine.concat(a?.state ?? machine.empty,b?.state ?? machine.empty), fault:0, present:false};
    }));
  }

  /** @internal @param {number} state @param {any} mask */
  projection(state, mask) {
    const predicate = this.ids.get(this.predicateKey(mask));
    const index = this.projections.findIndex(entry => entry.predicate === predicate);
    if (index < 0) throw new Error("undemanded structural projection");
    const row = readPatternRow(() => this.states[state].projections[index][0]);
    if (row.fault) throw this.faults[row.fault-2];
    const machine = this.projections[index].machine;
    return {state:row.state, present:row.present, machine, identity:machine.states[row.state].identity};
  }

  /** @internal @param {any} mask */
  hasProjection(mask) {
    const predicate = this.ids.get(this.predicateKey(mask));
    return this.projections.some(entry => entry.predicate === predicate);
  }

  /** @internal @param {any} pattern */
  hasPattern(pattern) {
    return this.ids.has(this.predicateKey(pattern));
  }

  /**
   * A direct parent is a strict ancestor. Only pair the two Boolean columns
   * when their answers can hold together. Either column can carry a fault.
   * @internal @param {number[]} columns @returns {number[][]}
   */
  contextRows(columns) {
    /** @type {Map<number,number>} */
    const prior = new Map();
    /** @type {number[][]} */
    let rows = [[]];
    for (const [index,column] of columns.entries()) {
      const {predicate,above,width} = this.ancestors[column];
      const other = prior.get(predicate);
      prior.set(predicate,index);
      const answers = width === 2 ? [0, 1] : [0, 1, -column - 1];
      rows = rows.flatMap(row => answers.filter(answer => other === undefined ||
        (above ? !(row[other] === 1 && answer === 0) : !(answer === 1 && row[other] === 0)))
        .map(answer => [...row, answer]));
    }
    return rows;
  }

  /** @internal @param {number[]} columns @param {(column:number,offset:number)=>number} incoming */
  contextKey(columns, incoming) {
    return columns.map((column, offset) => {
      const value = incoming(column, offset);
      return value === 0 ? 0 : value === 1 ? 1 : 2;
    }).join("");
  }
  /** @internal @param {any} predicate @param {AncestorContext} incoming */
  contextIndex(predicate, incoming) {
    if (predicate.columns.length === 0) return 0;
    return predicate.contextIds.get(this.contextKey(predicate.columns,incoming));
  }
  /** @internal @param {Error} error */
  fault(error) {
    const key = this.faultKey(error);
    let id = this.faultIds.get(key);
    if (id === undefined) {
      this.faults.push(error);
      id = this.faults.length + 1;
      this.faultIds.set(key, id);
    }
    return id;
  }
  /** @internal @param {Error} error */
  faultKey(error) {
    return JSON.stringify([error.message, error instanceof GencmuError ? error.where : null, isRefusal(error)]);
  }
  /** @internal @param {number} observation @param {AncestorContext} context */
  substituteFault(observation, context) {
    return observation < 0 ? context(-observation - 1) : observation;
  }

  /** @internal @param {number} state @returns {any} */
  observationKey(state) {
    const found = this.states[state];
    if (!this.contextual) return found;
    // Restoration compares different machines. Use located causes in place
    // of their machine-local fault IDs.
    const cause = (/** @type {number} */ id) => id > 1 ? this.faultKey(this.faults[id-2]) : id;
    return { count:found.count, tree:this.trees?.semantic(found.identity), sequence:this.trees && found.sequence !== undefined ? this.trees.sequenceSemantic(found.sequence) : undefined, columns: /** @type {PatternColumn[][]} */ (found.columns).map(rows =>
      rows.map(row => [cause(row.own), cause(row.first), cause(row.last), cause(row.any), row.relation])),
      projections: this.projections.map(({machine}, i) => /** @type {ProjectionRow[]} */ (found.projections[i]).map(row =>
        [row.present, cause(row.fault), machine.observationKey(row.state)])) };

  }

  /** @internal @param {any} machine @param {bigint} bits @param {boolean} empty */
  nodeRelation(machine, bits, empty) {
    if (empty) return machine.epsilon;
    const move=Array.from({length:machine.size},() => 0n);
    for (const edge of machine.edges) {
      if (edge.predicate !== null && (edge.predicate === -1 || (bits & (1n << BigInt(edge.predicate))))) {
        move[edge.from] |= 1n << BigInt(edge.to);
      }
    }
    return this.compose(this.compose(machine.epsilon,move),machine.epsilon);
  }

  /** @param {bigint} bits @param {boolean} empty @param {bigint} [poison] @param {Error} [error] @returns {number} */
  nodeState(bits,empty,poison=0n,error=undefined) {
    const relations=this.machines.map(m => this.nodeRelation(m,bits,empty));
    // A node state retains its own bits even when empty. Its sequence
    // contribution is empty in that case, so captures retain root names.
    const zero=this.states[this.empty];
    // A poisoned bit of the node poisons every reader of the sequence
    // that holds it.
    return this.intern({bits,empty,count:empty?0:1,first:empty?0n:bits,last:empty?0n:bits,any:empty?0n:bits,relations:empty?zero.relations:relations,
      poison,own:poison,...(poison ? {error} : {})});
  }
  /** @param {string|null} name @param {number} children @param {any} [leaf] @param {Set<string>} [tags] @param {any} [value]
   * @param {number|true} [typed] a leaf identity, or true for a named or anonymous root
   * @param {number} [source] the selected source node @returns {number} */
  node(name,children,leaf=null,tags=new Set(),value=leaf?.value,typed=undefined,source=undefined) {
    const unread = value instanceof UnreadValue ? value : null;
    const fields = unread ?? (value instanceof DeferredPatternFields ? value : null);
    // A rule node whose keys have no tag form poisons each test of its tags.
    const refused = !leaf && this.refusalOf ? [...tags].filter(tag => tag.startsWith("native50:refuse:")) : [];
    const key=`n${name}/${children}/${typed ?? ""}/${source ?? ""}/${fields ? `u${this.unread(fields)}` : JSON.stringify(value)}/${leaf?JSON.stringify([leaf.terminal,leaf.unitKey,leaf.value,[...leaf.tags].sort()]):JSON.stringify([...tags].sort())}`;
    const old=this.transitions.get(key);
    if (old !== undefined) {
      if (hooks.work && this.projections.length) for (const {predicate} of this.projections) {
        for (const row of this.predicates[predicate].contexts) {
          countWork(hooks.work,row.includes(1) ? "projectionCacheWithAncestor" : "projectionCacheWithoutAncestor");
        }
      }
      return old;
    }
    const id = this.contextual
      ? this.contextualNode(this.states[children],name,leaf,tags,value,unread,refused,typed,source)
      : this.scalarNode(this.states[children],name,leaf,tags,value,unread,refused);
    if (hooks.work) countWork(hooks.work, "structuralTransitions");
    this.transitions.set(key,id);return id;
  }

  /** @internal @param {ContextualPatternState} children @param {string|null} name @param {any} leaf @param {Set<string>} tags @param {any} value
   * @param {UnreadValue|null} unread @param {string[]} refused @param {number|true|undefined} typed
   * @param {number|undefined} source */
  contextualNode(children,name,leaf,tags,value,unread,refused,typed,source) {
    const count = Number(!!leaf || children.count !== 0);
    /** @type {Map<string,{answer:number,relation?:bigint[]}>} */
    const observations = new Map();
    /** @param {number} id @param {AncestorContext} incoming @returns {{answer:number,relation?:bigint[]}} */
    const test = (id, incoming) => {
      const p = this.predicates[id];
      const index = this.contextIndex(p, incoming);
      const key = `${id}/${index}`;
      // Only Boolean or symbolic contexts use the table. Actual faults in
      // child contexts are supplied separately when a child row is read.
      const cached = observations.get(key);
      if (cached) return cached;
      /** @param {number} column */
      const next = column => {
        const {predicate, above} = this.ancestors[column];
        const local = test(predicate, incoming).answer;
        return above ? patternEither(local, incoming(column)) : local;
      };
      /** @param {number} child */
      const below = child => children.columns[child][this.contextIndex(this.predicates[child], next)];
      /** @param {number} child @param {"first"|"last"|"any"} place */
      const at = (child, place) => this.substituteFault(below(child)[place], next);
      /** @param {number} child */
      const here = child => test(child, incoming).answer;
      let answer = 0;
      if (p.step) answer = patternBoth(incoming(p.inherited), here(p.child));
      else if (p.path) {
        const direction = p.path === "descendant" ? "any" : p.path;
        answer = patternEither(here(p.child), at(id,direction));
      } else if (p.union || p.intersection) {
        const combine = p.union ? patternEither : patternBoth;
        answer = p.union ? 0 : 1;
        for (const operand of p.operands) {
          answer = combine(answer,here(operand));
          if (answer < 0 || answer > 1) break;
        }
      } else if (p.difference) {
        answer = here(p.operands[0]);
        if (answer === 0 || answer === 1) {
          const right = here(p.operands[1]);
          answer = patternBoth(answer, right <= 1 && right >= 0 ? 1 - right : right);
        }
      } else {
        answer = this.contextualAtom(p,name,leaf,tags,value,unread,refused);
        if (p.children && answer === 1) {
          const m = this.machines[p.machine];
          const relation = below(id).relation;
          answer = Number(!!(relation && relation[m.start] & (1n << BigInt(m.end))));
          for (const child of p.inputs) {
            const observed = at(child,"any");
            if (observed > 1 || observed < 0) { answer = observed; break; }
          }
        }
        if (!p.exact && children.count === 1) answer = patternEither(answer, at(id,"first"));
      }
      let relation;
      if (p.machine !== undefined) {
        // Child-list items consume this occurrence in a sequence. They
        // inherit its context, just as the surrounding sequence does.
        let bits = 0n;
        for (const item of p.inputs) if (here(item) === 1) bits |= 1n << BigInt(item);
        relation = this.nodeRelation(this.machines[p.machine],bits,count===0);
      }
      const found = {answer,relation};
      observations.set(key,found);
      return found;
    };

    /** @param {any} predicate @param {number[]} row @returns {AncestorContext} */
    const incoming = (predicate,row) => column => row[predicate.columns.indexOf(column)] ?? 0;
    const columns = this.predicates.map((p,id) => this.rows(p.contexts, (/** @type {number[]} */ row) => {
      const {answer,relation} = test(id, incoming(p,row));
      const visible = count ? answer : 0;
      return {own:answer, first:visible, last:visible, any:visible, relation};
    }));
    const projections = this.projections.map(({predicate,machine},i) => {
      const p = this.predicates[predicate];
      machine.refusalOf = this.refusalOf;
      machine.trees = this.trees;
      machine.trace = this.trace;
      return this.rows(p.contexts, (/** @type {number[]} */ row) => {
        if (hooks.work) countWork(hooks.work,row.includes(1) ? "projectionWithAncestor" : "projectionWithoutAncestor");
        const context = incoming(p,row);
        const {answer} = test(predicate,context);
        if (answer !== 0) return {state:machine.empty, fault:answer === 1 ? 0 : answer, present:false};
        const next = (/** @type {number} */ column) => {
          const {predicate,above} = this.ancestors[column];
          const local = test(predicate,context).answer;
          return above ? patternEither(local,context(column)) : local;
        };
        const projected = children.projections[i][this.contextIndex(p,next)];
        const fault = this.substituteFault(projected.fault,next);
        if (fault) return {state:machine.empty, fault, present:false};
        return {state:machine.node(name,projected.state,leaf,tags,value,typed,source), fault:0, present:true};
      });
    });
    const trees = this.trees;
    const identity = typed === undefined || !trees ? undefined : typed !== true ? typed :
      name === null ? trees.anonymous(children.sequence ?? 0) : trees.rule(name,children.sequence ?? 0);
    const trace = source === undefined ? undefined : this.trace?.node(source,children.trace ?? 0);
    return this.intern({count,columns,projections,trace,
      ...(identity !== undefined && trees && {identity,sequence:trees.append(0,identity)})});
  }

  /** @internal @param {any} p @param {string|null} name @param {any} leaf @param {Set<string>} tags @param {any} value
   * @param {UnreadValue|null} unread @param {string[]} refused */
  contextualAtom(p,name,leaf,tags,value,unread,refused) {
    if (p.test && unread && readsUnread(p,unread) && localNodeMatches(p.expr,name,leaf?.tags ?? tags,leaf,value,this.resolveTerminal50)) {
      return this.fault(unread.error(p));
    }
    if (p.children && !p.name) return 1;
    try {
      return Number(localNodeMatches(p,name,this.nodeKeys(leaf?.tags ?? tags,refused),leaf,unread ? undefined : value,this.resolveTerminal50));
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return this.fault(error);
    }
  }

  /** @internal @param {any} s @param {string|null} name @param {any} leaf @param {Set<string>} tags @param {any} value
   * @param {UnreadValue|null} unread @param {string[]} refused */
  scalarNode(s,name,leaf,tags,value,unread,refused) {
    let bits=0n;
    // The bits that a value test of an unread value poisons, and the bits
    // of the sequence below that are poisoned, which the predicates above
    // them read.
    let poison=0n;
    /** @type {Error | undefined} */
    let error=s.error;
    const below=s.poison ?? 0n;
    this.predicates.forEach((p,i) => {
      const bit=1n<<BigInt(i);let holds=false;
      if (p.name) holds=name===p.name;
      else if(p.terminal) {
        try {
          holds=localNodeMatches(p,name,leaf?.tags ?? tags,leaf,value,this.resolveTerminal50);
        } catch (fault) {
          if (!(fault instanceof GencmuError)) throw fault;
          poison|=bit;
          error??=fault;
        }
      }
      else if(p.test && unread && readsUnread(p,unread)) {
        poison|=bit;
        error??=unread.error(p);
      }
      else if (p.test) {
        try {
          holds = localNodeMatches(p,name,this.nodeKeys(leaf?.tags ?? tags,refused),leaf,value,this.resolveTerminal50);
        } catch (cause) {
          if (!(cause instanceof GencmuError)) throw cause;
          poison |= bit;
          error ??= cause;
        }
      }
      else if(p.any || p.children) holds=p.any ? name!==null || leaf!==null : true;
      else if(p.path) {
        holds=!!(bits&(1n<<BigInt(p.child)));
        const child=p.path==='descendant'?s.any:p.path==='first'?s.first:s.last;
        holds=holds||!!(child&bit);
      } else if(p.union) holds=p.operands.some((/** @type {number} */ j) => !!(bits&(1n<<BigInt(j))));
      else if(p.intersection) holds=p.operands.every((/** @type {number} */ j) => !!(bits&(1n<<BigInt(j))));
      else if(p.difference) holds=!!(bits&(1n<<BigInt(p.operands[0])))&&! (bits&(1n<<BigInt(p.operands[1])));
      if (p.children) {
        const m=this.machines[p.machine];
        holds=holds&&!!(s.relations[p.machine][m.start]&(1n<<BigInt(m.end)));
        // A machine over children with a poisoned bit reads that bit.
        if (below) poison|=bit;
      }
      if (p.path && (below & (1n<<BigInt(p.child)))) poison|=bit;
      if ((p.union||p.intersection||p.difference) && p.operands.some((/** @type {number} */ j) => poison & (1n<<BigInt(j)))) poison|=bit;
      if ((p.name||p.terminal||p.test||p.any||p.children)&&!p.exact&&s.count===1) {
        holds=holds||!!(s.first&bit);
        if (below & bit) poison|=bit;
      }
      if(holds)bits|=bit;
    });
    return this.nodeState(bits,!leaf&&s.count===0,poison,poison ? error : undefined);
  }
  /** @param {Set<string>} tags @param {string[]} refused */
  nodeKeys(tags,refused) {
    if (!refused.length) return tags;
    return {has:(/** @type {string} */ key) => {
      for (const tag of refused) {
        const fault = this.refusalOf?.(tag,key);
        if (fault) throw fault;
      }
      return tags.has(key);
    }};
  }

  /**
   * The name of an unread value in the keys of the states.
   * @param {UnreadValue|DeferredPatternFields} value
   * @returns {number}
   */
  unread(value) {
    this.unreadValues ??= new Map();
    let id = this.unreadValues.get(value);
    if (id === undefined) this.unreadValues.set(value, id = this.unreadValues.size);
    return id;
  }
  /** @param {number} state @param {any} pattern @returns {boolean} */
  matches(state,pattern) {
    const id=this.ids.get(this.predicateKey(pattern));
    if(id===undefined)throw new Error('undemanded structural pattern');
    const found=this.states[state];
    if (this.contextual) {
      const value = readPatternRow(() => found.columns[id][0].own);
      if (value > 1) throw this.faults[value - 2];
      return value === 1;
    }
    // A reader of a poisoned bit fails with the error of its value test.
    if ((found.own ?? 0n) & (1n<<BigInt(id))) throw found.error;
    return !!((found.bits ?? 0n)&(1n<<BigInt(id)));
  }
}

