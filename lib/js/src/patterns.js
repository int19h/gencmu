import { patternLocations, copyPatternLocation } from './pattern-shapes.js';
// Finite observations of structural trees (engine §4.1). A helper carries
// a sequence monoid: its relations concatenate without retaining trees.
import { countWork, hooks } from "./testing.js";
import { stringName } from "./tags.js";
import { run } from "./trampoline.js";
import { GencmuError } from "./errors.js";

/** @param {any} test @param {string} input @param {Set<string>} tags @returns {boolean} */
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

/** @param {any} pattern @param {string|null} name @param {Set<string>} tags @param {any} leaf
 * @param {string|undefined} [value] @param {TerminalResolution50|null} [resolveTerminal] @returns {boolean} */
export function localNodeMatches(pattern,name,tags,leaf,value=leaf?.value,resolveTerminal = null) {
  if (pattern.union) return pattern.union.some((/** @type {any} */ p)=>localNodeMatches(p,name,tags,leaf,value,resolveTerminal));
  if (pattern.intersection) return pattern.intersection.every((/** @type {any} */ p)=>localNodeMatches(p,name,tags,leaf,value,resolveTerminal));
  if (pattern.difference) return localNodeMatches(pattern.difference[0],name,tags,leaf,value,resolveTerminal) && !localNodeMatches(pattern.difference[1],name,tags,leaf,value,resolveTerminal);
  if (pattern.test) {
    if (resolveTerminal && leaf?.unitKey && pattern.test === "tags" && pattern.expr.terminal === "_" &&
        pattern.requirements.some((/** @type {any} */ req) => !req.negated && [...req.value.set].some(tag => /^[A-Z]/.test(tag)))) return false;
    return hasUnitKey(pattern,leaf) && localNodeMatches(pattern.expr,name,tags,leaf,value,resolveTerminal) &&
      (pattern.test === 'tags' ? leafTest(pattern,'',tags) : value !== undefined && leafTest(pattern,value,tags));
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
  if (node.test) return node.expr ? [node.expr] : [];
  if (node.child) return [node.child];
  if (node.choice) return node.choice.flat();
  return [...(node.children ?? []), ...(node.optional ?? node.repeat ?? []), ...(node.separator ?? [])];
}

/**
 * Inspect substitution before copying values. The cache records the greatest
 * depth already visited for each shared node and flattening context.
 * @param {any} term
 * @param {(name:string) => any} constant
 * @returns {{at?:[number,number]}|null}
 */
export function patternDepthProblem(term, constant) {
  const all = {any:true,children:[{siblings:true}]};
  const empty = {difference:[all,all]};
  /** @type {{node:any,depth:number,parent:string,term:boolean,at?:[number,number]}[]} */
  const pending = [{node:term, depth:1, parent:"", term:true, at:undefined}];
  /** @type {WeakMap<object,Map<string,number>>} */
  const seen = new WeakMap();
  while (pending.length) {
    const entry = /** @type {{node:any,depth:number,parent:string,term:boolean,at?:[number,number]}} */ (pending.pop());
    const {node,depth,parent,at} = entry;
    if (Array.isArray(node)) {
      for (let i=node.length-1;i>=0;i--) pending.push({...entry,node:node[i]});
      continue;
    }
    const name = entry.term ? node.const : node.constant;
    if (name) {
      const value = constant(name);
      if ("pattern" in value) pending.push({...entry,node:value.pattern,term:false,at:at ?? node.at});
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
      pending.push({...entry,node:children,depth:depth+1,parent:""});
    }
  }
  return null;
}

/**
 * @param {any} root
 * @param {(name:string, at:[number,number]) => any} constant
 * @param {(term:any, test:any) => any} value
 * @param {import("./unicode.js").UnicodeTable} unicode
 * @returns {any}
 */
export function resolvePattern(root, constant, value, unicode) {
  /** @param {any} atom @param {string} message @returns {never} */
  const fault=(atom,message)=>{throw new GencmuError('grammar',message,{line:atom.at?.[0],column:atom.at?.[1]});};
  /** @param {any} node @returns {Generator<any,any,any>} */
  function* resolve(node) {
    if (Array.isArray(node)) {
      const items=[];
      for(const child of node) items.push(yield resolve(child));
      return items;
    }
    let result={...node};
    if (node.constant) {
      const resolved=constant(node.constant,node.at);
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
      if (node.expr) result.expr=yield resolve(node.expr);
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
    for(const key of ['union','intersection','difference','choice','pattern','children','child','optional','repeat','separator']) {
      if(node[key]) result[key]=yield resolve(node[key]);
    }
    for(const key of ['union','intersection']) if(result[key]) result[key]=result[key].flatMap((/** @type {any} */ part)=>part[key]??[part]);
    copyPatternLocation(node,result);
    return result;
  }
  return run(resolve(root));
}

/** @param {any} value @returns {any} */
function patternKey(value) {
  if (value instanceof Set) return [...value].sort();
  if (Array.isArray(value)) return value.map(patternKey);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'at').map(([key,val]) => [key,patternKey(val)]));
}

/** @param {any} pattern @returns {boolean} */
function machineReadsNodeTags(pattern) {
  return pattern.test === 'tags' && (pattern.expr?.name || pattern.expr?.call) || patternParts(pattern).some(machineReadsNodeTags);
}

export class PatternMachine {
  /** @param {any[]} roots */
  constructor(roots) {
    /** @type {any[]} */ this.predicates = [];
    /** @type {any[]} */ this.machines = [];
    /** @type {Map<string,number>} */ this.ids = new Map();
    /** @type {any[]} */ this.states = [];
    /** @type {Map<string,number>} */ this.stateIds = new Map();
    /** @type {Map<string,number>} */ this.transitions = new Map();
    /** @type {Map<UnreadValue,number> | undefined} the name of each unread value in the keys of the states */ this.unreadValues = undefined;
    /** @type {TerminalResolution50|null} */ this.resolveTerminal50 = null;
    /** @type {((tag: string) => Error) | null} the failure of a node whose tags have no form, by its fact (earley.js, checkRefusals) */ this.refusalOf = null;
    this.nodeTags = roots.some(machineReadsNodeTags);
    this.nodeValues = roots.some(function reads(n) {return (n.test === "=" || n.test === "≠") && !!(n.expr?.name || n.expr?.expr?.name) || patternParts(n).some(reads);});
    roots.forEach(n => this.compile(n));
    this.empty = this.intern({count:0, first:0n,last:0n,any:0n, poison:0n, relations:this.machines.map(m => m.epsilon)});
    // A seal contributes one nameless child even over an empty interval.
    this.seal = this.nodeState(0n,false);
  }
  /** @param {any} n @returns {number} */
  compile(n) {
    const key = JSON.stringify(patternKey(n));
    const old = this.ids.get(key); if (old !== undefined) return old;
    const p = {...n};
    // The predicate keeps the written place of its atom.
    copyPatternLocation(n, p);
    if (n.path) p.child = this.compile(n.pattern);
    for (const k of ['union','intersection','difference']) if (n[k]) p.operands = n[k].map((/** @type {any} */ x) => this.compile(x));
    if (n.children) { const m = this.sequence(n.children); p.machine = this.machines.length; this.machines.push(m); }
    const id = this.predicates.length;
    this.predicates.push(p); this.ids.set(key,id); return id;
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
  /** @param {any} s @returns {number} */
  intern(s) {
    const key = `${s.count}/${s.first}/${s.last}/${s.any}/${s.relations.map((/** @type {bigint[]} */ r) => r.join(',')).join(';')}/${s.bits??''}/${s.empty??''}/${s.poison ?? 0n}/${s.own ?? ''}`;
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
    const id=this.intern({count:Math.min(2,a.count+b.count),first:a.count?a.first:b.first,last:b.count?b.last:a.last,any:a.any|b.any,
      poison:(a.poison ?? 0n)|(b.poison ?? 0n),error:a.error ?? b.error,
      relations:a.relations.map((/** @type {bigint[]} */ r,/** @type {number} */ i) => this.compose(r,b.relations[i]))});
    if (hooks.work) countWork(hooks.work, "structuralTransitions");
    this.transitions.set(key,id);return id;
  }
  /** @param {bigint} bits @param {boolean} empty @param {bigint} [poison] @param {Error} [error] @returns {number} */
  nodeState(bits,empty,poison=0n,error=undefined) {
    const relations=this.machines.map(m => {
      const move=Array.from({length:m.size},() => 0n);
      m.edges.forEach((/** @type {any} */ e) => { if(e.predicate!==null&&(e.predicate===-1||(bits&(1n<<BigInt(e.predicate)))))move[e.from]|=1n<<BigInt(e.to); });
      return this.compose(this.compose(m.epsilon,move),m.epsilon);
    });
    // A node state retains its own bits even when empty. Its sequence
    // contribution is empty in that case, so captures retain root names.
    const zero=this.states[this.empty];
    // A poisoned bit of the node poisons every reader of the sequence
    // that holds it.
    return this.intern({bits,empty,count:empty?0:1,first:empty?0n:bits,last:empty?0n:bits,any:empty?0n:bits,relations:empty?zero.relations:relations,
      poison,own:poison,...(poison ? {error} : {})});
  }
  /** @param {string|null} name @param {number} children @param {any} [leaf] @returns {number} */
  node(name,children,leaf=null,tags=new Set(),value=leaf?.value) {
    const unread = value instanceof UnreadValue ? value : null;
    // A rule node whose keys have no tag form poisons each test of its tags.
    const refused = !leaf && this.refusalOf ? [...tags].find(tag => tag.startsWith("native50:refuse:")) : undefined;
    const key=`n${name}/${children}/${unread ? `u${this.unread(unread)}` : JSON.stringify(value)}/${leaf?JSON.stringify([leaf.terminal,leaf.unitKey,leaf.value,[...leaf.tags].sort()]):JSON.stringify([...tags].sort())}`;
    const old=this.transitions.get(key);if(old!==undefined)return old;
    const s=this.states[children];let bits=0n;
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
      else if(p.test && refused !== undefined && readsTags(p)) {
        poison|=bit;
        error??=/** @type {(tag: string) => Error} */ (this.refusalOf)(refused);
      }
      else if(p.test) {
        try {
          holds=localNodeMatches(p,name,leaf?.tags ?? tags,leaf,value,this.resolveTerminal50);
        } catch (fault) {
          if (!(fault instanceof GencmuError)) throw fault;
          poison|=bit;
          error??=fault;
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
    const id=this.nodeState(bits,!leaf&&s.count===0,poison,poison ? error : undefined);
    if (hooks.work) countWork(hooks.work, "structuralTransitions");
    this.transitions.set(key,id);return id;
  }
  /**
   * The name of an unread value in the keys of the states.
   * @param {UnreadValue} value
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
    const id=this.ids.get(JSON.stringify(patternKey(pattern)));
    if(id===undefined)throw new Error('undemanded structural pattern');
    const found=this.states[state];
    // A reader of a poisoned bit fails with the error of its value test.
    if ((found.own ?? 0n) & (1n<<BigInt(id))) throw found.error;
    return !!((found.bits ?? 0n)&(1n<<BigInt(id)));
  }
}

