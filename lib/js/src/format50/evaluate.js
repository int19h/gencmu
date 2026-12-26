// Evaluates format 50 expressions on a chosen tree (engine §10). The
// recognizer evaluates the conditions that recognition needs. This module
// evaluates what runs after the choice: bag terms, the defaults function,
// emission terms and messages.

import { DEFAULT_BAG_TEXT, GencmuError, OWN_BAG_TEXT } from "../errors.js";
import { methodShapeProblem } from "../methods.js";
import { compareCodePoints } from "../tags.js";
import { BARE, Bag, CLASS_KEY, Deferred, WITHOUT_EVIDENCE, counts50, evidencedKeySet, isKeySet, keySet, valued } from "./bag.js";
import { hooks } from "../testing.js";
import { bindFunctionScope50, constantName50, versionIndex } from "./versions.js";
import { refusal } from "./refusals.js";
import { addNaturals, isNumber, minNatural, naturalJSON, naturalOf } from "./naturals.js";


/** A function value: one parameter and a body, closed over its scope. */
/**
 * Whether two arguments of a call are the same demand: one object, or two
 * equal plain values.
 * @param {any} left
 * @param {any} right
 */
function sameArgument(left, right) {
  if (left === right) return true;
  const plain = (/** @type {any} */ value) => value === null || typeof value !== "object" || Array.isArray(value) && value.every(plain);
  return plain(left) && plain(right) && naturalJSON(left) === naturalJSON(right);
}

/**
 * The origins of the bindings of the elements of a list that the evaluator
 * built, where one is a splice or a compound capture (Evaluator.list).
 * @type {WeakMap<any[], any[]>}
 */
const LIST_ORIGINS50 = new WeakMap();

export class Fn {
  /**
   * @param {any} param
   * @param {any} body
   * @param {any} scope
   * @param {any} [owner] the place of the record around the written
   *   function, which a fault in its body with no place of its own names
   */
  constructor(param, body, scope, owner) {
    this.param = param;
    this.body = body;
    this.scope = scope;
    this.owner = owner;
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
   * @param {any} owner the place of the written record that holds the query
   */
  constructor(node, scope, owner) {
    this.node = node;
    this.scope = scope;
    this.owner = owner;
  }
}

const QUERIES = new Set(["parse", "error-free", "followed-by", "preceded-by"]);

// The methods that a %features condition cannot use: queries, neighbors,
// context beyond the input, restoration, verbatim text and classifiers.
const FEATURE_FORBIDDEN = new Set(["parse", "error-free", "followed-by", "preceded-by", "starts-input", "ends-input",
  "onward", "following-tokens", "preceding-tokens", "verbatim-text", "without-elision", "without-elision-except", "classify"]);

/** The methods of a span, which a node shares. */
const SPAN_METHODS50 = new Set(["tokens", "flags", "classes", "first-token", "last-token", "tokens-after-first", "onward", "following-tokens",
  "preceding-tokens", "starts-input", "ends-input", "source-text", "verbatim-text", "decomposed-source-text", "parse", "error-free",
  "followed-by", "preceded-by", "without-elision", "without-elision-except"]);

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
 * @property {(kind: string, node: any, scope: any, source?: Forest) => any} [lateQuery] runs a query after the choice of a parse, or an operation on the forest of a query (stage.js)
 * @property {(occurrence: any, working: boolean) => any} [nodeIdentity] the structural identity of a selected occurrence
 * @property {WeakMap<any, string>} [places] the document of each written place of the stage (expand.js, writtenPlaces50)
 * @property {string} [stageName] the name of the stage, which a report of the oracle names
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
 * Whether an expression is a set of patterns with at least one operator, such
 * as `#A ∖ ∅` or `#⁅ a b ⁆ ∪ $P` (docs/notation.md, "Pattern forms and
 * binding"). An operand can be a constant, but one operand at least is a
 * written pattern, so that a set of key-set constants stays a key set.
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
    /** @type {any} the place of the written record whose part runs (owned) */
    this.ownerAt = undefined;
    /** @type {Map<any, any>} */
    this.constantValues = new Map();
    /** @type {Set<any>} the constant versions whose values are being evaluated */
    this.evaluating = new Set();
    /** @type {{fn: Fn, argument: any}[]} the applications of functions that are running */
    this.applying = [];
    /** @type {() => Bag} the bag of the input keys of the stage */
    this.inputs = () => new Bag();
    /** Whether the evaluator runs a message, which reads no query. */
    this.message = false;
    /** Whether the evaluator decides the features of its stage, which reads no gate and observes only the input (docs/engine.md, "Load and specialization"). */
    this.deciding = false;
  }

  /**
   * The document of a place: the one that writes it, or that of the scope.
   * @param {any} at
   * @param {any} scope
   * @returns {string | undefined}
   */
  documentOf(at, scope) {
    return this.stage.places?.get(at) ?? scope?.document;
  }

  /**
   * @param {any} description
   * @param {any} node
   * @param {any} scope
   * @returns {never}
   */
  fail(description, node, scope) {
    const at = node?.at ?? this.ownerAt;
    throw evaluationError(description, at, this.documentOf(at, scope));
  }

  /**
   * Runs a part of a written record. A failure at a node with no place of
   * its own names the place of the nearest record around it, as a written
   * diagnostic does (validate.js, withOwner50).
   * @template T
   * @param {any} at
   * @param {() => T} run
   * @returns {T}
   */
  owned(at, run) {
    if (!at || at === this.ownerAt) return run();
    const outer = this.ownerAt;
    this.ownerAt = at;
    try {
      return run();
    } finally {
      this.ownerAt = outer;
    }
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
    name = constantName50(name);
    if (!versions || index < 0) this.fail(`the constant $${name} is not defined`, node, scope);
    const version = versions[Math.min(index, versions.length - 1)];
    if (this.constantValues.has(version)) return this.constantValues.get(version);
    // A read that enters a version whose value is being evaluated closes
    // a cycle of constants (docs/notation.md, "Constants").
    if (this.evaluating.has(version)) this.fail(`a cycle of constants reaches $${name}`, node, scope);
    const own = { name, index: versions.indexOf(version) };
    const constantScope = { constant: own, items: [], names: new Map(), document: version.document };
    this.evaluating.add(version);
    try {
      /** @type {any} */
      // A part of the value with no place of its own stands at the place
      // of the declaration (validate.js, withOwner50).
      const value = version.record.value.lambda !== undefined
        ? new Fn(version.record.value.lambda, version.record.value.body, constantScope, version.record.at)
        : this.owned(version.record.at, () => this.evaluate(version.record.value, constantScope));
      this.constantValues.set(version, value);
      return value;
    } finally {
      this.evaluating.delete(version);
    }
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
   * @param {any} node the call
   * @param {any} scope the scope of the call
   * @param {any} [origin] the origin of the binding that supplied the argument
   * @param {boolean} [truth] whether the result stands in a truth position
   * @returns {any}
   */
  applyFunction(fn, argument, node, scope, origin = null, truth = false) {
    if (!(fn instanceof Fn)) this.fail("only a function can take an argument", node, scope);
    // A call that enters a running call of the same function on the same
    // argument closes a cycle of constants. A call on another argument is
    // another demand (docs/notation.md, "Constants").
    if (this.applying.some(active => active.fn === fn && sameArgument(active.argument, argument))) {
      this.fail(`a cycle of constants reaches $${fn.scope.constant?.name ?? "a function"}`, node, scope);
    }
    const bindings = bindFunctionScope50(fn.scope, fn.param, argument, origin);
    this.applying.push({ fn, argument });
    let result;
    try {
      // The body is part of the record where the function is written.
      result = this.owned(fn.owner, () => this.evaluate(fn.body, { ...fn.scope, ...bindings }, truth));
    } finally {
      this.applying.pop();
    }
    // A call returns one value that is not a function (docs/engine.md, "Operators and truth").
    if (result instanceof Fn) this.fail("a function cannot return a function", node, fn.scope);
    return result;
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  predicate(node, scope) {
    if (node.lambda !== undefined) return new Fn(node.lambda, node.body, scope, node.at ?? this.ownerAt);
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
    // A pattern has no truth value (docs/engine.md, "Operators and truth"), and its
    // written form says so before any evaluation.
    if (node.pattern !== undefined || isPatternSet(node)) this.fail("this operand does not have a truth value", node, scope);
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
    if (value instanceof Forest) return /** @type {NonNullable<StageData["lateQuery"]>} */ (this.stage.lateQuery)("exists", node, scope, value);
    if (value === undefined) return false;
    // A string, a number, a pattern and a function have no truth value
    // (docs/engine.md, "Operators and truth").
    return this.fail("this operand does not have a truth value", node, scope);
  }

  /**
   * Evaluates an expression record.
   * @param {any} node
   * @param {any} scope
   * @param {boolean} [truthPosition] whether a missing capture gives false
   * @returns {any}
   */
  evaluate(node, scope, truthPosition = false) {
    try {
      if (node.at !== undefined && node.at !== this.ownerAt) return this.owned(node.at, () => this.evaluateHere(node, scope, truthPosition));
      return this.evaluateHere(node, scope, truthPosition);
    } catch (error) {
      // A fault that a bag or a value raises has no place of its own. The
      // innermost read that reaches it is the reader, whose place it takes
      // (docs/engine.md, "Load and specialization").
      const at = node.at ?? this.ownerAt;
      if (error instanceof GencmuError && error.kind === "grammar" && error.where?.line === undefined && at) {
        const document = this.documentOf(at, scope);
        const placed = error.withLocation({ ...(document ? { document } : {}), line: at[0], column: at[1] });
        // The copy keeps the reason of a late refusal, which a reader of
        // refusals reads from the error itself (oracle.js).
        const reason = /** @type {any} */ (error).refusal;
        if (typeof reason === "string") Object.defineProperty(placed, "refusal", { value: reason, enumerable: false });
        throw placed;
      }
      throw error;
    }
  }

  /**
   * Evaluates an expression record inside the place of its owner.
   * @param {any} node
   * @param {any} scope
   * @param {boolean} [truthPosition]
   * @returns {any}
   */
  evaluateHere(node, scope, truthPosition = false) {
    if (node.string !== undefined) return node.string;
    // The gates of an entry that the bridge tests as a closed part.
    if (node.gates50) return node.gates50.every((/** @type {any} */ gate) => this.stage.features.has(gate.feature) !== gate.negated);
    if (node.inputs) return this.inputs();
    // A natural is exact at any size (naturals.js).
    if (node.integer !== undefined) return naturalOf(node.integer);
    if (node.capture !== undefined) return this.capture(node, scope, truthPosition);
    if (node.const !== undefined) return this.constantReference(node.const, node, scope);
    if (node.apply !== undefined) {
      const fn = this.constantReference(node.apply, node, scope);
      const argument = this.evaluate(node.arg, scope);
      return this.applyFunction(fn, argument, node, scope, this.bindingOrigin(node.arg, argument, scope));
    }
    if (node.item) {
      if (!scope.items.length) this.fail("no item is bound here", node, scope);
      return scope.items.at(-1);
    }
    if (node.lambda !== undefined) return new Fn(node.lambda, node.body, scope, this.ownerAt);
    if (node.bag) return this.bag(node.bag, scope);
    if (node.list) return this.list(node.list, scope, node);
    if (node.not !== undefined) return !this.truth(node.not, scope);
    if (node.all) return node.all.every((/** @type {any} */ item) => this.truth(item, scope));
    if (node.any) return node.any.some((/** @type {any} */ item) => this.truth(item, scope));
    if (node.if !== undefined) {
      const test = this.truth(node.if, scope);
      if (node.else === undefined) return !test || this.truth(node.then, scope);
      return test ? this.evaluate(node.then, scope, truthPosition) : this.evaluate(node.else, scope, truthPosition);
    }
    if (node.op !== undefined) return this.comparison(node, scope);
    if (node.concat) {
      return concatenate(node.concat.map((/** @type {any} */ item) => {
        /** @type {any} */
        const value = this.evaluate(item, scope);
        if (typeof value !== "string") {
          const kind = runtimeKind(value);
          this.fail(`an operand of concatenation is ${kind === "number" ? "a number" : `of type ${kind}`}`, item.at ? item : node, scope);
        }
        return value;
      }), "");
    }
    if (node.union) return this.setOperation("union", node.union, scope, node);
    if (node.intersection) return this.setOperation("intersection", node.intersection, scope, node);
    if (node.difference) return this.difference(node, scope);
    if (node.property !== undefined) {
      /** @type {any} */
      const receiver = node.receiver ? this.receiverOf(node, scope) : this.item(node, scope);
      return this.property(receiver, node.property, node, scope);
    }
    // A feature decision observes only the input of its stage, and reaches
    // no query, neighbor, restoration, verbatim text or classification.
    if (this.deciding && node.method !== undefined && FEATURE_FORBIDDEN.has(node.method)) this.fail(`a %features condition cannot use .${node.method}`, node, scope);
    if (this.deciding && (node.op === "≅" || node.op === "≇")) this.fail(`a %features condition cannot compare with ${node.op}`, node, scope);
    // A message reads no query and claims no verbatim text (docs/notation.md,
    // "Errors and warnings").
    if (this.message && node.method === "parse") this.fail("a message cannot read a query", node, scope);
    if (this.message && node.method === "verbatim-text") this.fail("a message cannot claim verbatim text", node, scope);
    // A query runs on the chosen derivation, through the recognizer.
    if (node.method !== undefined && QUERIES.has(node.method)) {
      if (!this.stage.lateQuery) throw lateRefusal(`.${node.method} cannot run here`, node.at, this.documentOf(node.at, scope));
      // A query has the receiver of its kind: .error-free a forest, .parse
      // a span or a node, and a neighbor test a node (docs/engine.md, "Operators and truth").
      // A part or suffix query needs an ordinary span (docs/engine.md, "3.10 Query helpers").
      const shape = node.method === "parse" ? methodShapeProblem("parse", node.receiver, node.args) : null;
      if (shape === "suffix parse requires an ordinary span, not a restored span") this.fail(shape, node, scope);
      if (node.receiver) {
        /** @type {any} */
        const receiver = this.receiverOf(node, scope);
        const fits = node.method === "error-free" ? receiver instanceof Forest
          : node.method === "parse" ? receiver instanceof Span || receiver instanceof Occurrence : receiver instanceof Occurrence;
        if (!fits) this.fail("a method has the wrong receiver or arguments", node, scope);
        // A filtered forest keeps the scope of its query, which can stand in
        // another constant than the filter.
        if (receiver instanceof Forest) return new Forest({ ...node, receiver: receiver.node }, receiver.scope, receiver.owner);
      }
      return node.method === "followed-by" || node.method === "preceded-by"
        ? /** @type {NonNullable<StageData["lateQuery"]>} */ (this.stage.lateQuery)("truth", node, scope)
        : new Forest(node, scope, this.ownerAt);
    }
    if (node.method !== undefined && node.receiver && (node.method === "flags" || node.method === "any" || node.method === "all")) {
      /** @type {any} */
      const receiver = this.receiverOf(node, scope);
      // The query of the forest and the predicate keep a scope each, since
      // a function can give the forest to a caller that writes the predicate.
      if (receiver instanceof Forest) return /** @type {NonNullable<StageData["lateQuery"]>} */ (this.stage.lateQuery)(node.method === "flags" ? "keys" : "truth", node, scope, receiver);
    }
    if (node.method !== undefined) {
      // In a shared term, .present on a capture of another alternative is
      // false, as the bare capture is in a truth position.
      if (node.method === "present" && node.receiver?.capture && !scope.names.has(node.receiver.capture) &&
          !scope.captures?.has(node.receiver.capture) && scope.shared) return false;
      /** @type {any} */
      const receiver = node.receiver ? this.receiverOf(node, scope) : this.item(node, scope);
      return this.method(receiver, node, scope);
    }
    if (node.map !== undefined) return this.map(node, scope);
    if (node.flatten !== undefined) {
      /** @type {any} */
      const list = this.evaluate(node.flatten, scope);
      if (!Array.isArray(list) || !list.every(Array.isArray)) this.fail("flatten needs a list of lists", node, scope);
      return this.common(list.flat(1), node, scope);
    }
    if (node.param !== undefined) this.fail(`the parameter @${node.param} has no argument`, node, scope);
    throw lateRefusal("this expression cannot run after the choice of a parse", node?.at, this.documentOf(node?.at, scope));
  }

  /**
   * Whether the gates of an entry or an item hold. A feature decision
   * reads no gate of its own stage, so it fails at the gate that it reaches.
   * @param {any[]} gates
   * @param {any} node
   * @param {any} scope
   */
  gatesHold(gates, node, scope) {
    if (this.deciding && gates.length) {
      const through = scope?.constant ? `, which $${scope.constant.name} reads` : "";
      this.fail(`a %features condition cannot read the gate ${gates[0].feature} of its own stage${through}`, node, scope);
    }
    return gates.every((/** @type {any} */ gate) => this.stage.features.has(gate.feature) !== gate.negated);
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
    if (this.deciding) this.fail(`a %features condition cannot read the capture $${name}`, node, scope);
    if (this.message && scope.privateNames?.has(name)) {
      const at = node?.at ?? this.ownerAt;
      throw new GencmuError("grammar", `a message cannot read $${name}, a private capture of a ranked option`,
        { ...(scope.document ? { document: this.documentOf(at, scope) } : {}), ...(at ? { line: at[0], column: at[1] } : {}), code: "ranked-choice-export" });
    }
    if (scope.captures?.has(name)) return scope.captures.get(name);
    if (truthPosition && scope.declared?.has(name)) return false;
    if (truthPosition && scope.shared) return false;
    return this.fail(`$${name} is absent from this expansion`, node, scope);
  }

  /**
   * The origin of the binding that an operand reads: the kind, "splice" or
   * "compound", with the name of the capture, or null for any other value.
   * A function formal and an item keep the origin of the expression that
   * supplied them.
   * @param {any} written the operand
   * @param {any} value its value
   * @param {any} scope
   * @returns {any} an origin, or a list of origins for a list
   */
  bindingOrigin(written, value, scope) {
    if (Array.isArray(value) && LIST_ORIGINS50.has(value)) return LIST_ORIGINS50.get(value);
    const kind = (/** @type {any} */ item) => item instanceof Occurrence && (item.kind === "splice" || item.kind === "compound") ?
      { kind: item.kind, capture: written.capture } : null;
    if (written?.capture === "") return Array.isArray(value) ? value.map(() => null) : null;
    if (written?.capture !== undefined && scope.names?.has(written.capture)) return scope.origins?.get(written.capture) ?? null;
    if (written?.item) return scope.itemOrigins?.at(-1) ?? null;
    if (written?.capture !== undefined) return Array.isArray(value) ? value.map(kind) : kind(value);
    return Array.isArray(value) ? value.map(() => null) : null;
  }

  /**
   * The origin of each item of a list that an expression gives.
   * @param {any} written
   * @param {any[]} list
   * @param {any} scope
   * @returns {any[]}
   */
  itemOrigins(written, list, scope) {
    const origin = this.bindingOrigin(written, list, scope);
    return Array.isArray(origin) ? origin : list.map(() => null);
  }

  /**
   * The receiver of a property read or a method. A capture has no place of
   * its own, so a read that fails on it stands at the read.
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  receiverOf(node, scope) {
    const receiver = node.receiver;
    if (receiver.capture !== undefined && !receiver.at && node.at) return this.capture({ ...receiver, at: node.at }, scope, false);
    return this.evaluate(receiver, scope);
  }

  /**
   * @param {any} entries
   * @param {any} scope
   */
  bag(entries, scope, bag = new Bag()) {
    for (const entry of entries) {
      // The gates of an entry run where a query reaches it, before its
      // guard, so that a query of one key reads only the gates of the
      // writers of that key.
      const gates = entry.gates.length ? () => this.gatesHold(entry.gates, entry, scope) : null;
      const written = entry.guard ? () => this.owned(entry.at, () => this.truth(entry.guard, scope)) : null;
      const guard = gates && written ? () => gates() && written() : gates ?? written;
      // The written place of the entry, which a diagnostic names. A written
      // entry gives no evidence to an engine membership (docs/engine.md, "Engine-tag provenance").
      const site = { document: this.documentOf(entry.at, scope), at: entry.at, kind: entry.kind, value: entry.value, constant: scope?.constant ?? null };
      switch (entry.kind) {
        case "bare":
          bag.write([entry.key], BARE, guard, site);
          break;
        case "write":
          bag.write(entry.keys, valued(new Deferred(() => this.owned(entry.at, () => this.payload(entry.value, scope, entry.keys[0], entry)))), guard, site);
          break;
        case "copy":
          bag.copy(entry.key, () => this.owned(entry.at, () => this.bagOf(this.evaluate(entry.source, scope), entry, scope, "a copy needs a node or bag")), guard, site);
          break;
        case "splat":
          bag.splat(() => this.owned(entry.at, () => this.bagOf(this.evaluate(entry.value, scope), entry, scope, "a bag splat needs a bag or node")), guard, site);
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
   * The payload of a written entry, which the store checks when a reader
   * forces it (docs/engine.md, "Load and specialization"): a string, a number up to
   * 255, a bag, or a list of these with one common type. A nested bag
   * checked its own entries at their own stores.
   * @param {any} node
   * @param {any} scope
   * @param {string} [key] the key that the entry writes, which a message names
   * @param {any} [writer] the written entry, where a fault stands
   */
  payload(node, scope, key, writer) {
    const value = this.evaluate(node, scope);
    const fault = storeFault(value);
    if (!fault) return value;
    // A function keeps the diagnostic of the written check (docs/engine.md, "Operators and truth").
    const error = fault === "number" ? evaluationError(`the stored number ${key} can pass 255`, (writer ?? node)?.at ?? this.ownerAt, this.documentOf((writer ?? node)?.at ?? this.ownerAt, scope))
      : evaluationError(value instanceof Fn ? "a key cannot store a function" : "a key needs a stored value", node?.at ?? this.ownerAt, this.documentOf(node?.at ?? this.ownerAt, scope));
    STORE_FAULTS.add(error);
    throw error;
  }

  /**
   * @param {any} value
   * @param {any} node
   * @param {any} scope
   * @param {string} [message] the diagnostic of a value with no entries
   */
  bagOf(value, node, scope, message) {
    if (value instanceof Bag) return value;
    if (value instanceof Occurrence) {
      if (value.bag === failDefaultBag) this.fail(DEFAULT_BAG_TEXT, node, scope);
      if (value.bag === failOwnBag) this.fail(OWN_BAG_TEXT, node, scope);
      return value.bag();
    }
    return this.fail(message ?? `${describe(value)} has no entries to copy`, node, scope);
  }

  /**
   * A list whose elements have one common type (docs/engine.md, "Operators and truth").
   * @param {any[]} list
   * @param {any} node
   * @param {any} scope
   */
  common(list, node, scope) {
    if (typeOf(list) === undefined) this.fail("a list needs one common element type", node, scope);
    return list;
  }

  /**
   * @param {any} items
   * @param {any} scope
   * @param {any} node the list, where a fault of its type stands
   * @returns {any}
   */
  list(items, scope, node) {
    const list = [];
    // The origin of the binding of each element, which node equality reads.
    /** @type {any[]} */
    const origins = [];
    for (const item of items) {
      if (!this.gatesHold(item.gates, item, scope)) continue;
      if (item.guard && !this.truth(item.guard, scope)) continue;
      /** @type {any} */
      const value = this.evaluate(item.value, scope);
      if (item.kind === "splat") {
        if (!Array.isArray(value)) this.fail("a list splat needs a list", item, scope);
        const inner = this.itemOrigins(item.value, value, scope);
        value.forEach((/** @type {any} */ element, /** @type {number} */ index) => { list.push(element); origins.push(inner[index]); });
      } else {
        // A function is a local value, which no collection holds.
        if (value instanceof Fn) this.fail("a list cannot store a function", item.value ?? item, scope);
        list.push(value);
        origins.push(this.bindingOrigin(item.value, value, scope));
      }
    }
    const result = this.common(list, node, scope);
    if (result === list && origins.some(origin => origin !== null)) LIST_ORIGINS50.set(result, origins);
    return result;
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
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  comparison(node, scope) {
    // A structural comparison of two captured nodes runs on the chosen
    // derivation, through the recognizer, which compares their trees.
    if (node.op === "≅" || node.op === "≇") {
      // A comparison reads one occurrence before reading or folding a
      // pattern. An omitted or repeated capture can supply a list.
      const left = this.evaluate(node.left, scope);
      if (!(left instanceof Occurrence)) this.fail("a structural comparison needs a bound node on its left", node, scope);
      // No node is like the empty set of patterns.
      if (node.right.emptySet) return node.op === "≇";
      if (node.right.capture !== undefined) {
        const right = this.evaluate(node.right, scope);
        if (!(right instanceof Occurrence)) this.fail("a structural comparison needs a pattern or a bound node on its right", node, scope);
        // The restriction follows the binding, not the node. A splice or a
        // compound capture keeps its origin through a list and a function.
        // Bare `$` is the rule's own occurrence, which is no splice capture
        // even where a caller splices the rule (docs/notation.md, "Splices").
        for (const [value, written] of [[left,node.left], [right,node.right]]) {
          const origin = this.bindingOrigin(written, value, scope);
          if (origin) this.fail(`node equality cannot compare the ${origin.kind} binding $${origin.capture}`, node, scope);
        }
        if (left === right) this.fail("a structural comparison cannot compare a binding with itself", node, scope);
        // The two occurrences that this proof bound compare by their
        // structural identity, which needs no capture name.
        if (!this.stage.nodeIdentity) throw lateRefusal("the format 50 engine cannot yet compare two nodes after the choice of a parse", node.at, this.documentOf(node.at, scope));
        const identities = [this.stage.nodeIdentity(left, node.left.capture === ""), this.stage.nodeIdentity(right, node.right.capture === "")];
        if (identities.includes(null)) throw lateRefusal("the format 50 engine cannot yet compare two nodes after the choice of a parse", node.at, this.documentOf(node.at, scope));
        return (identities[0] === identities[1]) === (node.op === "≅");
      }
      if (this.stage.lateQuery && node.left.capture !== undefined) {
        return this.stage.lateQuery("compare", node, { ...scope, compared: left });
      }
      throw lateRefusal(`the format 50 engine cannot yet compare with ${node.op} and a pattern after the choice of a parse`, node.at, this.documentOf(node.at, scope));
    }
    /** @type {any} */
    const left = this.evaluate(node.left, scope);
    /** @type {any} */
    const right = this.evaluate(node.right, scope);
    // Each comparison checks the types of its concrete operands before it
    // gives an answer (docs/engine.md, "Operators and truth").
    const fault = concreteFault(node.op, left, right);
    if (fault) this.fail(fault, node, scope);
    switch (node.op) {
      case "=": return equal(left, right);
      case "≠": return !equal(left, right);
      case "<": return left < right;
      case "≤": return left <= right;
      case ">": return left > right;
      case "≥": return left >= right;
      case "∈": return right.some((/** @type {any} */ item) => equal(left, item));
      case "∉": return !right.some((/** @type {any} */ item) => equal(left, item));
      case "⊆": return left.keys().every((/** @type {any} */ key) => right.has(key));
      case "⊈": return !left.keys().every((/** @type {any} */ key) => right.has(key));
      case "+": return addNaturals(left, right);
      default: throw lateRefusal(`the comparison ${node.op} cannot run after the choice of a parse`, node.at, this.documentOf(node.at, scope));
    }
  }

  /**
   * The keys of a key set: a bag whose present entries have no value.
   * @param {any} value
   * @param {any} node
   * @param {any} scope
   * @param {string} message the diagnostic of another value
   */
  keys(value, node, scope, message) {
    if (!(value instanceof Bag) || !isKeySet(value)) this.fail(message, node, scope);
    return value.keys();
  }

  /**
   * A key view of a bag: its keys of a class, bare, each with the evidence
   * of its entry (docs/engine.md, "Engine-tag provenance").
   * @param {Bag} bag
   * @param {(key: string) => boolean} keep
   */
  view(bag, keep) {
    const keys = bag.keys().filter(keep);
    return evidencedKeySet(keys, key => bag.evidenceOf(key));
  }

  /**
   * The union or the intersection of key sets. A key keeps evidence where
   * an operand that holds it has evidence for it.
   * @param {any} kind
   * @param {any} operands
   * @param {any} scope
   * @param {any} node
   */
  setOperation(kind, operands, scope, node) {
    const message = `${kind === "union" ? "∪" : "∩"} requires compatible operands`;
    const bags = operands.map((/** @type {any} */ item) => this.evaluate(item, scope));
    const sets = bags.map((/** @type {any} */ bag) => this.keys(bag, node, scope, message));
    const keys = kind === "union" ? sets.flat() : sets[0].filter((/** @type {any} */ key) => sets.slice(1).every((/** @type {any} */ set) => set.includes(key)));
    return evidencedKeySet(keys, key => bags.some((/** @type {any} */ bag) => bag.has(key) && bag.evidenceOf(key)));
  }

  /**
   * The difference of two key sets, or of a list and the items to remove:
   * a list of them, or one item. Where both fit, the right operand is a
   * list of items (docs/engine.md, "Operators and truth").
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
    const message = "∖ requires compatible operands";
    if (Array.isArray(left)) {
      const element = elementType(typeOf(left));
      if (element === undefined || !isComparable(element)) this.fail(message, node, scope);
      const rightType = typeOf(right);
      const list = Array.isArray(right) && unify(element, elementType(rightType)) !== undefined;
      if (!list && (unify(element, rightType) === undefined || !isComparable(rightType))) this.fail(message, node, scope);
      /** @type {any[]} */
      const exclusions = list ? right : [right];
      return left.filter(item => !exclusions.some(other => equal(item, other)));
    }
    const remove = new Set(this.keys(right, node, scope, message));
    const kept = this.keys(left, node, scope, message).filter((/** @type {any} */ key) => !remove.has(key));
    return evidencedKeySet(kept, key => left.evidenceOf(key));
  }

  /**
   * @param {any} receiver
   * @param {any} key
   * @param {any} node
   * @param {any} scope
   */
  property(receiver, key, node, scope) {
    const bag = receiver instanceof Occurrence ? receiver.bag() : receiver;
    if (!(bag instanceof Bag)) this.fail("a property read needs a node or bag", node, scope);
    const entry = bag.entry(key);
    if (entry === null) return false;
    if (entry === BARE) return true;
    // The two strings of a node need strings (docs/engine.md, "5. Values,
    // images and text"). A bag that is data can hold anything there.
    const nodeString = receiver instanceof Occurrence && (key === "value" || key === "image");
    const payload = nodeString ? forceNodeString(bag, key, entry) : entry.deferred.force();
    if (nodeString && typeof payload !== "string") throw nodeStringError(bag, key);
    return payload;
  }

  /**
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  map(node, scope) {
    /** @type {any} */
    const list = this.evaluate(node.map, scope);
    if (!Array.isArray(list)) this.fail("a map needs a list", node, scope);
    const by = node.by;
    if (by.property !== undefined && by.receiver === undefined) return this.common(list.map((/** @type {any} */ item) => this.property(item, by.property, by, scope)), node, scope);
    if (by.method !== undefined && by.receiver === undefined) return this.common(list.map((/** @type {any} */ item) => this.method(item, by, scope)), node, scope);
    const fn = this.predicate(by, scope);
    const origins = this.itemOrigins(node.map, list, scope);
    return this.common(list.map((/** @type {any} */ item, /** @type {number} */ index) => this.applyFunction(fn, item, node, scope, origins[index])), node, scope);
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
    // A classifier table is a bag (docs/engine.md, "Classification").
    if (name === "classify" && !(receiver instanceof Bag)) {
      this.fail(`${classifierLabel(node.receiver)} is not a bag, so it cannot classify`, node.receiver ?? node, scope);
    }
    if (receiver instanceof Occurrence) {
      switch (name) {
        case "span": return new Span(this.stage, receiver.span[0], receiver.span[1]);
        case "children": return receiver.workingChildren();
        case "present": return true;
        case "keys": case "flags": case "classes": case "select": case "has": case "has-value":
          return this.bagMethod(receiver.bag(), node, scope);
        // A node forwards the methods of its span. It has no list method,
        // also where its rule binds a list on another alternative.
        default: receiver = new Span(this.stage, receiver.span[0], receiver.span[1]);
      }
    }
    if (receiver instanceof Span) {
      // A span has only the methods of a span (docs/engine.md, "Operators and truth").
      if (!SPAN_METHODS50.has(name)) this.fail("a method has the wrong receiver or arguments", node, scope);
      return this.spanMethod(receiver, node, scope);
    }
    if (receiver instanceof Bag) return this.bagMethod(receiver, node, scope);
    if (Array.isArray(receiver)) {
      switch (name) {
        case "present": return receiver.length > 0;
        case "all": {
          /** @type {any} */
          const fn = this.predicate(args[0], scope);
          const origins = this.itemOrigins(node.receiver, receiver, scope);
          return receiver.every((item, index) => this.toTruth(this.applyFunction(fn, item, node, scope, origins[index], true), node, scope));
        }
        case "any": {
          if (!args.length) return receiver.length > 0;
          /** @type {any} */
          const fn = this.predicate(args[0], scope);
          const origins = this.itemOrigins(node.receiver, receiver, scope);
          return receiver.some(/** @returns {any} */ (item, index) => this.toTruth(this.applyFunction(fn, item, node, scope, origins[index], true), node, scope));
        }
        case "join": {
          if (!receiver.every(item => typeof item === "string")) this.fail(".join() needs a list of strings", node, scope);
          /** @type {any} */
          const separator = args.length ? this.string(args[0], scope) : "";
          return concatenate(receiver, separator);
        }
        case "union": {
          const keys = receiver.flatMap(item => this.keys(item, node, scope, "a method has the wrong receiver or arguments"));
          return evidencedKeySet(keys, key => receiver.some(item => item.has(key) && item.evidenceOf(key)));
        }
        default: break;
      }
    }
    if (typeof receiver === "string") {
      if (name === "split") {
        /** @type {any} */
        const delimiter = this.string(args[0], scope);
        if (delimiter === "") this.fail("split has an empty delimiter", node, scope);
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
    if (isNumber(receiver) && name === "at-most") return minNatural(receiver, naturalOf(args[0].integer));
    // A receiver of the wrong type has the diagnostic of the written check
    // (docs/engine.md, "Operators and truth").
    return this.fail("a method has the wrong receiver or arguments", node, scope);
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
        const mask = new Set(this.keys(this.evaluate(node.args[0], scope), node, scope, "a method has the wrong receiver or arguments"));
        const kept = bag.keys().filter((/** @type {any} */ key) => mask.has(key));
        // A selection keeps the entries of the receiver with their evidence,
        // and the mask gives none.
        const out = new Bag();
        for (const key of kept) out.write([key], bag.entry(key), null, bag.evidenceOf(key) ? undefined : WITHOUT_EVIDENCE);
        return out;
      }
      case "overlaps": {
        const wrong = "a method has the wrong receiver or arguments";
        const own = this.keys(bag, node, scope, wrong);
        const other = this.evaluate(node.args[0], scope);
        this.keys(other, node, scope, wrong);
        return own.some((/** @type {any} */ key) => other.has(key));
      }
      case "classify": {
        const spelling = this.string(node.args[0], scope);
        return classify(bag, spelling, classifierLabel(node.receiver), this.documentOf(node.receiver?.at ?? node.at, scope), node.receiver?.at ?? node.at);
      }
      default: return this.fail("a method has the wrong receiver or arguments", node, scope);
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
      default: throw lateRefusal(`.${name} cannot run after the choice of a parse`, node.at, this.documentOf(node.at, scope),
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
 * How a message names the table of a receiver of .classify.
 * @param {any} receiver
 * @returns {string}
 */
export function classifierLabel(receiver) {
  if (receiver?.const !== undefined) return `$${constantName50(receiver.const)}`;
  if (receiver?.apply !== undefined) return `$${constantName50(receiver.apply)}(…)`;
  if (receiver?.property !== undefined && receiver.receiver?.const !== undefined) return `$${constantName50(receiver.receiver.const)}'${receiver.property}`;
  return "a computed table";
}

/**
 * The classes of a table that hold a string (docs/engine.md,
 * "Classification"): the keys whose string or list holds it, and the keys
 * whose key set names a class found.
 * @param {Bag} lexicon
 * @param {string} spelling
 * @param {string} label how a message names the table
 * @param {string} [document] the document of the receiver
 * @param {any} [at] the place of the receiver
 */
export function classify(lexicon, spelling, label, document, at) {
  return keySet(classIndex(lexicon, label, document, at).classes(spelling));
}

/** @type {WeakMap<Bag, ClassIndex>} the index of each effective table */
const classIndexes = new WeakMap();

/**
 * The index of an effective classifier table. The evaluator and the
 * recognizer both read it, so they give each string the same classes. The
 * index checks every entry of the table before it gives an answer.
 * @param {Bag} lexicon
 * @param {string} label how a message names the table
 * @param {string} [document] the document of the receiver
 * @param {any} [at] the place of the receiver
 */
export function classIndex(lexicon, label, document, at) {
  let index = classIndexes.get(lexicon);
  if (!index) classIndexes.set(lexicon, index = new ClassIndex(lexicon, label, document, at));
  return index;
}

/**
 * The inverse index of a table (docs/engine.md, "Classification"): each
 * string leads to the classes that hold it directly, and each class leads
 * to the classes whose key sets name it. A lookup follows these reverse
 * edges once from its seeds, and the index keeps its answer. A name that
 * the table does not hold is no seed, so a reference to it adds nothing.
 */
export class ClassIndex {
  /**
   * @param {Bag} lexicon
   * @param {string} label how a message names the table
   * @param {string} [document] the document of the receiver
   * @param {any} [at] the place of the receiver
   */
  constructor(lexicon, label, document, at) {
    /** @type {Map<string, string[]>} */
    this.direct = new Map();
    /** @type {Map<string, string[]>} */
    this.referrers = new Map();
    /** @type {Map<string, string[]>} */
    this.answers = new Map();
    /** @param {string} description @param {any} site */
    const fault = (description, site) => new GencmuError("grammar", description, locationOf(site?.document ?? document, site?.at ?? at));
    for (const key of lexicon.keys()) {
      const won = /** @type {{entry: any, site: any}} */ (lexicon.winner(key));
      if (won.entry === BARE) throw fault(`the class ${key} of ${label} has no value: an effective classifier entry cannot be bare`, won.site);
      const value = won.entry.deferred.force();
      if (typeof value === "string") push(this.direct, value, key);
      else if (Array.isArray(value)) {
        if (!value.every(item => typeof item === "string")) throw fault(`a classifier list of ${label} requires string elements`, won.site);
        for (const spelling of new Set(value)) push(this.direct, spelling, key);
      } else if (value instanceof Bag) {
        for (const target of value.keys()) {
          const reference = /** @type {{entry: any, site: any}} */ (value.winner(target));
          if (reference.entry !== BARE) {
            throw fault(`the class ${key} of ${label} needs a string, a list of strings or a key set of classes, and ${target} has a value`, reference.site ?? won.site);
          }
          push(this.referrers, target, key);
        }
      } else {
        throw fault(`the class ${key} of ${label} needs a string, a list of strings or a key set of classes`, won.site);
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

/**
 * The fault of a value that an entry stores (docs/engine.md, "Load and
 * specialization"): "number" for a number past 255, "type" for a value that
 * no store holds, or null. A list needs one common type of its items.
 * @param {any} value
 * @returns {"number" | "type" | null}
 */
export function storeFault(value) {
  if (typeof value === "string" || value instanceof Bag) return null;
  // A store bounds a natural at 255 (docs/engine.md, "Number bounds").
  if (typeof value === "bigint") return "number";
  if (typeof value === "number") return Number.isInteger(value) && value >= 0 ? (value <= 255 ? null : "number") : "type";
  if (!Array.isArray(value)) return "type";
  for (const item of value) {
    const fault = storeFault(item);
    if (fault) return fault;
  }
  return typeOf(value) === undefined ? "type" : null;
}

/**
 * @param {string | undefined} document
 * @param {any} at
 */
function locationOf(document, at) {
  return { ...(document ? { document } : {}), ...(at ? { line: at[0], column: at[1] } : {}) };
}

/** The failures of the store check of a payload (Evaluator, payload). */
const STORE_FAULTS = new WeakSet();

/**
 * Forces the payload of one of the two strings of a node. A payload that no
 * store can hold, such as a truth or a large number, is not a string
 * either, so it fails as a node string at the writer that wins the key
 * (docs/engine.md, "5. Values, images and text").
 * @param {Bag} bag the bag of the node
 * @param {string} key "value" or "image"
 * @param {any} entry the winning entry of the key
 * @returns {any}
 */
export function forceNodeString(bag, key, entry) {
  try {
    return entry.deferred.force();
  } catch (error) {
    // A store fault can arrive as a copy with a place (Evaluator, evaluate).
    for (let current = error; current instanceof Error; current = /** @type {any} */ (current).cause) {
      if (STORE_FAULTS.has(current)) throw nodeStringError(bag, key);
    }
    throw error;
  }
}

/**
 * The error of a node string that is not a string, at the writer that
 * wins it (docs/engine.md, "5. Values, images and text"). A splat in the node's own term
 * names itself.
 * @param {Bag} bag the bag of the node
 * @param {string} key "value" or "image"
 * @returns {GencmuError}
 */
export function nodeStringError(bag, key) {
  const top = bag.topWrite(key);
  if (top?.kind === "splat" && top.site?.kind === "splat") {
    return new GencmuError("grammar", `the splat gives the node's string key ${key} a value that is not a string`, locationOf(top.site.document, top.site.at));
  }
  const site = bag.winner(key)?.site;
  return new GencmuError("grammar", "a value or image needs a string", locationOf(site?.document, site?.at));
}

/**
 * The concrete type of a value (docs/engine.md, "Operators and truth"): the name of its
 * kind, or a list with the common type of its items. The items of an empty
 * list have no type yet, which fits any type. A bag whose entries have no
 * value is a key set, which also fits a bag. A list whose items have no
 * common type has no type: undefined.
 * @typedef {string | {list: ConcreteType | null}} ConcreteType
 * @param {any} value
 * @returns {ConcreteType | undefined}
 */
export function typeOf(value) {
  if (Array.isArray(value)) {
    /** @type {ConcreteType | null | undefined} */
    let element = null;
    for (const item of value) {
      element = unify(element, typeOf(item));
      if (element === undefined) return undefined;
    }
    return { list: element };
  }
  if (value instanceof Bag) return isKeySet(value) ? "keys" : "bag";
  return runtimeKind(value);
}

/**
 * The common type of two types, or undefined where they have none. Null
 * stands for the open type of an item of an empty list.
 * @param {ConcreteType | null | undefined} a
 * @param {ConcreteType | null | undefined} b
 * @returns {ConcreteType | null | undefined}
 */
export function unify(a, b) {
  if (a === undefined || b === undefined) return undefined;
  if (a === null) return b;
  if (b === null) return a;
  if (typeof a === "object" || typeof b === "object") {
    if (typeof a !== "object" || typeof b !== "object") return undefined;
    const element = unify(a.list, b.list);
    return element === undefined ? undefined : { list: element };
  }
  if (a === b) return a;
  if (a === "keys" && b === "bag" || a === "bag" && b === "keys") return "bag";
  return undefined;
}

/**
 * The type of the items of a list type, or undefined for another type.
 * @param {ConcreteType | undefined} type
 * @returns {ConcreteType | null | undefined}
 */
function elementType(type) {
  return type !== null && typeof type === "object" ? type.list : undefined;
}

/**
 * Whether a membership can compare values of a type: strings, numbers,
 * truths, key sets and lists of these.
 * @param {ConcreteType | null | undefined} type
 * @returns {boolean}
 */
function isComparable(type) {
  if (type === null) return true;
  if (type === undefined) return false;
  if (typeof type === "object") return isComparable(type.list);
  return type === "string" || type === "number" || type === "truth" || type === "keys";
}

/**
 * The fault of a comparison or a sum on its concrete operands, or
 * undefined where they fit its signature (docs/engine.md, "Operators and truth").
 * @param {string} op
 * @param {any} left
 * @param {any} right
 * @returns {string | undefined}
 */
export function concreteFault(op, left, right) {
  if (op === "=" || op === "≠") {
    const type = typeOf(left);
    const equality = ["string", "number", "truth", "keys"];
    if (typeof type !== "string" || !equality.includes(type) || typeOf(right) !== type) return `${op} requires comparable operands of one type`;
  }
  if (op === "∈" || op === "∉") {
    if (!Array.isArray(right)) return `${op} requires a list on its right`;
    const type = typeOf(left);
    const element = elementType(typeOf(right));
    if (!isComparable(type) || !isComparable(element) || unify(type, element) === undefined) return `${op} requires compatible operands`;
  }
  if ((op === "⊆" || op === "⊈") && (typeOf(left) !== "keys" || typeOf(right) !== "keys")) return `${op} requires key sets`;
  if (["<", "≤", ">", "≥", "+"].includes(op) && (!isNumber(left) || !isNumber(right))) return `${op} requires number operands`;
  return undefined;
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

/**
 * The name of the kind of a concrete value, which a message names.
 * @param {any} value
 * @returns {string}
 */
export function runtimeKind(value) {
  if (typeof value === "string") return "string";
  if (isNumber(value)) return "number";
  if (typeof value === "boolean") return "truth";
  if (value instanceof Fn) return "function";
  if (value instanceof Span) return "span";
  if (value instanceof Bag) return "bag";
  if (value instanceof Occurrence) return "node";
  if (value instanceof Forest) return "forest";
  if (Array.isArray(value)) return "list";
  return "unknown";
}

/** @param {any} value */
export function describe(value) {
  if (typeof value === "string") return "a string";
  if (isNumber(value)) return "a number";
  if (typeof value === "boolean") return "a truth value";
  if (value instanceof Fn) return "a function";
  if (value instanceof Span) return "a span";
  if (value instanceof Bag) return "a bag";
  if (value instanceof Occurrence) return "a node";
  if (Array.isArray(value)) return "a list";
  return "a value";
}

/** The kinds of node whose bag the grammar builds, which install their bags. */
const INSTALLED = new Set(["rule", "splice", "compound", "projection", "insertion"]);

/**
 * Checks the installation of a node's bag (docs/engine.md, "Engine-tag
 * provenance"). An engine membership is bare, and its winning entry has
 * evidence: it comes from an input token or a node, through copies, splats,
 * key views and selections. A literal, a permission set and a classifier
 * result give none. The two strings of a node are not bare. The check reads
 * only the entries of these keys, so other payloads stay dormant.
 * @param {Bag} bag
 */
export function checkInstallation(bag) {
  for (const key of bag.keysWhere(key => key.startsWith("_") || key === "value" || key === "image")) {
    const entry = bag.entry(key);
    if (key === "value" || key === "image") {
      if (entry === BARE) throw nodeStringError(bag, key);
      continue;
    }
    const site = bag.writerSite(key);
    if (entry !== BARE) throw new GencmuError("grammar", `a constructor cannot write the engine key ${key}`, locationOf(site?.document, site?.at));
    if (!bag.evidenceOf(key)) {
      throw new GencmuError("grammar", "a permission set such as $INPUTS cannot supply stored engine memberships", locationOf(site?.document, site?.at));
    }
  }
}

/** @internal The bag of the view that a term gets of its own node. @returns {never} */
export function failOwnBag() {
  throw new GencmuError("grammar", OWN_BAG_TEXT);
}

/** @internal The bag of the view that automatic defaults get of their argument. @returns {never} */
export function failDefaultBag() {
  throw new GencmuError("grammar", DEFAULT_BAG_TEXT);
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
    /** @type {any} the production node of the chart that made a rule node */ this.derivation = undefined;
    /** @type {any} the written template call that the rule node answers */ this.call = undefined;
    /** @type {any} the read or elision of the chart that made a leaf */ this.leafProof = undefined;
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
    // Whether the bag passed its installation check, and whether the check runs.
    this.installed = false;
    this.installing = false;
    /** @type {Occurrence[]} */ this.children = [];
    Object.assign(this, fields);
    this.children ??= [];
    /** @type {Bag | null} */
    this.bagCache = null;
  }

  /**
   * The bag of the node. A node that the grammar builds installs its bag
   * here, which checks its engine memberships and its two strings before
   * any reader sees its keys (docs/engine.md, "Engine-tag provenance").
   * @returns {Bag}
   */
  bag() {
    if (this.bagCache === null) {
      // A term that reaches the bag that it builds fails there
      // (docs/engine.md, "Load and specialization").
      if (this.computing) throw new GencmuError("grammar", OWN_BAG_TEXT);
      this.computing = true;
      try {
        this.bagCache = this.makeBag();
      } finally {
        this.computing = false;
      }
    }
    // The check keeps the bag, so a deep read that stops it and runs it
    // again finds the values that it already computed (bag.js, Deferred).
    // A read of the bag from inside its own check sees the bag.
    if (!this.installed && !this.installing) {
      this.installing = true;
      try {
        if (INSTALLED.has(this.kind)) checkInstallation(this.bagCache);
        this.installed = true;
      } finally {
        this.installing = false;
      }
    }
    return this.bagCache;
  }

  /** @internal A view of the node whose bag fails at each read. @returns {Occurrence} */
  unfinished(fail = failOwnBag) {
    // Share the structural fields without making each occurrence a prototype.
    const view = new Occurrence(this.kind, this);
    view.bag = fail;
    return view;
  }

  /** The children that a term reads through `.children`. */
  workingChildren() {
    return this.children;
  }
}
