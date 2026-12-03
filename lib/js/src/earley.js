import { keysOf, resolveDefaultUnit } from "./format50/unit-vocabulary.js";
import { queryDependencies } from "./query-dependencies.js";
import {matchesUnit,unitSelector} from "./format50/unit-selectors.js";
import { silentCycleRoutes } from "./cycle-routes.js";
import { rankingChildren } from "./ranking-patterns.js";
import { queryBody, bodyTarget } from "./query-forms.js";
import {TreeIdentities, localTreeDemand, treeStep, terminalIdentity, sealIdentity} from "./tree-identities.js";
import { readsNodeTags } from './ranking-patterns.js';
import { BOUNDARY_METHODS, boundaryMachine, boundaryAtoms, firstBoundaryAtom } from "./boundary.js";
import {BoundaryAnnotations} from "./boundary-annotations.js";
// Recognition (engine §4) and the terms and conditions it evaluates
// (engine §10).

import { PatternMachine, UnreadValue, hasPathStep, leafTest, patternParts, projectionKey } from "./patterns.js";
import { patternDocuments, patternLocations, propertyReaders50, StructuralPlanRequest, structuralComparisons50 } from "./pattern-shapes.js";
import {CloseObservations, closeDemands, localCloseDemand, queryPrefixes} from "./close-observations.js";
import { FamilySummaries, deletionTest } from "./family-summaries.js";
import { GencmuError } from "./errors.js";
import { LEXICAL_ACTION50, ENTRY_FAULTS50, RANGE_ORIGINS50, EQUAL_STATUS, NATIVE_EARLY_VALUE, NATIVE_ENDPOINT, NATIVE_PREFIX, NATIVE_FAILS, NATIVE_ISOLATED, NATIVE_INSTALL, NATIVE_VALUE_EQUAL, NATIVE_JOIN, NATIVE_KEYS, NATIVE_PAYLOAD, NATIVE_STORED_VALUE, NATIVE_VALUE_STATUS, NATIVE_VISIBLE, SPAN_METHODS, STATUS_FACT, WRITTEN_FACT, WRITTEN_AT50, isStatusFact, privateFact, isPrivateTag, keyedRefuseFact, refuseFact, refuseReach, NATIVE_VIEW, NATIVE_VIEW_PRESENT, NATIVE_SPAN, NATIVE_ARGUMENT, unreadPayloadFact } from "./methods.js";
import { isRefusal, refusal } from "./format50/refusals.js";
import { argumentOperand50, templateArgumentError50 } from "./template-nodes.js";

/** The prefix of the private fact of a node whose keys have no form (methods.js, refuseFact). */
const REFUSE_PREFIX = "native50:refuse:";
import { Sources } from "./tokens.js";
import { rankerForChart } from "./rank.js";
import { boundaryLocations } from "./boundary.js";
import { eligibleWitnesses } from "./eligible.js";
import { countWork, fault, faults, hooks } from "./testing.js";
import { conditionVariables } from "./grammar.js";
import {rankedFrameTable} from "./ranked-frame.js";
import { clauseChildren, productionClauses, expressionChildren } from "./clause-walk.js";
import { proofLocalTreeOperand } from "./methods.js";
import { tagKey, tagUnion, TagUnion, tagIntersection, tagDifference, isSubset, sameTags, tagSet, compareCodePoints, splitString, ngrams } from "./tags.js";

/**
 * @import { Argument, CharacterClass, Condition, Derivation, DerivationRule, Edge, Expectation, GrammarSymbol, LoweredGrammar, Production, ReadyCondition, Scope, Captured, SpanValue, SymbolTest, TagSet, Term, TermValue } from "./types.js"
 * @import { CloseEvent, CloseObservation } from "./close-observations.js"
 * @import { Token } from "./tokens.js"
 * @import { UnicodeTable } from "./unicode.js"
 */

/**
 * A chart: one set per position of the span it was run over.
 * @typedef {object} Chart
 * @property {ChartSet[]} sets
 * @property {number} start
 * @property {number} end
 * @property {(position: number) => ChartSet} setAt reads a set without
 *   making it: a set the recognizer never reached is empty
 * @property {number} furthest the last position whose set holds an item
 * @property {ParseContext} context
 * @property {ReturnType<typeof rankedFrameTable>|null} frames
 * @property {boolean} [closeRequested]
 * @property {any[]} [boundaryFailures]
 * @property {(item:Item)=>boolean} [rootRequest]
 * @property {(item:Item, selected?:Item[])=>any} [slotFor50]
 * @property {bigint} [lexicalLeft50]
 * @property {FamilySummaries|null} [family]
 * @property {Map<Item,{event:CloseEvent,permitted:boolean}[]>|null} [familyTrace]
 */

/**
 * One eligible completion, detached from the chart and its proof edges.
 * Family qualification fixes the candidate, so its alignment is final here.
 * @typedef {{end:number, tags:TagSet, observation:CloseObservation|null, familyAligned:boolean|null, direct:boolean|null, proof?:Item}} QualifiedObservation
 */

// Interns tag sets, so that an item names a captured part's tags by number.
export class TagInterner {
  constructor() {
    /** @type {TagSet[]} */
    this.sets = [];
    /** @type {Map<bigint|string, number>} */
    this.ids = new Map();
    /** @type {Map<string,bigint>} */
    this.bits = new Map();
    /** @type {WeakMap<TagSet,number>} */
    this.identities = new WeakMap();
  }
  /**
   * @param {TagSet} tags
   * @returns {number}
   */
  intern(tags) {
    // Interned sets remain unchanged throughout their recognition context.
    const known = this.identities.get(tags);
    if (known !== undefined) return known;
    // A bounded, exact bit mask avoids sorting and spelling every member
    // of common profiles. Sets with further names use the string key.
    let key = /** @type {bigint|string} */ (0n);
    for (const tag of tags) {
      let bit = this.bits.get(tag);
      if (bit === undefined) {
        if (this.bits.size === 256) {
          key = tagKey(tags);
          break;
        }
        bit = 1n << BigInt(this.bits.size);
        this.bits.set(tag, bit);
      }
      key = /** @type {bigint} */ (key) | bit;
    }
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.sets.length;
      this.sets.push(tags);
      this.ids.set(key, id);
    }
    this.identities.set(tags,id);
    return id;
  }
  /**
   * @param {number} id
   * @returns {TagSet}
   */
  get(id) {
    return this.sets[id];
  }
}

// An item with more than a few further ways, built in an ambiguous grammar,
// gets an index of them by `previous` and then `child`. A scan of its list
// for each new way would cost the square of their number. Most items have
// one way, so the index is made only when the list grows past this.
const EDGE_SCAN_LIMIT = 8;
/** @type {WeakMap<Item, Map<Item, Set<Item | null>>>} */
const edgeIndexes = new WeakMap();

/**
 * @param {Map<Item, Set<Item | null>>} index
 * @param {Item} previous
 * @param {Item | null} child
 */
function indexEdge(index, previous, child) {
  const children = index.get(previous);
  if (children) children.add(child);
  else index.set(previous, new Set([child]));
}

/** @type {WeakMap<Production[], {patterns:any[], plans:any[][], views:boolean}>} */
const patternDemands = new WeakMap();

/** @param {any} term */
function operandSetOperation(term) {
  return term.union ? "union" : term.intersection ? "intersection" : term.difference ? "difference" : undefined;
}

/** @param {any} term @returns {any} */
function staticPattern(term) {
  const literal = term.pattern ?? term.value?.pattern;
  if (literal) return literal;
  const operation = operandSetOperation(term);
  if (!operation) return null;
  const parts = term[operation].map(staticPattern);
  return parts.every(Boolean) ? {[operation]:parts} : null;
}

/** @param {any} operand @returns {any[]|null} */
function staticView(operand) {
  if (operand.capture !== undefined) return [];
  if (operand.method !== NATIVE_VIEW) return null;
  const prior = staticView(operand.receiver);
  const mask = staticPattern(operand.args[0]);
  return prior && mask ? [...prior,mask] : null;
}

/** @param {Production[]} productions @returns {{patterns:any[],plans:any[][],views:boolean}} */
function demandedPatterns(productions) {
  const old = patternDemands.get(productions);
  if (old) return old;
  // Clauses share terms across expansions. Deduplicate only those terms,
  // never the productions, captures, logical symbols or their metadata.
  const seen = new WeakSet();
  const patterns = [];
  const plans = [];
  let views = false;
  for (let index = productions.length - 1; index >= 0; index--) {
    const production = productions[index];
    const stack = [...productionClauses(production), production.value, production.image,
      production.writtenTags, production.source?.tags, production.source?.value, production.source?.image];
    while (stack.length) {
      const value = /** @type {any} */ (stack.pop());
      if (!value || typeof value !== "object" || seen.has(value)) continue;
      seen.add(value);
      if (value.op === "≅" || value.op === "≇") {
        const pattern = staticPattern(value.right);
        if (pattern) patterns.push(pattern);
        else if (proofLocalTreeOperand(value.right)) views = true;
      }
      if (value.method === NATIVE_VIEW) {
        views = true;
        const plan = staticView(value);
        if (plan) plans.push(plan);
      }
      for (const child of clauseChildren(value)) stack.push(child);
    }
  }
  const found = {patterns,plans,views};
  patternDemands.set(productions, found);
  return found;
}

/** The structural reads reached so far in one stage invocation. */
export class StructuralReads {
  /** @type {Map<string, any>} */
  patterns = new Map();
  /** @type {Map<string, any[]>} */
  plans = new Map();
  size = 0;
  work = 0;

  /** @param {any[]} masks @param {any} pattern @param {any} reader @returns {never} */
  request(masks, pattern, reader) {
    // A restart refines the packed chart with the requested observation.
    // Charge it for the previous observations that it will prepare again.
    let size = this.size + 1;
    const pending = pattern ? [pattern] : [...masks];
    while (pending.length) {
      if (this.work + ++size > ENTRY_LIMIT50) {
        throw refusal(structuralReadError(reader,"the structural observation exceeds its work limit"));
      }
      for (const part of patternParts(pending.pop())) pending.push(part);
    }
    const key = projectionKey(masks,pattern);
    const observations = pattern ? this.patterns : this.plans;
    if (observations.has(key)) throw new Error("a reached structural read did not receive its observation");
    observations.set(key,pattern ?? masks);
    this.size = size;
    this.work += size;
    throw new StructuralPlanRequest();
  }
}

/** @param {any} context @param {number} start @param {number} end @returns {string} */
function patternValue(context,start,end) {
  if(context.recon && !context.recon.raw) {start=context.recon.project[start];end=context.recon.project[end];context=context.recon.observed;}
  const values=context.patternValues ??= new Map();
  const key=`${start}/${end}`;
  let value=values.get(key);
  if(value===undefined) {value=context.tokens.slice(start,end).map((/** @type {any} */ token)=>token.value).join("");values.set(key,value);}
  return value;
}

/** @param {Pick<Production,"elided"|"elidedTest"|"elidedValue">} production @returns {boolean} */
export function omissionAllowed(production) {
  const test = production.elidedTest;
  if (!test) return true;
  const value = production.elidedValue ?? "";
  const tags = new Set([/** @type {string} */ (production.elided)]);
  /** @param {SymbolTest} current @returns {boolean} */
  const holds = current => {
    if (current.inner && !holds(current.inner)) return false;
    if (current.op === "tags") {
      for (const name of current.positive ?? []) if (!tags.has(name)) return false;
      for (const name of current.negative ?? []) if (tags.has(name)) return false;
      return true;
    }
    return (value === current.value) === (current.op === "=");
  };
  return holds(test);
}

/** @param {ParseContext} context @param {string|null} terminal @param {boolean} [typed] @param {string} [value] @param {string|null} [family] @returns {number} */
function omittedState(context, terminal, typed = false, value = "", family = null) {
  const m = context.patterns;
  return m ? m.node(null,m.empty,{terminal:family ?? terminal,unitKey:family ? terminal : undefined,value:/** @type {any} */ (context.lowered).failures50 ? value : "",tags:new Set([terminal,"_Elided"])},undefined,undefined,
    typed ? context.trees?.omitted(/** @type {string} */ (terminal)) : undefined) : -1;
}

/** @param {ParseContext} context @param {string} terminal @param {number} at @returns {number} */
export function structuralRead(context, terminal, at) {
  const machine = context.patterns;
  if (!machine) return -1;
  if (context.synthetic?.[at] && !rawObservations(context)) return machine.empty;
  return machine.node(null, machine.empty, { terminal, value: storedValue(context, at), tags: context.tokens[at].tags });
}

/** The definition's own post-selection clauses read its working root (§4.1).
 * @param {ParseContext} context @param {Item} item @returns {number} */
export function workingStructure(context,item) {
  const machine=context.patterns;
  if(!machine)return item.structure;
  const production=item.production;
  if(production.erased)return machine.node(production.helper ? null : production.lhs,item.prefix,null,context.interner.get(item.tagId),machine.nodeValues ? nodeValueOf(context,context.interner.get(item.tagId),item.origin,item.end) : undefined);
  return production.helper ? machine.node(null,item.structure) : item.structure;
}

/** @param {ParseContext} context @param {Production} production @param {number} dot @param {number} at @param {any} [unit] @returns {number} */
function terminalState(context, production, dot, at, unit = null) {
  const machine = context.patterns;
  if (!machine) return -1;
  if (context.synthetic?.[at] && !rawObservations(context)) {
    if (production.helper && production.elided !== null && dot === 0) return omittedState(context, production.elided,false,production.elidedValue ?? "",production.elidedFamily50);
    return machine.empty;
  }
  const name = production.rhs[dot].name;
  const typed = machine.projections.length && context.trees &&
    (production.walksTrees || dot < (production.treePrefixUntil ?? 0) || localTreeDemand(production).parts.has(dot));
  if (unit) return machine.node(null, machine.empty, {
    terminal: unit.family, unitKey:unit.key, value:unit.producer.bag().value("value") ?? "", tags:unitTags(unit),
  }, undefined, undefined, typed ? terminalIdentity(context,name,at,unit) : undefined);
  const token = context.tokens[at];
  return machine.node(null, machine.empty, { terminal:name, value:storedValue(context,at), tags:token.tags },
    undefined,undefined,typed ? terminalIdentity(context,name,at) : undefined);
}

/** @param {ParseContext} context @param {Production} production @param {number} dot @param {Item|null} previous @param {Item|null} child @param {number} end @returns {{prefix:number,structure:number}} */
function structuralStep(context, production, dot, previous, child, end) {
  const machine = context.patterns;
  if (!machine) return { prefix: -1, structure: -1 };
  const typed = machine.projections.length && context.trees && (production.walksTrees || dot <= (production.treePrefixUntil ?? -1));
  const seal = child && typed && production.rhs[dot-1]?.slot ? machine.typedSeal(sealIdentity(context,child.origin,child.end)) : machine.seal;
  const prefix = previous ? machine.concat(previous.prefix, child ? production.rhs[dot - 1].slot ? seal : child.structure : terminalState(context, production, dot - 1, previous.end, previous.unitFace)) : machine.empty;
  let structure = prefix;
  if (dot === production.rhs.length) {
    if (!production.helper) structure = machine.node(production.lhs, prefix,null,undefined,machine.nodeValues ? patternValue(context,previous?.origin ?? end,end) : undefined,typed ? true : undefined);
    else if (production.rhs.length === 0 && production.elided !== null) structure = omittedState(context, production.elided,!!typed,production.elidedValue ?? "",production.elidedFamily50);
  }
  return { prefix, structure };
}

/**
 * @param {ParseContext} context
 * @param {number} position
 * @returns {number}
 */
function originalPosition(context, position) {
  return context.recon ? context.recon.project[position] : position;
}

/**
 * @param {ParseContext} context
 * @param {Production} production
 * @param {number} position
 * @returns {CloseObservation|null}
 */
function restoredClose(context, production, position) {
  const machine = context.closes;
  if (!machine || !production.observesCloses) return null;
  if (context.synthetic?.[position]) {
    return terminalObservation(context, /** @type {string} */ (production.elided), position);
  }
  const observed = context.recon?.observed ?? context;
  const at = originalPosition(context, position);
  const sourceAt = at > 0 ? observed.tokens[at - 1].source[1] : observed.tokens[0]?.source[0] ?? 0;
  /** @type {CloseEvent} */
  const event = {
    kind: "close",
    terminal: /** @type {string} */ (production.elided),
    at,
    source: [sourceAt, sourceAt],
  };
  if (production.elidedValue !== undefined) {
    event.value = production.elidedValue;
  }
  return machine.event(event);
}

/**
 * @param {ParseContext} context
 * @param {string} terminal
 * @param {number} at
 * @returns {CloseObservation|null}
 */
export function terminalObservation(context, terminal, at) {
  const machine = context.closes;
  if (!machine) return null;
  if (!context.synthetic?.[at]) return machine.empty;
  const token = context.tokens[at];
  /** @type {CloseEvent} */
  const event = { kind: "close", terminal, at: originalPosition(context, at), source: token.source };
  if (token.value !== null) event.value = token.value;
  return machine.event(event);
}

/**
 * @param {ParseContext} context
 * @param {number} state
 * @returns {string|null}
 */
function structuralKey(context, state) {
  if (!context.patterns || state < 0) return null;
  return JSON.stringify(context.patterns.observationKey(state), (_, value) => typeof value === "bigint" ? value.toString() : value);
}

/** @type {WeakMap<import("./ranked.js").RankedGroup,Set<string>>} */
const blockPrivateCaptures = new WeakMap();

/**
 * @param {import("./ranked.js").RankedGroup} group
 * @returns {Set<string>}
 */
function privateCapturesOf(group) {
  const old = blockPrivateCaptures.get(group);
  if (old) return old;
  const names = new Set();
  const pending = [group.expr];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (typeof node.capture === "string") names.add(node.capture);
    for (const child of expressionChildren(node)) pending.push(child);
  }
  blockPrivateCaptures.set(group, names);
  return names;
}

/**
 * @param {ParseContext} context
 * @param {Production} production
 * @returns {unknown[]}
 */
function writtenPrefixKey(context, production) {
  return [production.owner, production.source?.at,
    production.writtenExpression ? context.lowered.ranked.paths.get(production.writtenExpression) : null];
}

/**
 * @param {ParseContext} context
 * @param {GrammarSymbol} symbol
 * @returns {unknown[]}
 */
function prefixSymbolKey(context, symbol) {
  const production = context.lowered.byLhs.get(symbol.name)?.[0];
  return [production?.helper ? writtenPrefixKey(context, production) : symbol.name,
    symbol.terminal, symbol.test];
}

/**
 * @param {ParseContext} context
 * @param {Item} before
 * @param {{origin:number,end:number}} child
 * @param {import("./ranked.js").RankedGroup} group
 * @returns {string}
 */
function blockEntryKey(context, before, child, group) {
  const captures = [];
  const privateNames = privateCapturesOf(group);
  const bound = new Map(before.production.lexicalFrame?.captures ?? []);
  for (let part = before.slots; part; part = part.parent) {
    const name = before.production.captures[part.index].name;
    bound.set(name, part);
  }
  for (const [name, part] of [...bound].sort(([left], [right]) => compareCodePoints(left, right))) {
    if (name.startsWith("\u0000") || privateNames.has(name)) continue;
    const closes = part.observation && context.closes
      ? context.closes.identity(part.observation) : null;
    captures.push([name, originalPosition(context, part.start), originalPosition(context, part.end),
      tagKey(context.interner.get(part.tags)), structuralKey(context, part.structure), closes]);
    if(context.trees)captures[captures.length-1].push(context.trees.semantic(part.treeIdentity));
  }
  const frame = before.production.lexicalFrame;
  const prefix = frame && context.patterns ? context.patterns.concat(frame.prefix, before.prefix) : before.prefix;
  const closePrefix = frame && context.closes
    ? context.closes.concat(frame.observationPrefix ?? context.closes.empty, before.observationPrefix ?? context.closes.empty)
    : before.observationPrefix;
  // The written group and original entry observations survive across runs.
  // Runtime frame IDs and the selected option do not enter this key.
  /** @type {unknown[]} */
  const key = [group.site, originalPosition(context, child.origin), originalPosition(context, child.end),
    originalPosition(context, frame?.namedOrigin ?? before.origin), writtenPrefixKey(context, before.production),
    before.production.rhs.slice(0, before.dot).map(symbol => prefixSymbolKey(context, symbol)),
    structuralKey(context, prefix), captures, closePrefix && context.closes ? context.closes.identity(closePrefix) : null];
  if(context.trees)key.push(context.trees.sequenceSemantic(context.trees.concat(frame?.treePrefix ?? 0,/** @type {any} */ (before).treePrefix ?? 0)));
  return JSON.stringify(key);
}

/**
 * @param {ParseContext} context
 * @param {Item} before
 * @param {Item} child
 * @returns {CloseObservation|null}
 */
function closeChild(context, before, child) {
  const machine = context.closes;
  if (!machine) return null;
  const contribution = child.observation ?? machine.empty;
  const group = before.production.rhs[before.dot].slot;
  if (!group || !contribution.valid) return contribution;
  return machine.event({
    kind: "block",
    key: blockEntryKey(context, before, child, group),
    start: originalPosition(context, child.origin),
    end: originalPosition(context, child.end),
  }, contribution.rules);
}

/**
 * @param {ParseContext} context
 * @param {Production} production
 * @param {number} dot
 * @param {number} origin
 * @param {Item|null} previous
 * @param {Item|null} child
 * @param {number} end
 * @returns {{prefix:CloseObservation,observation:CloseObservation}|null}
 */
function closeStep(context, production, dot, origin, previous, child, end) {
  const machine = context.closes;
  if (!machine || !production.observesCloses) return null;
  let prefix = previous?.observationPrefix ?? machine.empty;
  if (previous && child) {
    prefix = machine.concat(prefix, /** @type {CloseObservation} */ (closeChild(context, previous, child)));
  } else if (previous && context.synthetic?.[end - 1]) {
    prefix = machine.concat(prefix, /** @type {CloseObservation} */ (terminalObservation(context, production.rhs[dot - 1].name, end - 1)));
  }
  prefix = machine.trim(prefix, originalPosition(context, origin), originalPosition(context, end));
  let observation = prefix;
  if (dot === production.rhs.length) {
    if (production.helper && production.rhs.length === 0 && production.elided !== null) {
      observation = /** @type {CloseObservation} */ (restoredClose(context, production, end));
    }
    if (!production.helper) observation = machine.closeRule(observation, production.lhs, originalPosition(context, origin), originalPosition(context, end));
  }
  return { prefix, observation };
}

/**
 * Find the dotted items of the selected proof. A packed item can have two
 * edges with the same final child, so match the full prefix before using
 * the rule entry and capture data of any one edge.
 * @param {DerivationRule} proof @returns {Item[]}
 */
function selectedPrefixes(proof) {
  let candidates = new Map([[proof.item, /** @type {Item|null} */ (null)]]);
  const layers = [candidates];
  for (let index = proof.production.rhs.length - 1; index >= 0; index--) {
    const child = proof.children[index];
    const preceding = new Map();
    for (const item of candidates.keys()) {
      for (const edge of item.edges) {
        const match = "read" in child
          ? edge.kind === "scan" && edge.token === child.start && edge.terminal === child.read.terminal
          : edge.kind === "complete" && edge.child === child.item;
        if (match && "previous" in edge && !preceding.has(edge.previous)) preceding.set(edge.previous, item);
      }
    }
    layers.push(preceding);
    candidates = preceding;
  }
  const first = candidates.keys().next().value;
  if (!first) throw new Error("the selected proof has no matching chart prefix");
  const prefixes = [first];
  for (let index = layers.length - 1; index > 0; index--) {
    prefixes.push(/** @type {Item} */ (layers[index].get(prefixes[prefixes.length - 1])));
  }
  return prefixes;
}

/**
 * Read close evidence from an already chosen proof. The table belongs to
 * publication. Recognition items, erased classes and the ranker never
 * read it. Ranked entries use the actual selected prefix and capture slots.
 * @param {ParseContext} context @param {Derivation} root
 * @returns {WeakMap<Derivation,{observation:CloseObservation,edges:CloseObservation[]}>}
 */
export function selectedCloses(context, root) {
  const machine = /** @type {CloseObservations} */ (context.closes);
  const made = new WeakMap();
  const frames = rankedFrameTable(context);
  /** @param {Derivation} proof @param {any} frame */
  const open = (proof, frame) => {
    if ("read" in proof) return {proof,edges:[],observation:terminalObservation(context,proof.read.terminal,proof.start)};
    const production = {...proof.production,lexicalFrame:frame,observesCloses:true};
    const prefixes = selectedPrefixes(proof);
    const close = proof.item.restores
      ? {prefix:machine.empty,observation:restoredClose(context,production,proof.start)}
      : closeStep(context,production,0,proof.start,null,null,proof.start);
    return {proof,production,prefixes,edges:[],close,index:0,slots:null};
  };
  /** @type {any[]} */
  const pending = [open(root,null)];
  while (pending.length) {
    const current = pending[pending.length - 1];
    const {proof,production,prefixes,edges,close,index} = current;
    if (!production || index === production.rhs.length) {
      made.set(proof,{observation:current.observation ?? close.observation,edges});
      pending.pop();
      continue;
    }
    const before = Object.assign(Object.create(prefixes[index]), {
      production, slots:current.slots, observationPrefix:close.prefix,
    });
    const part = proof.children[index];
    const found = made.get(part);
    if (!found) {
      pending.push(open(part,"read" in part ? null : frames.entry(before,part.production.lhs)));
      continue;
    }
    /** @type {Item|null} */
    const child = "read" in part ? null : Object.assign(Object.create(part.item), {observation:found.observation});
    const contribution = child ? closeChild(context,before,child) : found.observation;
    const slot = production.captureAt[index];
    let captured = slot < 0 ? null : prefixes[index + 1].slots;
    while (captured && captured.index !== slot) captured = captured.parent;
    let observation = contribution;
    if (child && captured && production.captures[slot].terminal) {
      const forwarded = child.production.captures.find(capture => capture.name === production.captures[slot].name);
      observation = forwarded ? found.edges[forwarded.index] ?? contribution : contribution;
    }
    if (captured) current.slots = {...captured,parent:current.slots,observation};
    edges.push(observation);
    current.close = closeStep(context,production,index + 1,proof.start,before,child,part.end);
    current.index++;
  }
  return made;
}

/**
 * The raw close step supplies cycle validity. This separate step records
 * only the query family's deletion states and replaces ranked interiors
 * with the same opaque block that the outside observation reads.
 * @param {ParseContext} context @param {FamilySummaries|null} family
 * @param {Set<string>|null|undefined} members @param {Production} production
 * @param {number} dot @param {number} origin
 * @param {Item|null} previous @param {Item|null} child @param {number} end
 * @param {{observation:CloseObservation}|null} close
 * @returns {import("./family-summaries.js").FamilySummary|null}
 */
function familyStep(context, family, members, production, dot, origin, previous, child, end, close) {
  if (!family || !context.closes) return null;
  if (close && !close.observation.valid) return family.dead;
  if (!previous) {
    if (production.helper && production.rhs.length === 0 && production.elided !== null && close) {
      return family.record(context.closes.list(close.observation.sequence)[0], !!members?.has(production.owner));
    }
    return family.identity;
  }
  let part;
  if (child && production.rhs[dot-1].slot) {
    const block = closeChild(context, previous, child);
    part = block?.valid ? family.join(family.record(context.closes.list(block.sequence)[0], false),
      child.origin === child.end ? family.identity : family.tokens(child.origin, child.end),
      child.origin, child.origin, child.end) : family.dead;
  } else part = child ? child.familySummary ?? family.identity : family.tokens(previous.end, end);
  return family.join(previous.familySummary ?? family.identity, part, origin, previous.end, end);
}

// What a parse and every nested parse it starts share.
export class ParseContext {
  /**
   * @param {LoweredGrammar} lowered
   * @param {Token[]} tokens
   * @param {string[]} sourceText the text's code points
   * @param {UnicodeTable} unicode
   * @param {TagInterner} [interner] the interner of another context whose
   *   tag numbers this one shares, as the check of engine §7 shares the
   *   main parse's
   * @param {StructuralReads} [structuralReads]
   */
  constructor(lowered, tokens, sourceText, unicode, interner, structuralReads) {
    this.lowered = lowered;
    /** @type {Map<string, any> | undefined} */
    this.unitFamilies50 = undefined;
    /** @type {Set<string> | undefined} */
    this.unitLeftSensitive = undefined;
    /** @type {bigint} */
    this.unitLeftNames = 0n;
    /** @type {Map<string, import("./format50/unit-selectors.js").UnitSelector> | undefined} */
    this.unitNeighbors50 = undefined;
    /** @type {Map<string,{terminal?:string,test:SymbolTest}>|undefined} */
    this.physicalNeighbors50 = undefined;
    /** @type {import("./format50/unit-vocabulary.js").DefaultUnitVocabulary | undefined} */
    this.unitDefault50 = undefined;
    /** @type {Map<Production,import("./format50/unit-vocabulary.js").UnitVocabulary> | undefined} */
    this.unitOutput50 = undefined;
    /** @type {((production:Production,name:string)=>import("./format50/unit-vocabulary.js").UnitVocabulary)|undefined} */
    this.unitCaptured50 = undefined;
    /** @type {Map<string,()=>string> | undefined} */
    this.unitPayloads50 = undefined;
    /** @type {((family: string, start: number, left: bigint, purpose: string, demand?: (source: EntryRun50, project?: EntryProjection50) => void) => any) | undefined} */
    this.unitAt50 = undefined;
    /** @type {Map<string, string> | undefined} */
    this.unitTargets50 = undefined;
    /** @type {((restored:ParseContext, originalAt:number[])=>void)|undefined} */
    this.restoreUnits50 = undefined;
    this.boundaries = boundaryMachine(lowered.productions);
    /** @type {any} */
    this.emissionBoundaries = null;
    const demands = demandedPatterns(lowered.productions);
    const patterns = [...demands.patterns, ...structuralReads?.patterns.values() ?? [],
      ...(lowered.resolution?.steps ?? []).map(step => step.pattern).filter(pattern => hasPathStep(pattern) || rankingChildren(pattern))];
    const plans = [...demands.plans, ...structuralReads?.plans.values() ?? []];
    this.structuralReads = structuralReads;
    this.patterns = patterns.length || plans.length || demands.views ? new PatternMachine(patterns,plans) : null;
    // A tag test of a pattern on a node whose keys have no tag form fails
    // where a reader reads it (patterns.js).
    if (this.patterns) this.patterns.refusalOf = (tag,key) => {
      if (key === undefined || reachesKeys50(refuseReach(tag), new Set([hexOfText(key)]))) return refusalOf(this,tag);
    };
    this.closeRules = closeDemands(lowered);
    /** @type {CloseObservations|null} */
    this.closes = this.closeRules.size ? new CloseObservations() : null;
    /** @type {TreeIdentities|null} */ this.trees = lowered.treeComparisons ? new TreeIdentities() : null;
    if (this.patterns?.projections.length) this.patterns.trees = this.trees;
    /** @type {Map<string,number>|null} */ this.treeSeals = this.trees ? new Map() : null;
    this.tokens = tokens;
    /** Where each run of the tokens lies in the text (engine §1). */
    this.sources = new Sources(tokens);
    this.sourceText = sourceText;
    this.unicode = unicode;
    this.interner = interner || new TagInterner();
    // Each sequence of captured parts that an item of this context has,
    // made once (captureAfter).
    /** @type {Map<string, NonNullable<Captured>>} */
    this.captured = new Map();
    /**
     * How the recognizer reads elidable optionals: null as engine §4 says,
     * "reconstruction" in the mode of engine §7.4, or "mandatory", the old
     * contract, where an elidable optional is never empty (a fault).
     * @type {null | "reconstruction" | "mandatory"}
     */
    this.mode = null;
    /**
     * For each token, whether it is a synthetic token of engine §7.2, by
     * its provenance; null where none is.
     * @type {boolean[] | null}
     */
    this.synthetic = null;
    /**
     * On the context of the reconstructed input of engine §7, how its
     * observations reach the stage's input; null elsewhere.
     * @type {Reconstruction | null}
     */
    this.recon = null;
    /** Whether the check of engine §7 is running over this context's input. */
    this.checking = false;
    /**
     * Each token's exact stored value, for symbol tests and value(),
     * cached on its first observation (engine §4, §5).
     * @type {(string | undefined)[]}
     */
    this.storedValues = new Array(tokens.length);
    /**
     * For each position, the first token at or after it whose value is not
     * empty, made on the first value test. A test then skips a run of
     * silent tokens in one step, rather than walking it each time.
     * @type {Int32Array | null}
     */
    this.nextSounding = null;
    // The most places a dot can be in one production, for numbering the
    // items of a set (see itemKey).
    this.dots = lowered.productions.reduce((most, production) => Math.max(most, production.rhs.length + 1), 1);
    /** @type {Map<string, QueryAnswer>} */
    this.nested = new Map();
    /** @type {Map<string, {held: boolean, demands: NestedDemand50[]}>} */
    this.prefixAnswers50 = new Map();
    /** @type {Map<string, QualifiedObservation[]>} */
    this.qualified = new Map();
    /** @type {Set<string>} */
    this.inProgress = new Set();
    /** @internal Collect failure paths for an ordinary stage with diagnostic clauses. */
    this.diagnose50 = false;
    /** @internal A query reached only by a private ordinary return. */
    this.privateReturn50 = false;
    /** Where the input of the recognition now running begins. */
    this.inputStart = 0;
    /** Where it ends. */
    this.inputEnd = tokens.length;
    /** @type {[number,number] | undefined} the bounds in original token coordinates */
    this.ambient = lowered.format50 ? [0,tokens.length] : undefined;
    /**
     * When set, the recognizer records what happens at one position of the
     * top-level parse, for diagnostics (see diagnostics.js, trace).
     * @type {{position: number, events: TraceEvent[], depth: number} | null}
     */
    this.trace = null;
  }
}

/**
 * How the recognition of the reconstructed input R observes the stage's
 * input O (engine §7.3, §7.5).
 * @typedef {object} Reconstruction
 * @property {ParseContext} observed the context of O, the main parse's,
 *   whose memo and active queries the check shares
 * @property {number[]} project π: for each position of R, the number of
 *   original tokens before it
 * @property {boolean} raw whether observations read R itself, as the old
 *   contract did (a fault)
 * @property {boolean} [rawSilent] whether the witness membership read ignores silent ranking
 * @property {Map<string, ParseContext>} faulty the contexts of queries
 *   that a fault sends elsewhere, by fault
 */

/**
 * Something the recognizer did at the traced position: an item predicted,
 * advanced or completed there, or an advance that a condition refused.
 * @typedef {object} TraceEvent
 * @property {"predicted" | "advanced" | "completed" | "dropped"} kind
 * @property {Production} production
 * @property {number} dot the dot of the item made, or of the item refused
 * @property {number} origin
 * @property {Condition} [condition] for a drop, the condition that failed
 * @property {SymbolTest} [test] for a drop, the test of the symbol the item
 *   would have advanced over, which did not hold
 */

// A chart item: a production with a dot, its origin, and its captured
// parts; `end` is the position of the set that holds it.
//
// A long text makes millions of items, almost every one built one way only,
// so an item holds its first way itself rather than as an edge in a list:
// the item it advanced, `previous`, null for a prediction, and the completed
// item it advanced over, `child`, null for a read, whose token and terminal
// the item implies. Each further way is an edge in `more`.
export class Item {
  /**
   * @param {Production} production
   * @param {number} dot
   * @param {number} origin
   * @param {Captured} slots
   * @param {Item | null} previous
   * @param {Item | null} child
   */
  constructor(production, dot, origin, slots, previous, child) {
    this.production = production;
    this.dot = dot;
    this.origin = origin;
    this.slots = slots;
    /** @type {any} */
    this.boundary = null;
    /** @type {BoundaryAnnotations|null} */
    this.boundaryAnnotations = null;
    this.prefix = -1;
    this.structure = -1;
    /** @type {CloseObservation|null} */
    this.observationPrefix = null;
    /** @type {CloseObservation|null} */
    this.observation = null;
    /** @type {import("./family-summaries.js").FamilySummary|null} */
    this.familySummary = null;
    this.tagId = -1;
    this.end = -1;
    this.previous = previous;
    this.child = child;
    /** @type {Edge[] | null} */
    this.more = null;
    // In the reconstruction mode (engine §7.4): whether every step that
    // made the item is strict, and whether the item is the restoration of
    // an elidable optional, a read of the synthetic token at its origin.
    this.strict = false;
    this.restores = false;
    this.queued = true;
    this.silentSettled50 = false;
    /** @type {{proofs: import("./rank.js").WinningProofs, resolved: boolean} | undefined} */
    this.silentChoice50 = undefined;
    // The running value status of the children of a format 50 production
    // that joins the values of its children (valueStatus): 0 where the
    // children so far give the join of their input.
    this.status50 = 0;
  }
  get complete() {
    return this.dot === this.production.rhs.length;
  }
  /** @internal Offers of the last ordinary read for a subsequent unit entry. */
  unitLast = 0n;
  /** @internal @type {any} The selected unit when this item reads a unit terminal. */
  unitFace = undefined;
  /** @internal @type {Set<string>|undefined} The qualified offers of a terminal action. */
  neighborOffers50 = undefined;

  /**
   * Every way the item was built, in the order they were found.
   * @returns {Edge[]}
   */
  get edges() {
    /** @type {Edge} */
    let first;
    if (this.restores) first = { kind: "restore", token: this.origin, terminal: /** @type {string} */ (this.production.elided) };
    else if (this.previous === null) first = SEED;
    else if (this.child === null) first = { kind: "scan", previous: this.previous, token: this.previous.end, terminal: this.production.rhs[this.dot - 1].name };
    else first = { kind: "complete", previous: this.previous, child: this.child };
    return this.more === null ? [first] : [first, ...this.more];
  }
}

/**
 * Whether a derivation of a completed item through its last edge takes the
 * item part [from, to) of its production at zero width: the dots at the two
 * ends of the part stand at one position. An item at a dot stands at its
 * end, and an item before it is one of its edges.
 * @param {Item | null} previous the item at the dot before the last
 * @param {number} dots the number of symbols of the production
 * @param {number} origin
 * @param {number} end
 * @param {number} from
 * @param {number} to
 * @returns {boolean}
 */
function emptyItemPart(previous, dots, origin, end, from, to) {
  if (from === to) return true;
  /** @type {[Item | null, number, number | null][]} */
  const pending = [[previous, dots - 1, to === dots ? end : null]];
  const seen = new Set();
  while (pending.length) {
    const [item, dot, target] = /** @type {[Item | null, number, number | null]} */ (pending.pop());
    const position = item ? item.end : dot === 0 ? origin : undefined;
    if (position === undefined) continue;
    // The end of the part fixes the position that its start needs.
    const wanted = dot === to ? position : target;
    if (wanted !== null && position !== wanted) continue;
    if (wanted !== null && dot === from) return true;
    if (!item || dot === 0) continue;
    const key = `${item.production.id}:${item.dot}:${item.origin}:${item.end}:${wanted}`;
    if (seen.has(item) && seen.has(key)) continue;
    seen.add(item);
    seen.add(key);
    for (const edge of item.edges) if ("previous" in edge && edge.previous) pending.push([edge.previous, dot - 1, wanted]);
  }
  return false;
}

export class ChartSet {
  /** @param {number} position */
  constructor(position) {
    this.position = position;
    /** @type {Item[]} */
    this.items = [];
    /** @type {Map<number | string, Item>} */
    this.index = new Map();
    /** @type {Item[]} */
    this.queue = [];
    this.head = 0;
    /** @type {Map<string, Item[]>} */
    this.waiting = new Map();
    /** @type {Map<string, Item[]>} */
    this.nullable = new Map();
    /**
     * The rules already predicted here, each with whether that prediction
     * was strict (engine §7.4).
     * @type {Map<string, boolean>}
     */
    this.predicted = new Map();
    /**
     * The rules predicted here with productions not made items, since they
     * begin with a terminal the next token does not carry; kept for saying
     * what could have come next (see expectedAt). A rule, not each of its
     * productions for ordinary rules: a long text skips millions. Bound
     * productions retain the lexical conditions that already passed.
     * @type {(string | Production)[]}
     */
    this.skipped = [];
  }
}

/**
 * A nested parse whose answer is not yet known, which the evaluation that
 * needs it halts for (engine §4). The recognizer then parses that span on a
 * stack of its own, so that a chain of nested parses costs heap and not the
 * call stack. The evaluation returns HALT. Each part of it that has more
 * to do adds a frame of what is left as HALT leaves it (pause). The answer
 * then goes through the frames, the innermost first, and the evaluation
 * goes on from where it halted. Starting it again would evaluate
 * the parts before the halt once for each query, the square of their number.
 */
class Pending {
  /**
   * @param {ParseContext} context
   * @param {"whole" | "prefix" | "suffix" | "tags"} kind
   * @param {string} rule
   * @param {number} start
   * @param {number} end
   * @param {[number, number] | null} at the span in R that fault F21 keys
   *   a query of the check by
   * @param {string} key what the answer is remembered by
   * @param {boolean} unseen whether fault F25 hides the parse from the
   *   check for parses already running
   */
  constructor(context, kind, rule, start, end, at, key, unseen) {
    /** @type {any} */
    this.slot = null;
    this.context = context;
    this.kind = kind;
    this.rule = rule;
    this.start = start;
    this.end = end;
    this.at = at;
    this.key = key;
    this.unseen = unseen;
    /** @type {[number,number] | undefined} */ this.ambient = undefined;
    this.receiverEnd = end;
    this.errorFree = false;
    /** @type {((items:Item[])=>void)|undefined} */
    this.proofs = undefined;
    this.observeProofs = false;
    /** @type {((error: GencmuError) => void) | null} */
    this.failedRequest = null;
    /** @type {((source: EntryRun50) => void) | null} */
    this.readFaults = null;
    /** @type {import("./testing.js").QueryWindow50 | undefined} */
    this.observedWindow = undefined;
    /** The count of aligned queries when the query halted (engine §4.3). */
    this.asked = 0;
    /** @type {import("./types.js").AlignedSpan|null} */
    this.aligned = null;
    /** @type {string|null} */
    this.qualificationKey = null;
    /**
     * What the halted evaluation has left to do, the innermost part first.
     * Each frame takes the value of the part inside it and gives its own,
     * or HALT where it halts again.
     * @type {((value: any) => any)[]}
     */
    this.frames = [];
  }
}

/**
 * What an evaluation returns where it halts for a nested parse. It is a
 * value, not a throw, since a long text halts hundreds of thousands of
 * times. A throw through each part that saves a frame costs far more than
 * a comparison in each.
 */
const HALT = Symbol("halt");

/** @typedef {typeof HALT} Halt */

/**
 * The nested parse that the evaluation now halting halts for. Only one is
 * ever in flight, since the recognizer takes it before anything else is
 * evaluated.
 * @type {Pending | null}
 */
let halting = null;

/**
 * Adds a frame to the halt that leaves a part of an evaluation.
 * @param {(value: any) => any} frame what the part does with the value of
 *   the part inside it that halted
 * @returns {Halt}
 */
function pause(frame) {
  /** @type {Pending} */ (halting).frames.push(frame);
  return HALT;
}

/**
 * Takes the nested parse that an evaluation halted for.
 * @returns {Pending}
 */
function takeHalt() {
  const halt = /** @type {Pending} */ (halting);
  halting = null;
  return halt;
}

/** The keys that a status of a value reads. */
const VALUE_KEYS50 = new Set(["value", "image"].map(name => [...new TextEncoder().encode(name)].map(byte => byte.toString(16).padStart(2, "0")).join("")));
/** The reads of the tags of a capture that a test of some keys makes (compareWith). */
const KEYED_READS50 = new WeakSet();

// Invalid restoration ends the current step or Boolean boundary assignment.
const INVALID_RESTORATION = Symbol("invalid restoration");
/** @type {WeakMap<(value:any)=>any, ()=>any>} */
const restorationRecoveries = new WeakMap();
/** @type {WeakMap<(value:any)=>any, (error: GencmuError)=>any>} */
const faultRecoveries = new WeakMap();

/**
 * Runs an action whose grammar error becomes a value, across the halts of
 * nested parses too.
 * @template T
 * @param {()=>T|Halt} action
 * @param {(error: GencmuError)=>T} failed
 * @returns {T|Halt}
 */
function faultStep(action, failed) {
  try {
    const value = action();
    if (value !== HALT) return value;
    const frame = (/** @type {any} */ result) => result;
    faultRecoveries.set(frame, failed);
    return pause(frame);
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    return failed(error);
  }
}

/**
 * @template T
 * @param {()=>T|Halt} action
 * @param {()=>T} failed
 * @returns {T|Halt}
 */
function restorationStep(action, failed) {
  try {
    const value = action();
    if (value !== HALT) return value;
    const frame = (/** @type {any} */ result) => result;
    restorationRecoveries.set(frame, failed);
    return pause(frame);
  } catch (error) {
    if (error !== INVALID_RESTORATION) throw error;
    return failed();
  }
}

/**
 * Goes on with a halted evaluation: the answer goes through its frames, the
 * innermost first. A frame that halts again keeps the frames outside it,
 * which the new halt adds after its own.
 * @param {((value: any) => any)[]} frames
 * @param {any} value
 * @returns {any}
 */
function proceed(frames, value) {
  for (let index = 0; index < frames.length; index++) {
    try {
      value = frames[index](value);
    } catch (error) {
      if (error instanceof GencmuError) {
        while (++index < frames.length && !faultRecoveries.has(frames[index])) {}
        const recover = faultRecoveries.get(frames[index]);
        if (!recover) throw error;
        value = recover(error);
      } else {
        if (error !== INVALID_RESTORATION) throw error;
        while (++index < frames.length && !restorationRecoveries.has(frames[index])) {}
        const recover = restorationRecoveries.get(frames[index]);
        if (!recover) throw error;
        value = recover();
      }
    }
    if (value === HALT) {
      const inner = /** @type {Pending} */ (halting).frames;
      for (let outer = index + 1; outer < frames.length; outer++) inner.push(frames[outer]);
      return HALT;
    }
  }
  return value;
}

/**
 * One recognition in progress, and the nested parse it answers, if it is
 * one. `resume` goes on until the chart is done, or until it halts for a
 * nested parse, which it returns.
 * @typedef {object} Run
 * @property {ParseContext} context
 * @property {(answer?: boolean | TagSet | GencmuError) => Chart | Pending} resume goes
 *   on, with the answer of the nested parse it halted for, if it did
 * @property {Pending | null} query
 * @property {number} outerStart the bounds of the context's input before
 *   the run, which it restores when it ends
 * @property {[number,number] | undefined} outerAmbient
 * @property {number} outerEnd
 * @property {EntryRun50 | null} [entries50] the supports of entry faults
 *   that the run reached
 * @property {boolean} [returnFaults50]
 */

/**
 * Runs the recognizer over tokens[start, end) with `rule` as the start rule.
 * @param {ParseContext} context
 * @param {string} rule
 * @param {number} start
 * @param {number} end
 * @param {boolean} [unit] collect lexical completions within the ambient interval
 * @param {bigint} [left] lexical offers for a unit's entry
 * @returns {Chart}
 */
export function recognize(context, rule, start, end, unit = false, left = 0n) {
  return drive(startRun(context, rule, start, end, null, null, null, unit, null, left));
}

/** @internal Read a diagnostic target at its original entry in the stage.
 * @param {ParseContext} context @param {string} rule @param {number} start
 * @param {number} end @param {any} frame @param {bigint} [left]
 */
export function recognizeTrial50(context, rule, start, end, frame, left = 0n) {
  return drive(startRun(context, rule, start, end, null, null, {frame,left}));
}

/** @internal Read the failed sites of a strict target on a retained episode.
 * @param {ParseContext} outer @param {string} rule @param {number} start @param {number} end @param {any} frame @param {bigint} [left] */
export function recognizeStrict50(outer, rule, start, end, frame, left = 0n) {
  const context = Object.assign(Object.create(Object.getPrototypeOf(outer)), outer, {
    nested:new Map(), qualified:new Map(), inProgress:new Set(outer.inProgress), trace:null,
  });
  return drive(startRun(context,rule,start,end,null,null,{frame,left,collect:true}));
}

/**
 * Enter the designated written alternative in a private context.
 * @internal
 * @param {ParseContext} context @param {string} rule @param {number} start
 * @param {number} end @param {any} frame @param {Production[]} entry @param {{path:number[],target:string,at:number}} call
 * @param {bigint} [left]
 */
export function recognizePrivate50(context, rule, start, end, frame, entry, call, left = 0n) {
  return drive(startRun(context, rule, start, end, null, null, {frame,entry,call,left}));
}

/**
 * Resume one ordinary waiting edge with the strict or query completion
 * supplied by its caller. The original chart keeps its selected return.
 * @internal
 * @param {ParseContext} outer
 * @param {Item} waiter
 * @param {Item} child
 * @param {number} end
 */
export function recognizeReturn50(outer, waiter, child, end) {
  if (!child.complete || waiter.end !== child.origin || child.end > end) {
    throw new Error("a substituted completion must start at its waiting call and end within its replay");
  }
  const context = Object.assign(Object.create(Object.getPrototypeOf(outer)), outer, {
    nested: new Map(), qualified: new Map(), inProgress: new Set(outer.inProgress), trace: null,
  });
  const entry = {frame: waiter.production.lexicalFrame, transfer: {waiter, child}};
  return drive(startRun(context, waiter.production.lhs, waiter.origin, end, null, null, entry));
}

/**
 * Evaluates something outside any recognition, such as a tag term of an
 * emission (engine §11). A nested parse it needs runs first, and the
 * evaluation goes on from where it halted.
 * @template T
 * @param {() => T | Halt} evaluation
 * @returns {T}
 */
export function settled(evaluation) {
  /** @type {T | Halt} */
  let value = evaluation();
  while (value === HALT) {
    const halt = takeHalt();
    drive(startQuery(halt));
    value = proceed(halt.frames, queryAnswer(halt.kind, /** @type {QueryAnswer} */ (halt.context.nested.get(halt.key))));
  }
  return value;
}

// A query failure keeps its own view, bounds and active query chain. Two
// predicates can then test the same failure against different callers.
/** @param {Pending} query */
function failedQueryKey(query) {
  const context = query.context;
  return JSON.stringify([query.key, query.start, query.end, context.inputStart, context.inputEnd,
    context.mode, [...context.inProgress]]);
}

/** @param {Pending} query */
function openQueryKey50(query) {
  return query.kind + "/" + failedQueryKey(query);
}

/**
 * Runs a recognition and the nested parses it needs, each on a stack of
 * runs, not of calls. A run that halts for a nested parse waits below the
 * run that answers it, and then goes on from where it halted.
 *
 * JavaScript has the generator trampoline of trampoline.js, but conditions
 * and terms run at almost every step, and as generators they would cost
 * far more. They run as ordinary calls, and only a halt saves frames.
 * @param {Run} root
 * @returns {Chart}
 */
function drive(root) {
  /** @type {Run[]} */
  const runs = [root];
  /** @type {WeakMap<ParseContext,Map<string,GencmuError>>} */
  const failures = new WeakMap();
  /** @type {WeakMap<ParseContext,Map<string,{source:EntryRun50,answer:boolean|TagSet}>>} */
  const openAnswers = new WeakMap();
  /** @type {boolean | TagSet | GencmuError | undefined} */
  let answer;
  try {
    for (;;) {
      const run = runs[runs.length - 1];
      try {
        const chart = run.resume(answer);
        answer = undefined;
        if (chart instanceof Pending) {
          const known = failures.get(chart.context);
          if (known && chart.failedRequest) answer = known.get(failedQueryKey(chart));
          if (answer instanceof GencmuError && chart.observedWindow) hooks.queryFailure50?.(chart.observedWindow,answer);
          if (answer !== undefined) continue;
          const open = chart.readFaults && openAnswers.get(chart.context)?.get(openQueryKey50(chart));
          if (open) {
            chart.readFaults?.(open.source);
            answer = open.answer;
          } else runs.push(startQuery(chart));
          continue;
        }
        const open = run.query?.readFaults && run.entries50?.nested.size ? run.entries50 : null;
        if (run.returnFaults50 || open) run.entries50?.returnToReader(chart);
        else run.entries50?.settle(true);
        runs.pop();
        endRun(run);
        if (run.query !== null) {
          answer = settle(run.query, chart, !open);
          if (open) {
            const query = run.query;
            query.readFaults?.(open);
            let known = openAnswers.get(query.context);
            if (!known) openAnswers.set(query.context, known = new Map());
            known.set(openQueryKey50(query),{source:open,answer});
          }
          // Only this query limit settled these seeds. An extension needs
          // its own chart. The exact answer already has its normal memo.
          if (run.entries50) discardSuffixRun(run.query);
        }
        if (runs.length === 0) return chart;
      } catch (error) {
        const query = run.query;
        if (!(error instanceof GencmuError)) throw error;
        if (!query?.failedRequest) {
          if (query?.observedWindow) hooks.queryFailure50?.(query.observedWindow,error);
          throw error;
        }
        // A witness settles its own boundary. Its fault returns to the
        // predicate at the requester's position, even for a negative test.
        if (runs[runs.length - 1] === run) {
          try {
            run.entries50?.settle(false);
          } catch (prior) {
            if (!(prior instanceof GencmuError)) throw prior;
            error = prior;
          }
          runs.pop();
          endRun(run);
        }
        discardSuffixRun(query);
        answer = /** @type {GencmuError} */ (error);
        if (query.observedWindow) hooks.queryFailure50?.(query.observedWindow,answer);
        let known = failures.get(query.context);
        if (!known) failures.set(query.context, known = new Map());
        known.set(failedQueryKey(query), answer);
      }
    }
  } catch (error) {
    if (error instanceof GencmuError) {
      for (const run of runs) if (!run.returnFaults50) run.entries50?.settle(false);
    }
    throw error;
  } finally {
    // A parse that failed frees its place and its bounds, as one that
    // finished does, the innermost first.
    for (let index = runs.length - 1; index >= 0; index--) endRun(runs[index]);
  }
}

/**
 * The run that answers a nested parse: its span alone, with its rule as the
 * start rule. A parse in progress is known by its rule and span, whatever
 * the kind of query, so that alternating kinds cannot hide a query about a
 * span from inside its own parse (engine §4).
 * @param {Pending} query
 * @returns {Run}
 */
function startQuery(query) {
  const { context, rule, start, end, unseen } = query;
  // The recursion that fault F25 lets through ends at a bound, not in
  // running out of memory.
  if (unseen && unseenDepth >= UNSEEN_DEPTH) throw new Error("F25: the queries of the check recurse without end");
  const circular = requireInactive(context,rule,start,query.receiverEnd);
  if (!unseen) context.inProgress.add(circular);
  else unseenDepth++;
  if (query.aligned) sharingOf(context).alignedActive++;
  if (query.aligned && hooks.alignedQuery) hooks.alignedQuery(1);
  if (context.trace) context.trace.depth++;
  const suffix = isEnds(query.kind) ? suffixRequests.get(query) : undefined;
  if (suffix) {
    sharingOf(context).suffixActive++;
    if (suffix.run) {
      const run = suffix.run;
      run.outerStart = context.inputStart;
      run.outerEnd = context.inputEnd;
      run.outerAmbient = context.ambient;
      context.ambient = query.ambient ?? context.ambient;
      run.query = query;
      context.inputStart = start;
      context.inputEnd = end;
      /** @type {(end:number)=>void} */ (suffix.extend)(end);
      return run;
    }
  }
  const run = startRun(context, rule, start, end, query);
  if (suffix) suffix.run = run;
  return run;
}

/** @param {ParseContext} context @param {string} rule @param {number} start @param {number} end @returns {string} */
function requireInactive(context, rule, start, end) {
  const circular = "parse\u0001" + rule + "\u0001" + start + "\u0001" + end;
  if (context.inProgress.has(circular)) {
    rule = context.lowered.queryNames.get(rule) ?? rule;
    throw new GencmuError("grammar",
      `a condition asks whether its own span parses as ${rule} from inside the parse of that span as ${rule}: ` +
      `the grammar defines ${rule} in terms of itself over the same text`, { rule });
  }
  return circular;
}

/**
 * Ends a run: restores the bounds of its context's input and, for a nested
 * parse, frees its place.
 * @param {Run} run
 */
function endRun(run) {
  const { context, query } = run;
  context.inputStart = run.outerStart;
  context.inputEnd = run.outerEnd;
  context.ambient = run.outerAmbient;
  if (query === null) return;
  const suffix = isEnds(query.kind) ? suffixRequests.get(query) : undefined;
  if (suffix) {
    sharingOf(context).suffixActive--;
  }
  if (!query.unseen) context.inProgress.delete("parse\u0001" + query.rule + "\u0001" + query.start + "\u0001" + query.receiverEnd);
  else unseenDepth--;
  if (query.aligned) sharingOf(context).alignedActive--;
  if (query.aligned && hooks.alignedQuery) hooks.alignedQuery(-1);
  if (context.trace) context.trace.depth--;
}

/**
 * Remembers the answer of a nested parse from its chart. Only the items
 * with an eligible witness count.
 * @param {Pending} query
 * @param {Chart} chart
 * @param {boolean} [remember]
 * @returns {boolean | TagSet}
 */
function settle(query, chart, remember = true) {
  const { context, rule, start } = query;
  const kind = /** @type {string} */ (query.kind);
  /** @type {{accepted:boolean,tags:TagSet,proofs?:Item[]}} */
  let entry;
  let shared = false;
  if (isEnds(kind) && !query.proofs) {
    const state = /** @type {SuffixState} */ (suffixRequests.get(query));
    state.dependent ||= sharingOf(context).asked !== query.asked;
    entry = {accepted:state.answers.get(query.end) ?? false,tags:suffixTags(state).get(query.end) ?? tagSet()};
  } else {
    const allEnds = !!query.aligned || kind.startsWith("prefix") || kind.startsWith("part");
    const anyStart = isEnds(kind) || kind.startsWith("part");
    /** @type {Item[]} */
    const witnesses = [];
    for (const set of allEnds ? chart.sets : [chart.setAt(chart.end)]) {
      if (!set) continue;
      for (const item of set.items) if (item.complete && (anyStart || item.origin === start) &&
          (item.production.cycleReturn ?? item.production.lhs) === rule && !!item.production.closeRequested === !!chart.closeRequested) witnesses.push(item);
    }
    const eligible = eligibleWitnesses(chart,boundaryWitnesses(chart,witnesses),query.errorFree);
    if (query.aligned) {
      const constraint = query.aligned;
      const qualified = eligible.map(item => ({
        end:item.end,tags:context.interner.get(item.tagId),observation:item.observation ?? null,
        familyAligned:chart.family ? !!item.familySummary && chart.family.accepts(item.familySummary,item.end) : null,
        direct:chart.familyTrace && context.closes ? deletionTest(context.closes.list(constraint.observation.sequence),
          chart.familyTrace.get(item) ?? [],chart.start,Math.min(constraint.candidateEnd,item.end)) : null,
        ...(query.proofs && {proof:item}),
      }));
      if (remember && sharingOf(context).suffixActive === 0 && query.qualificationKey !== null) context.qualified.set(query.qualificationKey,qualified);
      entry = alignedAnswer(context,kind,constraint,qualified,!!query.proofs);
    } else {
      const tags = new TagUnion();
      for (const item of eligible) tags.add(context.interner.get(item.tagId));
      entry = {accepted:eligible.length > 0,tags:tags.result(),...(query.proofs && {proofs:eligible})};
      shared = !query.proofs;
    }
  }
  query.proofs?.(entry.proofs ?? []);
  if (remember) {
    if (sharingOf(context).suffixActive === 0) context.nested.set(query.key,entry);
    if (shared) rememberShared(query,{accepted:entry.accepted,tags:[...entry.tags]});
  }
  return queryAnswer(kind,entry);
}

/** @typedef {boolean|{accepted:boolean,tags:TagSet,proofs?:Item[]}} QueryAnswer */
/** @param {string} kind @param {QueryAnswer} entry @returns {boolean|TagSet} */
function queryAnswer(kind, entry) {
  return typeof entry === "boolean" ? entry : kind === "tags" || kind.endsWith("-tags") ? entry.tags : entry.accepted;
}
/** @param {string} kind @returns {boolean} */
function isEnds(kind) { return kind === "suffix" || kind === "suffix-tags"; }

/**
 * Filter one qualification for this request's endpoint and close constraints.
 * @param {ParseContext} context
 * @param {string} kind
 * @param {import("./types.js").AlignedSpan} constraint
 * @param {QualifiedObservation[]} qualified
 * @param {boolean} [keepProofs]
 * @returns {{accepted:boolean,tags:TagSet,proofs?:Item[]}}
 */
function alignedAnswer(context, kind, constraint, qualified, keepProofs = false) {
  const aligned = qualified.filter(item => {
    if (item.end > constraint.matchEnd || kind.replace(/-tags$/, "") !== "prefix" && item.end !== constraint.matchEnd) return false;
    const answer = !!item.observation && (item.familyAligned
      ?? !!context.closes?.aligned(constraint.observation,item.observation,Math.min(constraint.candidateEnd,item.end)));
    if (item.direct !== null && hooks.familyAlignment) hooks.familyAlignment(answer, !!item.observation?.valid && item.direct);
    return answer;
  });
  const tags = new TagUnion();
  for (const item of aligned) tags.add(item.tags);
  return {accepted:aligned.length !== 0,tags:tags.result(),
    ...(keepProofs && {proofs:aligned.flatMap(item => item.proof ? [item.proof] : [])})};
}

// What a run does next. A step that halts for a nested parse keeps its
// place and the frames of its evaluation, and goes on from there once the
// answer is known. A completed item has no step of its own, since its tags
// are evaluated by the advance that makes it. Its step is the advance of
// its waiting items.
/** Take the next entry of the queue. */
const NEXT = 0;
/** Predict a rule's productions, from the one at the step's index on. */
const PREDICT = 1;
/** Advance an item over the empty constituents of a set, from the index on. */
const EMPTIES = 2;
/** Advance an item over a token. */
const TERMINAL = 3;
/** Advance the items that wait for a completed item, from the index on. */
const WAITERS = 4;

// The parts of a prediction or an advance, after any tag term that a fault
// evaluates first: its conditions, its tag term, and the item it makes.
const PART_CONDITIONS = 0;
const PART_TAGS = 1;
const PART_ITEM = 2;

/** @type {WeakMap<LoweredGrammar,ReturnType<typeof silentCycleRoutes>>} */
const silentRoutes = new WeakMap();
/** @param {LoweredGrammar} lowered */
function routesOf(lowered) {
  if (!silentRoutes.has(lowered)) silentRoutes.set(lowered,silentCycleRoutes(lowered));
  return silentRoutes.get(lowered);
}

/**
 * Starts a run over tokens[start, end) with `rule` as the start rule. The
 * run holds its chart, where its queue stands, and the step it is in.
 * @param {ParseContext} context
 * @param {string} rule
 * @param {number} start
 * @param {number} end
 * @param {Pending | null} query the nested parse it answers, if any
 * @param {(() => void) | null} [continuation] charges a step for a diagnostic read inside the current window
 * @param {{frame: any, transfer?: {waiter:Item, child:Item}, entry?: Production[], call?:{path:number[],target:string,at:number}, collect?:boolean, left?:bigint } | null} [trial] the entry of a demanded diagnostic target
 * @param {boolean} [unitRun]
 * @param {any} [probe]
 * @param {bigint} [unitLeft]
 * @returns {Run}
 */
function startRun(context, rule, start, end, query, continuation = null, trial = null, unitRun = false, probe = null, unitLeft = 0n) {
  const rootLeft = trial?.left ?? probe?.left ?? trial?.transfer?.waiter.production.unitLeft ?? unitLeft;
  const suffix = query && isEnds(query.kind) ? suffixRequests.get(query) : undefined;
  const contains = /** @type {string | undefined} */ (query?.kind) === "part" || /** @type {string | undefined} */ (query?.kind) === "part-tags";
  const suffixProofs = !!query?.proofs && isEnds(query.kind);
  const scanning = suffix || contains || suffixProofs;
  const prefixQuery = contains || query?.kind === "prefix" || /** @type {string|undefined} */ (query?.kind) === "prefix-tags";
  const matchEnd = query?.ambient && query.aligned ? query.aligned.matchEnd : end;
  /** @param {number} at @param {boolean} complete */
  const closedRoot = (at, complete) => at === (probe ? outerEnd : matchEnd) || complete && prefixQuery && at <= matchEnd;
  const outerStart = context.inputStart;
  const outerEnd = context.inputEnd;
  const outerAmbient = context.ambient;
  context.ambient = query?.ambient ?? outerAmbient;
  context.inputStart = continuation || trial || unitRun || probe || query?.slot ? outerStart : start;
  context.inputEnd = trial || probe || query?.slot ? outerEnd : end;
  const inquiryStart = context.inputStart;
  const { lowered, tokens } = context;
  const deferFaults = !!context.boundaries && !!/** @type {any} */ (lowered).failures50;
  const cycleRoutes = routesOf(lowered);
  const actualSites = [...lowered.guardFailures50?.values() ?? []].some(error => RANGE_ORIGINS50.has(error));
  /** @type {any[]} */
  let boundaryFailures = [];
  const boundarySeen = new Set();
  /** @type {ChartSet[]} */
  const sets = [];
  // A set is made when something first looks at it: once a set is empty,
  // every later one is, and a nested parse over the rest of a long text
  // stops there.
  /** @type {(position: number) => ChartSet} */
  const setAt = (position) => sets[position - start] || (sets[position - start] = new ChartSet(position));
  const dots = context.dots;
  const width = (suffix ? tokens.length : end) - start + 1;
  const closeRoot = !!query?.aligned || !!query?.observeProofs && !!context.closes;
  const members = query?.aligned?.family ? lowered.families.get(query.aligned.family) : null;
  const family = members && query?.aligned && context.closes
    ? new FamilySummaries(context.closes, query.aligned.observation, start, query.aligned.candidateEnd) : null;
  // Only the conformance switch retains a marked proof for the independent
  // deletion test. Production runs retain only unmarked observations.
  const familyTrace = family && hooks.familyAlignment ? new Map() : null;
  // Ordinary and observed uses share the grammar, but have different
  // prediction and completion identities. Otherwise a demand inside a
  // parenthesis also splits unrelated paragraphs into all close sequences.
  const dependencies = queryDependencies(lowered);
  const sensitiveQueries = dependencies.hasPrefixReads ? dependencies.request : null;
  const requests = new WeakMap();
  let requestId = 0;
  /** @param {Item | null} waiter @returns {any} */
  function lookup(waiter) {
    if (!waiter || !sensitiveQueries?.has(waiter.production.rhs[waiter.dot]?.name)) return null;
    let request = requests.get(waiter);
    if (request) return request;
    const source = waiter.production;
    const signature = [source.id, waiter.dot, waiter.origin, waiter.end,
      waiter.boundary?.id, source.lexicalFrame?.id, waiter.slots?.id, waiter.tagId, waiter.status50].join("/");
    const parent = source.request;
    for (let ancestor = parent; ancestor; ancestor = ancestor.parent) {
      if (ancestor.signature === signature) {
        requests.set(waiter, ancestor);
        ancestor.entries.add(waiter);
        return ancestor;
      }
    }
    request = { id: ++requestId, parent, signature, entries: new Set([waiter]) };
    requests.set(waiter, request);
    return request;
  }
  /** @type {Map<string,Production>} */
  const variants = new Map();
  /** @param {Production} production @param {number|boolean} requested @param {bigint} left @param {any} request @param {number} privatePath @returns {Production} */
  const variant = (production, requested, left, request, privatePath) => {
    const omitted = !production.elidedFamily50 && production.elided && production.rhs.length === 0
      ? resolveDefaultUnit(production.elided,context.unitDefault50) : null;
    if (!context.closes && !context.trees && !left && !request && privatePath < 0 && !omitted) return production;
    const key = `${production.id}/${production.lexicalFrame?.id ?? -1}/${requested}/${left}/${request?.id ?? 0}/${privatePath}`;
    let found = variants.get(key);
    if (found) return found;
    const elided = omitted && production.elided !== null ? omitted.ambiguous
      ? {routeFault50:ambiguousDefaultUnit(production.elided,production.source?.at)} : {elidedFamily50:omitted.family} : {};
    found = {...production,...elided, unitLeft:left, request, privatePath, baseProduction:production.baseProduction ?? production,
      closeRequested:!!(Number(requested)&1),
      treeRequested:!!(Number(requested)&2),
      walksTrees:!!context.trees && (!!(Number(requested)&2) && !production.erased || production.treeRoot && localTreeDemand(production).whole),
      treePrefixUntil:context.trees ? localTreeDemand(production).prefixUntil : 0,
      observesTrees:!!context.trees && (!!(Number(requested)&2) || production.treeRoot && localTreeDemand(production).whole || localTreeDemand(production).prefixUntil>0),
      observesCloses:!!context.closes && (!!(Number(requested)&1) || localCloseDemand(production,lowered).whole)};
    variants.set(key, found);
    return found;
  };
  const prefixTable = context.closes ? queryPrefixes(lowered) : null;
  /** @param {Item} item @returns {boolean} */
  const requestCloses = item => {
    if (!context.closes) return false;
    if (item.production.observesCloses) return true;
    const demand = localCloseDemand(item.production,lowered);
    if (!demand.parts.has(item.dot)) return false;
    const rules = demand.queries.get(item.dot);
    const child = prefixTable?.get(item.production.rhs[item.dot].name);
    const token = tokens[item.end];
    if (!rules || !child || child.nullable || child.leadingClose || !token || context.recon) return true;
    for (const rule of rules) {
      const prefix = prefixTable?.get(rule);
      if (!prefix || prefix.nullable) return true;
      for (const terminal of prefix.first) if (reads(context,terminal,token,item.end)) return true;
    }
    return false;
  };
  /** @param {Item} item */
  const requestChild = context.trees ? (/** @type {Item} */ item) => {
    const symbol=item.production.rhs[item.dot];
    const tree=!!context.trees && ((item.production.walksTrees || item.dot<(item.production.treePrefixUntil??0)) && !symbol.slot || localTreeDemand(item.production).parts.has(item.dot));
    return Number(requestCloses(item)) | (tree ? 2 : 0);
  } : requestCloses;
  /** @param {string} name @param {any} frame @param {number|boolean|undefined} requested */
  const demandKey = (name, frame, requested) =>
    (frame ? `${name}/${frame.id}` : name) + (requested ? `/observed${Number(requested)}` : "");
  const lexical = lowered.ranked?.groups.length || lowered.contextual ? rankedFrameTable(context) : null;
  /** @param {Item} item */
  const sensitive = context.unitLeftSensitive;
  /** @param {Item} item */
  const entryLeft = item => item.origin < item.end ? item.unitLast : item.production.unitLeft ?? 0n;
  /** @param {bigint | undefined} left */
  const leftKey = left => left ? "/left" + left : "";
  /** @param {any} request */
  const slotKey = request => request ? "/slot" + request.id : "";
  /** @param {number | undefined} depth */
  const privateKey = depth => depth === undefined || depth < 0 ? "" : "/private" + depth;
  /** @param {Item | null} waiter */
  const privateChild = waiter => {
    const depth = waiter?.production.privatePath ?? -1;
    const path = trial?.call?.path;
    return path && depth >= 0 && depth + 1 < path.length && path[depth] === waiter?.dot ? depth + 1 : -1;
  };
  /** @param {Item} item */
  const waitingKey = item => {
    const name = item.production.rhs[item.dot].name;
    const frame = lexical?.entry(item,name);
    return demandKey(item.production.rhs[item.dot].cycleCall ?? name,frame,requestChild(item))+leftKey(sensitive?.has(name) ? entryLeft(item) : undefined) + slotKey(lookup(item)) + privateKey(privateChild(item));
  };
  /** @param {Production} production */
  const completionKey = production => demandKey(production.cycleReturn ?? production.lhs,production.lexicalFrame,Number(production.closeRequested) | (production.treeRequested ? 2 : 0))+leftKey(production.unitLeft) + slotKey(production.request) + privateKey(production.privatePath);

  // Work inside a silent call stays local until its same-cut alternatives
  // are ready. Waiting callers receive only the local best readings.
  /** @type {Map<string, Item[]>} */
  const silentPending = new Map();
  /** @type {Set<string>} */
  const silentSettled = new Set();
  /** @param {Item} item */
  const silentKey = item => JSON.stringify([completionKey(item.production), item.origin, item.end,
    item.boundary?.id, item.strict, item.restores]);
  /** @param {Item} item */
  const silentRefusal = item => refusal(new GencmuError("grammar",
    "a silent call has another proof after its boundary settled", {
      document: item.production.source?.document,
      line: item.production.source?.at.line,
      column: item.production.source?.at.column,
    }));
  /**
   * A held completion can still make a same-cut alternative of a waiting
   * rule. Let that child return before comparing the callers' readings.
   * @param {Item[]} items
   */
  const silentDependencies = items => {
    const dependencies = new Set();
    const pending = items.map(item => ({ key: completionKey(item.production), origin: item.origin }));
    const seen = new Set();
    const nullable = queryPrefixes(lowered);
    while (pending.length) {
      const { key, origin } = /** @type {NonNullable<ReturnType<typeof pending.pop>>} */ (pending.pop());
      const id = JSON.stringify([key, origin]);
      if (seen.has(id)) continue;
      seen.add(id);
      for (const waiter of setAt(origin).waiting.get(key) ?? []) {
        const production = waiter.production;
        const canReturn = production.rhs.slice(waiter.dot + 1).every(symbol => !symbol.terminal && symbol.cycleWidth !== "nonempty" && nullable.get(symbol.name)?.nullable);
        if (!canReturn) continue;
        const caller = completionKey(production);
        if (production.silent) dependencies.add(JSON.stringify([caller, waiter.origin]));
        pending.push({ key: caller, origin: waiter.origin });
      }
    }
    return dependencies;
  };

  /** @param {ChartSet} set */
  const settleSilent = set => {
    if (!silentPending.size) return false;
    const blocked = new Set();
    for (const [key, items] of silentPending) {
      const dependencies = silentDependencies(items);
      for (const [other, candidates] of silentPending) {
        if (other === key) continue;
        const candidate = candidates[0];
        if (dependencies.has(JSON.stringify([completionKey(candidate.production), candidate.origin]))) blocked.add(other);
      }
    }
    if (blocked.size === silentPending.size) throw silentRefusal([...silentPending.values()][0][0]);
    const peek = (/** @type {number} */ at) => sets[at - start] || new ChartSet(at);
    const chart = { sets, start, end: set.position, setAt: peek, furthest: set.position, context,
      frames: lexical, closeRequested: !!query?.aligned, family, familyTrace, boundaryFailures };
    for (const [key, items] of silentPending) {
      if (blocked.has(key)) continue;
      const ranker = rankerForChart(chart,true);
      const ranked = ranker.rank(items);
      /** @type {Map<Item, import("./rank.js").WinningProofs[]>} */
      const selected = new Map();
      if (ranked) {
        let work = 0;
        ranker.visitWinningReturns((root, proofs) => {
          const item = root.slotOriginal ?? root;
          const best = selected.get(item);
          if (best) best.push(proofs);
          else selected.set(item, [proofs]);
        }, () => {
          if (++work > ENTRY_LIMIT50) {
            const place = items[0].production.source;
            throw refusal(new GencmuError("grammar", "the winning proofs of a silent call exceed its work limit",
              { document: place?.document, line: place?.at.line, column: place?.at.column }));
          }
        });
      }
      for (const item of items) {
        const best = selected.get(item);
        item.silentSettled50 = true;
        item.silentChoice50 = best && { proofs: ranker.winningUnion(best), resolved: ranked?.verdict === "resolved" };
        if (best) set.queue.push(item);
      }
      silentSettled.add(key);
      silentPending.delete(key);
    }
    return silentPending.size > 0 || set.head < set.queue.length;
  };

  /** @type {EntryRun50 | null} */
  let entries50 = null;
  /** @param {Item} item */
  const rootRequest = item => {
    if (trial?.transfer) return item.production === trial.transfer.waiter.production && item.origin === start;
    if (trial?.entry) return trial.entry.includes(item.production.baseProduction ?? item.production) && item.origin === start;
    if (probe?.returning) return !callers(item).length;
    if ((item.production.cycleReturn ?? item.production.lhs) !== rule) return false;
    const key = completionKey(item.production);
    return item.origin === start && key === demandKey(rule, trial?.frame ?? probe?.frame ?? null, closeRoot) + leftKey(rootLeft) ||
      !!scanning && key === demandKey(rule, null, closeRoot);
  };
  /** @param {Item} item @returns {Item[]} */
  const callers = item => selectedReturnCallers50.get(item) ??
    setAt(item.origin).waiting.get(completionKey(item.production)) ?? probe?.outerCallers?.(item) ?? [];
  /** @param {Production} production @param {number} origin @param {Item | null} item @param {Item[]} [selected] */
  const slotFor = (production,origin,item,selected) => {
    const entries = production.request?.entries;
    const inherited = query?.slot;
    if (inherited && origin === query?.start) return inherited;
    return {
      start, outerCallers:callers, entries, item, faultRun:trackEntries,
      /** @param {any} machine @param {number} at */
      prefixEntries(machine, at) {
        const pending = selected?.length ? [...selected] : item ? [item] : [...entries ?? []];
        const seen = new Set(), records = new Map();
        while (pending.length) {
          const previous = pending.pop();
          if (seen.has(previous)) continue;
          seen.add(previous);
          if (previous.end === at && previous.end > previous.origin) {
            const left = entryLeft(previous);
            const record = previous.boundary;
            records.set(`${record?.id ?? -1}/${left}`,{record,left});
          } else if (previous.origin === at) pending.push(...callers(previous));
          else for (const edge of previous.edges) if ("previous" in edge) pending.push(edge.previous);
        }
        return records.size ? [...records.values()]
          : inherited?.prefixEntries(machine,at) ?? [{record:machine?.empty,left:production.unitLeft ?? 0n}];
      },
    };
  };
  const settledSlots = new WeakMap();
  /** @param {Item} item @param {Item[]} [selected] */
  const slotFor50 = (item,selected) => {
    if (selected?.length) return slotFor(item.production,item.origin,item,selected);
    if (!settledSlots.has(item)) settledSlots.set(item,slotFor(item.production,item.origin,item));
    return settledSlots.get(item);
  };
  /** @type {Item[] | null} */
  const failures = (trial?.transfer || trial?.entry || trial?.collect || context.diagnose50 && !query && !continuation && !trial) ? [] : null;
  /** @type {Map<Item, any> | null} */
  const unitFailures = (failures || unitRun) && context.unitFamilies50 ? new Map() : null;
  const trackEntries = () => {
    return entries50 ??= run.entries50 = new EntryRun50(context, inquiryStart, callers, rootRequest, () => probe ? outerEnd : end, closedRoot, waiter => {
      const set = setAt(waiter.end);
      const key = waitingKey(waiter);
      return set.items.filter(item => item.dot === 0 && item.origin === waiter.end && completionKey(item.production) === key);
    });
  };
  /** @param {Item} item @param {GencmuError} error @param {"entry"|"advance"|"omission"|"query"} [step] */
  const entryAt = (item, error, step = "entry") => {
    if (!context.privateReturn50) trackEntries().request(item, error, step);
  };

  /** @type {Set<Item>|null} */
  let growthRequests = null;
  /** @param {Item} item @param {GrammarSymbol} symbol */
  const templateRequest = (item, symbol) => {
    if (context.privateReturn50 || !symbol.flow50) return;
    if (continuation) {
      if (symbol.pendingCall50 || !growingReturns50(item, callers).next().done) throw ENTRY_UNSUPPORTED50;
      return;
    }
    if (context.boundaries) trackEntries().requestGrowth(item);
    else {
      (growthRequests ??= new Set()).add(item);
      for (const support of growingReturns50(item, callers)) throw support.error;
    }
  };

  // The witness adds no input to the step that demanded it.
  /** @param {Production} production @param {number} dot @param {number} origin @param {number} at @param {Captured} slots @param {Item|null} previous @param {Item|null} child @param {StepScope} step */
  const queryRequester = (production, dot, origin, at, slots, previous, child, step) => {
    const prefix = boundaryStep(context, production, dot, origin, at, previous, child, step.obligations ?? [], () => {}, true);
    if (!prefix) return null;
    const item = new Item(production, dot, origin, slots, previous, child);
    item.end = at;
    item.boundary = prefix.record;
    item.boundaryAnnotations = prefix.annotations;
    return item;
  };
  /** @param {Parameters<typeof queryRequester>} args */
  const saveQueryRequest = (...args) => {
    if (!deferFaults && !/** @type {any} */ (lowered).failures50) return;
    const request = /** @type {Pending} */ (halting);
    request.failedRequest = error => {
      if (!context.boundaries) {
        const [production,dot,origin,at,slots,previous,child] = args;
        const item = new Item(production,dot,origin,slots,previous,child);
        item.end = at;
        throw scanSites50(item,error,callers)[0].error;
      }
      const item = queryRequester(...args);
      if (item) entryAt(item, error, "query");
    };
    const receive = predicateRequester(...args);
    request.readFaults = source => receive({source,kind:"predicate"});
  };
  /** @param {Parameters<typeof queryRequester>} args */
  const predicateRequester = (...args) =>
    (/** @type {NestedDemand50} */ demand) => {
      if (context.privateReturn50) return;
      if (continuation) throw ENTRY_UNSUPPORTED50;
      const item = queryRequester(...args);
      if (item) trackEntries().requestNested(item, demand);
    };

  // The reconstruction mode of engine §7.4, or the old contract's
  // mandatory optionals (a fault); null for the ordinary mode of §4.
  const mode = context.mode;
  const synthetic = context.synthetic;
  const reading = mode === "reconstruction" ? readingOf(lowered) : null;
  const twoItems = mode === "reconstruction" && fault("F17", "items");

  // Adds the item `previous` makes advanced over `child`, or over the token
  // before the set when `child` is null; a prediction when both are null.
  // `strict` says whether the step that makes it is strict (engine §7.4).
  /** @type {(set: ChartSet, production: Production, dot: number, origin: number, slots: Captured, previous: Item | null, child: Item | null, tagId: number, strict?: boolean, obligations?: any[], status50?: number, fault50?: any) => void} */
  const add = (set, production, dot, origin, slots, previous, child, tagId, strict = false, obligations = [], status50 = 0, fault50 = null) => {
    // A strict item never completes (engine §7.4).
    if (strict && dot === production.rhs.length) return;
    // An item of a repetition or a chain of format 50 that can match no
    // tokens fails where a completed item takes it at zero width
    // (grammar.js, checkBraceItems).
    const part = /** @type {any} */ (production).itemPart50;
    let own = fault50;
    if (part && dot === production.rhs.length && emptyItemPart(previous, dot, origin, set.position, part.from, part.to)) own ??= part.error;
    // Without neighbor tests, a fault of a completion has no obligation to
    // wait for, and it fails at once.
    if (own && context.privateReturn50) return;
    if (own && (!context.boundaries || continuation)) {
      if (continuation || !RANGE_ORIGINS50.has(own)) throw own;
      const demand = new Item(production, dot, origin, slots, previous, child);
      demand.end = set.position;
      throw scanSites50(demand, own, callers)[0].error;
    }
    const fail = (/** @type {any} */ literal, /** @type {number} */ at, /** @type {import("./boundary-annotations.js").BoundarySource|undefined} */ annotation) => boundaryFailures.push({literal,at,end:set.position,annotation});
    const bounded = boundaryStep(context,production,dot,origin,set.position,previous,child,obligations,fail);
    const boundary = bounded?.record ?? null;
    if (context.boundaries && !bounded) return;
    own ??= bounded?.fault50;
    if (own && context.privateReturn50) return;
    if (own && continuation) throw own;
    const root = dot === production.rhs.length && (production.cycleReturn ?? production.lhs) === rule && origin === start && set.position === end;
    if (context.boundaries && !query && !continuation && !trial && !unitRun && !probe && root &&
        !context.boundaries.accepts(boundary,literal => {
          const edge = boundary.start & literal.bit ? "start" : "end";
          fail(literal,edge === "start" ? origin : set.position,bounded?.annotations[edge].get(literal.bit));
        })) return;
    // Boundary records contain this frame's obligations. Defer a fault
    // until its actual continuation and callers also support the proof.
    const marked = own || entries50 && (entries50.marked.has(previous) || entries50.marked.has(child));
    const step = !own || ENTRY_FAULTS50.has(own) ? "entry"
      : production.helper && own === /** @type {any} */ (production).emptyError50 && production.elided !== null
        ? "omission" : "advance";
    const projected = structuralStep(context, production, dot, previous, child, set.position);
    if((context.patterns?.nodeTags || context.patterns?.nodeValues) && !production.helper && dot === production.rhs.length) projected.structure = context.patterns.node(production.lhs,projected.prefix,null,context.interner.get(tagId),context.patterns.nodeValues ? nodeValueOf(context,context.interner.get(tagId),origin,set.position) : undefined,context.patterns.projections.length && production.walksTrees ? true : undefined);
    // Local clauses already ran against structuralStep's working view (§4.1).
    if (context.patterns && production.erased && dot === production.rhs.length) {
      projected.structure = production.emptyExport ? context.patterns.empty : production.helper ? context.patterns.seal : context.patterns.node(production.lhs,context.patterns.seal,null,context.interner.get(tagId),context.patterns.nodeValues ? nodeValueOf(context,context.interner.get(tagId),origin,set.position) : undefined, context.patterns.projections.length && production.treeRequested ? true : undefined);
    }
    const tree = context.trees ? treeStep(context,production,dot,previous,child,set.position,true) : null;
    const close = closeStep(context,production,dot,origin,previous,child,set.position);
    const summary = familyStep(context, family, members, production, dot, origin, previous, child, set.position, close);
    // Lexical entry offers partition actual requests. Ordinary dominance
    // uses boundary records, which exclude names used only by late readers.
    let unitLast = previous?.unitLast ?? 0n;
    if (context.unitLeftNames && set.position > origin) {
      if (previous && set.position > previous.end) {
        if (child) unitLast = child.unitLast;
        else {
          const names = context.boundaries?.names;
          unitLast = names?.get(production.rhs[dot - 1].name) ?? 0n;
          unitLast |= previous.unitFace?.last ?? 0n;
          unitLast |= names?.get(LEXICAL_ACTION50) ?? 0n;
          if (!previous.unitFace && !context.synthetic?.[previous.end]) {
            for (const tag of context.tokens[previous.end].tags) unitLast |= names?.get(tag) ?? 0n;
          }
          for (const offer of previous.neighborOffers50 ?? []) unitLast |= names?.get(offer) ?? 0n;
        }
      }
      if (dot === production.rhs.length && !production.helper) {
        unitLast |= context.boundaries?.names.get(production.lhs) ?? 0n;
      }
      const machine = context.boundaries;
      let wanted = context.unitLeftNames;
      for (let faults = unitLast & (machine?.faultBits ?? 0n); faults; faults &= faults - 1n) {
        const bit = faults & -faults;
        if ((machine?.offerFaults.get(bit)?.target ?? 0n) & wanted) wanted |= bit;
      }
      unitLast &= wanted;
    }
    let key = itemKey((production.id * dots + dot) * width + origin - start, slots);
    // Two prefixes whose children give different stored values stay apart.
    if (production.unitLeft) key += leftKey(production.unitLeft);
    if (production.request) key += slotKey(production.request);
    const selectedCallers = probe?.returning && previous ? selectedReturnCallers50.get(previous) : undefined;
    if (selectedCallers) key += "/selected-return" + slotIdentity(selectedCallers);
    key += privateKey(production.privatePath);
    if (unitLast) key += `/unit-last${unitLast}`;
    if (status50) key += `/v${status50}`;
    if (tree) key += `/t${tree.treePrefix}/${tree.treeIdentity}`;
    if (production.closeRequested || production.treeRequested) key = `${key}/observed${Number(production.closeRequested) | (production.treeRequested ? 2 : 0)}`;
    if (production.lexicalFrame) key = `${key}/f${production.lexicalFrame.id}`;
    if (context.patterns) key = `${key}/${projected.prefix}/${projected.structure}`;
    if (close) key = `${key}/c${close.prefix.id}/${close.observation.id}`;
    if (summary) key = `${key}/family${summary.id}`;
    if (boundary) key = `${key}/b${boundary.id}`;
    if (marked) key += "/entry";
    if (own && step !== "entry") key += `/x${faultId50(own)}`;
    if (twoItems && strict) key = "strict" + key;
    let item = set.index.get(key);
    if (item) {
      if (own) entryAt(item, own, step);
      entries50?.advanced(item, previous, child, !!marked);
      if (bounded) item.boundaryAnnotations?.merge(bounded.annotations);
      // One ordinary step makes an item ordinary. It is then processed
      // again, for what strictness held back (engine §7.4), unless a fault
      // leaves it as it was processed (F32:queue).
      if (item.strict && !strict && !fault("F32:queue")) {
        item.strict = false;
        if (!item.queued) {
          item.queued = true;
          set.queue.push(item);
        }
      }
      // The symbol before an item's dot fixes the kind of all its edges,
      // and the item fixes a read's token and terminal: two edges are the
      // same when they have the same `previous` and `child`. A prediction
      // has no other edge, since nothing else puts a dot at the start.
      if ((item.previous === previous && item.child === child) || previous === null) return;
      const more = item.more || (item.more = []);
      if (more.length < EDGE_SCAN_LIMIT) {
        for (const edge of more) {
          if (hooks.work) countWork(hooks.work, "edgeChecks");
          if (edge.kind === "scan" && edge.previous === previous) return;
          if (edge.kind === "complete" && edge.previous === previous && edge.child === child) return;
        }
      } else {
        let index = edgeIndexes.get(item);
        if (!index) {
          index = new Map();
          // Each way counts as it is indexed, so that an index built again
          // for each new way fails its budget.
          for (const edge of more) {
            if (hooks.work) countWork(hooks.work, "edgeChecks");
            if (edge.kind === "scan") indexEdge(index, edge.previous, null);
            else if (edge.kind === "complete") indexEdge(index, edge.previous, edge.child);
          }
          edgeIndexes.set(item, index);
        }
        if (hooks.work) countWork(hooks.work, "edgeChecks");
        const children = index.get(previous);
        if (children && children.has(child)) return;
        indexEdge(index, previous, child);
      }
      if (hooks.work) countWork(hooks.work, "packedEdges");
      if (item.silentSettled50) throw silentRefusal(item);
      if (child === null) more.push({ kind: "scan", previous, token: previous.end, terminal: production.rhs[dot - 1].name });
      else more.push({ kind: "complete", previous, child });
      return;
    }
    item = new Item(production, dot, origin, slots, previous, child);
    if (selectedCallers) selectedReturnCallers50.set(item,selectedCallers);
    if (boundary && !boundarySeen.has(boundary.id)) {
      boundarySeen.add(boundary.id);
      if (hooks.work) countWork(hooks.work,"boundaryRecords");
    }
    item.boundary = boundary;
    item.unitLast = unitLast;
    if (bounded) item.boundaryAnnotations = bounded.annotations;
    item.prefix = projected.prefix;
    if(tree)Object.assign(item,tree);
    item.structure = projected.structure;
    item.observationPrefix = close?.prefix ?? null;
    item.observation = close?.observation ?? null;
    item.familySummary = summary && family ? family.take(summary) : null;
    if (familyTrace && context.closes) {
      let records = previous ? familyTrace.get(previous) ?? [] : [];
      if (previous && child) {
        const block = production.rhs[dot-1].slot && closeChild(context, previous, child);
        records = records.concat(block ? context.closes.list(block.sequence).map(event => ({event, permitted:false})) : familyTrace.get(child) ?? []);
      } else if (!previous && production.helper && production.rhs.length === 0 && production.elided !== null && close?.observation.valid) {
        records = context.closes.list(close.observation.sequence).map(event => ({event, permitted:!!members?.has(production.owner)}));
      }
      familyTrace.set(item, records);
    }
    item.strict = strict;
    if (hooks.work) { countWork(hooks.work, "items"); countWork(hooks.work, "packedEdges"); }
    item.end = set.position;
    const trace = context.trace;
    if (trace && trace.depth === 0 && set.position === trace.position) {
      const kind = dot === production.rhs.length ? "completed" : dot === 0 ? "predicted" : "advanced";
      trace.events.push({ kind, production, dot, origin });
    }
    item.tagId = tagId;
    item.status50 = status50;
    if (own) entryAt(item, own, step);
    entries50?.advanced(item, previous, child, !!marked);
    set.items.push(item);
    set.index.set(key, item);
    set.queue.push(item);
    const next = production.rhs[dot];
    if (next && !next.terminal) {
      // Most lists hold one item, and an array made with its first element
      // is a fraction of the size an empty one grows to on its first push.
      const waitKey = waitingKey(item);
      const waiting = set.waiting.get(waitKey);
      if (waiting) waiting.push(item);
      else set.waiting.set(waitKey, [item]);

    }
    if (dot === production.rhs.length && origin === set.position) {
      let nullable = set.nullable.get(completionKey(production));
      if (!nullable) set.nullable.set(completionKey(production), (nullable = []));
      nullable.push(item);
    }
  };

  // The restoration of an elidable optional at a position (engine §7.4):
  // its empty production read over the one synthetic token there, where
  // that token is compatible with the optional. It has no tags.
  /** @type {(set: ChartSet, production: Production) => void} */
  const restore = (set, production) => {
    const position = set.position;
    if (position >= end || !(/** @type {boolean[]} */ (synthetic)[position])) return;
    // A fault loses the restoration of the first synthetic token, and with
    // it the witness of the chosen derivation, while other readings can
    // survive (F28).
    if (fault("F28") && /** @type {boolean[]} */ (synthetic).indexOf(true) === position) return;
    const token = tokens[position];
    if (token.unitFamily50 !== production.elidedFamily50 || !token.tags.has(/** @type {string} */ (production.elided))) return;
    const test = production.elidedTest;
    if (test && !fault("F11", "restore") && !testHolds(context, test, position, position + 1, token.tags)) return;
    const target = setAt(position + 1);
    const structure = omittedState(context, production.elided,!!(context.patterns?.projections.length && production.treeRequested),
      production.elidedValue ?? "",production.elidedFamily50);
    const tree = context.trees ? treeStep(context,production,0,null,null,position) : null;
    let key = itemKey((production.id * dots) * width + position - start, null);
    if (production.closeRequested || production.treeRequested) key = `${key}/observed${Number(production.closeRequested) | (production.treeRequested ? 2 : 0)}`;
    if (production.lexicalFrame) key = `${key}/f${production.lexicalFrame.id}`;
    if (context.patterns) key = `${key}/${context.patterns.empty}/${structure}`;
    const observation = restoredClose(context,production,position);
    if (observation) key = `${key}/c${context.closes?.empty.id}/${observation.id}`;
    // A restoration whose item exists is another way to build it. Each
    // lookup counts, so that a search slower than the index fails a budget.
    if (hooks.work) countWork(hooks.work, "edgeChecks");
    if (context.boundaries) key = `${key}/b${context.boundaries.empty.id}`;
    if(tree)key += `/t${tree.treePrefix}/${tree.treeIdentity}`;
    if (target.index.has(key)) return;
    const item = new Item(production, 0, position, null, null, null);
    item.boundary = context.boundaries?.empty ?? null;
    item.prefix = context.patterns?.empty ?? -1;
    item.structure = structure;
    item.observationPrefix = context.closes?.empty ?? null;
    item.observation = observation;
    if(tree)Object.assign(item,tree);
    item.restores = true;
    if (hooks.work) { countWork(hooks.work, "items"); countWork(hooks.work, "packedEdges"); }
    item.end = position + 1;
    // It has the tags of the empty production, none, unless a fault gives
    // it the synthetic token's (F7:restoration).
    item.tagId = context.interner.intern(fault("F7:restoration") ? token.tags : tagSet());
    target.items.push(item);
    target.index.set(key, item);
    target.queue.push(item);
  };

  // The prediction in progress: its set and rule, whether it is strict,
  // what the set held of the rule before, the production it is at, and
  // whether it skipped one. A prediction that halts for a nested parse goes
  // on from that production.
  /** @type {ChartSet} */
  let predictSet = /** @type {any} */ (null);
  let predictName = "";
  let predictPrivate = false;
  let predictPath = -1;
  let predictLeft=0n;
  /** @type {any} */
  let predictRequest;
  let predictCloses = 0;
  let predictStrict = false;
  /** @type {any} */
  let predictFrame = null;
  /** @type {boolean | undefined} */
  let predictBefore;
  let predictIndex = 0;
  let predictSkipped = false;

  // Begins the prediction of a rule in a set: false when it adds nothing.
  /** @type {(set: ChartSet, name: string, strict?: boolean, frame?: any, requested?: number|boolean, left?: bigint, waiter?:Item | null) => boolean} */
  const beginPredict = (set, name, strict = false, frame = null, requested = 0, left=0n, waiter=null) => {
    const request = lookup(waiter);
    const path = privateChild(waiter);
    const key = demandKey(name,frame,requested)+leftKey(left)+slotKey(request)+privateKey(path);
    // A rule's productions are the same at every prediction in one set:
    // predicting them again would only rebuild items that already exist. A
    // strict prediction (engine §7.4) leaves some out, so an ordinary one
    // after it adds them.
    const before = set.predicted.get(key);
    // A fault keeps the strict prediction, and predicts nothing more
    // (F32:predict).
    if (before === false || (before === true && (strict || fault("F32:predict")))) return false;
    set.predicted.set(key, strict);
    predictLeft=left;
    predictPrivate = false;
    predictPath = path;
    predictRequest = request;
    predictFrame = frame;
    predictCloses = Number(requested);
    predictSet = set;
    predictName = name;
    predictStrict = strict;
    predictBefore = before;
    predictIndex = 0;
    predictSkipped = false;
    return true;
  };

  // Predicts the productions of the prediction in progress, from the one
  // it is at on, or returns HALT where one halts for a nested parse. The
  // frames of the halt finish that production, and the run moves past it.
  // Each part of a production's prediction that halts saves a frame that
  // does the rest, through predictFrom. A long text starts hundreds of
  // thousands of nested parses, each a run that makes every closure here.
  // So the parts after a halt are one closure, not one for each part.
  /** @type {() => void | Halt} */
  const predictRest = () => {
    const set = predictSet;
    const strict = predictStrict;
    const productions = (predictPrivate && trial?.entry) || cycleRoutes?.productions(predictName) || lowered.byLhs.get(predictName) || [];
    const next = set.position < end ? tokens[set.position] : null;
    for (; predictIndex < productions.length; predictIndex++) {
      const base = productions[predictIndex];
      if (predictPath >= 0 && trial?.call) {
        const {path,target} = trial.call;
        const call = base.rhs[path[predictPath]];
        if (!call || call.terminal || predictPath === path.length - 1 && call.name !== target) continue;
      }
      if (base.positionMarker && !atPositionMarker(context,base.positionMarker,set.position)) continue;
      if (continuation) {
        continuation();
        if (predictFrame || lexical?.contextual.has(base.lhs)) throw ENTRY_UNSUPPORTED50;
      }
      const production = variant(predictFrame ? /** @type {NonNullable<typeof lexical>} */ (lexical).production(base,predictFrame) : base, predictCloses,predictLeft,predictRequest,predictPath);
      // An omission whose default fails its head test is not skipped: it
      // fails where recognition takes it (grammar.js, elidedTerminal).
      if (production.helper && production.elided !== null && production.rhs.length === 0 && !fault("omission:skip") && !/** @type {any} */ (production).emptyError50 && !omissionAllowed(production)) continue;
      // In the reconstruction mode, the empty production of an elidable
      // optional is its restoration, and it never derives the empty
      // sequence. Under the old contract it is not there at all.
      if (mode !== null && production.rhs.length === 0 && production.helper && production.elided !== null) {
        // A fault leaves the restoration out of a strict prediction (F29).
        if (mode === "reconstruction" && production.cycleSpan !== "empty" && !(strict && fault("F29", "predict"))) restore(set, production);
        continue;
      }
      if (production.cycleSpan === "nonempty" && !production.rhs.length) continue;
      // A strict prediction predicts only the productions that can read.
      if (strict && !fault("F16", "predict") && (production.cycleLast ?? /** @type {Reading} */ (reading).last.get(production.cycleBase ?? production.baseProduction ?? production)) === -1) continue;
      // One scope for the step, which evaluates the tag term at most once
      // (engine §4).
      /** @type {StepScope} */
      const step = { scope: null, ...structuralStep(context, production, 0, null, null, set.position), observation: closeStep(context,production,0,set.position,null,null,set.position)?.observation ?? null };
      if(context.trees)step.tree=treeStep(context,production,0,null,null,set.position);
      if (sensitiveQueries?.has(production.lhs)) {
        step.slotRequest = slotFor(production,set.position,null);
        if (deferFaults) step.nestedFault50 = predicateRequester(production, 0, set.position, set.position, null, null, null, step);
      }
      // The tag term comes after the conditions (engine §4), unless a
      // fault evaluates it first (order:tags).
      if (production.rhs.length === 0 && fault("order:tags", "predict")) {
        if (completeTags(context, production, null, set.position, set.position, step) === HALT) {
          return pause(() => predictFrom(set, production, strict, next, step, PART_CONDITIONS, null));
        }
      }
      if (predictFrom(set, production, strict, next, step, PART_CONDITIONS, null) === HALT) {
        saveQueryRequest(production, 0, set.position, set.position, null, null, null, step);
        return HALT;
      }
    }
    if (predictSkipped && predictBefore === undefined) set.skipped.push(predictName);
  };

  // The prediction of a production from one of its parts on: its
  // conditions, then its tag term, given whether the conditions held, then
  // its item, given its tag set.
  /** @type {(set: ChartSet, production: Production, strict: boolean, next: Token | null, step: StepScope, part: number, value: any) => void | Halt} */
  const predictFrom = (set, production, strict, next, step, part, value) => {
    if (part === PART_CONDITIONS) {
      const failed = /** @type {any} */ (lowered).failures50 || actualSites
        ? faultStep(() => failedCondition(context, production, -1, null, set.position, set.position, step), error => {
          if (!deferFaults && !RANGE_ORIGINS50.has(error)) throw error;
          step.fault50 ??= error;
          return null;
        })
        : failedCondition(context, production, -1, null, set.position, set.position, step);
      if (failed === HALT) return pause((/** @type {Condition | null} */ found) => predictFrom(set, production, strict, next, step, PART_TAGS, found));
      value = failed;
      part = PART_TAGS;
    }
    if (part === PART_TAGS) {
      const failed = /** @type {Condition | null} */ (value);
      if (failed) {
        const trace = context.trace;
        if (trace && trace.depth === 0 && set.position === trace.position) {
          trace.events.push({ kind: "dropped", production, dot: 0, origin: set.position, condition: failed });
        }
        return;
      }
      // The conditions run first, as they did when every prediction was
      // made an item, so that a trace shows the production as dropped.
      if (lookaheadSkips(context, production, next, set.position)) {
        if (failures) {
          const blocked = new Item(production, 0, set.position, null, null, null);
          blocked.end = set.position;
          const bounded = boundaryStep(context, production, 0, set.position, set.position, null, null, step.obligations ?? [], () => {});
          blocked.boundary = bounded?.record ?? null;
          if (!context.boundaries || bounded) failures.push(blocked);
        }
        if (production.lexicalFrame || production.baseProduction) set.skipped.push(production);
        else predictSkipped = true;
        return;
      }
      value = -1;
      if (production.rhs.length === 0) {
        const found = completeTags(context, production, null, set.position, set.position, step);
        if (found === HALT) return pause((/** @type {number} */ tagId) => predictFrom(set, production, strict, next, step, PART_ITEM, tagId));
        value = found;
      }
    }
    if (step.scope?.invalidRestoration) return;
    add(set, production, 0, set.position, null, null, null, value, strict && !fault("F16", "item"), step.obligations, 0, step.fault50 ?? null);
  };

  // The item advanced over its next symbol, which spans [from, to) and was
  // built by `child`, or read as a token; null when a condition fails, and
  // HALT where the advance halts for a nested parse. Each part that halts
  // saves a frame that does the rest, through advanceFrom.
  /** @type {(item: Item, from: number, to: number, child: Item | null) => Advanced | null | Halt} */
  const advance = (item, from, to, child) => {
    const extent = item.production.rhs[item.dot].cycleWidth;
    if (extent && (from === to) !== (extent === "empty")) return null;
    if (continuation) continuation();
    const production = item.production;
    const route=production.rhs[item.dot].optionalRoute;
    if (child && route && (child.production.rhs.length===0)!==(route==="empty")) return null;
    if (entries50 && child) entries50.delivery(item, child);
    // A tested symbol's test must hold of its own span and tags, which is
    // checked before any condition the advance makes ready (engine §4).
    const symbol = production.rhs[item.dot];
    const tagsOfChild = child && tagsAtCall50(context,child,/** @type {any} */ (symbol).callSites50);
    const test = symbol.test;
    const unit = child ? null : item.unitFace;
    let testFault = null;
    let held = true;
    try {
      held = (!unit || unit.token.tags.has(unit.key)) &&
        (test === undefined || symbolTestHolds(context, test, from, to, child, unit, tagsOfChild));
    } catch (error) {
      if (!(error instanceof GencmuError) || !deferFaults && !RANGE_ORIGINS50.has(error)) throw error;
      testFault = error;
    }
    if (!held) {
      failures?.push(item);
      const trace = context.trace;
      if (trace && trace.depth === 0 && to === trace.position) {
        trace.events.push({ kind: "dropped", production, dot: item.dot, origin: item.origin, test });
      }
      return null;
    }
    if (!testFault && !child && (context.unitNeighbors50?.size || context.physicalNeighbors50?.size)) {
      item.neighborOffers50 = readNeighborOffers50(context,production.rhs[item.dot].name,from,to,unit);
      if (unit) unit.offers = item.neighborOffers50;
    }
    const action = child ? undefined : {from,to,terminal:production.rhs[item.dot].name,unit};
    if (probe && !testFault && !entries50?.marked.has(item) && action && (to === end || unit && unit.core.span[1] <= end && end <= to)) {
      const boundary = boundaryStep(context, production, item.dot + 1, item.origin, to, item, null, [], () => {}, true);
      if (!context.boundaries || boundary) probe.reads.push({item,action,boundary:boundary?.record});
    }
    let slots = item.slots;
    const captureIndex = production.captureAt[item.dot];
    if (captureIndex >= 0) {
      // A terminal that reads a synthetic token captures no tags (engine
      // §7.5), unless a fault gives it the token's, to a capture and to a
      // production that inherits from the terminal (F7:capture).
      let tags = tagsOfChild ? context.interner.intern(tagsOfChild) : child ? child.tagId
        : unit ? context.interner.intern(unitTags(unit))
        : context.interner.intern(synthetic !== null && synthetic[from] && !rawObservations(context) && !fault("F7:capture") ? tagSet() : tokens[from].tags);
      let structure=child ? child.structure : terminalState(context,production,item.dot,from,unit);
      let observation=child ? closeChild(context,item,child) : terminalObservation(context,production.rhs[item.dot].name,from);
      let identity=context.trees && localTreeDemand(production).parts.has(item.dot) ? child ? /** @type {any} */ (child).treeIdentity : terminalIdentity(context,production.rhs[item.dot].name,from,unit) : undefined;
      /** @type {import("./types.js").ReadAction50|undefined} */
      let action50 = !child && (unit || sensitiveQueries?.has(production.lhs)) && !synthetic?.[from]
        ? action : undefined;
      if (child && production.captures[captureIndex].terminal) {
        const forwarded=child.production.captureSlot.get(production.captures[captureIndex].name);
        for(let part=child.slots;part;part=part.parent) if(part.index===forwarded) {
          structure=part.structure;
          observation=part.observation;
          action50=part.action50;
          if (action50?.unit) tags = part.tags;
          identity=part.treeIdentity ?? (context.trees ? terminalIdentity(context,child.production.rhs[0].name,from,action50?.unit) : undefined);
          break;
        }
      } else if (child?.production.emptyExport && context.patterns) {
        const name = child.production.spliceOf ? null : child.production.lhs;
        structure = context.patterns.node(name, context.patterns.empty, null, context.interner.get(tags),
          context.patterns.nodeValues ? "" : undefined);
      } else if (child?.production.spliceOf && context.patterns) structure=context.patterns.node(null,child.structure);
      // A position of a compound binding that a pattern reads keeps what it
      // adds to the structure of the binding, as structuralStep adds it.
      const pieces = /** @type {any} */ (production).compoundPieces;
      const piece = pieces?.has(item.dot) && context.patterns ? child ? production.rhs[item.dot].slot ? context.patterns.seal : child.structure
        : terminalState(context, production, item.dot, from, unit) : undefined;
      // A position of a compound binding whose value an early read reaches
      // keeps the value status of its child.
      const values = /** @type {any} */ (production).compoundValues;
      const value50 = values?.has(item.dot) ? internStatus(context, childStatus(context, "", from, to, child, action50?.unit)) : undefined;
      const [captureStart,captureEnd] = action50?.unit?.core.span ?? [from,to];
      slots = captureAfter(context, slots, captureIndex, captureStart, captureEnd, tags, structure, observation, identity, piece, value50, action50, !!context.patterns?.projections.length && !!child?.production.spliceOf);
    }
    if (hooks.work) countWork(hooks.work, "captureLookups");
    // A format 50 production that joins the values of its children keeps
    // the running status of their stored values.
    const status50 = /** @type {any} */ (production).valueChildren50 ? runningStatus(context, item, from, to, child) : item.status50;
    /** @type {StepScope} */
    const step = { scope: null, status50, ...structuralStep(context, production, item.dot + 1, item, child, to), observation: closeStep(context,production,item.dot+1,item.origin,item,child,to)?.observation ?? null };
    if(context.trees)step.tree=treeStep(context,production,item.dot+1,item,child,to);
    if (testFault) {
      step.fault50 = testFault;
      const tags = item.dot + 1 === production.rhs.length ? faultTags50(context, testFault) : -1;
      return advanceFrom(item, to, slots, step, PART_ITEM, tags);
    }
    if (context.boundaries?.faultBits) {
      step.boundaryFault50 = () => {
        const boundary = boundaryStep(context,production,item.dot+1,item.origin,to,item,child,step.obligations ?? [],() => {},true);
        if (!(boundary?.fault50 instanceof GencmuError)) return false;
        if (continuation) throw ENTRY_UNSUPPORTED50;
        const reached = new Item(production,item.dot+1,item.origin,slots,item,child);
        reached.end = to;
        reached.boundary = boundary.record;
        reached.boundaryAnnotations = boundary.annotations;
        entryAt(reached,boundary.fault50,"query");
        return true;
      };
      if (step.boundaryFault50()) return null;
    }
    if (probe && !entries50?.marked.has(item) && !entries50?.marked.has(child) && to === end) step.blockedRead = () => {
      const boundary = boundaryStep(context,production,item.dot+1,item.origin,to,item,child,step.obligations ?? [],() => {},true);
      if (context.boundaries && !boundary) return;
      const stopped = new Item(production,item.dot+1,item.origin,slots,item,child);
      stopped.end = to;
      stopped.boundary = boundary?.record ?? null;
      probe.blocked.push(stopped);
    };
    if (sensitiveQueries?.has(production.lhs)) {
      step.slotRequest = slotFor(production,item.origin,item);
      if (deferFaults) step.nestedFault50 = predicateRequester(production, item.dot + 1, item.origin, to, slots, item, child, step);
      step.returnHead = (/** @type {string} */ name, /** @type {any} */ bound, /** @type {any} */ head,
        /** @type {(demand: NestedDemand50) => void} */ demandFault) =>
        callerTakes50(context,item,child,name,bound,head,step.slotRequest,callers,demandFault);
    }
    if (item.dot + 1 === production.rhs.length && fault("order:tags", "advance")) {
      if (completeTags(context, production, slots, item.origin, to, step) === HALT) {
        return pause(() => advanceFrom(item, to, slots, step, PART_CONDITIONS, null));
      }
    }
    const advanced = advanceFrom(item, to, slots, step, PART_CONDITIONS, null);
    if (advanced === HALT) saveQueryRequest(production, item.dot + 1, item.origin, to, slots, item, child, step);
    return advanced;
  };

  // An advance from one of its parts on, as predictFrom.
  /** @type {(item: Item, to: number, slots: Captured, step: StepScope, part: number, value: any) => Advanced | null | Halt} */
  const advanceFrom = (item, to, slots, step, part, value) => {
    const production = item.production;
    if (part === PART_CONDITIONS) {
      // With neighbor tests, a failure of a condition waits for the
      // obligations of its proof, as a fault of a completion does (add).
      const failed = /** @type {any} */ (lowered).failures50 || actualSites
        ? faultStep(() => failedCondition(context, production, item.dot, slots, item.origin, to, step), error => {
          if (!deferFaults && !RANGE_ORIGINS50.has(error)) throw error;
          step.fault50 ??= error;
          return null;
        })
        : failedCondition(context, production, item.dot, slots, item.origin, to, step);
      if (failed === HALT) return pause((/** @type {Condition | null} */ found) => advanceFrom(item, to, slots, step, PART_TAGS, found));
      value = failed;
      part = PART_TAGS;
    }
    if (part === PART_TAGS) {
      const failed = /** @type {Condition | null} */ (value);
      if (failed) {
        if (step.boundaryFault50?.()) return null;
        if (!step.fault50) step.blockedRead?.();
        const trace = context.trace;
        if (trace && trace.depth === 0 && to === trace.position) {
          trace.events.push({ kind: "dropped", production, dot: item.dot, origin: item.origin, condition: failed });
        }
        return null;
      }
      value = -1;
      if (item.dot + 1 === production.rhs.length) {
        const found = completeTags(context, production, slots, item.origin, to, step);
        if (found === HALT) return pause((/** @type {number} */ tagId) => advanceFrom(item, to, slots, step, PART_ITEM, tagId));
        value = found;
      }
    }
    if (step.scope?.invalidRestoration) return null;
    return { dot: item.dot + 1, slots, tagId: value, obligations:step.obligations, status50: step.status50 ?? 0, fault50: step.fault50 ?? null };
  };

  // Whether a symbol after an item's next symbol can read (engine §7.4).
  /** @type {(item: Item) => boolean} */
  const readsLater = (item) => (item.production.cycleLast ?? /** @type {number} */ (/** @type {Reading} */ (reading).last.get(item.production.cycleBase ?? item.production.baseProduction ?? item.production))) > item.dot;
  // Whether an advance from an item over an empty constituent is held back:
  // a strict item does it only where a later symbol can read.
  /** @type {(item: Item) => boolean} */
  const emptyHeldBack = (item) => item.strict && !fault("F16", "empty") && !readsLater(item);

  // Where the queue stands: the position of the set being processed, and
  // whether the run has entered it yet.
  let position = start;
  let entered = false;
  let furthest = start;
  // The step the run is in when it halts for a nested parse, and its place.
  // An item that predicts goes on to advance over the empty constituents of
  // its rule, unless it is null, for the start rule's prediction. The
  // advances over empty constituents, or of the items waiting for a
  // completed item, are at `index` in `list`. While the run goes on, these
  // are in locals, which a hot loop reads faster than the variables of a
  // closure. `halted` holds the frames of the part of the step that halted.
  let step = PREDICT;
  /** @type {Item | null} */
  let item = null;
  /** @type {Item[]} */
  let list = [];
  let index = 0;
  let strict = false;
  /** @type {Pending | null} */
  let halted = null;
  let stopped = false;
  /** @type {Item[]} */
  let scans = scanning ? [] : NO_SUFFIX_SCANS;
  let scanIndex = 0;
  if (suffix) suffix.extend = newEnd => {
    end = newEnd;
    if (!stopped) return;
    stopped = false;
    const set = setAt(position);
    set.predicted.clear();
    // The old end had no following token. Revisit unfinished items once
    // so predictions and scans can read the newly available token.
    for (const item of set.items) if (item.production.rhs[item.dot] && !item.production.rhs[item.dot].terminal) {
      item.queued = true;
      set.queue.push(item);
    }
    beginPredict(set,rule,false,null,closeRoot);
    step = PREDICT;
    item = null;
  };
  /** @type {((set:ChartSet) => void)|null} */
  const retainSuffix = suffix ? set => {
    if (suffix.answers.has(set.position)) return;
    /** @type {Chart} */
    const chart = {sets,start,end:set.position,setAt:position => sets[position-start] || new ChartSet(position),
      furthest,context,frames:lexical,closeRequested:false,family:null,familyTrace:null,boundaryFailures};
    const witnesses = set.items.filter(item => item.complete && (item.production.cycleReturn ?? item.production.lhs) === rule && !item.production.closeRequested);
    const eligible = eligibleWitnesses(chart,boundaryWitnesses(chart,witnesses),!!query?.errorFree);
    suffix.answers.set(set.position,eligible.length !== 0);
    const union = new TagUnion();
    for (const item of eligible) union.add(context.interner.get(item.tagId));
    suffixTags(suffix).set(set.position,union.result());
  } : null;
  if (trial?.transfer) {
    const {waiter, child} = trial.transfer;
    position = child.end;
    item = child;
    list = [waiter];
    step = WAITERS;
  } else if (probe?.returning) {
    position = probe.bound.end;
    item = probe.bound;
    list = probe.parents;
    step = WAITERS;
  } else {
    beginPredict(setAt(start), rule,false,trial?.frame ?? probe?.frame ?? null,closeRoot,
      rootLeft);
    if (trial?.entry) {
      predictPrivate = true;
      predictPath = 0;
      setAt(start).predicted.delete(demandKey(rule,trial.frame,closeRoot));
    }
  }

  /** @type {Run} */
  const run = {
    context,
    query,
    outerStart,
    outerEnd,
    outerAmbient,
    entries50: null,
    resume(answer) {
      let kind = step;
      let entry = item;
      let waiting = list;
      let next = index;
      let strictly = strict;
      let at = position;
      let set = setAt(at);
      // A step that halts for a nested parse leaves this block, and the run
      // keeps where it is.
      pausing: {
        if (halted !== null) {
          // The part of the step that halted goes on with the answer. Then
          // the step goes on after it, as the loop below would have.
          const request = halted;
          halted = null;
          let value;
          if (answer instanceof GencmuError) {
            if (!request.failedRequest) throw answer;
            request.failedRequest(answer);
          } else {
            value = proceed(request.frames, answer);
            if (value === HALT) {
              const nextQuery = /** @type {Pending} */ (halting);
              nextQuery.failedRequest = request.failedRequest;
              nextQuery.readFaults = request.readFaults;
              break pausing;
            }
          }
          const current = /** @type {Item} */ (entry);
          if (kind === PREDICT) predictIndex++;
          else if (kind === EMPTIES) {
            if (value) add(set, current.production, value.dot, current.origin, value.slots, current, waiting[next], value.tagId, current.strict, value.obligations, value.status50, value.fault50);
            next++;
          } else if (kind === TERMINAL) {
            if (value) add(setAt(current.unitFace?.end ?? at + 1), current.production, value.dot, current.origin, value.slots, current, null, value.tagId, strictly, value.obligations, value.status50, value.fault50);
            kind = NEXT;
          } else {
            const waiter = waiting[next];
            if (value) add(set, waiter.production, value.dot, waiter.origin, value.slots, waiter, current, value.tagId, current.origin === at && waiter.strict, value.obligations, value.status50, value.fault50);
            next++;
          }
        }
        for (;;) {
          if (kind === NEXT) {
            // Takes the next entry of the queue, from the next set once one
            // is done, and sets its step.
            if (!entered) {
              if (at > end) break;
              set = setAt(at);
              if (!scanning && at > start && set.items.length === 0) {
                if (at - start + 1 >= sets.length) break;
                at++;
                continue;
              }
              furthest = at;
              if (boundaryFailures.length) boundaryFailures = boundaryFailures.filter(failure => failure.end >= at);
              if (at > start) {
                // Nothing is added to a set once the next one is being
                // built: its index, queue and predictions can go, which a
                // long text needs, and the lists it keeps can be copied to
                // arrays of their own length, rather than of the length
                // growing them by pushes left.
                const done = setAt(at - 1);
                done.index = new Map();
                done.queue = [];
                done.predicted = new Map();
                done.nullable = new Map();
                done.items = done.items.slice();
                done.skipped = done.skipped.slice();
                for (const [name, list] of done.waiting) if (list.length > 1) done.waiting.set(name, list.slice());
              }
              entered = true;
              if (scanning) { scans = []; scanIndex = 0; }
              if (scanning && at > start && beginPredict(set,rule,false,null,closeRoot)) {
                entry = null;
                kind = PREDICT;
                continue;
              }
            }
            if (set.head >= set.queue.length) {
              if (settleSilent(set)) continue;
              if (retainSuffix) retainSuffix(set);
              if (scanning && at === end) {
                position = at;
                stopped = true;
                break;
              }
              let scan = null;
              if (scanning) while (scanIndex < scans.length) {
                const candidate = scans[scanIndex++];
                if (reads(context,candidate.production.rhs[candidate.dot],tokens[at],at)) { scan = candidate; break; }
              }
              if (scan) {
                entry = scan;
                kind = TERMINAL;
                strictly = false;
              } else {
                position = ++at;
                entered = false;
                continue;
              }
            }
            if (kind === NEXT) {
              const taken = set.queue[set.head++];
              taken.queued = false;
              entry = taken;
              const symbol = taken.production.rhs[taken.dot];
              const depth = taken.production.privatePath ?? -1;
              if (trial?.call && depth === trial.call.path.length - 1 &&
                  taken.dot === trial.call.path[depth] && at !== trial.call.at) continue;
              if (!symbol) {
                if (!context.recon?.rawSilent && taken.production.silent && !taken.silentSettled50) {
                  const key = silentKey(taken);
                  if (silentSettled.has(key)) {
                    const chart = {sets,start,end:at,setAt,furthest:at,context,frames:lexical};
                    const ranker = rankerForChart(chart,true);
                    if (!ranker.rank([taken])) continue;
                    throw silentRefusal(taken);
                  }
                  const group = silentPending.get(key);
                  if (group) group.push(taken);
                  else silentPending.set(key, [taken]);
                  continue;
                }
                waiting = callers(taken);
                next = 0;
                kind = WAITERS;
              } else if (!symbol.terminal) {
                if (probe?.waiting && at === end && symbol.name === probe.waiting && !entries50?.marked.has(taken)) {
                  probe.waits.push(taken);
                  continue;
                }
                templateRequest(taken, symbol);
                // A strict item predicts its next symbol strictly where no
                // symbol after it can read (engine §7.4).
                kind = beginPredict(set, symbol.cycleCall ?? symbol.name, mode === "reconstruction" && taken.strict && !readsLater(taken), lexical?.entry(taken,symbol.name) ?? null,requestChild(taken),sensitive?.has(symbol.name) ? entryLeft(taken) : 0n, taken) ? PREDICT : EMPTIES;
                if (kind === EMPTIES) next = -1;
              } else if (!synthetic?.[at] && unitFamily(context, symbol) && (!probe || at < end)) {
                strictly = false;
                kind = TERMINAL;
              } else if (scanning) {
                // Finish this boundary before any condition can read the next.
                scans.push(taken);
                continue;
              } else if (at < end && reads(context, symbol, tokens[at],at)) {
                // The written routes of an elidable optional (engine §7.4):
                // from an original token, or from a synthetic one, after
                // which the rest of the optional must read, so the item after
                // it is strict.
                strictly = false;
                if (mode === "reconstruction" && taken.dot === 0 && taken.production.helper && taken.production.elided !== null) {
                  const fromSynthetic = /** @type {boolean[]} */ (synthetic)[at];
                  if (fromSynthetic && fault("F14")) continue;
                  if (!fromSynthetic && fault("F24")) continue;
                  // A fault makes the item after T ordinary where a strict
                  // item read T (F31).
                  strictly = fromSynthetic && !fault("F15") && !(fault("F31") && taken.strict);
                  // An optional whose content is T alone would complete here,
                  // which a strict item never does: drop the item before
                  // evaluating its test or its tags (engine §7.4).
                  if (strictly && taken.dot + 1 === taken.production.rhs.length) continue;
                }
                kind = TERMINAL;
              } else {
                failures?.push(taken);
                continue;
              }
            }
          }
          const current = /** @type {Item} */ (entry);
          switch (kind) {
            case PREDICT:
              if (predictRest() === HALT) break pausing;
              // The start rule's prediction is followed by the queue.
              if (entry === null) break;
              next = -1;
            // falls through
            case EMPTIES: {
              // An item that predicted advances over the empty constituents
              // of its next symbol, unless a strict item is held back there.
              if (next === -1) {
                if (mode === "reconstruction" && emptyHeldBack(current)) break;
                waiting = set.nullable.get(waitingKey(current)) || [];
                next = 0;
                kind = EMPTIES;
              }
              // The list can grow while it is walked, and the walk reads
              // what is added.
              for (; next < waiting.length; next++) {
                const done = waiting[next];
                if (!context.recon?.rawSilent && done.production.silent && !done.silentChoice50) continue;
                const advanced = advance(current, at, at, done);
                if (advanced === HALT) break pausing;
                if (advanced) {
                  add(set, current.production, advanced.dot, current.origin, advanced.slots, current, done, advanced.tagId, current.strict, advanced.obligations, advanced.status50, advanced.fault50);
                }
              }
              break;
            }
            case TERMINAL: {
              const failure = current.production.rhs[current.dot].scanFailure50;
              if (failure) {
                if (context.privateReturn50) break;
                if (continuation) throw ENTRY_UNSUPPORTED50;
                if (!context.boundaries) throw scanSites50(current, failure, callers)[0].error;
                entryAt(current, failure);
                break;
              }
              const name = current.production.rhs[current.dot].name;
              let to = at + 1;
              const symbol = current.production.rhs[current.dot];
              const family = unitFamily(context, symbol);
              if (family && !synthetic?.[at]) {
                if (continuation) throw ENTRY_UNSUPPORTED50;
                const test = symbol.test;
                const selector = family === name ? test && unitSelector(family, test)
                  : unitSelector(family, {op:"tags", written:"", positive:new Set([name]), ...(test && {inner:test})});
                if (selector && family !== name) selector.key = name;
                let unit;
                try {
                  if (family !== name && resolveDefaultUnit(name,context.unitDefault50)?.ambiguous) {
                    throw ambiguousDefaultUnit(name);
                  }
                  if (!selector) {
                    if (test) testHolds(context,test,at,at,tagSet());
                    throw new GencmuError("grammar","invalid unit use: the filter needs a first positive tag");
                  }
                  if (selector.negative.has(WRITTEN_FACT)) break;
                  const purpose = unitRun ? "producer" : trial ? "trial" : query || probe ? "query" : "ordinary";
                  const where = symbol.unitUseSite50 ?? symbol.unitSite50 ?? current.production.logicalSource?.at ?? current.production.source?.at;
                  unit = context.unitAt50?.(family, at, entryLeft(current), purpose, (source, project) => {
                    if (!context.privateReturn50) trackEntries().requestNested(current, {source, kind:"unit", where, project});
                  });
                } catch (error) {
                  if (!(error instanceof GencmuError) || !context.boundaries) throw error;
                  const where = symbol.unitSite50 ?? current.production.logicalSource?.at ?? current.production.source?.at;
                  entryAt(current, error.where.document || !where ? error : error.withLocation(where));
                  break;
                }
                if (unit?.failed) {
                  const use = {item:current,chart:unit.failed,selector,left:entryLeft(current),finished:unit.finished};
                  unitFailures?.set(current,use);
                  if (!use.finished && !entries50?.marked.has(current)) probe?.units?.push(use);
                }
                if (!unit || unit.failed || unit.end > end && (!probe || unit.core.span[1] > end)) {
                  failures?.push(current);
                  break;
                }
                to = unit.end;
                current.unitFace = {...unit,offers:new Set(),key:selector.key,family,selector};
              }
              if (synthetic?.[at] && resolveDefaultUnit(name,context.unitDefault50)?.ambiguous) {
                entryAt(current,ambiguousDefaultUnit(name,symbol.unitSite50 ?? current.production.source?.at));
                break;
              }
              const advanced = advance(current, at, to, null);
              if (advanced === HALT) break pausing;
              if (advanced) {
                add(setAt(to), current.production, advanced.dot, current.origin, advanced.slots, current, null, advanced.tagId, strictly, advanced.obligations, advanced.status50, advanced.fault50);
              }
              break;
            }
            case WAITERS: {
              // The items waiting for the completed item advance over it.
              // The list can grow while it is walked, and the walk reads
              // what is added.
              const empty = current.origin === at;
              for (; next < waiting.length; next++) {
                const waiter = waiting[next];
                if (empty && mode === "reconstruction" && emptyHeldBack(waiter)) continue;
                const advanced = advance(waiter, current.origin, at, current);
                if (advanced === HALT) break pausing;
                if (advanced) {
                  add(set, waiter.production, advanced.dot, waiter.origin, advanced.slots, waiter, current, advanced.tagId, empty && waiter.strict, advanced.obligations, advanced.status50, advanced.fault50);
                }
              }
              break;
            }
          }
          kind = NEXT;
        }
        for (const request of growthRequests ?? []) {
          for (const support of growingReturns50(request, callers)) throw support.error;
          const pending = request.production.rhs[request.dot].pendingCall50;
          if (pending) throw pending;
        }
        step = NEXT;
        /** @type {(position: number) => ChartSet} */
        const peek = (position) => sets[position - start] || new ChartSet(position);
        return { sets, start, end, setAt: peek, furthest, context, failures, unitFailures, callers, rootRequest, slotFor50, frames:lexical, closeRequested: closeRoot, family, familyTrace, boundaryFailures, lexicalLeft50:rootLeft };
      }
      step = kind;
      item = entry;
      list = waiting;
      index = next;
      strict = strictly;
      halted = takeHalt();
      return halted;
    },
  };
  if (continuation) trackEntries();
  run.returnFaults50 = unitRun || !!probe;
  return run;
}

/** @type {Edge} */
const SEED = { kind: "seed" };

/**
 * An item advanced: its new dot, its captured parts, and its tags if it is
 * complete, or -1.
 * @typedef {{dot: number, slots: Captured, tagId: number, obligations?:any[], status50?: number, fault50?: any}} Advanced
 */

/**
 * A symbol as the diagnostics write it: its name, followed by its test if
 * it has one, such as LE="la" (docs/output.md).
 * @param {{name: string, test?: SymbolTest | null}} symbol
 * @returns {string}
 */
export function writtenSymbol(symbol) {
  return symbol.test ? symbol.name + symbol.test.written : symbol.name;
}

/**
 * Which productions can read in the reconstruction mode (engine §7.4): for
 * each production, the index of its last symbol that can read, or -1. A
 * terminal can read; so can a rule or helper with a production that can,
 * and the empty production of an elidable helper, the restoration.
 * @typedef {{last: Map<Production, number>}} Reading
 */

/** @type {WeakMap<LoweredGrammar, Map<string, Reading>>} */
const readings = new WeakMap();

/**
 * @param {LoweredGrammar} lowered
 * @returns {Reading}
 */
export function readingOf(lowered) {
  // A fault leaves the restorations out (F29). Another takes the greatest
  // answer in place of the least (F30).
  const withoutRestorations = fault("F29", "reading");
  const greatest = fault("F30");
  let known = readings.get(lowered);
  if (!known) readings.set(lowered, (known = new Map()));
  const which = `${withoutRestorations} ${greatest}`;
  let found = known.get(which);
  if (found) return found;
  /** @type {Set<string>} */
  const rules = new Set();
  /** @type {(symbol: GrammarSymbol) => boolean} */
  const reads = (symbol) => symbol.terminal || rules.has(symbol.name);
  // Each symbol that the closures read counts, so that a test of every
  // other symbol at each one fails its budget.
  /** @type {(production: Production) => boolean} */
  const productionReads = (production) => {
    const restoration = production.rhs.length === 0 && production.helper && production.elided !== null;
    if (restoration && !withoutRestorations) return true;
    for (const symbol of production.rhs) {
      if (hooks.work) countWork(hooks.work, "closures");
      if (reads(symbol)) return true;
    }
    return false;
  };
  if (greatest) {
    // Everything can read, until nothing more is removed.
    for (const production of lowered.productions) rules.add(production.lhs);
    for (let changed = true; changed;) {
      changed = false;
      for (const name of [...rules]) {
        if (!(lowered.byLhs.get(name) || []).some(productionReads)) {
          rules.delete(name);
          changed = true;
        }
      }
    }
  }
  // Nothing can read, until nothing more is added (engine §7.4). A
  // worklist: a rule found to read makes each production that names it
  // read, so the closure costs the size of the grammar, not a pass over it
  // for each rule found.
  if (!greatest) {
    /** @type {Map<string, Production[]>} */
    const users = new Map();
    /** @type {string[]} */
    const found = [];
    /** @type {(name: string) => void} */
    const add = (name) => {
      if (rules.has(name)) return;
      rules.add(name);
      found.push(name);
    };
    for (const production of lowered.productions) {
      if (hooks.work) countWork(hooks.work, "closures");
      if (productionReads(production)) add(production.lhs);
      for (const symbol of production.rhs) {
        if (hooks.work) countWork(hooks.work, "closures");
        if (symbol.terminal) continue;
        const list = users.get(symbol.name);
        if (list) list.push(production);
        else users.set(symbol.name, [production]);
      }
    }
    for (let name = found.pop(); name !== undefined; name = found.pop()) {
      for (const production of users.get(name) ?? []) {
        if (hooks.work) countWork(hooks.work, "closures");
        add(production.lhs);
      }
    }
  }
  /** @type {Map<Production, number>} */
  const last = new Map();
  for (const production of lowered.productions) {
    if (hooks.work) countWork(hooks.work, "closures");
    let at = -1;
    production.rhs.forEach((symbol, index) => {
      if (hooks.work) countWork(hooks.work, "closures");
      if (reads(symbol)) at = index;
    });
    last.set(production, at);
  }
  found = { last };
  known.set(which, found);
  return found;
}

/**
 * Whether the test of a symbol holds where an item advances over it, the
 * tokens [from, to), read as a token when `child` is null. A test of a
 * terminal reads the token, with its recognition values. In the check of
 * engine §7, a test of a reference reads its projected span and its
 * constituent's tags (engine §7.5).
 * @param {ParseContext} context
 * @param {SymbolTest} test
 * @param {number} from
 * @param {number} to
 * @param {Item | null} child
 * @param {any} [unit] the selected face
 * @param {TagSet | null} [childTags]
 * @returns {boolean}
 */
function symbolTestHolds(context, test, from, to, child, unit = null, childTags = null) {
  const recon = context.recon;
  // A value test of format 50 on a rule reads its stored value, which must
  // equal the join of its input (docs/engine.md, "Recognition reads of a
  // rule value").
  /** @param {SymbolTest} part */
  const checkStoredValue = part => {
    if (child && /** @type {any} */ (part).read50 !== undefined) valueTestStatus(context,part,child);
    return undefined;
  };
  // A test that applies only to a token fails on a node of a rule.
  for (let part = /** @type {any} */ (test); part; part = part.inner) {
    if (part.ruleFault50 !== undefined && child !== null) throw refusalOf(context, REFUSE_PREFIX + part.ruleFault50.slice("native50:rulefault:".length));
  }
  if (unit) return testHolds(context,test,from,to,unitTags(unit),() => unit.token.value);
  if (child === null) {
    const synthetic = context.synthetic !== null && context.synthetic[from];
    if (synthetic && fault("F11", "test")) return true;
    if (recon !== null && synthetic && fault("F10")) {
      const observed = recon.observed;
      const start = recon.project[from];
      const end = recon.project[to];
      return testHolds(observed, test, start, end, tokensTags(observed.tokens, start, end));
    }
    return testHolds(context, test, from, to, context.tokens[from].tags);
  }
  const tags = childTags ?? context.interner.get(child.tagId);
  if (recon === null) return testHolds(context, test, from, to, tags,checkStoredValue);
  if (recon.raw || fault("F9")) return testHolds(context, test, from, to, tagUnion(tags, syntheticTags(context, from, to)),checkStoredValue);
  return testHolds(recon.observed, test, recon.project[from], recon.project[to], tags,checkStoredValue);
}

/**
 * The union of the tags of the synthetic tokens of R in [from, to), which
 * no correct observation reads (faults F7 and F9).
 * @param {ParseContext} context
 * @param {number} from
 * @param {number} to
 * @returns {TagSet}
 */
function syntheticTags(context, from, to) {
  const synthetic = context.synthetic;
  if (synthetic === null) return tagSet();
  const result = new TagUnion();
  for (let index = from; index < to; index++) if (synthetic[index]) result.add(context.tokens[index].tags);
  return result.result();
}

/**
 * Whether the observations of a context read the reconstructed tokens
 * themselves, as the old contract did (a fault).
 * @param {ParseContext} context
 * @returns {boolean}
 */
function rawObservations(context) {
  return context.recon !== null && context.recon.raw;
}

/**
 * Whether a test holds of a symbol's own span, the tokens [from, to), and
 * its own tags (engine §4): a token's for a terminal, the completed item's
 * for a reference. An empty span sounds like the empty string.
 * @param {ParseContext} context
 * @param {SymbolTest} test
 * @param {number} from
 * @param {number} to
 * @param {TagSet} tags
 * @param {string|((part:SymbolTest)=>string|undefined)} [value] the stored value of a selected face
 * @returns {boolean}
 */
export function testHolds(context, test, from, to, tags, value) {
  if (test.inner && !testHolds(context, test.inner, from, to, tags, value)) return false;
  if (test.operandFault50) throw test.operandFault50;
  const {refuse50,requirements50} = /** @type {any} */ (test);
  if (refuse50 !== undefined && !requirements50) checkRefusals(context,tagSet([refuse50]));
  if (requirements50) {
    for (const requirement of requirements50) {
      if (requirement.failure) throw requirement.failure;
      checkRefusals(context,requirement.keys);
      for (const tag of requirement.keys) {
        if (hooks.work) countWork(hooks.work, "tags");
        if (tags.has(tag) === requirement.negated) return false;
      }
    }
    return true;
  }
  if (test.op === "tags") {
    for (const requirement of /** @type {any} */ (test).argumentKeys50 ?? []) {
      const value = /** @type {any} */ (context.lowered).argumentValue50(requirement.name);
      for (const key of value.set) {
        checkRefusals(context, tags, new Set([hexOfText(key)]));
        if (tags.has(key) === requirement.negated) return false;
      }
    }
    for (const tag of /** @type {TagSet} */ (test.positive)) {
      if (hooks.work) countWork(hooks.work, "tags");
      checkRefusals(context, tags, new Set([writtenKeyOf(tag) ?? hexOfText(tag)]));
      if (!tags.has(tag)) return false;
    }
    for (const tag of /** @type {TagSet} */ (test.negative)) {
      if (hooks.work) countWork(hooks.work, "tags");
      checkRefusals(context, tags, new Set([writtenKeyOf(tag) ?? hexOfText(tag)]));
      if (tags.has(tag)) return false;
    }
    return true;
  }
  const stored = typeof value === "function" ? value(test) : value;
  return (stored === undefined ? valueIs(context,/** @type {string} */ (test.value),from,to) : stored === test.value) === (test.op === "=");
}

/**
 * Whether the tokens [from, to) concatenate to the exact string
 * is exactly it (engine §4, §5). A token with no value adds nothing.
 * @param {ParseContext} context
 * @param {string} value
 * @param {number} from
 * @param {number} to
 * @returns {boolean}
 */
function valueIs(context, value, from, to) {
  let offset = 0;
  for (let index = nextSounding(context, from); index < to; index = nextSounding(context, index + 1)) {
    const part = storedValue(context, index);
    if (!value.startsWith(part, offset)) return false;
    offset += part.length;
  }
  return offset === value.length;
}

/**
 * The first token at or after a position whose value is not empty, or the
 * number of tokens.
 * @param {ParseContext} context
 * @param {number} index
 * @returns {number}
 */
function nextSounding(context, index) {
  let next = context.nextSounding;
  if (next === null) {
    const count = context.tokens.length;
    next = new Int32Array(count + 1);
    next[count] = count;
    for (let at = count - 1; at >= 0; at--) {
      if (hooks.work) countWork(hooks.work, "valueSteps");
      next[at] = storedValue(context, at) === "" ? next[at + 1] : at;
    }
    context.nextSounding = next;
  }
  if (hooks.work) countWork(hooks.work, "valueSteps");
  return next[index];
}

/**
 * A token's exact stored value, memoized without normalization (engine §5).
 * @param {ParseContext} context
 * @param {number} index
 * @returns {string}
 */
function storedValue(context, index) {
  let value = context.storedValues[index];
  if (value === undefined) value = context.storedValues[index] = context.tokens[index].value;
  return value;
}

// One token of lookahead: an item whose first symbol is a terminal the next
// token lacks could never advance, so a prediction of it is not made.
/**
 * @param {ParseContext} context
 * @param {Production} production
 * @param {Token | null} next
 * @param {number} at
 * @returns {boolean}
 */
function lookaheadSkips(context, production, next, at) {
  const first = production.rhs[0];
  return Boolean(first && first.terminal && !unitFamily(context, first) && !(next && reads(context, first, next, at)));
}

/** @param {any} unit */
function unitTags(unit) {
  return unit.token.tags;
}

/** Read the face only after the action reaches the matching base.
 * @internal @param {ParseContext} context @param {string|undefined} terminal
 * @param {number} from @param {number} to @param {any} [unit] */
export function readNeighborOffers50(context,terminal,from,to,unit) {
  const offers = new Set();
  const machine = context.boundaries;
  if (!machine) return offers;
  /** @param {string} label @param {()=>boolean} match */
  const read = (label,match) => {
    try {
      if (match()) offers.add(label);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      offers.add(machine.offerFault(label,error));
    }
  };
  if (unit) {
    for (const [label,selector] of context.unitNeighbors50 ?? []) {
      if (selector.family !== unit.family || selector.key !== unit.key) continue;
      read(label,() => selector.test
        ? symbolTestHolds(context,selector.test,from,to,null,unit)
        : matchesUnit(selector,unit.family,unit.key,true,unit.producer.bag()));
    }
  } else {
    for (const [label,selector] of context.physicalNeighbors50 ?? []) {
      if (!selector.terminal || (terminal === undefined
        ? context.tokens[from]?.tags.has(selector.terminal)
        : selector.terminal === terminal)) {
        read(label,() => symbolTestHolds(context,selector.test,from,to,null));
      }
    }
  }
  return offers;
}

/** @param {ParseContext} context @param {import("./types.js").GrammarSymbol} symbol */
function unitFamily(context, symbol) {
  if (context.unitFamilies50?.has(symbol.name)) return symbol.name;
  return resolveDefaultUnit(symbol.name,context.unitDefault50)?.family;
}

/** @param {string} key @param {import("./types.js").ErrorLocation} [where] */
function ambiguousDefaultUnit(key,where) {
  return new GencmuError("grammar",`ambiguous terminal ${key}: qualify terminal ${key} with its input or unit family`,where);
}

/** @internal @param {ParseContext} context @param {any} atom */
export function checkDefaultNeighbor50(context,atom) {
  if (!context.unitDefault50) return;
  for (let arg of atom.args) {
    while (arg.expr) arg = arg.expr;
    const key = arg.terminal ?? arg.ref;
    if (!resolveDefaultUnit(key,context.unitDefault50)?.ambiguous) continue;
    const at = arg.at ?? WRITTEN_AT50.get(atom) ?? atom.at;
    throw ambiguousDefaultUnit(key,{line:at?.[0],column:at?.[1]});
  }
}

/**
 * A tag matches a stored tag. Other terminals match stored values and
 * never read synthetic tokens (engine §4).
 * @param {ParseContext} context
 * @param {GrammarSymbol} symbol
 * @param {Token} token
 * @param {number} at
 * @returns {boolean}
 */
function reads(context, symbol, token, at) {
  if (context.synthetic?.[at]) {
    const family = unitFamily(context,symbol);
    if (family || token.unitFamily50) {
      if (!family || token.unitFamily50 !== family) return false;
      const key = family === symbol.name ? symbol.test && unitSelector(family,symbol.test)?.key : symbol.name;
      return !!key && token.tags.has(key);
    }
    if (symbol.wildcard || symbol.literal !== undefined || symbol.characters) return false;
  }
  if (symbol.wildcard) return true;
  if (symbol.literal !== undefined) return token.value === symbol.literal;
  if (symbol.characters) {
    const characters = [...token.value];
    if (characters.length !== 1) return false;
    const code = /** @type {number} */ (characters[0].codePointAt(0));
    const range = /** @type {{from: number, to: number}} */ (symbol.characters);
    return code >= range.from && code <= range.to;
  }
  return token.tags.has(symbol.name);
}



/**
 * The captured parts of an item after it reads one more: the parts before
 * it, extended by the capture at `index` of its production, with its span
 * and tags. Each sequence of parts is made once per context and shared by
 * every item that has it and by every longer sequence, so an item adds one
 * part to the one it advanced, and equal sequences are one object, whose
 * number is in the item's identity (engine §4).
 * @param {ParseContext} context
 * @param {Captured} parent
 * @param {number} index
 * @param {number} start
 * @param {number} end
 * @param {number} tags
 * @param {number} structure
 * @param {CloseObservation|null} observation
 * @param {number} [treeIdentity]
 * @param {number} [piece] what the part adds to the structure of a compound binding
 * @param {number} [value50] the value status of the child, for a compound binding that keeps it
 * @param {import("./types.js").ReadAction50} [action50]
 * @param {boolean} [splice]
 * @returns {Captured}
 */
function captureAfter(context, parent, index, start, end, tags, structure, observation, treeIdentity, piece, value50, action50, splice = false) {
  let key = (parent === null ? "" : parent.id) + ":" + index + ":" + start + ":" + end + ":" + tags + ":" + structure + ":" + (observation?.id ?? "");
  if(treeIdentity !== undefined)key += `/t${treeIdentity}`;
  if(piece !== undefined)key += `/p${piece}`;
  if(value50 !== undefined)key += `/v${value50}`;
  if (action50) key += `/a${readActionKey50(action50)}/${action50.unit ? slotIdentity(action50.unit.token) : ""}`;
  if(splice)key += "/splice";
  let found = context.captured.get(key);
  if (!found) {
    // The jumps of a skew-binary list: a sequence jumps to its parent's
    // jump's jump where the two jumps skip the same number of parts, and
    // to its parent otherwise. So a search for any earlier part takes a
    // number of steps that grows with the logarithm of the parts.
    const depth = parent === null ? 1 : parent.depth + 1;
    const skip = parent !== null && parent.jump !== null &&
      parent.depth - parent.jump.depth === parent.jump.depth - (parent.jump.jump === null ? 0 : parent.jump.jump.depth);
    const jump = skip ? /** @type {NonNullable<Captured>} */ (/** @type {NonNullable<Captured>} */ (parent).jump).jump : parent;
    found = { parent, jump, depth, index, start, end, tags, structure, observation, id: context.captured.size };
    if(treeIdentity !== undefined)found.treeIdentity=treeIdentity;
    if (action50) found.action50 = action50;
    // A piece and a value status stay out of the declared type of format 49.
    if(piece !== undefined)/** @type {any} */ (found).piece=piece;
    if(value50 !== undefined)/** @type {any} */ (found).value50=value50;
    if(splice)found.splice=true;
    context.captured.set(key, found);
    if (hooks.work) countWork(hooks.work, "captures");
  }
  return found;
}

/**
 * @internal The structural prefix of a compound binding: the pieces that
 * its positions keep, in order (docs/notation.md, "Captures").
 * @param {PatternMachine} machine
 * @param {Production} production
 * @param {{pieces?: string[]}} compound
 * @param {Captured} slots
 * @param {{searched: number}} searcher
 * @returns {number}
 */
export function compoundPrefix(machine, production, compound, slots, searcher) {
  let prefix = machine.empty;
  for (const name of compound.pieces ?? []) {
    const part = capturedPart(/** @type {NonNullable<Captured>} */ (slots), captureIndex(production, name), searcher);
    prefix = machine.concat(prefix, /** @type {number} */ (/** @type {any} */ (part).piece));
  }
  return prefix;
}

/**
 * The captured part at `index` of a production's captures, found from the
 * last part by its jumps (engine §4). The steps that it took, and one for
 * the search, add to `searcher.searched`.
 * @param {NonNullable<Captured>} last
 * @param {number} index
 * @param {{searched: number}} searcher
 * @returns {NonNullable<Captured>}
 */
function capturedPart(last, index, searcher) {
  let part = last;
  let steps = 0;
  while (part.index > index) {
    if (hooks.work) countWork(hooks.work, "captureSteps");
    steps++;
    const jump = part.jump;
    part = /** @type {NonNullable<Captured>} */ (jump !== null && jump.index >= index ? jump : part.parent);
  }
  searcher.searched += steps + 1;
  return part;
}

// An item's key in its set's index: `base`, a number unique to its
// production, dot and origin, and for an item that has captured something,
// a string adding the number of its captured parts. Almost no item has,
// and a number is no allocation.
/**
 * @param {number} base
 * @param {Captured} captured
 * @returns {number | string}
 */
function itemKey(base, captured) {
  return captured === null ? base : base + "," + captured.id;
}

/**
 * The completed items of `rule` spanning [start, end).
 * @param {Chart} chart
 * @param {string} rule
 * @returns {Item[]}
 */
export function rootItems(chart, rule) {
  return chart.setAt(chart.end).items.filter((item) =>
    item.complete && item.origin === chart.start && (item.production.cycleReturn ?? item.production.lhs) === rule &&
    (!item.production.silent || chart.context.recon?.rawSilent || item.silentChoice50) && !!item.production.closeRequested === !!chart.closeRequested);
}

/**
 * The first condition of a production that is ready at `readyAt` and fails,
 * or null when they all hold.
 * @param {ParseContext} context
 * @param {Production} production
 * @param {number} readyAt
 * @param {Captured} slots
 * @param {number} origin where the item began
 * @param {number} end where it ends once it has read the symbol at `readyAt`
 * @param {StepScope} step the scope of the step, shared with its tag term
 * @returns {Condition | null | Halt}
 */
function failedCondition(context, production, readyAt, slots, origin, end, step) {
  // In written order (engine §4), unless a fault takes the conditions that
  // read only captures before those that read `$` (order:conditions).
  // The conditions ready here, grouped once per production: a scan of all
  // of them at each advance would cost their number at every dot.
  const conditions = fault("order:conditions")
    ? [...production.conditions].sort((a, b) => Number(conditionVariables(a.condition).includes("")) - Number(conditionVariables(b.condition).includes("")))
    : production.conditionsAt[readyAt + 1];
  // Most steps have no condition ready.
  if (conditions.length === 0) return null;
  return failedFrom(context, production, conditions, 0, readyAt, slots, origin, end, step);
}

/**
 * The conditions of failedCondition from `from` on. A condition that halts
 * for a nested parse saves a frame that goes on after it.
 * @param {ParseContext} context
 * @param {Production} production
 * @param {ReadyCondition[]} conditions
 * @param {number} from
 * @param {number} readyAt
 * @param {Captured} slots
 * @param {number} origin
 * @param {number} end
 * @param {StepScope} step
 * @returns {Condition | null | Halt}
 */
function failedFrom(context, production, conditions, from, readyAt, slots, origin, end, step) {
  for (let index = from; index < conditions.length; index++) {
    if (hooks.work) countWork(hooks.work, "conditions");
    const { condition, readyAt: at } = conditions[index];
    if (at !== readyAt) continue;
    const scope = step.scope ??= new ChartScope(context, production, slots, origin, end, step.structure,step.observation,step.prefix);
    scope.slotRequest = step.slotRequest;
    scope.returnHead = step.returnHead;
    scope.nestedFault50 = step.nestedFault50;
    scope.treeIdentity = step.tree?.treeIdentity;
    scope.status50 = step.status50 ?? 0;
    const atom = firstBoundaryAtom(condition);
    const held = atom ? boundaryCondition(scope.observing,condition,scope,atom,step,conditions[index].wholeBoundary !== false) : restorationStep(() => holds(scope.observing, condition, scope), () => false);
    if (held === HALT) return pause((/** @type {boolean} */ value) => value && !scope.invalidRestoration ? failedFrom(context, production, conditions, index + 1, readyAt, slots, origin, end, step) : condition);
    if (!held || scope.invalidRestoration) return condition;
  }
  return null;
}

/**
 * @param {ParseContext} context
 * @param {Production} production
 * @param {Captured} slots
 * @param {number} origin
 * @param {number} end
 * @param {StepScope} step the scope of the step, which holds the tag set
 *   once a condition has read it
 * @returns {number | Halt}
 */
function completeTags(context, production, slots, origin, end, step) {
  // A route of format 50 that binds a name twice or breaks the primary
  // rule fails where it completes, and so does an error production that
  // completes at zero width (grammar.js, routeFault50).
  const marked = /** @type {any} */ (production);
  const fault = step.fault50 ?? marked.routeFault50 ?? marked.guardFault50 ?? marked.rankedFault50 ?? (marked.emptyError50 && origin === end ? marked.emptyError50 : null);
  if (fault) {
    if (!context.boundaries && !RANGE_ORIGINS50.has(fault)) throw fault;
    // The fault waits for the neighbor obligations of the step (add). A
    // reader of the tags of the item raises it.
    step.fault50 = fault;
    return faultTags50(context, fault);
  }
  const scope = step.scope ??= new ChartScope(context, production, slots, origin, end, step.structure,step.observation,step.prefix);
  scope.slotRequest = step.slotRequest;
  scope.returnHead = step.returnHead;
  scope.nestedFault50 = step.nestedFault50;
  scope.treeIdentity = step.tree?.treeIdentity;
  scope.status50 = step.status50 ?? 0;
  const tags = restorationStep(() => scope.constituent(), () => tagSet());
  if (tags === HALT) return pause((/** @type {TagSet} */ value) => context.interner.intern(value));
  return context.interner.intern(tags);
}

/** @param {ParseContext} context @param {GencmuError} error */
function faultTags50(context, error) {
  return context.interner.intern(tagSet([refuseFact(`#${statusFailures(context).push(error) - 1}`)]));
}

/**
 * The scope that one step of the recognizer makes on demand, and shares
 * between its conditions and its tag term, so that the tag term runs at
 * most once in the step. This saves time only: how many times a step
 * evaluates its tag term is not observable (engine §4).
 * @typedef {{scope: ChartScope | null, tree?:any, structure: number, prefix?:number, observation: CloseObservation|null, obligations?:any[], status50?: number, fault50?: any, slotRequest?:any, returnHead?:any, nestedFault50?:(demand: NestedDemand50)=>void, blockedRead?:()=>void,boundaryFault50?:()=>boolean}} StepScope
 */

/** @type {WeakMap<Production, Map<string, number>>} */
const captureIndexes = new WeakMap();

/**
 * The index of a production's capture by its name.
 * @param {Production} production
 * @param {string} name
 * @returns {number}
 */
function captureIndex(production, name) {
  let indexes = captureIndexes.get(production);
  if (!indexes) {
    indexes = new Map();
    for (const [index, capture] of production.captures.entries()) if (!indexes.has(capture.name)) indexes.set(capture.name, index);
    captureIndexes.set(production, indexes);
  }
  return /** @type {number} */ (indexes.get(name));
}

/** @implements {Scope} */
class ChartScope {
  /** @type {any} */
  slotRequest = null;
  /** @type {any} */
  returnHead = null;
  /** @type {((demand: NestedDemand50) => void) | undefined} */
  nestedFault50;

  /**
   * @param {ParseContext} context
   * @param {Production} production
   * @param {Captured} slots
   * @param {number} origin
   * @param {number} end
   * @param {number} structure
   * @param {CloseObservation|null} [observation]
   * @param {number} [prefix]
   */
  constructor(context, production, slots, origin, end, structure, observation = null, prefix = -1) {
    this.context = context;
    if(context.trees) this.treeIdentity = -1;
    this.production = production;
    this.structure = structure;
    this.prefix = prefix;
    this.observation = observation;
    this.invalidRestoration = false;
    this.slots = slots;
    this.origin = origin;
    this.end = end;
    // In the check of engine §7, the spans of R, which every observation
    // projects to the stage's input, where it is evaluated (engine §7.5).
    /** @type {ParseContext | null} */
    this.reconstructed = context.recon ? context : null;
    this.observing = context.recon ? context.recon.observed : context;
    /** @type {SpanValue["space"]} */
    this.space = context.recon ? (context.recon.raw ? "raw" : "R") : undefined;
    /** @type {TagSet | null} the constituent's tags, once evaluated */
    this.tagSet = null;
    /** @type {NonNullable<Captured>[] | null} every captured part by its index, once many are read */
    this.parts = null;
    // The steps that searches for single parts took.
    this.searched = 0;
    // The running value status of the children, and the status fact that
    // the tag term of a format 50 production gives itself.
    this.status50 = 0;
    /** @type {string | null} */
    this.ownStatus50 = null;
    // How deep the scope evaluates its own tag term, which copies tags.
    this.termDepth = 0;
  }
  /**
   * The constituent's tags, from its production's tag term, evaluated at
   * most once, or HALT where the term halts for a nested parse.
   * @returns {TagSet | Halt}
   */
  constituent() {
    if (this.tagSet !== null) return this.tagSet;
    // A tag term cannot read `$`'s own tags (engine §9). A format 50 term
    // that reaches its own bag fails at that read (docs/engine.md, "Load and specialization").
    if (this.termDepth > 0 && /** @type {any} */ (this.context.lowered).failures50 !== undefined) {
      throw new GencmuError("grammar", "a term cannot read the bag of $, which the term builds");
    }
    const term = this.production.tags;
    if (!term) return (this.tagSet = tagSet());
    this.termDepth++;
    let value;
    try {
      value = /** @type {any} */ (this.context.lowered).failures50 !== undefined ? evaluateBag50(this.observing, term, this) : evaluate(this.observing, term, this);
    } catch (error) {
      // A format 50 term that fails gives the fact of its failure, which a
      // reader of the tags raises (methods.js, refuseFact). A term of
      // format 49 fails where it runs.
      if (!(error instanceof GencmuError) || /** @type {any} */ (this.context.lowered).failures50 === undefined) throw error;
      // The fact holds for the keys that the term can write.
      value = { set: tagSet([keyedRefuse(this.context, error, reachOf50(term))]) };
    } finally {
      this.termDepth--;
    }
    if (value === HALT) return pause((/** @type {TermValue} */ found) => (this.tagSet = this.ownTags(asSet(found))));
    return (this.tagSet = this.ownTags(asSet(value)));
  }
  /**
   * The tags of a format 50 production with a value status keep only the
   * status that it gives itself, not those of the children that it copies.
   * @param {TagSet} tags
   * @returns {TagSet}
   */
  ownTags(tags) {
    if (!(/** @type {any} */ (this.production).status50)) return tags;
    return tagSet([...tags].filter(tag => !isStatusFact(tag) || tag === this.ownStatus50));
  }
  /**
   * @internal A compound binding of format 50 (engine §3.5): its window runs from
   * the end of the item before its operand, or the origin, to the end of
   * the last item of its operand. Its tags are those of its primary or sole
   * symbol, which the loader names.
   * @param {{startCapture?: string, endCapture?: string, tags?: any, pieces?: string[]}} compound
   * @returns {SpanValue}
   */
  compound(compound) {
    const start = compound.startCapture === undefined ? this.origin : this.capture(compound.startCapture).end;
    const end = compound.endCapture === undefined ? start : this.capture(compound.endCapture).end;
    const scope = this;
    /** @type {TagSet | null} */
    let tags = null;
    const machine = this.context.patterns;
    // A pattern reads the binding as an anonymous node over the pieces of
    // its positions, with a seal at a ranked choice.
    const prefix = machine && compound.pieces ? compoundPrefix(machine, this.production, compound, this.slots, this) : -1;
    return {
      treeIdentity: undefined, observation: null, patterns: machine, start, end, space: this.space, compound: true,
      structure: prefix >= 0 && machine ? machine.node(null, prefix) : -1,
      ...(prefix >= 0 ? { patternName: null, patternPrefix: prefix } : {}),
      get tags() {
        if (tags === null) {
          const own = compound.tags ? asSet(/** @type {TermValue} */ (evaluate(scope.observing, compound.tags, scope))) : tagSet();
          tags = compoundTags(scope.context, scope.observing, scope.production, compound, scope.slots, scope, start, end, own);
        }
        return tags;
      },
    };
  }

  /**
   * @param {string} name
   * @returns {SpanValue}
   */
  capture(name) {
    // The production field of format 50 compounds stays out of the declared type.
    const compound = /** @type {any} */ (this.production).compounds?.find((/** @type {any} */ item) => item.name === name);
    if (compound) return this.compound(compound);
    // `$` is the whole constituent, whose tags are read only once it is
    // complete, by a condition or an emission (engine §4).
    if (name === "" && this.production.lexicalFrame && !this.production.lexicalFrame.parentWhole) {
      const frame = this.production.lexicalFrame;
      const machine = this.context.patterns;
      const prefix = machine ? machine.concat(frame.sealPrefix,machine.seal) : -1;
      const structure = machine ? machine.node(frame.root.lhs,prefix) : -1;
      let observation = this.observation;
      const closes = this.context.closes;
      if (closes && observation?.valid && frame.sealGroup && frame.sealEntry) {
        const group = frame.sealGroup;
        const entry = frame.sealEntry;
        const block = closes.event({kind:"block",key:blockEntryKey(this.context,entry,
          {origin:entry.end,end:this.end},group),
          start:originalPosition(this.context,entry.end),end:originalPosition(this.context,this.end)},observation.rules);
        observation = closes.concat(frame.sealObservationPrefix ?? closes.empty,block);
        observation = closes.closeRule(observation,frame.root.lhs,
          originalPosition(this.context,frame.namedOrigin),originalPosition(this.context,this.end));
      }
      const captures = new Map(frame.captures);
      for (let part = this.slots; part; part = part.parent) captures.set(this.production.captures[part.index].name,part);
      const production = {...frame.root,tags:this.production.parentTags,lexicalFrame:{...frame,captures,parentWhole:true}};
      const parent = new ChartScope(this.context,production,null,frame.namedOrigin,this.end,structure,observation,prefix);
      return {treeIdentity:this.context.trees ? this.context.trees.rule(frame.root.lhs,this.context.trees.append(frame.treeSealPrefix ?? 0,sealIdentity(this.context,frame.sealEntry.end,this.end))) : undefined,observation,structure,patterns:machine,start:frame.namedOrigin,end:this.end,space:this.space,
        patternName:frame.root.lhs,patternPrefix:prefix,get tags() {return /** @type {TagSet} */ (parent.constituent());}};
    }
    if (name === "") {
      const scope = this;
      return {
        patternName:this.production.helper ? null : this.production.lhs,
        patternPrefix:this.prefix,
        treeIdentity:this.treeIdentity,
        splice:!!this.production.spliceOf,
        observation: this.observation,
        structure: this.production.helper && this.context.patterns ? this.context.patterns.node(null,this.structure) : this.structure,
        patterns: this.context.patterns,
        start: this.origin,
        end: this.end,
        // HALT where the tag term halts, which only evaluate reads.
        get tags() { return /** @type {TagSet} */ (scope.constituent()); },
        space: this.space,
      };
    }
    // A part by the jumps from the last one, so that a condition at each
    // capture of a long production does not walk every part before it.
    // Once the searches took half as many steps as there are parts, every
    // part in one walk, so that a term that reads them all walks them
    // about twice at most.
    if ((!this.production.captureSlot.has(name) || this.production.lexicalFrame?.parentWhole) && this.production.lexicalFrame?.captures.has(name)) {
      const found = this.production.lexicalFrame.captures.get(name);
      return {treeIdentity:found.treeIdentity,observation:found.observation,structure:found.structure,patterns:this.context.patterns,start:found.start,end:found.end,tags:this.context.interner.get(found.tags),space:this.space,action50:found.action50,splice:found.splice};
    }
    const last = /** @type {NonNullable<Captured>} */ (this.slots);
    const index = captureIndex(this.production, name);
    if (this.parts === null && this.searched * 2 >= last.depth) {
      this.parts = [];
      for (let part = this.slots; part !== null; part = part.parent) {
        this.parts[part.index] = part;
        if (hooks.work) countWork(hooks.work, "captureSteps");
      }
    }
    let found;
    if (this.parts !== null) found = this.parts[index];
    else found = capturedPart(last, index, this);
    return { treeIdentity:found.treeIdentity,  observation:found.observation, structure: found.structure, patterns: this.context.patterns, start: found.start, end: found.end, tags: this.context.interner.get(found.tags), space: this.space, action50:found.action50,splice:found.splice };
  }
}

// A span value: [start, end) of the stage's tokens, and the tags of the
// captured constituent if it is a whole capture.
/**
 * Keeps query bounds and the candidate observation in one shared span value.
 * @param {CloseObservation} observation
 * @param {number} candidateEnd
 * @param {number} contextEnd
 * @param {number} [matchEnd]
 * @param {string|null} [family]
 * @returns {import("./types.js").AlignedSpan}
 */
function alignedSpan(observation, candidateEnd, contextEnd, matchEnd = candidateEnd, family = null) {
  return {
    observation,
    candidateEnd,
    contextEnd,
    matchEnd,
    family,
  };
}

/** @type {WeakMap<SpanValue,string>} */
const viewSourceCaptures = new WeakMap();

/**
 * @param {ParseContext} context
 * @param {Argument} span
 * @param {Scope} scope
 * @param {any} [reader]
 * @returns {SpanValue|Halt}
 */
function spanOf(context, span, scope, reader = span) {
  if (hooks.work) countWork(hooks.work, "visits");
  if ("capture" in span) return scope.capture(span.capture);
  if ("method" in span && span.method === NATIVE_FAILS) {
    throw /** @type {any} */ (context.lowered).failures50?.get(/** @type {any} */ (span.args[0]).string)
      ?? new GencmuError("grammar", "a closed part of a term failed");
  }
  if ("method" in span && span.method === NATIVE_SPAN) return spanOf(context,span.receiver,scope,reader);
  if ("method" in span && span.method === NATIVE_VIEW || "else" in span) {
    return readThen(readOperand(context,span,scope), view => {
      if (!("span" in view) || !view.present) {
        const property = propertyReaders50.has(reader) || reader.method === NATIVE_EARLY_VALUE || reader.method === NATIVE_STORED_VALUE;
        throw structuralReadError(reader,property ? "a property read needs a node or bag" : "a method has the wrong receiver or arguments");
      }
      viewSourceCaptures.set(view.span,view.capture);
      return view.span;
    });
  }
  if ("method" in span && span.method === NATIVE_ISOLATED) {
    return readThen(spanOf(context,span.receiver,scope,span),argument => {
      const projected = projectedArgument(argument,scope,span.method);
      return { ...projected, ambient:[projected.start,projected.end],
        ...(argument.aligned && {aligned:{...argument.aligned,contextEnd:projected.end}}) };
    });
  }
  if ("method" in span && (span.method === "without-elision" || span.method === "without-elision-except")) {
    const captured = scope.capture(/** @type {{capture:string}} */ (span.receiver).capture);
    const inner = projectedArgument(captured,scope,span.method);
    const machine = context.closes;
    if (!machine || !captured.observation) throw new GencmuError("grammar","a restored span lacks its captured close observation");
    const observation = captured.observation;
    if (!observation.valid) {
      if ("invalidRestoration" in scope) scope.invalidRestoration = true;
      throw INVALID_RESTORATION;
    }
    const r = reconstructionOf(scope);
    const ambient = captured.ambient ?? r?.ambient ?? context.ambient;
    const contextEnd = ambient?.[1] ?? (r ? originalPosition(r,r.inputEnd) : context.inputEnd);
    return { start: inner.start, end: inner.end, ambient,
      aligned: alignedSpan(observation, inner.end, contextEnd, inner.end,
        span.method === "without-elision-except" ? /** @type {{rule:string}} */ (span.args[0]).rule : null) };
  }
  if ("method" in span && (span.method === "first-token" || span.method === "tokens-after-first" || span.method === "last-token")) {
    // In the check, the projection comes first, then the function (engine
    // §7.5), unless a fault applies the function first (F1).
    return readThen(spanOf(context,span.receiver,scope,span),argument => {
      const first = functionFirst(argument, scope, span.method);
      if (first) return first;
      const inner = projectedArgument(argument, scope, span.method);
      const { start, end, space } = inner;
      /** @type {SpanValue} */
      let result;
      if (span.method === "first-token") result = { start, end: Math.min(start + 1, end), space };
      else if (span.method === "tokens-after-first") result = { start: Math.min(start + 1, end), end, space };
      else result = { start: Math.max(end - 1, start), end, space };
      if (inner.reconstructed) result.reconstructed = reconstructedPart(scope, inner.reconstructed, span.method);
      if (inner.exact) result.exact = exactPart(scope, inner.exact, span.method);
      result.ambient = inner.ambient;
      return result;
    });
  }
  if ("method" in span && span.method === "preceding-tokens") {
    return readThen(spanOf(context,span.receiver,scope,span),argument => {
      const inner = projectedArgument(argument, scope, span.method);
      const r = reconstructionOf(scope);
      const ambient = inner.ambient ?? r?.ambient ?? context.ambient;
      const start = ambient?.[0] ?? (inner.space === "raw" ? /** @type {ParseContext} */ (r).inputStart : context.inputStart);
      return { start, end: inner.start, space: inner.space, ambient };
    });
  }
  if ("method" in span && (span.method === "onward" || span.method === "following-tokens")) {
    return readThen(spanOf(context,span.receiver,scope,span),argument => {
      if (argument.aligned) {
        const aligned = argument.aligned;
        return span.method === "onward"
          ? { start: argument.start, end: aligned.contextEnd, ambient:argument.ambient,
            aligned: alignedSpan(aligned.observation, aligned.candidateEnd, aligned.contextEnd, aligned.contextEnd, aligned.family) }
          : {start:argument.end,end:aligned.contextEnd,ambient:argument.ambient};
      }
      const first = functionFirst(argument, scope, span.method);
      if (first) return first;
      const inner = projectedArgument(argument, scope, span.method);
      const r = reconstructionOf(scope);
      const ambient = inner.ambient ?? r?.ambient ?? context.ambient;
      const end = ambient?.[1] ?? (inner.space === "raw" ? /** @type {ParseContext} */ (r).inputEnd : context.inputEnd);
      /** @type {SpanValue} */
      const result = { start: span.method === "onward" ? inner.start : inner.end, end, space: inner.space };
      if (inner.reconstructed) {
        const [a, b] = inner.reconstructed;
        result.reconstructed = [span.method === "onward" ? a : b, /** @type {ParseContext} */ (r).inputEnd];
      }
      if (inner.exact) result.exact = exactPart(scope, inner.exact, span.method);
      return result;
    });
  }
  throw new GencmuError("grammar", `expected a span, found ${JSON.stringify(span)}`);
}

/**
 * The context of R behind a scope that reads the reconstruction, or null.
 * @param {Scope} scope
 * @returns {ParseContext | null}
 */
function reconstructionOf(scope) {
  return /** @type {{reconstructed?: ParseContext | null}} */ (scope).reconstructed || null;
}

/**
 * The argument of a span function in the check: projected to the stage's
 * input. A projected span remembers the span of R that it came from, and
 * the exact span of R behind it, which only faults read. Under a fault of
 * the function's positions (F1pos), or the old contract, the function reads
 * R itself at the positions it has (raw).
 * @param {SpanValue} span
 * @param {Scope} scope
 * @param {string} observer
 * @returns {SpanValue}
 */
function projectedArgument(span, scope, observer) {
  const r = reconstructionOf(scope);
  if (r === null || span.space === "raw") return span;
  if (fault("F1pos:" + observer, "observe")) return { start: span.start, end: span.end, space: "raw" };
  if (span.space !== "R") return span;
  const project = /** @type {Reconstruction} */ (r.recon).project;
  return { start: project[span.start], end: project[span.end], ambient:span.ambient, reconstructed: [span.start, span.end], exact: [span.start, span.end] };
}

/**
 * The exact span of R behind a span of the check, which only faults read
 * (F1, F7:union): a capture's own span, or the one that a function of it
 * computed (exactPart). Null where there is none.
 * @param {SpanValue} span
 * @returns {[number, number] | null}
 */
function exactBehind(span) {
  if (span.space === "R") return [span.start, span.end];
  if (span.space === "raw") return null;
  return span.exact || null;
}

/**
 * Under a fault of a span function (F1), the function applied to the
 * tokens of R behind its argument, and the projection after it, in place of
 * the order of engine §7.5. Null where the fault is off or the argument has
 * no span of R behind it.
 * @param {SpanValue} argument
 * @param {Scope} scope
 * @param {string} call
 * @returns {SpanValue | null}
 */
function functionFirst(argument, scope, call) {
  const r = reconstructionOf(scope);
  if (r === null || !fault("F1:" + call, "function")) return null;
  const behind = exactBehind(argument);
  if (behind === null) return null;
  const [a, b] = behind;
  /** @type {[number, number]} */
  let part;
  if (call === "first-token") part = [a, Math.min(a + 1, b)];
  else if (call === "tokens-after-first") part = [Math.min(a + 1, b), b];
  else if (call === "last-token") part = [Math.max(b - 1, a), b];
  else if (call === "onward") part = [a, r.inputEnd];
  else part = [b, r.inputEnd];
  const project = /** @type {Reconstruction} */ (r.recon).project;
  return { start: project[part[0]], end: project[part[1]], reconstructed: part, exact: part };
}

/**
 * The exact span of R behind a function of a span whose exact span of R is
 * `span`: the one original token for head and last, and from the first
 * original token of the result for tail, from and after. Only faults read
 * it (F1, F7:union).
 * @param {Scope} scope
 * @param {[number, number]} span
 * @param {string} call
 * @returns {[number, number]}
 */
function exactPart(scope, span, call) {
  const r = /** @type {ParseContext} */ (reconstructionOf(scope));
  const synthetic = /** @type {boolean[]} */ (r.synthetic);
  const [a, b] = span;
  /** @type {(at: number, limit: number) => number} */
  const original = (at, limit) => {
    while (at < limit && synthetic[at]) at++;
    return at;
  };
  if (call === "last-token") {
    let at = b - 1;
    while (at >= a && synthetic[at]) at--;
    return at >= a ? [at, at + 1] : [b, b];
  }
  if (call === "first-token") {
    const at = original(a, b);
    return at < b ? [at, at + 1] : [b, b];
  }
  if (call === "tokens-after-first") {
    const first = original(a, b);
    return [first < b ? original(first + 1, b) : b, b];
  }
  const end = r.inputEnd;
  return [original(call === "onward" ? a : b, end), end];
}

/**
 * The part of a span of R that a function of its projection covers: up to
 * and including the first original token for head, after it for tail, and
 * from the last one for last. Only the faults of queries read it (F3, F4
 * and F21).
 * @param {Scope} scope
 * @param {[number, number]} span
 * @param {string} call
 * @returns {[number, number]}
 */
function reconstructedPart(scope, span, call) {
  const r = /** @type {ParseContext} */ (reconstructionOf(scope));
  const synthetic = /** @type {boolean[]} */ (r.synthetic);
  const [a, b] = span;
  if (call === "last-token") {
    let at = b - 1;
    while (at >= a && synthetic[at]) at--;
    return [Math.max(at, a), b];
  }
  let at = a;
  while (at < b && synthetic[at]) at++;
  return call === "first-token" ? [a, Math.min(at + 1, b)] : [Math.min(at + 1, b), b];
}

/**
 * Where an observation reads a span (engine §7.5): the context and the span
 * in its positions. A span of R projects to the stage's input. A raw span,
 * or any span under a fault of the observation's positions (F1pos), reads
 * R itself at the positions it has. Under a fault of the observation (F1),
 * it reads the exact span of R behind the span. `exact` is that span, where
 * there is one.
 * @param {ParseContext} context
 * @param {SpanValue} span
 * @param {Scope} scope
 * @param {string} observer
 * @returns {{context: ParseContext, start: number, end: number, exact: [number, number] | null}}
 */
function observe(context, span, scope, observer) {
  const r = reconstructionOf(scope);
  if (r === null) return { context, start: span.start, end: span.end, exact: null };
  if (span.space === "raw" || fault("F1pos:" + observer, "argument")) return { context: r, start: span.start, end: span.end, exact: null };
  const exact = exactBehind(span);
  if (exact !== null && fault("F1:" + observer, "argument")) return { context: r, start: exact[0], end: exact[1], exact: null };
  if (span.space === "R") {
    const project = /** @type {Reconstruction} */ (r.recon).project;
    return { context, start: project[span.start], end: project[span.end], exact };
  }
  return { context, start: span.start, end: span.end, exact };
}

/**
 * The tags of a span's tokens where an observation reads them, with the
 * synthetic tokens' tags of the exact span of R behind it under a fault
 * (F7:union).
 * @param {{context: ParseContext, start: number, end: number, exact: [number, number] | null}} where
 * @param {Scope} scope
 * @returns {TagSet}
 */
function observedTokenTags(where, scope) {
  const tags = tokensTags(where.context.tokens, where.start, where.end);
  const r = reconstructionOf(scope);
  if (where.exact === null || r === null || !fault("F7:union")) return tags;
  return tagUnion(tags, syntheticTags(r, where.exact[0], where.exact[1]));
}

/** @param {SpanValue} span @param {any} query */
function checkQueryMode(span,query) {
  if (!span.aligned || !["suffix","part"].includes(queryBody(query.args[0].body).mode)) return;
  const site = boundaryLocations.get(query);
  throw new GencmuError("grammar","suffix parse requires an ordinary span, not a restored span",
    {document:site?.document,line:site?.at[0],column:site?.at[1]});
}

/**
 * Run a reached query with the coverage of its receiver.
 * @param {ParseContext} context
 * @param {any} query
 * @param {Scope} scope
 * @param {boolean} errorFree
 * @param {boolean} tags
 * @param {(items:Item[])=>void} [proofs]
 * @param {boolean} [observeProofs]
 * @returns {boolean | TagSet | Halt}
 */
function readQuery(context,query,scope,errorFree,tags,proofs,observeProofs = false) {
  return readThen(spanOf(context,query.receiver,scope,query),span => {
    checkQueryMode(span,query);
    const target = queryTarget(context,span,scope);
    const body = query.args[0].body;
    const mode = queryBody(body).mode;
    const kind = tags ? mode === "whole" ? "tags" : mode + "-tags" : mode;
    const rule = bodyTarget(target.context.lowered,body);
    const call = { ...target, errorFree, proofs, observeProofs, slot: !tags ? /** @type {ChartScope} */ (scope).slotRequest : undefined };
    /** @type {import("./testing.js").QueryWindow50 | undefined} */
    let window;
    if (target.ambient && (hooks.queryContext50 || hooks.queryAnswer50 || hooks.queryFailure50)) {
      window = { site:boundaryLocations.get(query), rule, kind, ambient:target.ambient,
        coverage:[target.start,target.aligned?.matchEnd ?? target.end], priorityEnd:target.end,
        restored:!!target.aligned };
      const replacement = hooks.queryContext50?.(window);
      if (replacement) window.ambient = call.ambient = replacement;
    }
    let answer;
    try {
      answer = nested(target.context,/** @type {any} */ (kind),rule,target.start,target.end,call);
    } catch (error) {
      if (window && error instanceof GencmuError) hooks.queryFailure50?.(window,error);
      throw error;
    }
    if (window && answer === HALT && hooks.queryFailure50) /** @type {Pending} */ (halting).observedWindow = window;
    if (!window || !hooks.queryAnswer50) return answer;
    const observation = window;
    const record = (/** @type {boolean | TagSet} */ value) => {
      hooks.queryAnswer50?.(observation,value);
      return value;
    };
    return answer === HALT ? pause(record) : record(answer);
  });
}

/**
 * A selected predicate reads the eligible witnesses themselves. The
 * ordinary query path supplies their close and tag observations.
 * @param {ParseContext} context @param {any} query @param {Scope} scope @param {boolean} errorFree
 * @param {boolean} observeProofs
 */
export function readQueryProofs(context,query,scope,errorFree,observeProofs) {
  /** @type {Item[]} */
  let witnesses = [];
  settled(() => readQuery(context,query,scope,errorFree,false,items => { witnesses = items; },observeProofs));
  return witnesses;
}

/**
 * Where a query that a condition starts runs (engine §7.6): in the check,
 * over the projected span, with the main grammar in its ordinary mode and
 * the main parse's memo. A fault can send it elsewhere.
 * @param {ParseContext} context
 * @param {SpanValue} span
 * @param {Scope} scope
 * @returns {{context: ParseContext, start: number, end: number, key: [number, number] | null, aligned?: import("./types.js").AlignedSpan, ambient?: [number,number]}}
 */
function queryTarget(context, span, scope) {
  const r = reconstructionOf(scope);
  const ambient = span.ambient ?? r?.ambient ?? context.ambient;
  if (span.aligned) return {context,start:span.start,end:span.aligned.contextEnd,key:null,aligned:span.aligned,ambient};
  if (r === null) return { context, start: span.start, end: span.end, key: null, ambient };
  const recon = /** @type {Reconstruction} */ (r.recon);
  if (span.space === "raw") return { context: faultyContext(r, recon.raw ? "F13" : "F3"), start: span.start, end: span.end, key: null };
  // The span in R and its projection.
  const rspan = span.space === "R" ? [span.start, span.end] : span.reconstructed || [span.start, span.end];
  const [start, end] = span.space === "R" ? [recon.project[span.start], recon.project[span.end]] : [span.start, span.end];
  if (fault("F3")) return { context: faultyContext(r, "F3"), start: rspan[0], end: rspan[1], key: null };
  for (const name of ["F2"]) {
    if (fault(name)) return { context: faultyContext(r, name), start, end, key: null };
  }
  if (fault("F4")) {
    const length = context.tokens.length;
    return { context, start: Math.min(rspan[0], length), end: Math.min(rspan[1], length), key: null };
  }
  return { context, start, end, key: fault("F21") ? [rspan[0], rspan[1]] : null, ambient };
}

/**
 * The context of the queries that a fault sends away from the main parse,
 * made once per check.
 * @param {ParseContext} r the context of R
 * @param {string} name
 * @returns {ParseContext}
 */
function faultyContext(r, name) {
  const recon = /** @type {Reconstruction} */ (r.recon);
  let found = recon.faulty.get(name);
  if (found) return found;
  const observed = recon.observed;
  const lowered = observed.lowered;
  const tokens = name === "F3" || name === "F13" ? r.tokens : observed.tokens;
  found = new ParseContext(lowered, tokens, observed.sourceText, observed.unicode, undefined, observed.structuralReads);
  if (name === "F13" || name === "F2") {
    found.mode = "mandatory";
    found.synthetic = name === "F13" ? r.synthetic : tokens.map(() => false);
  }
  recon.faulty.set(name, found);
  return found;
}

/**
 * @param {ParseContext} context
 * @param {number} start
 * @param {number} end
 * @returns {string}
 */
export function textOf(context, start, end) {
  if (start >= end) return "";
  const [from, to] = context.sources.of(start, end);
  return context.sourceText.slice(from, to).join("");
}

/**
 * @param {Token[]} tokens
 * @param {number} start
 * @param {number} end
 * @returns {TagSet}
 */
function tokensTags(tokens, start, end) {
  const result = new TagUnion();
  for (let index = start; index < end; index++) result.add(tokens[index].tags);
  return result.result();
}

/**
 * A term's value (engine §10): a string, or a set, of strings or of tags.
 * The reader has made sure that the types agree, so a set's kind needs no
 * mark here. HALT where the term halts for a nested parse, and each part
 * that has more to do saves a frame that goes on after it (see Pending).
 * @param {ParseContext} context
 * @param {Argument} term
 * @param {Scope} scope
 * @returns {TermValue | Halt}
 */
export function evaluate(context, term, scope) {
  if (hooks.work) countWork(hooks.work, "visits");
  if ("string" in term) return { string: term.string };
  if ("tag" in term) return { set: tagSet([term.tag]) };
  // A constant holds its final value once the stage is stitched (engine §2).
  if ("const" in term) {
    const late = scope.lateStrings50?.get(term.const);
    if (late) return { string: late() };
    if (!term.value) throw new GencmuError("grammar", `the constant $${term.const} has no value`);
    // A format 50 constant whose value failed for the invocation raises the
    // failure where a read reaches it.
    const failure = /** @type {any} */ (context.lowered).constantFailures50?.get(term.const);
    if (failure) throw failure;
    return term.value;
  }
  if ("pattern" in term) return {pattern:term.pattern};
  if ("if" in term) {
    return readThen(holds(context,term.if,scope), held => {
      const part = held ? term.then : (/** @type {any} */ (term)).else;
      return part === undefined ? {set:tagSet()} : evaluate(context,part,scope);
    });
  }
  if ("emptySet" in term) return { set: tagSet() };
  if ("union" in term) return unionFrom(context, term.union, 0, new TagUnion(), scope);
  if ("intersection" in term) return setsFrom(context, term.intersection, 0, [], scope, intersectionOf);
  if ("difference" in term) return setsFrom(context, term.difference, 0, [], scope, differenceOf);
  if ("capture" in term || "method" in term && SPAN_METHODS.has(term.method)) {
    return readThen(spanOf(context,term,scope),span => {
      const where = observe(context,span,scope,"value");
      return { string: where.context.tokens.slice(where.start, where.end).map(token => token.value).join("") };
    });
  }
  if ("concat" in term) return concatFrom(context, term.concat, 0, "", scope);
  if ("method" in term) {
    const receiver = term.receiver;
    const args = term.args;
    switch (term.method) {
      case "value": case "image": {
        return readThen(spanOf(context,receiver,scope,term),span => {
          const face = span.action50?.unit?.token;
          if (face) return {string:face[term.method]};
          const where = observe(context,span,scope,term.method);
          return { string: where.context.tokens.slice(where.start, where.end).map(token => token[/** @type {"value" | "image"} */ (term.method)]).join("") };
        });
      }
      case NATIVE_INSTALL: {
        // An engine membership without evidence gives the fact of its
        // installation error, which a reader of the tags raises.
        const fact = /** @type {{string: string}} */ (args[1]).string;
        /** @param {TermValue} found @param {TermValue} evidenced */
        const checked = (found, evidenced) => installed50(found, evidenced, fact);
        const found = evaluate(context, receiver, scope);
        if (found === HALT) return pause((/** @type {TermValue} */ value) => {
          const evidenced = evaluate(context, /** @type {any} */ (args[0]), scope);
          return evidenced === HALT ? pause((/** @type {TermValue} */ inner) => checked(value, inner)) : checked(value, evidenced);
        });
        const evidenced = evaluate(context, /** @type {any} */ (args[0]), scope);
        return evidenced === HALT ? pause((/** @type {TermValue} */ inner) => checked(found, inner)) : checked(found, evidenced);
      }
      case NATIVE_ARGUMENT: {
        const found = /** @type {any} */ (context.lowered).argumentValue50(/** @type {any} */ (args[0]).string);
        if (!found.failures?.length) return found;
        const possible = new Set(/** @type {string[]} */ (found.keys).map(hexOfText));
        const facts = found.failures.map((/** @type {{key?:string,error:GencmuError,payload?:boolean}} */ failure) => {
          const { key, error, payload } = failure;
          if (key === undefined) return keyedRefuse(context, error, { all: true, keys: possible });
          if (!payload) return keyedRefuse(context, error, { all: false, keys: new Set([hexOfText(key)]) });
          return unreadPayloadFact(hexOfText(key), `#${statusFailures(context).push(error) - 1}`);
        });
        return { set: tagSet([...found.set, ...facts]) };
      }
      case NATIVE_FAILS: {
        // A part whose failure the bridge knows raises it where it runs.
        const fail = () => {
          throw /** @type {any} */ (context.lowered).failures50?.get(/** @type {any} */ (args[0]).string) ??
            new GencmuError("grammar", "a closed part of a term failed");
        };
        return propertyReaders50.has(term) ? readThen(spanOf(context,receiver,scope,term),fail) : fail();
      }
      case NATIVE_VALUE_STATUS: {
        const status = valueStatus(context, term, /** @type {ChartScope} */ (scope));
        /** @type {any} */ (scope).ownStatus50 = status;
        return { set: tagSet([status]) };
      }
      case NATIVE_EARLY_VALUE: case NATIVE_STORED_VALUE: {
        return readThen(spanOf(context,receiver,scope,term),span => {
          const tags = /** @type {TagSet | Halt} */ (span.tags);
          if (tags === HALT) return pause((/** @type {TagSet} */ found) => nodeValue(context, term, scope, span, found));
          return nodeValue(context, term, scope, span, tags);
        });
      }
      case NATIVE_JOIN: {
        // The join of the original tokens: a synthetic token of a
        // reconstruction joins nothing.
        const key = /** @type {"value" | "image"} */ (/** @type {any} */ (args[0]).string);
        return readThen(spanOf(context,receiver,scope,term),span => {
          const where = observe(context,span,scope,key);
          const synthetic = where.context.synthetic;
          return { string: where.context.tokens.slice(where.start, where.end)
            .filter((/** @type {any} */ token, /** @type {number} */ offset) => !synthetic?.[where.start + offset]).map(token => token[key]).join("") };
        });
      }
      case "source-text": case "decomposed-source-text": {
        return readThen(spanOf(context,receiver,scope,term),span => {
          const where = observe(context,span,scope,"source-text");
          const text = textOf(where.context, where.start, where.end);
          return { string: term.method === "decomposed-source-text" ? where.context.unicode.decompose(text) : text };
        });
      }
      case "ngrams": {
        const value = evaluate(context, receiver, scope);
        const digits = /** @type {{integer:string}} */ (args[0]).integer;
        return value === HALT ? pause(found => ({set:ngrams(asString(found), digits)})) : {set:ngrams(asString(value), digits)};
      }
      case "split": {
        const value = evaluate(context, receiver, scope);
        if (value === HALT) return pause(found => splitBy(context, asString(found), args[0], scope, term));
        return splitBy(context, asString(value), args[0], scope, term);
      }
      case NATIVE_PAYLOAD: {
        // The tag of a payload value of format 50, computed from the string.
        // A computation that fails gives the fact of an unread payload, so
        // only a reader of the payload raises the failure.
        const prefix = /** @type {{string: string}} */ (args[0]).string;
        /** @param {TermValue} found */
        const tag = found => ({ set: tagSet([prefix + [...new TextEncoder().encode(JSON.stringify(asString(found)))].map(byte => byte.toString(16).padStart(2, "0")).join("")]) });
        let value;
        try {
          value = evaluate(context, receiver, scope);
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          const failures = statusFailures(context);
          const index = failures.push(error) - 1;
          return { set: tagSet([prefix + "21" + hexOf(`#${index}`)]) };
        }
        return value === HALT ? pause(tag) : tag(value);
      }
      case NATIVE_VISIBLE: {
        // The tags of format 50 without its hidden ones.
        const prefixes = args.map(arg => /** @type {{string: string}} */ (arg).string);
        /** @param {TermValue} found */
        const keep = found => ({ set: tagSet([...asSet(found)].filter(tag => !prefixes.some(prefix => tag.startsWith(prefix)))) });
        const value = evaluate(context, receiver, scope);
        return value === HALT ? pause(keep) : keep(value);
      }
      case NATIVE_KEYS: {
        // The hidden tags of format 50 by key (methods.js).
        const mode = /** @type {{string: string}} */ (args[0]).string;
        if (mode === "splat") return setsFrom(context, [receiver, args[1]], 0, [], scope, splatKeys);
        if (mode === "select") {
          KEYED_READS50.add(receiver);
          const mask = evaluate(context, args[1], scope);
          /** @param {TermValue} value */
          const select = value => {
            const allowed = asSet(value);
            const found = evaluate(context, receiver, scope);
            /** @param {TermValue} source */
            const filter = source => {
              const tags = asSet(source);
              checkRefusals(context, tags, new Set([...allowed].map(hexOfText)));
              return { set: tagIntersection(tags, allowed) };
            };
            return found === HALT ? pause(filter) : filter(found);
          };
          return mask === HALT ? pause(select) : select(mask);
        }
        if (mode === "require" || mode === "truth") {
          /** @param {TermValue} value */
          const read = value => {
            checkRefusals(context, asSet(value));
            return value;
          };
          const value = evaluateBag50(context, term, scope);
          return value === HALT ? pause(read) : read(value);
        }
        if (mode === "dropif") {
          const keys = new Set(args.slice(2).map(arg => /** @type {{string: string}} */ (arg).string));
          return setsFrom(context, [receiver, args[1]], 0, [], scope, ([prior, gate]) =>
            ({ set: gate.size ? tagSet([...prior].filter(tag => !keys.has(/** @type {string} */ (hiddenKeyOf(tag))))) : prior }));
        }
        const keys = new Set(args.slice(1).map(arg => /** @type {{string: string}} */ (arg).string));
        /** @param {TermValue} found */
        const pick = found => ({ set: tagSet([...asSet(found)].filter(tag => keys.has(/** @type {string} */ (hiddenKeyOf(tag))) === (mode === "take"))) });
        const value = evaluate(context, receiver, scope);
        return value === HALT ? pause(pick) : pick(value);
      }
      case "classify": {
        const value = evaluate(context, receiver, scope);
        const name = /** @type {{classifier: string}} */ (args[0]).classifier;
        if (value === HALT) return pause(found => classified(context, name, asString(found)));
        return classified(context, name, asString(value));
      }
      case "tags": {
        if (receiver && (/** @type {any} */ (receiver).method === "parse" || /** @type {any} */ (receiver).method === "error-free")) return forestTags(context, receiver, scope);
        if (args.length) throw new GencmuError("grammar", "a method outlived lowering as a term");
        return readThen(spanOf(context,receiver,scope,term),span => {
          if ("capture" in receiver || proofLocalTreeOperand(receiver)) {
            const tags = /** @type {TagSet | Halt} */ (span.tags);
            // A condition reads the keys, and a tag term copies them. A test
            // of some keys checks the failures for those keys (compareWith).
            const keyed = KEYED_READS50.has(term);
            const read = (/** @type {TagSet} */ found) => {
              if (!(/** @type {any} */ (scope).termDepth > 0) && !keyed) checkRefusals(context, found);
              return { set: found };
            };
            return tags === HALT ? pause(read) : read(tags);
          }
          return { set: observedTokenTags(observe(context, span, scope, "tags"), scope) };
        });
      }
      case "classes": {
        return readThen(spanOf(context,receiver,scope,term),span => {
          if (!("capture" in receiver || proofLocalTreeOperand(receiver))) return classesAmong(observedTokenTags(observe(context, span, scope, "classes"), scope));
          const tags = /** @type {TagSet | Halt} */ (span.tags);
          const read = (/** @type {TagSet} */ found) => {
            if (!(/** @type {any} */ (scope).termDepth > 0)) checkRefusals(context, found);
            return classesAmong(found);
          };
          return tags === HALT ? pause(read) : read(tags);
        });
      }
      default: throw new GencmuError("grammar", `unknown method ${term.method}`);
    }
  }
  throw new GencmuError("grammar", `unknown term ${JSON.stringify(term)}`);
}

/** @param {ParseContext} context @param {Argument[]} parts @param {number} at @param {string} value @param {Scope} scope @returns {TermValue | Halt} */
function concatFrom(context, parts, at, value, scope) {
  for (; at < parts.length; at++) {
    const found = evaluate(context, parts[at], scope);
    if (found === HALT) return pause(result => concatFrom(context, parts, at + 1, value + asString(result), scope));
    value += asString(found);
  }
  return { string: value };
}

/**
 * A set as a term's value.
 * @param {TagSet} set
 * @returns {TermValue}
 */
function asSetValue(set) {
  return { set };
}

/**
 * The classes among tags start and end with an uppercase ASCII letter.
 * @param {TagSet} tags
 * @returns {TermValue}
 */
function classesAmong(tags) {
  const result = tagSet();
  for (const tag of tags) {
    if (hooks.work) countWork(hooks.work, "tags");
    const first = tag.charCodeAt(0);
    const last = tag.charCodeAt(tag.length - 1);
    if (first >= 0x41 && first <= 0x5a && last >= 0x41 && last <= 0x5a) result.add(tag);
  }
  return { set: result };
}

/**
 * A union of terms from `from` on, added to `result`.
 * @param {ParseContext} context
 * @param {Argument[]} items
 * @param {number} from
 * @param {TagUnion} result
 * @param {Scope} scope
 * @returns {TermValue | Halt}
 */
function unionFrom(context, items, from, result, scope) {
  for (let index = from; index < items.length; index++) {
    const value = evaluate(context, items[index], scope);
    if (value === HALT) {
      return pause((/** @type {TermValue} */ found) => {
        result.add(asSet(found));
        return unionFrom(context, items, index + 1, result, scope);
      });
    }
    result.add(asSet(value));
  }
  return { set: result.result() };
}

/**
 * The sets of terms from `from` on, added to `sets`, and then what `finish`
 * makes of all of them.
 * @param {ParseContext} context
 * @param {Argument[]} items
 * @param {number} from
 * @param {TagSet[]} sets
 * @param {Scope} scope
 * @param {(sets: TagSet[]) => TermValue} finish
 * @returns {TermValue | Halt}
 */
function setsFrom(context, items, from, sets, scope, finish) {
  for (let index = from; index < items.length; index++) {
    const value = evaluate(context, items[index], scope);
    if (value === HALT) {
      return pause((/** @type {TermValue} */ found) => {
        sets.push(asSet(found));
        return setsFrom(context, items, index + 1, sets, scope, finish);
      });
    }
    sets.push(asSet(value));
  }
  return finish(sets);
}

/**
 * @internal The key of a private fact of format 50, as the hex of its name,
 * or null for a tag of no key (methods.js, privateFact).
 * @param {string} tag
 * @returns {string | null}
 */
export function hiddenKeyOf(tag) {
  const fact = privateFact(tag);
  return fact && fact.kind !== "written" && fact.kind !== "refuse" ? fact.key : null;
}

/** @type {WeakMap<object, number>} */
const faultIds50 = new WeakMap();
let faultCount50 = 0;

/**
 * The number of a pending fault, which keeps items with different faults
 * apart.
 * @param {object} error
 */
function faultId50(error) {
  let id = faultIds50.get(error);
  if (id === undefined) faultIds50.set(error, id = faultCount50++);
  return id;
}

/** @typedef {import("./boundary.js").BoundaryRecord} EntryBoundary50 */
/** @typedef {{item: Item, record: EntryBoundary50, position: number, next: number, virtual: boolean, blocked: boolean, choices?: EntryChoice50}} EntryPath50 */
/** @typedef {(record: EntryBoundary50, position: number, complete: boolean, proof?: EntryProof50) => boolean | string} EntryRelay50 */
/** @typedef {{error: GencmuError, reason?: string}} EntryFault50 */
/** @typedef {(record: EntryBoundary50, position: number) => number | string | null} EntryProjection50 */
/** @typedef {{site: string, option: string, prior?: EntryChoice50}} EntryChoice50 */
/** @typedef {{accept?: (choices?: EntryChoice50) => boolean | string, required?: Map<string,string>, pairs?: Map<Set<Item>,Item>}} EntryProof50 */
/** @typedef {(waiter: Item, entries: Set<Item>, choices?: EntryChoice50, incoming?: EntryProof50) => boolean | string} EntryPair50 */
/** @typedef {{source: EntryRun50, kind: "unit" | "predicate", where?: import("./types.js").ErrorLocation, inherited?: (accept?: EntryPair50) => EntryRelay50, project?: EntryProjection50}} NestedDemand50 */
/** @typedef {{record: EntryBoundary50, production: Production, next: number, position: number, run: EntryRun50, follow?: boolean, item: Item, proof?: EntryProof50, choices?: EntryChoice50, accepts: (record: EntryBoundary50, end: number, complete: boolean, choices?: EntryChoice50) => boolean | string}} EntrySupport50 */

const ENTRY_DROPS = 0;
const ENTRY_HOLDS = 1;

const ENTRY_UNSUPPORTED50 = Symbol("unsupported entry continuation");
const ENTRY_LIMIT50 = 65536;

/**
 * Move an operand fault through one bound call. A forwarding actual
 * supplies the next formal slot, while a concrete actual supplies its site.
 * @param {GencmuError} error @param {any} call
 */
function argumentAtCall50(error, call) {
  const origin = RANGE_ORIGINS50.get(error);
  if (!origin || !call || call.instance !== origin.instance) return error;
  const actual = call.args[origin.index];
  if (!actual) return error;
  const use = origin.argumentUse;
  const consumer = origin.consumer ?? { instance: origin.instance, document: call.document, at: call.at };
  const path = origin.operandPath;
  const operand = path && argumentOperand50(actual.expression,path);
  const from = actual.markerOrigins?.[origin.member] ?? (actual.from ? {...actual.from,operandPath:path} : operand?.from);
  if (from) {
    const next = error.withLocation(error.where);
    RANGE_ORIGINS50.set(next, { ...origin, ...from, argumentUse: use, consumer });
    return next;
  }
  if (operand?.site?.at) {
    const [line,column] = operand.site.at;
    return error.withLocation({document:operand.site.document,line,column});
  }
  if (use) return templateArgumentError50(use.reason, { document: call.document, at: actual.at }, use, consumer, consumer.instance);
  const [line,column] = actual.markerSites?.[origin.member] ?? actual.at;
  const where = { document: call.document, line, column };
  return origin.marker
    ? new GencmuError("grammar", `${origin.marker}, in ${origin.invocation} called at ${call.document}:${call.at[0]}:${call.at[1]}`, where)
    : error.withLocation(where);
}

/** @type {WeakMap<object, Map<string,string>>} */
const boundTagFaults50 = new WeakMap();

/**
 * Retain the path of a deferred bag fault when a capture binds the child.
 * @param {ParseContext} context @param {Item} child @param {any} call
 * @returns {TagSet}
 */
function tagsAtCall50(context, child, call) {
  const tags = context.interner.get(child.tagId);
  if (!call) return tags;
  let hasFault = false;
  for (const tag of tags) if (tag.startsWith(REFUSE_PREFIX) || unreadPayloadKey50(tag) !== undefined) { hasFault = true; break; }
  if (!hasFault) return tags;
  let known = boundTagFaults50.get(context);
  if (!known) boundTagFaults50.set(context, known = new Map());
  return tagSet([...tags].map(tag => {
    const payload = unreadPayloadKey50(tag);
    if (!tag.startsWith(REFUSE_PREFIX) && payload === undefined) return tag;
    const key = JSON.stringify([call.instance, call.document, call.at, tag]);
    const cached = known.get(key);
    if (cached) return cached;
    const error = payload !== undefined ? unreadPayloadError50(context,tag,payload) : refusalOf(context,tag);
    if (!(error instanceof GencmuError)) return tag;
    const rebound = argumentAtCall50(error,call);
    const result = rebound === error ? tag : payload !== undefined
      ? unreadPayloadFact(payload,`#${statusFailures(context).push(rebound) - 1}`)
      : keyedRefuse(context,rebound,refuseReach(tag) ?? {all:true,keys:new Set()});
    known.set(key, result);
    return result;
  }));
}

/** @param {any} origin @param {any} call @param {GencmuError} error
 * @returns {{origin:any}|{error:GencmuError}} */
export function followActual50(origin,call,error) {
  const located = error.withLocation(error.where);
  RANGE_ORIGINS50.set(located,origin);
  const actual = argumentAtCall50(located,call);
  const from = RANGE_ORIGINS50.get(actual);
  return from ? {origin:from} : {error:actual};
}

/**
 * Find suppliers along the reached waiting edges of a shared instance.
 * Keep the edges for the boundary machine to settle on the same proof.
 * @param {Item} seed @param {GencmuError} error @param {(item: Item) => Item[]} callers
 * @returns {{error: GencmuError, edges?: Map<Item,Item>}[]}
 */
function scanSites50(seed, error, callers) {
  if (!RANGE_ORIGINS50.has(error)) return [{ error }];
  const callOf = (/** @type {Item} */ item) => /** @type {any} */ (item.production.rhs[item.dot])?.callSites50;
  const start = argumentAtCall50(error, callOf(seed));
  if (!RANGE_ORIGINS50.has(start)) return [{ error: start }];
  const pending = [{ item: seed, error: start, edges: new Map() }];
  const sites = [];
  let work = 0;
  while (pending.length) {
    const path = /** @type {typeof pending[number]} */ (pending.pop());
    if (path.edges.has(path.item)) continue;
    for (const waiter of callers(path.item)) {
      if (++work > ENTRY_LIMIT50) throw entryRefusal50(error, "the argument search exceeds its work limit");
      const edges = new Map(path.edges).set(path.item, waiter);
      const found = argumentAtCall50(path.error, callOf(waiter));
      if (RANGE_ORIGINS50.has(found)) pending.push({ item: waiter, error: found, edges });
      else sites.push({ error: found, edges });
    }
  }
  return sites.length ? sites : [{ error }];
}

/**
 * A concrete return to a parameter reached through a wrapping edge.
 * Non-template helpers can relay an edge within the specialized body.
 * @param {Item} seed
 * @param {(item:Item)=>Item[]} callers
 */
function* growingReturns50(seed, callers) {
  /** @typedef {import("./methods.js").TemplateFlow50} Flow */
  /** @type {{item:Item, path:Flow[], edges:Map<Item,Item>}[]} */
  const work = [];
  for (const flow of seed.production.rhs[seed.dot].flow50 ?? []) {
    work.push({ item: seed, path: [flow], edges: new Map() });
  }
  let steps = 0;
  while (work.length) {
    const { item, path, edges } = /** @type {typeof work[number]} */ (work.pop());
    const first = path[0], last = path[path.length - 1];
    const growth = path.find(flow => flow.argument !== null);
    if (growth && first.from === last.to) {
      const site = {document: growth.document, line: growth.at[0], column: growth.at[1], code: "unbounded-instantiation"};
      const trail = path.map(flow => `${flow.from} → ${flow.to} at ${flow.document}:${flow.at[0]}:${flow.at[1]}`).join(" then ");
      yield {error: new GencmuError("grammar", `unbounded-instantiation: ${trail}, growing argument ${growth.argument}`, site), edges};
      continue;
    }
    for (const waiter of callers(item)) {
      if (++steps > ENTRY_LIMIT50) {
        yield {error: refusal(new GencmuError("grammar", "the template demand exceeds its search limit",
          { document: first.document, line: first.at[0], column: first.at[1] })), edges};
        return;
      }
      if (edges.has(waiter) || waiter === item) continue;
      const incoming = waiter.production.rhs[waiter.dot].flow50;
      const chain = new Map(edges).set(item, waiter);
      if (!incoming && item.production.helper && item.production.owner === waiter.production.owner) {
        work.push({ item: waiter, path, edges: chain });
      }
      for (const flow of incoming ?? []) if (flow.to === first.from) {
        work.push({ item: waiter, path: [flow, ...path], edges: chain });
      }
    }
  }
}

// Each ordinary join retains its receipt even when a condition or boundary
// drops the result. A receipt belongs to one waiting edge and one actual
// child. Its outputs are the chart items that this particular join added.
/** @type {WeakMap<Chart, EntryRun50>} */
const readerFaultsByChart50 = new WeakMap();

/** @param {Chart} chart */
export function readerFaults50(chart) {
  return readerFaultsByChart50.get(chart);
}

class EntryRun50 {
  /** @param {ParseContext} context @param {number} inputStart @param {(item: Item) => Item[]} callers @param {(item: Item) => boolean} root @param {() => number} end @param {(at: number, complete: boolean) => boolean} closedRoot @param {(item: Item) => Item[]} predicted */
  constructor(context, inputStart, callers, root, end, closedRoot, predicted) {
    this.context = context;
    this.inputStart = inputStart;
    this.callers = callers;
    this.predicted = predicted;
    this.root = root;
    this.end = end;
    this.closedRoot = closedRoot;
    /** @type {Map<Item, Map<Item, Set<Item>>>} */
    this.receipts = new Map();
    /** @type {Map<Item, Set<Item>>} */
    this.forward = new Map();
    /** @type {WeakSet<any>} */
    this.marked = new WeakSet();
    this.hasMarked = false;
    /** @type {Map<Item, Set<GencmuError>>} */
    this.seeds = new Map();
    /** @type {Set<Item>} */
    this.growth = new Set();
    /** @type {Map<Item, NestedDemand50[]>} */
    this.nested = new Map();
    /** @type {Set<Item>} The order in which the run reaches each request. */
    this.requests = new Set();
    /** @type {WeakMap<Item, "entry"|"advance"|"omission"|"query">} */
    this.steps = new WeakMap();
    this.settled = false;
    this.work = 0;
    this.edges = 0;
    this.live = 0;
    /** @type {Map<string, {record: EntryBoundary50, end: number, complete: boolean}[]>} */
    this.memo = new Map();
  }

  /** @param {Item} item @param {GencmuError} error @param {"entry"|"advance"|"omission"|"query"} step */
  request(item, error, step) {
    this.requests.add(item);
    this.steps.set(item, step);
    let errors = this.seeds.get(item);
    if (!errors) this.seeds.set(item, errors = new Set());
    if (errors.has(error)) return;
    errors.add(error);
    this.marked.add(item);
    this.hasMarked = true;
    if (hooks.work) {
      countWork(hooks.work, "entryRequests");
      hooks.work.entryPeakSupports = Math.max(hooks.work.entryPeakSupports, ++this.live);
    }
  }

  /** @param {Item} item @param {NestedDemand50} demand */
  requestNested(item, demand) {
    this.requests.add(item);
    let readers = this.nested.get(item);
    if (!readers) this.nested.set(item, readers = []);
    readers.push(demand);
    if (hooks.work) countWork(hooks.work, "entryRequests");
  }

  /** @param {Item} item */
  requestGrowth(item) {
    this.requests.add(item);
    this.growth.add(item);
  }

  /** @param {Item} waiter @param {Item} child */
  delivery(waiter, child) {
    let returns = this.receipts.get(waiter);
    if (!returns) this.receipts.set(waiter, returns = new Map());
    if (!returns.has(child)) {
      this.charge();
      returns.set(child, new Set());
      if (hooks.work) countWork(hooks.work, "entryDeliveries");
    }
  }

  /** @param {Item} item @param {Item | null} previous @param {Item | null} child @param {boolean} marked */
  advanced(item, previous, child, marked) {
    if (marked) {
      this.marked.add(item);
      this.hasMarked = true;
    }
    if (!previous) return;
    if (child) this.receipts.get(previous)?.get(child)?.add(item);
    let successors = this.forward.get(previous);
    if (!successors) this.forward.set(previous, successors = new Set());
    if (!successors.has(item)) {
      this.charge();
      successors.add(item);
    }
  }

  charge() {
    if (++this.edges > ENTRY_LIMIT50) {
      const first = this.seeds.values().next().value;
      if (!first) {
        if (!this.growth.size) throw ENTRY_UNSUPPORTED50;
        const seed = /** @type {Item} */ (this.growth.values().next().value);
        const [{document, at}] = /** @type {import("./methods.js").TemplateFlow50[]} */ (seed.production.rhs[seed.dot].flow50);
        throw refusal(new GencmuError("grammar", "the template demand exceeds its search limit", {document, line: at[0], column: at[1]}));
      }
      throw entryRefusal50(/** @type {GencmuError} */ (first.values().next().value), "the request graph exceeds its work limit");
    }
  }

  /** @param {Item} start @returns {Set<Item>} */
  extensions(start) {
    const seen = new Set([start]), work = [start];
    while (work.length) {
      const item = /** @type {Item} */ (work.pop());
      for (const next of this.forward.get(item) ?? []) {
        this.charge();
        if (seen.has(next)) continue;
        seen.add(next);
        work.push(next);
      }
    }
    return seen;
  }

  /** @param {Item[]} starts @returns {Set<Item> | string} */
  firstReads(starts) {
    const result = new Set(), seen = new Set(), work = [];
    for (const start of starts) {
      // A production that returns owns its boundary meeting, including
      // a meeting that rejects its return. Only a stuck production can
      // contribute a first read without its own name.
      const returns = [...this.extensions(start)].filter(item => item.complete);
      if (returns.length) for (const item of returns) result.add(item);
      else work.push(start);
    }
    while (work.length) {
      const item = /** @type {Item} */ (work.pop());
      if (seen.has(item)) continue;
      if (++this.work > ENTRY_LIMIT50) return "the prefix search exceeds its work limit";
      seen.add(item);
      const record = item.boundary;
      // A first read can carry its own forward obligation. Follow the
      // ordinary advances of that proof until its boundary can be used.
      const next = this.forward.get(item);
      if (!record.empty && (!record.end || !next?.size)) {
        result.add(item);
        continue;
      }
      if (record.empty && record.end) return "an empty prefix has another neighbour obligation";
      if (next?.size) {
        for (const advanced of next) work.push(advanced);
        continue;
      }
      const symbol = item.production.rhs[item.dot];
      if (!symbol || symbol.terminal || this.receipts.get(item)?.size) continue;
      if (symbol.test || symbol.optionalRoute || item.production.lexicalFrame) return "a partial call has a test or a ranked frame";
      for (const predicted of this.predicted(item)) work.push(predicted);
    }
    return result;
  }

  /** @param {Chart} chart */
  returnToReader(chart) {
    if (!this.requests.size) return;
    readerFaultsByChart50.set(chart,this);
    if (!this.hasMarked) return;
    // Keep the receipts in this run. Only ordinary items enter local
    // ranking or witness selection in the reader.
    const {sets,start,setAt} = chart;
    chart.sets = sets.map(set => ({...set,items:set.items.filter(item => !this.marked.has(item))}));
    chart.setAt = position => chart.sets[position - start] ?? setAt(position);
  }

  /** @param {boolean} exhausted */
  settle(exhausted) {
    if (this.settled) return;
    this.settled = true;
    const fault = this.firstFault(exhausted);
    if (fault) throw fault.reason ? entryRefusal50(fault.error, fault.reason) : fault.error;
  }

  /** @param {boolean} exhausted @param {EntryRelay50} [relay] @returns {EntryFault50 | null} */
  firstFault(exhausted, relay) {
    /** @type {EntryFault50 | null} */
    let pending = null;
    for (const item of this.requests) {
      for (const demand of this.nested.get(item) ?? []) {
        const found = this.nestedFault(item, demand, exhausted, relay);
        if (found?.reason) pending ??= found;
        else if (found) return pending ?? found;
      }
      const errors = this.seeds.get(item);
      if (errors) {
        const error = /** @type {GencmuError} */ (errors.values().next().value);
        if (hooks.work) this.live -= errors.size;
        for (const site of scanSites50(item, error, this.callers)) {
          const result = this.prove(item, exhausted, site.edges, false, relay);
          if (result === true) {
            if (pending && !errors.has(pending.error)) return pending;
            return {error: pending?.error ?? site.error};
          }
          if (typeof result === "string") pending ??= { error: site.error, reason: result };
        }
      }
      if (!this.growth.has(item)) continue;
      let cycle = false;
      for (const {error, edges} of growingReturns50(item, this.callers)) {
        cycle = true;
        const result = this.prove(item, exhausted, edges, true, relay);
        if (result === true && !pending) return {error};
        if (typeof result === "string") pending ??= {error, reason: result};
      }
      if (!cycle) {
        const limit = item.production.rhs[item.dot].pendingCall50;
        if (limit) {
          const result = this.prove(item, exhausted, undefined, true, relay);
          if (result === true && !pending) return {error: limit};
          if (typeof result === "string") pending ??= {error: limit, reason: result};
        }
      }
    }
    return pending;
  }

  /** @param {Item} item @param {NestedDemand50} demand @param {boolean} exhausted @param {EntryRelay50} [relay] @returns {EntryFault50 | null} */
  nestedFault(item, demand, exhausted, relay) {
    let found;
    if (demand.kind === "unit") {
      found = demand.source.firstFault(exhausted, (record, position, complete, proof) => {
        const gap = demand.project ? demand.project(record, position) : position;
        if (gap === null) return false;
        if (typeof gap === "string") return gap;
        return this.returnFault(item,record,gap,complete,exhausted,relay,proof);
      });
    } else {
      /** @param {EntryProof50} [proof] */
      const requester = proof => this.prove(item, exhausted, undefined, false, relay,
        {item, record:item.boundary, position:item.end, next:item.dot, virtual:true, blocked:false}, proof);
      const continuation = demand.inherited?.((waiter,slot,choices,incoming) => {
        const required = new Map(incoming?.required);
        for (let choice = choices; choice; choice = choice.prior) required.set(choice.site,choice.option);
        const pairs = new Map(incoming?.pairs).set(slot,waiter);
        return requester({...incoming,required,pairs});
      }) ?? ((record,position,complete,proof) =>
        demand.source.closesFault(record,position,complete) && requester(proof));
      found = demand.source.firstFault(exhausted, continuation);
      if (found?.reason) {
        const supported = requester();
        if (!supported) return null;
        if (typeof supported === "string") found.reason ??= supported;
      }
    }
    if (!found?.reason || !demand.where) return found;
    return {
      error: new GencmuError("grammar", found.error.message, demand.where),
      reason: found.error.message + ". " + found.reason,
    };
  }

  /** @param {EntryBoundary50} record @param {number} position @param {boolean} complete */
  closesFault(record,position,complete) {
    return !(record.start | record.end) ||
      this.closedRoot(position,complete) && !!this.context.boundaries?.accepts(record);
  }

  /** @param {Item} waiter @param {EntryBoundary50} record @param {number} position @param {boolean} complete @param {boolean} exhausted @param {EntryRelay50} [relay] @param {EntryProof50} [proof] */
  returnFault(waiter, record, position, complete, exhausted, relay, proof) {
    if (position > this.end()) return false;
    const machine = /** @type {import("./boundary.js").BoundaryRecords} */ (this.context.boundaries);
    const combined = joinEntryBoundary50(machine,waiter.boundary,record);
    if (!combined || typeof combined === "string") return combined ?? false;
    return this.prove(waiter, exhausted, undefined, false, relay,
      {item:waiter, record:combined, position, next:waiter.dot + 1, virtual:true, blocked:!complete}, proof);
  }

  /** @param {Item} seed @param {boolean} exhausted @param {Map<Item,Item>} [edges] @param {boolean} [stuckEntry] @param {EntryRelay50} [relay] @param {EntryPath50} [initial] @param {EntryProof50} [proof] @returns {boolean | string} */
  prove(seed, exhausted, edges, stuckEntry = false, relay, initial, proof) {
    /** @param {Item} item */
    const callers = item => {
      const required = edges?.get(item);
      const candidates = required ? [required] : this.callers(item);
      return proof?.pairs ? candidates.filter(waiter => {
        for (const [entries, chosen] of proof.pairs ?? []) if (entries.has(waiter) && chosen !== waiter) return false;
        return true;
      }) : candidates;
    };
    const machine = /** @type {import("./boundary.js").BoundaryRecords} */ (this.context.boundaries);
    /** @type {EntryPath50[]} */
    const work = [];
    /** @param {EntryPath50} path */
    const queue = path => {
      work.push(path);
      if (hooks.work) {
        countWork(hooks.work, "entryRequests");
        hooks.work.entryPeakSupports = Math.max(hooks.work.entryPeakSupports, this.live + work.length);
      }
    };
    /** @param {Item} item */
    const real = item => queue({ item, record: item.boundary, position: item.end, next: item.dot, virtual: false, blocked: false });
    // No later failure can erase an unconditional demand from the root.
    const step = this.steps.get(seed);
    // An omitted default is needed only by a caller that takes the empty return.
    const roots = step === "omission" || relay || initial || proof || step === "advance" && [...this.seeds.get(seed) ?? []].some(error => RANGE_ORIGINS50.has(error)) ? [] : [seed], visited = new Set();
    while (roots.length) {
      const item = /** @type {Item} */ (roots.pop());
      if (visited.has(item) || item.boundary.start || item.boundary.end) continue;
      if (this.root(item)) return true;
      visited.add(item);
      for (const caller of callers(item)) { this.charge(); roots.push(caller); }
    }
    const actual = this.receipts.get(seed);
    if (initial) queue(initial);
    else if (step === "advance" || step === "omission") real(seed);
    else if (actual?.size && !stuckEntry) {
      for (const results of actual.values()) for (const item of results) real(item);
    } else {
      if (!exhausted) return "ordinary recognition stopped before the request settled";
      queue({ item: seed, record: seed.boundary, position: seed.end, next: step === "query" ? seed.dot : seed.dot + 1, virtual: true, blocked: false });
    }
    let uncertain = false;
    let reason = "";
    /** @type {Map<Item, Set<string>>} */
    const visitedPaths = new Map();
    while (work.length) {
      if (++this.work > ENTRY_LIMIT50) return "the request graph exceeds its work limit";
      const path = /** @type {EntryPath50} */ (work.pop());
      const { item, record, position, next, virtual, blocked, choices } = path;
      let visited = visitedPaths.get(item);
      if (!visited) visitedPaths.set(item, visited = new Set());
      const key = [record.id, position, next, virtual, blocked, choices && slotIdentity(choices)].join("/");
      if (visited.has(key)) continue;
      visited.add(key);
      const root = this.root(item);
      const extensions = virtual ? null : this.extensions(item);
      const waiting = callers(item);
      /** @type {Item[]} */
      const stuck = [];
      for (const waiter of waiting) {
        let returned = false;
        const receipts = this.receipts.get(waiter);
        if (extensions && receipts) for (const [child, outputs] of receipts) {
          this.charge();
          if (!extensions.has(child)) continue;
          returned = true;
          for (const output of outputs) real(output);
        }
        if (!returned && !(step === "omission" && item === seed)) stuck.push(waiter);
      }
      if (!root && !stuck.length) continue;
      if (!exhausted && stuck.length) {
        uncertain = true;
        continue;
      }
      /** @param {EntryBoundary50} prefix @param {number} at @param {boolean} [complete] @param {EntryChoice50} [taken] */
      const outward = (prefix, at, complete = next >= item.production.rhs.length, taken = choices) => {
        if (root) {
          const result = relay ? relay(prefix,at,complete,proof) : this.closesFault(prefix,at,complete);
          if (typeof result === "string") reason ||= result;
          if (result === true) {
            const supported = proof?.accept ? proof.accept(taken) : true;
            if (supported === true) return true;
            if (typeof supported === "string") reason ||= supported;
          }
        }
        for (const waiter of stuck) {
          const returned = proof ? chooseEntry50(proof,taken,`return/${slotIdentity(item)}`,String(slotIdentity(waiter))) : taken;
          if (returned === null) continue;
          const combined = joinEntryBoundary50(machine,waiter.boundary,prefix);
          if (!combined) continue;
          if (typeof combined === "string") { reason ||= combined; continue; }
          queue({ item: waiter, record: combined, position: at, next: waiter.dot + 1, virtual: true,
            blocked: blocked || !complete, choices: returned });
        }
        return false;
      };
      if (!(record.start | record.end)) {
        if (!root && !virtual && record.empty) {
          const reads = this.firstReads([item]);
          if (typeof reads === "string") { reason = reads; continue; }
          if (reads.size) {
            for (const read of reads) if (outward(read.boundary, read.end)) return true;
            continue;
          }
        }
        if (outward(record, position)) return true;
        // The requester can still need a first read from this producer.
        if (virtual && relay && !blocked && next < item.production.rhs.length) {
          const outcome = inquireEntry50({run:this, item, production:item.production, record, position, next,
            follow:true, proof, choices, accepts:outward});
          if (outcome === ENTRY_HOLDS) return true;
          if (typeof outcome === "string") reason ||= outcome;
        }
      } else if (extensions) {
        for (const extension of extensions) {
          const remaining = extension.boundary;
          if (!(remaining.start | remaining.end) && outward(remaining, extension.end, extension.complete)) return true;
          if (extension.complete && outward(remaining, extension.end, true)) return true;
          const symbol = extension.production.rhs[extension.dot];
          if (!remaining.end || !symbol || symbol.terminal || this.receipts.get(extension)?.size) continue;
          if (symbol.test || symbol.optionalRoute || extension.production.lexicalFrame ||
              extension.production.conditionsAt[extension.dot + 1]?.length) {
            reason = "a partial call has a test or a ranked frame";
            continue;
          }
          const reads = this.firstReads(this.predicted(extension));
          if (typeof reads === "string") { reason = reads; continue; }
          for (const read of reads) {
            const joined = joinEntryBoundary50(machine,remaining,read.boundary);
            if (!joined) continue;
            if (typeof joined === "string") { reason ||= joined; continue; }
            if (joined.start || joined.end) reason = "the continuation leaves another neighbour obligation open";
            else if (outward(joined, read.end, false)) return true;
          }
        }
      } else {
        if (blocked || next < item.production.rhs.length && (record.empty || record.start || item.production.lexicalFrame)) {
          reason = blocked ? "a callee reads on after the failed operation" : "the caller has an unresolved boundary or frame";
          continue;
        }
        const outcome = inquireEntry50({run:this, item, production:item.production, record, position, next,
          follow:!!relay || !!initial, proof, choices, accepts:outward});
        if (outcome === ENTRY_HOLDS) return true;
        if (typeof outcome === "string") reason = outcome;
      }
    }
    return reason || (uncertain ? "ordinary recognition stopped before the request settled" : false);
  }
}

/**
 * Track the choices of a continuation only when a second proof must use it.
 * @param {EntryProof50} proof @param {EntryChoice50 | undefined} prior
 * @param {string} site @param {string} option
 */
function chooseEntry50(proof,prior,site,option) {
  const required = proof.required?.get(site);
  if (required !== undefined && option !== required) return null;
  return proof.accept ? {site,option,prior} : prior;
}

/**
 * A second fault cannot settle an obligation of the original fault.
 * @param {import("./boundary.js").BoundaryRecords} machine
 * @param {EntryBoundary50} prefix @param {EntryBoundary50} child
 */
function joinEntryBoundary50(machine,prefix,child) {
  let fault = false;
  const record = machine.advance(prefix,child,() => {},() => { fault = true; });
  return record && fault ? "a boundary test in the continuation fails" : record;
}

/** @param {GencmuError} error @param {string} reason */
function entryRefusal50(error, reason) {
  return refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet decide the neighbour obligations of this failed entry: ${reason}`, error.where));
}

/**
 * Settles one support whose operation never returned. The failed operation
 * gives no token, name or offer. The prefix meets the first nonempty
 * constituent of the rest of the caller's production, which a recognition
 * of its own reads whole from the end of the prefix. One constituent that
 * meets every obligation makes the fault hold. The edge of the window
 * meets the negative obligations and breaks the positive ones.
 * @param {EntrySupport50} support
 * @returns {number | string} ENTRY_HOLDS, ENTRY_DROPS, or why the inquiry
 *   cannot read the continuation
 */
function inquireEntry50(support) {
  const context = support.run.context;
  const machine = /** @type {import("./boundary.js").BoundaryRecords} */ (context.boundaries);
  const end = support.run.end();
  const rhs = support.production.rhs;
  if (hooks.work) countWork(hooks.work, "entryInquiries");
  /** @type {Set<string>} */
  const seen = new Set();
  const frontier = [{record:support.record, next:support.next, position:support.position, choices:support.choices}];
  let reason = "";
  while (frontier.length) {
    const state = /** @type {NonNullable<typeof frontier[number]>} */ (frontier.pop());
    // An exhausted production returns the same gaps and obligations to
    // each saved waiter. Only the root owns the edge of this window.
    if (state.next >= rhs.length || state.position === end) {
      const accepted = support.accepts(state.record,state.position,state.next >= rhs.length,state.choices);
      if (accepted === true) return ENTRY_HOLDS;
      if (typeof accepted === "string") return accepted;
      continue;
    }
    const symbol = rhs[state.next];
    if (support.production.conditionsAt[state.next + 1]?.length) return "the continuation needs a condition on the advanced item";
    if (symbol.test !== undefined || symbol.optionalRoute) return "a symbol after the operation has a test";
    const candidates = entryCandidates50(support.run, symbol, state.position, end);
    if (candidates === null) return "the recognition of a symbol after the operation fails";
    for (const candidate of candidates) {
      const choices = support.proof ? chooseEntry50(support.proof,state.choices,
        `read/${slotIdentity(support.item)}/${state.next}/${state.position}`,
        `${candidate.record.id}/${candidate.end}/${candidate.complete}`) : state.choices;
      if (choices === null) continue;
      const advanced = joinEntryBoundary50(machine,state.record,candidate.record);
      if (!advanced) continue;
      if (typeof advanced === "string") { reason ||= advanced; continue; }
      if (!candidate.record.empty) {
        const complete = candidate.complete && state.next + 1 === rhs.length;
        if (complete || !(advanced.start || advanced.end)) {
          const accepted = support.accepts(advanced,candidate.end,complete,choices);
          if (accepted === true) return ENTRY_HOLDS;
          if (typeof accepted === "string") reason ||= accepted;
        } else if (!support.follow || !candidate.complete) {
          reason ||= "the continuation leaves another neighbour obligation open";
        }
        if (!support.follow || !candidate.complete || complete) continue;
      }
      const key = `${state.next + 1}/${candidate.end}/${advanced.id}/${choices && slotIdentity(choices)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      frontier.push({record:advanced, next:state.next + 1, position:candidate.end, choices});
    }
  }
  return reason || ENTRY_DROPS;
}

/**
 * The occurrences of a symbol from a position, for an inquiry
 * (inquireEntry50), each with its boundary record and its end. A rule is
 * read whole, in a recognition of its own over the window. Null where the
 * inquiry cannot read the symbol: its recognition fails, or reaches the
 * same inquiry again.
 * @param {EntryRun50} run
 * @param {GrammarSymbol} symbol
 * @param {number} position
 * @param {number} end
 * @returns {{record: EntryBoundary50, end: number, complete: boolean}[] | null}
 */
function entryCandidates50(run, symbol, position, end) {
  const { context } = run;
  if (symbol.scanFailure50) return null;
  const key = JSON.stringify([run.inputStart, context.ambient, context.mode, symbol.terminal, symbol.name, position, end]);
  const known = run.memo.get(key);
  if (known !== undefined) {
    if (hooks.work) countWork(hooks.work, "entryMemoHits");
    return known;
  }
  const machine = /** @type {import("./boundary.js").BoundaryRecords} */ (context.boundaries);
  /** @type {{record: EntryBoundary50, end: number, complete: boolean}[] | null} */
  let found = [];
  const family = symbol.terminal ? unitFamily(context, symbol) : undefined;
  const producer = family && context.unitTargets50?.get(family);
  if (symbol.terminal && !producer) {
    if (reads(context, symbol, context.tokens[position], position)) {
      const empty = originalPosition(context, position) === originalPosition(context, position + 1);
      const leaf = machine.leaf(symbol.name, empty);
      let offers = 0n;
      if (!empty) for (const name of readNeighborOffers50(context,symbol.name,position,position + 1,undefined)) {
        offers |= machine.names.get(name) ?? 0n;
      }
      const record = offers ? machine.intern(false,0n,leaf.first | (offers & machine.forward),0n,
        leaf.last | (offers & machine.backward)) : leaf;
      found.push({record, end:position + 1, complete:true});
    }
  } else {
    // The inquiry can observe the invocation but owns its query answers,
    // ranked observations and trace. Its chart never enters the caller.
    const local = Object.assign(Object.create(Object.getPrototypeOf(context)), context, {
      inputStart: run.inputStart, inputEnd: end, nested: new Map(), qualified: new Map(),
      prefixAnswers50: new Map(), inProgress: new Set(context.inProgress), trace: null,
    });
    const target = producer ?? symbol.name;
    const replay = startRun(local, target, position, end, null, () => {
      if (++run.work > ENTRY_LIMIT50) throw ENTRY_UNSUPPORTED50;
    });
    try {
      const chart = replay.resume();
      if (chart instanceof Pending) return null;
      /** @type {Set<string>} */
      const ids = new Set();
      const starts = chart.setAt(position).items.filter(item => item.dot === 0 && item.production.lhs === target && !item.production.closeRequested);
      const evidence = replay.entries50?.firstReads(starts);
      if (!evidence || typeof evidence === "string") return null;
      for (const item of evidence) {
        if (hooks.work) countWork(hooks.work, "entryStates");
        const id = `${item.boundary.id}/${item.end}/${item.complete}`;
        if (ids.has(id)) continue;
        ids.add(id);
        found.push({record:item.boundary, end:item.end, complete:item.complete});
      }
    } catch (error) {
      if (!(error instanceof GencmuError) && error !== ENTRY_UNSUPPORTED50) throw error;
      found = null;
    } finally {
      endRun(replay);
    }
  }
  if (found !== null) run.memo.set(key, found);
  return found;
}

/**
 * Raises the failure of a node whose keys the bridge could not give the
 * recognizer, where a reader reads its tags (methods.js, refuseFact). A
 * tag term that copies the tags keeps the fact, and raises nothing.
 * @param {ParseContext} context
 * @param {TagSet} tags
 * @param {Set<string> | null} [keys] the keys, as the hex of their names, that a read reads, or null for every key
 */
function checkRefusals(context, tags, keys = null) {
  for (const tag of tags) if (tag.startsWith(REFUSE_PREFIX) && reachesKeys50(refuseReach(tag), keys)) throw refusalOf(context, tag);
}

/**
 * Whether a read of some keys meets a fact of a failure with a reach. A
 * fact with no reach, and a read of every key, always meet.
 * @param {import("./methods.js").Reach | null} reach
 * @param {Set<string> | null} keys
 * @returns {boolean}
 */
function reachesKeys50(reach, keys) {
  if (reach === null || keys === null) return true;
  for (const key of keys) if (reach.keys.has(key) !== reach.all) return true;
  return false;
}

/**
 * The installation check of engine memberships: a membership without
 * evidence adds the fact of its error. The check reads every engine
 * membership of the node, so a failure that can reach an engine key stands
 * for every reader ("Engine-tag provenance" in docs/engine.md).
 * @param {TermValue} found
 * @param {TermValue} evidenced
 * @param {string} fact
 * @returns {TermValue}
 */
function installed50(found, evidenced, fact) {
  const tags = asSet(found);
  const backed = asSet(evidenced);
  for (const tag of tags) if (tag.startsWith("_") && !backed.has(tag)) return { set: tagSet([...tags, fact]) };
  return { set: tags };
}

/**
 * The tags of a format 50 bag. Its unions, deletions, copies and splats of
 * hidden groups combine parts in written order. A part that fails gives
 * the fact of its failure for the keys that the part writes, and a later
 * part that writes a key settles it for the earlier parts. So a read of a
 * key raises only a failure that a search of the writers of that key, from
 * the last one back, reaches. A guard and a value inside a part run as any
 * term does (docs/engine.md, "Load and specialization").
 * @param {ParseContext} context
 * @param {any} term
 * @param {Scope} scope
 * @returns {TermValue | Halt}
 */
function evaluateBag50(context, term, scope) {
  if (Array.isArray(term.union)) return bagParts50(context, term.union, 0, [], scope, keyedUnion);
  if (Array.isArray(term.difference)) return bagParts50(context, term.difference, 0, [], scope, keyedDifference);
  if (Array.isArray(term.intersection)) return bagParts50(context, term.intersection, 0, [], scope, keyedIntersection);
  if ("if" in term) {
    const held = holds(context, term.if, scope);
    /** @param {boolean} value */
    const then = value => (value ? evaluateBag50(context, term.then, scope) : { set: tagSet() });
    return held === HALT ? pause(then) : then(/** @type {boolean} */ (held));
  }
  if (term.method === NATIVE_KEYS) {
    const mode = term.args[0].string;
    if (mode === "splat") return bagParts50(context, [term.receiver, term.args[1]], 0, [], scope, keyedSplat);
    if (mode === "require" || mode === "truth") {
      // The tag-set reader otherwise treats a string as a singleton set.
      // A template splat instead requires a bag. Its failure still lets a
      // later writer settle a key without reading this operand.
      /** @param {TermValue} value */
      const read = value => "set" in value
        ? term.args[2] ? evaluateBag50(context, term.args[2], scope) : value
        : { set: tagSet([term.args[1].tag]) };
      const value = evaluateBag50(context, term.receiver, scope);
      return value === HALT ? pause(read) : read(value);
    }
    if (mode === "dropif") {
      const keys = new Set(term.args.slice(2).map((/** @type {any} */ arg) => arg.string));
      // A deletion settles its keys for the earlier parts, and a gate that
      // fails stands for those keys.
      return bagParts50(context, [term.receiver, term.args[1]], 0, [], scope, ([prior, gate]) => {
        const removed = [...gate].some(tag => !tag.startsWith(REFUSE_PREFIX));
        const kept = removed ? tagSet([...prior].filter(tag => !keys.has(/** @type {string} */ (hiddenKeyOf(tag))))) : prior;
        return { set: tagSet([...reducedRefusals(kept, removed ? keys : new Set()), ...refusalsIn(gate)]) };
      });
    }
    const keys = new Set(term.args.slice(1).map((/** @type {any} */ arg) => arg.string));
    // A copy of a key keeps the facts of the failures that reach it, and a
    // deletion settles the key.
    return bagParts50(context, [term.receiver], 0, [], scope, ([found]) => ({ set: tagSet(mode === "take"
      ? [...[...found].filter(tag => keys.has(/** @type {string} */ (hiddenKeyOf(tag)))), ...restrictedRefusals(found, keys)]
      : [...reducedRefusals(found, keys)].filter(tag => !keys.has(/** @type {string} */ (hiddenKeyOf(tag))))) }));
  }
  if (term.method === NATIVE_INSTALL) {
    const fact = term.args[1].string;
    return bagParts50(context, [term.receiver], 0, [], scope, ([found]) => {
      const evidenced = evaluate(context, term.args[0], scope);
      if (evidenced === HALT) throw new GencmuError("grammar", "the evidence of an engine membership outlived lowering");
      return installed50({ set: found }, evidenced, fact);
    });
  }
  return evaluate(context, term, scope);
}

/**
 * The fact of a failure for a reach.
 * @param {ParseContext} context
 * @param {GencmuError} error
 * @param {import("./methods.js").Reach} reach
 * @returns {string}
 */
function keyedRefuse(context, error, reach) {
  const name = `#${statusFailures(context).push(error) - 1}`;
  return keyedRefuseFact(name, reach);
}

/** @param {string} text @returns {string} */
function hexOfText(text) {
  return [...new TextEncoder().encode(text)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The key that a tag of a result writes, as the hex of its name: a visible
 * key, or the key of a hidden group. Null for a fact of no key.
 * @param {string} tag
 * @returns {string | null}
 */
function writtenKeyOf(tag) {
  return isPrivateTag(tag) ? hiddenKeyOf(tag) : hexOfText(tag);
}

/** @type {WeakMap<object, import("./methods.js").Reach>} */
const reaches50 = new WeakMap();

/**
 * The keys whose reads a part of a format 50 term can change: the keys that
 * it writes, or every key where it reads a set whose keys it does not name,
 * or where it stands for a part that the bridge could not lower. A guard
 * adds no key.
 * @param {any} term
 * @returns {import("./methods.js").Reach}
 */
function reachOf50(term) {
  const known = reaches50.get(term);
  if (known) return known;
  /** @type {Set<string>} */
  const keys = new Set();
  let all = false;
  const pending = [term];
  while (pending.length && !all) {
    const node = pending.pop();
    if (!node || typeof node !== "object" || "emptySet" in node) continue;
    if (typeof node.tag === "string") {
      if (node.tag.startsWith(REFUSE_PREFIX)) {
        const reach = refuseReach(node.tag);
        if (reach === null || reach.all) all = true;
        else for (const key of reach.keys) keys.add(key);
        continue;
      }
      const key = writtenKeyOf(node.tag);
      if (key !== null) keys.add(key);
      continue;
    }
    if ("if" in node) pending.push(node.then);
    else if (Array.isArray(node.union)) for (const part of node.union) pending.push(part);
    else if (Array.isArray(node.difference)) for (const part of node.difference) pending.push(part);
    else if (Array.isArray(node.intersection)) {
      const literal = node.intersection.find((/** @type {any} */ part) => typeof part?.tag === "string" && !part.tag.startsWith(REFUSE_PREFIX));
      for (const part of literal ? [literal] : node.intersection) pending.push(part);
    } else if (node.method === NATIVE_KEYS) {
      const mode = node.args[0].string;
      if (mode === "splat" || mode === "dropif" || mode === "require" || mode === "truth") pending.push(node.receiver, node.args[1]);
      else if (mode !== "take") pending.push(node.receiver);
      for (const arg of node.args.slice(mode === "dropif" ? 2 : mode === "splat" ? 2 : 1)) if (typeof arg.string === "string") keys.add(arg.string);
    } else all = true;
  }
  const found = { all, keys: all ? new Set() : keys };
  reaches50.set(term, found);
  return found;
}

/**
 * The tags with each keyed fact of a failure narrowed by keys that a later
 * part settles. A fact whose reach becomes empty goes away. A fact with no
 * reach stays.
 * @param {TagSet} tags
 * @param {Set<string>} settled
 * @returns {TagSet}
 */
function reducedRefusals(tags, settled) {
  if (!settled.size) return tags;
  const kept = [];
  for (const tag of tags) {
    const reach = tag.startsWith(REFUSE_PREFIX) ? refuseReach(tag) : null;
    if (reach === null) {
      kept.push(tag);
      continue;
    }
    const next = reach.all ? { all: true, keys: new Set([...reach.keys, ...settled]) } : { all: false, keys: new Set([...reach.keys].filter(key => !settled.has(key))) };
    if (!next.all && !next.keys.size) continue;
    kept.push(keyedRefuseFact(textOfHex(tag.slice(REFUSE_PREFIX.length).split(":")[0]), next));
  }
  return tagSet(kept);
}

/**
 * The keyed facts of failures in tags, narrowed to some keys.
 * @param {TagSet} tags
 * @param {Set<string>} keys
 * @returns {string[]}
 */
function restrictedRefusals(tags, keys) {
  const kept = [];
  for (const tag of tags) {
    const reach = tag.startsWith(REFUSE_PREFIX) ? refuseReach(tag) : null;
    if (reach === null) continue;
    const next = new Set([...keys].filter(key => reach.keys.has(key) !== reach.all));
    if (next.size) kept.push(keyedRefuseFact(textOfHex(tag.slice(REFUSE_PREFIX.length).split(":")[0]), { all: false, keys: next }));
  }
  return kept;
}

/** @param {TagSet} tags @returns {string[]} */
function refusalsIn(tags) {
  return [...tags].filter(tag => tag.startsWith(REFUSE_PREFIX));
}

/**
 * The keys that the tags of a part write, which settle them for the
 * earlier parts.
 * @param {TagSet} tags
 * @returns {Set<string>}
 */
function settledBy(tags) {
  const keys = new Set();
  for (const tag of tags) {
    if (tag.startsWith(REFUSE_PREFIX)) continue;
    const key = writtenKeyOf(tag);
    if (key !== null) keys.add(key);
  }
  return keys;
}

/**
 * The sets of the parts of a format 50 term from `from` on. A part that
 * fails gives the fact of its failure for its reach.
 * @param {ParseContext} context
 * @param {Argument[]} items
 * @param {number} from
 * @param {TagSet[]} sets
 * @param {Scope} scope
 * @param {(sets: TagSet[]) => TermValue} finish
 * @returns {TermValue | Halt}
 */
function bagParts50(context, items, from, sets, scope, finish) {
  for (let index = from; index < items.length; index++) {
    const item = items[index];
    const value = faultStep(() => evaluateBag50(context, item, scope), error => ({ set: tagSet([keyedRefuse(context, error, reachOf50(item))]) }));
    if (value === HALT) {
      return pause((/** @type {TermValue} */ found) => {
        sets.push(asSet(found));
        return bagParts50(context, items, index + 1, sets, scope, finish);
      });
    }
    sets.push(asSet(/** @type {TermValue} */ (value)));
  }
  return finish(sets);
}

/**
 * A union of the parts of a bag, each later part settling its keys for the
 * earlier ones.
 * @param {TagSet[]} sets
 * @returns {TermValue}
 */
function keyedUnion(sets) {
  const result = new TagUnion();
  const settled = new Set();
  for (let index = sets.length - 1; index >= 0; index--) {
    result.add(reducedRefusals(sets[index], settled));
    for (const key of settledBy(sets[index])) settled.add(key);
  }
  return { set: result.result() };
}

/**
 * A deletion or a difference: the removed keys are settled for the earlier
 * parts, and a removal that failed stands for its keys.
 * @param {TagSet[]} sets
 * @returns {TermValue}
 */
function keyedDifference([left, right]) {
  const removed = tagSet([...right].filter(tag => !tag.startsWith(REFUSE_PREFIX)));
  return { set: tagSet([...tagDifference(reducedRefusals(left, settledBy(removed)), removed), ...refusalsIn(right)]) };
}

/**
 * An intersection: the facts of failures stay for the keys that the other
 * operands can hold.
 * @param {TagSet[]} sets
 * @returns {TermValue}
 */
function keyedIntersection(sets) {
  const plain = sets.map(set => tagSet([...set].filter(tag => !tag.startsWith(REFUSE_PREFIX))));
  const kept = [...plain.slice(1).reduce((acc, item) => tagIntersection(acc, item), plain[0])];
  sets.forEach((set, index) => {
    const others = new Set(plain.filter((_, other) => other !== index).flatMap(other => [...settledBy(other)]));
    for (const fact of restrictedRefusals(set, others)) kept.push(fact);
  });
  return { set: tagSet(kept) };
}

/**
 * A splat of hidden groups: the keys of the source settle their groups for
 * the earlier parts.
 * @param {TagSet[]} sets
 * @returns {TermValue}
 */
function keyedSplat([prior, source]) {
  const keys = new Set([...source].map(hiddenKeyOf).filter(key => key !== null));
  return splatKeys([reducedRefusals(prior, /** @type {Set<string>} */ (keys)), source]);
}

/**
 * The tags of a prior set without the group of each key of a source, then
 * the tags of the source: a splat of format 50 on hidden tags.
 * @param {TagSet[]} sets
 * @returns {TermValue}
 */
function splatKeys([prior, source]) {
  const keys = new Set([...source].map(hiddenKeyOf).filter(key => key !== null));
  return { set: tagSet([...[...prior].filter(tag => !keys.has(/** @type {string} */ (hiddenKeyOf(tag)))), ...source]) };
}

/**
 * @param {TagSet[]} sets
 * @returns {TermValue}
 */
function intersectionOf([first, ...rest]) {
  return { set: rest.reduce((acc, item) => tagIntersection(acc, item), first) };
}

/**
 * @param {TagSet[]} sets
 * @returns {TermValue}
 */
function differenceOf([left, right]) {
  return { set: tagDifference(left, right) };
}

/**
 * The parts of a string split by a delimiter term (engine §10).
 * @param {ParseContext} context
 * @param {string} string
 * @param {Argument} term the delimiter
 * @param {Scope} scope
 * @param {any} split the split, whose written site a format 50 bridge keeps
 * @returns {TermValue | Halt}
 */
function splitBy(context, string, term, scope, split) {
  const value = evaluate(context, term, scope);
  if (value === HALT) return pause((/** @type {TermValue} */ found) => splitOf(string, asString(found), split));
  return splitOf(string, asString(value), split);
}

/**
 * @param {string} string
 * @param {string} delimiter
 * @param {any} split the split, whose written site a format 50 bridge keeps
 * @returns {TermValue}
 */
function splitOf(string, delimiter, split) {
  if (delimiter === "") {
    // A split of format 50 names its written site (docs/engine.md,
    // "Load and specialization").
    const site = split?.site50;
    if (site?.at) {
      throw new GencmuError("grammar", `${site.document}:${site.at[0]}:${site.at[1]}: split has an empty delimiter`,
        { document: site.document, line: site.at[0], column: site.at[1] });
    }
    throw new GencmuError("grammar", "split has an empty delimiter");
  }
  return { set: splitString(string, delimiter) };
}


/**
 * The classes that a classifier gives a string, or none for an unknown key.
 * @param {ParseContext} context
 * @param {string} name the classifier
 * @param {string} key
 * @returns {TermValue}
 */
function classified(context, name, key) {
  const table = context.lowered.classifiers.get(name);
  return { set: (table && table.get(key)) || tagSet() };
}

/**
 * The rule an argument names.
 * @param {Argument} argument
 * @returns {string}
 */
function ruleName(argument) {
  if ("rule" in argument) return argument.rule;
  throw new GencmuError("grammar", `expected a rule name, found ${JSON.stringify(argument)}`);
}

/**
 * @param {TermValue} value
 * @returns {Set<string>}
 */
export function asSet(value) {
  if ("set" in value) return value.set;
  if ("string" in value) return tagSet([value.string]);
  throw new GencmuError("grammar", "expected a set");
}

/**
 * @param {TermValue} value
 * @returns {string}
 */
function asString(value) {
  if ("string" in value) return value.string;
  throw new GencmuError("grammar", "expected a string");
}

/** @param {any} operation @param {string} message */
function structuralReadError(operation,message) {
  const at = patternLocations.get(operation);
  return new GencmuError("grammar",message,
    {document:patternDocuments.get(operation),...(at && {line:at[0],column:at[1]})});
}

/**
 * @template T,R
 * @param {T|Halt} value @param {(value:T)=>R|Halt} next
 * @returns {R|Halt}
 */
function readThen(value,next) {
  return value === HALT ? pause(next) : next(/** @type {T} */ (value));
}

/** @typedef {{state:number,machine:PatternMachine,present:boolean,identity?:number,span:SpanValue,masks:any[],capture:string}} ReadView */
/**
 * @param {ParseContext} context @param {any} operand @param {Scope} scope
 * @returns {ReadView|TermValue|Halt}
 */
function readOperand(context,operand,scope) {
  if (operand.else !== undefined) {
    return readThen(holds(context,operand.if,scope), selected => readOperand(context,selected ? operand.then : operand.else,scope));
  }
  if (operand.method === NATIVE_VIEW) return readView(context,operand,scope);
  const operation = operandSetOperation(operand);
  if (operation) return readOperandSet(context,operand,operation,scope,0,[]);
  if (typeof operand.capture !== "string") return evaluate(context,operand,scope);
  const captured = scope.capture(operand.capture);
  return {state:captured.structure ?? -1,machine:/** @type {PatternMachine} */ (captured.patterns),
    present:true,identity:captured.treeIdentity,span:captured,masks:[],capture:operand.capture};
}

/**
 * @param {ParseContext} context @param {any} operand
 * @param {"union"|"intersection"|"difference"} operation @param {Scope} scope
 * @param {number} start @param {(ReadView|TermValue)[]} values
 * @returns {TermValue|Halt}
 */
function readOperandSet(context,operand,operation,scope,start,values) {
  const terms = operand[operation];
  for (let index = start; index < terms.length; index++) {
    const value = readOperand(context,terms[index],scope);
    if (value === HALT) return pause((/** @type {ReadView|TermValue} */ value) => {
      values.push(value);
      return readOperandSet(context,operand,operation,scope,index + 1,values);
    });
    values.push(value);
  }
  const masks = [];
  for (const value of values) if ("pattern" in value) masks.push(value.pattern);
  if (masks.length === values.length) return {pattern:{[operation]:masks}};
  if (values.every(value => "set" in value)) return {set:tagSet()};
  const sign = operation === "union" ? "∪" : operation === "intersection" ? "∩" : "∖";
  throw structuralReadError(operand,`${sign} requires compatible operands`);
}

/**
 * @param {ParseContext} context @param {any} operand @param {Scope} scope
 * @returns {ReadView|Halt}
 */
function readView(context,operand,scope) {
  return readThen(readOperand(context,operand.receiver,scope), source =>
    readThen(readOperand(context,operand.args[0],scope), mask => {
      if (!("span" in source) || source.span.splice || !("pattern" in mask)) {
        throw structuralReadError(operand,"node subtraction needs a structural node and a pattern");
      }
      if (!source.present) return source;
      const masks = [...source.masks,mask.pattern];
      if (!source.machine.hasProjection(mask.pattern)) context.structuralReads?.request(masks,null,operand);
      return {...source.machine.projection(source.state,mask.pattern),span:source.span,masks,capture:source.capture};
    }));
}

/**
 * Whether a condition holds (engine §10). HALT where it halts for a
 * nested parse, and each part that has more to do saves a frame that goes
 * on after it (see Pending).
 * @param {ParseContext} context
 * @param {Condition} condition
 * @param {Scope} scope
 * @returns {boolean | Halt}
 */
export function holds(context, condition, scope) {
  if (hooks.work) countWork(hooks.work, "visits");
  // A connective keeps a part that can fail before the constant that
  // decides it (dom.js, canFail50), so a constant can stand inside one.
  if ("constant" in condition) return /** @type {any} */ (condition).constant;
  if ("any" in condition) return anyFrom(context, condition.any, 0, scope);
  if ("all" in condition) return allFrom(context, condition.all, 0, scope);
  // The consequent is evaluated only where the antecedent holds (engine §10).
  if ("if" in condition) {
    const then = /** @type {Condition} */ (condition.then);
    const held = holds(context, condition.if, scope);
    if (held === HALT) return pause((/** @type {boolean} */ value) => !value || holds(context, then, scope));
    return !held || holds(context, then, scope);
  }
  if ("not" in condition) {
    const held = holds(context, condition.not, scope);
    return held === HALT ? pause(negation) : !held;
  }
  // A presence test is decided when the grammar is lowered (engine §3.6).
  if ("captured" in condition) throw new GencmuError("grammar", "a presence test outlived lowering");
  if ("method" in condition) {
    // A closed part of the bridge whose early evaluation failed raises that
    // failure where the condition reaches it.
    if (condition.method === NATIVE_ENDPOINT) {
      const call = /** @type {any} */ (condition);
      const receiver = scope.capture(call.receiver.capture);
      const endpoint = scope.capture(call.args[0].capture);
      if (endpoint.start < receiver.start || endpoint.end > receiver.end || endpoint.space !== receiver.space) {
        throw /** @type {any} */ (context.lowered).failures50.get(call.args[1].string);
      }
      return true;
    }
    if (condition.method === NATIVE_PREFIX) return prefixPredicate50(context,condition,scope);
    if (condition.method === NATIVE_VIEW_PRESENT) return readThen(readOperand(context,condition.receiver,scope),view =>
      "span" in view && view.present);
    if (condition.method === NATIVE_FAILS) {
      throw /** @type {any} */ (context.lowered).failures50?.get(/** @type {any} */ (condition.args[0]).string) ?? new GencmuError("grammar", "a closed part of a condition failed");
    }
    // A read of the value of the roots of a forest needs each root's value
    // to equal the join of its input (docs/engine.md, "Recognition reads
    // of a rule value").
    if (condition.method === NATIVE_VALUE_EQUAL) {
      const read = /** @type {any} */ (condition.args[0]).string;
      const value = evaluate(context, /** @type {any} */ (condition.receiver), scope);
      if (value === HALT) return pause((/** @type {TermValue} */ found) => rootsEqual(context, asSet(found), read));
      return rootsEqual(context, asSet(value), read);
    }
    if (condition.method === "parse" || condition.method === "error-free") {
      let query = /** @type {any} */ (condition), errorFree = false;
      while (query.method === "error-free") { errorFree = true; query = query.receiver; }
      return /** @type {boolean|Halt} */ (readQuery(context,query,scope,errorFree,false));
    }
    if (["tags","classes","split","ngrams","classify"].includes(condition.method)) {
      const value = evaluate(context, /** @type {any} */ (condition), scope);
      return value === HALT ? pause((/** @type {TermValue} */ found) => asSet(found).size > 0) : asSet(value).size > 0;
    }
    return readThen(spanOf(context,condition.receiver,scope,condition),span => {
      if (BOUNDARY_METHODS.has(condition.method)) {
        checkDefaultNeighbor50(context,condition);
        const positioned = positionedBoundary(context,condition,scope,span);
        if (positioned !== undefined) return positioned;
        if (scope.boundaryValue !== undefined) return scope.boundaryValue;
        return /** @type {NonNullable<Scope["boundary"]>} */ (scope.boundary)(condition);
      }
      if (condition.method === "ends-input") {
        const where = observe(context,span,scope,"ends-input");
        return where.end === where.context.inputEnd;
      }
      if (condition.method === "starts-input") {
        const where = observe(context, span, scope, "starts-input");
        return where.start === where.context.inputStart;
      }
      // Every other method is a term, and its type fault is found at load.
      throw new GencmuError("grammar", "a method outlived lowering as a condition");
    });
  }
  if ("nonempty" in condition) {
    const value = evaluate(context, /** @type {any} */ ((/** @type {any} */ (condition)).nonempty), scope);
    return value === HALT ? pause((/** @type {TermValue} */ found) => asSet(found).size > 0) : asSet(value).size > 0;
  }
  const comparison = condition;
  if (comparison.op === "≅" || comparison.op === "≇") {
    const viewComparison = /** @type {any} */ (comparison);
    if (structuralComparisons50.has(comparison) || proofLocalTreeOperand(viewComparison.left) || proofLocalTreeOperand(viewComparison.right)) {
      return readThen(readOperand(context,viewComparison.left,scope), left =>
        readThen(readOperand(context,viewComparison.right,scope), right => {
          const self = structuralComparisons50.get(comparison);
          if (self) throw self;
          if (!("span" in left)) throw structuralReadError(comparison,"node equality cannot compare these operands");
          if ("pattern" in right) {
            if (left.present && !left.machine.hasPattern(right.pattern)) context.structuralReads?.request([],right.pattern,comparison);
            return (left.present && left.machine.matches(left.state,right.pattern)) === (comparison.op === "≅");
          }
          if (!("span" in right)) throw structuralReadError(comparison,"node equality cannot compare these operands");
          for (const view of [left,right]) {
            const kind = view.span.splice ? "splice" : view.span.compound ? "compound" : null;
            if (kind) {
              throw structuralReadError(comparison,`node equality cannot compare the ${kind} binding $${view.capture}`);
            }
          }
          const faults = context.lowered.viewFaults?.get(comparison);
          const fault = faults?.get(left.capture) ?? faults?.get(right.capture);
          if (fault) throw fault;
          if (left.present && right.present && (left.identity === undefined || right.identity === undefined)) {
            throw structuralReadError(comparison,"node equality cannot compare these operands");
          }
          const match = left.present && right.present && left.identity === right.identity;
          return match === (comparison.op === "≅");
        }));
    }
    const captured = scope.capture(/** @type {{capture:string}} */ (comparison.left).capture);
    if ("capture" in comparison.right) {
      const treeScope=/** @type {any} */ (scope);
      const left=treeScope.treeIdentityOf ? treeScope.treeIdentityOf(/** @type {{capture:string}} */ (comparison.left).capture) : captured.treeIdentity;
      const right=treeScope.treeIdentityOf ? treeScope.treeIdentityOf(comparison.right.capture) : scope.capture(comparison.right.capture).treeIdentity;
      return (left === right) === (comparison.op === "≅");
    }
    // A pattern that reads a format 50 constant whose value failed stays a
    // read of the constant, which raises the failure here (grammar.js,
    // resolvePatterns).
    if (!("pattern" in comparison.right)) {
      evaluate(context, /** @type {any} */ (comparison.right), scope);
      throw new GencmuError("grammar", "a tree comparison needs a pattern");
    }
    const pattern = /** @type {{pattern:any}} */ (comparison.right).pattern;
    const match = (/** @type {any} */ tags) => {
      const machine = /** @type {PatternMachine} */ (captured.patterns);
      const state = tags && captured.patternPrefix !== undefined ? machine.node(/** @type {any} */ (captured).patternName,/** @type {any} */ (captured).patternPrefix,null,tags,machine.nodeValues ? nodeValueOf(/** @type {any} */ (scope).context ?? context,tags,captured.start,captured.end) : undefined) : captured.structure;
      return machine.matches(/** @type {number} */ (state),pattern) === (comparison.op === "≅");
    };
    if (/** @type {any} */ (comparison.left).capture === "" && readsNodeTags(pattern)) {
      const tags = /** @type {any} */ (captured).tags;
      return tags === HALT ? pause(match) : match(tags);
    }
    if (context.patterns?.nodeValues && captured.patternPrefix !== undefined) {
      captured.structure=context.patterns.node(captured.patternName ?? null,captured.patternPrefix,null,undefined,patternValue(/** @type {any} */ (scope).context ?? context,captured.start,captured.end));
    }
    return match(null);
  }
  const left = evaluate(context, comparison.left, scope);
  if (left === HALT) return pause((/** @type {TermValue} */ value) => compareWith(context, comparison, value, scope));
  return compareWith(context, comparison, left, scope);
}

/**
 * @param {boolean} held
 * @returns {boolean}
 */
function negation(held) {
  return !held;
}

/**
 * Whether any condition from `from` on holds, in order.
 * @param {ParseContext} context
 * @param {Condition[]} items
 * @param {number} from
 * @param {Scope} scope
 * @returns {boolean | Halt}
 */
function anyFrom(context, items, from, scope) {
  for (let index = from; index < items.length; index++) {
    const held = holds(context, items[index], scope);
    if (held === HALT) return pause((/** @type {boolean} */ value) => value || anyFrom(context, items, index + 1, scope));
    if (held) return true;
  }
  return false;
}

/**
 * Whether every condition from `from` on holds, in order.
 * @param {ParseContext} context
 * @param {Condition[]} items
 * @param {number} from
 * @param {Scope} scope
 * @returns {boolean | Halt}
 */
function allFrom(context, items, from, scope) {
  for (let index = from; index < items.length; index++) {
    const held = holds(context, items[index], scope);
    if (held === HALT) return pause((/** @type {boolean} */ value) => value && allFrom(context, items, index + 1, scope));
    if (!held) return false;
  }
  return true;
}

/**
 * A comparison whose left side is evaluated: its right side, and then the
 * comparison.
 * @param {ParseContext} context
 * @param {Comparison} condition
 * @param {TermValue} left
 * @param {Scope} scope
 * @returns {boolean | Halt}
 */
function compareWith(context, condition, left, scope) {
  // A test of some keys of a capture raises only the failures that reach
  // those keys (evaluateBag50).
  if ((condition.op === "⊆" || condition.op === "⊈") && /** @type {any} */ (context.lowered).failures50 !== undefined &&
    /** @type {any} */ (condition.right).method === "tags" &&
    ("capture" in (/** @type {any} */ (condition.right)).receiver || (/** @type {any} */ (condition.right)).receiver.method === NATIVE_VIEW) && !(/** @type {any} */ (condition.right).args?.length)) {
    KEYED_READS50.add(/** @type {object} */ (condition.right));
  }
  const right = evaluate(context, condition.right, scope);
  if (right === HALT) return pause((/** @type {TermValue} */ value) => compared(condition, left, value, context));
  return compared(condition, left, right, context);
}

/**
 * @typedef {Extract<Condition, {op: unknown}>} Comparison
 */

/**
 * @param {Comparison} condition
 * @param {TermValue} left
 * @param {TermValue} right
 * @param {ParseContext} [context]
 * @returns {boolean}
 */
function compared(condition, left, right, context) {
  const op = condition.op;
  switch (op) {
    case "=":
    case "≠": {
      let equal;
      if ("string" in left && "string" in right) equal = left.string === right.string;
      else equal = sameTags(asSet(left), asSet(right));
      return equal === (op === "=");
    }
    case "∈":
    case "∉":
      return asSet(right).has(asString(left)) === (op === "∈");
    case "⊆":
    case "⊈":
      if (context && KEYED_READS50.has(/** @type {object} */ (condition.right))) {
        checkRefusals(context, asSet(right), new Set([...asSet(left)].map(writtenKeyOf).filter(key => key !== null)));
      }
      const payload = context && deferredPayloadMatches50(context, asSet(left), asSet(right));
      return (payload || isSubset(asSet(left), asSet(right))) === (op === "⊆");
    default:
      throw new GencmuError("grammar", `unknown comparison ${op}`);
  }
}

// The longest span whose answers are remembered by content, so that a word
// repeated at many places is looked up once; a longer span is remembered by
// position, since a key of content costs as much as the span is long, and the
// span of `.onward` or `.following-tokens` runs to the context end (engine §4).
const CONTENT_KEY_LIMIT = 64;

// The key under which a nested parse's answer is remembered: everything the
// nested parse can observe (engine §4).
/**
 * @param {ParseContext} context
 * @param {string} kind
 * @param {string} rule
 * @param {number} start
 * @param {number} end
 * @returns {string}
 */
function nestedKey(context, kind, rule, start, end) {
  if (end - start > CONTENT_KEY_LIMIT) return JSON.stringify(["at", kind, rule, start, end]);
  // The text over the span's source (engine §1), and each token's tags,
  // text, value, and where it begins and ends in that text, which text()
  // of a part of the span reads.
  const [low, high] = start < end ? context.sources.of(start, end) : [0, 0];
  /** @type {(string | number)[]} */
  const key = ["of", kind, rule, context.sourceText.slice(low, high).join("")];
  for (let index = start; index < end; index++) {
    const token = context.tokens[index];
    key.push(tagKey(token.tags), token.text, token.value, token.image, token.source[0] - low, token.source[1] - low);
  }
  return JSON.stringify(key);
}

/** @param {any} chart @param {Item} item @param {any} record @param {any[]} prefixes
 * @param {(root:Item)=>boolean} [acceptRoot] */
function supportsPrefix50(chart, item, record, prefixes, acceptRoot = () => true) {
  const machine = chart.context.boundaries;
  const pending = [{item,record}], seen = new Map();
  while (pending.length) {
    const state = /** @type {typeof pending[number]} */ (pending.pop());
    let records = seen.get(state.item);
    if (!records) seen.set(state.item, records = new Set());
    if (records.has(state.record)) continue;
    records.add(state.record);
    if (state.item.production.erased) continue;
    if (chart.rootRequest(state.item) && acceptRoot(state.item)) {
      if (!machine) return true;
      for (const prefix of prefixes) {
        const joined = machine.advance(prefix,state.record,() => {});
        if (joined && machine.accepts(joined)) return true;
      }
    }
    for (const caller of chart.callers(state.item)) {
      const joined = machine?.advance(caller.boundary,state.record,() => {});
      if (joined || !machine) pending.push({item:caller,record:joined});
    }
  }
  return false;
}

/** @typedef {import("./format50/unit-vocabulary.js").UnitVocabulary} UnitOutput50 */

/** Output facts of a reached route, including the child on an open call.
 * @param {ParseContext} context @param {Item} item @param {UnitOutput50} [child]
 */
function liveUnitOutput50(context,item,child) {
  const {production} = item, base = production.baseProduction ?? production;
  const summary = context.unitOutput50?.get(base);
  const result = keysOf(base.tags,name => {
    const index = production.captureSlot.get(name);
    if (child && index !== undefined && index === production.captureAt[item.dot]) return child;
    for (let part = item.slots; part; part = part.parent) if (part.index === index) {
      const tags = context.interner.get(part.tags);
      const keys = new Set([...tags].filter(key => /^[A-Z]/.test(key)));
      return {keys,required:keys,open:[...tags].some(tag => tag.startsWith(REFUSE_PREFIX))};
    }
    return context.unitCaptured50?.(base,name) ?? {keys:new Set(),open:true};
  });
  if (summary?.value !== undefined) return {...result,value:summary.value};
  return result;
}

/** Restrict a possible face by the filter on this reached use.
 * @param {UnitOutput50} facts @param {import("./format50/unit-selectors.js").UnitSelector} selector
 * @returns {UnitOutput50 | null}
 */
function restrictUnitOutput50(facts,{positive,negative,values}) {
  if (!facts.open && [...positive].some(key => key !== WRITTEN_FACT && !facts.keys.has(key))) return null;
  if ([...negative].some(key => facts.required?.has(key))) return null;
  const equal = [...new Set(values.filter(test => test.equal).map(test => test.text))];
  if (equal.length > 1) return null;
  const value = facts.value ?? equal[0];
  if (value !== undefined && !values.every(test => (value === test.text) === test.equal)) return null;
  const required = new Set([...facts.required ?? [], ...[...positive].filter(key => key !== WRITTEN_FACT)]);
  const keys = new Set([...facts.keys, ...required].filter(key => !negative.has(key)));
  return {keys,required,open:facts.open,value};
}

/** Read each supported path to an open production inside a failed unit.
 * @param {any} use @param {number} cut @param {string|undefined} waiting
 * @param {Map<any,UnitOutput50[]>} memo @returns {UnitOutput50[]}
 */
function pendingUnitOutputs50(use,cut,waiting,memo) {
  const known = memo.get(use);
  if (known) return known;
  /** @type {UnitOutput50[]} */
  const outputs = [];
  memo.set(use,outputs);
  const producer = use.chart, context = producer.context;
  const machine = context.boundaries;
  const before = use.left ? machine?.intern(false,0n,0n,0n,use.left) : machine?.empty;
  const reading = readingOf(context.lowered).last;
  /** @type {{item:Item,record:any,facts:UnitOutput50}[]} */
  const pending = [];
  for (const item of producer.setAt(cut).items) {
    const next = item.production.rhs[item.dot];
    if (!next) continue;
    if (waiting ? next.terminal || next.name !== waiting :
        (reading.get(item.production.baseProduction ?? item.production) ?? -1) < item.dot) continue;
    pending.push({item,record:item.boundary,facts:liveUnitOutput50(context,item)});
  }
  for (const child of producer.unitFailures?.values() ?? []) {
    if (child.finished || child.item.end >= cut) continue;
    const item = child.item;
    for (const facts of pendingUnitOutputs50(child,cut,waiting,memo)) {
      pending.push({item,record:item.boundary,facts:liveUnitOutput50(context,item,facts)});
    }
  }
  const seen = new Map();
  while (pending.length) {
    const {item,record,facts} = /** @type {typeof pending[number]} */ (pending.pop());
    if (item.production.erased || item.production.error) continue;
    let signatures = seen.get(item);
    if (!signatures) seen.set(item,signatures = new Set());
    const signature = JSON.stringify([record?.id,facts.open,[...facts.keys].sort(),[...facts.required ?? []].sort(),facts.value]);
    if (signatures.has(signature)) continue;
    signatures.add(signature);
    if (producer.rootRequest(item)) {
      const entry = machine?.advance(before,record,() => {});
      if (!machine || entry && machine.accepts(entry)) {
        const face = restrictUnitOutput50(facts,use.selector);
        if (face) outputs.push(face);
      }
    }
    for (const caller of producer.callers(item)) {
      const joined = machine?.advance(caller.boundary,record,() => {});
      if (!machine || joined) pending.push({item:caller,record:joined,facts:liveUnitOutput50(context,caller,facts)});
    }
  }
  return outputs;
}

/** @param {any} chart @param {any} use @param {any[]} prefixes @param {string|undefined} waiting */
function pendingUnitAtCut50(chart,use,prefixes,waiting) {
  return supportsPrefix50(chart,use.item,use.item.boundary,prefixes) &&
    pendingUnitOutputs50(use,chart.end,waiting,new Map()).length > 0;
}

/** The physical action is the same across query and ordinary selections.
 * @param {import("./types.js").ReadAction50} action
 */
function readActionKey50({from,to,terminal,unit}) {
  return JSON.stringify(unit
    ? [from,to,unit.family,unit.key,...unit.core.span]
    : [from,to,terminal]);
}

/** @param {any} chart @param {any} probe */
function readAtCut50(chart, probe) {
  const machine = chart.context.boundaries;
  const prefixes = machine ? probe.prefixes ?? [machine.empty] : [];
  const end = chart.end;
  const actions = new Map();
  for (const read of probe.reads) {
    if (probe.head && readActionKey50(read.action) !== probe.head) continue;
    actions.set(read.item,read);
  }
  if (!actions.size) return false;
  const atCut = chart.setAt(end).items;
  const live = readingOf(chart.context.lowered).last;
  const completed = new Set();
  for (const item of atCut) for (const edge of item.edges) {
    if (edge.kind === "scan" && actions.has(edge.previous)) completed.add(edge.previous);
  }
  // A newly ready condition can drop the output of a scan. The side
  // edge still carries that action and its earlier boundary requirements.
  for (const [item,read] of actions) if (!completed.has(item) &&
      supportsPrefix50(chart,item,read.boundary,prefixes)) return true;

  const ranker = new Ranker(chart.context.tokens, [], "none");
  const blocked = new Set(probe.blocked);
  const evidence = Object.create(chart);
  evidence.sets = chart.sets.slice();
  evidence.sets[end - chart.start] = {...chart.setAt(end),items:[...atCut,...blocked]};
  if (chart.context.lowered.ranked?.groups.length) {
    ranker.admission = new RankedAdmission(evidence,chart.context.lowered.ranked);
  }
  ranker.configured = true;
  const roots = [...atCut.filter((/** @type {Item} */ item) =>
    !item.production.erased && (item.complete ? chart.rootRequest(item) :
      (live.get(item.production.baseProduction ?? item.production) ?? -1) >= item.dot)),...blocked];
  const view = roots.map((/** @type {Item} */ item) => ranker.admission?.forest?.plain.get(item) ?? item);
  ranker.groupRules([...view,...ranker.admission?.at.keys() ?? []]);
  const memo = {plain:new Map(),contextual:new Map()};
  for (let index = 0; index < roots.length; index++) {
    const root = roots[index], node = view[index];
    if (!supportsPrefix50(chart,root,root.boundary,prefixes)) continue;
    ranker.countOf(node);
    const found = ranker.traverse(node,memo,(/** @type {Item} */ item, dependency, key) => {
      if (item.production.erased) return false;
      const mask = ranker.admission?.mask(item,key);
      for (const [index, edge] of item.edges.entries()) {
        if (mask && !mask.has(index)) continue;
        if (edge.kind === "scan" && actions.has(edge.previous.slotOriginal ?? edge.previous) && end === item.end) return true;
        if ("previous" in edge && dependency(edge.previous) ||
            edge.kind === "complete" && dependency(edge.child)) return true;
      }
      return false;
    },false);
    if (found) return true;
  }
  return false;
}

/** @param {ParseContext} context @param {Item} item @param {Item | null} child
 * @param {string} name @param {any} bound @param {any} head
 * @param {any} slot @param {(item:Item)=>Item[]} callers @param {(demand: NestedDemand50)=>void} [demandFault] */
function callerTakes50(context,item,child,name,bound,head,slot,callers,demandFault) {
  if (!slot?.entries?.size) return false;
  const capture = item.production.captureSlot.get(name);
  const waiting = [item], seen = new Set(), boundItems = new Set();
  if (child && item.production.captureAt[item.dot] === capture &&
      child.origin === bound.start && child.end === bound.end) boundItems.add(child);
  while (waiting.length) {
    const next = /** @type {Item} */ (waiting.pop());
    if (seen.has(next)) continue;
    seen.add(next);
    for (const edge of next.edges) {
      if (edge.kind === "complete" && next.production.captureAt[next.dot - 1] === capture &&
          edge.child.origin === bound.start && edge.child.end === bound.end) boundItems.add(edge.child);
      if ("previous" in edge) waiting.push(edge.previous);
    }
  }
  return returnTakesHead50(context,boundItems,head,slot,callers,demandFault);
}

/** @type {WeakMap<Item,Item[]>} */
const selectedReturnCallers50 = new WeakMap();

/**
 * Keep each waiting edge of a chosen call separate during replay.
 * A repeated chart waiter can occur at several levels of one reading.
 * @internal @param {number} start @param {Item[][]} levels nearest callers first
 */
export function selectedReturnSlot50(start,levels) {
  /** @type {Item[]} */
  let entries = [];
  for (let i = levels.length - 1; i >= 0; i--) {
    const callers = entries;
    entries = levels[i].map(waiter => {
      const copy = Object.assign(Object.create(Object.getPrototypeOf(waiter)),waiter);
      selectedReturnCallers50.set(copy,callers);
      return copy;
    });
  }
  return {start,entries};
}

/** @internal @param {ParseContext} context @param {Iterable<Item>} boundItems
 * @param {any} head @param {any} slot @param {(item:Item)=>Item[]} [callers] @param {(demand: NestedDemand50)=>void} [demandFault] */
export function returnTakesHead50(context,boundItems,head,slot,callers,demandFault) {
  const parents = [...slot?.entries ?? []];
  if (!parents.length) return false;
  const {from} = head.action50;
  const action = readActionKey50(head.action50);
  for (const bound of boundItems) {
    if (bound.end !== from || !bound.complete) continue;
    const compatible = parents.filter(waiter => waiter.end === bound.origin);
    if (!compatible.length) continue;
    const active = JSON.stringify(["return",bound.production.lhs,bound.origin,bound.end,action]);
    if (context.inProgress.has(active)) throw new GencmuError("grammar","recursive prefix inquiry");
    const key = JSON.stringify([active,context.inputStart,context.inputEnd,slotIdentity(slot),slotIdentity(bound),
      compatible.map(waiter => slotIdentity(waiter))]);
    const known = context.prefixAnswers50.get(key);
    if (known) {
      for (const demand of known.demands) receivePredicateFault(demandFault,demand);
      if (known.held) return true;
      continue;
    }
    context.inProgress.add(active);
    try {
      const probe = {returning:true,bound,parents:compatible,outerCallers:slot.outerCallers ?? callers,
        reads:[],blocked:[],head:action};
      const chart = drive(startRun(context,"",slot.start,head.end,null,null,null,false,probe));
      const answer = readAtCut50(chart,probe);
      const source = readerFaults50(chart);
      /** @type {NestedDemand50[]} */
      const demands = source ? [{source, kind:"predicate"}] : [];
      context.prefixAnswers50.set(key,{held:answer,demands});
      for (const demand of demands) receivePredicateFault(demandFault,demand);
      if (answer) return true;
    } finally {
      context.inProgress.delete(active);
    }
  }
  return false;
}

/** @param {ParseContext} context @param {any} condition @param {any} scope */
function prefixPredicate50(context,condition,scope) {
  const [type,target,endpoint,waiting,place] = condition.args;
  const [document,dot,arg] = JSON.parse(place.string);
  /** @param {string} message @param {number[]} at */
  const fault = (message,at) => new GencmuError("grammar",message,{document,line:at?.[0],column:at?.[1]});
  const bound = scope.capture(condition.receiver.capture);
  const edge = endpoint.capture === undefined ? bound : scope.capture(endpoint.capture);
  if (!bound || !edge) return false;
  if (type.string === "caller-takes") {
    if (!edge.action50 || edge.start >= edge.end || bound.end !== edge.action50.from || edge.space !== bound.space) {
      throw fault("invalid caller-takes head",arg);
    }
    try {
      const where = {document,line:dot?.[0],column:dot?.[1]};
      return scope.returnHead?.(condition.receiver.capture,bound,edge,
        (/** @type {NestedDemand50} */ demand) => receivePredicateFault(scope.nestedFault50,{...demand,where})) ?? false;
    } catch (error) {
      if (!(error instanceof GencmuError) || error.where.document || error.description !== "recursive prefix inquiry") throw error;
      throw fault(error.description,dot);
    }
  }
  if (edge.start < bound.start || edge.end > bound.end) throw fault("invalid live-prefix endpoint",arg);
  const rule = target.rule;
  const start = bound.start, end = edge.end;
  if (start < context.inputStart || end > context.inputEnd) return false;
  const key = "prefix\u0001" + rule + "\u0001" + start + "\u0001" + end;
  if (context.inProgress.has(key)) throw fault("recursive prefix inquiry",dot);
  const machine = context.boundaries;
  const entries = scope.slotRequest?.prefixEntries(machine,start) ?? [{record:machine?.empty,left:0n}];
  const memoKey = JSON.stringify([key,context.inputStart,context.inputEnd,bound.end,waiting.rule,
    scope.slotRequest ? slotIdentity(scope.slotRequest) : null,
    entries.map((/** @type {any} */ entry) => [entry.record?.id,String(entry.left)])]);
  const answer = context.prefixAnswers50.get(memoKey);
  if (answer !== undefined) {
    for (const demand of answer.demands) receivePredicateFault(scope.nestedFault50, demand);
    return answer.held;
  }
  context.inProgress.add(key);
  try {
    /** @type {NestedDemand50[]} */
    const demands = [];
    const positive = () => (context.prefixAnswers50.set(memoKey,{held:true,demands}), true);
    for (const {record,left} of entries) {
      const prefixes = machine ? [record] : [];
      /** @type {any} */
      const probe = {reads:[],blocked:[],waits:[],units:[],waiting:waiting.rule,prefixes,left};
      const chart = /** @type {any} */ (drive(startRun(context,rule,start,end,null,null,null,false,probe)));
      const source = readerFaults50(chart);
      if (source) {
        const where = {document,line:dot?.[0],column:dot?.[1]};
        /** @type {NestedDemand50} */
        const demand = {source, kind:"predicate", where,
          inherited: inheritedFaultRelay50(scope.slotRequest, start)};
        demands.push(demand);
        receivePredicateFault(scope.nestedFault50, demand);
      }
      if (waiting.rule && start < end) {
        for (const item of probe.waits) if (supportsPrefix50(chart,item,item.boundary,prefixes)) return positive();
      } else if (!waiting.rule && start === end) {
        if (chart.setAt(end).items.some((/** @type {Item} */ item) =>
          item.complete && chart.rootRequest(item) && supportsPrefix50(chart,item,item.boundary,prefixes))) return positive();
      } else if (!waiting.rule && readAtCut50(chart,probe)) return positive();
      if (start < end && probe.units.some((/** @type {any} */ use) => pendingUnitAtCut50(chart,use,prefixes,waiting.rule))) return positive();
    }
    context.prefixAnswers50.set(memoKey,{held:false,demands});
    return false;
  } finally {
    context.inProgress.delete(key);
  }
}

/** @param {any} slot @param {number} start @returns {NestedDemand50["inherited"]} */
function inheritedFaultRelay50(slot, start) {
  if (!slot?.entries?.size || !slot.faultRun) return undefined;
  return accept => (record, position, complete, incoming) => {
    let open = "";
    for (const caller of slot.entries) {
      if (caller.end !== start) continue;
      if (incoming?.pairs?.has(slot.entries) && incoming.pairs.get(slot.entries) !== caller) continue;
      /** @type {EntryProof50 | undefined} */
      const proof = accept ? {...incoming,accept: choices => accept(caller,slot.entries,choices,incoming)} : incoming;
      const result = slot.faultRun().returnFault(caller,record,position,complete,true,undefined,proof);
      if (result === true) return true;
      if (typeof result === "string") open ||= result;
    }
    return open || false;
  };
}

/** @param {((demand: NestedDemand50) => void) | undefined} receive @param {NestedDemand50} demand */
function receivePredicateFault(receive, demand) {
  if (receive) receive(demand);
  else {
    const fault = demand.source.firstFault(true, demand.inherited?.());
    if (fault) throw fault.reason ? entryRefusal50(fault.error, fault.reason) : fault.error;
  }
}

/** @type {WeakMap<object,number>} */
const slotIds50 = new WeakMap();
let nextSlotId50 = 0;
/** @param {object} slot */
function slotIdentity(slot) {
  let id = slotIds50.get(slot);
  if (id === undefined) slotIds50.set(slot,id = nextSlotId50++);
  return id;
}

// How deep the queries that fault F25 lets through nest before they end.
const UNSEEN_DEPTH = 64;
let unseenDepth = 0;

/**
 * The remembered answer of a nested parse of [start, end) as `rule`. Where
 * none is remembered yet, the evaluation halts: this returns HALT, with the
 * Pending in `halting`, and the recognizer runs the nested parse on its own
 * stack.
 * @param {ParseContext} context
 * @param {string} kind
 * @param {string} rule
 * @param {number} start
 * @param {number} end
 * @param {{key: [number, number] | null, aligned?: import("./types.js").AlignedSpan, ambient?: [number,number], errorFree?: boolean, slot?:any, proofs?: (items:Item[])=>void, observeProofs?:boolean} | null} target
 *   where a query of the check came from
 * @returns {boolean | TagSet | Halt}
 */
function nested(context, kind, rule, start, end, target) {
  const at = target === null ? null : target.key;
  const aligned = target?.aligned;
  const sharing = sharingOf(context);
  if (aligned) sharing.asked++;
  // One recognition answers matches and tags, so both memos share a kind (§4.3).
  const errorFree = !!target?.errorFree;
  const memoKind = (kind === "tags" ? "whole" : kind.endsWith("-tags") ? kind.slice(0, -5) : kind) + (errorFree ? ":error-free" : "") + (target?.proofs ? target.observeProofs ? ":close-proofs" : ":proofs" : "");
  const ambient = target?.ambient ?? context.ambient;
  const receiverEnd = ambient && aligned ? aligned.matchEnd : end;
  requireInactive(context,rule,start,receiverEnd);
  const ancestry = aligned || ambient ? [...context.inProgress].sort(compareCodePoints) : null;
  let key;
  if (ambient) key = JSON.stringify(["format50",memoKind,rule,start,end,ambient,ancestry,
    aligned?.candidateEnd,aligned?.matchEnd,aligned?.family,aligned && context.closes?.identity(aligned.observation)]);
  else if (target?.proofs) key = JSON.stringify(["proofs",memoKind,rule,start,end,ancestry,
    aligned?.candidateEnd,aligned?.matchEnd,aligned?.family,aligned && context.closes?.identity(aligned.observation)]);
  else if (isEnds(kind)) key = JSON.stringify(["suffix",rule,start,end,errorFree]);
  else if (aligned) key = JSON.stringify(["aligned",memoKind,rule,start,end,aligned.candidateEnd,aligned.matchEnd,
    aligned.family,context.closes?.identity(aligned.observation),ancestry]);
  else if (at !== null && end - start > CONTENT_KEY_LIMIT) key = JSON.stringify(["at",memoKind,rule,at[0],at[1]]);
  else key = nestedKey(context,memoKind,rule,start,end);
  if (errorFree || queryDependencies(context.lowered).carried.has(rule)) {
    const parts = JSON.parse(key);
    if (key.startsWith('["of"')) {
      parts.push("carried-errors");
      for(let index=start;index<end;index++)parts.push(context.tokens[index].errors.length!==0);
    }
    key = JSON.stringify(parts);
  }
  const dependencies = target?.slot ? queryDependencies(context.lowered) : null;
  const slot = dependencies?.hasPrefixReads && dependencies.request.has(rule) ? target?.slot : undefined;
  if (slot) key = JSON.stringify(["slot",slotIdentity(slot),key]);
  requireInactive(context,rule,start,receiverEnd);
  let suffix = null;
  if (isEnds(kind) && !target?.proofs) {
    suffix = slot || ambient || sharing.suffixActive > 0 ? freshSuffix() : suffixState(context, rule, start, end, errorFree);
    if (suffix.answers.has(end)) {
      if (suffix.dependent) sharing.asked++;
      return queryAnswer(kind, {accepted:!!suffix.answers.get(end),tags:suffixTags(suffix).get(end) ?? tagSet()});
    }
  }
  const known = sharing.suffixActive > 0 ? undefined : context.nested.get(key);
  if (known !== undefined) {
    if (target?.proofs && typeof known === "object") target.proofs(known.proofs ?? []);
    if (sharing.tainted.has(key)) sharing.asked++;
    return queryAnswer(kind, known);
  }
  const limit = memoLimit();
  // Shared answers cannot hide recursive aligned or suffix requests (§4.3).
  if (!target?.proofs && !aligned && limit > 0 && sharing.alignedActive === 0 && sharing.suffixActive === 0 && key.startsWith('["of"')) {
    const found = sharedMemoOf(context.lowered).get(key, limit);
    if (found !== undefined) {
      if (hooks.memoHit) hooks.memoHit(key, sharing.alignedActive);
      // The answer enters the memo of the parse, as the answer of its
      // nested parse does.
      const entry = typeof found === "boolean" ? found : {accepted:found.accepted,tags:tagSet(found.tags)};
      context.nested.set(key, entry);
      return queryAnswer(kind, entry);
    }
  }
  // The format 50 answer key already retains the entire qualification demand.
  // A witness from a different coverage mode cannot settle this request's faults.
  const qualificationKey = aligned && !ambient && !slot && !target?.proofs ? JSON.stringify([rule,start,end,ancestry,errorFree,
    ...(aligned.family ? [aligned.family,aligned.candidateEnd,context.closes?.identity(aligned.observation)] : [])]) : null;
  const qualified = qualificationKey !== null && sharing.suffixActive === 0 ? context.qualified.get(qualificationKey) : undefined;
  if (qualified && aligned) {
    const entry = alignedAnswer(context,kind,aligned,qualified);
    context.nested.set(key, entry);
    return queryAnswer(kind, entry);
  }
  // A fault finds no query cycle while the check runs (F25).
  halting = new Pending(context, /** @type {"whole" | "prefix" | "suffix" | "tags"} */ (/** @type {unknown} */ (kind)), rule, start, end, at, key, context.checking && fault("F25"));
  halting.slot = slot;
  halting.errorFree = errorFree;
  halting.proofs = target?.proofs;
  halting.observeProofs = !!target?.observeProofs;
  halting.aligned = aligned ?? null;
  halting.ambient = ambient;
  halting.receiverEnd = receiverEnd;
  halting.qualificationKey = qualificationKey;
  halting.asked = sharing.asked;
  if (suffix) {
    suffixRequests.set(halting, /** @type {SuffixState} */ (suffix));
  }
  return HALT;
}

/**
 * @typedef {object} SuffixState
 * @property {Map<number,boolean>} answers
 * @property {Run|null} run
 * @property {boolean} dependent
 * @property {((end:number) => void)|null} extend
 */
/** @returns {SuffixState} */
function freshSuffix() {
  return {answers:new Map(),run:null,dependent:false,extend:null};
}
/** @type {WeakMap<SuffixState,Map<number,TagSet>>} */
const suffixTagMaps = new WeakMap();
/** @param {SuffixState} state @returns {Map<number,TagSet>} */
function suffixTags(state) {
  let tags = suffixTagMaps.get(state);
  if (!tags) suffixTagMaps.set(state,tags=new Map());
  return tags;
}
/** @type {WeakMap<ParseContext,Map<string,SuffixState>>} */
const suffixStates = new WeakMap();
/** @type {Item[]} */
const NO_SUFFIX_SCANS = [];
/** @type {WeakMap<Pending,SuffixState>} */
const suffixRequests = new WeakMap();

/** @param {Pending} query */
function discardSuffixRun(query) {
  const suffix = suffixRequests.get(query);
  if (!suffix) return;
  suffix.run = null;
  suffix.extend = null;
  suffix.answers.clear();
  suffixTags(suffix).clear();
}
/** @type {WeakMap<LoweredGrammar,Map<string,boolean>>} */
const suffixDependencies = new WeakMap();

/**
 * End observations flow through body references. Ordinary nested targets
 * have their own windows. Restored queries retain an outer dependency.
 * @param {LoweredGrammar} lowered
 * @param {string} rule
 * @returns {boolean}
 */
function suffixReadsEnd(lowered, rule) {
  let memo = suffixDependencies.get(lowered);
  if (!memo) suffixDependencies.set(lowered, memo = new Map());
  const known = memo.get(rule);
  if (known !== undefined) return known;
  const pending = [{rule, nested:false}], seen = new Set();
  while (pending.length) {
    const here = /** @type {{rule:string,nested:boolean}} */ (pending.pop());
    const key = JSON.stringify([here.rule,here.nested]);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const production of lowered.byLhs.get(here.rule) ?? []) {
      for (const symbol of production.rhs) if (!symbol.terminal) pending.push({rule:symbol.name,nested:here.nested});
      /** @type {unknown[]} */
      const clauses = productionClauses(production);
      const visited = new Set();
      while (clauses.length) {
        const node = /** @type {any} */ (clauses.pop());
        if (!node || typeof node !== "object" || visited.has(node)) continue;
        visited.add(node);
        if (!here.nested && ["onward","following-tokens","ends-input","followed-by"].includes(node.method)) {
          memo.set(rule,true); return true;
        }
        if (node.method === "parse" && node.args.length) {
          let receiver = node.receiver;
          while (receiver.method === "onward") receiver = receiver.receiver;
          if (["without-elision","without-elision-except"].includes(receiver.method)) {
            memo.set(rule,true); return true;
          }
          for (const arg of node.args) if (arg.rule || arg.body) pending.push({rule:arg.rule ?? bodyTarget(lowered,arg.body),nested:true});
        }
        for (const child of clauseChildren(node)) clauses.push(child);
      }
    }
  }
  memo.set(rule,false); return false;
}

/** @param {ParseContext} context @param {string} rule @param {number} start @param {number} end @param {boolean} errorFree @returns {SuffixState} */
function suffixState(context, rule, start, end, errorFree) {
  let states = suffixStates.get(context);
  if (!states) suffixStates.set(context,states=new Map());
  const key = JSON.stringify(suffixReadsEnd(context.lowered,rule) ? [rule,start,end,errorFree] : [rule,start,errorFree]);
  let state = states.get(key);
  if (!state) states.set(key,state=freshSuffix());
  return state;
}

/**
 * The shared memo of a lowered grammar (engine §4.3): the answers of
 * ordinary nested queries with a key of content, kept across parses, in
 * two generations. A key of content names tags and rules, so it holds no
 * number of one parse. An answer is a boolean for begins, and for matches
 * and tags whether the span is accepted and the names of its tags.
 */
class SharedMemo {
  constructor() {
    /** @type {Map<string, boolean | {accepted: boolean, tags: string[]}>} */
    this.newer = new Map();
    /** @type {Map<string, boolean | {accepted: boolean, tags: string[]}>} */
    this.older = new Map();
  }
  /** @param {number} limit */
  room(limit) {
    if (this.newer.size >= limit) {
      this.older = this.newer;
      this.newer = new Map();
    }
  }
  /**
   * The answer of a key, if the memo holds it. An answer found in the older
   * generation moves to the newer one.
   * @param {string} key
   * @param {number} limit
   * @returns {boolean | {accepted: boolean, tags: string[]} | undefined}
   */
  get(key, limit) {
    const found = this.newer.get(key);
    if (found !== undefined) return found;
    const old = this.older.get(key);
    if (old === undefined) return undefined;
    this.older.delete(key);
    this.room(limit);
    this.newer.set(key, old);
    return old;
  }
  /**
   * @param {string} key
   * @param {boolean | {accepted: boolean, tags: string[]}} answer
   * @param {number} limit
   */
  set(key, answer, limit) {
    if (this.newer.has(key)) return;
    this.room(limit);
    this.newer.set(key, answer);
  }
}

/** @type {WeakMap<object, SharedMemo>} */
const sharedMemos = new WeakMap();

/**
 * @param {object} lowered
 * @returns {SharedMemo}
 */
function sharedMemoOf(lowered) {
  let memo = sharedMemos.get(lowered);
  if (!memo) sharedMemos.set(lowered, memo = new SharedMemo());
  return memo;
}

/**
 * The bound of the shared memos. A fault of the library's own tests
 * changes answers, so a parse with a fault neither reads nor keeps shared
 * answers. Nor does a parse whose work a test counts, so that answers of
 * an earlier parse never shorten the count.
 * @returns {number}
 */
function memoLimit() {
  if (faults.size !== 0 || hooks.work) return 0;
  return hooks.memoLimit ?? DEFAULT_MEMO_LIMIT;
}

/** The default bound on the entries of one generation of a shared memo. */
const DEFAULT_MEMO_LIMIT = 1 << 13;

/**
 * For each context, how many aligned queries it asked, and the keys of the
 * answers that depend on one. Such an answer stays out of the shared memo,
 * and so does every answer that reads it (engine §4.3). Also how many
 * aligned queries are active now.
 * @type {WeakMap<ParseContext, {asked: number, tainted: Set<string>, alignedActive: number, suffixActive: number}>}
 */
const sharings = new WeakMap();

/**
 * @param {ParseContext} context
 * @returns {{asked: number, tainted: Set<string>, alignedActive: number, suffixActive: number}}
 */
function sharingOf(context) {
  let sharing = sharings.get(context);
  if (!sharing) sharings.set(context, sharing = { asked: 0, tainted: new Set(), alignedActive: 0, suffixActive: 0 });
  return sharing;
}

/**
 * Keeps the answer of a nested parse that has finished in the shared memo,
 * unless it depends on an aligned query.
 * @param {Pending} query
 * @param {boolean | {accepted: boolean, tags: string[]}} answer
 */
function rememberShared(query, answer) {
  const { context, key } = query;
  const sharing = sharingOf(context);
  if (sharing.asked !== query.asked) {
    sharing.tainted.add(key);
    return;
  }
  const limit = memoLimit();
  if (query.aligned || sharing.suffixActive > 0 || limit === 0 || !key.startsWith('["of"')) return;
  if (hooks.memoInsert) hooks.memoInsert(key);
  sharedMemoOf(context.lowered).set(key, answer, limit);
}

/**
 * @param {ParseContext} context
 * @param {any} forest
 * @param {Scope} scope
 * @returns {TermValue | Halt}
 */
function forestTags(context, forest, scope) {
  let query = forest, errorFree = false;
  while (query.method === "error-free") { errorFree = true; query = query.receiver; }
  const tags = readQuery(context,query,scope,errorFree,true);
  // A condition reads the keys of the roots, which raises the failure of a
  // root whose keys have no form. A tag term copies them.
  /** @param {TagSet} found */
  const read = found => {
    if (!(/** @type {any} */ (scope).termDepth > 0)) checkRefusals(context, found);
    return { set: found };
  };
  return tags === HALT ? pause((/** @type {TagSet} */ found) => read(found)) : read(/** @type {TagSet} */ (tags));
}




// The furthest position the parse reached, and what could have been read
// there, with the rules that could have read it.
/**
 * @param {Chart} chart
 * @returns {{position: number, expected: Expectation[], boundary?:any}}
 */
export function rejectionOf(chart, render = writtenSymbol) {
  const position = chart.furthest;
  const failures = (chart.boundaryFailures ?? []).filter(failure => failure.end >= position);
  const candidates = failures.flatMap(failure => boundarySources(chart.context,failure));
  candidates.sort((a,b) => a.at-b.at || a.order-b.order || a.condition-b.condition);
  /** @type {{position:number,expected:Expectation[],boundary?:any}} */
  const result = {position,expected:expectedAt(chart,position,undefined,render)};
  if (candidates.length) { const {rule,condition,at} = candidates[0]; result.boundary = {rule,condition,at}; }
  return result;
}

/**
 * The terminals the parse could have read at a position, each with the
 * rules whose items could have read it: the items there whose next symbol
 * is a terminal, and the predictions the lookahead did not make items of.
 * @param {Chart} chart
 * @param {number} position
 * @param {Production[]} [skipped]
 * @param {(symbol: any) => string} [render] the written form of a terminal
 * @returns {Expectation[]}
 */
export function expectedAt(chart, position, skipped, render = writtenSymbol) {
  const set = chart.setAt(position);
  /** @type {Map<string, Set<string>>} */
  const expected = new Map();
  /** @type {(terminal: string, rule: string) => void} */
  const note = (terminal, rule) => {
    let rules = expected.get(terminal);
    if (!rules) expected.set(terminal, (rules = new Set()));
    rules.add(rule);
  };
  for (const item of set.items) {
    const next = item.production.rhs[item.dot];
    if (next && next.terminal) note(render(next), item.production.owner);
  }
  // A skipped prediction passed its conditions before it was skipped. Those
  // it checked then use no captures, so they hold again now.
  for (const production of skipped??skippedProductions(chart,position)) note(render(production.rhs[0]), production.owner);
  return [...expected].sort((left, right) => compareCodePoints(left[0], right[0])).map(([terminal, rules]) => ({
    terminal,
    rules: [...rules].sort(compareCodePoints),
  }));
}

/** Lookahead omissions that passed their entry conditions, as virtual entries.
 * @param {Chart} chart @param {number} position
 * @param {{name?:string,accept?:(production:Production)=>boolean,cache?:Map<Production,boolean>,candidates?:Iterable<string|Production>}} [selection]
 * @returns {Production[]} */
export function skippedProductions(chart,position,selection={}) {
  const result=[],context=chart.context,next=position<chart.end?context.tokens[position]:null;
  for(const skipped of selection.candidates??chart.setAt(position).skipped) {
    if(hooks.work)countWork(hooks.work,"walkSteps");
    if(selection.name!==undefined&&(typeof skipped==='string'?skipped:skipped.lhs)!==selection.name)continue;
    const productions=typeof skipped==='string'?context.lowered.byLhs.get(skipped)??[]:[skipped];
    for(const production of productions) {
      if(hooks.work)countWork(hooks.work,"walkSteps");
      if(selection.accept&&!selection.accept(production))continue;
      const cached=selection.cache?.get(production);
      if(cached!==undefined){if(cached)result.push(production);continue;}
      if(hooks.work)countWork(hooks.work,"walkSteps");
      if(!lookaheadSkips(context,production,next,position)){selection.cache?.set(production,false);continue;}
      let failed;
      try {
        failed=settled(()=>failedCondition(context,production,-1,null,position,position,{scope:null,...structuralStep(context,production,0,null,null,position),observation:closeStep(context,production,0,position,null,null,position)?.observation??null}));
      } catch (error) {
        // This diagnostic replays lookahead without its actual callers.
        // The recognition run already settled any supported fault there.
        if (!(error instanceof GencmuError) || !context.boundaries || !/** @type {any} */ (context.lowered).failures50) throw error;
        selection.cache?.set(production, false);
        continue;
      }
      selection.cache?.set(production,!failed);
      if(!failed)result.push(production);
    }
  }
  return result;
}

/** @param {ParseContext} context @param {string} marker @param {number} at */
function atPositionMarker(context,marker,at) {
  const interval = context.ambient ?? [context.inputStart,context.inputEnd];
  return originalPosition(context,at) === interval[marker === "⊢" ? 0 : 1];
}

/** @param {any} context @param {any} atom @param {Scope} scope @param {SpanValue} [span] */
function positionedBoundary(context,atom,scope,span) {
  const marker = atom.method === "followed-by" ? "⊣" : "⊢";
  if (!atom.args.some((/** @type {any} */ arg) => arg.marker === marker)) return undefined;
  const receiver = span ?? spanOf(context,atom.receiver,scope);
  const gap = marker === "⊢" ? receiver.start : receiver.end;
  const source = receiver.space === "R" ? reconstructionOf(scope) ?? context : context;
  if (receiver.ambient ? originalPosition(source,gap) === receiver.ambient[marker === "⊢" ? 0 : 1]
    : atPositionMarker(source,marker,gap)) return true;
  return atom.args.every((/** @type {any} */ arg) => arg.marker) ? false : undefined;
}

/** Evaluate each Boolean assignment in the existing order, across query halts.
 * @param {any} context @param {any} condition @param {any} scope @param {any} atom @param {any} step @param {boolean} wholeBoundary */
function boundaryCondition(context,condition,scope,atom,step,wholeBoundary) {
  if (positionedBoundary(context,atom,scope) !== undefined) {
    return restorationStep(() => holds(context,condition,scope), () => false);
  }
  scope.boundaryValue = true;
  const yes = restorationStep(() => holds(context,condition,scope), () => false);
  const withYes = (/** @type {boolean} */ value) => {
    value = value && !scope.invalidRestoration;
    scope.invalidRestoration = false;
    scope.boundaryValue = false;
    const no = restorationStep(() => holds(context,condition,scope), () => false);
    const finish = (/** @type {boolean} */ other) => {
      delete scope.boundaryValue;
      other = other && !scope.invalidRestoration;
      scope.invalidRestoration = false;
      if (!value && !other) return false;
      if (value !== other) {
        // Enclosing clauses keep ordinary evaluation at nested lexical steps.
        // Only their owning group introduces a whole-rule boundary literal.
        const production = scope.production;
        if (atom.receiver.capture === "" && !wholeBoundary) return true;
        const machine = context.boundaries ?? scope.context.boundaries;
        const source = production.lexicalFrame?.root.logicalSource ?? production.logicalSource;
        (step.obligations ??= []).push({atom,condition,literal:machine.literal(atom,!!value),
          site:scope.context.lowered.boundarySites.get(source?.clauses)?.get(atom)});
      }
      return true;
    };
    return no === HALT ? pause(finish) : finish(no);
  };
  return yes === HALT ? pause(withYes) : withYes(yes);
}
/** @param {any} context @param {any} production @param {number} dot @param {number} origin @param {number} end @param {any} previous @param {any} child @param {any[]} obligations @param {(literal:any,at:number,annotation:import("./boundary-annotations.js").BoundarySource|undefined)=>void} fail @param {boolean} [failedQuery] */
function boundaryStep(context,production,dot,origin,end,previous,child,obligations,fail,failedQuery = false) {
  const machine = context.boundaries;
  if (!machine) return null;
  let record = previous?.boundary ?? machine.empty;
  /** @type {Error|undefined} */
  let fault50;
  /** @param {Error} error */
  const readFault = error => { fault50 ??= error; };
  let annotations = previous?.boundaryAnnotations?.retain(record) ?? new BoundaryAnnotations();
  let ownBack = 0n, ownForward = 0n, before = 0n, after = 0n;
  for (const {atom,literal} of obligations) {
    if (atom.receiver.capture === "") {
      if (literal.direction === "f") ownForward |= literal.bit; else ownBack |= literal.bit;
    } else if (literal.direction === "f") after |= literal.bit; else before |= literal.bit;
  }
  if (previous) {
    record = machine.append(record,before);
    for (const {atom,literal,site} of obligations) if (atom.receiver.capture !== "" && literal.direction === "p") annotations.add("end",literal.bit,site);
    let leaf = child?.boundary ?? machine.leaf(production.rhs[dot-1].name,originalPosition(context,previous.end) === originalPosition(context,end));
    if (!child && previous.neighborOffers50 && !leaf.empty) {
      let mask = 0n;
      for(const name of previous.neighborOffers50) mask |= machine.names.get(name);
      leaf=machine.intern(false,leaf.start,leaf.first|(mask&machine.forward),leaf.end,leaf.last|(mask&machine.backward));
    }
    const sources = child?.boundaryAnnotations ?? new BoundaryAnnotations();
    const advanced = machine.advance(record,leaf,(/** @type {any} */ literal) => fail(literal,previous.end,annotations.meeting(sources,leaf.empty,literal.bit)),readFault);
    if (!advanced) return null;
    annotations = annotations.advance(machine,record,leaf,advanced,sources);
    record = advanced;
    record = machine.append(record,after);
    for (const {atom,literal,site} of obligations) if (atom.receiver.capture !== "" && literal.direction === "f") annotations.add("end",literal.bit,site);
  }
  if (dot === production.rhs.length) {
    const completed = machine.complete(record,production.helper || failedQuery ? null : production.lhs,ownBack,ownForward,(/** @type {any} */ literal) => {
      const edge = literal.direction === "f" ? "start" : "end";
      fail(literal,edge === "start" ? origin : end,annotations[edge].get(literal.bit));
    },readFault);
    if (!completed) return null;
    annotations = annotations.retain(completed);
    record = completed;
    for (const {atom,literal,site} of obligations) if (atom.receiver.capture === "") {
      annotations.add(!record.empty && literal.direction === "p" ? "start" : "end",literal.bit,site);
    }
  }
  return {record,annotations,fault50};
}
/** @param {any} chart @param {any[]} witnesses */
function boundaryWitnesses(chart,witnesses) {
  const machine = chart.context.boundaries;
  return machine ? witnesses.filter(item => machine.accepts(item.boundary)) : witnesses;
}
/** Read the joined annotation, without walking proof edges.
 * @param {any} context @param {any} failure */
function boundarySources(context,failure) {
  return [...failure.annotation?.sites ?? []].map(site => ({...site,at:originalPosition(context,failure.at)}));
}

/**
 * @param {import("./types.js").Condition[]} conditions
 * @param {Token[]} tokens
 * @param {string[]} sourceText
 * @param {import("./unicode.js").UnicodeTable} unicode
 * @returns {boolean}
 */
export function inputConditionsHold(conditions,tokens,sourceText,unicode) {
  const context = new ParseContext(/** @type {any} */ ({productions:[],byLhs:new Map()}),tokens,sourceText,unicode);
  const tags = tagSet(tokens.flatMap(token => [...token.tags]));
  const scope = {capture:() => ({start:0,end:tokens.length,tags})};
  /** @type {(node:any)=>any} */
  const present = (node) => {
    if (!node || typeof node !== "object") return node;
    if (node instanceof Set) return node;
    if (node.captured !== undefined) return {all:[]};
    if (Array.isArray(node)) return node.map(present);
    return Object.fromEntries(Object.entries(node).map(([key,value]) => [key,present(value)]));
  };
  return conditions.every(condition => settled(() => holds(context,present(condition),scope)));
}

/**
 * @internal A value status of format 50 (docs/engine.md, "Recognition reads
 * of a rule value"): the stored value equals the join of the original
 * input values of the window, differs with a stored string, fails with a
 * located error, has no value, or has no form here.
 * @typedef {{kind: "equal"} | {kind: "differs", value: string, supplier: string} | {kind: "fails", error: Error} | {kind: "absent", supplier: string} | {kind: "none", supplier: string}} ValueStatus
 */

/** @param {string} text */
function hexOf(text) {
  return [...new TextEncoder().encode(text)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

/** @param {string} hex */
function textOfHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index++) bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
  return new TextDecoder().decode(bytes);
}

/**
 * The failures that value statuses name, shared by the contexts that share
 * an interner.
 * @param {ParseContext} context
 * @returns {Error[]}
 */
function statusFailures(context) {
  const interner = /** @type {any} */ (context.interner);
  return interner.failures50 ??= [];
}

/**
 * The fact of a value status.
 * @param {ParseContext} context
 * @param {ValueStatus} status
 * @returns {string}
 */
function statusFact(context, status) {
  switch (status.kind) {
    case "equal": return EQUAL_STATUS;
    case "differs": return `${STATUS_FACT}differs:${status.supplier}:${hexOf(status.value)}`;
    case "none": return `${STATUS_FACT}none:${status.supplier}`;
    case "absent": return `${STATUS_FACT}absent:${status.supplier}`;
    default: {
      const failures = statusFailures(context);
      let index = failures.indexOf(status.error);
      if (index < 0) index = failures.push(status.error) - 1;
      return `${STATUS_FACT}fails:${index}`;
    }
  }
}

/**
 * The value status of a tag set, or null where it holds none: the tags of
 * a token, or of a rule whose value no early read reaches. The tags of a
 * node whose tag term failed hold the fact of that failure in place of a
 * status, and the failure is its status (methods.js, refuseFact).
 * @param {ParseContext} context
 * @param {TagSet} tags
 * @returns {ValueStatus | null}
 */
function statusOfTags(context, tags) {
  /** @type {Error | null} */
  let refused = null;
  for (const tag of tags) {
    if (refused === null && tag.startsWith(REFUSE_PREFIX) && reachesKeys50(refuseReach(tag), VALUE_KEYS50)) refused = refusalOf(context, tag);
    if (!isStatusFact(tag)) continue;
    const [kind, first, second] = tag.slice(STATUS_FACT.length).split(":");
    if (kind === "equal") return { kind };
    if (kind === "differs") return { kind, supplier: first, value: textOfHex(second) };
    if (kind === "none" || kind === "absent") return { kind, supplier: first };
    return { kind: "fails", error: statusFailures(context)[Number(first)] };
  }
  return refused === null ? null : { kind: "fails", error: refused };
}

/**
 * The failure that the fact of a node whose keys have no form names.
 * @param {ParseContext} context
 * @param {string} tag
 * @returns {Error}
 */
function refusalOf(context, tag) {
  const name = textOfHex(tag.slice(REFUSE_PREFIX.length).split(":")[0]);
  if (name.startsWith("#")) return statusFailures(context)[Number(name.slice(1))];
  return /** @type {any} */ (context.lowered).failures50?.get(name) ?? new GencmuError("grammar", "the keys of a node have no form in recognition");
}

/**
 * The join of the stored values of the original tokens of a window, which
 * a synthetic token of a reconstruction does not join.
 * @param {ParseContext} context
 * @param {number} start
 * @param {number} end
 */
function originalJoin(context, start, end) {
  const synthetic = context.synthetic;
  let text = "";
  for (let index = start; index < end; index++) if (!synthetic?.[index]) text += storedValue(context, index);
  return text;
}

/**
 * The running statuses of a context, interned: 0 is equal.
 * @param {ParseContext} context
 * @param {ValueStatus} status
 * @returns {number}
 */
function internStatus(context, status) {
  if (status.kind === "equal") return 0;
  const interner = /** @type {any} */ (context.interner);
  const table = interner.statuses50 ??= { list: [/** @type {ValueStatus} */ ({ kind: "equal" })], index: new Map() };
  const key = statusFact(context, status);
  let id = table.index.get(key);
  if (id === undefined) {
    id = table.list.push(status) - 1;
    table.index.set(key, id);
  }
  return id;
}

/**
 * @param {ParseContext} context
 * @param {number} id
 * @returns {ValueStatus}
 */
function runningOf(context, id) {
  return id === 0 ? { kind: "equal" } : /** @type {any} */ (context.interner).statuses50.list[id];
}

/**
 * The stored value of one child of a production that joins the values of
 * its children, as a status over the child's window: a written token gives
 * its input value, a synthetic token or an omitted leaf gives its default
 * over no original input, and a rule gives its own status.
 * @param {ParseContext} context
 * @param {string} supplier the supplier of the join
 * @param {number} from
 * @param {number} to
 * @param {Item | null} child
 * @param {any} [unit] the selected face
 * @returns {ValueStatus}
 */
function childStatus(context, supplier, from, to, child, unit = null) {
  if (unit) {
    const value = unit.token.value;
    return valueIs(context,value,from,to) ? {kind:"equal"} : {kind:"differs",value,supplier};
  }
  if (child === null) {
    if (!context.synthetic?.[from]) return { kind: "equal" };
    const value = storedValue(context, from);
    return value === "" ? { kind: "equal" } : { kind: "differs", value, supplier };
  }
  if (child.restores) {
    const value = storedValue(context, child.origin);
    return value === "" ? { kind: "equal" } : { kind: "differs", value, supplier };
  }
  const status = statusOfTags(context, context.interner.get(child.tagId));
  if (status?.kind === "absent") return { kind: "none", supplier: status.supplier };
  if (status) return status;
  return { kind: "none", supplier };
}

/**
 * The running status after one more child of a production that joins the
 * values of its children (docs/engine.md, "Recognition reads of a rule
 * value"). Where every child so far gives the join of its window, so does
 * the prefix. Otherwise the prefix compares its stored string with the
 * join of its window. The first failure or gap stays.
 * @param {ParseContext} context
 * @param {Item} item
 * @param {number} from
 * @param {number} to
 * @param {Item | null} child
 * @returns {number}
 */
function runningStatus(context, item, from, to, child) {
  const before = runningOf(context, item.status50);
  if (before.kind !== "equal" && before.kind !== "differs") return item.status50;
  const part = childStatus(context, /** @type {any} */ (item.production).valueSupplier50 ?? "", from, to, child, child ? null : item.unitFace);
  return internStatus(context, joinedStatus(context, before, item.origin, from, to, part));
}

/**
 * The status of a join of stored values over [origin, to) from the status
 * of its prefix over [origin, from) and that of its part over [from, to).
 * @param {ParseContext} context
 * @param {ValueStatus} before
 * @param {number} origin
 * @param {number} from
 * @param {number} to
 * @param {ValueStatus} part
 * @returns {ValueStatus}
 */
function joinedStatus(context, before, origin, from, to, part) {
  if (before.kind !== "equal" && before.kind !== "differs") return before;
  if (part.kind !== "equal" && part.kind !== "differs") return part;
  if (before.kind === "equal" && part.kind === "equal") return before;
  const value = (before.kind === "equal" ? originalJoin(context, origin, from) : before.value) +
    (part.kind === "equal" ? originalJoin(context, from, to) : part.value);
  if (value === originalJoin(context, origin, to)) return { kind: "equal" };
  return { kind: "differs", value, supplier: part.kind === "differs" ? part.supplier : /** @type {any} */ (before).supplier };
}

/**
 * @internal The tags of a compound binding of format 50: those of its
 * primary or sole symbol, with the value status of the binding in place of
 * the status of that symbol (docs/engine.md, "Recognition reads of a rule
 * value"). The status of a binding that joins the values of its children
 * folds the statuses that the positions of its operand keep. A binding
 * that no early read reaches has no status, so a read of it refuses.
 * @param {ParseContext} context
 * @param {ParseContext} observing the context that evaluates terms
 * @param {Production} production
 * @param {any} compound
 * @param {Captured} slots
 * @param {any} scope
 * @param {number} start
 * @param {number} end
 * @param {TagSet} tags the tags of its primary or sole symbol
 * @returns {TagSet}
 */
export function compoundTags(context, observing, production, compound, slots, scope, start, end, tags) {
  const supplier = compound.supplier50 ?? "";
  /** @type {ValueStatus} */
  let status = { kind: "none", supplier };
  if (compound.status50) {
    /** @type {ValueStatus} */
    let running = { kind: "equal" };
    for (const name of compound.values ?? []) {
      const part = /** @type {any} */ (capturedPart(/** @type {NonNullable<Captured>} */ (slots), captureIndex(production, name), { searched: 0 }));
      let child = runningOf(context, part.value50 ?? 0);
      if ((child.kind === "differs" || child.kind === "none") && child.supplier === "") child = { ...child, supplier };
      running = joinedStatus(context, running, start, part.action50?.from ?? part.start,part.action50?.to ?? part.end, child);
    }
    const local = Object.create(scope);
    Object.assign(local, { origin: start, end, status50: internStatus(context, running), ownStatus50: null });
    const found = evaluate(observing, compound.status50, local);
    if (found === HALT) status = { kind: "none", supplier };
    else status = statusOfTags(context, asSet(found)) ?? { kind: "none", supplier };
  }
  return tagSet([...[...tags].filter(tag => !isStatusFact(tag)), statusFact(context, status)]);
}

/**
 * The stored value of a node as its status gives it: the join of its
 * window where equal, its stored string where it differs. A token gives its
 * leaf value. Throws the failure, or a refusal where the status has no form.
 * @param {ParseContext} context
 * @param {ValueStatus | null} status
 * @param {number} start
 * @param {number} end
 * @param {string} shown how a refusal names the read
 * @returns {string}
 */
function storedOf(context, status, start, end, shown) {
  if (status === null) {
    let text = "";
    for (let index = start; index < end; index++) text += storedValue(context, index);
    return text;
  }
  if (status.kind === "equal") return originalJoin(context, start, end);
  if (status.kind === "differs") return status.value;
  if (status.kind === "fails") throw status.error;
  throw refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet compute the stored value for ${shown}: ${supplierText(context, /** @type {any} */ (status).supplier)}`));
}

/**
 * The text of a supplier of a value status.
 * @param {ParseContext} context
 * @param {string} supplier
 */
function supplierText(context, supplier) {
  return /** @type {any} */ (context.lowered).suppliers50?.get(supplier) ?? "a supplier of the value";
}

/**
 * The value status that a format 50 production gives itself at its
 * completion (methods.js, NATIVE_VALUE_STATUS).
 * @param {ParseContext} context
 * @param {any} term
 * @param {ChartScope} scope
 * @returns {string}
 */
function valueStatus(context, term, scope) {
  const chart = scope.context;
  const mode = term.args[0].string;
  const supplier = term.args[2].string;
  const window = () => originalJoin(chart, scope.origin, scope.end);
  /** @param {string} value @returns {ValueStatus} */
  const compared = value => value === window() ? { kind: "equal" } : { kind: "differs", value, supplier };
  /** @type {ValueStatus} */
  let status;
  try {
    if (mode === "children") {
      const production = /** @type {any} */ (scope.production);
      // An omitted leaf has its default as its value, over no input.
      status = production && production.elided !== null && production.elided !== undefined && production.rhs.length === 0
        ? compared(production.elidedValue ?? "") : runningOf(chart, scope.status50);
    } else if (mode === "equal") status = { kind: "equal" };
    // A node with no value differs from any join for an early read.
    else if (mode === "absent") status = { kind: "absent", supplier };
    else if (mode === "erased") status = compared("");
    else if (mode === "inherit") {
      const span = scope.capture(term.args[1].capture);
      const tags = /** @type {TagSet} */ (span.tags);
      const child = statusOfTags(chart, tags);
      // A token gives its leaf value. A rule with no status gives no proof.
      if (child === null && !capturesToken(scope, term.args[1].capture)) status = { kind: "none", supplier };
      else if (child?.kind === "fails" || child?.kind === "none") status = child;
      else if (child?.kind === "equal" && span.start === scope.origin && span.end === scope.end) status = { kind: "equal" };
      else status = compared(storedOf(chart, child, span.start, span.end, "a primary"));
    } else if (mode === "failure") {
      const error = /** @type {any} */ (context.lowered).failures50.get(term.args[1].string);
      status = { kind: "fails", error };
    } else if (mode === "string") {
      const value = evaluate(scope.observing, term.args[1], scope);
      if (value === HALT) throw refusal(new GencmuError("grammar", "the format 50 recognizer cannot yet compute a stored value that waits for a nested parse"));
      status = compared(asString(value));
    } else status = { kind: "none", supplier };
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    status = isRefusal(error) ? { kind: "none", supplier } : { kind: "fails", error };
  }
  if (status.kind === "differs" && mode !== "string" && mode !== "erased" && status.supplier === "") status = { ...status, supplier };
  return statusFact(chart, status);
}

/**
 * Whether a capture of the production of a scope binds a token.
 * @param {any} scope a chart scope, or a late scope of the stage
 * @param {string} name
 * @returns {boolean}
 */
function capturesToken(scope, name) {
  const production = scope.production ?? scope.node?.production;
  const capture = production?.captures?.find((/** @type {{name: string}} */ item) => item.name === name);
  return capture !== undefined && production.rhs[capture.index]?.terminal === true;
}

/**
 * An early read or a stored read of the value of a node (methods.js,
 * NATIVE_EARLY_VALUE and NATIVE_STORED_VALUE).
 * @param {ParseContext} context
 * @param {any} term
 * @param {Scope} scope
 * @param {SpanValue} span
 * @param {TagSet} tags
 * @returns {TermValue}
 */
function nodeValue(context, term, scope, span, tags) {
  const chart = /** @type {any} */ (scope).context ?? context;
  const read = /** @type {any} */ (chart.lowered).reads50?.get(term.args[0].string) ?? { shown: "a read of a value" };
  const status = statusOfTags(chart, tags);
  const located = (/** @type {string} */ description) => new GencmuError("grammar", description,
    { ...(read.document ? { document: read.document } : {}), ...(read.at ? { line: read.at[0], column: read.at[1] } : {}) });
  if (term.method === NATIVE_EARLY_VALUE && status !== null) {
    if (status.kind === "differs" || status.kind === "absent") throw located(`${read.shown} has no proof that the value equals the join of its input: ${supplierText(chart, status.supplier)}`);
    if (status.kind === "none") throw refusal(located(`the format 50 recognizer cannot yet compute the stored value for ${read.shown}: ${supplierText(chart, status.supplier)}`));
    if (status.kind === "fails") throw status.error;
    // An equal value is the join of the original tokens, as the input join reads it.
    const where = observe(context, span, scope, "value");
    const synthetic = where.context.synthetic;
    return { string: where.context.tokens.slice(where.start, where.end)
      .filter((/** @type {any} */ token, /** @type {number} */ offset) => !synthetic?.[where.start + offset]).map(token => token.value).join("") };
  }
  if (status === null) {
    // A token gives its leaf value, written or restored. A node of a rule
    // with no value status gives no stored value to recognition.
    const capture = viewSourceCaptures.get(span) ?? term.receiver?.capture;
    if (typeof capture !== "string" || capture === "" || !capturesToken(scope, capture)) {
      throw refusal(located(`the format 50 recognizer cannot yet compute the stored value for ${read.shown}, whose node has no value status`));
    }
    const where = observe(context, span, scope, "value");
    return { string: where.context.tokens.slice(where.start, where.end).map(token => token.value).join("") };
  }
  if (status.kind === "none" || status.kind === "absent") throw refusal(located(`the format 50 recognizer cannot yet compute the stored value for ${read.shown}: ${supplierText(chart, status.supplier)}`));
  return { string: storedOf(chart, status, span.start, span.end, read.shown) };
}

/**
 * Checks the stored value of a rule that a value test of format 50 reads:
 * an unequal value fails at the test, and a value with no form refuses there.
 * @param {ParseContext} context
 * @param {SymbolTest} test
 * @param {Item} child
 */
function valueTestStatus(context, test, child) {
  const status = statusOfTags(context, context.interner.get(child.tagId));
  if (status?.kind === "equal") return;
  const read = /** @type {any} */ (context.lowered).reads50?.get(/** @type {any} */ (test).read50) ?? { shown: "a value test" };
  const located = (/** @type {string} */ description) => new GencmuError("grammar", description,
    { ...(read.document ? { document: read.document } : {}), ...(read.at ? { line: read.at[0], column: read.at[1] } : {}) });
  // A node of a rule with no value status gives no stored value.
  if (status === null) throw refusal(located(`the format 50 recognizer cannot yet compute the stored value for ${read.shown}, whose node has no value status`));
  if (status.kind === "fails") throw status.error;
  if (status.kind === "none") throw refusal(located(`the format 50 recognizer cannot yet compute the stored value for ${read.shown}: ${supplierText(context, status.supplier)}`));
  throw located(`${read.shown} has no proof that the value equals the join of its input: ${supplierText(context, status.supplier)}`);
}

/**
 * Whether the roots of a forest whose value a predicate reads all have
 * values equal to the joins of their input: true, or the diagnostic of the
 * read (methods.js, NATIVE_VALUE_EQUAL).
 * @param {ParseContext} context
 * @param {TagSet} tags the union of the tags of the roots
 * @param {string} name the read
 * @returns {boolean}
 */
function rootsEqual(context, tags, name) {
  for (const tag of tags) {
    if (!isStatusFact(tag) || tag === EQUAL_STATUS) continue;
    const status = /** @type {ValueStatus} */ (statusOfTags(context, tagSet([tag])));
    const read = /** @type {any} */ (context.lowered).reads50?.get(name) ?? { shown: "a read of the value of a root" };
    const located = (/** @type {string} */ description) => new GencmuError("grammar", description,
      { ...(read.document ? { document: read.document } : {}), ...(read.at ? { line: read.at[0], column: read.at[1] } : {}) });
    if (status.kind === "fails") throw status.error;
    if (status.kind === "none") throw refusal(located(`the format 50 recognizer cannot yet compute the stored value for ${read.shown}: ${supplierText(context, status.supplier)}`));
    if (status.kind === "differs" || status.kind === "absent") throw located(`${read.shown} has no proof that the value equals the join of its input: ${supplierText(context, status.supplier)}`);
  }
  return true;
}

/**
 * The value of a rule node for the value tests of patterns: the join of its
 * input where its stored value equals it, and otherwise an unread value,
 * whose test fails where a reader reads it (patterns.js, UnreadValue).
 * @param {ParseContext} context
 * @param {TagSet | undefined} tags
 * @param {number} start
 * @param {number} end
 * @returns {string | UnreadValue}
 */
function nodeValueOf(context, tags, start, end) {
  const status = tags ? statusOfTags(context, tags) : null;
  if (status === null || status.kind === "equal") return patternValue(context, start, end);
  return new UnreadValue(test => {
    if (status.kind === "fails") return status.error;
    const name = test.expr?.name ?? test.expr?.expr?.name ?? "a rule";
    const at = test.at ?? patternLocations.get(test);
    const location = { document: patternDocuments.get(test), ...(at ? { line: at[0], column: at[1] } : {}) };
    const shown = `the value test of the pattern atom ${name}`;
    if (status.kind === "none") return refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet compute the stored value for ${shown}: ${supplierText(context, status.supplier)}`, location));
    return new GencmuError("grammar", `${shown} has no proof that the value equals the join of its input: ${supplierText(context, status.supplier)}`, location);
  });
}

/**
 * Match only the payload that a membership test demands. The marker stays
 * in its key group through copies and deletions, like a located failure.
 * @param {ParseContext} context
 * @param {TagSet} wanted
 * @param {TagSet} tags
 */
function deferredPayloadMatches50(context, wanted, tags) {
  if (wanted.size !== 1) return false;
  const expected = /** @type {string} */ ([...wanted][0]);
  const fact = privateFact(expected);
  if (fact?.kind !== "payload" || fact.value === undefined) return false;
  let match = false;
  const prefix = `native50:payload:${fact.key}:21`;
  for (const tag of tags) {
    if (!tag.startsWith(prefix)) continue;
    const name = textOfHex(tag.slice(prefix.length));
    const read = context.unitPayloads50?.get(name);
    if (read) {
      match = read() === expected || match;
      continue;
    }
    throw unreadPayloadError50(context,tag,fact.key);
  }
  return match;
}

/** @param {string} tag */
function unreadPayloadKey50(tag) {
  return /^native50:payload:([0-9a-f]*):21/.exec(tag)?.[1];
}

/** @param {ParseContext} context @param {string} tag @param {string} key @returns {Error} */
function unreadPayloadError50(context,tag,key) {
  const name = textOfHex(tag.slice(`native50:payload:${key}:21`.length));
  if (name.startsWith("#")) return statusFailures(context)[Number(name.slice(1))];
  return /** @type {any} */ (context.lowered).failures50?.get(name) ?? new GencmuError("grammar", "a payload has no form in recognition");
}
