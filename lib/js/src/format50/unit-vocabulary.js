import { versionIndex } from "./versions.js";
import { knownTags } from "../ranking-patterns.js";
import { NATIVE_INSTALL, NATIVE_KEYS, NATIVE_VISIBLE } from "../methods.js";

/** @typedef {{keys:Set<string>,open:boolean,required?:Set<string>,value?:string|null,transferValue?:(captured:(name:string)=>UnitVocabulary)=>string|null|undefined}} UnitVocabulary */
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
  return {keys:new Set(facts.flatMap(part => [...part.keys])),open:facts.some(part => part.open),
    required:new Set(facts.flatMap(part => [...part.required ?? []]))};
}

/** An upper bound on a term's visible keys. A guard reads no output key.
 * @param {any} term @param {(name:string)=>UnitVocabulary} captured @returns {UnitVocabulary}
 */
export function keysOf(term,captured) {
  if (!term) return {keys:new Set(),open:false};
  const exact = knownTags(term);
  if (exact) {
    const keys = new Set([...exact].filter(userKey));
    return {keys,required:keys,open:false};
  }
  if (term.if) {
    const yes = keysOf(term.then,captured), no = keysOf(term.else,captured);
    return {...union([yes,no]),required:new Set([...yes.required ?? []].filter(key => no.required?.has(key)))};
  }
  if (term.union) return union(term.union.map((/** @type {any} */ part) => keysOf(part,captured)));
  if (term.intersection) {
    const parts = term.intersection.map((/** @type {any} */ part) => keysOf(part,captured));
    const keys = union(parts).keys;
    for (const key of keys) if (parts.some((/** @type {UnitVocabulary} */ part) => !part.open && !part.keys.has(key))) keys.delete(key);
    const required = new Set([...parts[0].required ?? []].filter(key =>
      parts.every((/** @type {UnitVocabulary} */ part) => part.required?.has(key))));
    return {keys,required,open:parts.every((/** @type {UnitVocabulary} */ part) => part.open)};
  }
  if (term.difference) {
    const {keys,required,open} = keysOf(term.difference[0],captured);
    const gone = keysOf(term.difference[1],captured);
    return {keys:new Set([...keys].filter(key => !gone.required?.has(key))),open,
      required:gone.open ? new Set() : new Set([...required ?? []].filter(key => !gone.keys.has(key)))};
  }
  if (term.method === "tags" && term.receiver.capture) return captured(term.receiver.capture);
  if (term.method === NATIVE_KEYS) {
    const mode = term.args[0].string;
    if (mode === "take") return {keys:new Set(),open:false};
    const prior = keysOf(term.receiver,captured);
    if (mode === "splat") return union([prior,keysOf(term.args[1],captured)]);
    // Drop and dropif remove hidden groups. Visible deletions are set differences.
    return prior;
  }
  if (term.method === NATIVE_VISIBLE || term.method === NATIVE_INSTALL) return keysOf(term.receiver,captured);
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
  /** @param {any} production @param {string} name @returns {UnitVocabulary} */
  const capture = (production,name) => {
    const index = production.captures.find((/** @type {any} */ slot) => slot.name === name)?.index;
    const symbol = production.rhs[index];
    if (!symbol) return {keys:new Set(),open:true};
    if (!symbol.terminal) return named.get(symbol.name) ?? empty;
    const target = targets.get(symbol.name);
    return target ? named.get(target) ?? empty : physical;
  };
  let changed;
  do {
    changed = false;
    for (const [name,old] of named) for (const production of lowered.byLhs.get(name) ?? []) {
      const facts = keysOf(production.tags,name => capture(production,name));
      routes.set(production,facts);
      if (facts.open && !old.open) { old.open = true; changed = true; }
      for (const key of facts.keys) if (!old.keys.has(key)) { old.keys.add(key); changed = true; }
    }
  } while (changed);
  return {named,routes,capture};
}


/** The written term layer decides whether a sole child can supply a bag.
 * @internal @template T @param {any} origin @param {T | undefined} primary
 * @param {T | undefined} sole
 */
export function ruleBagLayers50(origin,primary,sole) {
  const terms = [origin.rule.term,origin.alternative.term].filter(Boolean);
  return {terms,copy:primary ?? (terms.length ? undefined : sole)};
}

/**
 * Transfer the known intrinsic value along one unfinished route. Unknown
 * expressions supply no fact. An absent splat entry leaves the prior value.
 * @param {any} origin @param {boolean} sole @param {Set<string>} features
 * @param {Map<string,any[]>} constants @param {boolean} erased
 * @returns {NonNullable<UnitVocabulary["transferValue"]>}
 */
export function unitRouteValue(origin,sole,features,constants,erased) {
  const {terms,copy} = ruleBagLayers50(origin,origin.primary,sole ? "" : undefined);
  const entries = terms.flatMap(term => term.bag);
  const defaults = constants.get("DEFAULTS");
  return captured => {
    if (erased) return "";
    /** @typedef {string | null | undefined} Value */
    /** @typedef {import("./versions.js").VersionSite} Version */
    const active = new Set();
    /** @param {any} node @param {boolean} bag @param {Version} [self] @returns {Value} */
    const read = (node,bag,self) => {
      if (!node) return undefined;
      if (node.const !== undefined) {
        const choices = constants.get(node.const) ?? [];
        const index = versionIndex(node.const,self,choices.length);
        const record = choices[index]?.record;
        if (!record || active.has(record)) return undefined;
        active.add(record);
        const value = read(record.value,bag,{name:node.const,index});
        active.delete(record);
        return value;
      }
      if (node.if !== undefined) {
        const guard = fixedTruth(node.if);
        if (guard !== undefined) return read(guard ? node.then : node.else,bag,self);
        const yes = read(node.then,bag,self), no = read(node.else,bag,self);
        return yes === no ? yes : undefined;
      }
      if (bag) {
        if (node.capture !== undefined) return captured(node.capture).value;
        if (node.bag) return apply(node.bag,null,self);
        if (["flags","classes"].includes(node.method)) return null;
        if (node.method === "select" && node.args[0]?.bag?.every(
          (/** @type {any} */ entry) => entry.kind === "bare" && !entry.guard && !entry.gates.length)) {
          return node.args[0].bag.some((/** @type {any} */ entry) => entry.key === "value")
            ? read(node.receiver,true,self) : null;
        }
        return undefined;
      }
      if (typeof node.string === "string") return node.string;
      if (node.concat) {
        const pieces = node.concat.map((/** @type {any} */ part) => read(part,false,self));
        return pieces.every((/** @type {Value} */ part) => typeof part === "string") ? pieces.join("") : undefined;
      }
      if (node.property === "value" && node.receiver?.capture !== undefined) return captured(node.receiver.capture).value;
      return undefined;
    };
    /** @param {any[]} writers @param {Value} value @param {Version} [self] @returns {Value} */
    const apply = (writers,value,self) => {
      for (const entry of writers) {
        if (entry.gates.some((/** @type {any} */ gate) => features.has(gate.feature) === gate.negated)) continue;
        const guard = entry.guard ? fixedTruth(entry.guard) : true;
        if (guard === false) continue;
        /** @type {Value} */
        let next;
        if (entry.kind === "splat" || entry.kind === "copy" && entry.key === "value") {
          next = read(entry.kind === "splat" ? entry.value : entry.source,true,self);
          if (next === null) continue;
        } else if (entry.kind === "write" && entry.keys.includes("value")) next = read(entry.value,false,self);
        else if (entry.key === "value") next = entry.kind === "delete" ? null : undefined;
        else continue;
        value = guard === undefined && value !== next ? undefined : next;
      }
      return value;
    };
    const index = (defaults?.length ?? 0) - 1;
    const fn = defaults?.[index]?.record.value;
    let value = fn ? read(fn.body,true,{name:"DEFAULTS",index}) : null;
    if (copy !== undefined) {
      const inherited = captured(copy).value;
      if (inherited !== null) value = inherited;
    }
    return apply(entries,value);
  };
}

/** @param {any} node @returns {boolean | undefined} */
function fixedTruth(node) {
  if (typeof node?.constant === "boolean") return node.constant;
  if (node?.bag?.length === 0) return false;
  if (node?.bag?.some((/** @type {any} */ entry) =>
    entry.kind === "bare" && !entry.guard && !entry.gates.length) &&
      node.bag.every((/** @type {any} */ entry) => entry.kind === "bare")) return true;
  return undefined;
}
