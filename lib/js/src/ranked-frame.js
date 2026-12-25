import {countWork,hooks} from "./testing.js";
import {guardedTagVariants} from "./guarded-tags.js";
import {constituentComparisons} from "./tree-identities.js";
import {firstBoundaryAtom} from "./boundary.js";
// Lexical entry state for transparent helpers in a ranked alternative.
import {prepareConditions, partsFor, prepareClause, simplifyFor, DOM_FALSE, capturesMentioned, itemCaptures} from "./dom.js";
import {rankedBoundCaptures,rankedCaptureReads,rankedClauseNames,rankedOptionSlots50,rankedRefusal50} from "./ranked.js";
import {BODY_MARKS50,NATIVE_FAILS,admittedConditions,admitsClause50} from "./methods.js";
import {conditionStep} from "./clause-step.js";
import {awaitsList,listPresence,listsBefore,listsOf50,openLists} from "./list-presence.js";

/** @param {any} lowered @param {any} ranked */
export function prepareRankedFrames(lowered, ranked) {
  if (!ranked.groups.length) {
    if (lowered.contextual) prepareRankedConditions(lowered);
    return;
  }
  const helpers = new Map(lowered.productions.filter((/** @type {any} */ p) => p.helper).map((/** @type {any} */ p) => [p.lhs, p]));
  /** @type {Map<object, number>} */
  const refusalNames = new Map();
  const groups = new Map(ranked.groups.map((/** @type {any} */ g) => [g.helper, g]));
  const privateNames = new Map(ranked.groups.map((/** @type {any} */ group) => [group,group.captures]));
  const descendants = (/** @type {any} */ name) => {
    const found = new Set(), visited = new Set(), pending = [name];
    while (pending.length) {
      const next = pending.pop();
      if (visited.has(next)) continue;
      visited.add(next);
      if (groups.has(next)) found.add(groups.get(next));
      for (const p of lowered.byLhs.get(next) ?? []) if (p.helper && !p.spliceOf) {
        for (const s of p.rhs) if (helpers.has(s.name)) pending.push(s.name);
      }
    }
    return found;
  };
  for (const p of lowered.productions) {
    const relevant = new Set();
    for (const s of p.rhs) for (const g of descendants(s.name)) relevant.add(g);
    const own = p.rankedGroup;
    const names = new Set([...relevant].flatMap((/** @type {any} */ g) => [...privateNames.get(g)]));
    const settling = [...relevant].filter((/** @type {any} */ g) => rankedOptionSlots50(g,0) !== undefined);
    const settled = new Set(settling.flatMap((/** @type {any} */ g) => [...privateNames.get(g)]));
    const clauses = sourceConditions(p);
    if (!p.helper || p.spliceOf) {
      // Private conditions run at their lexical boundary, including guards
      // on a capture absent from the selected option.
      // Only a choice that settles the presence of a list defers its test.
      p.rankedDeferred = clauses.filter((/** @type {any} */ c) => [...rankedClauseNames(c,p.source)].some(n => (awaitsList(c) ? settled : names).has(n)));
      // Presence simplification can erase every read, so rebuild these clauses.
      const common = clauses.filter((/** @type {any} */ c) => !p.rankedDeferred.includes(c));
      const present = new Set(['', ...boundNames(p)]);
      p.conditions = [...frameConditions(common, present, p),...p.guardConditions ?? []];
      // A condition of format 50 that the ranked checks refuse fails when
      // the production completes, which is at or after its read (ranked.js,
      // refuseCondition50).
      for (const c of p.rankedDeferred) {
        const error = rankedRefusal50(c,p.source);
        if (!error) continue;
        const name = `ranked50:${refusalNames.get(error) ?? refusalNames.set(error, refusalNames.size).get(error)}`;
        lowered.guardFailures50?.set(name, error);
        p.conditions.push({condition:{method:NATIVE_FAILS,receiver:{emptySet:true},args:[{string:name}]},readyAt:p.rhs.length-1});
      }
      p.conditionsAt = Array.from({length:p.rhs.length+1}, () => []);
      for (const c of p.conditions) p.conditionsAt[c.readyAt+1].push(c);
    }
    if (p.helper && !p.spliceOf && ranked.groups.some((/** @type {any} */ g) => g.source === p.source)) {
      p.contextual = true;
    }
    p.rankedPrivate = own ? rankedBoundCaptures(own,relevant) : new Set();
    p.sourcePrivate = new Set(ranked.groups.filter((/** @type {any} */ g) => g.source === p.source).flatMap((/** @type {any} */ g) => [...privateNames.get(g)]));
    const slots = own && rankedOptionSlots50(own,p.rankedOption);
    if (slots?.size) p.rankedSlots = slots;
    // The names whose presence the option settles, for a clause that tests a
    // list, also a list of another alternative. A choice in a repetition
    // settles none, so its names belong to the choice around the repetition.
    if (slots && clauses.some((/** @type {any} */ c) => awaitsList(c))) p.settledNames = rankedBoundCaptures(own,settling);
    // Cache identity includes declarations and selected absence, not helper IDs.
    p.rankedBindings = [
      p.captures.map((/** @type {any} */ c) => c.name).filter((/** @type {string} */ n) => !n.startsWith('\u0000')).sort(),
      [...p.rankedPrivate].sort(),
      ...(p.rankedSlots ? [[...p.rankedSlots]] : []),
    ];
    for (const s of p.rhs) if (groups.has(s.name)) s.slot = groups.get(s.name);
  }
  lowered.ranked = ranked;
  prepareRankedConditions(lowered);
}

// Follow capture presence through active helpers, without constructing values.
// Runtime frames and target discovery use the same condition reduction.
/** @param {any} lowered */
function prepareRankedConditions(lowered) {
  const contextual = new Set(lowered.productions.filter((/** @type {any} */ p) => p.contextual).map((/** @type {any} */ p) => p.lhs));
  /** @type {any[]} */
  const pending = [];
  const enter = (/** @type {any} */ p, /** @type {any} */ frame) => {
    const present = new Set([...frame.present, ...boundNames(p)]);
    const knownPrivate = new Set([...frame.knownPrivate, ...p.rankedPrivate ?? []]);
    p.rhs.forEach((/** @type {any} */ symbol, /** @type {number} */ index) => {
      if (symbol.terminal || !contextual.has(symbol.name)) return;
      const captures = new Map(frame.captures);
      for (const capture of p.captures) if (capture.index < index) captures.set(capture.name, lowered.grammar.treeComparisons ? [p.rhs[capture.index].terminal,p.rhs[capture.index].name] : null);
      /** @type {any} */
      const child={name:symbol.name, present, captures, knownPrivate, options:optionPath(p,frame)};
      const listReach = listsBefore(p,index,frame.listReach);
      if (listReach) child.listReach = listReach;
      if(lowered.grammar.treeComparisons)Object.assign(child,{
        identityPrefix:frame.sealed ? frame.identityPrefix : [...frame.identityPrefix??[],...p.rhs.slice(0,index).filter((/** @type {any} */ s)=>!s.terminal && !s.slot).map((/** @type {any} */ s)=>s.name)],
        sealed:frame.sealed || !!symbol.slot});
      pending.push(child);
    });
  };
  for (const p of lowered.productions) if (!p.helper || p.spliceOf) enter(p, {present:new Set(), captures:new Map(), knownPrivate:new Set(), options:[]});
  const seen = new Set();
  for (let at = 0; at < pending.length; at++) {
    const frame = pending[at];
    const key = JSON.stringify([frame.name, [...frame.present].sort(), [...frame.captures.keys()].sort(), [...frame.knownPrivate].sort(), ...frame.options.map((/** @type {any} */ slots) => [...slots]), ...(frame.listReach ? [{lists:[...frame.listReach].sort()}] : []), ...(lowered.grammar.treeComparisons ? [[...frame.captures],frame.identityPrefix,frame.sealed] : [])]);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const p of lowered.byLhs.get(frame.name) ?? []) {
      const present = new Set(['', ...frame.present, ...boundNames(p)]);
      const clauses = p.rankedGroup ? sourceConditions(p) : [];
      const conditions = [
        ...frameConditions(clauses, present, {...p,lexicalFrame:frame}, frame.captures, p.rankedGroup?.final ?? false),
        ...itemFrameConditions(p.itemConditions ?? [], present, {...p,lexicalFrame:frame}, frame.captures),
      ];
      if(lowered.grammar.treeComparisons) {
        const bindings=new Map(frame.captures);
        for(const capture of p.captures)bindings.set(capture.name,[p.rhs[capture.index].terminal,p.rhs[capture.index].name]);
        for(const comparison of constituentComparisons(conditions))lowered.treeSites.push({comparison,production:p,bindings,prefix:frame.identityPrefix??[]});
      }
      p.rankedConditions ??= [];
      for (const condition of conditions) p.rankedConditions.push(condition);
      enter(p, frame);
    }
  }
}

/**
 * The conditions of the alternative that a production lowers. In format 50,
 * the item conditions stay with the helper of their braces, as in the
 * lowering of the production. The rule has the ones that it refuses. An alternative of format 49 keeps all its
 * conditions here, so that it keeps its answer.
 * @param {any} production
 * @returns {any[]}
 */
function sourceConditions(production) {
  const source = production.source;
  if (!source) return [];
  // A shared clause of format 50 runs on the alternatives that admit it.
  const admitted = admittedConditions(source.clauses.conditions, source);
  // A refused condition of format 50 runs in no option (ranked.js,
  // refuseCondition50), so a helper never decides it. The copy of a rule for
  // a splice is no helper of the rule, so it keeps the refusal.
  const conditions = production.helper && !production.spliceOf ? admitted.filter((/** @type {any} */ c) => !rankedRefusal50(c,source)) : admitted;
  if (!BODY_MARKS50.has(source.expr)) return conditions;
  const items = new Set(itemCaptures(source.expr).keys());
  if (!items.size) return conditions;
  return conditions.filter((/** @type {any} */ c) => rankedRefusal50(c,source) || !capturesMentioned(c).some((/** @type {string} */ name) => items.has(name)));
}

/**
 * The names that a production binds: its captures and, in format 50, its
 * compound bindings (docs/notation.md, "Captures").
 * @param {any} production
 * @returns {string[]}
 */
function boundNames(production) {
  return [...production.captures.map((/** @type {any} */ c) => c.name), ...(production.compounds ?? []).map((/** @type {any} */ c) => c.name)];
}

/**
 * The position at which each bound name is ready. A compound binding is
 * ready once the item passes its operand, as in grammar.js.
 * @param {any} production
 * @returns {Map<string, any>}
 */
function boundPositions(production) {
  const positions = new Map(production.captures.map((/** @type {any} */ c) => [c.name,c.index]));
  for (const compound of production.compounds ?? []) if (!positions.has(compound.name)) positions.set(compound.name, compound.to - 1);
  return positions;
}

/**
 * The slots of each ranked option on the path to a production, with its own
 * option, for the units of format 50 (engine §3.6).
 * @param {any} production
 * @param {any} [frame]
 * @returns {Map<string,boolean>[]}
 */
function optionPath(production, frame) {
  const outer = frame?.options ?? [];
  return production.rankedSlots ? [...outer,production.rankedSlots] : outer;
}

/** @param {any[]} clauses @param {Set<string>} present @param {any} production @param {Map<string,any>} [prefix] */
function frameConditions(clauses, present, production, prefix = new Map(), final = true) {
  const positions = boundPositions(production);
  const format50 = BODY_MARKS50.has(production.source?.expr);
  // Only the final option of the rule completes `$`.
  const route = {at:(/** @type {string} */ n) => n === '' ? final ? production.rhs.length-1 : undefined : prefix.has(n) ? -1 : positions.get(n),listed:(/** @type {string} */ n) => itemCaptures(production.source.expr).has(n),present:(/** @type {string} */ n) => present.has(n),decides:false,production};
  const result = [];
  for (const raw of clauses) {
    const atom = firstBoundaryAtom(raw);
    // An outer owner decides a clause that names no private capture of this choice.
    route.decides = [...rankedClauseNames(raw,production.source)].some(n => production.rankedPrivate?.has(n));
    if (production.helper && !production.spliceOf && atom) {
      const receiver = atom.receiver.capture;
      if (receiver !== "" && prefix.has(receiver)) continue;
    }
    // An option decides a clause that waits for a list only where it names a
    // capture whose presence it settles. The rule or an outer option decides
    // any other, since a choice in a repetition does not know later visits.
    const listed = awaitsList(raw);
    if (listed && production.helper && !production.spliceOf && ![...rankedClauseNames(raw,production.source)].some(n => production.settledNames?.has(n))) continue;
    if (production.lexicalFrame && [...rankedClauseNames(raw,production.source)].some(n => production.sourcePrivate.has(n)
      && !production.rankedPrivate.has(n) && !(listed && production.settledNames?.has(n)) && !production.lexicalFrame.knownPrivate.has(n) && !positions.has(n) && !prefix.has(n))) continue;
    if (!admitsClause50(raw,production.source,optionPath(production,production.lexicalFrame))) continue;
    for (const simplified of partsFor(prepareConditions([raw]), listPresence(n => present.has(n), production), present)) {
      const readyAt = conditionStep(simplified,rankedCaptureReads(simplified),route,format50 ? raw : undefined);
      if (readyAt === null) continue;
      const condition = simplified === DOM_FALSE ? {any:[]} : simplified;
      // Ownership belongs to the written clause, before presence removes reads.
      // A nested helper still evaluates it, but introduces no enclosing literal.
      const wholeBoundary = atom?.receiver.capture === ""
        ? !production.helper || !!production.spliceOf || [...rankedCaptureReads(raw)].some(name => production.rankedPrivate?.has(name))
        : true;
      result.push({condition,readyAt,wholeBoundary});
    }
  }
  return result;
}

/** @param {any} context */
export function rankedFrameTable(context) {
  const frames = new Map(), productions = new Map();
  /** @type {Map<string,number>} */ const restorationKeys = new Map();
  const contextual = new Set(context.lowered.productions.filter((/** @type {any} */ p) => p.contextual).map((/** @type {any} */ p) => p.lhs));
  const helpers = new Map(context.lowered.productions.filter((/** @type {any} */ p) => p.helper).map((/** @type {any} */ p) => [p.lhs,p]));
  let next = 0;
  const written = (/** @type {any} */ p) => [p.owner ?? p.lhs, p.source?.at ?? p.id, context.lowered.ranked?.paths.get(p.writtenExpression) ?? ''];
  const symbol = (/** @type {any} */ s) => [s.terminal ? s.name : helpers.has(s.name) ? written(helpers.get(s.name)) : s.name,s.terminal,s.test];
  const prefixKey = (/** @type {any} */ item, project = false) => {
    const observation = (/** @type {any} */ value) => project && value && context.closes ? context.closes.identity(value) : value?.id;
    const captures = [];
    for (let part = item.slots; part; part = part.parent) {
      if(project && hooks.work)countWork(hooks.work,"groups");
      const name = item.production.captures[part.index].name;
      if (!name.startsWith('\u0000')) {
        captures.push([name,part.start,part.end,part.tags,part.structure,observation(part.observation)]);
        if(context.trees)captures[captures.length-1].push(part.treeIdentity);
      }
    }
    /** @type {any[]} */
    const key = [written(item.production),item.production.guardConditions?.length ? item.production.id : null,item.origin,item.production.rhs.slice(0,item.dot).map(symbol),item.production.rhs.slice(item.dot).map(symbol),item.prefix,captures.reverse(),item.restores,item.production.rankedBindings,observation(item.observationPrefix)];
    if(context.trees)key.push(item.treePrefix);
    if(item.lists50)key.push({lists:String(item.lists50)});
    return key;
  };
  return {
    contextual,
    /** @param {any} item @param {string} name */
    entry(item, name) {
      if (!contextual.has(name)) return null;
      const outer = item.production.lexicalFrame;
      // The recursive production of a flat repetition keeps its entry.
      if (outer && item.production.lhs === name) return outer;
      const key = JSON.stringify([outer?.id ?? null,prefixKey(item)]);
      const old = frames.get(key);
      if (old) return old;
      const captures = new Map(outer?.captures ?? []);
      for (let part = item.slots; part; part = part.parent) {
        const name = item.production.captures[part.index].name;
        if (!name.startsWith('\u0000')) captures.set(name,part);
      }
      const present = new Set(outer?.present ?? []);
      for (const name of boundNames(item.production)) if (!name.startsWith("\u0000")) present.add(name);
      const root = outer?.root ?? item.production;
      const namedOrigin = outer?.namedOrigin ?? item.origin;
      const prefix = outer && context.patterns ? context.patterns.concat(outer.prefix,item.prefix) : item.prefix;
      const inside = !!outer?.inside || !!item.production.rankedGroup;
      const sealPrefix = inside && outer ? outer.sealPrefix : prefix;
      const observationPrefix = context.closes
        ? context.closes.concat(outer?.observationPrefix ?? context.closes.empty,item.observationPrefix ?? context.closes.empty)
        : null;
      const sealObservationPrefix = inside && outer ? outer.sealObservationPrefix : observationPrefix;
      const treePrefix=context.trees ? context.trees.concat(outer?.treePrefix ?? 0,item.treePrefix ?? 0) : undefined;
      const treeSealPrefix=inside && outer ? outer.treeSealPrefix : treePrefix;
      const sealGroup = inside && outer ? outer.sealGroup : context.lowered.ranked?.groups.find((/** @type {any} */ group) => group.helper === name) ?? null;
      const sealEntry = inside && outer ? outer.sealEntry : item;
      const knownPrivate = new Set([...outer?.knownPrivate ?? [],...item.production.rankedPrivate ?? []]);
      const options = optionPath(item.production,outer);
      /** @type {any} */ const frame = {id:next++,key,captures,root,namedOrigin,prefix,inside,sealPrefix,present,knownPrivate,options,
        observationPrefix,sealObservationPrefix,sealGroup,sealEntry,treePrefix,treeSealPrefix};
      // Ranking projects named closes, while recognition retains the raw frame.
      /** @type {number|undefined} */ let projectedKey;
      frame.restorationKey = () => {
        if(projectedKey===undefined) {
          if(hooks.work)countWork(hooks.work,"groups");
          const key=JSON.stringify([outer?.restorationKey() ?? null,prefixKey(item,true)]);
          if(!restorationKeys.has(key))restorationKeys.set(key,restorationKeys.size);
          projectedKey=restorationKeys.get(key);
        }
        return projectedKey;
      };
      const lists = context.lowered.testsLists ? item.production.lists50 : undefined;
      if (lists) {
        frame.lists50 = listsOf50(outer) | listsOf50(item);
        frame.listReach = listsBefore(item.production,item.dot,outer?.listReach);
      }
      frames.set(key,frame);
      return frame;
    },
    /** @param {any} production @param {any} frame */
    production(production, frame) {
      if (!frame) return production;
      const key = `${production.id}/${frame.id}`;
      const old = productions.get(key);
      if (old) return old;
      const present = new Set(['',...frame.present,...boundNames(production)]);
      const bound = {...production,lexicalFrame:frame};
      // The item conditions of the braces' alternative run in the helper,
      // with the enclosing item's captures from the frame (engine §4).
      const itemConditions = production.itemAlternative ? itemFrameConditions(production.itemConditions,present,bound,frame.captures) : [];
      if (!production.source) {
        // A helper outside every ranked alternative: a frame gives it the
        // enclosing item's captures and nothing else. Its own conditions are
        // the failures of the symbols that it enters.
        /** @type {any[][]} */
        const conditionsAt = Array.from({length:production.rhs.length+1},() => []);
        const conditions = [...production.guardConditions ?? [],...itemConditions];
        for (const c of conditions) conditionsAt[c.readyAt+1].push(c);
        const result = {...production,baseProduction:production,lexicalFrame:frame,conditions,conditionsAt};
        productions.set(key,result);
        return result;
      }
      // Every clause ready at this written boundary runs in source order,
      // including common clauses and clauses owned by an enclosing group.
      const conditions = [...frameConditions(production.rankedGroup ? sourceConditions(production) : [],present,bound,frame.captures,production.rankedGroup?.final ?? false),...itemConditions,...production.guardConditions ?? []];
      /** @type {any[][]} */
      const conditionsAt = Array.from({length:production.rhs.length+1},() => []);
      for (const c of conditions) conditionsAt[c.readyAt+1].push(c);
      const source = production.source;
      const publicNames = new Set([...frame.present].filter(n => !production.sourcePrivate.has(n)));
      const terms = [source.tags,source.clauses.tags].filter(term => term !== undefined)
        .map(term => simplifyFor(prepareClause(term),openLists(n => n === '' || publicNames.has(n)),publicNames));
      let parentTags = terms.length === 0 ? {emptySet:true} : terms.length === 1 ? terms[0] : {union:terms};
      // Keep prefix capture applicability and the enclosing guard assignment.
      if (frame.root) {
        const assigned=new Map((frame.root.guardConditions ?? []).map((/** @type {any} */ {condition})=>[rankedTagAtomKey(condition.not ?? condition),!condition.not]));
        const variant=guardedTagVariants(parentTags).find(variant=>variant.conditions.every(condition=>assigned.get(rankedTagAtomKey(condition.not ?? condition))===!condition.not));
        if (!variant) throw new Error("a ranked frame lost its enclosing tag assignment");
        parentTags=variant.tags;
      }
      const result = {...production,baseProduction:production,lexicalFrame:frame,conditions,conditionsAt,parentTags};
      productions.set(key,result);
      return result;
    },
  };
}

/**
 * The item conditions of a contextual brace helper, simplified for one of
 * its productions in one frame (engine §3.6, §4). A condition drops where the
 * unit does not admit it, or where the production lacks an item capture it
 * uses, or the frame an outer one. The answer about a name is plain here, with
 * no open list, because a condition of a visit never tests whether a list has
 * an item (format50/bridge.js, orderedClause).
 * @param {any[]} clauses @param {Set<string>} present @param {any} production @param {Map<string,any>} prefix
 */
function itemFrameConditions(clauses, present, production, prefix) {
  const positions = boundPositions(production);
  const format50 = BODY_MARKS50.has(production.itemAlternative?.expr);
  const route = {at:(/** @type {string} */ n) => prefix.has(n) ? -1 : positions.get(n),listed:(/** @type {string} */ n) => itemCaptures(production.itemAlternative.expr).has(n),production};
  const result = [];
  for (const raw of clauses) {
    // The rule has a refused visit, and its test does not run (sourceConditions).
    if (rankedRefusal50(raw,production.itemAlternative)) continue;
    const atom = firstBoundaryAtom(raw);
    if (!admitsClause50(raw,production.itemAlternative,optionPath(production,production.lexicalFrame))) continue;
    for (const simplified of partsFor(prepareConditions([raw]), n => present.has(n), present)) {
      const condition = simplified === DOM_FALSE ? {any:[]} : simplified;
      const readyAt = conditionStep(simplified,rankedCaptureReads(simplified),route,format50 ? raw : undefined);
      if (readyAt !== null) result.push({condition,readyAt,wholeBoundary:!!atom});
    }
  }
  return result;
}

/** @param {any} atom @returns {string} */
function rankedTagAtomKey(atom) {
  return JSON.stringify([atom.method,[...new Set(atom.args.map((/** @type {any} */ target)=>JSON.stringify([target.rule?'rule':'terminal',target.rule ?? target.terminal])))].sort()]);
}
