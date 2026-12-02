// Values of a structural read on a chosen proof.
import { DeferredPatternFields, PatternMachine, PendingPatternField, projectionKey } from "../patterns.js";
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
 * Build the same summaries used in the chart on one chosen proof. A rank
 * slot contributes one seal. A helper contributes only its child sequence.
 * @param {any} data @param {any} occurrence @param {any[]} masks
 * @param {any} [test] @param {boolean} [exact]
 */
export function selectedStructure(data,occurrence,masks,test=undefined,exact=false) {
  data.views ??= new WeakMap();
  const prior = data.views.get(occurrence) ?? new Map();
  data.views.set(occurrence,prior);
  const key = exact ? "exact:" + projectionKey(masks,test) : projectionKey(masks,test);
  if (prior.has(key)) return prior.get(key);
  data.viewFields ??= new WeakMap();
  for (;;) {
    try {
      const result = readSelectedStructure(data,occurrence,masks,test,exact);
      prior.set(key,result);
      return result;
    } catch (error) {
      if (!(error instanceof PendingPatternField)) throw error;
      error.force();
    }
  }
}

/** @param {any} data @param {any} occurrence @param {any[]} masks @param {any} test @param {boolean} exact */
function readSelectedStructure(data,occurrence,masks,test,exact) {
  /** @type {TreeIdentities|null} */
  const trees = exact ? data.viewTrees ??= new TreeIdentities() : null;
  const machine = new PatternMachine(test ? [test] : [],masks.length ? [masks] : [],true);
  machine.trees = trees;
  const root = data.viewDerivations.get(occurrence);
  /** @type {Map<any,number>} */
  const sequences = new Map();
  /** @type {Map<any,number>} */
  const states = new Map();
  const isLeaf = (/** @type {any} */ proof) => proof.read ||
    proof.production.elided !== null && proof.production.rhs.length === 0;
  if (!root) throw new Error("a structural view needs a selected proof");
  /** @type {[any,boolean][]} */
  const pending = [[root,false]];
  while (pending.length) {
    const [proof,reduce] = /** @type {[any,boolean]} */ (pending.pop());
    if (states.has(proof)) continue;
    const node = occurrence.reading.made.get(proof);
    if (isLeaf(proof)) {
      const terminal = proof.read?.terminal ?? proof.production.elided;
      const value = proof.read ? data.tokens[proof.read.token].value : proof.production.elidedValue ?? "";
      const tags = proof.read ? new Set(data.tokens[proof.read.token].props.keys()) : new Set([terminal,"_Elided"]);
      const identity = proof.read ? trees?.written(terminal,value) : trees?.omitted(terminal);
      const state = machine.node(null,machine.empty,{terminal,value,tags},undefined,undefined,identity);
      states.set(proof,state);
      sequences.set(proof,state);
      continue;
    }
    const production = proof.production;
    const exported = production.erased;
    if (!reduce && !exported) {
      pending.push([proof,true]);
      for (let i=proof.children.length-1; i>=0; i--) {
        if (!production.rhs[i]?.slot) pending.push([proof.children[i],false]);
      }
      continue;
    }
    let prefix = machine.empty;
    if (!exported) proof.children.forEach((/** @type {any} */ child,/** @type {number} */ index) => {
      const part = production.rhs[index]?.slot ? trees ? machine.typedSeal(trees.seal(
        data.tokens.slice(child.start,child.end).map((/** @type {any} */ token) => token.value))) : machine.seal :
        /** @type {number} */ (sequences.get(child));
      prefix = machine.concat(prefix,part);
    });
    const name = production.helper ? null : production.lhs;
    const fields = node && (machine.nodeTags || machine.nodeValues) ? selectedFields(data,node) : undefined;
    const state = !production.helper || production.spliceOf || proof === root
      ? machine.node(name,prefix,null,undefined,fields,exact ? true : undefined) : prefix;
    states.set(proof,state);
    sequences.set(proof,production.helper ? prefix : state);
  }
  let reader = machine;
  let state = /** @type {number} */ (states.get(root));
  for (const mask of masks) {
    const next = reader.projection(state,mask);
    if (!next.present) return {present:false, identity:undefined, matches:false};
    reader = next.machine;
    state = next.state;
  }
  return {present:true, identity:reader.states[state].identity, matches:test ? reader.matches(state,test) : false};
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
  fields = new DeferredPatternFields(field(() => new Set(node.bag().keys())), field(() => node.bag().value("value")));
  data.viewFields.set(node,fields);
  return fields;
}
