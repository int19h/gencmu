// Checks of a stitched format 50 stage that need the whole stage: the
// types of truth positions, the constant graph, classifier receivers,
// output masks, engine keys and capture scope (docs/notation.md, "Errors before recognition").
// A check whose answer depends on the features of a parse returns the
// expression, and the stage checks it again before recognition.

import { GencmuError } from "../errors.js";
import { captureKinds } from "./stage.js";
import { captureSlots50, documentFault50, emptyOperation50, isCompoundCapture50, methodArgument, methodReceivers, rankedOnlyNames, validateDefinitionConditions50, validateDefinitionExpansion50, withConstantEmptiness50, withOwner50 } from "./validate.js";
import { isPatternSet } from "./evaluate.js";
import { patternParts } from "../patterns.js";
import { bodyReach, boundaryClauses } from "../boundary.js";
import { Definitions } from "./definitions.js";
import { refusal } from "./refusals.js";
import { BARE, Bag } from "./bag.js";
import { hooks } from "../testing.js";
import { UNRESOLVED, readsUnresolved, StaticEvaluator, isClosedData, SPAN_VALUED, TRUTH_METHODS, BAG_METHODS, STRING_METHODS, kinds, HELD, UNTOLD, deferred, definiteKeys, placeOf, overlay, emptyBag, openBag, truthValue, versionKey, readsOrCalls, WAITS, NONE, rangeOf } from "./static.js";

const NO_TRUTH = new Map([["string", "A string"], ["number", "A number"], ["pattern", "A pattern"], ["function", "A function"]]);
const NODE_METHODS = new Set([
  "span", "children", "keys", "flags", "classes", "select", "has", "has-value", "tokens", "first-token", "last-token",
  "tokens-after-first", "onward", "following-tokens", "preceding-tokens", "starts-input", "ends-input", "source-text",
  "decomposed-source-text", "verbatim-text", "parse", "without-elision", "without-elision-except", "followed-by", "preceded-by",
]);

// The kinds of the closed check (validate.js) that a kind of the stage
// check can stand for. A bag of the stage check is a bag or a key set.
/** The kinds of a value that no set operation takes. */
const SCALAR_KINDS = new Set(["string", "number", "truth", "span", "forest", "function"]);
const CLOSED_KINDS = new Map([["bag", ["bag", "keys"]], ["node", ["node"]], ["span", ["span"]], ["list", ["list"]],
  ["string", ["string"]], ["number", ["number"]], ["truth", ["truth"]], ["forest", ["forest"]], ["pattern", ["pattern"]], ["function", ["function"]]]);

/**
 * The forms that the stage cannot yet run after the choice of a parse, in
 * the emission lists of a stage (lateForms). The check runs after the stage
 * builds its grammar, so that the recognizer's own errors come first.
 * @param {{rule: any, document: string}[]} rules
 * @param {StaticEvaluator} evaluator the static evaluator of the stage
 */
export function lateEmissionForms(rules, evaluator) {
  for (const { rule, document } of rules) if (!rule.instance) lateForms(rule, document, evaluator);
}

/**
 * The reads of private ranked captures, which bind only where their option
 * wins (docs/notation.md, "Ranked choices"). A late expression can read a
 * private binding where its option wins (docs/engine.md §2.1). So a read
 * fails only on a route where the capture is absent. Each check runs after
 * the stage builds its grammar, so that the recognizer's own errors come
 * first.
 *
 * - A term of the rule or of an alternative, and an item of an emission
 *   list, serve the routes of every option. Each cannot read a capture
 *   that some option leaves absent, outside a guard of its presence. An
 *   item of the capture itself stands only where the capture is present.
 * - A condition applies where one option of each ranked choice declares
 *   all the private captures whose values it reads. A presence test of a
 *   capture simplifies to false where its option loses, so it reads no
 *   value (docs/engine.md §2.1, "Simplify each condition for capture
 *   presence in every virtual option expansion").
 * @param {{rule: any, document: string}[]} rules
 */
export function rankedPrivateReads(rules) {
  for (const { rule, document } of rules) {
    if (rule.instance) continue;
    /** @type {{alternative: any, owners: Map<string, {options: Map<any, Set<number>>, absent: boolean}>}[]} */
    const alternatives = (rule.alternatives ?? []).map((/** @type {any} */ alternative) => ({ alternative, owners: rankedOwners(alternative.expr) }));
    if (!alternatives.some(entry => entry.owners.size)) continue;
    for (const { alternative, owners } of alternatives) {
      if (!owners.size) continue;
      const absent = new Map([...owners].filter(([, owner]) => owner.absent));
      for (const term of [rule.term, alternative.term]) {
        const name = unguardedRead(term?.bag ?? [], absent);
        if (name !== null) throw located(`$${name} is absent from this expansion`, document, readSite(term, [name]) ?? rule.at);
      }
      for (const item of rule.emit?.items ?? []) {
        const name = unguardedRead([{ guard: item.guard, value: item.term }], absent, typeof item.capture === "string" ? [item.capture] : []);
        if (name !== null) throw located(`$${name} is absent from this expansion`, document, readSite([item.guard, item.term], [name]) ?? item.at ?? rule.at);
      }
    }
    for (const condition of rule.conditions ?? []) {
      const names = valueReads(condition);
      const applies = alternatives.some(({ alternative, owners }) => {
        const declared = new Set([...captureKinds(alternative.expr).keys()]);
        if ([...names].some(name => !declared.has(name))) return false;
        return consistentOptions([...names].map(name => owners.get(name)).filter(owner => owner !== undefined));
      });
      const anyDeclares = alternatives.some(({ alternative }) => [...names].every(name => captureKinds(alternative.expr).has(name)));
      if (anyDeclares && !applies) throw located("a condition applies to no alternative", document, rule.at);
    }
  }
}

/**
 * Whether a rule holds an intersection or a difference whose emptiness
 * needs the value of a constant (validate.js, emptyOperation50).
 * @param {any} rule
 */
function waitsForConstant(rule) {
  /** @type {any[]} */
  const pending = [rule];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push(item);
      continue;
    }
    if (emptyOperation50(node) === "deferred") return true;
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
  }
  return false;
}

/**
 * The place of the first read of one of some captures in an expression:
 * the method or the property that reads it, or the capture itself.
 * @param {any} root
 * @param {string[]} names
 * @returns {any}
 */
function readSite(root, names) {
  // A stack in preorder: the children of a node go on in reverse.
  /** @type {any[]} */
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    const children = Array.isArray(node) ? node
      : Object.entries(node).filter(([key, value]) => key !== "at" && value && typeof value === "object").map(([, value]) => value);
    if (!Array.isArray(node)) {
      if (names.includes(node.receiver?.capture) && node.at) return node.at;
      if (names.includes(node.capture) && !node.expr && node.at) return node.at;
    }
    for (let index = children.length - 1; index >= 0; index--) pending.push(children[index]);
  }
  return undefined;
}

/**
 * The private captures of a body. Each has, for every ranked choice that
 * encloses a declaration of it, the options of that choice that declare
 * it. It is absent on some route where a choice has an option that does
 * not declare it.
 * @param {any} body
 * @returns {Map<string, {options: Map<any, Set<number>>, absent: boolean}>}
 */
function rankedOwners(body) {
  /** @type {Map<string, {options: Map<any, Set<number>>, absent: boolean}>} */
  const owners = new Map();
  const privateNames = rankedOnlyNames(body);
  /** @type {[any, {group: any, option: number}[]][]} */
  const pending = [[body, []]];
  while (pending.length) {
    const [node, chain] = /** @type {[any, {group: any, option: number}[]]} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push([item, chain]);
      continue;
    }
    if (chain.length && typeof node.capture === "string" && node.expr && privateNames.has(node.capture)) {
      let owner = owners.get(node.capture);
      if (!owner) owners.set(node.capture, owner = { options: new Map(), absent: false });
      for (const { group, option } of chain) {
        let options = owner.options.get(group);
        if (!options) owner.options.set(group, options = new Set());
        options.add(option);
      }
    }
    if (Array.isArray(node.ranked)) {
      node.ranked.forEach((/** @type {any} */ option, /** @type {number} */ index) => pending.push([option, [...chain, { group: node, option: index }]]));
      continue;
    }
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push([value, chain]);
  }
  for (const owner of owners.values()) {
    owner.absent = [...owner.options].some(([group, options]) => options.size < group.ranked.length);
  }
  return owners;
}

/**
 * Whether one option of each ranked choice declares every one of some
 * private captures.
 * @param {{options: Map<any, Set<number>>}[]} owners
 */
function consistentOptions(owners) {
  /** @type {Map<any, Set<number>>} */
  const common = new Map();
  for (const owner of owners) {
    for (const [group, options] of owner.options) {
      const known = common.get(group);
      common.set(group, known ? new Set([...known].filter(option => options.has(option))) : new Set(options));
    }
  }
  return [...common.values()].every(options => options.size > 0);
}

/**
 * The captures whose values a condition reads: each read of a capture but
 * a presence test, which is the capture itself or its .present as an
 * operand of a connective or as the whole condition.
 * @param {any} condition
 * @returns {Set<string>}
 */
function valueReads(condition) {
  /** @type {Set<string>} */
  const names = new Set();
  /** @type {[any, boolean, Set<string>][]} */
  const pending = [[condition, true, new Set()]];
  while (pending.length) {
    const [node, truth, bound] = /** @type {[any, boolean, Set<string>]} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push([item, false, bound]);
      continue;
    }
    if (node.lambda !== undefined) {
      pending.push([node.body, false, new Set([...bound, node.lambda])]);
      continue;
    }
    const presence = truth && ((typeof node.capture === "string" && !node.expr) || (node.method === "present" && typeof node.receiver?.capture === "string" && !node.receiver.expr));
    if (presence) continue;
    if (typeof node.capture === "string" && node.capture !== "" && !node.expr && !bound.has(node.capture)) names.add(node.capture);
    // The operands of a connective stand in truth positions.
    if (Array.isArray(node.any) || Array.isArray(node.all)) {
      for (const part of node.any ?? node.all) pending.push([part, true, bound]);
      continue;
    }
    if (node.not !== undefined) {
      pending.push([node.not, true, bound]);
      continue;
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "at" || !value || typeof value !== "object") continue;
      pending.push([value, key === "if" || (truth && (key === "then" || key === "else")), bound]);
    }
  }
  return names;
}

/**
 * The first of some captures that the entries of a bag read where they can
 * be absent, or null. A read is safe under a guard of its presence. It is
 * also safe where a capture that is present, by the guard or by the item
 * that holds the read, stands only in options that declare it too.
 * @param {any[]} entries
 * @param {Map<string, {options: Map<any, Set<number>>}>} names the captures that some option leaves absent
 * @param {string[]} [present] the captures that the holder of the entries requires
 * @returns {string | null}
 */
function unguardedRead(entries, names, present = []) {
  for (const entry of entries) {
    const guarded = [...presenceNames(entry.guard), ...present];
    for (const name of capturesRead([entry.value, entry.source])) {
      const owner = names.get(name);
      if (owner && !guarded.some(other => other === name || impliedPresence(owner, names.get(other)))) return name;
    }
  }
  return null;
}

/**
 * Whether a capture is present wherever another one is: each option that
 * declares the other declares it too, in each of its choices.
 * @param {{options: Map<any, Set<number>>}} owner
 * @param {{options: Map<any, Set<number>>} | undefined} other
 */
function impliedPresence(owner, other) {
  if (!other) return false;
  for (const [group, options] of owner.options) {
    const holder = other.options.get(group);
    if (!holder || [...holder].some(option => !options.has(option))) return false;
  }
  return true;
}

/**
 * The names whose presence a guard requires: a capture, its .present, or
 * a conjunction of these.
 * @param {any} guard
 * @returns {Set<string>}
 */
function presenceNames(guard) {
  if (!guard || typeof guard !== "object") return new Set();
  if (typeof guard.capture === "string" && guard.capture !== "" && !guard.expr) return new Set([guard.capture]);
  if (guard.method === "present" && typeof guard.receiver?.capture === "string") return new Set([guard.receiver.capture]);
  if (Array.isArray(guard.all)) return new Set(guard.all.flatMap((/** @type {any} */ part) => [...presenceNames(part)]));
  return new Set();
}

/**
 * The capture names that an expression reads, outside the functions that
 * bind them again.
 * @param {any} node
 * @returns {Set<string>}
 */
function capturesRead(node) {
  /** @type {Set<string>} */
  const names = new Set();
  /** @type {[any, Set<string>][]} */
  const pending = [[node, new Set()]];
  while (pending.length) {
    const [current, bound] = /** @type {[any, Set<string>]} */ (pending.pop());
    if (!current || typeof current !== "object") continue;
    if (Array.isArray(current)) {
      for (const item of current) pending.push([item, bound]);
      continue;
    }
    if (current.lambda !== undefined) {
      pending.push([current.body, new Set([...bound, current.lambda])]);
      continue;
    }
    if (typeof current.capture === "string" && current.capture !== "" && !bound.has(current.capture)) names.add(current.capture);
    for (const [key, value] of Object.entries(current)) if (key !== "at" && value && typeof value === "object") pending.push([value, bound]);
  }
  return names;
}

/**
 * Each target of a neighbor test in an emission list is reachable, as the
 * recognizer requires of the targets that it reads (docs/engine.md,
 * "Definition checks"). A rule target must be reachable through body
 * references from text or from a query body, and a terminal target must
 * occur in such a body. The recognizer gives those sets, and the stage
 * reads the emission lists, which the recognizer does not.
 * @param {{rule: any, document: string}[]} rules
 * @param {any} grammar the recognizer's grammar of the stage
 */
export function emissionNeighborTargets(rules, grammar) {
  if (!grammar?.rules) return;
  // The recognizer builds its reachability only for the atoms that it reads
  // itself. The roots are text, the query targets of its clauses and the
  // rules that the query bodies of the emission lists name.
  const roots = ["text", ...boundaryClauses(grammar).queries.map((/** @type {any} */ query) => query.target)];
  let atoms = false;
  for (const { rule } of rules) {
    /** @type {any[]} */
    const pending = [(rule.emit?.items ?? []).map((/** @type {any} */ item) => [item.guard, item.term])];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) pending.push(item);
        continue;
      }
      if (node.method === "followed-by" || node.method === "preceded-by") atoms = true;
      if (node.method === "parse") for (const name of bodyReferences(node.args?.[0]?.body)) roots.push(name);
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
  }
  if (!atoms) return;
  const reachable = bodyReach(grammar, roots);
  for (const { rule, document } of rules) {
    /** @type {any[]} */
    const pending = [(rule.emit?.items ?? []).map((/** @type {any} */ item) => [item.guard, item.term])];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) pending.push(item);
        continue;
      }
      if (node.method === "followed-by" || node.method === "preceded-by") {
        for (const target of node.args ?? []) {
          const name = target.rule ?? target.terminal;
          if (typeof name !== "string") continue;
          const known = target.rule !== undefined ? reachable.rules.has(name) : reachable.terminals.has(name);
          if (!known) throw located(`boundary target ${name} is unreachable`, document, target.at ?? node.at);
        }
      }
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
  }
}

/**
 * The rules that a query body of format 50 names.
 * @param {any} body
 * @returns {string[]}
 */
function bodyReferences(body) {
  const names = [];
  /** @type {any[]} */
  const pending = [body];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push(item);
      continue;
    }
    if (typeof node.ref === "string" && !/^[A-Z_]/.test(node.ref)) names.push(node.ref);
    if (typeof node.call === "string") names.push(node.call);
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
  }
  return names;
}

// The methods that the stage asks the recognizer after the choice of a
// parse, for the occurrence that the receiver names.
const LATE_QUERIES = new Set(["parse", "followed-by", "preceded-by"]);

/**
 * The forms that the stage cannot yet run after the choice of a parse,
 * refused at load in an item of an emission list, which only the stage
 * evaluates. The recognizer decides the tags of a term, so a term is no
 * such clause. A view without elision is one such form. A query or a
 * neighbor test whose receiver can be a leaf or a compound binding is
 * another, since only an occurrence of a rule has the derivation that the
 * recognizer reads. A call reads what its function reads, at the call.
 * @param {any} rule
 * @param {string} document
 * @param {StaticEvaluator} evaluator the static evaluator of the stage
 */
function lateForms(rule, document, evaluator) {
  /** @type {Map<string, Set<string>>} the kinds of node that each capture can bind */
  const kinds = new Map();
  for (const alternative of rule.alternatives ?? []) {
    for (const [name, kind] of captureNodeKinds(alternative.expr)) {
      if (!kinds.has(name)) kinds.set(name, new Set());
      /** @type {Set<string>} */ (kinds.get(name)).add(kind);
    }
  }
  /** @type {Set<string>} the versions of functions whose bodies the walk is in */
  const inlined = new Set();
  /** @param {any} node @param {any} [site] @param {VersionSite | null} [self] */
  const visit = (node, site, self = null) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(item => visit(item, site, self));
    const at = site ?? node.at;
    if (node.method === "without-elision" || node.method === "without-elision-except") {
      throw refused(`the format 50 engine cannot yet read .${node.method} in an emission item, which runs after the choice of a parse`, document, at);
    }
    if (LATE_QUERIES.has(node.method)) {
      let base = node.receiver;
      while (base?.receiver) base = base.receiver;
      const bound = typeof base?.capture === "string" && base.capture !== "" ? kinds.get(base.capture) : undefined;
      if (bound && (bound.has("leaf") || bound.has("compound"))) {
        throw refused(`the format 50 engine cannot yet run .${node.method} on $${base.capture} in an emission item, since it can bind a ${bound.has("leaf") ? "terminal" : "compound binding"}`, document, at);
      }
    }
    const called = typeof node.apply === "string" ? evaluator.calledBody(node, { self }) : null;
    if (called && !inlined.has(called.key)) {
      inlined.add(called.key);
      visit(called.body, at, called.site);
      inlined.delete(called.key);
    }
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") visit(value, site, self);
  };
  visit((rule.emit?.items ?? []).map((/** @type {any} */ item) => [item.guard, item.term]));
}

/**
 * The kind of node that each capture of a body binds: a leaf for a
 * terminal, a rule for a reference, a call or a splice, a compound binding
 * for a group, and unknown for a parameter.
 * @param {any} body
 * @returns {[string, string][]}
 */
function captureNodeKinds(body) {
  /** @type {[string, string][]} */
  const found = [];
  /** @param {any} expr @returns {string} */
  const kindOf = expr => {
    let base = expr;
    while (base && (base.test !== undefined || base.primary !== undefined)) base = base.test !== undefined ? base.expr : base.primary;
    if (!base || typeof base !== "object") return "unknown";
    if (base.param !== undefined) return "unknown";
    if (typeof base.ref === "string") return /^[A-Z_]/.test(base.ref) ? "leaf" : "rule";
    if (base.call !== undefined || base.splice !== undefined) return "rule";
    if (base.literal !== undefined || base.range !== undefined || base.wildcard) return "leaf";
    return "compound";
  };
  /** @type {any[]} */
  const pending = [body];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push(item);
      continue;
    }
    if (typeof node.capture === "string" && node.expr) found.push([node.capture, kindOf(node.expr)]);
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
  }
  return found;
}

/**
 * Whether a query body starts with a remainder mark.
 * @param {any} body
 */
function initialRemainder(body) {
  if (!body || typeof body !== "object") return false;
  if (body.remainder) return true;
  return Array.isArray(body.seq) && body.seq[0]?.remainder === true;
}

/**
 * Whether a span is a restored view: a view without elision, also through
 * .onward, which keeps its restoration.
 * @param {any} node
 * @returns {boolean}
 */
function restoredView(node) {
  if (!node || typeof node !== "object") return false;
  if (node.method === "without-elision" || node.method === "without-elision-except") return true;
  return node.method === "onward" && restoredView(node.receiver);
}

/**
 * Whether an expression reads a constant, outside the functions that it holds.
 * @param {any} node
 * @returns {boolean}
 */
function readsConstant(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(readsConstant);
  if (typeof node.const === "string" && node.const !== "INPUTS") return true;
  if (node.lambda !== undefined) return false;
  return Object.entries(node).some(([key, value]) => key !== "at" && value && typeof value === "object" && readsConstant(value));
}

/**
 * @param {any} description
 * @param {any} document
 * @param {any} at
 */
function located(description, document, at) {
  return new GencmuError("grammar", description, { document, ...(at ? { line: at[0], column: at[1] } : {}) });
}

/**
 * A precise refusal of a valid form that the engine cannot yet run, at its
 * written place (refusals.js).
 * @param {string} description
 * @param {any} document
 * @param {any} at
 */
function refused(description, document, at) {
  return refusal(located(description, document, at));
}

export class StageCheck {
  /**
   * @param {Map<string, {record: any, document: string}[]>} constants
   * @param {Definitions} [definitions] the definitions of the stage as they run
   */
  constructor(constants, definitions = new Definitions([], constants)) {
    /** @type {Map<string, any[]>} */
    this.constants = constants;
    /** @type {Definitions} */
    this.definitions = definitions;
    /** @type {StaticEvaluator} the one reader of constant names, which every check of the stage reads */
    this.evaluator = definitions.evaluator;
    /** @type {Map<string, RuleBag>} the bag type of each rule of the stage */
    this.bags = new Map();
    /** whether the stage is the first, whose input tokens have their two strings and other keys only bare */
    this.firstStage = false;
    /** whether the rule bags are settling, when a rule with no node yet supplies none */
    this.settling = false;
    /** whether the alternative under way binds a capture or a primary to rules with no node yet */
    this.waiting = false;
    /** @type {Map<string, import("./static.js").Range>} the interval of each number that the stage before publishes */
    this.inputRanges = new Map();
    /** @type {{argument: any, env: import("./static.js").Env, at: any}[]} the named split delimiters that wait for the invocation */
    this.stagedDelimiters = [];
    /** @type {{receiver: any, env: {self: VersionSite | null, document: string | undefined}, label: {name: string, scope: string}}[]} the classifier tables that wait for the invocation */
    this.stagedTables = [];
    /** @type {{build: (checker: StageCheck) => import("./static.js").StaticBag, document: string | undefined, at: any}[]} the installations that wait for the invocation */
    this.stagedInstallations = [];
  }

  /**
   * Whether the gates of an entry hold: their exact answer in the
   * invocation, or WAITS at load.
   * @param {{feature: string, negated: boolean}[]} gates
   * @returns {Proof}
   */
  gatesHold(gates) {
    const features = this.evaluator.specialization?.features;
    if (!features) return WAITS;
    return gates.every(gate => features.has(gate.feature) !== gate.negated);
  }

  /**
   * The last entry of a bag that can write value and whose gates hold, or
   * WAITS where a gate that waits can make another entry win.
   * @param {any[]} bag
   * @returns {any}
   */
  lastValueWriter(bag) {
    let writer = null;
    let waiting = false;
    for (const entry of bag) {
      if (!writesValue(entry)) continue;
      const holds = entry.gates?.length ? this.gatesHold(entry.gates) : true;
      if (holds === false) continue;
      if (holds === WAITS) waiting = true;
      else {
        writer = entry;
        waiting = false;
      }
    }
    return waiting ? WAITS : writer;
  }

  /**
   * The named split delimiters that wait for the invocation, which fail
   * where the invocation gives them the empty string.
   * @returns {GencmuError[]}
   */
  delimiterFailures() {
    return this.stagedDelimiters.flatMap(({ argument, env, at }) => {
      const value = this.evaluator.exact(argument, env);
      return value?.length === 1 && value[0].kind === "string" && value[0].value === "" ? [located("a split delimiter cannot be empty", env.document, at)] : [];
    });
  }

  /** The written value of the final version of the stage defaults, if any. */
  defaultsValue() {
    return this.evaluator.follow("DEFAULTS", null)?.value;
  }

  /**
   * The environment of the static evaluator for a context of the checks:
   * the version of a constant that holds the expression, the binders of the
   * functions around it, its implicit item, and the captures of its rule as
   * nodes whose bags are the bag types of the rules that they bind.
   * @param {any} ctx
   * @returns {import("./static.js").Env}
   */
  envOf(ctx) {
    /** @param {Set<string> | undefined} types @returns {import("./static.js").Value} */
    const fromTypes = types => [...types ?? ["unknown"]].map(typePossibility);
    const names = new Map([...ctx?.names ?? []].map(([name, types]) => [name, fromTypes(types)]));
    return {
      self: ctx?.constant ?? null,
      document: ctx?.document,
      names,
      items: ctx?.item ? [fromTypes(ctx.item)] : [],
      captures: name => this.captureValue(name, ctx),
    };
  }

  /**
   * The value of a capture of a rule: a list of nodes, or one node whose bag
   * is the bag type of the rules that it binds.
   * @param {string} name
   * @param {any} ctx
   * @returns {import("./static.js").Value | undefined}
   */
  captureValue(name, ctx) {
    const kind = ctx?.captures?.get(name);
    if (kind === undefined) return undefined;
    const rules = ctx.captureRules?.get(name);
    const node = { kind: /** @type {const} */ ("node"), bag: () => rules ? this.symbolsBag([...rules].map((/** @type {string} */ ref) => ({ ref }))) : openBag() };
    // While the rule bags settle, a list of nodes of rules that have no
    // node yet has no element yet.
    if (kind === "list") return [{ kind: "list", items: null, element: rules && this.settling && [...rules].every(ref => this.bags.get(ref)?.reached === false) ? [] : [node] }];
    return [node];
  }

  /**
   * The kinds of the value of an expression that the static evaluator gives.
   * @param {any} node
   * @param {any} ctx
   * @returns {Set<string>}
   */
  valueKinds(node, ctx) {
    return kinds(this.evaluator.evaluate(node, this.envOf(ctx)));
  }

  /**
   * The possible types of an expression, as a set of names. An expression
   * that reads a name of a constant or a function has the kinds that the
   * static evaluator gives it.
   * @param {any} node
   * @param {any} ctx
   * @returns {any}
   */
  typeOf(node, ctx) {
    /** @param {any} name */
    const one = name => new Set([name]);
    if (!node || typeof node !== "object") return one("unknown");
    if (node.string !== undefined) return one("string");
    if (node.integer !== undefined) return one("number");
    if (node.pattern !== undefined || node.emptySet) return one("pattern");
    if (node.lambda !== undefined) return one("function");
    if (node.bag) return one("bag");
    if (node.list) return one("list");
    if (node.concat) return one("string");
    if (node.not !== undefined || node.all || node.any) return one("truth");
    if (node.if !== undefined && node.else === undefined) return one("truth");
    if (node.if !== undefined) {
      // A closed test that gives a truth value selects the type of its
      // branch (docs/engine.md, "Static evaluation"). Otherwise the branches join.
      if (isClosedData(node.if)) {
        const test = truthValue(this.evaluator.evaluate(node.if, this.envOf(ctx)));
        if (test === true) return this.typeOf(node.then, ctx);
        if (test === false) return this.typeOf(node.else, ctx);
      }
      return new Set([...this.typeOf(node.then, ctx), ...this.typeOf(node.else, ctx)]);
    }
    if (node.op !== undefined) return one(node.op === "+" ? "number" : "truth");
    // A union or an intersection has the kinds of its operands: of bags or
    // key sets, of lists, or of patterns.
    if (node.union || node.intersection) {
      const kinds = new Set((node.union ?? node.intersection).flatMap((/** @type {any} */ part) => [...this.typeOf(part, ctx)]));
      return kinds.size ? kinds : one("bag");
    }
    if (node.difference) return this.typeOf(node.difference[0], ctx);
    if (node.map !== undefined || node.flatten !== undefined) return one("list");
    if (node.capture !== undefined) {
      if (node.capture === "") return one("node");
      if (ctx.names?.has(node.capture)) return ctx.names.get(node.capture);
      return one(ctx.captures?.get(node.capture) === "list" ? "list" : "node");
    }
    if (node.item) return ctx.item ?? one("unknown");
    if (node.const !== undefined) {
      if (node.const === "INPUTS") return one("bag");
      return this.valueKinds(node, ctx);
    }
    if (node.apply !== undefined) return this.valueKinds(node, ctx);
    if (node.param !== undefined) return one("unknown");
    if (node.property !== undefined) return this.propertyType(node, ctx);
    if (node.method !== undefined) {
      const name = node.method;
      if (SPAN_VALUED.has(name)) return one("span");
      if (name === "tokens" || name === "children" || name === "split" || name === "ngrams") return one("list");
      if (TRUTH_METHODS.has(name)) return one("truth");
      if (BAG_METHODS.has(name)) return one("bag");
      if (STRING_METHODS.has(name)) return one("string");
      if (name === "at-most") return one("number");
      if (name === "parse" || name === "error-free") return one("forest");
      return one("unknown");
    }
    return one("unknown");
  }

  /**
   * @param {any} node
   * @param {any} ctx
   */
  propertyType(node, ctx) {
    const key = node.property;
    const receiver = node.receiver;
    // A receiver that reads a name has the payloads that the static
    // evaluator gives its key, each in the environment that holds it.
    if (receiver && mentionsName(receiver)) return this.valueKinds(node, ctx);
    if (key === "value" || key === "image") {
      const types = receiver ? this.typeOf(receiver, ctx) : ctx.item;
      if (types && [...types].every(type => type === "node")) return new Set(["string"]);
      return new Set(["unknown"]);
    }
    // A payload of a captured node has the types of the key in the bags of
    // the rules that the capture binds. Without a valued route, the read
    // is a test of the key (engine §10).
    const name = receiver?.capture;
    const rules = name !== undefined && name !== "" && !ctx.names?.has(name) && ctx.captures?.get(name) === "one" ?
      ctx.captureRules?.get(name) : undefined;
    if (rules) {
      /** @type {Set<string>} */
      const types = new Set();
      for (const rule of rules) {
        // A first-stage token holds any other key absent or bare, whatever
        // the invocation gives (docs/engine.md, "Static evaluation").
        if (rule === TOKEN_CAPTURE && this.firstStage) continue;
        const bag = this.bags.get(rule);
        const states = bag?.keys.get(key);
        if (!bag || !states && bag.open) return new Set(["unknown"]);
        for (const state of states ?? []) if (state !== "absent" && state !== "bare") types.add(state);
      }
      return types.size ? types : new Set(["truth"]);
    }
    return new Set(["unknown"]);
  }

  /**
   * The bag type of each rule of the stage (engine §10): for each key, the
   * states "absent" and "bare" that it can have, and the types of its
   * payloads. In an open bag, a key that is not listed can have any payload.
   * The static evaluator builds the bag of each alternative that runs as
   * the stage builds a node (stage.js, ruleBag): the defaults, the primary
   * or the sole symbol, the statement term and the alternative term, each
   * with the record that wrote it. The type is a union over these
   * alternatives. A template, an instance binding, a call and a terminal
   * give an open bag.
   * @param {{rule: any, document?: string}[]} rules
   */
  ruleBags(rules) {
    /** @type {Map<string, RuleBag>} */
    const bags = new Map();
    for (const { rule } of rules) if (!rule.params && !rule.instance && !bags.has(rule.name)) bags.set(rule.name, { keys: new Map(), open: false, held: new Map(), ranges: new Map(), reached: false });
    for (const { rule } of rules) if (rule.params || rule.instance) bags.set(rule.name, { keys: new Map(), open: true, held: new Map(), ranges: new Map(), reached: true });
    this.bags = bags;
    // Each pass is the union over the nodes that the passes before it
    // reach, so a state comes only from a node that exists. A rule has no
    // node until one of its alternatives builds one. An alternative whose
    // one-node capture or primary binds only such rules builds no node in
    // this pass. The types only grow, and an interval stops at 256, past
    // the largest stored number, so the loop ends. A rule that still has
    // no node at the end has no finite derivation.
    this.settling = true;
    const limit = hooks.limits50?.passes ?? PASS_LIMIT;
    for (let round = 0; ; round++) {
      let changed = false;
      for (const name of this.definitions.ordinary.keys()) {
        const bag = bags.get(name);
        if (!bag) continue;
        /** @type {Map<string, import("./static.js").Range>} the intervals of the stored numbers in this pass */
        const ranges = new Map();
        for (const { rule, alternative } of this.definitions.entries(name)) {
          this.waiting = false;
          const next = toRuleBag(this.nodeBag(rule, alternative));
          if (this.waiting) continue;
          if (!bag.reached) {
            bag.reached = true;
            changed = true;
          }
          // A key that this alternative lists takes an unknown state only
          // from an open alternative before it.
          const before = bag.open;
          if (next.open && !bag.open) {
            bag.open = true;
            changed = true;
          }
          for (const [key, level] of next.held) {
            if (level <= (bag.held.get(key) ?? NONE)) continue;
            bag.held.set(key, level);
            changed = true;
          }
          for (const [key, range] of next.ranges) {
            const known = ranges.get(key);
            const stopped = /** @type {import("./static.js").Range} */ ([Math.min(range[0], 256), range[1] === Infinity ? Infinity : Math.min(range[1], 256)]);
            ranges.set(key, known ? [Math.min(known[0], stopped[0]), Math.max(known[1], stopped[1])] : stopped);
          }
          for (const key of new Set([...bag.keys.keys(), ...next.keys.keys()])) {
            const states = next.keys.get(key) ?? new Set(next.open ? ["unknown"] : ["absent"]);
            if (!bag.keys.has(key)) bag.keys.set(key, new Set(before && !states.has("absent") ? ["unknown"] : []));
            const known = /** @type {Set<string>} */ (bag.keys.get(key));
            for (const state of states) if (!known.has(state)) {
              known.add(state);
              changed = true;
            }
          }
        }
        for (const [key, range] of ranges) {
          const known = bag.ranges.get(key);
          if (known && range[0] >= known[0] && range[1] <= known[1]) continue;
          bag.ranges.set(key, known ? [Math.min(known[0], range[0]), Math.max(known[1], range[1])] : range);
          changed = true;
        }
      }
      if (!changed) break;
      if (round + 1 >= limit) {
        const [first] = rules;
        throw refused(`the format 50 loader stops the fixed point of the rule bags of the stage at pass ${round + 1}, at its limit of ${limit} passes`,
          first?.document, first?.rule.at);
      }
    }
    this.settling = false;
    return bags;
  }

  /**
   * The static bag of a node of one alternative, in the order in which the
   * stage builds it (stage.js, ruleBag): the defaults applied to the node,
   * the primary or the sole symbol, then the statement term and the
   * alternative term. An erased rule has empty strings.
   * @param {any} rule the record that wrote the alternative
   * @param {any} alternative
   * @returns {import("./static.js").StaticBag}
   */
  nodeBag(rule, alternative) {
    const captureRules = new Map();
    captureRuleSets(alternative.expr, captureRules);
    const ctx = { captures: captureKinds(alternative.expr), captureRules };
    const env = this.envOf(ctx);
    const node = [{ kind: /** @type {const} */ ("node"), bag: () => openBag() }];
    // Defaults that the loader cannot read can give any key.
    const defaults = this.evaluator.follow("DEFAULTS", null) ? this.evaluator.evaluate({ const: "DEFAULTS" }, { self: null }) : null;
    const bag = emptyBag();
    if (!defaults || rule.erased) {
      if (!defaults) bag.open = true;
    } else overlay(bag, this.evaluator.bagOfValue(this.evaluator.applyFunction(defaults, node)), false);
    if (rule.erased) {
      for (const key of ["value", "image"]) bag.keys.set(key, { states: [{ kind: "valued", payload: () => [{ kind: "string", value: "" }], document: undefined, at: undefined }], absent: false });
    }
    const terms = [rule.term, alternative.term].filter(Boolean);
    const primaries = primarySymbols(alternative.expr);
    const suppliers = primaries.length ? primaries : terms.length ? null : soleSymbols(alternative.expr);
    // Where the check cannot tell which symbol supplies the bag, any key
    // can stand with any payload.
    if (suppliers === undefined) overlay(bag, openBag(), false);
    else if (suppliers !== null) overlay(bag, this.symbolsBag(suppliers), false);
    let built = bag;
    for (const term of terms) built = this.evaluator.bag(term.bag, env, built);
    return built;
  }

  /**
   * The static bag of a node that one of several symbols gives: the bag
   * type of a rule, or the strings of a token or a call, whose other keys
   * come from outside this stage or from the template.
   * @param {any[]} symbols
   * @returns {import("./static.js").StaticBag}
   */
  symbolsBag(symbols) {
    /** @type {import("./static.js").StaticBag[]} */
    // While the rule bags settle, a rule with no node yet supplies none. A
    // node of such rules alone does not exist yet, so its alternative waits
    // for a later pass.
    const live = this.settling ? symbols.filter(symbol => !(typeof symbol.ref === "string" && this.bags.get(symbol.ref)?.reached === false)) : symbols;
    if (!live.length) {
      this.waiting = true;
      return emptyBag();
    }
    symbols = live;
    const bags = symbols.map(symbol => {
      if (typeof symbol.ref === "string" && /^[a-z]/.test(symbol.ref)) {
        const bag = this.bags.get(symbol.ref);
        return bag ? fromRuleBag(bag) : openBag();
      }
      const token = symbol.ref === TOKEN_CAPTURE && this.firstStage ? openBag(NONE, true) : openBag();
      for (const key of ["value", "image"]) token.keys.set(key, { states: [{ kind: "valued", payload: () => [{ kind: "string" }], document: undefined, at: undefined }], absent: false });
      // Nested evidence ends at the stage boundary (docs/engine.md, "Static
      // evaluation"). A number of the stage before keeps its interval.
      if (!this.firstStage) {
        token.foreign = true;
        token.numberRanges = this.inputRanges;
      }
      return token;
    });
    if (bags.length === 1) return bags[0];
    const out = emptyBag();
    for (const bag of bags) overlay(out, bag, true);
    // A key that one symbol does not hold can be absent.
    for (const [key, known] of out.keys) if (bags.some(bag => !bag.keys.has(key) && !bag.open)) known.absent = true;
    return out;
  }

  /**
   * Checks an expression in a truth position.
   * @returns {any | null} the expression, where the answer depends on the features
   * @param {any} node
   * @param {any} ctx
   * @param {any} document
   */
  truth(node, ctx, document, what = "truth") {
    const types = this.typeOf(node, ctx);
    const bad = [...types].filter(type => NO_TRUTH.has(type));
    if (bad.length && bad.length === types.size) {
      const kind = /** @type {string} */ (NO_TRUTH.get(bad[0]));
      throw located(what === "guard" ? `${kind.toLowerCase()} cannot serve as a guard` : `${kind.toLowerCase()} does not convert to truth`,
        ctx.document ?? document, node.at ?? ctx.at);
    }
    return bad.length ? node : null;
  }

  /**
   * Walks an expression: checks each truth position in it, and each method
   * receiver that the types decide.
   * @param {any} node
   * @param {any} ctx
   * @param {any} document
   * @param {any} deferred
   * @returns {any}
   */
  walk(node, ctx, document, deferred, truthPosition = false) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) this.walk(item, ctx, document, deferred);
      return;
    }
    if (truthPosition) {
      const later = this.truth(node, ctx, document);
      if (later) deferred.push({ node: later, ctx, document });
    }
    if (node.method === "present" && node.receiver && this.typeOf(node.receiver, ctx).has("span") &&
        this.typeOf(node.receiver, ctx).size === 1) {
      throw located("a span has no .present method", document, node.at);
    }
    if (node.method === "has" || node.method === "has-value") {
      if (node.args[0]?.key === "_Elided") throw located("the omission origin _Elided is not a bag key", document, node.at);
    }
    // A capture in an optional or a repetition is a list. A method of a
    // node or a span does not take a list as its receiver (docs/engine.md, "Method signatures").
    if (node.method !== undefined && NODE_METHODS.has(node.method) && node.receiver?.capture !== undefined &&
        node.receiver.capture !== "" && !ctx.names?.has(node.receiver.capture) && ctx.captures?.get(node.receiver.capture) === "list") {
      throw located(`$${node.receiver.capture} is a list of nodes, which has no method .${node.method}`, document, node.at);
    }
    // A comparison that reads a constant, a function or a payload of a
    // captured node, at any depth of an operand, has its operand types only
    // in the stage. Where both are known, the rules of the closed check apply.
    if (COMPARED.has(node.op) && [node.left, node.right].some(readsStageValue)) {
      const fault = comparisonFault(node.op, this.typeOf(node.left, ctx), this.typeOf(node.right, ctx));
      if (fault) throw located(fault, document, node.at);
    }
    // A conditional needs compatible branch types, on every combination.
    if (node.if !== undefined && node.else !== undefined && [node.then, node.else].some(readsStageValue)) {
      const branches = [node.then, node.else].map(branch => [...this.typeOf(branch, ctx)].filter(type => type !== "unknown"));
      if (branches[0].some(x => branches[1].some(y => x !== y))) throw located("a conditional requires compatible branch types", document, node.at);
    }
    // A query with an initial remainder mark is a suffix or a part query.
    // It needs an ordinary span, and a restored view fails at load, also
    // through .onward, a constant or a function (docs/engine.md §4.4).
    if (node.method === "parse" && initialRemainder(node.args?.[0]?.body) &&
        restoredView(this.evaluator.meaning(node.receiver, { self: ctx.constant ?? null }))) {
      throw located("suffix parse requires an ordinary span, not a restored span", document, node.at);
    }
    // A union or an intersection that reads a constant has the kinds of its
    // operands only in the stage. Key sets and lists do not unite.
    // A scalar is never an operand of a set operation, and a difference of
    // key sets takes no scalar either (validate.js, the closed check).
    for (const op of ["union", "intersection", "difference"]) {
      if (!Array.isArray(node[op]) || !readsConstant(node)) continue;
      const kinds = node[op].flatMap((/** @type {any} */ part) => [...this.typeOf(part, ctx)]).filter((/** @type {string} */ type) => type !== "unknown");
      const symbol = op === "union" ? "∪" : op === "intersection" ? "∩" : "∖";
      const listDifference = op === "difference" && [...this.typeOf(node[op][0], ctx)].every(kind => kind === "list");
      if (op !== "difference" && kinds.includes("list") && kinds.some((/** @type {string} */ kind) => kind === "bag" || kind === "node") ||
          !listDifference && kinds.some((/** @type {string} */ kind) => SCALAR_KINDS.has(kind))) {
        throw located(`${symbol} requires compatible operands`, document, node.at);
      }
    }
    // A value write, a bag splat and a method that read a constant have
    // their operand types only in the stage, where the constant has its
    // value. The rules of the closed check apply to the resolved type.
    if (node.method !== undefined && node.receiver && typeof node.receiver === "object" && readsConstant(node.receiver)) {
      const receivers = methodReceivers(node.method);
      const fits = (/** @type {string} */ type) => (CLOSED_KINDS.get(type) ?? []).some(kind => receivers?.includes(kind));
      if (receivers && [...this.typeOf(node.receiver, ctx)].some(type => type !== "unknown" && CLOSED_KINDS.has(type) && !fits(type))) {
        throw located("a method has the wrong receiver or arguments", document, node.at);
      }
    }
    // So does an argument that reads a constant, such as the delimiter of
    // .split. A constant delimiter that holds the empty string fails during
    // loading, as a written one does. A computed one fails only where its
    // evaluation runs (docs/notation.md, ".split").
    const argument = node.method !== undefined ? node.args?.[0] : undefined;
    const argumentType = argument && typeof argument === "object" && readsConstant(argument) ? methodArgument(node.method) : undefined;
    if (argumentType) {
      const fits = (/** @type {string} */ type) => (CLOSED_KINDS.get(type) ?? []).includes(argumentType);
      if ([...this.typeOf(argument, ctx)].some(type => type !== "unknown" && CLOSED_KINDS.has(type) && !fits(type))) {
        throw located("a method has the wrong receiver or arguments", document, argument.at ?? node.at);
      }
      if (node.method === "split" && argument.const !== undefined) {
        const env = { self: ctx.constant ?? null, document };
        // A constant that reads $INPUTS or a gate gets this check at the
        // invocation, before recognition.
        if (isClosedData(argument) && this.evaluator.exactOutcome(argument, env).staged) this.stagedDelimiters.push({ argument, env, at: argument.at ?? node.at });
        else {
          const value = this.evaluator.evaluate(argument, env);
          if (value.length === 1 && value[0].kind === "string" && value[0].value === "") throw located("a split delimiter cannot be empty", document, argument.at ?? node.at);
        }
      }
    }
    if (Array.isArray(node.bag)) {
      for (const entry of node.bag) {
        if (entry.kind === "splat" && [...this.typeOf(entry.value, ctx)].some(type => !["unknown", "bag", "node"].includes(type))) {
          throw located("a bag splat needs a bag or node", document, entry.at);
        }
      }
    }
    if (node.concat) {
      for (const operand of node.concat) {
        const bad = [...this.typeOf(operand, ctx)].find(type => type !== "string" && type !== "unknown");
        if (bad) throw located(`an operand of concatenation is ${bad === "number" ? "a number" : `of type ${bad}`}`, document, operand.at ?? node.at);
      }
    }
    if (node.not !== undefined) return this.walk(node.not, ctx, document, deferred, true);
    // A pattern's bare list also has the member any, as a truth value.
    if (Array.isArray(node.all) || Array.isArray(node.any)) {
      for (const item of node.all ?? node.any) this.walk(item, ctx, document, deferred, true);
      return;
    }
    if (node.if !== undefined) {
      this.walk(node.if, ctx, document, deferred, true);
      const implication = node.else === undefined;
      this.walk(node.then, ctx, document, deferred, implication);
      if (!implication) this.walk(node.else, ctx, document, deferred);
      return;
    }
    if (node.bag || node.list) {
      for (const entry of node.bag ?? node.list) {
        if (entry.guard) {
          const later = this.truth(entry.guard, { ...ctx, at: entry.at }, document, "guard");
          if (later) deferred.push({ node: later, ctx, document });
          this.walk(entry.guard, ctx, document, deferred);
        }
        this.walk(entry.value ?? entry.source, ctx, document, deferred);
      }
      return;
    }
    if (node.lambda !== undefined) {
      const names = new Map(ctx.names ?? []);
      if (node.lambda) names.set(node.lambda, new Set(["unknown"]));
      this.walk(node.body, { ...ctx, names, item: new Set(["unknown"]) }, document, deferred, ctx.predicate);
      return;
    }
    if (node.method === "any" || node.method === "all") {
      this.walk(node.receiver, ctx, document, deferred);
      for (const arg of node.args) this.walk(arg, { ...ctx, predicate: true }, document, deferred);
      return;
    }
    for (const [key, value] of Object.entries(node)) {
      if (key !== "at" && value && typeof value === "object") this.walk(value, { ...ctx, predicate: false }, document, deferred);
    }
  }

  /**
   * Checks a stage. Returns the truth positions that depend on the features.
   * @param {{rule: any, document: string}[]} rules the written rules of the stage
   */
  check(rules) {
    /** @type {any[]} */
    const deferred = [];
    this.constantGraph();
    this.patternDepths(rules);
    this.constantScopes(rules);
    for (const [name, versions] of this.constants) {
      for (const [index, version] of versions.entries()) {
        this.walk(version.record.value, { constant: { name, index }, document: version.document }, version.document, deferred);
      }
    }
    this.ruleBags(rules);
    this.storedNumbers(rules);
    for (const { rule, document } of rules) {
      if (!rule.instance) compoundUses(rule, document, this.evaluator);
    }
    this.defaultKeyReads(rules);
    /** @type {{rule: any, document: string, shared: any}[]} */
    const builds = [];
    for (const { rule, document } of rules) {
      if (rule.instance) continue;
      const statementKinds = new Map();
      const statementRules = new Map();
      /** @type {Set<string>} */
      const mixed = new Set();
      for (const alternative of rule.alternatives) {
        for (const [name, kind] of captureKinds(alternative.expr)) {
          if (statementKinds.has(name) && statementKinds.get(name) !== kind) mixed.add(name);
          statementKinds.set(name, statementKinds.has(name) && statementKinds.get(name) === "one" || kind === "one" ? "one" : "list");
        }
        captureRuleSets(alternative.expr, statementRules);
      }
      // A read in a shared clause must fit every alternative. Where one
      // alternative binds a name as one node and another as a list, only
      // its presence fits both.
      if (mixed.size) for (const clause of [...rule.conditions, ...(rule.term ? [rule.term] : [])]) mixedReads(clause, mixed, document);
      const shared = { captures: statementKinds, captureRules: statementRules, document };
      for (const condition of rule.conditions) this.walk(condition, shared, document, deferred, true);
      for (const term of [rule.term, ...rule.alternatives.map((/** @type {any} */ alternative) => alternative.term)]) if (term) ownBagReads(term, document, rule.name, this.evaluator);
      if (rule.term) {
        this.scope(rule.term, rule, statementKinds, document, true);
        this.walk(rule.term, shared, document, deferred);
        this.termChecks(rule.term, document);
      }
      for (const alternative of rule.alternatives) {
        if (!alternative.term) continue;
        const own = captureKinds(alternative.expr);
        const ownRules = new Map();
        captureRuleSets(alternative.expr, ownRules);
        this.scope(alternative.term, rule, statementKinds, document, false, own);
        this.walk(alternative.term, { captures: own, captureRules: ownRules, document }, document, deferred);
        this.termChecks(alternative.term, document);
      }
      this.nodeStrings(rule, document);
      for (const item of rule.emit?.items ?? []) {
        if (item.guard) {
          const later = this.truth(item.guard, { ...shared, at: item.at }, document, "guard");
          if (later) deferred.push({ node: later, ctx: shared, document });
          this.walk(item.guard, shared, document, deferred);
        }
        if (item.term) this.walk(item.term, shared, document, deferred);
      }
      builds.push({ rule, document, shared });
    }
    // The final version of the stage defaults constructs each rule node, so
    // it is a function. An earlier version that it reads through its own
    // name gives part of that node too. Each of these versions writes no
    // engine key of its own. Other versions get the ordinary checks of
    // their expressions (docs/notation.md, "Rule bags").
    const defaults = this.constants.get("DEFAULTS") ?? [];
    this.defaultsFunction(defaults);
    for (const [index, version] of defaults.entries()) {
      if (!constructs(defaults, index)) continue;
      const value = version.record.value;
      const body = value.lambda !== undefined ? value.body : value;
      // The defaults apply to a node, which is their argument and their item.
      const node = [{ kind: /** @type {const} */ ("node"), bag: () => openBag() }];
      const names = value.lambda ? new Map([[value.lambda, node]]) : new Map();
      const own = (body?.bag ?? []).find((/** @type {any} */ entry) => entry.kind === "bare" && entry.key.startsWith("_") ||
        entry.kind === "write" && entry.keys.some((/** @type {string} */ key) => key.startsWith("_")));
      if (own) throw located(`a constructor cannot write the engine key ${own.key ?? own.keys.find((/** @type {string} */ key) => key.startsWith("_"))}`, version.document, own.at);
    }
    // The nodes of each rule, after the checks of the stage defaults, which
    // construct them.
    for (const { rule, document, shared } of builds) this.memberships(rule, document, shared);
    this.instances(rules, deferred);
    this.classifiers(rules);
    this.outputs();
    return deferred;
  }

  /**
   * The final version of the stage defaults is a function, which the stage
   * applies to each rule node. A value that waits for the invocation gets
   * this check before recognition.
   * @param {{record: any, document: string}[]} versions
   */
  defaultsFunction(versions) {
    if (!versions.length) return;
    const index = versions.length - 1;
    const version = versions[index];
    const site = { name: "DEFAULTS", index };
    const fail = () => located("$DEFAULTS must be a function of a node", version.document, version.record.at);
    // The kind of closed data is exact. It waits only where the kind itself
    // reads $INPUTS or a gate.
    const kind = isClosedData(version.record.value) ? this.evaluator.exactKind(version.record.value, { self: site, document: version.document }) : null;
    if (kind && typeof kind === "object") return;
    if (typeof kind === "string") {
      if (kind !== "function") throw fail();
      return;
    }
    const value = this.evaluator.versionValue(site, version.record.value, version.document);
    if (value.some(possibility => possibility.kind !== "function" && possibility.kind !== "unknown")) throw fail();
  }

  // Each call of a template: its arguments substituted into the terms of
  // the template, and the origin filters that the arguments meet. An error
  // that an argument causes is reported at the written argument.
  /**
   * @param {any} rules
   * @param {any} deferred
   * @returns {any}
   */
  instances(rules, deferred) {
    // Each statement of a template, its definition and each later edit,
    // takes the arguments of each call, as replaced bodies and clauses get
    // the checks of each instance too (docs/engine.md §2.3).
    const templates = this.definitions.templates;
    if (!templates.size) return;
    /** @type {any[]} */
    const calls = [];
    /**
     * @param {any} node
     * @param {any} document
     */
    const find = (node, document) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(item => find(item, document));
      if (node.call !== undefined && Array.isArray(node.args) && templates.has(node.call)) calls.push({ call: node, document });
      for (const value of Object.values(node)) if (value && typeof value === "object") find(value, document);
    };
    for (const { rule, document } of rules) find([rule.alternatives, rule.instance, rule.args && { call: rule.name, args: rule.args }], document);
    for (const { call, document } of calls) for (const { rule: template } of templates.get(call.call) ?? []) {
      const env = new Map(template.params.map((/** @type {any} */ param, /** @type {any} */ index) => [param, call.args[index]]));
      // An origin filter on a parameter needs a terminal as its argument.
      /** @param {any} node */
      const filters = node => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(filters);
        if (node.test === "tags" && node.expr?.param !== undefined &&
            node.requirements.some((/** @type {any} */ item) => item.value.tag === "_Elided")) {
          const arg = env.get(node.expr.param);
          const name = arg?.rule ?? arg?.ref;
          if (name !== undefined && /^[a-z]/.test(name) || arg?.call !== undefined) {
            throw located("the _Elided origin test applies only to a terminal, and the argument is a rule", document, arg.at);
          }
        }
        for (const value of Object.values(node)) if (value && typeof value === "object") filters(value);
      };
      template.alternatives.forEach((/** @type {any} */ alternative) => filters(alternative.expr));
      /**
       * @param {any} node
       * @returns {any}
       */
      const substitute = node => {
        if (Array.isArray(node)) return node.map(substitute);
        if (!node || typeof node !== "object") return node;
        if (node.param !== undefined && env.has(node.param)) {
          const arg = env.get(node.param);
          return arg.expression ? { ...arg.expression, at: arg.expression.at ?? arg.at } : arg;
        }
        return Object.fromEntries(Object.entries(node).map(/** @returns {any} */ ([key, value]) => [key, substitute(value)]));
      };
      const ctx = { captures: new Map(), document };
      for (const term of [template.term, ...template.alternatives.map((/** @type {any} */ alternative) => alternative.term)]) {
        if (!term) continue;
        const actual = substitute(term);
        this.walk(actual, ctx, document, deferred);
        this.installations(checker => checker.evaluator.bagOfValue(checker.evaluator.evaluate(actual, checker.envOf(ctx))), splatSources(actual.bag ?? []), new Map(), document, call.at);
      }
      // The nodes of the instance meet the string requirement with the
      // arguments in place.
      this.nodeStrings(substitute(template), document);
    }
  }

  /**
   * The value certificate (docs/engine.md, "Proof for a rule value"): the rules whose value provably
   * equals the join of their input values. Returns each value test or
   * recognition read of a rule value that has no certificate, and whether
   * the proof of a read waits for the invocation. A writer that reads
   * $INPUTS or a gate waits, and the stage proves that read before
   * recognition (docs/engine.md, "Static evaluation"). A read that fails
   * for a reason that waits for nothing fails at load.
   * @param {any} rules
   * @returns {{failures: GencmuError[], waits: boolean}}
   */
  certificates(rules, readers = new Set(), valueReads = /** @type {any[]} */ ([])) {
    void rules;
    const definitions = this.definitions;
    // The alternatives of each rule as they run. A name bound to an
    // instance, as `%rule a = t(…)`, has the alternatives of that instance:
    // each statement of its template and its own edits, with the actuals
    // of its call in place.
    /** @type {Map<string, import("./definitions.js").Entry[]>} */
    const byName = new Map();
    for (const name of [...definitions.ordinary.keys(), ...definitions.bindings.keys()]) byName.set(name, definitions.entries(name));
    // A compound binding (docs/notation.md, "Rule bags") has the value of a termless splice
    // of its operand: the defaults, or its primary or sole symbol.
    for (const name of [...byName.keys()]) {
      for (const { alternative, document } of /** @type {import("./definitions.js").Entry[]} */ (byName.get(name))) {
        /** @param {any} node */
        const each = node => {
          if (!node || typeof node !== "object") return;
          if (Array.isArray(node)) return node.forEach(each);
          if (isCompoundCapture50(node)) {
            const key = compoundKey(name, node.capture);
            if (!byName.has(key)) byName.set(key, []);
            const operand = { expr: node.expr };
            byName.get(key)?.push({ rule: { name: key, op: "define", alternatives: [operand] }, alternative: operand, document });
          }
          for (const value of Object.values(node)) if (value && typeof value === "object") each(value);
        };
        each(alternative.expr);
      }
    }
    const joinsChildren = this.defaultsJoinChildren();
    const joinsInput = this.defaultsJoinInput();
    /** @type {Map<string, Proof>} the proof of each rule, which only weakens */
    const status = new Map([...byName.keys()].map(name => [name, /** @type {Proof} */ (true)]));
    /** @type {Map<string, Proof>} the proofs of template calls in bodies */
    const callProofs = new Map();
    /**
     * @param {any} node
     * @returns {Proof}
     */
    const symbolPasses = node => {
      if (!node || typeof node !== "object") return true;
      if (node.primary) return symbolPasses(node.primary);
      if (node.capture !== undefined && node.expr) return symbolPasses(node.expr);
      if (node.test !== undefined) return symbolPasses(node.expr);
      if (node.ref !== undefined) return !/^[a-z]/.test(node.ref) || (status.get(node.ref) ?? false);
      // A call of a template passes where each alternative of its instance
      // passes. A call that is still being checked passes, as in the
      // greatest fixed point of the certificate.
      if (node.call !== undefined && Array.isArray(node.args)) {
        if (!definitions.templates.has(node.call)) return false;
        const key = definitions.intern(node);
        if (callProofs.has(key)) return /** @type {Proof} */ (callProofs.get(key));
        callProofs.set(key, true);
        const entries = definitions.instance(key);
        const passes = entries.length > 0 ? allProofs(entries.map(({ rule, alternative, document }) => alternativePasses(rule, alternative, document))) : false;
        callProofs.set(key, passes);
        return passes;
      }
      if (node.literal || node.range || node.wildcard || node.empty) return true;
      // A splice adds its called rule's value.
      if (node.splice) return symbolPasses(node.splice);
      if (node.seq || node.choice || node.and || node.ranked) return allProofs((node.seq ?? node.choice ?? node.and ?? node.ranked).map(symbolPasses));
      if (node.optional) return !node.elidable || !elidableDefault(node) ? symbolPasses(node.optional) : false;
      if (node.repeat) return allProofs([symbolPasses(node.repeat), symbolPasses(node.separator)]);
      return false;
    };
    /** @param {any} value */
    const isInputJoin = value => value?.method === "join" && !value.args.length && value.receiver?.map?.method === "tokens" &&
      value.receiver.by?.property === "value" && value.receiver.map.receiver?.method === "span" &&
      value.receiver.map.receiver.receiver?.capture === "";
    /**
     * @param {any} rule
     * @param {any} alternative
     * @param {string} [document]
     * @returns {Proof}
     */
    const alternativePasses = (rule, alternative, document) => {
      const terms = [rule.term, alternative.term].filter(Boolean);
      let writer = null;
      // A splat whose value entry waits for the invocation can write the
      // value after the last writer that the load knows.
      let waiting = false;
      for (const term of terms) for (const entry of term.bag) {
        // An entry whose gates are off writes nothing. One whose gates wait
        // can write, so the proof waits unless a later writer wins.
        const gated = entry.gates?.length ? this.gatesHold(entry.gates) : true;
        if (gated === false) continue;
        const splat = entry.kind === "splat" ? this.splatMayWriteValue(entry.value, document) : false;
        const writes = entry.kind === "write" && entry.keys.includes("value") || entry.kind === "delete" && entry.key === "value" ||
          splat === true || entry.kind === "copy" && entry.key === "value";
        if (splat === WAITS || writes && gated === WAITS) waiting = true;
        else if (writes) {
          writer = entry;
          waiting = false;
        }
      }
      // An erased rule has the empty string as its value, which is not the
      // join of a consuming window, whatever its terms write.
      if (rule.erased) return false;
      // A writer that waits can win, so the proof waits.
      return waiting ? WAITS : writerProof(writer, terms.length > 0, alternative);
    };
    /**
     * The proof of an alternative from its last writer of value that the
     * load knows, or from its body where it has none.
     * @param {any} writer
     * @param {boolean} termed whether the rule or the alternative has a term
     * @param {any} alternative
     * @returns {Proof}
     */
    const writerProof = (writer, termed, alternative) => {
      if (writer) return writer.kind === "write" && !writer.guard && isInputJoin(writer.value);
      // A compound binding of the body is no sole symbol, and a primary
      // inside it is the primary of the rule.
      let body = alternative.expr;
      while (isCompoundCapture50(body)) body = body.expr;
      if (body.primary) return symbolPasses(body.primary);
      if (body.seq?.some((/** @type {any} */ item) => item.primary || hasPrimary(item))) return false;
      const compound = isCompoundCapture50(alternative.expr);
      if (!compound && !termed && plainSymbol(body)) return symbolPasses(body);
      return anyProof([joinsInput, joinsChildren === false ? false : allProofs([joinsChildren, symbolPasses(body)])]);
    };
    const reasons = new Map();
    for (let changed = true; changed;) {
      changed = false;
      // The proofs of calls read the proofs of the rules, which weaken.
      callProofs.clear();
      for (const name of byName.keys()) {
        if (status.get(name) === WAITS) continue;
        const entries = /** @type {import("./definitions.js").Entry[]} */ (byName.get(name));
        const proofs = entries.map(({ rule, alternative, document }) => alternativePasses(rule, alternative, document));
        const proof = allProofs(proofs);
        if (proof === status.get(name)) continue;
        status.set(name, proof);
        changed = true;
        if (proof === false) {
          // The first supplier that breaks the proof, for the message.
          const index = proofs.indexOf(false);
          const alternative = entries[index].alternative;
          /** @type {any[]} */
          const refs = [];
          /** @param {any} node */
          const collect = node => {
            if (!node || typeof node !== "object") return;
            if (node.ref !== undefined && /^[a-z]/.test(node.ref)) refs.push(node.ref);
            for (const value of Object.values(node)) if (value && typeof value === "object") collect(value);
          };
          collect(alternative.expr);
          const child = refs.find(ref => byName.has(ref) && status.get(ref) === false);
          reasons.set(name, child ? `alternative ${index + 1} reads ${child}, ${reasons.get(child) ?? "which has no certificate"}` :
            `alternative ${index + 1} writes or keeps a value that is not the join of its input`);
        }
      }
    }
    /**
     * Whether a target of a value read has the certificate, or the reason
     * why not.
     * @param {any} target
     * @param {string | undefined} template the template whose parameters the read names
     * @returns {string | null | typeof WAITS}
     */
    const proof = (target, template, seen = new Set()) => {
      if (target.leaf || target.ref !== undefined && /^[A-Z_]/.test(target.ref)) return null;
      if (target.unknown) return "the capture binds a form that has no certificate";
      if (target.ref !== undefined && definitions.templates.has(target.ref)) {
        // A family atom matches every live instance of its template, each
        // with the actuals of its call in place.
        let waits = false;
        for (const call of definitions.instancesOf(target.ref)) {
          const passes = symbolPasses(call);
          if (passes === false) return `${target.ref}: the instance of the call at ${call.at?.join(":") ?? "?"} is not the join of its input`;
          if (passes === WAITS) waits = true;
        }
        return waits ? WAITS : null;
      }
      if (target.ref !== undefined) {
        const shown = target.ref.startsWith(COMPOUND_PREFIX) ? `the compound binding $${target.ref.split(":").at(-1)}` : target.ref;
        if (!byName.has(target.ref)) return `${shown}: the stage has no definition of it`;
        const passes = status.get(target.ref);
        return passes === true ? null : passes === WAITS ? WAITS : `${shown}: ${reasons.get(target.ref) ?? "it has no certificate"}`;
      }
      if (target.param !== undefined) {
        // A parameter stands for the actual of each live instance of the
        // template, at its place in each statement that names it.
        const events = template ? definitions.templates.get(template) ?? [] : [];
        const indexes = new Set(events.map(({ rule }) => rule.params.indexOf(target.param)).filter((/** @type {number} */ index) => index >= 0));
        const key = `${template}@${target.param}`;
        if (!indexes.size || seen.has(key)) return null;
        let waits = false;
        for (const call of definitions.instancesOf(/** @type {string} */ (template))) {
          for (const index of indexes) {
            const actual = actualBody(call.args[index]);
            const failed = actual && proof(actual, undefined, new Set([...seen, key]));
            if (failed === WAITS) waits = true;
            else if (failed) return `the actual of @${target.param} in a call of ${template}: ${failed}`;
          }
        }
        return waits ? WAITS : null;
      }
      const passes = symbolPasses(target);
      return passes === true ? null : passes === WAITS ? WAITS : "a supplier of its value is not the join of its input";
    };
    /** @type {GencmuError[]} */
    const failures = [];
    let waits = false;
    for (const read of valueReads) {
      // A read inside a tag term runs where a recognizer test reads the
      // keys of its rule.
      if (read.term !== null && !readers.has(read.term)) continue;
      // A target that waits makes the read wait, even beside one that
      // fails. Otherwise the first target that fails decides the read.
      const found = read.targets.map((/** @type {any} */ target) => proof(target, read.template));
      if (found.includes(WAITS)) waits = true;
      else {
        const failed = found.find((/** @type {any} */ reason) => reason);
        if (failed) failures.push(located(`${read.shown} has no proof that the value equals the join of its input: ${failed}`, read.document, read.at));
      }
    }
    return { failures, waits };
  }

  /**
   * A read of a payload needs a payload on each route that reaches it. A
   * route of a rule without the key, or with the key bare, needs a test of
   * .has-value(k) on the same capture before the read (engine §10).
   * @param {any} rules
   */
  payloadRefinement(rules) {
    // The routes of each rule are the alternatives that run, each with the
    // terms of the record that wrote it. A name bound to an instance has the
    // alternatives of that instance.
    const states = new Map();
    for (const name of [...this.definitions.ordinary.keys(), ...this.definitions.bindings.keys()]) {
      const own = { alternatives: 0, keys: new Map() };
      states.set(name, own);
      for (const { rule, alternative } of this.definitions.entries(name)) {
        own.alternatives++;
        const terms = [rule.term, alternative.term].filter(Boolean);
        const keys = new Set(terms.flatMap(term => term.bag.flatMap((/** @type {any} */ entry) => entry.keys ?? (entry.key ? [entry.key] : []))));
        for (const key of keys) {
          let writer = null;
          for (const term of terms) for (const entry of term.bag) {
            if (entry.kind === "write" && entry.keys.includes(key) || entry.key === key || entry.kind === "splat") writer = entry;
          }
          const state = writer === null ? "absent" : writer.kind === "write" ? (writer.guard || writer.gates.length ? "maybe" : "valued") :
            writer.kind === "splat" || writer.kind === "copy" ? "unknown" : "absent";
          own.keys.set(key, [...(own.keys.get(key) ?? []), state]);
        }
      }
    }
    /** @type {any[]} */
    const failures = [];
    /**
     * @param {any} capture
     * @param {any} key
     */
    const mark = (capture, key) => `${capture}|${key}`;
    /**
     * @param {any} node
     * @param {any} out
     */
    const tested = (node, out) => {
      if (node?.method === "has-value" && node.receiver?.capture !== undefined) out.add(mark(node.receiver.capture, node.args[0].key));
      if (node?.all) for (const item of node.all) tested(item, out);
      return out;
    };
    for (const { rule, document } of rules) {
      const symbols = new Map();
      for (const alternative of rule.alternatives ?? []) collectRuleCaptures(alternative.expr, symbols);
      /**
       * @param {any} node
       * @param {any} refined
       */
      const walk = (node, refined) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(item => walk(item, refined));
        if (node.if !== undefined && node.else === undefined) {
          walk(node.if, refined);
          walk(node.then, new Set([...refined, ...tested(node.if, new Set())]));
          return;
        }
        if (node.all) {
          let current = new Set(refined);
          for (const item of node.all) {
            walk(item, current);
            current = new Set([...current, ...tested(item, new Set())]);
          }
          return;
        }
        if (node.property !== undefined && node.property !== "value" && node.property !== "image" && node.receiver?.capture) {
          const target = symbols.get(node.receiver.capture);
          const routes = target !== undefined ? states.get(target) : undefined;
          if (routes && !refined.has(mark(node.receiver.capture, node.property))) {
            const found = routes.keys.get(node.property) ?? [];
            const valuedSomewhere = found.some((/** @type {any} */ state) => state === "valued" || state === "maybe");
            const missing = found.length < routes.alternatives || found.some((/** @type {any} */ state) => state !== "valued");
            if (valuedSomewhere && missing && !found.includes("unknown")) {
              failures.push(located(`the read of '${node.property} on $${node.receiver.capture} can reach an absent payload`, document, node.at));
            }
          }
        }
        for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") walk(value, refined);
      };
      walk(rule.conditions, new Set());
    }
    return failures;
  }

  /**
   * The possible states of each key that the stage's tokens can carry
   * (docs/notation.md, "Stage interfaces"): "absent", "bare" or "valued", for each key that a term of
   * the stage writes, and the input states of each key that a copy of an
   * input bag passes on. The terms are those of the definitions that run,
   * the instances with their arguments included, and of the final stage
   * defaults. A splat gives the effective entries of its value by the
   * version that the use selects. The states are a union over these
   * writers, so they over-approximate the interface. A key that every node
   * that the stage can publish holds on every route is never absent
   * (docs/engine.md, "Static evaluation").
   * @param {Map<string, Set<string>> | null} input the states of the input keys
   */
  outputStates(input) {
    const states = new Map();
    /**
     * @param {any} key
     * @param {any} state
     */
    const add = (key, state) => {
      if (!states.has(key)) states.set(key, new Set(["absent"]));
      states.get(key).add(state);
    };
    for (const [key, values] of input ?? []) for (const value of values) add(key, value);
    /** @type {{term: any, self: VersionSite | null}[]} */
    const terms = [];
    for (const { records } of this.definitions.definitions()) {
      for (const { rule } of records) {
        terms.push({ term: rule.term, self: null });
        for (const alternative of rule.alternatives ?? []) terms.push({ term: alternative.term, self: null });
        for (const item of rule.emit?.items ?? []) terms.push({ term: item.term, self: null });
      }
    }
    const defaults = this.evaluator.follow("DEFAULTS", null);
    if (defaults?.value?.body?.bag) terms.push({ term: defaults.value.body, self: defaults.site });
    // A node gives keys that its own terms and the input already give, and
    // a copy passes on the states of the input key.
    /** @param {any} bag @param {VersionSite | null} self */
    const entries = (bag, self) => {
      for (const entry of bag) {
        if (entry.kind === "bare") add(entry.key, "bare");
        if (entry.kind === "write") for (const key of entry.keys) add(key, "valued");
        if (entry.kind === "copy") for (const value of input?.get(entry.key) ?? ["valued"]) add(entry.key, value);
        if (entry.kind === "splat") {
          const source = this.evaluator.bagOfValue(this.evaluator.evaluate(entry.value, { self }));
          for (const [key, known] of source.keys) {
            for (const state of known.states) {
              if (state.kind === "bare") add(key, "bare");
              else if (state.kind === "valued") add(key, "valued");
              else for (const value of input?.get(key) ?? ["valued"]) add(key, value);
            }
          }
        }
      }
    };
    for (const { term, self } of terms) if (term?.bag) entries(term.bag, self);
    for (const [key, known] of states) if (known.has("absent") && this.publishedCertain(key)) known.delete("absent");
    return states;
  }

  /**
   * Whether every node that the stage can publish holds a key, valued or
   * bare, on every route: the node of each alternative of a rule with a bare
   * %emit, after all its layers, and each braced item and insertion, by an
   * unconditional write of its term. A template, a gate and a guard make
   * the answer false.
   * @param {string} key
   * @returns {boolean}
   */
  publishedCertain(key) {
    let published = false;
    for (const { records } of this.definitions.definitions()) {
      for (const { rule } of records) {
        if (!rule.emit) continue;
        if (rule.params || rule.instance) return false;
        const items = rule.emit.items ?? [];
        if (!items.length) {
          for (const alternative of rule.alternatives ?? []) {
            published = true;
            const known = this.nodeBag(rule, alternative).keys.get(key);
            if (!known || known.absent || !known.states.length) return false;
          }
          continue;
        }
        for (const item of items) {
          published = true;
          if (item.gates?.length || item.guard || !item.term) return false;
          if (!item.term.bag.some((/** @type {any} */ entry) => entry.kind === "write" && entry.keys.includes(key) && !entry.guard && !entry.gates.length)) return false;
        }
      }
    }
    return published;
  }

  /**
   * A read of the payload of an input token needs a payload on each route
   * (engine §10). .has(k) removes absence and .has-value(k) also removes the
   * bare state. A guard refines its entry, and an antecedent its
   * consequent.
   * @param {{rule: any, document: string}[]} rules
   * @param {Map<string, Set<string>>} input the states of the input keys
   */
  inputRefinement(rules, input) {
    /** @type {any[]} */
    const failures = [];
    /**
     * @param {any} node
     * @param {any} out
     */
    const tests = (node, out) => {
      if ((node?.method === "has-value" || node?.method === "has") && node.receiver?.capture !== undefined) {
        const key = `${node.receiver.capture}|${node.args[0].key}`;
        if (node.method === "has-value" || out.get(key) !== "value") out.set(key, node.method === "has-value" ? "value" : "present");
      }
      if (node?.all) for (const item of node.all) tests(item, out);
      return out;
    };
    /**
     * @param {any} refined
     * @param {any} more
     */
    const merge = (refined, more) => {
      const result = new Map(refined);
      for (const [key, kind] of more) if (kind === "value" || result.get(key) !== "value") result.set(key, kind);
      return result;
    };
    for (const { rule, document } of rules) {
      const terminals = new Set();
      /** @param {any} node */
      const find = node => {
        if (!node || typeof node !== "object") return;
        if (node.capture !== undefined && node.expr) {
          let base = node.expr;
          while (base.test !== undefined || base.primary) base = base.expr ?? base.primary;
          if (base.wildcard || base.ref !== undefined && /^[A-Z_]/.test(base.ref)) terminals.add(node.capture);
        }
        for (const value of Object.values(node)) if (value && typeof value === "object") find(value);
      };
      for (const alternative of rule.alternatives ?? []) find(alternative.expr);
      if (!terminals.size) continue;
      /**
       * @param {any} node
       * @param {any} refined
       */
      const walk = (node, refined) => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(item => walk(item, refined));
        if (node.if !== undefined && node.else === undefined) {
          walk(node.if, refined);
          walk(node.then, merge(refined, tests(node.if, new Map())));
          return;
        }
        if (Array.isArray(node.all)) {
          let current = refined;
          for (const item of node.all) {
            walk(item, current);
            current = merge(current, tests(item, new Map()));
          }
          return;
        }
        if (Array.isArray(node.bag)) {
          for (const entry of node.bag) {
            if (entry.guard) walk(entry.guard, refined);
            walk(entry.value ?? entry.source, entry.guard ? merge(refined, tests(entry.guard, new Map())) : refined);
          }
          return;
        }
        const read = node.property !== undefined && node.property !== "value" && node.property !== "image" &&
          node.receiver?.capture !== undefined && terminals.has(node.receiver.capture);
        if (read && input.has(node.property)) {
          const states = /** @type {Set<string>} */ (input.get(node.property));
          const kind = refined.get(`${node.receiver.capture}|${node.property}`);
          if (states.has("valued") && (kind === undefined && (states.has("absent") || states.has("bare")) || kind === "present" && states.has("bare"))) {
            failures.push(located(kind === "present"
              ? `the presence test leaves a bare route to the read of '${node.property} on $${node.receiver.capture}`
              : `the read of '${node.property} on $${node.receiver.capture} can reach an absent or bare key`, document, node.at));
          }
        }
        for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") walk(value, refined);
      };
      walk([rule.conditions, rule.term, (rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term), (rule.emit?.items ?? []).map((/** @type {any} */ item) => item.term)], new Map());
    }
    return failures;
  }

  /**
   * Refuses a condition that reads a key, other than value and image, that
   * the stage defaults can write. Recognition reads the tags of a node from
   * its primary, its sole symbol and its terms, not from the defaults. The
   * loader refuses the other recognition reads of such a key, a body filter
   * on a rule and a read of a compound binding (docs/notation.md, "Rule
   * bags").
   * @param {{rule: any, document: string}[]} rules
   */
  defaultKeyReads(rules) {
    const writes = this.defaultsWrites();
    if (!writes) return;
    const { written, open } = writes;
    /** @param {any} node @returns {string | null} the key that a test reads, "*" for all keys */
    const read = node => {
      if (node.property !== undefined && node.receiver && node.property !== "value" && node.property !== "image") return node.property;
      if ((node.method === "has" || node.method === "has-value") && node.args?.[0]?.key !== undefined) return node.args[0].key;
      if (["keys", "flags", "classes"].includes(node.method)) return "*";
      return null;
    };
    for (const { rule, document } of rules) {
      /** @param {any} node */
      const visit = node => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(visit);
        const key = read(node);
        if (key !== null && (key === "*" ? written.size || open : written.has(key) || open)) {
          throw refused(`the format 50 recognizer cannot yet read ${key === "*" ? "the keys" : `the key ${key}`} that the stage defaults give a node`, document, node.at);
        }
        for (const item of Object.values(node)) if (item && typeof item === "object") visit(item);
      };
      visit(rule.conditions);
    }
  }

  /**
   * The keys other than value and image that the stage defaults can write,
   * and whether a splat of the defaults can write any key, or null where
   * they write none.
   * @returns {{written: Set<string>, open: boolean} | null}
   */
  defaultsWrites() {
    const value = this.defaultsValue();
    if (!value) return null;
    const bag = value.lambda !== undefined ? value.body?.bag : undefined;
    // Defaults of another form, such as an alias, a call or a conditional,
    // can write any key, so every key counts as written.
    if (!bag) return { written: new Set(), open: true };
    /** @type {Set<string>} */
    const written = new Set();
    let open = false;
    for (const entry of bag) {
      if (entry.kind === "write") for (const key of entry.keys) written.add(key);
      else if (entry.kind === "bare" || entry.kind === "copy") written.add(entry.key);
      else if (entry.kind === "splat") open = true;
    }
    for (const key of ["value", "image"]) written.delete(key);
    return written.size || open ? { written, open } : null;
  }

  /**
   * Whether the stage defaults give each node the join of the values of
   * its input tokens, as `value: $n.span.tokens!'value.join()`.
   */
  defaultsJoinInput() {
    const value = this.defaultsValue();
    if (!value || value.lambda === undefined || !value.body?.bag) return false;
    const writer = this.lastValueWriter(value.body.bag);
    if (writer === WAITS) return WAITS;
    const join = writer?.value;
    return writer?.kind === "write" && !writer.guard && join?.method === "join" && !join.args.length &&
      join.receiver?.map?.method === "tokens" && join.receiver.by?.property === "value" &&
      join.receiver.map.receiver?.method === "span" && join.receiver.map.receiver.receiver?.capture === value.lambda;
  }

  defaultsJoinChildren() {
    const value = this.defaultsValue();
    if (!value || value.lambda === undefined || !value.body?.bag) return false;
    const writer = this.lastValueWriter(value.body.bag);
    if (writer === WAITS) return WAITS;
    const join = writer?.value;
    return writer?.kind === "write" && !writer.guard && join?.method === "join" && !join.args.length &&
      join.receiver?.map?.method === "children" && join.receiver.map.receiver?.capture === value.lambda &&
      join.receiver.by?.property === "value";
  }

  // A shared statement term reads a capture of some alternatives only
  // behind a presence guard. An alternative term reads only its own
  // captures. Every capture name must be known to the statement.
  /**
   * @param {any} term
   * @param {any} rule
   * @param {any} statementKinds
   * @param {any} document
   * @param {any} sharedTerm
   * @param {any} [own]
   */
  scope(term, rule, statementKinds, document, sharedTerm, own) {
    /**
     * @param {any} node
     * @param {any} guarded
     * @param {any} found
     */
    const reads = (node, guarded, found, bound = new Set()) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) reads(item, guarded, found, bound);
        return;
      }
      // A function binder is no capture of the rule.
      if (node.lambda !== undefined) {
        reads(node.body, guarded, found, node.lambda ? new Set([...bound, node.lambda]) : bound);
        return;
      }
      // An operation that an empty constant empties reads no capture.
      if (this.emptied(node)) return;
      if (node.capture !== undefined && node.capture !== "" && !node.expr && !bound.has(node.capture)) found.push({ name: node.capture, guarded, at: node.at });
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") reads(value, guarded, found, bound);
    };
    const routes = rule.alternatives.map((/** @type {any} */ alternative) => captureKinds(alternative.expr));
    for (const entry of term.bag) {
      /** @type {any[]} */
      const found = [];
      if (entry.guard) reads(entry.guard, true, found);
      reads(entry.value ?? entry.source, false, found);
      for (const { name, guarded } of found) {
        if (!statementKinds.has(name)) throw located(`the statement does not declare the capture $${name}`, document, entry.at);
        if (sharedTerm) {
          if (!guarded && !entry.guard && routes.some((/** @type {any} */ route) => !route.has(name))) {
            throw located(`the shared statement entry reads $${name}, which an alternative does not declare`, document, entry.at);
          }
        } else if (!own.has(name)) {
          throw located(`the alternative term reads $${name}, which only another alternative declares`, document, entry.at);
        }
      }
    }
  }
  // A rule term writes no engine key, and copies no permission set into a
  // node.
  /**
   * @param {any} term
   * @param {any} document
   */
  termChecks(term, document) {
    for (const entry of term.bag) if (entry.guard) neighborGuard(entry.guard, document);
    for (const entry of term.bag) {
      const keys = entry.kind === "write" ? entry.keys : entry.kind === "bare" ? [entry.key] : [];
      for (const key of keys) {
        if (key.startsWith("_")) throw located(`a constructor cannot write the engine key ${key}`, document, entry.at);
      }
    }
  }

  /**
   * The interval of each key that holds only numbers in the bags of the
   * stage, which the next stage reads as the interval of that payload.
   * @returns {Map<string, import("./static.js").Range>}
   */
  outputRanges() {
    /** @type {Map<string, import("./static.js").Range>} */
    const out = new Map();
    const mixed = new Set();
    for (const bag of this.bags.values()) {
      for (const [key, types] of bag.keys) if ([...types].some(type => type !== "number" && type !== "absent")) mixed.add(key);
      for (const [key, range] of bag.ranges ?? []) {
        const known = out.get(key);
        out.set(key, known ? [Math.min(known[0], range[0]), Math.max(known[1], range[1])] : range);
      }
    }
    for (const key of mixed) out.delete(key);
    return out;
  }

  /**
   * A stored number must stay within 0 through 255 on every route
   * (docs/notation.md, "Numbers"). The interval of each key of a rule bag
   * comes from its possible writers, recursive steps included. A key whose
   * interval passes 255, or has no bound, fails at its writer.
   * @param {{rule: any, document: string}[]} rules
   */
  storedNumbers(rules) {
    for (const { rule, document } of rules) {
      const range = this.bags.get(rule.name)?.ranges;
      if (!range) continue;
      for (const [key, [low, high]] of range) {
        if (low >= 0 && high <= 255) continue;
        const writer = [rule.term, ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term)]
          .flatMap(term => term?.bag ?? []).find((/** @type {any} */ entry) => entry.kind === "write" && entry.keys.includes(key));
        throw located(high === Infinity ? `the stored number ${key} can grow without a bound` : `the stored number ${key} can pass 255`,
          document, writer?.at ?? rule.at);
      }
    }
  }

  /**
   * The string requirement of a node (docs/notation.md, "Emission"): the
   * effective value and image of each node that an alternative builds,
   * after its defaults, its primary or sole symbol and its terms, are
   * strings. A braced item applies it to its projection or insertion. The
   * check fails where every route gives the key another kind, at the entry
   * that gives it. A route that the loader cannot tell, or that can give a
   * string, leaves the requirement to the stage.
   * @param {any} rule a written record
   * @param {string} document
   */
  nodeStrings(rule, document) {
    for (const alternative of rule.alternatives ?? []) {
      const terms = [rule.term, alternative.term].filter(Boolean);
      if (!terms.length) continue;
      this.stringKeys(this.nodeBag(rule, alternative), terms, document);
    }
    for (const item of rule.emit?.items ?? []) {
      if (!item.term?.bag) continue;
      const captureRules = new Map();
      for (const alternative of rule.alternatives ?? []) captureRuleSets(alternative.expr, captureRules);
      /** @type {Map<string, string>} */
      const captures = new Map();
      for (const alternative of rule.alternatives ?? []) for (const [name, kind] of captureKinds(alternative.expr)) captures.set(name, kind);
      const env = this.envOf({ captures, captureRules, document });
      // A projection starts with the strings of its part, and an insertion
      // with none.
      const start = emptyBag();
      if (!item.insert) {
        for (const key of ["value", "image"]) start.keys.set(key, { states: [{ kind: "valued", payload: () => [{ kind: "string" }], document: undefined, at: undefined }], absent: false });
      }
      this.stringKeys(this.evaluator.bag(item.term.bag, env, start), [item.term], document);
    }
  }

  /**
   * Fails where a possible winning state of the value or the image of a node
   * bag is known to be no string: a bare state, or a payload of another
   * kind (docs/engine.md, "Static evaluation"). A state that the loader cannot tell
   * takes no part.
   * @param {import("./static.js").StaticBag} bag
   * @param {any[]} terms the terms that build the bag, whose entries name the fault
   * @param {string} document
   */
  stringKeys(bag, terms, document) {
    const own = new Set(terms.flatMap(term => term.bag));
    for (const key of ["value", "image"]) {
      const known = bag.keys.get(key);
      if (!known?.states.length) continue;
      const state = known.states.find(candidate => {
        if (candidate.kind === "bare") return true;
        if (candidate.kind !== "valued" || !candidate.payload) return false;
        return [...kinds(candidate.payload())].some(kind => kind !== "string" && kind !== "unknown");
      });
      if (!state) continue;
      const entry = state?.entry && own.has(state.entry) ? state.entry : undefined;
      if (entry?.kind === "splat") throw located(`the splat gives the node's string key ${key} a value that is not a string`, document, entry.at);
      throw located("a value or image needs a string", entry ? document : state?.document ?? document, entry?.at ?? state?.at);
    }
  }

  /**
   * The engine memberships that a node can hold without evidence
   * (docs/engine.md, "Static evaluation"): a possible winning entry of an
   * engine key after all the layers of the constructor. A literal name, a
   * permission set and closed data give no evidence. An input token and a
   * node give it, and a copy, a splat, a key view and a selection keep the
   * evidence of their source. The first such entry, or the remainder of the
   * bag where a permission set can stand there.
   * @param {import("./static.js").StaticBag} bag the bag after all the layers
   * @returns {{key: string | null, state: import("./static.js").KeyState | null, untold: boolean} | null}
   */
  withoutEvidence(bag) {
    for (const [key, known] of bag.keys) {
      if (!key.startsWith("_")) continue;
      const state = known.states.find(each => each.kind === "bare" && each.unevidenced);
      if (state) return { key, state, untold: false };
    }
    if (!bag.open || bag.names && !bag.names("_Script_Latin")) return null;
    if (bag.permission === HELD) return { key: null, state: null, untold: false };
    if (bag.permission === UNTOLD) return { key: null, state: null, untold: true };
    return null;
  }

  /**
   * Checks the installations of a constructor: the node of a rule
   * alternative, a braced item or an insertion. An installation whose source
   * reads $INPUTS, a gate, or in a later stage a payload of an input token,
   * waits for the invocation, where the stage checks it again.
   * @param {(checker: StageCheck) => import("./static.js").StaticBag} build the bag after all the layers, which the checker of the load or of an invocation builds
   * @param {any[]} sources the written sources of the constructor, for the phase of the remainder
   * @param {Map<string, Set<string>>} captureRules the rules that each capture binds
   * @param {string | undefined} document
   * @param {any} at the place of the constructor
   */
  installations(build, sources, captureRules, document, at) {
    if (hooks.skipInstallations50) return;
    const found = this.withoutEvidence(build(this));
    if (!found) return;
    const entry = found.state?.entry;
    const from = entry ? [entry.value ?? entry.source] : sources;
    if (from.some(source => source && this.stagedSource(source, captureRules))) {
      this.stagedInstallations.push({ build, document, at });
      return;
    }
    throw this.installationError(found, document, at);
  }

  /**
   * @param {{key: string | null, state: import("./static.js").KeyState | null, untold: boolean}} found
   * @param {string | undefined} document
   * @param {any} at
   */
  installationError(found, document, at) {
    if (found.untold) return refused("the format 50 loader cannot yet tell whether this value holds an engine membership that no node gives", document, at);
    const place = found.state?.entry?.at ?? at;
    return located("a permission set such as $INPUTS cannot supply stored engine memberships", document, place);
  }

  /**
   * Whether a written source of a constructor reads $INPUTS, a gate, or in a
   * later stage a payload of an input token.
   * @param {any} node
   * @param {Map<string, Set<string>>} captureRules
   */
  stagedSource(node, captureRules) {
    if (this.evaluator.readsStaged(node)) return true;
    if (this.payloadWriters(node, captureRules).some(writer => this.evaluator.readsStaged(writer))) return true;
    if (this.firstStage) return false;
    /** @type {any[]} */
    const pending = [node];
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== "object") continue;
      if (item.property !== undefined && item.receiver?.capture !== undefined) {
        const rules = captureRules.get(item.receiver.capture);
        if (!rules || [...rules].some(rule => rule === TOKEN_CAPTURE || rule === "\u0000open")) return true;
      }
      for (const [key, value] of Object.entries(item)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
    return false;
  }

  /**
   * The written payloads that a property of a captured node can read: the
   * value of each write of its key in the terms of the rules that the
   * capture binds.
   * @param {any} node
   * @param {Map<string, Set<string>>} captureRules
   * @returns {any[]}
   */
  payloadWriters(node, captureRules) {
    /** @type {any[]} */
    const writers = [];
    /** @type {any[]} */
    const pending = [node];
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== "object") continue;
      if (item.property !== undefined && item.receiver?.capture !== undefined) {
        for (const rule of captureRules.get(item.receiver.capture) ?? []) {
          if (!/^[a-z]/.test(rule) || !this.definitions.ordinary.has(rule)) continue;
          for (const { rule: record, alternative } of this.definitions.entries(rule)) {
            for (const term of [record.term, alternative.term]) {
              for (const entry of term?.bag ?? []) if (entry.kind === "write" && entry.keys.includes(item.property)) writers.push(entry.value);
            }
          }
        }
      }
      for (const [key, value] of Object.entries(item)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
    return writers;
  }

  /**
   * The installations that wait for the invocation, which the stage checks
   * with the permissions and gates of each invocation, before recognition.
   * @returns {GencmuError[]}
   */
  installationFailures() {
    /** @type {GencmuError[]} */
    const failures = [];
    for (const { build, document, at } of this.stagedInstallations) {
      const found = this.withoutEvidence(build(this));
      if (found) failures.push(this.installationError(found, document, at));
    }
    return failures;
  }

  /**
   * Checks the installations of the nodes of a rule: each alternative, with
   * its defaults, its primary or sole symbol and its terms, and each braced
   * item or insertion of its emission.
   * @param {any} rule
   * @param {string} document
   * @param {any} shared the context of the statement
   */
  memberships(rule, document, shared) {
    const defaults = this.evaluator.follow("DEFAULTS", null);
    for (const alternative of rule.alternatives ?? []) {
      const captureRules = new Map();
      captureRuleSets(alternative.expr, captureRules);
      const terms = [rule.term, alternative.term].filter(Boolean);
      const sources = [...terms.flatMap(term => splatSources(term.bag)), defaults?.value];
      this.installations(checker => checker.nodeBag(rule, alternative), sources, captureRules, document, alternative.term?.at ?? rule.at);
    }
    for (const item of rule.emit?.items ?? []) {
      if (!item.term) continue;
      this.installations(checker => checker.evaluator.bagOfValue(checker.evaluator.evaluate(item.term, checker.envOf(shared))), splatSources(item.term.bag),
        shared.captureRules ?? new Map(), document, item.at);
    }
  }


  // The cycles of constant versions, which the static evaluator finds
  // before it follows any name.
  constantGraph() {
    if (this.evaluator.cycleError) throw this.evaluator.cycleError;
  }

  // Each receiver of .classify has a table and a vocabulary (docs/engine.md,
  // "Classification"). The vocabulary holds each name that a possible
  // supplier of the receiver gives, over all the versions that it reads
  // (StaticEvaluator.supplies). A closed receiver has its exact table, by
  // the runtime operators, so its gates, guards and deletions act as they do
  // at run time. Each class entry holds a string, a list of strings or a key
  // set, and each reference names a class of the vocabulary. A table that
  // reads $INPUTS or a gate gets this check at the invocation. A receiver
  // that a parse occurrence gives is refused. One that reads a parameter of
  // a function gets its check where the index of its table runs.
  /** @param {any} rules */
  classifiers(rules) {
    /** @type {{receiver: any, self: VersionSite | null, document: string | undefined, bound: string[], at: any}[]} */
    const uses = [];
    /** @param {any} node @param {VersionSite | null} self @param {string | undefined} document @param {string[]} bound */
    const find = (node, self, document, bound) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(item => find(item, self, document, bound));
      if (node.lambda !== undefined) return find(node.body, self, document, [...bound, node.lambda]);
      if (node.method === "classify" && node.receiver) uses.push({ receiver: node.receiver, self, document, bound, at: node.at });
      for (const value of Object.values(node)) if (value && typeof value === "object") find(value, self, document, bound);
    };
    for (const { rule, document } of rules) find(rule, null, document, []);
    for (const [name, versions] of this.constants) versions.forEach((version, index) => find(version.record.value, { name, index }, version.document, []));
    const seen = new Set();
    for (const use of uses) {
      const key = `${versionKey(use.self ?? { name: "", index: -1 })}|${JSON.stringify(use.receiver.at ?? use.at)}|${use.document}`;
      if (seen.has(key)) continue;
      seen.add(key);
      this.classifierUse(use);
    }
  }

  /**
   * Checks one receiver of .classify.
   * @param {{receiver: any, self: VersionSite | null, document: string | undefined, bound: string[], at: any}} use
   */
  classifierUse({ receiver, self, document, bound, at }) {
    if (receiver.const !== undefined && this.evaluator.follow(receiver.const, self)?.cyclic) return;
    if (!isClosedData(receiver)) {
      // A receiver closed but for the parameters of its function gets its
      // check where the function applies.
      const wrapped = bound.reduceRight((/** @type {any} */ body, name) => ({ lambda: name, body }), receiver);
      if (bound.length && isClosedData(wrapped)) return;
      throw refused("the format 50 loader cannot yet classify by a table that a parse occurrence gives", document, receiver.at ?? at);
    }
    const env = { self, document };
    const label = tableLabel(receiver);
    const outcome = this.evaluator.lazyValue(receiver, env);
    if (outcome && "staged" in outcome) {
      this.stagedTables.push({ receiver, env, label });
      return;
    }
    const checked = outcome ? this.exactTable(receiver, env, label, outcome.value) : null;
    if (checked === WAITS) this.stagedTables.push({ receiver, env, label });
    else if (checked === null) {
      // An evaluation that fails keeps its failure for the demand that
      // reaches it, and the symbolic value gives the types now.
      const value = this.evaluator.evaluate(receiver, env);
      if (value.every(possibility => possibility.kind === "bag" && !possibility.bag.open)) {
        this.tableEntries(value, label, name => this.supplied(receiver, document, name), document, receiver.at ?? at);
      }
    }
  }

  /**
   * Whether a possible supplier of a receiver gives a name.
   * @param {any} receiver
   * @param {string | undefined} document
   * @param {string} name
   */
  supplied(receiver, document, name) {
    return this.evaluator.supplies(receiver, { document, names: new Map() }, name);
  }

  /**
   * Checks the exact table of a closed receiver: each effective class holds a
   * string, a list of strings or a key set of bare references, and each
   * reference names a class of the vocabulary of the receiver. True where
   * the table passes, and WAITS where a class reads $INPUTS or a gate, which
   * the stage then checks at the invocation. A class whose evaluation fails
   * keeps its failure for the demand that reaches it.
   * @param {any} receiver
   * @param {{self: VersionSite | null, document: string | undefined}} env
   * @param {{name: string, scope: string}} label
   * @param {any} table the lazy runtime value
   * @returns {true | typeof WAITS}
   */
  exactTable(receiver, env, label, table) {
    const document = env.document;
    if (!(table instanceof Bag)) throw located(`${label.name} is not a bag, so it cannot classify`, document, receiver.at);
    // Each class takes the phase of the writer that wins it. The runtime bag
    // is lazy, so a query of one class reads $INPUTS or a gate only where
    // that class depends on it. The classes that the symbolic value lists
    // come first, in their order.
    const listed = this.evaluator.evaluate(receiver, env).flatMap(possibility => possibility.kind === "bag" ? [...possibility.bag.keys.keys()] : []);
    /** @type {string[]} */
    let all = [];
    let waits = this.evaluator.settled(() => {
      all = table.keys();
    }) === WAITS;
    for (const key of new Set([...listed, ...all])) {
      /** @type {GencmuError | null} */
      let failure = null;
      const step = this.evaluator.settled(() => {
        failure = this.classFault(receiver, document, label, table, key);
      });
      if (failure) throw failure;
      if (step === WAITS) waits = true;
    }
    return waits ? WAITS : true;
  }

  /**
   * The fault of one class of an exact table, or null: a bare class, a
   * list of other than strings, a payload of another kind, a valued
   * reference, or a reference outside the vocabulary of the receiver.
   * @param {any} receiver
   * @param {string | undefined} document
   * @param {{name: string, scope: string}} label
   * @param {Bag} table
   * @param {string} key
   * @returns {GencmuError | null}
   */
  classFault(receiver, document, label, table, key) {
    const won = table.winner(key);
    if (!won) return null;
    const at = won.site?.at ?? receiver.at;
    const where = won.site?.document ?? document;
    if (won.entry === BARE) return located(`the class ${key} of ${label.name} has no value: an effective classifier entry cannot be bare`, where, at);
    const payload = /** @type {any} */ (won.entry).deferred.force();
    if (typeof payload === "string") return null;
    if (Array.isArray(payload)) return payload.every(item => typeof item === "string") ? null : located(`a classifier list of ${label.name} requires string elements`, where, at);
    if (!(payload instanceof Bag)) return located(`the class ${key} of ${label.name} needs a string, a list of strings or a key set of classes`, where, at);
    for (const target of payload.keys()) {
      const reference = /** @type {{entry: any, site: any}} */ (payload.winner(target));
      const place = reference.site ?? won.site;
      if (reference.entry !== BARE) {
        return located(`the class ${key} of ${label.name} needs a string, a list of strings or a key set of classes, and ${target} has a value`, place?.document ?? where, place?.at ?? at);
      }
      if (!this.supplied(receiver, document, target)) return located(`${target} has no supplier in ${label.scope}`, place?.document ?? where, place?.at ?? at);
    }
    return null;
  }

  /**
   * The tables that wait for the invocation, which the stage checks with the
   * permissions and gates of each invocation, before recognition.
   * @returns {GencmuError[]}
   */
  tableFailures() {
    /** @type {GencmuError[]} */
    const failures = [];
    for (const { receiver, env, label } of this.stagedTables) {
      const outcome = this.evaluator.lazyValue(receiver, env);
      if (!outcome || "staged" in outcome) continue;
      try {
        this.exactTable(receiver, env, label, outcome.value);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        failures.push(error);
      }
    }
    return failures;
  }

  /**
   * Checks the effective entries of a classifier table that the symbolic
   * value gives, and its references against the vocabulary of its receiver.
   * @param {import("./static.js").Value} value
   * @param {{name: string, scope: string}} names how a message names the table
   * @param {(name: string) => boolean} supplied whether the vocabulary holds a name
   * @param {string | undefined} versionDocument
   * @param {any} versionAt
   */
  tableEntries(value, names, supplied, versionDocument, versionAt) {
    const label = names.name;
    const version = { document: versionDocument, record: { at: versionAt } };
    /** @param {string} what */
    const refuse = what => refused(`the format 50 loader cannot yet tell ${what}`, version.document, version.record.at);
    if (value.every(possibility => possibility.kind !== "bag" && possibility.kind !== "unknown")) {
      throw located(`${label} is not a bag, so it cannot classify`, version.document, version.record.at);
    }
    if (!value.every(possibility => possibility.kind === "bag")) throw refuse(`the classes of the classifier ${label}`);
    const table = this.evaluator.bagOfValue(value);
    if (table.open) throw refuse(`the classes of the classifier ${label}`);
    for (const [key, known] of table.keys) {
      if (!known.states.length) continue;
      // An unconditional bare class entry fails, and a gated one fails only
      // in a specialization that keeps it, which the index finds.
      if (!known.absent && known.states.every(state => state.kind === "bare")) {
        const place = placeOf(/** @type {any} */ (known.states.at(-1)));
        throw located(`the class ${key} of ${label} has no value: an effective classifier entry cannot be bare`, place.document ?? version.document, place.at);
      }
      for (const state of known.states) {
        if (state.kind === "bare") continue;
        const place = placeOf(state);
        const document = place.document ?? version.document;
        if (state.kind !== "valued" || !state.payload) throw refused(`the format 50 loader cannot yet tell the class ${key} of ${label}`, document, place.at);
        for (const payload of state.payload()) {
          if (payload.kind === "string") continue;
          if (payload.kind === "list") {
            // An item of a class list is a string by its type.
            const elements = payload.items ?? [payload.element];
            if (elements.some(element => !kinds(element).has("string") && !kinds(element).has("unknown"))) {
              throw located(`a classifier list of ${label} requires string elements`, document, place.at);
            }
            continue;
          }
          if (payload.kind === "unknown") throw refused(`the format 50 loader cannot yet tell the classes that the class ${key} of ${label} names`, document, place.at);
          if (payload.kind !== "bag") {
            throw located(`the class ${key} of ${label} needs a string, a list of strings or a key set of classes`, document, place.at);
          }
          // The classes that the effective key set of the entry names. A
          // reference stands at the use that brings its class entry.
          const references = payload.bag;
          for (const [target, entry] of references.keys) {
            const valued = entry.states.find(reference => reference.kind === "valued");
            if (!valued) continue;
            const at = state.via ?? placeOf(valued);
            throw located(`the class ${key} of ${label} needs a string, a list of strings or a key set of classes, and ${target} has a value`, at.document ?? document, at.at ?? place.at);
          }
          if (references.open) throw refused(`the format 50 loader cannot yet tell the classes that the class ${key} of ${label} names`, document, place.at);
          for (const [target, entry] of references.keys) {
            if (!entry.states.length || supplied(target)) continue;
            const at = state.via ?? placeOf(entry.states[0]);
            throw located(`${target} has no supplier in ${names.scope}`, at.document ?? document, at.at ?? place.at);
          }
        }
      }
    }
  }

  /**
   * Whether a splat of a statement can give the key value, as the static
   * evaluator gives its source: an entry for value with some state, or keys
   * that the source does not list and that can hold values. A key set gives
   * its keys bare presence, which the string requirement checks. A tag
   * argument of an instance adds its own key, which is a tag.
   * @param {any} node
   * @param {string | undefined} document
   */
  splatMayWriteValue(node, document) {
    if (typeof node.ref === "string" && /^[A-Z_]/.test(node.ref)) return false;
    // Closed data has the exact writer of value that wins, by the runtime
    // operators. That writer waits where it reads $INPUTS or a gate.
    if (isClosedData(node)) {
      const won = this.evaluator.exactWinner(node, { self: null, document }, "value");
      if (won === WAITS) return WAITS;
      if (won !== undefined) return won !== null;
    }
    const bag = this.evaluator.bagOfValue(this.evaluator.evaluate(node, { self: null, document }));
    return !!bag.keys.get("value")?.states.length || bag.open && !bag.bare;
  }

  /**
   * The checks of the stage over the static evaluator of one invocation,
   * which give the proofs that wait for it.
   * @param {StaticEvaluator} evaluator
   * @returns {StageCheck}
   */
  specialized(evaluator) {
    const out = Object.assign(Object.create(Object.getPrototypeOf(this)), this);
    out.evaluator = evaluator;
    return out;
  }

  /**
   * The checks of a %features condition that need the constants of the
   * stage: the types that a constant gives an operand.
   * @param {any} condition
   * @param {string} document
   */
  featureCondition(condition, document) {
    this.walk(condition, { captures: new Map(), document }, document, [], true);
  }

  /**
   * The scope checks of the rules whose simplification needs the value of a
   * constant: an intersection or a difference with a constant operand. A
   * document alone defers them (validate.js, emptyOperation50). The stage
   * runs them again with the final values, so that an empty constant
   * removes the reads of the other operands (docs/engine.md §3.6). A value
   * that the loader cannot know, such as one with gates, counts as not
   * empty. If the check then fails, the loader refuses the form precisely.
   * @param {{rule: any, document: string}[]} rules
   */
  constantScopes(rules) {
    for (const { rule, document } of rules) {
      if (rule.instance || rule.params || !rule.alternatives?.length || !waitsForConstant(rule)) continue;
      /** @type {string[]} */
      const unknown = [];
      const emptiness = (/** @type {any} */ node) => {
        const keys = this.knownKeys(node, null);
        if (keys === null) unknown.push(node.const);
        return keys !== null && keys.size === 0;
      };
      const fail = documentFault50(document);
      const locate = withOwner50(rule, fail, rule, "rules");
      const none = () => {};
      try {
        withConstantEmptiness50(emptiness, () => {
          const slots = rule.alternatives.map((/** @type {any} */ alternative) => captureSlots50(alternative.expr));
          for (const [index, alternative] of rule.alternatives.entries()) validateDefinitionExpansion50(rule, alternative, slots[index], locate, none, none);
          validateDefinitionConditions50(rule, slots, locate, none);
        });
      } catch (error) {
        if (!(error instanceof GencmuError) || !unknown.length) throw error;
        const where = /** @type {any} */ (error).where ?? {};
        throw refused(`the format 50 loader cannot yet decide whether $${unknown[0]} is empty, which decides the scope of this read: ${error.message.replace(/^.*?:\d+:\d+: /, "")}`,
          document, where.line !== undefined ? [where.line, where.column] : rule.at);
      }
    }
  }

  /**
   * Whether simplification with the final values of the constants empties
   * a set operation, so that it reads none of its operands
   * (validate.js, emptyOperation50). A value that the loader cannot know
   * counts as not empty.
   * @param {any} node
   */
  emptied(node) {
    if (!Array.isArray(node?.intersection) && !Array.isArray(node?.difference)) return false;
    const emptiness = (/** @type {any} */ operand) => this.knownKeys(operand, null)?.size === 0;
    return withConstantEmptiness50(emptiness, () => emptyOperation50(node)) === "empty";
  }

  /**
   * The keys of a key set that the loader knows without the input or the
   * features, as the static evaluator gives them: a bag that holds each of
   * its keys on every route and no other key. Null for any other value.
   * @param {any} node
   * @param {{name: string, index: number} | null} self the constant version that holds the node
   * @returns {Set<string> | null}
   */
  knownKeys(node, self) {
    const value = this.evaluator.evaluate(node, { self });
    if (value.length !== 1 || value[0].kind !== "bag") return null;
    const keys = definiteKeys(value[0].bag);
    return keys ? new Set(keys) : null;
  }

  /**
   * The resolved depth of each pattern of the stage: in each version of a
   * constant, and in each clause of a rule (docs/engine.md, "Depth limits"). Each
   * pattern expression adds one level before its pattern, adjacent unions
   * and intersections flatten, and a bound constant gives its pattern
   * without another level. A redefinition reads the version before it.
   * @param {{rule: any, document: string}[]} rules
   */
  patternDepths(rules) {
    for (const [name, versions] of this.constants) {
      versions.forEach((/** @type {any} */ version, /** @type {number} */ index) => {
        // Only a pattern or a set of patterns has a resolved depth.
        const value = version.record.value;
        if (!(value?.pattern !== undefined || isPatternSet(value))) return;
        const at = this.resolvedDepthProblem(value, { name, index });
        if (at !== null) throw located("a resolved pattern is nested more than 256 deep", version.document, at ?? version.record.at);
      });
    }
    for (const { rule, document } of rules) {
      /** @type {any[]} */
      const pending = [[rule.conditions, rule.term, ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term),
        (rule.emit?.items ?? []).map((/** @type {any} */ item) => [item.guard, item.term])]];
      while (pending.length) {
        const node = pending.pop();
        if (!node || typeof node !== "object") continue;
        if (Array.isArray(node)) {
          for (const item of node) pending.push(item);
          continue;
        }
        if ((node.op === "≅" || node.op === "≇") && node.right) {
          const at = this.resolvedDepthProblem(node.right, null);
          if (at !== null) throw located("a resolved pattern is nested more than 256 deep", document, at ?? node.at);
          continue;
        }
        for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
      }
    }
  }

  /**
   * The place of the first reference past the depth limit in a pattern
   * term, undefined for a fault with no reference, or null for none.
   * @param {any} term
   * @param {{name: string, index: number} | null} self the constant version that holds the term
   * @returns {any}
   */
  resolvedDepthProblem(term, self) {
    const all = { any: true, children: [{ siblings: true }] };
    const empty = { difference: [all, all] };
    /** @type {{node: any, depth: number, parent: string, term: boolean, at: any, self: any}[]} */
    const pending = [{ node: term, depth: 1, parent: "", term: true, at: undefined, self }];
    /** @type {WeakMap<object, Map<string, number>>} */
    const seen = new WeakMap();
    while (pending.length) {
      const entry = /** @type {any} */ (pending.pop());
      const { node, depth, parent, at } = entry;
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (let index = node.length - 1; index >= 0; index--) pending.push({ ...entry, node: node[index] });
        continue;
      }
      const name = entry.term ? node.const : node.constant;
      if (typeof name === "string") {
        const found = this.evaluator.follow(name, entry.self);
        if (!found || found.cyclic) continue;
        const value = found.value;
        const next = found.site;
        if (value.pattern !== undefined) pending.push({ ...entry, node: value.pattern, term: false, at: at ?? node.at, self: next });
        else if (value.emptySet || value.union || value.intersection || value.difference) pending.push({ ...entry, node: value, term: true, at: at ?? node.at, self: next });
        else if (depth > 256) return at ?? node.at;
        continue;
      }
      if (entry.term && node.emptySet) {
        pending.push({ ...entry, node: empty, term: false });
        continue;
      }
      if (entry.term && node.pattern !== undefined) {
        pending.push({ ...entry, node: node.pattern, term: false });
        continue;
      }
      const operation = ["union", "intersection", "difference"].find(key => Array.isArray(node[key]));
      const flat = operation !== undefined && operation !== "difference" && operation === parent;
      if (!flat && depth > 256) return at;
      let visits = seen.get(node);
      if (!visits) seen.set(node, visits = new Map());
      const context = `${entry.term}:${parent}:${entry.self?.name ?? ""}:${entry.self?.index ?? ""}`;
      if ((visits.get(context) ?? -1) >= depth) continue;
      visits.set(context, depth);
      if (operation) pending.push({ ...entry, node: node[operation], depth: depth + (flat ? 0 : 1), parent: operation });
      else if (!entry.term) pending.push({ ...entry, node: node.path ? [node.pattern] : patternParts(node), depth: depth + 1, parent: "" });
    }
    return null;
  }

  // $OUTPUTS is a key set of bare members (docs/engine.md, "Stages").
  // Publication reads the final version, so the check reads it, by its
  // exact value in the stitched stage. A member that its value gives fails
  // at the writer that wins. Where that writer depends on $INPUTS or a
  // gate, the stage checks the member at the invocation, before
  // recognition. Earlier versions get the ordinary checks of their
  // expressions, and a use of one meets the needs of that use. Where the
  // evaluator cannot tell whether a member is valued, the loader refuses
  // the form precisely.
  outputs() {
    const versions = this.constants.get("OUTPUTS") ?? [];
    if (!versions.length) return;
    const index = versions.length - 1;
    const version = versions[index];
    const site = { name: "OUTPUTS", index };
    const written = version.record.value;
    const value = this.evaluator.versionValue(site, written, version.document);
    const notKeySet = () => located("$OUTPUTS must be a key set", version.document, version.record.at);
    if (isClosedData(written)) {
      // The keys that the symbolic value lists come first, in their order.
      const listed = value.flatMap(possibility => possibility.kind === "bag" ? [...possibility.bag.keys.keys()] : []);
      const exact = this.evaluator.exactMembers(written, { self: site, document: version.document }, listed);
      if (exact && "staged" in exact) return;
      if (exact && "other" in exact) throw notKeySet();
      if (exact && "members" in exact) {
        const winner = exact.members.find(member => member.valued);
        if (winner) throw located(`$OUTPUTS cannot give the key ${winner.key} a value`, winner.site?.document ?? version.document, winner.site?.at ?? version.record.at);
        return;
      }
    }
    const refuse = () => refused("the format 50 loader cannot yet tell whether this gives the output mask a valued entry", version.document, version.record.at);
    for (const possibility of value) {
      if (deferred(possibility)) continue;
      if (possibility.kind === "unknown") throw refuse();
      if (possibility.kind !== "bag") throw notKeySet();
      const bag = possibility.bag;
      for (const [key, known] of bag.keys) {
        const winner = known.states.find(state => state.kind === "valued");
        if (winner) throw located(`$OUTPUTS cannot give the key ${key} a value`, winner.document ?? version.document, winner.at ?? version.record.at);
        if (known.states.some(state => state.kind === "unknown")) throw refuse();
      }
      if (bag.open && !bag.bare) throw refuse();
    }
  }
}

/**
 * Whether a version of the stage defaults constructs rule nodes: the final
 * version, and each earlier version that a constructing version reads
 * through its own name, which selects the version before it.
 * @param {{record: any}[]} versions
 * @param {number} index
 */
function constructs(versions, index) {
  for (let at = versions.length - 1; at > index; at--) {
    if (!readsOrCalls(versions[at].record.value, "DEFAULTS")) return false;
  }
  return true;
}

/** The bag of a capture that binds an input token: a literal, a range, a wildcard or a tag test. */
const TOKEN_CAPTURE = "\u0000token";

/**
 * Whether a symbol matches one input token.
 * @param {any} node
 */
function isTokenForm(node) {
  return node.literal !== undefined || node.range !== undefined || node.wildcard !== undefined || typeof node.ref === "string" && /^[A-Z_]/.test(node.ref);
}

/**
 * How messages name the table of a receiver of .classify: its name, and the
 * scope of its vocabulary.
 * @param {any} receiver
 * @returns {{name: string, scope: string}}
 */
function tableLabel(receiver) {
  if (receiver.const !== undefined) return { name: `$${receiver.const}`, scope: `any version of the classifier $${receiver.const}` };
  const name = receiver.apply !== undefined ? `$${receiver.apply}(…)`
    : receiver.property !== undefined && receiver.receiver?.const !== undefined ? `$${receiver.receiver.const}'${receiver.property}` : "a computed table";
  return { name, scope: name.startsWith("$") ? `the classifier ${name}` : name };
}

/**
 * A proof that can wait for the invocation: true where it holds, false
 * where it fails, and WAITS where it reads $INPUTS or a gate.
 * @typedef {boolean | typeof WAITS} Proof
 */

/**
 * The conjunction of proofs. The phase of a proof follows its written
 * dependencies, before any simplification, so a part that waits makes the
 * whole wait, even beside a part that fails (docs/engine.md, "Static
 * evaluation"). Otherwise a part that fails makes the whole fail.
 * @param {Proof[]} proofs
 * @returns {Proof}
 */
function allProofs(proofs) {
  if (proofs.includes(WAITS)) return WAITS;
  return !proofs.includes(false);
}

/**
 * The disjunction of proofs: WAITS where one waits, as for the
 * conjunction, and otherwise whether one holds.
 * @param {Proof[]} proofs
 * @returns {Proof}
 */
function anyProof(proofs) {
  if (proofs.includes(WAITS)) return WAITS;
  return proofs.includes(true);
}

/**
 * The possibility of a value that a type name of a bag type stands for.
 * @param {string} type
 * @returns {import("./static.js").Possibility}
 */
function typePossibility(type) {
  if (type === "list") return { kind: "list", items: null, element: [{ kind: "unknown", reason: "element" }] };
  if (type === "bag") return { kind: "bag", bag: openBag() };
  if (type === "node") return { kind: "node", bag: () => openBag() };
  if (["string", "number", "truth", "span", "forest"].includes(type)) return /** @type {any} */ ({ kind: type });
  if (type === "pattern") return { kind: "pattern", meaning: null };
  return { kind: "unknown", reason: type };
}

/**
 * The bag type of a static bag: for each key, its states and the kinds of
 * its payloads.
 * @param {import("./static.js").StaticBag} bag
 * @returns {RuleBag}
 */
function toRuleBag(bag) {
  /** @type {RuleBag} */
  const out = { keys: new Map(), open: bag.open, held: new Map(), ranges: new Map(), reached: true };
  for (const [key, known] of bag.keys) {
    /** @type {Set<string>} */
    const states = new Set();
    if (known.absent || !known.states.length) states.add("absent");
    for (const state of known.states) {
      if (state.kind === "bare") states.add("bare");
      else if (state.kind === "unknown" || !state.payload) states.add("unknown");
      else {
        const payload = state.payload();
        for (const kind of kinds(payload)) states.add(kind);
        // A payload bag keeps whether it can hold an engine membership
        // without evidence, which a splat of the payload installs.
        for (const possibility of payload) {
          const level = possibility.kind === "bag" ? evidenceLevel(possibility.bag) : NONE;
          if (level > (out.held.get(key) ?? NONE)) out.held.set(key, level);
        }
        // A stored number keeps the least interval of its writers.
        const range = payload.some(possibility => possibility.kind === "number") ? rangeOf(payload.filter(possibility => possibility.kind === "number")) : null;
        if (range) {
          const known = out.ranges.get(key);
          out.ranges.set(key, known ? [Math.min(known[0], range[0]), Math.max(known[1], range[1])] : range);
        }
      }
    }
    out.keys.set(key, states);
  }
  return out;
}

/** The most passes of the fixed point of the rule bags of a stage. */
const PASS_LIMIT = 4096;

/**
 * Whether a bag can hold an engine membership without evidence: HELD where
 * a listed engine key lacks it or the remainder can, UNTOLD where the
 * loader cannot tell, else NONE.
 * @param {import("./static.js").StaticBag} bag
 * @returns {import("./static.js").Permission}
 */
function evidenceLevel(bag) {
  for (const [key, known] of bag.keys) if (key.startsWith("_") && known.states.some(state => state.unevidenced)) return HELD;
  return bag.open ? bag.permission : NONE;
}

/**
 * The static bag that a bag type stands for.
 * @param {RuleBag} bag
 * @returns {import("./static.js").StaticBag}
 */
function fromRuleBag(bag) {
  const out = emptyBag();
  out.open = bag.open;
  for (const [key, types] of bag.keys) {
    /** @type {import("./static.js").KeyState[]} */
    const states = [];
    for (const type of types) {
      if (type === "absent") continue;
      if (type === "bare") states.push({ kind: "bare", document: undefined, at: undefined });
      else if (type === "unknown") states.push({ kind: "unknown", document: undefined, at: undefined });
      else {
        const level = bag.held.get(key) ?? NONE;
        // A stored number has the interval of its writers, or no value yet.
        const number = type === "number" ? { kind: /** @type {const} */ ("number"), range: bag.ranges?.get(key) ?? null } : null;
        states.push({ kind: "valued", payload: () => [number ?? (type === "bag" && level !== NONE ? { kind: "bag", bag: openBag(level) } : typePossibility(type))], document: undefined, at: undefined });
      }
    }
    out.keys.set(key, { states, absent: types.has("absent") });
  }
  return out;
}

/**
 * Whether an expression reads a name of a constant or a function.
 * @param {any} node
 * @returns {boolean}
 */
function mentionsName(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(mentionsName);
  if (typeof node.const === "string" || typeof node.apply === "string") return true;
  return Object.entries(node).some(([key, value]) => key !== "at" && value && typeof value === "object" && mentionsName(value));
}

/**
 * Refuses a read of a capture that the alternatives bind as one node and as
 * a list, other than its presence: the name in a truth position, or the
 * receiver of .present or .absent.
 * @param {any} clause
 * @param {Set<string>} mixed
 * @param {any} document
 */
function mixedReads(clause, mixed, document) {
  /** @type {[any, boolean][]} */
  const pending = [[clause, true]];
  while (pending.length) {
    const [node, truth] = /** @type {[any, boolean]} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push([item, false]);
      continue;
    }
    if (node.lambda !== undefined && mixed.has(node.lambda)) continue;
    if (typeof node.capture === "string" && mixed.has(node.capture) && !truth) {
      throw located("the alternatives bind $" + node.capture + " as one node and as a list, so a shared clause can test only its presence", document, node.at ?? clause.at);
    }
    if ((node.method === "present" || node.method === "absent") && node.receiver?.capture !== undefined && mixed.has(node.receiver.capture)) continue;
    if (node.not !== undefined) pending.push([node.not, truth]);
    else if (Array.isArray(node.all) || Array.isArray(node.any)) for (const item of node.all ?? node.any) pending.push([item, truth]);
    else if (node.if !== undefined) {
      pending.push([node.if, truth]);
      pending.push([node.then, truth]);
      if (node.else !== undefined) pending.push([node.else, truth]);
    } else {
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push([value, false]);
    }
  }
}

/**
 * Whether an elidable optional gives its omitted leaf a value: a written
 * nonempty default, or a positive value test on its head.
 * @param {any} node
 */
function elidableDefault(node) {
  if (node.default !== undefined) return node.default.string !== "";
  let head = node.optional;
  while (head?.seq) head = head.seq[0];
  while (head && (head.capture !== undefined && head.expr || head.primary)) head = head.expr ?? head.primary;
  for (let test = head; test?.test !== undefined; test = test.expr) {
    if (test.test === "=" && test.value?.string !== "") return true;
  }
  return false;
}

/**
 * Whether a body is one plain symbol, or a choice of plain symbols, whose
 * one child gives its bag (docs/notation.md, "Rule bags").
 * @param {any} node
 * @returns {boolean}
 */
function plainSymbol(node) {
  if (node.capture !== undefined && node.expr) return plainSymbol(node.expr);
  if (node.test !== undefined) return plainSymbol(node.expr);
  if (node.choice) return node.choice.every(plainSymbol);
  return node.ref !== undefined || node.literal !== undefined || Boolean(node.range) || Boolean(node.wildcard) ||
    Boolean(node.splice) || node.call !== undefined;
}


/**
 * The sources of the splats and copies of the entries of a bag.
 * @param {any[]} bag
 * @returns {any[]}
 */
function splatSources(bag) {
  return bag.filter(entry => entry.kind === "splat" || entry.kind === "copy").map(entry => entry.value ?? entry.source);
}

/**
 * Whether an entry of a bag can write the key value.
 * @param {any} entry
 */
function writesValue(entry) {
  return entry.kind === "write" && entry.keys.includes("value") || entry.kind === "delete" && entry.key === "value" ||
    entry.kind === "copy" && entry.key === "value" || entry.kind === "splat";
}

/**
 * Whether an operand reads a value that only the stage knows: a constant, a
 * call of a function or a payload of a captured node, at any depth.
 * @param {any} node
 * @returns {boolean}
 */
function readsStageValue(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(readsStageValue);
  if (node.const !== undefined || node.apply !== undefined) return true;
  if (node.property !== undefined && node.receiver?.capture !== undefined) return true;
  return Object.entries(node).some(([key, value]) => key !== "at" && value && typeof value === "object" && readsStageValue(value));
}

/**
 * Whether a payload is a bag, a key set or a list, which can hold keys.
 * @param {any} value
 */
function bagLike(value) {
  return Boolean(value && typeof value === "object" && (value.bag || value.const !== undefined || value.union || value.list ||
    value.tag !== undefined || value.intersection || value.difference || value.apply !== undefined));
}

/**
 * Whether a value takes its keys from a node: a capture, $, the item of a
 * predicate, or a key set or a selection of one of these.
 * @param {any} node
 * @returns {boolean}
 */
function fromNode(node) {
  if (!node || typeof node !== "object") return false;
  if (node.capture !== undefined || node.item) return true;
  // The roots of a forest are nodes that recognition makes from the input.
  if (node.method === "parse" || node.method === "error-free") return true;
  // A list of nodes, mapped to their key sets, and the union of such a list.
  // The mapped expression reads the item without a receiver.
  if (node.map !== undefined) {
    const by = node.by;
    return fromNode(node.map) && (by === undefined || by.item === true || fromNode(by) ||
      by.receiver === undefined && ["select", "keys", "flags", "classes", "tags"].includes(by.method));
  }
  // A span of a node, a token of it, and a property of a node.
  if (["span", "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens"].includes(node.method)) return fromNode(node.receiver);
  if (node.property !== undefined) return fromNode(node.receiver);
  if (["select", "keys", "flags", "classes", "tags", "union"].includes(node.method)) return fromNode(node.receiver);
  return false;
}

/** The boundary methods of a neighbor guard. */
const BOUNDARY = new Set(["followed-by", "preceded-by"]);

/**
 * Checks the form of a guard of a rule term that tests a neighbor: one
 * boundary atom on $, with optional negation (docs/engine.md, "Neighbor
 * guards").
 * @param {any} guard
 * @param {any} document
 */
function neighborGuard(guard, document) {
  /** @param {any} node @returns {boolean} */
  const mentions = node => !!node && typeof node === "object" &&
    (BOUNDARY.has(node.method) || Object.values(node).some(value => value && typeof value === "object" && mentions(value)));
  if (!mentions(guard)) return;
  const atom = guard.not ?? guard;
  if (BOUNDARY.has(atom.method)) {
    if (atom.receiver?.capture !== "") throw located("a neighbor guard in a term tests $ itself", document, atom.at ?? guard.at);
    return;
  }
  throw located("a neighbor guard in a term uses one boundary atom on $, with optional negation", document, atom.at ?? guard.at);
}

/**
 * The uses that a compound binding cannot have (docs/notation.md, "Captures"): the part of
 * a braced item, and an operand of node equality, also through the item of
 * a predicate or a map over such bindings. A name that any route of the
 * rule binds as a compound binding counts. A pattern can read the binding
 * on the left of a comparison, but not the item of a predicate yet. Around
 * a ranked choice, a condition reads only what the options share.
 * @param {any} rule
 * @param {string} document
 * @param {StaticEvaluator} evaluator the static evaluator of the stage
 */
function compoundUses(rule, document, evaluator) {
  /** @type {Set<string>} */
  const names = new Set();
  /** @param {any} node */
  const collect = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(collect);
    if (isCompoundCapture50(node)) names.add(node.capture);
    for (const value of Object.values(node)) if (value && typeof value === "object") collect(value);
  };
  for (const alternative of rule.alternatives ?? []) collect(alternative.expr);
  if (!names.size) return;
  for (const item of rule.emit?.items ?? []) {
    if (item.term !== undefined && names.has(item.capture)) {
      throw located(`a braced item cannot take the compound binding $${item.capture} as its part`, document, item.at);
    }
  }
  // Whether an operand denotes a compound binding, with the binders and
  // the implicit item that range over such bindings.
  /** @param {any} node @param {Set<string>} scope @param {boolean} item */
  const compound = (node, scope, item) => node?.item ? item : typeof node?.capture === "string" && scope.has(node.capture);
  /** @type {Set<string>} the versions of functions whose bodies the walk is in */
  const inlined = new Set();
  /**
   * @param {any} node @param {Set<string>} scope @param {boolean} item @param {any} [site] the call that holds the body, if any
   * @param {VersionSite | null} [self] the version of a function whose body the walk reads
   */
  const walk = (node, scope, item, site, self = null) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(each => walk(each, scope, item, site, self));
    // A call compares what the body of its function compares, with its
    // binder bound to the argument. A fault in the body stands at the call.
    const called = typeof node.apply === "string" ? evaluator.calledBody(node, { self }) : null;
    if (called && !inlined.has(called.key)) {
      inlined.add(called.key);
      walk(called.body, scope, item, site ?? node.at, called.site);
      inlined.delete(called.key);
    }
    const at = site ?? node.at;
    if ((node.op === "≅" || node.op === "≇") && (compound(node.left, scope, item) || compound(node.right, scope, item))) {
      const side = compound(node.left, scope, item) ? node.left : node.right;
      const shown = side.item ? "an item that is a compound binding" : `the compound binding $${side.capture}`;
      // A pattern reads the anonymous structure of the binding.
      const pattern = node.right?.pattern !== undefined || node.right?.const !== undefined || isPatternSet(node.right);
      if (!pattern || side !== node.left) throw located(`node equality cannot compare ${shown}`, document, at);
      if (side.item) throw refused(`the format 50 engine cannot yet compare ${shown} with a pattern`, document, at);
      // The recognizer cannot yet match a list of the children of a
      // compound binding. The check reads the pattern that the operand
      // means, through constants and sets of patterns. A pattern that a
      // parameter supplies is not known until an instance binds it.
      if (JSON.stringify(node.right).includes('"param"')) {
        throw refused(`the format 50 recognizer cannot yet compare ${shown} with a pattern that a parameter supplies`, document, at);
      }
      const meaning = evaluator.meaning(node.right, { self });
      if (JSON.stringify(meaning).includes('"children":')) {
        throw refused(`the format 50 recognizer cannot yet compare ${shown} with a pattern that lists children`, document, at);
      }
      // A pattern that the loader cannot resolve gives no proof that it
      // lists no children.
      if (readsUnresolved(meaning)) {
        throw refused(`the format 50 recognizer cannot yet compare ${shown} with a pattern that the loader cannot resolve`, document, at);
      }
      return;
    }
    // The restoration of a compound binding needs the close observations
    // of its operand, which the recognizer does not yet keep.
    if ((node.method === "without-elision" || node.method === "without-elision-except") && compound(node.receiver, scope, item)) {
      const shown = node.receiver.item ? "an item that is a compound binding" : `the compound binding $${node.receiver.capture}`;
      throw refused(`the format 50 engine cannot yet restore ${shown}`, document, node.at);
    }
    // A predicate or a map over compound bindings binds its item to one.
    const over = node.method === "all" || node.method === "any" ? node.receiver : node.map;
    const fn = node.method === "all" || node.method === "any" ? node.args?.[0] : node.by;
    const ranges = !!over && (compound(over, scope, item) || Array.isArray(over.list) && over.list.some((/** @type {any} */ entry) => compound(entry.value, scope, item)));
    if (ranges && fn?.lambda !== undefined) {
      walk(over, scope, item, site, self);
      walk(fn.body, fn.lambda ? new Set([...scope, fn.lambda]) : scope, true, site, self);
      return;
    }
    if (node.lambda !== undefined) {
      walk(node.body, node.lambda ? new Set([...scope].filter(name => name !== node.lambda)) : scope, false, site, self);
      return;
    }
    for (const value of Object.values(node)) if (value && typeof value === "object") walk(value, scope, item, site, self);
  };
  walk([rule.term, ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term), rule.conditions,
    rule.error, rule.warning, (rule.emit?.items ?? []).map((/** @type {any} */ entry) => [entry.guard, entry.term])], names, false);
  // A compound binding that holds a ranked choice exports only what its
  // options share during recognition (docs/notation.md, "Ranked choices"): its presence, its span
  // and its certified value. A condition reads nothing else of it, also
  // through the item of a predicate over such bindings.
  /** @type {Set<string>} */
  const ranked = new Set();
  /** @param {any} node @returns {boolean} */
  const holdsRanked = node => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(holdsRanked);
    if (Array.isArray(node.ranked)) return true;
    return Object.values(node).some(value => !!value && typeof value === "object" && holdsRanked(value));
  };
  /** @param {any} node */
  const rankedLabels = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(rankedLabels);
    if (isCompoundCapture50(node) && holdsRanked(node.expr)) ranked.add(node.capture);
    for (const value of Object.values(node)) if (value && typeof value === "object") rankedLabels(value);
  };
  for (const alternative of rule.alternatives ?? []) rankedLabels(alternative.expr);
  if (!ranked.size) return;
  // The versions of function constants that the walk is inside.
  /** @type {Set<string>} */
  const entered = new Set();
  /**
   * @param {any} node @param {Set<string>} scope @param {boolean} item @param {any} parent
   * @param {VersionSite | null} [self] the version of a function whose body the walk reads
   */
  const early = (node, scope, item, parent, self = null) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(each => early(each, scope, item, parent, self));
    const bound = node.item ? item : typeof node.capture === "string" && !node.expr && scope.has(node.capture);
    if (bound) {
      // A function constant reads its argument as its body reads its
      // parameter.
      const fn = parent?.apply !== undefined && parent.arg === node ? evaluator.follow(parent.apply, self) : undefined;
      if (fn && !fn.cyclic && fn.value?.lambda && !entered.has(versionKey(fn.site))) {
        entered.add(versionKey(fn.site));
        early(fn.value.body, new Set([fn.value.lambda]), false, null, fn.site);
        entered.delete(versionKey(fn.site));
        return;
      }
      // A pattern sees one seal at the ranked choice, so it reads only what
      // the options share.
      const shared = parent === null || parent.not !== undefined || Array.isArray(parent.all) || Array.isArray(parent.any) ||
        parent.if !== undefined || parent.property === "value" || COMMON_READS.has(parent.method) ||
        (parent.op === "≅" || parent.op === "≇") && parent.left === node;
      if (!shared) {
        const shown = node.item ? "an item that is a compound binding" : `the compound binding $${node.capture}`;
        throw located(`a condition cannot read ${shown} beyond what the options of its ranked choice share`, document, parent.at ?? node.at);
      }
      return;
    }
    const over = node.method === "all" || node.method === "any" ? node.receiver : node.map;
    const fn = node.method === "all" || node.method === "any" ? node.args?.[0] : node.by;
    if (over && fn?.lambda !== undefined && compound(over, scope, item)) {
      early(fn.body, fn.lambda ? new Set([...scope, fn.lambda]) : scope, true, null, self);
      return;
    }
    for (const value of Object.values(node)) if (value && typeof value === "object") early(value, scope, item, node, self);
  };
  for (const condition of rule.conditions ?? []) early(condition, ranked, false, null);
}

// The reads of a compound binding that do not tell the options of a ranked
// choice apart: its presence and the reads of its span.
const COMMON_READS = new Set(["present", "span", "following-tokens", "preceding-tokens", "onward", "first-token", "last-token",
  "tokens-after-first", "starts-input", "ends-input", "followed-by", "preceded-by", "source-text", "decomposed-source-text"]);

/**
 * @typedef {{keys: Map<string, Set<string>>, open: boolean, held: Map<string, import("./static.js").Permission>, ranges: Map<string, import("./static.js").Range>, reached: boolean}} RuleBag
 * The type of a bag: for each key, its possible states and payload types.
 */

// The rules that each capture of a body can bind. A capture of a token,
// a call or a parameter names that symbol, which has an open bag.
/**
 * @param {any} node
 * @param {Map<string, Set<string>>} into
 */
function captureRuleSets(node, into) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) captureRuleSets(item, into);
    return;
  }
  if (node.capture !== undefined && node.expr) {
    let base = node.expr;
    while (base.test !== undefined || base.primary) base = base.expr ?? base.primary;
    const name = typeof base.ref === "string" && /^[a-z]/.test(base.ref) ? base.ref : isTokenForm(base) ? TOKEN_CAPTURE : "\u0000open";
    if (!into.has(node.capture)) into.set(node.capture, new Set());
    into.get(node.capture)?.add(name);
  }
  for (const value of Object.values(node)) if (value && typeof value === "object") captureRuleSets(value, into);
}

// The symbols that the primaries of an alternative mark. A choice can mark
// one on each route.
/** @param {any} node @param {any[]} [into] @returns {any[]} */
function primarySymbols(node, into = []) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) primarySymbols(item, into);
    return into;
  }
  if (node.primary) {
    let base = node.primary;
    while (base.capture !== undefined && base.expr || base.test !== undefined) base = base.expr;
    into.push(base);
    return into;
  }
  for (const value of Object.values(node)) if (value && typeof value === "object") primarySymbols(value, into);
  return into;
}

// The plain symbols that supply the bag of an alternative where neither
// term stands (notation, "Rule bags"): one plain mandatory symbol, or one
// on each route of an unranked choice. Null where the alternative has no
// such symbol, and undefined where this check cannot tell.
/** @param {any} node @returns {any[] | null | undefined} */
function soleSymbols(node) {
  let base = node;
  while (base && (base.capture !== undefined && base.expr || base.test !== undefined)) base = base.expr;
  if (!base || base.seq || base.and || base.optional || base.repeat || base.ranked || base.empty) return null;
  if (base.choice) {
    const routes = base.choice.map(soleSymbols);
    return routes.every((/** @type {any} */ route) => Array.isArray(route)) ? routes.flat() : undefined;
  }
  return base.ref !== undefined || base.call !== undefined || base.literal !== undefined || base.splice !== undefined ||
    base.range !== undefined || base.wildcard || base.param !== undefined ? [base] : undefined;
}

// The name of the termless rule that a compound binding stands for in the
// value certificate.
const COMPOUND_PREFIX = "\u0000compound:";
/** @param {string} rule @param {string} capture */
const compoundKey = (rule, capture) => `${COMPOUND_PREFIX}${rule}:${capture}`;

/**
 * The rule that each capture binds. A compound binding stands for its
 * termless rule, where the owner is known.
 * @param {any} node
 * @param {any} symbols
 * @param {string} [owner]
 */
function collectRuleCaptures(node, symbols, owner) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach(item => collectRuleCaptures(item, symbols, owner));
  if (owner !== undefined && isCompoundCapture50(node)) symbols.set(node.capture, compoundKey(owner, node.capture));
  else if (node.capture !== undefined && node.expr) {
    let base = node.expr;
    while (base.test !== undefined || base.primary) base = base.expr ?? base.primary;
    if (base.ref !== undefined && /^[a-z]/.test(base.ref)) symbols.set(node.capture, base.ref);
  }
  for (const value of Object.values(node)) if (value && typeof value === "object") collectRuleCaptures(value, symbols, owner);
}

// The comparisons whose operand types the stage checks.
const COMPARED = new Set(["=", "≠", "∈", "∉", "⊆", "⊈"]);

/**
 * The fault of a comparison whose operand types are known, with the
 * messages of the closed check (validate.js), or undefined.
 * @param {string} op
 * @param {Set<string>} left
 * @param {Set<string>} right
 */
function comparisonFault(op, left, right) {
  // Each combination of the known types of the operands must fit the
  // signature (docs/engine.md, "Static evaluation"): one type that fits and another
  // that does not is a fault. An unknown type takes no part.
  /** @param {Set<string>} types */
  const known = types => [...types].filter(type => type !== "unknown").map(type => type === "span" ? "string" : type);
  const [a, b] = [known(left), known(right)];
  if (op === "=" || op === "≠") {
    const comparable = new Set(["string", "number", "truth", "bag"]);
    if (a.some(x => b.some(y => x !== y || !comparable.has(x)))) return `${op} requires comparable operands of one type`;
  }
  if (op === "∈" || op === "∉") {
    if (b.some(type => type !== "list")) return `${op} requires a list on its right`;
    if (a.some(type => type !== "string" && type !== "number")) return `${op} requires compatible operands`;
  }
  if ((op === "⊆" || op === "⊈") && [...a, ...b].some(type => type !== "bag")) return `${op} requires key sets`;
  if (["<", "≤", ">", "≥", "+"].includes(op) && [...a, ...b].some(type => type !== "number")) return `${op} requires number operands`;
  return undefined;
}

// The methods that read the bag of a node, not its place.
const BAG_READS = new Set(["keys", "flags", "classes", "select", "has", "has-value"]);

/**
 * @typedef {import("./versions.js").VersionSite} VersionSite
 */

// A term builds the bag of `$`, so it cannot read that bag (docs/notation.md, "Rule bags"). Its
// place, span and children stay readable. A function binder named `$`
// does not exist, so every bare `$` in a term is the rule occurrence.
// The check reads the meaning of each operand: a constant, a pattern
// constant and a set of patterns by their values, and a call of a function
// by its body, with its binder bound to the argument. A read in the body
// stands at the call.
/**
 * @param {any} term
 * @param {any} document
 * @param {string} rule the name of the rule or template that holds the term
 * @param {StaticEvaluator} evaluator the static evaluator of the stage
 */
function ownBagReads(term, document, rule, evaluator) {
  /**
   * Whether a pattern tests the keys of the root node itself: a test of
   * keys at the root, in any operand of a set of patterns, on an atom that
   * names the rule or its template. A test of a terminal or of another
   * rule follows a child, whose bag is finished. A value test reads the
   * join of the input, not the bag.
   * @param {any} pattern
   * @returns {boolean}
   */
  const rootReadsBag = pattern => {
    if (!pattern || typeof pattern !== "object") return false;
    if (pattern.pattern !== undefined) return rootReadsBag(pattern.pattern);
    for (const field of ["union", "intersection", "difference", "choice"]) {
      if (Array.isArray(pattern[field])) return pattern[field].some(rootReadsBag);
    }
    if (pattern.test === "tags") {
      let base = pattern.expr;
      while (base && base.test !== undefined) base = base.expr;
      return base?.name === rule || base?.call === rule || rootReadsBag(pattern.expr);
    }
    return pattern.test !== undefined && rootReadsBag(pattern.expr);
  };
  /** @type {Set<string>} the versions of functions whose bodies the walk is in */
  const inlined = new Set();
  /**
   * @param {any} node @param {any} [site] the call that holds the body, if any
   * @param {VersionSite | null} [self] the version of a function whose body the walk reads
   */
  const visit = (node, site, self = null) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(item => visit(item, site, self));
    const at = site ?? node.at;
    const own = node.receiver?.capture === "" && !node.receiver.expr;
    if (own && (node.property !== undefined || BAG_READS.has(node.method))) {
      throw located("a term cannot read the bag of $, which the term builds", document, at);
    }
    if (node.kind === "splat" && node.value?.capture === "") throw located("a term cannot read the bag of $, which the term builds", document, at);
    if (node.kind === "copy" && node.source?.capture === "") throw located("a term cannot read the bag of $, which the term builds", document, at);
    // A comparison of $ with a pattern that tests the keys of the root
    // itself reads the bag too, whatever an operand beside it decides.
    if ((node.op === "≅" || node.op === "≇") && node.left?.capture === "" && !node.left.expr) {
      const meaning = evaluator.meaning(node.right, { self });
      if (rootReadsBag(meaning)) throw located("a term cannot read the bag of $, which the term builds", document, at);
      // A pattern that the loader cannot resolve gives no proof that it
      // reads no bag of $.
      if (readsUnresolved(meaning)) throw refused("the format 50 loader cannot yet tell whether this comparison of $ reads the bag that the term builds", document, at);
    }
    // A call reads what the body of its function reads.
    const called = typeof node.apply === "string" ? evaluator.calledBody(node, { self }) : null;
    if (called && !inlined.has(called.key)) {
      inlined.add(called.key);
      visit(called.body, at, called.site);
      inlined.delete(called.key);
    }
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") visit(value, site, self);
  };
  visit(term);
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

/**
 * The covers of each emission list stand in the input order of their parts,
 * and no two overlap (docs/engine.md, "Emission overlap"). The check reads
 * the definitions that run: each rule and each instance, with the actual
 * arguments of its call in place, and each alternative with the emission
 * of the record that wrote it. A part can consume input by the least fixed
 * point over these definitions. Its selection is a cover where it can hand
 * on a token that consumes input. A pair fails only where both covers have
 * such a producer. Where the check cannot tell a producer, it refuses the
 * form precisely.
 * @param {Definitions} definitions
 */
export function emissionCovers(definitions) {
  const all = definitions.definitions();
  const known = new Set(all.map(({ id }) => id));
  /** @type {Set<any>} the symbols whose definition the check cannot tell */
  const doubt = new Set();
  /** @param {any} node @returns {string | null} */
  const idOf = node => {
    const id = typeof node.call === "string" && Array.isArray(node.args) ? definitions.intern(node) : definitions.idOfName(node.ref);
    if (id === undefined || !known.has(id)) {
      doubt.add(node);
      return null;
    }
    return id;
  };
  /** @param {any} node */
  const named = node => typeof node.ref === "string" || typeof node.call === "string" && Array.isArray(node.args);
  /** @type {Set<string>} */
  const consuming = new Set();
  /** @param {any} node @returns {boolean} */
  const consumes = node => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(consumes);
    if (node.literal !== undefined || node.range !== undefined || node.wildcard !== undefined || node.remainder) return true;
    if (node.empty) return false;
    if (typeof node.ref === "string" && /^[A-Z_]/.test(node.ref)) return true;
    if (named(node)) {
      const id = idOf(node);
      return id === null || consuming.has(id);
    }
    if (node.splice !== undefined) return consumes(node.splice.ref !== undefined || node.splice.call !== undefined ? node.splice : node.splice.target ?? node.splice);
    return ["seq", "choice", "ranked", "and", "expr", "primary", "optional", "repeat", "separator"].some(key => consumes(node[key]));
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const { id } of all) {
      if (consuming.has(id) || !definitions.entries(id).some(entry => consumes(entry.alternative.expr))) continue;
      consuming.add(id);
      changed = true;
    }
  }
  // The definitions whose output holds a token that consumes input: an
  // alternative that emits its node and can consume, one with an unguarded
  // item that selects a consuming part or forwards a part that hands on
  // such a token, or one with no emission whose body can hand on such a
  // token. A leaf and an erased rule forward no token (docs/notation.md,
  // "Emission").
  /** @type {Set<string>} */
  const handing = new Set();
  /** @type {WeakMap<any, Map<string, any[]>>} */
  const occurrencesOf = new WeakMap();
  /** @param {any} alternative @param {string} name */
  const partsOf = (alternative, name) => {
    if (!occurrencesOf.has(alternative)) occurrencesOf.set(alternative, captureOccurrences(alternative.expr));
    return (occurrencesOf.get(alternative)?.get(name) ?? []).map((/** @type {any} */ place) => place.node.expr);
  };
  /** @param {any} node @returns {boolean} */
  const hands = node => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(hands);
    if (typeof node.ref === "string" && /^[A-Z_]/.test(node.ref)) return false;
    if (named(node)) {
      const id = idOf(node);
      return id === null || handing.has(id);
    }
    return ["seq", "choice", "ranked", "and", "expr", "primary", "optional", "repeat", "separator", "splice"].some(key => hands(node[key]));
  };
  /** @param {any} alternative @param {any} item @returns {boolean} */
  const itemHands = (alternative, item) => {
    if (item.insert) return false;
    if (item.capture === "") return item.term !== undefined ? consumes(alternative.expr) : hands(alternative.expr);
    const parts = partsOf(alternative, item.capture);
    return item.term !== undefined ? parts.some(consumes) : parts.some(hands);
  };
  // Only an unguarded writer is a certain producer (docs/engine.md,
  // "Emission overlap"). An item with a guard or a gate is a possible one,
  // and the stage checks the order of what it publishes.
  /** @param {import("./definitions.js").Entry} entry @returns {boolean} */
  const entryHands = ({ rule, alternative }) => {
    if (rule.erased) return false;
    if (!rule.emit) return hands(alternative.expr);
    if (!rule.emit.items.length) return consumes(alternative.expr);
    return rule.emit.items.some((/** @type {any} */ item) => !item.guard && !item.gates?.length && itemHands(alternative, item));
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const { id } of all) {
      if (handing.has(id) || !definitions.entries(id).some(entryHands)) continue;
      handing.add(id);
      changed = true;
    }
  }
  for (const { id } of all) {
    const shown = definitions.shownName(id);
    for (const { rule, alternative, document } of definitions.entries(id)) {
      const items = rule.emit?.items ?? [];
      if (items.length < 2) continue;
      // The proof holds for any number of routes, with no limit. Two
      // occurrences of captures stand on one route of one visit exactly
      // where the deepest node that holds both is no choice. There, the
      // child of that node that holds each of them gives their order, and
      // one that holds the other overlaps it. A repetition above both
      // visits them again, in any order of its visits.
      const occurrences = captureOccurrences(alternative.expr);
      const bodyConsumes = consumes(alternative.expr);
      /** @type {{item: any, whole: boolean, places: any[]}[]} */
      const covers = [];
      for (const item of items) {
        if (item.insert || item.guard || item.gates?.length) continue;
        if (item.capture === "") {
          if (item.term !== undefined && bodyConsumes) covers.push({ item, whole: true, places: [] });
          continue;
        }
        const places = (occurrences.get(item.capture) ?? []).filter(place =>
          item.term !== undefined ? consumes(place.node.expr) : hands(place.node.expr));
        if (places.length) covers.push({ item, whole: false, places });
      }
      /** @param {string} fault @param {any} item */
      const fail = (fault, item) => {
        // A fault needs an actual pair of producers. A cover whose producer
        // the check cannot tell gives no proof either way.
        if (doubt.size) {
          throw refused(`the format 50 loader cannot yet tell the producers of the emission of ${shown}`, document, item.at);
        }
        throw located(fault, document, item.at);
      };
      for (let right = 1; right < covers.length; right++) {
        for (let left = 0; left < right; left++) {
          const a = covers[left], b = covers[right];
          // A whole-node item covers every part that consumes input.
          if (a.whole || b.whole) fail(`the emission of ${shown} covers input that another of its items covers`, b.item);
          for (const pa of a.places) for (const pb of b.places) {
            const relation = occurrenceRelation(pa, pb);
            if (relation === "nested") fail(`the emission of ${shown} covers input that another of its items covers`, b.item);
            if (relation === "after") fail(`the emission of ${shown} lists its covers out of the input order of their parts`, b.item);
            if (relation === "interleaved") {
              fail(`the emission of ${shown} lists its covers out of the input order of their parts on two visits of a repetition`, b.item);
            }
          }
        }
      }
    }
  }
}

// The operand fields of a body record, in the order of the input that
// they read. A repetition reads an item before its separator.
const OCCURRENCE_FIELDS = ["seq", "and", "choice", "ranked", "expr", "primary", "optional", "repeat", "separator"];

/**
 * Each occurrence of each capture of a body, with its path from the root:
 * for each node above it, the field and the index of the child that holds
 * it.
 * @param {any} body
 * @returns {Map<string, {node: any, path: {node: any, field: string, index: number}[]}[]>}
 */
function captureOccurrences(body) {
  /** @type {Map<string, {node: any, path: {node: any, field: string, index: number}[]}[]>} */
  const places = new Map();
  /** @type {[any, {node: any, field: string, index: number}[]][]} */
  const pending = [[body, []]];
  while (pending.length) {
    const [node, path] = /** @type {[any, any[]]} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      node.forEach((item, index) => pending.push([item, [...path, { node, field: "", index }]]));
      continue;
    }
    if (node.capture !== undefined && node.expr) {
      if (!places.has(node.capture)) places.set(node.capture, []);
      /** @type {any[]} */ (places.get(node.capture)).push({ node, path });
    }
    for (const field of OCCURRENCE_FIELDS) {
      const child = node[field];
      if (child === undefined) continue;
      if (Array.isArray(child)) child.forEach((item, index) => pending.push([item, [...path, { node, field, index }]]));
      else pending.push([child, [...path, { node, field, index: 0 }]]);
    }
  }
  return places;
}

/**
 * How two occurrences of captures stand on the routes of a body: never on
 * one route ("exclusive"), one inside the other or the same ("nested"), the
 * first before the second ("before"), the first after it ("after"), or in
 * either order on two visits of a repetition ("interleaved"). A choice
 * excludes and a sequence orders only within one visit. Each pair takes
 * time linear in the depth of the body, which the depth limit bounds.
 * @param {{node: any, path: {node: any, field: string, index: number}[]}} a
 * @param {{node: any, path: {node: any, field: string, index: number}[]}} b
 * @returns {"exclusive" | "nested" | "before" | "after" | "interleaved"}
 */
function occurrenceRelation(a, b) {
  if (a.node === b.node) return "nested";
  // The paths share the nodes down to the deepest node that holds both.
  let depth = 0;
  while (depth < a.path.length && depth < b.path.length && a.path[depth].node === b.path[depth].node &&
    a.path[depth].field === b.path[depth].field && a.path[depth].index === b.path[depth].index) depth++;
  // One occurrence lies on the path of the other: it holds the other.
  if (a.path.slice(depth).some(step => step.node === b.node) || b.path.slice(depth).some(step => step.node === a.node)) return "nested";
  if (depth >= a.path.length || depth >= b.path.length) {
    // One path ends inside the operand of the other occurrence.
    return "nested";
  }
  // A repetition that holds both visits each of them again.
  const repeated = (/** @type {{field: string}} */ step) => step.field === "repeat" || step.field === "separator";
  if (a.path.slice(0, depth).some(repeated)) return "interleaved";
  const sa = a.path[depth], sb = b.path[depth];
  if (sa.node !== sb.node) return "nested";
  // An item and a separator of one repetition alternate across its visits.
  if (repeated(sa) && repeated(sb)) return "interleaved";
  const choice = sa.field === "choice" || sa.field === "ranked";
  if (choice && sb.field === sa.field) return "exclusive";
  const fa = OCCURRENCE_FIELDS.indexOf(sa.field), fb = OCCURRENCE_FIELDS.indexOf(sb.field);
  if (fa !== fb) return fa < fb ? "before" : "after";
  return sa.index < sb.index ? "before" : "after";
}

/**
 * Whether a body holds a primary outside a nested rule.
 * @param {any} node
 * @returns {boolean}
 */
function hasPrimary(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(hasPrimary);
  if (node.primary) return true;
  return ["seq", "choice", "ranked", "and", "expr", "optional", "repeat", "separator"].some(key => hasPrimary(node[key]));
}

/**
 * The body form of an actual of a call.
 * @param {any} arg
 * @returns {any}
 */
function actualBody(arg) {
  if (!arg || typeof arg !== "object") return null;
  // A refined symbol, as t(uncert<K>), supplies the value of its symbol, and
  // a parameter passed on stands for the actuals of its own template.
  if (arg.test !== undefined || arg.param !== undefined) return arg;
  if (arg.rule !== undefined) return { ref: arg.rule };
  if (arg.tag !== undefined) return { ref: arg.tag };
  if (arg.body !== undefined) return arg.body;
  if (arg.call !== undefined || arg.splice !== undefined) return arg;
  return null;
}

/**
 * @param {any} node
 * @param {any} visit
 */
function collectConstants(node, visit) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach(item => collectConstants(item, visit));
  if (node.const !== undefined) visit(node.const);
  if (node.apply !== undefined) visit(node.apply);
  for (const value of Object.values(node)) if (value && typeof value === "object") collectConstants(value, visit);
}
