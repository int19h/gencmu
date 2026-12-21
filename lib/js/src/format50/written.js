// The written checks of a stitched stage that the loader runs after it
// lowers the stage: the binding of the names of constants, and the form of
// the arguments of the templates (docs/engine.md, "Load and specialization").

import { GencmuError } from "../errors.js";
import { BOUNDARY_METHODS } from "../clause-walk.js";
import { NATIVE_CHOOSE50 } from "../methods.js";
import { patternParts } from "../patterns.js";
import { operandFields50, recordKind50 } from "./records.js";

/** The written targets that remain in a failed pattern operand. @internal @type {WeakMap<object, any>} */
export const failedPatternUse50 = new WeakMap();

/**
 * The nominal targets of applicable, bound uses. A Boolean test cannot
 * hide a written atom. A choice of operand can change which atom it uses.
 * @internal
 * @param {{ node:any, document?:string, use:string }[]} roots
 */
export function boundPatternUses50(roots) {
  /** @typedef {{name:string, definite:boolean, at?:[number, number]}} Target */
  /** @type {WeakMap<object, Map<string, Target>>} */
  const known = new WeakMap();
  /** @param {Map<string, Target>} targets @param {Target} entry */
  const add = (targets, entry) => {
    const old = targets.get(entry.name);
    if (!old || entry.definite && !old.definite) targets.set(entry.name, entry);
  };
  /** @param {any} root @returns {Map<string, Target>} */
  const collect = root => {
    const old = known.get(root);
    if (old) return old;
    /** @type {Map<string, Target>} */
    const targets = new Map();
    const pending = [root];
    const visited = new WeakSet();
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object" || node instanceof Set || visited.has(node)) continue;
      visited.add(node);
      const failed = failedPatternUse50.get(node);
      if (failed) pending.push(failed);
      if (node.method === NATIVE_CHOOSE50) {
        pending.push(node.receiver);
        const known = node.receiver.tag ? true : node.receiver.emptySet ? false : node.receiver.if?.constant;
        if (typeof known === "boolean") {
          pending.push(node.args[known ? 0 : 1]);
        } else {
          const yes = collect(node.args[0]);
          const no = collect(node.args[1]);
          for (const target of yes.values()) add(targets, { ...target, definite: target.definite && no.get(target.name)?.definite === true });
          for (const target of no.values()) add(targets, { ...target, definite: target.definite && yes.get(target.name)?.definite === true });
        }
        continue;
      }
      if (node.pattern) {
        const patterns = [node.pattern];
        while (patterns.length) {
          const pattern = patterns.pop();
          if (pattern.name) add(targets, { name: pattern.name, at: pattern.at, definite: true });
          for (const part of patternParts(pattern)) patterns.push(part);
        }
        continue;
      }
      if (BOUNDARY_METHODS.has(node.method)) {
        for (const target of node.args) if (target.rule) add(targets, { name: target.rule, at: target.at, definite: true });
        continue;
      }
      for (const child of Object.values(node)) if (child && typeof child === "object") pending.push(child);
    }
    if (root && typeof root === "object") known.set(root, targets);
    return targets;
  };
  return roots.flatMap(({ node, document, use }) =>
    [...collect(node).values()].map(target => ({ ...target, document, use })));
}

/**
 * The written targets of a template definition, as one instance reads them:
 * each formal that the instance binds to a rule names that rule.
 * @internal
 * @param {any} node
 * @param {Map<string, string>} rules the rule of each formal
 * @param {boolean} [pattern]
 * @returns {any}
 */
export function instanceTargets50(node, rules, pattern = false) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(item => instanceTargets50(item, rules, pattern));
  if (typeof node.param === "string" && rules.has(node.param)) {
    const { param, ...rest } = node;
    return pattern ? { ...rest, name: rules.get(param) } : { ...rest, rule: rules.get(param) };
  }
  return Object.fromEntries(Object.entries(node).map(([key, value]) =>
    [key, key === "at" ? value : instanceTargets50(value, rules, pattern || key === "pattern")]));
}

/**
 * The written operands of one rule. The slot comes from the record table.
 * The use is the clause or term that owns the operand.
 * @internal
 * @param {any} rule
 * @param {WeakMap<object, {node:any, owner?:any, slot:string | undefined, use:string}[]>} bindings
 * @returns {{node:any, owner?:any, slot:string | undefined, use:string}[]}
 */
export function bindWrittenRulesAndPatterns50(rule, bindings) {
  const bound = bindings.get(rule);
  if (bound) return bound;
  /** @type {{node:any, owner?:any, slot:string | undefined, use:string}[]} */
  const sources = [
    { node: rule.instance, slot: "instance", use: "head" },
    { node: rule.args, slot: "argument[]", use: "head" },
    { node: rule.term, slot: "expression", use: "term" },
    ...(rule.alternatives ?? []).flatMap((/** @type {any} */ alternative) => [
      { node: alternative.expr, slot: "body", use: "body" },
      { node: alternative.term, slot: "expression", use: "term" },
    ]),
    ...(rule.conditions ?? []).map((/** @type {any} */ node) => ({ node, owner: node, slot: "expression", use: "condition" })),
    { node: rule.error, slot: "expression", use: "message" },
    { node: rule.warning, slot: "expression", use: "message" },
    { node: rule.emit, slot: "emission", use: "output" },
  ];
  const records = writtenOperands(sources);
  bindings.set(rule, records);
  return records;
}

/** @param {{node:any, owner?:any, slot:string | undefined, use:string}[]} sources */
function writtenOperands(sources) {
  /** @type {typeof sources} */
  const records = [];
  const pending = sources.slice().reverse();
  while (pending.length) {
    const item = /** @type {typeof sources[number]} */ (pending.pop());
    const { node, owner, slot, use } = item;
    if (!node || typeof node !== "object") continue;
    if (!Array.isArray(node)) records.push(item);
    const operands = operandFields50(node, slot);
    for (let index = operands.length - 1; index >= 0; index--) {
      const [, child, field] = operands[index];
      pending.push({ node: child, owner, slot: field, use });
    }
  }
  return records;
}

/**
 * @param {string} description
 * @param {any} document
 * @param {any} at
 */
function located(description, document, at) {
  return new GencmuError("grammar", description, { document, ...(at ? { line: at[0], column: at[1] } : {}) });
}

/**
 * A declaration of a stage whose written names the loader binds: a rule,
 * one version of a constant with its index among the versions, or a
 * feature declaration with its conditions.
 * @internal
 * @typedef {{rule: any, document: string} | {constant: any, document: string, index: number} | {feature: any, document: string}} WrittenDeclaration50
 */

/**
 * Bind the written names before any specialization can discard an arm, in
 * the order of docs/engine.md, "2. Grammars". First come the constant
 * versions in written order. Then come the constant and function
 * references of the rules and of the feature declarations, in written
 * order. The operands of each declaration go in expression order. The
 * stage then checks its resolution directive and its start rule. The
 * function that this returns binds the final rule names afterwards, in
 * every owner: rules, constant versions and feature declarations, including
 * function bodies that nothing calls and nested call arguments. A final
 * rule name is a body reference, a rule actual, a recognition or neighbor
 * target or a template call. A pattern atom tests the name of a node and
 * needs no declaration: an atom that names no rule matches no node.
 * @internal
 * @param {WrittenDeclaration50[]} declarations in written order
 * @param {{rule: any, document: string}[]} rules
 * @param {Map<string, {record:any, document:string}[]>} constants the versions of each constant of the stage
 * @param {string} stage the name of the stage
 * @param {Parameters<typeof bindWrittenRulesAndPatterns50>[1]} bindings
 * @returns {() => void} the binding of the final rule names
 */
export function bindWrittenNames50(declarations, rules, constants, stage, bindings) {
  const names = new Set(rules.map(({rule}) => rule.name));
  const templates = new Set(rules.filter(({rule}) => rule.params).map(({rule}) => rule.name));
  /** @param {any[]} nodes */
  const expressions = nodes => writtenOperands(nodes.map(node => ({ node, slot: "expression", use: "constant" })));
  /**
   * The written operands of one declaration, with its document and place.
   * @param {WrittenDeclaration50} declaration
   */
  const operandsOf = declaration => "rule" in declaration ? bindWrittenRulesAndPatterns50(declaration.rule, bindings)
    : "constant" in declaration ? expressions([declaration.constant.value])
      : expressions(declaration.feature.conditions50 ?? []);
  /** @param {any} node */
  const constantName = node => {
    const name = node.const ?? node.apply ?? node.constant;
    return typeof name === "string" && name !== "INPUTS" ? name : undefined;
  };
  // A constant version that reads an undefined constant keeps the message
  // of the binding rule for constants.
  for (const declaration of declarations) {
    if (!("constant" in declaration)) continue;
    const { constant, document, index } = declaration;
    for (const { node } of operandsOf(declaration)) {
      const name = constantName(node);
      if (name === undefined) continue;
      if (!constants.has(name)) throw located(`the constant $${name} is not defined`, document, node.at ?? constant.at);
      if (index === 0 && name === constant.name) throw located(`$${name} calls itself, a cycle of constants`, document, constant.at);
    }
  }
  for (const declaration of declarations) {
    if ("constant" in declaration) continue;
    const { document } = declaration;
    for (const { node } of operandsOf(declaration)) {
      const name = constantName(node);
      if (name === undefined || constants.has(name)) continue;
      if ("rule" in declaration) throw located(`$${name} is not defined in stage ${stage}`, document, node.at ?? declaration.rule.at);
      throw located(`a %features condition cannot read $${name}, which is not defined`, document, node.at ?? declaration.feature.at);
    }
  }
  return () => {
    for (const declaration of declarations) {
      const { document } = declaration;
      const at = "rule" in declaration ? declaration.rule.at : "constant" in declaration ? declaration.constant.at : declaration.feature.at;
      for (const { node, slot } of operandsOf(declaration)) {
        const kind = recordKind50(node, slot);
        const name = kind === "ruleArgument" || kind === "ruleTarget" ? node.rule :
          kind === "reference" && !/^[A-Z_]/.test(node.ref) ? node.ref : undefined;
        if (typeof name === "string" && !names.has(name)) {
          throw located(`${name} is not a rule of stage ${stage}`, document, node.at ?? at).withLocation({stage});
        }
        if (typeof node.call === "string" && !templates.has(node.call)) {
          throw located(`unknown template ${node.call}`, document, node.at ?? at).withLocation({stage});
        }
      }
    }
  };
}

// The methods whose arguments are no expressions: a query body, neighbor
// targets, a family and a literal key.
const NON_EXPRESSION_ARGUMENTS = new Set(["parse", "followed-by", "preceded-by", "without-elision-except", "has", "has-value"]);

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
    find([rule.alternatives, rule.term, rule.conditions, rule.message, rule.emit, rule.instance], document, own, rule.params ?? []);
    // An edit head of one instance names its call.
    if (rule.args && !rule.params) find({ call: rule.name, args: rule.args, at: rule.at }, document, undefined, []);
  }
  for (const { record, document } of constants) find(record.value, document, undefined, []);
  for (const { directive, document } of directives) find(directive.steps, document, undefined, []);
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

