// Evaluates format 50 expressions on a chosen tree (engine §10). The
// recognizer evaluates the conditions that recognition needs. This module
// evaluates what runs after the choice: bag terms, the defaults function,
// emission terms and messages.

import { GencmuError } from "../errors.js";
import { compareCodePoints } from "../tags.js";
import { BARE, Bag, CLASS_KEY, Deferred, counts50, evidencedKeySet, keySet, valued } from "./bag.js";
import { hooks } from "../testing.js";
import { versionIndex } from "./versions.js";
import { refusal } from "./refusals.js";
import { COMPARED, comparisonFault } from "./signatures.js";


/** A function value: one parameter and a body, closed over its scope. */
export class Fn {
  /**
   * @param {any} param
   * @param {any} body
   * @param {any} scope
   */
  constructor(param, body, scope) {
    this.param = param;
    this.body = body;
    this.scope = scope;
  }
}

/**
 * The forest of a query after the choice of a parse. The stage answers its
 * tests on the chosen derivation through the recognizer's evaluator.
 */
export class Forest {
  /**
   * @param {any} node the query record
   * @param {any} scope the scope of its evaluation
   */
  constructor(node, scope) {
    this.node = node;
    this.scope = scope;
  }
}

const QUERIES = new Set(["parse", "error-free", "followed-by", "preceded-by"]);

/** A half-open window on the input of a stage. */
export class Span {
  /**
   * @param {StageData} stage
   * @param {number} start
   * @param {number} end
   */
  constructor(stage, start, end) {
    this.stage = stage;
    this.start = start;
    this.end = end;
  }
}

/**
 * What an expression can read of its stage.
 * @typedef {object} StageData
 * @property {any[]} tokens the input tokens of the stage, as format 50 tokens
 * @property {string[]} sourceText the original text as code points
 * @property {(token: any, index: number) => any} leaf the input leaf of a token
 * @property {Set<string>} features the features that are on
 * @property {Map<string, any[]>} constants the versions of each constant
 * @property {(kind: string, node: any, scope: any) => any} [lateQuery] runs a query after the choice of a parse
 * @property {(receiver: any, scope?: any) => Vocabulary | undefined} [vocabulary] the vocabulary of a receiver of .classify, by its
 *   constant name or its closed expression
 * @property {string} [stageName] the name of the stage, which a report of the oracle names
 */

/**
 * @typedef {{scope: string, has: (name: string) => boolean}} Vocabulary the names that a possible supplier of a receiver of
 *   .classify gives, which each reference of its table names, and how a message names their scope
 */

/**
 * @param {any} description
 * @param {any} at
 * @param {any} document
 */
export function evaluationError(description, at, document) {
  return new GencmuError("grammar", description, { ...(document ? { document } : {}), ...(at ? { line: at[0], column: at[1] } : {}) });
}

/**
 * A refusal of the late path: a form that it cannot run after the choice
 * of a parse. The error carries its reason, which a test of the engine
 * reads (oracle.js), and which no result shows.
 * @param {string} description
 * @param {any} at
 * @param {any} document
 * @param {"late-form" | "late-restoration"} [reason]
 */
export function lateRefusal(description, at, document, reason = "late-form") {
  const error = evaluationError(description, at, document);
  Object.defineProperty(error, "refusal", { value: reason, enumerable: false });
  return refusal(error);
}

/**
 * Joins strings with `+`, so that the engine shares the parts and does not
 * copy them. A run of one rule joins the value of its child at each level,
 * and a copy at each level costs the square of the run (engine §3.7).
 * @param {string[]} parts
 * @param {string} separator
 */
function concatenate(parts, separator) {
  counts50.joinParts += parts.length;
  let text = "";
  for (const [index, part] of parts.entries()) text = index ? text + separator + part : part;
  return text;
}

/**
 * Whether an expression is a set of patterns with at least one operator,
 * such as `#A ∖ ∅` or `#⁅ a b ⁆ ∪ $P` (docs/notation.md, "Pattern forms and binding"). An operand can be a
 * constant, but one operand at least is a written pattern, so that a set
 * of key-set constants stays a key set.
 * @param {any} node
 */
export function isPatternSet(node, nested = false) {
  const operands = node?.union ?? node?.intersection ?? node?.difference;
  if (!operands) return false;
  // A written pattern at the top makes the whole set a set of patterns. A
  // nested set of empty sets is then one too.
  const operand = (/** @type {any} */ item) => item.pattern !== undefined || item.emptySet || item.const !== undefined || isPatternSet(item, true);
  const written = (/** @type {any} */ item) => item.pattern !== undefined || isPatternSet(item);
  return operands.every(operand) && (nested || operands.some(written));
}

export class Evaluator {
  /** @param {StageData} stage */
  constructor(stage) {
    this.stage = stage;
    /** @type {Map<any, any>} */
    this.constantValues = new Map();
    /** @type {() => Bag} the bag of the input keys of the stage */
    this.inputs = () => new Bag();
  }

  /**
   * @param {any} description
   * @param {any} node
   * @param {any} scope
   * @returns {never}
   */
  fail(description, node, scope) {
    throw evaluationError(description, node?.at, scope?.document);
  }

  /**
   * The value of a constant version.
   * @param {string} name
   * @param {number} index
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  constant(name, index, node, scope) {
    const versions = this.stage.constants.get(name);
    if (!versions || index < 0) this.fail(`the constant $${name} is not defined`, node, scope);
    const version = versions[Math.min(index, versions.length - 1)];
    if (this.constantValues.has(version)) return this.constantValues.get(version);
    const own = { name, index: versions.indexOf(version) };
    const constantScope = { constant: own, items: [], names: new Map(), document: version.document };
    /** @type {any} */
    const value = version.record.value.lambda !== undefined
      ? new Fn(version.record.value.lambda, version.record.value.body, constantScope)
      : this.evaluate(version.record.value, constantScope);
    this.constantValues.set(version, value);
    return value;
  }

  /**
   * @param {any} name
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  constantReference(name, node, scope) {
    const versions = this.stage.constants.get(name);
    return this.constant(name, versionIndex(name, scope.constant, versions?.length ?? 0), node, scope);
  }

  /**
   * Applies a function value to one argument.
   * @param {any} fn
   * @param {any} argument
   * @param {any} node
   * @returns {any}
   */
  applyFunction(fn, argument, node) {
    if (!(fn instanceof Fn)) this.fail("only a function can take an argument", node, fn?.scope);
    const names = new Map(fn.scope.names);
    if (fn.param) names.set(fn.param, argument);
    return this.evaluate(fn.body, { ...fn.scope, names, items: [...fn.scope.items, argument] });
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  predicate(node, scope) {
    if (node.lambda !== undefined) return new Fn(node.lambda, node.body, scope);
    /** @type {any} */
    const value = this.evaluate(node, scope);
    if (!(value instanceof Fn)) this.fail("a predicate needs a function", node, scope);
    return value;
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  truth(node, scope) {
    return this.toTruth(this.evaluate(node, scope, true), node, scope);
  }

  /**
   * @param {any} value
   * @param {any} node
   * @param {any} scope
   */
  toTruth(value, node, scope) {
    if (typeof value === "boolean") return value;
    if (value instanceof Occurrence) return true;
    if (Array.isArray(value)) return value.length > 0;
    if (value instanceof Bag) return value.size > 0;
    if (value instanceof Span) return value.end > value.start;
    if (value instanceof Forest) return /** @type {NonNullable<StageData["lateQuery"]>} */ (this.stage.lateQuery)("truth", value.node, value.scope);
    if (value === undefined) return false;
    return this.fail(`${describe(value)} cannot serve as a truth value`, node, scope);
  }

  /**
   * Evaluates an expression record.
   * @param {any} node
   * @param {any} scope
   * @param {boolean} [truthPosition] whether a missing capture gives false
   * @returns {any}
   */
  evaluate(node, scope, truthPosition = false) {
    if (node.string !== undefined) return node.string;
    if (node.inputs) return this.inputs();
    if (node.integer !== undefined) return Number(node.integer);
    if (node.capture !== undefined) return this.capture(node, scope, truthPosition);
    if (node.const !== undefined) return this.constantReference(node.const, node, scope);
    if (node.apply !== undefined) {
      const fn = this.constantReference(node.apply, node, scope);
      return this.applyFunction(fn, this.evaluate(node.arg, scope), node);
    }
    if (node.item) {
      if (!scope.items.length) this.fail("no item is bound here", node, scope);
      return scope.items.at(-1);
    }
    if (node.lambda !== undefined) return new Fn(node.lambda, node.body, scope);
    if (node.bag) return this.bag(node.bag, scope);
    if (node.list) return this.list(node.list, scope);
    if (node.not !== undefined) return !this.truth(node.not, scope);
    if (node.all) return node.all.every((/** @type {any} */ item) => this.truth(item, scope));
    if (node.any) return node.any.some((/** @type {any} */ item) => this.truth(item, scope));
    if (node.if !== undefined) {
      const test = this.truth(node.if, scope);
      if (node.else === undefined) return !test || this.truth(node.then, scope);
      return test ? this.evaluate(node.then, scope, truthPosition) : this.evaluate(node.else, scope, truthPosition);
    }
    if (node.op !== undefined) return this.comparison(node, scope);
    if (node.concat) return concatenate(node.concat.map((/** @type {any} */ item) => this.string(item, scope)), "");
    if (node.union) return this.setOperation("union", node.union, scope, node);
    if (node.intersection) return this.setOperation("intersection", node.intersection, scope, node);
    if (node.difference) return this.difference(node, scope);
    if (node.property !== undefined) {
      /** @type {any} */
      const receiver = node.receiver ? this.evaluate(node.receiver, scope) : this.item(node, scope);
      return this.property(receiver, node.property, node, scope);
    }
    // A query runs on the chosen derivation, through the recognizer.
    if (node.method !== undefined && QUERIES.has(node.method)) {
      if (!this.stage.lateQuery) throw lateRefusal(`.${node.method} cannot run here`, node.at, scope?.document);
      return node.method === "followed-by" || node.method === "preceded-by"
        ? /** @type {NonNullable<StageData["lateQuery"]>} */ (this.stage.lateQuery)("truth", node, scope)
        : new Forest(node, scope);
    }
    if (node.method !== undefined && node.receiver && (node.method === "flags" || node.method === "any" || node.method === "all")) {
      /** @type {any} */
      const receiver = this.evaluate(node.receiver, scope);
      if (receiver instanceof Forest) {
        /** @type {any} */
        const query = { ...node, receiver: receiver.node };
        return node.method === "flags" ? /** @type {NonNullable<StageData["lateQuery"]>} */ (this.stage.lateQuery)("keys", query, receiver.scope) : /** @type {NonNullable<StageData["lateQuery"]>} */ (this.stage.lateQuery)("truth", query, receiver.scope);
      }
    }
    if (node.method !== undefined) {
      // In a shared term, .present on a capture of another alternative is
      // false, as the bare capture is in a truth position.
      if (node.method === "present" && node.receiver?.capture && !scope.names.has(node.receiver.capture) &&
          !scope.captures?.has(node.receiver.capture) && scope.shared) return false;
      /** @type {any} */
      const receiver = node.receiver ? this.evaluate(node.receiver, scope) : this.item(node, scope);
      return this.method(receiver, node, scope);
    }
    if (node.map !== undefined) return this.map(node, scope);
    if (node.flatten !== undefined) {
      /** @type {any} */
      const list = this.evaluate(node.flatten, scope);
      if (!Array.isArray(list) || !list.every(Array.isArray)) this.fail("↓ needs a list of lists", node, scope);
      return list.flat(1);
    }
    if (node.param !== undefined) this.fail(`the parameter @${node.param} has no argument`, node, scope);
    throw lateRefusal("this expression cannot run after the choice of a parse", node?.at, scope?.document);
  }

  /**
   * @param {any} node
   * @param {any} scope
   */
  item(node, scope) {
    if (!scope.items.length) this.fail("no item is bound here", node, scope);
    return scope.items.at(-1);
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @param {any} truthPosition
   */
  capture(node, scope, truthPosition) {
    const name = node.capture;
    if (name === "") {
      if (!scope.node) this.fail("$ has no occurrence here", node, scope);
      return scope.node;
    }
    if (scope.names.has(name)) return scope.names.get(name);
    if (scope.captures?.has(name)) return scope.captures.get(name);
    if (truthPosition && scope.declared?.has(name)) return false;
    if (truthPosition && scope.shared) return false;
    return this.fail(`the capture $${name} is not bound here`, node, scope);
  }

  /**
   * @param {any} entries
   * @param {any} scope
   */
  bag(entries, scope, bag = new Bag()) {
    for (const entry of entries) {
      // The gates of an entry run where a query reaches it, before its
      // guard, so that a query of one key reads only the gates of the
      // writers of that key (static.js, exactMembers).
      const gates = entry.gates.length ? () => entry.gates.every((/** @type {any} */ gate) => this.stage.features.has(gate.feature) !== gate.negated) : null;
      const written = entry.guard ? () => this.truth(entry.guard, scope) : null;
      const guard = gates && written ? () => gates() && written() : gates ?? written;
      // The written place of the entry, and its payload with the version
      // that holds it, for the static checks (static.js, bagFromRuntime).
      const site = { document: scope?.document, at: entry.at, value: entry.value, constant: scope?.constant ?? null };
      switch (entry.kind) {
        case "bare":
          bag.write([entry.key], BARE, guard, site);
          break;
        case "write":
          bag.write(entry.keys, valued(new Deferred(() => this.payload(entry.value, scope))), guard, site);
          break;
        case "copy":
          bag.copy(entry.key, () => this.bagOf(this.evaluate(entry.source, scope), entry, scope), guard, site);
          break;
        case "splat":
          bag.splat(() => this.bagOf(this.evaluate(entry.value, scope), entry, scope), guard, site);
          break;
        case "delete":
          bag.delete(entry.key, guard, site);
          break;
        default:
          this.fail(`unknown entry ${entry.kind}`, entry, scope);
      }
    }
    return bag;
  }

  /**
   * @param {any} node
   * @param {any} scope
   */
  payload(node, scope) {
    const value = this.evaluate(node, scope);
    if (!isPayload(value)) this.fail(`${describe(value)} cannot be the value of a key`, node, scope);
    return value;
  }

  /**
   * @param {any} value
   * @param {any} node
   * @param {any} scope
   */
  bagOf(value, node, scope) {
    if (value instanceof Bag) return value;
    if (value instanceof Occurrence) return value.bag();
    return this.fail(`${describe(value)} has no entries to copy`, node, scope);
  }

  /**
   * @param {any} items
   * @param {any} scope
   * @returns {any}
   */
  list(items, scope) {
    const list = [];
    for (const item of items) {
      if (!item.gates.every((/** @type {any} */ gate) => this.stage.features.has(gate.feature) !== gate.negated)) continue;
      if (item.guard && !this.truth(item.guard, scope)) continue;
      /** @type {any} */
      const value = this.evaluate(item.value, scope);
      if (item.kind === "splat") {
        if (!Array.isArray(value)) this.fail("only a list can be spread in a list", item, scope);
        for (const element of value) list.push(element);
      } else list.push(value);
    }
    return list;
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  string(node, scope) {
    /** @type {any} */
    const value = this.evaluate(node, scope);
    if (typeof value !== "string") this.fail(`${describe(value)} is not a string`, node, scope);
    return value;
  }

  /**
   * Reports to the oracle a comparison whose concrete operands do not fit
   * its signature (signatures.js).
   * @param {any} node
   * @param {any} scope
   * @param {any} left
   * @param {any} right
   */
  signature(node, scope, left, right) {
    const fault = comparisonFault(node.op, new Set([runtimeKind(left)]), new Set([runtimeKind(right)]));
    if (!fault) return;
    hooks.oracle50?.({ checked: 1, refused: [], undecided: [], evaluated: [], higher: { checked: 0, refused: 0, undecided: 0 },
      disagreements: [{ stage: this.stage.stageName ?? "the", kind: "signature", rule: scope?.node?.rule ?? "a comparison", document: scope?.document, at: node.at,
        detail: `${fault}, and its operands are ${describe(left)} and ${describe(right)}` }] });
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  comparison(node, scope) {
    // A structural comparison of two captured nodes runs on the chosen
    // derivation, through the recognizer, which compares their trees.
    if (node.op === "≅" || node.op === "≇") {
      // No node is like the empty set of patterns.
      if (node.right.emptySet) return node.op === "≇";
      if (this.stage.lateQuery && node.left.capture !== undefined &&
        (node.right.capture !== undefined || node.right.pattern !== undefined || node.right.const !== undefined || isPatternSet(node.right))) {
        return this.stage.lateQuery("compare", node, scope);
      }
      throw lateRefusal(`the format 50 engine cannot yet compare with ${node.op} and a pattern after the choice of a parse`, node.at, scope?.document);
    }
    /** @type {any} */
    const left = this.evaluate(node.left, scope);
    /** @type {any} */
    const right = this.evaluate(node.right, scope);
    // A run of the oracle checks the signature of the comparison on its
    // concrete operands, where the runtime gives an answer for any types.
    if (hooks.oracle50 && (COMPARED.has(node.op) || ORDERED.has(node.op))) this.signature(node, scope, left, right);
    switch (node.op) {
      case "=": return equal(left, right);
      case "≠": return !equal(left, right);
      case "<": return left < right;
      case "≤": return left <= right;
      case ">": return left > right;
      case "≥": return left >= right;
      case "∈": return Array.isArray(right) ? right.some(item => equal(left, item)) : this.fail("∈ needs a list", node, scope);
      case "∉": return Array.isArray(right) ? !right.some(item => equal(left, item)) : this.fail("∉ needs a list", node, scope);
      case "⊆": return this.keys(left, node, scope).every((/** @type {any} */ key) => right.has(key));
      case "⊈": return !this.keys(left, node, scope).every((/** @type {any} */ key) => right.has(key));
      case "+": return left + right;
      default: throw lateRefusal(`the comparison ${node.op} cannot run after the choice of a parse`, node.at, scope?.document);
    }
  }

  /**
   * @param {any} value
   * @param {any} node
   * @param {any} scope
   */
  keys(value, node, scope) {
    if (!(value instanceof Bag)) this.fail(`${describe(value)} is not a key set`, node, scope);
    return value.keys();
  }

  /**
   * A key view of a bag: its keys of a class, bare. A run of the oracle keeps the
   * evidence of each.
   * @param {Bag} bag
   * @param {(key: string) => boolean} keep
   */
  view(bag, keep) {
    const keys = bag.keys().filter(keep);
    return hooks.oracle50 ? evidencedKeySet(keys, key => bag.evidenceOf(key)) : keySet(keys);
  }

  /**
   * @param {any} kind
   * @param {any} operands
   * @param {any} scope
   * @param {any} node
   */
  setOperation(kind, operands, scope, node) {
    const bags = operands.map((/** @type {any} */ item) => this.evaluate(item, scope));
    const sets = bags.map((/** @type {any} */ bag) => this.keys(bag, node, scope));
    const keys = kind === "union" ? sets.flat() : sets[0].filter((/** @type {any} */ key) => sets.slice(1).every((/** @type {any} */ set) => set.includes(key)));
    // A run of the oracle gives a key evidence where a present operand has it.
    if (!hooks.oracle50) return keySet(keys);
    return evidencedKeySet(keys, key => bags.some((/** @type {any} */ bag) => bag.has(key) && bag.evidenceOf(key)));
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  difference(node, scope) {
    const [leftNode, rightNode] = node.difference;
    /** @type {any} */
    const left = this.evaluate(leftNode, scope);
    /** @type {any} */
    const right = this.evaluate(rightNode, scope);
    if (Array.isArray(left)) {
      /** @type {any} */
      const exclusions = Array.isArray(right) ? right : [right];
      return left.filter(item => !exclusions.some((/** @type {any} */ other) => equal(item, other)));
    }
    const remove = new Set(this.keys(right, node, scope));
    const kept = this.keys(left, node, scope).filter((/** @type {any} */ key) => !remove.has(key));
    return hooks.oracle50 ? evidencedKeySet(kept, key => left.evidenceOf(key)) : keySet(kept);
  }

  /**
   * @param {any} receiver
   * @param {any} key
   * @param {any} node
   * @param {any} scope
   */
  property(receiver, key, node, scope) {
    const bag = receiver instanceof Occurrence ? receiver.bag() : receiver;
    if (!(bag instanceof Bag)) this.fail(`${describe(receiver)} has no key '${key}`, node, scope);
    const entry = bag.entry(key);
    if (entry === null) return false;
    if (entry === BARE) return true;
    return entry.deferred.force();
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  map(node, scope) {
    /** @type {any} */
    const list = this.evaluate(node.map, scope);
    if (!Array.isArray(list)) this.fail(`${describe(list)} is not a list to map`, node, scope);
    const by = node.by;
    if (by.property !== undefined && by.receiver === undefined) return list.map((/** @type {any} */ item) => this.property(item, by.property, by, scope));
    if (by.method !== undefined && by.receiver === undefined) return list.map((/** @type {any} */ item) => this.method(item, by, scope));
    const fn = this.predicate(by, scope);
    return list.map((/** @type {any} */ item) => this.applyFunction(fn, item, node));
  }

  /**
   * @param {any} receiver
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  method(receiver, node, scope) {
    const name = node.method;
    const args = node.args;
    if (receiver instanceof Occurrence) {
      switch (name) {
        case "span": return new Span(this.stage, receiver.span[0], receiver.span[1]);
        case "children": return receiver.workingChildren();
        case "present": return true;
        case "keys": case "flags": case "classes": case "select": case "has": case "has-value":
          return this.bagMethod(receiver.bag(), node, scope);
        default:
          return this.spanMethod(new Span(this.stage, receiver.span[0], receiver.span[1]), node, scope);
      }
    }
    if (receiver instanceof Span) return this.spanMethod(receiver, node, scope);
    if (receiver instanceof Bag) return this.bagMethod(receiver, node, scope);
    if (Array.isArray(receiver)) {
      switch (name) {
        case "present": return receiver.length > 0;
        case "all": {
          /** @type {any} */
          const fn = this.predicate(args[0], scope);
          return receiver.every(item => this.toTruth(this.applyFunction(fn, item, node), node, scope));
        }
        case "any": {
          if (!args.length) return receiver.length > 0;
          /** @type {any} */
          const fn = this.predicate(args[0], scope);
          return receiver.some(/** @returns {any} */ item => this.toTruth(this.applyFunction(fn, item, node), node, scope));
        }
        case "join": {
          /** @type {any} */
          const separator = args.length ? this.string(args[0], scope) : "";
          if (!receiver.every(item => typeof item === "string")) this.fail(".join() needs a list of strings", node, scope);
          return concatenate(receiver, separator);
        }
        case "union": {
          const keys = receiver.flatMap(item => this.keys(item, node, scope));
          return hooks.oracle50 ? evidencedKeySet(keys, key => receiver.some(item => item.has(key) && item.evidenceOf(key))) : keySet(keys);
        }
        default: break;
      }
    }
    if (typeof receiver === "string") {
      if (name === "split") {
        /** @type {any} */
        const delimiter = this.string(args[0], scope);
        if (delimiter === "") this.fail(".split() has an empty delimiter", node, scope);
        return receiver.split(delimiter).filter(piece => piece !== "");
      }
      if (name === "ngrams") {
        const width = Number(args[0].integer);
        const scalars = [...receiver];
        const result = [];
        for (let index = 0; index + width <= scalars.length; index++) result.push(scalars.slice(index, index + width).join(""));
        return result;
      }
    }
    if (typeof receiver === "number" && name === "at-most") return Math.min(receiver, Number(args[0].integer));
    return this.fail(`${describe(receiver)} has no method .${name}`, node, scope);
  }

  /**
   * @param {any} bag
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  bagMethod(bag, node, scope) {
    const name = node.method;
    switch (name) {
      case "keys": return this.view(bag, () => true);
      case "flags": return this.view(bag, (/** @type {any} */ key) => /^[A-Z_]/.test(key));
      case "classes": return this.view(bag, (/** @type {any} */ key) => CLASS_KEY.test(key));
      case "has": return bag.has(node.args[0].key);
      case "has-value": return bag.hasValue(node.args[0].key);
      case "select": {
        const mask = new Set(this.keys(this.evaluate(node.args[0], scope), node, scope));
        const kept = bag.keys().filter((/** @type {any} */ key) => mask.has(key));
        if (!hooks.oracle50) return Bag.from(kept.map((/** @type {any} */ key) => [key, bag.entry(key)]));
        // A selection keeps the evidence of the receiver, and the mask gives none.
        const out = new Bag();
        for (const key of kept) out.write([key], bag.entry(key), null, bag.evidenceOf(key) ? undefined : { evidence: false });
        return out;
      }
      case "overlaps": {
        const other = this.evaluate(node.args[0], scope);
        return bag.keys().some((/** @type {any} */ key) => other.has(key));
      }
      case "classify": {
        const receiver = node.receiver?.const ?? node.receiver;
        return classify(bag, this.string(node.args[0], scope), this.stage.vocabulary?.(receiver, scope));
      }
      default: return this.fail(`a bag has no method .${name}`, node, scope);
    }
  }

  /**
   * @param {any} span
   * @param {any} node
   * @param {any} scope
   */
  spanMethod(span, node, scope) {
    const stage = this.stage;
    const count = stage.tokens.length;
    const name = node.method;
    switch (name) {
      case "tokens": {
        const leaves = [];
        for (let index = span.start; index < span.end; index++) leaves.push(stage.leaf(stage.tokens[index], index));
        return leaves;
      }
      case "flags": case "classes": {
        const keys = [];
        for (let index = span.start; index < span.end; index++) for (const key of stage.leaf(stage.tokens[index], index).bag().keys()) keys.push(key);
        const pattern = name === "flags" ? /^[A-Z_]/ : CLASS_KEY;
        return keySet(keys.filter(key => pattern.test(key)));
      }
      case "first-token": return new Span(stage, span.start, Math.min(span.end, span.start + 1));
      case "last-token": return new Span(stage, Math.max(span.start, span.end - 1), span.end);
      case "tokens-after-first": return new Span(stage, Math.min(span.end, span.start + 1), span.end);
      case "onward": return new Span(stage, span.start, count);
      case "following-tokens": return new Span(stage, span.end, count);
      case "preceding-tokens": return new Span(stage, 0, span.start);
      case "starts-input": return span.start === 0;
      case "ends-input": return span.end === count;
      case "source-text": return sourceText(stage, span);
      case "verbatim-text": return verbatimText(stage, span);
      case "decomposed-source-text": return sourceText(stage, span).normalize("NFD");
      default: throw lateRefusal(`.${name} cannot run after the choice of a parse`, node.at, scope?.document,
        name.startsWith("without-elision") ? "late-restoration" : "late-form");
    }
  }
}

/**
 * @param {any} stage
 * @param {any} span
 */
function sourceText(stage, span) {
  if (span.start >= span.end) return "";
  let start = Infinity;
  let end = -Infinity;
  for (let index = span.start; index < span.end; index++) {
    const [from, to] = stage.tokens[index].source;
    start = Math.min(start, from);
    end = Math.max(end, to);
  }
  return stage.sourceText.slice(start, end).join("");
}

/**
 * The first index of a sorted list whose value is at least the target.
 * @param {number[]} values
 * @param {number} target
 */
function firstAtLeast(values, target) {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (values[middle] < target) low = middle + 1;
    else high = middle;
  }
  return low;
}

/**
 * The verbatim text of a span (engine §11.2). It starts with the source of
 * the span. Each side extends through the adjacent original text that no
 * input token covers, up to the neighbor token of the stage input. The
 * extension claims that text. Two spans with the same input share a claim,
 * and two different spans cannot claim the same text. An empty span gives
 * an empty string and claims nothing. Format 49 reads the text the same way.
 * @param {any} stage
 * @param {Span} span
 */
function verbatimText(stage, span) {
  if (span.start >= span.end) return "";
  const tokens = stage.tokens;
  const length = stage.sourceText.length;
  if (!stage.verbatim) {
    // Every input source counts as covered, inside a capture or not.
    /** @type {number[][]} */
    const ranges = [];
    const covered = tokens.map((/** @type {any} */ token) => token.source).filter((/** @type {number[]} */ [a, b]) => a < b)
      .sort((/** @type {number[]} */ a, /** @type {number[]} */ b) => a[0] - b[0]);
    for (const [a, b] of covered) {
      const previous = ranges.at(-1);
      if (previous && a <= previous[1]) previous[1] = Math.max(previous[1], b);
      else ranges.push([a, b]);
    }
    const points = new Set([0, length]);
    for (const token of tokens) for (const point of token.source) points.add(point);
    stage.verbatim = {
      ranges, starts: ranges.map(range => range[0]), ends: ranges.map(range => range[1]),
      points: [...points].sort((a, b) => a - b), claims: new Set(), cells: new Set(),
    };
  }
  const { ranges, starts, ends, points, claims, cells } = stage.verbatim;
  let l = Infinity;
  let r = -Infinity;
  for (let index = span.start; index < span.end; index++) {
    l = Math.min(l, tokens[index].source[0]);
    r = Math.max(r, tokens[index].source[1]);
  }
  const p = span.start > 0 ? tokens[span.start - 1].source[1] : 0;
  const q = span.end < tokens.length ? tokens[span.end].source[0] : length;
  let left = l;
  let right = r;
  if (p < l) {
    const previous = firstAtLeast(starts, l) - 1;
    left = Math.max(p, previous < 0 ? 0 : Math.min(l, ranges[previous][1]));
  }
  if (r < q) {
    const following = firstAtLeast(ends, r + 1);
    right = Math.max(r, following === ranges.length ? q : Math.min(q, ranges[following][0]));
  }
  const key = `${span.start}/${span.end}`;
  if (!claims.has(key)) {
    for (const [start, end] of [[left, l], [r, right]]) {
      if (start >= end) continue;
      const limit = firstAtLeast(points, end);
      for (let cell = firstAtLeast(points, start); cell < limit; cell++) {
        if (cells.has(cell)) throw new GencmuError("grammar", "different verbatim spans claim the same uncovered source text");
        cells.add(cell);
      }
    }
    claims.add(key);
  }
  return stage.sourceText.slice(left, right).join("");
}

/**
 * The classes of a lexicon that hold a string (engine §2): the keys whose
 * string or list holds it, and the keys whose key set names a class found.
 * @param {Bag} lexicon
 * @param {string} spelling
 * @param {Vocabulary} [vocabulary] the vocabulary of the receiver, which each reference names
 */
export function classify(lexicon, spelling, vocabulary) {
  return keySet(classIndex(lexicon, vocabulary).classes(spelling));
}

/** @type {WeakMap<Bag, Map<Vocabulary | undefined, ClassIndex>>} the index of each table for each vocabulary */
const classIndexes = new WeakMap();

/**
 * The index of an effective classifier table. The evaluator and the
 * recognizer both read it, so they give each string the same classes.
 * @param {Bag} lexicon
 * @param {Vocabulary} [vocabulary] the vocabulary of the receiver, which each reference names
 */
export function classIndex(lexicon, vocabulary) {
  // An index answers for one table and one vocabulary.
  let indexes = classIndexes.get(lexicon);
  if (!indexes) classIndexes.set(lexicon, indexes = new Map());
  let index = indexes.get(vocabulary);
  if (!index) indexes.set(vocabulary, index = new ClassIndex(lexicon, vocabulary));
  return index;
}

/**
 * The inverse index of a table (engine §2, "Classification"): each string
 * leads to the classes that hold it directly, and each class leads to the
 * classes whose key sets name it. A lookup follows these reverse edges once
 * from its seeds, and the index keeps its answer.
 */
export class ClassIndex {
  /**
   * @param {Bag} lexicon
   * @param {Vocabulary} [vocabulary] the vocabulary of the receiver, which each reference names (engine §2, "Classification")
   */
  constructor(lexicon, vocabulary) {
    /** @type {Map<string, string[]>} */
    this.direct = new Map();
    /** @type {Map<string, string[]>} */
    this.referrers = new Map();
    /** @type {Map<string, string[]>} */
    this.answers = new Map();
    for (const key of lexicon.keys()) {
      const value = lexicon.value(key);
      if (value === undefined) throw new GencmuError("grammar", `the class ${key} has no value`);
      if (typeof value === "string") push(this.direct, value, key);
      else if (Array.isArray(value) && value.every(item => typeof item === "string")) {
        for (const spelling of new Set(value)) push(this.direct, spelling, key);
      } else if (value instanceof Bag && value.keys().every(target => value.value(target) === undefined)) {
        for (const target of value.keys()) {
          if (vocabulary && !vocabulary.has(target)) throw new GencmuError("grammar", `${target} has no supplier in ${vocabulary.scope}`);
          push(this.referrers, target, key);
        }
      } else {
        throw new GencmuError("grammar", `the class ${key} needs a string, a list of strings or a key set of classes`);
      }
    }
  }

  /**
   * The classes that hold a string, in code point order.
   * @param {string} spelling
   * @returns {string[]}
   */
  classes(spelling) {
    const known = this.answers.get(spelling);
    if (known) return known;
    const found = new Set(this.direct.get(spelling) ?? []);
    const pending = [...found];
    while (pending.length) {
      const key = /** @type {string} */ (pending.pop());
      for (const referrer of this.referrers.get(key) ?? []) {
        if (found.has(referrer)) continue;
        found.add(referrer);
        pending.push(referrer);
      }
    }
    const answer = [...found].sort(compareCodePoints);
    this.answers.set(spelling, answer);
    return answer;
  }
}

/**
 * @param {Map<string, string[]>} map
 * @param {string} key
 * @param {string} value
 */
function push(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/** @param {any} value */
export function isPayload(value) {
  if (typeof value === "string") return true;
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 && value <= 255;
  if (value instanceof Bag) return true;
  return Array.isArray(value) && value.every(isPayload);
}

/**
 * Equality of strings, numbers, truths, key sets and lists of those.
 * @param {any} left
 * @param {any} right
 * @returns {any}
 */
export function equal(left, right) {
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) => equal(item, right[index]));
  }
  if (left instanceof Bag && right instanceof Bag) {
    const a = left.keys();
    const b = right.keys();
    return a.length === b.length && a.every((key, index) => key === b[index]);
  }
  return left === right;
}

/** The comparisons and the sum, whose operands need numbers. */
const ORDERED = new Set(["<", "≤", ">", "≥", "+"]);

/**
 * The kind of a concrete value, as the static evaluator names the kinds.
 * @param {any} value
 * @returns {string}
 */
export function runtimeKind(value) {
  if (typeof value === "string") return "string";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "truth";
  if (value instanceof Fn) return "function";
  if (value instanceof Span) return "span";
  if (value instanceof Bag) return "bag";
  if (value instanceof Occurrence) return "node";
  if (Array.isArray(value)) return "list";
  return "unknown";
}

/** @param {any} value */
export function describe(value) {
  if (typeof value === "string") return "a string";
  if (typeof value === "number") return "a number";
  if (typeof value === "boolean") return "a truth value";
  if (value instanceof Fn) return "a function";
  if (value instanceof Span) return "a span";
  if (value instanceof Bag) return "a bag";
  if (value instanceof Occurrence) return "a node";
  if (Array.isArray(value)) return "a list";
  return "a value";
}

/**
 * One occurrence of a chosen tree, a projection or an insertion (engine §1).
 */
export class Occurrence {
  /**
   * @param {any} kind
   * @param {any} fields
   */
  constructor(kind, fields) {
    this.kind = kind;
    // The fields of each kind of node (engine §1). A kind leaves out the
    // fields that it does not have.
    /** @type {any} */ this.rule = undefined;
    /** @type {any} */ this.origin = undefined;
    /** @type {any} */ this.derivation = undefined;
    /** @type {any} */ this.span = undefined;
    /** @type {any} */ this.source = undefined;
    /** @type {any} */ this.terminal = undefined;
    /** @type {any} */ this.token = undefined;
    /** @type {any} */ this.input = undefined;
    /** @type {any} */ this.erased = undefined;
    /** @type {any} */ this.producer = undefined;
    /** @type {any} */ this.part = undefined;
    /** @type {any} */ this.item = undefined;
    /** @type {any} the chosen reading that holds a rule node */ this.reading = undefined;
    /** @type {Map<string, any> | undefined} */ this.captures = undefined;
    /** @type {{bindings: any[], options: any[]} | undefined} the candidate of the recognizer (stage.js) */ this.recognized = undefined;
    /** @type {Occurrence | null | undefined} */ this.primary = undefined;
    /** @type {() => Bag} */ this.makeBag = () => { throw new Error(`a node of kind ${kind} has no bag`); };
    this.computing = false;
    /** @type {Occurrence[]} */ this.children = [];
    Object.assign(this, fields);
    this.children ??= [];
    this.bagCache = null;
  }

  /** @returns {Bag} */
  bag() {
    if (this.bagCache === null) {
      if (this.computing) throw new GencmuError("grammar", `the bag of ${this.rule ?? "a node"} reads itself`);
      this.computing = true;
      try {
        this.bagCache = this.makeBag();
      } finally {
        this.computing = false;
      }
    }
    return this.bagCache;
  }

  /** The children that a term reads through `.children`. */
  workingChildren() {
    return this.children;
  }
}
