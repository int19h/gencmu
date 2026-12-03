// The written checks of a stitched stage that the loader runs after it
// lowers the stage (docs/engine.md, "Load and specialization").

import { GencmuError } from "../errors.js";
import { isTerminalName } from "../grammar.js";
import { operandFields50, recordKind50 } from "./records.js";

/**
 * @param {string} description
 * @param {any} document
 * @param {any} at
 */
function located(description, document, at) {
  return new GencmuError("grammar", description, { document, ...(at ? { line: at[0], column: at[1] } : {}) });
}

/**
 * Bind constant reads and rule names in actuals against the stitched stage.
 * This also covers unused arguments and publication expressions.
 * Report the first unbound name of a declaration in written order.
 * @param {{rule: any, document: string, slot: string}[]} rules
 * @param {Map<string, any>} constants the versions of each constant of the stage
 * @param {string} stage the name of the stage
 */
export function bindWrittenNames50(rules, constants, stage) {
  const names = new Set(rules.filter(({slot}) => slot === "rules").map(({rule}) => rule.name));
  for (const { rule, document, slot } of rules) {
    /** @type {any[]} */
    const unknown = [];
    const pending = [rule];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) pending.push(item);
        continue;
      }
      for (const field of ["const", "apply", "constant"]) {
        const name = node[field];
        if (typeof name === "string" && name !== "INPUTS" && !constants.has(name)) unknown.push({ description: `$${name} is not defined in stage ${stage}`, at: node.at ?? rule.at });
      }
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
    /** @type {{node:any, slot?:string, at?:number[], actual:boolean}[]} */
    const operands = [{node:rule, slot, at:rule.at, actual:false}];
    while (operands.length) {
      const entry = /** @type {typeof operands[number]} */ (operands.pop());
      const {node, slot} = entry;
      const actual = entry.actual || slot === "argument";
      const at = Array.isArray(node.at) ? node.at : entry.at;
      if (actual) {
        const kind = recordKind50(node,slot);
        const name = kind === "ruleArgument" || kind === "ruleTarget" ? node.rule
          : kind === "patternName" ? node.name
          : kind === "reference" && !isTerminalName(node.ref) ? node.ref : undefined;
        if (name !== undefined && !names.has(name)) unknown.push({description:`${name} is not a rule of stage ${stage}`,at});
      }
      for (const [, child, childSlot] of operandFields50(node,slot).reverse()) {
        operands.push({node:child, slot:childSlot, at, actual});
      }
    }
    if (!unknown.length) continue;
    const position = (/** @type {any} */ at) => Array.isArray(at) ? at[0] * 1e6 + at[1] : Infinity;
    unknown.sort((left, right) => position(left.at) - position(right.at));
    throw located(unknown[0].description, document, unknown[0].at);
  }
}
