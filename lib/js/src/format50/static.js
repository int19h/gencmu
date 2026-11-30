// The static evaluator of format 50 expressions. It is the one place that
// follows a name of a constant or a function for the loader, the bridge and
// the checks (docs/notation.md, "Constants"). It evaluates an expression in
// an environment: the version of the constant that holds it, the bound
// arguments of the functions that it is inside, and the captures and the
// node of its rule where it stands in a rule. It applies each operator as
// the runtime evaluator does (evaluate.js), and it gives a set of possible
// values where the input or a feature decides. Where it cannot decide, it
// says so with an unknown value and its reason.
//
// It finds the cycles of constant versions before it follows any name, so
// no fold and no check recurses through a cycle.

import { GencmuError } from "../errors.js";
import { hooks } from "../testing.js";
import { refusal } from "./refusals.js";
import { methodArgument, methodReceivers } from "./validate.js";
import { BARE, Bag, CLASS_KEY } from "./bag.js";
import { Evaluator, Fn } from "./evaluate.js";
import { versionIndex, versionKey } from "./versions.js";
import { COMPARED, comparisonFault } from "./signatures.js";

export { versionIndex, versionKey } from "./versions.js";

/**
 * @typedef {import("./versions.js").VersionSite} VersionSite
 * @typedef {{document: string | undefined, at: any}} Place a written place
 * @typedef {{kind: "valued" | "bare" | "unknown", payload?: () => Value, document: string | undefined, at: any, via?: Place, entry?: any,
 *   unevidenced?: boolean, staged?: boolean}} KeyState
 *   a state that a key of a bag can have: its payload, the place that writes it, the use of a constant that leads to it,
 *   the entry of the bag being built that gives it, for an engine membership whether it lacks evidence, and whether
 *   the state depends on the invocation, as under a gate or a guard that reads $INPUTS
 * @typedef {{states: KeyState[], absent: boolean}} StaticKey the states that a key can have, and whether a route leaves it out
 * @typedef {{keys: Map<string, StaticKey>, open: boolean, permission: Permission, bare: boolean, foreign?: boolean,
 *   names: ((name: string) => boolean) | null, untold?: boolean, stagedRemainder?: boolean, staged?: boolean}} StaticBag
 *   a bag: its keys, whether keys that it does not list can stand in it, whether those keys can hold an engine
 *   membership that no node gives, whether the payloads of those keys come from a token of the stage before, whose
 *   nested entries hold no evidence, whether a key that it does not list
 *   is bare where it stands, as in a key set, and the name class of the keys that it does not list, where
 *   not every name can stand there, whether those keys depend on the invocation, and for the shape of a
 *   token whether it stands only where the invocation decides, as under a gate
 * @typedef {0 | 1 | 2} Permission whether a value can hold an engine membership that no node gives: NONE, UNTOLD or HELD
 * @typedef {{kind: "string", value?: string} | {kind: "number", value?: number, range?: Range | null} | {kind: "truth", value?: boolean}
 *   | {kind: "list", items: Value[] | null, element: Value} | {kind: "bag", bag: StaticBag}
 *   | {kind: "function", param: string, body: any, env: Env, site: VersionSite | null}
 *   | {kind: "pattern", meaning: any} | {kind: "node", bag: () => StaticBag} | {kind: "span"} | {kind: "forest"}
 *   | {kind: "unknown", reason: string, error?: GencmuError}} Possibility
 * @typedef {Possibility[]} Value the possible values of an expression
 * @typedef {{self: VersionSite | null, document?: string, names?: Map<string, Value>, items?: Value[],
 *   captures?: (name: string) => Value | undefined, node?: Value, via?: Place, refined?: Map<string, "present" | "valued">}} Env
 *   the environment of an evaluation: the version that holds it, its document, the bound names and implicit items,
 *   the captures and the node of a rule, the use of a constant that leads to it, and the keys of captures that a
 *   test in scope proves present or valued
 * @typedef {{message: string, document: string | undefined, at: any, waits: boolean, refusal?: boolean, error?: GencmuError}} Obligation
 *   a fault that a check of an operation finds: its message and place, and whether it depends on the invocation,
 *   so that the stage decides it before recognition
 */

/** @param {string} reason @returns {Value} */
export const unknown = reason => [{ kind: "unknown", reason }];

/** The kinds of a value that no truth position converts, with their names. */
const NO_TRUTH = new Map([["string", "A string"], ["number", "A number"], ["pattern", "A pattern"], ["function", "A function"]]);

/** The kinds of a value that no set operation takes. */
const SCALAR_KINDS = new Set(["string", "number", "truth", "span", "forest", "function"]);

// The kinds of the closed check (validate.js) that a kind of the static
// evaluator can stand for. A bag is a bag or a key set.
const CLOSED_KINDS = new Map([["bag", ["bag", "keys"]], ["node", ["node"]], ["span", ["span"]], ["list", ["list"]],
  ["string", ["string"]], ["number", ["number"]], ["truth", ["truth"]], ["forest", ["forest"]], ["pattern", ["pattern"]], ["function", ["function"]]]);

/**
 * The facts that a test proves about the keys of captures, where it holds
 * (positive) or fails: .has(k) proves k present, .has-value(k) proves it
 * valued, a conjunction proves what each part proves, and a negation turns
 * the polarity (docs/engine.md, "Static evaluation").
 * @param {any} node
 * @param {boolean} positive
 * @param {Map<string, "present" | "valued">} [into]
 * @returns {Map<string, "present" | "valued">}
 */
function testFacts(node, positive, into = new Map()) {
  if (!node || typeof node !== "object") return into;
  if (node.not !== undefined) return testFacts(node.not, !positive, into);
  if (positive && Array.isArray(node.all)) {
    for (const item of node.all) testFacts(item, true, into);
    return into;
  }
  if (!positive && Array.isArray(node.any)) {
    for (const item of node.any) testFacts(item, false, into);
    return into;
  }
  if (positive && (node.method === "has" || node.method === "has-value") && typeof node.receiver?.capture === "string" &&
      node.receiver.capture !== "" && typeof node.args?.[0]?.key === "string") {
    const mark = `${node.receiver.capture}|${node.args[0].key}`;
    if (node.method === "has-value" || into.get(mark) !== "valued") into.set(mark, node.method === "has-value" ? "valued" : "present");
  }
  return into;
}

/**
 * An environment where the facts of a test also hold.
 * @param {Env} env
 * @param {Map<string, "present" | "valued">} facts
 * @returns {Env}
 */
function refinedEnv(env, facts) {
  if (!facts.size) return env;
  const refined = new Map(env.refined ?? []);
  for (const [mark, fact] of facts) {
    // A name that a function binds hides the capture of that name.
    if (env.names?.has(mark.slice(0, mark.indexOf("|")))) continue;
    if (fact === "valued" || refined.get(mark) !== "valued") refined.set(mark, fact);
  }
  return { ...env, refined };
}

/** The answer of a static question that waits for the invocation of the stage. */
export const WAITS = /** @type {const} */ ("waits");

/**
 * Whether an expression reads the constant of a name or calls it, in the
 * functions that it holds too.
 * @param {any} node
 * @param {string} name
 * @returns {boolean}
 */
export function readsOrCalls(node, name) {
  /** @type {any[]} */
  const pending = [node];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== "object") continue;
    if (!Array.isArray(item) && (item.const === name || item.apply === name)) return true;
    for (const value of Object.values(item)) if (value && typeof value === "object") pending.push(value);
  }
  return false;
}

/**
 * Whether a name can stand in the permission set $INPUTS: any key but the
 * two strings, which are not permissions.
 * @param {string} name
 */
const permissionName = name => name !== "value" && name !== "image";

// The levels of the remainder of a bag, in order: whether the keys that it
// does not list can hold an engine membership without evidence. A listed
// key carries its own evidence in its states. NONE: they cannot, as in the
// bag of a node. UNTOLD: the loader cannot tell. HELD: they can, as in the
// permission set $INPUTS or a payload of a token of the stage before. A
// value that some route can give takes the highest level of its routes,
// and an intersection takes the lowest level of its operands.
export const NONE = 0, UNTOLD = 1, HELD = 2;
/** @param {Permission} a @param {Permission} b @returns {Permission} */
const higher = (a, b) => a > b ? a : b;
/**
 * The permission of one possibility. An unknown that another check decides,
 * and the empty value of a list with no element yet, give none.
 * @param {Possibility} possibility
 * @returns {Permission}
 */
const untold = possibility => possibility.kind !== "unknown" || deferred(possibility) || possibility.reason === "empty" ? NONE : possibility.reason === "foreign" ? HELD : UNTOLD;

// The reasons of an unknown that another check decides: a parameter stands
// for an argument, which the check of each instance judges, an undefined
// name and a cycle each fail the load at their own site, and a failure of
// an exact evaluation stays for the demand that reaches it. A value
// computed from such an unknown keeps its reason.
const DEFERRED = new Set(["parameter", "undefined", "cycle", "failure"]);
/** @param {Possibility} possibility */
export const deferred = possibility => possibility.kind === "unknown" && DEFERRED.has(possibility.reason);
/** @param {boolean | undefined} value @returns {Value} */
const truthOf = value => [value === undefined ? { kind: "truth" } : { kind: "truth", value }];

/**
 * Whether the keys that a bag does not list come from a value that the
 * loader cannot tell: an open bag that is no key set, or a key set made
 * from one. A key set keeps bare entries, but which keys it holds there
 * depends on that value, so a splat or a copy of such a key gives it an
 * unknown state, which takes no part in a check.
 * @param {StaticBag} bag
 * @returns {boolean}
 */
function untoldKeys(bag) {
  return bag.open && (!bag.bare || !!bag.untold);
}

/** @returns {StaticBag} */
export function emptyBag() {
  return { keys: new Map(), open: false, permission: NONE, bare: false, names: null };
}

/**
 * @param {Permission} [permission]
 * @param {boolean} [bare] whether the bag is a key set
 * @param {((name: string) => boolean) | null} [names] the name class of the keys that the bag does not list
 * @returns {StaticBag}
 */
export function openBag(permission = NONE, bare = false, names = null) {
  return { keys: new Map(), open: true, permission, bare, names };
}

/**
 * The name class of a key view: the keys that .flags and .classes keep.
 * Null for a view that keeps every name.
 * @param {string} name
 * @returns {((key: string) => boolean) | null}
 */
function viewNames(name) {
  if (name === "flags") return key => /^[A-Z_]/.test(key);
  if (name === "classes") return key => CLASS_KEY.test(key);
  return null;
}

/** The methods whose result is a key set. */
const KEY_SET_METHODS = new Set(["keys", "flags", "classes", "classify", "union"]);

/**
 * The kinds of the possibilities of a value, as the checks name them.
 * @param {Value} value
 * @returns {Set<string>}
 */
export function kinds(value) {
  return new Set(value.map(possibility => possibility.kind));
}

/** @param {Value[]} values @returns {Value} */
function merge(values) {
  /** @type {Value} */
  const out = [];
  for (const value of values) for (const possibility of value) {
    if (possibility.kind === "unknown" && out.some(other => other.kind === "unknown")) continue;
    out.push(possibility);
  }
  return out.length ? out : unknown("empty");
}

/**
 * The truth of a value as the runtime converts it (evaluate.js, toTruth):
 * true, false, or undefined where it cannot tell.
 * @param {Value} value
 * @returns {boolean | undefined}
 */
export function truthValue(value) {
  /** @type {Set<boolean | undefined>} */
  const answers = new Set();
  for (const possibility of value) {
    if (possibility.kind === "truth") answers.add(possibility.value);
    else if (possibility.kind === "node") answers.add(true);
    else if (possibility.kind === "list") answers.add(possibility.items ? (possibility.items.length > 0 ? true : false) : undefined);
    else if (possibility.kind === "bag") answers.add(bagTruth(possibility.bag));
    else answers.add(undefined);
  }
  if (answers.size !== 1) return undefined;
  return [...answers][0];
}

/** @param {StaticBag} bag @returns {boolean | undefined} */
function bagTruth(bag) {
  for (const known of bag.keys.values()) if (known.states.length && !known.absent) return true;
  const possible = [...bag.keys.values()].some(known => known.states.length > 0);
  if (!possible && !bag.open) return false;
  return undefined;
}

/**
 * The keys that a bag holds on every route, where the loader knows them
 * all: no open part and no key that a route can leave out. Null otherwise.
 * @param {StaticBag} bag
 * @returns {string[] | null}
 */
export function definiteKeys(bag) {
  if (bag.open) return null;
  /** @type {string[]} */
  const keys = [];
  for (const [key, known] of bag.keys) {
    if (!known.states.length) continue;
    if (known.absent) return null;
    keys.push(key);
  }
  return keys;
}

// The method kinds of the runtime evaluator, for a receiver that the
// loader does not know (docs/engine.md, "Method signatures").
export const SPAN_VALUED = new Set(["span", "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens"]);
export const TRUTH_METHODS = new Set(["has", "has-value", "present", "any", "all", "starts-input", "ends-input", "overlaps", "followed-by", "preceded-by"]);
export const BAG_METHODS = new Set(["keys", "flags", "classes", "select", "classify", "union"]);
export const STRING_METHODS = new Set(["join", "source-text", "decomposed-source-text", "verbatim-text"]);

/**
 * The value that a method gives by its signature alone.
 * @param {string} name
 * @returns {Value}
 */
function methodKind(name) {
  if (SPAN_VALUED.has(name)) return [{ kind: "span" }];
  // The children of a value are nodes, since the runtime reads them only
  // from a node.
  if (name === "children") return [{ kind: "list", items: null, element: [{ kind: "node", bag: () => openBag() }] }];
  // A split and the n-grams of a string are lists of strings.
  if (name === "split" || name === "ngrams") return [{ kind: "list", items: null, element: [{ kind: "string" }] }];
  if (name === "tokens") return [{ kind: "list", items: null, element: unknown("element") }];
  if (TRUTH_METHODS.has(name)) return truthOf(undefined);
  if (BAG_METHODS.has(name)) return [{ kind: "bag", bag: openBag(UNTOLD, KEY_SET_METHODS.has(name), viewNames(name)) }];
  if (STRING_METHODS.has(name)) return [{ kind: "string" }];
  if (name === "at-most") return [{ kind: "number" }];
  if (name === "parse" || name === "error-free") return [{ kind: "forest" }];
  return unknown(`method ${name}`);
}

/**
 * Whether an expression is a set of patterns (evaluate.js, isPatternSet),
 * repeated here so that this module needs nothing of the runtime.
 * @param {any} node
 * @returns {boolean}
 */
function patternSetForm(node, nested = false) {
  const operands = node?.union ?? node?.intersection ?? node?.difference;
  if (!operands) return false;
  const operand = (/** @type {any} */ item) => item.pattern !== undefined || item.emptySet || item.const !== undefined || patternSetForm(item, true);
  const written = (/** @type {any} */ item) => item.pattern !== undefined || patternSetForm(item);
  return operands.every(operand) && (nested || operands.some(written));
}

/**
 * The names that a definition refers to, in written order: constants,
 * pattern constants and calls of functions, in function bodies too.
 * @param {any} root
 * @param {(name: string, node: any) => void} visit
 */
function referencedNames(root, visit) {
  /** @type {any[]} */
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (let index = node.length - 1; index >= 0; index--) pending.push(node[index]);
      continue;
    }
    for (const field of ["const", "constant", "apply"]) if (typeof node[field] === "string") visit(node[field], node);
    const children = Object.entries(node).filter(([key, value]) => key !== "at" && value && typeof value === "object").map(([, value]) => value);
    for (let index = children.length - 1; index >= 0; index--) pending.push(children[index]);
  }
}

/**
 * The inclusive interval of a natural number (docs/notation.md, "Numbers").
 * @typedef {[number, number]} Range
 */

/**
 * The interval that a value gives a number: the least interval that holds
 * each of its numbers. A known number gives its own value, and a number
 * of no known interval gives all naturals. Null where the value holds no
 * number yet, as a payload before the fixed point of the rule bags
 * reaches it.
 * @param {Value} value
 * @returns {Range | null}
 */
export function rangeOf(value) {
  /** @type {Range | null} */
  let range = null;
  for (const possibility of value) {
    /** @type {Range | null} */
    const own = possibility.kind !== "number" ? (possibility.kind === "unknown" ? [0, Infinity] : null)
      : typeof possibility.value === "number" ? [possibility.value, possibility.value]
      : possibility.range === null ? null : possibility.range ?? [0, Infinity];
    if (own) range = range ? [Math.min(range[0], own[0]), Math.max(range[1], own[1])] : own;
  }
  return range;
}

/**
 * The bindings of a supplier query: the document, each parameter of a
 * function body with its actual, and the item.
 * @typedef {{document?: string, names: Map<string, {node: any, env: SupplyEnv}>, item?: {node: any, env: SupplyEnv}}} SupplyEnv
 */

/**
 * The signal that an exact evaluation reached a fact of the invocation: the
 * permission set $INPUTS or a feature gate of the stage. Such a value waits
 * for specialization (docs/engine.md, "Static evaluation").
 */
export class Staged {
  /** @param {string} reason */
  constructor(reason) {
    this.reason = reason;
  }
}

/** The features of a stage before its invocation: each gate waits. */
const STAGED_FEATURES = { has() { throw new Staged("gate"); } };

/**
 * The runtime evaluator over the stitched constants of a stage, before any
 * input (docs/engine.md, "Static evaluation"). It uses the concrete operators. A read of $INPUTS or of a gate
 * stops the evaluation as staged, and a version on a cycle stops it too.
 */
class ClosedEvaluator extends Evaluator {
  /**
   * @param {Map<string, {record: any, document: string}[]>} constants
   * @param {Set<string>} cyclic the versions that no evaluation follows
   * @param {{features?: Set<string>, inputs?: () => Bag}} [specialization]
   */
  constructor(constants, cyclic, specialization) {
    super({ tokens: [], sourceText: [], leaf: () => { throw new Staged("input"); }, features: specialization?.features ?? /** @type {any} */ (STAGED_FEATURES), constants });
    this.cyclic = cyclic;
    this.inputs = specialization?.inputs ?? (() => { throw new Staged("inputs"); });
  }

  /**
   * @override
   * @param {string} name
   * @param {number} index
   * @param {any} node
   * @param {any} scope
   */
  constant(name, index, node, scope) {
    const versions = this.stage.constants.get(name);
    if (versions && index >= 0 && this.cyclic.has(versionKey({ name, index: Math.min(index, versions.length - 1) }))) throw new Staged("cycle");
    return super.constant(name, index, node, scope);
  }

  /**
   * @override
   * @param {any} name
   * @param {any} node
   * @param {any} scope
   */
  constantReference(name, node, scope) {
    if (name === "INPUTS") return this.inputs();
    return super.constantReference(name, node, scope);
  }
}

/** The forms that only a node, a span, a pattern or a parse can give. */
const OCCURRENCE_METHODS = new Set(["span", "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens",
  "tokens", "children", "parse", "error-free", "followed-by", "preceded-by", "starts-input", "ends-input", "source-text", "decomposed-source-text",
  "verbatim-text", "present", "emitted", "without-elision", "without-elision-except"]);

/** @type {WeakMap<object, boolean>} whether a written expression is closed data */
const closedForms = new WeakMap();

/**
 * Whether an expression is closed data: it reads no capture, no item, no
 * parameter and no occurrence outside the functions that it holds, and it
 * is no pattern and no query. Its value then follows from the constants of
 * the stage alone, and the runtime operators give it.
 * @param {any} root
 * @returns {boolean}
 */
export function isClosedData(root) {
  if (!root || typeof root !== "object") return false;
  const known = closedForms.get(root);
  if (known !== undefined) return known;
  /** @param {any} node @param {Set<string>} bound @param {boolean} item @returns {boolean} */
  const closed = (node, bound, item) => {
    if (!node || typeof node !== "object") return true;
    if (Array.isArray(node)) return node.every(child => closed(child, bound, item));
    if (node.capture !== undefined) return node.capture !== "" && bound.has(node.capture);
    if (node.item) return item;
    if (node.param !== undefined || node.pattern !== undefined || node.emptySet || node.tag !== undefined) return false;
    if (node.op === "≅" || node.op === "≇") return false;
    if ((node.union || node.intersection || node.difference) && patternSetForm(node)) return false;
    if (node.method !== undefined && OCCURRENCE_METHODS.has(node.method)) return false;
    if ((node.property !== undefined || node.method !== undefined) && node.receiver === undefined && !item) return false;
    if (node.lambda !== undefined) return closed(node.body, new Set([...bound, node.lambda]), true);
    if (node.map !== undefined) return closed(node.map, bound, item) && closed(node.by, bound, true);
    for (const [key, value] of Object.entries(node)) {
      if (key === "at" || !value || typeof value !== "object") continue;
      // The predicate of .all and .any binds the item of each element.
      const inner = (node.method === "all" || node.method === "any") && key === "args";
      if (!closed(value, bound, item || inner)) return false;
    }
    return true;
  };
  const result = closed(root, new Set(), false);
  closedForms.set(root, result);
  return result;
}

// The most steps that the static evaluator of a stage takes, over all its
// checks. A pathological grammar can apply functions many times over. A
// step past the bound is a precise refusal that names the count and the
// limit (docs/engine.md, "Static evaluation").
const STEP_BOUND = 200000;

export class StaticEvaluator {
  /**
   * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant, in stage or document order
   */
  constructor(constants) {
    this.constants = constants;
    /** @type {(name: string) => boolean} whether a name can stand in the permission set $INPUTS of the stage, in some invocation */
    this.inputNames = name => name !== "value" && name !== "image";
    /** @type {{features: Set<string>, inputs: () => Bag, interface?: StaticBag | null} | undefined} the permissions, gates and input interface of one invocation, where the evaluator has them */
    this.specialization = undefined;
    /** @type {Map<string, Value>} the value of each version */
    this.values = new Map();
    /** @type {Set<string>} the versions whose value reads the invocation */
    this.stagedVersions = new Set();
    /** @type {Set<string>} the versions being evaluated */
    this.active = new Set();
    this.steps = 0;
    /** @type {ClosedEvaluator | null} the runtime operators over the stitched constants */
    this.closed = null;
    /** @type {any} the expression whose exact value waits, which the symbolic path evaluates */
    this.noExact = null;
    /** @type {{staged: boolean}[]} the evaluations under way, each with whether it reads the invocation */
    this.frames = [];
    /** @type {Obligation[] | null} the faults of the checks under way, in check mode */
    this.faults = null;
    /** @type {number} the enclosing gates and guards that depend on the invocation */
    this.stagedContext = 0;
    /** @type {WeakSet<Value>} the values that depend on the invocation, bound to a name or an item */
    this.stagedValues = new WeakSet();
    /** @type {WeakMap<Value, {node: any, env: Env}>} the written actual of each bound value */
    this.sources = new WeakMap();
    /** @type {Map<any, Map<string, {value?: Value, staged?: boolean}>>} the exact outcome of each closed form, in check mode */
    this.exactCache = new Map();
    /** @type {((receiver: any, value: Value, env: Env, node: any) => void) | null} the check of a classifier receiver, which the stage check gives */
    this.classifierCheck = null;
    const { cyclic, error } = this.cycles();
    /** @type {Set<string>} the versions on or before a cycle, which no evaluation follows */
    this.cyclic = cyclic;
    /** @type {GencmuError | null} the first cycle in written order */
    this.cycleError = error;
  }

  /**
   * The cycles of the versioned dependency graph (docs/notation.md,
   * "Constants"). Each version refers to the version that each of its uses
   * selects, function bodies included. A self-reference in the first
   * version has no version before it.
   * @returns {{cyclic: Set<string>, error: GencmuError | null}}
   */
  cycles() {
    /** @type {Map<string, string[]>} */
    const edges = new Map();
    /** @type {GencmuError | null} */
    let error = null;
    /** @type {Set<string>} */
    const cyclic = new Set();
    /** @param {string} message @param {any} version */
    const located = (message, version) => new GencmuError("grammar", message,
      { document: version.document, ...(version.record.at ? { line: version.record.at[0], column: version.record.at[1] } : {}) });
    for (const [name, versions] of this.constants) {
      versions.forEach((version, index) => {
        /** @type {string[]} */
        const targets = [];
        referencedNames(version.record.value, target => {
          if (target === name && index === 0) {
            error ??= located(`$${name} calls itself, a cycle of constants`, version);
            cyclic.add(versionKey({ name, index }));
            return;
          }
          const count = this.constants.get(target)?.length ?? 0;
          const at = versionIndex(target, { name, index }, count);
          if (at >= 0) targets.push(versionKey({ name: target, index: at }));
        });
        edges.set(versionKey({ name, index }), targets);
      });
    }
    /** @type {Map<string, "active" | "done">} */
    const state = new Map();
    /** @type {string[]} */
    const stack = [];
    /** @param {string} key */
    const visit = key => {
      if (state.get(key) === "done") return;
      if (state.get(key) === "active") {
        // Each version on the cycle is cyclic, and the error names the
        // version where the walk met it again.
        for (const member of stack.slice(stack.indexOf(key))) cyclic.add(member);
        const [name, index] = splitKey(key);
        error ??= located(`a cycle of constants reaches $${name}`, /** @type {any[]} */ (this.constants.get(name))[index]);
        return;
      }
      state.set(key, "active");
      stack.push(key);
      for (const target of edges.get(key) ?? []) visit(target);
      stack.pop();
      state.set(key, "done");
    };
    for (const key of edges.keys()) visit(key);
    // A version that reaches a cyclic one has no value either.
    for (let changed = true; changed;) {
      changed = false;
      for (const [key, targets] of edges) {
        if (!cyclic.has(key) && targets.some(target => cyclic.has(target))) {
          cyclic.add(key);
          changed = true;
        }
      }
    }
    return { cyclic, error };
  }

  /**
   * The version that a use of a name selects, with its value and its
   * document. Undefined where the name has no such version. The current
   * trace records the name.
   * @param {string} name
   * @param {VersionSite | null | undefined} self
   * @returns {{value: any, site: VersionSite, document: string, cyclic: boolean} | undefined}
   */
  follow(name, self) {
    const versions = this.constants.get(name);
    const index = versionIndex(name, self, versions?.length ?? 0);
    const version = versions?.[index];
    if (!version) return undefined;
    const site = { name, index };
    return { value: version.record.value, site, document: version.document, cyclic: this.cyclic.has(versionKey(site)) };
  }

  /**
   * The value of a version of a constant. A function constant gives its
   * function, closed over the version.
   * @param {VersionSite} site
   * @param {any} value the written value of the version
   * @param {string} document
   * @returns {Value}
   */
  versionValue(site, value, document) {
    const key = versionKey(site);
    const done = this.values.get(key);
    if (done) {
      if (this.stagedVersions.has(key)) this.noteStaged();
      return done;
    }
    if (this.cyclic.has(key) || this.active.has(key)) return unknown("cycle");
    this.active.add(key);
    // A version has the checks of its own definition, so the check of an
    // expression that reads it does not repeat them.
    const faults = this.faults;
    const context = this.stagedContext;
    this.faults = null;
    this.stagedContext = 0;
    try {
      const { value: result, staged } = this.tracked(() => this.evaluate(value, { self: site, document, names: new Map(), items: [] }));
      this.values.set(key, result);
      if (staged) this.stagedVersions.add(key);
      return result;
    } finally {
      this.active.delete(key);
      this.faults = faults;
      this.stagedContext = context;
    }
  }

  /**
   * The value of a use of a constant.
   * @param {string} name
   * @param {Env} env
   * @param {any} node the use, for the place of what it gives
   * @returns {Value}
   */
  constant(name, env, node) {
    if (name === "INPUTS") return this.inputs();
    const found = this.follow(name, env.self);
    if (!found) return unknown("undefined");
    if (found.cyclic) return unknown("cycle");
    const value = this.versionValue(found.site, found.value, found.document);
    // A bag of a constant keeps the use that leads to it, for the places of
    // its entries.
    const via = env.via ?? (node?.at ? { document: env.document, at: node.at } : undefined);
    return via ? value.map(possibility => possibility.kind === "bag" ? { kind: "bag", bag: withVia(possibility.bag, via) } : possibility) : value;
  }

  /**
   * Applies a function value to an argument, as the runtime does
   * (evaluate.js, applyFunction): the binder names the argument, and it is
   * the implicit item of the body.
   * @param {Value} fn
   * @param {Value} argument
   * @returns {Value}
   */
  applyFunction(fn, argument) {
    /** @type {Value[]} */
    const results = [];
    for (const possibility of fn) {
      if (possibility.kind !== "function") {
        results.push(unknown("not a function"));
        continue;
      }
      const names = new Map(possibility.env.names ?? []);
      if (possibility.param) names.set(possibility.param, argument);
      // The parameter reads the invocation where its actual does.
      const key = possibility.site ? versionKey(possibility.site) : null;
      if (key && this.active.has(`call ${key}`)) {
        results.push(unknown("cycle"));
        continue;
      }
      if (key) this.active.add(`call ${key}`);
      try {
        results.push(this.evaluate(possibility.body, { ...possibility.env, names, items: [...possibility.env.items ?? [], argument] }));
      } finally {
        if (key) this.active.delete(`call ${key}`);
      }
    }
    return merge(results);
  }

  /**
   * Counts one step of the static evaluation of the stage, which the
   * evaluation and the supplier query share. A proof past the limit is a
   * precise refusal that names the count and the limit (docs/engine.md,
   * "Static evaluation").
   * @param {any} node
   * @param {string | undefined} document
   */
  step(node, document) {
    const bound = hooks.limits50?.steps ?? STEP_BOUND;
    if (++this.steps > bound) {
      throw refusal(new GencmuError("grammar", `the format 50 loader stops the static evaluation of the stage at step ${this.steps}, past its limit of ${bound} steps`,
        { document, ...(node?.at ? { line: node.at[0], column: node.at[1] } : {}) }));
    }
  }

  /**
   * Evaluates an expression record in an environment.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  evaluate(node, env) {
    this.step(node, env.document);
    const frame = { staged: false };
    this.frames.push(frame);
    try {
      return this.dispatch(node, env);
    } finally {
      this.frames.pop();
      if (frame.staged) this.noteStaged();
    }
  }

  /**
   * The exact outcome of a closed form, kept by the version that holds it
   * in check mode, where each closed part of an expression asks for it.
   * @param {any} node
   * @param {Env} env
   * @returns {{value?: Value, staged?: boolean}}
   */
  cachedExact(node, env) {
    if (!this.faults) return this.exactOutcome(node, env);
    const key = `${env.self ? versionKey(env.self) : ""}|${env.document ?? ""}`;
    let byVersion = this.exactCache.get(node);
    if (!byVersion) this.exactCache.set(node, byVersion = new Map());
    let outcome = byVersion.get(key);
    if (!outcome) byVersion.set(key, outcome = this.exactOutcome(node, env));
    return outcome;
  }

  /**
   * Evaluates an expression record, in the frame of its evaluation.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  dispatch(node, env) {
    if (!node || typeof node !== "object") return unknown("form");
    if (node.string !== undefined) return [{ kind: "string", value: node.string }];
    // Closed data has one exact value, which the runtime operators give. A
    // read of the invocation stays symbolic until specialization. In check
    // mode the signatures of its operations get their checks too, each on
    // the exact values of its closed operands.
    if (node.integer === undefined && node !== this.noExact && isClosedData(node)) {
      const outcome = this.cachedExact(node, env);
      if (outcome.value) {
        if (this.faults) {
          const outer = this.noExact;
          this.noExact = node;
          try {
            this.dispatch(node, env);
          } finally {
            this.noExact = outer;
          }
        }
        return outcome.value;
      }
    }
    if (node.inputs) return this.inputs();
    if (node.integer !== undefined) return [{ kind: "number", value: Number(node.integer) }];
    if (node.capture !== undefined) return this.capture(node, env);
    if (node.const !== undefined) return this.constant(node.const, env, node);
    if (node.apply !== undefined) {
      const fn = this.constant(node.apply, env, node);
      return this.applyFunction(fn, this.bound(node.arg ?? node.args?.[0], env));
    }
    if (node.item) {
      const item = env.items?.at(-1);
      if (item && this.stagedValues.has(item)) this.noteStaged();
      return item ?? unknown("item");
    }
    if (node.lambda !== undefined) {
      // The closed parts of a function body get their checks at its
      // definition, and its other parts at each call, with the actual.
      if (this.faults) {
        const names = new Map(env.names ?? []);
        if (node.lambda) names.set(node.lambda, unknown("parameter"));
        this.evaluate(node.body, { ...env, names, items: [...env.items ?? [], unknown("parameter")] });
      }
      return [{ kind: "function", param: node.lambda, body: node.body, env, site: env.self }];
    }
    if (node.bag) return [{ kind: "bag", bag: this.bag(node.bag, env) }];
    if (node.list) return [this.list(node.list, env)];
    if (node.not !== undefined) {
      const value = this.evaluate(node.not, env);
      this.truthPosition(value, node.not, env);
      const inner = truthValue(value);
      return truthOf(inner === undefined ? undefined : !inner);
    }
    if (node.all || node.any) {
      // Each part of a conjunction holds where the parts before it hold.
      let scope = env;
      const answers = (node.all ?? node.any).map((/** @type {any} */ item) => {
        const value = this.evaluate(item, scope);
        this.truthPosition(value, item, scope);
        if (node.all) scope = refinedEnv(scope, testFacts(item, true));
        else scope = refinedEnv(scope, testFacts(item, false));
        return truthValue(value);
      });
      if (node.all) return truthOf(answers.includes(false) ? false : answers.every((/** @type {any} */ answer) => answer === true) ? true : undefined);
      return truthOf(answers.includes(true) ? true : answers.every((/** @type {any} */ answer) => answer === false) ? false : undefined);
    }
    if (node.if !== undefined) {
      const tested = this.evaluate(node.if, env);
      this.truthPosition(tested, node.if, env);
      const test = truthValue(tested);
      const thenEnv = refinedEnv(env, testFacts(node.if, true));
      if (node.else === undefined) {
        if (test === false && !this.faults) return truthOf(true);
        const consequent = this.evaluate(node.then, thenEnv);
        this.truthPosition(consequent, node.then, thenEnv);
        if (test === false) return truthOf(true);
        const then = truthValue(consequent);
        return truthOf(test === true ? then : then === true ? true : undefined);
      }
      const elseEnv = refinedEnv(env, testFacts(node.if, false));
      // A closed test selects the type of its branch. In check mode both
      // branches get their checks, and their types must be compatible.
      if (this.faults) {
        const then = this.evaluate(node.then, thenEnv);
        const other = this.evaluate(node.else, elseEnv);
        const branches = [then, other].map(value => [...kinds(value)].filter(kind => kind !== "unknown"));
        if (branches[0].some(x => branches[1].some(y => x !== y))) this.obligation("a conditional requires compatible branch types", node, env);
        return test === true ? then : test === false ? other : merge([then, other]);
      }
      if (test === true) return this.evaluate(node.then, thenEnv);
      if (test === false) return this.evaluate(node.else, elseEnv);
      return merge([this.evaluate(node.then, thenEnv), this.evaluate(node.else, elseEnv)]);
    }
    if (node.op !== undefined) return this.comparison(node, env);
    if (node.concat) {
      for (const part of node.concat) {
        const value = this.evaluate(part, env);
        const bad = [...kinds(value)].find(kind => kind !== "string" && kind !== "unknown");
        if (bad) this.obligation(`an operand of concatenation is ${bad === "number" ? "a number" : `of type ${bad}`}`, part.at ? part : node, env);
      }
      return [{ kind: "string" }];
    }
    if (node.pattern !== undefined || (node.union || node.intersection || node.difference) && patternSetForm(node)) {
      return [{ kind: "pattern", meaning: this.meaning(node, env) }];
    }
    if (node.emptySet) return [{ kind: "bag", bag: emptyBag() }, { kind: "pattern", meaning: node }];
    // A tag stands for the key set of its one key.
    if (typeof node.tag === "string") {
      const bag = emptyBag();
      bag.keys.set(node.tag, { states: [{ kind: "bare", document: env.document, at: node.at, ...(node.tag.startsWith("_") ? { unevidenced: true } : {}) }], absent: false });
      return [{ kind: "bag", bag }];
    }
    if (node.union || node.intersection) return this.keySetOperation(node.union ? "union" : "intersection", node.union ?? node.intersection, env, node);
    if (node.difference) return this.difference(node, env);
    if (node.property !== undefined) {
      const receiver = node.receiver ? this.evaluate(node.receiver, env) : this.dispatch({ item: true }, env);
      // A test in scope can prove the key of a capture present or valued.
      const capture = node.receiver?.capture;
      const fact = typeof capture === "string" && capture !== "" && !env.names?.has(capture) ? env.refined?.get(`${capture}|${node.property}`) : undefined;
      return this.property(receiver, node.property, fact, this.faults ? { node, env } : undefined);
    }
    if (node.method !== undefined) {
      const receiver = node.receiver ? this.evaluate(node.receiver, env) : this.dispatch({ item: true }, env);
      return this.method(receiver, node, env);
    }
    if (node.map !== undefined) {
      const { value: list, staged } = this.tracked(() => this.evaluate(node.map, env));
      if (staged) for (const possibility of list) if (possibility.kind === "list") {
        if (possibility.element) this.stagedValues.add(possibility.element);
        for (const item of possibility.items ?? []) this.stagedValues.add(item);
      }
      const items = list.length === 1 && list[0].kind === "list" ? list[0] : null;
      /** @param {Value} item @returns {Value} */
      const each = item => {
        const by = node.by;
        if (by.property !== undefined && by.receiver === undefined) return this.property(item, by.property);
        if (by.method !== undefined && by.receiver === undefined) return this.method(item, by, env);
        return this.applyFunction(this.evaluate(by, env), item);
      };
      if (items?.items) return [{ kind: "list", items: items.items.map(each), element: merge(items.items.map(each)) }];
      // A capture whose shape is not known holds nodes, so each element is
      // one of its nodes. A capture of one node is no list, and the runtime
      // map of it fails.
      const elements = list.map(possibility => each(possibility.kind === "list" ? possibility.element
        : possibility.kind === "node" || deferred(possibility) ? [possibility] : unknown("element")));
      return [{ kind: "list", items: null, element: merge(elements) }];
    }
    if (node.flatten !== undefined) {
      // The elements of a flattened list are the elements of its lists.
      /** @type {Value[]} */
      const elements = [];
      for (const possibility of this.evaluate(node.flatten, env)) {
        if (possibility.kind !== "list") continue;
        for (const inner of possibility.items ?? [possibility.element]) {
          for (const nested of inner) elements.push(nested.kind === "list" ? nested.element : unknown("element"));
        }
      }
      return [{ kind: "list", items: null, element: elements.length ? merge(elements) : unknown("element") }];
    }
    if (node.param !== undefined) return unknown("parameter");
    return unknown("form");
  }

  /**
   * The exact value of closed data, by the runtime operators. Null where
   * the value waits for the invocation, where its evaluation fails, and
   * where the runtime refuses the form. The symbolic path then gives its
   * types.
   * @param {any} node
   * @param {Env} env
   * @returns {Value | null}
   */
  exact(node, env) {
    return this.exactOutcome(node, env).value ?? null;
  }

  /**
   * The outcome of an exact evaluation of closed data: its value, or
   * whether it waits for the invocation, since it reads $INPUTS or a gate.
   * Neither holds where the evaluation fails or the runtime refuses the
   * form.
   * @param {any} node
   * @param {Env} env
   * @returns {{value?: Value, staged?: boolean}}
   */
  exactOutcome(node, env) {
    this.closed ??= new ClosedEvaluator(this.constants, this.cyclic, this.specialization);
    const scope = { constant: env.self ?? null, items: [], names: new Map(), document: env.document };
    const site = { document: env.document, at: node.at, via: env.via ?? (node.const !== undefined && node.at ? { document: env.document, at: node.at } : undefined) };
    try {
      return { value: this.fromRuntime(this.closed.evaluate(node, scope), site) };
    } catch (error) {
      if (error instanceof Staged && error.reason !== "cycle") return { staged: true };
      const value = this.caught(error);
      return value ? { value } : {};
    }
  }

  /**
   * The static evaluator of one invocation of the stage: the same stitched
   * constants, with the exact permissions and gates of the invocation, so
   * that no answer waits.
   * @param {{features: Set<string>, inputs: () => Bag, interface?: StaticBag | null}} specialization
   * @returns {StaticEvaluator}
   */
  specialized(specialization) {
    const out = new StaticEvaluator(this.constants);
    out.specialization = specialization;
    out.inputNames = this.inputNames;
    out.classifierCheck = this.classifierCheck;
    return out;
  }

  /**
   * The value of $INPUTS: the exact permission set of an invocation, or at
   * load the permission set of the stage, which reads the invocation.
   * @returns {Value}
   */
  inputs() {
    if (this.specialization) {
      // The permission set gives its engine names no evidence
      // (bagFromRuntime marks them so).
      const keys = this.bagFromRuntime(this.specialization.inputs(), { document: undefined, at: undefined });
      keys.permission = HELD;
      return [{ kind: "bag", bag: keys }];
    }
    this.noteStaged();
    const bag = openBag(HELD, true, permissionName);
    bag.stagedRemainder = true;
    return [{ kind: "bag", bag }];
  }

  /** Notes that the evaluation under way reads the invocation. */
  noteStaged() {
    const top = this.frames.at(-1);
    if (top) top.staged = true;
  }

  /**
   * Runs an evaluation in a frame of its own: its value, and whether it
   * read the invocation on its path, through the version that each use
   * selects, the field that it demands, the actual of each call and the
   * gates and guards around it. The enclosing evaluation reads what it
   * reads.
   * @template T
   * @param {() => T} run
   * @returns {{value: T, staged: boolean}}
   */
  tracked(run) {
    const frame = { staged: false };
    this.frames.push(frame);
    try {
      return { value: run(), staged: frame.staged };
    } finally {
      this.frames.pop();
      if (frame.staged) this.noteStaged();
    }
  }

  /**
   * Runs an evaluation in a frame of its own, as tracked does, but its
   * reads of the invocation stay with it: the caller marks what depends on
   * them, such as the states that an entry writes.
   * @template T
   * @param {() => T} run
   * @returns {{value: T, staged: boolean}}
   */
  isolated(run) {
    const frame = { staged: false };
    this.frames.push(frame);
    try {
      return { value: run(), staged: frame.staged };
    } finally {
      this.frames.pop();
    }
  }

  /**
   * Whether the gates of an entry hold: their exact answer in an
   * invocation, or WAITS at load.
   * @param {{feature: string, negated: boolean}[] | undefined} gates
   * @returns {boolean | typeof WAITS}
   */
  gatesHold(gates) {
    if (!gates?.length) return true;
    const features = this.specialization?.features;
    if (!features) return WAITS;
    return gates.every(gate => features.has(gate.feature) !== gate.negated);
  }

  /**
   * Runs an evaluation inside an entry whose gate or guard reads the
   * invocation, where it does.
   * @template T
   * @param {boolean} staged
   * @param {() => T} run
   * @returns {T}
   */
  inContext(staged, run) {
    if (staged) this.stagedContext++;
    try {
      return run();
    } finally {
      if (staged) this.stagedContext--;
    }
  }

  /**
   * Records the fault of a check of an operation, in check mode, with its
   * place and whether it depends on the invocation: the operands that the
   * check read so far, or a gate or guard around it.
   * @param {string} message
   * @param {any} node the operation, for its place
   * @param {Env} env
   * @param {boolean} [refused] whether the fault is a precise refusal
   */
  obligation(message, node, env, refused = false) {
    if (!this.faults) return;
    const waits = !!this.frames.at(-1)?.staged || this.stagedContext > 0;
    this.faults.push({ message, document: env.document, at: node?.at, waits, ...(refused ? { refusal: true } : {}) });
  }

  /**
   * Records a check that the load cannot decide, since it needs the exact
   * value of an operand that reads the invocation, in check mode. The
   * stage decides it before recognition. Its message is empty.
   * @param {any} node
   * @param {Env} env
   */
  pending(node, env) {
    if (!this.faults) return;
    this.faults.push({ message: "", document: env.document, at: node?.at, waits: true });
  }

  /**
   * The faults of the checks of every operation that an evaluation reaches
   * (docs/engine.md, "Static evaluation"). A call checks its body with its
   * actual, and a gated or guarded entry its value. A version that the
   * evaluation reads has the checks of its own definition.
   * @param {() => void} run
   * @returns {Obligation[]}
   */
  obligations(run) {
    const faults = this.faults;
    const context = this.stagedContext;
    this.faults = [];
    this.stagedContext = 0;
    try {
      this.tracked(run);
      return this.faults;
    } finally {
      this.faults = faults;
      this.stagedContext = context;
    }
  }

  /**
   * Checks a truth position: each possible kind of the operand must convert
   * to truth.
   * @param {Value} value
   * @param {any} node
   * @param {Env} env
   * @param {"truth" | "guard"} [what]
   */
  truthPosition(value, node, env, what = "truth") {
    if (!this.faults) return;
    const bad = [...kinds(value)].find(kind => NO_TRUTH.has(kind));
    if (!bad) return;
    const kind = /** @type {string} */ (NO_TRUTH.get(bad)).toLowerCase();
    this.obligation(what === "guard" ? `${kind} cannot serve as a guard` : `${kind} does not convert to truth`, node, env);
  }

  /**
   * Whether an expression can supply the key of a name: a possible supplier
   * of a classifier (docs/notation.md, "Classifiers"). The answer is an
   * upper bound before gates, guards, deletions and specialization, and the
   * least fixed point over constants, calls and payloads. A constant counts
   * each of its versions. A reference payload supplies no key of the bag
   * that holds it. The answer never gives a value.
   * @param {any} node
   * @param {SupplyEnv} env
   * @param {string} name
   * @param {Set<string>} [active] the queries under way, each an expression with its bindings, which a cycle reads as no supplier
   * @returns {boolean}
   */
  supplies(node, env, name, active = new Set()) {
    if (!node || typeof node !== "object") return false;
    const key = supplyKey(node, env);
    if (active.has(key)) return false;
    this.step(node, env.document);
    active.add(key);
    try {
      return this.suppliesForm(node, env, name, active);
    } finally {
      active.delete(key);
    }
  }

  /**
   * @param {any} node
   * @param {SupplyEnv} env
   * @param {string} name
   * @param {Set<any>} active
   * @returns {boolean}
   */
  suppliesForm(node, env, name, active) {
    /** @param {any} child @param {SupplyEnv} [at] */
    const again = (child, at = env) => this.supplies(child, at, name, active);
    if (Array.isArray(node.bag)) {
      // A write of a chain supplies each key of the chain, and a copy its
      // key where its source can supply it. A deletion supplies nothing.
      return node.bag.some((/** @type {any} */ entry) => entry.kind === "write" ? entry.keys.includes(name)
        : entry.kind === "bare" ? entry.key === name
        : entry.kind === "copy" ? entry.key === name && again(entry.source)
        : entry.kind === "splat" ? again(entry.value) : false);
    }
    if (node.const === "INPUTS" || node.inputs) return this.inputNames(name);
    if (node.const !== undefined) {
      return (this.constants.get(node.const) ?? []).some(version => again(version.record.value, { document: version.document, names: new Map() }));
    }
    if (node.capture !== undefined) {
      const bound = env.names.get(node.capture);
      return bound ? again(bound.node, bound.env) : false;
    }
    if (node.item) return env.item ? again(env.item.node, env.item.env) : false;
    if (node.apply !== undefined) return this.callBodies(node, env).some(body => again(body.node, body.env));
    if (node.if !== undefined && node.then !== undefined) return again(node.then) || again(node.else);
    if (node.property !== undefined) return this.payloadSources(node.receiver, node.property, env).some(source => again(source.node, source.env));
    if (node.union) return node.union.some((/** @type {any} */ part) => again(part));
    if (node.intersection) return node.intersection.every((/** @type {any} */ part) => again(part));
    if (node.difference) return again(node.difference[0]);
    if (node.method === "select") return again(node.receiver) && again(node.args[0]);
    if (node.method === "keys" || node.method === "classify") return again(node.receiver);
    if (node.method === "flags" || node.method === "classes") return /** @type {(key: string) => boolean} */ (viewNames(node.method))(name) && again(node.receiver);
    if (node.method === "union") return this.listElements(node.receiver, env).some(element => again(element.node, element.env));
    return false;
  }


  /**
   * The bodies of a call: the result body of each callable version of the
   * function, with the actual bound to the parameter and as the item. A
   * function alias follows the same rule.
   * @param {any} node
   * @param {SupplyEnv} env
   * @returns {{node: any, env: SupplyEnv}[]}
   */
  callBodies(node, env) {
    return this.functionBodies({ const: node.apply }, env, node.arg ? bindingOf(node.arg, env) : undefined);
  }

  /**
   * The bodies of a function expression for one actual: an inline function,
   * or each callable version of a function constant and of the aliases
   * that it follows. The actual is bound to the parameter and as the item.
   * @param {any} fn
   * @param {SupplyEnv} env
   * @param {{node: any, env: SupplyEnv} | undefined} actual
   * @returns {{node: any, env: SupplyEnv}[]}
   */
  functionBodies(fn, env, actual) {
    /** @type {{node: any, env: SupplyEnv}[]} */
    const bodies = [];
    /** @param {any} value @param {SupplyEnv} at */
    const body = (value, at) => {
      const names = new Map(at.names);
      if (actual) names.set(value.lambda, actual);
      bodies.push({ node: value.body, env: { document: at.document, names, item: actual } });
    };
    if (fn?.lambda !== undefined) {
      body(fn, env);
      return bodies;
    }
    const seen = new Set();
    /** @param {string} name */
    const visit = name => {
      if (seen.has(name)) return;
      seen.add(name);
      for (const version of this.constants.get(name) ?? []) {
        const value = version.record.value;
        if (value.lambda !== undefined) body(value, { document: version.document, names: new Map() });
        else if (value.const !== undefined) visit(value.const);
      }
    };
    if (typeof fn?.const === "string") visit(fn.const);
    return bodies;
  }

  /**
   * The payload expressions that a property of an expression can read: each
   * possible valued writer of the key, through constants, calls, copies,
   * splats and conditionals.
   * @param {any} node
   * @param {string} key
   * @param {SupplyEnv} env
   * @param {Set<any>} [seen]
   * @returns {{node: any, env: SupplyEnv}[]}
   */
  payloadSources(node, key, env, seen = new Set()) {
    if (!node || typeof node !== "object") return [];
    const visit = supplyKey(node, env);
    if (seen.has(visit)) return [];
    this.step(node, env.document);
    seen.add(visit);
    /** @param {any} child @param {SupplyEnv} [at] */
    const again = (child, at = env) => this.payloadSources(child, key, at, seen);
    if (Array.isArray(node.bag)) {
      return node.bag.flatMap((/** @type {any} */ entry) => entry.kind === "write" && entry.keys.includes(key) ? [bindingOf(entry.value, env)]
        : entry.kind === "splat" ? again(entry.value)
        : entry.kind === "copy" && entry.key === key ? again(entry.source) : []);
    }
    if (node.const !== undefined) {
      return (this.constants.get(node.const) ?? []).flatMap(version => again(version.record.value, { document: version.document, names: new Map() }));
    }
    if (node.capture !== undefined) {
      const bound = env.names.get(node.capture);
      return bound ? again(bound.node, bound.env) : [];
    }
    if (node.item) return env.item ? again(env.item.node, env.item.env) : [];
    if (node.apply !== undefined) return this.callBodies(node, env).flatMap(body => again(body.node, body.env));
    if (node.if !== undefined && node.then !== undefined) return [...again(node.then), ...again(node.else)];
    if (node.property !== undefined) {
      return this.payloadSources(node.receiver, node.property, env, seen).flatMap(source => this.payloadSources(source.node, key, source.env, seen));
    }
    if (node.method === "select") return again(node.receiver);
    if (node.union || node.intersection) return (node.union ?? node.intersection).flatMap((/** @type {any} */ part) => again(part));
    if (node.difference) return again(node.difference[0]);
    return [];
  }

  /**
   * The element expressions of a list: its items and the elements of its
   * splats, through constants, calls, conditionals and the left side of a
   * list difference.
   * @param {any} node
   * @param {SupplyEnv} env
   * @param {Set<any>} [seen]
   * @returns {{node: any, env: SupplyEnv}[]}
   */
  listElements(node, env, seen = new Set()) {
    if (!node || typeof node !== "object") return [];
    const visit = supplyKey(node, env);
    if (seen.has(visit)) return [];
    this.step(node, env.document);
    seen.add(visit);
    /** @param {any} child @param {SupplyEnv} [at] */
    const again = (child, at = env) => this.listElements(child, at, seen);
    if (Array.isArray(node.list)) {
      return node.list.flatMap((/** @type {any} */ item) => item.kind === "splat" ? again(item.value) : [bindingOf(item.value, env)]);
    }
    if (node.const !== undefined) {
      return (this.constants.get(node.const) ?? []).flatMap(version => again(version.record.value, { document: version.document, names: new Map() }));
    }
    if (node.capture !== undefined) {
      const bound = env.names.get(node.capture);
      return bound ? again(bound.node, bound.env) : [];
    }
    if (node.item) return env.item ? again(env.item.node, env.item.env) : [];
    if (node.apply !== undefined) return this.callBodies(node, env).flatMap(body => again(body.node, body.env));
    if (node.if !== undefined && node.then !== undefined) return [...again(node.then), ...again(node.else)];
    if (node.property !== undefined) return this.payloadSources(node.receiver, node.property, env).flatMap(source => again(source.node, source.env));
    // A map gives, for each element of its list, the payload that its
    // property reads, its method on the element, or the body of its
    // function with the element bound (docs/notation.md, "Expressions").
    if (node.map !== undefined) {
      const by = node.by;
      return this.listElements(node.map, env, seen).flatMap(element => {
        if (by.property !== undefined && by.receiver === undefined) return this.payloadSources(element.node, by.property, element.env);
        if (by.method !== undefined && by.receiver === undefined) return [bindingOf(onItem(by), { ...env, item: element })];
        return this.functionBodies(by, env, element);
      });
    }
    // A flattened list gives the elements of each of its lists.
    if (node.flatten !== undefined) return again(node.flatten).flatMap(inner => this.listElements(inner.node, inner.env, seen));
    if (node.difference) return again(node.difference[0]);
    return [];
  }

  /**
   * The writer that wins a key of closed data that is a bag, by the runtime
   * operators: its entry and place, or null where the key is absent. WAITS
   * where that writer reads $INPUTS or a gate. Undefined where the
   * evaluation fails or the value is no bag.
   * @param {any} node
   * @param {Env} env
   * @param {string} key
   * @returns {{entry: any, site: any} | null | typeof WAITS | undefined}
   */
  exactWinner(node, env, key) {
    const outcome = this.lazyValue(node, env);
    if (!outcome) return undefined;
    if ("staged" in outcome) return WAITS;
    if (!(outcome.value instanceof Bag)) return undefined;
    try {
      return outcome.value.winner(key);
    } catch (error) {
      if (error instanceof Staged && error.reason !== "cycle") return WAITS;
      if (error instanceof Staged || error instanceof GencmuError) return undefined;
      throw error;
    }
  }

  /**
   * The outcome of a query of a lazy runtime value: true where it ends,
   * WAITS where it reads $INPUTS or a gate, and null where it fails.
   * @param {() => void} query
   * @returns {true | typeof WAITS | null}
   */
  settled(query) {
    try {
      query();
      return true;
    } catch (error) {
      if (error instanceof Staged && error.reason !== "cycle") return WAITS;
      if (error instanceof Staged || error instanceof GencmuError) return null;
      throw error;
    }
  }

  /**
   * The runtime value of closed data, with its parts still lazy: the
   * entries of a bag and the payloads of its keys. Null where the
   * evaluation fails, and `staged` where the whole reads $INPUTS or a gate.
   * @param {any} node
   * @param {Env} env
   * @returns {{value: any} | {staged: true} | null}
   */
  lazyValue(node, env) {
    this.closed ??= new ClosedEvaluator(this.constants, this.cyclic, this.specialization);
    try {
      return { value: this.closed.evaluate(node, { constant: env.self ?? null, items: [], names: new Map(), document: env.document }) };
    } catch (error) {
      if (error instanceof Staged && error.reason !== "cycle") return { staged: true };
      if (error instanceof Staged || error instanceof GencmuError) return null;
      throw error;
    }
  }

  /**
   * The kind of closed data by the runtime operators, which the parts of a
   * bag do not change: "function", "bag", "list", "string", "number" or
   * "truth". Null where the evaluation fails, and `staged` where the kind
   * reads $INPUTS or a gate.
   * @param {any} node
   * @param {Env} env
   * @returns {string | {staged: true} | null}
   */
  exactKind(node, env) {
    const outcome = this.lazyValue(node, env);
    if (!outcome || "staged" in outcome) return outcome;
    const value = outcome.value;
    return value instanceof Fn ? "function" : value instanceof Bag ? "bag" : Array.isArray(value) ? "list"
      : typeof value === "string" ? "string" : typeof value === "number" ? "number" : typeof value === "boolean" ? "truth" : null;
  }

  /**
   * The members of closed data that is a bag, by the runtime operators.
   * Each member that it gives has the state of the writer that wins, where
   * the written entries fix that writer whatever the invocation. The
   * runtime bag is lazy, so a query of one member reads $INPUTS or a gate
   * only where that member depends on it. Such a member stays out, as does
   * a member whose evaluation fails, and the list is not complete then.
   * Null where the evaluation of the whole fails, and `staged` where the
   * whole reads $INPUTS or a gate.
   * @param {any} node
   * @param {Env} env
   * @param {Iterable<string>} candidates the members to ask first, in their order
   * @returns {{staged: true} | {other: true} | {members: {key: string, valued: boolean, site: any}[], complete: boolean} | null}
   */
  exactMembers(node, env, candidates) {
    const outcome = this.lazyValue(node, env);
    if (!outcome || "staged" in outcome) return outcome;
    if (!(outcome.value instanceof Bag)) return { other: true };
    const bag = outcome.value;
    /** @type {{key: string, valued: boolean, site: any}[]} */
    const members = [];
    const seen = new Set();
    let complete = true;
    /** @template T @param {() => T} query @returns {T | undefined} */
    const settled = query => {
      try {
        return query();
      } catch (error) {
        if (!(error instanceof Staged || error instanceof GencmuError)) throw error;
        complete = false;
        return undefined;
      }
    };
    /** @param {string} key */
    const ask = key => {
      if (seen.has(key)) return;
      seen.add(key);
      const won = settled(() => bag.winner(key));
      if (won) members.push({ key, valued: won.entry !== BARE, site: won.site });
    };
    for (const key of candidates) ask(key);
    for (const key of settled(() => bag.keys()) ?? []) ask(key);
    return { members, complete };
  }

  /**
   * The symbolic value of closed data that waits for the invocation.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  symbolic(node, env) {
    const outer = this.noExact;
    this.noExact = node;
    try {
      return this.evaluate(node, env);
    } finally {
      this.noExact = outer;
    }
  }

  /**
   * The value that an exception of an exact evaluation gives: null for a
   * staged read, a refused form or an error of the grammar. The symbolic
   * path then gives the types: a closed conditional whose test fails joins
   * its branches, and the failure stays for the demand that reaches it at
   * run time.
   * @param {unknown} error
   * @returns {Value | null}
   */
  caught(error) {
    if (error instanceof Staged) return error.reason === "cycle" ? unknown("cycle") : null;
    if (error instanceof GencmuError) return null;
    throw error;
  }

  /**
   * The static value of a runtime value. A bag keeps the written place of
   * each winning entry, and its payloads stay lazy.
   * @param {any} value
   * @param {{document?: string, at?: any, via?: Place}} site the place of the expression
   * @returns {Value}
   */
  fromRuntime(value, site) {
    if (typeof value === "string") return [{ kind: "string", value }];
    if (typeof value === "number") return [{ kind: "number", value }];
    if (typeof value === "boolean") return truthOf(value);
    if (Array.isArray(value)) {
      const items = value.map(item => this.fromRuntime(item, site));
      return [{ kind: "list", items, element: items.length ? merge(items) : unknown("element") }];
    }
    if (value instanceof Bag) return [{ kind: "bag", bag: this.bagFromRuntime(value, site) }];
    if (value instanceof Fn) {
      /** @type {Map<string, Value>} */
      const names = new Map();
      for (const [name, bound] of value.scope.names ?? []) names.set(name, this.fromRuntime(bound, site));
      const self = value.scope.constant ?? null;
      return [{ kind: "function", param: value.param, body: value.body, env: { self, document: value.scope.document, names,
        items: (value.scope.items ?? []).map((/** @type {any} */ item) => this.fromRuntime(item, site)) }, site: self }];
    }
    return unknown("form");
  }

  /**
   * The static bag of a runtime bag: each present key with its one state.
   * @param {Bag} bag
   * @param {{document?: string, at?: any, via?: Place}} site
   * @returns {StaticBag}
   */
  bagFromRuntime(bag, site) {
    const out = emptyBag();
    for (const key of bag.keys()) {
      const won = /** @type {{entry: any, site: any}} */ (bag.winner(key));
      const where = { document: won.site?.document ?? site.document, at: won.site?.at ?? site.at, via: site.via };
      /** @type {KeyState} */
      let state;
      if (won.entry === BARE) state = { kind: "bare", ...where, ...(key.startsWith("_") ? { unevidenced: true } : {}) };
      else {
        /** @type {Value | null} */
        let payload = null;
        // A payload that waits for the invocation has the symbolic value of
        // its written expression.
        const written = won.site?.value;
        let payloadStaged = false;
        const read = () => {
          if (payload) {
            if (payloadStaged) this.noteStaged();
            return payload;
          }
          const faults = this.faults;
          this.faults = null;
          try {
            payload = this.fromRuntime(won.entry.deferred.force(), where);
          } catch (error) {
            // A payload that reads the invocation has the types of its
            // written expression, and its read reads the invocation.
            if (error instanceof Staged && error.reason !== "cycle") {
              payloadStaged = true;
              this.noteStaged();
            }
            payload = this.caught(error) ?? (written ? this.symbolic(written, { self: won.site?.constant ?? null, document: where.document }) : unknown("staged"));
          } finally {
            this.faults = faults;
          }
          return payload;
        };
        state = { kind: "valued", payload: read, ...where };
      }
      out.keys.set(key, { states: [state], absent: false });
    }
    return out;
  }

  /**
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  /**
   * The value of an actual or an item: an evaluation that keeps, in the
   * value, whether it read the invocation, so that a read of its name in a
   * function body reads the invocation too.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  bound(node, env) {
    const { value, staged } = this.tracked(() => this.evaluate(node, env));
    // Each binding has a value of its own, which keeps its written actual.
    const marked = [...value];
    if (staged) this.stagedValues.add(marked);
    if (node) this.sources.set(marked, { node, env });
    return marked;
  }

  /**
   * The written expression that a receiver stands for, with the
   * environment that holds it: the receiver itself, or for a name that a
   * call binds, the actual of that call, through each call around it. Null
   * for a parameter with no actual, whose checks run at each call.
   * @param {any} node
   * @param {Env} env
   * @returns {{node: any, env: Env} | null}
   */
  resolveActual(node, env) {
    let current = { node, env };
    for (let depth = 0; depth < 256; depth++) {
      const name = current.node?.capture;
      const bound = typeof name === "string" && name !== "" ? current.env.names?.get(name) : current.node?.item ? current.env.items?.at(-1) : undefined;
      if (!bound) return current;
      const source = this.sources.get(bound);
      if (!source) return null;
      current = source;
    }
    return null;
  }

  /**
   * Records an error that a check of an operation finds, in check mode,
   * with whether it depends on the invocation.
   * @param {GencmuError} error
   * @param {Env} env
   * @param {boolean} [staged] whether its operand reads the invocation
   * @param {boolean} [framed] whether the reads of the evaluation under way count, or only the given ones and the gates and guards around
   */
  failure(error, env, staged = false, framed = true) {
    if (!this.faults) throw error;
    const waits = staged || framed && !!this.frames.at(-1)?.staged || this.stagedContext > 0;
    this.faults.push({ message: error.message, document: env.document, at: undefined, waits, error });
  }

  /**
   * The value of a capture: a bound name, a capture of the rule, or the
   * node of the rule for `$`.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  capture(node, env) {
    const name = node.capture;
    if (name === "") return env.node ?? [{ kind: "node", bag: () => openBag() }];
    if (env.names?.has(name)) {
      const value = /** @type {Value} */ (env.names.get(name));
      if (this.stagedValues.has(value)) this.noteStaged();
      return value;
    }
    const captured = env.captures?.(name);
    if (captured) return captured;
    return [{ kind: "node", bag: () => openBag() }];
  }

  /**
   * A list, with its gates and guards: a list whose length a gate or a
   * guard decides has no known items.
   * @param {any[]} items
   * @param {Env} env
   * @returns {Possibility}
   */
  list(items, env) {
    /** @type {Value[] | null} */
    let out = [];
    /** @type {Value[]} */
    const elements = [];
    for (const item of items) {
      const gates = this.gatesHold(item.gates);
      if (gates === false) continue;
      const guarded = item.guard ? this.tracked(() => {
        const value = this.evaluate(item.guard, env);
        this.truthPosition(value, item.guard, env, "guard");
        return truthValue(value);
      }) : { value: true, staged: false };
      const guard = guarded.value;
      if (guard === false) continue;
      const conditional = guard === undefined || gates === WAITS;
      const scope = item.guard ? refinedEnv(env, testFacts(item.guard, true)) : env;
      const value = this.inContext(gates === WAITS || guarded.staged, () => this.evaluate(item.value, scope));
      if (item.kind === "splat") {
        const inner = value.length === 1 && value[0].kind === "list" ? value[0] : null;
        if (inner?.items && !conditional && out) for (const each of inner.items) out.push(each);
        else out = null;
        if (!inner) elements.push(unknown("element"));
        else if (!inner.items) elements.push(inner.element);
        else if (inner.items.length) elements.push(merge(inner.items));
        continue;
      }
      if (conditional) out = null;
      else out?.push(value);
      elements.push(value);
    }
    return { kind: "list", items: out, element: elements.length ? merge(elements) : unknown("element") };
  }

  /**
   * The type of a comparison or a sum. Closed operands take the runtime
   * operators (exact), so this path gives the type alone.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  comparison(node, env) {
    if (node.op === "≅" || node.op === "≇") return truthOf(undefined);
    const left = this.evaluate(node.left, env);
    const right = this.evaluate(node.right, env);
    if (COMPARED.has(node.op) || ["<", "≤", ">", "≥", "+"].includes(node.op)) {
      const fault = comparisonFault(node.op, kinds(left), kinds(right));
      if (fault) this.obligation(fault, node, env);
    }
    if (node.op !== "+") return truthOf(undefined);
    // A sum adds the endpoints of the intervals of its operands
    // (docs/notation.md, "Numbers").
    const a = rangeOf(left), b = rangeOf(right);
    return [{ kind: "number", range: a && b ? [a[0] + b[0], a[1] + b[1]] : null }];
  }

  /**
   * A union or an intersection of key sets (evaluate.js, setOperation).
   * The result holds bare keys. A key stands in an intersection only where
   * it can stand in every operand.
   * @param {"union" | "intersection"} operation
   * @param {any[]} operands
   * @param {Env} env
   * @returns {Value}
   */
  keySetOperation(operation, operands, env, site = null) {
    const values = operands.map(operand => this.evaluate(operand, env));
    this.setOperationFault(operation, values, env, site);
    const parts = values.map(value => this.bagOfValue(value));
    const bag = emptyBag();
    /** @type {Permission} */
    let level = operation === "union" ? NONE : HELD;
    for (const part of parts) level = operation === "union" ? higher(level, part.permission) : level < part.permission ? level : part.permission;
    bag.permission = level;
    bag.open = operation === "union" ? parts.some(part => part.open) : parts.every(part => part.open);
    // A set operation gives a key set. Its unlisted keys come from the
    // open operands, so the loader cannot tell them where it cannot tell
    // those of an open operand.
    bag.bare = true;
    bag.untold = parts.some(untoldKeys);
    bag.stagedRemainder = parts.some(part => part.open && !!part.stagedRemainder);
    // An unlisted key of a union stands in the class of some open operand,
    // and of an intersection in the class of every operand.
    const classes = parts.filter(part => part.open).map(part => part.names);
    bag.names = operation === "union" ? (classes.some(names => !names) ? null : (/** @type {string} */ key) => classes.some(names => /** @type {any} */ (names)(key)))
      : (/** @type {string} */ key) => parts.every(part => !part.names || part.names(key));
    if (operation === "union") {
      /** @type {Set<string>} */
      const names = new Set(parts.flatMap(part => [...part.keys.keys()]));
      for (const key of names) {
        const present = parts.filter(part => (part.keys.get(key)?.states.length ?? 0) > 0);
        if (!present.length) continue;
        const certain = parts.some(part => {
          const known = part.keys.get(key);
          return !!known && known.states.length > 0 && !known.absent;
        });
        const written = present.flatMap(part => /** @type {StaticKey} */ (part.keys.get(key)).states);
        bag.keys.set(key, { states: combinedEvidence(parts, key, "union", written), absent: !certain });
      }
      return [{ kind: "bag", bag }];
    }
    // A key that one operand lists stands in an intersection where every
    // other operand lists it or can hold it in its remainder, whichever
    // operand comes first.
    for (const key of new Set(parts.flatMap(part => [...part.keys.keys()]))) {
      const each = parts.map(part => part.keys.get(key));
      const possible = each.every((known, index) => known ? known.states.length > 0 : parts[index].open && (!parts[index].names || /** @type {any} */ (parts[index].names)(key)));
      if (!possible) continue;
      const certain = each.every(known => !!known && known.states.length > 0 && !known.absent);
      const written = each.flatMap(known => known?.states ?? []);
      bag.keys.set(key, { states: combinedEvidence(parts, key, "intersection", written), absent: !certain });
    }
    return [{ kind: "bag", bag }];
  }

  /**
   * A difference: of lists where the left operand is a list, else of key
   * sets (evaluate.js, difference). The right operand removes keys and
   * supplies none.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  /**
   * Checks the kinds of the operands of a set operation: key sets and
   * lists do not unite, and no scalar is an operand, but a list difference
   * removes items.
   * @param {"union" | "intersection" | "difference"} operation
   * @param {Value[]} values
   * @param {Env} env
   * @param {any} node the operation, for the place
   */
  setOperationFault(operation, values, env, node) {
    if (!this.faults) return;
    const all = values.flatMap(value => [...kinds(value)]).filter(kind => kind !== "unknown" && kind !== "pattern");
    const symbol = operation === "union" ? "∪" : operation === "intersection" ? "∩" : "∖";
    const listDifference = operation === "difference" && [...kinds(values[0])].every(kind => kind === "list");
    if (operation !== "difference" && all.includes("list") && all.some(kind => kind === "bag" || kind === "node") ||
        !listDifference && all.some(kind => SCALAR_KINDS.has(kind))) {
      this.obligation(`${symbol} requires compatible operands`, node, env);
    }
  }

  /**
   * A difference: of lists where the left operand is a list, else of key
   * sets. The right operand removes keys and supplies none.
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  difference(node, env) {
    const [leftNode, rightNode] = node.difference;
    const left = this.evaluate(leftNode, env);
    const right = this.evaluate(rightNode, env);
    this.setOperationFault("difference", [left, right], env, node);
    if (left.length === 1 && left[0].kind === "list") return [{ kind: "list", items: null, element: left[0].element }];
    const a = this.bagOfValue(left), b = this.bagOfValue(right);
    const bag = emptyBag();
    bag.permission = a.permission;
    bag.open = a.open;
    // The unlisted keys come from the left operand alone.
    bag.bare = true;
    bag.untold = untoldKeys(a);
    bag.stagedRemainder = a.open && !!a.stagedRemainder;
    // A key that the right operand surely holds is never in the remainder,
    // however open the left operand is.
    const excluded = (/** @type {string} */ key) => {
      const removal = b.keys.get(key);
      return !!removal && removal.states.length > 0 && !removal.absent;
    };
    bag.names = a.open ? (/** @type {string} */ key) => (!a.names || a.names(key)) && !excluded(key) : a.names;
    for (const [key, known] of a.keys) {
      if (!known.states.length) continue;
      const removal = b.keys.get(key);
      const removed = !!removal && removal.states.length > 0 && !removal.absent;
      if (removed) continue;
      const maybe = (!!removal && removal.states.length > 0) || b.open;
      bag.keys.set(key, { states: bareStates(known), absent: known.absent || maybe });
    }
    return [{ kind: "bag", bag }];
  }

  /**
   * The bag that a value gives a splat, a copy or a set operation: a bag, or
   * the bag of a node. Several possibilities give their union, and any other
   * value gives an open bag.
   * @param {Value} value
   * @returns {StaticBag}
   */
  bagOfValue(value) {
    /** @type {StaticBag[]} */
    const bags = [];
    for (const possibility of value) {
      if (possibility.kind === "bag") bags.push(possibility.bag);
      else if (possibility.kind === "node") bags.push(possibility.bag());
      // A value that the loader cannot tell can hold any engine key, except
      // a parameter, an undefined name or a cycle, which fail elsewhere.
      else bags.push(openBag(untold(possibility)));
    }
    if (bags.length === 1) return bags[0];
    const out = emptyBag();
    for (const bag of bags) overlay(out, bag, true);
    return out;
  }

  /**
   * A property of a value (evaluate.js, property): false for an absent key,
   * true for a bare one, else its payload.
   * @param {Value} receiver
   * @param {string} key
   * @param {"present" | "valued"} [fact] what a test in scope proves about the key
   * @param {{node: any, env: Env}} [site] the read in check mode, whose presence check runs here
   * @returns {Value}
   */
  property(receiver, key, fact, site) {
    /** @type {Value[]} */
    const results = [];
    for (const possibility of receiver) {
      // The value and the image of a node are strings: the string
      // requirement of each node holds them (docs/notation.md, "Emission").
      if (possibility.kind === "node" && (key === "value" || key === "image")) {
        results.push([{ kind: "string" }]);
        continue;
      }
      const bag = possibility.kind === "bag" ? possibility.bag : possibility.kind === "node" ? possibility.bag() : null;
      if (!bag) {
        results.push(deferred(possibility) ? [possibility] : unknown("no bag"));
        continue;
      }
      // A state that depends on the invocation reads the invocation, and so
      // does a remainder that depends on it.
      const known = bag.keys.get(key);
      if (known ? known.states.some(state => state.staged) : bag.open && bag.stagedRemainder) this.noteStaged();
      const refined = refinedKey(bag, key, fact);
      if (site && possibility.kind === "node") this.presence(refined, key, fact, site.node, site.env);
      results.push(readKey(refined, key));
    }
    return merge(results);
  }

  /**
   * The presence check of a read of a node's key (docs/engine.md, §10): a
   * read that needs a payload excludes absence and bare presence. A key
   * that some route gives a payload fails at the read that a test in scope
   * leaves with a route where it is absent or bare. A key with no valued
   * route is a flag, whose read is a truth. A state that the loader cannot
   * tell takes no part.
   * @param {StaticBag} bag the bag after the facts of the tests in scope
   * @param {string} key
   * @param {"present" | "valued" | undefined} fact
   * @param {any} node the property read
   * @param {Env} env
   */
  presence(bag, key, fact, node, env) {
    const known = bag.keys.get(key);
    if (!known || !known.states.some(state => state.kind === "valued") || known.states.some(state => state.kind === "unknown")) return;
    const bare = known.states.some(state => state.kind === "bare");
    if (!bare && !known.absent) return;
    const read = `'${key} on ${receiverName(node.receiver)}`;
    this.obligation(fact === "present" && bare ? `the presence test leaves a bare route to the read of ${read}`
      : known.absent ? `the read of ${read} can reach an absent payload` : `the read of ${read} can reach a bare key`, node, env);
  }

  /**
   * A method on a value, as the runtime runs it where the loader knows the
   * receiver, and by its signature elsewhere.
   * @param {Value} receiver
   * @param {any} node
   * @param {Env} env
   * @returns {Value}
   */
  method(receiver, node, env) {
    const name = node.method;
    if (this.faults) this.methodChecks(receiver, node, env);
    /** @type {Value[]} */
    const results = [];
    for (const possibility of receiver) {
      if (deferred(possibility)) {
        results.push([possibility]);
        continue;
      }
      if (possibility.kind === "bag" || possibility.kind === "node" && ["keys", "flags", "classes", "select", "has", "has-value", "classify"].includes(name)) {
        const bag = possibility.kind === "bag" ? possibility.bag : possibility.bag();
        results.push(this.bagMethod(bag, node, env, possibility.kind === "node"));
        continue;
      }
      if (possibility.kind === "node") {
        if (name === "present") results.push(truthOf(true));
        else if (name === "children") results.push([{ kind: "list", items: null, element: [{ kind: "node", bag: () => openBag() }] }]);
        else if (SPAN_VALUED.has(name)) results.push([{ kind: "span" }]);
        else if (name === "tokens") results.push([{ kind: "list", items: null, element: [{ kind: "node", bag: () => openBag() }] }]);
        else results.push(methodKind(name));
        continue;
      }
      if (possibility.kind === "list") {
        if (name === "present") results.push(truthOf(possibility.items ? possibility.items.length > 0 : undefined));
        else if (name === "join") results.push([{ kind: "string" }]);
        else if (name === "union") {
          const parts = possibility.items ?? [possibility.element];
          const bags = parts.map(part => this.bagOfValue(part));
          const bag = emptyBag();
          bag.open = !possibility.items || bags.some(part => part.open);
          bag.bare = true;
          bag.untold = bags.some(untoldKeys);
          bag.stagedRemainder = bags.some(part => part.open && !!part.stagedRemainder);
          const classes = bags.filter(part => part.open).map(part => part.names);
          // Each element of the list has the element type, so the union
          // keeps the name class of its open elements.
          bag.names = classes.some(names => !names) ? null : (/** @type {string} */ key) => classes.some(names => /** @type {any} */ (names)(key));
          for (const part of bags) bag.permission = higher(bag.permission, part.permission);
          for (const key of new Set(bags.flatMap(part => [...part.keys.keys()]))) {
            const written = bags.flatMap(part => part.keys.get(key)?.states ?? []);
            if (written.length) bag.keys.set(key, { states: combinedEvidence(bags, key, "union", written), absent: true });
          }
          results.push([{ kind: "bag", bag }]);
        } else results.push(methodKind(name));
        continue;
      }
      if (possibility.kind === "string" && name === "split") {
        results.push([{ kind: "list", items: null, element: [{ kind: "string" }] }]);
        continue;
      }
      // A span and a forest come from nodes and the input, so their keys are
      // those that nodes give.
      if ((possibility.kind === "span" || possibility.kind === "forest") && BAG_METHODS.has(name)) {
        results.push([{ kind: "bag", bag: openBag(NONE, KEY_SET_METHODS.has(name), viewNames(name)) }]);
        continue;
      }
      // A cap maps each endpoint of the interval to its minimum with the cap.
      if (possibility.kind === "number" && name === "at-most") {
        const cap = Number(node.args?.[0]?.integer);
        const range = rangeOf([possibility]);
        results.push([{ kind: "number", range: range && Number.isFinite(cap) ? [Math.min(range[0], cap), Math.min(range[1], cap)] : range }]);
        continue;
      }
      if (possibility.kind === "string" && name === "ngrams") {
        results.push([{ kind: "list", items: null, element: [{ kind: "string" }] }]);
        continue;
      }
      results.push(methodKind(name));
    }
    return merge(results);
  }

  /**
   * The checks of a method in check mode (docs/engine.md, "Method
   * signatures"): each possible kind of its receiver and of its first
   * argument must fit the signature. A split delimiter that the text writes
   * as a string or a constant must not be empty, and one that reads the
   * invocation waits for it. A predicate gets the checks of its body on an
   * element of its receiver. A classifier receiver gets the checks of its
   * table.
   * @param {Value} receiver
   * @param {any} node
   * @param {Env} env
   */
  methodChecks(receiver, node, env) {
    const name = node.method;
    /** @param {string} kind @param {any[]} allowed */
    const fits = (kind, allowed) => (CLOSED_KINDS.get(kind) ?? []).some(each => allowed.includes(each));
    const receivers = methodReceivers(name);
    if (receivers && [...kinds(receiver)].some(kind => kind !== "unknown" && CLOSED_KINDS.has(kind) && !fits(kind, receivers))) {
      this.obligation("a method has the wrong receiver or arguments", node, env);
    }
    if (name === "present" && receiver.length && receiver.every(possibility => possibility.kind === "span")) this.obligation("a span has no .present method", node, env);
    const args = node.args ?? [];
    const written = args[0];
    // An argument that is an expression gets its checks, and the first one
    // its kind.
    /** @type {{value: Value, staged: boolean} | null} */
    let first = null;
    args.forEach((/** @type {any} */ arg, /** @type {number} */ index) => {
      if (!arg || typeof arg !== "object" || arg.key !== undefined || arg.body !== undefined || arg.pattern !== undefined) return;
      const outcome = this.tracked(() => this.evaluate(arg, env));
      if (index === 0) first = outcome;
    });
    const argumentType = methodArgument(name);
    if (first && argumentType && [.../** @type {any} */ (kinds(/** @type {any} */ (first).value))].some(kind => kind !== "unknown" && CLOSED_KINDS.has(kind) && !(CLOSED_KINDS.get(kind) ?? []).includes(argumentType))) {
      this.obligation("a method has the wrong receiver or arguments", written?.at ? written : node, env);
    }
    // The written form of a delimiter decides its use (docs/notation.md,
    // ".split"): a string or a constant is checked by its exact string.
    if (name === "split" && first && (written.string !== undefined || written.const !== undefined)) {
      const value = /** @type {any} */ (first).value;
      const exact = value.length === 1 && value[0].kind === "string" && typeof value[0].value === "string" ? value[0].value : undefined;
      if (exact === "") this.obligation("a split delimiter cannot be empty", written.at ? written : node, env);
      else if (exact === undefined && /** @type {any} */ (first).staged) this.pending(written, env);
    }
    if ((name === "any" || name === "all") && written && typeof written === "object" && written.key === undefined) {
      const predicate = this.evaluate(written, env);
      for (const possibility of receiver) {
        const element = possibility.kind === "list" ? possibility.element : possibility.kind === "forest" ? [{ kind: /** @type {const} */ ("node"), bag: () => openBag() }] : null;
        if (element) this.applyFunction(predicate, element);
      }
    }
    if (name === "classify" && this.classifierCheck) this.classifierCheck(node.receiver, receiver, env, node);
  }

  /**
   * A method on a bag (evaluate.js, bagMethod).
   * @param {StaticBag} bag
   * @param {any} node
   * @param {Env} env
   * @param {boolean} ofNode whether the bag is that of a node, whose keys a node gives
   * @returns {Value}
   */
  bagMethod(bag, node, env, ofNode) {
    const name = node.method;
    if (name === "has" || name === "has-value") {
      const key = node.args?.[0]?.key;
      const known = bag.keys.get(key);
      if (known?.states.some(state => state.staged)) this.noteStaged();
      if (!known) return truthOf(bag.open ? undefined : false);
      if (!known.states.length) return truthOf(false);
      const holds = name === "has" ? known.states.map(() => true) : known.states.map(state => state.kind === "valued" ? true : state.kind === "bare" ? false : undefined);
      if (!known.absent && holds.every(answer => answer === true)) return truthOf(true);
      if (holds.every(answer => answer === false)) return truthOf(false);
      return truthOf(undefined);
    }
    if (name === "overlaps") return truthOf(undefined);
    /** @param {(key: string) => boolean} keep @returns {Value} */
    const keySet = keep => {
      const out = emptyBag();
      out.open = bag.open;
      out.permission = ofNode ? NONE : bag.permission;
      out.bare = true;
      out.untold = untoldKeys(bag);
      out.stagedRemainder = bag.open && !!bag.stagedRemainder;
      out.names = bag.names ? (/** @type {string} */ key) => keep(key) && /** @type {any} */ (bag.names)(key) : keep;
      for (const [key, known] of bag.keys) {
        if (!known.states.length || !keep(key)) continue;
        out.keys.set(key, { states: bareStates(known), absent: known.absent });
      }
      return [{ kind: "bag", bag: out }];
    };
    if (name === "keys") return keySet(() => true);
    if (name === "flags") return keySet(key => /^[A-Z_]/.test(key));
    if (name === "classes") return keySet(key => CLASS_KEY.test(key));
    if (name === "select") {
      const mask = this.bagOfValue(this.evaluate(node.args[0], env));
      const out = emptyBag();
      out.open = bag.open && mask.open;
      out.permission = ofNode ? NONE : bag.permission;
      out.bare = bag.bare;
      out.untold = bag.untold;
      out.stagedRemainder = bag.stagedRemainder;
      out.names = bag.names;
      for (const [key, known] of bag.keys) {
        const allowed = mask.keys.get(key);
        if (!known.states.length || (!allowed?.states.length && !mask.open)) continue;
        const certain = !!allowed && allowed.states.length > 0 && !allowed.absent;
        out.keys.set(key, { states: known.states, absent: known.absent || !certain });
      }
      // A key that a closed mask lists and the receiver leaves to its
      // remainder takes the state of that remainder, key by key, so that
      // its evidence stays its own.
      if (bag.open && !mask.open) {
        const source = { ...bag, permission: out.permission };
        for (const [key, allowed] of mask.keys) {
          if (bag.keys.has(key) || !allowed.states.length) continue;
          const known = remainderKey(source, key);
          if (known.states.length) out.keys.set(key, { states: known.states, absent: true });
        }
      }
      return [{ kind: "bag", bag: out }];
    }
    if (name === "classify") {
      // A classification gives some of the classes of the table, bare.
      const out = emptyBag();
      out.open = bag.open;
      out.bare = true;
      out.names = bag.names;
      out.permission = ofNode ? NONE : bag.permission;
      for (const [key, known] of bag.keys) {
        if (!known.states.length) continue;
        out.keys.set(key, { states: [{ kind: "bare", document: env.document, at: node.at, via: env.via }], absent: true });
      }
      return [{ kind: "bag", bag: out }];
    }
    return methodKind(name);
  }

  /**
   * The static reading of a bag constructor, in written order: writes,
   * bare entries, copies, splats and deletions. A gate makes an entry
   * conditional, and so does a guard whose truth the loader cannot tell. A
   * guard that is false drops its entry. The bag also records the keys that
   * it can supply before gates and deletions, and whether it can hold an
   * engine membership that no node gives (docs/notation.md, "Rule bags").
   * @param {any[]} entries
   * @param {Env} env
   * @param {StaticBag} [start] the bag that the entries apply to
   * @returns {StaticBag}
   */
  bag(entries, env, start = emptyBag()) {
    const bag = start;
    for (const entry of entries) {
      // The gates of an entry hold, fail, or wait for the invocation.
      const gates = this.gatesHold(entry.gates);
      if (gates === false) continue;
      // A guard is a truth position, and what it proves holds in its entry.
      const guarded = entry.guard ? this.isolated(() => {
        const value = this.evaluate(entry.guard, env);
        this.truthPosition(value, entry.guard, env, "guard");
        return truthValue(value);
      }) : { value: /** @type {boolean | undefined} */ (true), staged: false };
      const guard = guarded.value;
      const conditional = guard !== true || gates === WAITS;
      // An entry under a gate, or under a guard that reads the invocation,
      // writes states that depend on the invocation, and the checks of
      // its operands wait for it.
      const staged = gates === WAITS || guarded.staged;
      const scope = entry.guard ? refinedEnv(env, testFacts(entry.guard, true)) : env;
      if (staged) this.stagedContext++;
      try {
        this.entry(bag, entry, scope, guard, conditional, staged);
      } finally {
        if (staged) this.stagedContext--;
      }
    }
    return bag;
  }

  /**
   * One entry of a bag constructor, in written order.
   * @param {StaticBag} bag
   * @param {any} entry
   * @param {Env} env
   * @param {boolean | undefined} guard
   * @param {boolean} conditional
   * @param {boolean} staged whether the entry depends on the invocation
   */
  entry(bag, entry, env, guard, conditional, staged) {
    const at = entry.at;
    const document = env.document;
    const via = env.via;
    // The states of a copy or a splat whose source reads the invocation
    // depend on it too.
    /** @param {KeyState[]} states @returns {KeyState[]} */
    const mark = states => staged ? states.map(state => ({ ...state, staged: true })) : states;
    {
      if (entry.kind === "write") {
        /** @type {Value | null} */
        let payload = null;
        let payloadStaged = false;
        // A payload keeps whether it reads the invocation. Its checks run
        // here, in check mode, and not where a later read forces it.
        const read = (/** @type {boolean} */ checked = false) => {
          if (payload) {
            if (payloadStaged) this.noteStaged();
            return payload;
          }
          const faults = this.faults;
          if (!checked) this.faults = null;
          try {
            const outcome = this.tracked(() => this.evaluate(entry.value, env));
            payload = outcome.value;
            payloadStaged = outcome.staged;
          } finally {
            this.faults = faults;
          }
          return payload;
        };
        if (this.faults) read(true);
        if (guard === false) return;
        for (const key of entry.keys) setKey(bag, key, mark([{ kind: "valued", payload: () => read(), document, at, via, entry }]), conditional);
      } else if (entry.kind === "bare") {
        if (guard === false) return;
        // A literal engine name gives no evidence (docs/engine.md, "Static evaluation").
        setKey(bag, entry.key, mark([{ kind: "bare", document, at, via, entry, ...(entry.key.startsWith("_") ? { unevidenced: true } : {}) }]), conditional);
      } else if (entry.kind === "copy") {
        const read = this.isolated(() => this.evaluate(entry.source, env));
        const source = this.bagOfValue(read.value);
        bag.permission = higher(bag.permission, source.permission);
        if (guard === false) return;
        if (read.staged) staged = true;
        // A copy writes the entry of its source where the source has one.
        const known = source.keys.get(entry.key);
        const states = known ? known.states.map(state => ({ ...state, entry })) : [];
        // An unlisted key of an open key set is bare where it stands, and a
        // permission set gives it no evidence.
        /** @type {KeyState} */
        const remainder = source.bare && !source.untold && (!source.names || source.names(entry.key))
          ? { kind: "bare", document, at, via, entry, ...(entry.key.startsWith("_") && source.permission === HELD ? { unevidenced: true } : {}) }
          : { kind: "unknown", document, at, via, entry };
        // A key that the source lists has all its writers there, and the
        // remainder of an open source holds only the keys that it does not
        // list.
        const copied = known ? states : source.open ? [remainder] : [];
        if (copied.length) setKey(bag, entry.key, mark(copied), conditional || !known || known.absent);
      } else if (entry.kind === "delete") {
        if (guard === false) return;
        if (!conditional) bag.keys.set(entry.key, { states: [], absent: true });
        else {
          const known = bag.keys.get(entry.key);
          if (known) {
            known.absent = true;
            // Whether the key stays depends on the invocation.
            if (staged) known.states = mark(known.states);
          }
        }
      } else if (entry.kind === "splat") {
        const { value, staged: read } = this.isolated(() => this.evaluate(entry.value, env));
        if (read) staged = true;
        if ([...kinds(value)].some(kind => !["unknown", "bag", "node"].includes(kind))) this.obligation("a bag splat needs a bag or node", entry, env);
        const source = this.bagOfValue(value);
        if (guard === false) return;
        const marked = withEntry(source, entry);
        if (staged) {
          for (const known of marked.keys.values()) known.states = mark(known.states);
          if (marked.open) marked.stagedRemainder = true;
        }
        overlay(bag, marked, conditional, entry);
      }
    }
  }

  /**
   * The meaning of an expression or a pattern: each constant, pattern
   * constant and call of a function replaced by its value, by the version
   * that each use selects, and each call with its binder bound to the
   * argument as the call resolves it. A parameter, and a name with no value
   * here, give UNRESOLVED in their place. A cycle gives UNRESOLVED too,
   * as the cycle check refuses it.
   * @param {any} node
   * @param {Env} env
   * @returns {any}
   */
  meaning(node, env) {
    if (!node || typeof node !== "object") return node;
    if (Array.isArray(node)) return node.map(item => this.meaning(item, env));
    if (node.param !== undefined) return UNRESOLVED;
    const named = typeof node.const === "string" ? node.const : typeof node.constant === "string" ? node.constant : undefined;
    if (named !== undefined && named !== "INPUTS") {
      const found = this.follow(named, env.self);
      if (!found || found.cyclic || this.active.has(`meaning ${versionKey(found.site)}`)) return UNRESOLVED;
      this.active.add(`meaning ${versionKey(found.site)}`);
      try {
        const resolved = this.meaning(found.value, { self: found.site, document: found.document });
        // A pattern constant inside a pattern stands for its pattern.
        return node.constant !== undefined && resolved?.pattern !== undefined ? resolved.pattern : resolved;
      } finally {
        this.active.delete(`meaning ${versionKey(found.site)}`);
      }
    }
    if (typeof node.apply === "string") {
      const body = this.calledBody(node, env);
      if (!body) return UNRESOLVED;
      this.active.add(`meaning ${body.key}`);
      try {
        return this.meaning(body.body, { self: body.site, document: body.document });
      } finally {
        this.active.delete(`meaning ${body.key}`);
      }
    }
    /** @type {any} */
    const copy = {};
    for (const [key, value] of Object.entries(node)) copy[key] = key === "at" ? value : this.meaning(value, env);
    return copy;
  }

  /**
   * The body of a call of a function constant, with its binder bound to the
   * argument as it stands at the call, resolved there. Null where the name
   * gives no function, or where a walk is inside that version already.
   * @param {any} call the node that applies the function
   * @param {Env} env
   * @param {boolean} [resolveArgument] whether the argument takes its meaning at the call
   * @returns {{body: any, site: VersionSite, document: string, key: string, fn: any} | null}
   */
  calledBody(call, env, resolveArgument = true) {
    const found = this.follow(call.apply, env.self);
    if (!found || found.cyclic || found.value?.lambda === undefined) return null;
    const key = versionKey(found.site);
    if (this.active.has(`meaning ${key}`)) return null;
    const written = call.arg ?? call.args?.[0];
    const argument = resolveArgument ? this.meaning(written, env) : written;
    const body = found.value.lambda ? bindCapture(found.value.body, found.value.lambda, argument) : found.value.body;
    return { body, site: found.site, document: found.document, key, fn: found.value };
  }

  /**
   * Visits an expression and every definition that it reaches through the
   * names that it uses, each with the version that holds it. A version is
   * visited once.
   * @param {any} root
   * @param {VersionSite | null} self
   * @param {(node: any, self: VersionSite | null) => boolean | void} visit returns true to stop the walk
   * @returns {boolean} whether a visit stopped the walk
   */
  reach(root, self, visit) {
    /** @type {[any, VersionSite | null][]} */
    const pending = [[root, self]];
    const seen = new Set();
    while (pending.length) {
      const [node, site] = /** @type {[any, VersionSite | null]} */ (pending.pop());
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) pending.push([item, site]);
        continue;
      }
      if (visit(node, site)) return true;
      for (const field of ["const", "constant", "apply"]) {
        const name = node[field];
        if (typeof name !== "string" || name === "INPUTS") continue;
        const found = this.follow(name, site);
        if (!found || seen.has(versionKey(found.site))) continue;
        seen.add(versionKey(found.site));
        pending.push([found.value, found.site]);
      }
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push([value, site]);
    }
    return false;
  }
}

/** @type {WeakMap<object, number>} the number of each expression and binding that a supplier query names */
const SUPPLY_IDS = new WeakMap();
let suppliedIds = 0;

/** @param {object} object @returns {number} */
function supplyId(object) {
  let id = SUPPLY_IDS.get(object);
  if (id === undefined) SUPPLY_IDS.set(object, id = ++suppliedIds);
  return id;
}

/**
 * The key of a supplier query: its expression and the binding of each name
 * and of the item, so that a body under another actual is another query.
 * @param {any} node
 * @param {SupplyEnv} env
 * @returns {string}
 */
function supplyKey(node, env) {
  const names = [...env.names].map(([name, bound]) => `${name}=${supplyId(bound)}`).sort().join(",");
  return `${supplyId(node)}|${names}|${env.item ? supplyId(env.item) : ""}`;
}

/** @type {WeakMap<object, Map<string, {node: any, env: SupplyEnv}>>} one binding for each expression with its bindings */
const SUPPLY_BINDINGS = new WeakMap();

/**
 * The binding of an expression in its environment. A name or an item that
 * the environment binds is that binding, so that a recursion through the
 * same actual reaches the same query.
 * @param {any} node
 * @param {SupplyEnv} env
 * @returns {{node: any, env: SupplyEnv}}
 */
function bindingOf(node, env) {
  if (typeof node?.capture === "string" && env.names.has(node.capture)) return /** @type {{node: any, env: SupplyEnv}} */ (env.names.get(node.capture));
  if (node?.item && env.item) return env.item;
  if (!node || typeof node !== "object") return { node, env };
  let known = SUPPLY_BINDINGS.get(node);
  if (!known) SUPPLY_BINDINGS.set(node, known = new Map());
  const key = supplyKey(node, env);
  let bound = known.get(key);
  if (!bound) known.set(key, bound = { node, env });
  return bound;
}

/** @type {WeakMap<object, any>} the method of a map applied to its item */
const ON_ITEM = new WeakMap();

/**
 * A method of a map, with the item as its receiver.
 * @param {any} by
 * @returns {any}
 */
function onItem(by) {
  let node = ON_ITEM.get(by);
  if (!node) ON_ITEM.set(by, node = { ...by, receiver: { item: true } });
  return node;
}

/** The meaning of an operand that a parameter supplies, unknown until an instance binds it. */
export const UNRESOLVED = Object.freeze({ unresolved: true });

/**
 * Whether a meaning holds UNRESOLVED anywhere.
 * @param {any} node
 * @returns {boolean}
 */
export function readsUnresolved(node) {
  if (node === UNRESOLVED) return true;
  if (!node || typeof node !== "object") return false;
  return Object.values(node).some(readsUnresolved);
}

/**
 * A function body with its binder replaced by the argument of a call. An
 * inner function that binds the same name hides it.
 * @param {any} node
 * @param {string} name
 * @param {any} argument
 * @returns {any}
 */
export function bindCapture(node, name, argument) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(item => bindCapture(item, name, argument));
  if (node.capture === name && node.expr === undefined) return argument;
  if (node.lambda === name) return node;
  /** @type {any} */
  const copy = {};
  for (const [key, value] of Object.entries(node)) copy[key] = key === "at" ? value : bindCapture(value, name, argument);
  return copy;
}

/** @param {string} key @returns {[string, number]} */
function splitKey(key) {
  const at = key.lastIndexOf("@");
  return [key.slice(0, at), Number(key.slice(at + 1))];
}

/** @param {StaticKey} known @returns {KeyState[]} */
function bareStates(known) {
  const state = known.states[0];
  // A key whose state depends on the invocation keeps that in the view.
  const staged = known.states.some(each => each.staged) ? { staged: true } : {};
  /** @type {KeyState} */
  const bare = { kind: "bare", document: state?.document, at: state?.at, via: state?.via, entry: state?.entry, ...staged };
  const lacking = known.states.find(each => each.unevidenced);
  if (!lacking) return [bare];
  /** @type {KeyState} */
  const without = { kind: "bare", document: lacking.document, at: lacking.at, via: lacking.via, entry: lacking.entry, unevidenced: true, ...staged };
  return known.states.some(each => !each.unevidenced) ? [bare, without] : [without];
}

/**
 * The evidence that an operand of a set operation can give a key: whether
 * the key can be absent, present with evidence, or present without it.
 * An unlisted key takes the remainder of an open operand, which a
 * permission set holds without evidence.
 * @param {StaticBag} part
 * @param {string} key
 */
function evidenceOf(part, key) {
  const known = part.keys.get(key);
  if (known) return { absent: known.absent || !known.states.length, without: known.states.some(state => state.unevidenced), with: known.states.some(state => !state.unevidenced) };
  const stands = part.open && (!part.names || part.names(key));
  const held = stands && key.startsWith("_") && part.permission !== NONE;
  return { absent: true, without: held, with: stands && !held };
}

/**
 * The bare states of a key in a union or an intersection, by edit 2 of
 * the evidence rules: the result has evidence where a present operand has
 * it. A union lacks it where one operand lacks it and each other is
 * absent or lacks it too. An intersection lacks it where every operand
 * lacks it.
 * @param {StaticBag[]} parts
 * @param {string} key
 * @param {"union" | "intersection"} operation
 * @param {KeyState[]} written the states that give the places
 * @returns {KeyState[]}
 */
function combinedEvidence(parts, key, operation, written) {
  const each = parts.map(part => evidenceOf(part, key));
  const without = operation === "union" ? each.some((one, index) => one.without && each.every((other, at) => at === index || other.absent || other.without))
    : each.every(one => one.without);
  const evidenced = each.some(one => one.with);
  const place = written[0];
  /** @type {KeyState[]} */
  const states = [];
  const staged = written.some(state => state.staged) ? { staged: true } : {};
  if (evidenced || !without) states.push({ kind: "bare", document: place?.document, at: place?.at, via: place?.via, entry: place?.entry, ...staged });
  if (without) {
    const lacking = written.find(state => state.unevidenced) ?? place;
    states.push({ kind: "bare", document: lacking?.document, at: lacking?.at, via: lacking?.via, entry: lacking?.entry, unevidenced: true, ...staged });
  }
  return states;
}

/**
 * The shape of a value that a bag stores or a stage publishes (docs/engine.md,
 * "Static evaluation"): one possibility for each kind. A string and a truth
 * keep their kind alone, so that a fixed point over shapes ends. A number
 * keeps its interval, which stops at 256, past the largest stored number. A
 * list keeps the shape of its elements, and a bag the shape of each key.
 * @param {Value} value
 * @param {number} depth the nesting of bags and lists around the value
 * @param {ShapeHooks} hooks
 * @returns {Value}
 */
export function valueShape(value, depth, hooks) {
  /** @type {Map<string, Possibility[]>} */
  const byKind = new Map();
  for (const possibility of value) {
    if (!byKind.has(possibility.kind)) byKind.set(possibility.kind, []);
    /** @type {Possibility[]} */ (byKind.get(possibility.kind)).push(possibility);
  }
  /** @type {Value} */
  const out = [];
  for (const kind of [...byKind.keys()].sort()) {
    const all = /** @type {Possibility[]} */ (byKind.get(kind));
    if (kind === "string") out.push({ kind: "string" });
    else if (kind === "truth") out.push({ kind: "truth" });
    else if (kind === "number") {
      const range = rangeOf(all);
      out.push({ kind: "number", range: range ? [Math.min(range[0], 256), range[1] === Infinity ? Infinity : Math.min(range[1], 256)] : null });
    } else if (kind === "list") {
      if (depth >= SHAPE_DEPTH) hooks.deep(depth);
      const elements = all.flatMap(possibility => {
        const list = /** @type {any} */ (possibility);
        return list.items ? [...list.items, list.element] : [list.element];
      });
      out.push({ kind: "list", items: null, element: valueShape(merge(elements), depth + 1, hooks) });
    } else if (kind === "bag") {
      if (depth >= SHAPE_DEPTH) hooks.deep(depth);
      const bags = all.map(possibility => bagShape(/** @type {any} */ (possibility).bag, depth + 1, hooks));
      out.push({ kind: "bag", bag: bags.reduce((left, right) => joinShapes(left, right)) });
    } else if (kind === "pattern") out.push({ kind: "pattern", meaning: null });
    else if (kind === "node") out.push({ kind: "node", bag: () => openBag() });
    else if (kind === "span" || kind === "forest") out.push(/** @type {Possibility} */ ({ kind }));
    else out.push({ kind: "unknown", reason: kind === "unknown" ? /** @type {any} */ (all[0]).reason : kind });
  }
  return out.length ? out : unknown("empty");
}

/**
 * The shape of a bag: each key with one state of each kind, the payload of
 * its valued state a shape, and its marks of evidence and of a read of the
 * invocation. The places of its first writers stay for the messages.
 * @param {StaticBag} bag
 * @param {number} depth
 * @param {ShapeHooks} hooks
 * @returns {StaticBag}
 */
export function bagShape(bag, depth, hooks) {
  const out = { ...bag, keys: new Map() };
  for (const [key, known] of bag.keys) out.keys.set(key, { states: stateShapes(known.states, depth, hooks), absent: known.absent });
  return out;
}

/**
 * The states of a key, one of each kind: a bare state with evidence, one
 * without, an unknown state, and one valued state whose payload joins the
 * payloads of all its writers. A state of a kind reads the invocation
 * where one of its writers does, so the join of shapes only grows.
 * @param {KeyState[]} states
 * @param {number} depth
 * @param {ShapeHooks} hooks
 * @returns {KeyState[]}
 */
function stateShapes(states, depth, hooks) {
  /** @type {KeyState[]} */
  const out = [];
  /** @type {Value[]} */
  const payloads = [];
  /** @type {KeyState | null} */
  let valued = null;
  let valuedStaged = false;
  for (const state of states) {
    if (state.kind === "valued" && state.payload) {
      valued ??= state;
      const read = hooks.force(state.payload);
      valuedStaged ||= !!state.staged || read.staged;
      payloads.push(read.value);
      continue;
    }
    const same = out.find(other => other.kind === state.kind && !!other.unevidenced === !!state.unevidenced);
    if (!same) out.push({ ...state });
    else if (state.staged) same.staged = true;
  }
  if (valued) {
    const shape = valueShape(merge(payloads), depth, hooks);
    out.push({ kind: "valued", payload: () => shape, document: valued.document, at: valued.at, via: valued.via, entry: valued.entry, ...(valuedStaged ? { staged: true } : {}) });
  }
  return out;
}

/**
 * The join of two shapes: each key with the states that either gives it.
 * A key that one side does not list is absent there, or unknown where that
 * side is open.
 * @param {StaticBag} left
 * @param {StaticBag} right
 * @returns {StaticBag}
 */
export function joinShapes(left, right) {
  const out = emptyBag();
  out.open = left.open || right.open;
  out.permission = higher(left.permission, right.permission);
  out.bare = (!left.open || left.bare) && (!right.open || right.bare);
  out.untold = !!left.untold || !!right.untold;
  out.stagedRemainder = !!left.stagedRemainder || !!right.stagedRemainder;
  out.foreign = !!left.foreign || !!right.foreign;
  out.staged = !!left.staged && !!right.staged;
  const classes = [left, right].filter(side => side.open).map(side => side.names);
  out.names = classes.some(names => !names) ? null : classes.length ? (/** @type {string} */ key) => classes.some(names => /** @type {any} */ (names)(key)) : null;
  for (const key of new Set([...left.keys.keys(), ...right.keys.keys()])) {
    const sides = [left, right].map(side => side.keys.get(key) ?? remainderKey(side, key));
    let states = stateShapes([...sides[0].states, ...sides[1].states], 0, PLAIN_SHAPES);
    // Where a side that stands only by the invocation leaves the key out,
    // whether the key can be absent depends on the invocation too.
    if ([left, right].some((side, index) => side.staged && (sides[index].absent || !sides[index].states.length))) states = states.map(state => ({ ...state, staged: true }));
    out.keys.set(key, { states, absent: sides.some(side => side.absent || !side.states.length) });
  }
  return out;
}

/**
 * The states that the remainder of a bag gives a key that it does not
 * list, as a read of the key finds them (readKey).
 * @param {StaticBag} bag
 * @param {string} key
 * @returns {StaticKey}
 */
function remainderKey(bag, key) {
  if (!bag.open || bag.names && !bag.names(key)) return { states: [], absent: true };
  const marks = { ...(bag.stagedRemainder ? { staged: true } : {}) };
  if (bag.bare && !bag.untold && !bag.foreign) {
    return { states: [{ kind: "bare", document: undefined, at: undefined, ...marks, ...(key.startsWith("_") && bag.permission === HELD ? { unevidenced: true } : {}) }], absent: true };
  }
  return { states: [{ kind: "unknown", document: undefined, at: undefined, ...marks }], absent: false };
}

/**
 * The shape of a token that stands only where the invocation decides, as
 * under a gate: each of its states depends on the invocation, and so does
 * its remainder.
 * @param {StaticBag} shape
 * @returns {StaticBag}
 */
export function stagedShape(shape) {
  const keys = new Map([...shape.keys].map(([key, known]) => [key, { states: known.states.map(state => ({ ...state, staged: true })), absent: known.absent }]));
  return { ...shape, keys, staged: true, stagedRemainder: shape.open };
}

/**
 * A token shape after an output mask (docs/notation.md, "Stage
 * interfaces"): its two strings, and each key that the mask can hold. A
 * key that the mask can lack can be absent, and a key whose membership in
 * the mask depends on the invocation takes that mark.
 * @param {StaticBag} shape
 * @param {StaticBag} mask the shape of the final mask
 * @returns {StaticBag}
 */
export function maskedShape(shape, mask) {
  const out = { ...shape, keys: new Map(), open: shape.open && mask.open, stagedRemainder: shape.open && mask.open && (!!shape.stagedRemainder || !!mask.stagedRemainder) };
  if (out.open) {
    const own = shape.names;
    const allowed = mask.names;
    out.names = own && allowed ? (/** @type {string} */ key) => own(key) && allowed(key) : own ?? allowed;
  }
  for (const key of new Set([...shape.keys.keys(), ...mask.keys.keys()])) {
    const known = shape.keys.get(key) ?? remainderKey(shape, key);
    if (key === "value" || key === "image") {
      if (shape.keys.has(key) || shape.open) out.keys.set(key, known);
      continue;
    }
    const member = mask.keys.get(key) ?? remainderKey(mask, key);
    if (!member.states.length || !known.states.length) continue;
    const staged = member.states.some(state => state.staged);
    out.keys.set(key, { states: staged ? known.states.map(state => ({ ...state, staged: true })) : known.states, absent: known.absent || member.absent });
  }
  return out;
}

/**
 * A token shape after the stage boundary (docs/engine.md, "Static
 * evaluation"): the entries inside a published payload lose their
 * evidence, and the top-level memberships of the token keep it.
 * @param {StaticBag} shape
 * @returns {StaticBag}
 */
export function shapeAtBoundary(shape) {
  /** @param {Value} value @returns {Value} */
  const ofValue = value => value.map(possibility => {
    if (possibility.kind === "list") return { ...possibility, element: ofValue(possibility.element) };
    if (possibility.kind !== "bag") return possibility;
    const bag = possibility.bag;
    const keys = new Map([...bag.keys].map(([key, known]) => [key, {
      states: known.states.map(state => state.kind === "valued" && state.payload ? { ...state, payload: lazily(state.payload) } : key.startsWith("_") ? { ...state, unevidenced: true } : state),
      absent: known.absent,
    }]));
    return { kind: "bag", bag: { ...bag, keys, permission: bag.open ? HELD : bag.permission } };
  });
  /** @param {() => Value} payload */
  const lazily = payload => {
    /** @type {Value | null} */
    let done = null;
    return () => done ??= ofValue(payload());
  };
  const keys = new Map([...shape.keys].map(([key, known]) => [key, {
    states: known.states.map(state => state.kind === "valued" && state.payload ? { ...state, payload: lazily(state.payload) } : state),
    absent: known.absent,
  }]));
  return { ...shape, keys };
}

/**
 * How a message names the receiver of a read: its capture or constant, or
 * the receiver alone.
 * @param {any} receiver
 * @returns {string}
 */
function receiverName(receiver) {
  if (typeof receiver?.capture === "string") return `$${receiver.capture}`;
  if (typeof receiver?.const === "string") return `$${receiver.const}`;
  return "its receiver";
}

/**
 * A copy of a shape that a reader can build on without changing it.
 * @param {StaticBag} shape
 * @returns {StaticBag}
 */
export function cloneShape(shape) {
  return { ...shape, keys: new Map([...shape.keys].map(([key, known]) => [key, { states: [...known.states], absent: known.absent }])) };
}

/**
 * A text that two equal shapes share, for the fixed point: the kinds,
 * marks and intervals, without the places.
 * @param {StaticBag} shape
 * @returns {string}
 */
export function shapeSignature(shape) {
  /** @param {Value} value @returns {string} */
  const ofValue = value => value.map(possibility => {
    const any = /** @type {any} */ (possibility);
    if (any.kind === "number") return `n${any.range ? any.range.join("-") : ""}`;
    if (any.kind === "list") return `l(${ofValue(any.element)})`;
    if (any.kind === "bag") return `b(${shapeSignature(any.bag)})`;
    return any.kind === "unknown" ? `?${any.reason}` : any.kind;
  }).join("|");
  const head = `${shape.open ? "o" : ""}${shape.bare ? "b" : ""}${shape.untold ? "t" : ""}${shape.stagedRemainder ? "s" : ""}${shape.foreign ? "f" : ""}${shape.staged ? "g" : ""}${shape.permission}${shape.names ? "n" : ""}`;
  const keys = [...shape.keys].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, known]) => {
    const states = known.states.map(state => `${state.kind}${state.staged ? "s" : ""}${state.unevidenced ? "u" : ""}${state.kind === "valued" && state.payload ? `(${ofValue(state.payload())})` : ""}`).sort().join(",");
    return `${key}${known.absent ? "?" : ""}[${states}]`;
  });
  return `${head}{${keys.join(";")}}`;
}

/**
 * The first stored number of a bag that can pass 255, at any depth of its
 * lists and bags (docs/notation.md, "Numbers"): its key, its highest
 * value, the state that writes it and whether a state on its path depends
 * on the invocation. Null where every number fits.
 * @param {StaticBag} bag
 * @returns {{key: string, high: number, state: KeyState, staged: boolean} | null}
 */
export function numberFault(bag) {
  for (const [key, known] of bag.keys) {
    for (const state of known.states) {
      if (state.kind !== "valued" || !state.payload) continue;
      const found = valueNumberFault(state.payload(), key, state);
      if (found) return { ...found, staged: found.staged || !!state.staged };
    }
  }
  return null;
}

/**
 * @param {Value} value
 * @param {string} key
 * @param {KeyState} state
 * @returns {{key: string, high: number, state: KeyState, staged: boolean} | null}
 */
function valueNumberFault(value, key, state) {
  for (const possibility of value) {
    if (possibility.kind === "number") {
      const range = rangeOf([possibility]);
      if (range && range[1] > 255) return { key, high: range[1], state, staged: false };
    } else if (possibility.kind === "list") {
      const found = valueNumberFault(possibility.element, key, state);
      if (found) return found;
    } else if (possibility.kind === "bag") {
      const found = numberFault(possibility.bag);
      if (found) return found;
    }
  }
  return null;
}

/** The deepest nesting of stored bags and lists that a shape keeps. */
const SHAPE_DEPTH = 8;

/**
 * @typedef {{deep: (depth: number) => void, force: (payload: () => Value) => {value: Value, staged: boolean}}} ShapeHooks
 *   what a shape does where the nesting passes its bound, and how it reads a payload and notes whether that reads the invocation
 */

/** @type {ShapeHooks} the hooks of a join of shapes, whose payloads are shapes already */
const PLAIN_SHAPES = { deep: () => {}, force: payload => ({ value: payload(), staged: false }) };

/**
 * A bag whose key holds what a test in scope proves: present, so not
 * absent, or valued, so neither absent nor bare.
 * @param {StaticBag} bag
 * @param {string} key
 * @param {"present" | "valued" | undefined} fact
 * @returns {StaticBag}
 */
function refinedKey(bag, key, fact) {
  if (!fact) return bag;
  const known = bag.keys.get(key);
  if (!known) return bag;
  const states = fact === "valued" ? known.states.filter(state => state.kind !== "bare") : known.states;
  const keys = new Map(bag.keys);
  keys.set(key, { states, absent: false });
  return { ...bag, keys };
}

/**
 * The value that a key of a bag gives a property read.
 * @param {StaticBag} bag
 * @param {string} key
 * @returns {Value}
 */
export function readKey(bag, key) {
  const known = bag.keys.get(key);
  /** @type {Value[]} */
  const results = [];
  if (!known) {
    if (!bag.open || bag.names && !bag.names(key)) return truthOf(false);
    // A key that a key set, or a first-stage token, does not list is absent
    // or bare, so its read is a truth.
    if (bag.bare && !bag.untold && !bag.foreign) return truthOf(undefined);
    return unknown(bag.foreign ? "foreign" : "open");
  }
  if (known.absent || !known.states.length) results.push(truthOf(false));
  for (const state of known.states) {
    if (state.kind === "bare") results.push(truthOf(true));
    else if (state.kind === "valued" && state.payload) results.push(state.payload());
    else results.push(unknown("unknown entry"));
  }
  return merge(results);
}

/**
 * A bag whose states record the use of a constant that leads to them.
 * @param {StaticBag} bag
 * @param {Place} via
 * @returns {StaticBag}
 */
function withVia(bag, via) {
  // The outermost use names the place: each use that leads to the bag
  // replaces the place of the uses inside it.
  const keys = new Map([...bag.keys].map(([key, known]) => [key, { states: known.states.map(state => ({ ...state, via })), absent: known.absent }]));
  return { ...bag, keys };
}

/**
 * A copy of a bag whose states name the splat entry that brings them.
 * @param {StaticBag} bag
 * @param {any} entry
 * @returns {StaticBag}
 */
function withEntry(bag, entry) {
  const keys = new Map([...bag.keys].map(([key, known]) => [key, { states: known.states.map(state => ({ ...state, entry })), absent: known.absent }]));
  return { ...bag, keys };
}

/**
 * Sets the states of a key, in written order. A conditional entry keeps
 * the earlier states beside the new ones.
 * @param {StaticBag} bag
 * @param {string} key
 * @param {KeyState[]} states
 * @param {boolean} conditional
 */
function setKey(bag, key, states, conditional) {
  const earlier = bag.keys.get(key);
  if (!conditional) {
    bag.keys.set(key, { states, absent: false });
    return;
  }
  const before = earlier?.states ?? (bag.open ? [{ kind: /** @type {const} */ ("unknown"), document: undefined, at: undefined }] : []);
  bag.keys.set(key, { states: [...before, ...states], absent: earlier ? earlier.absent || !earlier.states.length : true });
}

/**
 * Applies a splat of a source bag in written order: each key that the
 * source holds replaces the earlier states, and a key that the source can
 * leave out keeps them too.
 * @param {StaticBag} bag
 * @param {StaticBag} source
 * @param {boolean} conditional
 * @param {any} [entry] the splat that applies the source, which the states of its remainder name
 */
export function overlay(bag, source, conditional, entry = undefined) {
  bag.permission = higher(bag.permission, source.permission);
  for (const [key, known] of source.keys) {
    if (!known.states.length) {
      // A key that the source records as absent leaves the earlier states.
      continue;
    }
    const keep = conditional || known.absent;
    if (!keep) bag.keys.set(key, { states: [...known.states], absent: false });
    else {
      const earlier = bag.keys.get(key);
      bag.keys.set(key, {
        states: [...earlier?.states ?? (bag.open ? [{ kind: "unknown", document: undefined, at: undefined }] : []), ...known.states],
        absent: earlier ? earlier.absent || !earlier.states.length : true,
      });
    }
  }
  if (source.open) {
    // A key that the source does not list can take any state from it, or
    // presence alone where the source is a key set.
    for (const [key, known] of bag.keys) {
      if (source.keys.has(key) || source.names && !source.names(key)) continue;
      const lacking = key.startsWith("_") && source.permission === HELD;
      const marks = { ...(entry ? { entry } : {}), ...(source.stagedRemainder ? { staged: true } : {}) };
      known.states.push(source.bare && !source.untold ? { kind: "bare", document: undefined, at: undefined, ...marks, ...(lacking ? { unevidenced: true } : {}) }
        : { kind: "unknown", document: undefined, at: undefined, ...marks });
    }
    // The keys that the bag does not list come from its own remainder,
    // where it was open, or from that of the source.
    const before = bag.names;
    const after = source.names;
    bag.names = !after || bag.open && !before ? null : bag.open && before ? (/** @type {string} */ key) => before(key) || after(key) : after;
    bag.untold = bag.open && !!bag.untold || !!source.untold;
    bag.stagedRemainder = bag.open && !!bag.stagedRemainder || !!source.stagedRemainder;
    bag.bare = (bag.open ? bag.bare : true) && source.bare;
    bag.open = true;
  }
}

/**
 * The place that a diagnostic gives a state: the use of a constant that
 * leads to it, or else the place that writes it.
 * @param {KeyState} state
 * @returns {Place}
 */
export function placeOf(state) {
  return state.via ?? { document: state.document, at: state.at };
}
