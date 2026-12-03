// Bind references in the records of a stitched stage before lowering.
import { GencmuError } from "../errors.js";
import { isTerminalName } from "../grammar.js";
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

// Register the declarations before the ordered walk. A name without a
// position keeps the site of its containing operand.
/**
 * Bind constant reads and rule names in actuals against the stitched stage.
 * This also covers unused arguments and publication expressions.
 * Report the first unbound name of a declaration in written order.
 * @param {{rule: any, document: string, slot: string}[]} rules
 * @param {Map<string, any>} constants the versions of each constant of the stage
 * @param {string} stage the name of the stage
 */
export function bindWrittenNames50(rules,constants,stage) {
  const names = new Set(), templates = new Map();
  for (const {rule,slot} of rules) if (slot === "rules" && rule.op === "define") {
    names.add(rule.name);
    if (rule.params) templates.set(rule.name,rule.params.length);
  }
  const priorRules = new Set(), priorTemplates = new Map(), versions = new Set();
  for (const {rule,document,slot} of rules) {
    const captures = slot === "rules" && rule.alternatives ? writtenCaptureFaults50(rule) : null;
    const firstVersion = slot === "constants" && !versions.has(rule.name);
    if (slot === "constants") {
      if (firstVersion && rule.op === "redefine") throw located(
        `%redefine-const $${rule.name} gives a value to no constant defined before it in stage ${stage}`,document,rule.at);
      versions.add(rule.name);
    } else if (slot === "rules") {
      if (rule.args) {
        if (!priorTemplates.has(rule.name)) {
          throw located("an instance edit requires an earlier template",document,rule.at);
        }
      } else if (rule.params) {
        if (rule.op !== "define" && priorTemplates.get(rule.name) !== rule.params.length) {
          throw located(`template ${rule.name} requires an earlier declaration with the same arity`,document,rule.at);
        }
        priorTemplates.set(rule.name,rule.params.length);
      } else {
        if (rule.op !== "define" && !priorRules.has(rule.name)) {
          const action = rule.op === "extend" ? "extends a rule that is not defined before it" : "replaces no rule defined before it";
          throw located(`%${rule.op}-rule ${rule.name} ${action}`,document,rule.at);
        }
        priorRules.add(rule.name);
      }
    }
    const ranking = slot === "directives" && rule.name === "ambiguity-resolution";
    /** @type {{node:any,slot?:string,at?:number[],actual:boolean}[]} */
    const pending = [{node:rule,slot,at:rule.at,actual:false}];
    while (pending.length) {
      const entry = /** @type {typeof pending[number]} */ (pending.pop());
      const {node} = entry;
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
        const arity = templates.get(call);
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
        if (!actual && kind !== "patternName" && templates.has(reference)) {
          throw located("a bare template reference must name one instance",document,at,stage);
        }
        if (!names.has(reference)) {
          throw located(`${reference} is not a rule of stage ${stage}`,document,
            actual || ranking ? at : rule.at,actual || ranking ? undefined : stage);
        }
      }
      for (const [,child,childSlot] of operandFields50(node,entry.slot).reverse()) {
        pending.push({node:child,slot:childSlot,at,actual});
      }
    }
  }
}
