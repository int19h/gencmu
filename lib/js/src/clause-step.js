// The step of a condition (docs/engine.md, "4. Recognition"). The productions
// of rules and helpers and the frames of ranked options all ask here, so a
// condition has one step, whatever code installs it. Each caller first leaves
// out the conditions that another owner has, by the captures that they name.
// An answer of null here has the last word on the owner.
import { DOM_FALSE, bindingTests50, canFail50, simplify, truthResults } from "./dom.js";
import { listedNames, listsReadyAt } from "./list-presence.js";
import { BODY_MARKS50 } from "./methods.js";

/**
 * One route through an alternative, as the production of one owner reads it.
 * @typedef {object} OwnerRoute
 * @property {(name: string) => number | undefined} at the position of the symbol that binds a name, or that completes `$`; -1 where the entry frame has the binding; undefined where this owner never has it
 * @property {(name: string) => boolean} listed whether the alternative binds the name in flat braces
 * @property {(name: string) => boolean} [present] whether some owner on the route binds the name
 * @property {boolean} [decides] whether no outer owner can decide the clause
 * @property {any} production
 */

/**
 * The names whose binding tests a clause has in one alternative. The
 * alternatives of a rule share the clause, so the test of a list can name a
 * capture that this alternative binds outside its flat braces.
 * @param {any} clause
 * @param {(name: string) => boolean} listed whether the alternative binds a name in flat braces
 * @returns {Set<string>}
 */
export function testedBindings(clause, listed) {
  const tested = bindingTests50(clause);
  for (const name of listedNames(clause)) if (!listed(name)) tested.add(name);
  return tested;
}

/**
 * The position whose advance makes a condition ready, with -1 for the
 * prediction. The answer is null where this owner does not run the condition,
 * because the route lacks a capture that it reads or because another owner
 * has it.
 * @param {any} condition the condition as the route leaves it
 * @param {Iterable<string>} reads the names that it reads
 * @param {OwnerRoute} route
 * @param {any} [written] the clause of format 50 before the route decided any part of it
 * @returns {number | null}
 */
export function conditionStep(condition, reads, route, written) {
  const { at, present, production } = route, { after, visit } = BODY_MARKS50.get(written) ?? {}, awaited = awaitedAt(after, route);
  // A route that makes the clause false has no proof, unless the clause
  // reaches a predicate over a list first. A result that is false on each
  // item keeps its read, so a false visit is one that the clause never reaches.
  if (condition === DOM_FALSE && awaited < 0) return visit === undefined ? -1 : null;
  let last = Math.max(awaited, listsReadyAt(condition, production));
  // A visit keeps its item, also where the route decides the test of it.
  for (const name of visit === undefined ? reads : [visit, ...reads]) {
    const position = at(name);
    if (position === undefined) return null;
    last = Math.max(last, position);
  }
  // A declaration alone does not settle a binding test. A route that binds the
  // capture waits for the binding, also where no part of the test is left. A
  // helper that ends before the binding leaves an error to the outer owner. A
  // rule has no outer owner, so its route gives no `present` and never
  // leaves a condition here.
  if (written) for (const name of testedBindings(written, route.listed)) {
    const position = at(name);
    if (position === undefined && present?.(name) && (canFail50(written) || !route.decides)) return null;
    last = Math.max(last, position ?? -1);
  }
  return last;
}

/**
 * The position that ends the last list which the parts of a clause that run
 * once wait for, or -1. They wait for the list of each universal predicate
 * that the clause reaches on the route, whatever the answer of its visits is.
 * @param {Map<string, any> | undefined} after the lists, each with the parts that decide whether the clause reaches its predicate
 * @param {OwnerRoute} route
 * @returns {number}
 */
function awaitedAt(after, { at, listed, present, production }) {
  let last = -1;
  /** @type {(name: string, list?: boolean) => boolean | undefined} */
  const has = (name, list) => list && listed(name) ? undefined : at(name) !== undefined || !!present?.(name);
  for (const [name, parts] of after ?? []) {
    if (truthResults(simplify(parts, /** @type {any} */ (has))).includes(true)) last = Math.max(last, production.returns50?.get(name) ?? -1);
  }
  return last;
}
