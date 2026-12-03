// The written checks of a stitched stage that the loader runs after it
// lowers the stage: the binding of the names of constants (docs/engine.md, "Load and specialization").

import { operandFields50, recordKind50 } from "./records.js";
import { templateDeclaration } from "../template-nodes.js";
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

/**
 * Bind body and pattern names in the order of their written declarations.
 * Work on the stitched source so that an unused template or a deferred
 * expression keeps its directly written names.
 * @internal
 * @param {any} stage
 * @param {Map<string, any>} constants
 */
export function bindWrittenRulesAndPatterns50(stage, constants) {
  const rules = new Map();
  for (const run of stage.documents) for (const rule of run.dom.rules) {
    if (rule.op !== "extend" && templateDeclaration(rule) !== "exact") rules.set(rule.name, rule);
  }
  for (const run of stage.documents) {
    /** @type {[any, string][]} */
    const declarations = [...run.dom.rules.map((/** @type {any} */ node) => [node,"rules"]),
      ...run.dom.constants.map((/** @type {any} */ node) => [node,"constants"]),
      ...run.dom.directives.map((/** @type {any} */ node) => [node,"directives"])];
    declarations.sort(([a],[b]) => a.at[0]-b.at[0] || a.at[1]-b.at[1]);
    for (const [declaration, slot] of declarations) {
      /** @type {[any, string | undefined, any][]} */
      const pending = [[declaration, slot, declaration.at]];
      while (pending.length) {
        const [node, place, inherited] = /** @type {[any, string | undefined, any]} */ (pending.pop());
        const kind = recordKind50(node, place);
        const at = kind ? node.at ?? inherited : inherited;
        const name = kind === "patternName" ? node.name :
          kind === "reference" && !/^[A-Z_]/.test(node.ref) ? node.ref :
          kind === "ruleTarget" || kind === "ruleArgument" ? node.rule : undefined;
        if (name !== undefined && !rules.has(name)) {
          throw located(`${name} is not a rule of stage ${stage.name}`,run.path,at);
        }
        const read = kind === "patternConstant" ? node.constant :
          kind === "constantReference" ? node.const : kind === "application" ? node.apply : undefined;
        if (read !== undefined && read !== "INPUTS" && !constants.has(read)) {
          throw located(`$${read} is not defined in stage ${stage.name}`,run.path,at);
        }
        if (kind === "call" || kind === "patternCall" || kind === "patternCallWithChildren" || kind === "edit") {
          const family = node.call ?? node.name;
          const params = rules.get(family)?.params;
          if (!params) throw located(`unknown template ${family}`,run.path,at);
          else if (params.length !== node.args.length) {
            throw located(`template ${family} expects ${params.length} arguments`,run.path,at);
          }
        }
        for (const [, child, childPlace] of operandFields50(node, place).reverse()) {
          pending.push([child, childPlace, at]);
        }
      }
    }
  }
}
