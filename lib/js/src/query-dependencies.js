// Dependencies of nested queries in one specialization. A mark propagates
// backwards over ordinary calls and over the helper for a span query.
import {clauseChildren, productionClauses} from "./clause-walk.js";
import {queryIdentity} from "./query-forms.js";
import {NATIVE_FAILS, NATIVE_PREFIX, REQUEST_FAILURES50} from "./methods.js";

/** @typedef {import("./types.js").LoweredGrammar} LoweredGrammar */

class QueryDependencies {
  constructor() {
    this.scanned = 0;
    this.targets = -1;
    // The conservative request walk also marks unresolved ordinary calls.
    // Only a stage with a prefix reader needs request variants.
    this.hasPrefixReads = false;
    /** @type {Map<string, Set<string>>} */
    this.users = new Map();
    /** @type {Set<string>} */
    this.carried = new Set();
    /** @type {Set<string>} */
    this.request = new Set();
    /** @type {Map<string, Set<string>>} */
    this.unbound = new Map();
  }

  /** @param {Set<string>} marks @param {string} name */
  mark(marks, name) {
    const pending = [name];
    while (pending.length) {
      const next = /** @type {string} */ (pending.pop());
      if (marks.has(next)) continue;
      marks.add(next);
      for (const caller of this.users.get(next) ?? []) pending.push(caller);
    }
  }

  /** @param {string} target @param {string} caller */
  edge(target, caller) {
    let users = this.users.get(target);
    if (!users) this.users.set(target, users = new Set());
    if (users.has(caller)) return;
    users.add(caller);
    if (this.carried.has(target)) this.mark(this.carried, caller);
    if (this.request.has(target)) this.mark(this.request, caller);
  }

  /** @param {LoweredGrammar} lowered */
  extend(lowered) {
    if (this.targets === lowered.queryTargets.size && this.scanned === lowered.productions.length) return;
    this.targets = lowered.queryTargets.size;
    for (const [key, callers] of this.unbound) {
      const target = lowered.queryTargets.get(key);
      if (target === undefined) continue;
      for (const caller of callers) this.edge(target, caller);
      this.unbound.delete(key);
    }
    for (; this.scanned < lowered.productions.length; this.scanned++) {
      const production = lowered.productions[this.scanned], name = production.lhs;
      const clauses = productionClauses(production);
      for (const symbol of production.rhs) {
        if (symbol.test) clauses.push(symbol.test);
        if (symbol.terminal) continue;
        this.edge(symbol.name, name);
        if (!lowered.byLhs.has(symbol.name)) this.mark(this.request, name);
      }
      clauses.push(production.source?.expr, production.value, production.image);
      const seen = new Set();
      while (clauses.length) {
        const node = /** @type {any} */ (clauses.pop());
        if (!node || typeof node !== "object" || seen.has(node)) continue;
        seen.add(node);
        if (node.method === NATIVE_PREFIX) this.hasPrefixReads = true;
        if (node.method === "error-free") this.mark(this.carried, name);
        if (node.method === NATIVE_PREFIX || node.method === "live-prefix" || node.method === "caller-takes" || node.method === "waiting-for" ||
            node.method === NATIVE_FAILS && REQUEST_FAILURES50.has(/** @type {any} */ (lowered).failures50?.get(node.args[0].string))) {
          this.mark(this.request, name);
        }
        if (node.method === "parse") {
          for (const arg of node.args) {
            if (arg.rule) this.edge(arg.rule, name);
            else if (arg.body) {
              const key = queryIdentity(arg.body), target = lowered.queryTargets.get(key);
              if (target !== undefined) this.edge(target, name);
              else {
                let users = this.unbound.get(key);
                if (!users) this.unbound.set(key, users = new Set());
                users.add(name);
                this.mark(this.request, name);
              }
            } else this.mark(this.request, name);
          }
        }
        for (const child of clauseChildren(node)) clauses.push(child);
      }
    }
  }
}

/** @type {WeakMap<LoweredGrammar, QueryDependencies>} */
const tables = new WeakMap();

/** @internal Inspect existing productions without creating an instance.
 * @param {LoweredGrammar} lowered
 */
export function queryDependencies(lowered) {
  let table = tables.get(lowered);
  if (!table) tables.set(lowered, table = new QueryDependencies());
  table.extend(lowered);
  return table;
}
