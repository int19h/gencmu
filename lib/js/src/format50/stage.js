import { selectedQuerySites, copySelectedQuerySite, queryIdentity } from "../query-forms.js";
import { witnessDerivation, witnessProofs, witnessQueue, WitnessWork, WITNESS_WORK_LIMIT } from "../query-witnesses.js";
// One stage of a format 50 pipeline. The format 49 recognizer finds and
// ranks the derivations. This module builds the chosen tree of
// occurrences, gives each rule node its bag (engine §3.7) and publishes
// the selected nodes as tokens (engine §11).

import { copyBoundaryLocation } from "../boundary.js";
import { GencmuError, runtimeGrammarError } from "../errors.js";
import { ParseContext, recognize, rootItems, rejectionOf, selectedCloses, followActual50 } from "../earley.js";
import { CloseObservations } from "../close-observations.js";
import { competitorSlice } from "../competitor-rejection.js";
import { Measures, ZERO_MEASURE, recordDiagnostic } from "../measures.js";
import { Ranker, derivationTree } from "../rank.js";
import { Stage } from "../stage.js";
import { restorationForest } from "../restoration-forest.js";
import { canCountProfiles, requiresElided } from "../ranking-patterns.js";
import { RankedAdmission } from "../ranked-admission.js";
import { Token } from "../tokens.js";
import { argumentTargets, markerTargetProblem } from "../template-nodes.js";
import { compareCodePoints, tagSet } from "../tags.js";
import { BARE, Bag, Deferred, evidencedKeySet, valued, withoutNestedEvidence } from "./bag.js";
import { Evaluator, Fn, Occurrence, Span, classIndex, evaluationError, forceNodeString, lateRefusal, nodeStringError } from "./evaluate.js";
import { isVisibleKey, isHiddenKey, alternativeKey, payloadTag, presentTag, argumentExpression, classifierConstant, SYMBOL_KEYS, WRITTEN, CARRIED } from "./bridge.js";
import { DOM_TRUE, DOM_FALSE, isDomConstant } from "../dom.js";

// The written form of a condition that holds nowhere, as the bridge writes it.
/** @type {WeakMap<object,{origin:any,proof:any,reading:any}>} */
const lateMarkerActuals = new WeakMap();

const HOLDS_NOWHERE = Object.freeze({ not: { op: "=", left: { string: "" }, right: { string: "" } } });
import { BODY_MARKS50, NATIVE_FAILS, hasEmptyAlternative50, privateFact, unreadPayloadFact } from "../methods.js";
import { isRefusal, refusal } from "./refusals.js";
import { isCompoundCapture50, rankedOnlyNames } from "./validate.js";
import { evaluate, holds, settled, asSet, workingStructure, structuralRead, terminalObservation, readQueryProofs, checkWitnessKeys, witnessPayload, compoundPrefix, compoundTags } from "../earley.js";
import { derivationIdentity } from "../tree-identities.js";
import { capturedNode } from "../strings.js";
import { Bridge, orderedFold, orderedImplication } from "./bridge.js";
import { checkChosenTree, setCaptureKinds } from "./oracle.js";
import { publishFaces } from "./faces.js";
import { hooks, inPhase } from "../testing.js";
import { printCall } from "./print.js";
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
  ranker.space.tokens = chart.context.recon && !chart.context.recon.raw ? chart.context.recon.observed.tokens : tokens;
  if (chart.context.lowered.ranked?.groups.length) ranker.admission = new RankedAdmission(chart, chart.context.lowered.ranked);
  return ranker;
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
   */
  recognizerToken(unread) {
    const tags = new Set(this.props.keys().filter(isVisibleKey));
    tags.add(WRITTEN);
    // A recognizer test reads the keys of an input token through hidden
    // tags, as it reads those of a rule: the presence of each key, bare or
    // valued, the payload of each valued key, and the value of each string
    // or number payload (observations.js, "hidden-key", "payload-string").
    for (const key of this.props.keys()) {
      tags.add(presentTag(key));
      if (!this.props.hasValue(key)) continue;
      tags.add(payloadTag(key));
      if (key === "value" || key === "image") continue;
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
    this.constants = constants;
    this.makeGrammar = makeGrammar;
    this.publishes = constants.has("OUTPUTS");
    /** @type {Map<string, any>} the recognizer grammar for each outcome of the closed conditions */
    this.grammars = new Map();
    /** @type {any[]} */
    this.closed = [];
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
      for (const rule of run.dom.rules) visit([rule.conditions, (rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.tags)]);
      for (const directive of run.dom.directives) visit(directive.conditions);
      for (const constant of run.dom.constants) {
        if (!origins.get(constant.origin50)?.staged) continue;
        this.staged.push(constant.origin50);
        this.placeholders.set(constant.origin50, constant.value);
      }
    }
    // Stitching errors belong to loading, so the grammar is built now. The
    // outcome of a closed condition does not change the stitched grammar.
    const probe = withRankingDeferred(() => makeGrammar(this.folded(() => true)));
    /** @type {any} the stitched grammar, which the pipeline checks for its features */
    this.probe = probe;
    // A probe that left a ranking pattern to specialization is no grammar of
    // an invocation (grammar.js, withRankingDeferred).
    if (!this.closed.length && !this.staged.length && !probe?.rankingFailures50?.length) this.grammars.set("", probe);
  }

  /**
   * The runs with each closed condition replaced by its truth, and each
   * constant version that waits replaced by its exact value.
   * @param {any} truth
   * @param {Map<string, any>} [literals] the recognizer literal of each version that waits, by its origin
   * @returns {any}
   */
  folded(truth, literals = new Map()) {
    if (!this.closed.length && !literals.size) return this.runs;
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
      const copy = Array.isArray(node) ? node.map(replace)
        : node.closed50 !== undefined ? foldedPart(truth(node.closed50))
        : Object.fromEntries(Object.entries(node).map(/** @returns {any} */ ([name, value]) => [name, replace(value)]));
      copyBoundaryLocation(node, copy);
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
        if (test === DOM_FALSE) return { emptySet: true };
        const guarded = { ...node, if: test, then: foldTerm(node.then) };
        copyBoundaryLocation(node, guarded);
        return guarded;
      }
      const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, foldTerm(value)]));
      if (Object.entries(copy).every(([key, value]) => value === node[key])) return node;
      copyBoundaryLocation(node, copy);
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
    return this.runs.map((/** @type {any} */ run) => ({ ...run, dom: { ...run.dom,
      constants: run.dom.constants.map((/** @type {any} */ constant) => literals.has(constant.origin50) ? { ...constant, value: literals.get(constant.origin50) } : constant),
      rules: run.dom.rules.map((/** @type {any} */ rule) => ({ ...rule, conditions: conditionsOf(rule.conditions),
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
   */
  grammarFor(data, special) {
    // Each constant version that the recognizer reads has its value in
    // this invocation, which the runtime evaluator computes. The answers
    // depend only on the features and the input keys of the invocation.
    const { literals, failures: constantFailures, key: literalKey } = /** @type {any} */ (special).constants ??= this.constantLiterals(data);
    const values = new Map();
    /** @type {Map<string, GencmuError>} the failure of each closed part, and of each part of a clause that the bridge did not lower, which the recognizer raises where it reaches the part */
    const failures = new Map(this.failures50);
    for (const id of this.closed) {
      const { closed, lowered, document, owner } = this.origins.get(id);
      try {
        values.set(id, data.evaluator.owned(owner, () => data.evaluator.truth(closed, { items: [], names: new Map(), document })));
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
    const failed = [...constantFailures].map(([name, error]) => `${name}:${error.message}`).join("\n");
    const key = [...values.entries()].map(([id, value]) => value === true ? "1" : value === false ? "0" : `e${id}`).join("") + literalKey + (failed ? `\n${failed}` : "");
    if (!this.grammars.has(key)) {
      // A build of the grammar that reads a constant whose value failed
      // raises that failure (grammar.js, withConstantFailures).
      const grammar = withConstantFailures(constantFailures, () => withRankingDeferred(() => this.makeGrammar(this.folded((/** @type {any} */ id) => values.get(id), literals))));
      // A read of a constant whose value failed, or of one whose value
      // reads it, raises the failure by its name where recognition reaches
      // the read (grammar.js, failingTest50).
      const own = /** @type {Map<string, GencmuError>} */ (grammar.constantFailures50 ?? new Map());
      grammar.failures50 = new Map([...failures, ...[...own].map(([name, error]) => /** @type {[string, GencmuError]} */ ([`$${name}`, error]))]);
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
   * @returns {{literals: Map<string, any>, failures: Map<string, GencmuError>, key: string}}
   */
  constantLiterals(data) {
    const literals = new Map();
    /** @type {Map<string, GencmuError>} */
    const failures = new Map();
    for (const id of this.staged) {
      const { constant, document, staged, form, inputs } = this.origins.get(id);
      const placeholder = this.placeholders.get(id);
      /** @type {any} */
      let literal = null;
      /** @type {GencmuError | null} */
      let failure = null;
      try {
        if (form === "pattern") literal = this.chosenPattern(this.origins.get(id).choice, data, document, this.origins.get(id).constant?.at);
        else {
          const value = inputs ? keySet([...data.inputKeys].filter(isVisibleKey)) : data.evaluator.constant(constant.name, staged.index, constant, { document });
          literal = literalOf(value, form, placeholder);
        }
        if (!literal) {
          failure = refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet hold the value of the constant $${constant.name} in recognition`,
            { document, ...(constant.at ? { line: constant.at[0], column: constant.at[1] } : {}) }));
        }
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        failure = error;
      }
      literals.set(id, literal ?? placeholder);
      // A read in recognition reads the final version of the name.
      if (failure) failures.set(constant.name, failure);
      else failures.delete(constant.name);
    }
    return { literals, failures, key: literals.size ? JSON.stringify([...literals]) : "" };
  }

  /**
   * Runs the stage over its input tokens.
   * @param {Token50[]} tokens
   * @param {string[]} sourceText
   * @param {any} unicode
   * @param {{features: Set<string>, inputKeys: Set<string>, elisionOnly?: boolean, stageErrors?: number}} options
   */
  run(tokens, sourceText, unicode, options) {
    /** @type {any} */
    const report = { name: this.name, verdict: null, witness: null, root: null, output: null, error: null, errors: [], warnings: [] };
    /** @type {any} */
    let data;
    /** @type {any} */
    let lowered;
    /** @type {any} */
    let context;
    let chart, roots;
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
        // The reads of values and the suppliers of their statuses, which a
        // message of a read names (earley.js, nodeValue).
        lowered.reads50 = this.reads50;
        lowered.suppliers50 = this.suppliers50;
        return lowered;
      });
      context = new ParseContext(lowered, recognizerTokens, sourceText, unicode);
      chart = inPhase("recognition", this.name, () => recognize(context, "text", 0, recognizerTokens.length));
      roots = rootItems(chart, "text");
      data.context = context;
      data.chart = chart;
    } catch (error) {
      if (error instanceof GencmuError) {
        report.error = runtimeGrammarError(error.withLocation({ stage: undefined }), this.name);
        return report;
      }
      throw error;
    }
    // Publication can ask for close evidence without adding close demand
    // to the recognition context or to the elision-only check.
    data.retainCloses = !!context.closes || lowered.productions.some((/** @type {any} */ p) => p.lateClose50);
    data.closeContext = () => {
      if (!data.context.closes) {
        data.context = new ParseContext(lowered, recognizerTokens, sourceText, unicode, context.interner);
        data.context.closes = new CloseObservations();
      }
      return data.context;
    };
    const resolution = lowered.resolution;
    const ranking = roots.length === 0 ? null : rankerOf(chart, recognizerTokens, resolution.steps, resolution.lean).rank(roots);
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
      return report;
    }
    if (ranking.verdict === "tie") {
      report.verdict = "tie";
      report.readings = [ranking.first, ranking.second].map(rope => this.tree(derivationTree(/** @type {any} */ (rope)), data, context));
      report.witness = /** @type {any[]} */ (ranking.witness).map(wireAction);
      // A tie evaluates the messages and competitor evidence of the first
      // reading and then of the second (engine §12.1). A message that fails
      // there is a grammar error, which keeps the verdict and the witness.
      try {
        report.readingOwn = report.readings.map((/** @type {any} */ reading) => this.diagnostics(reading, data));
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
    const root = this.tree(derivation, data, context);
    const made = data.made;
    report.root = root;
    /** @type {any[]} */
    const evaluated = [];
    let own;
    try {
      own = inPhase("messages", this.name, () => this.diagnostics(root, data, evaluated));
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      // A message failure keeps the reports before it (engine §12.1).
      report.own = evaluated;
      report.error = runtimeGrammarError(error.withLocation({ stage: undefined }), this.name);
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
    // A structural comparison reads the captures of the node that holds it.
    if (kind === "compare") {
      const leftNode = data.evaluator.evaluate(node.left,scope);
      const paired = node.right.capture !== undefined || node.right.item;
      const rightNode = paired ? data.evaluator.evaluate(node.right,scope) : null;
      const holder = scope.node ?? leftNode;
      const lexicalLeft = node.left.item || scope.names?.has(node.left.capture);
      const lexical = lexicalLeft || node.right.item || scope.names?.has(node.right.capture);
      if (!holder?.derivation || !data.context) {
        throw lateRefusal("the format 50 engine cannot yet compare this node after the choice of a parse", node.at, scope.document);
      }
      // Each operand keeps its own proof, in the common identity domain
      // of this stage invocation.
      if (lexical && paired && leftNode?.derivation && rightNode?.derivation) {
        leftNode.reading?.needProof?.();
        rightNode.reading?.needProof?.();
        const left = derivationIdentity(data.context,leftNode.derivation,node.left.capture === "");
        const right = derivationIdentity(data.context,rightNode.derivation,node.right.capture === "");
        return (left === right) === (node.op === "≅");
      }
      // A comparison with a pattern reads the lowered condition that its
      // carrier took to the recognizer. A comparison of two captures
      // needs no pattern, so the stage bridges it again.
      /** @type {any} */
      let condition;
      const index = CARRIED.get(node);
      if (index !== undefined) {
        // The comparisons come first among the carriers, in order. The
        // stage checks the operator and the node before it trusts the place.
        const tags = holder.derivation.production.emit?.items?.[0]?.tags;
        // A guard of a capture wraps the carrier, and the comparison is the
        // innermost condition.
        let entry = (tags?.union ?? (tags ? [tags] : []))[index];
        while (entry?.then?.if !== undefined) entry = entry.then;
        const lowered = entry?.if;
        const capture = lexicalLeft ? "" : node.left.capture;
        if (lowered?.op === node.op && lowered.left?.capture === capture) condition = lowered;
      }
      if (condition === undefined) {
        const bridge = new Bridge({ rules: [], directives: [], constants: [] }, scope.document ?? "", new Map(), undefined, { constants: this.constants, siteOf: () => null });
        bridge.hidden = { demanded: new Set(), domains: new Map(), roots: new Map() };
        // The failures that the lowered form names stand beside those of
        // the recognizer, which reads them by name.
        if (data.context?.lowered?.failures50) bridge.failures50 = data.context.lowered.failures50;
        // The compound bindings of the holder read as the recognizer reads
        // them, which refuses a pattern that lists children.
        bridge.compounds = new Set((holder.derivation.production.compounds ?? []).map((/** @type {any} */ compound) => compound.name));
        // The comparison stands at the place of the record that holds it.
        bridge.ownerAt = data.evaluator.ownerAt;
        condition = bridge.truth(lexicalLeft && !paired ? {...node,left:{capture:""}} : node);
      }
      if (condition.constant !== undefined) return condition.constant;
      // A pattern needs the machine of the recognizer, which a grammar that
      // lowered no pattern has not built.
      if (!data.context.patterns && (condition.op === "≅" || condition.op === "≇") && condition.right?.capture === undefined) {
        throw lateRefusal(`the format 50 engine cannot yet compare with ${node.op} and this pattern after the choice of a parse`, node.at, scope.document);
      }
      try {
        const bindings = lexical && leftNode?.derivation && node.left.capture !== ""
          ? new Map([[condition.left?.capture,leftNode]]) : undefined;
        return settled(() => holds(data.context, condition, /** @type {any} */ (new LateScope(holder.derivation,data.context,holder.reading,bindings))));
      } catch (error) {
        // The recognizer lowers each pattern that a late comparison names.
        // A pattern that it could not lower has no state to compare.
        if (error instanceof GencmuError || !(error instanceof Error) || !/undemanded structural pattern/.test(error.message)) throw error;
        throw lateRefusal(`the format 50 engine cannot yet compare with ${node.op} and this pattern after the choice of a parse`, node.at, scope.document);
      }
    }
    const marker = lateMarkerActuals.get(node);
    if (marker) throw selectedMarkerError(marker,node.at,scope.document);
    const querySpan = scope.querySpan;
    if (querySpan?.restored || node.method === "any" || node.method === "all") data.closeContext?.();
    const occurrence = querySpan?.source;
    if (!querySpan || !data.context || !data.reading) {
      throw lateRefusal("the format 50 engine cannot yet run this query after the choice of a parse", node.at, scope.document);
    }
    // An ordinary forest can contain a finite proof with a repeated
    // rule and span. Its cyclic close observation has no aligned rival.
    if (occurrence?.witness && querySpan.restored && querySpan.closeBinding?.observation?.valid === false) {
      return kind === "keys" ? keySet([]) : node.method === "all";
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
    const reading = occurrence?.reading ?? scope.node?.reading ?? data.reading;
    const holder = occurrence?.derivation ?? scope.node?.derivation ?? reading.root;
    const receiver = new Map([[name,querySpan]]);
    const recognizerScope = /** @type {any} */ (new LateScope(holder,data.context,reading,receiver));
    if (kind === "keys") {
      const term = bridge.tagsOf(rebase(node), node.at);
      return keySet([...asSet(settled(() => evaluate(data.context, term, recognizerScope)))].filter(key => !isHiddenKey(key)));
    }
    if (!node.args?.length || !["any","all"].includes(node.method)) {
      return settled(() => holds(data.context,bridge.truth(rebase(node)),recognizerScope));
    }
    let target = rebase(node.receiver);
    let errorFree = false;
    while (target.method === "error-free") {
      errorFree = true;
      target = target.receiver;
    }
    const query = bridge.expression(target);
    return readQueryProofs(data.context,query,recognizerScope,errorFree,answer => {
      const work = new WitnessWork();
      const refine = Symbol("read the witness proof");
      const detailedRoots = new Set();
      let result = node.method === "all";
      /** @type {GencmuError|undefined} */
      let fault;
      /** @type {Fn|undefined} */
      let predicate;
      try {
        const pending = witnessQueue(witnessProofs(answer.roots,answer.step,errorFree,work),work);
        for (let proof; (proof = pending.next());) {
          const rootOnly = !detailedRoots.has(proof.item);
          work.spend(rootOnly ? 1 : proof.size);
          const needProof = rootOnly ? () => { throw refine; } : undefined;
          const occurrence = this.witnessOccurrence(witnessDerivation(proof,rootOnly),data,answer,needProof);
          try {
            // The function keeps its lexical scope. The occurrence keeps
            // this witness's proof.
            predicate ??= data.evaluator.predicate(node.args[0],scope);
            const value = data.evaluator.toTruth(data.evaluator.applyFunction(predicate,occurrence,node),node,scope);
            result = node.method === "all" ? result && value : result || value;
          } catch (error) {
            if (error === refine) {
              // The coarse proof was the least of its root. No refinement
              // can precede the witnesses we already applied.
              detailedRoots.add(proof.item);
              for (const detail of witnessProofs([proof.item],answer.step,errorFree,work,true)) pending.add(detail);
            } else if (!(error instanceof GencmuError)) throw error;
            else fault ??= error;
          }
        }
      } catch (error) {
        if (error !== WITNESS_WORK_LIMIT) throw error;
        throw lateRefusal("the forest predicate exceeds the work limit for eligible proofs",node.at,scope.document);
      }
      if (fault) throw fault;
      return result;
    });
  }

  /**
   * A query root owns recognition evidence and a reading of its own.
   * It has no publication recipe or private children.
   * @param {import("../types.js").DerivationRule} proof
   * @param {any} data @param {import("../earley.js").QueryWitnesses} answer
   * @param {(() => never)} [needProof]
   */
  witnessOccurrence(proof,data,answer,needProof) {
    const {context,ambient} = answer;
    const {start,end,item} = proof;
    const reading = {root:proof,first:null,last:null,closes:null,queryProof:true,needProof};
    const tags = context.interner.get(item.tagId);
    const read = (/** @type {string} */ key, /** @type {string} */ shown, /** @type {import("../types.js").ErrorLocation} */ where) =>
      witnessPayload(context,item,tags,key,shown,where);
    const witness = {
      read,
      keys: (/** @type {string|((key:string)=>boolean)|undefined} */ key) => checkWitnessKeys(context,tags,key),
    };
    return new Occurrence("witness",{
      witness, ambient, reading, derivation:proof, span:[start,end],
      source:this.sourceOf(data.tokens,start,end),
      closeBinding:closeBindingOf(data,reading,proof),
      makeBag:() => {
        const entries = new Map([...tags].filter(tag => !isHiddenKey(tag)).map(tag => [tag,/** @type {any} */ (BARE)]));
        for (const tag of tags) {
          const fact = privateFact(tag);
          if (fact?.kind !== "present" && fact?.kind !== "payload") continue;
          const key = keyFromHex(fact.key);
          if (fact.kind === "present") {
            if (!entries.has(key)) entries.set(key,BARE);
          } else entries.set(key,valued(new Deferred(() => read(key,"a root of a forest",{}))));
        }
        return Bag.from([...entries]);
      },
    });
  }

  /**
   * The messages of the chosen tree (engine §12.1): each %error, and each
   * %warning whose code is on and not suppressed, in preorder. Erased
   * subtrees evaluate no message. Where a message fails, the found list
   * keeps the reports before it.
   * @param {any} root
   * @param {any} data
   * @param {any[]} [found] the list that receives the reports
   */
  diagnostics(root, data, found = []) {
    // The recognizer of format 49 ranks a later stage by the fixed charge of
    // each report that its tokens carry, and tells reports apart by identity.
    // Occurrences are numbered in preorder, erased ones too (engine §12).
    const measures = data.context ? new Measures(data.context.tokens, data.context.sources) : null;
    const identityScope = {};
    let ordinal = 0;
    /** @type {{node: any, suppressed: Set<any>, up: any, erased?: boolean}[]} */
    const stack = [{ node: root, suppressed: new Set(), up: null }];
    while (stack.length) {
      const { node, suppressed: inherited, up, erased } = /** @type {{node: any, suppressed: Set<any>, up: any, erased?: boolean}} */ (stack.pop());
      if (node.kind !== "rule" && node.kind !== "splice") continue;
      if (erased || node.erased) {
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
        // A message cannot read a private capture of a ranked option
        // (docs/engine.md, "Load and specialization"), so it fails at that read.
        const scope = { node, captures: present(node.captures), declared: new Set(node.captures.keys()), items: [], names: new Map(), document: node.origin.document,
          privateNames: rankedOnlyNames(node.origin.alternative.expr) };
        // A reached message needs a string (docs/notation.md, "Errors and warnings").
        const written = kind === "errors" ? rule.error : rule.warning;
        data.evaluator.message = true;
        let message;
        try {
          message = data.evaluator.owned(rule.at, () => data.evaluator.evaluate(written, scope));
        } finally {
          data.evaluator.message = false;
        }
        if (typeof message !== "string") throw evaluationError("a message needs a string", written.at, node.origin.document);
        const diagnostic = { stage: this.name, code, rule: code, span: [...node.span], source: [...node.source], message };
        recordDiagnostic(diagnostic, kind === "errors" && measures ? measures.own(node.span[0], node.span[1]) : ZERO_MEASURE,
          { scope: identityScope, stage: this.name, ordinal: occurrence, rule: code });
        found.push({ kind, node, ancestry: { node, up }, diagnostic });
      }
      const ancestry = { node, up };
      for (let index = node.children.length - 1; index >= 0; index--) stack.push({ node: node.children[index], suppressed, up: ancestry });
    }
    this.competitorEvidence(found, root, data);
    return found;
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
      if (link.node.erased) continue;
      if (link.node.kind === "token") live.set(link.node.token, link);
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
    /** @type {WeakMap<object,Map<string,Occurrence>>} */
    const witnessViews = new WeakMap();
    /** @type {any} */
    const data = {
      tokens, sourceText, unicode: options.unicode, features: options.features, constants: this.constants, inputKeys: options.inputKeys,
      stageName: this.name,
      /**
       * @param {any} token
       * @param {any} index
       * @param {[number,number]} [ambient]
       * @param {object} [reading]
       */
      leaf: (token, index, ambient = [0,tokens.length], reading) => {
        if (!leaves.has(index)) {
          leaves.set(index, new Occurrence("token", {
            terminal: null, token: index, span: [index, index + 1], source: token.source, input: token,
            makeBag: () => token.props,
          }));
        }
        const leaf = leaves.get(index);
        if (!reading && ambient[0] === 0 && ambient[1] === tokens.length) return leaf;
        let cache = views;
        if (reading) {
          cache = witnessViews.get(reading) ?? new Map();
          witnessViews.set(reading,cache);
        }
        const key = `${index}/${ambient[0]}/${ambient[1]}`;
        if (!cache.has(key)) cache.set(key,Object.assign(Object.create(leaf),{ambient,reading}));
        return cache.get(key);
      },
    };
    data.lateQuery = (/** @type {any} */ kind, /** @type {any} */ node, /** @type {any} */ scope) => this.lateQuery(data, kind, node, scope);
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
    // A late neighbor test reads the rules and terminals that start and end
    // at each place of the reading (engine §4).
    data.reading = { root, first: null, last: null, closes: null };
    const reading = data.reading;
    const retainCloses = data.retainCloses ?? !!context.closes;
    /** @type {[any, boolean][]} */
    const stack = [[root, false]];
    while (stack.length) {
      const [derivation, expanded] = /** @type {[any, boolean]} */ (stack.pop());
      if ("read" in derivation || isOmission(derivation)) {
        const leaf = this.leaf(derivation, data);
        if (retainCloses) leaf.closeBinding = closeBindingOf(data,reading,derivation);
        made.set(derivation, leaf);
        continue;
      }
      const parts = expandHelpers(derivation,retainCloses);
      if (!expanded) {
        stack.push([derivation, true]);
        for (let index = parts.items.length - 1; index >= 0; index--) stack.push([parts.items[index], false]);
        continue;
      }
      made.set(derivation, this.ruleOccurrence(derivation, parts, made, data));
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
      const names = new Map();
      for (const item of grammar.instances) {
        if (item.name) continue;
        const at = Array.isArray(item.origin?.at) ? item.origin.at : [item.origin?.at?.line, item.origin?.at?.column];
        const call = this.origins.get(`call:${item.origin?.document}#${at[0]}:${at[1]}`);
        if (!call || JSON.stringify(call.args).includes('"param"')) continue;
        names.set(item.canonical, printCall(call, data.unicode));
      }
      this.instanceNames = { grammar, names };
    }
    return this.instanceNames.names.get(name) ?? name;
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
   * @param {any} derivationOfOccurrence
   * @returns {any}
   */
  instanceOrigin(production, source, data, derivationOfOccurrence) {
    const grammar = data.grammar;
    const instance = grammar?.instances?.find((/** @type {any} */ item) => (item.name ?? item.canonical) === production.lhs);
    if (!instance) return undefined;
    // The alternative of the template is that of the same statement, at
    // the same index in it. A template can have several statements: its
    // definition and its extensions.
    if (!source?.document || !source.at) return undefined;
    const rule = grammar.rules.get(production.lhs);
    const same = rule ? rule.alternatives.filter((/** @type {any} */ item) => item.document === source.document &&
      item.at.line === source.at.line && item.at.column === source.at.column) : [];
    const index = same.indexOf(source);
    const template = index < 0 ? undefined : this.origins.get(`template:${alternativeKey(source.document, [source.at.line, source.at.column], index)}`);
    if (!template) return undefined;
    // The arguments are those of the written call, in format 50. A call
    // inside a template forwards a parameter of that template, which only
    // the expanded call of the recognizer resolves.
    const at = Array.isArray(instance.origin?.at) ? instance.origin.at : [instance.origin?.at?.line, instance.origin?.at?.column];
    const written = this.origins.get(`call:${instance.origin?.document}#${at[0]}:${at[1]}`)?.args;
    const args = instance.call.args.map((/** @type {any} */ arg, /** @type {number} */ position) =>
      written?.[position] !== undefined && !JSON.stringify(written[position]).includes('"param"') ? written[position] : arg);
    const env = new Map(template.rule.params.map((/** @type {any} */ param, /** @type {any} */ position) => {
      const arg = args[position];
      return [param, expressionOfArgument(arg)];
    }));
    // An argument stands in an expression as its expression, and in a body
    // as its body form: a rule or a terminal as a reference, a group or ε
    // as its body.
    /**
     * @param {any} node
     * @returns {any}
     */
    const substitute = node => {
      if (Array.isArray(node)) return node.map(substitute);
      if (!node || typeof node !== "object") return node;
      if (node.param !== undefined && env.has(node.param)) return env.get(node.param);
      if (node.method === "followed-by" || node.method === "preceded-by") {
        /** @type {any[]} */
        const args = [];
        const bound = {...node,args,receiver:substitute(node.receiver)};
        for (const arg of node.args) {
          const index = template.rule.params.indexOf(arg.param);
          const targets = index >= 0 ? argumentTargets(bodyArgs.get(arg.param)) : [substitute(arg)];
          for (const [member,target] of targets.entries()) {
            const marker = markerTargetProblem(node.method,target);
            if (marker && !lateMarkerActuals.has(bound)) {
              lateMarkerActuals.set(bound,{origin:{instance:instance.canonical,index,member,marker,
                invocation:instance.canonical},proof:derivationOfOccurrence,reading:data.reading});
            }
            args.push(target);
          }
        }
        return bound;
      }
      const copy = Object.fromEntries(Object.entries(node).map(/** @returns {any} */ ([key, value]) => [key, key === "body" ? bodySubstitute(value) : substitute(value)]));
      if (node.method === "parse") selectedQuerySites.set(copy,selectedQuerySites.get(node) ?? node);
      return copy;
    };
    /**
     * @param {any} node
     * @returns {any}
     */
    const bodySubstitute = node => {
      if (Array.isArray(node)) return node.map(bodySubstitute);
      if (!node || typeof node !== "object") return node;
      if (node.param !== undefined && env.has(node.param)) return argumentBody(bodyArgs.get(node.param));
      return Object.fromEntries(Object.entries(node).map(/** @returns {any} */ ([key, value]) => [key, BODY_FIELDS.has(key) ? bodySubstitute(value) : substitute(value)]));
    };
    const bodyArgs = new Map(template.rule.params.map((/** @type {any} */ param, /** @type {any} */ position) => [param, args[position]]));
    /** @param {any} rule */
    const inRule = rule => ({ ...substitute(rule), alternatives: rule.alternatives.map(inAlternative) });
    /** @param {any} alternative */
    const inAlternative = alternative => ({ ...substitute(alternative), expr: bodySubstitute(alternative.expr) });
    // The alternative is the one of the substituted rule, so that each of
    // its operands has the written path of its statement (oracle.js,
    // operandPath).
    const expanded = inRule(template.rule);
    const position = template.rule.alternatives.indexOf(template.alternative);
    return {
      ...template,
      rule: expanded,
      alternative: position >= 0 ? expanded.alternatives[position] : inAlternative(template.alternative),
    };
  }

  /**
   * @param {any} derivation
   * @param {any} data
   */
  leaf(derivation, data) {
    if ("read" in derivation) {
      const index = derivation.read.token;
      const token = data.tokens[index];
      return new Occurrence("token", {
        terminal: derivation.read.terminal, token: index, span: [derivation.start, derivation.end],
        source: token.source, input: token, derivation, reading:data.reading, makeBag: () => token.props,
      });
    }
    const production = derivation.production;
    const at = this.emptySource(data.tokens, derivation.start);
    const value = production.elidedValue ?? "";
    const occurrence = new Occurrence("elided", {
      terminal: production.elided, span: [derivation.start, derivation.start], source: [at, at], derivation, reading:data.reading,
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
   */
  ruleOccurrence(derivation, parts, made, data) {
    const production = derivation.production;
    const source = production.logicalSource ?? production.source;
    const origin = this.writtenOrigin(production, source, data) ?? this.instanceOrigin(production, source, data, derivation);
    const children = parts.items.map((/** @type {any} */ item) => made.get(item));
    // A spliced call is an occurrence of its own, named by its rule.
    const occurrence = new Occurrence(production.spliceOf ? "splice" : "rule", {
      rule: this.effectiveName(production.spliceOf ?? production.lhs, data), span: [derivation.start, derivation.end],
      source: this.sourceOf(data.tokens, derivation.start, derivation.end),
      erased: production.erased, origin, children, derivation,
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
        const node = this.compoundOccurrence(binding, children, origin, data);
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
   */
  compoundOccurrence(binding, children, origin, data) {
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
    node.makeBag = () => this.compoundBag(node, children, binding, data);
    return node;
  }

  /**
   * The bag of a compound binding: that of a termless splice of its operand,
   * from the stage defaults and its primary or sole symbol (docs/notation.md, "Rule bags").
   * @param {any} node
   * @param {any[]} children
   * @param {any} binding
   * @param {any} data
   */
  compoundBag(node, children, binding, data) {
    const bag = new Bag();
    const origin = node.origin;
    const evaluator = data.evaluator;
    if (!origin) return bag;
    const document = origin.document;
    if (data.constants.has("DEFAULTS")) {
      bag.splat(() => {
        const fn = evaluator.constantReference("DEFAULTS", origin.rule, { items: [], names: new Map(), document });
        return evaluator.bagOf(evaluator.applyFunction(fn, node, origin.rule), origin.rule, { document });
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
    if (!occurrence.erased && data.constants.has("DEFAULTS")) {
      bag.splat(() => {
        const fn = evaluator.constantReference("DEFAULTS", origin.rule, { items: [], names: new Map(), document });
        return evaluator.bagOf(evaluator.applyFunction(fn, occurrence, origin.rule), origin.rule, { document });
      }, null);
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
      evaluator.bag(term.bag, { node: occurrence, captures: present(occurrence.captures), declared, shared, items: [], names: new Map(), document }, bag);
    }
    if (occurrence.erased) bag.write(["image", "value"], valued(""), null);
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
        if ((node.kind !== "rule" && node.kind !== "splice") || node.erased) continue;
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
   * @param {{root: any, first: Map<number, Set<string>> | null, last: Map<number, Set<string>> | null, needProof?: () => never}} reading
   * @param {Map<string,any>} [bindings]
   */
  constructor(node, context, reading, bindings = new Map()) {
    this.node = node;
    this.context = context;
    this.reading = reading;
    this.bindings = bindings;
  }

  /** @param {any} name */
  treeIdentityOf(name) {
    const bound = this.bindings.get(name);
    if (bound?.derivation) {
      bound.reading?.needProof?.();
      return derivationIdentity(this.context,bound.derivation);
    }
    this.reading.needProof?.();
    if (name === "") return derivationIdentity(this.context, this.node, true);
    return derivationIdentity(this.context, capturedNode(this.node, name));
  }

  /**
   * Whether a rule or terminal of the args starts where the receiver ends,
   * or ends where it starts, in the chosen reading. A non-empty node of a
   * rule or a written token counts, as in the emission of format 49.
   * @param {any} atom
   */
  boundary(atom) {
    this.reading.needProof?.();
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
      const pending = [this.reading.root];
      while (pending.length) {
        const node = pending.pop();
        if (node.start < node.end) {
          const name = "read" in node ? node.read.terminal : node.production.helper ? null : node.production.lhs;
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
    const span = this.capture(atom.receiver.capture);
    const followed = atom.method === "followed-by";
    const offers = (followed ? this.reading.first : this.reading.last).get(followed ? span.end : span.start);
    return !!offers && atom.args.some((/** @type {any} */ target) => offers.has(target.rule ?? target.terminal));
  }

  /** @param {any} name */
  capture(name) {
    const bound = this.bindings.get(name);
    if (bound instanceof Span) {
      const occurrence = bound.source;
      const start = bound.restored && occurrence ? occurrence.span[0] : bound.start;
      const end = bound.restored && occurrence ? occurrence.span[1] : bound.end;
      const context = this.context;
      return {start,end,ambient:bound.ambient,
        get observation() { return bound.closeBinding?.observation ?? terminalClose(occurrence,context); }};
    }
    if (bound?.derivation) {
      const proof = bound.derivation;
      const {context} = this;
      return {start:proof.start,end:proof.end,ambient:bound.ambient,patterns:context.patterns,
        structure:proof.read ? structuralRead(context,proof.read.terminal,proof.start) : proof.item.structure,
        get observation() { return bound.closeBinding?.observation ?? terminalClose(bound,context); },
        tags:proof.read ? context.tokens[proof.start].tags : context.interner.get(proof.item.tagId)};
    }
    /** @param {any} node */
    const tagsOf = node => "read" in node ? this.context.tokens[node.read.token].tags : this.context.interner.get(node.item.tagId);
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
      patterns: this.context.patterns, start: child.start, end: child.end, tags: tagsOf(child) };
  }
}

// The fields of a body record that hold bodies.
const BODY_FIELDS = new Set(["seq", "choice", "ranked", "and", "expr", "primary", "optional", "repeat", "separator"]);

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
    if (node.erased) continue;
    for (const entry of byNode.get(node) ?? []) result.push({ kind: entry.kind, diagnostic: { own: true, record: entry.diagnostic } });
    if (node.kind === "token") {
      for (const kind of ["errors", "warnings"]) for (const record of input[node.token][kind] ?? []) result.push({ kind, diagnostic: { own: false, record } });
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
      built.set(node, { kind: "elided", terminal: node.terminal, span: node.span, source: node.source, ...(node.default !== undefined ? { value: node.default } : {}) });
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

/** @param {string} hex */
function keyFromHex(hex) {
  return new TextDecoder().decode(Uint8Array.from(hex.match(/../g) ?? [],part => Number.parseInt(part,16)));
}

/** @param {any} occurrence @param {any} context */
function terminalClose(occurrence,context) {
  return occurrence?.kind === "token"
    ? terminalObservation(context,occurrence.terminal,occurrence.span[0]) : null;
}

/** @param {any} data @param {any} reading @param {any} proof */
function publicationClose(data,reading,proof) {
  reading.needProof?.();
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
      const binding = { name: range.name, start: items.length, end: items.length, compound: true, span: [at, at],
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
    const edge = retainCloses && names.length ? {proof:frame.node,index} : undefined;
    for (const name of names) bindings.push({ name, start: items.length - 1, end: items.length, edge });
  }
  return { items, bindings, options };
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
    if (node.erased) {
      result.set(node, []);
      continue;
    }
    if (node.kind === "token") {
      result.set(node, [[node.token, node.token + 1]]);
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
