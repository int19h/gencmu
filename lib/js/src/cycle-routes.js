import { queryPrefixes } from "./close-observations.js";

/** @import { GrammarSymbol, LoweredGrammar, Production } from "./types.js" */
/** @typedef {{productions:(name:string)=>Production[]|undefined}} SilentRoutes */
/** @typedef {"empty"|"nonempty"} Width */

/** @type {Set<string>} */
const rootAncestors = new Set();

/**
 * Separate same-span calls from calls that consume a proper subspan.
 * Only recursive components that include a silent rule need these routes.
 * @param {LoweredGrammar} grammar
 * @returns {SilentRoutes|null}
 */
export function silentCycleRoutes(grammar) {
  if (!grammar.productions.some(production => production.silent)) return null;
  const prefixes = queryPrefixes(grammar);
  /** @type {Map<string,string>} */
  const owners = new Map();
  for (const production of grammar.productions) {
    if (production.spliceOf) owners.set(production.lhs,production.spliceOf);
  }
  /** @param {string} name */
  const owner = name => owners.get(name) ?? name;
  /** @type {Map<string,Set<string>>} */
  const graph = new Map();
  /** @type {Map<string,Set<string>>} */
  const reverse = new Map();
  /** @param {Map<string,Set<string>>} edges @param {string} from @param {string} to */
  const connect = (edges,from,to) => {
    let targets = edges.get(from);
    if (!targets) edges.set(from,targets = new Set());
    targets.add(to);
  };
  /** @param {GrammarSymbol} symbol */
  const nullable = symbol => !symbol.terminal && prefixes.get(symbol.name)?.nullable;
  for (const production of grammar.productions) {
    const lhs = owner(production.lhs);
    const forced = production.rhs.reduce((count,symbol) => count + Number(!nullable(symbol)),0);
    for (const symbol of production.rhs) {
      if (symbol.terminal || forced - Number(!nullable(symbol)) !== 0) continue;
      const target = owner(symbol.name);
      connect(graph,lhs,target);
      connect(reverse,target,lhs);
    }
  }
  /** @param {Map<string,Set<string>>} edges @param {string} name */
  const reached = (edges,name) => {
    const seen = new Set(), pending = [name];
    for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
      if (seen.has(next)) continue;
      seen.add(next);
      for (const child of edges.get(next) ?? []) pending.push(child);
    }
    return seen;
  };
  /** @type {Map<string,Set<string>>} */
  const components = new Map();
  const examined = new Set();
  for (const production of grammar.productions) {
    const name = owner(production.lhs);
    if (!production.silent || components.has(name) || examined.has(name)) continue;
    examined.add(name);
    const back = reached(reverse,name);
    const peers = [...reached(graph,name)].filter(peer => back.has(peer));
    if (peers.length > 1 || graph.get(name)?.has(name)) {
      const component = new Set(peers);
      for (const peer of peers) components.set(peer,component);
    }
  }
  if (!components.size) return null;

  /** @type {Map<string,{name:string,ancestors:Set<string>,width?:Width}>} */
  const requests = new Map();
  /** @type {Map<string,Production[]>} */
  const compiled = new Map();
  let nextId = grammar.productions.length;
  /** @param {string} name @param {Set<string>} ancestors @param {Width} [width] */
  const scoped = (name,ancestors,width) => {
    if (!ancestors.size && !width) return name;
    const alias = "\u0000same-span:" + JSON.stringify([name,width,[...ancestors].sort()]);
    if (!requests.has(alias)) requests.set(alias,{name,ancestors,width});
    return alias;
  };
  /** @param {string} name @param {string} alias @param {Set<string>} ancestors @param {Set<string>|undefined} component @param {Width|undefined} extent */
  const materialize = (name,alias,ancestors,component,extent) => {
    /** @type {Production[]} */
    const results = [];
    for (const base of grammar.byLhs.get(name) ?? []) {
      const named = !base.helper || base.spliceOf;
      const rule = owner(base.lhs);
      if (named && ancestors.has(rule)) continue;
      const deeper = named ? new Set([...ancestors,rule]) : ancestors;
      const sequence = base.rhs;
      const forced = sequence.reduce((count,symbol) => count + Number(!nullable(symbol)),0);
      const sharesSpan = sequence.some(symbol => !symbol.terminal && component?.has(owner(symbol.name)) &&
        forced - Number(!nullable(symbol)) === 0);
      const constrainsWidth = extent === "empty" || extent === "nonempty" && forced === 0;
      const routes = sequence.length && (sharesSpan || constrainsWidth);
      if (extent === "nonempty" && !sequence.length && base.elided === null) continue;
      if (!routes) {
        results.push({...base,id:nextId++,sourceId:base.sourceId ?? base.id,cycleReturn:alias,cycleBase:base,cycleSpan:extent});
        continue;
      }
      // Every successful proof fixes its first and last consuming positions.
      // The all-empty route gives each child the full span.
      for (let left = extent === "nonempty" ? 0 : -1; left < (extent === "empty" ? 0 : sequence.length); left++) {
        for (let right = left; right < (left < 0 ? 0 : sequence.length); right++) {
          /** @type {GrammarSymbol[]} */
          const rhs = [];
          for (const [index,symbol] of sequence.entries()) {
            const empty = index < left || index > right;
            if (empty && !nullable(symbol)) break;
            const width = empty ? "empty" : index === left || index === right ? "nonempty" : undefined;
            const full = left === right && (left < 0 || index === left);
            const context = component?.has(owner(symbol.name)) && full ? deeper : rootAncestors;
            const target = symbol.terminal ? symbol.name : scoped(symbol.name,context,width);
            rhs.push({...symbol,cycleCall:target,cycleWidth:width});
          }
          if (rhs.length !== sequence.length) continue;
          results.push({...base,id:nextId++,sourceId:base.sourceId ?? base.id,rhs,cycleReturn:alias,cycleBase:base,cycleLast:right,cycleSpan:extent});
        }
      }
    }
    return results;
  };
  return {
    productions(alias) {
      const {name,ancestors,width} = requests.get(alias) ?? {name:alias,ancestors:rootAncestors};
      const component = components.get(owner(name));
      if (!component && !width) return grammar.byLhs.get(name);
      if (!compiled.has(alias)) compiled.set(alias,materialize(name,alias,ancestors,component,width));
      return compiled.get(alias);
    },
  };
}
