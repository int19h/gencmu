// Values of a structural read on a chosen proof.
import { DeferredPatternFields, PatternMachine, PendingPatternField, projectionKey } from "../patterns.js";
import { GencmuError } from "../errors.js";
import { TreeIdentities } from "../tree-identities.js";

export const EMPTY_PATTERN50 = {difference:[{terminal:"_",exact:true},{terminal:"_",exact:true}]};

export class PatternValue {
  /** @param {any} pattern */
  constructor(pattern) {
    this.pattern = pattern;
  }
}

export class StructuralView {
  /** @param {any} occurrence @param {any[]} masks @param {boolean} present */
  constructor(occurrence,masks,present) {
    this.occurrence = occurrence;
    this.masks = masks;
    this.present = present;
  }
}

/**
 * Keep the projected proof once. Other readers apply their own pattern
 * summary or typed identity to that same proof.
 */
class SelectedTrace {
  constructor() {
    /** @type {any[]} */
    this.sources = [];
    /** @type {any[]} */
    this.parts = [null];
    /** @type {Map<string,number>} */
    this.ids = new Map();
  }

  /** @param {string} key @param {any} value */
  add(key,value) {
    const known = this.ids.get(key);
    if (known !== undefined) return known;
    const id = this.parts.length;
    this.parts.push(value);
    this.ids.set(key,id);
    return id;
  }

  /** @param {number} source @param {number} children */
  node(source,children) {
    return this.add(`n${source}/${children}`,{source,children});
  }

  /** @param {number} left @param {number} right */
  concat(left,right) {
    if (!left || !right) return left || right;
    return this.add(`c${left}/${right}`,{left,right});
  }
}

/** @template T @param {() => T} read @returns {T} */
function readFields(read) {
  for (;;) {
    try {
      return read();
    } catch (error) {
      if (!(error instanceof PendingPatternField)) throw error;
      error.force();
    }
  }
}

/**
 * @param {any} data @param {any} occurrence @param {any[]} masks
 * @param {any} [test] @param {boolean} [exact]
 */
export function selectedStructure(data,occurrence,masks,test=undefined,exact=false) {
  data.views ??= new WeakMap();
  data.viewFields ??= new WeakMap();
  const canCache = data.evaluator.workingNode !== occurrence;
  const prior = (canCache ? data.views.get(occurrence) : undefined) ?? new Map();
  if (canCache) data.views.set(occurrence,prior);
  const key = projectionKey(masks,undefined);
  if (!prior.has(key)) prior.set(key,readFields(() => projectSelected(data,occurrence,masks)));
  const view = prior.get(key);
  if (!view) return null;
  if (!view.state) return {present:false, identity:undefined, matches:false};
  const read = exact ? "identity" : projectionKey([],test);
  if (!view.reads.has(read)) view.reads.set(read,!exact && !test
    ? {present:true, identity:undefined, matches:false}
    : readFields(() => observeSelected(data,view.trace,view.state,test,exact)));
  return view.reads.get(read);
}

/** @param {any} data @param {any} occurrence @param {any[]} masks */
function projectSelected(data,occurrence,masks) {
  const root = data.viewDerivations.get(occurrence);
  if (!root) return null;
  const trace = new SelectedTrace();
  const machine = new PatternMachine([],masks.length ? [masks] : [],true);
  machine.trace = trace;
  /** @type {Map<any,number>} */
  const sequences = new Map();
  /** @type {Map<any,number>} */
  const states = new Map();
  /** @type {[any,boolean][]} */
  const pending = [[root,false]];
  while (pending.length) {
    const [proof,reduce] = /** @type {[any,boolean]} */ (pending.pop());
    if (states.has(proof)) continue;
    const production = proof.production;
    const node = proof === root ? occurrence : occurrence.reading.made.get(proof);
    if (proof.read || production.elided !== null && production.rhs.length === 0 && production.elided !== undefined) {
      const terminal = proof.read?.terminal ?? production.elided;
      const value = proof.read ? data.tokens[proof.read.token].value : production.elidedValue ?? "";
      const tags = proof.read ? new Set(data.tokens[proof.read.token].props.keys()) : new Set([terminal,"_Elided"]);
      const leaf = {terminal,value,tags};
      const source = trace.sources.push({leaf, written:!!proof.read}) - 1;
      const state = machine.node(null,machine.empty,leaf,undefined,undefined,undefined,source);
      states.set(proof,state);
      sequences.set(proof,state);
      continue;
    }
    const erased = production.erased && !(proof === root && data.evaluator.workingNode === occurrence);
    if (!reduce && !erased) {
      pending.push([proof,true]);
      for (let i=proof.children.length-1; i>=0; i--) {
        if (!production.rhs[i]?.slot) pending.push([proof.children[i],false]);
      }
      continue;
    }
    let prefix = machine.empty;
    if (!erased) proof.children.forEach((/** @type {any} */ child,/** @type {number} */ index) => {
      const part = production.rhs[index]?.slot
        ? machine.typedSeal(undefined,trace.sources.push({seal:[child.start,child.end]}) - 1)
        : /** @type {number} */ (sequences.get(child));
      prefix = machine.concat(prefix,part);
    });
    const name = production.helper ? null : production.lhs;
    let state = prefix;
    if (!production.helper || production.spliceOf || proof === root) {
      const fields = node ? selectedFields(data,node) : undefined;
      const source = trace.sources.push({name,fields}) - 1;
      state = machine.node(name,prefix,null,undefined,fields,undefined,source);
    }
    states.set(proof,state);
    sequences.set(proof,production.helper ? prefix : state);
  }
  let reader = machine;
  let state = /** @type {number} */ (states.get(root));
  for (const mask of masks) {
    const next = reader.projection(state,mask);
    if (!next.present) return {trace,state:0,reads:new Map()};
    reader = next.machine;
    state = next.state;
  }
  return {trace,state:reader.states[state].trace,reads:new Map()};
}

/** @param {any} data @param {SelectedTrace} trace @param {number} root @param {any} test @param {boolean} exact */
function observeSelected(data,trace,root,test,exact) {
  /** @type {TreeIdentities|null} */
  const trees = exact ? data.viewTrees ??= new TreeIdentities() : null;
  const machine = new PatternMachine(test ? [test] : [],[],true);
  machine.trees = trees;
  const states = new Map([[0,machine.empty]]);
  /** @type {[number,boolean][]} */
  const pending = [[root,false]];
  while (pending.length) {
    const [id,reduce] = /** @type {[number,boolean]} */ (pending.pop());
    if (states.has(id)) continue;
    const part = trace.parts[id];
    if (!reduce) {
      pending.push([id,true]);
      for (const child of [part.left,part.right,part.children]) if (child) pending.push([child,false]);
    } else if (part.source === undefined) {
      states.set(id,machine.concat(/** @type {number} */ (states.get(part.left)),/** @type {number} */ (states.get(part.right))));
    } else {
      const {seal,leaf,name,written,fields} = trace.sources[part.source];
      if (seal) {
        const identity = trees?.seal(data.tokens.slice(seal[0],seal[1]).map((/** @type {any} */ token) => token.value));
        states.set(id,identity === undefined ? machine.seal : machine.typedSeal(identity));
      } else {
        const identity = leaf ? written ? trees?.written(leaf.terminal,leaf.value) : trees?.omitted(leaf.terminal) : exact ? true : undefined;
        const children = /** @type {number} */ (states.get(part.children));
        states.set(id,machine.node(name ?? null,children,leaf,undefined,fields,identity));
      }
    }
  }
  const state = /** @type {number} */ (states.get(root));
  return {present:true, identity:machine.states[state].identity, matches:test ? machine.matches(state,test) : false};
}

/** @param {any} data @param {any} node */
function selectedFields(data,node) {
  let fields = data.viewFields.get(node);
  if (fields) return fields;
  /** @template T @param {() => T} read @returns {() => T} */
  const field = read => {
    /** @type {{value: T} | {error: unknown} | undefined} */
    let answer;
    data.viewFieldCount = (data.viewFieldCount ?? 0) + 1;
    const pending = new PendingPatternField(data.viewFieldCount, () => {
      try {
        answer = {value: read()};
      } catch (error) {
        answer = {error};
      }
    });
    return () => {
      if (!answer) throw pending;
      if ("error" in answer) throw answer.error;
      return answer.value;
    };
  };
  const keys = field(() => new Set(node.bag().keys()));
  const value = field(() => node.bag().value("value"));
  fields = new DeferredPatternFields(() => {
    if (data.evaluator.workingNode === node) throw new GencmuError("grammar","a term cannot read the bag of $, which the term builds");
    return keys();
  }, () => data.evaluator.workingNode === node
    ? data.tokens.slice(node.span[0],node.span[1]).map((/** @type {any} */ token) => token.value).join("")
    : value());
  data.viewFields.set(node,fields);
  return fields;
}
