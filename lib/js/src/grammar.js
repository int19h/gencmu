import {unitSelector} from "./format50/unit-selectors.js";
import { nullableError } from "./nullable-errors.js";
import { queryBody, queryIdentity, selectedQuerySites, copySelectedQuerySite } from "./query-forms.js";

import {guardedTagVariants,neighbourGuardFormProblem,neighbourGuards} from "./guarded-tags.js";
import {constituentComparisons, localTreeDemand, treeIdentityCycle, prepareTreeDemands} from "./tree-identities.js";
import { copyPatternLocation, knownPatternBindingFailures, patternLocations, structuralComparisons50 } from './pattern-shapes.js';
import { rankingPatternProblem, requiresElided } from './ranking-patterns.js';
import { validateEmissionOverlap } from "./emission-overlap.js";
import { expandTemplates, templateBodyText } from "./templates.js";
import { hasUnresolved } from "./template-nodes.js";
import { BOUNDARY_METHODS, boundaryLocations, copyBoundaryLocation, boundaryReachability, boundaryAtoms, boundaryDocumentErrors } from "./boundary.js";
import { logicalOf, joinedLogical, optionalLogical, inheritedIndex, compoundsOf, compoundSequence, joinedCompounds } from "./logical.js";
import { copyRecipeLocation, recipeLocations, validateRecipeCycles } from "./recipes.js";
// A stage's grammar: its documents stitched together (engine §2) and
// lowered to productions for one set of features (engine §3).

import { hasPathStep, resolvePattern, patternDepthProblem, patternParts } from "./patterns.js";
import { RankedGroups, copyRankedLocation, rankedCaptureReads } from "./ranked.js";
import {prepareRankedFrames,rankedFrameTable} from "./ranked-frame.js";
import { clauseChildren, expressionChildren } from "./clause-walk.js";
import { proofLocalTreeOperand } from "./methods.js";
import { closeFamilies } from "./close-families.js";
import { GencmuError } from "./errors.js";
import { refusal } from "./format50/refusals.js";
import { BODY_MARKS50, ENTRY_FAULTS50, RANGE_ORIGINS50, TEMPLATE_FLOW50, NATIVE_FAILS, NATIVE_VALUE_STATUS, hasEmptyAlternative50, STAGED_STRING50, VALUE_TEST_FAILURES50, VALUE_TEST_READS, WRITTEN_AT50, refuseFact, NATIVE_VIEW, ARGUMENT_KEYS50 } from "./methods.js";
import { countWork, hooks } from "./testing.js";
import { bindingTests50, bridgeBuild, readsOwnTags, simplifyFor, prepareClause, prepareConditions, partsFor, presentItems, constantsIn, constantValueType, definitionProblem, deferredRecipeProblem, deferredEmissionProblem, expectedProblem, rangeProblem, openPart, isSoundTest, ruleTypeFault, termType, testsIn, inputConditionsProblem, conditionTypeFault, DOM_TRUE, DOM_FALSE, isDomConstant, itemCaptures, capturesMentioned, hasBareEmptySet } from "./dom.js";
import { compareCodePoints, splitString, ngrams, tagDifference, tagIntersection, tagSet, TagUnion, stringName } from "./tags.js";

/**
 * @import { Condition, ConstantTerm, DomAlternative, DomClassifier, DomEntry, DomConstant, DomImplication, DomRule, Emission, ErrorLocation, Expr, GrammarDom, Gate, LoweredGrammar, Production, Resolution, SymbolTest, TagSet, Term, TermValue, TestOp } from "./types.js"
 * @import { TermType } from "./dom.js"
 */

/**
 * A constant of a stage (engine §2): its value and type now, and the
 * document of its last definition.
 * @typedef {object} StageConstant
 * @property {TermValue} value
 * @property {TermType} type
 * @property {string} document
 */

/**
 * An implication of a stage with its two sides' values (engine §2, §11).
 * @typedef {object} StageImplication
 * @property {TagSet} if
 * @property {TagSet} then
 */

/**
 * A rule body's alternative as stitched: its own parts, its rule's clauses,
 * and the document and position of the definition that wrote it.
 * @typedef {DomAlternative & {clauses: RuleClauses, document: string, at: ErrorLocation, order: number}} StitchedAlternative
 */

/**
 * @typedef {object} RuleClauses
 * @property {Term | undefined} tags
 * @property {Emission | undefined} emit
 * @property {Condition[]} conditions
 * @property {boolean} erased
 * @property {boolean} [silent]
 * @property {boolean} [noSoleCopy50]
 * @property {import("./types.js").Recipe | undefined} value
 * @property {import("./types.js").Recipe | undefined} image
 * @property {import("./types.js").Recipe | undefined} error
 * @property {import("./types.js").Recipe | undefined} warning
 * @property {string[] | undefined} suppressWarnings
 */

/**
 * A rule of the stitched grammar.
 * @typedef {object} StitchedRule
 * @property {string} name
 * @property {string} document
 * @property {ErrorLocation} at
 * @property {StitchedAlternative[]} alternatives
 */

/**
 * How a later document changed a rule an earlier one defined.
 * @typedef {object} RuleChange
 * @property {"replaced" | "extended"} kind
 * @property {string} rule
 * @property {string} document
 * @property {string} previous
 */

/**
 * A symbol of an expanded sequence, and the capture that names it.
 * @typedef {{symbol: import("./types.js").GrammarSymbol, capture?: string, captureTerminal?:boolean, marks50?: any}} SequenceItem
 */

/**
 * Where an expansion happens: the rule and the alternative, and the
 * helpers still to lower.
 * @typedef {{rule: StitchedRule, alternative: StitchedAlternative, pending: PendingHelper[]}} Where
 */

/**
 * @typedef {object} PendingHelper
 * @property {string} name
 * @property {(where: Where) => SequenceItem[][]} build
 * @property {string | null} elided
 * @property {string} [elidedValue]
 * @property {string} [elidedFamily50]
 * @property {SymbolTest | null} elidedTest
 * @property {GencmuError} [elidedFault50] the failure of an omission whose default fails its head test
 */


// The most lowered grammars, and the most classifier tables, that a stage
// keeps. Each set of the stage's gates that is on has its own, so a stage
// with k gates can have 2^k of them. The least recently used goes first.
const MAX_LOWERED = 16;

/** @type {WeakMap<Grammar, Map<string, any[]>>} */
const argumentUses = new WeakMap();
/** @type {WeakMap<Grammar, Map<string, boolean[]>>} */
const parameterFlags = new WeakMap();
/** @param {number} run @param {string} path @param {number[]} at */
const argumentSite = (run,path,at) => JSON.stringify([run,path,at]);
// Stitches documents, each { path, dom }, into one grammar.
/** Closed patterns remain available until final erasure flags are known (§9.3).
 * @type {WeakMap<object,{pattern:any,where:any}[]>} */
const erasurePatternUses = new WeakMap();

/** @typedef {{description?:string,string?:string,keys?:string[],failure?:GencmuError,maskFailure?:GencmuError}} FilterConstant50 */

export class Grammar {
  /** @internal @type {Map<string, Resolution>} local orders of format 50 unit families */
  unitOrders50 = new Map();
  /** @internal The template expansion binds these targets before lowering. */
  unitTargets50 = new Map();

  /**
   * @param {string} stageName
   * @param {{path: string, dom: GrammarDom}[]} documents
   * @param {import("./unicode.js").UnicodeTable} unicode
   *   the loader's table, for the tags of a range in a constant's value and
   *   the canonical value of a string constant in a test
   * @param {{call:any,document:string}} [trial]
   * @param {Map<string,FilterConstant50>} [filters50] the actual filter operands of this specialization
   */
  constructor(stageName, documents, unicode, trial, filters50) {
    this.filters50 = filters50;
    erasurePatternUses.set(this,[]);
    // The failure of each format 50 constant whose value failed for the
    // invocation, which a closed read of the constant raises
    // (withConstantFailures).
    // A version that reads such a constant fails the same way, and the
    // build adds it here.
    /** @type {Map<string, Error> | null} */
    // A format 50 build keeps the failures of constants, which reads raise
    // where they run (bindConstants).
    this.constantFailures50 = constantFailures ? new Map(constantFailures) : bridgeBuild() ? new Map() : null;
    /** @type {Map<string, GencmuError>} the failures that terms of format 50 raise where an operation reads them (failingTerm50) */
    this.buildFailures50 = new Map();
    /** Whether the format 50 bridge builds this grammar, which its lowering keeps knowing. */
    this.format50 = bridgeBuild();
    /** @type {GencmuError[]} the failures of ranking patterns that a load build leaves to specialization */
    this.rankingFailures50 = [];
    /** @type {Set<string> | undefined} the rules whose effective alternatives are all erased (erasure50) */
    this.erased50 = undefined;
    /** @type {Map<string, GencmuError> | undefined} the failure of each pending reference of format 50, by its name (templates.js, demand50) */
    this.pending50 = undefined;
    /** @type {Map<string, any> | undefined} */
    this.argumentValues50 = undefined;
    /** @type {Set<string> | undefined} the names that a pattern or a neighbour target of the stage names, which a format 50 splice cannot splice (checkDiagnosticsAndSplices) */
    this.spliceConflicts50 = undefined;
    /** Whether a pattern of the stage failed, so that the names it gives are not known (Lowering, spliceFault50). */
    this.patternUncertain50 = false;
    /** @type {Set<string>} */
    this.possibleSpliceConflicts50 = new Set();
    /** @internal @type {Set<string>} */
    this.failedStepTargets = new Set();
    try {
      this.stageName = stageName;
      this.unicode = unicode;
      /** @type {Map<string, StageConstant>} */
      this.constants = new Map();
      /** @type {any[]} */ this.constantVersions = [];
      /** @type {Map<string, any>} */ this.finalConstants = new Map();
      /**
       * The definitions of rules that use constants, which the loader checks
       * once the constants have their final values.
       * @type {{path: string, rule: DomRule}[]}
       */
      this.constantUsers = [];
      /** @type {{path:string, rule:DomRule, run:number}[]} */
      this.emissionUsers = [];
      /** @type {Map<string, StitchedRule>} */
      this.rules = new Map();
      // Written alternative order survives grouping, replacement and binding.
      this.alternativeOrder = 0;
      /** @type {RuleChange[]} */
      this.changes = [];
      /** @type {Resolution | null} */
      this.resolution = null;
      /** @type {any} */ this.rankingReport = null;
      this.elisionOnly = false;
      /**
       * The stage's `%classifier` items in stitching order, each with its
       * document (engine §2).
       * @type {{path: string, classifier: DomClassifier}[]}
       */
      this.classifierItems = [];
      /** @type {{path: string, implication: DomImplication}[]} */
      this.implicationItems = [];
      /** @type {{path:string,directive:import("./types.js").DomDirective}[]} */
      this.featureItems = [];
      /** @type {{run:number,at:number[],kind:number,check:()=>void}[]} */
      this.validationItems = [];
      /** @type {{path:string,rule:DomRule}[]} */
      const pendingTemplates = [];
      for (const {path,dom} of documents) for (const rule of dom.rules) if (rule.params) {
        const problem = definitionProblem(rule,true);
        if (problem) throw this.documentError(path,rule.at,problem);
      }
      const expansion = expandTemplates(documents,unicode,trial);
      this.trialInstance50 = expansion.trialInstance;
      // The pending references of format 50 fail where recognition enters
      // them (templates.js, demand50).
      this.pending50 = new Map(expansion.pending50 ?? []);
      this.argumentValues50 = expansion.argumentValues50;
      const argumentsBySite = new Map();
      for (const argument of expansion.argumentsToCheck ?? []) {
        const key = argumentSite(argument.inspectionRun,argument.path,argument.at);
        if (!argumentsBySite.has(key)) argumentsBySite.set(key,[]);
        argumentsBySite.get(key).push(argument);
      }
      argumentUses.set(this,argumentsBySite);
      this.erasureChecks=expansion.erasureChecks;
      this.bindPattern50=expansion.bindPattern50;
      this.templates=expansion.templates;
      this.instances=expansion.instances;
      // Which conditions of each template rule held a parameter as
      // written, keyed as the arguments are (engine §3.6).
      parameterFlags.set(this, new Map((expansion.parameterRules ?? []).map((/** @type {any} */ entry) => [argumentSite(entry.inspectionRun,entry.path,entry.at), entry.templateConditions])));
      for (const [index, {path, dom, inspectionRun = index}] of expansion.documents.entries()) {
        if (expansion.order) for (const rule of dom.rules) {
          const problem = definitionProblem(rule,true,parameterFlags.get(this)?.get(argumentSite(inspectionRun,path,rule.at)));
          if (problem) throw this.documentError(path,rule.at,problem);
        }
        this.addDocument(path, dom, inspectionRun);
      }
      if (expansion.order) this.rules = new Map(expansion.order.map((/** @type {string} */ name) => /** @type {[string,StitchedRule]} */ ([name,this.rules.get(name)])));
      for (const event of expansion.validation ?? []) if (event.rule.params || constantsIn(event.rule).length || hasPattern(event.rule) || argumentsBySite.has(argumentSite(event.inspectionRun,event.path,event.rule.at))) {
        this.constantUsers.push({path:event.path,rule:event.rule});
        this.validationItems.push({run:event.inspectionRun,at:event.rule.at,kind:0,check:() => {
          const checked = this.checkConstantRule(event.path,event.rule,event.inspectionRun);
          if (event.rule.params) pendingTemplates.push({path:event.path,rule:checked});
        }});
      }
      for (const [key,uses] of argumentsBySite) {
        const owner=uses[0];
        this.validationItems.push({run:owner.inspectionRun,at:owner.at,kind:owner.kind,check:()=>{
          const pending=argumentsBySite.get(key);
          if (pending) { argumentsBySite.delete(key); inspectArgumentConstants(this,pending); }
        }});
      }
      this.bindConstants();
      /** @type {WeakMap<DomEntry,string[]>} */
      this.classifierKeys = new WeakMap();
      /** @type {StageImplication[]} */
      this.implications = [];
      this.validationItems.sort((a,b) => a.run-b.run || a.at[0]-b.at[0] || a.at[1]-b.at[1] || a.kind-b.kind);
      for (const item of this.validationItems) item.check();
      this.validationItems.length = 0;
      argumentUses.delete(this);
      this.resolveConstants();
      /**
       * The features that gate an entry of a classifier. Only these change
       * the classifiers' values.
       * @type {string[]}
       */
      this.classifierGates = gateNames(this.classifierItems.flatMap(({ classifier }) => classifier.entries.flatMap((entry) => entry.gates)));
      /**
       * The classifiers resolved for each set of the classifier gates that is
       * on (engine §2).
       * @type {Map<string, Map<string, Map<string, TagSet>> | GencmuError>}
       */
      this.classifierTables = new Map();
      /**
       * Each test of a body with its value, made once for every lowering.
       * @type {WeakMap<object, SymbolTest>}
       */
      this.tests = new WeakMap();
      if (!this.resolution) {
        throw new GencmuError("grammar", "has no %ambiguity-resolution", { stage: stageName });
      }
      if (!this.rules.has("text")) throw new GencmuError("grammar", "has no rule text", {stage:stageName});
      (/** @type {Resolution} */ (this.resolution)).elisionOnly = this.elisionOnly;
      /** @type {WeakMap<RuleClauses,WeakMap<object,{rule:string,condition:number,order:number}>>} */
      this.boundarySites = new WeakMap();
      let ruleOrder = 0;
      for (const rule of this.rules.values()) {
        let conditionIndex = 0;
        const definitions = new Set();
        for (const alternative of rule.alternatives) {
          if (definitions.has(alternative.clauses)) continue;
          definitions.add(alternative.clauses);
          // Repeated includes share DOM nodes, but each definition has its
          // own position in the stitched condition list.
          const sites = new WeakMap();
          this.boundarySites.set(alternative.clauses,sites);
          for (const condition of alternative.clauses.conditions) {
            for (const atom of boundaryAtoms(condition)) sites.set(atom,{rule:rule.name,condition:conditionIndex,order:ruleOrder});
            conditionIndex++;
          }
          for (const other of rule.alternatives.filter(other=>other.clauses===alternative.clauses)) {
            for (const {atom} of neighbourGuards([alternative.clauses.tags,other.tags])) {
              if (!sites.has(atom)) sites.set(atom,{rule:rule.name,condition:conditionIndex++,order:ruleOrder});
            }
          }
        }
        ruleOrder++;
      }
      this.boundaries = boundaryReachability(this);
      for (const {atom,alternative} of this.boundaries.atoms) for (const target of atom.args) {
        // A rule target needs a declaration of the rule (docs/engine.md, "4.2
        // Boundary obligations").
        if (bridgeBuild() && target.rule && !this.rules.has(target.rule)) {
          const at = boundaryLocations.get(target)?.at ?? (alternative.at?.line !== undefined ? [alternative.at.line, alternative.at.column] : undefined);
          throw new GencmuError("grammar",`${target.rule} is not a rule of stage ${this.stageName}`,
            {document:alternative.document,...(at ? {line:at[0],column:at[1]} : {})});
        }
        // In format 50 an unreachable target has no neighbor, so its test is
        // false, and the audit notes it (docs/engine.md, "4.2 Boundary obligations").
        if (!bridgeBuild() && !(target.rule ? this.boundaries.all.rules.has(target.rule) : this.boundaries.all.terminals.has(target.terminal))) {
          const location = boundaryLocations.get(target);
          const at = location?.at;
          const error = new GencmuError("grammar",`boundary target ${target.rule ?? target.terminal} is unreachable`,
            {document:alternative.document,...(at ? {line:at[0],column:at[1]} : {})});
          boundaryDocumentErrors.set(error,{document:alternative.document,node:target});
          throw error;
        }
      }
      /** @type {any[]} */
      this.defaultValues = [];
      this.checkReferences();
      this.checkDiagnosticsAndSplices();
      this.families = closeFamilies(this.rules);
      this.prepareQueries();
      this.ranked = new RankedGroups(new Map([...this.rules,...this.queryRules]));
      if (this.defaultValues.length) {
        const defaults = new Lowering(this,new Set());
        for (const [rule,alternative,node] of this.defaultValues) defaults.elidedTerminal(node.optional,{rule,alternative,pending:[]},node.default);
      }
      if (this.ranked.groups.length) this.ranked.validate();
      // Slot emission checks inspect written carriers before absent ones disappear.
      this.emissionUsers.sort((a,b) => a.run-b.run || a.rule.at[0]-b.rule.at[0] || a.rule.at[1]-b.rule.at[1]);
      for (const { path, rule } of this.emissionUsers) {
        const problem = deferredRecipeProblem(rule) ?? deferredEmissionProblem(rule);
        if (problem) throw this.documentError(path, rule.at, problem);
      }
      for (const {path,rule} of pendingTemplates) {
        const problem = deferredRecipeProblem(rule) ?? deferredEmissionProblem(rule);
        if (problem) throw this.documentError(path,rule.at,problem);
      }
      // Recipe name analysis precedes effective channel dependencies (§11.4).
      const recipeAlternatives = [...this.rules.values()].flatMap(rule => rule.alternatives);
      recipeAlternatives.sort((a,b) => a.order - b.order);
      for (const alternative of recipeAlternatives) {
        validateRecipeCycles(alternative.value ?? alternative.clauses.value,alternative.image ?? alternative.clauses.image,alternative.document);
      }
      validateEmissionOverlap(this.rules);
      const emptyError=bridgeBuild() ? undefined : nullableError(this.rules,this.errorAlternatives);
      if(emptyError)throw new GencmuError("grammar",`an error production of ${emptyError.rule.name} can match no tokens`,emptyError.alternative.at);
      /**
       * The features that gate an alternative or an entry of a classifier.
       * Only these change a lowered grammar. A warning keeps its alternative
       * (engine §3.1), and any other name matches no gate (engine §13).
       * @type {string[]}
       */
      this.gates = gateNames([
        ...[...this.rules.values()].flatMap((rule) => rule.alternatives.flatMap((alternative) => alternative.gates)),
        ...this.classifierItems.flatMap(({ classifier }) => classifier.entries.flatMap((entry) => entry.gates)),
      ]);
      /**
       * The lowered grammars, keyed by the gates that are on.
       * @type {Map<string, LoweredGrammar | GencmuError>}
       */
      this.lowered = new Map();
    } catch (error) {
      if (error instanceof GencmuError) throw error.withLocation({stage:stageName});
      throw error;
    }
  }

  /**
   * @param {string} path
   * @param {GrammarDom} dom
   * @param {number} inspectionRun
   */
  addDocument(path, dom, inspectionRun) {
    const declarations = ["rules","directives","constants","classifiers","implications"]
      .flatMap(kind => /** @type {any[]} */ (/** @type {any} */ (dom)[kind]).map(node => ({kind,node})))
      .sort((a,b) => a.node.at[0]-b.node.at[0] || a.node.at[1]-b.node.at[1]);
    for (const {kind,node} of declarations) {
      if (kind === "rules") {
        const rule = /** @type {DomRule} */ (node);
        if (rule.instance) throw new Error("an instance binding survived expansion");
        if (constantsIn(rule).length > 0 || hasPattern(rule) || argumentUses.get(this)?.has(argumentSite(inspectionRun,path,rule.at))) {
          this.constantUsers.push({path,rule});
          this.validationItems.push({run:inspectionRun,at:rule.at,kind:0,check:() => this.checkConstantRule(path,rule,inspectionRun)});
        }
        if (deferredEmissionProblem(rule) || deferredRecipeProblem(rule)) this.emissionUsers.push({path, rule, run:inspectionRun});
        const at = { document: path, line: rule.at[0], column: rule.at[1] };
        const clauses = { tags: rule.tags, emit: rule.emit, conditions: rule.conditions || [], erased: rule.erased === true, ...(this.format50 && /** @type {any} */ (rule).silent && { silent: true }), value:rule.value, image:rule.image, error:rule.error, warning:rule.warning, suppressWarnings:rule.suppressWarnings };
        if (this.format50 && hasEmptyAlternative50(rule.alternatives)) {
          /** @type {RuleClauses} */ (clauses).noSoleCopy50 = true;
        }
        const latePatterns50 = /** @type {any} */ (rule).latePatterns50;
        const alternatives = rule.alternatives.map((alternative) => ({ ...alternative, clauses, document: path, at,
          ...(latePatterns50 && {latePatterns50}), order:this.alternativeOrder++ }));
        const previous = this.rules.get(rule.name);
        if (rule.op === "define") {
          if (previous) {
            throw new GencmuError("grammar", `%rule ${rule.name} is already defined, in ${previous.document}; %redefine-rule replaces a rule`, at);
          }
          this.rules.set(rule.name, { name: rule.name, document: path, at, alternatives });
        } else if (rule.op === "redefine") {
          if (!previous) {
            throw new GencmuError("grammar", `%redefine-rule ${rule.name} replaces no rule defined before it`, at);
          }
          /** @type {RuleChange} */
          const change = { kind: "replaced", rule: rule.name, document: path, previous: previous.document };
          this.changes.push(change);
          this.rules.set(rule.name, { name: rule.name, document: path, at, alternatives });
        } else {
          const base = previous;
          if (!base) {
            throw new GencmuError("grammar", `%extend-rule ${rule.name} extends a rule that is not defined before it`, at);
          }
          /** @type {RuleChange} */
          const change = { kind: "extended", rule: rule.name, document: path, previous: base.document };
          this.changes.push(change);
          // Added in place: a copy of the list for each %extend-rule would
          // cost the square of their number.
          for (const alternative of alternatives) {
            if (hooks.work) countWork(hooks.work, "clauses");
            base.alternatives.push(alternative);
          }
        }
      } else if (kind === "directives") {
        const directive = /** @type {import("./types.js").DomDirective} */ (node);
        const at = { document: path, line: directive.at[0], column: directive.at[1] };
        switch (directive.name) {
          case "features":
            const item = {path,directive};
            this.featureItems.push(item);
            this.validationItems.push({run:inspectionRun,at:directive.at,kind:1,check:() => Object.assign(item,this.resolveFeature(path,directive,inspectionRun))});
            break;
          case "ambiguity-resolution": {
            const family = this.format50 && /** @type {any} */ (directive).unitFamily50;
            if (!family && this.resolution) {
              throw new GencmuError("grammar", "has a second %ambiguity-resolution", {...at, stage:this.stageName});
            }
            const steps = /** @type {import("./types.js").RankingStep[]} */ (directive.steps);
            const last = steps[steps.length - 1];
            const lean = last.step === "greedy" || last.step === "lazy" ? last.step : "none";
            const keySteps = /** @type {import("./types.js").KeyStep[]} */ ((lean === "none" ? steps : steps.slice(0, -1)).map(step=>({...step})));
            if (family) this.unitOrders50.set(family, { steps: keySteps, lean, elisionOnly: false });
            else this.resolution = {steps:keySteps, lean, elisionOnly:false};
            this.validationItems.push({run:inspectionRun,at:directive.at,kind:1,check:()=>{
              for (const step of keySteps) {
                const source=/** @type {any} */ (step.pattern);
                const location=patternLocations.get(source) ?? source.at ?? directive.at;
                const stepAt = family && /** @type {any} */ (step).at || location;
                let resolved;
                try {
                  resolved=this.evaluateClosed(path,source.const?source:{pattern:source},location,undefined,'pattern');
                  if (!("pattern" in resolved)) throw this.documentError(path,stepAt,"a ranking step requires a pattern");
                  const problem=rankingPatternProblem(resolved.pattern,name => this.format50 &&
                    (this.rules.get(name)?.alternatives.some(alternative => alternative.clauses.silent) ?? false));
                  if(problem) throw this.documentError(path,stepAt,bridgeBuild() ? "a key step needs an exact local pattern" : problem);
                  if(step.step === 'leftmost-longest' && requiresElided(resolved.pattern)) {
                    throw this.documentError(path,stepAt,bridgeBuild() ? "a leftmost-longest pattern cannot require _Elided" : 'leftmost-longest cannot require _Elided');
                  }
                } catch (error) {
                  if (!rankingDeferred || !(error instanceof GencmuError)) throw error;
                  this.rankingFailures50.push(error);
                  this.patternUncertain50 = true;
                  continue;
                }
                const pattern=resolved.pattern;
                const pending=[pattern];
                while(pending.length) {
                  const node=pending.pop();
                  if(node.name && !this.rules.has(node.name)) throw this.documentError(path,node.at??location,`${node.name} is not a rule of stage ${this.stageName}`);
                  for (const child of patternParts(node)) pending.push(child);
                }
                step.pattern=pattern;
              }
            }});
            break;
          }
          case /** @type {any} */ ("unit"):
            if (this.format50) {
              const unit = /** @type {any} */ (directive);
              this.unitTargets50.set(unit.family, unit.target.rule);
              break;
            }
            throw new GencmuError("grammar", "unknown directive %unit", at);
          case "elision-only":
            if (this.elisionOnly) throw new GencmuError("grammar", "has a second %elision-only", at);
            this.elisionOnly = true;
            break;
          default:
            throw new GencmuError("grammar", `unknown directive %${directive.name}`, at);
        }
      } else if (kind === "constants") this.addConstant(path,node);
      else if (kind === "classifiers") {
        this.classifierItems.push({path,classifier:node});
        this.validationItems.push({run:inspectionRun,at:node.at,kind:3,check:() => this.resolveClassifierKeys(path,node)});
      } else {
        this.implicationItems.push({path,implication:node});
        this.validationItems.push({run:inspectionRun,at:node.at,kind:4,check:() => this.implications.push(this.resolveImplication(path,node))});
      }
    }
  }

  /**
   * An implication's two sides, with the constants' final values: closed
   * terms whose type is a tag set (engine §2, §9).
   * @param {string} path
   * @param {DomImplication} implication
   * @returns {StageImplication}
   */
  resolveImplication(path, implication) {
    /** @type {(name: string) => TermType} */
    const types = (name) => /** @type {StageConstant} */ (this.constants.get(name)).type;
    /** @type {TagSet[]} */
    const sides = [];
    for (const side of [implication.if, implication.then]) {
      for (const reference of constantsIn(side)) {
        if (!this.constants.has(reference.const)) {
          throw this.documentError(path, reference.at, `$${reference.const} is not defined in stage ${this.stageName}`);
        }
      }
      const found = termType(side, types);
      const problem = "problem" in found ? found.problem : expectedProblem(found.type, "tags");
      if (problem) throw this.faultError(path, "problem" in found ? found.node : side, implication.at, `a side of an implication is a tag set: ${problem}`);
      const value = this.evaluateClosed(path, side, implication.at);
      sides.push("set" in value ? value.set : tagSet());
    }
    return { if: sides[0], then: sides[1] };
  }

  /**
   * Each classifier of the stage for one set of features: each key's
   * classes after every entry whose gates hold, in stitching order (engine
   * §2). An entry that adds a membership that holds, or removes one that
   * does not, is an error of the grammar for these features.
   * @param {Set<string>} features
   * @returns {Map<string, Map<string, TagSet>>}
   */
  classifiers(features) {
    const key = JSON.stringify(this.classifierGates.filter((name) => features.has(name)));
    let tables = recall(this.classifierTables, key);
    if (tables instanceof GencmuError) throw tables;
    if (tables) return tables;
    tables = new Map();
    for (const { path, classifier } of this.classifierItems) {
      let table = tables.get(classifier.name);
      if (!table) tables.set(classifier.name, (table = new Map()));
      for (const entry of classifier.entries) {
        if (!entry.gates.every((gate) => features.has(gate.feature) !== gate.negated)) continue;
        for (const word of /** @type {string[]} */ (this.classifierKeys.get(entry))) {
          let classes = table.get(word);
          if (!classes) table.set(word, (classes = tagSet()));
          if ((entry.op === "∈") === classes.has(entry.class)) {
            const [line, column] = entry.at;
            const message = entry.op === "∈" ? `${stringName(word, this.unicode)} is already in ${entry.class}` : `${stringName(word, this.unicode)} is not in ${entry.class}, so ∉ has nothing to remove`;
            const error = new GencmuError("grammar", `${path}:${line}:${column}: the classifier ${classifier.name}: ${message}`, { document: path, line, column, stage: this.stageName });
            remember(this.classifierTables, key, error);
            throw error;
          }
          // Each table's sets are its own, so an entry changes one in place:
          // a copy for each entry would cost the square of a key's entries.
          if (entry.op === "∈") classes.add(entry.class);
          else classes.delete(entry.class);
          if (hooks.work) countWork(hooks.work, "tags");
        }
      }
    }
    remember(this.classifierTables, key, tables);
    return tables;
  }

  /**
   * An error of the document at a position of it (engine §2).
   * @param {string} path
   * @param {[number, number]} position
   * @param {string} message
   * @returns {GencmuError}
   */
  documentError(path, position, message) {
    const [line, column] = position;
    return new GencmuError("grammar", `${path}:${line}:${column}: ${message}`, { document: path, line, column });
  }

  /**
   * Records an immutable constant version. Final bindings select the
   * dependency graph before evaluation (engine §2).
   * @param {string} path
   * @param {DomConstant} constant
   */
  addConstant(path, constant) {
    const { name, op } = constant;
    const previous = this.finalConstants.get(name);
    if (op === "define" && previous) {
      throw this.documentError(path, constant.at, `%const $${name} is already defined in stage ${this.stageName}, in ${previous.path}; %redefine-const gives it a new value`);
    }
    if (op === "redefine" && !previous) {
      throw this.documentError(path, constant.at, `%redefine-const $${name} gives a value to no constant defined before it in stage ${this.stageName}`);
    }
    const version = { ...constant, path, previous, state: 0 };
    this.constantVersions.push(version);
    this.finalConstants.set(name, version);
  }

  // Every lexical reference binds to the final version, except a name in
  // its own redefinition, which binds to that definition's predecessor.
  bindConstants() {
    const versionsByName = new Map();
    for (const version of this.constantVersions) {
      versionsByName.set(version.name,(versionsByName.get(version.name) ?? 0)+1);
      version.dependencies = [];
      for (const reference of constantsIn(version.value)) {
        const target = reference.const === version.name && version.op === "redefine"
          ? version.previous : this.finalConstants.get(reference.const);
        if (!target) throw this.documentError(version.path, reference.at,
          `$${reference.const} is not defined in stage ${this.stageName}; dependency $${version.name} → $${reference.const}`);
        version.dependencies.push({ target, at: reference.at });
      }
    }
    const ordered = [];
    for (const root of this.constantVersions) {
      if (root.state === 2) continue;
      const stack = [{ version: root, next: 0 }];
      root.state = 1;
      while (stack.length) {
        const frame = stack[stack.length - 1];
        const version = frame.version;
        const dependency = version.dependencies[frame.next++];
        if (dependency) {
          const target = dependency.target;
          if (target.state === 1) {
            const start = stack.findIndex(frame => frame.version === target);
            const versions = [...stack.slice(start).map(frame => frame.version),target];
            const ambiguous = versions.some(version => versionsByName.get(version.name) > 1);
            const cycle = versions.map(version => ambiguous
              ? `$${version.name} [${version.path}:${version.at[0]}:${version.at[1]}]` : `$${version.name}`).join(" → ");
            throw this.documentError(version.path, dependency.at, `constant dependency cycle: ${cycle}`);
          }
          if (target.state === 0) { target.state = 1; stack.push({ version: target, next: 0 }); }
          continue;
        }
        ordered.push(version);
        version.state = 2;
        stack.pop();
      }
    }
    // Types are constraints shared by every version of one name. The
    // work queue propagates a concrete kind without adding value edges.
    /** @type {Map<string, TermType>} */
    const kinds = new Map();
    /** @type {Map<string, Set<any>>} */
    const users = new Map();
    for (const version of this.constantVersions) {
      for (const name of [version.name, ...constantsIn(version.value).map(r => r.const)]) {
        let used = users.get(name);
        if (!used) users.set(name, used = new Set());
        used.add(version);
      }
    }
    const queue = this.constantVersions.slice(), queued = new Set(queue);
    for (let index = 0; index < queue.length; index++) {
      const version = queue[index];
      queued.delete(version);
      // A format 50 redefinition can change the type of a constant. The
      // recognizer reads only the final version, through its placeholder.
      if (bridgeBuild() && this.finalConstants.get(version.name) !== version) continue;
      const found = constantValueType(version.value, version.op === "redefine", name => kinds.get(name) ?? "any");
      if ("problem" in found) {
        const error = this.faultError(version.path, found.node, version.at, found.problem);
        // A format 50 constant whose operands have the wrong types fails
        // where an operation demands it (docs/engine.md, "Load and specialization").
        if (!bridgeBuild()) throw error;
        version.failure ??= error;
        continue;
      }
      if (found.type === "any" || found.type === "set") continue;
      const previous = kinds.get(version.name);
      if (previous && previous !== found.type) throw this.documentError(version.path, version.at,
        `%redefine-const $${version.name} keeps the type of the constant, and cannot make it ${TYPE_PHRASES[found.type]}`);
      if (!previous) {
        kinds.set(version.name, found.type);
        for (const user of users.get(version.name) ?? []) if (!queued.has(user)) { queued.add(user); queue.push(user); }
      }
    }
    for (const version of ordered) {
      const type = kinds.get(version.name) ?? (bridgeBuild() ? "any" : undefined);
      if (!type) throw this.documentError(version.path, version.at, `the kind of the value of $${version.name} is not given`);
      version.type = type;
      const lookup = (/** @type {string} */ name) => name === version.name && version.op === "redefine"
        ? version.previous : this.finalConstants.get(name);
      // A read of a format 50 constant whose value failed reads its final
      // version (stage.js, constantLiterals).
      const failures = this.constantFailures50;
      const read = (/** @type {string} */ name) => {
        const found = lookup(name);
        if (found.failure) throw found.failure;
        if (failures?.has(name) && found === this.finalConstants.get(name)) throw failures.get(name);
        return found.result;
      };
      try {
        if (version.failure) throw version.failure;
        version.result = this.evaluateClosed(version.path, version.value, version.at, read, type);
      } catch (error) {
        // In format 50 a version whose value fails, or reads a constant whose
        // value failed, keeps that failure. A read of the version raises it
        // where an operation demands it (docs/engine.md, "Load and specialization").
        if (!(error instanceof GencmuError) || !failures || !bridgeBuild() && this.failedConstant50(error) === null) throw error;
        version.failure = error;
        if (this.finalConstants.get(version.name) === version) failures.set(version.name, /** @type {Error} */ (error));
        if (hasPattern(version.value)) this.patternUncertain50 = true;
        try {
          version.result = this.evaluateClosed(version.path, version.value, version.at, name => lookup(name).result ?? { set: tagSet() }, type);
        } catch (inner) {
          if (!(inner instanceof GencmuError)) throw inner;
          version.result = { set: tagSet() };
        }
      }
    }
    for (const [name, version] of this.finalConstants) {
      this.constants.set(name, { value: version.result, type: version.type, document: version.path });
    }
  }

  /**
   * The error for a construct whose types disagree: at its first constant,
   * which the loader alone could type, or else at the item (engine §9).
   * @param {string} path
   * @param {unknown} node
   * @param {[number, number]} item
   * @param {string} problem
   * @returns {GencmuError}
   */
  faultError(path, node, item, problem) {
    const first = constantsIn(node)[0];
    return this.documentError(path, first ? first.at : item, problem);
  }

  /**
   * The value of a constant for a closed read. A format 50 constant whose
   * value failed for the invocation raises that failure.
   * @param {string} name
   * @returns {TermValue}
   */
  constantValue50(name) {
    const failure = this.constantFailures50?.get(name);
    if (failure) throw failure;
    return /** @type {StageConstant} */ (this.constants.get(name)).value;
  }

  /**
   * The name of the format 50 constant whose failure an error is, or null.
   * A read of such a constant fails where recognition reaches the read, not
   * where the build or a check reads it (docs/engine.md, "Load and specialization").
   * @param {unknown} error
   * @returns {string | null}
   */
  failedConstant50(error) {
    for (const [name, failure] of this.constantFailures50 ?? []) if (failure === error) return name;
    return null;
  }

  /**
   * The check of a pattern of format 50 against erased rules, where a reader
   * resolves the pattern (docs/engine.md, "Load and specialization"). An
   * atom with an attached child list other than ⁅ ⋯ ⁆ cannot name a rule
   * whose effective alternatives are all erased. A family atom fails only
   * where every instance of the family is erased.
   * @param {any} pattern
   * @param {string} path
   * @param {[number, number]} item
   * @param {any[]} [checks]
   */
  erasure50(pattern, path, item, checks = this.erasureChecks) {
    this.erased50 ??= new Set([...this.rules.values()].filter(rule => rule.alternatives.length && rule.alternatives.every(alternative => alternative.clauses.erased)).map(rule => rule.name));
    const erased = this.erased50;
    const pending = [pattern];
    // A pattern can share its parts, so each part is visited once.
    const seen = new Set();
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object" || seen.has(node)) continue;
      seen.add(node);
      if (Array.isArray(node)) {
        for (const child of node) pending.push(child);
        continue;
      }
      if (typeof node.name === "string" && node.children && !(node.children.length === 1 && node.children[0].siblings)) {
        // The expansion of templates records the written atom of a family
        // pattern with every instance that it names (templates.js, rewrite).
        const at = patternLocations.get(node) ?? node.at ?? item;
        const family = (checks ?? []).find((/** @type {any} */ check) => check.where.document === path &&
          check.where.line === at[0] && check.where.column === at[1] && check.names.includes(node.name));
        const names = family ? family.names : [node.name];
        if (names.length && names.every((/** @type {string} */ name) => erased.has(name))) {
          throw this.documentError(path, at, `a pattern of erased rule ${family ? family.name : node.name} permits only the child list ⁅ ⋯ ⁆`);
        }
      }
      for (const child of patternParts(node)) pending.push(child);
    }
  }

  /**
   * A term of format 50 that raises a failure where an operation reads it.
   * Lowering gives the failure its name (Lowering, guardFailures50).
   * @param {GencmuError} error
   * @returns {any}
   */
  failingTerm50(error) {
    const name = `build50:${this.buildFailures50.size}`;
    this.buildFailures50.set(name, error);
    return { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] };
  }

  /**
   * A test that raises the failure of a constant where it runs on a token
   * (earley.js, symbolTestHolds). The stage names the failure by the
   * constant (stage.js, grammarFor).
   * @param {string} name
   * @returns {SymbolTest}
   */
  failingTest50(name) {
    return /** @type {any} */ ({ op: "tags", positive: new Set(), negative: new Set(), written: `<$${name}>`, refuse50: refuseFact(`$${name}`) });
  }

  /**
   * Runs a build check of a closed value. A check whose value reads a
   * format 50 constant that failed for the invocation does not run, since
   * the read raises the failure where recognition reaches it.
   * @param {() => void} check
   */
  checkReached50(check) {
    try {
      check();
    } catch (error) {
      if (this.failedConstant50(error) === null) throw error;
    }
  }

  /**
   * The value of a closed term, with the constants' values now (engine §2,
   * §10). A joined empty delimiter errors at the definition. A direct
   * constant delimiter errors at its reference.
   * @param {string} path
   * @param {Term} term
   * @param {[number, number]} item the position of the definition
   * @param {(name:string) => TermValue} [lookup]
   * @param {TermType} [expected]
   * @returns {TermValue}
   */
  evaluateClosed(path, term, item, lookup = (name) => this.constantValue50(name), expected = undefined) {
    // A constant of format 50 whose value failed for the invocation raises
    // that failure where the build reads it (withConstantFailures).
    if ("const" in term && this.constantFailures50?.has(term.const)) throw this.constantFailures50.get(term.const);
    /** @param {string} name @param {[number,number]} at @param {boolean} [endpoint] */
    const patternConstant = (name, at, endpoint) => {
      if (endpoint && nonPatternConstants?.has(name)) throw this.documentError(path,at,"path step needs two patterns");
      const resolved = lookup(name);
      if (!("string" in resolved) && !("pattern" in resolved)) throw this.documentError(path,at,
        endpoint ? "path step needs two patterns" : "a pattern atom requires a string or pattern constant");
      return resolved;
    };
    const checkDepth = () => {
      const problem = patternDepthProblem(term,(name,at,endpoint) => endpoint ? patternConstant(name,at,true) : lookup(name));
      if (problem) throw this.documentError(path,problem.at ?? item,"a resolved pattern is nested more than 256 deep");
    };
    /** @type {(term: Term) => Set<string>} */
    const set = (part) => {
      const value = this.evaluateClosed(path, part, item, lookup);
      return "set" in value ? value.set : "string" in value ? tagSet([value.string]) : tagSet();
    };
    /** @type {(term: Term) => string} */
    const string = (part) => {
      const value = this.evaluateClosed(path, part, item, lookup);
      return "string" in value ? value.string : "";
    };
    if ("string" in term) return { string: term.string };
    if ("concat" in term) return { string: term.concat.map(string).join("") };
    if ("tag" in term) return { set: tagSet([term.tag]) };
    if ("emptySet" in term) return expected === "pattern" ? { pattern: { difference: [{ any:true, children:[{siblings:true}] }, { any:true, children:[{siblings:true}] }] } } : { set: tagSet() };
    if ("const" in term) return lookup(term.const);
    if ("pattern" in term) {
      checkDepth();
      try {
        const pattern = resolvePattern(term.pattern, patternConstant, (value,atom) => {
          if (atom.range) {
            const values = atom.range.map((/** @type {Term} */ end) => this.evaluateClosed(path,end,atom.at ?? item,lookup));
            this.checkRangeValues(atom.range, values, path, atom.at ?? item);
            return values[atom.range.indexOf(value)];
          }
          const found = this.evaluateClosed(path,value,atom.at ?? item,lookup);
          if (this.format50 && (atom.value === value || atom.literal === value)) {
            this.requireString50(found, value, path, atom.at ?? item);
          }
          // A requirement of a format 50 filter needs a key set, which its
          // reader checks (docs/engine.md, "Load and specialization").
          if (bridgeBuild() && atom.test === "tags" && !("set" in found)) {
            throw this.faultError(path,value,atom.at ?? item,expectedProblem("string" in found ? "string" : "pattern" in found ? "pattern" : "any","tags") ?? "a tag set is needed here");
          }
          return found;
        }, this.unicode);
        erasurePatternUses.get(this)?.push({pattern,where:{document:path,line:item[0],column:item[1]}});
        if (this.format50) this.erasure50(pattern, path, item);
        return {pattern};
      } catch (error) {
        if (error instanceof GencmuError && !error.where.document) throw this.documentError(path,[error.where.line ?? item[0],error.where.column ?? item[1]],error.message);
        throw error;
      }
    }
    const operation = "union" in term ? "union" : "intersection" in term ? "intersection" : "difference" in term ? "difference" : null;
    if (operation) {
      const operands = /** @type {any} */ (term)[operation];
      let pattern = expected === "pattern";
      const pending = [...operands];
      while (!pattern && pending.length) {
        const part = pending.pop();
        if ("pattern" in part || ("const" in part && "pattern" in lookup(part.const))) pattern = true;
        else for (const key of ["union", "intersection", "difference"]) if (part[key]) for (const child of part[key]) pending.push(child);
      }
      if (pattern) {
        checkDepth();
        let values=operands.map((/** @type {Term} */ part) => /** @type {{pattern:any}} */ (this.evaluateClosed(path, part, item, lookup, "pattern")).pattern);
        if(operation!=='difference') values=values.flatMap((/** @type {any} */ part)=>part[operation]??[part]);
        return {pattern:{[operation]:values}};
      }
    }
    if ("union" in term) {
      const result = new TagUnion();
      for (const part of term.union) result.add(set(part));
      return { set: result.result() };
    }
    if ("intersection" in term) {
      const [first, ...rest] = term.intersection.map(set);
      return { set: rest.reduce(tagIntersection, first) };
    }
    if ("difference" in term) return { set: tagDifference(set(term.difference[0]), set(term.difference[1])) };
    if ("method" in term && term.method === "ngrams") return {set:ngrams(string(term.receiver), /** @type {{integer:string}} */ (term.args[0]).integer)};
    if ("method" in term && term.method === "split") {
      const pieces = string(term.receiver);
      const delimiter = /** @type {Term} */ (term.args[0]);
      const seen = string(delimiter);
      if (seen === "") throw "concat" in delimiter
        ? this.documentError(path,item,"split has an empty delimiter")
        : this.faultError(path,delimiter,item,"split has an empty delimiter");
      return {set:splitString(pieces,seen)};
    }
    throw new GencmuError("grammar", `${path}: a constant's value is not a closed term`, { document: path });
  }

  /** @param {any} node @param {string} path @param {[number,number]} at @returns {any} */
  resolvePatterns(node, path, at) {
    const patterns = new Map();
    for (const part of valueParts(node)) {
      if ((part.node.op === "≅" || part.node.op === "≇") && constituentComparisons([node.tags,node.conditions,...(node.alternatives ?? []).map((/** @type {any} */ alternative)=>alternative.tags)]).length) this.treeComparisons = true;
      if ((part.pattern || this.format50 && part.node.pattern) && !hasUnresolved(part.node)) {
        // A pattern that reads a format 50 constant whose value failed stays
        // a read, which raises the failure where recognition reaches it.
        // Another failure of a format 50 pattern stands in its place, so the
        // comparison that reads the pattern raises it where it runs
        // (docs/engine.md, "Load and specialization").
        if (!bridgeBuild()) {
          this.checkReached50(() => patterns.set(part.node, this.evaluateClosed(path,part.node,at,undefined,"pattern")));
          continue;
        }
        try {
          patterns.set(part.node, this.evaluateClosed(path,part.node,at,undefined,"pattern"));
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          if (!part.conditional && !knownPatternBindingFailures.has(error)) this.patternUncertain50 = true;
          if (!part.conditional && part.node.pattern && hasPathStep(part.node.pattern)) {
            writtenPatternNames(part.node.pattern, this.failedStepTargets);
          }
          if (this.failedConstant50(error) === null || part.node.pattern && hasPathStep(part.node.pattern)) {
            patterns.set(part.node, this.failingTerm50(error));
          }
        }
      }
    }
    /** @param {any} source @returns {any} */
    const copy = source => {
      if (patterns.has(source)) return patterns.get(source);
      if (Array.isArray(source)) return source.map(copy);
      if (!source || typeof source !== "object" || source instanceof Set || isDomConstant(source)) return source;
      const result = Object.fromEntries(Object.entries(source).map(([key,value]) => [key,copy(value)]));
      copyRankedLocation(source,result);
      copyRecipeLocation(source,result);
      copyBoundaryLocation(source,result);
      copyPatternLocation(source,result);
      copySelectedQuerySite(source,result);
      return result;
    };
    return copy(node);
  }

  /** @param {string} path @param {DomRule} rule @param {number} inspectionRun @returns {DomRule} */
  checkConstantRule(path, rule, inspectionRun) {
    /** @type {(name:string) => TermType} */
    const types = name => /** @type {StageConstant} */ (this.constants.get(name)).type;
    const key = argumentSite(inspectionRun,path,rule.at);
    const uses = argumentUses.get(this)?.get(key) ?? [];
    argumentUses.get(this)?.delete(key);
    let resolvedRule;
    if (uses.length) {
      inspectArgumentConstants(this,[{path,rule,at:rule.at},...uses]);
      resolvedRule=resolveNode(rule,this.constants);
    } else {
      for (const reference of constantsIn(rule)) if (!this.constants.has(reference.const)) {
        throw this.documentError(path,reference.at,`$${reference.const} is not defined in stage ${this.stageName}`);
      }
      resolvedRule=resolveNode(rule,this.constants);
      // A format 50 rule checks the types and the closed values of its
      // operands where an operation demands them (docs/engine.md, "Load and
      // specialization"). Its written operands pass the format 50 checks.
      if (!bridgeBuild()) {
        const fault=ruleTypeFault(resolvedRule,types);
        if (fault) throw this.faultError(path,fault.node,rule.at,fault.problem);
        this.checkValueUses(rule,path,rule.at);
      }
    }
    const checked = this.resolvePatterns(resolvedRule,path,rule.at);
    for(const term of [checked.tags,...(checked.alternatives??[]).map((/** @type {any} */ a)=>a.tags)]) {
      // A format 50 term fails where it reads its own bag (earley.js, constituent).
      if(term && !bridgeBuild() && readsOwnTags(term)) throw this.documentError(path,rule.at,"a constituent reads its own tags");
    }
    // The template forms are asked with their constants resolved, as
    // the rule's conditions are (engine §3.6).
    const templates = parameterFlags.get(this)?.get(key);
    const resolvedTemplates = templates?.map((/** @type {any} */ condition) => condition === undefined ? undefined : resolveNode(condition, this.constants));
    const problem = definitionProblem(checked, true, resolvedTemplates);
    if (!rule.params && (deferredEmissionProblem(checked) || deferredRecipeProblem(checked))) this.emissionUsers.push({path, rule:checked, run:inspectionRun});
    if (problem) throw this.documentError(path, rule.at, problem);
    return checked;
  }

  /** @param {any} root @param {string} path @param {[number,number]} at @param {boolean} [computed] */
  checkValueUses(root, path, at, computed = false) {
    for (const {node:part,pattern} of valueParts(root)) {
      if (pattern || part.pattern) this.checkReached50(() => this.checkPatternUses(part,path,at));
      if (part.range) this.checkReached50(() => this.checkRangeUses(part.range,path,at));
      if (part.method === "split" && (computed ? !openPart(part.args[0]) : "string" in part.args[0] || "const" in part.args[0])) {
        this.checkReached50(() => {
          const delimiter = /** @type {{string:string}} */ (this.evaluateClosed(path,part.args[0],at));
          if (delimiter.string === "") throw this.faultError(path,part.args[0],at,"split has an empty delimiter");
        });
      }
    }
  }

  /** @param {any[]} ends @param {string} path @param {[number,number]} at */
  checkRangeUses(ends,path,at) {
    const values = ends.map(end => hasUnresolved(end) ? {} : this.evaluateClosed(path,end,at));
    this.checkRangeValues(ends, values, path, at);
  }

  /** @param {TermValue} value @param {Term} operand @param {string} path @param {[number,number]} at */
  requireString50(value, operand, path, at) {
    if ("string" in value) return;
    const type = termType(operand, name => this.finalConstants.get(name)?.type ?? "any");
    const problem = expectedProblem("type" in type ? type.type : "any", "string");
    throw this.faultError(path, operand, at, problem ?? "a string is needed here");
  }

  /** @param {any[]} ends @param {any[]} values @param {string} path @param {[number,number]} at */
  checkRangeValues(ends, values, path, at) {
    if (this.format50) {
      for (const [index, value] of values.entries()) {
        if ("set" in value || "pattern" in value) this.requireString50(value, ends[index], path, at);
      }
    }
    // An endpoint whose constant waits for specialization is checked where
    // specialization gives its literal (bridge.js).
    const problem = values.some((/** @type {any} */ end) => end.string === STAGED_STRING50) ? null : rangeProblem(values);
    if (problem) {
      const wide = values.findIndex((/** @type {any} */ end) => typeof end.string === "string" && [...end.string].length !== 1);
      const operand = wide < 0 ? ends.find(end => end.const || RANGE_ORIGINS50.has(end)) : ends[wide];
      const origin = operand && RANGE_ORIGINS50.get(operand);
      const error = this.faultError(path, operand ?? ends, origin?.at ?? at, problem);
      if (wide >= 0 && origin) {
        RANGE_ORIGINS50.set(error, { ...origin, argumentUse: { document: path, at: origin.at ?? at, reason: problem } });
      }
      throw error;
    }
  }

  /** @param {any} root @param {string} path @param {[number,number]} at */
  checkPatternUses(root,path,at) {
    if (!hasUnresolved(root)) { this.evaluateClosed(path,root,at,undefined,"pattern"); return; }
    const depth = patternDepthProblem(root,name => /** @type {StageConstant} */ (this.constants.get(name)).value);
    if (depth) throw this.documentError(path,depth.at ?? at,"nested too deeply");
    const pending = [{node:root,kind:"term"}];
    while (pending.length) {
      const {node,kind} = /** @type {{node:any,kind:string}} */ (pending.pop());
      if (kind === "value") { this.checkValueUses(node,path,at); continue; }
      if (!hasUnresolved(node)) {
        this.evaluateClosed(path,kind === "pattern" ? {pattern:node} : node,at,undefined,"pattern");
        continue;
      }
      if (node.call) this.checkValueUses(node.args,path,at);
      if (kind === "term") {
        if (node.param || node.call) continue;
        if (node.pattern) pending.push({node:node.pattern,kind:"pattern"});
        else for (const child of clauseChildren(node).slice().reverse()) pending.push({node:child,kind:"term"});
      } else {
        if (node.range) this.checkRangeUses(node.range,path,at);
        if (node.test) pending.push({node:node.test === "tags" ? node.requirements.map((/** @type {any} */ r) => r.value) : node.value,kind:"value"});
        for (const child of patternParts(node).slice().reverse()) pending.push({node:child,kind:"pattern"});
      }
    }
  }

  /** @param {string} path @param {import("./types.js").DomDirective} directive @param {number} inspectionRun */
  resolveFeature(path, directive, inspectionRun) {
    try {
      if (!directive.conditions) return {path,directive};
      // A bare empty set in a Boolean position is an error (§10).
      for (const condition of directive.conditions) {
        if (hasBareEmptySet(condition)) throw this.documentError(path,directive.at,"a condition of %features is the empty set");
      }
      const uses=argumentUses.get(this)?.get(argumentSite(inspectionRun,path,directive.at))??[];
      const references=constantsIn(directive.conditions);
      for (const use of uses) for (const reference of constantsIn(use.rule??use.term)) references.push(reference);
      if (uses.length) references.sort((a,b)=>a.at[0]-b.at[0]||a.at[1]-b.at[1]);
      for (const reference of references) {
        if (!this.constants.has(reference.const)) throw this.documentError(path,directive.at,`$${reference.const} is not defined in stage ${this.stageName}`);
      }
      const conditions = /** @type {Condition[]} */ (resolveNode(directive.conditions,this.constants));
      const problem = inputConditionsProblem(conditions);
      if (problem) throw this.documentError(path,directive.at,problem);
      for (const condition of conditions) {
        const fault = conditionTypeFault(condition,name => /** @type {StageConstant} */ (this.constants.get(name)).type);
        if (fault) throw this.documentError(path,directive.at,fault.problem);
      }
      this.checkValueUses(conditions,path,directive.at,true);
      return {path,directive:{...directive,conditions}};
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      if (error.where.document === path && error.where.line === directive.at[0] && error.where.column === directive.at[1]) throw error;
      const prefix = `${error.where.document}:${error.where.line}:${error.where.column}: `;
      const message = error.message.startsWith(prefix) ? error.message.slice(prefix.length) : error.message;
      throw this.documentError(path,directive.at,message);
    }
  }

  /** @param {string} path @param {DomClassifier} classifier */
  resolveClassifierKeys(path, classifier) {
    for (const entry of classifier.entries) {
      const keys = entry.keys.map(term => {
        for (const reference of constantsIn(term)) if (!this.constants.has(reference.const)) {
          throw this.documentError(path,reference.at,`$${reference.const} is not defined in stage ${this.stageName}`);
        }
        const found = termType(term,name => /** @type {StageConstant} */ (this.constants.get(name)).type);
        if ("problem" in found) throw this.faultError(path,found.node,entry.at,found.problem);
        const wrong = expectedProblem(found.type,"string");
        if (wrong) throw this.faultError(path,term,entry.at,wrong);
        return /** @type {{string:string}} */ (this.evaluateClosed(path,term,entry.at)).string;
      });
      this.classifierKeys.set(entry,keys);
    }
  }

  /**
   * Substitutes final values in the stitched rules after declaration checks.
   * Clauses shared by alternatives stay shared (engine §2).
   */
  resolveConstants() {
    if (this.constantUsers.length === 0) return;
    // Each reference holds the final value; the clauses that a definition's
    // alternatives share stay shared.
    /** @type {Map<object, RuleClauses>} */
    const resolved = new Map();
    /** @type {<T>(node: T, path:string, at:[number,number]) => T} */
    const resolve = (node, path, at) => /** @type {any} */ (this.resolvePatterns(resolveNode(node, this.constants), path, at));
    // Constants and tree comparisons need resolution in every clause.
    // Inspect shared definition clauses once, and own clauses separately.
    /** @type {Map<object, boolean>} */
    const naming = new Map();
    for (const rule of this.rules.values()) {
      rule.alternatives = rule.alternatives.map((alternative) => {
        const { clauses } = alternative;
        let names = naming.get(clauses);
        if (names === undefined) naming.set(clauses, (names = clauseNeedsResolution(clauses)));
        const lateClose = /** @type {any} */ (alternative).lateClose50;
        if (!names && !lateClose && !clauseNeedsResolution([alternative.tags, alternative.value, alternative.image])) return alternative;
        let shared = resolved.get(clauses);
        if (!shared) {
          shared = { ...clauses, tags: resolve(clauses.tags, alternative.document, [alternative.at.line ?? 0, alternative.at.column ?? 0]), error:resolve(clauses.error,alternative.document,[alternative.at.line ?? 0,alternative.at.column ?? 0]), warning:resolve(clauses.warning,alternative.document,[alternative.at.line ?? 0,alternative.at.column ?? 0]), conditions: keepMarks50(clauses.conditions, resolve(clauses.conditions, alternative.document, [alternative.at.line ?? 0, alternative.at.column ?? 0])), emit: resolve(clauses.emit, alternative.document, [alternative.at.line ?? 0, alternative.at.column ?? 0]), value:resolve(clauses.value,alternative.document,[alternative.at.line ?? 0,alternative.at.column ?? 0]), image:resolve(clauses.image,alternative.document,[alternative.at.line ?? 0,alternative.at.column ?? 0]) };
          resolved.set(clauses, shared);
        }
        return { ...alternative, ...(lateClose && {lateClose50:resolve(lateClose,alternative.document,[alternative.at.line ?? 0, alternative.at.column ?? 0])}), value:resolve(alternative.value,alternative.document,[alternative.at.line ?? 0,alternative.at.column ?? 0]), image:resolve(alternative.image,alternative.document,[alternative.at.line ?? 0,alternative.at.column ?? 0]), tags: resolve(alternative.tags, alternative.document, [alternative.at.line ?? 0, alternative.at.column ?? 0]), clauses: shared };
      });
    }
  }

  /**
   * The value of a closed term of a test, or the name of the format 50
   * constant whose failure the read raises.
   * @param {string} path
   * @param {Term} term
   * @param {ErrorLocation} at
   * @returns {any}
   */
  closedOrFailing50(path, term, at) {
    try {
      return this.evaluateClosed(path, term, [at.line ?? 0, at.column ?? 0]);
    } catch (error) {
      const failed = this.failedConstant50(error);
      if (failed === null) throw error;
      return { failed };
    }
  }

  /**
   * A test whose value reads a format 50 constant that failed for the
   * invocation: it raises the failure where it runs on a token, after the
   * test that it wraps, if any.
   * @param {{test: TestOp, value?: Term, requirements?: import("./types.js").Requirement[], expr?:Expr}} test
   * @param {string} name
   * @param {string} path
   * @param {ErrorLocation} at
   * @returns {SymbolTest}
   */
  symbolTestFailing50(test, name, path, at) {
    /** @type {any} */
    let found = this.failingTest50(name);
    if (test.expr && "test" in test.expr) {
      const inner = this.symbolTest(test.expr, path, at);
      found = { ...found, inner, written: inner.written + found.written };
    }
    this.tests.set(test, found);
    return found;
  }

  /** The actual operand is bound before this use tests its category.
   * @param {string} path @param {Term} term @param {ErrorLocation} at @param {"string"|"keys"} form
   */
  filterOperand50(path,term,at,form) {
    if (!this.format50 || !("const" in term)) return this.closedOrFailing50(path,term,at);
    if (!this.filters50) return form === "string" ? {string:STAGED_STRING50} : {set:tagSet()};
    const actual = this.filters50.get(term.const);
    const failure = actual?.failure ?? (form === "keys" ? actual?.maskFailure : undefined);
    if (failure) return {operandFault50:failure};
    if (form === "string" && actual?.string !== undefined) return {string:actual.string};
    if (form === "keys" && actual?.keys) return {set:tagSet(actual.keys)};
    const message = form === "string" ? `${actual?.description ?? "the operand"} is not a string`
      : `${actual?.description ?? "the operand"} is not a key set`;
    return {operandFault50:this.faultError(path,term,[at.line ?? 0,at.column ?? 0],message)};
  }

  /**
   * A test of a body with its value, from the constants' final values
   * (engine §2, §4).
   * @param {{test: TestOp, value?: Term, requirements?: import("./types.js").Requirement[], expr?:Expr}} test
   * @param {string} path
   * @param {ErrorLocation} at
   * @returns {SymbolTest}
   */
  symbolTest(test, path, at) {
    let found = this.tests.get(test);
    if (!found) {
      if (test.test === "tags") {
        const positive = new Set();
        const negative = new Set();
        const requirements50 = [];
        const argumentKeys50 = [];
        for (const requirement of /** @type {import("./types.js").Requirement[]} */ (test.requirements)) {
          const term = requirement.value;
          if ("tag" in term && term.tag.startsWith(ARGUMENT_KEYS50)) {
            argumentKeys50.push({ name: term.tag.slice(ARGUMENT_KEYS50.length), negated: requirement.negated });
            continue;
          }
          const value = this.filterOperand50(path,requirement.value,at,"keys");
          if (value.operandFault50) {
            requirements50.push({negated:false,keys:tagSet(),failure:value.operandFault50});
            continue;
          }
          if (value.failed !== undefined) {
            requirements50.push({negated:false, keys:tagSet([refuseFact(`$${value.failed}`)])});
            break;
          }
          for (const name of /** @type {{set: TagSet}} */ (value).set) (requirement.negated ? negative : positive).add(name);
          if (this.format50) requirements50.push({negated:requirement.negated,keys:value.set});
        }
        // A requirement of the format 50 bridge that refuses makes the test
        // refuse where it runs (earley.js, symbolTestHolds).
        const refused = [...positive, ...negative].find(name => name.startsWith("native50:refuse:"));
        const names = [...new Set([...positive, ...negative])].sort(compareCodePoints);
        const written = "<" + names.flatMap(name => [...(positive.has(name) ? [name] : []), ...(negative.has(name) ? ["¬" + name] : [])]).join(" ") + ">";
        found = { op: "tags", positive, negative, written, ...(this.format50 && {requirements50}), ...(argumentKeys50.length && {argumentKeys50}) };
        if (refused !== undefined) /** @type {any} */ (found).refuse50 = refused;
        // A test that applies only to a token fails where it applies to a
        // node of a rule (earley.js, symbolTestHolds).
        const ruleFault = [...negative].find(name => name.startsWith("native50:rulefault:"));
        if (ruleFault !== undefined) /** @type {any} */ (found).ruleFault50 = ruleFault;
      } else {
        const value = this.filterOperand50(path,/** @type {Term} */ (test.value),at,"string");
        if (value.failed !== undefined) return this.symbolTestFailing50(test, value.failed, path, at);
        found = value.operandFault50
          ? {op:test.test,value:"",written:test.test,operandFault50:value.operandFault50}
          : { op: test.test, value: value.string, written: test.test + stringName(value.string, this.unicode) };
        const failure = VALUE_TEST_FAILURES50.get(test);
        if (failure) /** @type {any} */ (found).refuse50 = failure;
        // A value test of the format 50 bridge on a rule names its read.
        const read = VALUE_TEST_READS.get(test);
        if (read !== undefined) /** @type {any} */ (found).read50 = read;
      }
      if (test.expr && "test" in test.expr) {
        const inner = this.symbolTest(test.expr,path,at);
        found = {...found,inner,written:inner.written+found.written};
      }
      this.tests.set(test, found);
    }
    return found;
  }

  // Anonymous query definitions join lowering and ranked-helper discovery,
  // but never the written grammar or its public audits (engine §3.10).
  prepareQueries() {
    /** @type {Map<string,string>} */ this.queryTargets = new Map();
    /** @type {Map<string,string>} */ this.queryNames = new Map();
    /** @type {Map<string,StitchedRule>} */ this.queryRules = new Map();
    /** @type {WeakMap<object,Map<string,any>>} */ this.selectedQueries = new WeakMap();
    const seen = new Set();
    for (const rule of this.rules.values()) for (const alternative of rule.alternatives) {
      /** @type {unknown[]} */
      const pending = [alternative.clauses,alternative.tags,
        /** @type {any} */ (alternative).lateClose50?.flatMap((/** @type {any} */ use) => [use.query,use.witness])].reverse();
      while (pending.length) {
        const part = /** @type {any} */ (pending.pop());
        if (!part || typeof part !== "object" || seen.has(part)) continue;
        seen.add(part);
        const written = selectedQuerySites.get(part);
        if (written) {
          let bindings = this.selectedQueries.get(written);
          if (!bindings) this.selectedQueries.set(written,bindings = new Map());
          bindings.set(rule.name,part);
        }
        const queryBodies = part.method === "parse" ? [part.args[0].body] : [];
        for (const queryArg of queryBodies) {
          const body = queryBody(queryArg).body;
          const key = queryIdentity(queryArg);
          if (!this.queryTargets.has(key)) {
            let name;
            // A pending reference of format 50 stands in a query rule, whose
            // production fails where the query enters it (pending50).
            if (body.ref && !body.ref.startsWith("_") && !this.pending50?.has(body.ref)) name = isTerminalName(body.ref) ? "\u0000query:"+body.ref : body.ref;
            else {
              name = "\u0000parse:"+this.queryRules.size;
              // A forest exposes no returned tags. Discarding the anonymous
              // root's tags also seals ranked bodies without inventing a
              // restriction on an otherwise legal query constituent.
              /** @type {RuleClauses} */
              const clauses = {conditions:[],erased:false,tags:{emptySet:true},emit:undefined,value:undefined,image:undefined,error:undefined,warning:undefined,suppressWarnings:undefined};
              const source = {...alternative,gates:[],expr:body,tags:undefined,value:undefined,image:undefined,clauses};
              this.queryRules.set(name,{name,document:alternative.document,at:alternative.at,alternatives:[source]});
              this.queryNames.set(name,templateBodyText(body,this.unicode));
            }
            this.queryTargets.set(key,name);
          }
        }
        const children = clauseChildren(part);
        for (let index = children.length-1; index >= 0; index--) pending.push(children[index]);
      }
    }

  }

  checkReferences() {
    // A rule named anywhere must be defined: in a body, and in a clause as the
    // rule of matches, begins or tags (engine §2). The error stands at the
    // definition that wrote the alternative.
    /** @type {(name: string, rule: StitchedRule, alternative: StitchedAlternative) => void} */
    const check = (name, rule, alternative) => {
      if (!this.rules.has(name) && !this.pending50?.has(name)) {
        throw new GencmuError("grammar", `${name} is not a rule of stage ${this.stageName}`, alternative.at);
      }
    };
    /** @type {(expr: Expr, rule: StitchedRule, alternative: StitchedAlternative) => void} */
    const visit = (expr, rule, alternative) => {
      if ("default" in expr) this.defaultValues.push([rule,alternative,expr]);
      if ("ref" in expr && !isTerminalName(expr.ref)) check(expr.ref, rule, alternative);
      for (const child of expressionChildren(expr)) visit(child, rule, alternative);
    };
    // The stage's classifiers by name, rather than a scan of them for each
    // classifier a clause names.
    const classifierNames = new Set(this.classifierItems.map((item) => item.classifier.name));
    // The clauses that a definition's alternatives share are read with the
    // first of them, where an error in them stands, not again with each.
    /** @type {Set<RuleClauses>} */
    const read = new Set();
    for (const rule of this.rules.values()) {
      for (const alternative of rule.alternatives) {
        visit(alternative.expr, rule, alternative);
        /** @type {unknown[]} */
        const clauses = [alternative.tags];
        if (!read.has(alternative.clauses)) {
          read.add(alternative.clauses);
          const { tags, conditions, emit } = alternative.clauses;
          clauses.push(tags, conditions, emit ? emit.items.map((item) => item.tags) : []);
        }
        const pending = clauses.slice().reverse();
        while (pending.length) {
          const node = /** @type {any} */ (pending.pop());
          if (hooks.work) countWork(hooks.work, "clauses");
          if (!node || typeof node !== "object") continue;
          if (BOUNDARY_METHODS.has(node.method)) continue;
          if (node.body) { visit(queryBody(node.body).body,rule,alternative); continue; }
          if (typeof node.rule === "string") check(node.rule,rule,alternative);
          if (typeof node.classifier === "string" && !classifierNames.has(node.classifier)) {
            throw new GencmuError("grammar", `${node.classifier} is not a classifier of stage ${this.stageName}`, alternative.at);
          }
          const children = clauseChildren(node);
          for (let index = children.length-1; index >= 0; index--) pending.push(children[index]);
        }
      }
    }
  }

  checkDiagnosticsAndSplices() {
    const warnings=new Set(), splices=[], prohibited=new Set(this.failedStepTargets);
    /** @type {{rule:StitchedRule,alternative:StitchedAlternative}[]} */
    this.errorAlternatives=[];
    const erased=new Set([...this.rules.values()].filter(rule=>rule.alternatives.every(alternative=>alternative.clauses.erased)).map(rule=>rule.name));
    /** @param {any} pattern @param {any} [where] @param {boolean} [collect] */
    const names=(pattern,where={},collect=true)=> {
      if (pattern?.name) {
        if(collect)prohibited.add(pattern.name);
        if(!this.format50 && !this.erasureChecks && erased.has(pattern.name) && pattern.children && !(pattern.children.length===1 && pattern.children[0].siblings)) {
          const at=patternLocations.get(pattern) ?? pattern.at;
          throw new GencmuError("grammar",`a pattern of erased rule ${pattern.name} permits only the child list ⁅ ⋯ ⁆`,{...where,...(at ? {line:at[0],column:at[1]} : {})});
        }
      }
      for(const child of patternParts(pattern ?? {})) names(child,where,collect);
    };
    // A format 50 grammar checks erasure where a reader resolves the
    // pattern (erasure50).
    for (const check of this.format50 ? [] : this.erasureChecks ?? []) if(check.names.length && check.names.every((/** @type {string} */ name)=>erased.has(name))) {
      throw new GencmuError("grammar",`a pattern of erased rule ${check.name} permits only the child list ⁅ ⋯ ⁆`,check.where);
    }
    for (const use of erasurePatternUses.get(this) ?? []) names(use.pattern,use.where,false);
    erasurePatternUses.delete(this);
    for (const step of this.resolution?.steps ?? []) names(step.pattern);
    for (const constant of this.constants.values()) if ("pattern" in constant.value) names(constant.value.pattern);
    if (this.format50) for (const version of this.finalConstants.values()) {
      this.lateSpliceNames(version.latePatterns50,prohibited);
      const pattern = /** @type {any} */ (version.value).pattern;
      if (pattern && hasPathStep(pattern)) writtenPatternNames(pattern, prohibited);
    }
    for (const rule of this.rules.values()) for (const alternative of rule.alternatives) {
      const clauses=alternative.clauses;
      if (clauses.warning) warnings.add(rule.name);
      if (clauses.error) this.errorAlternatives.push({rule,alternative});
      if (clauses.error && !(/^(?!.*--)[a-z][A-Za-z0-9_-]*$/.test(rule.name) || this.unicode.isEmojiName(rule.name))) throw new GencmuError("grammar","an error code must be a rule name",alternative.at);
      if (clauses.warning && !/^(?!.*--)[A-Za-z][A-Za-z0-9-]*$/.test(rule.name)) throw new GencmuError("grammar","a warning code must be a feature name",alternative.at);
      // A shared clause of format 50 that an alternative skips names no
      // neighbour target there (admittedConditions).
      this.lateSpliceNames((/** @type {any} */ (alternative)).latePatterns50,prohibited);
      /** @type {any[]} */
      const pending=[alternative.expr,this.format50 ? {...clauses,conditions:admittedConditions(clauses.conditions,alternative)} : clauses,alternative.tags];
      while(pending.length) {
        const node=pending.pop();
        if (!node || typeof node!=="object" || node instanceof Set) continue;
        if (node.splice) splices.push({name:node.splice.ref,alternative});
        if (node.pattern) names(node.pattern,alternative.at);
        if (BOUNDARY_METHODS.has(node.method)) for (const target of node.args) if(target.rule) prohibited.add(target.rule);
        // The written inventory retains each mask arm with its guard.
        // Still visit guards here for neighbour targets in recognition.
        if (this.format50 && (node.method === NATIVE_VIEW ||
            (node.op === "≅" || node.op === "≇") && proofLocalTreeOperand(node.right))) {
          pending.push(node.receiver ?? node.left);
          const masks = [node.method === NATIVE_VIEW ? node.args[0] : node.right];
          while (masks.length) {
            const mask = masks.pop();
            if (mask?.method === NATIVE_VIEW) pending.push(mask);
            if (mask?.else !== undefined) {
              pending.push(mask.if);
              masks.push(mask.then,mask.else);
            } else for (const part of mask.union ?? mask.intersection ?? mask.difference ?? []) masks.push(part);
          }
          continue;
        }
        for(const child of Object.values(node)) if(child && typeof child==="object") pending.push(child);
      }
    }
    for (const rule of this.rules.values()) for (const alternative of rule.alternatives) {
      for (const code of alternative.clauses.suppressWarnings ?? []) if(code!=="_" && !warnings.has(code)) throw new GencmuError("grammar",`suppression code ${code} is not a warning of stage ${this.stageName}`,alternative.at);
    }
    // A format 50 reader checks erasure where it resolves a pattern, also
    // after the build (erasure50).
    if (!this.format50) delete this.erasureChecks;
    // A format 50 splice of a name that the stage names fails where
    // recognition enters the splice (Lowering, spliceFault50).
    if (this.format50) this.spliceConflicts50 = prohibited;
    else for (const {name,alternative} of splices) if (prohibited.has(name)) throw new GencmuError("grammar",`a splice of ${name} conflicts with a pattern or neighbour target`,alternative.at);
  }

  /**
   * A target can be definite on both arms of a choice whose guard is
   * unavailable to the splice reader. Only possible targets need refusals.
   * @param {any[]|undefined} uses @param {Set<string>} prohibited
   */
  lateSpliceNames(uses,prohibited) {
    /** @type {Map<string, Map<string, any[]>>} */
    const paths = new Map();
    for (const {pattern,choices} of uses ?? []) {
      /** @type {Set<string>} */
      const names = new Set();
      writtenPatternNames(pattern,names);
      for (const name of names) {
        const prefixes = paths.get(name) ?? new Map();
        paths.set(name,prefixes);
        let path = choices;
        for (;;) {
          const site = JSON.stringify(path);
          if (!path.length) {
            prohibited.add(name);
            break;
          }
          const [choice,answer] = path.at(-1);
          const parent = path.slice(0,-1);
          const other = JSON.stringify([...parent,[choice,!answer]]);
          if (!prefixes.has(other)) {
            prefixes.set(site,path);
            break;
          }
          path = parent;
        }
      }
    }
    for (const name of paths.keys()) if (!prohibited.has(name)) this.possibleSpliceConflicts50.add(name);
  }

  /**
   * @internal
   * @type {((features:Set<string>,error:GencmuError)=>GencmuError)|undefined}
   */
  recoverTreeError;

  /**
   * The productions for a set of enabled features. The check of
   * elision-only reads the same productions in a mode of its own (engine
   * §3.8, §7.4).
   * @param {Set<string>} features
   * @returns {LoweredGrammar}
   */
  lower(features) {
    // Only the gates that are on change the productions. So two sets of
    // features with the same gates on share one lowered grammar.
    const on = new Set(this.gates.filter((name) => features.has(name)));
    const key = JSON.stringify([...on]);
    let lowered = recall(this.lowered, key);
    if (lowered instanceof GencmuError) throw lowered;
    if (!lowered) {
      // The stage resolves its classifiers for the same features, before it
      // lowers its rules (engine §2, §3).
      try {
        const classifiers = this.classifiers(on);
        lowered = { ...new Lowering(this, on).run(), classifiers, implications: this.implications };
      } catch (error) {
        if (error instanceof GencmuError) {
          const recovered = this.recoverTreeError ? this.recoverTreeError(on,error) : error;
          const located = recovered.where.stage === this.stageName ? recovered : recovered.withLocation({stage:this.stageName});
          remember(this.lowered, key, located);
          throw located;
        }
        throw error;
      }
      remember(this.lowered, key, lowered);
    }
    return lowered;
  }
  /**
   * Lower the written arm for a private return entry. The ordinary
   * prediction index keeps its active alternatives.
   * @internal
   * @param {Set<string>} features @param {string} owner @param {number} arm
   * @param {string | undefined} gate
   */
  lowerReturnSite50(features, owner, arm, gate) {
    const rule = this.rules.get(owner);
    const alternative = rule?.alternatives[arm];
    if (!alternative) return null;
    const blocked = alternative.gates.filter(test => features.has(test.feature) === test.negated);
    if (blocked.length && (blocked.length !== 1 || gate !== undefined && blocked[0].feature !== gate)) return null;
    const lowering = new Lowering(this, features);
    const lowered = lowering.run(blocked.length ? alternative : null);
    const entry = (lowered.byLhs.get(owner) ?? []).filter(production => production.source === alternative || production.logicalSource === alternative);
    if (blocked.length) {
      lowered.byLhs.set(owner, (lowered.byLhs.get(owner) ?? []).filter(production => !entry.includes(production)));
    }
    return {lowered,entry};
  }

}

/** The value-bearing parts of a definition, in written order.
 * @param {any} root
 * @returns {Generator<{node:any,pattern:boolean,conditional:boolean}>}
 */
function* valueParts(root) {
  const pending = [{node:root,pattern:false,conditional:false}];
  while (pending.length) {
    const part = /** @type {{node:any,pattern:boolean,conditional:boolean}} */ (pending.pop());
    const node = part.node;
    if (!node || typeof node !== "object" || node instanceof Set) continue;
    yield part;
    if (part.pattern || node.pattern) continue;
    if (node.method === NATIVE_VIEW) {
      const mask = node.args[0];
      pending.push({...part,node:mask,pattern:!!mask.pattern},{...part,node:node.receiver,pattern:false});
      continue;
    }
    if (node.op === "≅" || node.op === "≇") {
      pending.push({...part,node:node.right,pattern:!(typeof node.right?.capture === "string" || proofLocalTreeOperand(node.right))},
        {...part,node:node.left,pattern:false});
      continue;
    }
    if (node.else !== undefined) {
      pending.push({...part,node:node.else,conditional:true},{...part,node:node.then,conditional:true},{...part,node:node.if});
      continue;
    }
    const expressions = expressionChildren(node);
    const children = Array.isArray(node) ? node
      : node.alternatives ? [node.tags,node.value,node.image,node.alternatives,node.conditions,node.error,node.warning,node.emit]
      : node.call ? node.args
      : node.body ? [node.body]
      : node.targets ? node.targets
      : node.requirements && !node.expr ? node.requirements
      : (typeof node.capture === "string" && !node.expr || node.insert) ? [node.tags,node.value,node.image]
      : node.expr ? [node.expr,node.requirements,node.tags,node.value,node.image]
      : node.literal ? [node.literal]
      : node.range ? node.range
      : expressions.length ? expressions
      : clauseChildren(node);
    for (let index=children.length-1; index>=0; index--) pending.push({...part,node:children[index],pattern:false});
  }
}

/**
 * Inspect all retained parts of one declaration in binding-phase order.
 * @param {Grammar} grammar
 * @param {any[]} records
 */
function inspectArgumentConstants(grammar, records) {
  const references=records.flatMap(record=>constantsIn(record.rule??record.term).map(reference=>({reference,path:record.path})));
  references.sort((a,b)=>a.reference.at[0]-b.reference.at[0]||a.reference.at[1]-b.reference.at[1]);
  for (const {reference,path} of references) if (!grammar.constants.has(reference.const)) {
    throw grammar.documentError(path,reference.at,`$${reference.const} is not defined in stage ${grammar.stageName}`);
  }
  /** @type {(name:string)=>TermType} */
  const types=name=>/** @type {StageConstant} */ (grammar.constants.get(name)).type;
  for (const phase of ['type','value']) {
    /** @type {{error:GencmuError,position:number[]}[]} */
    const faults=[];
    for (const record of records) {
      const {path,term,rule,at,tags,fragment}=record;
      try {
        if (phase==='type') {
          if (rule) {
            const fault=ruleTypeFault(resolveNode(rule,grammar.constants),types);
            if (fault) throw grammar.faultError(path,fault.node,at,fault.problem);
          } else {
            const found=termType(term,types);
            if ('problem' in found) throw grammar.faultError(path,found.node,at,found.problem);
            const problem=tags?expectedProblem(found.type,'tags'):null;
            if (problem) throw grammar.faultError(path,term,at,problem);
          }
        } else {
          grammar.checkValueUses(rule??term,path,at);
          if (fragment) {
            const checked=grammar.resolvePatterns(resolveNode(rule,grammar.constants),path,at);
            const problem=definitionProblem(checked,true);
            if (problem) throw grammar.documentError(path,at,problem);
          }
        }
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        const position=error.where.line===at[0]&&error.where.column===at[1] ? record.position??at
          : [error.where.line??at[0],error.where.column??at[1]];
        faults.push({error,position});
      }
    }
    faults.sort((a,b)=>a.position[0]-b.position[0]||a.position[1]-b.position[1]);
    if (faults.length) throw faults[0].error;
  }
}

/**
 * The names of the features that gate, in code point order, each once.
 * @param {Gate[]} gates
 * @returns {string[]}
 */
function gateNames(gates) {
  const names = new Set(gates.map((gate) => gate.feature));
  return [...names].sort(compareCodePoints);
}

/**
 * The value of a key in a bounded cache, now the most recently used.
 * @template T
 * @param {Map<string, T>} cache
 * @param {string} key
 * @returns {T | undefined}
 */
function recall(cache, key) {
  const value = cache.get(key);
  if (value !== undefined) {
    cache.delete(key);
    cache.set(key, value);
  }
  return value;
}

/**
 * Adds a value to a bounded cache, and drops the least recently used
 * value when the cache is full.
 * @template T
 * @param {Map<string, T>} cache
 * @param {string} key
 * @param {T} value
 */
function remember(cache, key, value) {
  cache.set(key, value);
  if (cache.size > MAX_LOWERED) cache.delete(/** @type {string} */ (cache.keys().next().value));
}

/** @param {any} node @returns {boolean} */
function hasPattern(node) {
  const stack = [node];
  while (stack.length) {
    const value = stack.pop();
    if (value && typeof value === "object") {
      if ("pattern" in value || value.op === "≅" || value.op === "≇") return true;
      for (const child of Object.values(value)) stack.push(child);
    }
  }
  return false;
}

/** @param {any} pattern @param {Set<string>} names */
function writtenPatternNames(pattern, names) {
  const pending = [pattern];
  while (pending.length) {
    const node = pending.pop();
    if (node.name) names.add(node.name);
    for (const child of patternParts(node)) pending.push(child);
  }
}

/** @param {unknown} root @returns {boolean} */
function clauseNeedsResolution(root) {
  const pending = [root];
  while (pending.length) {
    const node = /** @type {Record<string, any> | undefined} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (typeof node.const === "string" || "pattern" in node || node.op === "≅" || node.op === "≇") return true;
    for (const child of clauseChildren(node)) pending.push(child);
  }
  return false;
}

const TYPE_PHRASES = { forest: "a witness forest", pattern: "a pattern", string: "a string", strings: "a set of strings", tags: "a tag set", span: "a span", emitted: "an emitted pair", condition: "a condition", set: "a set", any: "a value" };

/**
 * A copy of a clause in which every reference to a constant holds the
 * constant's value (engine §2).
 * @param {unknown} node
 * @param {Map<string, StageConstant>} constants
 * @returns {unknown}
 */
function resolveNode(node, constants) {
  if (Array.isArray(node)) return node.map((item) => resolveNode(item, constants));
  if (node === null || typeof node !== "object" || isDomConstant(node)) return node;
  const record = /** @type {Record<string, unknown>} */ (node);
  if (typeof record.const === "string") {
    /** @type {ConstantTerm} */
    const reference = { const: record.const, at: /** @type {[number, number]} */ (record.at), value: /** @type {StageConstant} */ (constants.get(record.const)).value };
    copyRankedLocation(record,reference);
    copyRecipeLocation(record,reference);
    return reference;
  }
  /** @type {Record<string, unknown>} */
  const copy = {};
  for (const [key, value] of Object.entries(record)) copy[key] = resolveNode(value, constants);
  copyRankedLocation(record,copy);
  copyRecipeLocation(record,copy);
  copyBoundaryLocation(record,copy);
  copyPatternLocation(record,copy);
  copySelectedQuerySite(record,copy);
  return copy;
}


/**
 * @param {string} name
 * @returns {boolean}
 */
export function isTerminalName(name) {
  const first = name.codePointAt(0);
  return name.startsWith("_") || (first !== undefined && first >= 0x41 && first <= 0x5a);
}

/**
 * The tag of a symbol that matches by a tag: a terminal, or a reference
 * whose name begins with a capital. A reference in lower case names a rule,
 * so it is never the terminator of an elidable optional (engine §2, §3.8).
 * @param {Expr} expr
 * @returns {string | undefined}
 */
function tagName(expr) {
  while ("test" in expr) expr = expr.expr;
  return "ref" in expr && isTerminalName(expr.ref) ? expr.ref : undefined;
}

// The lowered grammar: productions, numbered as engine §3 says.
class Lowering {
  /**
   * @param {Grammar} grammar
   * @param {Set<string>} features
   */
  constructor(grammar, features) {
    this.grammar = grammar;
    this.features = features;
    /** @type {Production[]} */
    this.productions = [];
    /** @type {any[]|undefined} */ this.treeSites = undefined;
    /** @type {Map<string, Production[]>} */
    this.byLhs = new Map();
    this.helperCount = 0;
    /** @type {Map<string,import("./types.js").PositionMarker50["marker"]>} */
    this.positionMarkers = new Map();
    /** @type {Set<string>} the item captures of the alternative being lowered (engine §3.5) */
    this.itemNames = new Set();
    /** @type {Map<string, GencmuError>} the failures of neighbour guards of format 50, by name (guardFailure50), and those of the build (Grammar.failingTerm50) */
    this.guardFailures50 = new Map(grammar.buildFailures50);
    this.validation = false;
    this.helperExpressions = new Map();
    /** @type {Map<string, SequenceItem[][]>} */
    this.helperBodies = new Map();
    /** @type {Map<string, PendingHelper>} */
    this.pendingHelpers = new Map();
    /** @type {Map<string, number>} */
    this.helperOrder = new Map();
    /** @type {WeakMap<StitchedAlternative, Map<string, import("./types.js").Condition[]>>} */
    this.commonConditions = new WeakMap();
    /** @type {WeakMap<SequenceItem[],{group:import("./ranked.js").RankedGroup,option:number}>} */
    this.rankedSequences = new WeakMap();
    this.rankedHelpers = new Set();
    /** @type {Map<string,string>} */
    this.spliceNames = new Map();
    // The structural grammar (engine §3.3): every production that the gates
    // and the expansion make, before a false condition removes any, with
    // its symbols' tests ignored.
    /** @type {{lhs: string, rhs: import("./types.js").GrammarSymbol[], erased?:boolean}[]} */
    this.structural = [];
    // The item of each pair of braces, as its expansions, with the
    // definition that wrote it.
    /** @type {{items: SequenceItem[][], rule: StitchedRule, alternative: StitchedAlternative}[]} */
    this.braceItems = [];
    // The compound bindings of format 50 around the expansion in hand, and
    // around each helper, with the binders that each helper can bind
    // (engine §3.5).
    /** @type {any[]} */
    this.compoundStack = [];
    /** @type {Map<string, any[]>} */
    this.helperCompounds = new Map();
    /** @type {Map<string, {name: string, site: any}[]>} */
    this.helperBinders = new Map();
    // The item part of each production of a repetition or a chain of
    // format 50, by its sequence, and the productions that have one. An
    // item that can match no tokens fails where recognition completes it
    // at zero width (engine §3.3).
    /** @type {WeakMap<object, {item: SequenceItem[], from: number}>} */
    this.itemParts = new WeakMap();
    /** @type {{production: Production, part: {item: SequenceItem[], from: number}, rule: StitchedRule, alternative: StitchedAlternative}[]} */
    this.partProductions = [];
  }

  /** @param {StitchedAlternative | null} [privateArm] @returns {Omit<LoweredGrammar, "classifiers" | "implications">} */
  run(privateArm = null) {
    for (const rule of this.grammar.rules.values()) {
      // Only gates drop an alternative; a warning keeps it (engine §3.1).
      const enabled = rule.alternatives.filter((alternative) => alternative.gates.every(
        (gate) => this.features.has(gate.feature) !== gate.negated));
      // A chain is the only alternative of its rule that the gates leave
      // (engine §3.3); a %extend-rule can add another.
      const chain = enabled.find((alternative) => isChain(alternative.expr));
      if (chain && enabled.length > 1) {
        throw loweringError(chain.at, `${rule.name} is a chain, which is the whole of its rule, but another alternative stands beside it`);
      }
      for (const alternative of enabled) this.lowerAlternative(rule, alternative);
      if (privateArm && rule.alternatives.includes(privateArm) && !enabled.includes(privateArm)) {
        this.lowerAlternative(rule, privateArm);
      }
    }
    const terminals = new Set();
    /** @type {any[]} */
    const pending = [...this.grammar.rules.values()].flatMap(rule => rule.alternatives.flatMap(alt => [alt.clauses, alt.tags]));
    const seen = new Set();
    while (pending.length) {
      const part = pending.pop();
      if (!part || typeof part !== "object" || seen.has(part)) continue;
      seen.add(part);
      for (const child of clauseChildren(part)) pending.push(child);
    }
    for (const name of this.grammar.queryTargets.values()) if (name.startsWith("\u0000query:")) terminals.add(name.slice(7));
    this.source = undefined;
    for (const [target,name] of this.spliceNames) {
      const originals=this.byLhs.get(target) ?? [];
      for (const original of originals) {
        const clone={...original,id:this.productions.length,lhs:name,helper:true,spliceOf:target,sourceId:original.sourceId ?? original.id};
        this.productions.push(clone);
        if (!this.byLhs.has(name)) this.byLhs.set(name,[]);
        this.byLhs.get(name)?.push(clone);
        this.structural.push({lhs:name,rhs:original.rhs,erased:original.erased});
      }
    }
    for (const terminal of [...terminals].sort(compareCodePoints)) {
      const name = "\u0000query:" + terminal;
      this.grammar.queryNames.set(name,terminal);
      this.addProduction({
        lhs: name, rhs: [{name: terminal, terminal: true}], helper: true,
        owner: name, elided: null, elidedTest: null,
        captures: [{name: "\u0000child", index: 0}], conditions: [],
        tags: {method: "tags", receiver: {capture: "\u0000child"}, args: []},
        emit: null, erased: false,
      });
    }
    for (const rule of this.grammar.queryRules.values()) {
      for (const alternative of rule.alternatives) this.lowerAlternative(rule,alternative);
      for (const production of this.byLhs.get(rule.name) ?? []) production.helper = true;
    }
    // A splice used only by an anonymous target is discovered after the
    // written aliases. Its target still uses the same original productions.
    for (const [target,name] of this.spliceNames) if (!this.byLhs.has(name)) {
      for (const original of this.byLhs.get(target) ?? []) {
        const clone={...original,id:this.productions.length,lhs:name,helper:true,spliceOf:target,sourceId:original.sourceId ?? original.id};
        this.productions.push(clone);
        if (!this.byLhs.has(name)) this.byLhs.set(name,[]);
        this.byLhs.get(name)?.push(clone);
        this.structural.push({lhs:name,rhs:original.rhs,erased:original.erased});
      }
    }
    for (const production of this.productions) production.treeRoot = !production.helper || !!production.spliceOf;
    this.checkBraceItems();
    this.contextual = this.productions.some((production) => production.contextual);
    if(this.grammar.treeComparisons)this.treeSites=[];
    prepareRankedFrames(this,this.grammar.ranked);
    /** @type {Map<any,Map<string,GencmuError>>} */
    this.viewFaults = new Map();
    if(this.grammar.treeComparisons) {
      for (let cycle=treeIdentityCycle(this); cycle; cycle=treeIdentityCycle(this)) {
        const source=cycle.production.logicalSource ?? cycle.production.source;
        const view = structuralComparisons50.has(cycle.comparison) ||
          proofLocalTreeOperand(cycle.comparison.left) || proofLocalTreeOperand(cycle.comparison.right);
        const location=boundaryLocations.get(cycle.comparison)?.at ?? (view ? WRITTEN_AT50.get(cycle.comparison) : undefined);
        const at={...source.at,...(location ? {line:location[0],column:location[1]} : {})};
        const error = loweringError(at,`tree comparison demands a cycle ${cycle.cycle.join(" → ")} that can repeat a demanded rule over one span`);
        if (!location) boundaryDocumentErrors.set(error,{document:source.document,node:cycle.comparison});
        if (!view) throw error;
        let captures = this.viewFaults.get(cycle.comparison);
        if (!captures) this.viewFaults.set(cycle.comparison,captures = new Map());
        captures.set(cycle.capture,error);
      }
      prepareTreeDemands(this,rankedFrameTable({lowered:this}));
    }
    return {
      productions: this.productions,
      viewFaults:this.viewFaults,
      format50: this.grammar.format50,
      contextual: this.contextual || this.grammar.ranked.groups.length > 0,
      treeComparisons: !!this.grammar.treeComparisons,
      byLhs: this.byLhs,
      resolution: /** @type {Resolution} */ (this.grammar.resolution),
      ranked: this.grammar.ranked,
      families: this.grammar.families,
      boundarySites:this.grammar.boundarySites,
      queryTargets:this.grammar.queryTargets,
      queryNames:this.grammar.queryNames,
      guardFailures50:this.guardFailures50,
    };
  }

  /**
   * Numbers a production and adds it, with its captures indexed by
   * position and by name: every advance and every read of a capture looks
   * one up, so a scan of the list would cost its length each time.
   * The conditions are grouped by when they are ready, so that an advance
   * looks only at its own.
   * @param {Omit<Production, "id" | "captureAt" | "captureSlot" | "conditionsAt">} fields
   * @returns {Production}
   */
  addProduction(fields) {
    const marker = this.positionMarkers.get(fields.lhs);
    if (marker) fields.positionMarker = marker;
    if (fields.helper && this.source) this.structural.push({ lhs: fields.lhs, rhs: fields.rhs, erased:fields.erased });
    // Each position, capture and condition counts before it is indexed, so
    // that an index built by a scan of the list for each position fails
    // its budget.
    /** @type {number[]} */
    const captureAt = [];
    /** @type {import("./types.js").ReadyCondition[][]} */
    const conditionsAt = [[]];
    for (let index = 0; index < fields.rhs.length; index++) {
      if (hooks.work) countWork(hooks.work, "lowering");
      captureAt.push(-1);
      conditionsAt.push([]);
    }
    /** @type {Map<string, number>} */
    const captureSlot = new Map();
    fields.captures.forEach((capture, slot) => {
      if (hooks.work) countWork(hooks.work, "lowering");
      if (captureAt[capture.index] === -1) captureAt[capture.index] = slot;
      if (!captureSlot.has(capture.name)) captureSlot.set(capture.name, slot);
    });
    for (const condition of fields.conditions) {
      if (hooks.work) countWork(hooks.work, "lowering");
      conditionsAt[condition.readyAt + 1].push(condition);
    }
    /** @type {Production} */
    const production = { ...fields, captureAt, captureSlot, conditionsAt, id: this.productions.length };
    production.logicalSource = this.source;
    // A format 50 production with a value status keeps only its own one,
    // and one that joins the values of its children keeps their running
    // status (earley.js, valueStatus).
    const statuses = valueStatuses(fields.tags);
    if (statuses.length) {
      Object.assign(production, { status50: true, valueSupplier50: statuses[0].args[2].string,
        ...(statuses.some(status => status.args[0].string === "children") ? { valueChildren50: true } : {}) });
    }
    if (this.grammar.ranked.groups.length) {
      const source = this.source;
      Object.assign(production, {source, writtenExpression: fields.helper ? this.helperExpressions.get(fields.lhs) : source?.expr});
    }
    this.productions.push(production);
    let same = this.byLhs.get(production.lhs);
    if (!same) this.byLhs.set(production.lhs, (same = []));
    same.push(production);
    return production;
  }

  /**
   * @param {StitchedRule} rule
   * @param {StitchedAlternative} alternative
   */
  lowerAlternative(rule, alternative) {
    /** @type {PendingHelper[]} */
    const pending = [];
    /** @type {Where} */
    const where = { rule, alternative, pending };
    this.source = alternative;
    this.itemNames = new Set(itemCaptures(alternative.expr).keys());
    const expr = alternative.expr;
    let sequences;
    if (isChain(expr)) {
      // A chain is recursion on the rule itself, with no helper: its base
      // productions first, one for each expansion of the item, then its
      // recursive ones (engine §3.3).
      const items = this.expand(expr.repeat, where);
      this.braceItems.push({ items, rule, alternative });
      const separators = expr.separator === undefined ? [[]] : this.expand(expr.separator, where);
      /** @type {SequenceItem[][]} */
      const self = [[{ symbol: { name: rule.name, terminal: false } }]];
      const recursive = expr.chain === "left" ? product(self, product(separators, items)) : product(product(items, separators), self);
      for (const item of items) this.itemParts.set(item, { item, from: 0 });
      recursive.forEach((sequence, index) => this.itemParts.set(sequence, expr.chain === "left" ?
        { item: items[index % items.length], from: 1 + separators[Math.floor(index / items.length)].length } :
        { item: items[Math.floor(index / separators.length)], from: 0 }));
      sequences = [...items, ...recursive];
    } else {
      sequences = this.expand(expr, where);
    }
    // Build each helper once before condition pruning examines reachability.
    for (let index = 0; index < pending.length; index++) {
      const helper = pending[index];
      this.pendingHelpers.set(helper.name, helper);
      this.helperOrder.set(helper.name, index);
      // A helper builds its body inside the compound bindings around it.
      const outside = this.compoundStack;
      this.compoundStack = [...this.helperCompounds.get(helper.name) ?? []];
      try {
        this.helperBodies.set(helper.name, helper.build(where));
      } finally {
        this.compoundStack = outside;
      }
    }
    for (const sequence of sequences) this.addRuleProduction(rule, alternative, sequence);
    if (pending.length) this.flushHelpers(sequences, rule, alternative);
  }

  /**
   * An item of braces that can derive the empty sequence is an error of
   * the grammar (engine §3.3). Nullability is decided over the structural
   * grammar, every production that the gates leave, reachable or not.
   */
  checkBraceItems() {
    /** @type {Set<string>} */
    const nullable = new Set();
    /** @type {(sequence: SequenceItem[]) => boolean} */
    const empty = (sequence) => {
      for (const { symbol } of sequence) {
        if (hooks.work) countWork(hooks.work, "closures");
        if (symbol.terminal || !nullable.has(symbol.name)) return false;
      }
      return true;
    };
    // A worklist: each production counts its symbols not yet known to be
    // nullable, and a rule found nullable counts down the productions that
    // name it. Passes over every production until none changes would settle
    // one rule per pass.
    /** @type {Map<string, number[]>} */
    const users = new Map();
    const unknown = this.structural.map((production) => production.rhs.length);
    /** @type {string[]} */
    const found = [];
    /** @type {(name: string) => void} */
    const add = (name) => {
      if (nullable.has(name)) return;
      nullable.add(name);
      found.push(name);
    };
    // Each production and each symbol it reads counts, so that a test of
    // every other symbol at each one fails its budget.
    this.structural.forEach((production, index) => {
      if (hooks.work) countWork(hooks.work, "closures");
      for (const symbol of production.rhs) {
        if (hooks.work) countWork(hooks.work, "closures");
        if (symbol.terminal) return;
      }
      if (production.rhs.length === 0) add(production.lhs);
      for (const symbol of production.rhs) {
        if (hooks.work) countWork(hooks.work, "closures");
        const list = users.get(symbol.name);
        if (list) list.push(index);
        else users.set(symbol.name, [index]);
      }
    });
    for (let name = found.pop(); name !== undefined; name = found.pop()) {
      for (const index of users.get(name) ?? []) {
        if (hooks.work) countWork(hooks.work, "closures");
        if (--unknown[index] === 0) add(this.structural[index].lhs);
      }
    }
    for (const { items, rule, alternative } of this.braceItems) {
      if (BODY_MARKS50.get(alternative.expr)?.routes) continue;
      for (const sequence of items) {
        if (empty(sequence)) throw loweringError(alternative.at, `an item of braces in ${rule.name} can match no tokens`);
      }
    }
    // In format 50, an item that can match no tokens fails where
    // recognition completes it at zero width (earley.js, emptyItemPart).
    // Each production of the sequence shares its symbols: its variants and
    // the copies of a splice.
    /** @type {Map<object, any>} */
    const marked = new Map();
    for (const { production, part, rule, alternative } of this.partProductions) {
      if (empty(part.item)) marked.set(production.rhs, { from: part.from, to: part.from + part.item.length,
        error: loweringError(alternative.at, `an item of braces in ${rule.name} can match no tokens`) });
    }
    if (marked.size) for (const production of this.productions) {
      const mark = marked.get(production.rhs);
      if (mark) /** @type {any} */ (production).itemPart50 = mark;
    }
  }

  /**
   * The helpers directly used by expansions, in construction order.
   * @param {SequenceItem[][]} sequences
   * @returns {string[]}
   */
  usedHelpers(sequences) {
    const names = new Set();
    for (const sequence of sequences) for (const {symbol} of sequence) {
      if (hooks.work) countWork(hooks.work, "lowering");
      if (!symbol.terminal && this.helperBodies.has(symbol.name)) names.add(symbol.name);
    }
    return [...names].sort((a, b) => /** @type {number} */ (this.helperOrder.get(a)) - /** @type {number} */ (this.helperOrder.get(b)));
  }

  /**
   * @param {SequenceItem[][]} sequences
   * @param {StitchedRule} rule
   * @param {StitchedAlternative} alternative
   */
  flushHelpers(sequences, rule, alternative) {
    const stack = this.usedHelpers(sequences).reverse();
    const emitted = new Set();
    for (let name = stack.pop(); name !== undefined; name = stack.pop()) {
      if (emitted.has(name)) continue;
      emitted.add(name);
      const bodies = /** @type {SequenceItem[][]} */ (this.helperBodies.get(name));
      const helper = /** @type {PendingHelper} */ (this.pendingHelpers.get(name));
      const helperItems = [...new Set(bodies.flatMap((sequence) => sequence.flatMap((item) => item.capture && this.itemNames.has(item.capture) ? [item.capture] : [])))];
      for (const sequence of bodies) {
        // A helper with one symbol has that symbol's tags, like any
        // production (engine §3.7).
        const logical = logicalOf(sequence);
        const inherited = inheritedIndex(logical);
        const single = inherited !== null;
        const ranked = this.rankedSequences.get(sequence);
        // The item captures inside braces bind to the helper's productions
        // (engine §3.5), as do the captures of a ranked option.
        const captures = sequence.flatMap((item,index) => item.capture ? [{name:item.capture,index,...(item.captureTerminal?{terminal:true}:{})}] : []);
        const compounds = compoundCaptures(sequence, captures);
        const lateClose50 = bindLateCloses(alternative,captures,compounds,true);
        const present = new Set(["", ...captures.map(capture => capture.name), ...compounds.map(compound => compound.name)]);
        for (const compound of compounds) {
          if (compound.tags) compound.tags = simplifyFor(prepareClause(/** @type {any} */ (compound.tags)), (/** @type {string} */ name) => present.has(name), present) ?? undefined;
          const status = /** @type {any} */ (compound).status50;
          if (status) /** @type {any} */ (compound).status50 = simplifyFor(prepareClause(status), (/** @type {string} */ name) => present.has(name), present) ?? undefined;
        }
        const items = helperItems;
        if (single && captures.length === 0) captures.push({name:"\u0000child",index:/** @type {number} */ (inherited)});
        // The helper of a format 50 production that joins the values of
        // its children gives the status of its own children, which the
        // production joins in turn.
        // So does one inside a compound binding that joins the values of its
        // children, whose value an early read reaches.
        const joining = valueStatuses(alternative.tags).find(status => status.args[0].string === "children") ?? compoundJoin(alternative.expr);
        /** @type {any} */
        let helperTags = single ? { method: "tags", receiver: { capture: captures[0].name }, args: [] } : null;
        if (joining) {
          const status = { method: NATIVE_VALUE_STATUS, receiver: { emptySet: true }, args: [{ string: "children" }, { emptySet: true }, joining.args[2]] };
          helperTags = helperTags ? { union: [helperTags, status] } : status;
        }
        const routeFault = BODY_MARKS50.get(alternative.expr)?.routes ? this.routeFault50(sequence, this.helperCompounds.get(helper.name) ?? [], undefined, helper.name) : null;
        const part = BODY_MARKS50.get(alternative.expr)?.routes ? this.itemParts.get(sequence) : undefined;
        const added = this.addProduction({
          ...(routeFault ? /** @type {any} */ ({ routeFault50: routeFault }) : {}),
          lhs: helper.name,
          rhs: sequence.map((item) => item.symbol),
          logical,
          helper: true,
          owner: rule.name,
          elided: helper.elided,
          elidedTest: helper.elidedTest,
          elidedValue: helper.elidedValue,
          ...(helper.elidedFamily50 && {elidedFamily50:helper.elidedFamily50}),
          // The omission of an optional whose default fails its head test
          // fails where recognition takes it (elidedTerminal).
          ...(helper.elidedFault50 && sequence.length === 0 ? /** @type {any} */ ({ emptyError50: helper.elidedFault50 }) : {}),
          captures,
          ...(lateClose50 && {lateClose50}),
          ...(compounds.length ? { compounds, ...compoundPieces(compounds) } : {}),
          // A splice in a helper fails where recognition enters it.
          conditions: this.spliceConditions50(sequence),
          guardConditions: this.spliceConditions50(sequence),
          tags: helperTags,
          emit: null,
          erased: false,
          ...(ranked ? {rankedGroup:ranked.group,rankedOption:ranked.option} : {}),
          // A failure of the ranked group's checks fails where an option
          // completes (ranked.js).
          ...(ranked?.group.fault50 ? /** @type {any} */ ({ rankedFault50: ranked.group.fault50 }) : {}),
          // Every helper of an alternative with item captures is contextual,
          // so that a frame reaches the braces' helper through the helpers
          // around it, and its item conditions read the enclosing item's
          // captures from the frame (engine §4).
          ...(this.itemNames.size ? {contextual: true} : {}),
          ...(items.length ? {itemAlternative: alternative, itemNames: items,
            itemConditions: admittedConditions(alternative.clauses.conditions, alternative).filter((condition) => capturesMentioned(condition).some((name) => items.includes(name)))} : {}),
        });
        if (part) this.partProductions.push({ production: added, part, rule, alternative });
      }
      const children = this.usedHelpers(bodies);
      for (let index = children.length - 1; index >= 0; index--) stack.push(children[index]);
    }
  }

  /**
   * @param {StitchedRule} rule
   * @param {StitchedAlternative} alternative
   * @param {SequenceItem[]} sequence
   */
  addRuleProduction(rule, alternative, sequence) {
    this.structural.push({ lhs: rule.name, rhs: sequence.map((item) => item.symbol), erased:alternative.clauses.erased });
    /** @type {import("./types.js").Capture[]} */
    const captures = [];
    sequence.forEach((item, index) => {
      if (item.capture) captures.push({ name: item.capture, index,...(item.captureTerminal?{terminal:true}:{}) });
    });
    const compounds = compoundCaptures(sequence, captures);
    const lateClose50 = bindLateCloses(alternative,captures,compounds,false);
    // `$`, the whole constituent, is a capture every production has.
    const names = new Set(["", ...captures.map((capture) => capture.name), ...compounds.map(compound => compound.name)]);
    const clauses = alternative.clauses;
    // The clauses simplified for this production: presence tests and the
    // guards over them decided (engine §3.6).
    /** @type {(name: string) => boolean} */
    const has = (name) => names.has(name);
    for (const compound of compounds) {
      if (compound.tags) compound.tags = simplifyFor(prepareClause(/** @type {any} */ (compound.tags)), has, names) ?? undefined;
      const status = /** @type {any} */ (compound).status50;
      if (status) /** @type {any} */ (compound).status50 = simplifyFor(prepareClause(status), has, names) ?? undefined;
    }
    // The union of the alternative's own tags and the rule's (engine §3.7);
    // the reader has made sure neither uses a capture this production lacks.
    // Each clause is prepared once for all productions, so that one costs
    // its own captures and output, not every part of the clause.
    const alternativeTags = alternative.tags === undefined ? null : simplifyFor(prepareClause(alternative.tags), has, names);
    const definitionTags = clauses.tags === undefined ? null : simplifyFor(prepareClause(clauses.tags), has, names);
    const written = [definitionTags, alternativeTags].filter((term) => term !== null);
    /** @type {Term | null} */
    let tags = written.length === 0 ? null : written.length === 1 ? written[0] : { union: written };
    const logical = logicalOf(sequence);
    const inherited = inheritedIndex(logical);
    if (!tags && inherited !== null && !clauses.noSoleCopy50) {
      // A production with one symbol has that symbol's tags (engine §3.7),
      // whether or not the author captured it.
      let child = captures.find(capture => capture.index === inherited);
      if (!child) {
        child = {name:"\u0000child",index:inherited};
        captures.push(child);
        names.add(child.name);
        // The search for a captured part needs the captures in input order.
        if (compounds.length) captures.sort((left, right) => left.index - right.index);
      }
      tags = {method:"tags",receiver:{capture:child.name},args:[]};
    }
    // Each capture's position, looked up once for every variable of every
    // condition.
    /** @type {Map<string, number>} */
    const positionOf = new Map();
    for (const capture of captures) if (!positionOf.has(capture.name)) positionOf.set(capture.name, capture.index);
    // A compound binding is ready once the item passes its operand.
    for (const compound of compounds) if (!positionOf.has(compound.name)) positionOf.set(compound.name, compound.to - 1);
    /** @type {import("./types.js").ReadyCondition[]} */
    const conditions = [];
    // The conditions not true for this production, in order (engine §3.6).
    const privateNames = new Set();
    const seen = new Set();
    const pending = this.grammar.ranked.groups.length ? this.usedHelpers([sequence]) : [];
    while (pending.length) {
      const name = /** @type {string} */ (pending.pop());
      if (seen.has(name)) continue;
      seen.add(name);
      const expr = this.helperExpressions.get(name);
      const group = expr && this.grammar.ranked.byExpression.get(expr);
      if (group) for (const capture of group.captures) privateNames.add(capture);
      for (const child of this.usedHelpers(/** @type {SequenceItem[][]} */ (this.helperBodies.get(name)))) pending.push(child);
    }
    let commonConditions = clauses.conditions;
    if (privateNames.size) {
      let cached = this.commonConditions.get(alternative);
      if (!cached) this.commonConditions.set(alternative, cached = new Map());
      const key = JSON.stringify([...privateNames].sort());
      let common = cached.get(key);
      if (!common) {
        common = clauses.conditions.filter(c => ![...rankedCaptureReads(c)].some(n => privateNames.has(n)));
        cached.set(key, common);
      }
      commonConditions = common;
    }
    // A shared clause of format 50 runs on the alternatives that admit it
    // (format50/bridge.js, clauseUnits).
    commonConditions = admittedConditions(commonConditions, alternative);
    // An item condition attaches to the helper of its braces (engine §3.6).
    if (this.itemNames.size) commonConditions = commonConditions.filter((c) => !capturesMentioned(c).some((name) => this.itemNames.has(name)));
    /** @type {any[]} */
    const origins = [];
    for (const [index, condition] of partsFor(prepareConditions(commonConditions), has, names, origins).entries()) {
      // A condition false for this production removes it.
      if (condition === DOM_FALSE) return;
      const variables = conditionVariables(condition);
      if (!variables.every((name) => names.has(name))) continue;
      // A condition is ready once its last capture is read, and one that
      // reads `$` once the constituent is complete (engine §4). A binding
      // test of a capture that the production declares stays in the
      // condition of format 50, so the condition waits for that capture
      // before a later part runs (docs/engine.md, "3.6 Clauses").
      const tested = BODY_MARKS50.has(alternative.expr) ? [...bindingTests50(origins[index])].filter(name => names.has(name)) : [];
      let readyAt = -1;
      for (const name of [...variables, ...tested]) {
        readyAt = Math.max(readyAt, name === "" ? sequence.length - 1 : /** @type {number} */ (positionOf.get(name)));
      }
      conditions.push({ condition, readyAt });
    }
    let emit = clauses.emit || null;
    if (emit) {
      // An item whose carrier the production lacks is dropped, and so is
      // each attachment capture it lacks (engine §3.6); the reader has made
      // sure the tags of those left use none.
      const items = emit.items;
      emit = {
        items: presentItems(items, has, names).map((index) => items[index])
          .map((item) => {
            /** @type {import("./types.js").EmitItem} */
            const kept = item.tags ? { ...item, tags: simplifyFor(prepareClause(item.tags), has, names) } : { ...item };
            const before = (item.before ?? []).filter(has);
            const after = (item.after ?? []).filter(has);
            if (before.length) kept.before = before;
            else delete kept.before;
            if (after.length) kept.after = after;
            else delete kept.after;
            return kept;
          }),
      };
    }
    const fields = {
      lhs: rule.name,
      rhs: sequence.map((item) => item.symbol),
      logical,
      helper: false,
      owner: rule.name,
      elided: null,
      elidedTest: null,
      captures,
      ...(lateClose50 && {lateClose50}),
      ...(compounds.length ? { compounds, ...compoundPieces(compounds) } : {}),
      conditions,
      tags,
      writtenTags: written,
      emit,
      erased: clauses.erased,
      ...(this.grammar.format50 && clauses.erased && { emptyExport: true }),
      ...(clauses.silent && { silent: true }),
      value: alternative.value ?? clauses.value,
      image: alternative.image ?? clauses.image,
      error:clauses.error, warning:clauses.warning, suppressWarnings:clauses.suppressWarnings,
    };
    // A route of format 50 that binds a name twice, or that breaks the
    // primary rule, fails where recognition completes it. So does an error
    // production that completes at zero width (engine §3.5, §3.6). The
    // format 50 bridge marks each body that it lowers.
    const routes = BODY_MARKS50.get(alternative.expr)?.routes;
    if (routes) {
      const extra = /** @type {any} */ (fields);
      const fault = this.routeFault50(sequence, [], routes);
      if (fault) extra.routeFault50 = fault;
      if (clauses.error) extra.emptyError50 = new GencmuError("grammar", `an error production of ${rule.name} can match no tokens`, alternative.at);
    }
    let variants;
    // A neighbour guard of format 50 fails where recognition reaches it
    // (engine §3.7). A guard that is not one atom on $ fails where its
    // production completes. A consequent that is not a closed key set fails
    // in each variant where its guard holds. So does a production with
    // more variants than the limit.
    const own50 = BODY_MARKS50.has(alternative.expr);
    const formProblem = own50 ? neighbourGuardFormProblem(tags) : null;
    if (formProblem) {
      // The bridge gives the fault at the written guard (bridge.js,
      // neighbourGuardFault).
      const at = /** @type {[number, number]} */ ([alternative.at.line ?? 0, alternative.at.column ?? 0]);
      /** @type {any} */ (fields).guardFault50 = BODY_MARKS50.get(alternative.expr)?.guardFault ?? this.grammar.documentError(alternative.document, at, formProblem.problem);
      variants = [{ tags: { emptySet: true }, conditions: [] }];
    } else {
      try {
        variants = guardedTagVariants(tags, own50 ? { nonliteral: guarded => this.guardFailure50(alternative, guarded) } : {});
      } catch (error) {
        // Only the written limits of the builder are grammar errors.
        if (!(error instanceof Error) || error.constructor !== Error) throw error;
        const fault = this.grammar.documentError(alternative.document,[alternative.at.line ?? 0,alternative.at.column ?? 0],error.message);
        if (!own50) throw fault;
        /** @type {any} */ (fields).guardFault50 = fault;
        variants = [{ tags: { emptySet: true }, conditions: [] }];
      }
    }
    const sourceId=this.productions.length;
    const part = routes ? this.itemParts.get(sequence) : undefined;
    for (const variant of variants) {
      const extra=[...this.spliceConditions50(sequence),...variant.conditions.map(condition=>({condition,readyAt:sequence.length-1}))];
      const added = this.addProduction({...fields,tags:variant.tags,conditions:[...conditions,...extra],guardConditions:extra,sourceId});
      if (part) this.partProductions.push({ production: added, part, rule, alternative });
    }
  }

  /**
   * The term of a neighbour guard of format 50 whose consequent is not a
   * literal tag set. It fails where recognition reads it, in a variant where
   * the guard holds (engine §3.7).
   * @param {any} alternative
   * @param {any} guarded the guarded part of the tag term
   */
  guardFailure50(alternative, guarded) {
    const at = WRITTEN_AT50.get(guarded.then) ?? WRITTEN_AT50.get(guarded.if) ?? [alternative.at.line ?? 0, alternative.at.column ?? 0];
    const name = `guard50:${alternative.document}#${at[0]}:${at[1]}`;
    this.guardFailures50.set(name, this.grammar.documentError(alternative.document, at, "a neighbour tag guard requires a literal tag set"));
    return { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] };
  }

  /**
   * The failure of a format 50 splice, which fails where recognition enters
   * it (docs/engine.md, "Load and specialization"). A splice of a name that
   * a pattern or a neighbour target of the stage names fails. Where a
   * pattern of the stage failed, the names it gives are not known, and the
   * splice of another name refuses. The failure is a condition of the
   * production, ready where its dot reaches the splice (spliceConditions50).
   * @param {string} target
   * @param {any} expr the written splice
   * @param {Where} where
   * @returns {any} the failing condition, or null
   */
  spliceFault50(target, expr, where) {
    if (!this.grammar.format50) return null;
    const conflict = this.grammar.spliceConflicts50?.has(target);
    if (!conflict && !this.grammar.patternUncertain50 && !this.grammar.possibleSpliceConflicts50.has(target)) return null;
    const at = /** @type {[number, number]} */ (recipeLocations.get(expr) ?? expr.at ?? [where.alternative.at.line ?? 0, where.alternative.at.column ?? 0]);
    const site = { document: where.alternative.document, line: at[0], column: at[1] };
    const error = conflict
      ? new GencmuError("grammar", `a splice of ${target} conflicts with a pattern or neighbour target`, site)
      : refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet decide whether a failed pattern names ${target}, which this splice splices`, site));
    const name = `splice50:${this.guardFailures50.size}`;
    ENTRY_FAULTS50.add(error);
    this.guardFailures50.set(name, error);
    return { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] };
  }

  /**
   * The conditions of the splices of a sequence that fail where recognition
   * enters them (spliceFault50).
   * @param {SequenceItem[]} sequence
   * @returns {import("./types.js").ReadyCondition[]}
   */
  spliceConditions50(sequence) {
    /** @type {import("./types.js").ReadyCondition[]} */
    const found = [];
    sequence.forEach((item, index) => {
      const fault = /** @type {any} */ (item).spliceFault50;
      if (fault) found.push({ condition: fault, readyAt: index - 1 });
    });
    return found;
  }

  /**
   * The fault of one route of format 50: a name that two binders bind, or a
   * number of primaries other than one where the alternative has a primary
   * (engine §3.5, §3.7). A binder inside a helper of the route counts where
   * the helper can bind it. A compound binding around the helper leaves the
   * check to the productions of the helper, which know the visit. In a
   * production of a repetition, the helper itself stands for the earlier
   * visits, which fill a list.
   * @param {SequenceItem[]} sequence
   * @param {any[]} enclosing the compound bindings around a helper
   * @param {{primary: boolean, site: any} | undefined} routes
   * @param {string} [self] the helper of the production
   * @returns {GencmuError | null}
   */
  routeFault50(sequence, enclosing, routes, self) {
    /** @type {{name: string, from: number, to: number, site: any, compound?: boolean}[]} */
    const binders = [];
    for (const record of enclosing) if (record.site50) binders.push({ name: record.name, from: -1, to: Infinity, site: record.site50, compound: true });
    const compounds = /** @type {any[]} */ (compoundsOf(sequence));
    for (const range of compounds) if (range.site50) binders.push({ name: range.name, from: range.from, to: range.to, site: range.site50, compound: true });
    sequence.forEach((item, index) => {
      if (item.capture !== undefined && item.marks50?.site) binders.push({ name: item.capture, from: index, to: index + 1, site: item.marks50.site });
      if (item.symbol.terminal || item.symbol.name === self || !this.helperBodies.has(item.symbol.name)) return;
      // The binders of one helper stand on its separate visits or routes,
      // so the helper counts each name once. A capture that the position
      // forwards from its helper is that binder.
      const names = new Set(item.capture !== undefined ? [item.capture] : []);
      for (const binder of this.helperBindersOf(item.symbol.name)) {
        if (names.has(binder.name)) continue;
        names.add(binder.name);
        if (binders.some(other => other.compound && other.name === binder.name && other.from <= index && index < other.to)) continue;
        binders.push({ name: binder.name, from: index, to: index + 1, site: binder.site });
      }
    });
    // An outer binder comes before the binders inside it.
    const ordered = binders.map((binder, index) => ({ binder, index }))
      .sort((left, right) => left.binder.from - right.binder.from || right.binder.to - left.binder.to || left.index - right.index)
      .map(entry => entry.binder);
    for (let later = 1; later < ordered.length; later++) {
      const second = ordered[later];
      const first = ordered.slice(0, later).find(binder => binder.name === second.name);
      if (!first) continue;
      // A compound binding around the other binder reports at the inner
      // binder, as the written rule does.
      const nested = first.compound && first.from <= second.from && second.to <= first.to;
      return new GencmuError("grammar", nested ? "a route binds a capture twice" : `a route binds $${second.name} twice`, second.site);
    }
    if (routes?.primary) {
      const marks = [...compounds.filter(range => range.primary50).map(range => ({ from: range.from, site: range.primary50 })),
        ...sequence.flatMap((item, index) => item.marks50?.primary ? [{ from: index, site: item.marks50.primary }] : [])]
        .sort((left, right) => left.from - right.from);
      if (marks.length > 1) return new GencmuError("grammar", "a route has more than one primary", marks[1].site);
      if (marks.length === 0) return new GencmuError("grammar", "each route must have one primary or every route must have none", routes.site);
    }
    return null;
  }

  /**
   * The binders that some production of a helper binds, through the
   * helpers that it uses.
   * @param {string} name
   * @returns {{name: string, site: any}[]}
   */
  helperBindersOf(name) {
    const known = this.helperBinders.get(name);
    if (known) return known;
    /** @type {{name: string, site: any}[]} */
    const found = [];
    this.helperBinders.set(name, found);
    for (const sequence of this.helperBodies.get(name) ?? []) {
      for (const range of /** @type {any[]} */ (compoundsOf(sequence))) if (range.site50) found.push({ name: range.name, site: range.site50 });
      for (const item of sequence) {
        if (item.capture !== undefined && item.marks50?.site) found.push({ name: item.capture, site: item.marks50.site });
        if (!item.symbol.terminal && this.helperBodies.has(item.symbol.name) && item.symbol.name !== name) for (const binder of this.helperBindersOf(item.symbol.name)) found.push(binder);
      }
    }
    return found;
  }

  /**
   * The sequences of symbols an expression expands to.
   * @param {Expr} expr
   * @param {Where} where
   * @returns {SequenceItem[][]}
   */
  expand(expr, where) {
    if ("marker" in expr) {
      const name = this.helper(where, () => [[]], null);
      this.positionMarkers.set(name,expr.marker);
      return [[{symbol:{name,terminal:false}}]];
    }
    if ("seq" in expr) {
      // The internal form of a compound capture of format 50 (engine §3.5):
      // its operand and a capture of the empty expression, which binds the
      // name on each visit. Only the operand expands, and its sequences
      // carry the range of the capture.
      const compound = /** @type {any} */ (expr).compound50;
      if (compound) {
        this.compoundStack.push(compound);
        let sequences;
        try {
          sequences = this.expand(expr.seq[0], where);
        } finally {
          this.compoundStack.pop();
        }
        for (const sequence of sequences) compoundSequence(sequence, compound);
        return sequences;
      }
      return this.expandSequence(expr.seq, where);
    }
    if ("choice" in expr) return expr.choice.flatMap((item) => this.expand(item, where));
    if ("ranked" in expr) {
      const group = /** @type {import("./ranked.js").RankedGroup} */ (this.grammar.ranked.byExpression.get(expr));
      if (!this.rankedHelpers.has(group.helper)) {
        this.rankedHelpers.add(group.helper);
        this.helperCompounds.set(group.helper, [...this.compoundStack]);
        this.helperExpressions.set(group.helper,expr);
        where.pending.push({name:group.helper,elided:null,elidedTest:null,build:context => expr.ranked.flatMap((option,index) => this.expand(option,context).map(sequence => {
          this.rankedSequences.set(sequence,{group,option:index});return sequence;
        }))});
      }
      return [[{symbol:{name:group.helper,terminal:false}}]];
    }
    if ("and" in expr) {
      const parts = expr.and.map((item) => this.expand(item, where));
      /** @type {SequenceItem[][]} */
      const result = [];
      for (let mask = 1; mask < 1 << parts.length; mask++) {
        /** @type {SequenceItem[][]} */
        let sequences = [[]];
        parts.forEach((part, index) => {
          if (mask & (1 << index)) sequences = extendAll(sequences, part);
        });
        for (const sequence of sequences) result.push(sequence);
      }
      return result;
    }
    if ("optional" in expr) {
      const inner = expr.optional;
      if (expr.elidable && "capture" in inner) {
        const elided=this.elidedTerminal(inner.expr,where,expr.default);
        this.helperExpression=expr;
        const name=this.helper(where,context=>[[],...this.expand(inner,context)],elided);
        return [
          [{symbol:{name,terminal:false,optionalRoute:"empty"}}],
          [{symbol:{name,terminal:false,optionalRoute:"written"},capture:inner.capture,captureTerminal:true,...(BODY_MARKS50.has(inner) ? {marks50:BODY_MARKS50.get(inner)} : {})}],
        ];
      }
      // A plain optional that holds a capture expands in place, as (ε | x)
      // would: first the empty sequence, then each expansion of x
      // (engine §3.2).
      if (expr.elidable !== true && holdsCapture(inner)) {
        const routes = [/** @type {SequenceItem[]} */ ([]),...this.expand(inner,where)];
        for (const route of routes) optionalLogical(route,expr);
        return routes;
      }
      if (expr.elidable !== true && this.grammar.ranked.groups.length && holdsCapture(inner, true)) {
        // Keep one helper symbol for tag arity, but give each route its own
        // helper. Its reachable ranked groups then determine known absence.
        return [[], ...this.expand(inner, where)].map(sequence => {
          this.helperExpression = expr;
          const name = this.helper(where, () => [sequence], null);
          return [{symbol:{name,terminal:false}}];
        });
      }
      // Any other optional is a helper, and a marked one is elidable, with
      // the terminal that its marker names
      // (engine §3.8).
      const elided = expr.elidable === true ? this.elidedTerminal(inner, where, expr.default) : null;
      this.helperExpression = expr;
      const name = this.helper(where, (context) => [/** @type {SequenceItem[]} */ ([]), ...this.expand(inner, context)], elided);
      return [[{ symbol: { name, terminal: false } }]];
    }
    if ("repeat" in expr) {
      // Flat braces are a helper, `h → x | h s x`, its base productions
      // first; the places inside the item come before those inside the
      // separator (engine §3.2).
      const item = expr.repeat;
      const separator = expr.separator;
      this.helperExpression = expr;
      const name = this.helper(where, (context) => {
        const items = this.expand(item, context);
        this.braceItems.push({ items, rule: context.rule, alternative: context.alternative });
        const separators = separator === undefined ? [[]] : this.expand(separator, context);
        /** @type {SequenceItem[]} */
        const self = [{ symbol: { name, terminal: false } }];
        const prefixes = product([self], separators);
        const recursive = product(prefixes, items);
        for (const item of items) this.itemParts.set(item, { item, from: 0 });
        recursive.forEach((sequence, index) => this.itemParts.set(sequence, { item: items[index % items.length], from: prefixes[Math.floor(index / items.length)].length }));
        return [...items, ...recursive];
      }, null);
      return [[{ symbol: { name, terminal: false } }]];
    }
    if ("empty" in expr) return [[]];
    if ("test" in expr) {
      // A tested symbol lowers to its symbol with the test, and adds no
      // helper (engine §3).
      const inner = this.expand(expr.expr, where);
      const test = this.grammar.symbolTest(expr, where.rule.document, where.rule.at);
      const at = this.grammar.format50 ? WRITTEN_AT50.get(expr) : undefined;
      const unitSite50 = at ? {document:where.rule.document,line:at[0],column:at[1]} : undefined;
      const innerAt = this.grammar.format50 ? WRITTEN_AT50.get(expr.expr) : undefined;
      const unitUseSite50 = innerAt && {document:where.rule.document,line:innerAt[0],column:innerAt[1]};
      return [[{ symbol: { ...inner[0][0].symbol, test, ...(unitSite50 && {unitSite50}), ...(unitUseSite50 && {unitUseSite50}) } }]];
    }
    if ("splice" in expr) {
      if (!("ref" in expr.splice)) throw loweringError(where.alternative.at,"a splice requires a resolved rule reference");
      const target=expr.splice.ref;
      let name=this.spliceNames.get(target);
      if (name===undefined) {name="\u0000splice:"+target;this.spliceNames.set(target,name);}
      const fault=this.spliceFault50(target,expr,where);
      const flow50 = TEMPLATE_FLOW50.get(expr.splice);
      const call = RANGE_ORIGINS50.get(expr.splice);
      const pendingCall50 = this.grammar.pending50?.get(target);
      return [[{symbol:{name,terminal:false,...(call && {callSites50: call}),...(flow50 && {flow50, pendingCall50})},...(fault ? /** @type {any} */ ({spliceFault50:fault}) : {})}]];
    }
    // A pending reference of format 50 fails where the dot reaches it, and
    // it has no production (Grammar, pending50).
    const waiting = "ref" in expr ? this.grammar.pending50?.get(expr.ref) : undefined;
    if (waiting && "ref" in expr) {
      const flow50 = TEMPLATE_FLOW50.get(expr);
      const call = RANGE_ORIGINS50.get(expr);
      const sites = call && { callSites50: call };
      if (flow50) return [[{ symbol: { name: expr.ref, terminal: false, ...sites, flow50, pendingCall50: waiting } }]];
      const name = `pending50:${this.guardFailures50.size}`;
      ENTRY_FAULTS50.add(waiting);
      this.guardFailures50.set(name, waiting);
      return [[/** @type {any} */ ({ symbol: { name: expr.ref, terminal: false, ...sites }, spliceFault50: { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] } })]];
    }
    if ("ref" in expr) {
      const call = RANGE_ORIGINS50.get(expr);
      const flow50 = TEMPLATE_FLOW50.get(expr);
      return [[{ symbol: { name: expr.ref, terminal: isTerminalName(expr.ref), ...(call && { callSites50: call }), ...(flow50 && {flow50}) } }]];
    }
    // A range or a property is a terminal whose name is its written form,
    // and which matches by its characters rather than by a tag (engine §4).
    // A literal or range that reads a format 50 constant whose value failed
    // for the invocation reads any token, and raises the failure there.
    /** @param {() => any} read */
    const closed = read => {
      try {
        return read();
      } catch (error) {
        const failed = this.grammar.failedConstant50(error);
        if (failed === null) throw error;
        return { failed: error };
      }
    };
    /** @param {GencmuError} error */
    const failing = error => [[{ symbol: { name: "_", terminal: true, wildcard: /** @type {true} */ (true), scanFailure50: error } }]];
    if ("literal" in expr) {
      const value = /** @type {any} */ (closed(() => this.grammar.evaluateClosed(where.rule.document, expr.literal, [where.rule.at.line ?? 0, where.rule.at.column ?? 0])));
      if (value.failed !== undefined) return failing(value.failed);
      return [[{ symbol: { name: stringName(value.string, this.grammar.unicode), terminal: true, literal: value.string } }]];
    }
    if ("wildcard" in expr) return [[{ symbol: { name: "_", terminal: true, wildcard: true } }]];
    if ("range" in expr) {
      const at = /** @type {[number, number]} */ ([where.alternative.at.line ?? 0, where.alternative.at.column ?? 0]);
      const read = /** @type {any} */ (closed(() => expr.range.map(end => this.grammar.evaluateClosed(where.alternative.document, end, at))));
      if (read.failed !== undefined) return failing(read.failed);
      const values = /** @type {TermValue[]} */ (read);
      if (this.grammar.format50) {
        try {
          this.grammar.checkRangeValues(expr.range, values, where.alternative.document, at);
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          return failing(error);
        }
      }
      const strings = values.map(value => /** @type {{string: string}} */ (value).string);
      const characters = { from: /** @type {number} */ (strings[0].codePointAt(0)), to: /** @type {number} */ (strings[1].codePointAt(0)) };
      const name = strings.map(value => stringName(value, this.grammar.unicode)).join("..");
      return [[{ symbol: { name, terminal: true, characters } }]];
    }
    if ("capture" in expr) {
      const inner = this.expand(expr.expr, where);
      const marks = BODY_MARKS50.get(expr);
      return [[{ symbol: inner[0][0].symbol, capture: expr.capture, ...(marks ? { marks50: marks } : {}) }]];
    }
    throw loweringError(where.alternative.at, `an unknown expression in ${where.rule.name}`);
  }

  /**
   * @param {Expr[]} items
   * @param {Where} where
   * @returns {SequenceItem[][]}
   */
  expandSequence(items, where) {
    /** @type {SequenceItem[][]} */
    let sequences = [[]];
    for (const item of items) {
      sequences = extendAll(sequences, this.expand(item, where));
      // A capturing optional doubles the routes of its body. A body of
      // format 50 with more routes than the limit refuses where it lowers,
      // so that its work stays finite (docs/engine.md, "Load and specialization").
      if (sequences.length > ROUTE_LIMIT50 && BODY_MARKS50.has(where.alternative.expr)) {
        const at = where.alternative.at;
        throw refusal(this.grammar.documentError(where.alternative.document, [at?.line ?? 0, at?.column ?? 0],
          `the format 50 recognizer cannot yet expand a body into more than ${ROUTE_LIMIT50} routes`));
      }
    }
    return sequences;
  }

  /**
   * Names a helper rule, to be lowered when the alternative is done.
   * @param {Where} where
   * @param {(where: Where) => SequenceItem[][]} build
   * @param {{terminal: string, test: SymbolTest | null, value?:string, family?:string, fault50?: GencmuError} | null} elided
   * @returns {string}
   */
  helper(where, build, elided) {
    const name = `${where.rule.name}·${this.helperCount++}`;
    this.helperCompounds.set(name, [...this.compoundStack]);
    if (this.grammar.ranked.groups.length && this.helperExpression) this.helperExpressions.set(name, this.helperExpression);
    where.pending.push({ name, build, elided: elided ? elided.terminal : null, elidedTest: elided ? elided.test : null, elidedValue:elided?.value, ...(elided?.family && {elidedFamily50:elided.family}),
      ...(elided?.fault50 ? { elidedFault50: elided.fault50 } : {}) });
    return name;
  }

  /**
   * The terminal of an elidable optional, the first item of its content,
   * and its complete symbol predicate (engine §3.8, §12).
   * @param {Expr} expr
   * @param {Where} where
   * @param {import("./types.js").Term} [defaultValue]
   * @returns {{terminal: string, test: SymbolTest | null, value?:string, family?:string, fault50?: GencmuError}}
   */
  elidedTerminal(expr, where, defaultValue) {
    const first = "capture" in expr ? expr.expr : "seq" in expr ? expr.seq[0] : expr;
    const tested = "test" in first ? first : null;
    let head = first;
    while ("test" in head) head = head.expr;
    let name = tagName(head);
    if (name === undefined) throw loweringError(where.alternative.at, `an elidable optional in ${where.rule.name} does not begin with its terminator`);
    const test = tested ? this.grammar.symbolTest(tested, where.rule.document, where.rule.at) : null;
    let family;
    if (test && this.grammar.unitTargets50.has(name)) {
      const selector = unitSelector(name, test);
      if (selector) {
        family = name;
        name = selector.key;
      }
    }
    /** @type {any} */
    let resolved;
    /** @type {GencmuError | undefined} */
    let fault50;
    try {
      resolved = defaultValue === undefined ? undefined : this.grammar.evaluateClosed(where.rule.document, defaultValue, recipeLocations.get(defaultValue) ?? [0,0]);
      if (resolved !== undefined && !("string" in resolved)) throw loweringError(where.rule.at, "a default requires one string");
    } catch (error) {
      // A format 50 default fails where an omission takes it (below).
      if (!(error instanceof GencmuError) || !this.grammar.format50) throw error;
      fault50 = error;
      resolved = undefined;
    }
    const value = resolved && "string" in resolved ? resolved.string : test?.op === "=" ? test.value : undefined;
    if (defaultValue !== undefined && !fault50) {
      /** @type {(t:SymbolTest|null)=>boolean} */
      const holds = (t) => !t || (!t.inner || holds(t.inner)) && (t.op === "tags" ? [...t.positive ?? []].every(tag => tag === name) && !t.negative?.has(name) : (value === t.value) === (t.op === "="));
      if (!holds(test)) {
        const at = recipeLocations.get(defaultValue) ?? /** @type {any} */ (defaultValue).at;
        const error = new GencmuError("grammar", "a default fails its head test", {...where.alternative.at, document:where.alternative.document,...(at ? {line:at[0],column:at[1]} : {})});
        // In format 50 the default fails where an omission takes it, as a
        // fault of the empty production of the optional (earley.js, add).
        if (!this.grammar.format50) throw error;
        fault50 = error;
      }
    }
    return { terminal: name, test, value, family, ...(fault50 ? { fault50 } : {}) };
  }
}

/**
 * The resolved conditions of a statement, which keep the marks of the
 * written ones, each by its place in the list (methods.js, BODY_MARKS50).
 * @param {any[]} written
 * @param {any[]} resolved
 * @returns {any[]}
 */
function keepMarks50(written, resolved) {
  if (!Array.isArray(written) || !Array.isArray(resolved) || written.length !== resolved.length) return resolved;
  written.forEach((condition, index) => {
    const marks = condition && typeof condition === "object" ? BODY_MARKS50.get(condition) : undefined;
    if (marks && resolved[index] && typeof resolved[index] === "object") BODY_MARKS50.set(resolved[index], marks);
  });
  return resolved;
}

/** @type {WeakMap<object, WeakMap<object, any[]>>} */
const admitted = new WeakMap();

/**
 * The shared clauses of format 50 that an alternative admits, the same
 * array for each production of the alternative. A clause with no mark of
 * units runs on every alternative.
 * @param {any[]} conditions
 * @param {any} alternative
 * @returns {any[]}
 */
function admittedConditions(conditions, alternative) {
  const unit = BODY_MARKS50.get(alternative.expr)?.routes?.unit;
  if (!unit || !conditions.some(condition => BODY_MARKS50.get(condition)?.units)) return conditions;
  let byUnit = admitted.get(conditions);
  if (!byUnit) admitted.set(conditions, byUnit = new WeakMap());
  let found = byUnit.get(unit);
  if (!found) byUnit.set(unit, found = conditions.filter(condition => BODY_MARKS50.get(condition)?.units?.has(unit) ?? true));
  return found;
}

/**
 * Resolve publication demands against this route's binding positions.
 * A compound retains each edge of its own visit, including empty reads.
 * @param {StitchedAlternative} alternative
 * @param {import("./types.js").Capture[]} captures
 * @param {{name:string,from:number,to:number}[]} compounds
 * @param {boolean} helper
 */
function bindLateCloses(alternative,captures,compounds,helper) {
  const requests = /** @type {any} */ (alternative).lateClose50;
  if (!requests?.length) return undefined;
  const parts = new Set();
  let whole = false;
  /** @type {any[]} */
  const uses = [];
  for (const use of requests) {
    if (use.name === null || use.name === "") {
      if (!helper) {
        uses.push(use);
        whole ||= use.name === "";
      }
      continue;
    }
    let found = false;
    for (const capture of captures) if (capture.name === use.name) {
      parts.add(capture.index);
      found = true;
    }
    for (const compound of compounds) if (compound.name === use.name) {
      found = true;
      for (let index = compound.from; index < compound.to; index++) {
        parts.add(index);
      }
    }
    if (found) uses.push(use);
  }
  if (!uses.length) return undefined;
  return {whole,parts,uses};
}

/**
 * The compound captures of format 50 over a sequence (engine §3.5), each
 * with the captures whose ends give its boundaries: the item before its
 * operand, where one stands, and the last item of its operand. A position
 * that no capture names gets an internal one.
 * @param {SequenceItem[]} sequence
 * @param {import("./types.js").Capture[]} captures changed
 * @returns {{name:string,from:number,to:number,tags?:object,startCapture?:string,endCapture?:string}[]}
 */
function compoundCaptures(sequence, captures) {
  const ranges = compoundsOf(sequence);
  if (!ranges.length) return [];
  /** @param {number} index */
  const at = index => {
    let capture = captures.find(item => item.index === index);
    if (!capture) {
      capture = { name: `\u0000at:${index}`, index };
      captures.push(capture);
    }
    return capture.name;
  };
  // A compound binding that a pattern reads has a capture at each position
  // of its operand, which keeps what the position adds to its structure.
  // One whose value an early read reaches has one too, which keeps the
  // value status of the child there.
  const compounds = ranges.map(range => ({ ...range, ...(range.from > 0 ? { startCapture: at(range.from - 1) } : {}),
    ...(range.to > range.from ? { endCapture: at(range.to - 1) } : {}),
    ...(range.structural ? { pieces: Array.from({ length: range.to - range.from }, (_, offset) => at(range.from + offset)) } : {}),
    ...(/** @type {any} */ (range).status50 ? { values: Array.from({ length: range.to - range.from }, (_, offset) => at(range.from + offset)) } : {}) }));
  // The search for a captured part needs the captures in input order.
  captures.sort((left, right) => left.index - right.index);
  return compounds;
}

/**
 * The positions whose captures keep their structural piece, for the
 * compound bindings that a pattern reads, and those that keep the value
 * status of their child, for the compound bindings whose value an early
 * read reaches.
 * @param {{from: number, to: number, pieces?: string[], values?: string[]}[]} compounds
 * @returns {{compoundPieces?: Set<number>, compoundValues?: Set<number>}}
 */
function compoundPieces(compounds) {
  /** @type {Set<number>} */
  const positions = new Set();
  /** @type {Set<number>} */
  const values = new Set();
  for (const compound of compounds) {
    if (compound.pieces) for (let index = compound.from; index < compound.to; index++) positions.add(index);
    if (compound.values) for (let index = compound.from; index < compound.to; index++) values.add(index);
  }
  return { ...(positions.size ? { compoundPieces: positions } : {}), ...(values.size ? { compoundValues: values } : {}) };
}

/**
 * The status term of a compound binding of an expression that joins the
 * values of its children, whose value an early read reaches.
 * @param {any} node
 * @returns {any}
 */
function compoundJoin(node) {
  if (!node || typeof node !== "object") return undefined;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = compoundJoin(item);
      if (found) return found;
    }
    return undefined;
  }
  if (node.compound50?.join50) return node.compound50.join50;
  for (const [key, value] of Object.entries(node)) {
    if (key === "at" || key === "compound50" || !value || typeof value !== "object") continue;
    const found = compoundJoin(value);
    if (found) return found;
  }
  return undefined;
}

/**
 * @param {SequenceItem[][]} left
 * @param {SequenceItem[][]} right
 * @returns {SequenceItem[][]}
 */
function product(left, right) {
  /** @type {SequenceItem[][]} */
  const result = [];
  for (const a of left) {
    for (const b of right) {
      // Each symbol copied counts before it is copied.
      /** @type {SequenceItem[]} */
      const sequence = [];
      for (const part of [a, b]) {
        for (const item of part) {
          if (hooks.work) countWork(hooks.work, "lowering");
          sequence.push(item);
        }
      }
      joinedLogical(sequence,logicalOf(a),logicalOf(b),a.length);
      joinedCompounds(sequence,compoundsOf(a),compoundsOf(b),a.length);
      result.push(sequence);
    }
  }
  return result;
}

/** The most routes that one body of format 50 expands into (expandSequence). */
const ROUTE_LIMIT50 = 1 << 15;

/**
 * The product of sequences that the caller owns with others, made by
 * extending each owned sequence in place where it continues one way. A
 * copy of the growing prefix at each item would cost the square of a
 * sequence's length. A sequence that continues several ways is copied for
 * all but the last.
 * @param {SequenceItem[][]} left owned, and changed
 * @param {SequenceItem[][]} right only read
 * @returns {SequenceItem[][]}
 */
function extendAll(left, right) {
  /** @type {SequenceItem[][]} */
  const result = [];
  for (const a of left) {
    const logical = logicalOf(a);
    const compounds = compoundsOf(a);
    const offset = a.length;
    for (let index = 0; index < right.length; index++) {
      /** @type {SequenceItem[]} */
      let sequence = a;
      if (index < right.length - 1) {
        sequence = [];
        for (const item of a) {
          if (hooks.work) countWork(hooks.work, "lowering");
          sequence.push(item);
        }
      }
      const suffix = logicalOf(right[index]);
      for (const item of right[index]) {
        if (hooks.work) countWork(hooks.work, "lowering");
        sequence.push(item);
      }
      joinedLogical(sequence,logical,suffix,offset,sequence===a);
      joinedCompounds(sequence,compounds,compoundsOf(right[index]),offset);
      result.push(sequence);
    }
  }
  return result;
}

/**
 * An error of the grammar that lowering finds (engine §3). A parse reports
 * it as a result, whose error has no position of its own (docs/output.md),
 * so the message names the document, line and column of the definition
 * that wrote the alternative.
 * @param {ErrorLocation} at
 * @param {string} message
 * @returns {GencmuError}
 */
function loweringError(at, message) {
  return new GencmuError("grammar", `${at.document}:${at.line}:${at.column}: ${message}`, at);
}

/**
 * Whether an expression holds a capture, at any depth (engine §3.5).
 * @param {Expr} expr
 * @param {boolean} [includeRanked]
 * @returns {boolean}
 */
function holdsCapture(expr, includeRanked = false) {
  if ("ranked" in expr && !includeRanked) return false;
  // An item capture binds to the helper of its braces, not to the
  // enclosing production (engine §3.5).
  if ("repeat" in expr) return false;
  if ("capture" in expr) return true;
  return expressionChildren(expr).some(child => holdsCapture(child, includeRanked));
}

/**
 * Whether an expression is a chain, `{... x / s}` or `{x ... / s}`.
 * @param {Expr} expr
 * @returns {expr is {repeat: Expr, separator?: Expr, chain: "left" | "right"}}
 */
function isChain(expr) {
  return "repeat" in expr && expr.chain !== undefined;
}

/**
 * The captures a term or condition names.
 * @param {Term | Condition} term
 * @returns {string[]}
 */
export function termVariables(term) {
  /** @type {string[]} */
  const names = [];
  /** @type {(node: unknown) => void} */
  const visit = (node) => {
    if (!node || typeof node !== "object") return;
    const record = /** @type {Record<string, unknown>} */ (node);
    if (typeof record.capture === "string" && Object.keys(record).length === 1) names.push(record.capture);
    for (const value of clauseChildren(record)) {
      if (Array.isArray(value)) value.forEach(visit);
      else if (value && typeof value === "object") visit(value);
    }
  };
  visit(term);
  return names;
}

/**
 * @param {Condition} condition
 * @returns {string[]}
 */
export function conditionVariables(condition) {
  return termVariables(condition);
}

/**
 * The value status terms of the format 50 bridge in a tag term
 * (methods.js, NATIVE_VALUE_STATUS).
 * @param {any} term
 * @returns {any[]}
 */
function valueStatuses(term) {
  /** @type {any[]} */
  const found = [];
  const stack = [term];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    if (node.method === NATIVE_VALUE_STATUS) {
      found.push(node);
      continue;
    }
    for (const value of Object.values(node)) if (value && typeof value === "object") stack.push(value);
  }
  return found;
}

/** @type {Map<string, Error> | null} the failures of the format 50 constants of the grammar being built */
let constantFailures = null;
/** @type {Set<string> | null} */
let nonPatternConstants = null;

/**
 * Builds a grammar of the format 50 bridge with the failure of each
 * constant whose value failed for the invocation: a build that reads such
 * a constant raises the failure there.
 * @template T
 * @param {Map<string, Error>} failures
 * @param {() => T} build
 * @param {Set<string>} [nonPatterns] concrete constants whose recognizer representation can look like a pattern atom
 * @returns {T}
 */
export function withConstantFailures(failures, build, nonPatterns = undefined) {
  const outer = constantFailures;
  const previousNonPatterns = nonPatternConstants;
  constantFailures = failures.size ? failures : null;
  nonPatternConstants = nonPatterns ?? null;
  try {
    return build();
  } finally {
    constantFailures = outer;
    nonPatternConstants = previousNonPatterns;
  }
}

/** Whether the grammar being built leaves the patterns of ranking to specialization. */
let rankingDeferred = false;

/**
 * Builds the grammar that a format 50 stage stitches at load, whose
 * configured ranking patterns specialization checks on their actual values
 * (docs/engine.md, "Load and specialization").
 * @template T
 * @param {() => T} build
 * @returns {T}
 */
export function withRankingDeferred(build) {
  const outer = rankingDeferred;
  rankingDeferred = true;
  try {
    return build();
  } finally {
    rankingDeferred = outer;
  }
}
