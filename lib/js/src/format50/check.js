// Checks of a stitched format 50 stage that need the whole stage: the
// types of truth positions, the constant graph, classifier receivers,
// output masks, engine keys and capture scope (docs/notation.md, "Errors before recognition").
// A check whose answer depends on the features of a parse returns the
// expression, and the stage checks it again before recognition.

import { GencmuError } from "../errors.js";
import { captureKinds } from "./stage.js";
import { captureSlots50, documentFault50, emptyOperation50, isCompoundCapture50, methodReceivers, rankedOnlyNames, validateDefinitionConditions50, validateDefinitionExpansion50, withConstantEmptiness50, withOwner50 } from "./validate.js";
import { isPatternSet } from "./evaluate.js";
import { patternParts } from "../patterns.js";
import { bodyReach, boundaryClauses } from "../boundary.js";

const NO_TRUTH = new Map([["string", "A string"], ["number", "A number"], ["pattern", "A pattern"], ["function", "A function"]]);
const SPAN_VALUED = new Set(["span", "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens"]);
const TRUTH_METHODS = new Set(["has", "has-value", "present", "any", "all", "starts-input", "ends-input", "overlaps", "followed-by", "preceded-by"]);
const BAG_METHODS = new Set(["keys", "flags", "classes", "select", "classify", "union"]);
const NODE_METHODS = new Set([
  "span", "children", "keys", "flags", "classes", "select", "has", "has-value", "tokens", "first-token", "last-token",
  "tokens-after-first", "onward", "following-tokens", "preceding-tokens", "starts-input", "ends-input", "source-text",
  "decomposed-source-text", "verbatim-text", "parse", "without-elision", "without-elision-except", "followed-by", "preceded-by",
]);
const STRING_METHODS = new Set(["join", "source-text", "decomposed-source-text", "verbatim-text"]);

// The kinds of the closed check (validate.js) that a kind of the stage
// check can stand for. A bag of the stage check is a bag or a key set.
const CLOSED_KINDS = new Map([["bag", ["bag", "keys"]], ["node", ["node"]], ["span", ["span"]], ["list", ["list"]],
  ["string", ["string"]], ["number", ["number"]], ["truth", ["truth"]], ["forest", ["forest"]], ["pattern", ["pattern"]], ["function", ["function"]]]);

/**
 * The forms that the stage cannot yet run after the choice of a parse, in
 * the emission lists of a stage (lateForms). The check runs after the stage
 * builds its grammar, so that the recognizer's own errors come first.
 * @param {{rule: any, document: string}[]} rules
 * @param {Map<string, any[]>} constants the versions of each constant of the stage
 */
export function lateEmissionForms(rules, constants) {
  const resolve = versionResolver(constants);
  for (const { rule, document } of rules) if (!rule.instance) lateForms(rule, document, resolve);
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
 * @param {Resolve} resolve
 */
function lateForms(rule, document, resolve) {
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
      throw located(`the format 50 engine cannot yet read .${node.method} in an emission item, which runs after the choice of a parse`, document, at);
    }
    if (LATE_QUERIES.has(node.method)) {
      let base = node.receiver;
      while (base?.receiver) base = base.receiver;
      const bound = typeof base?.capture === "string" && base.capture !== "" ? kinds.get(base.capture) : undefined;
      if (bound && (bound.has("leaf") || bound.has("compound"))) {
        throw located(`the format 50 engine cannot yet run .${node.method} on $${base.capture} in an emission item, since it can bind a ${bound.has("leaf") ? "terminal" : "compound binding"}`, document, at);
      }
    }
    const called = typeof node.apply === "string" ? calledBody(node, resolve, self, inlined) : null;
    if (called) {
      inlined.add(called.key);
      visit(called.body, at, called.self);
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

export class StageCheck {
  /**
   * @param {Map<string, {record: any, document: string}[]>} constants
   */
  constructor(constants) {
    /** @type {Map<string, any[]>} */
    this.constants = constants;
    /** @type {Resolve} the version that each use of a name selects */
    this.resolve = versionResolver(constants);
    /** @type {Map<string, RuleBag>} the bag type of each rule of the stage */
    this.bags = new Map();
  }

  /**
   * @param {any} name
   * @param {any} [version]
   */
  constantValue(name, version) {
    const versions = this.constants.get(name);
    if (!versions) return undefined;
    return versions[version ?? versions.length - 1];
  }

  /**
   * The possible types of an expression, as a set of names.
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
    if (node.if !== undefined) return new Set([...this.typeOf(node.then, ctx), ...this.typeOf(node.else, ctx)]);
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
      const version = this.constantValue(node.const, ctx.constant?.name === node.const ? ctx.constant.index - 1 : undefined);
      if (!version) return one("unknown");
      if (ctx.active?.has(version)) return one("unknown");
      const active = new Set([...(ctx.active ?? []), version]);
      return this.typeOf(version.record.value, { constant: { name: node.const, index: /** @type {any[]} */ (this.constants.get(node.const)).indexOf(version) }, active });
    }
    if (node.apply !== undefined) return one("unknown");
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
    if (receiver?.const !== undefined) {
      const value = this.resolve(receiver.const, ctx?.constant ?? null)?.value;
      if (value?.bag) {
        const types = new Set();
        let open = false;
        for (const entry of value.bag) {
          if (entry.kind === "bare" && entry.key === key) types.add("truth");
          else if (entry.kind === "write" && entry.keys.includes(key)) for (const type of this.typeOf(entry.value, {})) types.add(type);
          else if (entry.kind === "splat" || entry.kind === "copy") open = true;
        }
        if (open) types.add("unknown");
        if (!types.size) types.add("truth");
        return types;
      }
      return new Set(["unknown"]);
    }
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
   * The sources apply in order: the defaults, the primary or the sole
   * symbol, the statement term and the alternative term. The type is a
   * union over the alternatives of every written definition, so it
   * over-approximates. A template, an instance binding, a call and a
   * terminal give an open bag.
   * @param {{rule: any}[]} rules
   */
  ruleBags(rules) {
    /** @type {Map<string, RuleBag>} */
    const bags = new Map();
    for (const { rule } of rules) if (!rule.params && !rule.instance && !bags.has(rule.name)) bags.set(rule.name, { keys: new Map(), open: false });
    for (const { rule } of rules) if (rule.params || rule.instance) bags.set(rule.name, { keys: new Map(), open: true });
    this.bags = bags;
    const defaults = this.constantValue("DEFAULTS")?.record.value;
    const defaultEntries = defaults?.lambda !== undefined && defaults.body?.bag ? defaults.body.bag : null;
    // The types only grow, so the loop ends. A bound keeps a cycle of
    // copies from running long, and then every bag is open.
    for (let round = 0; ; round++) {
      let changed = false;
      for (const { rule } of rules) {
        if (rule.params || rule.instance) continue;
        const bag = /** @type {RuleBag} */ (bags.get(rule.name));
        for (const alternative of rule.alternatives ?? []) {
          const next = this.alternativeBag(rule, alternative, defaultEntries);
          if (next.open && !bag.open) {
            bag.open = true;
            changed = true;
          }
          for (const key of new Set([...bag.keys.keys(), ...next.keys.keys()])) {
            const states = next.keys.get(key) ?? new Set(next.open ? ["unknown"] : ["absent"]);
            if (!bag.keys.has(key)) bag.keys.set(key, new Set(bag.open && !states.has("absent") ? ["unknown"] : []));
            const known = /** @type {Set<string>} */ (bag.keys.get(key));
            for (const state of states) if (!known.has(state)) {
              known.add(state);
              changed = true;
            }
          }
        }
      }
      if (!changed) break;
      if (round > 64) {
        for (const bag of bags.values()) bag.open = true;
        break;
      }
    }
    return bags;
  }

  /**
   * The bag type of one alternative of a rule.
   * @param {any} rule
   * @param {any} alternative
   * @param {any[] | null} defaultEntries
   * @returns {RuleBag}
   */
  alternativeBag(rule, alternative, defaultEntries) {
    /** @type {RuleBag} */
    const bag = { keys: new Map(), open: false };
    const captureRules = new Map();
    captureRuleSets(alternative.expr, captureRules);
    const ctx = { captures: captureKinds(alternative.expr), captureRules };
    if (defaultEntries === null) bag.open = true;
    else for (const entry of defaultEntries) this.applyEntry(bag, entry, {});
    if (rule.erased) for (const key of ["value", "image"]) bag.keys.set(key, new Set(["string"]));
    const terms = [rule.term, alternative.term].filter(Boolean);
    const primaries = primarySymbols(alternative.expr);
    const suppliers = primaries.length ? primaries : terms.length ? null : soleSymbols(alternative.expr);
    // Where the check cannot tell which symbol supplies the bag, any key
    // can stand with any payload.
    if (suppliers === undefined) this.overlay(bag, { keys: new Map(), open: true });
    else if (suppliers !== null) this.overlay(bag, this.unionBag(suppliers.map((/** @type {any} */ symbol) => this.symbolBag(symbol))));
    for (const term of terms) for (const entry of term.bag) this.applyEntry(bag, entry, ctx);
    return bag;
  }

  /**
   * The bag type of a symbol of a body.
   * @param {any} symbol
   * @returns {RuleBag}
   */
  symbolBag(symbol) {
    if (typeof symbol.ref === "string" && /^[a-z]/.test(symbol.ref)) return this.bags.get(symbol.ref) ?? { keys: new Map(), open: true };
    // A token or a call: its value and image are strings, and its other
    // keys come from outside this stage or from the template.
    return { keys: new Map([["value", new Set(["string"])], ["image", new Set(["string"])]]), open: true };
  }

  /**
   * Applies a later source to a bag type: each key that the source can
   * hold replaces the earlier states, and an absent state keeps them.
   * @param {RuleBag} bag
   * @param {RuleBag} source
   */
  overlay(bag, source) {
    for (const [key, states] of source.keys) {
      const present = [...states].filter(state => state !== "absent");
      const earlier = bag.keys.get(key) ?? new Set(bag.open ? ["unknown"] : ["absent"]);
      bag.keys.set(key, new Set(states.has("absent") ? [...earlier, ...present] : present));
    }
    if (source.open) {
      // Any other key of the source can replace an earlier state.
      for (const [key, states] of bag.keys) if (!source.keys.has(key)) states.add("unknown");
      bag.open = true;
    }
  }

  /**
   * Applies one entry of a constructor to a bag type, in written order. A
   * guard or a gate keeps the earlier states beside the new ones.
   * @param {RuleBag} bag
   * @param {any} entry
   * @param {any} ctx
   */
  applyEntry(bag, entry, ctx) {
    const conditional = !!entry.guard || !!entry.gates?.length;
    /** @param {string} key @param {Iterable<string>} states */
    const set = (key, states) => {
      const earlier = bag.keys.get(key) ?? new Set(bag.open ? ["unknown"] : ["absent"]);
      bag.keys.set(key, new Set(conditional ? [...earlier, ...states] : states));
    };
    if (entry.kind === "write") {
      const types = [...this.typeOf(entry.value, ctx)];
      for (const key of entry.keys) set(key, types);
    } else if (entry.kind === "bare") set(entry.key, ["bare"]);
    else if (entry.kind === "delete") set(entry.key, ["absent"]);
    else if (entry.kind === "copy") {
      const source = this.valueBag(entry.source, ctx);
      const states = source.keys.get(entry.key) ?? new Set(source.open ? ["unknown", "absent"] : ["absent"]);
      // A copy from an absent key writes nothing.
      const earlier = bag.keys.get(entry.key) ?? new Set(bag.open ? ["unknown"] : ["absent"]);
      const present = [...states].filter(state => state !== "absent");
      bag.keys.set(entry.key, new Set(conditional || states.has("absent") ? [...earlier, ...present] : present));
    } else if (entry.kind === "splat") {
      const source = this.valueBag(entry.value, ctx);
      if (conditional) {
        const copy = { keys: new Map([...bag.keys].map(([key, states]) => [key, new Set(states)])), open: bag.open };
        this.overlay(copy, source);
        for (const [key, states] of copy.keys) for (const state of bag.keys.get(key) ?? new Set(bag.open ? ["unknown"] : ["absent"])) states.add(state);
        bag.keys = copy.keys;
        bag.open = copy.open;
      } else this.overlay(bag, source);
    }
  }

  /**
   * The union of bag types, for a node that one of several symbols gives.
   * @param {RuleBag[]} sources
   * @returns {RuleBag}
   */
  unionBag(sources) {
    if (sources.length === 1) return sources[0];
    /** @type {RuleBag} */
    const bag = { keys: new Map(), open: sources.some(source => source.open) };
    for (const source of sources) for (const key of source.keys.keys()) if (!bag.keys.has(key)) bag.keys.set(key, new Set());
    for (const [key, states] of bag.keys) {
      for (const source of sources) for (const state of source.keys.get(key) ?? (source.open ? ["unknown", "absent"] : ["absent"])) states.add(state);
    }
    return bag;
  }

  /**
   * The bag type of an expression that a copy or a splat reads.
   * @param {any} node
   * @param {any} ctx
   * @returns {RuleBag}
   */
  valueBag(node, ctx) {
    const name = node?.capture;
    const rules = name !== undefined && name !== "" && ctx.captures?.get(name) === "one" ? ctx.captureRules?.get(name) : undefined;
    if (rules) return this.unionBag([...rules].map(rule => this.bags.get(rule) ?? { keys: new Map(), open: true }));
    if (node?.bag) {
      /** @type {RuleBag} */
      const bag = { keys: new Map(), open: false };
      for (const entry of node.bag) this.applyEntry(bag, entry, ctx);
      return bag;
    }
    return { keys: new Map(), open: true };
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
    // A comparison that reads a constant or a payload of a captured node has
    // its operand types only in the stage. Where both are known, the rules
    // of the closed check apply.
    if (COMPARED.has(node.op) && [node.left, node.right].some(side => side?.const !== undefined ||
        side?.property !== undefined && side.receiver?.capture !== undefined)) {
      const left = this.typeOf(node.left, ctx);
      const right = this.typeOf(node.right, ctx);
      const fault = ![...left, ...right].includes("unknown") && comparisonFault(node.op, left, right);
      if (fault) throw located(fault, document, node.at);
    }
    // A query with an initial remainder mark is a suffix or a part query.
    // It needs an ordinary span, and a restored view fails at load, also
    // through .onward, a constant or a function (docs/engine.md §4.4).
    if (node.method === "parse" && initialRemainder(node.args?.[0]?.body) &&
        restoredView(resolvedMeaning(node.receiver, this.resolve, ctx.constant ?? null))) {
      throw located("suffix parse requires an ordinary span, not a restored span", document, node.at);
    }
    // A union or an intersection that reads a constant has the kinds of its
    // operands only in the stage. Key sets and lists do not unite.
    for (const op of ["union", "intersection"]) {
      if (!Array.isArray(node[op]) || !readsConstant(node)) continue;
      const kinds = node[op].map((/** @type {any} */ part) => this.typeOf(part, ctx)).filter((/** @type {Set<string>} */ types) => types.size === 1 && !types.has("unknown"))
        .map((/** @type {Set<string>} */ types) => [...types][0]);
      if (kinds.includes("list") && kinds.some((/** @type {string} */ kind) => kind === "bag" || kind === "node")) {
        throw located(`${op === "union" ? "∪" : "∩"} requires compatible operands`, document, node.at);
      }
    }
    // A value write, a bag splat and a method that read a constant have
    // their operand types only in the stage, where the constant has its
    // value. The rules of the closed check apply to the resolved type.
    if (node.method !== undefined && node.receiver && typeof node.receiver === "object" && readsConstant(node.receiver)) {
      const receivers = methodReceivers(node.method);
      const types = this.typeOf(node.receiver, ctx);
      const kinds = types.size === 1 ? CLOSED_KINDS.get([...types][0]) : undefined;
      if (receivers && kinds && !kinds.some(kind => receivers.includes(kind))) {
        throw located("a method has the wrong receiver or arguments", document, node.at);
      }
    }
    if (Array.isArray(node.bag)) {
      for (const entry of node.bag) {
        if (entry.kind === "write" && entry.keys.some((/** @type {string} */ key) => key === "value" || key === "image") && readsConstant(entry.value)) {
          const types = this.typeOf(entry.value, ctx);
          if (types.size === 1 && !types.has("unknown") && !types.has("string")) throw located("a value or image needs a string", document, entry.at);
        }
        if (entry.kind === "splat" && readsConstant(entry.value)) {
          const types = this.typeOf(entry.value, ctx);
          const [kind] = types;
          if (types.size === 1 && !["unknown", "bag", "node"].includes(kind)) throw located("a bag splat needs a bag or node", document, entry.at);
        }
      }
    }
    if (node.concat) {
      for (const operand of node.concat) {
        const types = this.typeOf(operand, ctx);
        const bad = [...types].find(type => type !== "string" && type !== "unknown");
        if (bad && types.size === 1) throw located(`an operand of concatenation is ${bad === "number" ? "a number" : `of type ${bad}`}`, document, operand.at ?? node.at);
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
    for (const { rule, document } of rules) {
      if (!rule.instance) compoundUses(rule, document, this.resolve);
    }
    this.defaultKeyReads(rules);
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
      for (const term of [rule.term, ...rule.alternatives.map((/** @type {any} */ alternative) => alternative.term)]) if (term) ownBagReads(term, document, rule.name, this.resolve);
      if (rule.term) {
        this.scope(rule.term, rule, statementKinds, document, true);
        this.walk(rule.term, shared, document, deferred);
        this.nodeBag(rule.term, document);
      }
      for (const alternative of rule.alternatives) {
        if (!alternative.term) continue;
        const own = captureKinds(alternative.expr);
        const ownRules = new Map();
        captureRuleSets(alternative.expr, ownRules);
        this.scope(alternative.term, rule, statementKinds, document, false, own);
        this.walk(alternative.term, { captures: own, captureRules: ownRules, document }, document, deferred);
        this.nodeBag(alternative.term, document);
      }
      for (const item of rule.emit?.items ?? []) {
        if (item.guard) {
          const later = this.truth(item.guard, { ...shared, at: item.at }, document, "guard");
          if (later) deferred.push({ node: later, ctx: shared, document });
          this.walk(item.guard, shared, document, deferred);
        }
        if (item.term) {
          this.walk(item.term, shared, document, deferred);
          this.provenance(item.term, document);
        }
      }
    }
    // Each version of the stage defaults is a constructor of rule nodes. It
    // writes no engine key of its own either.
    for (const version of this.constants.get("DEFAULTS") ?? []) {
      const value = version.record.value;
      const body = value.lambda !== undefined ? value.body : value;
      this.provenance(body, version.document);
      const own = (body?.bag ?? []).find((/** @type {any} */ entry) => entry.kind === "bare" && entry.key.startsWith("_") ||
        entry.kind === "write" && entry.keys.some((/** @type {string} */ key) => key.startsWith("_")));
      if (own) throw located(`a constructor cannot write the engine key ${own.key ?? own.keys.find((/** @type {string} */ key) => key.startsWith("_"))}`, version.document, own.at);
    }
    this.instances(rules, deferred);
    this.classifiers(rules);
    this.outputs();
    return deferred;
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
    const templates = new Map(rules.filter((/** @type {any} */ { rule }) => rule.params).map((/** @type {any} */ entry) => [entry.rule.name, entry]));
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
    for (const { call, document } of calls) {
      const { rule: template, document: home } = templates.get(call.call);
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
        this.provenance(actual, document, call.at);
      }
      void home;
    }
  }

  /**
   * The value certificate (docs/engine.md, "Proof for a rule value"): the rules whose value provably
   * equals the join of their input values. Returns each value test or
   * recognition read of a rule value that has no certificate.
   * @param {any} rules
   * @returns {any}
   */
  certificates(rules, readers = new Set(), valueReads = /** @type {any[]} */ ([])) {
    const byName = new Map();
    // A rule bound to an instance, as `%rule a = t(…)`, has the alternatives
    // of its template with each parameter replaced by its actual.
    const templates = new Map(rules.filter((/** @type {any} */ { rule }) => rule.params).map((/** @type {any} */ { rule }) => [rule.name, rule]));
    for (const entry of rules) {
      if (!entry.rule.instance || !templates.has(entry.rule.instance.call)) continue;
      const expanded = expandInstance(entry.rule, templates.get(entry.rule.instance.call));
      if (expanded) rules = [...rules.filter((/** @type {any} */ other) => other !== entry), { ...entry, rule: expanded }];
    }
    for (const entry of rules) {
      if (entry.rule.params || entry.rule.instance) continue;
      if (!byName.has(entry.rule.name) || entry.rule.op !== "extend") byName.set(entry.rule.name, []);
      byName.get(entry.rule.name).push(entry);
    }
    // A compound binding (docs/notation.md, "Rule bags") has the value of a termless splice
    // of its operand: the defaults, or its primary or sole symbol.
    for (const { rule, document } of rules) {
      if (rule.params || rule.instance) continue;
      /** @param {any} node */
      const each = node => {
        if (!node || typeof node !== "object") return;
        if (Array.isArray(node)) return node.forEach(each);
        if (isCompoundCapture50(node)) {
          const key = compoundKey(rule.name, node.capture);
          if (!byName.has(key)) byName.set(key, []);
          byName.get(key).push({ rule: { name: key, op: "define", alternatives: [{ expr: node.expr }] }, document });
        }
        for (const value of Object.values(node)) if (value && typeof value === "object") each(value);
      };
      for (const alternative of rule.alternatives ?? []) each(alternative.expr);
    }
    const joinsChildren = this.defaultsJoinChildren();
    const joinsInput = this.defaultsJoinInput();
    const certified = new Set(byName.keys());
    /** @type {Map<string, boolean>} the proofs of template calls in bodies */
    const callProofs = new Map();
    /**
     * @param {any} node
     * @returns {boolean}
     */
    const symbolPasses = node => {
      if (!node || typeof node !== "object") return true;
      if (node.primary) return symbolPasses(node.primary);
      if (node.capture !== undefined && node.expr) return symbolPasses(node.expr);
      if (node.test !== undefined) return symbolPasses(node.expr);
      if (node.ref !== undefined) return !/^[a-z]/.test(node.ref) || certified.has(node.ref);
      // A call of a template passes where each alternative of its instance
      // passes. A call that is still being checked passes, as in the
      // greatest fixed point of the certificate.
      if (node.call !== undefined && Array.isArray(node.args)) {
        const template = templates.get(node.call);
        if (!template) return false;
        const key = JSON.stringify(node, (field, value) => field === "at" ? undefined : value);
        if (callProofs.has(key)) return /** @type {boolean} */ (callProofs.get(key));
        callProofs.set(key, true);
        const expanded = expandInstance({ name: node.call, op: "define", instance: node }, template);
        const passes = !!expanded && expanded.alternatives.every((/** @type {any} */ alternative) => alternativePasses(expanded, alternative));
        callProofs.set(key, passes);
        return passes;
      }
      if (node.literal || node.range || node.wildcard || node.empty) return true;
      // A splice adds its called rule's value.
      if (node.splice) return symbolPasses(node.splice);
      if (node.seq || node.choice || node.and || node.ranked) return (node.seq ?? node.choice ?? node.and ?? node.ranked).every(symbolPasses);
      if (node.optional) return (!node.elidable || !elidableDefault(node)) && symbolPasses(node.optional);
      if (node.repeat) return symbolPasses(node.repeat) && symbolPasses(node.separator);
      return false;
    };
    /** @param {any} value */
    const isInputJoin = value => value?.method === "join" && !value.args.length && value.receiver?.map?.method === "tokens" &&
      value.receiver.by?.property === "value" && value.receiver.map.receiver?.method === "span" &&
      value.receiver.map.receiver.receiver?.capture === "";
    /**
     * @param {any} rule
     * @param {any} alternative
     */
    const alternativePasses = (rule, alternative) => {
      const terms = [rule.term, alternative.term].filter(Boolean);
      let writer = null;
      for (const term of terms) for (const entry of term.bag) {
        if (entry.kind === "write" && entry.keys.includes("value") || entry.kind === "delete" && entry.key === "value" ||
            entry.kind === "splat" && splatMayWriteValue(entry.value, (/** @type {string} */ name) => this.classNames(name)) ||
            entry.kind === "copy" && entry.key === "value") writer = entry;
      }
      // An erased rule has the empty string as its value, which is not the
      // join of a consuming window, whatever its terms write.
      if (rule.erased) return false;
      if (writer) return writer.kind === "write" && !writer.guard && !writer.gates.length && isInputJoin(writer.value);
      // A compound binding of the body is no sole symbol, and a primary
      // inside it is the primary of the rule.
      let body = alternative.expr;
      while (isCompoundCapture50(body)) body = body.expr;
      if (body.primary) return symbolPasses(body.primary);
      if (body.seq?.some((/** @type {any} */ item) => item.primary || hasPrimary(item))) return false;
      const compound = isCompoundCapture50(alternative.expr);
      if (!compound && !terms.length && plainSymbol(body)) return symbolPasses(body);
      return joinsInput || joinsChildren && symbolPasses(body);
    };
    const reasons = new Map();
    for (let changed = true; changed;) {
      changed = false;
      // The proofs of calls read the certified rules, which shrink.
      callProofs.clear();
      for (const name of [...certified]) {
        const failing = byName.get(name).flatMap((/** @type {any} */ { rule }) => rule.alternatives.map((/** @type {any} */ alternative, /** @type {any} */ index) => [rule, alternative, index]))
          .find((/** @type {any} */ [rule, alternative]) => !alternativePasses(rule, alternative));
        if (failing) {
          certified.delete(name);
          // The first supplier that breaks the proof, for the message.
          const [, alternative, index] = failing;
          /** @type {any[]} */
          const refs = [];
          /** @param {any} node */
          const collect = node => {
            if (!node || typeof node !== "object") return;
            if (node.ref !== undefined && /^[a-z]/.test(node.ref)) refs.push(node.ref);
            for (const value of Object.values(node)) if (value && typeof value === "object") collect(value);
          };
          collect(alternative.expr);
          const child = refs.find(ref => byName.has(ref) && !certified.has(ref));
          reasons.set(name, child ? `alternative ${index + 1} reads ${child}, ${reasons.get(child) ?? "which has no certificate"}` :
            `alternative ${index + 1} writes or keeps a value that is not the join of its input`);
          changed = true;
        }
      }
    }
    // The calls of each template in the bodies of the stage, for a read of
    // a capture of a parameter: it reads the actual of each call.
    /** @type {Map<string, {call: any, template: string | undefined}[]>} */
    const calls = new Map();
    for (const { rule } of rules) {
      // A call stands in a body, an instance binding, a condition, a term,
      // a message or an emission item. A call inside a template can pass
      // a parameter of that template on.
      const enclosing = rule.params ? rule.name : undefined;
      /** @type {any[]} */
      const pending = [rule.alternatives?.map((/** @type {any} */ alternative) => [alternative.expr, alternative.term]), rule.instance,
        rule.conditions, rule.term, rule.error, rule.warning, rule.emit];
      while (pending.length) {
        const node = pending.pop();
        if (!node || typeof node !== "object") continue;
        if (Array.isArray(node)) {
          for (const item of node) pending.push(item);
          continue;
        }
        if (typeof node.call === "string" && Array.isArray(node.args)) {
          if (!calls.has(node.call)) calls.set(node.call, []);
          calls.get(node.call)?.push({ call: node, template: enclosing });
        }
        for (const [field, value] of Object.entries(node)) if (field !== "at" && value && typeof value === "object") pending.push(value);
      }
    }
    /**
     * Whether a target of a value read has the certificate, or the reason
     * why not.
     * @param {any} target
     * @param {string | undefined} template the template whose parameters the read names
     * @returns {string | null}
     */
    const proof = (target, template, seen = new Set()) => {
      if (target.leaf || target.ref !== undefined && /^[A-Z_]/.test(target.ref)) return null;
      if (target.unknown) return "the capture binds a form that has no certificate";
      if (target.ref !== undefined && templates.has(target.ref)) {
        // A family atom matches every instance of its template, and each
        // call of the template makes an instance. A call that passes a
        // parameter on makes the instances of the calls around it.
        for (const { call } of calls.get(target.ref) ?? []) {
          if (JSON.stringify(call.args).includes('"param"')) return `${target.ref}: a call of the template passes a parameter on, so the instances are not known here`;
          if (!symbolPasses(call)) return `${target.ref}: the instance of the call at ${call.at?.join(":") ?? "?"} is not the join of its input`;
        }
        return null;
      }
      if (target.ref !== undefined) {
        const shown = target.ref.startsWith(COMPOUND_PREFIX) ? `the compound binding $${target.ref.split(":").at(-1)}` : target.ref;
        if (!byName.has(target.ref)) return `${shown}: the stage has no definition of it`;
        return certified.has(target.ref) ? null : `${shown}: ${reasons.get(target.ref) ?? "it has no certificate"}`;
      }
      if (target.param !== undefined) {
        // A parameter stands for the actual of each call of the template.
        const params = template ? templates.get(template)?.params ?? [] : [];
        const index = params.indexOf(target.param);
        if (index < 0) return null;
        const key = `${template}@${target.param}`;
        if (seen.has(key)) return null;
        for (const { call, template: enclosing } of calls.get(/** @type {string} */ (template)) ?? []) {
          const actual = actualBody(call.args[index]);
          const failed = actual && proof(actual, enclosing, new Set([...seen, key]));
          if (failed) return `the actual of @${target.param} in a call of ${template}: ${failed}`;
        }
        return null;
      }
      return symbolPasses(target) ? null : "a supplier of its value is not the join of its input";
    };
    /** @type {any[]} */
    const failures = [];
    for (const read of valueReads) {
      // A read inside a tag term runs where a recognizer test reads the
      // keys of its rule.
      if (read.term !== null && !readers.has(read.term)) continue;
      for (const target of read.targets) {
        const failed = proof(target, read.template);
        if (failed) {
          failures.push(located(`${read.shown} has no proof that the value equals the join of its input: ${failed}`, read.document, read.at));
          break;
        }
      }
    }
    return failures;
  }

  /**
   * A read of a payload needs a payload on each route that reaches it. A
   * route of a rule without the key, or with the key bare, needs a test of
   * .has-value(k) on the same capture before the read (engine §10).
   * @param {any} rules
   */
  payloadRefinement(rules) {
    const states = new Map();
    for (const { rule } of rules) {
      if (rule.params || rule.instance) continue;
      const own = states.get(rule.name) ?? { alternatives: 0, keys: new Map() };
      states.set(rule.name, own);
      for (const alternative of rule.alternatives) {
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
   * input bag passes on. The states are a union over all writers, so they
   * over-approximate the interface.
   * @param {{rule: any}[]} rules
   * @param {Map<string, Set<string>> | null} input the states of the input keys
   */
  outputStates(rules, input) {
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
    const terms = [];
    for (const { rule } of rules) {
      terms.push(rule.term);
      for (const alternative of rule.alternatives ?? []) terms.push(alternative.term);
      for (const item of rule.emit?.items ?? []) terms.push(item.term);
    }
    for (const version of this.constants.get("DEFAULTS") ?? []) if (version.record.value.body?.bag) terms.push(version.record.value.body);
    // A splat of a bag or a constant gives the keys of its entries. A node
    // gives keys that its own terms and the input already give.
    /** @param {any} bag @param {Set<any>} active */
    const entries = (bag, active) => {
      for (const entry of bag) {
        if (entry.kind === "bare") add(entry.key, "bare");
        if (entry.kind === "write") for (const key of entry.keys) add(key, "valued");
        if (entry.kind === "copy") for (const value of input?.get(entry.key) ?? ["valued"]) add(entry.key, value);
        if (entry.kind === "splat") splatted(entry.value, active);
      }
    };
    /** @param {any} value @param {Set<any>} active */
    const splatted = (value, active) => {
      if (value?.bag) return entries(value.bag, active);
      if (value?.const !== undefined && value.const !== "INPUTS" && !active.has(value.const)) {
        for (const version of this.constants.get(value.const) ?? []) {
          const record = version.record.value;
          splatted(record.lambda !== undefined ? record.body : record, new Set([...active, value.const]));
        }
      }
      if (value?.apply !== undefined && !active.has(value.apply)) {
        for (const version of this.constants.get(value.apply) ?? []) splatted(version.record.value.body, new Set([...active, value.apply]));
      }
      if (value?.if !== undefined) {
        splatted(value.then, active);
        splatted(value.else, active);
      }
    };
    for (const term of terms.filter(Boolean)) entries(term.bag, new Set());
    return states;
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
          throw located(`the format 50 recognizer cannot yet read ${key === "*" ? "the keys" : `the key ${key}`} that the stage defaults give a node`, document, node.at);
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
    const value = this.constantValue("DEFAULTS")?.record.value;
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
    const value = this.constantValue("DEFAULTS")?.record.value;
    if (!value || value.lambda === undefined || !value.body?.bag) return false;
    const writer = lastValueWriter(value.body.bag);
    const join = writer?.value;
    return writer?.kind === "write" && !writer.guard && !writer.gates.length && join?.method === "join" && !join.args.length &&
      join.receiver?.map?.method === "tokens" && join.receiver.by?.property === "value" &&
      join.receiver.map.receiver?.method === "span" && join.receiver.map.receiver.receiver?.capture === value.lambda;
  }

  defaultsJoinChildren() {
    const version = this.constantValue("DEFAULTS");
    const value = version?.record.value;
    if (!value || value.lambda === undefined || !value.body?.bag) return false;
    const writer = lastValueWriter(value.body.bag);
    const join = writer?.value;
    return writer?.kind === "write" && !writer.guard && !writer.gates.length && join?.method === "join" && !join.args.length &&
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
  // node. A splat of a closed constant gives the strings of a node only
  // where it holds strings for them.
  /**
   * @param {any} term
   * @param {any} document
   */
  nodeBag(term, document) {
    this.provenance(term, document);
    for (const entry of term.bag) if (entry.guard) neighborGuard(entry.guard, document);
    for (const entry of term.bag) {
      const keys = entry.kind === "write" ? entry.keys : entry.kind === "bare" ? [entry.key] : [];
      for (const key of keys) {
        if (key.startsWith("_")) throw located(`a constructor cannot write the engine key ${key}`, document, entry.at);
      }
      if (entry.kind !== "splat") continue;
      if (entry.value.const !== undefined) {
        const value = this.constantValue(entry.value.const)?.record.value;
        for (const item of value?.bag ?? []) {
          for (const key of item.kind === "write" ? item.keys : item.kind === "bare" ? [item.key] : []) {
            if ((key === "value" || key === "image") && (item.kind === "bare" || !this.typeOf(item.value, {}).has("string") || this.typeOf(item.value, {}).size > 1)) {
              throw located(`the splat gives the node's string key ${key} a value that is not a string`, document, entry.at);
            }
          }
        }
      }
    }
  }

  /**
   * Refuses a constructor that stores an engine membership from permission
   * alone. A stored engine membership needs evidence from a node. Neither
   * $INPUTS nor a constant that names an engine key gives it, also through
   * an alias, a version, a function, a selection, a copy or a splat. A mask
   * can still name an engine key for the selection of a node.
   * @param {any} term a bag constructor
   * @param {any} document
   * @param {any} [at] the place to report instead of the entry
   */
  provenance(term, document, at) {
    const entry = (term?.bag ?? []).find((/** @type {any} */ entry) => entry.kind === "copy" && this.fromPermission(entry.source) ||
      entry.kind === "splat" && this.fromPermission(entry.value));
    if (entry) throw located("a permission set such as $INPUTS cannot supply stored engine memberships", document, at ?? entry.at);
  }

  /**
   * Whether a value can carry an engine membership that no node gives: the
   * permission set $INPUTS, or a value that names an engine key. A value is
   * safe in two ways only. A node gives its keys, as a capture, the item of
   * a predicate, and the key sets and selections of these. Or the value
   * provably holds no engine key: strings, numbers, and bags, lists and key
   * sets whose written keys are ordinary. Every other form counts as
   * permission, so a new form is refused until it is proven safe.
   * @param {any} node
   * @param {Set<any>} [active] the constant versions being followed
   * @returns {boolean}
   */
  fromPermission(node, active = new Set()) {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(item => this.fromPermission(item, active));
    if (fromNode(node)) return false;
    if (node.string !== undefined || node.integer !== undefined || node.number !== undefined || node.concat !== undefined) return false;
    // A parameter stands for an argument, which the check of each instance
    // judges in the substituted term.
    if (node.param !== undefined) return false;
    if (node.const === "INPUTS") return true;
    if (node.const !== undefined || node.apply !== undefined) {
      const name = node.const ?? node.apply;
      const versions = this.constants.get(name);
      // A read of a constant with no definition fails the load at its own
      // site, in written order with the other errors.
      if (!versions) return false;
      for (const version of versions) {
        if (active.has(version)) continue;
        const value = version.record.value;
        if (this.fromPermission(value.lambda !== undefined ? value.body : value, new Set([...active, version]))) return true;
      }
      return node.apply !== undefined && this.fromPermission(node.arg ?? node.args, active);
    }
    if (node.lambda !== undefined) return this.fromPermission(node.body, active);
    // A selection keeps the entries of its receiver, and a key set, a
    // classification or a union of a list keeps the names of its receiver.
    // A property keeps what its receiver holds.
    if (["select", "keys", "flags", "classes", "classify", "union"].includes(node.method) || node.property !== undefined) {
      return this.fromPermission(node.receiver, active);
    }
    if (node.method !== undefined) return true;
    // An intersection holds only names that each operand holds, and a
    // difference only names of its first operand.
    if (Array.isArray(node.intersection)) return node.intersection.every((/** @type {any} */ item) => this.fromPermission(item, active));
    if (Array.isArray(node.difference)) return this.fromPermission(node.difference[0], active);
    if (Array.isArray(node.union)) return node.union.some((/** @type {any} */ item) => this.fromPermission(item, active));
    if (node.if !== undefined) return this.fromPermission(node.then, active) || this.fromPermission(node.else, active);
    if (Array.isArray(node.list)) return node.list.some((/** @type {any} */ item) => this.fromPermission(item.value ?? item, active));
    if (node.bag) return node.bag.some((/** @type {any} */ entry) => (entry.kind === "splat" && this.fromPermission(entry.value, active)) ||
      (entry.kind === "copy" && entry.key.startsWith("_") && this.fromPermission(entry.source, active)) ||
      (entry.kind === "bare" && entry.key.startsWith("_")) ||
      (entry.kind === "write" && (entry.keys.some((/** @type {string} */ key) => key.startsWith("_")) ||
        // A payload that is itself a bag or a key set can carry engine keys
        // that a property read takes out.
        bagLike(entry.value) && this.fromPermission(entry.value, active))));
    if (node.tag !== undefined) return node.tag.startsWith("_");
    if (node.emptySet) return false;
    return true;
  }

  // A constant reads the final version of another constant, and the
  // previous version of itself only inside a redefinition.
  constantGraph() {
    const edges = new Map();
    for (const [name, versions] of this.constants) {
      versions.forEach((version, index) => {
        /** @type {any[]} */
        const targets = [];
        collectConstants(version.record.value, (/** @type {any} */ target) => {
          if (target === name) {
            if (index === 0) throw located(`$${name} calls itself, a cycle of constants`, version.document, version.record.at);
            targets.push(versions[index - 1]);
          } else if (this.constants.has(target)) targets.push(/** @type {any[]} */ (this.constants.get(target)).at(-1));
        });
        edges.set(version, targets);
      });
    }
    const state = new Map();
    /** @param {any} version */
    const visit = version => {
      if (state.get(version) === "done") return;
      if (state.get(version) === "active") throw located(`a cycle of constants reaches $${version.record.name}`, version.document, version.record.at);
      state.set(version, "active");
      for (const target of edges.get(version) ?? []) visit(target);
      state.set(version, "done");
    };
    for (const version of edges.keys()) visit(version);
  }

  // Each receiver of .classify: its class entries hold strings, lists of
  // strings or key sets, and each reference names a class that some
  // version can supply (docs/engine.md, "Classification"). The suppliers
  // come through constants and splats, as the effective table that the
  // index reads gets them.
  /** @param {any} rules */
  classifiers(rules) {
    const receivers = new Set();
    /** @param {any} node */
    const find = node => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(find);
      if (node.method === "classify" && node.receiver?.const !== undefined) receivers.add(node.receiver.const);
      for (const value of Object.values(node)) if (value && typeof value === "object") find(value);
    };
    for (const { rule } of rules) find(rule);
    for (const versions of this.constants.values()) for (const version of versions) find(version.record.value);
    for (const name of receivers) {
      const versions = this.constants.get(name) ?? [];
      // The names that some version of the table can supply, before gates
      // and deletions: a name that a gate or a deletion removes stays known.
      const supply = this.classNames(name);
      const bare = this.effectiveBareEntries(name);
      if (bare) throw located(`the class ${bare.entry.key} of $${name} has no value: an effective classifier entry cannot be bare`, bare.document, bare.entry.at);
      for (const [index, version] of versions.entries()) for (const entry of version.record.value.bag ?? []) {
        // An item of a class list is a string by its type. A splat gives
        // the items of its list, which the index checks when it builds.
        if (entry.kind === "write" && Array.isArray(entry.value?.list)) {
          const ctx = { constant: { name, index }, document: version.document, captures: new Map() };
          for (const item of entry.value.list) {
            if (item.kind !== "item") continue;
            const types = this.typeOf(item.value, ctx);
            if (![...types].some(type => type === "string" || type === "unknown")) {
              throw located(`a classifier list of $${name} requires string elements`, version.document, item.at ?? entry.at);
            }
          }
        }
        if (entry.kind !== "write") continue;
        // The classes that a key set of the entry names, through constants.
        /** @type {{names: {key: string, at: any}[], open: boolean, valued?: {key: string, at: any}}} */
        const references = { names: [], open: false };
        this.classReferences(entry.value, { name, index }, references, new Set());
        if (references.valued) {
          throw located(`the class ${entry.keys.join(", ")} of $${name} needs a string, a list of strings or a key set of classes, and ${references.valued.key} has a value`, version.document, references.valued.at ?? entry.at);
        }
        for (const reference of references.names) {
          if (supply.names.has(reference.key)) continue;
          if (supply.open) {
            throw located(`the format 50 loader cannot yet tell whether a version of $${name} supplies the class ${reference.key}`, version.document, reference.at ?? entry.at);
          }
          throw located(`${reference.key} has no supplier in any version of the classifier $${name}`, version.document, reference.at ?? entry.at);
        }
        if (references.open && [...this.typeOf(entry.value, { constant: { name, index }, document: version.document, captures: new Map() })].some(type => type === "bag" || type === "unknown")) {
          throw located(`the format 50 loader cannot yet tell the classes that the class ${entry.keys.join(", ")} of $${name} names`, version.document, entry.at);
        }
      }
    }
  }

  /**
   * The classes that some version of a classifier can supply, before gates
   * and deletions (classSuppliers).
   * @param {string} name
   * @returns {{names: Set<string>, open: boolean}}
   */
  classNames(name) {
    const supply = { names: new Set(), open: false };
    const versions = this.constants.get(name) ?? [];
    versions.forEach((/** @type {any} */ version, /** @type {number} */ index) => {
      this.classSuppliers(version.record.value, { name, index }, supply, new Set([versionKey({ name, index })]));
    });
    return supply;
  }

  /**
   * Adds the names that a bag value can supply: the keys of its writes,
   * bare entries and copies, and those of its splats, through constants by
   * version. The supply is open where a part of the value is computed.
   * @param {any} value
   * @param {VersionSite | null} self the version that holds the value
   * @param {{names: Set<string>, open: boolean}} supply
   * @param {Set<string>} seen the versions already read
   */
  classSuppliers(value, self, supply, seen) {
    if (!value || typeof value !== "object") {
      supply.open = true;
      return;
    }
    if (typeof value.const === "string") {
      const found = this.resolve(value.const, self);
      if (!found) {
        supply.open = true;
        return;
      }
      if (seen.has(versionKey(found.self))) return;
      seen.add(versionKey(found.self));
      this.classSuppliers(found.value, found.self, supply, seen);
      return;
    }
    if (Array.isArray(value.bag)) {
      for (const entry of value.bag) {
        if (entry.kind === "write") for (const key of entry.keys) supply.names.add(key);
        else if (entry.kind === "bare" || entry.kind === "copy") supply.names.add(entry.key);
        else if (entry.kind === "splat") this.classSuppliers(entry.value, self, supply, seen);
      }
      return;
    }
    for (const operation of ["union", "intersection", "difference"]) {
      if (!Array.isArray(value[operation])) continue;
      for (const part of value[operation]) this.classSuppliers(part, self, supply, seen);
      return;
    }
    supply.open = true;
  }

  /**
   * Adds the classes that a class value names where it is a key set: the
   * bare entries of a literal, through constants by version, splats and set
   * operations. A string or a list names none. The references are open
   * where a part of the value is computed.
   * @param {any} value
   * @param {VersionSite | null} self
   * @param {{names: {key: string, at: any}[], open: boolean, valued?: {key: string, at: any}}} references
   * @param {Set<string>} seen
   * @param {any} [site] the use of a constant that leads to the value, where the references stand
   */
  classReferences(value, self, references, seen, site) {
    if (!value || typeof value !== "object") return;
    if (value.string !== undefined || Array.isArray(value.list) || Array.isArray(value.concat)) return;
    if (typeof value.const === "string") {
      const found = this.resolve(value.const, self);
      if (!found || seen.has(versionKey(found.self))) {
        if (!found) references.open = true;
        return;
      }
      seen.add(versionKey(found.self));
      // A reference through a constant stands at the use of the constant.
      this.classReferences(found.value, found.self, references, seen, site ?? value.at);
      return;
    }
    if (Array.isArray(value.bag)) {
      for (const entry of value.bag) {
        if (entry.kind === "splat") this.classReferences(entry.value, self, references, seen, site);
        else if (entry.kind === "bare") references.names.push({ key: entry.key, at: site ?? entry.at });
        // A valued entry makes the class no key set, as the index finds.
        else if (entry.kind !== "delete") references.valued ??= { key: entry.keys?.[0] ?? entry.key, at: site ?? entry.at };
      }
      return;
    }
    for (const operation of ["union", "intersection", "difference"]) {
      if (!Array.isArray(value[operation])) continue;
      for (const part of value[operation]) this.classReferences(part, self, references, seen, site);
      return;
    }
    references.open = true;
  }

  /**
   * The first class of the final version of a table that stays bare in its
   * effective entries, with no gate and no guard: a later write gives it a
   * value, and a deletion removes it. Null where none does, or where a
   * computed or guarded splat leaves the entries unknown at load. The index
   * refuses a bare class of a specialization that keeps one.
   * @param {string} name
   * @returns {{entry: any, document: string} | null}
   */
  effectiveBareEntries(name) {
    const versions = this.constants.get(name) ?? [];
    if (!versions.length) return null;
    /** @type {Map<string, {entry: any, document: string} | null>} */
    const states = new Map();
    let open = false;
    /** @param {any} value @param {VersionSite} self @param {string} document @param {Set<string>} seen */
    const read = (value, self, document, seen) => {
      if (typeof value?.const === "string") {
        const found = this.resolve(value.const, self);
        const version = found ? this.constants.get(found.self.name)?.[found.self.index] : undefined;
        if (!found || !version || seen.has(versionKey(found.self))) {
          open = true;
          return;
        }
        read(found.value, found.self, version.document, new Set([...seen, versionKey(found.self)]));
        return;
      }
      if (!Array.isArray(value?.bag)) {
        open = true;
        return;
      }
      for (const entry of value.bag) {
        const conditional = entry.gates?.length || entry.guard;
        if (entry.kind === "write" || entry.kind === "copy") for (const key of entry.keys ?? [entry.key]) states.set(key, null);
        else if (entry.kind === "bare") states.set(entry.key, conditional ? null : { entry, document });
        else if (entry.kind === "delete" && !conditional) states.delete(entry.key);
        else if (entry.kind === "delete") states.set(entry.key, null);
        else if (entry.kind === "splat") {
          if (conditional) open = true;
          else read(entry.value, self, document, seen);
        }
      }
    };
    const last = versions.length - 1;
    read(versions[last].record.value, { name, index: last }, versions[last].document, new Set([versionKey({ name, index: last })]));
    if (open) return null;
    for (const state of states.values()) if (state) return state;
    return null;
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
        throw located(`the format 50 loader cannot yet decide whether $${unknown[0]} is empty, which decides the scope of this read: ${error.message.replace(/^.*?:\d+:\d+: /, "")}`,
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
   * features: a literal of plain keys, the empty set, a constant with such
   * a value, and the set operations over these. Null for any other value.
   * @param {any} node
   * @param {{name: string, index: number} | null} self the constant version that holds the node
   * @returns {Set<string> | null}
   */
  knownKeys(node, self) {
    if (!node || typeof node !== "object") return null;
    if (node.emptySet) return new Set();
    if (typeof node.const === "string") {
      const versions = this.constants.get(node.const) ?? [];
      const index = self && self.name === node.const ? self.index - 1 : versions.length - 1;
      const value = versions[index]?.record?.value;
      return value ? this.knownKeys(value, { name: node.const, index }) : null;
    }
    if (Array.isArray(node.bag)) {
      const keys = new Set();
      for (const entry of node.bag) {
        if (entry.gates?.length || entry.guard) return null;
        if (entry.kind === "bare") keys.add(entry.key);
        else if (entry.kind === "write") for (const key of entry.keys) keys.add(key);
        else return null;
      }
      return keys;
    }
    for (const operation of ["union", "intersection", "difference"]) {
      if (!Array.isArray(node[operation])) continue;
      const sets = node[operation].map((/** @type {any} */ operand) => this.knownKeys(operand, self));
      if (operation === "intersection" && sets.some((/** @type {any} */ set) => set?.size === 0)) return new Set();
      if (operation === "difference" && sets[0]?.size === 0) return new Set();
      if (sets.some((/** @type {any} */ set) => set === null)) return null;
      const [first, ...rest] = /** @type {Set<string>[]} */ (sets);
      if (operation === "union") return new Set([first, ...rest].flatMap(set => [...set]));
      if (operation === "intersection") return new Set([...first].filter(key => rest.every(set => set.has(key))));
      return new Set([...first].filter(key => !rest.some(set => set.has(key))));
    }
    return null;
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
        const versions = this.constants.get(name) ?? [];
        const index = entry.self && entry.self.name === name ? entry.self.index - 1 : versions.length - 1;
        const value = versions[index]?.record?.value;
        if (!value) continue;
        const next = { name, index };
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

  // $OUTPUTS is a key set. A splat that can give it a valued entry fails.
  outputs() {
    for (const version of this.constants.get("OUTPUTS") ?? []) {
      const value = version.record.value;
      for (const entry of value.bag ?? []) {
        if (entry.kind === "write") throw located(`$OUTPUTS cannot give the key ${entry.keys[0]} a value`, version.document, entry.at);
        if (entry.kind !== "splat") continue;
        const source = entry.value;
        if (source.const !== undefined && source.const !== "INPUTS" && source.const !== "OUTPUTS") {
          const target = this.constantValue(source.const)?.record.value;
          if (target?.bag?.some((/** @type {any} */ item) => item.kind === "write")) {
            throw located(`a splat of $${source.const} gives valued entries to the output mask`, version.document, entry.at);
          }
        }
      }
    }
  }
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
 * The last entry of a bag that can change the key value: a write, a
 * deletion, a copy or a splat.
 * @param {any[]} bag
 */
function lastValueWriter(bag) {
  let writer = null;
  for (const entry of bag) {
    if (entry.kind === "write" && entry.keys.includes("value") || entry.kind === "delete" && entry.key === "value" ||
        entry.kind === "copy" && entry.key === "value" || entry.kind === "splat") writer = entry;
  }
  return writer;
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

// Whether a splat can give the key value: a key set never does.
/**
 * @param {any} node
 * @param {(name: string) => {names: Set<string>, open: boolean}} classNames the classes that some version of a classifier can supply
 */
function splatMayWriteValue(node, classNames) {
  if (node.bag) return node.bag.some((/** @type {any} */ entry) => entry.kind === "splat" ? splatMayWriteValue(entry.value, classNames) :
    (entry.keys ?? [entry.key]).includes("value"));
  // A classification gives the classes that hold the string. A classifier
  // that some version can give the class value can write it, through its
  // constants and splats as the index reads them.
  if (node.method === "classify") {
    if (node.receiver?.const === undefined) return true;
    const supply = classNames(node.receiver.const);
    return supply.open || supply.names.has("value");
  }
  if (["flags", "keys", "classes", "select", "union"].includes(node.method)) return node.method === "select";
  if (node.intersection || node.union || node.difference) return false;
  // A tag argument of an instance adds its own key, which is a tag.
  if (typeof node.ref === "string" && /^[A-Z_]/.test(node.ref)) return false;
  return true;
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
 * @param {Resolve} resolve the version that each use of a name selects
 */
function compoundUses(rule, document, resolve) {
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
    const called = typeof node.apply === "string" ? calledBody(node, resolve, self, inlined) : null;
    if (called) {
      inlined.add(called.key);
      walk(called.body, scope, item, site ?? node.at, called.self);
      inlined.delete(called.key);
    }
    const at = site ?? node.at;
    if ((node.op === "≅" || node.op === "≇") && (compound(node.left, scope, item) || compound(node.right, scope, item))) {
      const side = compound(node.left, scope, item) ? node.left : node.right;
      const shown = side.item ? "an item that is a compound binding" : `the compound binding $${side.capture}`;
      // A pattern reads the anonymous structure of the binding.
      const pattern = node.right?.pattern !== undefined || node.right?.const !== undefined || isPatternSet(node.right);
      if (!pattern || side !== node.left) throw located(`node equality cannot compare ${shown}`, document, at);
      if (side.item) throw located(`the format 50 engine cannot yet compare ${shown} with a pattern`, document, at);
      // The recognizer cannot yet match a list of the children of a
      // compound binding. The check reads the pattern that the operand
      // means, through constants and sets of patterns. A pattern that a
      // parameter supplies is not known until an instance binds it.
      if (JSON.stringify(node.right).includes('"param"')) {
        throw located(`the format 50 recognizer cannot yet compare ${shown} with a pattern that a parameter supplies`, document, at);
      }
      const meaning = resolvedMeaning(node.right, resolve, self);
      if (JSON.stringify(meaning).includes('"children":')) {
        throw located(`the format 50 recognizer cannot yet compare ${shown} with a pattern that lists children`, document, at);
      }
      // A pattern that the loader cannot resolve gives no proof that it
      // lists no children.
      if (readsUnresolved(meaning)) {
        throw located(`the format 50 recognizer cannot yet compare ${shown} with a pattern that the loader cannot resolve`, document, at);
      }
      return;
    }
    // The restoration of a compound binding needs the close observations
    // of its operand, which the recognizer does not yet keep.
    if ((node.method === "without-elision" || node.method === "without-elision-except") && compound(node.receiver, scope, item)) {
      const shown = node.receiver.item ? "an item that is a compound binding" : `the compound binding $${node.receiver.capture}`;
      throw located(`the format 50 engine cannot yet restore ${shown}`, document, node.at);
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
      const fn = parent?.apply !== undefined && parent.arg === node ? resolve(parent.apply, self) : undefined;
      if (fn?.value?.lambda && !entered.has(versionKey(fn.self))) {
        entered.add(versionKey(fn.self));
        early(fn.value.body, new Set([fn.value.lambda]), false, null, fn.self);
        entered.delete(versionKey(fn.self));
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
 * @typedef {{keys: Map<string, Set<string>>, open: boolean}} RuleBag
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
    const name = typeof base.ref === "string" && /^[a-z]/.test(base.ref) ? base.ref : "\u0000open";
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
  /** @param {Set<string>} types */
  const scalar = types => new Set([...types].map(type => type === "span" ? "string" : type));
  if (op === "=" || op === "≠") {
    const [a, b] = [scalar(left), scalar(right)];
    if (![...a].some(type => b.has(type))) return `${op} requires comparable operands of one type`;
  }
  if (op === "∈" || op === "∉") {
    if (!right.has("list")) return `${op} requires a list on its right`;
    if (![...scalar(left)].some(type => type === "string" || type === "number")) return `${op} requires compatible operands`;
  }
  if ((op === "⊆" || op === "⊈") && (!left.has("bag") || !right.has("bag"))) return `${op} requires key sets`;
  return undefined;
}

// The methods that read the bag of a node, not its place.
const BAG_READS = new Set(["keys", "flags", "classes", "select", "has", "has-value"]);

/** The meaning of an operand that a parameter supplies, unknown until an instance binds it. */
const UNRESOLVED = Object.freeze({ unresolved: true });

/**
 * @typedef {{name: string, index: number}} VersionSite the version of a constant whose value holds a use
 * @typedef {(name: string, self: VersionSite | null) => {value: any, self: VersionSite} | undefined} Resolve
 */

/**
 * The resolution of names of constants and functions for the static
 * checks, as evaluation resolves them (docs/notation.md, "Constants").
 * Inside a version of a constant, a use of its own name selects the
 * version before it. Every other use selects the final version.
 * @param {Map<string, any[]>} constants the versions of each constant of the stage
 * @returns {Resolve}
 */
export function versionResolver(constants) {
  return (name, self) => {
    const versions = constants.get(name);
    if (!versions?.length) return undefined;
    const index = self && self.name === name ? self.index - 1 : versions.length - 1;
    const version = versions[index];
    return version ? { value: version.record.value, self: { name, index } } : undefined;
  };
}

/** @param {VersionSite} site */
const versionKey = site => `${site.name}@${site.index}`;

/**
 * The meaning of an expression or a pattern for a static check: each
 * constant, pattern constant and call of a function replaced by its value.
 * Each name resolves by the version that its use selects (versionResolver),
 * and a call binds the binder of the function to its argument, resolved
 * where the call stands. A parameter, and a constant or a function that
 * has no value here, give UNRESOLVED in their place. A cycle of versions
 * gives UNRESOLVED too, as the check of cycles refuses it elsewhere.
 * @param {any} node
 * @param {Resolve} resolve
 * @param {VersionSite | null} [self] the version of a constant whose value holds the node
 * @param {Set<string>} [active] the versions being resolved
 * @returns {any}
 */
export function resolvedMeaning(node, resolve, self = null, active = new Set()) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(item => resolvedMeaning(item, resolve, self, active));
  if (node.param !== undefined) return UNRESOLVED;
  const named = typeof node.const === "string" ? node.const : typeof node.constant === "string" ? node.constant : undefined;
  if (named !== undefined && named !== "INPUTS") {
    const found = resolve(named, self);
    if (!found || active.has(versionKey(found.self))) return UNRESOLVED;
    const resolved = resolvedMeaning(found.value, resolve, found.self, new Set([...active, versionKey(found.self)]));
    // A pattern constant inside a pattern stands for its pattern.
    return node.constant !== undefined && resolved?.pattern !== undefined ? resolved.pattern : resolved;
  }
  if (typeof node.apply === "string") {
    const fn = resolve(node.apply, self);
    if (!fn || fn.value?.lambda === undefined || active.has(versionKey(fn.self))) return UNRESOLVED;
    const argument = resolvedMeaning(node.arg ?? node.args?.[0], resolve, self, active);
    const body = fn.value.lambda ? bindCapture(fn.value.body, fn.value.lambda, argument) : fn.value.body;
    return resolvedMeaning(body, resolve, fn.self, new Set([...active, versionKey(fn.self)]));
  }
  /** @type {any} */
  const copy = {};
  for (const [key, value] of Object.entries(node)) copy[key] = key === "at" ? value : resolvedMeaning(value, resolve, self, active);
  return copy;
}

/**
 * The body of a call of a function constant, for a walk that reads what the
 * function reads: the version that the call selects, with its binder bound
 * to the argument as it stands at the call. Null where the name gives no
 * function, or where the walk is inside that version already.
 * @param {any} call the node that applies the function
 * @param {Resolve} resolve
 * @param {VersionSite | null} self the version that holds the call
 * @param {Set<string>} inlined the versions whose bodies the walk is in
 * @returns {{body: any, self: VersionSite, key: string} | null}
 */
function calledBody(call, resolve, self, inlined) {
  const fn = resolve(call.apply, self);
  if (!fn || !fn.value?.lambda || inlined.has(versionKey(fn.self))) return null;
  const argument = resolvedMeaning(call.arg ?? call.args?.[0], resolve, self);
  return { body: bindCapture(fn.value.body, fn.value.lambda, argument), self: fn.self, key: versionKey(fn.self) };
}

/**
 * A function body with its binder replaced by the argument of a call. An
 * inner function that binds the same name hides it.
 * @param {any} node
 * @param {string} name
 * @param {any} argument
 * @returns {any}
 */
function bindCapture(node, name, argument) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(item => bindCapture(item, name, argument));
  if (node.capture === name && node.expr === undefined) return argument;
  if (node.lambda === name) return node;
  /** @type {any} */
  const copy = {};
  for (const [key, value] of Object.entries(node)) copy[key] = key === "at" ? value : bindCapture(value, name, argument);
  return copy;
}

/**
 * Whether a resolved meaning holds UNRESOLVED anywhere.
 * @param {any} node
 * @returns {boolean}
 */
function readsUnresolved(node) {
  if (node === UNRESOLVED) return true;
  if (!node || typeof node !== "object") return false;
  return Object.values(node).some(readsUnresolved);
}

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
 * @param {Resolve} resolve
 */
function ownBagReads(term, document, rule, resolve) {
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
      const meaning = resolvedMeaning(node.right, resolve, self);
      if (rootReadsBag(meaning)) throw located("a term cannot read the bag of $, which the term builds", document, at);
      // A pattern that the loader cannot resolve gives no proof that it
      // reads no bag of $.
      if (readsUnresolved(meaning)) throw located("the format 50 loader cannot yet tell whether this comparison of $ reads the bag that the term builds", document, at);
    }
    // A call reads what the body of its function reads.
    const called = typeof node.apply === "string" ? calledBody(node, resolve, self, inlined) : null;
    if (called) {
      inlined.add(called.key);
      visit(called.body, at, called.self);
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
  /** @type {Map<string, string[]>} */
  const params = new Map();
  /** @type {Map<string, Set<string>>} */
  const inExpressions = new Map();
  for (const { rule } of rules) {
    if (!rule.params) continue;
    params.set(rule.name, rule.params);
    const out = inExpressions.get(rule.name) ?? new Set();
    for (const clause of [rule.term, rule.conditions, rule.message, rule.emit, ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term)]) {
      expressionParameters(clause, out);
    }
    inExpressions.set(rule.name, out);
  }
  if (!params.size) return;
  /** @type {{call: any, document: string, template: string | undefined}[]} */
  const calls = [];
  /**
   * @param {any} root
   * @param {string} document
   * @param {string | undefined} template
   */
  const find = (root, document, template) => {
    const pending = [root];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) pending.push(item);
        continue;
      }
      if (typeof node.call === "string" && Array.isArray(node.args) && params.has(node.call)) calls.push({ call: node, document, template });
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
    }
  };
  for (const { rule, document } of rules) {
    const own = rule.params ? rule.name : undefined;
    find([rule.alternatives, rule.term, rule.conditions, rule.message, rule.emit, rule.instance], document, own);
    // An edit head of one instance names its call.
    if (rule.args && !rule.params) find({ call: rule.name, args: rule.args, at: rule.at }, document, undefined);
  }
  for (const { record, document } of constants) find(record.value, document, undefined);
  for (const { directive, document } of directives) find(directive.steps, document, undefined);
  // A parameter that a template passes to a parameter in an expression
  // stands in an expression of that template too.
  let changed = true;
  while (changed) {
    changed = false;
    for (const { call, template } of calls) {
      if (template === undefined) continue;
      const names = /** @type {string[]} */ (params.get(call.call));
      const target = /** @type {Set<string>} */ (inExpressions.get(call.call));
      const own = /** @type {Set<string>} */ (inExpressions.get(template));
      call.args.forEach((/** @type {any} */ arg, /** @type {number} */ index) => {
        if (typeof arg?.param === "string" && target.has(names[index]) && !own.has(arg.param)) {
          own.add(arg.param);
          changed = true;
        }
      });
    }
  }
  for (const { call, document } of calls) {
    const names = /** @type {string[]} */ (params.get(call.call));
    const target = /** @type {Set<string>} */ (inExpressions.get(call.call));
    call.args.forEach((/** @type {any} */ arg, /** @type {number} */ index) => {
      if (!target.has(names[index]) || !arg || typeof arg !== "object") return;
      if (arg.expression !== undefined || arg.literal !== undefined || typeof arg.param === "string") return;
      throw located(`the argument for @${names[index]} of ${call.call} stands in an expression, which takes a marked expression (=…), a string or a constant`,
        document, arg.at ?? call.at);
    });
  }
}

/**
 * The covers of one emission list read disjoint input, in input order
 * (docs/notation.md, "Emission"): the loader checks this for the items
 * with no guard and no gate. On each alternative, it rejects two covers
 * that can consume the same input and a pair of consuming covers that
 * stand in the reverse order of their parts in the body. A whole-node item
 * covers every part. Possible consumption ignores tests and conditions,
 * and a forward covers what the part can hand on: a token that some
 * writer below it makes over input. A forward of a part that hands on no
 * such token covers nothing. Two captures below one repetition can stand
 * in any order across its visits, so a pair of them fails as a reversed
 * pair. The error stands at the second item of the first conflicting
 * pair, in written order. It runs after stitching and after the check of
 * nullable error productions (docs/engine.md, "Emission overlap").
 * @param {{rule: any, document: string}[]} rules
 */
export function emissionCovers(rules) {
  /** @type {Map<string, any[]>} */
  const byName = new Map();
  // An instance binding, as %rule a = t("a"), names the template whose
  // alternatives its rule has.
  /** @type {Map<string, string>} */
  const instanceOf = new Map();
  for (const { rule } of rules) {
    if (rule.instance) {
      instanceOf.set(rule.name, rule.instance.call);
      continue;
    }
    if (!rule.alternatives?.length) continue;
    if (!byName.has(rule.name)) byName.set(rule.name, []);
    byName.get(rule.name)?.push(rule);
  }
  /** @type {Set<string>} */
  const consuming = new Set();
  /** @param {string} name */
  const consumingName = name => consuming.has(name) || consuming.has(instanceOf.get(name) ?? "");
  /** @param {any} node @returns {boolean} */
  const consumes = node => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(consumes);
    if (node.literal !== undefined || node.range !== undefined || node.wildcard !== undefined || node.remainder) return true;
    if (node.empty) return false;
    if (node.ref !== undefined) return /^[A-Z_]/.test(node.ref) || consumingName(node.ref);
    if (node.call !== undefined) return consuming.has(node.call);
    if (node.param !== undefined) return true;
    if (node.splice !== undefined) return consumes(node.splice.ref !== undefined || node.splice.call !== undefined ? node.splice : node.splice.target ?? node.splice);
    return ["seq", "choice", "ranked", "and", "expr", "primary", "optional", "repeat", "separator"].some(key => consumes(node[key]));
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const [name, versions] of byName) {
      if (consuming.has(name) || !versions.some(rule => rule.alternatives.some((/** @type {any} */ alternative) => consumes(alternative.expr)))) continue;
      consuming.add(name);
      changed = true;
    }
  }
  // The rules whose output can hold a token that consumes input: a rule
  // that emits itself and can consume, a rule with an item that selects a
  // consuming part or forwards a part that hands on such a token, or a
  // rule with no emission whose body can hand on such a token. A leaf
  // forwards no token (docs/notation.md, "Emission").
  /** @type {Set<string>} */
  const handing = new Set();
  /** @type {WeakMap<any, Map<string, any[]>>} */
  const occurrencesOf = new WeakMap();
  /** @param {any} alternative @param {string} name */
  const partsOf = (alternative, name) => {
    if (!occurrencesOf.has(alternative)) occurrencesOf.set(alternative, captureOccurrences(alternative.expr));
    return (occurrencesOf.get(alternative)?.get(name) ?? []).map((/** @type {any} */ place) => place.node.expr);
  };
  /** @param {any} rule @param {any} item @returns {boolean} */
  const handsItem = (rule, item) => {
    if (item.insert) return false;
    const alternatives = rule.alternatives ?? [];
    if (item.capture === "") {
      return item.term !== undefined ? alternatives.some((/** @type {any} */ alternative) => consumes(alternative.expr))
        : alternatives.some((/** @type {any} */ alternative) => hands(alternative.expr));
    }
    const parts = alternatives.flatMap((/** @type {any} */ alternative) => partsOf(alternative, item.capture));
    return item.term !== undefined ? parts.some(consumes) : parts.some(hands);
  };
  /** @param {any} node @returns {boolean} */
  const hands = node => {
    if (!node || typeof node !== "object") return false;
    if (Array.isArray(node)) return node.some(hands);
    const name = node.ref ?? node.call;
    if (typeof name === "string") return handing.has(name) || handing.has(instanceOf.get(name) ?? "");
    if (node.param !== undefined) return true;
    return ["seq", "choice", "ranked", "and", "expr", "primary", "optional", "repeat", "separator", "splice"].some(key => hands(node[key]));
  };
  for (let changed = true; changed;) {
    changed = false;
    for (const [name, versions] of byName) {
      if (handing.has(name) || !consuming.has(name)) continue;
      const rule = versions.at(-1);
      if (!(rule.emit ? rule.emit.items.length === 0 || rule.emit.items.some((/** @type {any} */ item) => handsItem(rule, item)) : rule.alternatives.some((/** @type {any} */ alternative) => hands(alternative.expr)))) continue;
      handing.add(name);
      changed = true;
    }
  }
  for (const { rule, document } of rules) {
    const items = rule.emit?.items ?? [];
    if (rule.instance || items.length < 2) continue;
    for (const alternative of rule.alternatives ?? []) {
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
      for (let right = 1; right < covers.length; right++) {
        for (let left = 0; left < right; left++) {
          const a = covers[left], b = covers[right];
          // A whole-node item covers every part that consumes input.
          if (a.whole || b.whole) throw located(`the emission of ${rule.name} covers input that another of its items covers`, document, b.item.at);
          for (const pa of a.places) for (const pb of b.places) {
            const relation = occurrenceRelation(pa, pb);
            if (relation === "nested") throw located(`the emission of ${rule.name} covers input that another of its items covers`, document, b.item.at);
            if (relation === "after") throw located(`the emission of ${rule.name} lists its covers out of the input order of their parts`, document, b.item.at);
            if (relation === "interleaved") {
              throw located(`the emission of ${rule.name} lists its covers out of the input order of their parts on two visits of a repetition`, document, b.item.at);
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

/**
 * The rule that an instance binding names, with the alternatives and the
 * term of its template, or null where the actuals do not fit. In a
 * body, a terminal or rule actual becomes a reference to it. In a term, an
 * expression actual stands for itself.
 * @param {any} rule the binding, `%rule a = t(…)`
 * @param {any} template
 */
function expandInstance(rule, template) {
  const args = rule.instance.args;
  if (args.length !== template.params.length) return null;
  const env = new Map(template.params.map((/** @type {any} */ param, /** @type {number} */ index) => [param, args[index]]));
  /**
   * @param {any} node
   * @returns {any}
   */
  const substitute = node => {
    if (Array.isArray(node)) return node.map(substitute);
    if (!node || typeof node !== "object") return node;
    if (node.param !== undefined && env.has(node.param)) {
      const arg = env.get(node.param);
      if (arg.expression) return arg.expression;
      if (arg.tag !== undefined) return { ref: arg.tag };
      if (arg.rule !== undefined) return { ref: arg.rule };
      // A body argument, such as a group or ε, stands for its body.
      if (arg.body !== undefined) return arg.body;
      return arg;
    }
    return Object.fromEntries(Object.entries(node).map(/** @returns {any} */ ([key, value]) => [key, substitute(value)]));
  };
  const alternatives = template.alternatives.map(substitute);
  return {
    name: rule.name, op: rule.op, at: rule.at,
    ...(template.term ? { term: substitute(template.term) } : {}),
    alternatives,
    conditions: rule.conditions ?? [],
  };
}
