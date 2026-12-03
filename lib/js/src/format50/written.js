// The written checks of a stitched stage that the loader runs after it
// lowers the stage: the binding of the names of constants (docs/engine.md, "Load and specialization").

import { GencmuError } from "../errors.js";

/**
 * @param {string} description
 * @param {any} document
 * @param {any} at
 */
function located(description, document, at) {
  return new GencmuError("grammar", description, { document, ...(at ? { line: at[0], column: at[1] } : {}) });
}

/**
 * Each constant that a clause of a stage reads has a definition in the
 * stage, as the loader rejects unknown names (docs/notation.md, "Constants"). The
 * recognizer checks the clauses that it reads, when the stage builds its
 * grammar. This check runs after that, and it also covers the clauses that
 * only the stage evaluates, such as the items of an emission list. The
 * first unknown read of a rule, in written order, fails.
 * @param {{rule: any, document: string}[]} rules
 * @param {Map<string, any>} constants the versions of each constant of the stage
 * @param {string} stage the name of the stage
 */
export function undefinedConstants(rules, constants, stage) {
  for (const { rule, document } of rules) {
    /** @type {any[]} */
    const unknown = [];
    const pending = [rule.term, rule.conditions, rule.error, rule.warning, rule.emit,
      ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term)];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) pending.push(item);
        continue;
      }
      for (const field of ["const", "apply", "constant"]) {
        const name = node[field];
        if (typeof name === "string" && name !== "INPUTS" && !constants.has(name)) unknown.push({ name, at: node.at });
      }
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
    if (!unknown.length) continue;
    const position = (/** @type {any} */ at) => Array.isArray(at) ? at[0] * 1e6 + at[1] : Infinity;
    unknown.sort((left, right) => position(left.at) - position(right.at));
    throw located(`$${unknown[0].name} is not defined in stage ${stage}`, document, unknown[0].at);
  }
}
