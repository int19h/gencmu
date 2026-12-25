// The binding tests of lists (docs/engine.md, "3.6 Clauses"). A capture
// inside flat braces binds a list over all the visits, so no single visit
// can answer whether the list has an item. The format 50 bridge gives such a
// test the form {listed: name}. Each list that a clause of an alternative
// tests has one bit. An item of the chart holds the bits of the lists that
// its own proof binds: those of the item before it, of its own captures and
// of the completed helper. The bits are part of the identity of the item, so
// proofs with different bits never share a witness.

import { BODY_MARKS50 } from "./methods.js";

/**
 * The tested lists of an alternative. More bound lists can only help a
 * clause that tests them without a negation, and can only harm one that
 * tests them under a negation.
 * @typedef {object} TestedLists
 * @property {Map<string, bigint>} bits the bit of each tested list
 * @property {bigint} rises the lists that no clause tests under a negation
 * @property {bigint} falls the lists that every clause tests under a negation
 */

/**
 * The tested lists in one production of an alternative.
 * @typedef {object} ProductionLists
 * @property {bigint[]} own at each dot, the bits of the bindings that the production completes there
 * @property {Map<string, number>} from the first position whose helper can bind the list
 * @property {Map<string, number>} reach the last position whose helper can bind the list
 * @property {boolean} settles whether the route ends with this production. No later step can test its bits, and a caller numbers its own lists. So the completed item publishes only its tags, which can depend on the bits and are part of its identity in their place
 * @typedef {TestedLists & ProductionLists} ListBits
 */

/** @type {WeakMap<object, Set<string>>} */
const listedIn = new WeakMap();
/** @type {Set<string>} */
const NONE = new Set();

/**
 * The names of the lists whose presence a clause tests.
 * @param {any} clause
 * @returns {Set<string>}
 */
export function listedNames(clause) {
  if (!clause || typeof clause !== "object") return NONE;
  const known = listedIn.get(clause);
  if (known) return known;
  /** @type {Set<string>} */
  const found = new Set();
  /** @type {any[]} */
  const pending = [clause];
  while (pending.length) {
    const node = pending.pop();
    if (typeof node.listed === "string") found.add(node.listed);
    for (const value of Object.values(node)) if (value && typeof value === "object") pending.push(value);
  }
  listedIn.set(clause, found);
  return found;
}

/**
 * Whether a clause needs all the visits of a list. A constant can take the
 * test of a list out of a clause, so its mark also names the lists of the
 * written clause.
 * @param {any} clause
 * @returns {boolean}
 */
export function awaitsList(clause) {
  return listedNames(clause).size > 0 || BODY_MARKS50.get(clause)?.lists !== undefined;
}

/**
 * The lists that the clauses of an alternative test.
 * @param {any[]} conditions
 * @param {any[]} terms
 * @param {{has(name: string): boolean}} lists the names of the lists of the alternative
 * @returns {TestedLists | null} null where the clauses test no list
 */
export function testedLists(conditions, terms, lists) {
  /** @type {Map<string, bigint>} */
  const bits = new Map();
  let plain = 0n, negated = 0n;
  // A value that reads a test has no direction, so it counts as both.
  /** @type {[any, boolean, boolean][]} */
  const pending = [...conditions.map(node => /** @type {[any, boolean, boolean]} */ ([node, true, false])), ...terms.map(node => /** @type {[any, boolean, boolean]} */ ([node, true, true]))];
  while (pending.length) {
    const [node, up, down] = /** @type {[any, boolean, boolean]} */ (pending.pop());
    for (const name of listedNames(node)) if (lists.has(name) && !bits.has(name)) bits.set(name, 1n << BigInt(bits.size));
    if (!listedNames(node).size) continue;
    if (typeof node.listed === "string") {
      const bit = bits.get(node.listed) ?? 0n;
      if (up) plain |= bit;
      if (down) negated |= bit;
    } else if (node.not !== undefined) pending.push([node.not, down, up]);
    else if (Array.isArray(node.all ?? node.any)) for (const part of node.all ?? node.any) pending.push([part, up, down]);
    else if (node.if !== undefined && node.then !== undefined && node.else === undefined) pending.push([node.if, down, up], [node.then, up, down]);
    else for (const value of Object.values(node)) pending.push([value, true, true]);
  }
  return bits.size ? { bits, rises: plain & ~negated, falls: negated & ~plain } : null;
}

/**
 * Whether each later test of a list that holds for the lower proof holds for
 * the higher proof too (docs/engine.md, "6.1 Ranked admission before ranking").
 * @param {TestedLists | undefined} tested
 * @param {bigint} higher
 * @param {bigint} lower
 * @returns {boolean}
 */
export function listsDominate(tested, higher, lower) {
  return higher === lower || tested !== undefined && (higher & ~lower & ~tested.rises) === 0n && (lower & ~higher & ~tested.falls) === 0n;
}

/**
 * What is known of a name where no production decides the test of a list.
 * @param {(name: string) => boolean} has
 * @returns {(name: string, list?: boolean) => any}
 */
export function openLists(has) {
  return (name, list) => has(name) || (list ? undefined : false);
}

/**
 * What a production knows of a name before recognition, as simplify asks
 * (dom.js). The test of a list that a helper can bind stays undecided.
 * @param {(name: string) => boolean} has
 * @param {any} production
 * @returns {(name: string, list?: boolean) => any}
 */
export function listPresence(has, production) {
  const lists = /** @type {ListBits | undefined} */ (production.lists50);
  if (!lists) return has;
  const before = production.lexicalFrame?.listReach;
  return (name, list) => has(name) || (list && (lists.reach.has(name) || before?.has(name)) ? undefined : false);
}

/**
 * The position at which the tests of lists in a condition are ready: the
 * last helper that can bind one of them.
 * @param {any} condition
 * @param {any} production
 * @returns {number}
 */
export function listsReadyAt(condition, production) {
  let last = -1;
  const lists = /** @type {ListBits | undefined} */ (production.lists50);
  if (lists) for (const name of listedNames(condition)) last = Math.max(last, lists.reach.get(name) ?? -1);
  return last;
}

/**
 * The lists that the helpers before a dot can bind, with those that can
 * bind before the production starts.
 * @param {any} production
 * @param {number} dot
 * @param {Set<string> | undefined} outer
 * @returns {Set<string> | undefined}
 */
export function listsBefore(production, dot, outer) {
  const lists = /** @type {ListBits | undefined} */ (production.lists50);
  if (!lists) return outer;
  const found = new Set(outer);
  for (const [name, position] of lists.from) if (position < dot) found.add(name);
  return found;
}

/**
 * The bits of an item of the chart, or of a frame.
 * @param {any} item
 * @returns {bigint}
 */
export function listsOf50(item) {
  return item?.lists50 ?? 0n;
}

/**
 * The bits of an item after a step.
 * @param {ListBits} lists
 * @param {number} dot the dot of the item
 * @param {any} previous the item before the step
 * @param {any} child the completed item of the step
 * @returns {bigint}
 */
export function listsAfter(lists, dot, previous, child) {
  return listsOf50(previous) | listsOf50(child) | lists.own[dot];
}
