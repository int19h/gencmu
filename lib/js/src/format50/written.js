// The written checks of a stitched stage that the loader runs after it
// lowers the stage: the binding of the names of constants, and the form of
// the arguments of the templates (docs/engine.md, "Load and specialization").

import { operandFields50, recordKind50 } from "./records.js";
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
    if (rule.op !== "extend") rules.set(rule.name, rule);
  }
  for (const run of stage.documents) {
    /** @type {[any, string][]} */
    const declarations = [...run.dom.rules.map((/** @type {any} */ node) => [node,"rules"]),
      ...run.dom.constants.map((/** @type {any} */ node) => [node,"constants"]),
      ...run.dom.directives.map((/** @type {any} */ node) => [node,"directives"])];
    declarations.sort(([a],[b]) => a.at[0]-b.at[0] || a.at[1]-b.at[1]);
    for (const [declaration, slot] of declarations) {
      /** @type {{message:string,at:[number,number]}[]} */
      const faults = [];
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
          faults.push({message:`${name} is not a rule of stage ${stage.name}`,at});
        }
        const read = kind === "patternConstant" ? node.constant :
          kind === "constantReference" ? node.const : kind === "application" ? node.apply : undefined;
        if (read !== undefined && read !== "INPUTS" && !constants.has(read)) {
          faults.push({message:`$${read} is not defined in stage ${stage.name}`,at});
        }
        if (kind === "call" || kind === "patternCall" || kind === "patternCallWithChildren") {
          const params = rules.get(node.call)?.params;
          if (!params) faults.push({message:`unknown template ${node.call}`,at});
          else if (params.length !== node.args.length) {
            faults.push({message:`template ${node.call} expects ${params.length} arguments`,at});
          }
        }
        for (const [, child, childPlace] of operandFields50(node, place).reverse()) {
          pending.push([child, childPlace, at]);
        }
      }
      if (faults.length) {
        faults.sort((a,b) => a.at[0]-b.at[0] || a.at[1]-b.at[1]);
        throw located(faults[0].message,run.path,faults[0].at);
      }
    }
  }
}

// The methods whose arguments are no expressions: a query body, neighbor
// targets, a family and a literal key.
const NON_EXPRESSION_ARGUMENTS = new Set(["parse", "waiting-for", "followed-by", "preceded-by", "without-elision-except", "has", "has-value"]);

/**
 * The parameters that stand in an expression in one clause (docs/engine.md, "Arguments and
 * substitution"): in a term, a condition, a message or an output item,
 * outside a pattern, a query body and the arguments of a neighbor test.
 * @param {any} root
 * @param {Set<string>} out
 */
function expressionParameters(root, out) {
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push(item);
      continue;
    }
    if (typeof node.param === "string") out.add(node.param);
    for (const [key, value] of Object.entries(node)) {
      if (node.method === "live-prefix" && key === "args") {
        for (const endpoint of node.args.slice(1)) pending.push(endpoint);
        continue;
      }
      if (key === "at" || key === "pattern" || key === "args" && NON_EXPRESSION_ARGUMENTS.has(node.method)) continue;
      if (value && typeof value === "object") pending.push(value);
    }
  }
}

/**
 * Each argument for a parameter that stands in an expression is a marked
 * expression, a string, a constant or a parameter. A tag, a rule, a body
 * or a call has no form as an expression (docs/engine.md, "Arguments and
 * substitution"). A parameter that a template passes on to such a
 * parameter stands in an expression too. The calls are those of the rules,
 * the constants and the directives of a stage, patterns included.
 * @param {{rule: any, document: string}[]} rules
 * @param {{record: any, document: string}[]} constants
 * @param {{directive: any, document: string}[]} directives
 */
export function expressionArguments(rules, constants, directives) {
  // The positions of each template that stand in an expression, in any of
  // its statements. Each statement names its own parameters, and binding
  // is by position (docs/engine.md §2.3), so a position keeps the name that
  // the first such statement gives it.
  /** @type {Map<string, Map<number, string>>} */
  const positions = new Map();
  for (const { rule } of rules) {
    if (!rule.params) continue;
    /** @type {Set<string>} */
    const out = new Set();
    for (const clause of [rule.term, rule.conditions, rule.message, rule.emit, ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term)]) {
      expressionParameters(clause, out);
    }
    const own = positions.get(rule.name) ?? new Map();
    rule.params.forEach((/** @type {string} */ name, /** @type {number} */ index) => {
      if (out.has(name) && !own.has(index)) own.set(index, name);
    });
    positions.set(rule.name, own);
  }
  if (!positions.size) return;
  /** @type {{call: any, document: string, template: string | undefined, params: string[]}[]} */
  const calls = [];
  /**
   * @param {any} root
   * @param {string} document
   * @param {string | undefined} template
   * @param {string[]} params the parameters of the statement that holds the root
   */
  const find = (root, document, template, params) => {
    const pending = [root];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) pending.push(item);
        continue;
      }
      if (typeof node.call === "string" && Array.isArray(node.args) && positions.has(node.call)) calls.push({ call: node, document, template, params });
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
  };
  for (const { rule, document } of rules) {
    const own = rule.params ? rule.name : undefined;
    find([rule.alternatives, rule.term, rule.conditions, rule.message, rule.emit, rule.instance, rule.diagnose], document, own, rule.params ?? []);
    // An edit head of one instance names its call.
    if (rule.args && !rule.params) find({ call: rule.name, args: rule.args, at: rule.at }, document, undefined, []);
  }
  for (const { record, document } of constants) find(record.value, document, undefined, []);
  for (const { directive, document } of directives) {
    const operand = directive.name === "unit" ? directive.target : directive.steps;
    if (operand) find(operand, document, undefined, []);
  }
  // A parameter that a template passes to a position in an expression
  // stands in an expression of that template too, at its own position.
  let changed = true;
  while (changed) {
    changed = false;
    for (const { call, template, params } of calls) {
      if (template === undefined) continue;
      const target = /** @type {Map<number, string>} */ (positions.get(call.call));
      const own = /** @type {Map<number, string>} */ (positions.get(template));
      call.args.forEach((/** @type {any} */ arg, /** @type {number} */ index) => {
        if (typeof arg?.param !== "string" || !target.has(index)) return;
        const at = params.indexOf(arg.param);
        if (at >= 0 && !own.has(at)) {
          own.set(at, arg.param);
          changed = true;
        }
      });
    }
  }
  for (const { call, document } of calls) {
    const target = /** @type {Map<number, string>} */ (positions.get(call.call));
    call.args.forEach((/** @type {any} */ arg, /** @type {number} */ index) => {
      if (!target.has(index) || !arg || typeof arg !== "object") return;
      if (arg.expression !== undefined || arg.literal !== undefined || typeof arg.param === "string") return;
      throw located(`the argument for @${target.get(index)} of ${call.call} stands in an expression, which takes a marked expression (=…), a string or a constant`,
        document, arg.at ?? call.at);
    });
  }
}

