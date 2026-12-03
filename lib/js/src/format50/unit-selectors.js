// A selector describes one qualified read after its arguments are bound.
import {WRITTEN_FACT} from "../methods.js";

/** @typedef {{family:string,key:string,positive:Set<string>,negative:Set<string>,values:{equal:boolean,text:string}[],test?:import("../types.js").SymbolTest}} UnitSelector */
/** The grammar expands key lists and string operands before this step.
 * @param {string} family @param {import("../types.js").SymbolTest} test @returns {UnitSelector|null} */
export function unitSelector(family, test) {
  const layers = [];
  for (let part = /** @type {typeof test | undefined} */ (test); part; part = part.inner) layers.push(part);
  let key;
  const positive = new Set(), negative = new Set(), values = [];
  for (const part of layers.reverse()) {
    if (part.op === "tags") {
      for (const tag of part.positive ?? []) {
        if (key === undefined && /^[A-Z]/.test(tag)) key = tag;
        positive.add(tag);
      }
      for (const tag of part.negative ?? []) negative.add(tag);
    } else {
      if (part.value === undefined) return null;
      values.push({equal:part.op === "=", text:part.value});
    }
  }
  return key === undefined ? null : {family, key, positive, negative, values};
}

/** @param {UnitSelector} selector @param {string} family @param {string} key
 * @param {boolean} written @param {{has:(key:string)=>boolean,value:(key:string)=>unknown}} bag */
export function matchesUnit(selector, family, key, written, bag) {
  if (selector.family !== family || selector.key !== key) return false;
  for (const tag of selector.positive) if (!(tag === WRITTEN_FACT ? written : bag.has(tag))) return false;
  for (const tag of selector.negative) if (tag === WRITTEN_FACT ? written : bag.has(tag)) return false;
  return selector.values.every(test => (bag.value("value") === test.text) === test.equal);
}

/** Distinct offer masks at one edge. Every matching selector sees the same read.
 * @param {{selector:UnitSelector,bit:bigint}[]} predicates @param {()=>void} charge */
export function possibleUnitOffers(predicates, charge) {
  const masks = new Set([0n]);
  /** @type {Map<string, typeof predicates>} */
  const groups = new Map();
  for (const predicate of predicates) {
    const id = JSON.stringify([predicate.selector.family, predicate.selector.key]);
    const group = groups.get(id);
    if (group) group.push(predicate);
    else groups.set(id, [predicate]);
  }
  for (const group of groups.values()) {
    const {family, key} = group[0].selector;
    const tags = new Set(), values = new Set();
    for (const {selector} of group) {
      for (const tag of [...selector.positive, ...selector.negative]) tags.add(tag);
      for (const test of selector.values) values.add(test.text);
    }
    tags.delete(key);
    const keys = [...tags];
    const present = new Set([key]);
    const stack = [{index:0, take:false}];
    while (stack.length) {
      charge();
      const {index,take} = /** @type {{index:number,take:boolean}} */ (stack.pop());
      if (index) {
        if (take) present.add(keys[index - 1]);
        else present.delete(keys[index - 1]);
      }
      if (index < keys.length) {
        stack.push({index:index+1,take:true}, {index:index+1,take:false});
        continue;
      }
      // All other values and a missing payload agree on every string comparison.
      for (const value of [undefined, ...values]) {
        if (value !== undefined && tags.has("value") && !present.has("value")) continue;
        charge();
        const bag = {has:(/** @type {string} */ tag) => present.has(tag), value:() => value};
        let mask = 0n;
        for (const {selector,bit} of group) {
          if (matchesUnit(selector, family, key, present.has(WRITTEN_FACT), bag)) mask |= bit;
        }
        masks.add(mask);
      }
    }
  }
  return masks;
}
