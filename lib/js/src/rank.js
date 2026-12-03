import {qualifyUnitRoots} from "./unit-ranking.js";
import { WinningActions } from "./winning-actions.js";
import {ErasedClasses} from "./erased-classes.js";
import {Measures,ZERO_MEASURE,sumMeasure,compareMeasure,addCount} from "./measures.js";
import { hasPathStep, localNodeMatches } from './patterns.js';
import {RankedAdmission} from "./ranked-admission.js";
import {restorationForest} from "./restoration-forest.js";
import { canCountProfiles, requiresElided, rankingChildren, possibleNodeMatch, hasPatternValue } from './ranking-patterns.js';
import { resolveDefaultUnit } from "./format50/unit-vocabulary.js";
// Choosing a parse (engine §6): the profiles of the key steps of
// `%ambiguity-resolution`, then the first-difference order over bottom-up
// action sequences under greedy and lazy, both computed over the packed
// forest.

import { compareCodePoints } from "./tags.js";
import { countWork, fault, hooks } from "./testing.js";

/**
 * @import { Action, Derivation, Item, KeyStep, Lean, Production, ReadAction, Rope, RopeConcat, RopeLeaf, Token } from "./types.js"
 */

/**
 * An item's candidate (see Ranker.candidates).
 * @typedef {object} Candidate
 * @property {Rope} seq
 * @property {Rope[]} alts
 * @property {Count} at
 */

/**
 * A packed set of proofs. Each product shares its two factors. Each union
 * shares its alternatives. Examples summarize the set for the display order.
 * @typedef {{
 *   examples: Candidate[], count: number, parts?: WinningProofs[], choices?: WinningProofs[],
 *   edge?: {item: Item, indices: number[]}
 * }} WinningProofs
 */

/**
 * The first differing pair of two sequences' actions, null on the side
 * that ended, and the number of visible actions before it.
 * @typedef {{left: Action | null, right: Action | null, index: Count}} Difference
 */

/**
 * A count of actions, diagnostics, or elided terminators. It is a number while it is
 * a safe integer, and a bigint beyond, since a shared sequence can hold
 * exponentially many. Infinity stands for no divergence. Counts compare
 * exactly with < and >, whatever their types.
 * @typedef {number | bigint} Count
 */

/**
 * The difference of two finite counts, the right one no greater.
 * @param {Count} left
 * @param {Count} right
 * @returns {Count}
 */
function subtract(left, right) {
  if (typeof left === "number" && typeof right === "number") return left - right;
  const difference = BigInt(left) - BigInt(right);
  return difference <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(difference) : difference;
}

/**
 * The lesser of two counts.
 * @param {Count} left
 * @param {Count} right
 * @returns {Count}
 */
function lesser(left, right) {
  return right < left ? right : left;
}

/**
 * What the ranking concluded: the verdict, the first reading, m, which is
 * the chosen derivation unless the verdict is a tie, and for a tie the
 * second reading and the witness (engine §6).
 * @typedef {object} Ranking
 * @property {import("./types.js").Verdict} verdict
 * @property {Rope} first
 * @property {Rope | null} second
 * @property {[Action | null, Action | null] | null} witness
 * @property {Profile} profile
 * @property {boolean|null} rawWitnessCounted
 * @property {boolean | null} witnessCounted with the runtime witness marks,
 *   whether the count counted W(D); null without marks
 */

// A local choice is evidence on the returned proof. It travels through
// concatenation and stops at an erased boundary.
const localPreference = new WeakSet();

/** @type {Rope} */
const EMPTY = { empty: true, size: 0 };

/**
 * The rope of a sequence of actions, for a derivation that no ranking
 * built: the witness hook's W(D) (tests/README.md).
 * @param {Iterable<Action>} sequence
 * @returns {Rope}
 */
export function ropeOf(sequence) {
  let rope = EMPTY;
  for (const action of sequence) rope = concat(rope, leaf(action));
  return rope;
}

/**
 * @param {Action} action
 * @returns {RopeLeaf}
 */
function leaf(action) {
  return { leaf: action, size: visible(action) ? 1 : 0 };
}

/**
 * @param {Rope} left
 * @param {Rope} right
 * @returns {Rope}
 */
function concat(left, right) {
  if ("empty" in left) return right;
  if ("empty" in right) return left;
  const joined = { left, right, size: addCount(left.size, right.size) };
  if (localPreference.has(left) || localPreference.has(right)) localPreference.add(joined);
  return joined;
}

/**
 * The actions of a rope, in order.
 * @param {Rope} rope
 * @returns {Generator<Action>}
 */
function* actions(rope) {
  const stack = [rope];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if ("empty" in node) continue;
    if ("interior" in node && node.interior) { stack.push(node.interior); continue; }
    if ("leaf" in node) {
      yield node.leaf;
      continue;
    }
    stack.push(node.right, node.left);
  }
}

/**
 * @param {Production} production
 * @returns {boolean}
 */
export function isTransparent(production) {
  return production.helper || (production.logical?.length ?? production.rhs.length) === 1;
}

/**
 * @param {Action} action
 * @returns {boolean}
 */
function visible(action) {
  return action.kind === "read" || (action.item.production.silent ? !action.item.production.helper : !isTransparent(action.item.production));
}

/**
 * @param {Action} left
 * @param {Action} right
 * @returns {boolean}
 */
function sameAction(left, right) {
  if (left.kind === "read" || right.kind === "read") {
    if (left.kind !== "read" || right.kind !== "read" || left.token !== right.token) return false;
    if (!left.unit && !right.unit) return left.terminal === right.terminal;
    return left.unit?.family === right.unit?.family && left.unit?.key === right.unit?.key && left.unit?.end === right.unit?.end;
  }
  return (left.item.production.sourceId ?? left.item.production.id) === (right.item.production.sourceId ?? right.item.production.id) && left.item.origin === right.item.origin && left.item.end === right.item.end;
}

// Walks a rope's actions, and can skip a whole subtree: two ropes built on
// the same prefix share it as one object, which a comparison need not walk.
class Cursor {
  /** @param {Rope} rope */
  constructor(rope, exposeSilent = false) {
    /** @type {Rope[]} */
    this.stack = [rope];
    this.exposeSilent = exposeSilent;
  }
  /**
   * The node at the front, descending into concatenations, or null at the
   * end.
   * @returns {RopeLeaf | RopeConcat | null}
   */
  front() {
    while (this.stack.length > 0) {
      const node = this.stack[this.stack.length - 1];
      if ("empty" in node) {
        this.stack.pop();
        continue;
      }
      if (this.exposeSilent && "interior" in node && node.interior) {
        this.stack[this.stack.length - 1] = node.interior;
        continue;
      }
      return node;
    }
    return null;
  }
  descend() {
    const node = /** @type {RopeConcat} */ (this.stack.pop());
    this.stack.push(node.right, node.left);
  }
  skip() {
    this.stack.pop();
  }
}

// Pairs of ropes already found equal in their visible actions. Candidates
// that differ only in transparent closes are extended by the same actions
// again and again, and are compared again each time; remembering the pair
// lets the next comparison skip it.
/** @type {WeakMap<Rope, WeakSet<Rope>>} */
const visiblyEqual = new WeakMap();

/**
 * @param {Rope} x
 * @param {Rope} y
 * @returns {boolean}
 */
function knownEqual(x, y) {
  const set = visiblyEqual.get(x);
  return set !== undefined && set.has(y);
}

/**
 * @param {Rope} x
 * @param {Rope} y
 */
function rememberEqual(x, y) {
  for (const [from, to] of [[x, y], [y, x]]) {
    let set = visiblyEqual.get(from);
    if (!set) visiblyEqual.set(from, (set = new WeakSet()));
    set.add(to);
  }
}

/**
 * The first differing pair of two ropes' actions, visible ones only or all.
 * @param {Rope} left
 * @param {Rope} right
 * @param {boolean} onlyVisible
 * @returns {Difference | null}
 */
export function firstDifference(left, right, onlyVisible) {
  const difference = walkDifference(left, right, onlyVisible);
  if (difference === null && onlyVisible && !("leaf" in left) && !("leaf" in right)) rememberEqual(left, right);
  return difference;
}

/**
 * @param {Rope} left
 * @param {Rope} right
 * @param {boolean} onlyVisible
 * @returns {Difference | null}
 */
function walkDifference(left, right, onlyVisible) {
  const a = new Cursor(left, !onlyVisible);
  const b = new Cursor(right, !onlyVisible);
  /** @type {Count} */
  let index = 0;
  /** @type {(cursor: Cursor, other: Cursor | null) => Action | "shared" | null} */
  const nextLeaf = (cursor, other) => {
    for (;;) {
      const node = cursor.front();
      if (node === null) return null;
      const opposite = other ? other.front() : null;
      if (opposite && !("leaf" in node) && (node === opposite || (onlyVisible && knownEqual(node, opposite)))) return "shared";
      if ("leaf" in node) {
        cursor.skip();
        if (!onlyVisible || visible(node.leaf)) return node.leaf;
        continue;
      }
      cursor.descend();
    }
  };
  for (;;) {
    // Skip what both sides share, descending both together while both are
    // concatenations, so that a shared or known-equal subtree is met at the
    // same depth on each side rather than after walking one side's spine.
    for (;;) {
      const x = a.front();
      const y = b.front();
      if (x === null || y === null) break;
      if (x === y || (onlyVisible && knownEqual(x, y))) {
        index = addCount(index, x.size);
        a.skip();
        b.skip();
        continue;
      }
      if (!("leaf" in x) && !("leaf" in y)) {
        // Descend the larger side first, so that a subtree the two share is
        // met at the front of both rather than walked leaf by leaf because
        // it sits at different depths. Only a skip of both sides or a leaf
        // from each consumes anything, so the order of descent cannot change
        // the result.
        if (x.size >= y.size) a.descend();
        if (y.size >= x.size) b.descend();
        continue;
      }
      break;
    }
    const x = nextLeaf(a, b);
    if (x === "shared") continue;
    const y = /** @type {Action | null} */ (nextLeaf(b, null));
    if (x === null && y === null) return null;
    if (x === null || y === null) return { left: x, right: y, index };
    if (!sameAction(x, y)) return { left: x, right: y, index };
    if (visible(x)) index = addCount(index, 1);
  }
}

// -1 when left beats right, 1 when right beats left, 0 when they are tied
// (engine §6). `lean` is greedy, lazy, or none for elision-only's check.
// The order of two sequences, and whether it is settled: a tie at a real
// difference, or two equal sequences, stays a tie whatever follows, while
// two sequences one of which is a prefix of the other are still undecided.
/**
 * @param {Rope} left
 * @param {Rope} right
 * @param {Lean} lean
 * @returns {{order: number, settled: boolean}}
 */
function comparison(left, right, lean) {
  const difference = firstDifference(left, right, true);
  if (!difference) return { order: 0, settled: true };
  if (!difference.left || !difference.right) return { order: 0, settled: false };
  return { order: decide({ left: difference.left, right: difference.right }, lean), settled: true };
}

/**
 * @param {{left: Action, right: Action}} difference
 * @param {Lean} lean
 * @returns {number}
 */
function decide(difference, lean) {
  const { left: x, right: y } = difference;
  // Two reads of one token as different terminals are tied (engine §6).
  if (x.kind === "read" && y.kind === "read") return 0;
  if (x.kind !== y.kind) {
    if (lean === "none") return 0;
    const leftReads = x.kind === "read";
    const readWins = lean === "greedy";
    return leftReads === readWins ? -1 : 1;
  }
  return 0;
}

// The total order T (engine §6): at the first visible difference, the
// pair's decision by lean, and where that is a tie, the
// canonical keys; sequences equal in their visible actions are ordered at
// their first difference among all actions. The first reading is T's
// minimum. T orders diagnostics and never turns a tie into a choice.
/**
 * @param {Rope} left
 * @param {Rope} right
 * @param {Lean} lean
 * @returns {number}
 */
export function totalOrder(left, right, lean) {
  let difference = firstDifference(left, right, true);
  if (difference && difference.left && difference.right) {
    const decided = decide({ left: difference.left, right: difference.right }, lean);
    if (decided !== 0) return decided;
    return canonicalKey(difference.left, difference.right);
  }
  if (difference) return difference.left ? 1 : -1;
  difference = firstDifference(left, right, false);
  if (!difference) return 0;
  if (!difference.left) return -1;
  if (!difference.right) return 1;
  return canonicalKey(difference.left, difference.right);
}

// Two differing actions in canonical order: a read before a close, reads
// by terminal, closes by production, then span.
/**
 * @param {Action} x
 * @param {Action} y
 * @returns {number}
 */
function canonicalKey(x, y) {
  if (x.kind === "read" || y.kind === "read") {
    if (x.kind !== y.kind) return x.kind === "read" ? -1 : 1;
    const a = /** @type {ReadAction} */ (x), b = /** @type {ReadAction} */ (y);
    return compareCodePoints(a.unit?.family ?? a.terminal,b.unit?.family ?? b.terminal) ||
      compareCodePoints(a.unit?.key ?? "",b.unit?.key ?? "") || (a.unit?.end ?? 0) - (b.unit?.end ?? 0);
  }
  return (x.item.production.sourceId ?? x.item.production.id) - (y.item.production.sourceId ?? y.item.production.id) || x.item.origin - y.item.origin || x.item.end - y.item.end;
}

/**
 * The rules of the constituents above an item over exactly its span, each
 * by its name prefixed with U+0000: its cycle context (engine §6).
 * @typedef {Set<string>} TraversalContext
 */

/** @type {TraversalContext} */
const EMPTY_CONTEXT = new Set();

/** @typedef {Extract<import('./types.js').Edge,{kind:'complete'}>} CompletionEdge */
/** @typedef {{all:number,measure:import('./measures.js').Measure|null,w:boolean,member:boolean}} CountSummary */
/** @typedef {{proof:import('./witness.js').WitnessProof,item:Item,context:TraversalContext,parts:(Rope|WitnessFrame)[]|null,result:Rope|null,before?:Rope,after?:Rope}} WitnessFrame */
/** @typedef {{ordinary:ElisionSummary,canonical:ElisionSummary}} SummaryPair */
/** @typedef {{ordinary:Candidate[],canonical:Candidate[],measure:import("./measures.js").Measure|null}} ActionPair */

/**
 * Ranking in the chart's reading, including projected profiles in the check.
 * A local reader needs the original item identities to deliver its returns.
 * @param {import("./earley.js").Chart} chart @param {boolean} [local]
 */
export function rankerForChart(chart, local = false) {
  const {context} = chart;
  const {steps,lean} = context.lowered.resolution;
  const recon = context.recon;
  const ranker = new Ranker(context.tokens,steps,recon ? "none" : lean,
    recon && fault("F19") ? recon.project : null);
  ranker.erasures.closes = context.closes;
  ranker.restorationForest = local ? null : restorationForest(chart);
  ranker.configured = true;
  ranker.interner = context.interner;
  ranker.space.interner = context.interner;
  ranker.space.context = context;
  if (context.unitFamilies50) ranker.space.resolveTerminal50 = key => resolveDefaultUnit(key, context.unitDefault50);
  ranker.space.patterns = context.patterns;
  ranker.space.tokens = recon && !recon.raw ? recon.observed.tokens : context.tokens;
  ranker.profiles ||= canCountProfiles(context.lowered) && !(context.mode === "reconstruction" &&
    !context.lowered.productions.some(p => p.error) && steps.every(step => requiresElided(step.pattern)));
  if (context.lowered.ranked?.groups.length) {
    ranker.admission = new RankedAdmission(ranker.restorationForest?.chart ?? chart,context.lowered.ranked);
  }
  if (recon) {
    ranker.profileProject = recon.project;
    ranker.measures.original = {measures:new Measures(recon.observed.tokens,recon.observed.sources),project:recon.project};
    ranker.check = true;
  }
  return ranker;
}

export class Ranker {
  /**
   * @param {Token[]} tokens
   * @param {KeyStep[]} steps the key steps of the directive, in order
   * @param {Lean} lean
   * @param {number[] | null} [project] positions to find cycles over in
   *   place of the items' own, which only a fault of the check of engine
   *   §7 gives (F19)
   */
  constructor(tokens, steps, lean, project = null) {
    /** @type {ReturnType<typeof import("./restoration-forest.js").restorationForest>} */ this.restorationForest=null;
    this.erasures=new ErasedClasses();
    /** @type {Item[]} */ this.rankingRoots=[];
    /** @type {Item[]} */ this.bestRoots=[];
    /** @type {Item|null} */ this.witnessRoot=null;
    /** @type {WitnessFrame|null} */ this.witnessTree=null;
    this.tokens = tokens;
    this.measures = new Measures(tokens);
    /** @type {Profiles} */
    this.space = new Profiles(steps);
    this.space.tokens = tokens;
    this.space.measures = this.measures;
    /** @type {(left: Item, right: Item) => boolean} */
    this.sameSpan = project === null
      ? (left, right) => left.origin === right.origin && left.end === right.end
      : (left, right) => project[left.origin] === project[right.origin] && project[left.end] === project[right.end];
    // Whether a key step can match a reachable node. The readings then
    // come from the forest of the best derivations (engine §6).
    this.profiles = this.measures.carried.some(measure=>measure[2]!==0);
    this.configured = false;
    /** @type {Set<Production>} */ this.profileProductions = new Set();
    /** @type {any} */ this.interner = null;
    /** @type {number[] | null} */
    this.profileProject = null;
    /** @type {Lean} */
    this.lean = lean;
    /** @type {{plain: Map<Item, SummaryPair>, contextual: Map<Item, Map<string, SummaryPair>>}} */
    this.summaries = { plain: new Map(), contextual: new Map() };
    /** @type {Map<string, number>} */
    this.ruleGroups = new Map();
    // The group of a rule: its strongly connected group in the graph of
    // groupRules, or undefined for a rule that cannot reach itself there.
    /** @type {(rule: string) => number | undefined} */
    this.groups = (rule) => this.ruleGroups.get(rule);
    /** @type {{plain: Map<Item, ActionPair>, contextual: Map<Item, Map<string, ActionPair>>}} */
    this.memo = { plain: new Map(), contextual: new Map() };
    /** @type {{plain:Map<Item,CountSummary>,contextual:Map<Item,Map<string,CountSummary>>}} */
    this.counts = { plain: new Map(), contextual: new Map() };
    /** @type {Map<Item, RopeLeaf>} */
    this.closes = new Map();
    /** @type {Map<string, RopeLeaf>} */
    this.reads = new Map();
    // Whether this is the ranker of the check of engine §7, which only its
    // faults read.
    this.check = false;
    this.rawWitness = false;
    /**
     * The runtime witness marks (tests/README.md): for each item of W(D),
     * the indices of its edges that W(D) uses. With marks, the count also
     * says whether it counted a derivation made of marked edges only.
     * Every elision-only check supplies these marks, including without a test hook.
     * @type {Map<Item, Set<number>> | null}
     */
    this.marks = null;
    /** @type {import("./ranked-admission.js").RankedAdmission | null} */
    this.admission = null;
  }

  // An item's candidates: for each sequence the item's derivations could
  // still be decided by, the T-least of them, `seq`, and the derivations tied
  // with it that diverge from it earliest, `alts`, with `at`, the number of
  // visible actions before that divergence (Infinity for those that differ
  // only in transparent actions). Of those, the T-least is the one reported;
  // alternatives whose T-order a later action could still change are kept
  // side by side. Sequences one of which is a visible prefix
  // of the other are not yet decided and are kept side by side; everything
  // else is settled here, so the list stays short.
  // Candidates preserve their cycle and admission context.
  /** @param {Item} item @returns {Candidate[]} */
  candidateSummary(item){return this.candidatePair(item).ordinary;}

  /** @param {Item} item @param {TraversalContext} [context] @returns {ActionPair} */
  candidatePair(item,context=EMPTY_CONTEXT) {
    if(this.admission)this.countOf(item,context);
    if(this.profiles)this.profileSummary(item,context);
    return this.traverse(item,this.memo,(current,dependency,key)=>{
      if (current.silentChoice50) {
        const candidate = this.silentCandidate(current);
        return {ordinary:[candidate], canonical:[{...candidate, alts:[]}], measure:ZERO_MEASURE};
      }
      const summary=this.profiles?this.summaryAt(current,key):null;
      const edges=current.edges,admitted=this.admission?.mask(current,key);
      /** @type {ActionPair} */
      const result={ordinary:[],canonical:[],measure:summary?(summary.canonical.profile?/** @type {import("./measures.js").Measure} */(summary.canonical.profile.slice(0,3)):null):ZERO_MEASURE};
      for(const group of this.erasures.groups(edges,admitted,child=>!!dependency(child)?.canonical.length)){
        const index=group.indices[0],edge=edges[index];
        if(this.check&&index>0&&index===edges.length-1&&fault('lost:select'))continue;
        if(summary&&!group.indices.some(index=>summary.ordinary.kept.has(index)||summary.canonical.kept.has(index)))continue;
        const erased=group.erased?this.erasedChoice(group.indices.map(index=>/** @type {CompletionEdge} */(edges[index]).child),dependency):null;
        for(const channel of /** @type {const} */(['ordinary','canonical'])){
          if(summary&&!group.indices.some(index=>summary[channel].kept.has(index)))continue;
          /** @type {Candidate[]} */ let produced=[];
          if(edge.kind==='seed')produced=[{seq:EMPTY,alts:[],at:Infinity}];
          else if(edge.kind==='restore')produced=fault('lost:rank','candidates')?[]:[{seq:this.readLeaf(edge.token,edge.terminal),alts:[],at:Infinity}];
          else if(edge.kind==='scan')produced=dependency(edge.previous)[channel].map(entry=>extend(entry,this.readLeaf(edge.token,edge.terminal,edge.previous.unitFace)));
          else {
            const children=group.erased?(erased?[{seq:erased,alts:[],at:Infinity}]:[]):dependency(edge.child)[channel].map(entry=>edge.child.silentChoice50 ? entry : extend(entry,this.closeLeaf(edge.child)));
            for(const before of dependency(edge.previous)[channel])for(const child of children){
              produced.push(this.joinCandidates(before, child, channel === 'canonical'));
            }
          }
          for(const entry of produced)result[channel]=this.keep(result[channel],entry,channel==='canonical');
        }
      }
      return result;
    },{ordinary:[],canonical:[],measure:null},this.profiles?(current,key)=>this.keptEdges(current,key):null,context);
  }

  /**
   * Visit each profile and lean winner of the last ranking. A continuation
   * keeps the remaining comparison separate from the proof prefix.
   * @param {(item:Item, proofs:WinningProofs) => void} visit
   * @param {() => void} charge
   */
  visitWinningReturns(visit, charge) {
    /** @typedef {import("./winning-actions.js").Expression} Expression */
    /** @typedef {import("./winning-actions.js").Action} VisibleAction */
    /** @type {{plain:Map<Item,Expression|null>, contextual:Map<Item,Map<string,Expression|null>>}} */
    const memo = {plain:new Map(),contextual:new Map()};
    const unit = this.winningLeaf(EMPTY);
    /** @param {WinningProofs} proof @param {VisibleAction|null} [action] @returns {Expression} */
    const atom = (proof,action = null) => ({kind:"atom",proof,action});
    /** @param {Expression} left @param {Expression} right @returns {Expression} */
    const product = (left,right) => ({kind:"product",left,right});
    /** @param {Expression[]} arms @returns {Expression|null} */
    const choice = arms => arms.length === 0 ? null : arms.length === 1 ? arms[0] : {kind:"choice",arms};
    /** @param {Rope} seq @returns {VisibleAction|null} */
    const rankAction = seq => {
      if (this.lean === "none" || !("leaf" in seq) || !visible(seq.leaf)) return null;
      const action = seq.leaf;
      if (action.kind === "read") return {kind:"read",key:JSON.stringify(action.unit ? [action.token,action.unit.family,action.unit.key,action.unit.end] : [action.token,action.terminal])};
      const {item} = action;
      return {kind:"close",key:JSON.stringify([item.production.sourceId ?? item.production.id,item.origin,item.end])};
    };
    /** @param {Rope} seq */
    const action = seq => atom(this.winningLeaf(seq),rankAction(seq));
    /** @type {WeakMap<Rope,Expression>} */
    const comparison = new WeakMap();
    /** @param {Rope} root @returns {Expression} */
    const actionsOf = root => {
      const stack = [root];
      while (stack.length) {
        const seq = /** @type {Rope} */ (stack.at(-1));
        if (comparison.has(seq)) {stack.pop();continue;}
        charge();
        if ("left" in seq) {
          const left = comparison.get(seq.left), right = comparison.get(seq.right);
          if (!left) stack.push(seq.left);
          else if (!right) stack.push(seq.right);
          else comparison.set(seq,product(left,right));
        } else comparison.set(seq,atom(unit,rankAction(seq)));
      }
      return /** @type {Expression} */ (comparison.get(root));
    };
    // Compare the erased representative's actions, then attach its
    // already collapsed proof as a single segment.
    /** @param {Rope} seq */
    const erasedProof = seq => this.lean === "none" ? atom(this.winningLeaf(seq))
      : product(actionsOf(seq),atom(this.winningLeaf(seq)));
    /** @param {Item} root */
    const expand = root => {
      this.candidatePair(root);
      return this.traverse(root,memo,(item,dependency,key) => {
        charge();
        if (item.silentChoice50) {
          const settled = item.silentChoice50.proofs;
          return atom({examples:[this.silentCandidate(item)],count:settled.count,parts:[settled]},
            rankAction(this.closeLeaf(item)));
        }
        const kept = this.profiles ? this.summaryAt(item,key).ordinary.kept : null;
        const edges = item.edges;
        const frame = {item,context:key ? new Set(key.split("\u0001")) : EMPTY_CONTEXT};
        const candidates = (/** @type {Item} */ child) => this.candidatePair(child,this.contextBelow(frame,child));
        const groups = this.erasures.groups(edges,this.admission?.mask(item,key),child => candidates(child).canonical.length > 0);
        /** @type {Expression[]} */
        const terms = [];
        /** @type {Map<Expression,Expression[]>} */
        const following = new Map();
        for (const group of groups) {
          charge();
          if (kept && !group.indices.some(index => kept.has(index))) continue;
          const edge = edges[group.indices[0]];
          const mark = atom({...unit,edge:{item:item.slotOriginal ?? item,
            indices:group.indices.map(index => this.admission?.forest?.rawIndices.get(edges[index]) ?? index)}});
          if (edge.kind === "seed") {terms.push(mark);continue;}
          if (edge.kind === "restore") {terms.push(product(action(this.readLeaf(edge.token,edge.terminal)),mark));continue;}
          const prefix = dependency(edge.previous);
          if (!prefix) continue;
          let suffix;
          if (edge.kind === "scan") suffix = action(this.readLeaf(edge.token,edge.terminal,edge.previous.unitFace));
          else if (group.erased) {
            const children = group.indices.map(index => /** @type {CompletionEdge} */ (edges[index]).child);
            const chosen = this.erasedChoice(children,candidates);
            if (chosen) suffix = erasedProof(chosen);
          } else {
            const child = dependency(edge.child);
            if (child) suffix = edge.child.silentChoice50 ? child : product(child,action(this.closeLeaf(edge.child)));
          }
          if (!suffix) continue;
          let continuations = following.get(prefix);
          if (!continuations) following.set(prefix,continuations = []);
          continuations.push(product(mark,suffix));
        }
        // Edges at one dot can share a prefix and have different returns.
        // A shared prefix receives the suffix choice once.
        for (const [prefix,continuations] of following) {
          terms.push(product(prefix,/** @type {Expression} */ (choice(continuations))));
        }
        return choice(terms);
      },null,this.profiles ? (item,key) => this.keptEdges(item,key) : null);
    };
    const machine = new WinningActions(this.lean,
      (left,right) => this.winningProduct(left,right),choices => this.winningUnion(choices),charge);
    /** @type {Map<Item,Expression>} */
    const entries = new Map();
    for (const indices of this.erasures.roots(this.bestRoots)) {
      const items = indices.map(index => this.bestRoots[index]);
      const item = items[0];
      if (item.production.erased) {
        const chosen = this.erasedChoice(items,child => this.candidatePair(child));
        if (chosen) entries.set(item,erasedProof(chosen));
      } else {
        const expression = expand(item);
        if (expression) entries.set(item,item.silentChoice50 ? expression : product(expression,action(this.closeLeaf(item))));
      }
    }
    const winners = machine.winners([...entries.values()]);
    for (const [item,entry] of entries) {
      const proofs = winners.get(entry);
      if (proofs) visit(item,proofs);
    }
  }

  /**
   * Unit publication compares the bags of all winning proofs.
   * @param {(proof:Rope) => void} visit
   * @param {() => void} charge
   */
  visitWinningProofs(visit, charge) {
    this.visitWinningReturns((_item, proofs) => {
      for (const proof of this.winningRopes(proofs, charge)) visit(proof);
    }, charge);
  }

  /**
   * @param {WinningProofs} proofs
   * @param {() => void} charge
   * @returns {Generator<Rope>}
   */
  *winningRopes(proofs, charge) {
    charge();
    if (proofs.choices) {
      for (const choice of proofs.choices) yield* this.winningRopes(choice, charge);
    } else if (proofs.parts?.length === 2) {
      const [prefix, suffix] = proofs.parts;
      for (const left of this.winningRopes(prefix, charge)) {
        for (const right of this.winningRopes(suffix, charge)) yield concat(left, right);
      }
    } else if (proofs.parts) {
      const close = /** @type {RopeLeaf} */ (proofs.examples[0].seq);
      for (const interior of this.winningRopes(proofs.parts[0], charge)) yield { ...close, interior };
    } else {
      yield proofs.examples[0].seq;
    }
  }

  /** @param {Rope} seq @returns {WinningProofs} */
  winningLeaf(seq) {
    return { examples: [{seq, alts: [], at: Infinity}], count: 1 };
  }

  /** @param {WinningProofs} prefix @param {WinningProofs} suffix @returns {WinningProofs} */
  winningProduct(prefix, suffix) {
    let examples = /** @type {Candidate[]} */ ([]);
    for (const before of prefix.examples) {
      for (const after of suffix.examples) {
        examples = this.keep(examples, this.joinCandidates(before, after));
      }
    }
    return { examples, count: Math.min(2, prefix.count * suffix.count), parts: [prefix, suffix] };
  }

  /** @param {WinningProofs[]} choices @returns {WinningProofs} */
  winningUnion(choices) {
    if (choices.length === 1) return choices[0];
    let examples = /** @type {Candidate[]} */ ([]);
    let count = 0;
    for (const choice of choices) {
      count = Math.min(2, count + choice.count);
      for (const example of choice.examples) examples = this.keep(examples, example);
    }
    return { examples, count, choices };
  }

  /** @param {Candidate} before @param {Candidate} child @param {boolean} [canonical] @returns {Candidate} */
  joinCandidates(before, child, canonical = false) {
    /** @type {Candidate} */
    let candidate = { seq: concat(before.seq, child.seq), alts: [], at: Infinity };
    if (!canonical) {
      for (const alt of before.alts) candidate = this.offer(candidate, concat(alt, child.seq), before.at);
      for (const alt of child.alts) candidate = this.offer(candidate, concat(before.seq, alt), addCount(before.seq.size, child.at));
    }
    return candidate;
  }

  /** @param {Item[]} items @param {(item:Item)=>ActionPair} dependency @returns {Rope|null} */
  erasedChoice(items,dependency){
    /** @type {import('./measures.js').Measure|null} */ let measure=null;
    /** @type {Rope|null} */ let best=null;
    for(const item of items){
      const pair=dependency(item);
      if(!pair.canonical.length||pair.measure===null)continue;
      const order=measure===null?-1:compareMeasure(pair.measure,measure);
      if(order>0)continue;
      if(order<0){measure=/** @type {import('./measures.js').Measure} */(pair.measure);best=null;}
      for(const entry of pair.canonical){
        const seq=concat(entry.seq,this.closeLeaf(item));
        if(best===null||totalOrder(seq,best,'none')<0)best=seq;
      }
    }
    return best && localPreference.has(best) ? {...best} : best;
  }

  /** @param {Item} item @param {TraversalContext} [context] @returns {SummaryPair} */
  profileSummary(item,context=EMPTY_CONTEXT) {
    const space=this.space;
    return this.traverse(item,this.summaries,(current,dependency,key)=>{
      if (current.silentChoice50) {
        const count = current.silentChoice50.proofs.count;
        return {ordinary:{profile:this.boundaryProfile(current), least:count, total:count, kept:new Set()},
          canonical:{profile:space.zero, least:count, total:count, kept:new Set()}};
      }
      const result={ordinary:noDerivation(),canonical:noDerivation()};
      const edges=current.edges,admitted=this.admission?.mask(current,key);
      for(const group of this.erasures.groups(edges,admitted,child=>!!dependency(child)?.canonical.total)){
        const edge=edges[group.indices[0]];
        for(const channel of /** @type {const} */(['ordinary','canonical'])){
          /** @type {Profile} */ let profile;
          let least,total;
          if(edge.kind==='seed'||edge.kind==='restore'){
            profile=channel==='ordinary'&&edge.kind==='seed'&&isElided(current)&&this.profileProject===null
              ?space.occurrence({terminal:current.production.elidedFamily50 ?? current.production.elided,unitKey:current.production.elidedFamily50 ? current.production.elided : undefined,tags:new Set([current.production.elided,'_Elided']),value:current.production.elidedValue ?? '',structure:current.structure},current.origin,current.origin):space.zero;
            least=total=1;
          }else if(edge.kind==='scan'){
            const before=dependency(edge.previous)[channel];if(!before.total)continue;
            const unit = edge.previous.unitFace, token = this.tokens[edge.token];
            const [start,end] = unit?.core.span ?? [edge.token,edge.token+1];
            const p=this.profileProject?.[start]??start,q=this.profileProject?.[end]??end;
            const face = unit
              ? {terminal:unit.family,unitKey:unit.key,tags:new Set(unit.producer.bag().keys()),value:unit.producer.bag().value("value") ?? ""}
              : {terminal:edge.terminal,tags:token.tags,value:token.value};
            profile=/** @type {Profile} */(before.profile);
            if(channel==='ordinary'&&p<q)profile=space.sum(profile,space.occurrence(face,p,q));
            const measure = unit ? ZERO_MEASURE : this.measures.carried[edge.token];
            profile=space.charge(profile,measure);least=before.least;total=before.total;
          }else{
            const before=dependency(edge.previous)[channel];if(!before.total)continue;
            const children=group.indices.map(index=>dependency(/** @type {CompletionEdge} */(edges[index]).child));
            if(group.erased){
              if(!children.some(child=>child.canonical.total))continue;
              profile=space.sum(/** @type {Profile} */(before.profile),channel==='ordinary'?this.boundaryProfile(edge.child):space.zero);
              least=before.least;total=before.total;
            }else{
              const child=children[0][channel];if(!child.total)continue;
              profile=space.sum(/** @type {Profile} */(before.profile),/** @type {Profile} */(child.profile));
              least=Math.min(2,before.least*child.least);total=Math.min(2,before.total*child.total);
            }
          }
          if(channel==='ordinary'&&current.complete&&!current.production.helper){
            const p=this.profileProject?.[current.origin]??current.origin,q=this.profileProject?.[current.end]??current.end;
            if(p<q)profile=space.sum(space.occurrence({name:current.production.lhs,tags:this.interner?.get(current.tagId)??new Set(),structure:current.structure},p,q),profile);
          }
          if(current.complete&&current.production.error)profile=space.charge(profile,this.measures.own(current.origin,current.end));
          addEdge(space,result[channel],group.indices,least,total,profile);
        }
      }
      return result;
    },{ordinary:noDerivation(),canonical:noDerivation()},null,context);
  }

  /** The external profile contains at most the named suppression boundary. @param {Item} item @returns {Profile} */
  boundaryProfile(item){
    const p=this.profileProject?.[item.origin]??item.origin,q=this.profileProject?.[item.end]??item.end;
    return !item.production.emptyExport&&!item.production.helper&&p<q?this.space.occurrence({name:item.production.lhs,tags:this.interner?.get(item.tagId)??new Set(),structure:item.structure},p,q):this.space.zero;
  }

  /**
   * The summaries of an item in the context that `key` names, which
   * profileSummary has already computed.
   * @param {Item} item
   * @param {string} key
   * @returns {SummaryPair}
   */
  summaryAt(item, key) {
    const found = key === "" ? this.summaries.plain.get(item) : this.summaries.contextual.get(item)?.get(key);
    if (found === undefined) throw new Error(`no profile summary for an item in context ${JSON.stringify(key)}`);
    return found;
  }

  /**
   * The edges of an item that attain the greatest profile in its context.
   * @param {Item} item
   * @param {string} key
   * @returns {import("./types.js").Edge[]}
   */
  keptEdges(item, key) {
    const summary = this.summaryAt(item, key);
    return item.edges.filter((_, index) => (summary.ordinary.kept.has(index)||summary.canonical.kept.has(index)));
  }

  /**
   * The one leaf for closing an item: every sequence that closes it shares
   * it, rather than each making its own.
   * @param {Item} item
   * @returns {RopeLeaf}
   */
  closeLeaf(item) {
    let found = this.closes.get(item);
    if (!found) this.closes.set(item, (found = leaf({ kind: "close", item })));
    return found;
  }

  /**
   * The one leaf for reading a token as a terminal.
   * @param {number} token
   * @param {string} terminal
   * @param {any} [unit]
   * @returns {RopeLeaf}
   */
  readLeaf(token, terminal, unit = null) {
    if (unit) return leaf({kind:"read",token,terminal,unit});
    const key = `${token}\u0000${terminal}`;
    let found = this.reads.get(key);
    if (!found) this.reads.set(key, (found = leaf({ kind: "read", token, terminal })));
    return found;
  }

  /**
   * An item's candidates, each ended by the item's own close.
   * @param {Item} item
   * @returns {Candidate[]}
   */
  full(item) {
    if (item.silentChoice50) return [this.silentCandidate(item)];
    const close = this.closeLeaf(item);
    return this.candidateSummary(item).map((entry) => extend(entry, close));
  }

  /** @param {Item} item @returns {Candidate} */
  silentCandidate(item) {
    const choice = /** @type {NonNullable<Item["silentChoice50"]>} */ (item.silentChoice50);
    const close = this.closeLeaf(item);
    const wrap = (/** @type {Rope} */ interior) => {
      const result = {...close,interior};
      if (choice.resolved) localPreference.add(result);
      return result;
    };
    const first = this.displayCandidates(choice.proofs.examples);
    const tied = first.alts.slice().sort((left, right) => totalOrder(left, right, this.lean))[0];
    return { seq: wrap(first.seq), alts: tied ? [wrap(tied)] : [], at: Infinity };
  }

  // The entry with `alt`, which diverges after `at` visible actions, among
  // its tied alternatives: alone if it diverges earlier than they do,
  // beside them if as early, keeping the T-lesser of any two whose order is
  // settled.
  /**
   * @param {Candidate} entry
   * @param {Rope} alt
   * @param {Count} at
   * @returns {Candidate}
   */
  offer(entry, alt, at) {
    if (entry.alts.length === 0 || !this.check && at < entry.at) return { seq: entry.seq, alts: [alt], at };
    if (!this.check && at > entry.at) return entry;
    /** @type {Rope[]} */
    const alts = [];
    /** @type {Rope | null} */
    let current = alt;
    for (const other of entry.alts) {
      if (current === null || !orderSettled(other, current)) {
        alts.push(other);
        continue;
      }
      if (totalOrder(other, current, this.lean) <= 0) {
        alts.push(other);
        current = null;
      }
    }
    if (current !== null) alts.push(current);
    return { seq: entry.seq, alts, at: lesser(entry.at, at) };
  }

  // Adds a candidate to a list, settling it against every candidate it can
  // be settled against.
  /**
   * @param {Candidate[]} kept
   * @param {Candidate} entry
   * @param {boolean} [canonical]
   * @returns {Candidate[]}
   */
  keep(kept, entry, canonical=false) {
    const lean = this.lean;
    /** @type {Candidate[]} */
    const result = [];
    /** @type {Candidate | null} */
    let current = entry;
    for (const other of kept) {
      if (current === null) {
        result.push(other);
        continue;
      }
      if(canonical){
        if(!orderSettled(other.seq,current.seq)){result.push(other);continue;}
        if(totalOrder(other.seq,current.seq,"none")<=0){result.push(other);current=null;}
        continue;
      }
      const difference = firstDifference(other.seq, current.seq, true);
      if (difference !== null && (!difference.left || !difference.right)) {
        result.push(other);
        continue;
      }
      const order = difference === null ? 0 : decide({ left: /** @type {Action} */ (difference.left), right: /** @type {Action} */ (difference.right) }, lean);
      const at = difference === null ? Infinity : difference.index;
      if (order !== 0) {
        // One beats the other at `at`; the loser's tied alternative is tied
        // with the winner too when it diverged from the loser earlier, and
        // then diverges from the winner where it diverged from the loser.
        /** @type {Candidate[]} */
        const pair = order < 0 ? [other, current] : [current, other];
        let [winner, loser] = pair;
        if (loser.at <= at) {
          for (const alt of loser.alts) if (isTie(winner.seq, alt, lean)) winner = this.offer(winner, alt, loser.at);
        }
        if (order < 0) {
          result.push(winner);
          current = null;
        } else {
          current = winner;
        }
        continue;
      }
      // Tied at `at`: the T-lesser stays; the other diverges from it at
      // `at`, and the other's own tied alternative at the earlier of its
      // divergence and `at` (ties are transitive).
      const first = totalOrder(other.seq, current.seq, lean) <= 0;
      const [main, second] = first ? [other, current] : [current, other];
      let merged = this.offer(main, second.seq, at);
      for (const alt of second.alts) merged = this.offer(merged, alt, lesser(second.at, at));
      current = merged;
    }
    if (current !== null) result.push(current);
    return result;
  }

  /**
   * The number of derivations, capped at two.
   * @param {Item} item
   * @returns {number}
   */
  count(item) {
    return this.countOf(item).all;
  }

  /** @param {Item} item @param {TraversalContext} [context] @returns {CountSummary} */
  countOf(item,context=EMPTY_CONTEXT) {
    const marks=this.marks;
    return this.traverse(item,this.counts,(current,dependency,key)=>{
      if (current.silentChoice50 && !this.rawWitness) {
        const proofs = current.silentChoice50.proofs;
        const marked = marks !== null && this.markedWinningProof(proofs, marks);
        return { all: proofs.count, measure: ZERO_MEASURE, w: marked, member: marked };
      }
      const marked=marks===null?undefined:marks.get(current.slotOriginal??current);
      const edges=current.edges,admitted=this.admission?.compute(current,dependency,key);
      let all=0,w=false,member=false;
      /** @type {import('./measures.js').Measure|null} */ let measure=null;
      for(const group of this.erasures.groups(edges,admitted,child=>dependency(child).all>0)){
        const index=group.indices[0],edge=edges[index];
        if(edge.kind==='restore'&&fault('lost:rank','count'))continue;
        if(this.check&&index>0&&index===edges.length-1&&fault('lost:context'))continue;
        const owns=(/** @type {number} */ index)=>marked?.has(this.admission?.forest?.rawIndices.get(edges[index])??index)??false;
        let ways,edgeW,edgeMember;
        /** @type {import('./measures.js').Measure} */ let edgeMeasure;
        if(edge.kind==='seed'||edge.kind==='restore'){
          ways=1;edgeMeasure=ZERO_MEASURE;edgeW=edgeMember=owns(index);
        }else if(edge.kind==='scan'){
          const before=dependency(edge.previous);ways=before.all;if(!ways)continue;
          edgeMeasure=sumMeasure(/** @type {import('./measures.js').Measure} */(before.measure),this.measures.carried[edge.token]);
          edgeW=before.w&&owns(index);edgeMember=before.member&&owns(index);
        }else{
          const before=dependency(edge.previous);if(!before.all)continue;
          if(group.erased){
            const children=group.indices.map(index=>({index,summary:dependency(/** @type {CompletionEdge} */(edges[index]).child)})).filter(child=>child.summary.all);
            if(!children.length)continue;
            const included=children.some(child=>child.summary.member&&owns(child.index));
            ways=before.all;edgeMeasure=/** @type {import('./measures.js').Measure} */(before.measure);
            edgeW=before.w&&included;edgeMember=before.member&&included;
          }else{
            const child=dependency(edge.child);ways=before.all*child.all;if(!ways)continue;
            edgeMeasure=sumMeasure(/** @type {import('./measures.js').Measure} */(before.measure),/** @type {import('./measures.js').Measure} */(child.measure));
            edgeW=before.w&&child.w&&owns(index);edgeMember=before.member&&child.member&&owns(index);
          }
        }
        member ||= edgeMember;
        if(current.complete&&current.production.error)edgeMeasure=sumMeasure(edgeMeasure,this.measures.own(current.origin,current.end));
        const order=measure===null?-1:compareMeasure(edgeMeasure,measure);
        if(order>0)continue;
        if(order<0){measure=edgeMeasure;all=0;w=false;}
        w ||= edgeW;all=Math.min(2,all+ways);
      }
      return {all,measure,w,member};
    },{all:0,measure:null,w:false,member:false},null,context);
  }

  /**
   * Check witness membership over the kept products and choices. An
   * erased class uses its incoming edge to identify the marked member.
   * @param {WinningProofs} root
   * @param {Map<Item, Set<number>>} marks
   */
  markedWinningProof(root, marks) {
    /** @type {Map<WinningProofs, boolean>} */
    const seen = new Map();
    const stack = [root];
    while (stack.length) {
      const proof = /** @type {WinningProofs} */ (stack.at(-1));
      if (seen.has(proof)) {
        stack.pop();
        continue;
      }
      const {edge, parts, choices} = proof;
      if (edge) {
        const item = this.restorationForest?.plain.get(edge.item) ?? edge.item;
        const indices = this.restorationForest?.indices.get(edge.item);
        if (!edge.indices.some(index => marks.get(item)?.has(indices?.[index] ?? index))) {
          seen.set(proof, false);
          continue;
        }
      }
      const next = (parts ?? choices)?.find(part => !seen.has(part));
      if (next) stack.push(next);
      else seen.set(proof, choices ? choices.some(part => seen.get(part)) : !parts || parts.every(part => seen.get(part)));
    }
    return seen.get(root) === true;
  }

  /** @param {{item:Item,context:TraversalContext}} frame @param {Item} item @returns {TraversalContext} */
  contextBelow(frame,item){
    const group=this.groups;
    const ruleKey=(/** @type {Item} */ item)=>`\u0000${item.production.spliceOf??item.production.lhs}`;
      if (!this.sameSpan(frame.item, item)) return EMPTY_CONTEXT;
      if(item.slotScope && item.production.helper && !item.production.spliceOf){
        const helpers=/** @type {NonNullable<import("./ranked-admission.js").RankedAdmission["forest"]>} */ (this.admission?.forest).helpers;
        const kept=new Set([...frame.context].filter(key=>!helpers.has(key.slice(1))));
        if(frame.item.complete&&(!frame.item.production.helper || frame.item.production.spliceOf))kept.add(ruleKey(frame.item));
        return kept.size?kept:EMPTY_CONTEXT;
      }
      const own = group(item.production.spliceOf ?? item.production.lhs);
      if (own === undefined) return EMPTY_CONTEXT;
      /** @type {TraversalContext} */
      const context = new Set();
      for (const key of frame.context) {
        if (hooks.work) countWork(hooks.work, "traversal");
        if (group(key.slice(1)) === own) context.add(key);
      }
      if (frame.item.complete && group(frame.item.production.spliceOf ?? frame.item.production.lhs) === own) context.add(ruleKey(frame.item));
      return context.size === 0 ? EMPTY_CONTEXT : context;
  }
  /** @param {TraversalContext} context */
  contextKey(context){
    const keys=[];
    for(const key of context){if(hooks.work)countWork(hooks.work,"traversal");keys.push(key);}
    return keys.sort().join("\u0001");
  }

  /**
   * Replace only erased interiors of concrete W(D). Every outer choice
   * follows the walk's coherent proof, not a union of witness marks (§7.10).
   * @param {import('./witness.js').WitnessProof} proof
   * @returns {Rope|null}
   */
  witnessRepresentative(proof){
    const source=this.restorationForest?.plain.get(proof.item)??proof.item;
    const item=this.admission?.forest?.plain.get(source)??source;
    this.witnessRoot=item;this.witnessTree=null;
    if(item.production.erased){
      const items=this.rankingRoots.filter(other=>other.production.erased&&this.erasures.key(other)===this.erasures.key(item));
      return this.erasedChoice(items,child=>this.candidatePair(child));
    }
    /** @type {WitnessFrame} */ const root={proof,item,context:EMPTY_CONTEXT,parts:null,result:null};
    this.witnessTree=root;
    const stack=[root];
    while(stack.length){
      const frame=stack[stack.length-1];
      if(frame.parts===null){
        frame.parts=[];
        if(frame.item.restores){frame.parts.push(this.readLeaf(frame.item.origin,/** @type {string} */(frame.item.production.elided)));continue;}
        let current=frame.item,context=frame.context;
        for(let index=frame.proof.links.length-1;index>=0;index--){
          const link=frame.proof.links[index];
          if((current.slotOriginal??current)!==(this.restorationForest?.plain.get(link.item)??link.item))return null;
          this.countOf(current,context);
          const admitted=this.admission?.mask(current,this.contextKey(context));
          const edges=current.edges;
          const number=this.restorationForest?.indices.get(link.item)?.[link.index]??link.index;
          if(!edges[number]||(this.admission?.forest?.rawIndices.get(edges[number])??number)!==number||admitted&&!admitted.has(number))return null;
          const edge=edges[number];
          if(edge.kind==='scan')frame.parts.push(this.readLeaf(edge.token,edge.terminal,edge.previous.unitFace));
          else if(edge.kind==='complete'){
            if(!link.child)return null;
            if(edge.child.production.erased){
              const group=this.erasures.groups(edges,admitted,child=>this.countOf(child,this.contextBelow({item:current,context},child)).all>0).find(group=>group.indices.includes(number));
              if(!group)return null;
              const children=group.indices.map(index=>/** @type {CompletionEdge} */(edges[index]).child);
              const parent={item:current,context};
              const seq=this.erasedChoice(children,child=>this.candidatePair(child,this.contextBelow(parent,child)));
              if(!seq)return null;
              frame.parts.push(seq);
            }else frame.parts.push({proof:link.child,item:edge.child,context:this.contextBelow({item:current,context},edge.child),parts:null,result:null});
          }else return null;
          context=this.contextBelow({item:current,context},edge.previous);current=edge.previous;
        }
        frame.parts.reverse();
        for(const part of frame.parts.slice().reverse())if('proof'in part)stack.push(part);
        continue;
      }
      let seq=EMPTY;
      for(const part of frame.parts){
        const next='proof'in part?part.result:part;
        if(!next)return null;
        seq=concat(seq,next);
      }
      const close = this.closeLeaf(frame.item);
      const complete = concat(seq, close);
      frame.result = frame.item.silentChoice50 ? { ...close, interior: complete } : complete;
      stack.pop();
    }
    return root.result;
  }

  /**
   * T-first best class other than the admitted witness (§7.10). An outside
   * difference changes a root or one edge on its coherent proof. Shared
   * candidate summaries supply that edge's prefixes and children. Erased
   * interiors supply only their class representatives.
   * @param {Rope} witness @returns {Rope|null}
   */
  firstCompetitor(witness){
    /** @type {Rope|null} */ let best=null;
    const offer=(/** @type {Rope} */ seq)=>{
      if(firstDifference(seq,witness,false)===null)return;
      if(best===null||totalOrder(seq,best,'none')<0)best=seq;
    };
    for(const indices of this.erasures.roots(this.bestRoots)){
      const items=indices.map(index=>this.bestRoots[index]),item=items[0];
      if(item.production.erased){
        if(this.witnessRoot?.production.erased&&this.erasures.key(item)===this.erasures.key(this.witnessRoot))continue;
        const seq=this.erasedChoice(items,child=>this.candidatePair(child));if(seq)offer(seq);
      }else if(item!==this.witnessRoot)for(const entry of this.full(item))offer(entry.seq);
    }
    if(!this.witnessTree)return best;
    this.witnessTree.before=EMPTY;this.witnessTree.after=EMPTY;
    const stack=[this.witnessTree];
    while(stack.length){
      const frame=/** @type {WitnessFrame} */(stack.pop()),parts=frame.parts??[],before=frame.before??EMPTY;
      if (frame.item.silentChoice50) {
        const candidate = this.silentCandidate(frame.item);
        for (const seq of [candidate.seq, ...candidate.alts]) offer(concat(before, concat(seq, frame.after ?? EMPTY)));
        continue;
      }
      /** @type {Rope[]} */ const suffix=new Array(parts.length+1);
      suffix[parts.length]=concat(this.closeLeaf(frame.item),frame.after??EMPTY);
      for(let index=parts.length-1;index>=0;index--){
        const part=parts[index],seq='proof'in part?part.result:part;
        if(!seq)throw new Error('A witness frame requires a completed representative.');
        suffix[index]=concat(seq,suffix[index+1]);
      }
      let current=frame.item,context=frame.context;
      for(let index=frame.proof.links.length-1;index>=0;index--){
        const link=frame.proof.links[index],edges=current.edges;
        const number=this.restorationForest?.indices.get(link.item)?.[link.index]??link.index;
        const admitted=this.admission?.mask(current,this.contextKey(context));
        const kept=this.profiles?this.summaryAt(current,this.contextKey(context)).ordinary.kept:null;
        for(const group of this.erasures.groups(edges,admitted,child=>this.countOf(child,this.contextBelow({item:current,context},child)).all>0)){
          if(group.indices.includes(number)||kept&&!group.indices.some(index=>kept.has(index)))continue;
          const edge=edges[group.indices[0]],parent={item:current,context};
          if(edge.kind!=='scan'&&edge.kind!=='complete')continue;
          const prefixes=this.candidatePair(edge.previous,this.contextBelow(parent,edge.previous)).ordinary;
          /** @type {Rope[]} */ let children;
          if(edge.kind==='scan')children=[this.readLeaf(edge.token,edge.terminal,edge.previous.unitFace)];
          else if(group.erased){
            const items=group.indices.map(index=>/** @type {CompletionEdge} */(edges[index]).child);
            const seq=this.erasedChoice(items,child=>this.candidatePair(child,this.contextBelow(parent,child)));
            children=seq?[seq]:[];
          }else children=this.candidatePair(edge.child,this.contextBelow(parent,edge.child)).ordinary.map(entry=>
            edge.child.silentChoice50 ? entry.seq : concat(entry.seq,this.closeLeaf(edge.child)));
          for(const prefix of prefixes)for(const child of children)offer(concat(before,concat(concat(prefix.seq,child),suffix[index+1])));
        }
        const edge=/** @type {Extract<import('./types.js').Edge,{previous:Item}>} */(edges[number]);
        context=this.contextBelow({item:current,context},edge.previous);current=edge.previous;
      }
      let prefix=before;
      for(let index=0;index<parts.length;index++){
        const part=parts[index];
        if('proof'in part){part.before=prefix;part.after=suffix[index+1];stack.push(part);prefix=concat(prefix,/** @type {Rope} */(part.result));}
        else prefix=concat(prefix,part);
      }
    }
    return best;
  }

  // Computes `combine(item, dependency)` for an item after every item it
  // depends on, with an explicit stack rather than recursion, since a
  // left-recursive rule over a long text nests as deep as the text is long.
  //
  // A derivation is cyclic when a constituent has, below it, one of the same
  // rule over the same span (engine §4). Spans only grow going up, so what
  // decides whether a derivation below an item is cyclic is the set of rules
  // of the constituents above it over exactly its own span, its context. A
  // completed item whose rule is in its context yields `cut`, and a result is
  // remembered for its item and context together. For almost every item the
  // context is empty.
  /**
   * @template T
   * @param {Item} root
   * @param {{plain: Map<Item, T>, contextual: Map<Item, Map<string, T>>}} memo
   * @param {(item: Item, dependency: (item: Item) => T, key: string) => T} combine
   *   `key` names the item's context
   * @param {T} cut the value of a dependency that would close a cycle
   * @param {((item: Item, key: string) => import("./types.js").Edge[]) | null} [edgesOf]
   *   the edges whose children `combine` reads, if not all
   * @param {TraversalContext} [initialContext]
   * @returns {T}
   */
  traverse(root, memo, combine, cut, edgesOf = null, initialContext=EMPTY_CONTEXT) {
    /** @type {(item: Item, key: string) => Item[]} */
    const dependenciesOf = (item, key) => {
      if (item.silentChoice50 && !this.rawWitness) return [];
      /** @type {Item[]} */
      const result = [];
      const edges = edgesOf ? edgesOf(item, key) : item.edges;
      for (const edge of this.admission && memo === this.counts ? [...edges, ...this.admission.dependencies(item, key)] : edges) {
        if (hooks.work) countWork(hooks.work, "traversal");
        if (edge.kind === "scan") result.push(edge.previous);
        else if (edge.kind === "complete") result.push(edge.previous, edge.child);
      }
      return result;
    };
    /** @type {(item: Item) => boolean} */
    const complete = (item) => item.dot === item.production.rhs.length;
    /** @type {(item: Item) => string} */
    const ruleKey = (item) => `\u0000${item.production.spliceOf ?? item.production.lhs}`;
    /** @type {(item: Item, key: string) => T | undefined} */
    // Almost every item is looked up with no context, so those results are
    // kept in a plain map and only the rest by context.
    const lookup = (item, key) => {
      if (key === "") return memo.plain.get(item);
      const byContext = memo.contextual.get(item);
      return byContext ? byContext.get(key) : undefined;
    };
    /** @type {(item: Item, key: string, value: T) => void} */
    const store = (item, key, value) => {
      if (hooks.work) countWork(hooks.work, "summaryContexts");
      if (key === "") {
        memo.plain.set(item, value);
        return;
      }
      let byContext = memo.contextual.get(item);
      if (!byContext) memo.contextual.set(item, (byContext = new Map()));
      byContext.set(key, value);
    };
    // The context of `item` below a frame: the frame's context and, for a
    // complete frame, its rule, if the frame spans the same, else nothing.
    // The context holds rules only (engine §6). Keyed by the items above as
    // well, the contexts of one item would differ by the path that reaches
    // it, and their number could grow exponentially. Of those rules, it
    // keeps only the ones in the item's group (see groups), since no other
    // rule can complete again over the same span below the item. Keyed by
    // every rule above, the contexts would still differ by path wherever
    // two rules lead to the same one.
    const contextBelow=(/** @type {Frame} */ frame,/** @type {Item} */ item)=>this.contextBelow(frame,item);
    const contextKey=(/** @type {TraversalContext} */ context)=>this.contextKey(context);
    /**
     * @typedef {object} Frame
     * @property {Item} item
     * @property {TraversalContext} context
     * @property {Map<Item, T>} results
     * @property {boolean} started
     * @property {string} [key]
     * @property {Item[]} [pending]
     */
    /** @type {Frame[]} */
    const stack = [{ item: root, context: initialContext, results: new Map(), started: false }];
    /** @type {T} */
    let answer = cut;
    /** @type {(value: T) => void} */
    const deliver = (value) => {
      const done = /** @type {Frame} */ (stack.pop());
      if (stack.length === 0) answer = value;
      else stack[stack.length - 1].results.set(done.item, value);
    };
    // Each step of a frame, edge, dependency and rule of a context counts
    // before it is read, so that a walk of what was already done for each
    // new item fails its budget.
    while (stack.length > 0) {
      if (hooks.work) countWork(hooks.work, "traversal");
      const frame = stack[stack.length - 1];
      if (!frame.started) {
        if (complete(frame.item) && frame.context.has(ruleKey(frame.item))) {
          deliver(cut);
          continue;
        }
        frame.key = contextKey(frame.context);
        const known = lookup(frame.item, frame.key);
        if (known !== undefined) {
          deliver(known);
          continue;
        }
        frame.pending = dependenciesOf(frame.item, frame.key);
        frame.started = true;
      }
      let pushed = false;
      const pending = /** @type {Item[]} */ (frame.pending);
      for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
        if (hooks.work) countWork(hooks.work, "traversal");
        if (frame.results.has(next)) continue;
        stack.push({ item: next, context: contextBelow(frame, next), results: new Map(), started: false });
        pushed = true;
        break;
      }
      if (pushed) continue;
      const value = combine(frame.item, (item) => /** @type {T} */ (frame.results.get(item)), /** @type {string} */ (frame.key));
      store(frame.item, /** @type {string} */ (frame.key), value);
      deliver(value);
    }
    return answer;
  }

  // Groups the rules of the forest below the roots for the cycle context.
  // The graph has an arc from a rule to another when an item of the first
  // has a completed child of the second over the same span. A rule above an
  // item over its span can complete again below it only if the two rules
  // reach each other in this graph, that is, are in one strongly connected
  // group. So a context needs only the rules of its item's group, and an
  // item whose rule cannot reach itself has none. Each item, edge, rule
  // and arc counts before it is read, so that a search of the arcs found
  // so far for each new one fails its budget.
  /**
   * @param {Item[]} roots
   */
  groupRules(roots) {
    /** @type {Map<string, Set<string>>} */
    const arcs = new Map();
    /** @type {Set<Item>} */
    const seen = new Set();
    const pending = [...roots];
    for (let item = pending.pop(); item !== undefined; item = pending.pop()) {
      if (hooks.work) countWork(hooks.work, "groups");
      if (seen.has(item)) continue;
      seen.add(item);
      if (!this.configured && (this.space.steps.length || (item.production.error || item.production.erased)) && !this.profileProductions.has(item.production)) {
        this.profileProductions.add(item.production);
        if (item.production.error || item.production.erased) this.profiles=true;
        if (!item.production.helper && this.space.possible({name:item.production.lhs})) this.profiles = true;
        if (isElided(item) && this.space.possible({terminal:item.production.elided,tags:new Set([item.production.elided,'_Elided']),value:''})) this.profiles = true;
        for (const symbol of item.production.rhs) if (symbol.terminal && this.space.possible({terminal:symbol.name})) this.profiles = true;
      }
      for (const edge of item.edges) {
        if (hooks.work) countWork(hooks.work, "groups");
        if (edge.kind === "seed" || edge.kind === "restore") continue;
        pending.push(edge.previous);
        if (edge.kind !== "complete") continue;
        pending.push(edge.child);
        if (!this.sameSpan(edge.child, item)) continue;
        let targets = arcs.get(item.production.spliceOf ?? item.production.lhs);
        if (!targets) arcs.set(item.production.spliceOf ?? item.production.lhs, (targets = new Set()));
        targets.add(edge.child.production.spliceOf ?? edge.child.production.lhs);
      }
    }
    // Tarjan's algorithm, with an explicit stack.
    /** @type {Map<string, number>} */
    const index = new Map();
    /** @type {Map<string, number>} */
    const low = new Map();
    /** @type {string[]} */
    const open = [];
    /** @type {Set<string>} */
    const onOpen = new Set();
    const groups = this.ruleGroups;
    groups.clear();
    let next = 0;
    let found = 0;
    for (const start of arcs.keys()) {
      if (hooks.work) countWork(hooks.work, "groups");
      if (index.has(start)) continue;
      /** @type {{rule: string, targets: Iterator<string>}[]} */
      const frames = [];
      /** @type {(rule: string) => void} */
      const enter = (rule) => {
        index.set(rule, next);
        low.set(rule, next);
        next++;
        open.push(rule);
        onOpen.add(rule);
        frames.push({ rule, targets: (arcs.get(rule) || new Set()).values() });
      };
      enter(start);
      while (frames.length > 0) {
        if (hooks.work) countWork(hooks.work, "groups");
        const frame = frames[frames.length - 1];
        const step = frame.targets.next();
        if (!step.done) {
          const target = step.value;
          if (!index.has(target)) enter(target);
          else if (onOpen.has(target)) low.set(frame.rule, Math.min(/** @type {number} */ (low.get(frame.rule)), /** @type {number} */ (index.get(target))));
          continue;
        }
        frames.pop();
        if (frames.length > 0) {
          const parent = frames[frames.length - 1].rule;
          low.set(parent, Math.min(/** @type {number} */ (low.get(parent)), /** @type {number} */ (low.get(frame.rule))));
        }
        if (low.get(frame.rule) === index.get(frame.rule)) {
          /** @type {string[]} */
          const members = [];
          for (;;) {
            if (hooks.work) countWork(hooks.work, "groups");
            const member = /** @type {string} */ (open.pop());
            onOpen.delete(member);
            members.push(member);
            if (member === frame.rule) break;
          }
          // A group of one rule without an arc to itself has no cycle.
          if (members.length > 1 || (arcs.get(frame.rule) || new Set()).has(frame.rule)) {
            for (const member of members) groups.set(member, found);
            found++;
          }
        }
      }
    }
  }

  /** @param {Candidate[]} candidates @returns {Candidate} */
  displayCandidates(candidates) {
    const ordered = candidates.slice().sort((left, right) => totalOrder(left.seq, right.seq, this.lean));
    let main = ordered[0];
    for (let index = 1; index < ordered.length; index++) {
      const other = ordered[index];
      const difference = firstDifference(main.seq, other.seq, true);
      const at = difference ? difference.index : Infinity;
      main = this.offer(main, other.seq, at);
      for (const alt of other.alts) main = this.offer(main, alt, lesser(other.at, at));
    }
    return main;
  }

  // Ranks the derivations of the root items: the verdict, the first
  // reading, and for a tie the second reading, the tied derivation that
  // diverges from the first earliest, and the witness.
  /**
   * @param {Item[]} roots
   * @param {import("./unit-ranking.js").UnitResolution} [resolution] lexical edges for one ranking of producer roots
   * @returns {Ranking | null} null when every derivation is cyclic
   */
  rank(roots, resolution) {
    const restoration=this.restorationForest;
    if(restoration) {
      roots=[...new Set(roots.map(item=>restoration.plain.get(item)??item))];
      if(this.marks)this.marks=restoration.projectMarks(this.marks);
    }
    const forest = this.admission?.forest;
    if (forest) roots = roots.map(item => /** @type {Item} */ (forest.plain.get(item)));
    if (resolution) roots = qualifyUnitRoots(roots, this.admission, resolution);
    this.rankingRoots=roots;
    this.groupRules(this.admission ? [...roots, ...this.admission.at.keys()] : roots);
    if (this.admission) for (const root of roots) this.countOf(root);
    let count;
    let ranked = roots;
    const rootGroups=this.erasures.roots(roots);
    let tied = false;
    /** @type {Profile} */
    let profile = this.space.zero;
    /** @type {boolean | null} */
    let witnessCounted = null;
    if (this.profiles) {
      // Every complete item of `text` is an edge of one root (engine §6).
      const root = noDerivation();
      for(const indices of rootGroups){
        const item=roots[indices[0]];
        const summaries=indices.map(index=>this.profileSummary(roots[index]));
        if(item.production.erased){
          if(summaries.some(summary=>summary.canonical.total))addEdge(this.space,root,indices,1,1,this.boundaryProfile(item));
        }else{
          const summary=summaries[0].ordinary;
          if(summary.total>0)addEdge(this.space,root,indices,summary.least,summary.total,/** @type {Profile} */(summary.profile));
        }
      }
      if (this.marks !== null) {
        const marks = this.marks;
        witnessCounted = roots.some((item) => marks.has(item.slotOriginal ?? item) && (item.production.erased?this.countOf(item).member:this.countOf(item).w));
      }
      profile = /** @type {Profile} */ (root.profile);
      count = root.total;
      tied = root.least === 2;
      ranked = roots.filter((_, index) => root.kept.has(index));
    } else {
      count=0;
      for(const indices of rootGroups){
        const item=roots[indices[0]];
        const ways=item.production.erased?(indices.some(index=>this.count(roots[index])>0)?1:0):this.count(item);
        count=Math.min(2,count+ways);
      }
      // With marks, whether the count counted W(D): a root of W(D) must
      // have it (tests/README.md).
      if (this.marks !== null) {
        const marks = this.marks;
        witnessCounted = roots.some((item) => marks.has(item.slotOriginal ?? item) && (item.production.erased?this.countOf(item).member:this.countOf(item).w));
      }
    }
    /** @type {Candidate[]} */
    let kept = [];
    this.bestRoots=ranked;
    const retained=new Set(ranked);
    for(const indices of rootGroups){
      const items=indices.map(index=>roots[index]).filter(item=>retained.has(item));
      if(!items.length)continue;
      if(items[0].production.erased){
        const seq=this.erasedChoice(items,item=>this.candidatePair(item));
        if(seq)kept=this.keep(kept,{seq,alts:[],at:Infinity});
      }else for(const entry of this.full(items[0]))kept=this.keep(kept,entry);
    }
    // At the root nothing follows: candidates still undecided are tied
    // (engine §6), and T orders them.
    if (kept.length === 0) return null;
    const main = this.displayCandidates(kept);
    /** @type {import("./types.js").Verdict} */
    let verdict;
    if (count === 1) verdict = localPreference.has(main.seq) ? "resolved" : "unique";
    else if (this.profiles && this.lean === "none" ? !tied : main.alts.length === 0) verdict = "resolved";
    else verdict = "tie";
    // Without a lean, the forest of the best derivations holds a second one
    // exactly when the best count is two.
    if (this.profiles && this.lean === "none" && tied !== main.alts.length > 0) throw new Error("the best count disagrees with its forest");
    /** @type {[Action | null, Action | null] | null} */
    let witness = null;
    const second = verdict === "tie"
      ? main.alts.slice().sort((left, right) => totalOrder(left, right, this.lean))[0]
      : null;
    if (second) {
      let difference = firstDifference(main.seq, second, true);
      if (!difference || !difference.left || !difference.right) difference = firstDifference(main.seq, second, false);
      witness = difference ? [difference.left, difference.right] : null;
    }
    if (this.admission && hooks.slotAdmission) hooks.slotAdmission(this.admission.stats);
    return { verdict, first: main.seq, second, witness, witnessCounted, profile,rawWitnessCounted:this.marks===null?null:roots.some(item=>this.countOf(item).member) };
  }
}

/**
 * @param {Candidate} entry
 * @param {RopeLeaf} action
 * @returns {Candidate}
 */
function extend(entry, action) {
  return { seq: concat(entry.seq, action), alts: entry.alts.map((alt) => concat(alt, action)), at: entry.at };
}

// Whether the T-order of two sequences is settled whatever follows: they
// differ at a visible action both have, or, visibly equal, at an action of
// all both have.
/**
 * @param {Rope} left
 * @param {Rope} right
 * @returns {boolean}
 */
function orderSettled(left, right) {
  const shown = firstDifference(left, right, true);
  if (shown) return Boolean(shown.left && shown.right);
  const all = firstDifference(left, right, false);
  return all === null || Boolean(all.left && all.right);
}

/**
 * @param {Rope} left
 * @param {Rope} right
 * @param {Lean} lean
 * @returns {boolean}
 */
function isTie(left, right, lean) {
  const { order, settled } = comparison(left, right, lean);
  return order === 0 && settled;
}

// The raw derivation tree of a rope: every production closed, helpers and
// all, with its children in order.
/**
 * @param {Rope} rope
 * @returns {Derivation}
 */
export function derivationTree(rope) {
  /** @type {Derivation[]} */
  const stack = [];
  for (const action of actions(rope)) {
    if (action.kind === "read") {
      stack.push({ read: action, start: action.token, end: action.unit?.end ?? action.token + 1 });
    } else {
      // A restoration closes its empty production over the one token that
      // it read (engine §7.4).
      const arity = action.item.restores ? 1 : action.item.production.rhs.length;
      const children = stack.splice(stack.length - arity, arity);
      stack.push({ item: action.item, production: action.item.production, children, start: action.item.origin, end: action.item.end });
    }
  }
  return stack[stack.length - 1];
}

// Under `late(c)` and `early(c)`, a derivation's occurrences of `c` as the
// sequence of their starting positions, in text order (engine §6). The
// occurrences of an edge's children are those of the item before it and
// then those of the child, so the sequence of an edge is the two
// concatenated, and sequences built on one prefix share it. The elision
// vector of `late(elision)` is one such sequence.
// Each node knows its size and its first and last positions. A node whose
// first and last positions are equal is a run: all its elisions stand at one
// position. A comparison takes a run whole, so it never walks a run's
// elisions one by one, however many a shared sequence holds.
/**
 * @typedef {ElisionNode | {size: 0}} ElisionSeq
 */

/**
 * A sequence that holds at least one elision: one elision, or two
 * sequences joined.
 * @typedef {{size: Count, first: number, last: number, left?: ElisionSeq, right?: ElisionSeq}} ElisionNode
 */

/**
 * An item's derivations in one context under profiles: the greatest
 * profile and the number of derivations that attain it, the number of
 * best-measure derivations, both capped at two, and the indices of edges that attain
 * the greatest profile.
 * @typedef {object} ElisionSummary
 * @property {Profile | null} profile null when there is no derivation
 * @property {number} least
 * @property {number} total
 * @property {Set<number>} kept
 */

/** @type {ElisionSeq} */
const NO_ELISIONS = { size: 0 };

/** @returns {ElisionSummary} */
function noDerivation() {
  return { profile: null, least: 0, total: 0, kept: new Set() };
}

/**
 * @param {ElisionSeq} left
 * @param {ElisionSeq} right
 * @returns {ElisionSeq}
 */
function concatElisions(left, right) {
  if (!("first" in left)) return right;
  if (!("first" in right)) return left;
  return { left, right, size: addCount(left.size, right.size), first: left.first, last: right.last };
}

// Adds an edge's derivations to a summary. The total counts edges with
// the best measure. The least count and the kept edges count only the
// edges that attain the greatest profile.
/**
 * @param {Profiles} space
 * @param {ElisionSummary} summary
 * @param {number[]} indices
 * @param {number} least
 * @param {number} total
 * @param {Profile} profile
 */
function addEdge(space, summary, indices, least, total, profile) {
  const measureOrder=summary.profile===null?-1:compareMeasure(profile,summary.profile);
  if(measureOrder<0)summary.total=total;
  else if(measureOrder===0)summary.total=Math.min(2,summary.total+total);
  const order = summary.profile === null ? -1 : space.compare(profile, summary.profile);
  if (order < 0) {
    summary.profile = profile;
    summary.least = least;
    summary.kept = new Set(indices);
  } else if (order === 0) {
    summary.least = Math.min(2, summary.least + least);
    for(const index of indices)summary.kept.add(index);
  }
}

// -1 when the left vector is less, 1 when the right one is, 0 when they are
// equal. Two sequences of positions compare at their first difference. The
// one that elides at the earlier position has the greater count there, so
// the later position is less. A sequence that ends first has fewer
// elisions after the shared part, so it is less. The comparison goes run by
// run, and counts what it has taken of the run at the front of each side.
/**
 * @param {ElisionSeq} left
 * @param {ElisionSeq} right
 * @returns {number}
 */
export function compareElisions(left, right) {
  /** @type {ElisionCursor} */
  const a = { stack: [left], taken: 0 };
  /** @type {ElisionCursor} */
  const b = { stack: [right], taken: 0 };
  for (;;) {
    const x = elisionFront(a);
    const y = elisionFront(b);
    if (x === null || y === null) return x === null ? (y === null ? 0 : -1) : 1;
    // A part that both share, at the same point, is equal.
    if (x === y && !(a.taken < b.taken) && !(a.taken > b.taken)) {
      dropFront(a);
      dropFront(b);
      continue;
    }
    const xRun = x.first === x.last;
    const yRun = y.first === y.last;
    if (!xRun || !yRun) {
      // Descend the larger side first, so that a part both share is met at
      // the front of both. Only a node that is no run is descended, and
      // nothing of it has been taken.
      if (!xRun && (yRun || !(x.size < y.size))) descendFront(a, x);
      if (!yRun && (xRun || !(y.size < x.size))) descendFront(b, y);
      continue;
    }
    if (x.first !== y.first) return x.first > y.first ? -1 : 1;
    const xLeft = subtract(x.size, a.taken);
    const yLeft = subtract(y.size, b.taken);
    if (xLeft < yLeft) {
      dropFront(a);
      b.taken = addCount(b.taken, xLeft);
    } else if (yLeft < xLeft) {
      dropFront(b);
      a.taken = addCount(a.taken, yLeft);
    } else {
      dropFront(a);
      dropFront(b);
    }
  }
}

/**
 * A walk over an elision sequence: the nodes still to take, and how much of
 * the run at the front it has taken.
 * @typedef {{stack: ElisionSeq[], taken: Count}} ElisionCursor
 */

/**
 * The node at the front of a walk, or null at its end.
 * @param {ElisionCursor} cursor
 * @returns {ElisionNode | null}
 */
function elisionFront(cursor) {
  while (cursor.stack.length > 0) {
    const node = cursor.stack[cursor.stack.length - 1];
    if ("first" in node) return node;
    cursor.stack.pop();
  }
  return null;
}

/** @param {ElisionCursor} cursor */
function dropFront(cursor) {
  cursor.stack.pop();
  cursor.taken = 0;
}

/**
 * @param {ElisionCursor} cursor
 * @param {ElisionNode} node
 */
function descendFront(cursor, node) {
  cursor.stack.pop();
  cursor.stack.push(/** @type {ElisionSeq} */ (node.right), /** @type {ElisionSeq} */ (node.left));
}

/**
 * Whether a completed item is an elided terminator: the empty production
 * of an elidable optional's helper (engine §4).
 * @param {Item} item
 * @returns {boolean}
 */
function isElided(item) {
  return item.production.helper && item.production.elided !== null && item.production.rhs.length === 0;
}

// Exposed for the property test, which checks the ranking against an
// enumeration of every derivation.
export const internals = { actions, firstDifference, totalOrder, decide, visible, concat, leaf, concatElisions };

/** @typedef {[number, number, Count][]} SpanVector */
/**
 * One component of a profile: the counts of one key step's pattern over
 * the spans, the sum of the counts, or the sequence of the starting
 * positions (engine §6).
 * @typedef {SpanVector | Count | ElisionSeq} Component
 */
/**
 * A derivation's measure followed by its grammar-key components (engine §6).
 * @typedef {[Count,Count,Count,...Component[]]} Profile
 */

/**
 * The profiles of one ranking: how the key steps of its directive count
 * occurrences, add profiles and compare them (engine §6).
 */
export class Profiles {
  /** @param {KeyStep[]} steps */
  constructor(steps) {
    this.steps = steps;
    /** @type {any} */ this.tokens = null;
    /** @type {import("./patterns.js").TerminalResolution50|null} */ this.resolveTerminal50 = null;
    /** @type {any} */ this.interner = null;
    /** @type {Map<string,boolean>} */ this.matches = new Map();
    /** @type {WeakMap<object,number>} */ this.tagIds = new WeakMap();
    this.nextTag = 0;
    this.valueTests=steps.map(step=>hasPatternValue(step.pattern));
    /** @internal */ this.structuralTests = steps.map(step=>hasPathStep(step.pattern) || rankingChildren(step.pattern));
    /** @internal @type {import("./earley.js").ParseContext|null} */ this.context = null;
    /** @type {import("./patterns.js").PatternMachine|null} */ this.patterns = null;
    /** @type {Map<string,string>|null} */ this.spanValues=this.valueTests.some(Boolean) ? new Map() : null;
    /** @type {Map<string,number>} */ this.tagKeys = new Map();
    /** @type {Profile} */
    this.zero = [0,0,0,...steps.map((step) => step.step === "leftmost-longest" ? [] : step.step === "fewest" || step.step === "most" ? 0 : NO_ELISIONS)];
    /** @type {Measures|null} */ this.measures=null;
    /** @type {Map<number, ElisionSeq>} */
    this.leaves = new Map();
  }

  /** @param {any} node @returns {boolean} */
  possible(node) {
    return this.steps.some(step=>possibleNodeMatch(step.pattern,node,this.resolveTerminal50)!==false);
  }

  /**
   * @param {any} node @param {number} p @param {number} q
   * @param {import("./patterns.js").PatternMachine|null} [patterns]
   * @returns {Profile}
   */
  occurrence(node,p,q,patterns=this.patterns) {
    let tagId=this.tagIds.get(node.tags);
    if (tagId === undefined) {
      if (this.interner) tagId=this.interner.intern(node.tags);
      else {
        const key=JSON.stringify([...node.tags].sort());
        tagId=this.tagKeys.get(key);
        if(tagId === undefined) {tagId=this.nextTag++;this.tagKeys.set(key,tagId);}
      }
      this.tagIds.set(node.tags,/** @type {number} */ (tagId));
    }
    let profile=null;
    if(node.name && this.spanValues) {
      const key=`${p}/${q}`;
      let value=this.spanValues.get(key);
      if(value===undefined) {value=this.tokens.slice(p,q).map((/** @type {any} */ token)=>token.value).join("");this.spanValues.set(key,/** @type {string} */ (value));}
      node={...node,value};
    }
    this.steps.forEach((step,index)=>{
      const machine = this.structuralTests[index] ? this.context?.patterns ?? patterns : null;
      const structure = machine && (node.structure ?? machine.node(null,machine.empty,node));
      const key=JSON.stringify([index,node.name??null,node.terminal??null,node.unitKey??null,tagId,this.valueTests[index]?node.value??null:null,structure]);
      let match=this.matches.get(key);
      if (match === undefined) {
        match=machine ? machine.matches(/** @type {number} */ (structure),step.pattern)
          : localNodeMatches(step.pattern,node.name??null,node.tags,node.terminal?node:null,node.value,this.resolveTerminal50);
        this.matches.set(key,match);
      }
      if (match && (p<q || step.step!=='leftmost-longest')) {
        profile ??= this.zero.slice();
        profile[index+3]=this.one(index,p,q);
      }
    });
    return profile ?? this.zero;
  }

  /**
   * One occurrence in the component of a step. An empty span counts
   * nothing under `leftmost-longest`.
   * @param {number} index
   * @param {number} p
   * @param {number} q
   * @returns {Component}
   */
  one(index, p, q) {
    switch (this.steps[index].step) {
      case "leftmost-longest": return p < q ? [[p, q, 1]] : [];
      case "fewest": case "most": return 1;
      default: return this.leaf(p);
    }
  }

  /**
   * The one sequence of a single occurrence at a position.
   * @param {number} at
   * @returns {ElisionSeq}
   */
  leaf(at) {
    let found = this.leaves.get(at);
    if (!found) this.leaves.set(at, (found = { size: 1, first: at, last: at }));
    return found;
  }

  /**
   * Adds profiles component by component. The positions of `left` precede
   * those of `right`.
   * @param {Profile} left
   * @param {Profile} right
   * @returns {Profile}
   */
  sum(left, right) {
    if (left === this.zero) return right;
    if (right === this.zero) return left;
    return /** @type {Profile} */(left.map((component, index) => {
      const other = right[index];
      if (index<3) return addCount(/** @type {Count} */ (component),/** @type {Count} */ (other));
      switch (this.steps[index-3].step) {
        case "leftmost-longest": return sumSpans(/** @type {SpanVector} */ (component), /** @type {SpanVector} */ (other));
        case "fewest": case "most": return addCount(/** @type {Count} */ (component), /** @type {Count} */ (other));
        default: return concatElisions(/** @type {ElisionSeq} */ (component), /** @type {ElisionSeq} */ (other));
      }
    }));
  }

  /**
   * Compares two profiles step by step. A negative result means that the
   * left profile is the greater, so the left derivation wins (engine §6).
   * @param {Profile} left
   * @param {Profile} right
   * @returns {number}
   */
  compare(left, right) {
    if (left === right) return 0;
    const measureOrder=compareMeasure(left,right);
    if(measureOrder)return measureOrder;
    for (let index = 0; index < this.steps.length; index++) {
      const a = left[index+3];
      const b = right[index+3];
      let order = 0;
      switch (this.steps[index].step) {
        case "leftmost-longest": order = compareSpans(/** @type {SpanVector} */ (a), /** @type {SpanVector} */ (b)); break;
        case "fewest": order = a < b ? -1 : a > b ? 1 : 0; break;
        case "most": order = a > b ? -1 : a < b ? 1 : 0; break;
        case "late": order = compareElisions(/** @type {ElisionSeq} */ (a), /** @type {ElisionSeq} */ (b)); break;
        case "early": order = -compareElisions(/** @type {ElisionSeq} */ (a), /** @type {ElisionSeq} */ (b)); break;
      }
      if (order !== 0) return order;
    }
    return 0;
  }

  /** @param {Profile} profile @param {import("./measures.js").Measure} measure @returns {Profile} */
  charge(profile,measure){
    if(measure===ZERO_MEASURE)return profile;
    const result=/** @type {Profile} */(profile.slice());
    for(let index=0;index<3;index++)result[index]=addCount(/** @type {Count} */(result[index]),measure[index]);
    return result;
  }

  /**
   * Counts every completed nonempty occurrence in a chosen derivation,
   * and no elision (engine §7).
   * @param {Derivation} root
   * @param {any} [tokens]
   * @returns {Profile}
   * @param {import("./patterns.js").PatternMachine|null} [patterns]
   */
  derivationProfile(root, tokens=this.tokens, patterns=this.patterns) {
    let profile=this.zero;
    const measures=this.measures && this.measures.sources.tokens===tokens?this.measures:new Measures(tokens);
    const pending=[root];
    for (let node=pending.pop();node;node=pending.pop()) {
      if (!("read" in node) && (node.production.erased || node.production.silent)){
        if(!node.production.emptyExport&&!node.production.helper&&node.start<node.end)profile=this.sum(profile,this.occurrence({name:node.production.lhs,tags:this.interner?.get(node.item.tagId)??new Set(),structure:node.item.structure},node.start,node.end));
        continue;
      }
      if (!("read" in node) && node.production.error) profile=this.charge(profile,measures.own(node.start,node.end));
      if (node.start >= node.end) continue;
      if ('read' in node) {
        profile=this.charge(profile,measures.carried[node.start]);
        const token=tokens?.[node.start];
        if(token) profile=this.sum(profile,this.occurrence({terminal:node.read.terminal,tags:token.tags,value:token.value},node.start,node.end));
      } else {
        if (!node.production.helper) profile=this.sum(profile,this.occurrence({name:node.production.lhs,tags:this.interner?.get(node.item.tagId)??new Set(),structure:node.item.structure},node.start,node.end));
        for(let i=node.children.length-1;i>=0;i--) pending.push(node.children[i]);
      }
    }
    return profile;
  }
}

/**
 * Compares sparse span counts in start order and reverse end order. A
 * negative result means that the left side wins.
 * @param {SpanVector} left
 * @param {SpanVector} right
 */
function compareSpans(left,right) {
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const a = left[i];
    const b = right[i];
    if (!a) return 1;
    if (!b) return -1;
    const span = a[0] - b[0] || b[1] - a[1];
    if (span) return span;
    if (a[2] > b[2]) return -1;
    if (a[2] < b[2]) return 1;
  }
  return 0;
}

/**
 * Adds span counts without expanding repeated occurrences.
 * @param {SpanVector} left
 * @param {SpanVector} right
 * @returns {SpanVector}
 */
function sumSpans(left,right) {
  if (!left.length) return right;
  if (!right.length) return left;
  /** @type {SpanVector} */
  const result = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    const a = left[i];
    const b = right[j];
    const order = !a ? 1 : !b ? -1 : a[0] - b[0] || b[1] - a[1];
    if (order < 0) result.push(left[i++]);
    else if (order > 0) result.push(right[j++]);
    else {
      result.push([a[0], a[1], addCount(a[2], b[2])]);
      i++;
      j++;
    }
  }
  return result;
}
