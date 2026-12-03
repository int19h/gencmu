import { knownTags } from "../ranking-patterns.js";

/** @typedef {{keys:Set<string>,open:boolean,required?:Set<string>,value?:string}} UnitVocabulary */
/** @typedef {UnitVocabulary & {family:string,input:Set<string>}} DefaultUnitVocabulary */

/** @param {string} key */
function userKey(key) { return /^[A-Z]/.test(key); }

/** @param {string} key @param {DefaultUnitVocabulary | undefined} vocabulary */
export function resolveDefaultUnit(key,vocabulary) {
  if (!vocabulary || !userKey(key)) return null;
  if (vocabulary.keys.has(key)) {
    return {family:vocabulary.family,ambiguous:vocabulary.input.has(key)};
  }
  return vocabulary.open ? {family:vocabulary.family,ambiguous:true} : null;
}

/** @param {UnitVocabulary[]} facts @returns {UnitVocabulary} */
function union(facts) {
  return {keys:new Set(facts.flatMap(part => [...part.keys])),open:facts.some(part => part.open)};
}

/** An upper bound on a term's visible keys. A guard reads no output key.
 * @param {any} term @param {(name:string)=>UnitVocabulary} captured @returns {UnitVocabulary}
 */
function keysOf(term,captured) {
  if (!term) return {keys:new Set(),open:false};
  const exact = knownTags(term);
  if (exact) return {keys:new Set([...exact].filter(userKey)),open:false};
  if (term.if) return union([keysOf(term.then,captured),keysOf(term.else,captured)]);
  if (term.union) return union(term.union.map((/** @type {any} */ part) => keysOf(part,captured)));
  if (term.intersection) {
    const parts = term.intersection.map((/** @type {any} */ part) => keysOf(part,captured));
    const keys = union(parts).keys;
    for (const key of keys) if (parts.some((/** @type {UnitVocabulary} */ part) => !part.open && !part.keys.has(key))) keys.delete(key);
    return {keys,open:parts.every((/** @type {UnitVocabulary} */ part) => part.open)};
  }
  if (term.difference) {
    const {keys,open} = keysOf(term.difference[0],captured);
    const gone = knownTags(term.difference[1]);
    return {keys:new Set([...keys].filter(key => !gone?.has(key))),open};
  }
  if (term.method === "tags" && term.receiver.capture) return captured(term.receiver.capture);
  if (["native50:visible","native50:keys","native50:install"].includes(term.method)) return keysOf(term.receiver,captured);
  if (term.value) return keysOf(term.value,captured);
  return {keys:new Set(),open:true};
}

/** The specialized producers and the rules from which they can copy a bag.
 * @param {any} lowered @param {Map<string,string>} targets @param {Set<string>} input
 */
export function unitVocabularies(lowered,targets,input) {
  const named = new Map([...targets.values()].map(name => [name,{keys:new Set(),open:false}]));
  for (const name of named.keys()) for (const production of lowered.byLhs.get(name) ?? []) {
    for (const symbol of production.rhs) if (!symbol.terminal && !named.has(symbol.name)) {
      named.set(symbol.name,{keys:new Set(),open:false});
    }
  }
  const routes = new Map();
  const physical = {keys:new Set([...input].filter(userKey)),open:false};
  const empty = {keys:new Set(),open:false};
  let changed;
  do {
    changed = false;
    for (const [name,old] of named) for (const production of lowered.byLhs.get(name) ?? []) {
      const facts = keysOf(production.tags,capture => {
        const index = production.captures.find((/** @type {any} */ slot) => slot.name === capture)?.index;
        const symbol = production.rhs[index];
        if (!symbol) return {keys:new Set(),open:true};
        if (!symbol.terminal) return named.get(symbol.name) ?? empty;
        const target = targets.get(symbol.name);
        return target ? named.get(target) ?? empty : physical;
      });
      const fixed = knownTags(production.tags);
      routes.set(production,{...facts,...(fixed && {required:fixed})});
      if (facts.open && !old.open) { old.open = true; changed = true; }
      for (const key of facts.keys) if (!old.keys.has(key)) { old.keys.add(key); changed = true; }
    }
  } while (changed);
  return {named,routes};
}
