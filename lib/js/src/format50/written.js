// Bind references in the records of a stitched stage before lowering.
import { GencmuError } from "../errors.js";
import { isTerminalName } from "../grammar.js";
import { normalizedTemplateCall50 } from "../templates.js";
import { hasUnresolved, patternConstantNames } from "../template-nodes.js";
import { operandFields50, recordKind50 } from "./records.js";
import { writtenCaptureFaults50 } from "./validate.js";

/**
 * @param {string} description @param {string} document
 * @param {number[] | undefined} at @param {string} [stage]
 */
function located(description,document,at,stage) {
  return new GencmuError("grammar",description,{document,
    ...(at ? {line:at[0],column:at[1]} : {}),...(stage ? {stage} : {})});
}

/**
 * Collect the effective warning owners and public names. Record conflicts
 * here so that the operand walk can raise them at their written places.
 * @param {{rule:any,document:string,slot:string}[]} declarations
 * @param {Map<string,{arity:number|undefined,document:string}>} names
 * @param {Map<any,any>} lowered @param {Set<string>} patterns
 */
function publicBindings50(declarations,names,lowered,patterns) {
  /** @type {Map<string,string>} */
  const instanceByName = new Map(), nameByInstance = new Map();
  /** @type {Map<any,string>} */
  const conflicts = new Map();
  /** @type {Map<string,number>} */
  const ordinary = new Map(), local = new Map(), resets = new Map(), templateResets = new Map();
  /** @type {Map<string,string>} */
  const families = new Map();
  const definitions = new Set();
  for (const [index,{rule,slot}] of declarations.entries()) {
    if (slot !== "rules") continue;
    const {name,op} = rule;
    if (!rule.args && op === "define") {
      if (definitions.has(name)) continue;
      definitions.add(name);
    }
    if (!definitions.has(name) || (names.get(name)?.arity !== undefined) !== !!(rule.args || rule.params)) continue;
    if (rule.params) {
      if (op !== "extend" && names.get(name)?.arity === rule.params.length) templateResets.set(name,index);
      continue;
    }
    if (rule.instance) {
      const call = lowered.get(rule).instance;
      if (names.get(call.call)?.arity !== call.args.length) continue;
      const key = normalizedTemplateCall50(call,patterns).key;
      const old = instanceByName.get(name);
      const other = nameByInstance.get(key);
      if (other && other !== name) conflicts.set(rule,"an instance has at most one public name");
      else if (old === key) conflicts.set(rule,"repeating an instance binding is invalid");
      else {
        if (old !== undefined) nameByInstance.delete(old);
        instanceByName.set(name,key);
        nameByInstance.set(key,name);
        families.set(key,call.call);
        ordinary.delete(name);
      }
      continue;
    }
    const key = rule.args ? normalizedTemplateCall50({call:name,args:lowered.get(rule).args},patterns).key
      : instanceByName.get(name);
    if (key !== undefined) {
      if (rule.args) families.set(key,name);
      if (op !== "extend") resets.set(key,index);
      if (rule.warning) local.set(key,index);
    } else if (rule.warning) ordinary.set(name,index);
    else if (op !== "extend") ordinary.delete(name);
  }
  const warnings = new Set(ordinary.keys());
  for (const [name,key] of instanceByName) {
    const reset = Math.max(resets.get(key) ?? -1,templateResets.get(/** @type {string} */ (families.get(key))) ?? -1);
    if ((local.get(key) ?? -1) >= reset && local.has(key)) warnings.add(name);
  }
  return {warnings,conflicts};
}

/**
 * Bind the declarations in stitch and operand order. Forward references
 * use the first declaration. Edits use the declarations that precede them.
 * @param {{rule:any,document:string,slot:string}[]} declarations
 * @param {Map<string,any[]>} constants
 * @param {string} stage
 * @param {Map<any,any>} lowered
 * @param {{dom:any}[]} documents
 */
export function bindWrittenNames50(declarations,constants,stage,lowered,documents) {
  /** @type {Map<string,{arity:number|undefined,document:string}>} */
  const names = new Map(), prior = new Map();
  for (const {rule,slot,document} of declarations) if (slot === "rules" && !rule.args && rule.op === "define" && !names.has(rule.name)) {
    names.set(rule.name,{arity:rule.params?.length,document});
  }
  const usesTemplates = documents.some(({dom}) => hasUnresolved(dom));
  const declaredConstants = new Set();
  const boundConstants = [];
  for (const {rule,slot} of declarations) if (slot === "constants") {
    if (declaredConstants.has(rule.name) === (rule.op === "define")) continue;
    declaredConstants.add(rule.name);
    boundConstants.push(lowered.get(rule));
  }
  const patternConstants = patternConstantNames(boundConstants);
  const {warnings,conflicts} = publicBindings50(declarations,names,lowered,patternConstants);
  /** @type {Map<string,string>} */
  const versions = new Map();
  for (const {rule,document,slot} of declarations) {
    const captures = slot === "rules" && rule.alternatives ? writtenCaptureFaults50(rule) : null;
    /** @param {string} message */
    const bindingFault = message => located(message,document,rule.at,stage);
    const firstVersion = slot === "constants" && !versions.has(rule.name);
    if (slot === "constants") {
      if (firstVersion && rule.op === "redefine") throw bindingFault(
        `%redefine-const $${rule.name} gives a value to no constant defined before it in stage ${stage}`);
      if (!firstVersion && rule.op === "define") throw bindingFault(
        `%const $${rule.name} is already defined in stage ${stage}, in ${versions.get(rule.name)}; %redefine-const gives it a new value`);
      versions.set(rule.name,document);
    } else if (slot === "rules") {
      const earlier = prior.get(rule.name);
      const arity = rule.params?.length;
      if (rule.args) {
        if (earlier?.arity === undefined) throw bindingFault("an instance edit requires an earlier template");
      } else if (rule.op === "define") {
        if (earlier) {
          if (arity !== undefined) throw bindingFault(`duplicate template ${rule.name}`);
          if (earlier.arity !== undefined) throw bindingFault("a template and an ordinary rule cannot share a name");
          if (usesTemplates) throw bindingFault(`duplicate rule ${rule.name}`);
          throw bindingFault(`%rule ${rule.name} is already defined, in ${earlier.document}; %redefine-rule replaces a rule`);
        }
        prior.set(rule.name,{arity,document});
      } else if (arity !== undefined) {
        if (earlier?.arity !== arity) throw bindingFault(
          `template ${rule.name} requires an earlier declaration with the same arity`);
      } else if (earlier?.arity !== undefined) {
        throw bindingFault("a template and an ordinary rule cannot share a name");
      } else if (!earlier) {
        const action = rule.op === "extend" ? "extends a rule that is not defined before it" : "replaces no rule defined before it";
        throw bindingFault(`%${rule.op}-rule ${rule.name} ${action}`);
      }
    }
    const ranking = slot === "directives" && rule.name === "ambiguity-resolution";
    /** @type {{node:any,slot?:string,at?:number[],actual:boolean,suppression?:string}[]} */
    const pending = [{node:rule,slot,at:rule.at,actual:false}];
    while (pending.length) {
      const entry = /** @type {typeof pending[number]} */ (pending.pop());
      const {node,suppression} = entry;
      if (suppression !== undefined) {
        if (suppression !== "_" && !warnings.has(suppression)) throw bindingFault(
          `suppression code ${suppression} is not a warning of stage ${stage}`);
        continue;
      }
      const actual = entry.actual || entry.slot === "argument";
      const at = Array.isArray(node.at) ? node.at : entry.at;
      const kind = recordKind50(node,entry.slot);
      const capture = captures?.get(node);
      if (capture) throw located(capture,document,at);
      const name = typeof node.const === "string" ? node.const : node.apply ?? node.constant;
      if (typeof name === "string" && name !== "INPUTS" && !constants.has(name)) {
        const description = slot === "constants" ? `the constant $${name} is not defined`
          : `$${name} is not defined in stage ${stage}`;
        throw located(description,document,at);
      }
      if (firstVersion && (node.const === rule.name || node.apply === rule.name)) {
        throw located(`$${rule.name} calls itself, a cycle of constants`,document,rule.at);
      }
      const call = node.call ?? (kind === "edit" ? rule.name : undefined);
      if (call !== undefined) {
        const arity = names.get(call)?.arity;
        if (arity === undefined) throw located(`unknown template ${call}`,document,at,stage);
        if (arity !== node.args.length) throw located(`template ${call} expects ${arity} arguments`,document,at,stage);
      }
      if (typeof node.param === "string" && !rule.params?.includes(node.param)) {
        throw located(`unknown parameter @${node.param}`,document,at);
      }
      const reference = kind === "ruleArgument" || kind === "ruleTarget" ? node.rule
        : kind === "patternName" && (actual || ranking) ? node.name
        : kind === "reference" && !isTerminalName(node.ref) ? node.ref : undefined;
      if (reference !== undefined) {
        if (!actual && kind !== "patternName" && names.get(reference)?.arity !== undefined) {
          throw located("a bare template reference must name one instance",document,at,stage);
        }
        if (!names.has(reference)) {
          throw located(`${reference} is not a rule of stage ${stage}`,document,
            actual || ranking ? at : rule.at,actual || ranking ? undefined : stage);
        }
      }
      const children = operandFields50(node,entry.slot);
      const codes = node === rule && slot === "rules" ? rule.suppressWarnings : undefined;
      if (codes && !node.emit) {
        for (const suppression of codes.slice().reverse()) pending.push({node:null,suppression,actual});
      }
      for (const [key,child,childSlot] of children.reverse()) {
        pending.push({node:child,slot:childSlot,at,actual});
        if (codes && key === "emit") {
          for (const suppression of codes.slice().reverse()) pending.push({node:null,suppression,actual});
        }
      }
    }
    const conflict = conflicts.get(rule);
    if (conflict) throw bindingFault(conflict);
  }
}
