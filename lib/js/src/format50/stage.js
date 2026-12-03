import { resolveDefaultUnit, unitVocabularies } from "./unit-vocabulary.js";
import { possibleUnitOffers, unitSelector } from "./unit-selectors.js";
import { ARGUMENT_SOURCE50, EXPRESSION_ARGUMENTS50, PARAMETER_READERS50, PARAMETER_TRUTHS50, templateArgumentError50, isBodyArgument, expressionArgumentMessage, FORWARDED_EXPRESSION50, argumentErrorOrigin50, argumentOperand50 } from "../template-nodes.js";
import { selectedQuerySites, copySelectedQuerySite, queryIdentity } from "../query-forms.js";
import { needsCloseObservations } from "../close-observations.js";
// One stage of a format 50 pipeline. The format 49 recognizer finds and
// ranks the derivations. This module builds the chosen tree of
// occurrences, gives each rule node its bag (engine §3.7) and publishes
// the selected nodes as tokens (engine §11).

import { selectedStructure } from "./structural-views.js";
import { bindPatternArgument, bindPatternTest } from "../template-nodes.js";
import { operandFields50 } from "./records.js";
import { copyPatternLocation, failedPatternBinding, StructuralPlanRequest } from "../pattern-shapes.js";
import { BoundaryRecords, boundaryAtoms, boundaryTargetName, copyBoundaryLocation } from "../boundary.js";
import { GencmuError, runtimeGrammarError } from "../errors.js";
import { checkDefaultNeighbor50, readNeighborOffers50, returnTakesHead50, selectedReturnSlot50, ParseContext, StructuralReads, recognize, recognizePrivate50, recognizeStrict50, recognizeReturn50, recognizeTrial50, rootItems, rejectionOf, readerFaults50, selectedCloses, followActual50 } from "../earley.js";
import { CloseObservations } from "../close-observations.js";
import { competitorSlice } from "../competitor-rejection.js";
import { Measures, ZERO_MEASURE, recordDiagnostic } from "../measures.js";
import { Ranker, rankerForChart, derivationTree, internals } from "../rank.js";
import { Stage } from "../stage.js";
import { restorationForest } from "../restoration-forest.js";
import { canCountProfiles, requiresElided } from "../ranking-patterns.js";
import { RankedAdmission } from "../ranked-admission.js";
import { Token } from "../tokens.js";
import { argumentTargets, markerTargetProblem } from "../template-nodes.js";
import { compareCodePoints, tagSet } from "../tags.js";
import { BARE, Bag, evidencedKeySet, valued, withoutNestedEvidence } from "./bag.js";
import { Evaluator, Fn, describe, Occurrence, Span, classIndex, evaluationError, forceNodeString, lateRefusal, nodeStringError } from "./evaluate.js";
import { isVisibleKey, isHiddenKey, alternativeKey, payloadTag, presentTag, argumentExpression, classifierConstant, SYMBOL_KEYS, WRITTEN, CARRIED, QUERIES_CARRIED } from "./bridge.js";
import { DOM_TRUE, DOM_FALSE, isDomConstant } from "../dom.js";

// The written form of a condition that holds nowhere, as the bridge writes it.
/** @type {WeakMap<object,{origin:any,proof:any,reading:any}>} */
const lateMarkerActuals = new WeakMap();

const HOLDS_NOWHERE = Object.freeze({ not: { op: "=", left: { string: "" }, right: { string: "" } } });
import { BODY_MARKS50, RANGE_ORIGINS50, WRITTEN_AT50, LEXICAL_ACTION50, NATIVE_FAILS, hasEmptyAlternative50, NATIVE_PREFIX, privateFact, unreadPayloadFact } from "../methods.js";
import { isRefusal, refusal } from "./refusals.js";
import { isCompoundCapture50, rankedOnlyNames } from "./validate.js";
import { evaluate, holds, settled, asSet, workingStructure, structuralRead, terminalObservation, readQueryProofs, compoundPrefix, compoundTags } from "../earley.js";
import { derivationIdentity } from "../tree-identities.js";
import { capturedNode } from "../strings.js";
import { Bridge, orderedFold, orderedImplication } from "./bridge.js";
import { checkChosenTree, setCaptureKinds } from "./oracle.js";
import { publishFaces } from "./faces.js";
import { hooks, inPhase } from "../testing.js";
import { canonicalArgument, printCall } from "./print.js";
import { templateTargetProblem50 } from "../templates.js";
import { isKeySet, keySet } from "./bag.js";
import { withConstantFailures, withRankingDeferred } from "../grammar.js";


/**
 * The ranker of a chart, configured as the format 49 stage configures it.
 * @param {any} chart
 * @param {any[]} tokens
 * @param {any[]} steps
 * @param {any} lean
 */
function rankerOf(chart, tokens, steps, lean) {
  const ranker = new Ranker(tokens, steps, lean, null);
  ranker.erasures.closes = chart.context.closes;
  ranker.restorationForest = restorationForest(chart);
  if (ranker.restorationForest) chart = ranker.restorationForest.chart;
  ranker.profiles ||= canCountProfiles(chart.context.lowered) && !(chart.context.mode === "reconstruction" &&
    !chart.context.lowered.productions.some((/** @type {any} */ p) => p.error) && steps.every(step => requiresElided(step.pattern)));
  ranker.configured = true;
  ranker.interner = chart.context.interner;
  ranker.space.interner = chart.context.interner;
  if (chart.context.unitFamilies50) ranker.space.resolveTerminal50 = key => resolveDefaultUnit(key,chart.context.unitDefault50);
  ranker.space.tokens = chart.context.recon && !chart.context.recon.raw ? chart.context.recon.observed.tokens : tokens;
  ranker.space.context = chart.context;
  if (chart.context.lowered.ranked?.groups.length) ranker.admission = new RankedAdmission(chart, chart.context.lowered.ranked);
  return ranker;
}

/** @param {any[]} values @param {Map<string,any[]>} [constants] */
function writtenNeighbors(values,constants) {
  const found = [], pending = [...values], seen = new Set();
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object" || seen.has(node)) continue;
    seen.add(node);
    if (node.method === "followed-by" || node.method === "preceded-by") found.push(node);
    else {
      for (const value of Object.values(node)) pending.push(value);
      const name = node.const ?? node.apply;
      if (name) for (const version of constants?.get(name) ?? []) pending.push(version.record.value);
    }
  }
  return found;
}

/** @param {any} production @param {any} node */
function carriedCondition50(production,node) {
  const index = CARRIED.get(node);
  if (index === undefined) return undefined;
  const tags = production.emit?.items?.[0]?.tags;
  let entry = (tags?.union ?? (tags ? [tags] : []))[index];
  while (entry?.then?.if !== undefined) entry = entry.then;
  return entry?.if;
}

/** @param {any} value @returns {any} */
function packedUnitValue(value) {
  if (value instanceof Bag) return ["bag",value.keys().slice().sort(compareCodePoints).map(key =>
    [key,value.entry(key) === BARE ? ["bare"] : packedUnitValue(value.value(key))])];
  return Array.isArray(value) ? ["list",value.map(packedUnitValue)] : value;
}

/** A value written unconditionally on the producer route.
 * @param {any} origin @param {Set<string>} features */
function fixedUnitValue(origin,features) {
  let value;
  for (const term of [origin.rule.term,origin.alternative.term]) for (const entry of term?.bag ?? []) {
    if (entry.gates.some((/** @type {any} */ gate) => features.has(gate.feature) === gate.negated)) continue;
    if (entry.kind === "splat" || entry.key === "value") value = undefined;
    if (entry.kind === "write" && entry.keys.includes("value")) value = entry.guard ? undefined : entry.value.string;
  }
  return value;
}

/** A token that a stage hands on, or a token of the origin table. */
export class Token50 {
  /**
   * @param {object} fields
   * @param {string} fields.text
   * @param {Bag} fields.props the public bag, with `value` and `image`
   * @param {[number, number]} fields.span
   * @param {[number, number]} fields.source
   * @param {Occurrence | null} [fields.node] the node that the token publishes
   * @param {string} [fields.insertedBy]
   */
  constructor({ text, props, span, source, node = null, insertedBy }) {
    this.text = text;
    this.props = props;
    this.span = span;
    this.source = source;
    this.node = node;
    if (insertedBy !== undefined) this.insertedBy = insertedBy;
    this.value = props.value("value");
    this.image = props.value("image");
  }

  /**
   * The token as the recognizer reads it: its visible keys and its value.
   * @param {(key: string, value: any) => string | null} [unread] the failure of a payload that the recognizer cannot read, by its name
   * @param {(key:string, read:()=>any)=>string} [defer] a payload marker for a selected face
   */
  recognizerToken(unread, defer) {
    const tags = new Set(this.props.keys().filter(isVisibleKey));
    tags.add(WRITTEN);
    // A recognizer test reads the keys of an input token through hidden
    // tags, as it reads those of a rule: the presence of each key, bare or
    // valued, the payload of each valued key, and the value of each string
    // or number payload (observations.js, "hidden-key", "payload-string").
    for (const key of this.props.keys()) {
      const valued = this.props.hasValue(key);
      addKeyFacts50(tags,key,valued);
      if (!valued) continue;
      if (key === "value" || key === "image") continue;
      if (defer) {
        tags.add(defer(key, () => this.props.value(key)));
        continue;
      }
      const value = this.props.value(key);
      // A payload that the recognizer cannot read gives the fact of an
      // unread payload, and a reader of it refuses there.
      const name = unread?.(key, value) ?? null;
      if (name !== null) tags.add(unreadPayloadFact(hexOfKey(key), name));
      else if (typeof value === "string" || typeof value === "number") tags.add(payloadTag(key, value));
    }
    const token = new Token(tags, this.span, this.source, this.text, this.value, this.insertedBy, this.image);
    // A query such as .error-free reads the reports that a token carries.
    const self = /** @type {any} */ (this);
    if (self.errors?.length) token.errors = self.errors;
    if (self.warnings?.length) token.warnings = self.warnings;
    return token;
  }
}

/**
 * The capture slots of an alternative: whether each capture is one node or
 * a list of nodes (engine §3.5).
 * @param {any} body
 * @returns {Map<string, "one" | "list">}
 */
export function captureKinds(body) {
  /** @type {Map<string, "one" | "list">} */
  const kinds = new Map();
  // Each route binds each name some number of times. A name bound once on
  // every route is one node. Any other name is a list.
  /**
   * @param {any} node
   * @returns {Map<string, number>}
   */
  const counts = node => {
    if (!node || typeof node !== "object") return new Map();
    if (node.capture !== undefined && node.expr) {
      /** @type {any} */
      const inner = counts(node.expr);
      inner.set(node.capture, (inner.get(node.capture) ?? 0) + 1);
      return inner;
    }
    if (node.primary) return counts(node.primary);
    if (node.seq || node.and) {
      const total = new Map();
      for (const part of node.seq ?? node.and) for (const [name, count] of counts(part)) total.set(name, (total.get(name) ?? 0) + count);
      return total;
    }
    if (node.choice || node.ranked) {
      const branches = (node.choice ?? node.ranked).map(counts);
      const names = new Set(branches.flatMap((/** @type {any} */ branch) => [...branch.keys()]));
      const total = new Map();
      for (const name of names) {
        const values = branches.map((/** @type {any} */ branch) => branch.get(name) ?? 0);
        // A condition that reads a capture of a ranked option runs in each
        // option expansion, where the capture is one node or absent
        // (engine, ranked choices). So a name bound at most once in each
        // option is one node there.
        const once = node.ranked ? values.every((/** @type {any} */ value) => value <= 1) : values.every((/** @type {any} */ value) => value === 1);
        total.set(name, once ? 1 : 2);
      }
      return total;
    }
    if (node.optional || node.repeat) {
      const total = new Map();
      // A plain optional whose captures stand only inside ranked groups has
      // a helper for each route (engine §3.2), and each route binds such a
      // capture at most once.
      const inner = node.optional && !node.repeat ? counts(node.optional) : new Map();
      const privateOnly = node.optional && !node.repeat ? rankedOnlyNames(node.optional) : new Set();
      for (const part of [node.optional ?? node.repeat, node.separator]) {
        for (const name of counts(part).keys()) total.set(name, privateOnly.has(name) && (inner.get(name) ?? 0) <= 1 ? 1 : 2);
      }
      return total;
    }
    if (node.test !== undefined) return counts(node.expr);
    return new Map();
  };
  for (const [name, count] of counts(body)) kinds.set(name, count === 1 ? "one" : "list");
  return kinds;
}

// The oracle reads the capture slots as the stage gives them.
setCaptureKinds(captureKinds);

/**
 * Whether an alternative is one plain symbol (docs/notation.md, "Rule bags").
 * @param {any} node
 */
export function isPlainSymbol(node) {
  if (node.capture !== undefined && node.expr) return isPlainSymbol(node.expr);
  if (node.choice) return node.choice.every(isPlainSymbol);
  if (node.test !== undefined) return isPlainSymbol(node.expr);
  return SYMBOL_KEYS.some(key => Object.hasOwn(node, key));
}

export class Stage50 {
  /** @internal @type {Map<string, any>} bindings of the unit declarations in the stitched stage */
  units = new Map();
  /** @internal @type {Parameters<typeof retainedOpenings>[1] | null} */
  damageRoleAt = null;
  /** @internal @type {((node:Occurrence, owner:Occurrence | null)=>any) | null} Roles of nonword intervals on the chosen proof. */
  wordRoleAt = null;

  /**
   * @param {string} name
   * @param {any} runs the bridged runs of the stage
   * @param {Map<string, any>} origins the format 50 records of each bridged alternative
   * @param {Map<string, any[]>} constants the versions of each constant of the stage
   * @param {any} makeGrammar
   */
  constructor(name, runs, origins, constants, makeGrammar) {
    this.name = name;
    this.runs = runs;
    this.origins = origins;
    /** @internal Collect failed slots only for a stage that declares a trial. */
    this.hasTrials = Array.from(origins.values()).some(origin => origin.rule?.diagnose);
    this.hasLateQualifiedNeighbors = [...origins.values()].some(({rule,alternative}) =>
      writtenNeighbors([rule?.term,alternative?.term,rule?.emit,rule?.warning,rule?.error],constants)
        .some(atom => atom.args.some((/** @type {any} */ arg) => arg.test)));
    this.constants = constants;
    this.makeGrammar = makeGrammar;
    this.publishes = constants.has("OUTPUTS");
    /** @type {Map<string, any>} the recognizer grammar for each outcome of the closed conditions */
    this.grammars = new Map();
    /** @type {any[]} */
    this.closed = [];
    /** @type {Set<string>} */
    this.latePatternChoices = new Set();
    /** @type {string[]} the origins of the constant versions that wait for the invocation */
    this.staged = [];
    /** @type {Map<string, any>} the placeholder of each of those versions, which gives its kind */
    this.placeholders = new Map();
    /** @type {any[] | undefined} the %features directives, with their documents */
    this.featureDeclarations = undefined;
    /** @type {Map<string, {failure: GencmuError | null, mask: Set<string> | null, constants?: any}>} the specialization of each input interface and gate vector */
    this.specializations = new Map();
    /** @type {Map<string, {shown: string, document?: string, at?: any}>} each early read of a value, by its name */
    this.reads50 = new Map();
    /** @type {Map<string, string>} each supplier of a value status, by its name */
    this.suppliers50 = new Map();
    /** @type {Map<string, GencmuError>} the failure of each part of a clause that the bridge did not lower, by its name */
    this.failures50 = new Map();
    /** @type {Map<string, any[]>} the values that the writes of the stage give each key whose values a recognizer test enumerates */
    this.domains50 = new Map();
    // Bridged records share subtrees, so each object is visited once.
    const seen = new WeakSet();
    /** @param {any} node */
    const visit = node => {
      if (!node || typeof node !== "object" || seen.has(node)) return;
      seen.add(node);
      if (node.closed50 !== undefined) this.closed.push(node.closed50);
      for (const value of Object.values(node)) if (value && typeof value === "object") visit(value);
    };
    for (const run of runs) {
      for (const rule of run.dom.rules) {
        visit([rule.conditions, (rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.tags)]);
        for (const use of rule.latePatterns50 ?? []) for (const [id] of use.choices ?? []) this.latePatternChoices.add(id);
      }
      for (const directive of run.dom.directives) visit(directive.conditions);
      for (const constant of run.dom.constants) {
        for (const use of constant.latePatterns50 ?? []) for (const [id] of use.choices ?? []) this.latePatternChoices.add(id);
        if (!origins.get(constant.origin50)?.staged) continue;
        this.staged.push(constant.origin50);
        this.placeholders.set(constant.origin50, constant.value);
      }
    }
    // Stitching errors belong to loading, so the grammar is built now. The
    // outcome of a closed condition does not change the stitched grammar.
    // The audit uses this build. It needs both arms of a written pattern
    // choice, because no invocation has supplied the guard's answer.
    const probe = withRankingDeferred(() => makeGrammar(this.folded((/** @type {string} */ id) =>
      this.latePatternChoices.has(id) ? undefined : true)));
    /** @type {any} the stitched grammar, which the pipeline checks for its features */
    this.probe = probe;
    // A probe that left a ranking pattern to specialization is no grammar of
    // an invocation (grammar.js, withRankingDeferred).
    if (!this.closed.length && !this.staged.length && !this.latePatternChoices.size &&
        !probe?.rankingFailures50?.length) this.grammars.set("", probe);
  }

  /** @param {ParseContext} context */
  needsNeighborPreparation(context) {
    return this.units.size > 0 || this.hasLateQualifiedNeighbors ||
      [...context.boundaries?.names.keys() ?? []].some(name => name.startsWith("unit50/"));
  }

  /**
   * Index facts read at a unit's entry. Late bag readers need these facts
   * on the same request, even when ordinary dominance never reads them.
   * @param {ParseContext} context @param {any} data
   * @param {BoundaryRecords|null} [entry] the caller's boundary table
   */
  prepareUnits(context, data, entry = null) {
    context.unitFamilies50 = this.units;
    context.unitPayloads50 = data.unitPayloads50 ??= new Map();
    const machine = context.boundaries = new BoundaryRecords(context.lowered.productions,entry);
    const neighbors = context.unitNeighbors50 = new Map();
    const physicalNeighbors = context.physicalNeighbors50 = new Map();
    const users = new Map(), sensitive = context.unitLeftSensitive = new Set();
    const defaultUnit = [...this.units].find(([,binding]) => binding.default);
    const {named,routes,capture} = unitVocabularies(context.lowered,data.grammar.unitTargets50,data.inputKeys);
    if (defaultUnit) {
      const family = defaultUnit[0], target = data.grammar.unitTargets50.get(family);
      const facts = named.get(target);
      context.unitDefault50 = {family,keys:facts?.keys ?? new Set(),open:!!facts?.open,input:data.inputKeys};
    }
    context.unitOutput50 = routes;
    context.unitCaptured50 = capture;
    if (context.patterns) context.patterns.resolveTerminal50 = name => resolveDefaultUnit(name,context.unitDefault50);
    const producers = new Set(data.grammar.unitTargets50.values());
    const pending = [...producers];
    // Keep a separate list of late reads per production. Their names do
    // not change the qualifying masks of ordinary ranked choices.
    const lateRight = new Map();
    /** @param {any} atom @param {string} path @param {any} at */
    const maskOf = (atom, path, at) => {
      let mask = 0n;
      for (const arg of atom.args) {
        const name = boundaryTargetName(arg);
        const bare = arg.terminal && resolveDefaultUnit(arg.terminal,context.unitDefault50);
        if (bare && !bare.ambiguous && !neighbors.has(name)) {
          neighbors.set(name,unitSelector(bare.family,{op:"tags",written:"",positive:new Set([arg.terminal])}));
        }
        if (arg.test && !neighbors.has(name)) {
          let subject = arg;
          while (subject.expr) subject = subject.expr;
          const family = this.units.has(subject.ref) ? subject.ref : resolveDefaultUnit(subject.ref,context.unitDefault50)?.family;
          if (family) {
            const test = data.grammar.symbolTest(arg, path, at ?? {document:path});
            const effective = family === subject.ref ? test : {op:"tags",written:"",positive:new Set([subject.ref]),inner:test};
            const selector = unitSelector(family,effective);
            if (selector) {
              if (family !== subject.ref) selector.key = subject.ref;
              neighbors.set(name,{...selector,test});
            }
          } else if (subject.wildcard || subject.ref) {
            const test = data.grammar.symbolTest(arg,path,at ?? {document:path});
            physicalNeighbors.set(name,{terminal:subject.ref,test});
          }
        }
        mask |= machine.name(name);
      }
      return mask;
    };
    for (const production of context.lowered.productions) {
      for (const symbol of production.rhs) {
        if (symbol.terminal && (this.units.has(symbol.name) || resolveDefaultUnit(symbol.name,context.unitDefault50))) sensitive.add(production.lhs);
        if (!symbol.terminal) {
          if (!users.has(symbol.name)) users.set(symbol.name, new Set());
          users.get(symbol.name).add(production.lhs);
        }
      }
      for (const atom of boundaryAtoms([production.conditions,production.rankedConditions])) {
        maskOf(atom, production.source?.document ?? "", production.source?.at);
      }
    }
    for (const name of sensitive) for (const parent of users.get(name) ?? []) sensitive.add(parent);
    for (const name of pending) for (const production of context.lowered.byLhs.get(name) ?? []) {
      for (const symbol of production.rhs) {
        if (!symbol.terminal && !producers.has(symbol.name)) {
          producers.add(symbol.name);
          pending.push(symbol.name);
        }
      }
    }
    for (const production of context.lowered.productions) {
      const lexical = producers.has(production.lhs);
      if (!lexical && !this.hasLateQualifiedNeighbors) continue;
      if (lexical) for (const atom of boundaryAtoms([production.conditions,production.rankedConditions])) {
        if (atom.method === "preceded-by") context.unitLeftNames |= maskOf(atom,production.source?.document ?? "",production.source?.at);
      }
      const source = production.logicalSource ?? production.source;
      const origin = this.writtenOrigin(production,source,data) ?? this.instanceOrigin(production,source,data);
      if (!origin) continue;
      const bridge = new Bridge(origin.dom ?? {},origin.document,this.origins,undefined,{constants:this.constants,siteOf:()=>null});
      const output = routes.get(production);
      if (output) output.value = fixedUnitValue(origin,data.features);
      const message = production.erased ? null : origin.rule.error ??
        (data.features.has(this.effectiveName(production.spliceOf ?? production.lhs,data)) ? origin.rule.warning : null);
      const reads = writtenNeighbors([origin.rule.term,origin.alternative.term,origin.rule.emit,message],this.constants);
      for (const atom of reads) {
        const bound = {...atom,args:atom.args.map((/** @type {any} */ arg) => arg.test ? bridge.target(arg) : arg)};
        const bits = maskOf(bound,origin.document,source?.at);
        if (!lexical) continue;
        if (atom.method === "preceded-by") context.unitLeftNames |= bits;
        else lateRight.set(production.id,(lateRight.get(production.id) ?? 0n) | bits);
      }
    }
    if (context.unitLeftNames) context.unitLeftNames |= machine.name(LEXICAL_ACTION50);
    /** @type {Map<string, {answer: any, faults: ReturnType<typeof readerFaults50>}>} */
    const selected = new Map();
    const active = new Map();
    context.unitTargets50 = data.grammar.unitTargets50;
    context.unitAt50 = (family, start, left, purpose, demand) => {
      const entry = JSON.stringify([family,start,context.inputStart,context.inputEnd,String(left)]);
      const key = purpose + ":" + entry;
      if (active.has(entry)) {
        const path = [...active.values(), family].join(" -> ");
        throw new GencmuError("grammar", `cyclic unit selection: ${path}`);
      }
      const known = selected.get(key);
      if (known) {
        const {faults, answer} = known;
        if (faults) demand?.(faults);
        if (answer instanceof GencmuError) throw answer;
        return answer;
      }
      active.set(entry, family);
      /** @type {ReturnType<typeof readerFaults50>} */
      let faults;
      try {
        const answer = this.selectUnit(context, data, family, start, left, lateRight, evidence => { faults = evidence; });
        selected.set(key, {answer, faults});
        return answer;
      } catch (error) {
        if (error instanceof GencmuError &&
            (error.code === "ambiguous-unit" || error.code === "unit-caller-obligation")) selected.set(key, {answer:error, faults});
        throw error;
      } finally {
        active.delete(entry);
        if (faults) demand?.(faults);
      }
    };
    context.restoreUnits50 = (restored,originalAt) => {
      restored.unitFamilies50 = context.unitFamilies50;
      restored.unitTargets50 = context.unitTargets50;
      restored.unitDefault50 = context.unitDefault50;
      restored.unitOutput50 = context.unitOutput50;
      restored.unitCaptured50 = context.unitCaptured50;
      restored.unitPayloads50 = context.unitPayloads50;
      restored.unitNeighbors50 = context.unitNeighbors50;
      restored.physicalNeighbors50 = context.physicalNeighbors50;
      restored.unitLeftNames = context.unitLeftNames;
      restored.unitLeftSensitive = context.unitLeftSensitive;
      restored.boundaries = new BoundaryRecords(restored.lowered.productions,machine);
      if (restored.patterns) restored.patterns.resolveTerminal50 = name => resolveDefaultUnit(name,restored.unitDefault50);
      restored.unitAt50 = (family,start,left,_purpose,demand) => {
        const original = restored.recon?.project[start];
        if (original === undefined || restored.synthetic?.[start]) return null;
        const unit = context.unitAt50?.(family,original,left,"restoration",source => {
          demand?.(source,(record,gap) => {
            const position = gap === original ? start : originalAt[gap - 1] + 1;
            if (position - start !== gap - original) return null;
            const target = /** @type {BoundaryRecords} */ (restored.boundaries);
            const entry = /** @type {BoundaryRecords} */ (source.context.boundaries);
            const offers = record.first | record.last, needs = record.start | record.end;
            for (const [name,bit] of entry.names) {
              if ((offers & bit) && target.names.get(name) !== bit) return "the restored boundary needs an unavailable offer";
            }
            for (const [name,literal] of entry.literalKeys) {
              if ((needs & literal.bit) && target.literalKeys.get(name)?.bit !== literal.bit) {
                return "the restored boundary needs an unavailable obligation";
              }
            }
            return position;
          });
        });
        if (!unit || unit.failed) return null;
        const end = start + unit.end - original;
        if (restored.recon?.project[end] !== unit.end) return null;
        const [from,to] = unit.core.span;
        const span = [originalAt[from],originalAt[to - 1]+1];
        return {...unit,end,core:{...unit.core,span}};
      };
    };
  }

  /**
   * Rank all ends before the terminal applies its own filter.
   * @param {ParseContext} context @param {any} data @param {string} family
   * @param {number} start @param {bigint} left @param {Map<number,bigint>} lateRight
   * @param {(faults: NonNullable<ReturnType<typeof readerFaults50>>) => void} keepFaults
   */
  selectUnit(context, data, family, start, left, lateRight, keepFaults) {
    const target = data.grammar.unitTargets50.get(family);
    if (!target) return null;
    const chart = recognize(context, target, start, context.inputEnd, true, left);
    const faults = readerFaults50(chart);
    if (faults) keepFaults(faults);
    const completed = chart.sets.flatMap(set => set?.items.filter(item =>
      item.complete && chart.rootRequest?.(item)) ?? []);
    if (!completed.length) return {failed:chart};

    const machine = /** @type {BoundaryRecords} */ (context.boundaries);
    const {steps,lean} = data.grammar.unitOrders50.get(family) ?? {steps:[],lean:"none"};
    const intern = new Map();
    /** @type {Set<number> | null} */
    let signature = null;
    /** @type {{producer:any,core:any,end:number,lexical:any,counted:boolean,last:bigint}[]} */
    const samples = [];
    let remaining = 200000;
    const charge = () => {
      if (--remaining < 0) throw refusal(new GencmuError("grammar", "the unit selection exceeds its proof limit"));
    };
    const names = [...machine.names];
    const external = names.filter(([name]) => data.grammar.rules.has(name) || context.unitNeighbors50?.has(name));
    const physicalNames = new Map();
    /** @param {number} at @returns {Set<string>} */
    const physicalOffers = at => {
      if (at < context.inputStart || at >= context.inputEnd ||
          at === start - 1 && (left & (machine.names.get(LEXICAL_ACTION50) ?? 0n))) return new Set();
      let names = physicalNames.get(at);
      if (!names) {
        names = new Set(context.tokens[at]?.tags);
        for (const offer of readNeighborOffers50(context,undefined,at,at + 1)) names.add(offer);
        physicalNames.set(at,names);
      }
      return names;
    };
    /** @param {number} at */
    const physical = at => {
      let mask = 0n;
      for (const name of physicalOffers(at)) mask |= machine.names.get(name) ?? 0n;
      return mask;
    };
    const ends = [...new Set(completed.map(root => root.end))];
    const resolutions = ends.map(gap => {
      if (gap >= context.inputEnd) return [0n];
      let required = 0n;
      // Peers can affect admission when no complete producer holds them.
      for (const item of chart.setAt(gap).items) {
        if (item.complete) required |= lateRight.get(item.production.id) ?? 0n;
        for (const lit of machine.literals.values()) {
          if (item.boundary && (item.boundary.end & lit.bit) && lit.direction === "f") required |= lit.target;
        }
      }
      const queries = external.filter(([,bit]) => bit & required);
      const units = queries.flatMap(([name,bit]) => {
        const selector = context.unitNeighbors50?.get(name);
        return selector ? [{selector,bit}] : [];
      });
      const masks = [...possibleUnitOffers(units, charge)];
      for (const [name,bit] of queries) {
        if (context.unitNeighbors50?.has(name)) continue;
        const count = masks.length;
        for (let i = 0; i < count; i++) {
          charge();
          masks.push(masks[i] | bit);
        }
      }
      return masks;
    });
    const compareBags = resolutions.some(masks => masks.length > 1);
    const choices = ends.map(() => 0);
    for (;;) {
      charge();
      const offers = new Map(ends.map((gap,i) => [gap,resolutions[i][choices[i]]]));
      const ranker = rankerOf(chart, context.tokens, steps, lean);
      ranker.configured = false;
      const ranked = ranker.rank(completed, {
        machine, left, right: gap => offers.get(gap) ?? 0n, physical, charge,
        scan: edge => {
          if (edge.kind !== "scan") return 0n;
          let mask = machine.names.get(edge.terminal) ?? 0n;
          for (const name of edge.previous.neighborOffers50 ?? []) mask |= machine.names.get(name) ?? 0n;
          return mask;
        },
      });
      const winners = new Set();
      const counted = ranked?.profile?.slice(0,3).some(count => count !== 0) ?? false;
      if (ranked && !compareBags && ranked.verdict === "tie") {
        throw new GencmuError("grammar", "the unit family " + family + " has two best readings", {code:"ambiguous-unit"});
      }
      /** @param {any} rope */
      const save = rope => {
        const lexical = this.readingData(data,chart);
        const proof = derivationTree(rope);
        const producer = this.tree(proof,lexical,context);
        const before = new Set(physicalOffers(start - 1)), after = new Set(physicalOffers(producer.span[1]));
        for (const [name,bit] of names) {
          if (left & bit) before.add(name);
          if ((offers.get(producer.span[1]) ?? 0n) & bit) after.add(name);
        }
        producer.reading.unitEdges = {before,after};
        const core = producer.primary ?? (producer.children.length === 1 ? producer.children[0] : producer);
        const actions = [...internals.actions(rope)].map(action => action.kind === "read"
          ? ["read",action.token,action.terminal]
          : ["close",action.item.production.sourceId ?? action.item.production.id,action.item.origin,action.item.end]);
        const bags = [];
        if (compareBags) {
          const pending = [producer];
          while (pending.length) {
            charge();
            const node = pending.pop();
            if (node.rule) bags.push([node.rule,packedUnitValue(node.bag())]);
            if (node.children) pending.push(...node.children);
          }
        }
        const diagnostics = compareBags ? this.diagnostics(producer,lexical,[],new Set(),true).map(entry => {
          const {code,rule,span,source} = entry.diagnostic;
          let message;
          if (writtenNeighbors([entry.written],this.constants).length) {
            try {
              message = entry.readMessage();
            } catch (error) {
              if (!(error instanceof GencmuError)) throw error;
              message = [error.kind,error.code,error.where,error.message];
            }
          }
          return [entry.kind,code,rule,span,source,message];
        }) : [];
        const key = JSON.stringify([actions,producer.span,core.span,bags,counted,diagnostics]);
        let id = intern.get(key);
        if (id === undefined) {
          intern.set(key, id = samples.length);
          samples.push({producer,core,end:producer.span[1],lexical,counted,last:"item" in proof ? proof.item.unitLast : 0n});
        }
        winners.add(id);
      };
      if (ranked) {
        if (compareBags) ranker.visitWinningProofs(save, charge);
        else save(ranked.first);
      }
      if (signature && (signature.size !== winners.size || [...signature].some(id => !winners.has(id)))) {
        throw new GencmuError("grammar", "unit selection needs a caller obligation", {code:"unit-caller-obligation"});
      }
      signature = winners;
      let pos = 0;
      for (; pos < ends.length; pos++) {
        if (++choices[pos] < resolutions[pos].length) break;
        choices[pos] = 0;
      }
      if (pos === ends.length) break;
    }
    if (!signature?.size) return {failed:chart};
    if (signature.size > 1) throw new GencmuError("grammar", "the unit family " + family + " has two best readings", {code:"ambiguous-unit"});
    const result = samples[/** @type {number} */ (signature.values().next().value)];
    if (result.core.span[0] === result.core.span[1] || result.end === start) {
      throw new GencmuError("grammar", "empty physical unit");
    }
    if (result.counted) return {failed:chart,finished:true};
    const {producer,core} = result;
    const face = new Token50({
      text:context.sourceText.slice(...core.source).join(""),
      props:producer.bag(), span:core.span, source:core.source,
    });
    const payloads = /** @type {NonNullable<ParseContext["unitPayloads50"]>} */ (context.unitPayloads50);
    const token = face.recognizerToken(undefined,(key,read) => {
      const name = `unit:${payloads.size}`;
      payloads.set(name, () => {
        const value = read();
        const failure = this.unreadPayload(key,value);
        if (failure) throw this.failures50.get(failure);
        return payloadTag(key,value);
      });
      return unreadPayloadFact(hexOfKey(key),name);
    });
    return {...result, token};
  }

  /**
   * The runs with each closed condition replaced by its truth, and each
   * constant version that waits replaced by its exact value.
   * @param {any} truth
   * @param {Map<string, any>} [literals] the recognizer literal of each version that waits, by its origin
   * @returns {any}
   */
  folded(truth, literals = new Map()) {
    if (!this.closed.length && !literals.size && !this.latePatternChoices.size) return this.runs;
    // A shared subtree gets one copy, so the copy keeps the sharing.
    const copies = new WeakMap();
    /**
     * @param {any} node
     * @returns {any}
     */
    const replace = node => {
      // The simplifier tests its shared constants by identity, so a copy
      // keeps each one as it is.
      if (!node || typeof node !== "object" || isDomConstant(node)) return node;
      if (copies.has(node)) return copies.get(node);
      /** @type {any} */
      let copy = Array.isArray(node) ? node.map(replace)
        : node.closed50 !== undefined ? this.origins.get(node.closed50)?.operand
          ? (typeof truth(node.closed50) === "object" ? truth(node.closed50) : {emptySet:true})
          : foldedPart(truth(node.closed50))
        : Object.fromEntries(Object.entries(node).map(/** @returns {any} */ ([name, value]) => [name, replace(value)]));
      if (copy?.else !== undefined && (copy.if === DOM_TRUE || copy.if === DOM_FALSE)) {
        copy = copy.if === DOM_TRUE ? copy.then : copy.else;
        copies.set(node,copy);
        return copy;
      }
      copyBoundaryLocation(node, copy);
      copyPatternLocation(node, copy);
      const reader = PARAMETER_READERS50.get(node);
      if (reader) PARAMETER_READERS50.set(copy, reader);
      const source = ARGUMENT_SOURCE50.get(node);
      if (source) ARGUMENT_SOURCE50.set(copy, source);
      const argumentTruth = PARAMETER_TRUTHS50.get(node);
      if (argumentTruth) PARAMETER_TRUTHS50.set(copy, argumentTruth);
      const at = WRITTEN_AT50.get(node);
      if (at) WRITTEN_AT50.set(copy, at);
      copySelectedQuerySite(node, copy);
      copies.set(node, copy);
      return copy;
    };
    /**
     * A condition with each folded truth taken into its connectives, as the
     * bridge folds its own constant parts. A condition that holds
     * everywhere constrains nothing, so a list of conditions drops it.
     * @param {any} node
     * @returns {any}
     */
    const fold = node => {
      if (!node || typeof node !== "object" || node === DOM_TRUE || node === DOM_FALSE) return node;
      if (node.not !== undefined) {
        const inner = fold(node.not);
        return inner === DOM_TRUE ? DOM_FALSE : inner === DOM_FALSE ? DOM_TRUE : inner === node.not ? node : { ...node, not: inner };
      }
      // The fold of the bridge, in the order of evaluation.
      for (const key of /** @type {("all" | "any")[]} */ (["all", "any"])) {
        if (Array.isArray(node[key])) return orderedFold(key, node[key].map(fold), node);
      }
      if (node.if !== undefined && node.then !== undefined && node.else === undefined) {
        const test = fold(node.if);
        const folded = orderedImplication(test, () => fold(node.then), node);
        return folded.if === node.if && folded.then === node.then ? node : folded;
      }
      return node;
    };
    /**
     * A term with the guard of each guarded part folded. A part whose guard
     * holds everywhere is the part itself, and one whose guard holds nowhere
     * is the empty set. The checks of an expanded template read only the
     * written forms of the grammar DOM, so no shared constant stays in a
     * guard.
     * @param {any} node
     * @returns {any}
     */
    const foldTerm = node => {
      if (Array.isArray(node)) return node.map(foldTerm);
      if (!node || typeof node !== "object" || isDomConstant(node)) return node;
      if (node.if !== undefined && node.then !== undefined) {
        const test = fold(node.if);
        if (test === DOM_TRUE) return foldTerm(node.then);
        if (test === DOM_FALSE) return node.else === undefined ? {emptySet:true} : foldTerm(node.else);
        const guarded = { ...node, if: test, then: foldTerm(node.then),
          ...(node.else !== undefined && {else:foldTerm(node.else)}) };
        copyBoundaryLocation(node, guarded);
        return guarded;
      }
      const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, foldTerm(value)]));
      if (Object.entries(copy).every(([key, value]) => value === node[key])) return node;
      copyBoundaryLocation(node, copy);
      copyPatternLocation(node, copy);
      const reader = PARAMETER_READERS50.get(node);
      if (reader) PARAMETER_READERS50.set(copy, reader);
      return copy;
    };
    /**
     * A list of conditions with each folded truth taken in. A condition
     * that holds everywhere is dropped. One that holds nowhere takes the
     * written form that the bridge gives such a condition, which the checks
     * of an expanded template accept.
     * @param {any} conditions
     */
    // A folded condition keeps the alternatives that admit the written one
    // (methods.js, BODY_MARKS50). A condition that holds nowhere there gets
    // its own copy of that form.
    const conditionsOf = conditions => Array.isArray(conditions)
      ? replace(conditions).map((/** @type {any} */ condition, /** @type {number} */ index) => {
        const folded = fold(condition);
        const marks = conditions[index] && typeof conditions[index] === "object" ? BODY_MARKS50.get(conditions[index]) : undefined;
        if (!marks || folded === DOM_TRUE) return folded;
        const kept = folded === DOM_FALSE ? { ...HOLDS_NOWHERE } : folded;
        BODY_MARKS50.set(kept, marks);
        return kept;
      }).filter((/** @type {any} */ condition) => condition !== DOM_TRUE)
        .map((/** @type {any} */ condition) => condition === DOM_FALSE ? HOLDS_NOWHERE : condition)
      : replace(conditions);
    /** @param {any} record */
    const withPatternChoices = record => record.latePatterns50 ? { ...record,
      latePatterns50:record.latePatterns50.filter((/** @type {any} */ use) =>
        !use.choices.some((/** @type {any} */ [id,accepts]) => typeof truth(id) === "boolean" && truth(id) !== accepts))
        .map((/** @type {any} */ use) => ({
          ...use, choices:use.choices.filter((/** @type {any} */ [id]) => typeof truth(id) !== "boolean")
        })) } : record;
    return this.runs.map((/** @type {any} */ run) => ({ ...run, dom: { ...run.dom,
      constants: run.dom.constants.map((/** @type {any} */ constant) => withPatternChoices(literals.has(constant.origin50)
        ? { ...constant, value: literals.get(constant.origin50) } : constant)),
      rules: run.dom.rules.map((/** @type {any} */ rule) => ({ ...withPatternChoices(rule), conditions: conditionsOf(rule.conditions),
        ...(rule.alternatives ? { alternatives: rule.alternatives.map((/** @type {any} */ alternative) => alternative.tags ? { ...alternative, tags: foldTerm(replace(alternative.tags)) } : alternative) } : {}) })),
      directives: run.dom.directives.map((/** @type {any} */ directive) => directive.conditions ? { ...directive, conditions: conditionsOf(directive.conditions) } : directive) } }));
  }

  /**
   * The failure of a payload of an input token that the recognizer cannot
   * read, by its name, or null: a payload that is not a string or a number,
   * or a value that the writes of the stage do not list where a test
   * enumerates the values of the key.
   * @param {string} key
   * @param {any} value
   * @returns {string | null}
   */
  unreadPayload(key, value) {
    const string = typeof value === "string" || typeof value === "number";
    const domain = this.domains50.get(key);
    if (string && (!domain || domain.includes(value))) return null;
    const name = `input:${key}:${string ? "domain" : "kind"}`;
    if (!this.failures50.has(name)) {
      this.failures50.set(name, refusal(new GencmuError("grammar", string
        ? `the format 50 recognizer cannot yet order or combine the payload ${key}, which the stage input carries with a value that the writes of the stage do not list`
        : `the format 50 recognizer cannot yet compare the payload ${key} of an input token, which is not a string or a number`)));
    }
    return name;
  }

  /**
   * The stage-local %features declarations, in their order (engine §13).
   * A declaration with conditions turns its features on where every
   * condition holds on the input span. A declaration without conditions
   * turns them on always. Returns a failed report on a conflict with a
   * feature that the caller turns off.
   * @param {any} tokens
   * @param {any} sourceText
   * @param {any} features
   * @param {any} off
   * @param {any} inputKeys
   */
  declareFeatures(tokens, sourceText, features, off, inputKeys) {
    for (const { directive, document } of this.featureDeclarations ?? []) {
      const conditions = directive.conditions50;
      let holds = true;
      if (conditions?.length) {
        try {
          const data = this.stageData(tokens, sourceText, { features, inputKeys });
          data.evaluator.deciding = true;
          const scope = { node: new Span(data, 0, tokens.length), items: [], names: new Map(), document };
          // A part with no place of its own stands at the place of the
          // directive (validate.js, withOwner50).
          holds = data.evaluator.owned(directive.at, () => conditions.every((/** @type {any} */ condition) => data.evaluator.truth(condition, scope)));
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          return { name: this.name, verdict: null, root: null, output: null, errors: [], warnings: [], input: tokens,
            error: runtimeGrammarError(error.withLocation({ stage: undefined }), this.name) };
        }
      }
      if (!holds) continue;
      for (const feature of directive.args) {
        if (off.has(feature)) {
          if (conditions?.length) {
            return { name: this.name, verdict: null, root: null, output: null, errors: [], warnings: [], input: tokens,
              error: { kind: "feature-conflict", stage: this.name, feature, message: `the ${this.name} stage requires disabled feature ${feature}` } };
          }
        } else features.add(feature);
      }
    }
    return null;
  }

  /**
   * The specialization of one invocation (docs/engine.md, "Load and specialization"):
   * the final roles of the stage, evaluated with the features and the
   * permission set of the invocation. The defaults are a function, and the
   * output mask is a key set, whose keys and the two strings the stage
   * publishes. A failure fails the stage before recognition, even on empty
   * input. The answers depend only on the features and the input keys, so
   * another invocation with the same ones reuses them.
   * @param {any} data
   */
  specialize(data) {
    const key = JSON.stringify([[...data.inputKeys].sort(compareCodePoints), [...data.features].sort(compareCodePoints)]);
    let special = this.specializations.get(key);
    if (!special) {
      /** @type {GencmuError | null} */
      let failure = null;
      /** @type {Set<string> | null} */
      let mask = null;
      try {
        this.defaultsRole(data);
        if (this.publishes) mask = this.maskKeys(data);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        failure = error;
      }
      special = { failure, mask };
      this.specializations.set(key, special);
    }
    return special;
  }

  /**
   * The written place of the final version of a constant.
   * @param {string} name
   * @returns {{document?: string, line?: number, column?: number}}
   */
  finalPlace(name) {
    const version = this.constants.get(name)?.at(-1);
    const at = version?.record.at;
    return { ...(version?.document ? { document: version.document } : {}), ...(at ? { line: at[0], column: at[1] } : {}) };
  }

  /**
   * Checks the role of the final version of $DEFAULTS: a function of a node.
   * Its result is checked where the stage applies it.
   * @param {any} data
   */
  defaultsRole(data) {
    if (!this.constants.has("DEFAULTS")) return;
    const value = data.evaluator.constantReference("DEFAULTS", null, { items: [], names: new Map() });
    if (!(value instanceof Fn)) throw new GencmuError("grammar", "$DEFAULTS must be a function of a node", this.finalPlace("DEFAULTS"));
  }

  /**
   * The recognizer grammar, with each closed condition replaced by its
   * truth for these features and this input interface, and each constant
   * version that waits replaced by its exact value.
   * @param {any} data
   * @param {any} special the specialization of the invocation
   * @param {{call:any,document:string}} [trial] a newly demanded instance
   */
  grammarFor(data, special, trial) {
    // Each constant version that the recognizer reads has its value in
    // this invocation, which the runtime evaluator computes. The answers
    // depend only on the features and the input keys of the invocation.
    const { literals, failures: constantFailures, filters, nonPatterns, key: literalKey } = /** @type {any} */ (special).constants ??= this.constantLiterals(data);
    const values = new Map();
    /** @type {Map<string, GencmuError>} the failure of each closed part, and of each part of a clause that the bridge did not lower, which the recognizer raises where it reaches the part */
    const failures = new Map(this.failures50);
    for (const id of this.closed) {
      const { closed, lowered, operand, document, owner } = this.origins.get(id);
      try {
        const scope = {items:[],names:new Map(),document};
        values.set(id, data.evaluator.owned(owner, () => {
          if (!operand) return data.evaluator.truth(closed,scope);
          const value = data.evaluator.evaluate(closed,scope);
          return typeof value === "string" ? {string:value} : {emptySet:true};
        }));
      } catch (error) {
        // A part that fails here can stand where a short circuit skips it.
        // The recognizer raises the failure where it reaches the part. A
        // part that the evaluator refuses runs in its lowered form there,
        // where it has one.
        if (!(error instanceof GencmuError)) throw error;
        const fallback = isRefusal(error) ? lowered : null;
        if (!fallback) failures.set(id, error);
        values.set(id, fallback ?? { method: NATIVE_FAILS, receiver: { string: "" }, args: [{ string: id }] });
      }
    }
    for (const id of this.latePatternChoices) {
      const { latePatternChoice, document, owner, choiceDocument, choiceConstant } = this.origins.get(id);
      if (latePatternChoice === undefined) continue;
      try {
        const scope = {items:[],names:new Map(),document:choiceDocument ?? document,constant:choiceConstant};
        values.set(id,data.evaluator.owned(owner, () => data.evaluator.truth(latePatternChoice,scope)));
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        // This choice has no definite target. Its error belongs to the
        // selected expression if publication evaluates it.
        values.set(id,null);
      }
    }
    const failed = [...constantFailures].map(([name, error]) => `${name}:${error.message}`).join("\n");
    const key = [...values.entries()].map(([id, value]) => value === true ? "1" : value === false ? "0" : this.origins.get(id)?.operand ? JSON.stringify(value) : `e${id}`).join("") + literalKey + (failed ? `\n${failed}` : "") + (trial ? JSON.stringify(trial) : "");
    if (!this.grammars.has(key)) {
      // A build of the grammar that reads a constant whose value failed
      // raises that failure (grammar.js, withConstantFailures).
      const grammar = withConstantFailures(constantFailures, () => withRankingDeferred(() => this.makeGrammar(this.folded((/** @type {any} */ id) => values.get(id), literals),trial,filters)), nonPatterns);
      // A read of a constant whose value failed, or of one whose value
      // reads it, raises the failure by its name where recognition reaches
      // the read (grammar.js, failingTest50).
      const own = /** @type {Map<string, GencmuError>} */ (grammar.constantFailures50 ?? new Map());
      grammar.failures50 = new Map([...failures, ...(grammar.pending50 ?? []), ...[...own].map(([name, error]) => /** @type {[string, GencmuError]} */ ([`$${name}`, error]))]);
      grammar.constantFailures50 = own;
      this.grammars.set(key, grammar);
    }
    return this.grammars.get(key);
  }

  /**
   * The pattern that a closed conditional of a pattern constant selects
   * for this invocation, from the patterns of its branches.
   * @param {any} choice a lowered pattern, or a test with the choices of its branches
   * @param {any} data
   * @param {string} document
   * @param {any} owner the place of the constant declaration
   * @returns {any}
   */
  chosenPattern(choice, data, document, owner) {
    while (choice.test !== undefined) {
      const test = choice.test;
      choice = data.evaluator.owned(owner, () => data.evaluator.truth(test, { items: [], names: new Map(), document })) ? choice.then : choice.else;
    }
    return choice;
  }

  /**
   * The value of each constant version that the recognizer reads through a
   * placeholder, as a literal of the form of the placeholder, for this
   * invocation. A value that fails, or that has no literal of its form,
   * keeps the placeholder, and the failure of the final version of its name
   * waits for a read of the constant (earley.js, the term of a constant).
   * @param {any} data
   * @returns {{literals: Map<string, any>, failures: Map<string, GencmuError>, filters:Map<string,import("../grammar.js").FilterConstant50>, nonPatterns:Set<string>, key: string}}
   */
  constantLiterals(data) {
    const literals = new Map();
    /** @type {Map<string, GencmuError>} */
    const failures = new Map();
    /** @type {Map<string,import("../grammar.js").FilterConstant50>} */
    const filters = new Map();
    /** @type {Set<string>} */
    const nonPatterns = new Set();
    for (const id of this.staged) {
      const { constant, document, staged, form, inputs } = this.origins.get(id);
      const placeholder = this.placeholders.get(id);
      /** @type {any} */
      let literal = null;
      /** @type {GencmuError | null} */
      let failure = null;
      const operand = /** @type {import("../grammar.js").FilterConstant50} */ ({});
      try {
        if (form === "pattern") literal = this.chosenPattern(this.origins.get(id).choice, data, document, this.origins.get(id).constant?.at);
        else {
          const value = inputs ? keySet([...data.inputKeys].filter(isVisibleKey)) : data.evaluator.constant(constant.name, staged.index, constant, { document });
          operand.description = describe(value);
          if (typeof value === "string") operand.string = value;
          if (value instanceof Bag) {
            try {
              if (isKeySet(value) && value.keys().every(isVisibleKey)) operand.keys = value.keys();
            } catch (error) {
              if (!(error instanceof GencmuError)) throw error;
              operand.maskFailure = error;
            }
          }
          if (typeof value !== "string") nonPatterns.add(constant.name);
          else nonPatterns.delete(constant.name);
          literal = literalOf(value, form, placeholder);
        }
        if (!literal) {
          failure = refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet hold the value of the constant $${constant.name} in recognition`,
            { document, ...(constant.at ? { line: constant.at[0], column: constant.at[1] } : {}) }));
        }
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        failure = error;
        if (!operand.maskFailure) operand.failure = error;
      }
      filters.set(constant.name,operand);
      literals.set(id, literal ?? placeholder);
      // A read in recognition reads the final version of the name.
      if (failure) failures.set(constant.name, failure);
      else failures.delete(constant.name);
    }
    return {literals,failures,filters,nonPatterns,key:literals.size ? JSON.stringify([[...literals],[...filters],[...nonPatterns]],
      (_key,value) => value instanceof GencmuError ? [value.description,value.where] : value) : ""};
  }

  /**
   * Read a closed bound argument within the current invocation.
   * @param {string} name @param {any} data
   */
  argumentValue(name, data) {
    const plan = data.grammar.argumentValues50.get(name);
    const { expression, reader, document, at, error, origin } = plan;
    const scope = { document, items: [], names: new Map() };
    /** @param {GencmuError} failure */
    const locate = failure => {
      if (!RANGE_ORIGINS50.has(failure)) {
        const owner = argumentErrorOrigin50(expression,failure,origin);
        if (owner) {
          const located = failure.withLocation(failure.where);
          RANGE_ORIGINS50.set(located,owner);
          return located;
        }
      }
      return failure;
    };
    if (isBodyArgument(expression, true)) throw error("a marked argument needs an expression");
    let value;
    try {
      if (reader?.kind === "truth") {
        const held = data.evaluator.owned(at, () => data.evaluator.truth(expression, scope));
        return { set: tagSet(held ? ["true"] : []) };
      }
      value = data.evaluator.owned(at, () => data.evaluator.evaluate(expression, scope));
      if (reader?.kind === "keys") {
        if (!(value instanceof Bag) || !isKeySet(value)) throw error(reader.message, reader.at);
        return { set: tagSet(value.keys().filter(isVisibleKey)) };
      }
    } catch (failure) {
      throw failure instanceof GencmuError ? locate(failure) : failure;
    }
    if (reader?.kind === "bag" && !(value instanceof Bag)) throw error(reader.message, reader.at);
    if (typeof value === "string") return { string: value };
    if (value instanceof Bag) return argumentBag50(value,locate);
    if (Array.isArray(value) && value.every(item => typeof item === "string")) return { set: tagSet(value) };
    throw error("the format 50 recognizer cannot yet hold this expression argument", reader?.at);
  }

  /**
   * Runs the stage over its input tokens.
   * @param {Token50[]} tokens
   * @param {string[]} sourceText
   * @param {any} unicode
   * @param {{features: Set<string>, inputKeys: Set<string>, elisionOnly?: boolean, stageErrors?: number}} options
   */
  run(tokens, sourceText, unicode, options) {
    const structuralReads = new StructuralReads();
    for (;;) {
      try {
        return this.runWithStructuralReads(tokens,sourceText,unicode,options,structuralReads);
      } catch (error) {
        if (!(error instanceof StructuralPlanRequest)) throw error;
      }
    }
  }

  /**
   * @param {Token50[]} tokens
   * @param {string[]} sourceText
   * @param {any} unicode
   * @param {{features: Set<string>, inputKeys: Set<string>, elisionOnly?: boolean, stageErrors?: number}} options
   * @param {StructuralReads} structuralReads
   */
  runWithStructuralReads(tokens, sourceText, unicode, options, structuralReads) {
    /** @type {any} */
    const report = { name: this.name, verdict: null, witness: null, root: null, output: null, error: null, errors: [], warnings: [] };
    /** @type {any} */
    let data;
    /** @type {any} */
    let lowered;
    /** @type {any} */
    let context;
    /** @type {ReturnType<typeof recognize>} */
    let chart;
    /** @type {ReturnType<typeof rootItems>} */
    let roots;
    let ranking;
    const recognizerTokens = tokens.map(token => token.recognizerToken((key, value) => this.unreadPayload(key, value)));
    try {
      data = this.stageData(tokens, sourceText, { ...options, unicode });
      // The phases of the stage before recognition: the static answers of
      // the invocation, then the recognizer grammar (docs/engine.md,
      // "Failure order").
      lowered = inPhase("lowering", this.name, () => {
        const special = inPhase("specialization", this.name, () => {
          const result = this.specialize(data);
          if (result.failure) throw result.failure;
          return result;
        });
        data.special = special;
        data.mask = special.mask;
        data.grammar = this.grammarFor(data, special);
        if (data.grammar.rankingFailures50.length) {
          inPhase("specialization", this.name, () => { throw data.grammar.rankingFailures50[0]; });
        }
        const lowered = classifiersFor(data.grammar.lower(options.features), data);
        const failures = data.grammar.failures50 ?? this.failures50;
        // The neighbour guards that fail where recognition reads them
        // (grammar.js, guardFailure50).
        lowered.failures50 = lowered.guardFailures50?.size ? new Map([...failures, ...lowered.guardFailures50]) : failures;
        // A read of a constant whose value failed raises that failure.
        lowered.constantFailures50 = data.grammar.constantFailures50 ?? new Map();
        lowered.argumentValue50 = (/** @type {string} */ name) => this.argumentValue(name, data);
        // The reads of values and the suppliers of their statuses, which a
        // message of a read names (earley.js, nodeValue).
        lowered.reads50 = this.reads50;
        lowered.suppliers50 = this.suppliers50;
        return lowered;
      });
      context = new ParseContext(lowered, recognizerTokens, sourceText, unicode, undefined, structuralReads);
      context.diagnose50 = this.hasTrials;
      if (this.needsNeighborPreparation(context)) {
        this.prepareUnits(context,data);
      }
      chart = inPhase("recognition", this.name, () => recognize(context, "text", 0, recognizerTokens.length));
      roots = rootItems(chart, "text");
      data.context = context;
      data.chart = chart;
      ranking = roots.length ? inPhase("recognition", this.name, () => rankerForChart(chart).rank(roots)) : null;
    } catch (error) {
      if (error instanceof GencmuError) {
        report.error = error.code === "ambiguous-unit"
          ? { kind: "ambiguous", stage: this.name, reason: "tie", message: error.message }
          : runtimeGrammarError(error.withLocation({ stage: undefined }), this.name);
        return report;
      }
      throw error;
    }
    // Publication can ask for close evidence without adding close demand
    // to the recognition context or to the elision-only check.
    data.retainCloses = !!context.closes || lowered.productions.some((/** @type {any} */ p) => p.lateClose50);
    data.closeContext = () => {
      if (!data.context.closes) {
        data.context = new ParseContext(lowered, recognizerTokens, sourceText, unicode, context.interner, structuralReads);
        if (this.needsNeighborPreparation(data.context)) this.prepareUnits(data.context,data);
        data.context.closes = new CloseObservations();
      }
      return data.context;
    };
    if (ranking === null) {
      // The recognizer spells the origin test of a head and the tests of
      // hidden keys with private facts. The expected terminals render from
      // the typed test, so a public literal stays as it is written.
      const rejection = rejectionOf(chart, publicSymbol);
      report.error = {
        kind: "rejected", stage: this.name, token: rejection.position,
        // The place of the token that could not continue, or the end of the
        // last token at the end of the input, as in format 49.
        source: rejection.position < tokens.length ? [...tokens[rejection.position].source]
          : [tokens.at(-1)?.source[1] ?? 0, tokens.at(-1)?.source[1] ?? 0],
        // A token with satellites points at the start of its core
        // (docs/notation.md, "Decorated nodes").
        ...lineAndColumn(sourceText, rejection.position < tokens.length ? coreStart(tokens[rejection.position]) : tokens.at(-1)?.source[1] ?? 0),
        expected: rejection.expected,
        ...(rejection.boundary ? { boundary: rejection.boundary } : {}),
        message: `the ${this.name} stage could not continue at token ${rejection.position}` +
          (rejection.expected.length ? `; expected ${rejection.expected.map(item => item.terminal).join(", ")}` : ""),
      };
      if (context.diagnose50) {
        const sourceOf = (/** @type {any} */ p) => {
          const source = p.logicalSource ?? p.source;
          return this.writtenOrigin(p, source, data) ?? this.instanceOrigin(p, source, data);
        };
        const sites = hasDiagnosticSite50(chart, sourceOf) ? diagnosticFrontier50(chart, sourceOf).sites : [];
        const covered = new Set();
        try {
          for (const site of sites) {
            if (covered.has(site.request)) continue;
            const {tree,reading} = this.rankDiagnosticTrial(data,site,chart.end);
            const reports = tree ? this.diagnostics(tree,reading) : [];
            if (!reports.length) continue;
            for (const ancestor of site.parentSites) covered.add(ancestor);
            (report.trialOwn ??= []).push(...reports);
          }
          report.trialOwn?.sort((/** @type {any} */ a, /** @type {any} */ b) => a.diagnostic.source[0] - b.diagnostic.source[0]);
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          report.error = trialError50(error,this.name);
        }
      }
      return report;
    }
    if (ranking.verdict === "tie") {
      report.verdict = "tie";
      const displayed = [ranking.first,ranking.second].map(rope => {
        const proof = derivationTree(/** @type {any} */ (rope));
        const reading = this.tree(proof,data,context);
        const damageEvents = new Map();
        if (this.units.size && this.damageRoleAt && "item" in proof) {
          for (const opening of retainedOpenings(proof,this.damageRoleAt)) {
            const node = data.made.get(opening.bearer);
            if (node) damageEvents.set(node,damageEvent(opening,node,data.made));
          }
        }
        return {reading,damageEvents};
      });
      report.readings = displayed.map(entry => entry.reading);
      report.witness = /** @type {any[]} */ (ranking.witness).map(wireAction);
      // A tie evaluates the messages and competitor evidence of the first
      // reading and then of the second (engine §12.1). A message that fails
      // there is a grammar error, which keeps the verdict and the witness.
      try {
        report.readingOwn = report.readings.map((/** @type {any} */ reading) => this.diagnostics(reading, data));
        if (this.units.size) for (const {reading,damageEvents} of displayed) {
          reading.wordView = this.wordView(reading,{...data,damageEvents});
        }
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        report.readingOwn = null;
        report.error = runtimeGrammarError(error.withLocation({ stage: undefined }), this.name);
        return report;
      }
      report.error = { kind: "ambiguous", stage: this.name, reason: "tie", message: `the ${this.name} stage's text has two best readings, a tie` };
      return report;
    }
    report.verdict = ranking.verdict;
    const derivation = derivationTree(ranking.first);
    if (this.damageRoleAt && "item" in derivation) {
      report.retainedOpenings = [...retainedOpenings(derivation, this.damageRoleAt)];
    }
    const root = this.tree(derivation, data, context);
    const made = data.made;
    report.root = root;
    /** @type {any[]} */
    const evaluated = [];
    let own;
    try {
      own = inPhase("messages", this.name, () => {
        data.episodeReasons = new Map();
        data.childReasons = new Map();
        data.damageEvents = new Map();
        const pending = (report.retainedOpenings ?? []).map((/** @type {any} */ opening) => ({opening,data,node:made.get(opening.bearer)}));
        const entered = new Map();
        for (const entry of pending) {
          const {opening, data:reading, node} = entry;
          const key = JSON.stringify([opening.bearer.production.lhs,opening.bearer.start,opening.role.strict,opening.role.exit]);
          let seen = entered.get(node);
          if (!seen) entered.set(node,seen = new Set());
          if (seen.has(key)) continue;
          seen.add(key);
          const episode = this.retainedTrials(opening, reading);
          (report.trials ??= []).push(...episode.trials);
          for (const child of episode.children ?? []) pending.push({opening:child,data:child.data,node,child:true});
          if (!entry.child && node) data.damageEvents.set(node,damageEvent(opening,node,made,episode.reason));
          if (!episode.reason) continue;
          if (!entry.child) data.episodeReasons.set(node, episode.reason);
          else {
            const owner = this.effectiveName(opening.bearer.production.lhs,reading);
            const reasons = data.childReasons.get(node) ?? [];
            reasons.push({...episode.reason,code:owner,rule:owner});
            data.childReasons.set(node,reasons);
          }
        }
        return this.diagnostics(root, data, evaluated);
      });
      if (this.units.size) report.wordView = this.wordView(root,data);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      // A message failure keeps the reports before it (engine §12.1).
      report.own = evaluated;
      report.error = trialError50(error,this.name);
      return report;
    }
    report.own = own;
    if (this.publishes) {
      try {
        report.output = inPhase("publication", this.name, () => this.publish(root, data));
        this.assignDiagnostics(report, root, data);
        report.outputKeys = data.outputKeys;
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        report.output = null;
        report.error = runtimeGrammarError(error.withLocation({ stage: undefined }), this.name);
        return report;
      }
    } else {
      // With no final token, the surviving reports stay on the stage
      // (engine §11.4, rule 4).
      this.assignDiagnostics(report, root, data);
    }
    // The check of elision-only runs only where no error counts at the
    // stage (engine §7.1). The errors that count are those that the result
    // reports: the stage-level errors of earlier stages, and the reports of
    // the chosen tree, own or carried, outside erased subtrees. The same
    // collection gives the reports of the result.
    const counted = (options.stageErrors ?? 0) > 0 ||
      readingCollection(root, tokens, own ?? []).some(item => item.kind === "errors");
    this.elisionOnly(report, derivation, root, context, lowered, { ...options, pendingErrors: counted });
    // A test can check the chosen tree on the real bags (oracle.js).
    if (hooks.oracle50) hooks.oracle50(checkChosenTree(root, data, this.name, this));
    return report;
  }

  /** @internal The audit has no invocation, so gates leave its default vocabulary open. */
  auditDefaultUnit50() {
    const family = [...this.units].find(([,binding]) => binding.default)?.[0];
    if (!family) return undefined;
    const grammar = this.probe;
    const input = new Set();
    const {named} = unitVocabularies(grammar.lower(new Set()),grammar.unitTargets50,input);
    const known = named.get(grammar.unitTargets50.get(family));
    const gated = [...grammar.rules.values()].some((/** @type {any} */ rule) => rule.alternatives.some((/** @type {any} */ alt) => alt.gates.length));
    return {family,keys:known?.keys ?? new Set(),open:gated || !!known?.open,input};
  }

  /** @param {Occurrence} root @param {any} data */
  wordView(root,data) {
    const words = [], events = [];
    /** @type {{node:Occurrence, owner:Occurrence | null, hidden:boolean}[]} */
    const pending = [{node:root,owner:null,hidden:false}];
    while (pending.length) {
      const {node,owner,hidden} = /** @type {typeof pending[number]} */ (pending.pop());
      const role = this.wordRoleAt?.(node,owner) ?? data.damageEvents?.get(node);
      if (role) events.push({
        kind:role.kind, owner:role.owner ?? owner, span:node.span,
        bodySpan:role.bodySpan ?? null, coreSpans:role.coreSpans ?? [], occurrence:node,
      });
      const suppressed = hidden || !!role || node.erased;
      if (!suppressed && node.kind === "token" && node.family) {
        const bag = node.bag();
        words.push({
          family:node.family,terminal:node.terminal,tags:bag.keys().filter(isVisibleKey).sort(compareCodePoints),
          value:bag.value("value") ?? "",image:bag.value("image") ?? data.sourceText.slice(...node.source).join(""),
          coreSpan:node.span,advanceSpan:node.advance,producer:node.producer,
        });
      }
      if (node.erased && !role) continue;
      for (let index = node.children.length - 1; index >= 0; index--) {
        pending.push({node:node.children[index],owner:node,hidden:suppressed});
      }
    }
    events.sort((a,b) => a.span[0] - b.span[0]);
    return {words,events,partial:false};
  }

  /**
   * Use the named ordinary arm to replay the selected request. Only a
   * reached site on its frontier can demand a diagnostic.
   * @param {any} opening @param {any} data
   * @returns {{trials:any[], reason?:any, children?:any[]}}
   */
  retainedTrials(opening, data) {
    const {role,bearer,request} = opening;
    const context = data.context;
    const sourceOf = (/** @type {any} */ production) => {
      const source = production.logicalSource ?? production.source;
      return this.writtenOrigin(production, source, data) ?? this.instanceOrigin(production, source, data);
    };
    /** @type {any[]} */
    const trials = [];
    /** @type {{position:number,sites:any[],paths:any[]}} */
    let frontier = {position:-1,sites:[],paths:[]};
    const owner = request.owner;
    const privateSite = role.ordinary;
    /** @type {ParseContext} */
    let replay = context;
    let entered = false;
    if (privateSite) {
      /** @type {any[]} */
      const continuations = [];
      let covered = false;
      try {
        const built = data.grammar.lowerReturnSite50(data.features, owner.production.lhs, privateSite.alternative, privateSite.gate);
        const entries = built?.entry;
        if (entries?.length) {
          const lowered = {...built.lowered, classifiers:context.lowered.classifiers, implications:context.lowered.implications};
          lowered.failures50 = new Map([...context.lowered.failures50, ...lowered.guardFailures50]);
          lowered.constantFailures50 = context.lowered.constantFailures50;
          lowered.reads50 = context.lowered.reads50;
          lowered.suppliers50 = context.lowered.suppliers50;
          replay = new ParseContext(lowered, context.tokens, context.sourceText, context.unicode, context.interner);
          replay.diagnose50 = true;
          replay.privateReturn50 = true;
          if (this.needsNeighborPreparation(replay)) this.prepareUnits(replay, data, context.boundaries);
          else replay.boundaries = new BoundaryRecords(lowered.productions,context.boundaries);
          // The selected occurrence fixes the owner instance and start.
          // A private entry gets its own conditions and capture layout.
          const first = recognizePrivate50(replay, owner.production.lhs, owner.start, role.exit,
            owner.production.lexicalFrame, entries, {path:privateSite.path ?? [privateSite.position],target:role.strict,at:bearer.start},
            openingLeft50(request.parent,owner.start));
          entered = true;
          continuations.push(first);
          const complete = (/** @type {any} */ chart) => chart.sets.flatMap((/** @type {any} */ set) => set?.items.filter(
            (/** @type {any} */ item) => item.complete && chart.rootRequest(item) && !item.production.erased) ?? []);
          const accepts = (/** @type {any} */ item, /** @type {any} */ chart) => !chart.context.boundaries || chart.context.boundaries.accepts(item.boundary);
          const covers = (/** @type {any} */ chart) => chart.setAt(role.exit).items.some((/** @type {any} */ item) =>
            chart.rootRequest(item) && !item.production.erased && accepts(item,chart));
          let returned = complete(first);
          covered = covers(first);
          for (let link = request.parent; link && returned.length && !covered; link = link.parent) {
            const next = new Set();
            for (const child of returned) for (const {waiter} of link.edges) {
              if (waiter.end !== child.origin) continue;
              const chart = recognizeReturn50(replay, waiter, child, role.exit);
              continuations.push(chart);
              covered ||= covers(chart);
              for (const item of complete(chart)) next.add(item);
            }
            returned = [...next];
          }
        }
      } catch (error) {
        // Only this private entry supplied the fault. The strict attempt
        // below can still demand its ordinary sites.
        if (!(error instanceof GencmuError)) throw error;
      }
      if (covered) return {trials};
      for (const chart of continuations) {
        const found = diagnosticFrontier50(chart, sourceOf, true);
        if (found.position > frontier.position) frontier = found;
        else if (found.position === frontier.position) {
          frontier.sites.push(...found.sites);
          frontier.paths.push(...found.paths);
        }
      }
    }
    // Older adapter roles have no designated return site. Their strict
    // attempt supplies failed sites but makes no ordinary continuation.
    if (!privateSite) {
      /** @type {any} */
      const strict = recognizeStrict50(context, role.strict, bearer.start, role.exit,
        data.chart.frames?.entry(request.edges[0].waiter,role.strict),openingLeft50(request,bearer.start));
      frontier = diagnosticFrontier50(strict, sourceOf, true);
    } else if (!entered) return {trials};
    const children = [];
    const childRequests = new Set();
    if (this.damageRoleAt) for (const {steps, chart} of frontier.paths) {
      let parent = request;
      for (let i = 1; i < steps.length; i++) {
        const waiter = steps[i - 1].item, failed = steps[i].item;
        if (steps[i].hidden) break;
        const owner = {production:waiter.production,start:waiter.origin,end:waiter.end,children:[],item:waiter};
        const next = {owner,position:waiter.dot,edges:[{waiter}],parent};
        const child = {production:failed.production,start:failed.origin,end:failed.end,children:[],item:failed};
        const role = /** @type {any} */ (this.damageRoleAt(child,next));
        if (role && role.exit <= opening.role.exit && failed !== opening.bearer.item) {
          const link = steps[i].request;
          if (!childRequests.has(link)) {
            childRequests.add(link);
            children.push({bearer:child,request:next,role,data:{...data,context:chart.context,chart}});
          }
          break;
        }
        parent = next;
      }
    }
    const seen = new Set();
    for (const site of frontier.sites) {
      let requestOfSite = site.request;
      while (requestOfSite && !childRequests.has(requestOfSite)) requestOfSite = requestOfSite.parent;
      if (requestOfSite) continue;
      const target = diagnosticLabel(site,data.unicode);
      const key = JSON.stringify([target,site.start,site.failure,site.frame?.id,String(site.left)]);
      if (seen.has(key)) continue;
      seen.add(key);
      const {tree,reading,verdict} = this.rankDiagnosticTrial(data,site,role.exit);
      trials.push({owner:owner.production.lhs,target,gap:site.failure,verdict});
      if (!tree) continue;
      const first = this.diagnostics(tree,reading,[],new Set(),true)[0];
      if (first) return {trials,reason:{...first.diagnostic,readMessage:first.readMessage},children};
    }
    return {trials,children};
  }

  /**
   * The check of elision-only (engine §7), run by the format 49 checker on
   * the chosen derivation. Its readings become occurrence trees.
   * @param {any} report
   * @param {any} derivation
   * @param {any} root
   * @param {any} context
   * @param {any} lowered
   * @param {any} options
   */
  elisionOnly(report, derivation, root, context, lowered, options) {
    const on = options.elisionOnly ?? lowered.resolution.elisionOnly;
    if (!on || options.pendingErrors) return;
    const elided = treeHasElided(root);
    if (!(report.verdict === "resolved" || report.verdict === "unique" && elided)) return;
    // The check of format 49 reads the elided leaves of a tree of its own
    // form, so it gets a view of the occurrence tree in that form.
    const view = elisionView(root);
    let check;
    try {
      check = Stage.prototype.elisionCheck.call(null, derivation, view, context, options.features);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      report.output = null;
      report.error = runtimeGrammarError(error.withLocation({ stage: undefined }), this.name);
      return;
    }
    if (check.kind === "lost") {
      report.output = null;
      report.error = { kind: "grammar", stage: this.name, code: "elision-witness-lost",
        message: `the ${this.name} stage could not reconstruct its chosen derivation for elision-only`, completion: check.completion };
    } else if (check.kind === "ambiguous") {
      report.readings = check.readings.map((/** @type {any} */ reading) => fromResultTree(reading === view ? root : reading));
      report.error = { kind: "ambiguous", stage: this.name, reason: "elision-only",
        ...(check.witness ? { witness: check.witness.map(wireWitness) } : {}),
        message: `the ${this.name} stage's text is ambiguous with every elided terminator written out` };
    }
  }

  /**
   * A query after the choice of a parse: its truth or its keys, by the
   * recognizer's evaluator on the derivation of the occurrence that the
   * query reads. The query's receiver starts at a capture or at `$`.
   * @param {any} data
   * @param {any} kind
   * @param {any} node
   * @param {any} scope
   * @returns {any}
   */
  lateQuery(data, kind, node, scope) {
    if (kind === "request") return this.lateRequest(data,node,scope);
    const holder = scope.node;
    const queryNode = kind === "keys" ? node.receiver : node;
    const queryIndex = QUERIES_CARRIED.get(queryNode);
    if (queryIndex !== undefined && holder?.derivation && data.context) {
      const tags = holder.derivation.production.emit?.items?.[0]?.tags;
      let carrier = (tags?.union ?? (tags ? [tags] : []))[queryIndex];
      while (carrier?.then?.if !== undefined) carrier = carrier.then;
      const query = carrier?.if;
      if (query?.method === queryNode.method) {
        const queryScope = new LateScope(holder.derivation, data.context, holder.reading);
        try {
          if (kind === "truth") return settled(() => holds(data.context, query, /** @type {any} */ (queryScope)));
          const term = { method: "tags", receiver: query, args: [] };
          return keySet([...asSet(settled(() => evaluate(data.context, term, /** @type {any} */ (queryScope))))].filter(key => !isHiddenKey(key)));
        } catch (error) {
          const site = error instanceof GencmuError ? RANGE_ORIGINS50.get(error) : undefined;
          const bindings = holder.origin?.argumentSites;
          const binding = site && bindings?.instance === site.instance ? bindings.actuals[site.index] : undefined;
          if (error instanceof GencmuError && binding) {
            if (site.operandPath) {
              const operand = argumentOperand50(binding.arg.expression,site.operandPath).site;
              if (operand?.at) throw error.withLocation({document:operand.document,line:operand.at[0],column:operand.at[1]});
            }
            const use = site.argumentUse ?? { document: error.where.document ?? scope.document,
              at: site.at ?? queryNode.at, reason: error.description };
            throw templateArgumentError50(use.reason, binding.actual, use, bindings.call, bindings.instance);
          }
          throw error;
        }
      }
    }
    const marker = lateMarkerActuals.get(node);
    if (marker) throw selectedMarkerError(marker,node.at,scope.document);
    const querySpan = scope.querySpan;
    if (querySpan?.restored || node.method === "any" || node.method === "all") data.closeContext?.();
    const occurrence = querySpan?.source;
    const neighbor = node.method === "followed-by" || node.method === "preceded-by";
    if (neighbor && occurrence?.reading && data.context) {
      const bridge = new Bridge({rules:[],directives:[],constants:[]},scope.document ?? "",new Map(),undefined,{constants:this.constants,siteOf:()=>null});
      const atom = {...node,receiver:{capture:""},args:node.args.map((/** @type {any} */ arg) => bridge.target(arg))};
      const {action50,span} = occurrence;
      return new LateScope(occurrence.derivation,data.context,occurrence.reading).boundary(atom,{
        start:action50?.from ?? span[0],end:action50?.to ?? span[1],
      });
    }
    if (!querySpan || !data.context || !data.reading) {
      throw lateRefusal("the format 50 engine cannot yet run this query after the choice of a parse", node.at, scope.document);
    }
    const name = "\u0000late-query-receiver";
    /** @param {any} item @returns {any} */
    const rebase = item => {
      if (item.method !== "parse" && item.method !== "followed-by" && item.method !== "preceded-by") {
        return item.receiver ? {...item,receiver:rebase(item.receiver)} : item;
      }
      let receiver = {capture:name};
      if (querySpan.restored) {
        const restored = {...querySpan.restored,receiver};
        receiver = querySpan.end > occurrence.span[1] ? {method:"onward",receiver:restored,args:[]} : restored;
      }
      const rebased = {...item,receiver};
      if (item.method === "parse") selectedQuerySites.set(rebased,selectedQuerySites.get(item) ?? item);
      return rebased;
    };
    const bridge = new Bridge({rules:[],directives:[],constants:[]},scope.document ?? "",new Map(),undefined,{constants:this.constants,siteOf:()=>null});
    if (data.context.lowered.failures50) bridge.failures50 = data.context.lowered.failures50;
    bridge.ownerAt = data.evaluator.ownerAt;
    const lowerExpression = bridge.expression.bind(bridge);
    bridge.expression = (/** @type {any} */ item) => {
      const written = selectedQuerySites.get(item) ?? item;
      const bindings = item.method === "parse" ? data.grammar.selectedQueries.get(written) : undefined;
      if (!bindings?.size) return lowerExpression(item);
      const producer = (scope.queryProducer ?? scope).node?.derivation?.production;
      let bound = bindings.get(producer?.spliceOf ?? producer?.lhs);
      if (!bound) {
        // A function from a constant has no rule receiver. Its query can
        // occur in several rules, but its operand has no template formal.
        const alternatives = [...bindings.values()];
        const first = alternatives[0];
        if (alternatives.every(query => queryIdentity(query.args[0].body) === queryIdentity(first.args[0].body))) bound = first;
      }
      if (!bound) throw lateRefusal("the selected query has no bound target",item.at,scope.document);
      return lowerExpression(item,bound.args);
    };
    const root = scope.node?.derivation ?? data.reading.root;
    const recognizerScope = /** @type {any} */ (new LateScope(root,data.context,data.reading));
    const capture = recognizerScope.capture.bind(recognizerScope);
    recognizerScope.capture = (/** @type {string} */ key) => {
      if (key !== name) {
        const bound = data.evaluator.capture({capture:key},scope,false);
        if (bound?.span) {
          const found = bound.derivation ? new LateScope(bound.derivation,data.context,data.reading).capture("") : {};
          return {...found,start:bound.span[0],end:bound.span[1],ambient:bound.ambient,
            get observation() { return bound.closeBinding?.observation ?? terminalClose(bound,data.context); },
            ...(bound.kind === "token" && {tags:data.context.tokens[bound.token].tags})};
        }
        return capture(key);
      }
      const start = querySpan.restored ? occurrence.span[0] : querySpan.start;
      const end = querySpan.restored ? occurrence.span[1] : querySpan.end;
      return {start,end,ambient:querySpan.ambient,
        get observation() { return querySpan.closeBinding?.observation ?? terminalClose(occurrence,data.context); }};
    };
    // The query predicate can read its outer bindings after a witness exists.
    const strings = new Map();
    /** @type {string | undefined} */
    let witnessName;
    const lowerString = bridge.string.bind(bridge);
    bridge.string = (/** @type {any} */ term) => {
      if (term.property !== undefined && term.receiver?.capture !== undefined && term.receiver.capture !== bridge.forestRoot && term.receiver.capture !== witnessName) {
        const key = "\u0000late-string:" + strings.size;
        strings.set(key,() => data.evaluator.string(term,scope));
        return {const:key};
      }
      return lowerString(term);
    };
    recognizerScope.lateStrings50 = strings;
    try {
      if (kind === "keys") {
        const term = bridge.tagsOf(rebase(node), node.at);
        return keySet([...asSet(settled(() => evaluate(data.context, term, recognizerScope)))].filter(key => !isHiddenKey(key)));
      }
      /** @type {any} */
      let condition;
      try {
        condition = bridge.truth(rebase(node));
      } catch (error) {
        if (!node.args?.length || !["any","all"].includes(node.method) || !isRefusal(error)) throw error;
        // A predicate that restores a root needs that root's own evidence.
        // A union of tags cannot stand for those eligible proofs.
        const predicate = data.evaluator.predicate(node.args[0],scope);
        const binder = witnessName = String(predicate.param || "\u0000late-witness");
        const body = witnessPredicate(predicate.body,binder);
        bridge.ownerAt = predicate.owner ?? bridge.ownerAt;
        condition = bridge.truth(body);
        let target = rebase(node.receiver);
        let errorFree = false;
        while (target.method === "error-free") {
          errorFree = true;
          target = target.receiver;
        }
        const query = bridge.expression(target);
        const proofs = readQueryProofs(data.context,query,recognizerScope,errorFree,needsCloseObservations(condition));
        const outer = recognizerScope.capture;
        let result = node.method === "all";
        for (const proof of proofs) {
          recognizerScope.capture = (/** @type {string} */ key) => key === witnessName
            ? {start:proof.origin,end:proof.end,observation:proof.observation,ambient:querySpan.ambient,
              structure:workingStructure(data.context,proof),patterns:data.context.patterns,tags:data.context.interner.get(proof.tagId)}
            : outer(key);
          const value = settled(() => holds(data.context,condition,recognizerScope));
          result = node.method === "all" ? result && value : result || value;
        }
        return result;
      }
      return settled(() => holds(data.context, condition, recognizerScope));
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "a body query has no lowered target") throw error;
      throw lateRefusal("the format 50 engine cannot yet run this query after the choice of a parse",node.at,scope.document);
    }
  }

  /** @param {any} data @param {any} node @param {any} scope */
  lateRequest(data,node,scope) {
    const holder = scope.requestOwner ?? scope.node, receiver = scope.requestReceiver, endpoint = scope.requestEndpoint;
    const caller = node.method === "caller-takes";
    const operand = caller ? node.args[0] : node.method === "live-prefix" ? node.args[1] : undefined;
    if (!holder?.derivation || !data.context || !receiver.reading || receiver.reading !== holder.reading || receiver.erased) {
      throw evaluationError(caller ? "caller-takes needs a completed rule call" : node.method + " needs an ordinary occurrence",node.at,scope.document);
    }
    if (endpoint.reading !== receiver.reading || endpoint.erased) {
      throw evaluationError(caller ? "invalid caller-takes head" : "invalid live-prefix endpoint",operand?.at ?? node.at,scope.document);
    }
    const item = holder.derivation.item;
    const carrier = carriedCondition50(item.production,node);
    /** @param {any} condition */
    const requestAtom = condition => condition?.method === NATIVE_PREFIX ? condition :
      condition?.all?.find((/** @type {any} */ part) => part.method === NATIVE_PREFIX);
    let lowered = requestAtom(carrier);
    if (lowered?.args[0].string !== node.method) lowered = undefined;
    if (!lowered) {
      const bridge = new Bridge({rules:[],directives:[],constants:[]},scope.document ?? "",new Map(),undefined,{constants:this.constants,siteOf:()=>null});
      bridge.hidden = {demanded:new Set(),domains:new Map(),roots:new Map()};
      const condition = bridge.truth({...node,receiver:{capture:"receiver"},args:node.args.map((/** @type {any} */ arg) =>
        arg === operand ? {capture:"head",at:arg.at} : arg)});
      lowered = requestAtom(condition);
    }
    if (!lowered) throw evaluationError("expected a rule target",node.at,scope.document);
    const args = [...lowered.args];
    if (!caller && !args[1].rule) throw evaluationError("expected a rule target",node.args[0]?.at ?? node.at,scope.document);
    if (node.method === "waiting-for" && !args[3].rule) throw evaluationError("expected a rule target",node.args[1]?.at ?? node.at,scope.document);
    if (operand) args[2] = {capture:"head"};
    const condition = {...lowered,receiver:{capture:"receiver"},args};
    const start = receiver.span[0];
    let slot;
    if (caller && receiver.derivation) {
      const reading = holder.reading, occurrence = receiver.derivation;
      reading.returnSlots ??= new WeakMap();
      if (!reading.returnSlots.has(occurrence)) {
        reading.returnSlots.set(occurrence,selectedReturn50(reading.root,occurrence));
      }
      slot = reading.returnSlots.get(occurrence);
    } else {
      holder.reading.requestSlots ??= new WeakMap();
      let slots = holder.reading.requestSlots.get(holder.derivation);
      if (!slots) holder.reading.requestSlots.set(holder.derivation,slots = new Map());
      if (!slots.has(start)) {
        const selected = selectedPrefixes50(holder.derivation,start);
        slots.set(start,data.chart?.slotFor50?.(item,selected));
      }
      slot = slots.get(start);
    }
    /** @param {any} occurrence */
    const bound = occurrence => ({start:occurrence.span[0],end:occurrence.span[1],action50:occurrence.action50});
    const recognizerScope = {
      slotRequest:slot,
      capture:(/** @type {string} */ name) => bound(name === "head" ? endpoint : receiver),
      returnHead:(/** @type {string} */ _name, /** @type {any} */ _bound, /** @type {any} */ head,
        /** @type {Parameters<typeof returnTakesHead50>[5]} */ demandFault) =>
        returnTakesHead50(data.context,receiver.derivation?.item ? [receiver.derivation.item] : [],head,slot,undefined,demandFault),
    };
    return settled(() => holds(data.context,condition,recognizerScope));
  }

  /** @param {any} data @param {any} chart @param {any} [grammar] */
  readingData(data,chart,grammar = data.grammar) {
    const reading = {...data,chart,context:chart.context,grammar};
    reading.lateQuery = (/** @type {any} */ kind, /** @type {any} */ node, /** @type {any} */ scope) => this.lateQuery(reading,kind,node,scope);
    reading.evaluator = new Evaluator(reading);
    reading.evaluator.inputs = () => this.inputKeySet(reading);
    return reading;
  }

  /** @internal Read the diagnostic rule with the lexical bindings of its site.
   * @param {any} data @param {string} target @param {any} site
   */
  readDiagnosticTrial(data, target, site) {
    const input = site.context ?? data.context;
    const clause = site.origin.rule.diagnose;
    const written = clause.target;
    let grammar = data.grammar;
    let rule = written.rule;
    let context = input;
    if (written.call) {
      const document = site.origin.document;
      const bridge = new Bridge(site.origin.dom ?? {},document,this.origins,undefined,{constants:this.constants,siteOf:()=>null});
      const call = bridge.target({...written, at:written.at ?? clause.at});
      grammar = this.grammarFor(data,data.special,{call,document});
      const instance = grammar.trialInstance50;
      if (instance?.failure) throw instance.failure;
      rule = instance?.name ?? instance?.canonical;
      const lowered = classifiersFor(grammar.lower(data.features),data);
      lowered.failures50 = new Map([...grammar.failures50,...lowered.guardFailures50,...bridge.failures50]);
      lowered.constantFailures50 = grammar.constantFailures50;
      lowered.reads50 = this.reads50;
      lowered.suppliers50 = this.suppliers50;
      context = new ParseContext(lowered,input.tokens,input.sourceText,input.unicode,input.interner);
      if (input.boundaries) context.boundaries = new BoundaryRecords(lowered.productions,input.boundaries);
      if (this.needsNeighborPreparation(context) || input.physicalNeighbors50?.size) this.prepareUnits(context,{...data,grammar},input.boundaries);
    } else if (input.privateReturn50) {
      context = Object.assign(Object.create(Object.getPrototypeOf(input)),input,{
        privateReturn50:false,nested:new Map(),qualified:new Map(),inProgress:new Set(),prefixAnswers50:new Map(),
      });
      if (this.needsNeighborPreparation(context) || input.physicalNeighbors50?.size) this.prepareUnits(context,data,input.boundaries);
    }
    if (!rule) throw evaluationError("diagnose needs a rule",written.at ?? clause.at,site.origin.document);
    if (context !== input) {
      context.inputStart = input.inputStart;
      context.inputEnd = input.inputEnd;
    }
    const chart = inPhase("recognition", this.name, () =>
      recognizeTrial50(context,rule,site.start,site.limit ?? data.chart.end,site.frame,site.left));
    return {chart,rule,grammar};
  }

  /** @param {any} data @param {any} site @param {number} limit */
  rankDiagnosticTrial(data,site,limit) {
    const target = diagnosticLabel(site,data.unicode);
    const {chart,rule,grammar} = this.readDiagnosticTrial(data,target,{...site,limit});
    const context = chart.context;
    const roots = chart.sets.flatMap(set => (set?.items ?? []).filter(item =>
      item.complete && item.production.lhs === rule && chart.rootRequest?.(item) &&
      item.end >= site.failure && site.accepts(item.boundary,context.boundaries)));
    const {steps,lean} = context.lowered.resolution;
    const winner = roots.length ? rankerOf(chart,context.tokens,steps,lean).rank(roots) : null;
    if (!winner) return {verdict:"rejected"};
    if (winner.verdict === "tie") {
      throw new GencmuError("grammar",`the diagnostic trial of ${target} has two best readings, a tie`,{code:"ambiguous-trial"});
    }
    const reading = this.readingData(data,chart,grammar);
    return {verdict:winner.verdict,tree:this.tree(derivationTree(winner.first),reading,context),reading};
  }

  /**
   * The messages of the chosen tree (engine §12.1): each %error, and each
   * %warning whose code is on and not suppressed, in preorder. Erased
   * subtrees evaluate no message. Where a message fails, the found list
   * keeps the reports before it.
   * @param {any} root
   * @param {any} data
   * @param {any[]} [found] the list that receives the reports
   * @param {Set<string>} [alreadySuppressed]
   * @param {boolean} [defer] retain each message as an unopened expression
   */
  diagnostics(root, data, found = [], alreadySuppressed = new Set(), defer = false) {
    // The recognizer of format 49 ranks a later stage by the fixed charge of
    // each report that its tokens carry, and tells reports apart by identity.
    // Occurrences are numbered in preorder, erased ones too (engine §12).
    const measures = data.context ? new Measures(data.context.tokens, data.context.sources) : null;
    const identityScope = {};
    let ordinal = 0;
    /** @type {{node: any, suppressed: Set<any>, up: any, erased?: boolean}[]} */
    const stack = [{ node: root, suppressed: alreadySuppressed, up: null }];
    while (stack.length) {
      const { node, suppressed: inherited, up, erased } = /** @type {{node: any, suppressed: Set<any>, up: any, erased?: boolean}} */ (stack.pop());
      if (!erased && node.kind === "token" && node.family && node.lexicalData) {
        for (const report of this.diagnostics(node.producer,node.lexicalData,[],inherited,defer)) {
          found.push({...report,node,ancestry:{node,up}});
        }
      }
      if (node.kind !== "rule" && node.kind !== "splice") continue;
      if (erased || node.erased || node.silent) {
        if (node.origin?.rule.error || node.origin?.rule.warning) ordinal++;
        for (let index = node.children.length - 1; index >= 0; index--) stack.push({ node: node.children[index], suppressed: inherited, up: null, erased: true });
        continue;
      }
      const rule = node.origin?.rule;
      const occurrence = rule?.error || rule?.warning ? ordinal++ : -1;
      const suppressed = rule?.suppressWarnings?.length ? new Set([...inherited, ...rule.suppressWarnings]) : inherited;
      const code = node.rule;
      const kind = rule?.error ? "errors" : rule?.warning && data.features.has(code) && !suppressed.has("_") && !suppressed.has(code) ? "warnings" : null;
      if (kind) {
        const written = kind === "errors" ? rule.error : rule.warning;
        const reason = kind === "warnings" ? data.episodeReasons?.get(node) : undefined;
        const diagnostic = { stage:this.name, code, rule:code, span:[...reason?.span ?? node.span],
          source:[...reason?.source ?? node.source] };
        const readMessage = reason?.readMessage ?? (() => this.readDiagnosticMessage(node,data,written));
        const entry = {kind,node,ancestry:{node,up},diagnostic};
        if (defer) found.push({...entry,written,readMessage});
        else {
          const published = {...diagnostic,message:readMessage()};
          recordDiagnostic(published, kind === "errors" && measures ? measures.own(node.span[0], node.span[1]) : ZERO_MEASURE,
            { scope: identityScope, stage: this.name, ordinal: occurrence, rule: code });
          found.push({...entry,diagnostic:published});
        }
      }
      for (const reason of data.childReasons?.get(node) ?? []) {
        if (!data.features.has(reason.code) || suppressed.has("_") || suppressed.has(reason.code)) continue;
        const {readMessage,...diagnostic} = reason;
        if (defer) found.push({kind:"warnings",node,ancestry:{node,up},diagnostic,readMessage});
        else {
          const published = {...diagnostic,message:readMessage()};
          recordDiagnostic(published,ZERO_MEASURE,{scope:identityScope,stage:this.name,ordinal:ordinal++,rule:published.code});
          found.push({kind:"warnings",node,ancestry:{node,up},diagnostic:published});
        }
      }
      const ancestry = { node, up };
      for (let index = node.children.length - 1; index >= 0; index--) stack.push({ node: node.children[index], suppressed, up: ancestry });
    }
    if (!defer) this.competitorEvidence(found, root, data);
    return found;
  }

  /** @param {any} node @param {any} data @param {any} written */
  readDiagnosticMessage(node,data,written) {
    const {rule,document,alternative} = node.origin;
    const scope = {node,captures:present(node.captures),declared:new Set(node.captures.keys()),items:[],names:new Map(),document,
      privateNames:rankedOnlyNames(alternative.expr)};
    const prior = data.evaluator.message;
    data.evaluator.message = true;
    let message;
    try {
      message = data.evaluator.owned(rule.at, () => data.evaluator.evaluate(written,scope));
    } finally {
      data.evaluator.message = prior;
    }
    if (typeof message !== "string") throw evaluationError("a message needs a string",written.at ?? rule.at,document);
    return message;
  }

  /**
   * Competitor rejection evidence (engine §12.1, as in format 49): an error
   * whose rule is itself one ranked option gets the expected terminals of
   * the other options of its definition, up to the end of the error.
   * @param {any[]} found
   * @param {any} root
   * @param {any} data
   */
  competitorEvidence(found, root, data) {
    const errors = found.filter(entry => entry.kind === "errors" && entry.node.derivation && !entry.node.derivation.production.spliceOf);
    if (!errors.length || !data.chart || !root.derivation) return;
    // The ranked option is a helper of the recognizer, so it is not a node
    // of the tree. The parents come from the derivation.
    /** @type {Map<any, any>} */
    const parents = new Map();
    const stack = [root.derivation];
    while (stack.length) {
      const node = stack.pop();
      if ("read" in node) continue;
      for (const child of node.children) {
        parents.set(child, node);
        stack.push(child);
      }
    }
    for (const entry of errors) {
      const derivation = entry.node.derivation;
      const parent = parents.get(derivation);
      if (!parent || "read" in parent || !parent.production.rankedGroup || parent.children.length !== 1) continue;
      const rejection = competitorSlice(data.chart, derivation.start, derivation.end, parent.production, publicSymbol);
      if (rejection) entry.diagnostic.rejection = rejection;
    }
  }

  /**
   * Gives each report an owner among the output tokens (engine §11.4). The
   * support of a node is the set of live input leaves under it.
   *
   * 1. The first token whose support meets the support of the report.
   * 2. Else the nearest emission among the raising node and its ancestors
   *    that yields tokens. Its first token whose support ends at or after
   *    the start of the report, else its last token.
   * 3. Else the first token that starts at or after the report, else the
   *    last token.
   *
   * An input token's reports are carried, and the leaf that reads the
   * token raises them. A report with no output token stays on the stage.
   * @param {any} report
   * @param {any} root
   * @param {any} data
   */
  assignDiagnostics(report, root, data) {
    const tokens = report.output ?? [];
    /** @type {Record<string, any[]>} */
    const unowned = { errors: [], warnings: [] };
    // The supports are built only when a report needs an owner.
    /** @type {Map<any, number[][]> | null} */
    let support = null;
    /**
     * @param {any} node the place of a token, or a node of the tree
     * @returns {number[][]}
     */
    const supportOf = node => node.kind === "projection" ? supportOf(node.part) : (support ??= supports(root)).get(node) ?? [];
    // The tokens that each executed emission yields, forwarded ones
    // included, in output order. Insertions have no support.
    /** @type {Map<any, any[]>} */
    const yielded = new Map();
    for (const [producer, list] of root.yields ?? []) {
      const kept = list.filter((/** @type {any} */ token) => !token.insertedBy);
      if (kept.length) yielded.set(producer, kept);
    }
    /**
     * @param {number[][]} own the support of the report
     * @param {number} start the start of the report
     * @param {any} ancestry the raising node and its ancestors
     */
    const owner = (own, start, ancestry) => {
      const meets = tokens.find((/** @type {any} */ token) => !token.insertedBy && intersects(supportOf(token.node), own));
      if (meets) return meets;
      for (let link = ancestry; link; link = link.up) {
        const list = yielded.get(link.node);
        if (!list) continue;
        // A support ends at the boundary after its last leaf.
        return list.find(token => {
          const ranges = supportOf(token.node);
          const end = ranges.length ? /** @type {number[]} */ (ranges.at(-1))[1] : token.span[1];
          return end >= start;
        }) ?? list.at(-1);
      }
      return tokens.find((/** @type {any} */ token) => token.span[0] >= start) ?? tokens.at(-1);
    };
    /**
     * @param {any} token
     * @param {any} kind
     * @param {any} diagnostic
     */
    const add = (token, kind, diagnostic) => {
      if (!token) {
        unowned[kind].push(diagnostic);
        return;
      }
      if (!Object.hasOwn(token, kind)) token[kind] = [];
      token[kind].push(diagnostic);
    };
    // Carried reports of the input tokens that live leaves read.
    /** @type {Map<number, any>} */
    const live = new Map();
    /** @type {{node: any, up: any}[]} */
    const stack = [{ node: root, up: null }];
    while (stack.length) {
      const link = /** @type {{node: any, up: any}} */ (stack.pop());
      if (link.node.erased || link.node.silent) continue;
      if (link.node.kind === "token") {
        if (link.node.family && link.node.producer) stack.push({node:link.node.producer,up:link});
        else live.set(link.node.token, link);
      }
      for (const child of link.node.children) stack.push({ node: child, up: link });
    }
    for (const index of [...live.keys()].sort((a, b) => a - b)) {
      const input = data.tokens[index];
      for (const kind of ["errors", "warnings"]) {
        for (const diagnostic of input[kind] ?? []) add(owner([[index, index + 1]], index, live.get(index)), kind, diagnostic);
      }
    }
    for (const { kind, node, ancestry, diagnostic } of report.own) add(owner(supportOf(node), node.span[0], ancestry), kind, diagnostic);
    report.errors = unowned.errors;
    report.warnings = unowned.warnings;
  }

  /**
   * @param {any} tokens
   * @param {any} sourceText
   * @param {any} options
   */
  stageData(tokens, sourceText, options) {
    const leaves = new Map();
    const views = new Map();
    /** @type {any} */
    const data = {
      tokens, sourceText, unicode: options.unicode, features: options.features, constants: this.constants, inputKeys: options.inputKeys,
      stageName: this.name,
      /**
       * @param {any} token
       * @param {any} index
       * @param {[number,number]} [ambient]
       */
      leaf: (token, index, ambient) => {
        if (!leaves.has(index)) {
          leaves.set(index, new Occurrence("token", {
            terminal: null, token: index, span: [index, index + 1], source: token.source, input: token,
            makeBag: () => token.props,
          }));
        }
        const leaf = leaves.get(index);
        if (!ambient || ambient[0] === 0 && ambient[1] === tokens.length) return leaf;
        const key = `${index}/${ambient[0]}/${ambient[1]}`;
        if (!views.has(key)) views.set(key, Object.assign(Object.create(leaf), {ambient}));
        return views.get(key);
      },
    };
    data.lateQuery = (/** @type {any} */ kind, /** @type {any} */ node, /** @type {any} */ scope) => this.lateQuery(data, kind, node, scope);
    data.readStructure = (/** @type {any} */ occurrence, /** @type {any[]} */ masks, /** @type {any} */ test, /** @type {boolean} */ exact) => selectedStructure(data,occurrence,masks,test,exact);
    /** @type {Map<string,Bridge>} */
    const patternBridges = new Map();
    data.bindPattern = (/** @type {any} */ pattern, /** @type {string} */ document, /** @type {[number,number]} */ at) => {
      const grammar = data.grammar;
      if (!grammar) return {pattern, check:() => {}};
      if (!patternBridges.has(document)) patternBridges.set(document,new Bridge(
        {rules:[],directives:[],constants:[]},document,new Map(),undefined,{constants:this.constants,siteOf:() => null}));
      const bridge = /** @type {Bridge} */ (patternBridges.get(document));
      /** @type {any[]} */
      const checks = [];
      const bound = grammar.bindPattern50 ? grammar.bindPattern50(bridge.patternCalls(pattern),document,at,checks) : pattern;
      return {
        pattern:bound,
        check:(/** @type {any} */ resolved) => grammar.erasure50(resolved,document,at,checks),
        range:(/** @type {any} */ nodes, /** @type {any} */ values, /** @type {any} */ site) =>
          grammar.checkRangeValues(nodes,values,document,site ?? at),
      };
    };
    data.evaluator = new Evaluator(data);
    data.evaluator.inputs = () => this.inputKeySet(data);
    // The permission set of the invocation is $INPUTS. A written document
    // cannot define it (bridge.js, lowerDocument).
    data.constants = new Map(data.constants);
    data.constants.set("INPUTS", [{ record: { value: { inputs: true } }, document: undefined }]);
    return data;
  }

  /** @param {any} data */
  inputKeySet(data) {
    // A permission gives no evidence (docs/engine.md, "Load and specialization").
    data.inputBag ??= evidencedKeySet(data.inputKeys, () => false);
    return data.inputBag;
  }

  /**
   * The occurrence tree of a derivation.
   * @param {any} root
   * @param {any} data
   * @param {any} context
   */
  tree(root, data, context) {
    // A left-recursive rule makes a tree as deep as its text, so the build
    // uses its own stack and visits each node after its children.
    const made = new Map();
    // The oracle of the tests reads each occurrence by its derivation node.
    data.made = made;
    data.viewDerivations ??= new WeakMap();
    // A late neighbor test reads the rules and terminals that start and end
    // at each place of the reading (engine §4).
    data.reading = { root, first: null, last: null, made, closes: null };
    const reading = data.reading;
    const retainCloses = data.retainCloses ?? !!context.closes;
    /** @type {[any, boolean, any][]} */
    const stack = [[root, false, null]];
    while (stack.length) {
      const [derivation, expanded, entry] = /** @type {[any, boolean, any]} */ (stack.pop());
      if ("read" in derivation || isOmission(derivation)) {
        const node = this.leaf(derivation,data);
        if (retainCloses) node.closeBinding = closeBindingOf(data,reading,derivation);
        made.set(derivation,node);
        node.reading = data.reading;
        data.viewDerivations.set(node,derivation);
        continue;
      }
      const parts = expandHelpers(derivation,retainCloses);
      if (!expanded) {
        stack.push([derivation, true, entry]);
        for (let index = parts.items.length - 1; index >= 0; index--) {
          const call = parts.calls[index];
          stack.push([parts.items[index], false, call ? { call, parent: entry } : entry]);
        }
        continue;
      }
      const node = this.ruleOccurrence(derivation,parts,made,data,entry);
      made.set(derivation,node);
      data.viewDerivations.set(node,derivation);
    }
    return made.get(root);
  }

  /**
   * The effective name of a rule: an unnamed instance takes the canonical
   * spelling of its format 50 call (engine §2.3). A call whose arguments
   * still hold parameters keeps the recognizer's spelling.
   * @param {any} name
   * @param {any} data
   */
  effectiveName(name, data) {
    const grammar = data.grammar;
    if (!grammar?.instances?.length) return name;
    if (!this.instanceNames || this.instanceNames.grammar !== grammar) {
      const origins = new Map(grammar.instances.filter((/** @type {any} */ item) => !item.name)
        .map((/** @type {any} */ item) => [item.canonical, item.origin]));
      this.instanceNames = { grammar, origins, names: new Map() };
    }
    const { origins, names } = this.instanceNames;
    if (!names.has(name)) {
      const origin = origins.get(name);
      const at = origin?.at;
      const call = at && this.origins.get(`call:${origin.document}#${at[0]}:${at[1]}`);
      names.set(name, call && !hasUnresolvedParameters(call.args) ? printCall(call, data.unicode) : name);
    }
    return names.get(name);
  }

  /**
   * The records of a written alternative, by its definition and index.
   * @param {any} production
   * @param {any} source
   * @param {any} data
   */
  writtenOrigin(production, source, data) {
    if (!source?.document || !source.at) return undefined;
    const rule = data.grammar?.rules.get(production.spliceOf ?? production.lhs);
    const same = rule ? rule.alternatives.filter((/** @type {any} */ item) => item.document === source.document &&
      item.at.line === source.at.line && item.at.column === source.at.column) : [];
    const index = same.indexOf(source);
    if (index < 0) return undefined;
    return this.origins.get(alternativeKey(source.document, [source.at.line, source.at.column], index));
  }

  /**
   * The records of an alternative of a template instance: the template's
   * records with each parameter replaced by its argument.
   * @param {any} production
   * @param {any} source
   * @param {any} data
   * @param {any} [entry] the calls that led to this occurrence
   * @param {any} [proof] the selected occurrence
   * @returns {any}
   */
  instanceOrigin(production, source, data, entry, proof) {
    const grammar = data.grammar;
    const name = production.spliceOf ?? production.lhs;
    const instance = grammar?.instances?.find((/** @type {any} */ item) => (item.name ?? item.canonical) === name);
    if (!instance) return undefined;
    // The alternative of the template is that of the same statement, at
    // the same index in it. A template can have several statements: its
    // definition and its extensions.
    if (!source?.document || !source.at) return undefined;
    const rule = grammar.rules.get(name);
    const same = rule ? rule.alternatives.filter((/** @type {any} */ item) => item.document === source.document &&
      item.at.line === source.at.line && item.at.column === source.at.column) : [];
    const index = same.indexOf(source);
    const template = index < 0 ? undefined : this.origins.get(`template:${alternativeKey(source.document, [source.at.line, source.at.column], index)}`);
    if (!template) return undefined;
    // Use the call in the chosen tree. Equal arguments share an instance
    // but can come from different calls. Forwarding leaves the actual at
    // the caller that supplied it.
    const reached = entry?.call.instance === instance.canonical ? entry : null;
    const call = reached?.call ?? instance.origin;
    const params = new Map(template.rule.params.map((/** @type {any} */ param, /** @type {number} */ position) => {
      let caller = reached;
      let index = position;
      while (caller?.call.args[index]?.from) {
        const from = caller.call.args[index].from;
        caller = caller.parent;
        while (caller && caller.call.instance !== from.instance) caller = caller.parent;
        index = from.index;
      }
      const provider = caller?.call ?? instance.origin;
      const writtenAt = Array.isArray(provider.at) ? provider.at : [provider.at?.line, provider.at?.column];
      const written = this.origins.get(`call:${provider.document}#${writtenAt[0]}:${writtenAt[1]}`)?.args?.[index];
      const lowered = instance.call.args[position];
      const expression = caller?.call.args[index]?.expression;
      const arg = expression ? {...lowered,expression:reachedExpression50(expression,caller)}
        : written && written.param === undefined && !JSON.stringify(written).includes('"param"') ? written : lowered;
      const actual = { document: provider.document, at: caller?.call.args[index]?.at ?? written?.at ??
        WRITTEN_AT50.get(lowered) ?? writtenAt };
      return [param, { arg, actual }];
    }));
    const families = new Set(grammar.templates.map((/** @type {any} */ rule) => rule.name));
    /** @param {any} node @param {string} message */
    const patternFault = (node, message) => {
      const at = node.at ?? template.rule.at;
      return failedPatternBinding(at,evaluationError(message,at,template.document));
    };
    /**
     * @param {any} node
     * @param {string} [slot]
     * @param {boolean} [endpoint]
     * @param {any} [reader]
     * @param {any} [targetChoice]
     * @returns {any}
     */
    const substitute = (node, slot, endpoint = false, reader, targetChoice) => {
      if (Array.isArray(node)) return node.map(item => substitute(item,slot?.replace(/\[\]$/, ""),endpoint,reader));
      if (!node || typeof node !== "object") return node;
      const pattern = slot === "pattern" || slot === "patternAtom" || slot === "resolutionPattern";
      const binding = params.get(node.param);
      if (binding) {
        const { actual } = binding;
        const arg = targetChoice ?? binding.arg;
        if (pattern) return bindPatternArgument(arg,node,() => substitute(node.children,"childItem[]"),
          message => patternFault(node,message),endpoint);
        if (slot === "argument") return arg;
        if (slot === "body" || slot === "spliceTarget") return argumentBody(arg);
        const position = slot === "target" ? "target" : "expression";
        let invalid;
        if (position === "target") {
          invalid = templateTargetProblem50(arg, node.param, reader?.method, families, data.unicode);
          if (!invalid) {
            if (arg.tag) return { terminal: arg.tag };
            if (arg.call) {
              const canonical = canonicalArgument(arg, data.unicode);
              const instance = grammar.instances.find((/** @type {any} */ item) => item.canonical === canonical);
              return { rule: instance?.name ?? canonical };
            }
            return arg;
          }
        } else {
          invalid = isBodyArgument(arg, true) ? expressionArgumentMessage(node.param, instance.call.call) : null;
        }
        const expression = invalid ? null : expressionOfArgument(arg);
        const operand = { ...expression };
        const location = expression && ARGUMENT_SOURCE50.get(expression);
        if (location) ARGUMENT_SOURCE50.set(operand, location);
        EXPRESSION_ARGUMENTS50.set(operand, {
          actual, call, instance: instance.canonical,
          use: { document: source.document, at: reader?.at ?? node.at ?? [source.at.line, source.at.column] },
          invalid, position,
        });
        return operand;
      }
      const copy = {...node};
      for (const [key,value,place] of operandFields50(node,slot)) {
        const endpointPart = pattern && typeof node.step === "string" && (key === "left" || key === "right") ||
          endpoint && ["union","intersection","difference","expr"].includes(key);
        if (key === "args" && ["followed-by", "preceded-by"].includes(node.method)) {
          copy[key] = value.flatMap((/** @type {any} */ target) => {
            const actual = params.get(target.param)?.arg;
            if (!actual) return [substitute(target, "target", false, node)];
            return argumentTargets(actual).map((choice,member) => {
              const marker = markerTargetProblem(node.method,choice);
              if (marker && !lateMarkerActuals.has(copy)) {
                const index = template.rule.params.indexOf(target.param);
                lateMarkerActuals.set(copy,{origin:{instance:instance.canonical,index,member,marker,
                  invocation:instance.canonical},proof,reading:data.reading});
              }
              return substitute(target,"target",false,node,choice);
            });
          });
        } else {
          const child = key === "args" && PUBLICATION_TARGET_METHODS.has(node.method) ? "target[]" : place;
          copy[key] = substitute(value,child,endpointPart,child === "target" || child === "target[]" ? node : undefined);
        }
      }
      const result = pattern && copy.test && copy.expr ? bindPatternTest(copy,message => {
        let use = node.expr;
        while (use.expr) use = use.expr;
        return patternFault(use,message);
      }) : copy;
      if (result.test || result === copy) copyPatternLocation(node,result);
      if (node.method === "parse") selectedQuerySites.set(result,selectedQuerySites.get(node) ?? node);
      const carrier = CARRIED.get(node);
      if (carrier !== undefined) CARRIED.set(result,carrier);
      const queryCarrier = QUERIES_CARRIED.get(node);
      if (queryCarrier !== undefined) QUERIES_CARRIED.set(result,queryCarrier);
      return result;
    };
    // The alternative is the one of the substituted rule, so that each of
    // its operands has the written path of its statement (oracle.js,
    // operandPath).
    const expanded = substitute(template.rule,"rules");
    const position = template.rule.alternatives.indexOf(template.alternative);
    return {
      ...template,
      rule: expanded,
      argumentSites: { instance: instance.canonical, call, actuals: [...params.values()] },
      alternative: position >= 0 ? expanded.alternatives[position] : substitute(template.alternative,"alternative"),
    };
  }

  /**
   * @param {any} derivation
   * @param {any} data
   */
  leaf(derivation, data) {
    if ("read" in derivation) {
      const unit = derivation.read.unit;
      const action50 = {from:derivation.start,to:derivation.end,terminal:derivation.read.terminal,unit};
      if (unit) return new Occurrence("token", {
        action50,reading:data.reading,terminal: unit.key, family: unit.family, token: unit.core.span[0],
        span: unit.core.span, source: unit.core.source,
        advance: [derivation.start, derivation.end], producer: unit.producer,
        input: data.tokens[unit.core.span[0]], lexicalData:unit.lexical, makeBag: () => unit.producer.bag(),
      });
      const index = derivation.read.token;
      const token = data.tokens[index];
      return new Occurrence("token", {
        action50,reading:data.reading,terminal: derivation.read.terminal, token: index, span: [derivation.start, derivation.end],
        source: token.source, input: token, derivation, makeBag: () => token.props,
      });
    }
    const production = derivation.production;
    const at = this.emptySource(data.tokens, derivation.start);
    const value = production.elidedValue ?? "";
    const defaultUnit = data.context?.unitDefault50;
    const family = production.elidedFamily50 ?? (defaultUnit?.keys.has(production.elided) ? defaultUnit.family : undefined);
    const occurrence = new Occurrence("elided", {
      ...(family && {family}),
      derivation, reading:data.reading,terminal: production.elided, span: [derivation.start, derivation.start], source: [at, at],
      ...(production.elidedValue !== undefined ? { default: production.elidedValue, value: production.elidedValue } : {}),
    });
    /** @type {[string, import("./bag.js").Entry][]} */
    const entries = [[production.elided, BARE], ["image", valued("")], ["value", valued(value)]];
    occurrence.makeBag = () => Bag.from(entries.sort((a, b) => compareCodePoints(a[0], b[0])));
    return occurrence;
  }

  /**
   * @param {any} derivation
   * @param {any} parts
   * @param {any} made
   * @param {any} data
   * @param {any} entry
   */
  ruleOccurrence(derivation, parts, made, data, entry) {
    const production = derivation.production;
    const source = production.logicalSource ?? production.source;
    const origin = this.writtenOrigin(production, source, data) ?? this.instanceOrigin(production, source, data, entry, derivation);
    const children = parts.items.map((/** @type {any} */ item) => made.get(item));
    // A spliced call is an occurrence of its own, named by its rule.
    const occurrence = new Occurrence(production.spliceOf ? "splice" : "rule", {
      rule: this.effectiveName(production.spliceOf ?? production.lhs, data), span: [derivation.start, derivation.end],
      source: this.sourceOf(data.tokens, derivation.start, derivation.end),
      erased: production.erased, silent: production.silent, origin, children, derivation,
      ...(data.retainCloses && {closeBinding:closeBindingOf(data,data.reading,derivation)}),
    });
    const kinds = origin ? captureKinds(origin.alternative.expr) : new Map();
    const captures = new Map();
    const closeCaptures = data.retainCloses ? new Map() : undefined;
    for (const [name, kind] of kinds) captures.set(name, kind === "one" ? null : []);
    let primary = null;
    /** @type {any[]} */
    const compounds = [];
    for (const binding of parts.bindings) {
      const { name, start, end } = binding;
      if (binding.compound) {
        const node = this.compoundOccurrence(binding, children, origin, data, occurrence);
        compounds.push(node);
        if (kinds.get(name) === "list") {
          captures.get(name)?.push(node);
          if (closeCaptures) appendCaptureView(closeCaptures,name,node);
        } else {
          captures.set(name,node);
          closeCaptures?.set(name,node);
        }
        continue;
      }
      const nodes = children.slice(start, end);
      if (name === origin?.primary) primary = nodes[0] ?? null;
      if (name === origin?.primary && origin.primarySynthetic) continue;
      const views = closeCaptures && nodes.length === 1 && binding.edge
        ? [closeCaptureView(nodes[0],binding.edge,data)] : nodes;
      if (kinds.get(name) === "list") {
        for (const each of nodes) captures.get(name).push(each);
        if (closeCaptures) for (const each of views) appendCaptureView(closeCaptures,name,each);
      } else {
        captures.set(name,nodes[0] ?? null);
        if (views.length) closeCaptures?.set(name,views[0]);
      }
    }
    occurrence.captures = captures;
    occurrence.closeCaptures = closeCaptures;
    // The candidate of the recognizer, for a test that checks it (oracle.js):
    // each binding by the children that it covers, and each ranked option
    // that the production took.
    // A ranked option names its group by the order of the group among the
    // ranked groups of the alternative, which is the written order of the
    // ranked choices of its body, and by the number of those groups.
    const groups = (data.context?.lowered?.ranked?.groups ?? []).filter((/** @type {any} */ group) => group.source === source);
    occurrence.recognized = {
      bindings: parts.bindings.map((/** @type {any} */ binding) => ({ name: binding.name, start: binding.start, end: binding.end, compound: !!binding.compound })),
      options: (parts.options ?? []).map((/** @type {any} */ { option, start, end, group }) => {
        const index = groups.indexOf(group);
        return { option, start, end, ...(index >= 0 ? { group: index, groups: groups.length } : {}) };
      }),
    };
    occurrence.primary = origin?.primary !== undefined ? primary : null;
    // The primary of the rule is that of each compound binding around it.
    for (const node of compounds) node.primary = occurrence.primary && node.children.includes(occurrence.primary) ? occurrence.primary : null;
    occurrence.reading = data.reading;
    occurrence.makeBag = () => this.ruleBag(occurrence, data);
    return occurrence;
  }

  /**
   * A compound binding (docs/notation.md, "Captures"): one node for each visit, over the
   * working children of its visit. It has no result record of its own.
   * @param {any} binding
   * @param {any[]} children the working children of the enclosing node
   * @param {any} origin
   * @param {any} data
   * @param {Occurrence} owner
   */
  compoundOccurrence(binding, children, origin, data, owner) {
    const operand = origin ? compoundOperand(origin.alternative.expr, binding.name) : undefined;
    const node = new Occurrence("compound", {
      span: binding.span, source: this.sourceOf(data.tokens, binding.span[0], binding.span[1]),
      children: children.slice(binding.start, binding.end), origin, operand, reading: data.reading,
    });
    if (binding.edge) {
      const reading = data.reading;
      const {proof,from,to} = binding.edge;
      /** @type {any} */
      let observation;
      node.closeBinding = {...binding.edge,get observation() {
        if (observation !== undefined) return observation;
        const machine = data.closeContext().closes;
        observation = machine?.empty ?? null;
        for (let index = from; observation && index < to; index++) {
          const edge = publicationClose(data,reading,proof).edges[index];
          observation = edge ? machine.concat(observation,edge) : null;
        }
        return observation;
      }};
    }
    node.makeBag = () => this.compoundBag(node, children, binding, data, owner);
    data.viewDerivations.set(node,binding.proof);
    return node;
  }

  /**
   * The bag of a compound binding: that of a termless splice of its operand,
   * from the stage defaults and its primary or sole symbol (docs/notation.md, "Rule bags").
   * @param {any} node
   * @param {any[]} children
   * @param {any} binding
   * @param {any} data
   * @param {Occurrence} owner
   */
  compoundBag(node, children, binding, data, owner) {
    const bag = new Bag();
    const origin = node.origin;
    const evaluator = data.evaluator;
    if (!origin) return bag;
    const document = origin.document;
    if (data.constants.has("DEFAULTS")) {
      bag.splat(() => {
        const fn = evaluator.constantReference("DEFAULTS", origin.rule, { items: [], names: new Map(), document });
        return evaluator.bagOf(evaluator.applyFunction(fn, node, origin.rule, {requestOwner:owner}), origin.rule, { document });
      }, null);
    }
    // A primary inside the operand supplies its bag, and so does the one
    // child of an unranked choice of plain symbols.
    const primary = node.primary;
    if (primary) bag.splat(() => primary.bag(), null);
    else if (node.operand?.choice && isPlainSymbol(node.operand) && node.children.length === 1) {
      const sole = node.children[0];
      bag.splat(() => sole.bag(), null);
    }
    return bag;
  }

  /**
   * @param {any} occurrence
   * @param {any} data
   */
  ruleBag(occurrence, data) {
    const bag = new Bag();
    const origin = occurrence.origin;
    const evaluator = data.evaluator;
    if (!origin) return bag;
    const document = origin.document;
    if (!occurrence.erased && !occurrence.silent && data.constants.has("DEFAULTS")) {
      bag.splat(() => evaluator.working(occurrence, () => {
        const fn = evaluator.constantReference("DEFAULTS", origin.rule, { items: [], names: new Map(), document });
        return evaluator.bagOf(evaluator.applyFunction(fn, occurrence, origin.rule, {requestOwner:occurrence}), origin.rule, { document });
      }), null);
    }
    const terms = [origin.rule.term, origin.alternative.term].filter(Boolean);
    if (occurrence.primary) bag.splat(() => occurrence.primary.bag(), null);
    else if (!terms.length && isPlainSymbol(origin.alternative.expr) && occurrence.children.length === 1 &&
             !hasEmptyAlternative50(origin.rule.alternatives)) {
      const sole = occurrence.children[0];
      bag.splat(() => sole.bag(), null);
    }
    const declared = new Set(occurrence.captures.keys());
    for (const [index, term] of terms.entries()) {
      const shared = index === 0 && origin.rule.term === term;
      evaluator.bag(term.bag, { node: occurrence, workingNode: occurrence, captures: present(occurrence.captures), declared, shared, items: [], names: new Map(), document }, bag);
    }
    if (occurrence.erased || occurrence.silent) bag.write(["image", "value"], valued(""), null);
    return bag;
  }

  /**
   * @param {any} tokens
   * @param {any} start
   * @param {any} end
   */
  sourceOf(tokens, start, end) {
    if (start === end) {
      const at = this.emptySource(tokens, start);
      return [at, at];
    }
    const table = sourceRanges(tokens);
    // Two blocks of a power of two cover the span (a sparse table), so a
    // deep tree does not scan its text once for each node.
    const level = 31 - Math.clz32(end - start);
    const width = 1 << level;
    const [from, to] = [table.from[level], table.to[level]];
    return [Math.min(from[start], from[end - width]), Math.max(to[start], to[end - width])];
  }

  /**
   * @param {any} tokens
   * @param {any} at
   */
  emptySource(tokens, at) {
    if (at > 0) return tokens[at - 1].source[1];
    return tokens.length ? tokens[0].source[0] : 0;
  }

  /**
   * The tokens that the root hands on (docs/notation.md, "Emission").
   * @param {any} root
   * @param {any} data
   */
  publish(root, data) {
    const mask = data.mask;
    data.outputKeys = mask;
    const tokens = [];
    /** @type {any[]} */
    const synthetic = [];
    // The tokens that each executed emission yields, forwarded ones
    // included, in output order (engine §11.4, rule 2).
    /** @type {Map<any, any[]>} */
    const yields = new Map();
    // A rule with no %emit hands on what its children hand on. Such chains
    // can be as deep as the text, so the walk uses its own stack.
    /**
     * @param {any} start
     * @param {boolean} [published] whether the tokens are output, so that
     * their emissions yield them
     */
    const outputs = (start, published = true) => {
      const result = [];
      const stack = [start];
      while (stack.length) {
        const node = stack.pop();
        if (node.kind === "compound") {
          for (let index = node.children.length - 1; index >= 0; index--) stack.push(node.children[index]);
          continue;
        }
        if ((node.kind !== "rule" && node.kind !== "splice") || node.erased || node.silent) continue;
        if (!node.origin?.rule.emit) {
          for (let index = node.children.length - 1; index >= 0; index--) stack.push(node.children[index]);
          continue;
        }
        const entries = emitted(node, published);
        if (published) yields.set(node, entries.map((/** @type {any} */ entry) => entry.token));
        for (const entry of entries) result.push(entry);
      }
      return result;
    };
    /**
     * @param {any} node
     * @param {boolean} [published]
     */
    const emitted = (node, published = true) => {
      const emit = node.origin.rule.emit;
      // A unit that no output token holds, such as a unit of a satellite
      // branch, needs only its place. Its face reads its image and classes.
      /** @param {any} occurrence @param {any} place @param {any} [by] */
      const made = (occurrence, place, by) => published ? this.token(occurrence, place, data, mask, by)
        : { span: occurrence.span, source: occurrence.source };
      if (!emit.items.length) {
        if (node.kind !== "splice") return [{ node, token: made(node, node) }];
        // A splice has no node to publish, so bare emission makes one at
        // the place of the call, with the whole bag of the call.
        const projection = new Occurrence("projection", { producer: node, part: node, item: 0, span: node.span, source: node.source });
        projection.makeBag = () => node.bag();
        synthetic.push(projection);
        return [{ node: projection, token: made(projection, node) }];
      }
      const list = [];
      const scope = { node, captures: present(node.captures), declared: new Set(node.captures.keys()), items: [], names: new Map(), document: node.origin.document };
      emit.items.forEach((/** @type {any} */ item, /** @type {any} */ itemIndex) => {
        if (!item.gates.every((/** @type {any} */ gate) => data.features.has(gate.feature) !== gate.negated)) return;
        // A part of an item with no place of its own stands at the place
        // of the item, or of the rule (validate.js, withOwner50).
        const owner = item.at ?? node.origin.rule.at;
        if (item.guard && !data.evaluator.owned(owner, () => data.evaluator.truth(item.guard, scope))) return;
        if (item.insert) {
          const inserted = new Occurrence("insertion", { producer: node, item: itemIndex, span: null, source: null });
          inserted.makeBag = () => data.evaluator.owned(owner, () => data.evaluator.bag(item.term.bag, scope));
          synthetic.push(inserted);
          list.push({ insertion: inserted });
          return;
        }
        const part = item.capture === "" ? node : scope.captures.get(item.capture);
        // The part of a braced item is one node. A route that does not bind
        // the capture has no part there, so the item gives no token, as a
        // forward of an absent capture hands on nothing.
        if (item.term !== undefined && (part === undefined || part === null)) return;
        if (item.term === undefined) {
          const parts = Array.isArray(part) ? part : part ? [part] : [];
          for (const each of parts) for (const entry of outputs(each, published)) list.push({ ...entry, item: itemIndex, listed: Array.isArray(part) });
          return;
        }
        if (Array.isArray(part)) throw evaluationError("a braced output item needs a node", item.at, node.origin.document);
        // A braced item cannot project a compound binding (docs/notation.md,
        // "Captures").
        if (part.kind === "compound") throw evaluationError(`a braced item cannot take the compound binding $${item.capture} as its part`, item.at, node.origin.document);
        const projection = new Occurrence("projection", { producer: node, part, item: itemIndex, span: part.span, source: part.source });
        projection.makeBag = () => {
          const bag = new Bag();
          bag.copy("value", () => part.bag(), null);
          bag.copy("image", () => part.bag(), null);
          return data.evaluator.owned(owner, () => data.evaluator.bag(item.term.bag, scope, bag));
        };
        synthetic.push(projection);
        list.push({ node: projection, token: made(projection, part), item: itemIndex });
      });
      // An insertion stands at the start of the first token that the items
      // after it hand on, or at the end of the node.
      for (let index = list.length - 1, anchor = null; index >= 0; index--) {
        /** @type {any} */
        const entry = list[index];
        if (entry.insertion) {
          /** @type {any} */
          const inserted = entry.insertion;
          const at = anchor ? anchor.span[0] : node.span[1];
          const point = anchor ? anchor.source[0] : this.sourceOf(data.tokens, node.span[0], node.span[1])[1];
          const source = anchor ? [point, point] : (node.span[1] > node.span[0] ? [data.tokens[node.span[1] - 1].source[1], data.tokens[node.span[1] - 1].source[1]] : [point, point]);
          inserted.span = [at, at];
          inserted.source = source;
          list[index] = { node: inserted, token: made(inserted, inserted, node.rule) };
        } else anchor = entry.token;
      }
      coversInOrder(list, node, emit);
      return list;
    };
    for (const { node, token } of outputs(root)) tokens.push(Object.assign(token, { node }));
    root.synthetic = synthetic;
    root.yields = yields;
    // The faces of the units that the tokens show, before the stage commits
    // its output (engine §11.3). A satellite branch with an emission list
    // shows the units that its list selects, which yield no output token.
    publishFaces(tokens, node => emitted(node, false).map((/** @type {any} */ entry) => entry.node));
    // The places are nondecreasing, and the nonempty spans are disjoint. An
    // empty token between two covers hides neither from the other, so the
    // check keeps the end of the last nonempty span.
    let lastStart = -Infinity, lastEnd = -Infinity;
    for (const token of tokens) {
      const [start, end] = token.span;
      if (start < lastStart || start < end && start < lastEnd) {
        throw new GencmuError("grammar", "two tokens have places that overlap or stand out of order");
      }
      lastStart = start;
      if (start < end) lastEnd = end;
    }
    return tokens;
  }

  /**
   * The keys of the effective output mask of an invocation: the members of
   * the final version of $OUTPUTS, which the runtime evaluator computes with
   * the features and the permission set of the invocation, and the two
   * strings. The mask is a key set: a valued entry fails at its writer,
   * whose payload stays dormant.
   * @param {any} data
   * @returns {Set<string>}
   */
  maskKeys(data) {
    const value = data.evaluator.constantReference("OUTPUTS", null, { items: [], names: new Map() });
    if (!(value instanceof Bag)) throw new GencmuError("grammar", "$OUTPUTS must be a key set", this.finalPlace("OUTPUTS"));
    for (const key of value.keys()) {
      if (value.entry(key) === BARE) continue;
      const site = value.winner(key)?.site;
      throw new GencmuError("grammar", `$OUTPUTS cannot give the key ${key} a value`,
        { ...(site?.document ? { document: site.document } : this.finalPlace("OUTPUTS")), ...(site?.at ? { line: site.at[0], column: site.at[1] } : {}) });
    }
    return new Set([...value.keys(), "value", "image"]);
  }

  /**
   * @param {any} node
   * @param {any} place
   * @param {any} data
   * @param {any} mask
   * @param {any} [insertedBy]
   */
  token(node, place, data, mask, insertedBy) {
    // The bag of the node installs its entries, which checks its engine
    // memberships before the mask (evaluate.js, checkInstallation).
    const bag = node.bag();
    // A published token needs both strings (docs/engine.md, "5. Values, images and text").
    for (const key of ["value", "image"]) {
      const entry = bag.entry(key);
      if (entry === null) {
        const deletion = bag.deletionSite(key);
        const where = deletion?.at ? deletion : constructorSite(node);
        throw evaluationError(`the token of ${node.rule ?? node.producer?.rule ?? "a node"} can have no ${key}`, where?.at, where?.document);
      }
      if (entry === BARE || typeof forceNodeString(bag, key, entry) !== "string") throw nodeStringError(bag, key);
    }
    /** @type {[string, import("./bag.js").Entry][]} */
    const entries = [];
    for (const key of bag.keys()) {
      if (!mask.has(key)) continue;
      const entry = bag.entry(key);
      // The stage boundary ends the evidence of the entries inside a payload.
      // Each payload inside it is forced first, so that a store that fails
      // fails before the token leaves the stage.
      entries.push([key, entry === BARE ? BARE : valued(withoutNestedEvidence(forceStored(entry.deferred.force())))]);
    }
    const props = Bag.from(entries);
    const text = data.sourceText.slice(place.source[0], place.source[1]).join("");
    return new Token50({ text, props, span: place.span, source: place.source, insertedBy });
  }
}

/**
 * Checks that the covers of the items of one emission list are disjoint and
 * stand in input order (docs/notation.md, "Emission"). A failure stands at
 * the later item of the two.
 * @param {any[]} list the entries of the list, each with its token and item
 * @param {any} node the node whose emission runs
 * @param {any} emit the emission of its rule
 */
function coversInOrder(list, node, emit) {
  const shown = node.origin.rule.name;
  /** @type {any} */
  let last = null;
  /** @type {any} */
  let lastCover = null;
  for (const entry of list) {
    if (entry.item === undefined) continue;
    const [start, end] = entry.token.span;
    /** @param {string} description */
    const fail = description => {
      const at = emit.items[entry.item]?.at ?? emit.at;
      throw evaluationError(`the emission of ${shown} ${description}`, at, node.origin.document);
    };
    if (last && entry.item !== last.item && start < last.token.span[0]) {
      fail(entry.listed && last.listed ? "lists its covers out of the input order of their parts on two visits of a repetition"
        : "lists its covers out of the input order of their parts");
    }
    if (lastCover && entry.item !== lastCover.item && start < end && start < lastCover.token.span[1]) fail("covers input that another of its items covers");
    last = entry;
    if (start < end) lastCover = entry;
  }
}

/**
 * A stored value with each payload inside it forced, which checks its
 * store (docs/engine.md, "Load and specialization").
 * @param {any} value
 * @returns {any}
 */
function forceStored(value) {
  if (Array.isArray(value)) for (const item of value) forceStored(item);
  else if (value instanceof Bag) {
    for (const key of value.keys()) {
      const entry = value.entry(key);
      if (entry !== BARE && entry !== null) forceStored(entry.deferred.force());
    }
  }
  return value;
}

/**
 * The scope of the recognizer's evaluator on a chosen derivation, as the
 * format 49 stage builds it for emission.
 */
class LateScope {
  /**
   * @param {any} node
   * @param {any} context
   * @param {{root: any, first: Map<number, Set<string>> | null, last: Map<number, Set<string>> | null}} reading
   */
  constructor(node, context, reading) {
    this.node = node;
    this.context = context;
    this.reading = reading;
  }

  /** @param {any} name */
  treeIdentityOf(name) {
    if (name === "") return derivationIdentity(this.context, this.node, true);
    return derivationIdentity(this.context, capturedNode(this.node, name));
  }

  /**
   * Whether a rule or terminal of the args starts where the receiver ends,
   * or ends where it starts, in the chosen reading. A non-empty node of a
   * rule or a written token counts, as in the emission of format 49.
   * @param {any} atom
   * @param {{start:number,end:number}} [span]
   */
  boundary(atom, span = this.capture(atom.receiver.capture)) {
    checkDefaultNeighbor50(this.context,atom);
    if (!this.reading.first || !this.reading.last) {
      /** @type {Map<number, Set<string>>} */
      const first = new Map();
      /** @type {Map<number, Set<string>>} */
      const last = new Map();
      /**
       * @param {Map<number, Set<string>>} map
       * @param {number} at
       * @param {string} name
       */
      const offer = (map, at, name) => {
        let names = map.get(at);
        if (!names) map.set(at, names = new Set());
        names.add(name);
      };
      const root = this.reading.root;
      const edges = /** @type {any} */ (this.reading).unitEdges;
      for (const name of edges?.before ?? []) offer(last, root.start, name);
      for (const name of edges?.after ?? []) offer(first, root.end, name);
      const pending = [root];
      while (pending.length) {
        const node = pending.pop();
        if (node.start < node.end) {
          const name = "read" in node ? node.read.terminal : node.production.helper ? null : node.production.lhs;
          if ("read" in node) for (const selector of readNeighborOffers50(this.context,node.read.terminal,node.start,node.end,node.read.unit)) {
            offer(first,node.start,selector);
            offer(last,node.end,selector);
          }
          if (name !== null) {
            offer(first, node.start, name);
            offer(last, node.end, name);
          }
        }
        if (!("read" in node)) for (const child of node.children) pending.push(child);
      }
      this.reading.first = first;
      this.reading.last = last;
    }
    const followed = atom.method === "followed-by";
    const offers = (followed ? this.reading.first : this.reading.last).get(followed ? span.end : span.start);
    if (!offers) return false;
    const targets = atom.args.map(boundaryTargetName);
    if (targets.some((/** @type {string} */ target) => offers.has(target))) return true;
    const machine = this.context.boundaries;
    if (machine?.faultBits) {
      /** @param {Iterable<string>} names */
      const mask = names => {
        let bits = 0n;
        for (const name of names) bits |= machine.names.get(name) ?? 0n;
        return bits;
      };
      const failure = machine.offeredFault(mask(targets),mask(offers));
      if (failure) throw failure;
    }
    return false;
  }

  /** @param {any} name */
  capture(name) {
    /** @param {any} node */
    const tagsOf = node => "read" in node
      ? node.read.unit?.token.tags ?? this.context.tokens[node.read.token].tags
      : this.context.interner.get(node.item.tagId);
    if (name === "") {
      return { observation: this.node.item?.observation, structure: this.node.item ? workingStructure(this.context, this.node.item) : -1,
        patterns: this.context.patterns, start: this.node.start, end: this.node.end, tags: tagsOf(this.node) };
    }
    const production = this.node.production;
    // A compound binding (docs/notation.md, "Captures") spans the children of its operand,
    // and a pattern reads it as an anonymous node over their pieces.
    const compound = production.compounds?.find((/** @type {any} */ item) => item.name === name);
    if (compound) {
      const children = this.node.children;
      const start = compound.from > 0 ? children[compound.from - 1].end : this.node.start;
      const end = compound.to > compound.from ? children[compound.to - 1].end : start;
      const machine = this.context.patterns;
      const prefix = machine && compound.pieces ? compoundPrefix(machine, production, compound, this.node.item.slots, { searched: 0 }) : -1;
      const scope = this;
      /** @type {any} */
      let tags = null;
      return { observation: null, structure: prefix >= 0 ? machine.node(null, prefix) : -1, patterns: machine, start, end,
        ...(prefix >= 0 ? { patternName: null, patternPrefix: prefix } : {}),
        get tags() {
          if (tags === null) {
            const own = compound.tags ? asSet(/** @type {any} */ (evaluate(scope.context, compound.tags, scope))) : tagSet();
            tags = compoundTags(scope.context, scope.context, production, compound, scope.node.item.slots, scope, start, end, own);
          }
          return tags;
        } };
    }
    const child = capturedNode(this.node, name);
    let captured = this.node.item.slots;
    while (captured && captured.index !== production.captureSlot.get(name)) captured = captured.parent;
    const observation = captured?.observation ?? ("read" in child
      ? terminalObservation(this.context, child.read.terminal, child.start)
      : child.item.observation);
    return { observation, structure: captured?.structure ?? ("read" in child ? structuralRead(this.context, child.read.terminal, child.start) : child.item.structure),
      patterns: this.context.patterns, start: captured?.start ?? child.start, end: captured?.end ?? child.end,
      tags: tagsOf(child), action50:captured?.action50 };
  }
}

// The fields of a body record that hold bodies.
/** @param {any} node @returns {boolean} */
function hasUnresolvedParameters(node) {
  return node && typeof node === "object" &&
    (typeof node.param === "string" || Object.values(node).some(hasUnresolvedParameters));
}

/**
 * Resolve forwarded parts of a marked expression on the selected call chain.
 * @param {any} node @param {any} entry @returns {any}
 */
function reachedExpression50(node,entry) {
  if (!node || typeof node !== "object") return node;
  if (Array.isArray(node)) return node.map(child => reachedExpression50(child,entry));
  const from = FORWARDED_EXPRESSION50.get(node);
  if (from) {
    let caller = entry?.parent;
    while (caller && caller.call.instance !== from.instance) caller = caller.parent;
    const expression = caller?.call.args[from.index]?.expression;
    return expression ? reachedExpression50(expression,caller) : node;
  }
  const pairs = Object.entries(node);
  const parts = pairs.map(([key,child]) => key === "at" ? child : reachedExpression50(child,entry));
  if (pairs.every(([,child],index) => child === parts[index])) return node;
  const result = Object.fromEntries(pairs.map(([key],index) => [key,parts[index]]));
  const site = ARGUMENT_SOURCE50.get(node);
  if (site) ARGUMENT_SOURCE50.set(result,site);
  return result;
}

/** @param {Set<string>} tags @param {string} key @param {boolean} valued */
function addKeyFacts50(tags,key,valued) {
  if (isVisibleKey(key)) tags.add(key);
  tags.add(presentTag(key));
  if (valued) tags.add(payloadTag(key));
}

/**
 * Stage a bound bag's available keys and its faults for the recognizer.
 * An entry read follows the bag's normal last-writer order.
 * @param {Bag} bag @param {(error:GencmuError)=>GencmuError} locate
 */
function argumentBag50(bag,locate) {
  const keys = bag.candidateKeys();
  const set = new Set();
  /** @type {{error:GencmuError,key?:string,payload?:boolean}[]} */
  const failures = [];
  for (const key of keys) {
    let entry;
    try {
      entry = bag.entry(key);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      failures.push({ key, error:locate(error) });
      continue;
    }
    if (entry === null) continue;
    addKeyFacts50(set,key,entry !== BARE);
    if (entry === BARE) continue;
    try {
      set.add(payloadTag(key, entry.deferred.force()));
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      failures.push({ key, error:locate(error), payload: true });
    }
  }
  try {
    bag.readUnlistedKey();
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    failures.push({ error:locate(error) });
  }
  return { set: tagSet(set), failures, keys };
}

const PUBLICATION_TARGET_METHODS = new Set(["followed-by", "preceded-by", "tags", "without-elision-except"]);

/**
 * The expression that a template argument gives in an expression position.
 * A format 50 argument holds its expression or its string literal.
 * @param {any} arg
 */
function expressionOfArgument(arg) {
  if (arg && typeof arg === "object" && arg.expression !== undefined) return arg.expression;
  if (arg && typeof arg === "object" && arg.literal !== undefined && Object.keys(arg).every(key => key === "literal" || key === "at")) return arg.literal;
  return argumentExpression(arg);
}

/**
 * The body form of a template argument.
 * @param {any} arg
 * @returns {any}
 */
function argumentBody(arg) {
  if (!arg || typeof arg !== "object") return arg;
  if (arg.targets) return { choice: argumentTargets(arg).map(argumentBody) };
  if (arg.rule !== undefined) return { ref: arg.rule };
  if (arg.tag !== undefined || arg.terminal !== undefined) return { ref: arg.tag ?? arg.terminal };
  if (arg.body !== undefined) return arg.body;
  if (arg.splice !== undefined) return { splice: arg.splice };
  if (arg.wildcard !== undefined) return { wildcard: arg.wildcard };
  if (arg.range !== undefined) return { range: arg.range };
  if (arg.literal !== undefined) return { literal: arg.literal };
  if (typeof arg.string === "string") return { literal: arg };
  return arg;
}

/** @param {any} root */
function treeHasElided(root) {
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.kind === "elided") return true;
    for (const child of node.children) stack.push(child);
  }
  return false;
}

/**
 * The reports of one reading in preorder (engine §12.1): each live rule
 * node supplies its own reports, and each live input leaf the reports
 * that its token carries. Erased subtrees supply nothing.
 * @param {any} root
 * @param {any[]} input the input tokens of the stage
 * @param {{kind: string, node: any, diagnostic: any}[]} own
 * @returns {{kind: string, diagnostic: {own: boolean, record: any}}[]}
 */
export function readingCollection(root, input, own) {
  /** @type {Map<any, {kind: string, diagnostic: any}[]>} */
  const byNode = new Map();
  for (const entry of own) {
    if (!byNode.has(entry.node)) byNode.set(entry.node, []);
    /** @type {any[]} */ (byNode.get(entry.node)).push(entry);
  }
  const result = [];
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (node.erased || node.silent) continue;
    for (const entry of byNode.get(node) ?? []) result.push({ kind: entry.kind, diagnostic: { own: true, record: entry.diagnostic } });
    if (node.kind === "token") {
      if (node.family && node.producer) stack.push(node.producer);
      else for (const kind of ["errors", "warnings"]) for (const record of input[node.token][kind] ?? []) result.push({ kind, diagnostic: { own: false, record } });
    }
    for (let index = node.children.length - 1; index >= 0; index--) stack.push(node.children[index]);
  }
  return result;
}

/**
 * The written form of a terminal in public data: its name, then its test
 * (docs/output.md, "expected"). A test of tags writes each private fact by
 * its public spelling. The origin fact of a written token stands for the
 * test of _Elided with the opposite sign, and the facts of a key stand for
 * the key. A literal and a value test keep their written form.
 * @param {any} symbol
 * @returns {string}
 */
function publicSymbol(symbol) {
  return symbol.test ? symbol.name + publicTest(symbol.test) : symbol.name;
}

/**
 * @param {any} test the typed test of the recognizer (grammar.js, symbolTest)
 * @returns {string}
 */
function publicTest(test) {
  const inner = test.inner ? publicTest(test.inner) : "";
  if (test.op !== "tags") return inner + test.written.slice(test.inner ? test.inner.written.length : 0);
  /** @type {string[]} */
  const parts = [];
  for (const [names, negated] of [[test.positive, false], [test.negative, true]]) {
    for (const name of names) {
      const fact = privateFact(name);
      if (fact?.kind === "written") parts.push(negated ? "_Elided" : "¬_Elided");
      // A fact that marks a failure is no requirement of the written test.
      else if (fact?.kind === "refuse" || fact?.kind === "rulefault") continue;
      else if (fact) parts.push(`${negated ? "¬" : ""}${fromHex(fact.key)}${fact.kind === "payload" && fact.value !== undefined ? `=${fromHex(fact.value)}` : ""}`);
      else parts.push(`${negated ? "¬" : ""}${name}`);
    }
  }
  const key = (/** @type {string} */ part) => part.replace(/^¬/, "");
  parts.sort((left, right) => compareCodePoints(key(left), key(right)) || compareCodePoints(left, right));
  return `${inner}<${parts.join(" ")}>`;
}

/** @param {string} hex the hexadecimal form of a private fact's text, as the bridge writes it */
function fromHex(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let index = 0; index < bytes.length; index++) bytes[index] = parseInt(hex.slice(2 * index, 2 * index + 2), 16);
  return new TextDecoder().decode(bytes);
}

/**
 * The lowered grammar with a table for each classifier that the recognizer
 * reads. A table looks a string up in the index of the effective version of
 * its constant, with the features and the input of this parse. The table
 * evaluates its constant and checks its entries at its first lookup, so a
 * classifier that no parse reaches stays dormant (docs/engine.md,
 * "Classification").
 * @param {any} lowered
 * @param {any} data
 */
function classifiersFor(lowered, data) {
  if (!lowered.classifiers.size) return lowered;
  const classifiers = new Map();
  for (const name of lowered.classifiers.keys()) {
    const constant = classifierConstant(name);
    classifiers.set(name, new ClassTable(() => {
      const lexicon = data.evaluator.constantReference(constant, null, { items: [], names: new Map() });
      if (!(lexicon instanceof Bag)) throw new GencmuError("grammar", `$${constant} is not a bag, so it cannot classify`);
      return classIndex(lexicon, `$${constant}`);
    }));
  }
  return { ...lowered, classifiers };
}

/**
 * The recognizer's view of a classifier index: the classes of a string as
 * a tag set, computed on the first lookup of the string.
 * @extends {Map<string, Set<string>>}
 */
class ClassTable extends Map {
  /** @param {() => import("./evaluate.js").ClassIndex} index the index, built at the first lookup */
  constructor(index) {
    super();
    this.build = index;
    /** @type {import("./evaluate.js").ClassIndex | null} */
    this.index = null;
  }

  /**
   * @override
   * @param {string} spelling
   */
  get(spelling) {
    let classes = super.get(spelling);
    if (!classes) {
      this.index ??= this.build();
      super.set(spelling, classes = tagSet(this.index.classes(spelling)));
    }
    return classes;
  }
}

/**
 * The recognizer's form of a closed part: its truth, or its lowered form
 * where its early evaluation failed.
 * @param {any} value
 * @returns {any}
 */
function foldedPart(value) {
  if (value === true) return DOM_TRUE;
  if (value === false || value === undefined || value === null) return DOM_FALSE;
  return value;
}

/**
 * The written place of the constructor of a node: the emission item of a
 * braced item or an insertion, or else the emission or the alternative of
 * its rule.
 * @param {any} node
 * @returns {{document?: string, at?: any} | undefined}
 */
function constructorSite(node) {
  const producer = node.producer;
  if (producer?.origin && node.item !== undefined) {
    const emit = producer.origin.rule.emit;
    return { document: producer.origin.document, at: emit?.items[node.item]?.at ?? emit?.at };
  }
  const origin = node.origin ?? producer?.origin;
  if (!origin) return undefined;
  return { document: origin.document, at: origin.rule.emit?.at ?? origin.alternative?.at ?? origin.rule.at };
}

/**
 * The occurrence tree in the form of a format 49 result tree, for the
 * check of elision-only: a splice is a rule node with its children, and an
 * elided leaf has its default as its value. It is built without recursion,
 * as a left chain can be as deep as its text.
 * @param {any} root
 * @returns {any}
 */
function elisionView(root) {
  /** @type {Map<any, any>} */
  const built = new Map();
  /** @type {[any, boolean][]} */
  const stack = [[root, false]];
  while (stack.length) {
    const [node, expanded] = /** @type {[any, boolean]} */ (stack.pop());
    if (built.has(node)) continue;
    if (node.kind === "elided") {
      built.set(node, { kind: "elided", terminal: node.terminal, family:node.family, span: node.span, source: node.source, ...(node.default !== undefined ? { value: node.default } : {}) });
      continue;
    }
    if (node.kind !== "rule" && node.kind !== "splice") {
      built.set(node, node);
      continue;
    }
    if (!expanded) {
      stack.push([node, true]);
      for (let index = node.children.length - 1; index >= 0; index--) stack.push([node.children[index], false]);
      continue;
    }
    built.set(node, { kind: "rule", rule: node.rule, span: node.span, source: node.source, tags: node.tags, children: node.children.map((/** @type {any} */ child) => built.get(child)) });
  }
  return built.get(root);
}

// A tree of the format 49 result as occurrences, for a displayed reading.
/** @param {any} root */
function fromResultTree(root) {
  /** @param {any} node */
  const build = node => {
    if (node.kind === "token") return new Occurrence("token", { terminal: node.terminal, token: node.token, span: node.span, source: node.source });
    if (node.kind === "elided") {
      return new Occurrence("elided", { terminal: node.terminal, span: node.span, source: node.source,
        ...(node.value !== undefined ? { default: node.value } : {}) });
    }
    return new Occurrence("rule", { rule: node.rule, span: node.span, source: node.source, children: node.children.map(build) });
  };
  return build(root);
}

// A ranking action as the wire spells it in a witness.
/** @param {any} action */
function wireAction(action) {
  if (action.kind === "read") return { read: { token: action.token, terminal: action.terminal } };
  const { production, origin, end } = action.item;
  return { close: { rule: production.owner, production: production.sourceId ?? production.id, span: [origin, end] } };
}

/** @param {any} action */
function wireWitness(action) {
  if (action.kind === "read") return { read: { token: action.token, terminal: action.terminal } };
  if (action.kind === "elided") return { elided: { at: action.at, terminal: action.terminal } };
  return { close: { rule: action.rule, production: action.production, span: action.span } };
}

/** @param {any} captures */
function present(captures) {
  const map = new Map();
  for (const [name, value] of captures) if (value !== null) map.set(name, value);
  return map;
}

/**
 * The operand of the compound capture of a name in a body.
 * @param {any} node
 * @param {string} name
 * @returns {any}
 */
function compoundOperand(node, name) {
  const stack = [node];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;
    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
      continue;
    }
    if (current.capture === name && current.expr && isCompoundCapture50(current)) return current.expr;
    for (const value of Object.values(current)) if (value && typeof value === "object") stack.push(value);
  }
  return undefined;
}

/** @param {any} derivation */
function isOmission(derivation) {
  const production = derivation.production;
  return production.helper && production.elided && derivation.children.length === 0;
}

/**
 * Bind an implicit predicate item to the same slot as an explicit root.
 * An inner lambda binds its own item.
 * @param {any} node @param {string} name @returns {any}
 */
function witnessPredicate(node,name) {
  if (!node || typeof node !== "object" || node.lambda !== undefined) return node;
  if (Array.isArray(node)) return node.map(item => witnessPredicate(item,name));
  if (node.item) return {capture:name};
  const copy = Object.fromEntries(Object.entries(node).map(([key,value]) => [key,witnessPredicate(value,name)]));
  if (node.method === "parse") selectedQuerySites.set(copy,selectedQuerySites.get(node) ?? node);
  if ((copy.method || copy.property) && !copy.receiver) copy.receiver = {capture:name};
  return copy;
}

/**
 * Follow the exact selected call path, including helpers and forwarding
 * calls. A repeated specialization can have another supplying glyph.
 * @param {{origin:any,proof:any,reading:any}} marker @param {any} at @param {any} document
 */
function selectedMarkerError(marker,at,document) {
  let {origin,proof} = marker;
  const {reading} = marker;
  const error = evaluationError(origin.marker,at,document);
  if (origin.index < 0) return error;
  if (!reading.parents) {
    reading.parents = new WeakMap();
    const pending = [reading.root];
    while (pending.length) {
      const parent = pending.pop();
      parent.children?.forEach((/** @type {any} */ child, /** @type {number} */ index) => {
        reading.parents.set(child,{parent,index});
        pending.push(child);
      });
    }
  }
  for (let edge; (edge = reading.parents.get(proof)); proof = edge.parent) {
    const call = edge.parent.production.rhs[edge.index]?.callSites50;
    if (call?.instance !== origin.instance) continue;
    const actual = followActual50(origin,call,error);
    if ("error" in actual) return actual.error;
    origin = actual.origin;
  }
  return error;
}

/** @param {Map<string,any>} captures @param {string} name @param {Occurrence} value */
function appendCaptureView(captures,name,value) {
  if (!captures.has(name)) captures.set(name,[]);
  captures.get(name).push(value);
}

/**
 * An expression reads the binding's edge. The occurrence keeps its own
 * proof when its producer later reads a field or forwards a token.
 * @param {Occurrence} node @param {{proof:any,index:number}} edge @param {any} data
 */
function closeCaptureView(node,edge,data) {
  return Object.assign(Object.create(node), {
    closeBinding:closeBindingOf(data,data.reading,edge.proof,edge.index),
    bag:() => node.bag(),
  });
}

/** @param {any} occurrence @param {any} context */
function terminalClose(occurrence,context) {
  return occurrence?.kind === "token"
    ? terminalObservation(context,occurrence.terminal,occurrence.span[0]) : null;
}

/** @param {any} data @param {any} reading @param {any} proof */
function publicationClose(data,reading,proof) {
  reading.closes ??= selectedCloses(data.closeContext(),reading.root);
  return reading.closes.get(proof);
}

/** @param {any} data @param {any} reading @param {any} proof @param {number} [index] */
function closeBindingOf(data,reading,proof,index) {
  return {proof,index,get observation() {
    const close = publicationClose(data,reading,proof);
    return index === undefined ? close.observation : close.edges[index];
  }};
}

/**
 * The children of a rule derivation with its helpers expanded in place,
 * and the range of children that each capture binds.
 * @param {any} derivation @param {boolean} retainCloses
 */
function expandHelpers(derivation,retainCloses) {
  const items = [];
  const calls = [];
  /** @type {any[]} */
  const bindings = [];
  // The options that the recognizer took in the ranked groups of the
  // production, by the tokens that each spans, with the lowered group.
  /** @type {{option: number, start: number, end: number, group: any}[]} */
  const options = [];
  /** @type {{node: any, index: number, closing?: any[], open?: Map<any, any>}[]} */
  const stack = [{ node: derivation, index: 0 }];
  // A compound binding of a production (engine §3.5) covers the children
  // from its first position to its last, and its window runs between the
  // boundaries at those positions.
  /** @param {{node: any, index: number, open?: Map<any, any>}} frame @param {number} index */
  const compounds = (frame, index) => {
    const ranges = frame.node.production.compounds;
    if (!ranges) return;
    const children = frame.node.children;
    const at = index < children.length ? children[index].start : frame.node.end;
    for (const range of ranges) {
      if (range.to !== index || range.from === index) continue;
      const binding = frame.open?.get(range);
      binding.end = items.length;
      binding.span[1] = at;
    }
    for (const range of ranges) {
      if (range.from !== index) continue;
      const proof = { production: { helper: true, rhs: frame.node.production.rhs.slice(range.from,range.to) },
        children: children.slice(range.from,range.to) };
      const binding = { name: range.name, start: items.length, end: items.length, compound: true, span: [at, at], proof,
        ...(retainCloses && {edge:{proof:frame.node,from:range.from,to:range.to}}) };
      bindings.push(binding);
      if (range.to > index) (frame.open ??= new Map()).set(range, binding);
    }
  };
  while (stack.length) {
    const frame = /** @type {{node: any, index: number, closing?: any[], open?: Map<any, any>}} */ (stack.at(-1));
    if (frame.index >= frame.node.children.length) {
      compounds(frame, frame.index);
      stack.pop();
      for (const binding of frame.closing ?? []) binding.end = items.length;
      continue;
    }
    compounds(frame, frame.index);
    const index = frame.index++;
    const child = frame.node.children[index];
    const names = frame.node.production.captures.filter((/** @type {any} */ capture) => capture.index === index).map((/** @type {any} */ capture) => capture.name);
    if (!("read" in child) && child.production.helper && !child.production.spliceOf && !isOmission(child)) {
      if (child.production.rankedGroup && typeof child.production.rankedOption === "number") {
        options.push({ option: child.production.rankedOption, start: child.start, end: child.end, group: child.production.rankedGroup });
      }
      const edge = retainCloses ? {proof:frame.node,index} : undefined;
      const opened = names.map((/** @type {any} */ name) => ({ name, start: items.length, end: items.length, edge }));
      for (const binding of opened) bindings.push(binding);
      stack.push({ node: child, index: 0, closing: opened });
      continue;
    }
    items.push(child);
    calls.push(frame.node.production.rhs[index]?.callSites50);
    const edge = retainCloses && names.length ? {proof:frame.node,index} : undefined;
    for (const name of names) bindings.push({ name, start: items.length - 1, end: items.length, edge });
  }
  return { items, calls, bindings, options };
}

/** @type {WeakMap<any[], {from: number[][], to: number[][]}>} */
const sourceRangeTables = new WeakMap();

/**
 * The least start and the greatest end of the source of each block of
 * tokens whose length is a power of two.
 * @param {any[]} tokens
 */
function sourceRanges(tokens) {
  let table = sourceRangeTables.get(tokens);
  if (table) return table;
  const from = [tokens.map(token => token.source[0])];
  const to = [tokens.map(token => token.source[1])];
  for (let width = 1; width * 2 <= tokens.length; width *= 2) {
    const [lastFrom, lastTo] = [/** @type {number[]} */ (from.at(-1)), /** @type {number[]} */ (to.at(-1))];
    const count = tokens.length - width * 2 + 1;
    from.push(Array.from({ length: count }, (_, index) => Math.min(lastFrom[index], lastFrom[index + width])));
    to.push(Array.from({ length: count }, (_, index) => Math.max(lastTo[index], lastTo[index + width])));
  }
  table = { from, to };
  sourceRangeTables.set(tokens, table);
  return table;
}

/**
 * The support of each node of a tree (engine §11.4): its live input leaves,
 * as sorted disjoint ranges. An erased subtree has none. The walk keeps
 * its own stack, since a tree can be as deep as its text.
 * @param {any} root
 */
function supports(root) {
  /** @type {Map<any, number[][]>} */
  const result = new Map();
  /** @type {[any, boolean][]} */
  const stack = [[root, false]];
  while (stack.length) {
    const [node, expanded] = /** @type {[any, boolean]} */ (stack.pop());
    if (node.erased || node.silent) {
      result.set(node, []);
      continue;
    }
    if (node.kind === "token") {
      result.set(node, [node.advance ?? [node.token, node.token + 1]]);
      continue;
    }
    if (!expanded) {
      stack.push([node, true]);
      for (const child of node.children) stack.push([child, false]);
      continue;
    }
    /** @type {number[][]} */
    const ranges = [];
    for (const child of node.children) {
      for (const [start, end] of result.get(child) ?? []) {
        const last = ranges.at(-1);
        if (last && start <= last[1]) last[1] = Math.max(last[1], end);
        else ranges.push([start, end]);
      }
    }
    result.set(node, ranges);
  }
  return result;
}

/**
 * Whether two supports share a leaf.
 * @param {number[][]} a
 * @param {number[][]} b
 */
function intersects(a, b) {
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i][1] <= b[j][0]) i++;
    else if (b[j][1] <= a[i][0]) j++;
    else return true;
  }
  return false;
}

/**
 * The line and column of a source offset, as format 49 counts them: a line
 * ends at a line feed, or at a carriage return without a line feed after it.
 * @param {string[]} sourceText
 * @param {number} offset
 */
function lineAndColumn(sourceText, offset) {
  let line = 1;
  let column = 1;
  for (let index = 0; index < offset && index < sourceText.length; index++) {
    const character = sourceText[index];
    if (character === "\n" || (character === "\r" && sourceText[index + 1] !== "\n")) {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

/**
 * The source start of the core of a token (engine §11.3): the end of the
 * primary path from the node that produced it, through the input tokens of
 * earlier stages. A token with no producer is its own core.
 * @param {any} token
 */
function coreStart(token) {
  let current = token.node;
  let start = token.source[0];
  while (current) {
    if (current.kind === "projection") current = current.part;
    else if ((current.kind === "rule" || current.kind === "splice") && current.primary) current = current.primary;
    else if (current.kind === "token" && current.input) {
      start = current.input.source[0];
      current = current.input.node;
    } else {
      return current.source?.[0] ?? start;
    }
  }
  return start;
}

/** @param {string} text */
function hexOfKey(text) {
  return [...new TextEncoder().encode(text)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The recognizer's literal of a value of a written form, or null: a
 * string, a list of strings, or a key set of visible keys. An empty list
 * or key set is the difference of the placeholder with itself, which keeps
 * the kind of the placeholder.
 * @param {any} value
 * @param {string} form
 * @param {any} placeholder
 * @returns {any}
 */
function literalOf(value, form, placeholder) {
  const empty = { difference: [placeholder, placeholder] };
  if (form === "string") return typeof value === "string" ? { string: value } : null;
  if (form === "strings") {
    if (!Array.isArray(value) || !value.every(item => typeof item === "string")) return null;
    const strings = [...new Set(value)];
    return strings.length === 0 ? empty : strings.length === 1 ? { string: strings[0] } : { union: strings.map(text => ({ string: text })) };
  }
  if (form === "keys") {
    if (!(value instanceof Bag) || !isKeySet(value) || !value.keys().every(isVisibleKey)) return null;
    const keys = value.keys();
    return keys.length === 0 ? empty : keys.length === 1 ? { tag: keys[0] } : { union: keys.map(key => ({ tag: key })) };
  }
  return null;
}

// A damage role identifies a call in the written grammar. The selected
// derivation still contains its helper calls, including nullable calls.

/** @param {any} opening @param {any} node @param {any} made @param {any} [reason] */
function damageEvent(opening,node,made,reason) {
  return {kind:"damage",owner:made.get(opening.request.owner),bodySpan:node.span,coreSpans:reason ? [reason.span] : []};
}

/** @param {any} site @param {any} unicode */
function diagnosticLabel(site,unicode) {
  const target = site.origin.rule.diagnose.target;
  return target.rule ?? (target.call ? printCall(target,unicode) : "diagnose");
}

/** @param {GencmuError} error @param {string} stage */
function trialError50(error,stage) {
  if (error.code === "ambiguous-trial" || error.code === "ambiguous-unit") {
    return {kind:"ambiguous",stage,reason:"tie",message:error.message};
  }
  return runtimeGrammarError(error.withLocation({stage:undefined}),stage);
}

/** @param {any} request @param {number} start */
function openingLeft50(request,start) {
  for (let link = request; link; link = link.parent) {
    const waiter = link.edges[0]?.waiter;
    if (!waiter || waiter.end !== start) continue;
    if (waiter.origin < start) return waiter.unitLast;
    if (waiter.production.unitLeft) return waiter.production.unitLeft;
  }
  return 0n;
}

/** @internal @typedef {import("../types.js").DerivationRule} SelectedRule50 */
/** @internal @typedef {import("../types.js").Item} SelectedItem50 */
/** @internal @typedef {{waiter: SelectedItem50, returned: SelectedItem50}} SelectedEdge50 */
/** @internal @typedef {{owner: SelectedRule50, position: number, edges: SelectedEdge50[], parent: SelectedRequest50 | null}} SelectedRequest50 */

/**
 * Recover the edges that built this sequence of selected children.
 * Walk backwards from the return, then discard prefixes with no matching
 * path from the prediction. A shared chart item can hold either kind.
 * @param {SelectedRule50} owner
 */
function selectedEdges50(owner) {
  /** @type {SelectedEdge50[][]} */
  const levels = Array.from(owner.children, () => []);
  let returns = new Set([owner.item]);
  for (let position = levels.length - 1; position >= 0; position--) {
    const child = owner.children[position];
    /** @type {Set<SelectedItem50>} */
    const before = new Set();
    for (const returned of returns) {
      for (const edge of returned.edges) {
        if (edge.kind === "seed" || edge.kind === "restore") continue;
        if (edge.kind === "complete") {
          if (!("item" in child) || edge.child !== child.item) continue;
        } else if (!("read" in child) || edge.token !== child.read.token || edge.terminal !== child.read.terminal ||
          edge.previous.unitFace?.token !== child.read.unit?.token) continue;
        levels[position].push({waiter: edge.previous, returned});
        before.add(edge.previous);
      }
    }
    returns = before;
  }
  let valid = returns;
  for (let position = 0; position < levels.length; position++) {
    const edges = levels[position].filter(edge => valid.has(edge.waiter));
    levels[position] = edges;
    valid = new Set(edges.map(edge => edge.returned));
  }
  return levels;
}


/** The waiting prefixes from the chosen proof that stand at this entry.
 * @param {SelectedRule50} root @param {number} at
 */
function selectedPrefixes50(root,at) {
  const pending = [root], found = new Set();
  for (const node of pending) {
    const levels = selectedEdges50(node);
    node.children.forEach((child,index) => {
      if (child.start === at) for (const {waiter} of levels[index]) found.add(waiter);
      if ("item" in child && child.start < at && child.end > at) pending.push(child);
    });
  }
  return [...found];
}

/**
 * Keep the selected occurrence's caller chain, even when the lexical
 * function that asks for it comes from another scope.
 * @param {SelectedRule50} root @param {SelectedRule50} occurrence
 */
function selectedReturn50(root,occurrence) {
  for (const {request} of retainedOpenings(root,node => node === occurrence ? true : null)) {
    const levels = [];
    for (let link = /** @type {SelectedRequest50 | null} */ (request); link; link = link.parent) {
      levels.push(link.edges.map(edge => edge.waiter));
    }
    return selectedReturnSlot50(root.start,levels);
  }
}

/**
 * Bind each retained bearer to its opening on one selected reading. The
 * adapter resolves the strict instance and exit from the grammar positions.
 * @template T
 * @param {import("../types.js").DerivationRule} root
 * @param {(bearer: import("../types.js").DerivationRule, request: any) => T | null} roleAt
 * @returns {Generator<{bearer: import("../types.js").DerivationRule, request: any, role: T}>}
 */
function* retainedOpenings(root, roleAt) {
  /** @type {{node: SelectedRule50, request: SelectedRequest50 | null}[]} */
  const stack = [{node: root, request: null}];
  while (stack.length) {
    const {node, request} = /** @type {typeof stack[number]} */ (stack.pop());
    if (node.production.erased) continue;
    if (request) {
      const role = roleAt(node, request);
      if (role !== null) yield {bearer: node, request, role};
    }
    if (!node.children.some(child => "item" in child)) continue;
    const levels = selectedEdges50(node);
    for (let position = node.children.length - 1; position >= 0; position--) {
      const child = node.children[position];
      if ("item" in child) stack.push({node: child, request: {owner: node, position, edges: levels[position], parent: request}});
    }
  }
}

// Collect returns from the same proofs that determine diagnostic progress.
// Requests are local to this stage and input view.
/** @param {any} chart @param {(p: any) => any} sourceOf */
function hasDiagnosticSite50(chart, sourceOf) {
  const charts = new Set([chart]);
  const origins = new Map();
  for (const next of charts) {
    const items = new Set(next.failures);
    for (const item of items) {
      if (!item.production.erased) {
        const production = item.production;
        if (!origins.has(production)) origins.set(production, !!sourceOf(production)?.rule?.diagnose);
        if (origins.get(production)) return true;
        const unit = next.unitFailures?.get(item)?.chart;
        if (unit) charts.add(unit);
      }
      for (const caller of next.callers(item)) items.add(caller);
    }
  }
  return false;
}

/** @typedef {{item:any,hidden:boolean,boundary:any,progress:number,pos:number,site:boolean,parents:Map<any,Set<FrontierStep50>>,root:boolean}} FrontierStep50 */

/**
 * Find the greatest diagnostic position over compatible packed calls.
 * Keep the edges that connect a winning ending to its actual callers.
 * @param {any} chart @param {Set<any>} ends @param {(item:any,hidden:boolean)=>any} evidence
 */
function packedFrontier50(chart,ends,evidence) {
  const machine = chart.context.boundaries;
  const pending = new Set(ends), children = new Map(), states = new Map();
  /** @type {FrontierStep50[]} */
  const work = [];
  let position = -1, diagnose = false, winners = new Map();
  for (const item of pending) {
    for (const caller of chart.callers(item)) {
      pending.add(caller);
      let nested = children.get(caller);
      if (!nested) children.set(caller,nested = new Set());
      nested.add(item);
    }
  }
  /** @param {any} item @param {any} [parent] */
  function advance(item,parent) {
    const hidden = !!(parent?.hidden || item.production.erased);
    const step = evidence(item,hidden);
    if (!step) return;
    const before = parent?.boundary ?? machine?.empty;
    const boundary = machine && item.boundary ? machine.advance(before,item.boundary,() => {}) : before;
    if (machine && !boundary) return;
    const progress = Math.max(parent?.progress ?? chart.start,step.pos);
    const site = !!(parent?.site || !hidden && (step.origin?.rule?.diagnose || step.nested?.sites.length));
    const key = `${progress}/${Number(hidden)}/${boundary?.id}/${Number(site)}`;
    let byKey = states.get(item);
    if (!byKey) states.set(item,byKey = new Map());
    let state = byKey.get(key);
    if (!state) {
      byKey.set(key,state = {item,hidden,boundary,progress,pos:step.pos,site,parents:new Map(),root:false});
      work.push(state);
    }
    if (!parent) state.root = true;
    else {
      let incoming = state.parents.get(parent.item);
      if (!incoming) state.parents.set(parent.item,incoming = new Set());
      incoming.add(parent);
    }
  }
  for (const item of pending) if (chart.rootRequest(item)) advance(item);
  for (const state of work) {
    const {item,progress,site,boundary} = state;
    if (ends.has(item) && progress >= position && (!machine || machine.accepts(boundary))) {
      if (progress > position) {
        position = progress;
        winners = new Map();
        diagnose = false;
      }
      let variants = winners.get(item);
      if (!variants) winners.set(item,variants = []);
      variants.push(state);
      diagnose ||= site && !item.complete;
    }
    for (const child of children.get(item) ?? []) advance(child,state);
  }
  return {position,diagnose,ends:winners};
}

/**
 * A tied path can supply a return without supplying a trial. Follow it
 * only while its request can still contain a known site.
 * @param {any} packed @param {any} root @param {number} start
 */
function* frontierReturnSteps50(packed,root,start) {
  const winners = [...packed.ends.values()].flat();
  const reachable = new Set(winners), children = new Map(), later = new Set();
  for (const state of reachable) {
    for (const incoming of state.parents.values()) for (const parent of incoming) {
      reachable.add(parent);
      let next = children.get(parent);
      if (!next) children.set(parent,next = new Set());
      next.add(state);
      if (state.pos === packed.position) later.add(parent);
    }
  }
  for (const state of later) for (const incoming of state.parents.values()) {
    for (const parent of incoming) later.add(parent);
  }
  const pending = [...reachable].filter(state => state.root).map(state => ({state,request:root,earlier:false}));
  const seen = new Map();
  while (pending.length) {
    const {state,request,earlier} = /** @type {typeof pending[number]} */ (pending.pop());
    let requests = seen.get(state);
    if (!requests) seen.set(state,requests = new Map());
    const bit = earlier ? 2 : 1;
    if ((requests.get(request) ?? 0) & bit) continue;
    requests.set(request,(requests.get(request) ?? 0) | bit);
    yield {item:state.item,request,context:new Set(),required:
      packed.position > start && state.pos === packed.position && !earlier && !later.has(state)};
    const childRequest = request.calls.get(state.item);
    if (!childRequest) continue;
    for (const child of children.get(state) ?? []) {
      pending.push({state:child,request:childRequest,earlier:earlier || state.pos === packed.position});
    }
  }
}

/** @param {any} chart @param {(p: any) => any} sourceOf @param {boolean} [retainPaths] */
function diagnosticFrontier50(chart, sourceOf, retainPaths = false) {
  const root = {parent: null, calls: new Map()};
  /** @param {any} parent @param {any} waiter */
  function requestAt(parent, waiter) {
    let request = parent.calls.get(waiter);
    if (!request) parent.calls.set(waiter, request = {parent, calls: new Map()});
    return request;
  }

  // Compute the last ordinary read of each packed prefix. The ranker's
  // traversal excludes a recursive return over the same span on one path.
  const traversal = new Ranker(chart.context.tokens, [], "none");
  traversal.configured = true;
  traversal.groupRules(chart.sets.flatMap((/** @type {any} */ set) => set?.items ?? []));
  const memo = {plain:new Map(), contextual:new Map()};
  const nestedFrontiers = new Map(), origins = new Map();
  const impossible = -Infinity, empty = -1;
  /** @param {any} item @param {any} [context] */
  function progress(item, context) {
    return traversal.traverse(item, memo, (current, dependency) => {
      let best = impossible;
      for (const edge of current.edges) {
        if (edge.kind === "seed" || edge.kind === "restore") {
          best = Math.max(best, empty);
          continue;
        }
        const before = dependency(edge.previous);
        const after = edge.kind === "complete" ? dependency(edge.child) : chart.context.synthetic?.[edge.token] ? empty : current.end;
        if (before !== impossible && after !== impossible) {
          best = Math.max(best, current.production.erased ? empty : Math.max(before, after));
        }
      }
      return best;
    }, impossible, null, context);
  }

  const machine = chart.context.boundaries, lastReads = new Map();
  /** @param {any} item @param {boolean} hidden */
  const evidence = (item,hidden) => {
    if (!lastReads.has(item)) lastReads.set(item,progress(item));
    const last = lastReads.get(item);
    if (last === impossible) return null;
    const unit = !hidden && chart.unitFailures?.get(item)?.chart;
    if (unit && !nestedFrontiers.has(unit)) nestedFrontiers.set(unit,diagnosticFrontier50(unit,sourceOf));
    const nested = unit && nestedFrontiers.get(unit);
    if (!origins.has(item.production)) origins.set(item.production,sourceOf(item.production));
    const origin = origins.get(item.production);
    return {nested,origin,pos:hidden ? empty : Math.max(last,nested?.position ?? empty)};
  };

  const ends = new Set(chart.failures);
  for (const set of chart.sets) for (const item of set?.items ?? []) {
    if (item.complete && chart.rootRequest(item) && item.end < chart.end) ends.add(item);
  }
  const packed = packedFrontier50(chart,ends,evidence);
  const greatest = packed.position;
  if (!packed.diagnose && !retainPaths) return {position:greatest,sites:[],paths:[]};
  /** @type {any[]} */
  const frontier = [];
  /** @param {any[]} chain */
  function record(chain) {
    let request = root, hidden = false, position = chart.start;
    let left = chart.lexicalLeft50 ?? 0n;
    /** @type {any[]} */
    const sites = [];
    const steps = [];
    const machine = chart.context.boundaries;
    let boundary = machine?.empty;
    for (const item of chain) {
      const prefix = boundary;
      if (machine && item.boundary) {
        boundary = machine.advance(prefix, item.boundary, () => {});
        if (!boundary) return;
      }
      hidden ||= item.production.erased;
      const step = evidence(item,hidden);
      if (!step) return;
      const {pos,nested,origin} = step;
      position = Math.max(position,pos);
      if (!hidden && origin?.rule?.diagnose) {
        const accepts = (/** @type {any} */ child, entryMachine = machine) => {
          if (!entryMachine) return true;
          const combined = entryMachine.advance(prefix ?? entryMachine.empty,child,() => {});
          return combined && entryMachine.accepts(combined);
        };
        sites.push({request, start:item.origin, failure:chain.at(-1).end, left, frame:item.production.lexicalFrame, context:chart.context,
          origin, accepts, parentSites:sites.map(site => site.request)});
      }
      for (const site of nested?.sites ?? []) {
        sites.push({...site,parentSites:sites.map(outer => outer.request).concat(site.parentSites)});
      }
      steps.push({item, request, pos, hidden});
      if (item.origin < item.end) left = item.unitLast;
      request = requestAt(request, item);
    }
    if (position !== greatest || machine && !machine.accepts(boundary)) return;
    frontier.push({steps, chart, complete:chain.at(-1).complete, sites:chain.at(-1).complete ? [] : sites});
  }
  for (const end of ends) {
    const states = packed.ends.get(end)?.filter((/** @type {any} */ state) => retainPaths || state.site && !end.complete);
    if (!states?.length) continue;
    /** @type {any[]} */
    const paths = [{item:end,child:null,states}];
    while (paths.length) {
      const path = paths.pop();
      if (path.states.some((/** @type {any} */ state) => state.root)) {
        const chain = [];
        for (let p = path; p; p = p.child) chain.push(p.item);
        record(chain);
      }
      for (const caller of chart.callers(path.item)) {
        let p = path;
        while (p && p.item !== caller) p = p.child;
        if (p) continue;
        const related = new Set();
        for (const state of path.states) for (const parent of state.parents.get(caller) ?? []) related.add(parent);
        if (related.size) paths.push({item:caller,child:path,states:[...related]});
      }
    }
  }
  const returned = new Map(), emptyReturns = new Set(), demands = new Map();
  /** @param {any} request @param {any} child */
  const remember = (request, child) => {
    if (child.end === child.origin) emptyReturns.add(request);
    returned.set(request, Math.max(returned.get(request) ?? -1, child.end));
  };
  const pending = [...frontierReturnSteps50(packed,root,chart.start)];
  for (const item of packed.ends.keys()) if (item.complete) remember(root,item);
  // If another part can supply the last read, all finite proofs of this
  // part can contribute returns. Otherwise this part must reach that read.
  while (pending.length) {
    const {item, request, context, required} = /** @type {typeof pending[number]} */ (pending.pop());
    const visits = request.visits ??= new Map();
    if (!visits.has(item)) visits.set(item, new Set());
    const key = Number(required) + "/" + traversal.contextKey(context);
    if (visits.get(item).has(key)) continue;
    visits.get(item).add(key);
    for (const edge of item.edges) {
      if (!edge.previous) continue;
      const frame = {item,context};
      const before = traversal.contextBelow(frame, edge.previous);
      const first = progress(edge.previous, before);
      if (first === impossible) continue;
      const after = edge.child && traversal.contextBelow(frame, edge.child);
      const last = edge.child ? progress(edge.child, after) : chart.context.synthetic?.[edge.token] ? empty : item.end;
      if (last === impossible || required && Math.max(first, last) !== greatest) continue;
      pending.push({item:edge.previous, request, context:before, required:required && last < greatest});
      if (edge.child) {
        // Only a prefix of an actual failed request can contain its site.
        const call = request.calls.get(edge.previous);
        if (!call) continue;
        remember(call, edge.child);
        pending.push({item:edge.child, request:call, context:after, required:required && first < greatest});
      }
    }
  }
  for (const path of frontier) for (const site of path.sites) {
    if (site.failure === site.start && emptyReturns.has(site.request)) continue;
    let parent = site.request.parent;
    while (parent && !(site.start < returned.get(parent))) parent = parent.parent;
    if (parent) continue;
    let failures = demands.get(site.request);
    if (!failures) demands.set(site.request, failures = new Map());
    failures.set(site.failure, site);
  }
  const sites = [...demands.values()].flatMap(m => [...m.values()]).sort((a,b) =>
    b.parentSites.length - a.parentSites.length || a.start - b.start || a.failure - b.failure);
  return {sites,position:greatest,paths:frontier};
}
