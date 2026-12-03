import { printExpression } from "./print.js";
import { markArgumentSource50, PARAMETER_READERS50, PARAMETER_TRUTHS50 } from "../template-nodes.js";
import { selectedQuerySites } from "../query-forms.js";
import { LateClosePlan, closeOrigins } from "./late-close.js";
// The format 50 loader recognizes a stage with the format 49 recognizer.
// This module lowers one DOM 50 document to the records that the recognizer
// reads. Recognition sees the visible keys of a bag as tags, the certified
// rule values as strings, and the conditions as format 49 conditions. Bags,
// emission and results stay in the format 50 modules.

import { copyPatternLocation, patternDocuments, patternLocations, propertyReaders50, structuralComparisons50 } from "../pattern-shapes.js";
import { GencmuError } from "../errors.js";
import { Evaluator, isPatternSet } from "./evaluate.js";
import { Bag, CLASS_KEY } from "./bag.js";
import { DOM_TRUE, DOM_FALSE, capturesMentioned, isDomConstant, itemCaptureProblem } from "../dom.js";
import { REQUEST_FAILURES50, BODY_MARKS50, NATIVE_ISOLATED, hasEmptyAlternative50, STAGED_STRING50, methodShapeProblem, withWrittenAt50, NATIVE_EARLY_VALUE, NATIVE_ENDPOINT, NATIVE_PREFIX, NATIVE_FAILS, NATIVE_INSTALL, NATIVE_JOIN, NATIVE_VALUE_EQUAL, VALUE_TEST_FAILURES50, VALUE_TEST_READS, NATIVE_KEYS, NATIVE_PAYLOAD, NATIVE_STORED_VALUE, NATIVE_VALUE_STATUS, NATIVE_VISIBLE, PRIVATE_TAG, WRITTEN_FACT, isPrivateTag, keyedRefuseFact, payloadFact, presentFact, privateFact, refuseFact, ruleFaultFact, unreadPayloadFact, NATIVE_VIEW, NATIVE_VIEW_PRESENT, NATIVE_SPAN, NATIVE_ARGUMENT } from "../methods.js";
import { observationRow, OBSERVATIONS } from "./observations.js";
import { recordKind50 } from "./records.js";
import { boundaryLocations } from "../boundary.js";
import { BOUNDARY_METHODS, boundaryAtoms } from "../clause-walk.js";
import { DEFAULT_SITES50 } from "./walk.js";
import { recipeLocations } from "../recipes.js";
import { captureSlots50, conditionApplies50, isCompoundCapture50, rankedOnlyNames, sharedSlots50, typeFaults50, expressionKind50, structuralSelfComparison50 } from "./validate.js";
import { isRefusal, refusal } from "./refusals.js";
import { countWork, hooks } from "../testing.js";
import { addNaturals, compareNaturals, isNumber, minNatural, naturalJSON, naturalOf } from "./naturals.js";
// A condition that never holds, in a form that the recognizer reads in a
// written document.
const NEVER = Object.freeze({ not: { op: "=", left: { string: "" }, right: { string: "" } } });

/**
 * The capture name that marks a primary without a written label. The
 * bridge adds underscores until no capture of the rule has the name.
 */
export const PRIMARY_CAPTURE = "primary_";

/**
 * The captures that stand for the item of a predicate, so that a
 * diagnostic names the item.
 * @type {WeakSet<object>}
 */
const ITEM_CAPTURES = new WeakSet();

export const SYMBOL_KEYS = ["ref", "call", "param", "literal", "range", "wildcard", "splice", "test"];
const SPAN_READS = new Set([
  "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens",
  "isolated", "source-text", "decomposed-source-text",
  "without-elision", "without-elision-except", "followed-by", "preceded-by", "parse", "error-free",
]);

/**
 * A visible key: a capitalized key or an engine key.
 * @param {any} key
 */
export function isVisibleKey(key) {
  return /^[A-Z_]/.test(key);
}

/**
 * The format 49 records of one DOM 50 document, for recognition.
 * @param {any} dom a valid DOM 50
 * @param {string} path the document
 * @returns {any} a DOM 49 with the extra members `format50` and `origins`
 * @param {any} origins
 * @param {HiddenKeys} [hidden] the hidden keys of the stages of the document,
 * where they are not those of the document alone
 * @param {StageContext} [stage] the stitched stage that the document is lowered in
 */
export function bridgeDocument(dom, path, origins, hidden, stage) {
  return new Bridge(dom, path, origins, hidden, stage).document();
}

/**
 * @typedef {{constants: Map<string, {record: any, document: string}[]>, siteOf: (record: any) => import("./versions.js").VersionSite | null, defaults?: {gates: any[], form: string}[], defaultsKeys?: string | null}} StageContext
 * The stitched stage that a document is lowered in: the versions of each
 * constant in stitched order, the version of each constant record, how the
 * final stage defaults write value (loader.js, defaultsForm), and the keys
 * other than value and image that they write.
 */

/** The names of the reads of values and of the suppliers of statuses, unique in a run. */
let valueNames = 0;

/**
 * @typedef {{demanded: Set<string>, valued?: Set<string>, domains: Map<string, any[]>, roots: Map<string, Set<string>>, instances?: Set<string>}} HiddenKeys
 * The keys that are not visible and that recognizer tests read, with the
 * finite set of values of each key that has one. `roots` gives, for `value`
 * and `image`, the rules at the root of a forest whose predicate reads that
 * key of the root.
 */

/**
 * Whether a lowered term names children, as a key or as a string. A term
 * can share a part in several places, so the walk visits each part once.
 * @param {any} root
 * @returns {boolean}
 */
function mentionsChildren(root) {
  const seen = new Set();
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (node === "children") return true;
    if (!node || typeof node !== "object" || seen.has(node)) continue;
    seen.add(node);
    for (const [key, value] of Object.entries(node)) {
      if (key === "children") return true;
      pending.push(value);
    }
  }
  return false;
}

/**
 * The operands of an expression record that every evaluation of the record
 * reaches before its own check, in evaluation order: both sides of an
 * operator, the test of a conditional, the first operand of a connective,
 * the receiver of a property or a method, and the plain items of a list.
 * @param {any} node
 * @returns {any[]}
 */
function firstOperands50(node) {
  if (!node || typeof node !== "object" || Array.isArray(node)) return [];
  if (node.op !== undefined && node.left !== undefined) return [node.left, node.right];
  if (node.if !== undefined) return [node.if];
  if (Array.isArray(node.any)) return node.any.slice(0, 1);
  if (Array.isArray(node.all)) return node.all.slice(0, 1);
  if (node.not !== undefined) return [node.not];
  for (const key of ["union", "intersection", "difference", "concat"]) if (Array.isArray(node[key])) return node[key];
  if (node.flatten !== undefined) return [node.flatten];
  if (node.receiver !== undefined) return [node.receiver];
  if (node.map !== undefined) return [node.map];
  if (node.apply !== undefined) return [node.arg];
  if (Array.isArray(node.list)) {
    return node.list.filter((/** @type {any} */ item) => !item.guard && !item.gates?.length).map((/** @type {any} */ item) => item.value);
  }
  return [];
}

export class Bridge {
  /**
   * @param {any} dom
   * @param {any} path
   * @param {any} origins
   * @param {HiddenKeys} [stageHidden]
   * @param {StageContext} [stage] the stitched stage, which every fold reads
   */
  constructor(dom, path, origins, stageHidden, stage) {
    this.dom = dom;
    this.path = path;
    this.origins = origins;
    this.stageHidden = stageHidden;
    /** @type {StageContext} */
    this.stage = stage ?? documentStage(dom, path);
    this.lateClosePlan = new LateClosePlan(this.stage.constants);
    /** @type {Map<string, any>} the constants that a lowered classification reads, with the place of the first read */
    this.classifierReads = new Map();
    /** @type {Map<string, Set<any>>} the written records that read each of those constants */
    this.classifierReaders = new Map();
    /** @type {any} the written record that the bridge lowers */
    this.reader = null;
    /** @type {HiddenKeys} the hidden keys that recognizer tests read */
    this.hidden = { demanded: new Set(), domains: new Map(), roots: new Map() };
    /** @type {string | undefined} the rule at the root of the forest of the predicate being lowered */
    this.forestRootRule = undefined;
    /** @type {string[] | undefined} the reads of the value of a root in the predicate being lowered */
    this.rootValueReads = undefined;
    /** @type {Map<string, GencmuError>} the failure of each part of a clause that fails where the recognizer reaches it */
    this.failures50 = new Map();
    /** @type {Map<string, any>} the term of each written template argument that the recognizer cannot pass (argument) */
    /** Whether the bridge lowers a clause of a rule, whose faults wait for the recognizer. */
    this.dormant = false;
    /** @type {Map<any, any> | undefined} the body of each alternative of the rule being lowered */
    this.bodies = undefined;
    /** @type {Set<string>} the compound labels of the rule being lowered */
    this.compounds = new Set();
    /** @type {Map<string, (() => void)[]>} for each compound label of the rule in hand, what gives each of its bindings a value status */
    this.compoundStatuses = new Map();
    /** @type {Set<string>} the compound labels of the rule in hand whose value an early read or a copy reaches */
    this.valuedCompounds = new Set();
    /** @type {Set<string>} the captures whose value status the alternative in hand inherits through a copy */
    this.inherited = new Set();
    /** @type {Map<any, {description: string, mixed?: boolean}>} the type faults of the clauses or terms in hand (validate.js, typeFaults50) */
    this.typeFaults = new Map();
    /** @type {Set<string>} the captures of the clauses or terms in hand that bind a list on some alternative */
    this.listSlots = new Set();
    /** @type {string[]} the calls being inlined, each by its function and its argument */
    this.inlining = [];
    /** @type {any} the place of the body in hand, for its nodes that have none */
    this.bodyAt = undefined;
    /** @type {any} the place of the clause or entry in hand, for its nodes that have none */
    this.ownerAt = undefined;
    /** @type {Set<string>} the captures of the rule in hand that bind inside flat braces */
    this.braceCaptures = new Set();
    /** @type {Set<string>} the captures that the predicate in hand reads as one item of a list (itemTruth) */
    this.itemScope = new Set();

    /** @type {Map<string, GencmuError>} the rules whose keys have no tag term */
    this.untranslated = new Map();
    /** @type {Map<string, any[] | typeof SPLAT_LIMIT50 | null>} the entries that a splat of each constant version gives (flatEntries) */
    this.flatBags = new Map();
    /** @type {Set<string>} the constant versions whose own lowering runs (constantSplat) */
    this.activeSplats = new Set();
    /** The lowerings of constant splats since the outermost one began (constantSplat). */
    this.splatWork = 0;
    /** @type {GencmuError[]} the conditions that the recognizer cannot test */
    this.deferred = [];
    /** @type {Set<string>} the rules whose keys a recognizer test reads */
    this.keyReaders = new Set();
    /** @type {{capture: string, rule: string}[]} the compound bindings whose keys a recognizer test reads */
    this.compoundKeyReads = [];
    // The rules whose keys flow into the keys of each rule, through its
    // primary or its sole symbol.
    /** @type {Map<string, Set<string>>} */
    this.tagSources = new Map();
    // The parameters of each template of this document, and the names that
    // the actuals of each call bind, by template. A key read through a
    // parameter of a template reads the rules of its actuals.
    /** @type {{template: string, actuals: string[][]}[]} */
    this.templateCalls = [];
    /** @type {Map<string, Set<string>>} */
    this.captureRules = new Map();
    /** @type {any[]} the instance bindings of the document, with their format 50 calls */
    this.instances50 = [];
    /** @type {Set<string>} the constants that the recognizer gets a placeholder for */
    this.opaque = new Set();
    // The first recognizer read of each constant. A read fails at load where
    // any document of the stage gives the constant only a placeholder.
    /** @type {Map<string, GencmuError>} */
    this.constantReads = new Map();
    // The keys with no finite domain that some write cannot give a value tag
    // in recognition, and the first read of each such key. The loader fails
    // on a read of a key that a write of the stage cannot tag.
    /** @type {Set<string>} */
    this.untaggedPayloads = new Set();
    /** @type {Map<string, GencmuError>} */
    this.nativeReads = new Map();
    // The reads that enumerate the values of a payload key. The loader
    // refuses each where the stage input can carry the key with a payload.
    /** @type {{key: string, at: any}[]} */
    this.domainReads = [];
    // The reads of the value of a node that recognition makes, with the
    // symbols that the receiver can bind. Each compares the stored value of
    // every such symbol with the join of its input (observations.js, "certified-value"). A read inside
    // a tag term counts where a recognizer test reads that rule's keys.
    /** @type {{targets: any[], shown: string, at: any, term: string | null, template?: string}[]} */
    this.valueReads = [];
    /** @type {{rule: string, copy: any, choice: any, sole: string | null, wrap: boolean, symbols: string[]}[]} the value status of each alternative, which the loader gives the rules that an early read reaches */
    this.valueStatuses = [];
    /** @type {Map<string, {shown: string, document: string, at: any}>} each early or stored read of a value, by its name */
    this.reads50 = new Map();
    /** @type {Map<string, string>} each supplier of a value status, by its name */
    this.suppliers50 = new Map();
    /** @type {string | undefined} the template being lowered */
    this.currentTemplate = undefined;
    /** @type {WeakSet<object>} the reads handed to the recognizer that have a row of the table */
    this.observed = new WeakSet();
    /** @type {Map<string, any[]>} the symbols that each capture of the rule in hand binds */
    this.captureTargets = new Map();
    /** @type {string | null} the rule whose tag term is being lowered */
    this.inTagTerm = null;
    // The constants that the definition of each constant refers to. A read
    // of a constant reads them too.
    /** @type {Map<string, Set<string>>} */
    this.constantDeps = new Map();
    /** @type {string | null} */
    this.defining = null;
    /** @type {import("./versions.js").VersionSite | null} the version of the constant being lowered */
    this.definingSite = null;
    /** @type {Map<string, string>} the symbol of each capture of the rule in hand */
    this.captureSymbols = new Map();
  }

  // The written calls by their site, for the names of their instances.
  /** @param {any} call */
  registerCall(call) {
    this.noteCall(call);
    if (call.at) this.origins.set(`call:${this.path}#${call.at[0]}:${call.at[1]}`, call);
  }

  // Each bridged record names its format 50 record, so that the stage can
  // find it after stitching copies the record.
  /** @param {any} record */
  origin(record) {
    const id = `${this.path}#${this.origins.size}`;
    this.origins.set(id, { ...record, document: this.path });
    return id;
  }

  /**
   * @param {any} description
   * @param {any} at
   * @returns {never}
   */
  fail(description, at) {
    at ??= this.ownerAt;
    throw refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet ${description}`,
      { document: this.path, ...(at ? { line: at[0], column: at[1] } : {}) }));
  }

  document() {
    return this.lowerDocument();
  }

  /** The versions of each constant of the stitched stage. */
  get constants() {
    return this.stage.constants;
  }

  /**
   * The written form of the value of a constant, by the version that a
   * read in this document selects (formOf).
   * @param {string} name
   */
  constantForm(name) {
    return formOf({ const: name }, this.stage.constants, this.definingSite);
  }

  /** The environment of a fold: the version of the constant being lowered. */
  foldEnv() {
    return { self: this.definingSite, document: this.path };
  }

  lowerDocument() {
    this.hidden = this.stageHidden ?? hiddenKeys([this.dom]);
    const constants = [];
    // The recognizer reads each constant through a placeholder of the kind
    // that the written form of its value gives: a key set, a list of
    // strings or a string. Specialization gives each version its value,
    // which the runtime evaluator computes (stage.js, grammarFor). A
    // pattern stays written, since the recognizer compiles it. A value of
    // another form, or a value that does not fit its form, fails where a
    // recognizer read reaches it.
    for (const constant of this.dom.constants) {
      if (constant.name === "INPUTS") throw new GencmuError("grammar", "a grammar cannot define $INPUTS", { document: this.path, line: constant.at[0], column: constant.at[1] });
      const site = this.stage.siteOf(constant);
      const form = formOf(constant.value, this.stage.constants, site);
      if (form === "pattern") {
        const value = this.reading(constant, () => this.patternConstant(constant));
        // A closed conditional selects its pattern at specialization.
        if (value.test !== undefined) {
          const origin50 = this.origin({ constant, staged: site, form, choice: value });
          constants.push({ name: constant.name, op: constant.op, value: { pattern: { wildcard: true } }, at: constant.at, origin50 });
          continue;
        }
        constants.push({ name: constant.name, op: constant.op, value, at: constant.at, origin50: this.origin({ constant }) });
        continue;
      }
      const origin50 = this.origin({ constant, staged: site, form });
      const late = this.reading(constant, () => this.owned(constant.at, () => this.latePatternUses(constant.value)));
      constants.push({ name: constant.name, op: constant.op, value: placeholderOf(form), at: constant.at, origin50,
        ...(late.length && {latePatterns50:late}) });
    }
    return {
      format: 49,
      rules: this.dom.rules.map((/** @type {any} */ rule) => this.reading(rule, () => this.rule(rule))),
      directives: this.dom.directives.map((/** @type {any} */ directive) => this.reading(directive, () => this.directive(directive))),
      constants,
      // The recognizer reads each classifier through the index of its
      // effective table, which the stage builds for each parse
      // (stage.js, classifiersFor). The declaration only names it.
      // Each declaration names the records that read it, so that a stage
      // declares only the classifiers that its own records read. The name
      // is not enumerable, so the readers of format 49 do not see it.
      classifiers: [...this.classifierReads].map(([name, at]) => Object.defineProperty({ name: classifierName(name), entries: [], at }, "readers50",
        { value: this.classifierReaders.get(name) ?? new Set() })),
      implications: [],
      untranslated: this.untranslated,
      deferred: this.deferred,
      keyReaders: this.keyReaders,
      compoundKeyReads: this.compoundKeyReads,
      tagSources: this.tagSources,
      templateCalls: this.templateCalls,
      opaque: this.opaque,
      constantDeps: this.constantDeps,
      definedConstants: new Set(this.dom.constants.map((/** @type {any} */ constant) => constant.name)),
      constantReads: this.constantReads,
      untaggedPayloads: this.untaggedPayloads,
      nativeReads: this.nativeReads,
      domainReads: this.domainReads.map(read => ({ ...read, document: this.path })),
      valueReads: this.valueReads.map(read => ({ ...read, document: this.path })),
      valueStatuses: this.valueStatuses,
      failures50: this.failures50,
      domains: this.hidden.domains,
      reads50: this.reads50,
      suppliers50: this.suppliers50,
      instances50: this.instances50,
    };
  }

  /**
   * The recognizer's value of a pattern constant: its written pattern, a set
   * of patterns, or a reference to another constant.
   * @param {any} constant
   * @returns {any}
   */
  patternConstant(constant) {
    const value = constant.value;
    this.defining = constant.name;
    this.definingSite = this.stage.siteOf(constant);
    try {
      // A closed conditional gives the patterns of its branches, and
      // specialization selects one (stage.js, chosenPattern).
      if (value.if !== undefined && value.else !== undefined) {
        return { test: value.if, then: this.patternConstant({ ...constant, value: value.then }), else: this.patternConstant({ ...constant, value: value.else }) };
      }
      if (value.pattern !== undefined) return { pattern: this.pattern(value.pattern) };
      if (isPatternSet(value)) {
        const pattern = patternSet(value);
        this.notePatternReaders(pattern);
        if (pattern !== EMPTY_PATTERN) return { pattern };
      }
      if (value.const !== undefined) {
        this.noteConstantRead(value.const, value.at);
        return { const: value.const, ...(value.at ? { at: value.at } : {}) };
      }
      // A set of patterns that matches nothing.
      return { pattern: { wildcard: true, empty: true } };
    } finally {
      this.defining = null;
      this.definingSite = null;
    }
  }

  /**
   * The lowered form of a closed part, which the recognizer evaluates only  /**
   * The lowered form of a closed part, which the recognizer evaluates only
   * where the stage cannot evaluate the part early. Its lowering leaves no
   * record in the document, since the recognizer reads the form only then.
   * A form whose lowering records anything but constant reads is dropped.
   * The reads go with the form, and the loader drops a form that reads a
   * constant with a placeholder (loader.js).
   * @param {any} node
   * @returns {{lowered: any, reads: string[]}}
   */
  closedFallback(node) {
    const before = this.snapshot();
    const reads = this.constantReads;
    this.constantReads = new Map();
    let lowered = null;
    this.loweringClosed = true;
    try {
      lowered = this.truth(node);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
    } finally {
      this.loweringClosed = false;
    }
    const fallbackReads = [...this.constantReads.keys()];
    this.constantReads = reads;
    if (JSON.stringify(this.records()) !== JSON.stringify(before.sizes)) {
      this.restoreRecords(before);
      return { lowered: null, reads: [] };
    }
    return { lowered, reads: fallbackReads };
  }

  /**
   * A snapshot of the records of the document, for a lowering whose form
   * the recognizer does not read, or reads only in part (restoreRecords).
   */
  snapshot() {
    return { sizes: this.records(), constantReads: this.constantReads.size, nested: this.nestedRecords() };
  }

  /**
   * The size of each record that lowering adds to, other than the constant
   * reads: each grows only.
   */
  records() {
    const nested = (/** @type {Map<any, any>} */ map) => [...map.values()].reduce((total, value) => total + (value?.size ?? value?.length ?? 1), map.size);
    return [this.classifierReads.size, this.untranslated.size, this.deferred.length, this.keyReaders.size, this.compoundKeyReads.length,
      nested(this.tagSources), this.templateCalls.length, nested(this.captureRules), this.untaggedPayloads.size,
      this.nativeReads.size, this.domainReads.length, this.valueReads.length, this.hidden.demanded.size, nested(this.hidden.domains), nested(this.hidden.roots)];
  }

  /**
   * Copies of the records whose values are collections.
   * @returns {[Map<any, any>, Map<any, any>][]}
   */
  nestedRecords() {
    const copy = (/** @type {any} */ value) => value instanceof Set ? new Set(value) : Array.isArray(value) ? [...value] : value;
    return [this.tagSources, this.captureRules, this.hidden.domains, this.hidden.roots]
      .map(map => [map, new Map([...map].map(([key, value]) => [key, copy(value)]))]);
  }

  /**
   * Takes back what a lowering added to the records since a snapshot. The
   * records grow in insertion order. With readsOnly, only the records of
   * reads in recognition go: of constants, values, payloads and keys. A
   * lowered form that the recognizer keeps for its own checks keeps the
   * other records, such as the classifiers that it names.
   * @param {{sizes: number[], constantReads: number, nested: [Map<any, any>, Map<any, any>][]}} snapshot
   * @param {{readsOnly?: boolean}} [options]
   */
  restoreRecords(snapshot, options = {}) {
    const [classifierReads, untranslated, deferred, keyReaders, compoundKeyReads, , templateCalls, , untaggedPayloads,
      nativeReads, domainReads, valueReads, demanded] = snapshot.sizes;
    const keep = (/** @type {Map<any, any> | Set<any>} */ collection, /** @type {number} */ size) => {
      for (const key of [...collection.keys()].slice(size)) collection.delete(key);
    };
    keep(this.constantReads, snapshot.constantReads);
    keep(this.nativeReads, nativeReads);
    keep(this.untaggedPayloads, untaggedPayloads);
    keep(this.keyReaders, keyReaders);
    this.compoundKeyReads.length = compoundKeyReads;
    this.domainReads.length = domainReads;
    this.valueReads.length = valueReads;
    if (options.readsOnly) return;
    keep(this.classifierReads, classifierReads);
    keep(this.untranslated, untranslated);
    this.deferred.length = deferred;
    this.templateCalls.length = templateCalls;
    keep(this.hidden.demanded, demanded);
    for (const [map, copy] of snapshot.nested) {
      map.clear();
      for (const [key, value] of copy) map.set(key, value);
    }
  }

  /**
   * A recognizer read of a constant in a position of one form: a string, a
   * list of strings, a key set or a pattern. A constant whose written form
   * is another one cannot stand there in recognition, and the read refuses
   * where the recognizer reaches it.
   * @param {any} node
   * @param {string} [form]
   */
  constantRead(node, form = "string") {
    // A constant with no definition keeps its reference, which the binding
    // rule reports at load (loader.js, undefinedConstants).
    if (node.const !== "INPUTS" && !this.stage.constants.get(node.const)?.length) return { const: node.const, ...(node.at ? { at: node.at } : {}) };
    this.noteConstantRead(node.const, node.at);
    const found = node.const === "INPUTS" ? "keys" : this.constantForm(node.const);
    // A name whose versions refer to each other in a cycle has no value.
    // A read of it fails where it runs, as the evaluator reports it.
    if (found === "other" && node.const !== "INPUTS" && !!this.stage.constants.get(node.const)?.length &&
      followConstant(node.const, this.stage.constants, this.definingSite) === null) throw this.cycleError(node.const);
    if (found !== form && !(form === "pattern" && found === "string")) this.fail(`read the constant $${node.const}, whose written form is not ${FORM_NAMES[form]}, in this place`, node.at);
    return { const: node.const, ...(node.at ? { at: node.at } : {}) };
  }

  /**
   * The version of a constant that a read selects, with each alias followed
   * to its value, and the site of that version. Null for a cycle.
   * @param {string} name
   * @returns {{value: any, site: {name: string, index: number}} | null}
   */
  writtenVersion(name) {
    const seen = new Set();
    /** @type {any} */
    let site = this.definingSite;
    let current = name;
    for (;;) {
      const versions = this.stage.constants.get(current);
      if (!versions?.length) return null;
      const index = site?.name === current ? site.index - 1 : versions.length - 1;
      const key = `${current}#${index}`;
      if (index < 0 || seen.has(key)) return null;
      seen.add(key);
      site = { name: current, index };
      const value = versions[index].record.value;
      if (value?.const === undefined) return { value, site };
      current = value.const;
    }
  }

  /**
   * The error of a read of a name whose versions refer to each other in a
   * cycle: the reference that closes the cycle, as the evaluator meets it
   * (evaluate.js, constant).
   * @param {string} name
   * @returns {GencmuError}
   */
  cycleError(name) {
    const seen = new Set();
    /** @type {any} */
    let site = this.definingSite;
    let current = name;
    /** @type {any} */
    let closing = null;
    for (;;) {
      const versions = this.stage.constants.get(current) ?? [];
      const index = site?.name === current ? site.index - 1 : versions.length - 1;
      const key = `${current}#${index}`;
      if (index < 0 || seen.has(key) || versions[index]?.record.value?.const === undefined) break;
      seen.add(key);
      closing = versions[index];
      site = { name: current, index };
      current = closing.record.value.const;
    }
    const at = closing?.record.value.at;
    return new GencmuError("grammar", `a cycle of constants reaches $${current}`,
      { document: closing?.document ?? this.path, ...(at ? { line: at[0], column: at[1] } : {}) });
  }

  /**
   * The recognizer's string of a concatenation or a constant reference,
   * with its constants as references, or null.
   * @param {any} value
   */
  stringData(value) {
    if (!Array.isArray(value.concat) && value.const === undefined) return null;
    // The engine gives $INPUTS to the stage, and the recognizer has no
    // constant of that name.
    if (mentionsConstant(value, "INPUTS")) return null;
    try {
      return this.string(value);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return null;
    }
  }

  /**
   * The recognizer's term for a key set of visible keys or a list of
   * strings, with its constants as references, or null. A splat of a
   * constant and a set operation keep their operands.
   * @param {any} value
   * @param {"keys" | "strings"} kind
   * @returns {any}
   */
  setTerm(value, kind) {
    if (!value || typeof value !== "object") return null;
    if (value.const !== undefined) {
      if (this.constantForm(value.const) !== kind) return null;
      return this.constantRead(value, kind);
    }
    /** @type {any[]} */
    const parts = [];
    if (kind === "keys" && value.bag) {
      for (const entry of value.bag) {
        if (entry.gates.length || entry.guard) return null;
        if (entry.kind === "bare" && isVisibleKey(entry.key)) parts.push({ tag: entry.key });
        else if (entry.kind === "splat") {
          const inner = this.setTerm(entry.value, kind);
          if (!inner) return null;
          parts.push(inner);
        } else return null;
      }
      return parts.length === 0 ? { emptySet: true } : parts.length === 1 ? parts[0] : { union: parts };
    }
    if (kind === "keys" && (value.union || value.intersection || value.difference)) {
      const op = value.union ? "union" : value.intersection ? "intersection" : "difference";
      for (const operand of value[op]) {
        const inner = this.setTerm(operand, kind);
        if (!inner) return null;
        parts.push(inner);
      }
      return { [op]: parts };
    }
    if (kind === "strings" && Array.isArray(value.list)) {
      for (const item of value.list) {
        if (item.gates?.length || item.guard) return null;
        if (item.kind === "splat") {
          const inner = this.setTerm(item.value, kind);
          if (!inner) return null;
          parts.push(inner);
          continue;
        }
        // An item that names a constant keeps its reference, as a string
        // operand of the union, so that it reads the final version.
        if (item.value?.string === undefined && mentionsConstant(item.value)) {
          const term = this.stringData(item.value);
          if (!term) return null;
          parts.push(term);
          continue;
        }
        const text = item.value?.string ?? literalString(item.value);
        if (typeof text !== "string") return null;
        parts.push({ string: text });
      }
      return parts.length === 1 && parts[0].const !== undefined ? parts[0] : setOf(parts);
    }
    return null;
  }

  /**
   * Notes a fault that the loader reports once it has read the stage.
   * @param {string} description
   * @param {any} at
   */
  deferFault(description, at) {
    try {
      this.fail(description, at);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      this.deferred.push(error);
    }
  }

  /**
   * Notes a read of the run-time value tag of a payload.
   * @param {string} key
   * @param {any} at
   */
  noteNativeRead(key, at) {
    if (this.nativeReads.has(key)) return;
    try {
      this.fail(`compare the payload ${key}, whose values are not known`, at);
    } catch (error) {
      this.nativeReads.set(key, /** @type {GencmuError} */ (error));
    }
  }

  /**
   * Notes a recognizer read of a constant. Every form that hands a constant
   * to the recognizer notes it: a string, a key set, a requirement, a
   * pattern and a template argument.
   * @param {string} name
   * @param {any} at
   */
  noteConstantRead(name, at) {
    if (this.defining !== null) {
      if (!this.constantDeps.has(this.defining)) this.constantDeps.set(this.defining, new Set());
      this.constantDeps.get(this.defining)?.add(name);
      return;
    }
    // Specialization gives $INPUTS its permission set (loader.js,
    // permissionConstant).
    if (name === "INPUTS") return;
    // The loader fails on the read once it knows every placeholder of the
    // stage, so a read before a later version of this document counts too.
    // A read in the tag term of a rule counts only where a recognizer test
    // reads the keys of that rule, as an untranslated term does. The error
    // names those rules, and a read outside a tag term names none.
    const existing = this.constantReads.get(name);
    const rules = /** @type {any} */ (existing)?.tagTerms;
    if (existing && (!rules || this.inTagTerm === null)) {
      if (rules) Object.defineProperty(existing, "tagTerms", { value: undefined, enumerable: false, configurable: true });
      return;
    }
    if (existing) {
      rules.add(this.inTagTerm);
      return;
    }
    try {
      this.fail(`read the constant $${name}, whose value it cannot hold`, at);
    } catch (error) {
      if (this.inTagTerm !== null) Object.defineProperty(error, "tagTerms", { value: new Set([this.inTagTerm]), enumerable: false, configurable: true });
      this.constantReads.set(name, /** @type {GencmuError} */ (error));
    }
  }

  /**
   * Lowers a written record with that record as the reader of what it
   * reads.
   * @template T
   * @param {any} record
   * @param {() => T} run
   * @returns {T}
   */
  reading(record, run) {
    const before = this.reader;
    this.reader = record;
    try {
      return run();
    } finally {
      this.reader = before;
    }
  }

  /** @param {any} directive */
  directive(directive) {
    const copy = { ...directive };
    // The pipeline evaluates the conditions of %features itself, so the
    // recognizer gets the directive with no conditions. The extra member is
    // not enumerable, so the readers of format 49, which walk every member
    // of a record, do not see its format 50 records.
    if (directive.conditions) {
      copy.conditions = [];
      Object.defineProperty(copy, "conditions50", { value: directive.conditions, enumerable: false });
    }
    if (directive.name === "order" || directive.name === "ambiguity-resolution") {
      const steps = directive.steps.map((/** @type {any} */ step) =>
        step.pattern ? { ...step, pattern: this.pattern(step.pattern) } : step);
      return { name: directive.name, steps, at: directive.at };
    }
    return copy;
  }

  /** @param {any} rule */
  rule(rule) {
    if (rule.instance) {
      this.registerCall(rule.instance);
      // The recognizer names an instance binding by the binding's place.
      if (rule.at) this.origins.set(`call:${this.path}#${rule.at[0]}:${rule.at[1]}`, rule.instance);
      this.addTagSource(rule.name, rule.instance.call);
      // The stage checks read the format 50 actuals, which stay beside the
      // document that the recognizer reads.
      this.instances50.push({ name: rule.name, op: rule.op, at: rule.at, instance: rule.instance, conditions: [] });
      return { ...rule, instance: { ...rule.instance, args: rule.instance.args.map((/** @type {any} */ arg) => this.argument(arg)) } };
    }
    // A part with no place of its own stands at the place of the rule, as a
    // written diagnostic gives it (validate.js, withOwner50).
    return this.owned(rule.at, () => this.ownRule(rule));
  }

  /**
   * Lowers a rule that is not a template instance (rule).
   * @param {any} rule
   */
  ownRule(rule) {
    /** @type {any} */
    const copy = { name: rule.name, op: rule.op };
    if (rule.params) copy.params = rule.params;
    this.typeFaults = new Map();
    this.captureSymbols = new Map();
    this.currentRule = rule.name;
    this.currentTemplate = rule.params ? rule.name : undefined;
    if (rule.args) copy.args = rule.args.map((/** @type {any} */ arg) => this.argument(arg));
    // The captures that bind at most one node on every route of the rule.
    this.atMostOne = new Set();
    const counts = new Map();
    // A compound label (docs/notation.md, "Captures") binds one node for each visit. Its
    // operand lowers in place, so the label is transparent to recognition,
    // and the recognizer gives its window and tags.
    const bodies = new Map(rule.alternatives.map((/** @type {any} */ alternative) => [alternative, alternative.expr]));
    this.bodies = bodies;
    this.compounds = compoundLabels(rule.alternatives.map((/** @type {any} */ alternative) => alternative.expr));
    this.braceCaptures = braceCaptures(rule.alternatives.map((/** @type {any} */ alternative) => alternative.expr));
    this.compoundStatuses = new Map();
    this.valuedCompounds = new Set();
    // The compound bindings that a structural comparison reads need the
    // structure of each position of their operand.
    this.structural = this.compounds.size ? structurallyCompared(rule) : new Set();
    for (const alternative of rule.alternatives) {
      for (const [name, count] of maxBindings(bodies.get(alternative))) counts.set(name, Math.max(counts.get(name) ?? 0, count));
    }
    for (const [name, count] of counts) if (count <= 1) this.atMostOne.add(name);
    // The fewest and the most nodes that each alternative binds to a name.
    this.bindings = rule.alternatives.map((/** @type {any} */ alternative) => ({ min: minBindings(bodies.get(alternative)), max: maxBindings(bodies.get(alternative)) }));
    this.repeated = new Set([...counts].filter(([, count]) => count > 1).map(([name]) => name));
    for (const alternative of rule.alternatives) collectCaptureSymbols(bodies.get(alternative), this.captureSymbols);
    this.captureRules = new Map();
    for (const alternative of rule.alternatives) collectCaptureRules(bodies.get(alternative), this.captureRules);
    this.captureTargets = new Map();
    for (const alternative of rule.alternatives) collectCaptureTargets(bodies.get(alternative), this.captureTargets, rule.name);
    // The tags of each alternative read the capture sets of this rule.
    copy.alternatives = rule.alternatives.map((/** @type {any} */ alternative) => this.alternative(alternative, rule));
    // A forest predicate reads the value or image of a root of this rule
    // through a hidden tag, which only a write in the terms of each
    // alternative gives. The stage defaults and the symbols give no tag.
    // An alternative that does not write the key last in its term gives the
    // fact of an unread payload, so a predicate that reads the key of such a
    // root refuses there.
    for (const [key, rules] of this.hidden.roots) {
      if (!rules.has(rule.name)) continue;
      rule.alternatives.forEach((/** @type {any} */ alternative, /** @type {number} */ index) => {
        if (writesLast([...rule.term?.bag ?? [], ...alternative.term?.bag ?? []], key, this.stage.constants)) return;
        const name = `${this.path}!${this.failures50.size}`;
        this.failures50.set(name, refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet read the ${key} of a root of a forest, which an alternative of ${rule.name} does not write in its term`,
          { document: this.path, ...(alternative.term?.at ?? rule.at ? { line: (alternative.term?.at ?? rule.at)[0], column: (alternative.term?.at ?? rule.at)[1] } : {}) })));
        const fact = { tag: unreadPayloadFact(hex(key), name) };
        const lowered = copy.alternatives[index];
        lowered.tags = lowered.tags === undefined ? fact : { union: [lowered.tags, fact] };
      });
    }
    try {
      this.dormant = true;
      this.typeFaults = this.clauseFaults(rule);
      try {
        copy.conditions = rule.conditions.flatMap((/** @type {any} */ node) => this.clauseUnits(copy, rule, node, this.itemConditions(copy, node, this.clauses(node))));
      } finally {
        this.dormant = false;
        this.typeFaults = new Map();
      }
      // A condition that is always false removes the production, and one
      // that is always true adds nothing.
      if (copy.conditions.includes(DOM_FALSE)) copy.conditions = [DOM_FALSE];
      else copy.conditions = copy.conditions.filter((/** @type {any} */ condition) => condition !== DOM_TRUE);
      // The recognizer evaluates the tags of an emission item only when it
      // emits, which the format 50 stage does itself. So one item carries
      // the late comparisons to lowering, and recognition never runs them.
      const carriers = rule.erased || rule.silent ? [] : this.conditionCarriers(rule);
      const queries = rule.erased || rule.silent ? [] : this.queryCarriers(rule, carriers.length);
      if (!rule.erased && !rule.silent) {
        for (const condition of this.closeCarriers(rule,copy.alternatives)) queries.push({ condition, captures: [] });
      }
      if (carriers.length || queries.length) {
        // One item carries everything, since items of one node cannot
        // overlap. A comparison carrier ends in a hidden tag, so that
        // lowering does not fold it away. It reads its captures only where
        // they are present, since a route can lack one.
        const tags = [...carriers, ...queries].map(({ condition, captures }) => {
          /** @type {any} */
          let tag = { if: condition, then: { tag: WRITTEN } };
          for (const name of captures) if (name !== undefined && name !== "") tag = { if: { captured: name }, then: tag };
          return tag;
        });
        copy.emit = { items: [{ capture: "", tags: tags.length === 1 ? tags[0] : { union: tags } }] };
      }
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      // The rule fails where recognition completes it, not at load
      // (docs/engine.md, "Load and specialization").
      copy.conditions = [this.failing(error, { capture: "" })];
    }
    // A message runs after the choice of a parse, where the stage
    // evaluates it (engine §12.1). The recognizer gets its lowered form,
    // so that the checks of what a message can read run on it, such as
    // ranked-choice-export. A message that has no lowered form gets a
    // fixed text, because the recognizer needs only to know that the rule
    // reports.
    if (rule.error) copy.error = this.lateMessage(rule.error);
    if (rule.warning) copy.warning = this.lateMessage(rule.warning);
    const admitted = rule.conditions.flatMap((/** @type {any} */ condition) => {
      const uses = rule.alternatives.some((/** @type {any} */ alternative) =>
        conditionApplies50(condition,captureSlots50(bodies.get(alternative) ?? alternative.expr)));
      return uses ? [condition] : [];
    });
    const late = this.latePatternUses(rule.erased ? admitted : [admitted, rule.term, rule.error, rule.warning, rule.emit,
      ...rule.alternatives.map((/** @type {any} */ alternative) => alternative.term)]);
    if (late.length) copy.latePatterns50 = late;
    if (rule.suppressWarnings) copy.suppressWarnings = rule.suppressWarnings;
    if (rule.erased) copy.erased = true;
    if (rule.silent) copy.silent = true;
    copy.at = rule.at;
    // Every read that recognition makes has a row of the table of
    // observations. A read with none fails here, so refusal is the default.
    try {
      // The lowered bodies hold the filters and value tests of the symbols,
      // which read no capture, so a capture read there has no row either.
      this.assertObserved([copy.conditions, copy.tags, (copy.alternatives ?? []).map((/** @type {any} */ alternative) => [alternative.tags, alternative.expr])]);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      // The read refuses where recognition completes the rule, and a reader
      // of its keys refuses too. A grammar where no parse reaches the rule
      // loads and parses (docs/engine.md, "Load and specialization").
      const fact = { tag: this.refuseTag(error) };
      copy.conditions = [this.failing(error, { capture: "" })];
      if (copy.tags !== undefined) copy.tags = fact;
      for (const alternative of copy.alternatives ?? []) if (alternative.tags !== undefined) alternative.tags = fact;
    }
    return copy;
  }

  /**
   * Marks a read handed to the recognizer with its row of the table of
   * observations, or refuses it.
   * @template T
   * @param {string} id
   * @param {string} kind the kind of the receiver
   * @param {T} emitted
   * @param {any} [at]
   * @returns {T}
   */
  observe(id, kind, emitted, at) {
    if (!observationRow(id, kind)) {
      const row = OBSERVATIONS.get(id);
      return this.fail(`read ${row ? row.form.charAt(0).toLowerCase() + row.form.slice(1) : "this form"} on ${KIND_NAMES[kind] ?? kind}`, at);
    }
    if (emitted && typeof emitted === "object") {
      const read = /** @type {object} */ (emitted);
      this.observed.add(read);
      if (at) {
        patternDocuments.set(read,this.path);
        patternLocations.set(read,at);
      }
    }
    return emitted;
  }

  /**
   * Fails on a read of a capture in a recognizer record that has no row of
   * the table of observations: a presence test, a method on a capture, and
   * a structural comparison of a capture.
   * @param {any} node
   */
  assertObserved(node) {
    /** @type {any[]} */
    const stack = [node];
    while (stack.length) {
      const item = stack.pop();
      if (!item || typeof item !== "object") continue;
      if (Array.isArray(item)) {
        for (const each of item) stack.push(each);
        continue;
      }
      const read = typeof item.captured === "string" || item.method !== undefined && typeof item.receiver?.capture === "string" ||
        (item.op === "≅" || item.op === "≇") && typeof item.left?.capture === "string";
      if (read && !this.observed.has(item)) {
        return this.fail(`read ${describeRead(item)}, which has no row in the table of recognition observations`, item.at);
      }
      for (const [key, value] of Object.entries(item)) if (key !== "at" && value && typeof value === "object") stack.push(value);
    }
  }

  /**
   * @param {any} alternative
   * @param {any} rule
   */
  alternative(alternative, rule) {
    const used = new Map();
    /** @param {any} each */
    const bodyOf = each => this.bodies?.get(each) ?? each.expr;
    for (const each of rule.alternatives) collectCaptureSymbols(bodyOf(each), used);
    const written = bodyOf(alternative);
    this.bodyAt = written?.at ?? alternative.at ?? rule.at;
    let synthetic = PRIMARY_CAPTURE;
    while ([...used.keys()].includes(synthetic)) synthetic += "_";
    /** @type {{name: any, synthetic: string, found?: boolean, used?: Set<string>}} */
    const primary = { name: null, synthetic, used: new Set(used.keys()) };
    const expr = this.body(written, primary);
    const record = { rule, alternative, ...(primary.name !== null ? { primary: primary.name, primarySynthetic: primary.name === synthetic } : {}) };
    // The recognizer validates instance definitions strictly, so the
    // alternatives of a template name no origin. The stage finds them by
    // the statement that writes them and the index of the alternative in
    // it, since a template can have several statements.
    /** @type {any} */
    let copy;
    if (rule.params) {
      this.origins.set(`template:${alternativeKey(this.path, rule.at, rule.alternatives.indexOf(alternative))}`, { ...record, document: this.path });
      copy = { gates: alternative.gates, expr };
    } else {
      this.origins.set(alternativeKey(this.path, rule.at, rule.alternatives.indexOf(alternative)), { ...record, document: this.path });
      copy = { gates: alternative.gates, expr };
    }
    // The keys of a primary or a sole symbol become the keys of this rule.
    const canCopySole = !hasEmptyAlternative50(rule.alternatives);
    const sources = primary.name !== null ? primaryNames(written)
      : canCopySole && !rule.term && !alternative.term && isSingleSymbol(written) ? symbolNames(written) : new Set();
    for (const source of sources) this.addTagSource(rule.name, source);
    // The value status of the alternative, which the loader gives it where
    // an early read reaches the rule. A sole symbol gives its value, as the
    // stage gives it (stage.js, ruleBag), and the status reads it through a
    // capture.
    const index = rule.alternatives.indexOf(alternative);
    this.typeFaults = this.termFaults(rule, alternative, written);
    const supplier = this.valueSupplier(`${rule.name}: alternative ${index + 1} writes or keeps a value that is not the join of its input`);
    const single = canCopySole && primary.name === null && !rule.term && !alternative.term && (plainBody(written) || isSingleSymbol(written));
    const sole = single ? (written.capture !== undefined && !isCompoundCapture50(written) ? written.capture : uniqueCapture("sole_", used)) : null;
    if (rule.params && sole !== null) {
      const fallback = this.valueChoice(rule, alternative, null, null, supplier);
      BODY_MARKS50.set(expr, { ...BODY_MARKS50.get(expr), soleCopy: { capture:sole, wrapped:sole !== written.capture, fallback } });
    }
    const plain = single && !rule.erased && !rule.silent && plainBody(written);
    const own = [...(primary.name !== null ? primaryNames(written) : plain ? symbolNames(written) : [])];
    this.inherited = new Set();
    const choice = this.valueChoice(rule, alternative, primary.name, plain ? sole : null, supplier);
    const joins = mentionsChildren(choice);
    // A copy of the value of a capture reads the status of each symbol
    // that the capture can bind.
    const copied = [...this.inherited].flatMap(capture => this.captureTargets.get(capture) ?? [])
      .map(target => target.ref ?? target.call ?? (target.param !== undefined ? `@${target.param}` : undefined)).filter(name => typeof name === "string");
    this.valueStatuses.push({ rule: rule.name, copy: null, choice, sole, wrap: single && sole !== written.capture,
      symbols: [...joins ? bodySymbols(written, rule.params ? rule.name : undefined) : own.filter(isRuleName), ...copied.filter(isRuleName)]
        .map(name => this.qualified(name)) });
    const statusEntry = this.valueStatuses.at(-1);
    let tags;
    // A term that reads a private ranked capture has no keys for an early
    // reader, which needs one expression from every option. A late read is
    // legal (engine §4). So it fails only where a recognizer test reads the
    // keys of the rule.
    const privateNames = rankedOnlyNames(written);
    const privateRead = [rule.term, alternative.term].filter(Boolean)
      .flatMap((/** @type {any} */ term) => termCaptures(term)).find((/** @type {any} */ read) => privateNames.has(read.capture));
    if (privateRead) {
      const at = privateRead.at ?? alternative.term?.at ?? rule.at;
      const error = new GencmuError("grammar", `${this.path}: ranked-choice-export: A tag term cannot read a private ranked capture.`,
        { document: this.path, code: "ranked-choice-export", ...(at ? { line: at[0], column: at[1] } : {}) });
      this.untranslated.set(rule.name, error);
      // A reader of the keys of the node raises the error (methods.js, refuseFact).
      copy.tags = { tag: this.refuseTag(error) };
      /** @type {any} */ (statusEntry).copy = copy;
      return this.markRoutes(copy, primary, written, alternative, rule);
    }
    const before = this.snapshot();
    try {
      tags = this.alternativeTags({ ...alternative, expr: written }, rule, primary.name);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      // The keys of this bag cannot become a tag term. That is a problem
      // only where a recognizer test reads the keys of the rule. The part of
      // the term that was lowered leaves no record.
      this.restoreRecords(before);
      this.untranslated.set(rule.name, error);
      tags = { tag: this.refuseTag(error) };
    }
    // A tag term that can install an engine membership from a source with
    // no evidence, such as a constant or a permission set, checks the
    // installation where the item completes (methods.js, NATIVE_INSTALL).
    if (tags !== undefined && unbacked(tags)) {
      const entry = [rule.term, alternative.term].filter(Boolean).flatMap((/** @type {any} */ term) => term.bag)
        .find((/** @type {any} */ item) => (item.kind === "splat" || item.kind === "copy") && (item.value ?? item.source)?.capture === undefined);
      const at = entry?.at ?? alternative.term?.at ?? rule.term?.at ?? rule.at;
      const error = new GencmuError("grammar", "a permission set such as $INPUTS cannot supply stored engine memberships",
        { document: this.path, ...(at ? { line: at[0], column: at[1] } : {}) });
      tags = { method: NATIVE_INSTALL, receiver: tags, args: [evidencedTags(tags), { string: this.refuseTag(error) }] };
    }
    if (tags !== undefined) copy.tags = tags;
    // The tags of a node do not hold the keys that the stage defaults give
    // it, so a reader of its keys refuses where it reads them.
    const keys = this.stage.defaultsKeys;
    if (keys && !rule.erased && !rule.silent) {
      const error = refusal(new GencmuError("grammar", `${this.path}: the format 50 recognizer cannot yet read the keys of ${rule.name}, ` +
        `because the stage defaults can give it ${keys}, which its tags in recognition do not hold`,
        { document: this.path, ...(rule.at ? { line: rule.at[0], column: rule.at[1] } : {}) }));
      const refuse = { tag: this.refuseTag(error) };
      if (copy.tags === undefined && sole !== null) {
        if (single && sole !== written.capture) copy.expr = { capture: sole, expr: copy.expr };
        /** @type {any} */ (statusEntry).wrap = false;
        copy.tags = { union: [refuse, this.observe("tag-term", "rule", { method: "tags", receiver: { capture: sole }, args: [] })] };
      } else copy.tags = copy.tags === undefined ? refuse : { union: [refuse, copy.tags] };
    }
    /** @type {any} */ (statusEntry).copy = copy;
    return this.markRoutes(copy, primary, written, alternative, rule);
  }

  /**
   * Marks the lowered body of an alternative with its primary rule: where
   * the alternative has a primary, each route needs exactly one. A route
   * that breaks the rule fails where recognition completes it.
   * @param {any} copy the lowered alternative
   * @param {{name: any}} primary
   * @param {any} written the body of the alternative
   * @param {any} alternative
   * @param {any} rule
   * @returns {any}
   */
  markRoutes(copy, primary, written, alternative, rule) {
    // A neighbour guard of a term that is not one atom on $ fails where the
    // production completes (docs/engine.md, "Neighbor guards").
    const guardFault = this.neighbourGuardFault([rule.term, alternative.term], rule.at);
    BODY_MARKS50.set(copy.expr, { ...BODY_MARKS50.get(copy.expr), routes: { primary: primary.name !== null, site: this.bodySite(written), unit: {} },
      ...(guardFault ? { guardFault } : {}) });
    return copy;
  }

  /**
   * The first neighbour guard of the written terms of an alternative that
   * is not one boundary atom on $ with optional negation, as the error that
   * recognition raises where the production completes.
   * @param {any[]} terms
   * @param {any} at the place of the rule
   * @returns {GencmuError | null}
   */
  neighbourGuardFault(terms, at) {
    for (const term of terms) {
      for (const entry of term?.bag ?? []) {
        const guard = entry.guard;
        if (!guard || !boundaryAtoms(guard).length) continue;
        const atom = guard.not ?? guard;
        if (BOUNDARY_METHODS.has(atom.method) && atom.receiver?.capture === "" && Object.keys(atom.receiver).length === 1) continue;
        const site = atom.at ?? guard.at ?? entry.at ?? at;
        return new GencmuError("grammar", "a tag guard requires one optionally negated neighbour atom on $",
          { document: this.path, ...(site ? { line: site[0], column: site[1] } : {}) });
      }
    }
    return null;
  }

  /**
   * The place of a node of the body in hand: its own, or else that of the
   * nearest record around it that has one, as a written diagnostic gives
   * it (validate.js, withOwner50).
   * @param {any} node
   */
  bodySite(node) {
    const at = node?.at ?? this.bodyAt;
    return { document: this.path, ...(at ? { line: at[0], column: at[1] } : {}) };
  }

  // The visible keys of the bag of an alternative, as a tag term. The
  // sources apply in their order: the primary or the sole symbol, the
  // statement term, then the alternative term. A plain sole symbol keeps
  // the singleton inheritance of the recognizer, which gives the same keys.
  /**
   * @param {any} alternative
   * @param {any} rule
   * @param {any} primary
   */
  alternativeTags(alternative, rule, primary) {
    return this.writtenTags(alternative, rule, primary);
  }

  /**
   * @param {any} alternative
   * @param {any} rule
   * @param {any} primary
   */
  writtenTags(alternative, rule, primary) {
    const terms = [rule.term, alternative.term].filter(Boolean);
    let tags = null;
    if (primary !== null) tags = this.observe("tag-term", this.receiverKind({ capture: primary }), { method: "tags", receiver: { capture: primary }, args: [] });
    else if (!terms.length) return isSingleSymbol(alternative.expr) ? undefined : { emptySet: true };
    const outer = this.inTagTerm;
    this.inTagTerm = rule.name;
    try {
      for (const term of terms) tags = this.bagTags(term, tags);
    } finally {
      this.inTagTerm = outer;
    }
    return tags ?? { emptySet: true };
  }

  /**
   * @param {any} term
   * @param {any} tags
   */
  bagTags(term, tags) {
    /**
     * @param {any} left
     * @param {any} right
     */
    const union = (left, right) => left === null ? right : right === null ? left : { union: [left, right] };
    // The hidden tags of a key form one group by its name (methods.js,
    // NATIVE_KEYS). Each entry reads the earlier tags once: a write and a
    // copy splat the new group over them, and a deletion drops the group.
    /** @param {any} source */
    const splat = source => tags === null ? source : { method: NATIVE_KEYS, receiver: tags, args: [{ string: "splat" }, source] };
    // A part of an entry with no place of its own stands at the entry.
    for (const entry of this.inlined(term.bag)) this.owned(entry.at, () => {
      /** @param {any} key */
      const hidden = key => this.hidden.demanded.has(key) || !!this.hidden.roots.get(key)?.has(this.currentRule);
      if (entry.gates.length && this.entryReadsKeys(entry, hidden)) this.fail("gate an entry of a bag", entry.at);
      // The guard is lowered only for an entry that changes the tags. A
      // guard that the bridge decides adds no test, as the recognizer has
      // no constant truth. A part runs only where its guard holds, so a
      // part whose lowering fails raises the failure there (loweredPart).
      /** @param {any} part */
      const guarded = part => entry.guard || entry.cancel50 ? guardedPart(this.loweredPart(() => this.owned(entry.at, () => this.entryTest(entry)), "condition"), part, { emptySet: true }) : part;
      switch (entry.kind) {
        case "bare":
          if (isVisibleKey(entry.key)) tags = union(tags, guarded({ tag: entry.key }));
          if (hidden(entry.key)) tags = splat(guarded({ tag: presentTag(entry.key) }));
          break;
        case "write": {
          const visible = entry.keys.filter(isVisibleKey).map((/** @type {string} */ key) => ({ tag: key }));
          if (visible.length) tags = union(tags, guarded(visible.length === 1 ? visible[0] : { union: visible }));
          for (const key of entry.keys) if (hidden(key)) tags = splat(guarded(this.loweredPart(() => this.hiddenWrite(key, entry.value, entry.guard, entry.at), "tags", { all: false, keys: new Set([hex(key)]) })));
          break;
        }
        case "copy": {
          if (!isVisibleKey(entry.key) && !hidden(entry.key)) break;
          const source = this.loweredPart(() => {
            this.checkTypes(entry);
            return this.keySet(entry.source, "a copy needs a node or bag", entry.at);
          }, "tags", { all: false, keys: new Set([hex(entry.key)]) });
          // A source that fails gives the fact of its failure, which no
          // selection of a key may drop.
          if (typeof source.tag === "string" && source.tag.startsWith(refuseFact(""))) {
            tags = union(tags, guarded(source));
            break;
          }
          // A copy from a source without the key writes nothing, so the
          // earlier tags of the key stay.
          if (isVisibleKey(entry.key)) tags = union(tags, guarded({ intersection: [source, { tag: entry.key }] }));
          if (hidden(entry.key)) tags = splat(guarded({ method: NATIVE_KEYS, receiver: source, args: [{ string: "take" }, { string: hex(entry.key) }] }));
          break;
        }
        case "splat":
          // A splat whose source fails reaches every key that no later
          // entry settles (earley.js, keyedUnion).
          tags = splat(guarded(this.loweredPart(() => {
            this.checkTypes(entry);
            return this.splatTags(entry.value, entry.at, hidden);
          }, "tags", { all: true, keys: new Set() })));
          break;
        case "delete":
          if (tags === null) break;
          if (isVisibleKey(entry.key)) tags = { difference: [tags, guarded({ tag: entry.key })] };
          if (hidden(entry.key)) {
            tags = !entry.guard ? { method: NATIVE_KEYS, receiver: tags, args: [{ string: "drop" }, { string: hex(entry.key) }] }
              : { method: NATIVE_KEYS, receiver: tags, args: [{ string: "dropif" }, guarded({ tag: presentTag(entry.key) }), { string: hex(entry.key) }] };
          }
          break;
        default:
          this.fail(`read the entry ${entry.kind}`, entry.at);
      }
    });
    return tags;
  }

  /**
   * The tags that a splat gives a bag, hidden key groups included. A nested
   * bag goes through the same steps as the bag around it. A selection of a
   * node by a mask takes each hidden group that the mask names, and the
   * visible tags of the mask. Every other value gives its tags.
   * @param {any} value
   * @param {any} at
   * @param {(key: string) => boolean} hidden
   * @returns {any}
   */
  splatTags(value, at, hidden) {
    if (value?.bag) return this.bagTags(value, null) ?? { emptySet: true };
    if (value?.param !== undefined) {
      const term = this.tagsOf(value, at);
      PARAMETER_READERS50.set(term, { kind: "bag", at, message: "a bag splat needs a bag or node" });
      return term;
    }
    if (value?.string !== undefined) {
      const site = at ?? value.at ?? this.ownerAt;
      throw new GencmuError("grammar", "a bag splat needs a bag or node", { document: this.path, line: site?.[0], column: site?.[1] });
    }
    // A conditional splats the bag of the branch that its test selects. A
    // branch whose lowering fails raises the failure only where its test
    // selects it (loweredPart).
    if (value?.if !== undefined && value.else !== undefined) {
      const test = this.truth(value.if);
      return { union: [{ if: test, then: this.loweredPart(() => this.splatTags(value.then, at, hidden)) },
        { if: { not: test }, then: this.loweredPart(() => this.splatTags(value.else, at, hidden)) }] };
    }
    // A constant whose selected version is a written bag or conditional
    // splats that form, with the reads inside it selecting from its own
    // version.
    if (value?.const !== undefined && value.const !== "INPUTS") {
      const version = this.writtenVersion(value.const);
      // A constant whose splat gives a fixed list of entries splats each
      // of them once, so a chain of constants that splat each other twice
      // stays the size of its keys.
      const flat = version && Array.isArray(version.value?.bag) ? this.flatEntries(version) : null;
      if (flat === SPLAT_LIMIT50) return { tag: this.refuseTag(this.splatLimit(value.at ?? at)) };
      if (flat) {
        this.noteConstantRead(value.const, value.at ?? at);
        return this.bagTags({ bag: flat }, null) ?? { emptySet: true };
      }
      if (version && (Array.isArray(version.value?.bag) || version.value?.if !== undefined && version.value.else !== undefined)) {
        this.noteConstantRead(value.const, value.at ?? at);
        return this.constantSplat(version, value.at ?? at, error => ({ tag: this.refuseTag(error) }), () => this.splatTags(version.value, at, hidden));
      }
    }
    if (value?.method === "select") {
      const receiver = this.tagsOf(value.receiver, at);
      const keys = this.closedKeys(value.args[0], this.definingSite);
      // A closed mask gives its visible keys as written, through constants.
      const shown = keys?.filter(isVisibleKey).map(key => ({ tag: key }));
      const mask = shown === undefined ? this.keySet(value.args[0], "a method has the wrong receiver or arguments", value.at ?? at) : shown.length === 0 ? { emptySet: true } : shown.length === 1 ? shown[0] : { union: shown };
      const visible = { intersection: [receiver, mask] };
      if (keys === null) {
        // A mask whose keys are not closed can name a hidden key that a
        // recognizer test reads.
        if (this.hidden.demanded.size) {
          const fail = () => this.fail("splat a selection by a mask whose keys are not closed, where a test reads a hidden key", at);
          const reader = PARAMETER_READERS50.get(mask);
          if (!reader) return fail();
          // A substituted mask must first pass the key-set reader. A
          // compatible mask still needs a closed set for hidden groups.
          reader.fallback = this.loweredPart(fail);
          return mask;
        }
        return visible;
      }
      const groups = keys.filter(key => hidden(key));
      if (!groups.length) return visible;
      const taken = { method: NATIVE_KEYS, receiver, args: [{ string: "take" }, ...groups.map(key => ({ string: hex(key) }))] };
      return { union: [visible, taken] };
    }
    return this.tagsOf(value, at);
  }

  /**
   * The test of a conditional entry: its gates, its guard, and the
   * negation of each later deletion of its key that a constant splat
   * leaves out of the bag around it (flatEntries).
   * @param {any} entry
   * @param {boolean} [gates] whether the test holds the gates of the entry
   * @returns {any}
   */
  entryTest(entry, gates = false) {
    /** @param {any} item */
    const own = item => {
      const parts = [];
      if (item.gates.length && (gates || item !== entry)) parts.push(this.truth({ gates50: item.gates }));
      if (item.guard) parts.push(this.owned(item.at, () => this.truth(item.guard)));
      return parts;
    };
    const parts = [...own(entry), ...(entry.cancel50 ?? []).map((/** @type {any} */ deletion) => {
      const test = own(deletion);
      return { not: test.length === 1 ? test[0] : { all: test } };
    })];
    return parts.length === 1 ? parts[0] : { all: parts };
  }

  /**
   * Runs the lowering of a splat of a constant version that keeps its own
   * bag. A version that its own lowering reaches again is in a cycle,
   * which fails where a reader reads the splat, as the evaluator reports
   * it. The work of these lowerings has a limit, past which the splat
   * refuses at its reader (docs/engine.md, "Load and specialization").
   * @param {{value: any, site: {name: string, index: number}}} version
   * @param {any} at the place of the read
   * @param {(error: GencmuError) => any} failed the part that raises an error
   * @param {() => any} lower
   * @returns {any}
   */
  constantSplat(version, at, failed, lower) {
    const key = `${version.site.name}#${version.site.index}`;
    if (this.activeSplats.has(key)) {
      const document = this.stage.constants.get(version.site.name)?.[version.site.index]?.document ?? this.path;
      return failed(new GencmuError("grammar", `a cycle of constants reaches $${version.site.name}`,
        { document, ...(at ? { line: at[0], column: at[1] } : {}) }));
    }
    if (++this.splatWork > SPLAT_WORK_LIMIT50) {
      return failed(this.splatLimit(at));
    }
    const outer = this.definingSite;
    this.activeSplats.add(key);
    this.definingSite = version.site;
    try {
      return lower();
    } finally {
      this.definingSite = outer;
      this.activeSplats.delete(key);
      if (this.activeSplats.size === 0) this.splatWork = 0;
    }
  }

  /** @param {any} at */
  splatLimit(at) {
    return refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet lower a splat of constants with more than ${SPLAT_WORK_LIMIT50} parts`,
      { document: this.path, ...(at ? { line: at[0], column: at[1] } : {}) }));
  }

  /**
   * The lowered form of a part of a bag entry or of a branch of a
   * conditional splat. A part runs only where its guard holds or its test
   * selects it (docs/engine.md, "Load and specialization"). So a part whose lowering
   * fails gives the fact of its failure, which a reader of the tags raises
   * (methods.js, refuseFact), and a part under a false guard gives nothing.
   * A guard whose lowering fails raises its failure where the recognizer
   * evaluates it.
   * @param {() => any} lower
   * @param {"tags" | "condition"} [kind]
   * @param {import("../methods.js").Reach} [reach] the keys whose reads the fact of a part of a bag concerns (methods.js, keyedRefuseFact)
   * @returns {any}
   */
  loweredPart(lower, kind = "tags", reach = undefined) {
    const before = this.snapshot();
    try {
      return lower();
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      // The part that was lowered leaves no record.
      this.restoreRecords(before);
      const fact = this.refuseTag(error, reach);
      if (kind === "tags") return { tag: fact };
      return { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: [...this.failures50.keys()].at(-1) }] };
    }
  }

  /**
   * The keys of a mask that the stitched stage fixes, as its static
   * evaluator gives them: a key set whose keys stand on every route, through
   * constants by the version that each use selects. A cycle gives no keys.
   * Null for any other mask.
   * @param {any} mask
   * @param {{name: string, index: number} | null} [self] the version of a constant that holds the mask
   * @returns {string[] | null}
   */
  closedKeys(mask, self = null) {
    return closedKeySet(mask, this.stage.constants, self);
  }

  /**
   * Whether an entry writes, copies, splats or deletes a key that the tag
   * term holds.
   * @param {any} entry
   * @param {(key: string) => boolean} hidden
   */
  entryReadsKeys(entry, hidden) {
    const keys = entry.kind === "write" ? entry.keys : entry.kind === "splat" ? null : [entry.key];
    return keys === null || keys.some((/** @type {string} */ key) => isVisibleKey(key) || hidden(key));
  }

  /**
   * The recognizer lowers only the queries that its conditions and terms
   * name. A query that only a bag term or an emission term reads after the
   * choice of a parse rides to lowering on an emission item too.
   * @param {any} rule
   * @param {number} offset
   */
  queryCarriers(rule, offset) {
    /** @type {{condition: any, captures: string[]}[]} */
    const carriers = [];
    const seen = new WeakSet();
    /** @param {any} node @param {boolean} [fromDefinition] */
    const visit = (node, fromDefinition = false) => {
      if (!node || typeof node !== "object" || seen.has(node)) return;
      seen.add(node);
      if (Array.isArray(node)) {
        for (const item of node) visit(item, fromDefinition);
        return;
      }
      if (node.method === "parse" || node.method === "error-free") {
        let base = node;
        while (base.receiver) base = base.receiver;
        if (base.capture === undefined && !base.item) return;
        const rebase = fromDefinition || base.item;
        // A function or an item can supply a receiver that the rule itself
        // does not bind. Its query still needs the same lowered body.
        /** @param {any} item @returns {any} */
        const withSelf = item => item === base ? { capture: "" } : { ...item, receiver: withSelf(item.receiver) };
        try {
          const condition = this.expression(rebase ? withSelf(node) : node);
          if (!rebase) QUERIES_CARRIED.set(node, offset + carriers.length);
          carriers.push({ condition, captures: rebase ? [] : [base.capture] });
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
        }
        return;
      }
      const name = node.apply ?? node.const;
      if (typeof name === "string") {
        for (const version of this.stage.constants.get(name) ?? []) visit(version.record.value, true);
      }
      for (const value of Object.values(node)) visit(value, fromDefinition);
    };
    visit([rule.term, rule.alternatives.map((/** @type {any} */ alternative) => alternative.term),
      rule.emit?.items.map((/** @type {any} */ item) => [item.term, item.guard])]);
    for (const defaults of this.stage.constants.get("DEFAULTS") ?? []) visit(defaults.record.value, true);
    return carriers;
  }

  /** @param {any} rule */
  conditionCarriers(rule) {
    /** @type {any[]} */
    const carriers = [];
    /** @param {any} node */
    const visit = node => {
      if (!node || typeof node !== "object") return;
      if (["live-prefix","waiting-for","caller-takes"].includes(node.method) && node.receiver?.capture !== undefined) {
        try {
          const condition = this.truth(node);
          if (condition === DOM_TRUE || condition === DOM_FALSE) return;
          CARRIED.set(node, carriers.length);
          carriers.push({condition,captures:[node.receiver.capture,...node.args.map((/** @type {any} */ arg) => arg.capture)]});
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
        }
      } else for (const value of Object.values(node)) visit(value);
    };
    visit([rule.term,rule.error,rule.warning,rule.alternatives.map((/** @type {any} */ alternative) => alternative.term),
      rule.emit?.items.map((/** @type {any} */ item) => [item.term,item.guard])]);
    return carriers;
  }

  /**
   * Register the late targets and attach separate evidence requests to
   * the written alternative that can publish them.
   * @param {any} rule @param {any[]} alternatives
   */
  closeCarriers(rule,alternatives) {
    /** @type {any[]} */
    const carriers = [];
    const targets = new Map();
    /** @param {any} node */
    const lower = node => {
      if (!targets.has(node)) {
        try {
          const query = this.expression({...node,receiver:{capture:""}});
          selectedQuerySites.set(query,node);
          targets.set(node,query);
          carriers.push(query);
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          targets.set(node,null);
        }
      }
      return targets.get(node);
    };
    rule.alternatives.forEach((/** @type {any} */ alternative, /** @type {number} */ index) => {
      /** @type {any[]} */
      const requests = [];
      for (const use of this.lateClosePlan.queries(rule,alternative,this.path)) {
        const query = lower(use.node);
        if (!query) continue;
        for (const receiver of use.from) {
          if (receiver.kind !== "restored") continue;
          try {
            const restoration = this.expression({...receiver.node,receiver:{capture:""}});
            for (const origin of closeOrigins(receiver.from ?? [])) {
              if (origin.kind === "capture" || origin.kind === "token" || origin.kind === "witness") {
                const witness = origin.kind === "witness" ? lower(origin.query) : null;
                requests.push({query,restoration, name:origin.name ?? null,
                  ...(witness && {witness}),site:receiver.site});
              }
            }
          } catch (error) {
            if (!(error instanceof GencmuError)) throw error;
          }
        }
      }
      if (requests.length) alternatives[index].lateClose50 = requests;
    });
    return carriers;
  }

  /**
   * Retain the patterns that selected clauses can name. They take part in
   * template expansion, but their tests run only in the selected reader.
   * @param {any} root
   */
  latePatternUses(root) {
    /** @type {any[]} */
    const patterns = [];
    const reading = new Set();
    /** @param {any} test @returns {boolean|undefined} */
    const boundPresence = test => {
      if (test.not) {
        const result = boundPresence(test.not);
        return result === undefined ? undefined : !result;
      }
      if (test.op === "=" || test.op === "≠") {
        const left = literalPayload(test.left), right = literalPayload(test.right);
        if (left !== undefined && right !== undefined && samePayloadType(left,right)) {
          return samePayload(left,right) === (test.op === "=");
        }
      }
      const name = test.capture ?? (test.method === "present" ? test.receiver?.capture : undefined);
      if (name === undefined) return undefined;
      if (name === "" || this.bindings?.every((/** @type {any} */ counts) => (counts.min.get(name) ?? 0) > 0)) return true;
      if (this.bindings?.every((/** @type {any} */ counts) => !(counts.max.get(name) ?? 0))) return false;
      return undefined;
    };
    /** @param {any} source @param {Set<string>} [calls] @returns {string[]|undefined} */
    const roots = (source, calls = new Set()) => {
      if (source.capture !== undefined) return [source.capture];
      if (source.apply !== undefined && !calls.has(source.apply) && calls.size < MAX_INLINING) {
        const body = inlineFunction(source,this.stage.constants,false,this.definingSite);
        return body ? roots(body,new Set([...calls,source.apply])) : undefined;
      }
      if (this.structuralDifference(source)) return roots(source.difference[0],calls);
      if (source.else !== undefined) {
        const known = boundPresence(source.if);
        if (known !== undefined) return roots(known ? source.then : source.else,calls);
        const yes = roots(source.then,calls), no = roots(source.else,calls);
        return yes && no ? [...new Set([...yes,...no])] : undefined;
      }
      return undefined;
    };
    /** @param {any} node @param {boolean} mask @param {any[]} choices @param {string[]} [rootCaptures] */
    const visit = (node, mask, choices, rootCaptures) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) return node.forEach(item => visit(item,mask,choices,rootCaptures));
      if (node.lambda !== undefined) {
        if (node !== root) visit(node.body,false,choices);
        return;
      }
      if (node.pattern !== undefined && node.path === undefined || mask && node.param !== undefined) {
        const home = this.definingSite && this.stage.constants.get(this.definingSite.name)?.[this.definingSite.index]?.document;
        const pattern = this.patternCalls(withoutTestPositions(node.pattern ?? node),home ?? undefined);
        patterns.push({ pattern, mask, choices, ...(rootCaptures && {rootCaptures}) });
        return;
      }
      if (node.apply !== undefined || node.const !== undefined && mask) {
        const version = this.writtenVersion(node.apply ?? node.const);
        const value = node.apply === undefined ? version?.value : inlineFunction(node,this.stage.constants,false,this.definingSite);
        if (node.apply !== undefined) visit(node.arg,false,choices);
        if (!version || !value) return;
        const {name,index} = version.site;
        const key = `${name}#${index}`;
        if (reading.has(key)) return;
        const previous = this.definingSite;
        reading.add(key);
        this.definingSite = version.site;
        try {
          visit(value,mask,choices,rootCaptures);
        } finally {
          this.definingSite = previous;
          reading.delete(key);
        }
        return;
      }
      if (node.if !== undefined && node.else !== undefined) {
        visit(node.if,false,choices);
        // Only a choice of a pattern changes the effective target inventory.
        // A Boolean choice cannot hide a fixed mask in an admitted clause.
        if (!mask && this.operandKind(node) !== "pattern") {
          visit(node.then,false,choices);
          visit(node.else,false,choices);
          return;
        }
        const known = boundPresence(node.if);
        if (known !== undefined) {
          visit(known ? node.then : node.else,mask,choices,rootCaptures);
          return;
        }
        const site = this.definingSite;
        const definition = site && this.stage.constants.get(site.name)?.[site.index];
        const id = this.origin({latePatternChoice:isClosed(node.if) ? node.if : undefined,
          owner:definition?.record.at ?? this.ownerAt, choiceDocument:definition?.document, choiceConstant:site});
        visit(node.then,mask,[...choices,[id,true]],rootCaptures);
        visit(node.else,mask,[...choices,[id,false]],rootCaptures);
        return;
      }
      if (node.difference && this.structuralDifference(node)) {
        visit(node.difference[0],false,choices);
        visit(node.difference[1],true,choices,roots(node.difference[0]));
        return;
      }
      for (const value of Object.values(node)) if (value && typeof value === "object") visit(value,mask,choices,rootCaptures);
    };
    visit(root,false,[]);
    return patterns;
  }

  // The entries of a bag with each splat of a bag function of this
  // document, applied to a capture, replaced by the function's entries.
  /**
   * @param {any} entries
   * @returns {any}
   */
  inlined(entries) {
    const result = [];
    for (const entry of entries) {
      const body = entry.kind === "splat" ? inlineFunction(entry.value, this.stage.constants, true, this.definingSite) : null;
      if (!body) {
        result.push(entry);
        continue;
      }
      if (entry.gates.length || entry.guard) this.fail("guard a splat of a function", entry.at);
      for (const inner of this.inlined(body.bag)) result.push(inner);
    }
    return result;
  }

  // The hidden tags that a write of an expression gives a key.
  /**
   * @param {any} key
   * @param {any} value
   * @param {any} guard
   * @param {any} [at] the place of the entry
   */
  hiddenWrite(key, value, guard, at) {
    /** @type {any[]} */
    const parts = [{ tag: presentTag(key) }, { tag: payloadTag(key) }];
    // Recognition reads only the presence of this key, so no value tag. A
    // forest predicate reads the value of a root through its value tag.
    if (this.hidden.valued && !this.hidden.valued.has(key) && !this.hidden.roots.get(key)?.has(this.currentRule)) return { union: parts };
    const domain = this.hidden.domains.get(key);
    if (!domain) {
      // A string with no finite domain gets the tag of its value at run time.
      // A value that the recognizer cannot compute gives the fact of an
      // unread payload, and a reader of the payload refuses there.
      const before = this.snapshot();
      try {
        parts.push(nativePayload(key, this.string(value)));
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        this.restoreRecords(before);
        this.untaggedPayloads.add(key);
        const name = `${this.path}!${this.failures50.size}`;
        // A failure with no place of its own stands at the entry.
        this.failures50.set(name, error.where?.line === undefined && at ? error.withLocation({ document: this.path, line: at[0], column: at[1] }) : error);
        parts.push({ tag: unreadPayloadFact(hex(key), name) });
      }
      return { union: parts };
    }
    for (const candidate of domain) {
      const test = this.valueTest(value, candidate, guard);
      if (test === false) continue;
      parts.push(test === true ? { tag: payloadTag(key, candidate) } : { if: test, then: { tag: payloadTag(key, candidate) } });
    }
    return { union: parts };
  }

  /**
   * A recognizer condition that holds where an expression has one value:
   * true, false, or a condition record.
   * @param {any} node
   * @param {any} value
   * @param {any} [guard]
   * @returns {any}
   */
  valueTest(node, value, guard) {
    const literal = literalValue(node);
    if (literal !== undefined) return naturalJSON(literal) === naturalJSON(value);
    if (node.property !== undefined && node.receiver?.capture !== undefined) {
      if (node.property === "value" || node.property === "image") {
        if (typeof value !== "string") return false;
        return { op: "=", left: this.string(node), right: { string: value } };
      }
      if (!this.hidden.domains.get(node.property)?.some(item => item === value)) return false;
      return { op: "⊆", left: { tag: payloadTag(node.property, value) }, right: this.capturedTags(node.receiver.capture) };
    }
    if (node.if !== undefined && node.else !== undefined) {
      const test = this.truth(node.if);
      if (test === DOM_TRUE) return this.valueTest(node.then, value);
      if (test === DOM_FALSE) return this.valueTest(node.else, value);
      /** @type {any} */
      const sides = [[test, this.valueTest(node.then, value)], [{ not: test }, this.valueTest(node.else, value)]]
        .filter(([, branch]) => branch !== false).map(([condition, branch]) => branch === true ? condition : { all: [condition, branch] });
      return sides.length === 0 ? false : sides.length === 1 ? sides[0] : { any: sides };
    }
    const sum = node.op === "+" ? [node.left, node.right] : null;
    const cap = node.method === "at-most" ? naturalOf(node.args[0].integer) : null;
    if (sum || cap !== null) {
      const operands = sum ?? [node.receiver];
      const domains = operands.map(operand => valuesOf(operand, this.hidden.domains));
      if (domains.some(domain => domain === null)) return this.fail("compute this number", node.at);
      /** @type {any[]} */
      const options = [];
      /**
       * @param {any} index
       * @param {any} chosen
       */
      const combine = (index, chosen) => {
        if (index === operands.length) {
          const total = sum ? addNaturals(chosen[0], chosen[1]) : minNatural(chosen[0], /** @type {any} */ (cap));
          if (total === value) options.push(chosen);
          return;
        }
        for (const item of domains[index]) combine(index + 1, [...chosen, item]);
      };
      combine(0, []);
      const tests = options.map(chosen => {
        const parts = chosen.map((/** @type {any} */ item, /** @type {any} */ index) => this.valueTest(operands[index], item)).filter((/** @type {any} */ part) => part !== true);
        if (parts.includes(false)) return false;
        return parts.length === 0 ? true : parts.length === 1 ? parts[0] : { all: parts };
      }).filter(test => test !== false);
      if (tests.includes(true)) return true;
      return tests.length === 0 ? false : tests.length === 1 ? tests[0] : { any: tests };
    }
    void guard;
    return this.fail("compute this payload in recognition", node.at);
  }

  // The visible keys of a bag, a node, a span or a forest, as a tag term.
  /**
   * @param {any} node
   * @param {any} [at]
   * @returns {any}
   */
  tagsOf(node, at) {
    return withWrittenAt50(node, this.tagsHere(node, at));
  }

  /**
   * The tag term of a written expression (tagsOf).
   * @param {any} node
   * @param {any} at
   * @returns {any}
   */
  tagsHere(node, at) {
    this.checkTypes(node);
    const inlined = this.inline(node);
    if (inlined) return this.inlinedCall(node, () => this.tagsOf(inlined, at));
    if (node.capture !== undefined) return this.capturedTags(node.capture);
    if (node.param !== undefined) return { param: node.param, ...(node.at ? { at: node.at } : {}) };
    if (node.const !== undefined) {
      // A constant with no definition keeps its reference, which the
      // binding rule reports.
      if (node.const !== "INPUTS" && !this.stage.constants.has(node.const)) return { const: node.const, ...(node.at ? { at: node.at } : {}) };
      // Specialization gives the key set its visible keys (stage.js,
      // grammarFor).
      return this.constantRead(node, "keys");
    }
    if (node.bag?.every((/** @type {any} */ entry) => (entry.kind === "bare" || entry.kind === "splat") && !entry.gates.length && !entry.guard)) {
      const parts = node.bag.map((/** @type {any} */ entry) => entry.kind === "bare" ? (isVisibleKey(entry.key) ? { tag: entry.key } : null) : this.tagsOf(entry.value, entry.at))
        .filter(Boolean);
      return parts.length === 0 ? { emptySet: true } : parts.length === 1 ? parts[0] : { union: parts };
    }
    if (node.intersection) return { intersection: node.intersection.map((/** @type {any} */ item) => this.tagsOf(item, at)) };
    if (node.union) return { union: node.union.map((/** @type {any} */ item) => this.tagsOf(item, at)) };
    if (node.difference) return { difference: node.difference.map((/** @type {any} */ item) => this.tagsOf(item, at)) };
    // .keys holds the keys that are not visible too, which the tags of a
    // node hold only where recognition reads them (observations.js, "key-set").
    if (node.method === "keys") return this.fail("read .keys of a node, which holds keys that the recognizer does not tag", node.at ?? at);
    if (node.method === "flags" || node.method === "classes") {
      const receiver = node.receiver;
      const method = node.method === "classes" ? "classes" : "tags";
      // The tags of a node, a span or a forest in recognition hold hidden
      // keys beside the visible ones, which a key set of it leaves out.
      /** @param {any} term */
      const keys = term => method === "tags" ? visibleOf(term) : term;
      // A list of optional or repeated nodes has the union of their keys.
      if (receiver?.method === "union" && receiver.receiver?.map?.capture !== undefined &&
          receiver.receiver.by?.method === node.method) {
        const capture = receiver.receiver.map.capture;
        return { if: this.observe("presence", "list", { captured: capture }), then: keys(method === "tags" ? this.capturedTags(capture) : this.nodeKeys(method, capture)) };
      }
      if (receiver?.capture !== undefined) return keys(method === "tags" ? this.capturedTags(receiver.capture) : this.nodeKeys(method, receiver.capture));
      if (receiver?.method === "parse" || receiver?.method === "error-free") return keys(this.forestTags(receiver, method));
      // The keys of a span are those of its input tokens.
      if (this.viewResult(receiver) || receiver?.method !== undefined) {
        const read = {method,receiver:this.expression(receiver),args:[]};
        patternDocuments.set(read,this.path);
        if (node.at ?? at) patternLocations.set(read,node.at ?? at);
        return keys(this.observe("key-set", this.receiverKind(receiver), read,node.at ?? at));
      }
      return this.fail("read the keys of this expression", node.at ?? at);
    }
    // A list of optional or repeated nodes has the union of their keys.
    if (node.method === "union" && node.receiver?.map?.capture !== undefined && node.receiver.by?.method === "keys") {
      return this.fail("read .keys of a node, which holds keys that the recognizer does not tag", node.at ?? at);
    }
    if (node.method === "union" && node.receiver?.map?.capture !== undefined && ["flags", "classes"].includes(node.receiver.by?.method)) {
      const capture = node.receiver.map.capture;
      const method = node.receiver.by.method === "classes" ? "classes" : "tags";
      const term = method === "tags" ? visibleOf(this.capturedTags(capture)) : this.nodeKeys(method, capture);
      return { if: this.observe("presence", "list", { captured: capture }), then: term };
    }
    if (node.method === "select") {
      return { method: NATIVE_KEYS, receiver: this.tagsOf(node.receiver, at),
        args: [{ string: "select" }, this.keySet(node.args[0], "a method has the wrong receiver or arguments", node.at ?? at)] };
    }
    if (node.method === "classify" && node.receiver.const !== undefined) {
      const at50 = node.at ?? at ?? [1, 1];
      if (!this.classifierReads.has(node.receiver.const)) this.classifierReads.set(node.receiver.const, [at50[0], at50[1]]);
      if (!this.classifierReaders.has(node.receiver.const)) this.classifierReaders.set(node.receiver.const, new Set());
      if (this.reader) /** @type {Set<any>} */ (this.classifierReaders.get(node.receiver.const)).add(this.reader);
      return { method: "classify", receiver: this.string(node.args[0]), args: [{ classifier: classifierName(node.receiver.const) }] };
    }
    // A filtered forest is a forest too (docs/notation.md, "Conditions").
    if (node.method === "parse" || node.method === "error-free") return this.forestTags(node);
    return this.fail("read the keys of this expression", node.at ?? at);
  }

  /**
   * The recognizer's form of a message, or a fixed text where the message
   * has none. A message is late, so its lowering adds no recognition
   * obligation: no value comparison, no domain, no key read.
   * @param {any} node
   */
  lateMessage(node) {
    // The stage evaluates the message, so its lowering leaves no record of
    // a read in recognition, such as a read of a constant or of a value.
    const before = this.snapshot();
    try {
      return this.message(node);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return { concat: [{ string: LATE_MESSAGE }] };
    } finally {
      this.restoreRecords(before, { readsOnly: true });
    }
  }

  // A message is a concatenation for the recognizer, also of one part.
  /** @param {any} node */
  message(node) {
    const string = this.string(node);
    return string.concat ? string : { concat: [string] };
  }

  // Template argument identity uses the written tree. Substitution binds that
  // tree before a reached reader asks for its value.
  /** @param {any} arg */
  argument(arg) {
    // The recognizer's argument records carry no position. The format 50
    // records keep it for the stage checks.
    const { at, ...rest } = arg;
    const kind = recordKind50(arg, "argument");
    switch (kind) {
      case "expressionArgument":
        markArgumentSource50(rest.expression, this.path, at);
        return withWrittenAt50(arg, { expression: rest.expression });
      case "literalArgument": {
        if (rest.literal.const !== undefined) {
          this.noteConstantRead(rest.literal.const,rest.literal.at ?? at);
          return withWrittenAt50(arg,{...rest.literal});
        }
        return withWrittenAt50(arg,this.stringOperand(rest.literal));
      }
      case "marker": return { ...arg };
      case "rangeArgument": return withWrittenAt50(arg, { range: rest.range.map((/** @type {any} */ item) => this.stringOperand(item)) });
      case "bodyArgument": case "targetsArgument": {
        const value = kind === "bodyArgument" ? { body: this.body(rest.body, { name: null }) }
          : { targets: rest.targets.map((/** @type {any} */ target) => this.target(target)) };
        if (at) recipeLocations.set(value, at);
        return withWrittenAt50(arg, value);
      }
      // A call keeps its own position, which the recognizer needs where the
      // call stands in a body after substitution.
      case "call":
        this.noteCall(rest);
        return { ...rest, args: rest.args.map((/** @type {any} */ item) => this.argument(item)), ...(at ? { at } : {}) };
      case "requirementsArgument": return withWrittenAt50(arg, { requirements: rest.requirements.map((/** @type {any} */ item) => this.requirementItem(item)) });
      case "bodyTags": case "bodyTest": case "spliceArgument": return withWrittenAt50(arg, this.body(rest, { name: null }));
      // A rule, a tag, a wildcard and a parameter hold only names. A rule
      // keeps its written place beside the record, where a template that
      // needs one instance fails on it (templates.js, rewrite).
      case "ruleArgument": case "tagArgument": case "wildcardArgument": case "parameter":
        if (kind === "ruleArgument" && at) recipeLocations.set(rest, at);
        return withWrittenAt50(arg, rest);
      default: return this.fail(`pass ${kind === undefined ? "this argument" : `the argument form ${kind}`} to a template`, at);
    }
  }

  // A target of a neighbor test: a rule, a terminal, a parameter or a call.
  /** @param {any} target */
  target(target) {
    const kind = recordKind50(target, "target");
    switch (kind) {
      case "marker": case "ruleTarget": case "terminalTarget": case "parameter": return { ...target };
      case "bodyTags": case "bodyTest": return this.body(target, { name: null });
      case "call": return { ...target, args: target.args.map((/** @type {any} */ item) => this.argument(item)) };
      default: return this.fail(`read ${kind === undefined ? "this target" : `the target form ${kind}`}`, target.at);
    }
  }

  // A requirement of a filter. A test of _Elided on a terminal is a test of
  // the hidden key that every written token carries, with the opposite
  // sign. A template instance then passes the same check as a written test.
  /** @param {any} item */
  requirementItem(item) {
    if (item.value.tag === "_Elided") return { negated: !item.negated, value: { tag: WRITTEN } };
    if (item.value.const !== undefined) return {negated:item.negated,value:{...item.value}};
    // A requirement that recognition cannot read refuses where the test
    // runs: the test holds the private fact of the refusal (earley.js,
    // symbolTestHolds).
    try {
      return { negated: item.negated, value: this.requirement(item.value) };
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return { negated: item.negated, value: { tag: this.refuseTag(error) } };
    }
  }

  // A body record of format 50 is a body record of format 49, with a mark
  // for the primary and positions on tests.
  /**
   * @param {any} node
   * @param {any} primary
   * @returns {any}
   */
  body(node, primary) {
    if (node === null || typeof node !== "object") return node;
    if (Array.isArray(node)) return node.map(/** @returns {any} */ item => this.body(item, primary));
    const kind = recordKind50(node, "body");
    switch (kind) {
      case "primary": {
        const inner = node.primary;
        primary.found = true;
        if (inner.capture !== undefined) {
          primary.name = inner.capture;
          const lowered = this.body(inner, primary);
          if (lowered.compound50) lowered.compound50.primary50 = this.bodySite(node);
          else BODY_MARKS50.set(lowered, { ...BODY_MARKS50.get(lowered), primary: this.bodySite(node) });
          return lowered;
        }
        primary.name = primary.synthetic ?? PRIMARY_CAPTURE;
        const lowered = { capture: primary.name, expr: this.body(inner, primary) };
        BODY_MARKS50.set(lowered, { primary: this.bodySite(node) });
        return lowered;
      }
      case "bodyTags": case "bodyTest": {
        /** @type {string | undefined} the read of a value test on a rule */
        let read;
        if (node.test === "tags") {
          let base = node.expr;
          while (base.capture !== undefined || base.test !== undefined) base = base.expr;
          for (const name of symbolNames(base)) this.readKeysOf(name);
        } else {
          // A value test on a rule compares the join of the input values.
          let base = node.expr;
          while (base.capture !== undefined && !isCompoundCapture50(base) || base.test !== undefined || base.primary) base = base.expr ?? base.primary;
          const target = valueTarget(base, this.currentRule);
          if (target) this.valueReads.push({ targets: [target], shown: `the value test on ${shownTarget(target)}`, at: node.at, term: null, template: this.currentTemplate });
          if (target) read = this.valueRead(`the value test on ${shownTarget(target)}`, node.at);
        }
        /** @type {any} */
        const copy = { test: node.test };
        if (read !== undefined) VALUE_TEST_READS.set(copy, read);
        if (node.requirements) copy.requirements = node.requirements.map((/** @type {any} */ item) => this.requirementItem(item));
        // The origin test applies only to a terminal. On a parameter whose
        // actual is a rule, it fails where the recognizer applies it.
        let tested = node.expr;
        while (tested?.capture !== undefined && tested.expr) tested = tested.expr;
        if (node.test === "tags" && tested?.param !== undefined &&
            node.requirements.some((/** @type {any} */ item) => item.value?.tag === "_Elided")) {
          const name = `${this.path}!${this.failures50.size}`;
          this.failures50.set(name, new GencmuError("grammar", "the _Elided origin test applies only to a terminal, and the argument is a rule",
            { document: this.path, ...(node.at ? { line: node.at[0], column: node.at[1] } : {}) }));
          copy.requirements.push({ negated: true, value: { tag: ruleFaultFact(name) } });
        }
        if (node.value) {
          try {
            copy.value = node.value.const === undefined ? this.stringOperand(node.value) : {...node.value};
          } catch (error) {
            if (!(error instanceof GencmuError)) throw error;
            copy.value = {string:""};
            VALUE_TEST_FAILURES50.set(copy,this.refuseTag(error));
          }
        }
        copy.expr = this.body(node.expr, primary);
        return withWrittenAt50(node, copy);
      }
      case "marker": return { ...node };
      case "literal": return { literal: this.stringOperand(node.literal) };
      case "range": return { range: node.range.map((/** @type {any} */ item) => this.stringOperand(item)) };
      case "elidable": {
        // The recognizer spells the omitted-only head [+T<_Elided>] as a test
        // that the head lacks the hidden key of written tokens.
        const rewritten = omittedOnlyHead(node.optional);
        /** @type {any} */
        const copy = { ...node, optional: this.body(rewritten, primary) };
        if (node.default) {
          copy.default = this.stringOperand(node.default);
          // A default that fails its head test fails at its `≝` (grammar.js,
          // elidedTerminal).
          const site = DEFAULT_SITES50.get(node.default) ?? node.default.at;
          if (site && copy.default && typeof copy.default === "object") recipeLocations.set(copy.default, site);
        }
        return copy;
      }
      case "call":
        this.registerCall(node);
        return { ...node, args: node.args.map((/** @type {any} */ arg) => this.argument(arg)) };
      // A compound label (engine §3.5) lowers to the internal form of the
      // recognizer: its operand, then a capture of the empty expression,
      // which binds the name on each visit. Its tags are those of its
      // primary, or of the selected symbol of an unranked choice of plain
      // symbols, as for a termless rule.
      // A binder keeps its place, where a route that binds its name twice
      // fails (methods.js, BODY_MARKS50).
      case "captureSymbol": {
        if (isCompoundCapture50(node)) return this.compoundCapture(node, primary);
        /** @type {Record<string, any>} */
        const copy = {};
        for (const [key, value] of Object.entries(node)) copy[key] = this.body(value, primary);
        BODY_MARKS50.set(copy, { site: this.bodySite(node) });
        return copy;
      }
      // The composite forms hold only bodies, and the other leaves hold
      // only names, so each keeps its form.
      case "reference": return withWrittenAt50(node, { ref: node.ref });
      case "sequence": case "choice": case "ranked": case "subset": case "optional": case "chain": case "repeat":
      case "wildcard": case "empty": case "remainder": case "splice": case "parameter": {
        /** @type {Record<string, any>} */
        const copy = {};
        for (const [key, value] of Object.entries(node)) copy[key] = this.body(value, primary);
        // A splice keeps its written place, where it fails (grammar.js,
        // spliceFault50).
        const site = kind === "splice" ? DEFAULT_SITES50.get(node) ?? node.splice?.at ?? node.at : undefined;
        if (site) recipeLocations.set(copy, site);
        return copy;
      }
      default: return this.fail(`read ${kind === undefined ? "this body" : `the body form ${kind}`}`, node.at);
    }
  }

  /**
   * The internal form of a compound capture.
   * @param {any} node
   * @param {{name: any, synthetic: string, found?: boolean, used?: Set<string>}} primary
   * @returns {any}
   */
  compoundCapture(node, primary) {
    const outer = primary.found;
    primary.found = false;
    const choice = node.expr.choice;
    /** @type {string | undefined} */
    let sole;
    if (Array.isArray(choice) && choice.every((/** @type {any} */ route) => isSingleSymbol(route))) {
      sole = `${node.capture}_sole_`;
      while (primary.used?.has(sole)) sole += "_";
      primary.used?.add(sole);
    }
    const operand = sole === undefined ? this.body(node.expr, primary) :
      { choice: choice.map((/** @type {any} */ route) => {
        const lowered = this.body(route, primary);
        return lowered.capture !== undefined ? lowered : { capture: sole, expr: lowered };
      }) };
    const inside = !!primary.found;
    primary.found = outer || inside;
    /** @type {any} */
    let tags;
    const primaryName = inside ? primary.name : null;
    /** @type {string[]} */
    const soles = sole === undefined ? [] : [...new Set(operand.choice.map((/** @type {any} */ route) => route.capture))];
    if (primaryName !== null) tags = this.observe("tag-term", "rule", { method: "tags", receiver: { capture: primaryName }, args: [] });
    else if (sole !== undefined) {
      const parts = soles.map(name => ({ if: this.observe("presence", "rule", { captured: name }), then: this.observe("tag-term", "rule", { method: "tags", receiver: { capture: name }, args: [] }) }));
      tags = parts.length === 1 ? parts[0] : { union: parts };
    }
    /** @type {any} */
    const record = { name: node.capture, ...(tags ? { tags } : {}), ...(this.structural?.has(node.capture) ? { structural: true } : {}) };
    // The value status of the binding, which it gets where an early read
    // or a copy of its value reaches it (docs/engine.md, "Recognition reads
    // of a rule value"). Its bag is that of a termless node: its primary or
    // sole symbol, or else the stage defaults over its children.
    const rule = this.currentRule;
    const template = this.currentTemplate;
    const give = () => {
      if (record.status50) return;
      const supplier = this.valueSupplier(`${rule}: the compound binding $${node.capture} keeps a value that is not the join of its input`);
      /** @param {string} mode @param {any} [operand] */
      const status = (mode, operand = { emptySet: true }) => ({ method: NATIVE_VALUE_STATUS, receiver: { emptySet: true }, args: [{ string: mode }, operand, { string: supplier }] });
      /** @param {string} name */
      const inherit = name => status("inherit", { capture: name });
      /** @type {any} */
      let term;
      if (primaryName !== null) term = inherit(primaryName);
      else if (sole !== undefined) {
        const parts = soles.map(name => ({ if: this.observe("presence", "rule", { captured: name }), then: inherit(name) }));
        term = parts.length === 1 ? parts[0] : { union: parts };
      } else term = this.defaultsStatus(status);
      record.status50 = term;
      record.supplier50 = supplier;
      if (JSON.stringify(term).includes('"children"')) record.join50 = status("children");
      this.valueStatuses.push({ rule: compoundRuleName(rule, node.capture), copy: null, choice: null, sole: null, wrap: false,
        symbols: bodySymbols(node.expr, template).map(name => this.qualified(name)) });
    };
    if (!this.compoundStatuses.has(node.capture)) this.compoundStatuses.set(node.capture, []);
    this.compoundStatuses.get(node.capture)?.push(give);
    if (this.valuedCompounds.has(node.capture)) give();
    record.site50 = this.bodySite(node);
    return { seq: [operand, { capture: node.capture, expr: { empty: true } }], compound50: record };
  }

  /**
   * The type faults of the shared clauses of a rule, by the capture slots
   * that its alternatives share. A read of a name that is a list on one
   * alternative and a node on another refuses where it runs.
   * @param {any} rule
   * @returns {Map<any, {description: string, mixed?: boolean}>}
   */
  clauseFaults(rule) {
    /** @type {Map<any, {description: string, mixed?: boolean}>} */
    const faults = new Map();
    const slots = rule.alternatives.map((/** @type {any} */ alternative) => captureSlots50(this.bodies?.get(alternative) ?? alternative.expr));
    const { shared, mixed } = sharedSlots50(slots);
    this.listSlots = new Set(slots.flatMap((/** @type {Map<string, boolean>} */ slot) => [...slot].filter(([, list]) => list).map(([name]) => name)));
    for (const condition of rule.conditions ?? []) {
      for (const [node, description] of typeFaults50(condition, { slots: shared, truth: true, constantType: name => this.constantType(name) })) faults.set(node, { description });
      if (!mixed.size) continue;
      /** @type {any[]} */
      const pending = [condition];
      while (pending.length) {
        const node = pending.pop();
        if (!node || typeof node !== "object") continue;
        if (Array.isArray(node)) {
          for (const each of node) pending.push(each);
          continue;
        }
        const read = node.receiver?.capture ?? ((node.op === "≅" || node.op === "≇") ? node.left?.capture : undefined);
        if (typeof read === "string" && mixed.has(read) && !faults.has(node)) {
          faults.set(node, { description: `read $${read}, which binds a list on one alternative and a node on another`, mixed: true });
        }
        for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
      }
    }
    return faults;
  }

  /**
   * The type faults of the terms of an alternative, by its capture slots.
   * @param {any} rule
   * @param {any} alternative
   * @param {any} written the body of the alternative
   * @returns {Map<any, {description: string}>}
   */
  termFaults(rule, alternative, written) {
    /** @type {Map<any, {description: string}>} */
    const faults = new Map();
    const slots = captureSlots50(written);
    this.listSlots = new Set([...slots].filter(([, list]) => list).map(([name]) => name));
    for (const term of [rule.term, alternative.term]) {
      if (!term) continue;
      for (const [node, description] of typeFaults50(term, { slots, nodeTerm: true, constantType: name => this.constantType(name) })) faults.set(node, { description });
      // A shared term can read a capture that this alternative does not
      // declare. The read fails where the term reaches it. In a truth
      // position, such a capture is false, as the evaluator gives it
      // (docs/notation.md, "Rule bags").
      /** @type {[any, boolean][]} */
      const pending = [[term, false]];
      /** @param {any} node */
      const absent = node => typeof node?.capture === "string" && node.capture !== "" && !slots.has(node.capture);
      while (pending.length) {
        const [node, truth] = /** @type {[any, boolean]} */ (pending.pop());
        if (!node || typeof node !== "object") continue;
        if (Array.isArray(node)) {
          for (const item of node) pending.push([item, truth]);
          continue;
        }
        if (node.method === "present" && node.receiver?.capture !== undefined) continue;
        // A read that needs the capture: the node in a place that is not a
        // truth position, the receiver of a method or a property, either
        // side of an operator, the operand of a map or a flattening, and
        // the argument of a call.
        const reads = truth ? [] : [node];
        if (node.method !== undefined || node.property !== undefined) reads.push(node.receiver);
        reads.push(node.source, node.value, node.left, node.right, node.map, node.flatten, node.arg);
        for (const read of reads) if (absent(read) && !faults.has(node)) faults.set(node, { description: `$${read.capture} is absent from this expansion` });
        if (node.lambda !== undefined) continue;
        for (const [key, value] of Object.entries(node)) {
          if (key === "at" || !value || typeof value !== "object") continue;
          const truthPart = key === "not" || key === "all" || key === "any" || key === "if" || key === "guard" ||
            ((key === "then" || key === "else") && (node.else === undefined || truth));
          pending.push([value, truthPart]);
        }
      }
    }
    return faults;
  }

  /**
   * The type of a constant that a read in a rule selects, where its written
   * form fixes it: a string or a pattern. Undefined for any other form.
   * @param {string} name
   * @returns {string | undefined}
   */
  constantType(name) {
    if (name === "INPUTS") return undefined;
    const form = this.constantForm(name);
    // A written bag can hold values, but a key set fits wherever such a bag
    // does, so the key set stands for both.
    return form === "strings" ? "list" :
      form === "string" || form === "pattern" || form === "keys" ? form : undefined;
  }

  /**
   * Raises the type fault of an operation that the typing walk knows, where
   * recognition reaches it (validate.js, typeFaults50).
   * @param {any} node
   */
  checkTypes(node) {
    // Evaluation reaches these operands before the check of the record, so
    // a fault of one of them comes first (docs/engine.md, "Load and specialization"). A
    // lowering can take an operand as it is, so its fault is raised here.
    for (const operand of firstOperands50(node)) this.checkTypes(operand);
    const fault = node && typeof node === "object" ? this.typeFaults.get(node) : undefined;
    if (fault === undefined) return;
    if (node.difference && this.structuralDifference(node) || computedComparison(node)) return;
    // A node with no place of its own stands at the place of the record
    // around it, as a written diagnostic gives it (validate.js, withOwner50).
    const at = node.at ?? this.ownerAt;
    const site = { document: this.path, ...(at ? { line: at[0], column: at[1] } : {}) };
    if (fault.mixed) throw refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet ${fault.description}`, site));
    throw new GencmuError("grammar", fault.description, site);
  }

  /**
   * Gives each binding of a compound label of the rule in hand a value
   * status, where an early read or a copy of its value reaches it.
   * @param {string} capture
   */
  valueCompound(capture) {
    this.valuedCompounds.add(capture);
    for (const give of this.compoundStatuses.get(capture) ?? []) give();
  }

  /**
   * Why the recognizer cannot match a compound binding against a written
   * pattern: one that lists children, or one that a parameter supplies.
   * A constant or a function can give the pattern in any of its versions.
   * Null where it can match it.
   * @param {any} node
   * @param {Set<string>} [seen]
   * @returns {string | null}
   */
  compoundPatternProblem(node, seen = new Set()) {
    if (!node || typeof node !== "object") return null;
    if (Array.isArray(node)) {
      for (const item of node) {
        const problem = this.compoundPatternProblem(item, seen);
        if (problem) return problem;
      }
      return null;
    }
    if (node.param !== undefined) return "a pattern that a parameter supplies";
    if (Array.isArray(node.children)) return "a pattern that lists children";
    const name = typeof node.const === "string" ? node.const : typeof node.apply === "string" ? node.apply : typeof node.constant === "string" ? node.constant : null;
    if (name !== null) {
      for (const [index, version] of (this.stage.constants.get(name) ?? []).entries()) {
        const key = `${name}#${index}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const problem = this.compoundPatternProblem(version.record.value, seen);
        if (problem) return problem;
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "at" || !value || typeof value !== "object") continue;
      const problem = this.compoundPatternProblem(value, seen);
      if (problem) return problem;
    }
    return null;
  }

  /** @param {any} value */
  requirement(value) {
    if (value.tag !== undefined || value.param !== undefined) return { ...value };
    if (value.const !== undefined) return this.constantRead(value, "keys");
    return this.fail("read this requirement", value.at);
  }

  /** @param {any} node */
  stringOperand(node) {
    if (node.string !== undefined) return { string: node.string };
    if (node.const !== undefined) return this.constantRead(node);
    if (node.param !== undefined) return { ...node };
    return this.fail("read this string operand", node.at);
  }

  /** @param {any} node */
  pattern(node) {
    this.notePatternReaders(node);
    // A test record of DOM 50 keeps its position, which the pattern checks
    // of the recognizer do not admit on a test (docs/output.md, "Source positions and nesting").
    return this.patternCalls(withoutTestPositions(node));
  }

  /**
   * A pattern with the arguments of each call atom in the recognizer's
   * form, as a call in a body has them.
   * @param {any} node
   * @param {string} [document]
   * @returns {any}
   */
  patternCalls(node,document = this.path) {
    if (Array.isArray(node)) return node.map(item => this.patternCalls(item,document));
    if (!node || typeof node !== "object") return node;
    const copy = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, key === "args" ? value : this.patternCalls(value,document)]));
    copyPatternLocation(node, copy);
    patternDocuments.set(copy,document);
    if (typeof node.call === "string" && Array.isArray(node.args)) {
      this.noteCall(node);
      copy.args = node.args.map((/** @type {any} */ arg) => this.argument(arg));
    }
    return copy;
  }

  /**
   * A tag test of a rule atom in a tree pattern reads the keys of that rule,
   * as a body filter does. A rule term that cannot be translated then fails
   * at load, and is not dropped.
   * @param {any} pattern
   */
  notePatternReaders(pattern) {
    /** @type {any[]} */
    const stack = [pattern];
    while (stack.length) {
      const node = stack.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) stack.push(item);
        continue;
      }
      if (node.test === "tags") {
        let base = node.expr;
        while (base && (base.test !== undefined || base.capture !== undefined)) base = base.expr;
        if (typeof base?.name === "string") this.readKeysOf(base.name);
        else if (typeof base?.call === "string") this.readKeysOf(base.call);
        else if (typeof base?.param === "string") this.readKeysOf("@" + base.param);
      } else if (node.test === "=" || node.test === "≠") {
        // A value test of a rule atom compares the join of the input values.
        let base = node.expr;
        while (base && (base.test !== undefined || base.capture !== undefined)) base = base.expr;
        const target = typeof base?.name === "string" ? { ref: base.name } : valueTarget(base, this.currentRule);
        if (target) this.valueReads.push({ targets: [target], shown: `the value test of the pattern atom ${shownTarget(target)}`, at: node.at, term: null, template: this.currentTemplate });
      }
      if (typeof node.call === "string" && Array.isArray(node.args)) this.noteCall(node);
      if (typeof node.constant === "string") this.noteConstantRead(node.constant, node.at);
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") stack.push(value);
    }
  }

  /**
   * The recognizer clauses of one written clause. A conjunction stays one
   * clause. A universal predicate on a capture inside
   * a repetition becomes the predicate on the capture: the recognizer
   * checks a clause that names such a capture on each of its items, and an
   * empty list has none, as `.all` requires (docs/notation.md, "Conditions").
   * @param {any} node
   * @returns {any[]}
   */
  clauses(node) {
    const outer = this.ownerAt;
    if (node?.at) this.ownerAt = node.at;
    try {
      return this.clauseParts(node);
    } finally {
      this.ownerAt = outer;
    }
  }

  /**
   * Lowers a part of a written record, whose place a node with no place of
   * its own takes (checkTypes).
   * @template T
   * @param {any} at
   * @param {() => T} run
   * @returns {T}
   */
  owned(at, run) {
    if (!at) return run();
    const outer = this.ownerAt;
    this.ownerAt = at;
    try {
      return run();
    } finally {
      this.ownerAt = outer;
    }
  }

  /**
   * The lowered parts of a condition (clauses).
   * @param {any} node
   * @returns {any[]}
   */
  clauseParts(node) {
    // A type fault of the clause itself fails where the clause runs. A
    // closed clause runs in the evaluator, which checks each operation
    // after its operands (truthOf).
    try {
      if (!isClosed(node) || this.loweringClosed) this.checkTypes(node);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return [this.failing(error, node)];
    }
    // A conjunction stays one condition. A shared condition applies where
    // the alternative declares every capture of the whole condition, and a
    // ranked check reads the whole condition (engine §3.6).
    if (Array.isArray(node.all)) {
      const parts = node.all.flatMap((/** @type {any} */ item) => this.clauses(item));
      // A constant part folds into the conjunction.
      if (parts.includes(DOM_FALSE)) return [DOM_FALSE];
      const kept = parts.filter((/** @type {any} */ part) => part !== DOM_TRUE);
      return kept.length === 0 ? [DOM_TRUE] : kept.length === 1 ? kept : [{ all: kept }];
    }
    if (node.any?.length === 2) {
      const [guard, predicate] = node.any;
      // A required item supplies a visit for the guard even when its
      // first evaluation fails. An optional list can have no such visit.
      if (isItemPredicate(predicate, this) && guard.op === "=" &&
          [guard.left, guard.right].every((/** @type {any} */ operand) => operand.param !== undefined || operand.string !== undefined) &&
          this.bodies && [...this.bodies.values()].every((/** @type {any} */ body) => (minBindings(body, true).get(predicate.receiver.capture) ?? 0) > 0)) {
        return [orderedFold("any", [this.truth(guard), this.itemTruth(predicate.args[0], predicate.receiver.capture)])];
      }
    }
    if (isItemPredicate(node, this)) return [this.itemTruth(node.args[0], node.receiver.capture)];
    // A guard outside the braces holds for each item: G ⟹ ∀x P(x) is
    // ∀x (G ⟹ P(x)), which an item condition of the braces tests.
    if (node.if !== undefined && node.else === undefined && isItemPredicate(node.then, this) && !capturesOfNode(node.if).has(node.then.receiver.capture)) {
      const test = this.truth(node.if);
      if (test === DOM_FALSE) return [DOM_TRUE];
      let item;
      try {
        this.checkTypes(node.then);
        item = this.itemTruth(node.then.args[0], node.then.receiver.capture);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        item = this.failing(error, node.then);
      }
      return [test === DOM_TRUE ? item : { if: test, then: item }];
    }
    return [this.truth(node)];
  }

  // A function constant of this document applied to a capture, with the
  // capture in place of its parameter, or null.
  /** @param {any} node */
  inline(node) {
    if (node?.apply === undefined) return null;
    // A call that enters a running call of the same function on the same
    // argument closes a cycle of constants (docs/notation.md, "Constants").
    const key = JSON.stringify([node.apply, stripPlaces(node.arg)]);
    const site = { document: this.path, ...(node.at ? { line: node.at[0], column: node.at[1] } : {}) };
    if (this.inlining.includes(key)) throw new GencmuError("grammar", `a cycle of constants reaches $${node.apply}`, site);
    if (this.inlining.length >= MAX_INLINING) throw refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet inline calls nested deeper than ${MAX_INLINING}`, site));
    return inlineFunction(node, this.stage.constants, false, this.definingSite);
  }

  /**
   * Lowers the body of an inlined call, with the call on the stack of the
   * calls being inlined.
   * @template T
   * @param {any} node the call
   * @param {() => T} lower
   * @returns {T}
   */
  inlinedCall(node, lower) {
    this.inlining.push(JSON.stringify([node.apply, stripPlaces(node.arg)]));
    try {
      return lower();
    } finally {
      this.inlining.pop();
    }
  }

  // A condition: an expression in a truth position. In a clause of a rule, a
  // part that the bridge cannot lower, or whose written form is wrong, fails
  // where the recognizer reaches it, and not at load (docs/engine.md, "Load
  // and specialization"). The smallest truth position around the fault fails,
  // so a short circuit still skips it.
  /**
   * @param {any} node
   * @returns {any}
   */
  truth(node) {
    const outer = this.ownerAt;
    if (node?.at) this.ownerAt = node.at;
    try {
      let condition;
      try {
        condition = withWrittenAt50(node, this.truthOf(node));
      } catch (error) {
        if (!this.dormant || !(error instanceof GencmuError)) throw error;
        condition = this.failing(error, node);
      }
      const endpoint = node.method === "live-prefix" ? node.args[1] : null;
      if (!endpoint || !node.args[0].rule || node.receiver.capture === undefined || endpoint.capture === undefined ||
          this.listSlots.has(node.receiver.capture) || this.listSlots.has(endpoint.capture)) return condition;
      // Both captures belong to the same proof. Read their spans together
      // after the last binding, before the query enters its named target.
      const id = `${this.path}!${this.failures50.size}`;
      this.failures50.set(id, new GencmuError("grammar", "invalid live-prefix endpoint", this.bodySite(endpoint.at ? endpoint : node)));
      const bounds = this.observe("span", this.receiverKind(node.receiver), {
        method: NATIVE_ENDPOINT, receiver: { capture: node.receiver.capture },
        args: [{ capture: endpoint.capture }, { string: id }],
      }, node.at);
      return { all: [bounds, condition] };
    } finally {
      this.ownerAt = outer;
    }
  }

  /**
   * The private fact of a node whose keys have no tag form here: a reader
   * of its tags raises the error (methods.js, refuseFact).
   * @param {GencmuError} error
   * @param {import("../methods.js").Reach} [reach] the keys whose reads raise it, where not every key
   */
  refuseTag(error, reach = undefined) {
    const name = `${this.path}!${this.failures50.size}`;
    this.failures50.set(name, error);
    return reach ? keyedRefuseFact(name, reach) : refuseFact(name);
  }

  /**
   * A condition that raises a failure where the recognizer reaches it. It
   * reads the free captures of its written part, so it becomes ready where
   * the part would, and a shared clause applies where the part would.
   * @param {GencmuError} error
   * @param {any} node the written part
   * @returns {any}
   */
  failing(error, node) {
    if (["live-prefix", "waiting-for", "caller-takes"].includes(node.method)) REQUEST_FAILURES50.add(error);
    const name = `${this.path}!${this.failures50.size}`;
    this.failures50.set(name, error);
    // Only the captures of the rule give readiness. A binder of a predicate
    // or a map is no capture, and a condition that read it would stand on
    // no production. A capture inside flat braces binds in the helper of
    // the braces, which a part of the rule never reads, so the failure
    // waits for the rest of its captures, or for the rule itself.
    // A binding test decides without a bound capture, so a shared clause
    // on a unit that lacks the capture still runs its failure.
    const free = [...readCaptures(node)].filter(capture => capture === "" || this.captureTargets.has(capture) || this.compounds.has(capture));
    const captures = free.filter(capture => !this.braceCaptures.has(capture) || this.itemScope.has(capture));
    if (!captures.length && free.length) captures.push("");
    /** @param {string[]} names */
    const fails = names => {
      const reads = names.map(capture => {
        const term = { method: "tags", receiver: { capture }, args: [] };
        this.observed.add(term);
        return term;
      });
      return { method: NATIVE_FAILS, receiver: reads.length === 0 ? { emptySet: true } : reads.length === 1 ? reads[0] : { union: reads }, args: [{ string: name }] };
    };
    // A list can be empty on a route, where the slot still stands and the
    // part still runs (docs/notation.md, "Captures"). There the failure
    // waits for the other captures only.
    // The item of a predicate on a list is one node.
    const lists = captures.filter(capture => this.listSlots.has(capture) && !this.itemScope.has(capture));
    if (!lists.length) return fails(captures);
    const present = lists.map(capture => {
      const test = { captured: capture };
      this.observed.add(test);
      return test;
    });
    const all = present.length === 1 ? present[0] : { all: present };
    // On the empty route, the failure waits for the other captures, or for
    // the rule itself, and never runs before the list could stand.
    const rest = captures.filter(capture => !lists.includes(capture));
    return { all: [{ any: [{ not: all }, fails(captures)] }, { any: [all, fails(rest.length ? rest : [""])] }] };
  }

  /**
   * The lowered parts of a shared clause, marked with the alternatives that
   * admit it (docs/engine.md, "3.6 Clauses"). An alternative admits the
   * clause where it declares every capture that the written clause reads,
   * after a binding test of a missing capture gives false. The decision
   * reads no constant. A clause that no alternative admits runs nowhere.
   * @param {any} copy the lowered rule, with its lowered alternatives
   * @param {any} rule the written rule
   * @param {any} node the written clause
   * @param {any[]} parts its lowered parts
   * @returns {any[]}
   */
  clauseUnits(copy, rule, node, parts) {
    if (rule.alternatives.length < 2) return parts;
    const admits = rule.alternatives.map((/** @type {any} */ alternative) => conditionApplies50(node, captureSlots50(this.bodies?.get(alternative) ?? alternative.expr)));
    if (admits.every(Boolean)) return parts;
    if (!admits.some(Boolean)) return [];
    const units = new Set(copy.alternatives.flatMap((/** @type {any} */ alternative, /** @type {number} */ index) =>
      admits[index] ? [BODY_MARKS50.get(alternative.expr)?.routes?.unit] : []).filter(Boolean));
    for (const part of parts) {
      if (part === DOM_TRUE || part === DOM_FALSE || !part || typeof part !== "object") continue;
      BODY_MARKS50.set(part, { ...BODY_MARKS50.get(part), units });
    }
    return parts;
  }

  /**
   * The lowered parts of a condition, where the helper of flat braces can
   * run each part that reads an item capture of those braces. A part that
   * the helper cannot run, such as one that reads the items of two pairs of
   * braces or a capture bound after the braces, refuses where the rule
   * completes (dom.js, itemCaptureProblem).
   * @param {any} copy the lowered rule, with its lowered alternatives
   * @param {any} node the written condition
   * @param {any[]} parts its lowered parts
   * @returns {any[]}
   */
  itemConditions(copy, node, parts) {
    if (!this.braceCaptures.size) return parts;
    const rule = { ...copy, conditions: [] };
    return parts.map(part => {
      if (part === DOM_TRUE || part === DOM_FALSE) return part;
      const problem = itemCaptureProblem(rule, () => false, [{ kind: "condition", clause: part, names: capturesMentioned(part) }]);
      // A clause that no unit admits runs nowhere, which is no fault.
      if (problem === null || / applies to no production$/.test(problem)) return part;
      try {
        // A node equality on a compound binding is a fault of the grammar,
        // which comes before what recognition cannot do.
        const equality = compoundEquality(node, this.compounds);
        if (equality) {
          const at = equality.at ?? node.at;
          throw new GencmuError("grammar", `node equality cannot compare ${equality.shown}`, { document: this.path, ...(at ? { line: at[0], column: at[1] } : {}) });
        }
        return this.fail(`run this condition on the items of its braces, because ${problem.replace(/^a condition of \S+ /, "it ")}`, node.at);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        return this.failing(error, node);
      }
    });
  }

  /**
   * The truth of a predicate on each item of a captured list, where the
   * capture stands for the item. Inside it, a part that waits for a
   * reader waits for the item.
   * @param {any} predicate
   * @param {string} name
   * @returns {any}
   */
  itemTruth(predicate, name) {
    const outer = this.itemScope.has(name);
    this.itemScope.add(name);
    try {
      return this.truth(itemAsCapture(predicate, name));
    } finally {
      if (!outer) this.itemScope.delete(name);
    }
  }

  /**
   * @param {any} node
   * @returns {any}
   */
  truthOf(node) {
    // A closed part runs in the evaluator, which checks each operation
    // after its operands, so a failing constant comes first (closed50).
    if (!isClosed(node) || this.loweringClosed) this.checkTypes(node);
    if (node.method === "caller-takes" && node.receiver?.capture !== undefined &&
        ["token", "omitted", "compound"].includes(this.receiverKind(node.receiver))) {
      throw new GencmuError("grammar", "caller-takes needs a completed rule call", this.bodySite(node));
    }
    if (["live-prefix", "caller-takes", "waiting-for"].includes(node.method)) {
      const receiver = node.receiver;
      const caller = node.method === "caller-takes";
      const waiting = node.method === "waiting-for";
      const endpoint = waiting ? null : node.args[caller ? 0 : 1];
      /** @param {string} description @param {any} at */
      const error = (description, at) => new GencmuError("grammar", description, this.bodySite(at));
      if (receiver.capture === undefined || this.listSlots.has(receiver.capture) && !this.itemScope.has(receiver.capture)) {
        throw error(caller ? "caller-takes needs a completed rule call" : node.method + " needs an ordinary occurrence", node);
      }
      if (endpoint && endpoint.capture === undefined) throw error(caller ? "invalid caller-takes head" : "invalid live-prefix endpoint", endpoint);
      /** @param {any} arg */
      const target = arg => arg.rule ? {rule:arg.rule} : this.target(arg);
      const site = JSON.stringify([this.path,node.at,endpoint?.at ?? node.at]);
      return this.observe("span", this.receiverKind(receiver), {method:NATIVE_PREFIX, receiver:{capture:receiver.capture},
        args:[{string:node.method}, caller ? {string:""} : target(node.args[0]), endpoint ? {capture:endpoint.capture} : {string:""},
          waiting ? target(node.args[1]) : {string:""}, {string:site}]},node.at);
    }
    const inlined = this.inline(node);
    if (inlined) return this.inlinedCall(node, () => this.truth(inlined));
    // A closed expression reads only constants and literals. The stage
    // evaluates it for its features and input, before recognition. Its
    // lowered form stands beside it: where the early evaluation fails, the
    // recognizer evaluates the part itself, only where the condition
    // reaches it, as a short circuit asks (docs/engine.md §10).
    if (isClosed(node) && !this.loweringClosed) {
      this.hasClosed = true;
      return { closed50: this.origin({ closed: node, owner: this.ownerAt, ...this.closedFallback(node) }) };
    }
    // A formal receiver can change the method's category at its use.
    // Read a closed predicate after binding its operands for this call.
    if (closedFormalReceiver(node)) {
      const term = { method: NATIVE_ARGUMENT, receiver: { emptySet: true }, args: [{ string: "unbound" }] };
      PARAMETER_TRUTHS50.set(term, { expression: node, document: this.path, at: node.at ?? this.ownerAt });
      return { op: "≠", left: term, right: { emptySet: true } };
    }
    if (node.param !== undefined) {
      const parameter = { ...node };
      PARAMETER_READERS50.set(parameter, { kind: "truth", at: node.at ?? this.ownerAt, message: "this operand does not have a truth value" });
      return { op: "≠", left: parameter, right: { emptySet: true } };
    }
    // A span is true where its input window holds a token.
    if (isSpan(node)) {
      let base = node;
      while (base.receiver) base = base.receiver;
      return this.observe("span", this.receiverKind(base), { method: "parse", receiver: this.expression(node), args: [{ body: { seq: [{ wildcard: true }, { remainder: true }] } }] }, node.at);
    }
    // A compound binding that each alternative binds once is present on
    // each visit, also around a ranked choice (docs/notation.md, "Ranked choices").
    if (node.capture !== undefined && this.compounds.has(node.capture) &&
        this.bindings?.every((/** @type {any} */ counts) => counts.min.get(node.capture) >= 1)) return DOM_TRUE;
    // The occurrence itself is present wherever a condition reads it.
    if (node.capture !== undefined) return node.capture === "" ? DOM_TRUE : this.observe("presence", this.receiverKind(node), { captured: node.capture }, node.at);
    // .present says what the bare name says, on a node and on a list
    // (docs/notation.md, "Captures"). The item of a predicate is bound.
    if (node.method === "present" && node.receiver?.method === "children" && this.viewResult(node.receiver.receiver)) {
      this.viewReceiverError(node.receiver);
    }
    if (this.viewResult(node) || node.method === "present" && this.viewResult(node.receiver)) {
      const made = { method:NATIVE_VIEW_PRESENT, receiver:this.treeOperand(node.receiver ?? node), args:[] };
      this.observed.add(made);
      return made;
    }
    if (isPresence(node)) return node.receiver.item ? DOM_TRUE : this.truth(node.receiver);
    // A predicate of presence holds of each item of a list.
    if ((node.method === "all" || node.method === "any") && node.receiver?.capture && node.args[0]?.lambda !== undefined &&
        isPresence(node.args[0].body, node.args[0].lambda)) {
      return node.method === "all" ? DOM_TRUE : this.observe("presence", "list", { captured: node.receiver.capture }, node.at);
    }
    // A constant part folds into its connective, since the recognizer reads
    // a constant only as a whole condition.
    if (node.not) {
      const inner = this.truth(node.not);
      return inner === DOM_TRUE ? DOM_FALSE : inner === DOM_FALSE ? DOM_TRUE : { not: inner };
    }
    if (node.all || node.any) return orderedFold(node.all ? "all" : "any", (node.all ?? node.any).map((/** @type {any} */ item) => this.truth(item)));
    if (node.if !== undefined && node.else === undefined) return orderedImplication(this.truth(node.if), () => this.truth(node.then));
    if (node.if !== undefined && node.else !== undefined) {
      const test = this.truth(node.if);
      if (test === DOM_TRUE || test === DOM_FALSE) return this.truth(test === DOM_TRUE ? node.then : node.else);
      return { any:[{ all:[test,this.truth(node.then)] }, { all:[{ not:test },this.truth(node.else)] }] };
    }
    if (node.method === "classify" && node.receiver.const !== undefined) {
      return { op: "≠", left: this.tagsOf(node), right: { emptySet: true } };
    }
    if (node.method === "parse" || node.method === "error-free" ||
        node.method === "followed-by" || node.method === "preceded-by") return this.expression(node);
    // A predicate on a capture that binds at most one node: .all(P) holds
    // where the capture is absent or P holds of it, .any(P) where it is
    // present and P holds of it.
    if ((node.method === "all" || node.method === "any") && node.receiver?.capture && node.args[0]?.lambda !== undefined &&
        (this.atMostOne?.has(node.receiver.capture))) {
      /** @type {any} */
      const test = this.itemTruth(node.args[0], node.receiver.capture);
      const bound = this.observe("presence", this.receiverKind(node.receiver), { captured: node.receiver.capture }, node.at);
      if (test === DOM_TRUE) return node.method === "all" ? DOM_TRUE : bound;
      if (test === DOM_FALSE) return node.method === "all" ? { not: bound } : DOM_FALSE;
      return node.method === "all" ? { if: bound, then: test } : { all: [bound, test] };
    }
    // A presence or payload test of a key that is not visible, and a
    // comparison of a payload, read the hidden tags of the key.
    // A token of the stage input carries the hidden key of each payload, so
    // .has-value of a visible key reads it too.
    if (node.method === "has-value" && node.args[0]?.key !== undefined && isVisibleKey(node.args[0].key) && node.receiver?.capture !== undefined) {
      const symbol = this.captureSymbols.get(node.receiver.capture);
      if (typeof symbol === "string" && !/^[a-z]/.test(symbol)) {
        return { op: "⊆", left: { tag: payloadTag(node.args[0].key) }, right: this.receiverTags(node.receiver) };
      }
    }
    const fieldSet = ["keys","flags","classes"].includes(node.receiver?.method) ? node.receiver.method : undefined;
    const fieldReceiver = fieldSet ? node.receiver.receiver : node.receiver;
    const field = node.property ?? node.args?.[0]?.key;
    if (field !== undefined && (this.viewResult(fieldReceiver) ||
        fieldSet && fieldReceiver?.capture !== undefined) &&
        (node.property !== undefined || node.method === "has" || node.method === "has-value")) {
      const tags = this.receiverTags(fieldReceiver,node);
      if (fieldSet === "flags" && !isVisibleKey(field) || fieldSet === "classes" && !CLASS_KEY.test(field)) {
        return {all:[{op:"⊆",left:{emptySet:true},right:tags},REACHED_FALSE]};
      }
      const key = node.method === "has-value" && !fieldSet ? payloadTag(field) : isVisibleKey(field) ? field : presentTag(field);
      const present = {op:"⊆",left:{tag:key},right:tags};
      if (fieldSet) return node.method === "has-value" ? {all:[present,REACHED_FALSE]} : present;
      return node.property !== undefined ? this.selectorTruth(node,field,present,tags) : present;
    }
    if ((node.method === "has" || node.method === "has-value") && node.args[0]?.key !== undefined && !isVisibleKey(node.args[0].key)) {
      const tag = node.method === "has" ? presentTag(node.args[0].key) : payloadTag(node.args[0].key);
      return { op: "⊆", left: { tag }, right: this.receiverTags(node.receiver) };
    }
    const payload = this.payloadComparison(node);
    if (payload) return payload;
    // A predicate on a forest tests the keys of its roots, where each
    // disjunct of the predicate tests one key of the root.
    if ((node.method === "any" || node.method === "all") && (node.receiver?.method === "parse" || node.receiver?.method === "error-free")) {
      const forest = this.forestPredicate(node);
      if (forest) return forest;
    }
    // A predicate on each n-gram of a string reads the set of n-grams. A
    // list of n-grams and its set give the same answer to .all and .any.
    if ((node.method === "all" || node.method === "any") && node.receiver?.method === "ngrams") {
      const grams = { method: "ngrams", receiver: this.string(node.receiver.receiver), args: [{ integer: node.receiver.args[0].integer }] };
      const test = ngramPredicate(node.args[0]);
      if (test) {
        const set = test.op === "∈" ? this.strings(test.right) : setOf([this.string(test.right)]);
        const inside = test.op === "∈" || test.op === "=";
        if (node.method === "all") return { op: inside ? "⊆" : "=", left: inside ? grams : { intersection: [grams, set] }, right: inside ? set : { emptySet: true } };
        return { op: "≠", left: inside ? { intersection: [grams, set] } : { difference: [grams, set] }, right: { emptySet: true } };
      }
    }
    // A forest has a root with a visible key where the union of the keys
    // of its roots has that key.
    if (node.method === "any" && (node.receiver?.method === "parse" || node.receiver?.method === "error-free") &&
        node.args[0]?.lambda === "" && node.args[0].body?.property !== undefined && node.args[0].body.receiver?.item &&
        isVisibleKey(node.args[0].body.property)) {
      return { op: "⊆", left: { tag: node.args[0].body.property }, right: this.forestTags(node.receiver) };
    }
    // An overlap of two key sets is a nonempty intersection.
    if (node.method === "overlaps") {
      return { op: "≠", left: { intersection: [this.keySet(node.receiver), this.keySet(node.args[0])] }, right: { emptySet: true } };
    }
    if (node.op !== undefined) return this.comparison(node);
    // A read of a visible key with no value is a flag test. So is .has(k).
    const flag = node.property !== undefined && node.receiver ? node.property :
      node.method === "has" && node.args[0]?.key !== undefined ? node.args[0].key : undefined;
    if (flag !== undefined && isVisibleKey(flag) && flag !== "_Elided" && this.forestRoot &&
        (node.receiver?.item || node.receiver?.capture === this.forestRoot)) {
      return { op: "⊆", left: { tag: flag }, right: { forestRoot: true } };
    }
    if (flag !== undefined && isVisibleKey(flag) && flag !== "_Elided" && node.receiver?.capture !== undefined) {
      const symbol = this.captureSymbols.get(node.receiver.capture);
      // A leaf that a terminal reads has the key of that terminal, also
      // where it is omitted.
      const tags = this.capturedTags(node.receiver.capture);
      const present = symbol === flag ? this.observe("presence", this.receiverKind(node.receiver), { captured: node.receiver.capture }, node.at) :
        { op: "⊆", left: { tag: flag }, right: tags };
      if (node.method === "has") return present;
      return this.selectorTruth(node, flag, present, tags);
    }
    // A list of strings is true where it is not empty, as in ¬(A ∖ B) or
    // ¬$s.ngrams(1).
    if (isStringList(node)) {
      return { op: "≠", left: this.strings(node), right: { emptySet: true } };
    }
    // A key set is true where it is not empty (engine §10).
    if (isKeySetRecord(node) && node.method !== "classify") {
      return { op: "≠", left: this.tagsOf(node, node.at), right: { emptySet: true } };
    }
    // A key read on a key set, as in $x.flags'K, tests that set.
    if (flag !== undefined && isVisibleKey(flag) && flag !== "_Elided" && node.receiver && isKeySetRecord(node.receiver)) {
      return { op: "⊆", left: { tag: flag }, right: this.tagsOf(node.receiver, node.at) };
    }
    // Node equality on a compound binding fails where the comparison runs,
    // also inside a predicate that recognition cannot test.
    const equality = compoundEquality(node, this.compounds);
    if (equality) {
      const at = equality.at ?? node.at ?? this.ownerAt;
      throw new GencmuError("grammar", `node equality cannot compare ${equality.shown}`, { document: this.path, ...(at ? { line: at[0], column: at[1] } : {}) });
    }
    return this.fail("test this expression", node.at);
  }

  /**
   * The truth of a selector of a visible key of a captured node
   * (docs/engine.md, "Operators and truth"): false where the key is absent, true where it
   * is bare, and the truth of its payload where it has one. A list is true
   * where it has an item. A string or a number has no truth value, so it
   * fails at the selector. A payload that recognition cannot read refuses
   * there.
   * @param {any} node
   * @param {string} key
   * @param {any} present the test that the node has the key
   * @param {any} tags the tags of the node
   * @returns {any}
   */
  selectorTruth(node, key, present, tags) {
    const valued = { op: "⊆", left: { tag: payloadTag(key) }, right: tags };
    /** @param {any} value */
    const has = value => ({ op: "⊆", left: { tag: payloadTag(key, value) }, right: tags });
    // An input token whose payload the writes of the stage do not list
    // refuses where the selector reads it (stage.js, unreadPayload).
    this.domainReads.push({ key, at: node.at });
    const domain = this.hidden.domains.get(key);
    // Reading the fact of one value raises an unread payload of the key.
    const probe = has("");
    const unread = { any: [probe, { not: probe }] };
    const bad = domain ? domain.filter(value => typeof value === "string" || isNumber(value)).map(has) : null;
    const badTest = bad === null ? valued : bad.length === 0 ? NEVER : bad.length === 1 ? bad[0] : { any: bad };
    const fails = this.failing(new GencmuError("grammar", "this operand does not have a truth value",
      { document: this.path, ...(node.at ? { line: node.at[0], column: node.at[1] } : {}) }), node);
    const truthy = (domain ?? []).filter(value => Array.isArray(value) ? value.length > 0 : value !== null && typeof value === "object").map(has);
    const holds = truthy.length ? { any: [{ not: valued }, ...truthy] } : { not: valued };
    return { all: [{ if: { all: [valued, unread, badTest] }, then: fails }, present, holds] };
  }

  /**
   * The key set of a captured node by .classes, as a tag term.
   * @param {string} method
   * @param {string} capture
   */
  nodeKeys(method, capture) {
    return this.observe("key-set", this.receiverKind({ capture }), { method, receiver: { capture }, args: [] });
  }

  /**
   * Notes a recognition read of the value of a node, with the symbols that
   * its receiver can bind.
   * @param {any} receiver
   * @param {any} at
   * @returns {void}
   */
  noteValueRead(receiver, at) {
    while (receiver?.difference) receiver = receiver.difference[0];
    if (receiver?.else !== undefined) {
      this.noteValueRead(receiver.then,at);
      this.noteValueRead(receiver.else,at);
      return;
    }
    const inlined = this.inline(receiver);
    if (inlined) return this.inlinedCall(receiver, () => this.noteValueRead(inlined,at));
    const kind = this.receiverKind(receiver);
    if (kind === "token" || kind === "span") return;
    if (kind === "omitted") return this.fail(`read the value of ${this.shownReceiver(receiver)}, which can be an omitted leaf with a default`, at);
    const targets = receiver.capture === "" ? [{ ref: this.currentRule }] : this.captureTargets.get(receiver.capture) ?? [];
    if (!targets.length) return this.fail(`read the value of ${this.shownReceiver(receiver)}`, at);
    this.valueReads.push({ targets, shown: `the read of the value of ${this.shownReceiver(receiver)} in recognition`, at, term: this.inTagTerm, template: this.currentTemplate });
  }

  /**
   * Names a read of a value, which its diagnostic names.
   * @param {string} shown
   * @param {any} at
   * @returns {string}
   */
  valueRead(shown, at) {
    const name = `r${++valueNames}`;
    this.reads50.set(name, { shown, document: this.path, at });
    return name;
  }

  /**
   * Names a supplier of a value status.
   * @param {string} text
   * @returns {string}
   */
  valueSupplier(text) {
    const name = `s${++valueNames}`;
    this.suppliers50.set(name, text);
    return name;
  }

  /**
   * The value status of an alternative (methods.js, NATIVE_VALUE_STATUS):
   * the term of the effective writer of value, from the last entry of its
   * terms back, then its primary or its sole symbol, then the stage
   * defaults. An erased rule has the empty string. A writer that the
   * recognizer cannot compute gives no status, and a read of it refuses
   * where it runs.
   * @param {any} rule
   * @param {any} alternative
   * @param {string | null} primary the capture of the primary
   * @param {string | null} sole the capture of the sole symbol
   * @param {string} supplier
   * @returns {any}
   */
  valueChoice(rule, alternative, primary, sole, supplier) {
    /** @param {string} mode @param {any} [operand] */
    const status = (mode, operand = { emptySet: true }) => ({ method: NATIVE_VALUE_STATUS, receiver: { emptySet: true }, args: [{ string: mode }, operand, { string: supplier }] });
    if (rule.erased || rule.silent) return status("erased");
    const bottom = () => {
      if (primary !== null) return status("inherit", { capture: primary });
      if (sole !== null) return status("inherit", { capture: sole });
      return this.defaultsStatus(status);
    };
    const outer = this.inTagTerm;
    this.inTagTerm = rule.name;
    try {
      const entries = [rule.term, alternative.term].filter(Boolean).flatMap((/** @type {any} */ term) => this.inlined(term.bag));
      return this.valueLayers(entries, entries.length - 1, bottom, status) ?? status("none");
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return status("none");
    } finally {
      this.inTagTerm = outer;
    }
  }

  /**
   * The value status that the stage defaults give a node: the writers of
   * value from the last back. A gated writer gives way to the one below it
   * where its gate is off.
   * @param {(mode: string, operand?: any) => any} status
   * @returns {any}
   */
  defaultsStatus(status) {
    const layers = this.stage.defaults ?? [{ gates: [], form: "other" }];
    /** @param {string} form */
    const ofForm = form => status(form === "other" ? "none" : form);
    /** @type {any} */
    let below = ofForm(/** @type {any} */ (layers.at(-1)).form);
    for (let index = layers.length - 2; index >= 0; index--) {
      const gate = this.truth({ gates50: layers[index].gates });
      below = { union: [{ if: gate, then: ofForm(layers[index].form) }, { if: { not: gate }, then: below }] };
    }
    return below;
  }

  /**
   * The status of a copy of the value of a capture: that of the captured
   * node. A compound binding gets its own status, and the loader gives the
   * captured rules theirs.
   * @param {string} capture
   * @param {(mode: string, operand?: any) => any} status
   * @returns {any}
   */
  inheritStatus(capture, status) {
    if (capture === "") return status("none");
    if (this.compounds.has(capture)) this.valueCompound(capture);
    this.inherited.add(capture);
    const kind = this.receiverKind({ capture });
    if (kind === "omitted" || kind === "root") return status("none");
    return status("inherit", { capture });
  }

  /**
   * The value status of the entries of a bag up to an index, from the last
   * back: the status of the effective writer of value, guarded where its
   * entry has a guard, or the status of the layer below.
   * @param {any[]} entries
   * @param {number} index
   * @param {() => any} bottom the status of the layer below
   * @param {(mode: string, operand?: any) => any} status
   * @returns {any}
   */
  valueLayers(entries, index, bottom, status, source = false) {
    for (let at = index; at >= 0; at--) {
      const entry = entries[at];
      const writes = entry.kind === "write" ? entry.keys.includes("value") : entry.kind === "splat" || entry.key === "value";
      if (!writes) continue;
      // The status of the layers below runs once, so that a run of guarded
      // splats that give no value stays linear.
      /** @type {any} */
      let below;
      const rest = () => below ??= this.valueLayers(entries, at - 1, bottom, status, source) ?? status("none");
      let own;
      // A deletion leaves the node without value, which no early read can
      // read as the join of its input. In the bag of a splat, a deletion
      // leaves that bag without value, and a splat copies only the present
      // entries of its bag. So the bag around the splat keeps the layer
      // below it (docs/notation.md, "Constructors").
      if (entry.kind === "delete") own = source ? bottom() : status("absent");
      else if (entry.kind === "bare") own = status("none");
      else if (entry.kind === "write") own = this.storedStatus(entry.value, status);
      else if (entry.kind === "copy") own = entry.source?.capture !== undefined ? this.inheritStatus(entry.source.capture, status) : status("none");
      else own = this.splatStatus(entry.value, status, rest);
      if (own === undefined) continue;
      if (!isConditional50(entry)) return own;
      // A splat that gives no value leaves the status below, whatever its
      // guard, so the status needs no test.
      if (below !== undefined && own === below) return own;
      // A gate holds where the invocation turns its features on, and a
      // guard holds on the node.
      const before = this.snapshot();
      let test;
      try {
        test = this.entryTest(entry, true);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        this.restoreRecords(before);
        return status("none");
      }
      return { union: [{ if: test, then: own }, { if: { not: test }, then: rest() }] };
    }
    return bottom();
  }

  /**
   * The status of a written value: the input join of the node is equal,
   * and a string that the recognizer computes is compared at completion.
   * @param {any} value
   * @param {(mode: string, operand?: any) => any} status
   */
  storedStatus(value, status) {
    if (isOwnInputJoin(value)) return status("equal");
    const before = this.snapshot();
    try {
      const term = this.string(value);
      if (readsQuery(term)) {
        this.restoreRecords(before);
        return status("none");
      }
      return status("string", term);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      this.restoreRecords(before);
      if (isRefusal(error)) return status("none");
      // A writer whose operation fails gives that failure to a reader of
      // the value (earley.js, valueStatus).
      const name = `${this.path}!${this.failures50.size}`;
      this.failures50.set(name, error);
      return status("string", { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] });
    }
  }

  /**
   * The status of a splat that can give value: that of the writer of value
   * in a written bag, in the version of a constant that it reads, or in the
   * branch of a conditional that its test selects. A splat that gives no
   * value leaves the layer below.
   * @param {any} value
   * @param {(mode: string, operand?: any) => any} status
   * @param {() => any} below the status of the layer below the splat
   * @returns {any}
   */
  splatStatus(value, status, below) {
    // The bag of a splat is its own bag, which starts empty: an entry that
    // it lacks leaves the bag around the splat as it is.
    if (value?.bag) {
      const entries = this.inlined(value.bag);
      return this.valueLayers(entries, entries.length - 1, below, status, true);
    }
    if (value?.capture !== undefined) return this.inheritStatus(value.capture, status);
    if (value?.method === "select" && value.receiver?.capture !== undefined && Array.isArray(value.args[0]?.bag) &&
        value.args[0].bag.every((/** @type {any} */ entry) => entry.kind === "bare" && !entry.gates.length && !entry.guard)) {
      return value.args[0].bag.some((/** @type {any} */ entry) => entry.key === "value") ? this.inheritStatus(value.receiver.capture, status) : below();
    }
    if (value?.const !== undefined && value.const !== "INPUTS") {
      const version = this.writtenVersion(value.const);
      // A constant whose splat gives a fixed list of entries gives the
      // status of those entries.
      const flat = version && Array.isArray(version.value?.bag) ? this.flatEntries(version) : null;
      if (flat && flat !== SPLAT_LIMIT50) return this.valueLayers(flat, flat.length - 1, below, status, true) ?? below();
      /** @param {GencmuError} error */
      const failed = error => {
        const name = `${this.path}!${this.failures50.size}`;
        this.failures50.set(name, error);
        return status("failure", { string: name });
      };
      if (flat === SPLAT_LIMIT50) return failed(this.splatLimit(value.at));
      if (version) return this.constantSplat(version, value.at, failed, () => this.splatStatus(version.value, status, below));
    }
    if (value?.if !== undefined && value.else !== undefined) {
      const test = this.truth(value.if);
      return { union: [{ if: test, then: this.splatStatus(value.then, status, below) }, { if: { not: test }, then: this.splatStatus(value.else, status, below) }] };
    }
    // A classification gives the names of its classes. A written table
    // with no class named value gives no value.
    if (value?.method === "classify" && !this.tableNames(value.receiver, "value")) return below();
    // The flags and the classes of a node are user keys, which give no
    // value.
    if (value?.method === "flags" || value?.method === "classes") return below();
    return status("none");
  }

  /**
   * Whether a written classifier table can have a class of a name: a bag
   * that writes it, or a splat, a constant or another form that can.
   * @param {any} table
   * @param {string} name
   * @param {Set<string>} [seen] the constants on the path
   * @returns {boolean}
   */
  tableNames(table, name, seen = new Set(), none = new Set()) {
    if (table?.const !== undefined) {
      if (table.const === "INPUTS") return name !== "value" && name !== "image";
      if (seen.has(table.const)) return true;
      // A walk that finds no class met no cycle, since a cycle can have
      // one. So a constant that has none on one path has none on another,
      // and a table that reads it twice walks it once.
      if (none.has(table.const)) return false;
      const version = this.writtenVersion(table.const);
      const found = !version || this.tableNames(version.value, name, new Set([...seen, table.const]), none);
      if (!found) none.add(table.const);
      return found;
    }
    if (!Array.isArray(table?.bag)) return true;
    return table.bag.some((/** @type {any} */ entry) => entry.kind === "splat" ? this.tableNames(entry.value, name, seen, none)
      : entry.kind === "write" ? entry.keys.includes(name) : entry.key === name);
  }

  /**
   * The entries that a splat of a constant version gives, where its
   * written bag holds only bare entries, writes of closed values,
   * deletions and unguarded splats of such versions, with guards that read
   * no constant. A key takes its last entry whose guard and gates hold. So
   * an entry without a guard or a gate hides the entries of its key before
   * it, and an entry that comes again counts only where it comes last. The
   * answer keeps, for each key, its entries from the last one without a
   * guard or a gate, each once, in order. Null for any other version. The
   * answer of each version is kept, so a bag that splats one constant twice
   * reads it once.
   * @param {{value: any, site: {name: string, index: number}}} version
   * @returns {any[] | typeof SPLAT_LIMIT50 | null}
   */
  flatEntries(version) {
    const key = `${version.site.name}#${version.site.index}`;
    if (this.flatBags.has(key)) return this.flatBags.get(key) ?? null;
    if (hooks.work) countWork(hooks.work, "splatPreparations");
    let work = 0;
    // A version on the path of its own walk is in a cycle, which gives no
    // bag.
    this.flatBags.set(key, null);
    /** @type {Map<string, any[]> | null} */
    let byKey = new Map();
    /** @param {string} name @param {any} entry */
    const keep = (name, entry) => {
      const lists = /** @type {Map<string, any[]>} */ (byKey);
      const previous = isConditional50(entry) ? lists.get(name) ?? [] : [];
      work += previous.length + 1;
      if (work > SPLAT_WORK_LIMIT50) throw SPLAT_LIMIT50;
      let list = previous.filter(item => item !== entry);
      // A deletion with a guard leaves the key absent from the constant
      // where it holds, and a splat of an absent key leaves the bag around
      // it as it is. So the deletion does not move into that bag. Each
      // earlier entry of its key applies only where the deletion does not.
      if (entry.kind === "delete" && isConditional50(entry)) {
        for (const item of list) work += (item.cancel50?.length ?? 0) + 1;
        if (work > SPLAT_WORK_LIMIT50) throw SPLAT_LIMIT50;
        if (hooks.work) countWork(hooks.work, "splatWriters", list.length);
        list = list.map(item => ({ ...item, cancel50: [...(item.cancel50 ?? []), entry] }));
      } else list.push(entry);
      lists.delete(name);
      lists.set(name, list);
    };
    try {
      for (const entry of version.value.bag) {
        // A read of a constant in a guard or a value selects by the version
        // that holds it, so such an entry stays in its own bag.
        if (entry.guard && readsConstantOrCall(entry.guard)) {
          byKey = null;
          break;
        }
        if (entry.kind === "bare" || entry.kind === "delete") {
          keep(entry.key, entry);
          continue;
        }
        if (entry.kind === "write" && !readsConstantOrCall(entry.value)) {
          for (const name of entry.keys) {
            if (++work > SPLAT_WORK_LIMIT50) throw SPLAT_LIMIT50;
            if (hooks.work) countWork(hooks.work, "splatWriters");
            keep(name, { ...entry, keys: [name] });
          }
          continue;
        }
        const read = entry.kind === "splat" && !isConditional50(entry) && entry.value?.const !== undefined && entry.value.const !== "INPUTS" && !entry.value.args ? entry.value.const : null;
        if (read === null) {
          byKey = null;
          break;
        }
        // A read inside a constant selects from the version that holds it.
        const outer = this.definingSite;
        this.definingSite = version.site;
        /** @type {any[] | typeof SPLAT_LIMIT50 | null} */
        let inner = null;
        try {
          const found = this.writtenVersion(read);
          inner = found && Array.isArray(found.value?.bag) ? this.flatEntries(found) : null;
        } finally {
          this.definingSite = outer;
        }
        if (inner === SPLAT_LIMIT50) throw SPLAT_LIMIT50;
        if (!inner) {
          byKey = null;
          break;
        }
        for (const item of inner) keep(item.kind === "write" ? item.keys[0] : item.key, item);
      }
    } catch (error) {
      if (error !== SPLAT_LIMIT50) throw error;
      this.flatBags.set(key, SPLAT_LIMIT50);
      return SPLAT_LIMIT50;
    }
    // A splat copies the present entries of the bag, so a key whose entries
    // start with a deletion without a guard starts absent.
    const entries = byKey && [...byKey.values()].flatMap(list => list.length && list[0].kind === "delete" ? list.slice(1) : list);
    this.flatBags.set(key, entries);
    return entries;
  }

  /**
   * The kind of a receiver of a read (observations.js).
   * @param {any} receiver
   * @returns {string}
   */
  receiverKind(receiver) {
    if (receiver?.difference) return this.receiverKind(receiver.difference[0]);
    if (receiver?.else !== undefined) {
      const left = this.receiverKind(receiver.then), right = this.receiverKind(receiver.else);
      return left === right ? left : "rule";
    }
    const inlined = this.inline(receiver);
    if (inlined) return this.inlinedCall(receiver, () => this.receiverKind(inlined));
    if (receiver?.capture === undefined) return receiver?.item ? "item" : "span";
    if (receiver.capture === "") return "self";
    if (this.forestRoot !== undefined && this.forestRoot !== null && receiver.capture === this.forestRoot) return "root";
    if (this.compounds.has(receiver.capture)) return "compound";
    const targets = this.captureTargets.get(receiver.capture) ?? [];
    if (targets.length && targets.every(target => target.leaf || target.ref !== undefined && /^[A-Z_]/.test(target.ref))) {
      return targets.some(target => target.omittedDefault) ? "omitted" : "token";
    }
    return "rule";
  }

  /** @param {any} receiver */
  shownReceiver(receiver) {
    if (receiver?.capture === "") return `$, the node of ${this.currentRule}`;
    if (receiver?.capture !== undefined) return `${this.compounds.has(receiver.capture) ? "the compound binding " : ""}$${receiver.capture}`;
    return "this receiver";
  }

  // The tags of the receiver of a key read: a capture, the rule, or the
  // root of a forest predicate.
  /** @param {any} receiver @param {any} [reader] */
  receiverTags(receiver, reader) {
    if (this.viewResult(receiver)) {
      const read = {method:"tags",receiver:this.treeOperand(receiver),args:[]};
      return this.locateViewReader(read,reader ?? receiver);
    }
    if (receiver?.capture !== undefined && this.forestRoot && receiver.capture === this.forestRoot) return { forestRoot: true };
    if (receiver?.item && this.forestRoot) return { forestRoot: true };
    if (receiver?.capture !== undefined) return this.capturedTags(receiver.capture);
    return this.fail("read the keys of this receiver", receiver?.at);
  }

  /** @param {any} read @param {any} reader */
  locateViewReader(read, reader) {
    if (reader.property !== undefined) propertyReaders50.add(read);
    patternDocuments.set(read,this.path);
    if (reader.at) patternLocations.set(read,reader.at);
    return read;
  }

  // The keys of the roots of a forest, as a tag term. The rules at the root
  // of its query become key readers.
  /** @param {any} forest @param {string} [method] */
  forestTags(forest, method = "tags") {
    let query = forest;
    while (query && query.method !== "parse" && query.receiver) query = query.receiver;
    if (method === "tags" && query?.method === "parse") {
      const body = query.args[0]?.body;
      const parts = (body?.seq ?? [body]).filter((/** @type {any} */ part) => part && !part.remainder);
      if (parts.length === 1) for (const name of symbolNames(parts[0])) this.readKeysOf(name);
    }
    return this.observe("root-key", "root", { method, receiver: this.expression(forest), args: [] });
  }

  // A recognizer test reads the keys of the rule that a name gives. A
  // parameter of the template being lowered stands for the actuals of its
  // calls, which the loader reads through the marker @template:param.
  /** @param {string} name */
  readKeysOf(name) {
    if (!isRuleName(name)) return;
    this.keyReaders.add(this.qualified(name));
  }

  /** @param {string} name */
  qualified(name) {
    return name.startsWith("@") && !name.includes(":") ? `@${this.currentRule}:${name.slice(1)}` : name;
  }

  // The keys of a rule flow into the keys of another, through its primary,
  // its sole symbol or its template.
  /** @param {string} rule @param {string} source */
  addTagSource(rule, source) {
    if (!isRuleName(source)) return;
    if (!this.tagSources.has(rule)) this.tagSources.set(rule, new Set());
    this.tagSources.get(rule)?.add(this.qualified(source));
  }

  // A call of a template, with the names that each of its actuals binds.
  /** @param {any} call */
  noteCall(call) {
    if (!Array.isArray(call.args)) return;
    const actuals = call.args.map((/** @type {any} */ arg) => {
      const kind = recordKind50(arg, "argument");
      /** @type {Set<string>} */
      let names = new Set();
      if (kind === "ruleArgument") names.add(arg.rule);
      else if (kind === "call") names.add(arg.call);
      else if (kind === "parameter") names.add("@" + arg.param);
      else if (kind === "bodyArgument") names = symbolNames(arg.body);
      else if (kind === "bodyTags" || kind === "bodyTest" || kind === "spliceArgument") names = symbolNames(arg);
      return [...names].filter(isRuleName).map(name => this.qualified(name));
    });
    this.templateCalls.push({ template: call.call, actuals });
  }

  // The binder of a forest predicate names a root of the forest, which the
  // recognizer reads only through its keys. Any other read of it fails.
  /** @param {string} capture @param {any} [at] the place of the read */
  notForestRoot(capture, at) {
    if (this.forestRoot !== undefined && this.forestRoot !== null && capture === this.forestRoot) {
      this.fail(`read a root of a forest through $${capture} here`, at);
    }
  }

  // The keys of a captured node, as a tag term. The rules that the capture
  // can bind become key readers, so a rule whose keys the bridge cannot
  // translate fails at load, and is not read as empty.
  /** @param {string} capture */
  capturedTags(capture) {
    this.notForestRoot(capture);
    // The bag of a compound binding starts with the stage defaults, whose
    // keys its tags do not hold.
    if (this.compounds.has(capture)) {
      this.compoundKeyReads.push({ capture, rule: this.currentRule });
      if (this.stage.defaultsKeys) this.fail(`read the keys of the compound binding $${capture}, because the stage defaults can give it ${this.stage.defaultsKeys}, which its tags in recognition do not hold`, undefined);
    }
    const names = capture === "" ? [this.currentRule] : [...(this.captureRules.get(capture) ?? [])];
    for (const name of names) this.readKeysOf(name);
    const kind = this.receiverKind({ capture });
    // The tags of a node feed a key read or a tag term, by the rows of keys.
    return this.observe(kind === "token" || kind === "omitted" ? "token-key" : kind === "root" ? "root-key" : "rule-key", kind, { method: "tags", receiver: { capture }, args: [] });
  }

  // A comparison of a payload that is not visible with a literal or with
  // another payload, through hidden tags. Null for any other comparison.
  /** @param {any} node */
  payloadComparison(node) {
    if (!["=", "≠", "<", "≤", ">", "≥"].includes(node.op)) return null;
    // A capture of a token of the stage input: its payloads stand on the
    // token as hidden keys, whatever the case of the key.
    /** @param {any} receiver */
    const tokenCapture = receiver => {
      const symbol = receiver?.capture !== undefined ? this.captureSymbols.get(receiver.capture) : undefined;
      return typeof symbol === "string" && !/^[a-z]/.test(symbol);
    };
    // The value or image of a root of a forest, where its rule writes the
    // hidden tag of that key.
    /** @param {any} side */
    const rootRead = side => (side?.property === "value" || side?.property === "image") && this.forestRoot !== undefined &&
      this.forestRoot !== null && (side.receiver?.capture === this.forestRoot || side.receiver?.item) &&
      this.forestRootRule !== undefined && !!this.hidden.roots.get(side.property)?.has(this.forestRootRule);
    for (const side of [node.left, node.right]) {
      if (rootRead(side) && this.hidden.instances?.has(/** @type {string} */ (this.forestRootRule))) {
        this.fail(`read the ${side.property} of a root of a forest that the instance binding ${this.forestRootRule} gives`, node.at);
      }
    }
    /** @param {any} side */
    const onRoot = side => !!side && this.forestRoot !== undefined && this.forestRoot !== null &&
      (side.receiver?.capture === this.forestRoot || !!side.receiver?.item);
    /** @param {any} side */
    const read = side => rootRead(side) || side?.property !== undefined && side.property !== "value" && side.property !== "image" &&
      ((!isVisibleKey(side.property) || this.hidden.demanded.has(side.property)) && (side.receiver?.capture !== undefined || side.receiver?.item || this.viewResult(side.receiver)) ||
        tokenCapture(side.receiver)) ? side : null;
    const [left, right] = [read(node.left), read(node.right)];
    if (!left && !right) return null;
    // A read of the value of a root in recognition compares the stored value
    // of its rule with the join of its input, as any recognition read of a
    // rule value does (docs/engine.md, "Recognition reads of a rule value").
    for (const side of [left, right]) {
      if (side && side.property === "value" && rootRead(side)) {
        const shown = `the read of the value of a root of a forest of ${this.forestRootRule}`;
        this.valueReads.push({ targets: [{ ref: this.forestRootRule }], shown, at: node.at, term: this.inTagTerm, template: this.currentTemplate });
        this.rootValueReads?.push(this.valueRead(shown, node.at));
      }
    }
    /**
     * @param {any} a
     * @param {any} b
     */
    const holds = (a, b) => /** @type {Record<string, boolean>} */ ({ "=": samePayload(a, b), "≠": !samePayload(a, b), "<": a < b, "≤": a <= b, ">": a > b, "≥": a >= b })[node.op];
    /**
     * @param {any} side
     * @param {any} value
     */
    const tagTest = (side, value) => ({ op: "⊆", left: { tag: payloadTag(side.property, value) }, right: this.receiverTags(side.receiver,side) });
    // A payload and a string: every writer of a string or number payload
    // gives the tag of its value, so equality is one tag, and inequality a
    // payload without that tag (observations.js, "payload-string").
    if ((node.op === "=" || node.op === "≠") && !left !== !right) {
      const side = left ?? right;
      const other = literalPayload(left ? node.right : node.left);
      const tags = this.receiverTags(side.receiver,side);
      const valued = { op: "⊆", left: { tag: payloadTag(side.property) }, right: tags };
      let test;
      // A write of the stage that cannot tag its value makes the read fail.
      this.noteNativeRead(side.property, side.at ?? node.at);
      if (other !== undefined) test = tagTest(side, other);
      else test = { op: "⊆", left: nativePayload(side.property, this.string(left ? node.right : node.left)), right: tags };
      // The operands of an equality have one type (docs/engine.md, "Operators and truth"):
      // an absent or bare key reads as a truth, and a payload of another
      // type than the other operand fails at the comparison.
      const kind = other === undefined ? "string" : scalarKind(other);
      const wrong = [{ not: valued }, ...(this.hidden.domains.get(side.property) ?? [])
        .filter(value => scalarKind(value) !== kind).map(value => tagTest(side, value))];
      // A root of a forest reads through the union of the tags of its roots,
      // whose predicate holds one membership atom per root.
      if (onRoot(side)) return node.op === "=" ? test : { all: [valued, { not: test }] };
      const fails = this.failing(new GencmuError("grammar", `${node.op} requires comparable operands of one type`,
        { document: this.path, ...(node.at ? { line: node.at[0], column: node.at[1] } : {}) }), node);
      const guard = { if: wrong.length === 1 ? wrong[0] : { any: wrong }, then: fails };
      return { all: [guard, node.op === "=" ? test : { not: test }] };
    }
    // An order or a comparison of two payloads enumerates the values of the
    // keys, which the writes of the stage give. The loader refuses the read
    // where the stage input can carry the key (observations.js,
    // "payload-domain").
    /**
     * @param {any} side
     * @returns {any[]}
     */
    const domain = side => {
      const values = this.hidden.domains.get(side.property);
      if (!values) this.fail(`compare the payload ${side.property}, whose values are not known`, side.at);
      this.domainReads.push({ key: side.property, at: side.at ?? node.at });
      return values;
    };
    let tests;
    // An order needs two numbers, and an equality two values of one type
    // (docs/engine.md, "Operators and truth"). A payload of another type, or an absent or
    // bare key, fails at the comparison.
    const ordered = node.op !== "=" && node.op !== "≠";
    const message = ordered ? `${node.op} requires number operands` : `${node.op} requires comparable operands of one type`;
    /** @type {any[]} */
    const wrong = [];
    /** @param {any} side @param {(value: any) => boolean} fits */
    const typed = (side, fits) => {
      wrong.push({ not: { op: "⊆", left: { tag: payloadTag(side.property) }, right: this.receiverTags(side.receiver) } });
      for (const value of domain(side)) if (!fits(value)) wrong.push(tagTest(side, value));
    };
    if (left && right) {
      // An order checks each side alone. An equality checks the pair of
      // payloads that the two reads give on one parse.
      typed(left, value => !ordered || isNumber(value));
      typed(right, value => !ordered || isNumber(value));
      if (!ordered) {
        for (const a of domain(left)) for (const b of domain(right)) {
          if (!samePayloadType(a, b)) wrong.push({ all: [tagTest(left, a), tagTest(right, b)] });
        }
      }
      tests = domain(left).flatMap(a => domain(right).filter(b => samePayloadType(a, b) && holds(a, b)).map(b => ({ all: [tagTest(left, a), tagTest(right, b)] })));
    } else {
      const side = left ?? right;
      const other = literalPayload(left ? node.right : node.left);
      if (other === undefined) return this.fail("compare a payload with this expression", node.at);
      if (ordered && !isNumber(other)) return this.fail(`compare with ${node.op} and an operand that is not a number`, node.at);
      typed(side, value => scalarKind(value) === scalarKind(other));
      tests = domain(side).filter(value => scalarKind(value) === scalarKind(other) && (left ? holds(value, other) : holds(other, value))).map(value => tagTest(side, value));
    }
    const answer = tests.length === 0 ? NEVER : tests.length === 1 ? tests[0] : { any: tests };
    if (onRoot(left) || onRoot(right)) return answer;
    const fails = this.failing(new GencmuError("grammar", message, { document: this.path, ...(node.at ? { line: node.at[0], column: node.at[1] } : {}) }), node);
    return { all: [{ if: wrong.length === 1 ? wrong[0] : { any: wrong }, then: fails }, answer] };
  }

  // A predicate on a forest. Each disjunct of its normal form may test one
  // key of the root, beside tests that do not read the root. Then a root
  // passes the predicate exactly where the union of the root keys passes.
  /**
   * @param {any} node
   * @returns {any}
   */
  forestPredicate(node) {
    const predicate = node.args[0];
    if (!predicate || predicate.lambda === undefined) return null;
    const forest = this.forestTags(node.receiver);
    /** @type {any} */
    const saved = this.forestRoot;
    const savedRule = this.forestRootRule;
    this.forestRoot = predicate.lambda || " item";
    this.forestRootRule = forestRootRule(node.receiver);
    const savedReads = this.rootValueReads;
    /** @type {string[]} the reads of the value of a root, which check the roots first */
    const reads = this.rootValueReads = [];
    let body;
    try {
      body = this.truth(predicate.body);
    } finally {
      this.forestRoot = saved;
      this.forestRootRule = savedRule;
      this.rootValueReads = savedReads;
    }
    const disjuncts = normalForm(body);
    if (disjuncts === null) return null;
    for (const conjuncts of disjuncts) {
      const root = conjuncts.filter((/** @type {any} */ atom) => mentionsRoot(atom));
      // A presence test of a key beside a value test of that key on the
      // root adds nothing. The key comes from the parts of a private fact,
      // never from the spelling of a public tag.
      /** @param {any} atom */
      const factOf = atom => typeof atom.left?.tag === "string" ? privateFact(atom.left.tag) : null;
      /** @param {any} atom */
      const keyOf = atom => {
        const fact = factOf(atom);
        return fact && fact.kind !== "written" ? fact.key : undefined;
      };
      const values = root.filter((/** @type {any} */ atom) => { const fact = factOf(atom); return fact?.kind === "payload" && fact.value !== undefined; });
      const kept = root.filter((/** @type {any} */ atom) => values.includes(atom) || keyOf(atom) === undefined ||
        !values.some((/** @type {any} */ value) => keyOf(value) === keyOf(atom)));
      // A root atom reads the union of the tags of the roots. That is
      // exact only for a test that one tag is among them: some root holds
      // the tag where the union holds it. Any other test of a root is not.
      if (kept.length > 1 || kept.some((/** @type {any} */ atom) => !isRootMembership(atom))) return null;
      for (let index = conjuncts.length - 1; index >= 0; index--) if (root.includes(conjuncts[index]) && !kept.includes(conjuncts[index])) conjuncts.splice(index, 1);
    }
    /**
     * @param {any} value
     * @returns {any}
     */
    const replace = value => {
      if (Array.isArray(value)) return value.map(replace);
      // The simplifier tests its shared constants by identity, so a copy
      // keeps each one as it is.
      if (!value || typeof value !== "object" || isDomConstant(value)) return value;
      if (value.forestRoot) return forest;
      const copy = Object.fromEntries(Object.entries(value).map(/** @returns {any} */ ([key, item]) => [key, replace(item)]));
      // A copy keeps the row of the read that it copies.
      if (this.observed.has(value)) this.observed.add(copy);
      return copy;
    };
    // .any is false on an empty forest, so each disjunct needs a root.
    const nonempty = this.truth(node.receiver);
    const any = replace({ any: disjuncts.map((/** @type {any} */ conjuncts) => ({ all: [nonempty, ...conjuncts] })) });
    if (node.method !== "any") return null;
    const found = any.any.length === 1 ? any.any[0] : any;
    // A read of the value of a root checks every root first.
    return reads.length ? { all: [...reads.map(name => ({ method: NATIVE_VALUE_EQUAL, receiver: forest, args: [{ string: name }] })), found] } : found;
  }

  /** @param {any} node @param {Set<string>} [calls] @returns {string|undefined} */
  operandKind(node, calls = new Set()) {
    if (node?.capture !== undefined) {
      return this.listSlots.has(node.capture) && !this.itemScope.has(node.capture) ? "list" : "node";
    }
    if (node?.item) return "node";
    if (node?.apply !== undefined) {
      if (calls.has(node.apply) || calls.size >= MAX_INLINING) return undefined;
      const body = inlineFunction(node,this.stage.constants,false,this.definingSite);
      return body ? this.operandKind(body,new Set([...calls,node.apply])) : undefined;
    }
    if (node?.else !== undefined) {
      const kind = this.operandKind(node.then,calls);
      return kind === this.operandKind(node.else,calls) ? kind : undefined;
    }
    const parts = node?.union ?? node?.intersection ?? node?.difference;
    if (parts) {
      const types = parts.map((/** @type {any} */ part) => this.operandKind(part,calls));
      if (node.difference && types[0] === "node") return "node";
      if (types.length && types.every((/** @type {any} */ kind) => kind === types[0])) return types[0];
    }
    return expressionKind50(node,{
      slots:new Map([...this.captureTargets.keys()].map(name => [name,this.listSlots.has(name) && !this.itemScope.has(name)])),
      constantType:(/** @type {string} */ name) => this.constantType(name)
    });
  }

  /** @param {any} node @returns {boolean} */
  viewResult(node) {
    if (this.structuralDifference(node)) return true;
    if (node?.else !== undefined) return this.viewResult(node.then) || this.viewResult(node.else);
    const body = this.inline(node);
    return body !== null && this.inlinedCall(node, () => this.viewResult(body));
  }

  /** @param {any} node @returns {boolean} */
  structuralDifference(node) {
    if (!node?.difference) return false;
    const [left,right] = node.difference.map((/** @type {any} */ operand) => this.operandKind(operand));
    return left === "node" || right === "pattern" && left !== "pattern";
  }

  /** @param {any} node @param {string} message @returns {never} */
  structuralFault(node,message) {
    const at = node.at ?? this.ownerAt;
    throw new GencmuError("grammar",message,{document:this.path,...(at && {line:at[0],column:at[1]})});
  }

  /** @param {any} node @returns {never} */
  viewReceiverError(node) {
    return this.structuralFault(node,"a method has the wrong receiver or arguments");
  }

  /** @param {any} node @returns {any} */
  treeOperand(node) {
    const inlined = this.inline(node);
    if (inlined) return this.inlinedCall(node, () => this.treeOperand(inlined));
    const kind = this.operandKind(node);
    if (node.pattern !== undefined) return {pattern:this.pattern(node.pattern)};
    if (node.const !== undefined) return this.constantRead(node,kind === "pattern" || kind === undefined ? "pattern" :
      kind === "list" ? "strings" : kind === "keys" ? "keys" : "string");
    if (node.param !== undefined) return {...node};
    if (node.if !== undefined && node.else !== undefined) {
      const test = this.truth(node.if);
      if (test === DOM_TRUE || test === DOM_FALSE) return this.treeOperand(test === DOM_TRUE ? node.then : node.else);
      return {if:test,then:this.loweredPart(() => this.treeOperand(node.then),"condition"),
        else:this.loweredPart(() => this.treeOperand(node.else),"condition")};
    }
    if (node.emptySet) return {pattern:{difference:[{terminal:"_",exact:true},{terminal:"_",exact:true}]}};
    if (kind === "node" && node.capture !== undefined) return {capture:node.capture};
    if (kind === "list" && node.capture !== undefined) return {emptySet:true};
    if (this.structuralDifference(node)) {
      const [source,mask] = node.difference;
      const receiver = this.loweredPart(() => this.treeOperand(source),"condition");
      const argument = this.loweredPart(() => this.treeOperand(mask),"condition");
      const made = {method:NATIVE_VIEW,receiver,args:[argument]};
      this.observed.add(made);
      patternDocuments.set(made,this.path);
      if (node.at) patternLocations.set(made,node.at);
      return made;
    }
    const operation = node.union ? "union" : node.intersection ? "intersection" : node.difference ? "difference" : undefined;
    if (operation && (kind === "pattern" || isPatternSet(node) ||
        node[operation].some((/** @type {any} */ part) => this.operandKind(part) === "pattern"))) {
      const made = {[operation]:node[operation].map((/** @type {any} */ part) =>
        this.loweredPart(() => this.treeOperand(part),"condition"))};
      patternDocuments.set(made,this.path);
      if (node.at) patternLocations.set(made,node.at);
      return made;
    }
    // The closed evaluator reads the whole operand before dispatch. A
    // failed read keeps its own position and waits for the subtraction.
    if (isClosed(node)) {
      this.hasClosed = true;
      return {closed50:this.origin({closed:node,operand:true,owner:this.ownerAt})};
    }
    if (kind === "list") return this.strings(node);
    if (kind === "string") return this.string(node);
    if (kind === "keys") return this.keySet(node);
    return this.fail("read this subtraction operand",node.at);
  }

  /** @param {any} node */
  comparison(node) {
    const op = node.op;
    if (computedComparison(node)) {
      const made = {op, left:this.treeOperand(node.left), right:this.treeOperand(node.right)};
      this.observed.add(made);
      patternDocuments.set(made,this.path);
      if (node.at) patternLocations.set(made,node.at);
      structuralComparisons50.set(made,structuralSelfComparison50(node) ?
        new GencmuError("grammar","a structural comparison cannot compare a binding with itself",{
          document:this.path,...(node.at && {line:node.at[0],column:node.at[1]}),
        }) : null);
      return made;
    }
    // Node equality cannot compare a compound binding. Only a pattern on the
    // right can read its structure (docs/notation.md, "Captures"). The
    // comparison fails where it runs.
    if (op === "≅" || op === "≇") {
      const compound = (/** @type {any} */ operand) => operand?.capture !== undefined && this.compounds.has(operand.capture);
      const pattern = isPatternSet(node.right) || node.right.emptySet || node.right.pattern !== undefined || node.right.const !== undefined;
      const side = compound(node.left) && !pattern ? node.left : compound(node.right) ? node.right : null;
      if (side) {
        const shown = ITEM_CAPTURES.has(side) ? "an item that is a compound binding" : `the compound binding $${side.capture}`;
        return this.failing(new GencmuError("grammar", `node equality cannot compare ${shown}`,
          { document: this.path, ...(node.at ? { line: node.at[0], column: node.at[1] } : {}) }), node);
      }
    }
    // The recognizer reads a compound binding as an anonymous node over the
    // pieces of its operand, which hold no list of children.
    if ((op === "≅" || op === "≇") && node.left.capture !== undefined && this.compounds.has(node.left.capture)) {
      const problem = this.compoundPatternProblem(node.right);
      if (problem) this.fail(`compare the compound binding $${node.left.capture} with ${problem}`, node.at);
    }
    // Structural comparisons keep the pattern records of the recognizer.
    if ((op === "≅" || op === "≇") && node.left.capture !== undefined && (isPatternSet(node.right) || node.right.emptySet)) {
      // A set of patterns becomes one pattern of the recognizer. A set
      // that can match nothing makes the comparison a constant.
      const set = patternSet(node.right);
      if (set === EMPTY_PATTERN) return op === "≅" ? DOM_FALSE : DOM_TRUE;
      const pattern = this.patternCalls(set);
      this.notePatternReaders(pattern);
      return this.observe("pattern", this.receiverKind(node.left), { op, left: { capture: node.left.capture }, right: { pattern } }, node.at);
    }
    if ((op === "≅" || op === "≇") && (node.left.capture !== undefined || node.left.item)) {
      const right = node.right.pattern !== undefined ? { pattern: this.pattern(node.right.pattern) } :
        node.right.capture !== undefined ? { capture: node.right.capture } :
        node.right.const !== undefined ? this.constantRead(node.right, "pattern") : null;
      if (right && node.left.capture !== undefined) return this.observe("pattern", this.receiverKind(node.left), { op, left: { capture: node.left.capture }, right }, node.at);
    }
    if (op === "∈" || op === "∉") {
      return { op, left: this.string(node.left), right: this.strings(node.right) };
    }
    // A key set of a node reads its visible keys (tagsOf), so a test that
    // needs the absence of other keys compares visible keys only.
    if (op === "⊆" || op === "⊈") return { op, left: this.keySet(node.left), right: this.keySet(node.right) };
    if ((op === "=" || op === "≠") && (isKeySetRecord(node.left) || isKeySetRecord(node.right))) {
      return { op, left: this.keySet(node.left), right: this.keySet(node.right) };
    }
    if (op === "=" || op === "≠") return { op, left: this.string(node.left), right: this.string(node.right) };
    return this.fail(`compare with ${op}`, node.at);
  }

  /** @param {any} node */
  strings(node) {
    this.checkTypes(node);
    if (node.list) {
      // A list that names constants keeps their references, so that it reads
      // their final versions.
      const referenced = mentionsConstant(node) ? this.setTerm(node, "strings") : null;
      if (referenced) return referenced;
      const closed = literalStringList(node, this.stage.constants, this.definingSite);
      if (closed?.length) return setOf(closed.map(text => ({ string: text })));
      // A gate decides which items the list holds, after the choice of
      // the features.
      if (node.list.some((/** @type {any} */ item) => item.gates?.length)) return this.fail("read this list", node.at);
      if (!node.list.some((/** @type {any} */ item) => item.kind === "splat" || item.guard)) return setOf(node.list.map((/** @type {any} */ item) => this.string(item.value)));
      // A splat adds the strings of its list, and a guard keeps its item
      // only where it holds.
      const parts = node.list.map((/** @type {any} */ item) => {
        const part = item.kind === "splat" ? this.strings(item.value) : setOf([this.string(item.value)]);
        if (item.kind === "splat" && item.value?.param !== undefined) {
          PARAMETER_READERS50.set(part, { kind: "list", at: item.at ?? node.at ?? this.ownerAt, message: "a list splat needs a list" });
        }
        return item.guard ? guardedPart(this.truth(item.guard), part, setOf([])) : part;
      });
      return parts.length === 1 ? parts[0] : { union: parts };
    }
    // The recognizer names the written split where its delimiter is empty.
    if (node.method === "split") {
      return { method: "split", receiver: this.string(node.receiver), args: [this.string(node.args[0])], ...(node.at ? { site50: { document: this.path, at: node.at } } : {}) };
    }
    if (node.method === "ngrams") return { method: "ngrams", receiver: this.string(node.receiver), args: [{ integer: node.args[0].integer }] };
    // A difference of two lists keeps the strings of the first that the
    // second lacks, and a set of strings needs only that.
    if (node.difference && node.difference.length === 2) return { difference: node.difference.map((/** @type {any} */ part) => this.strings(part)) };
    if (node.const !== undefined) return this.constantRead(node, "strings");
    if (node.param !== undefined) return { ...node };
    return this.fail("read this list", node.at);
  }

  // A key set of visible keys, as a tag term.
  /** @param {any} node @param {string} [message] @param {any} [at] */
  keySet(node, message, at) {
    const term = this.tagsOf(node, at ?? node.at);
    if (message && node.param !== undefined) {
      PARAMETER_READERS50.set(term, { kind: "keys", at: at ?? node.at ?? this.ownerAt, message });
    }
    return term;
  }

  // An expression with a string value.
  /**
   * @param {any} node
   * @returns {any}
   */
  string(node) {
    if ((node.property === "value" || node.property === "image") && this.viewResult(node.receiver)) {
      try {
        return this.locateViewReader(this.stringValue(node),node);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        // A refusal about a surviving field still needs the receiver.
        const name = `${this.path}!${this.failures50.size}`;
        this.failures50.set(name,error);
        const read = {method:NATIVE_FAILS,receiver:this.treeOperand(node.receiver),args:[{string:name}]};
        this.observed.add(read);
        return this.locateViewReader(read,node);
      }
    }
    return this.stringValue(node);
  }

  /** @param {any} node @returns {any} */
  stringValue(node) {
    this.checkTypes(node);
    const inlined = this.inline(node);
    if (inlined) return this.inlinedCall(node, () => this.string(inlined));
    if (node.string !== undefined) return { string: node.string };
    if (node.const !== undefined) return this.constantRead(node);
    // A template parameter stands for its actual, which the recognizer
    // substitutes in each instance (engine §2.3).
    if (node.param !== undefined) return { ...node };
    if (node.concat) return { concat: node.concat.map((/** @type {any} */ item) => this.string(item)) };
    // A leaf bound under T="s" has the value s, written or omitted.
    if (node.property === "value" && node.receiver?.capture !== undefined && typeof this.captureSymbols.get(`${node.receiver.capture}=`) === "string") {
      return this.observe("token-value", "token", { string: this.captureSymbols.get(`${node.receiver.capture}=`) }, node.at);
    }
    if (node.property === "value" && node.receiver) {
      if (node.receiver.capture !== undefined) this.notForestRoot(node.receiver.capture, node.at);
      this.noteValueRead(node.receiver, node.at);
      const kind = this.receiverKind(node.receiver);
      if (kind === "token" || kind === "span") {
        return this.observe(kind === "token" ? "token-value" : "input-join", kind, { method: "value", receiver: this.expression(node.receiver), args: [] }, node.at);
      }
      // A compound binding gets its own value status.
      if (kind === "compound") this.valueCompound(node.receiver.capture);
      // A rule value is a stored value. A read in a tag term computes a
      // stored value. An early read in a test compares it with the input
      // join of its window (docs/engine.md, "Recognition reads of a rule
      // value").
      const name = this.valueRead(`the read of the value of ${this.shownReceiver(node.receiver)} in recognition`, node.at);
      return this.observe("certified-value", kind, { method: this.inTagTerm !== null ? NATIVE_STORED_VALUE : NATIVE_EARLY_VALUE,
        receiver: this.expression(node.receiver), args: [{ string: name }] }, node.at);
    }
    if (node.property === "image" && node.receiver) {
      // Only a leaf has the image of its window in recognition
      // (observations.js, "token-image"). No comparison covers an image.
      const kind = this.receiverKind(node.receiver);
      if (kind !== "token" && kind !== "omitted") return this.fail(`read the image of ${this.shownReceiver(node.receiver)}, which no certificate covers`, node.at);
      return this.observe("token-image", kind, { method: "image", receiver: this.expression(node.receiver), args: [] }, node.at);
    }
    // The join of the input values or images of a span joins its original
    // tokens. A synthetic token of a reconstruction adds nothing to it
    // (engine §1).
    if (node.method === "join" && !node.args.length && node.receiver.map &&
        ["value", "image"].includes(node.receiver.by.property) && node.receiver.map.method === "tokens") {
      return this.observe("input-join", this.receiverKind(node.receiver.map.receiver.receiver ?? node.receiver.map.receiver),
        { method: NATIVE_JOIN, receiver: this.expression(node.receiver.map.receiver), args: [{ string: node.receiver.by.property }] }, node.at);
    }
    // .verbatim-text is late (notation, "Text of a span"), so recognition
    // cannot compute it.
    if (node.method === "source-text" || node.method === "decomposed-source-text") {
      return this.expression(node);
    }
    return this.fail("compute this string", node.at);
  }

  // A node or a span.
  /**
   * @param {any} node
   * @param {any[]} [boundArgs] arguments already bound in the effective specialization
   * @returns {any}
   */
  expression(node, boundArgs) {
    this.checkTypes(node);
    if (this.viewResult(node)) return this.treeOperand(node);
    if (node.capture !== undefined) {
      this.notForestRoot(node.capture);
      return { capture: node.capture };
    }
    if (node.method === "span") {
      const receiver = this.expression(node.receiver);
      if (receiver.method !== NATIVE_VIEW && receiver.capture === undefined) return receiver;
      const span = {method:NATIVE_SPAN,receiver,args:[]};
      this.observed.add(span);
      return span;
    }
    if (node.method !== undefined && SPAN_READS.has(node.method)) {
      if (this.viewResult(node.receiver?.method === "span" ? node.receiver.receiver : node.receiver) &&
          ["followed-by","preceded-by","without-elision","without-elision-except"].includes(node.method)) this.viewReceiverError(node);
      // A restoration needs the close observations of the operand of a
      // compound binding, which the recognizer does not keep.
      if ((node.method === "without-elision" || node.method === "without-elision-except") && this.receiverKind(node.receiver) === "compound") {
        this.fail(`restore the compound binding $${node.receiver.capture}`, node.at);
      }
      const args = boundArgs ?? node.args.map((/** @type {any} */ arg) => {
        if (arg.body) return { body: this.body(arg.body, { name: null }) };
        if ((node.method==="followed-by" || node.method==="preceded-by") && arg.test) return this.target(arg);
        if (arg.marker !== undefined || arg.rule !== undefined || arg.terminal !== undefined || arg.call !== undefined || arg.param !== undefined) return this.target(arg);
        return this.fail(`pass this argument to .${node.method}`, node.at);
      });
      const method = node.method === "isolated" ? NATIVE_ISOLATED : node.method;
      const lowered = { method, receiver: this.expression(node.receiver), args };
      if (node.at) boundaryLocations.set(lowered,{document:this.path,at:node.at});
      return this.observe("span", this.receiverKind(node.receiver), lowered, node.at);
    }
    return this.fail("read this expression", node.at);
  }
}

/** @param {any} node */
function computedComparison(node) {
  if (node?.op !== "≅" && node?.op !== "≇") return false;
  return [node.left,node.right].some(operand =>
    operand.difference || operand.else !== undefined || operand.apply !== undefined);
}

// The head of an elidable optional with its positive _Elided requirement
// replaced by the negated requirement of the hidden key that every written
// token carries.
/**
 * @param {any} head
 * @returns {any}
 */
function omittedOnlyHead(head) {
  if (head.seq) {
    /** @type {any} */
    const first = omittedOnlyHead(head.seq[0]);
    return first === head.seq[0] ? head : { ...head, seq: [first, ...head.seq.slice(1)] };
  }
  if (head.capture !== undefined && head.expr) {
    /** @type {any} */
    const inner = omittedOnlyHead(head.expr);
    return inner === head.expr ? head : { ...head, expr: inner };
  }
  if (head.test !== "tags") return head;
  const origin = head.requirements.findIndex((/** @type {any} */ item) => !item.negated && item.value.tag === "_Elided");
  if (origin < 0) return head;
  // Every written token carries the hidden key WRITTEN, and the omitted
  // leaf does not. So only the omitted leaf passes the head, and a written
  // token with an empty value stays written (engine §3.8).
  const requirements = head.requirements.map((/** @type {any} */ item, /** @type {any} */ index) => index === origin ? { negated: true, value: { tag: WRITTEN } } : item);
  return { ...head, requirements };
}

/**
 * Whether a recognizer key is a private fact that the bridge adds, which no
 * public name can spell (methods.js, PRIVATE_TAG).
 * @param {any} key
 */
export function isHiddenKey(key) {
  return isPrivateTag(key);
}

/** The private fact of every written token. */
export const CARRIED = new WeakMap();

export const WRITTEN = WRITTEN_FACT;
/** The index of a late query that accompanies a production to lowering. */
export const QUERIES_CARRIED = new WeakMap();

/**
 * The hidden recognizer key for a payload of a key, or for one value.
 * @param {any} key
 * @param {any} [value]
 */
export function payloadTag(key, value) {
  return payloadFact(hex(key), value === undefined ? undefined : hex(naturalJSON(value)));
}

/**
 * The hidden recognizer key for the presence of a key, bare or valued.
 * @param {any} key
 */
export function presentTag(key) {
  return presentFact(hex(key));
}

/** @param {any} text */
function hex(text) {
  return [...new TextEncoder().encode(text)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

/** @param {any} node */
function literalPayload(node) {
  if (node?.string !== undefined) return node.string;
  if (node?.integer !== undefined) return naturalOf(node.integer);
  return undefined;
}

/**
 * The value of a written payload: a string, a number, or a list of written
 * payloads with no gate, guard or splat, or undefined.
 * @param {any} node
 * @returns {any}
 */
function literalValue(node) {
  const scalar = literalPayload(node);
  if (scalar !== undefined) return scalar;
  if (!Array.isArray(node?.list)) return undefined;
  const items = [];
  for (const item of node.list) {
    if (item.kind === "splat" || item.gates?.length || item.guard) return undefined;
    const value = literalValue(item.value);
    if (value === undefined) return undefined;
    items.push(value);
  }
  return items;
}

const MAX_DOMAIN = 64;

/**
 * The type of a payload value for an equality: a string, a number, a truth,
 * a list with the type of its items, or a bag. An empty list fits any list.
 * @param {any} value
 * @returns {string}
 */
function payloadType(value) {
  if (Array.isArray(value)) {
    const items = [...new Set(value.map(payloadType))];
    return items.length === 0 ? "list" : items.length === 1 ? `list of ${items[0]}` : "mixed list";
  }
  return value !== null && typeof value === "object" ? "bag" : scalarKind(value);
}

/**
 * The kind of a scalar payload, where a natural of either form is a number
 * (naturals.js).
 * @param {any} value
 * @returns {string}
 */
function scalarKind(value) {
  return isNumber(value) ? "number" : typeof value;
}

/**
 * Whether two payload values have types that an equality can compare.
 * @param {any} left
 * @param {any} right
 */
function samePayloadType(left, right) {
  const [a, b] = [payloadType(left), payloadType(right)];
  if (a === "mixed list" || b === "mixed list") return false;
  return a === b || a === "list" && b.startsWith("list") || b === "list" && a.startsWith("list");
}

/**
 * Whether two payload values are equal, list items by order.
 * @param {any} left
 * @param {any} right
 */
function samePayload(left, right) {
  return left === right || naturalJSON(left) === naturalJSON(right);
}

/** The most calls that the bridge inlines inside one another. */
const MAX_INLINING = 32;

/**
 * An expression without its source places, which two equal calls share.
 * @param {any} node
 * @returns {any}
 */
function stripPlaces(node) {
  if (Array.isArray(node)) return node.map(stripPlaces);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => key !== "at").map(([key, value]) => [key, stripPlaces(value)]));
}

/**
 * The body of a function constant applied to an argument, with the argument
 * in place of the parameter, or null. A function is pure, so the argument can
 * stand in each place of the parameter (docs/notation.md, "Lists, functions
 * and numbers"). Where bagsOnly holds, only a function whose body is a bag
 * constructor qualifies. The read follows the written versions of the name to
 * a function.
 * @param {any} node
 * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant of the stitched stage
 * @param {boolean} [bagsOnly]
 * @param {import("./versions.js").VersionSite | null} [self] the version of the constant that holds the call
 * @returns {any}
 */
function inlineFunction(node, constants, bagsOnly = true, self = null) {
  if (node?.apply === undefined || !node.arg || typeof node.arg !== "object") return null;
  const value = followConstant(node.apply, constants, self);
  if (!value) return null;
  if (value.lambda === undefined || bagsOnly && !value.body?.bag) return null;
  // A function body keeps its defining environment. A use of its own
  // name there selects the version before it, which the call site cannot
  // select, so such a body stays a call.
  if (callsOrReads(value.body, node.apply)) return null;
  // An argument that names a binder of the body would change its meaning
  // inside that binder.
  const binders = new Set();
  const names = new Set();
  /** @param {any} item @param {Set<string>} into @param {string} key */
  const collect = (item, into, key) => {
    if (!item || typeof item !== "object") return;
    if (Array.isArray(item)) return item.forEach(child => collect(child, into, key));
    if (typeof item[key] === "string" && item[key] !== "") into.add(item[key]);
    for (const [field, child] of Object.entries(item)) if (field !== "at") collect(child, into, key);
  };
  collect(value.body, binders, "lambda");
  collect(node.arg, names, "capture");
  for (const name of names) if (binders.has(name)) return null;
  /**
   * @param {any} item
   * @returns {any}
   */
  const substitute = (item, current = true) => {
    if (Array.isArray(item)) return item.map(child => substitute(child,current));
    if (!item || typeof item !== "object") return item;
    if (current && item.item || item.capture === value.lambda && !item.expr) return { ...node.arg };
    if (item.lambda !== undefined && item.lambda === value.lambda) return item;
    const copy = Object.fromEntries(Object.entries(item).map(/** @returns {any} */ ([key, child]) =>
      [key, substitute(child,current && item.lambda === undefined)]));
    if (current && (item.method !== undefined || item.property !== undefined) && !item.receiver) copy.receiver = { ...node.arg };
    return copy;
  };
  return substitute(value.body);
}

/**
 * @internal The keys that are not visible and that a recognizer test of the
 * documents reads, with the finite set of values that the documents can give
 * each one. A key whose values are not known has no domain. A test reads the
 * keys of a node that any document of its stage writes, so the loader passes
 * the documents of the stage.
 * @param {any[]} doms
 * @param {Map<string, {record: any, document: string}[]>} [constants] the versions of each constant of the stitched stage, which a guard reads
 * @returns {HiddenKeys}
 */
export function hiddenKeys(doms, constants = documentStage({ constants: doms.flatMap(dom => dom.constants ?? []) }, "").constants) {
  const demanded = new Set();
  // The keys whose values recognition reads. A key that only .has(k) and
  // .has-value(k) read needs its presence and payload tags alone.
  const valued = new Set();
  /** @param {any} node */
  const reads = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(reads);
    if (node.property !== undefined && !isVisibleKey(node.property) && node.property !== "value" && node.property !== "image") {
      demanded.add(node.property);
      valued.add(node.property);
    }
    // A selector of a visible key of a node gives false, true or the
    // payload, so recognition reads its presence, payload and value facts
    // as it reads those of a hidden key.
    if (node.property !== undefined && isVisibleKey(node.property) && node.property !== "_Elided" && (node.receiver?.capture !== undefined || node.receiver?.item || node.receiver?.difference)) {
      demanded.add(node.property);
      valued.add(node.property);
    }
    if ((node.method === "has" || node.method === "has-value") && node.args?.[0]?.key !== undefined && (!isVisibleKey(node.args[0].key) || node.method === "has-value" && node.receiver?.difference)) demanded.add(node.args[0].key);
    for (const value of Object.values(node)) if (value && typeof value === "object") reads(value);
  };
  /** @type {{entry: any}[]} */
  const writes = [];
  // The tag term of a rule takes the entries of each bag that it splats: a
  // written bag, a branch of a conditional and the bag of a constant
  // (Bridge.splatTags). So the writes of a key are the entries of each such
  // bag too, and a domain of the key holds their values.
  /** @param {any} value */
  const collect = value => {
    if (Array.isArray(value?.bag)) {
      for (const entry of value.bag) {
        reads(entry.guard);
        writes.push({ entry });
        if (entry.kind === "splat") collect(entry.value);
      }
    } else if (value?.if !== undefined && value.else !== undefined) {
      collect(value.then);
      collect(value.else);
    }
  };
  for (const dom of doms) {
    for (const constant of dom.constants) {
      // A function is inlined where a condition calls it, so a key that its
      // body reads is read there.
      reads(constant.value.lambda !== undefined ? constant.value.body : constant.value);
      collect(constant.value.lambda !== undefined ? constant.value.body : constant.value);
    }
    for (const rule of dom.rules) {
      reads(rule.conditions);
      reads(rule.emit);
      for (const term of [rule.term, ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term)].filter(Boolean)) collect(term);
    }
  }
  const entries = writes.map(write => write.entry);
  // The rules whose roots a forest predicate reads the value or image of.
  /** @type {Map<string, Set<string>>} */
  const roots = new Map();
  /** @param {any} node */
  const forests = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) forests(item);
      return;
    }
    if ((node.method === "any" || node.method === "all") && node.args?.[0]?.lambda !== undefined) {
      const rule = forestRootRule(node.receiver);
      if (rule !== undefined) {
        for (const key of rootKeysRead(node.args[0])) {
          if (!roots.has(key)) roots.set(key, new Set());
          roots.get(key)?.add(rule);
        }
      }
    }
    for (const value of Object.values(node)) if (value && typeof value === "object") forests(value);
  };
  for (const dom of doms) forests([dom.rules, dom.constants]);
  // The instance bindings, whose tags hold no payload of a root key.
  const instances = new Set(doms.flatMap(dom => (dom.rules ?? []).filter((/** @type {any} */ rule) => rule.instance).map((/** @type {any} */ rule) => rule.name)));
  // The keys that the writer of a key whose value recognition reads reads
  // are read too.
  for (let size = -1; size !== demanded.size + valued.size;) {
    size = demanded.size + valued.size;
    for (const entry of entries) if (entry.kind === "write" && entry.keys.some((/** @type {any} */ key) => valued.has(key))) reads(entry.value);
  }
  /** @type {Map<string, any[]>} */
  const domains = new Map([...demanded].map(key => [key, []]));
  const unknown = new Set();
  for (let changed = true; changed;) {
    changed = false;
    for (const { entry } of writes) {
      if (entry.kind !== "write") continue;
      for (const key of entry.keys.filter((/** @type {any} */ item) => demanded.has(item) && !unknown.has(item))) {
        let values = valuesOf(entry.value, domains, unknown);
        const allowed = guardValues(entry.guard, entry.value, constants);
        if (allowed) values = values === null ? allowed : values.filter((/** @type {any} */ value) => allowed.includes(value));
        if (values === null) {
          unknown.add(key);
          domains.delete(key);
          changed = true;
          continue;
        }
        const domain = /** @type {any[]} */ (domains.get(key));
        // A list value compares by its JSON text.
        for (const value of values) if (!domain.some(known => naturalJSON(known) === naturalJSON(value))) {
          domain.push(value);
          changed = true;
        }
        if (domain.length > MAX_DOMAIN) {
          unknown.add(key);
          domains.delete(key);
        }
      }
    }
  }
  for (const domain of domains.values()) domain.sort((a, b) => scalarKind(a) === scalarKind(b) ? (isNumber(a) ? compareNaturals(a, b) : a < b ? -1 : a > b ? 1 : 0) : isNumber(a) ? -1 : 1);
  return { demanded, valued, domains, roots, instances };
}

/**
 * Whether a node is `.present` of a capture or of the item of a predicate
 * with the binder.
 * @param {any} node
 * @param {string} [binder]
 */
function isPresence(node, binder) {
  if (node?.method !== "present" || node.args?.length !== 0) return false;
  const receiver = node.receiver;
  return receiver?.item === true || typeof receiver?.capture === "string" &&
    (binder === undefined || receiver.capture === binder);
}

/**
 * The first node equality in an expression that compares a compound
 * binding: the binding itself, or the item of a predicate or a map over a
 * list of such bindings. A pattern on the right can read a binding on the
 * left. Undefined where there is none.
 * @param {any} root
 * @param {Set<string>} compounds the compound labels of the rule
 * @returns {{shown: string, at: any} | undefined}
 */
function compoundEquality(root, compounds) {
  /** @type {[any, Set<string>][]} */
  const pending = [[root, new Set()]];
  while (pending.length) {
    const [node, items] = /** @type {[any, Set<string>]} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const each of node) pending.push([each, items]);
      continue;
    }
    if (node.op === "≅" || node.op === "≇") {
      /** @param {any} side */
      const shown = side => side?.item && items.has("") || typeof side?.capture === "string" && items.has(side.capture) ? "an item that is a compound binding" :
        typeof side?.capture === "string" && !side.expr && compounds.has(side.capture) ? `the compound binding $${side.capture}` : undefined;
      const pattern = isPatternSet(node.right) || node.right?.emptySet || node.right?.pattern !== undefined || node.right?.const !== undefined;
      const found = (pattern ? undefined : shown(node.left)) ?? shown(node.right);
      if (found) return { shown: found, at: node.at };
    }
    // A predicate or a map over compound bindings binds its item to one.
    const over = node.method === "all" || node.method === "any" ? node.receiver : node.map;
    const fn = node.method === "all" || node.method === "any" ? node.args?.[0] : node.by;
    if (fn?.lambda !== undefined && typeof over?.capture === "string" && compounds.has(over.capture)) {
      pending.push([over, items], [fn.body, new Set([...items, fn.lambda])]);
      continue;
    }
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push([value, items]);
  }
  return undefined;
}

/**
 * The captures that bind inside flat braces, each item of which is a visit
 * of the helper of the braces. A chain binds in its own rule.
 * @param {any} node
 * @param {Set<string>} [into]
 * @param {boolean} [inside]
 * @returns {Set<string>}
 */
function braceCaptures(node, into = new Set(), inside = false) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) braceCaptures(item, into, inside);
    return into;
  }
  if (inside && node.capture !== undefined && node.expr) into.add(node.capture);
  const braces = inside || (node.repeat !== undefined && !node.chain);
  for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") braceCaptures(value, into, braces);
  return into;
}

/**
 * The names of the compound labels of bodies.
 * @param {any} node
 * @param {Set<string>} [into]
 */
function compoundLabels(node, into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) compoundLabels(item, into);
    return into;
  }
  if (isCompoundCapture50(node)) into.add(node.capture);
  for (const value of Object.values(node)) if (value && typeof value === "object") compoundLabels(value, into);
  return into;
}

/**
 * The rule at the root of the query of a forest, where the query has one
 * target and that target is one rule. Otherwise undefined.
 * @param {any} forest
 * @returns {string | undefined}
 */
function forestRootRule(forest) {
  let query = forest;
  while (query && query.method !== "parse" && query.receiver) query = query.receiver;
  if (query?.method !== "parse") return undefined;
  const body = query.args?.[0]?.body;
  const parts = (body?.seq ?? [body]).filter((/** @type {any} */ part) => part && !part.remainder);
  if (parts.length !== 1) return undefined;
  let base = parts[0];
  while (base?.test !== undefined) base = base.expr;
  return typeof base?.ref === "string" && isRuleName(base.ref) ? base.ref : undefined;
}

/**
 * The keys among value and image that a predicate reads of its item.
 * @param {any} predicate
 */
function rootKeysRead(predicate) {
  /** @type {Set<string>} */
  const keys = new Set();
  /** @param {any} node */
  const visit = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if ((node.property === "value" || node.property === "image") &&
        (predicate.lambda ? node.receiver?.capture === predicate.lambda : node.receiver?.item)) keys.add(node.property);
    for (const value of Object.values(node)) if (value && typeof value === "object") visit(value);
  };
  visit(predicate.body);
  return keys;
}

/**
 * Whether the last entry of a bag that can change a key writes it with no
 * guard and no gate. A splat can change the key unless its written bag
 * names no entry of it.
 * @param {any[]} entries
 * @param {string} key
 * @param {Map<string, {record: any, document: string}[]>} constants
 */
function writesLast(entries, key, constants) {
  let last;
  for (const entry of entries) {
    if (entry.kind === "splat" ? splatCanGive(entry.value, key, constants) : entry.kind === "write" ? entry.keys.includes(key) : entry.key === key) last = entry;
  }
  return last?.kind === "write" && !last.guard && !last.gates?.length;
}

/**
 * Whether a splat can write or delete a key: a written bag, or a constant
 * whose final version is one, only where an entry names the key.
 * @param {any} value
 * @param {string} key
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {Set<string>} [seen] the constants on the path
 * @returns {boolean}
 */
function splatCanGive(value, key, constants, seen = new Set()) {
  if (value?.const !== undefined) {
    if (value.const === "INPUTS" || seen.has(value.const)) return true;
    const followed = followConstant(value.const, constants);
    return followed === null || splatCanGive(followed, key, constants, new Set([...seen, value.const]));
  }
  // The flags and the classes of a node are user keys with no value, so a
  // splat of them gives neither string of a node.
  if ((value?.method === "flags" || value?.method === "classes") && (key === "value" || key === "image")) return false;
  if (!Array.isArray(value?.bag)) return true;
  return value.bag.some((/** @type {any} */ entry) => entry.kind === "splat" ? splatCanGive(entry.value, key, constants, seen)
    : entry.kind === "write" ? entry.keys.includes(key) : entry.key === key);
}

/**
 * @internal The keys that are not visible and that a document reads or
 * writes anywhere. Only these keys change how the bridge lowers it.
 * @param {any} dom
 */
export function mentionedKeys(dom) {
  /** @type {Set<string>} */
  const keys = new Set();
  /** @param {any} node */
  const visit = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (node.property !== undefined) keys.add(node.property);
    if ((node.method === "has" || node.method === "has-value") && node.args?.[0]?.key !== undefined) keys.add(node.args[0].key);
    if (node.kind === "write") for (const key of node.keys) keys.add(key);
    if (["bare", "copy", "delete"].includes(node.kind) && typeof node.key === "string") keys.add(node.key);
    for (const value of Object.values(node)) if (value && typeof value === "object") visit(value);
  };
  visit([dom.rules, dom.constants]);
  return keys;
}

// The values that an expression can have, or null where they are not known.
/**
 * @param {any} node
 * @param {any} domains
 * @returns {any}
 */
function valuesOf(node, domains, unknown = new Set()) {
  const literal = literalValue(node);
  if (literal !== undefined) return [literal];
  if (node.property !== undefined && node.receiver?.capture !== undefined && !unknown.has(node.property)) {
    return domains.get(node.property) ?? null;
  }
  if (node.if !== undefined && node.else !== undefined) {
    /** @type {any} */
    const sides = [valuesOf(node.then, domains, unknown), valuesOf(node.else, domains, unknown)];
    return sides.includes(null) ? null : [...new Set(sides.flat())];
  }
  if (node.op === "+") {
    /** @type {any} */
    const [left, right] = [valuesOf(node.left, domains, unknown), valuesOf(node.right, domains, unknown)];
    if (left === null || right === null) return null;
    return [...new Set(left.flatMap((/** @type {any} */ a) => right.map((/** @type {any} */ b) => addNaturals(a, b))))];
  }
  if (node.method === "at-most") {
    /** @type {any} */
    const values = valuesOf(node.receiver, domains, unknown);
    return values === null ? null : [...new Set(values.map((/** @type {any} */ value) => minNatural(value, naturalOf(node.args[0].integer))))];
  }
  return null;
}

// The literal values that a guard allows its entry's value expression,
// as in `$y'value ∈ ["a", "b"]? key: $y'value`, or null.
/**
 * @param {any} guard
 * @param {any} value
 * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant of the stitched stage
 */
function guardValues(guard, value, constants) {
  if (!guard) return null;
  // A constant list of literals of the stage stands for its items.
  /** @param {any} node */
  const literals = node => literalStringList(node, constants, null)?.map(text => ({ value: { string: text } })) ?? null;
  /**
   * @param {any} a
   * @param {any} b
   */
  const same = (a, b) => JSON.stringify(withoutPositions(a)) === JSON.stringify(withoutPositions(b));
  const conjuncts = guard.all ?? [guard];
  for (const conjunct of conjuncts) {
    const items = conjunct.op === "∈" ? literals(conjunct.right) : null;
    if (items && same(conjunct.left, value) && items.every((/** @type {any} */ item) => literalPayload(item.value) !== undefined)) {
      return items.map((/** @type {any} */ item) => literalPayload(item.value));
    }
    if (conjunct.op === "=" && same(conjunct.left, value) && literalPayload(conjunct.right) !== undefined) return [literalPayload(conjunct.right)];
  }
  return null;
}

// The disjunctive normal form of a recognizer condition: a list of lists
// of atoms. Null where it grows beyond a small bound.
/** @param {any} node */
function normalForm(node) {
  // A constant atom holds on every root or on none.
  if (node === DOM_TRUE) return [[]];
  if (node === DOM_FALSE) return [];
  if (node.any) {
    const parts = node.any.map(normalForm);
    return parts.includes(null) ? null : parts.flat();
  }
  if (node.all) {
    let product = [[]];
    for (const part of node.all.map(normalForm)) {
      if (part === null) return null;
      product = product.flatMap(left => part.map((/** @type {any} */ right) => [...left, ...right]));
      if (product.length > 64) return null;
    }
    return product;
  }
  return [[node]];
}

/**
 * A part of a term under a lowered guard. A guard that the bridge decides
 * gives the part or the empty value, so the recognizer gets no constant
 * truth.
 * @param {any} test
 * @param {any} part
 * @param {any} empty
 */
function guardedPart(test, part, empty) {
  if (test === DOM_TRUE) return part;
  if (test === DOM_FALSE) return empty;
  return { if: test, then: part };
}

/**
 * Whether a lowered atom tests that one tag is among the tags of a root.
 * @param {any} atom
 */
function isRootMembership(atom) {
  if (atom?.op !== "⊆" || atom.right?.forestRoot !== true) return false;
  const left = atom.left;
  // One tag: a written one, or the payload tag of a string, which the
  // recognizer computes.
  return typeof left?.tag === "string" && Object.keys(left).length === 1 || left?.method === NATIVE_PAYLOAD;
}

/**
 * @param {any} node
 * @returns {any}
 */
function mentionsRoot(node) {
  if (!node || typeof node !== "object") return false;
  if (node.forestRoot) return true;
  return Object.values(node).some(/** @returns {any} */ value => value && typeof value === "object" && mentionsRoot(value));
}

// The visible keys of a constant key set, or null for any other value. A
// key set can combine other key-set constants of the same document.

/**
 * The name of a classifier for the recognizer, which needs a lowercase name.
 * @param {any} name
 */
export function classifierName(name) {
  return `classifier-${name}`;
}

/**
 * The constant that a recognizer classifier reads: the inverse of
 * classifierName. A constant name starts with a capital, so the two names
 * map one to one.
 * @param {string} name
 */
export function classifierConstant(name) {
  return name.slice("classifier-".length);
}

// Whether a record is a key set by its form.
/** @param {any} node */
function isKeySetRecord(node) {
  return !!node && (node.bag !== undefined || ["flags", "keys", "classes", "select", "classify", "union"].includes(node.method) ||
    node.intersection !== undefined || node.union !== undefined);
}

// The test of an implicit predicate ' ∈ S, ' ∉ S, ' = s or ' ≠ s, or null.
/** @param {any} node */
function ngramPredicate(node) {
  const body = node?.lambda === "" ? node.body : null;
  if (!body || body.left?.item !== true) return null;
  if (body.op === "∉") return { op: "∉", right: body.right };
  if (["∈", "=", "≠"].includes(body.op)) return { op: body.op, right: body.right };
  return null;
}


/**
 * The key of an alternative in the origin table: its document, the
 * position of its definition and its index there.
 * @param {any} document
 * @param {any} at
 * @param {any} index
 */
export function alternativeKey(document, at, index) {
  return `${document}#${at[0]}:${at[1]}#${index}`;
}

/**
 * The format 50 expression of an argument as the recognizer stores it in
 * an instance: the inverse of argumentTerm. Other arguments stay as they are.
 * @param {any} arg
 */
export function argumentExpression(arg) {
  /** @param {any} key */
  const bare = key => ({ kind: "bare", key, gates: [] });
  if (!arg || typeof arg !== "object") return arg;
  if (arg.tag !== undefined && Object.keys(arg).length === 1) return { bag: [bare(arg.tag)] };
  if (arg.emptySet) return { bag: [] };
  if (arg.union?.every((/** @type {any} */ item) => item.tag !== undefined)) return { bag: arg.union.map((/** @type {any} */ item) => bare(item.tag)) };
  return arg;
}

/**
 * A pattern with the positions of its test records left out.
 * @param {any} node
 * @returns {any}
 */
function withoutTestPositions(node) {
  if (Array.isArray(node)) return node.map(withoutTestPositions);
  if (!node || typeof node !== "object") return node;
  // The recognizer's pattern check admits no position on a test or on a
  // set operation, which DOM 50 gives one.
  const isTest = node.test !== undefined && node.expr !== undefined;
  const isSet = ["union", "intersection", "difference"].some(key => Array.isArray(node[key]));
  const pattern = Object.fromEntries(Object.entries(node).filter(([key]) => !((isTest || isSet) && key === "at"))
    .map(/** @returns {any} */ ([key, value]) => [key, withoutTestPositions(value)]));
  if (isTest && node.at) patternLocations.set(pattern, node.at);
  return pattern;
}

/**
 * @param {any} node
 * @returns {any}
 */
function withoutPositions(node) {
  if (Array.isArray(node)) return node.map(withoutPositions);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => key !== "at").map(/** @returns {any} */ ([key, value]) => [key, withoutPositions(value)]));
}


// The strings or the class references of a classifier entry, or null.
/** @param {any} value */
const SPAN_RESULTS = new Set(["span", "isolated", "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens"]);

/** @param {any} node */
function isSpan(node) {
  return node.method !== undefined && SPAN_RESULTS.has(node.method);
}

// Whether an expression reads no capture, no item, no parameter and no
// occurrence, outside the functions that it holds.
/** @param {any} node */
function closedFormalReceiver(node) {
  if (!isClosed(node, new Set(), true)) return false;
  const pending = [node];
  while (pending.length) {
    const part = pending.pop();
    if (!part || typeof part !== "object") continue;
    if ((part.method || part.property) && part.receiver?.param) return true;
    pending.push(...Object.values(part));
  }
  return false;
}

/**
 * @param {any} node
 * @param {Set<string>} [bound]
 * @param {boolean} [allowParams]
 * @returns {boolean}
 */
export function isClosed(node, bound = new Set(), allowParams = false) {
  if (node === null || typeof node !== "object") return true;
  if (Array.isArray(node)) return node.every(item => isClosed(item, bound, allowParams));
  if (node.capture !== undefined) return node.capture !== "" && bound.has(node.capture);
  if (node.item || !allowParams && node.param !== undefined || node.body !== undefined && node.lambda === undefined) return false;
  if (node.lambda !== undefined) {
    if (node.lambda === "") return false;
    return isClosed(node.body, new Set([...bound, node.lambda]), allowParams);
  }
  if (node.pattern !== undefined) return false;
  return Object.entries(node).every(([key, value]) => key === "at" || isClosed(value, bound, allowParams));
}

// The body of a predicate with its item replaced by a capture.
/**
 * @param {any} predicate
 * @param {any} name
 * @returns {any}
 */
function itemAsCapture(predicate, name) {
  const capture = { capture: name };
  ITEM_CAPTURES.add(capture);
  /**
   * @param {any} item
   * @returns {any}
   */
  const replace = item => {
    if (Array.isArray(item)) return item.map(replace);
    if (!item || typeof item !== "object") return item;
    if (item.item || predicate.lambda && item.capture === predicate.lambda && !item.expr) return capture;
    if (item.lambda !== undefined) return item;
    // A bare method or key of the item reads the capture.
    if ((item.method !== undefined || item.property !== undefined) && !item.receiver) return { ...replaceInner(item), receiver: capture };
    return replaceInner(item);
  };
  /** @param {any} item */
  const replaceInner = item => Object.fromEntries(Object.entries(item).map(/** @returns {any} */ ([key, value]) => [key, replace(value)]));
  return replace(predicate.body);
}

// The fewest nodes that every route binds to each capture of a body.
/**
 * @param {any} node
 * @param {boolean} [includeItems] count required visits inside flat braces
 * @returns {Map<string, number>}
 */
function minBindings(node, includeItems = false) {
  /** @type {Map<string, number>} */
  const result = new Map();
  if (!node || typeof node !== "object") return result;
  if (node.capture !== undefined && node.expr) {
    const inner = minBindings(node.expr, includeItems);
    inner.set(node.capture, (inner.get(node.capture) ?? 0) + 1);
    return inner;
  }
  if (node.primary) return minBindings(node.primary, includeItems);
  if (node.test !== undefined) return minBindings(node.expr, includeItems);
  if (node.seq || node.and) {
    for (const part of node.seq ?? node.and) for (const [name, count] of minBindings(part, includeItems)) result.set(name, (result.get(name) ?? 0) + count);
    return result;
  }
  if (node.choice || node.ranked) {
    const branches = (node.choice ?? node.ranked).map((/** @type {any} */ part) => minBindings(part, includeItems));
    for (const name of new Set(branches.flatMap((/** @type {Map<string, number>} */ branch) => [...branch.keys()]))) {
      result.set(name, branches.reduce((/** @type {number} */ least, /** @type {Map<string, number>} */ branch) => Math.min(least, branch.get(name) ?? 0), Infinity));
    }
    return result;
  }
  if (includeItems && node.repeat && !node.chain) return minBindings(node.repeat, true);
  return result;
}

// The most nodes that one route binds to each capture of a body, with 2
// for any number above one.
/**
 * @param {any} node
 * @returns {any}
 */
function maxBindings(node) {
  const result = new Map();
  /**
   * @param {any} map
   * @param {any} name
   * @param {any} count
   */
  const add = (map, name, count) => map.set(name, Math.min(2, (map.get(name) ?? 0) + count));
  if (!node || typeof node !== "object") return result;
  if (node.capture !== undefined && node.expr) {
    /** @type {any} */
    const inner = maxBindings(node.expr);
    add(inner, node.capture, 1);
    return inner;
  }
  if (node.primary) return maxBindings(node.primary);
  if (node.test !== undefined) return maxBindings(node.expr);
  if (node.seq || node.and) {
    for (const part of node.seq ?? node.and) for (const [name, count] of maxBindings(part)) add(result, name, count);
    return result;
  }
  if (node.choice || node.ranked) {
    for (const part of node.choice ?? node.ranked) for (const [name, count] of maxBindings(part)) result.set(name, Math.max(result.get(name) ?? 0, count));
    return result;
  }
  if (node.optional) return maxBindings(node.optional);
  if (node.repeat) {
    for (const part of [node.repeat, node.separator]) for (const name of maxBindings(part).keys()) result.set(name, 2);
    return result;
  }
  return result;
}

// The rule or terminal that each capture of a body names.
/**
 * @param {any} node
 * @param {any} symbols
 */
function collectCaptureSymbols(node, symbols) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectCaptureSymbols(item, symbols);
    return;
  }
  if (node.capture !== undefined && node.expr) {
    let base = node.expr;
    let equals;
    while (base.test !== undefined || base.primary) {
      if (base.test === "=" && base.value?.string !== undefined) equals = base.value.string;
      base = base.expr ?? base.primary;
    }
    // A name with different symbols on different alternatives has none.
    const found = base.ref !== undefined ? base.ref : null;
    const first = !symbols.has(node.capture);
    if (!first && symbols.get(node.capture) !== found) symbols.set(node.capture, null);
    else symbols.set(node.capture, found);
    // A leaf bound under T="s" has the value s only where every binding of
    // the name has the same test. Any other binding leaves no fixed value.
    const fixed = equals !== undefined && found !== null && /^[A-Z]/.test(found) ? equals : null;
    const key = `${node.capture}=`;
    if (first) symbols.set(key, fixed);
    else if (symbols.get(key) !== fixed) symbols.set(key, null);
  }
  for (const value of Object.values(node)) if (value && typeof value === "object") collectCaptureSymbols(value, symbols);
}

// The run-time value tag of a payload whose values the document does not
// fix: the tag of payloadTag(key, value) for the string of the term.
/** @param {string} key @param {any} string */
function nativePayload(key, string) {
  return { method: NATIVE_PAYLOAD, receiver: string, args: [{ string: payloadFact(hex(key), "") }] };
}

// A set of strings for the recognizer, whose unions take at least two
// operands. A set of one string repeats it, and a set of none is empty.
/** @param {any[]} items */
function setOf(items) {
  if (!items.length) return { emptySet: true };
  return { union: items.length === 1 ? [items[0], items[0]] : items };
}

// A form whose value is a list of strings: a list, a split or a list
// difference. A constant can hold a list too, and the recognizer checks its
// type.
/** @param {any} node @returns {boolean} */
function isStringList(node) {
  return Array.isArray(node?.list) || node?.method === "split" || node?.method === "ngrams" ||
    Array.isArray(node?.difference) && node.difference.every(isStringList);
}

// The capture reads of a term, each with the position of its entry.
/** @param {any} term @returns {{capture: string, at: any}[]} */
function termCaptures(term) {
  /** @type {{capture: string, at: any}[]} */
  const reads = [];
  /** @type {[any, any][]} */
  const pending = [[term, term?.at]];
  while (pending.length) {
    const [node, at] = /** @type {[any, any]} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push([item, at]);
      continue;
    }
    if (typeof node.capture === "string" && node.capture !== "" && !node.expr) reads.push({ capture: node.capture, at });
    const here = node.at ?? at;
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push([value, here]);
  }
  return reads;
}

// The note of each fold, by the array of constants that it reads. Only a
// document being lowered has one.
/** @type {WeakMap<any[], (name: string, at: any) => void>} */
const foldNotes = new WeakMap();


/**
 * The stage of a document lowered alone, outside a pipeline: its own
 * constants in their written order.
 * @param {any} dom
 * @param {string} path
 * @returns {StageContext}
 */
function documentStage(dom, path) {
  /** @type {Map<string, {record: any, document: string}[]>} */
  const versions = new Map();
  /** @type {Map<any, import("./versions.js").VersionSite>} */
  const sites = new Map();
  for (const constant of dom.constants ?? []) {
    if (!versions.has(constant.name)) versions.set(constant.name, []);
    const list = /** @type {any[]} */ (versions.get(constant.name));
    sites.set(constant, { name: constant.name, index: list.length });
    list.push({ record: constant, document: path });
  }
  return { constants: versions, siteOf: record => sites.get(record) ?? null };
}



// Whether an expression names a constant, or the constant of that name.
/** @param {any} node @param {string} [name] @returns {boolean} */
function mentionsConstant(node, name) {
  /** @type {any[]} */
  const pending = [node];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== "object") continue;
    if (!Array.isArray(item) && typeof item.const === "string" && (name === undefined || item.const === name)) return true;
    for (const value of Object.values(item)) if (value && typeof value === "object") pending.push(value);
  }
  return false;
}

// The visible keys of a tag term of a node, a span or a forest: its tags
// without the private facts.
/** @param {any} term */
function visibleOf(term) {
  return { method: NATIVE_VISIBLE, receiver: term, args: [{ string: PRIVATE_TAG }] };
}

/** @param {string} name */
function isRuleName(name) {
  return !/^[A-Z_]/.test(name);
}

// The names that a single symbol, or each route of a choice of single
// symbols, reads: a rule, a template or a terminal.
/**
 * @param {any} node
 * @param {Set<string>} [into]
 * @returns {Set<string>}
 */
function symbolNames(node, into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (node.choice || node.ranked) {
    for (const route of node.choice ?? node.ranked) symbolNames(route, into);
    return into;
  }
  let base = node;
  while (base && (base.capture !== undefined && base.expr || base.test !== undefined || base.primary)) base = base.expr ?? base.primary;
  if (base?.ref !== undefined) into.add(base.ref);
  else if (base?.call !== undefined) into.add(base.call);
  else if (base?.param !== undefined) into.add("@" + base.param);
  else if (base?.splice !== undefined) symbolNames(base.splice, into);
  return into;
}

/**
 * The names that a rule compares with a pattern or another node, on the
 * left of the comparison.
 * @param {any} rule
 * @returns {Set<string>}
 */
function structurallyCompared(rule) {
  /** @type {Set<string>} */
  const names = new Set();
  // Every clause of the statement: its conditions, its messages, its
  // emission, and the terms of the statement and of each alternative.
  const stack = [rule.conditions, rule.error, rule.warning, rule.emit, rule.term,
    ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term)];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    if ((node.op === "≅" || node.op === "≇") && typeof node.left?.capture === "string") names.add(node.left.capture);
    if (node.difference) {
      let base = node.difference[0];
      while (base?.difference) base = base.difference[0];
      if (typeof base?.capture === "string") names.add(base.capture);
    }
    // A function can compare its argument, and its body can stand in
    // another document. So each capture that an argument reads counts.
    if (node.apply !== undefined) for (const name of capturesIn(node.arg ?? node.args)) names.add(name);
    for (const value of Object.values(node)) if (value && typeof value === "object") stack.push(value);
  }
  return names;
}

/**
 * The capture names that an expression reads.
 * @param {any} node
 * @returns {Set<string>}
 */
function capturesIn(node) {
  /** @type {Set<string>} */
  const names = new Set();
  const stack = [node];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;
    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
      continue;
    }
    if (typeof current.capture === "string" && current.capture !== "") names.add(current.capture);
    for (const value of Object.values(current)) if (value && typeof value === "object") stack.push(value);
  }
  return names;
}

// The names that the primary symbols of a body read.
/** @param {any} node @param {Set<string>} [into] */
function primaryNames(node, into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) primaryNames(item, into);
    return into;
  }
  if (node.primary) return symbolNames(node.primary, into);
  for (const value of Object.values(node)) if (value && typeof value === "object") primaryNames(value, into);
  return into;
}

// The names that each capture of a body can bind.
/** @param {any} node @param {Map<string, Set<string>>} rules */
function collectCaptureRules(node, rules) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectCaptureRules(item, rules);
    return;
  }
  if (node.capture !== undefined && node.expr) {
    if (!rules.has(node.capture)) rules.set(node.capture, new Set());
    symbolNames(node.expr, rules.get(node.capture));
    if (isCompoundCapture50(node)) primaryNames(node.expr, rules.get(node.capture));
  }
  for (const value of Object.values(node)) if (value && typeof value === "object") collectCaptureRules(value, rules);
}

/**
 * Whether a clause is a universal predicate over a repeated capture, which an
 * item condition of its braces tests.
 * @param {any} node
 * @param {any} bridge
 */
function isItemPredicate(node, bridge) {
  return node?.method === "all" && node.receiver?.capture && !bridge.atMostOne?.has(node.receiver.capture) &&
    bridge.repeated?.has(node.receiver.capture) && node.args[0]?.lambda !== undefined;
}

/**
 * The capture names of an expression.
 * @param {any} node
 * @param {Set<string>} [into]
 * @returns {Set<string>}
 */
function capturesOfNode(node, into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) capturesOfNode(item, into);
    return into;
  }
  if (typeof node.capture === "string") into.add(node.capture);
  for (const value of Object.values(node)) if (value && typeof value === "object") capturesOfNode(value, into);
  return into;
}

// The text that the recognizer gets for a message, which the stage evaluates.
const LATE_MESSAGE = "a message that the stage evaluates";

/** @type {Record<string, string>} the receiver kinds of the table, as text */
const KIND_NAMES = {
  token: "a leaf", omitted: "a leaf that can be omitted with a default", rule: "a rule node", compound: "a compound binding",
  self: "$", list: "a list", root: "the root of a forest", span: "a span", item: "the item of a predicate",
};

/**
 * A recognizer read, as text for a message.
 * @param {any} item
 */
function describeRead(item) {
  if (typeof item.captured === "string") return `the presence of $${item.captured}`;
  if (item.method !== undefined) return `.${item.method} of $${item.receiver.capture}`;
  return `a structural comparison of $${item.left.capture}`;
}

/**
 * The name of the termless rule that a compound binding stands for in the
 * value statuses.
 * @param {string} rule
 * @param {string} capture
 */
export function compoundRuleName(rule, capture) {
  return `\u0000compound:${rule}:${capture}`;
}

/**
 * The target of a value read on a body symbol: the symbol itself, or a
 * compound binding as its termless rule, or null for a leaf.
 * @param {any} base
 * @param {string | undefined} rule
 * @returns {any}
 */
function valueTarget(base, rule) {
  if (!base || typeof base !== "object") return null;
  if (isCompoundCapture50(base)) return { ref: compoundRuleName(rule ?? "", base.capture) };
  if (base.ref !== undefined) return /^[A-Z_]/.test(base.ref) ? null : { ref: base.ref };
  // A splice reads the value of the node of its rule or call.
  if (base.splice !== undefined) return valueTarget(base.splice, rule);
  if (base.call !== undefined || base.param !== undefined) return base;
  return null;
}

/** @param {any} target */
function shownTarget(target) {
  if (typeof target.ref === "string") return target.ref.startsWith("\u0000compound:") ? `the compound binding $${target.ref.split(":").at(-1)}` : target.ref;
  if (target.call !== undefined) return `the call ${target.call}`;
  if (target.param !== undefined) return `@${target.param}`;
  return "the splice";
}

/**
 * The symbols that each capture of a body can bind: each written symbol,
 * and a compound binding as its termless rule. A leaf of an elidable head
 * with a default that is not empty is marked.
 * @param {any} node
 * @param {Map<string, any[]>} targets
 * @param {string} rule
 * @param {boolean} [elidable]
 */
function collectCaptureTargets(node, targets, rule, elidable = false) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectCaptureTargets(item, targets, rule, elidable);
    return;
  }
  if (node.capture !== undefined && node.expr) {
    if (!targets.has(node.capture)) targets.set(node.capture, []);
    const list = /** @type {any[]} */ (targets.get(node.capture));
    if (isCompoundCapture50(node)) list.push({ ref: compoundRuleName(rule, node.capture) });
    else {
      let base = node.expr;
      while (base && (base.test !== undefined || base.primary)) base = base.expr ?? base.primary;
      const choices = base?.choice ?? [base];
      for (const choice of choices) {
        let inner = choice;
        while (inner && (inner.test !== undefined || inner.primary || inner.capture !== undefined && inner.expr)) inner = inner.expr ?? inner.primary;
        if (inner?.ref !== undefined) list.push(elidable && /^[A-Z_]/.test(inner.ref) ? { ref: inner.ref, omittedDefault: true } : { ref: inner.ref });
        else if (inner?.call !== undefined || inner?.splice !== undefined || inner?.param !== undefined) list.push(inner);
        else if (inner?.literal !== undefined || inner?.range !== undefined || inner?.wildcard !== undefined) list.push({ leaf: true });
        else list.push({ unknown: true });
      }
    }
  }
  const nested = node.elidable && node.default && !(node.default.string === "") ? true : node.elidable ? false : elidable;
  for (const [key, value] of Object.entries(node)) if (value && typeof value === "object") collectCaptureTargets(value, targets, rule, key === "optional" ? nested : elidable);
}

/** @param {any} node */
function isSingleSymbol(node) {
  if (node.capture !== undefined) return isSingleSymbol(node.expr);
  if (node.choice) return node.choice.every(isSingleSymbol);
  return SYMBOL_KEYS.some(key => Object.hasOwn(node, key)) && !node.optional && !node.repeat;
}


/** The placeholder of a constant whose value the recognizer cannot hold. */
const OPAQUE = Object.freeze({ string: "" });
/**
 * The recognizer methods that cannot fail where their operands cannot. A
 * split is safe only with a written delimiter that is not empty. Every
 * other method and every call is unsafe to erase (docs/engine.md, "Load and specialization").
 */
const SAFE_METHODS = new Set(["has", "has-value", "keys", "flags", "classes", "select", "join", "ngrams", "union", "length", "overlaps"]);

/**
 * Whether the evaluation of a recognizer form cannot fail and has no
 * effect, so that a fold can erase it.
 * @param {any} node
 * @returns {boolean}
 */
export function foldSafe(node) {
  if (!node || typeof node !== "object") return true;
  if (Array.isArray(node)) return node.every(foldSafe);
  if (node.op !== undefined) return SAFE_OPERATORS.has(node.op) && foldSafe(node.left) && foldSafe(node.right);
  if (node.method !== undefined) {
    if (node.method === "split") {
      const delimiter = node.args?.[0];
      if (typeof delimiter?.string !== "string" || delimiter.string === "") return false;
    } else if (!SAFE_METHODS.has(node.method)) return false;
    return foldSafe(node.receiver) && foldSafe(node.args ?? []);
  }
  // Each other record is safe only by a form that the list names, with
  // the members that hold its operands. A constant reference, a call and
  // a record of an unknown form need a proof that the fold does not have.
  const form = [...SAFE_FORMS.keys()].find(key => key in node);
  if (form === undefined) return false;
  return /** @type {string[]} */ (SAFE_FORMS.get(form)).every(member => foldSafe(node[member]));
}

/** The comparisons of the recognizer, which take typed operands and cannot fail. */
const SAFE_OPERATORS = new Set(["=", "≠", "∈", "∉", "⊆", "⊈", "<", "≤", ">", "≥"]);

/**
 * The forms of recognizer records whose evaluation cannot fail and has no
 * effect, by the member that names each form, with the members that hold
 * their operands.
 * @type {Map<string, string[]>}
 */
const SAFE_FORMS = new Map([
  ["constant", []], ["string", []], ["integer", []], ["tag", []], ["emptySet", []], ["set", []], ["capture", []],
  ["all", ["all"]], ["any", ["any"]], ["not", ["not"]], ["if", ["if", "then", "else"]], ["nonempty", ["nonempty"]],
  ["union", ["union"]], ["intersection", ["intersection"]], ["difference", ["difference"]], ["concat", ["concat"]],
]);

/**
 * A conjunction or a disjunction with its constant parts folded in their
 * order (docs/engine.md, "Load and specialization"). The parts after a decisive
 * part do not run, and a part that decides nothing goes. The parts before
 * a decisive part run first, so they stay up to the last one that can
 * fail, since an earlier part can stop the operation before it.
 * @param {"all" | "any"} key
 * @param {any[]} parts
 * @param {any} [base] the other fields of the written form
 * @returns {any}
 */
export function orderedFold(key, parts, base = {}) {
  const [unit, zero] = key === "all" ? [DOM_TRUE, DOM_FALSE] : [DOM_FALSE, DOM_TRUE];
  const decisive = parts.indexOf(zero);
  const reached = (decisive < 0 ? parts : parts.slice(0, decisive)).filter(part => part !== unit);
  if (decisive >= 0) {
    let last = -1;
    reached.forEach((part, index) => {
      if (!foldSafe(part)) last = index;
    });
    return last < 0 ? zero : { ...base, [key]: [...reached.slice(0, last + 1), key === "all" ? REACHED_FALSE : REACHED_TRUE] };
  }
  return reached.length === 0 ? unit : reached.length === 1 ? reached[0] : { ...base, [key]: reached };
}

/**
 * An implication with its constant parts folded: the antecedent runs first,
 * so one that can fail stays before a consequent that holds.
 * @param {any} test the folded antecedent
 * @param {() => any} consequent the folded consequent, which runs only where the antecedent can hold
 * @param {any} [base] the other fields of the written form
 * @returns {any}
 */
export function orderedImplication(test, consequent, base = {}) {
  if (test === DOM_FALSE) return DOM_TRUE;
  const then = consequent();
  if (test === DOM_TRUE) return then;
  if (then === DOM_TRUE) return foldSafe(test) ? DOM_TRUE : { ...base, if: test, then: REACHED_TRUE };
  return { ...base, if: test, then };
}

// The truth values that a fold keeps after a reached part that can fail.
// The recognizer folds a truth constant away together with the parts
// before it, so these are comparisons that hold or fail on their own.
const REACHED_TRUE = Object.freeze({ op: "=", left: Object.freeze({ string: "" }), right: Object.freeze({ string: "" }) });
const REACHED_FALSE = Object.freeze({ op: "≠", left: Object.freeze({ string: "" }), right: Object.freeze({ string: "" }) });

// The data of a constant that waits for the invocation: it reads $INPUTS
// or a gate (docs/engine.md, "Load and specialization").
const STAGED = Symbol("staged");

/**
 * The placeholder of a constant version that waits for the invocation: the
 * placeholder of its kind, with a string that is not empty.
 * @param {any} placeholder
 */
function stagedPlaceholder(placeholder) {
  return placeholder.string === "" ? { string: STAGED_STRING50 } : placeholder;
}

/** The pattern set that matches nothing. */
const EMPTY_PATTERN = Object.freeze({ empty: true });

/**
 * One pattern of the recognizer for a set of patterns, or EMPTY_PATTERN.
 * A union and an intersection are flat in the recognizer, so a nested one
 * of the same kind joins its parent.
 * @param {any} node
 * @returns {any}
 */
function patternSet(node) {
  if (node.pattern !== undefined) return withoutTestPositions(node.pattern);
  // A constant inside a pattern of the recognizer is a constant atom, with
  // its place for the error of an undefined constant.
  if (node.const !== undefined) return { constant: node.const, ...(node.at ? { at: node.at } : {}) };
  if (node.emptySet) return EMPTY_PATTERN;
  if (node.difference) {
    const [left, right] = node.difference.map(patternSet);
    if (left === EMPTY_PATTERN || right === EMPTY_PATTERN) return left;
    return { difference: [left, right] };
  }
  const kind = node.union ? "union" : "intersection";
  const parts = [];
  for (const item of node[kind].map(patternSet)) {
    if (item === EMPTY_PATTERN) {
      if (kind === "intersection") return EMPTY_PATTERN;
      continue;
    }
    for (const part of item[kind] ?? [item]) parts.push(part);
  }
  if (!parts.length) return EMPTY_PATTERN;
  return parts.length === 1 ? parts[0] : { [kind]: parts };
}

/**
 * Whether a body is one plain symbol, which gives its bag to a node with no
 * term (stage.js, isPlainSymbol).
 * @param {any} node
 * @returns {boolean}
 */
function plainBody(node) {
  if (node.capture !== undefined && node.expr) return plainBody(node.expr);
  if (node.choice) return node.choice.every(plainBody);
  if (node.test !== undefined) return plainBody(node.expr);
  return SYMBOL_KEYS.some(key => Object.hasOwn(node, key));
}

/**
 * A capture name that no capture of the rule uses.
 * @param {string} base
 * @param {Map<string, any>} used
 */
function uniqueCapture(base, used) {
  let name = base;
  while (used.has(name)) name += "_";
  return name;
}

/**
 * Whether an expression is the join of the input values of `$`.
 * @param {any} value
 */
function isOwnInputJoin(value) {
  return value?.method === "join" && !value.args.length && value.receiver?.map?.method === "tokens" &&
    value.receiver.by?.property === "value" && value.receiver.map.receiver?.method === "span" && value.receiver.map.receiver.receiver?.capture === "";
}

/**
 * Whether a lowered term reads a query, which a status cannot wait for.
 * @param {any} term
 */
function readsQuery(term) {
  const stack = [term];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    if (["parse", "error-free", "followed-by", "preceded-by"].includes(node.method)) return true;
    for (const value of Object.values(node)) if (value && typeof value === "object") stack.push(value);
  }
  return false;
}

/**
 * The rules, templates and parameters that a body reads as symbols. A
 * parameter of a template is named `@template:param`.
 * @param {any} body
 * @param {string} [template] the template whose parameters the body names
 * @returns {string[]}
 */
function bodySymbols(body, template) {
  /** @type {Set<string>} */
  const names = new Set();
  const stack = [body];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    if (typeof node.ref === "string" && !/^[A-Z_]/.test(node.ref)) names.add(node.ref);
    if (typeof node.call === "string") names.add(node.call);
    if (typeof node.param === "string" && template !== undefined) names.add(`@${template}:${node.param}`);
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") stack.push(value);
  }
  return [...names];
}

/**
 * The captures that a written part reads and that no function of the part
 * binds.
 * @param {any} node
 * @param {Set<string>} [bound]
 * @param {Set<string>} [into]
 * @returns {Set<string>}
 */
function freeCaptures(node, bound = new Set(), into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) freeCaptures(item, bound, into);
    return into;
  }
  if (typeof node.capture === "string" && !bound.has(node.capture)) into.add(node.capture);
  const inner = node.lambda !== undefined && node.lambda !== "" ? new Set([...bound, node.lambda]) : bound;
  for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") freeCaptures(value, inner, into);
  return into;
}

/**
 * The captures that an expression reads outside a binding test. A binding
 * test is a bare capture in a truth position, or the receiver of
 * .present. It decides without a bound capture, since an absent capture
 * tests false. A part that the binding test of a capture guards reads that
 * capture only where it is present (docs/engine.md, "3.6 Clauses").
 * @param {any} node
 * @param {boolean} [truth] whether the node stands in a truth position
 * @param {Set<string>} [bound] the names of function binders and of
 *   captures that a binding test guards
 * @param {Set<string>} [into]
 * @returns {Set<string>}
 */
function readCaptures(node, truth = false, bound = new Set(), into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (Array.isArray(node)) {
    for (const item of node) readCaptures(item, truth, bound, into);
    return into;
  }
  if (typeof node.capture === "string" && !bound.has(node.capture) && !truth) into.add(node.capture);
  if (node.method === "present" && node.receiver?.capture !== undefined && !node.args?.length) return into;
  let inner = node.lambda !== undefined && node.lambda !== "" ? new Set([...bound, node.lambda]) : bound;
  /** @param {any} test */
  const tested = test => test?.capture ?? (test?.method === "present" ? test.receiver?.capture : undefined);
  const guarded = tested(node.guard) ?? (node.else === undefined ? tested(node.if) : undefined);
  if (typeof guarded === "string") inner = new Set([...inner, guarded]);
  for (const [key, value] of Object.entries(node)) {
    if (key === "at" || !value || typeof value !== "object") continue;
    const truthPart = key === "guard" || key === "not" || key === "all" || key === "any" || key === "if";
    readCaptures(value, truthPart, truthPart ? bound : inner, into);
  }
  return into;
}

/** How a message names each written form of a constant. */
const FORM_NAMES = /** @type {Record<string, string>} */ ({ string: "a string", strings: "a list of strings", keys: "a key set", pattern: "a pattern" });

/**
 * The placeholder of a constant version whose value specialization gives,
 * of the kind of its written form. A string placeholder is not empty, since
 * the recognizer checks a constant delimiter.
 * @param {string} form
 * @returns {any}
 */
function placeholderOf(form) {
  if (form === "keys") return { tag: WRITTEN };
  if (form === "strings") return setOf([{ string: "" }]);
  return { string: "" };
}

/**
 * The value record of the version of a constant that a read selects, with
 * each alias followed to its value: the version before a version for a
 * read of its own name inside it, and the final version otherwise. Null
 * for a missing or cyclic name.
 * @param {string} name
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {{name: string, index: number} | null} [self] the version that holds the read
 * @returns {any}
 */
export function followConstant(name, constants, self = null) {
  const seen = new Set();
  let site = self;
  let current = name;
  for (;;) {
    const versions = constants.get(current);
    if (!versions?.length) return null;
    const index = site?.name === current ? site.index - 1 : versions.length - 1;
    if (index < 0) return null;
    const key = `${current}#${index}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const value = versions[index].record.value;
    if (value?.const === undefined) return value;
    site = { name: current, index };
    current = value.const;
  }
}

/**
 * The written form of a value: "string", "strings" for a list, "keys" for
 * a key set, "pattern", or "other" for a form that the recognizer cannot
 * hold, such as a function, a number or a conditional of two forms. A
 * constant has the form of the version that the read selects. The form
 * reads only the written expressions, never a value.
 * @param {any} node
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {{name: string, index: number} | null} [self]
 * @returns {"string" | "strings" | "keys" | "pattern" | "other"}
 */
export function formOf(node, constants, self = null) {
  // The walk reads each operand once. A read of a constant version whose
  // walk is known is not walked again, so a value that reads another
  // constant twice at each of many levels costs work in proportion to its
  // size. A version on the path of the read closes a cycle and has the
  // form "other". So a known walk stands for a new read only when no
  // version that it met is on the path of the new read.
  /** @type {string[]} */
  const path = [];
  /** @type {Set<string>[]} */
  const met = [];
  /** @type {Map<string, {form: "string" | "strings" | "keys" | "pattern" | "other", met: Set<string>}>} */
  const known = new Map();
  /**
   * @param {any} node
   * @param {{name: string, index: number} | null} self
   * @returns {"string" | "strings" | "keys" | "pattern" | "other"}
   */
  const walk = (node, self) => {
    if (!node || typeof node !== "object") return "other";
    if (node.string !== undefined || Array.isArray(node.concat)) return "string";
    if (node.pattern !== undefined || node.emptySet || isPatternSet(node)) return "pattern";
    if (Array.isArray(node.list)) return "strings";
    if (Array.isArray(node.bag) || node.inputs) return "keys";
    const operands = node.union ?? node.intersection ?? node.difference;
    if (Array.isArray(operands)) {
      const first = walk(operands[0], self);
      if (node.difference && first === "strings") return "strings";
      return operands.slice(1).every((/** @type {any} */ operand) => walk(operand, self) === first) ? first : "other";
    }
    if (["keys", "flags", "classes", "select", "classify"].includes(node.method)) return "keys";
    if (node.method === "union" && node.receiver?.map === undefined) return "keys";
    if (node.method === "split" || node.method === "ngrams") return "strings";
    if (node.method === "join" || node.method === "source-text" || node.method === "decomposed-source-text") return "string";
    if (node.if !== undefined && node.else !== undefined) {
      const then = walk(node.then, self);
      return walk(node.else, self) === then ? then : "other";
    }
    if (node.const !== undefined) {
      if (node.const === "INPUTS") return "keys";
      const versions = constants.get(node.const);
      if (!versions?.length) return "other";
      const index = self?.name === node.const ? /** @type {any} */ (self).index - 1 : versions.length - 1;
      if (index < 0) return "other";
      const key = `${node.const}#${index}`;
      met.at(-1)?.add(key);
      // A cycle is on the path of the read, not across sibling operands.
      if (path.includes(key)) return "other";
      const before = known.get(key);
      if (before && !path.some((step) => before.met.has(step))) {
        for (const step of before.met) met.at(-1)?.add(step);
        return before.form;
      }
      path.push(key);
      met.push(new Set([key]));
      const form = walk(versions[index].record.value, { name: node.const, index });
      path.pop();
      const own = /** @type {Set<string>} */ (met.pop());
      for (const step of own) met.at(-1)?.add(step);
      if (!path.some((step) => own.has(step))) known.set(key, { form, met: own });
      return form;
    }
    return "other";
  };
  return walk(node, self);
}

/**
 * The string of a written string, or of a concatenation of written
 * strings, or undefined.
 * @param {any} node
 * @returns {string | undefined}
 */
function literalString(node) {
  if (!node || typeof node !== "object") return undefined;
  if (typeof node.string === "string") return node.string;
  if (!Array.isArray(node.concat)) return undefined;
  const parts = node.concat.map(literalString);
  return parts.every((/** @type {any} */ part) => typeof part === "string") ? parts.join("") : undefined;
}

/**
 * The strings of a written list of written strings, with each list splat
 * of such a list or of a constant whose version is one in place, or null.
 * An item under a gate or a guard is no written item.
 * @param {any} node
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {{name: string, index: number} | null} [self]
 * @returns {string[] | null}
 */
function literalStringList(node, constants, self = null) {
  if (node?.const !== undefined) {
    const value = followConstant(node.const, constants, self);
    return value ? literalStringList(value, constants, null) : null;
  }
  if (!Array.isArray(node?.list)) return null;
  /** @type {string[]} */
  const strings = [];
  for (const item of node.list) {
    if (item.gates?.length || item.guard) return null;
    if (item.kind === "splat") {
      const inner = literalStringList(item.value, constants, self);
      if (!inner) return null;
      for (const each of inner) strings.push(each);
      continue;
    }
    const text = literalString(item.value);
    if (text === undefined) return null;
    strings.push(text);
  }
  return strings;
}

/**
 * The keys of a written key set whose keys stand on every route, through
 * constants by the version that each read selects: bare entries, splats of
 * such sets and deletions, with no gate and no guard. Null for any other
 * form, and for a cycle.
 * @param {any} node
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {{name: string, index: number} | null} self the version of a constant that holds the set
 * @param {Set<string>} [seen]
 * @param {Map<string, string[]>} [known] the keys of each version whose walk gave keys
 * @returns {string[] | null}
 */
function closedKeySet(node, constants, self, seen = new Set(), known = new Map()) {
  if (node?.const !== undefined) {
    if (node.const === "INPUTS") return null;
    const versions = constants.get(node.const);
    if (!versions?.length) return null;
    const index = self && self.name === node.const ? self.index - 1 : versions.length - 1;
    const key = `${node.const}#${index}`;
    if (index < 0 || seen.has(key)) return null;
    // A cycle gives no keys, and so does every walk through it. So a
    // version whose walk gives keys met no cycle, and a mask that reads it
    // twice walks it once.
    const found = known.get(key);
    if (found) return found;
    const keys = closedKeySet(versions[index].record.value, constants, { name: node.const, index }, new Set([...seen, key]), known);
    if (keys) known.set(key, keys);
    return keys;
  }
  if (!Array.isArray(node?.bag)) return null;
  /** @type {Set<string>} */
  const keys = new Set();
  for (const entry of node.bag) {
    if (entry.gates.length || entry.guard) return null;
    if (entry.kind === "bare") keys.add(entry.key);
    else if (entry.kind === "delete") keys.delete(entry.key);
    else if (entry.kind === "splat") {
      const inner = closedKeySet(entry.value, constants, self, seen, known);
      if (!inner) return null;
      for (const key of inner) keys.add(key);
    } else return null;
  }
  return [...keys];
}

/** The most lowerings of constant splats inside one outermost splat. */
const SPLAT_WORK_LIMIT50 = 4096;
const SPLAT_LIMIT50 = Symbol("splat preparation limit");

/**
 * Whether an entry of a bag applies only where a test holds: it has a gate,
 * a guard, or a later deletion of its key that a constant splat leaves out
 * of the bag around it (flatEntries).
 * @param {any} entry
 * @returns {boolean}
 */
function isConditional50(entry) {
  return !!entry.guard || entry.gates.length > 0 || !!entry.cancel50?.length;
}

/**
 * Whether an expression reads a constant or calls a function.
 * @param {any} node
 * @returns {boolean}
 */
function readsConstantOrCall(node) {
  /** @type {any[]} */
  const pending = [node];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== "object") continue;
    if (!Array.isArray(item) && (item.const !== undefined || item.apply !== undefined)) return true;
    for (const value of Object.values(item)) if (value && typeof value === "object") pending.push(value);
  }
  return false;
}

/**
 * Whether an expression reads a constant or calls a function of that name.
 * @param {any} node
 * @param {string} name
 */
function callsOrReads(node, name) {
  /** @type {any[]} */
  const pending = [node];
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== "object") continue;
    if (!Array.isArray(item) && (item.const === name || item.apply === name)) return true;
    for (const value of Object.values(item)) if (value && typeof value === "object") pending.push(value);
  }
  return false;
}

/**
 * Whether a tag term can give a key from a source with no evidence: a
 * constant, such as the permission set $INPUTS, a parameter or a
 * classification. A literal key, which a node constructor cannot write for
 * an engine membership, has none either.
 * @param {any} term
 * @returns {boolean}
 */
function unbacked(term) {
  const stack = [term];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    if (node.const !== undefined || node.param !== undefined || node.method === "classify") return true;
    if (typeof node.tag === "string" && node.tag.startsWith("_")) return true;
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") stack.push(value);
  }
  return false;
}

/**
 * The part of a tag term whose keys have evidence (docs/engine.md,
 * "Engine-tag provenance"): the tags of a captured node, a span or a forest
 * keep the evidence of their nodes and tokens. A literal, a constant, a
 * parameter and a classification give none. A union keeps the evidence of
 * each operand, an intersection keeps a key that both operands hold where one
 * has evidence for it, and a difference keeps the evidence of its left.
 * @param {any} term
 * @returns {any}
 */
function evidencedTags(term) {
  const none = { emptySet: true };
  if (!term || typeof term !== "object") return none;
  if (term.tag !== undefined || term.const !== undefined || term.param !== undefined || term.emptySet || term.string !== undefined) return none;
  if (Array.isArray(term.union)) return { union: term.union.map(evidencedTags) };
  if (Array.isArray(term.intersection)) return { intersection: [{ union: term.intersection.map(evidencedTags) }, ...term.intersection] };
  if (Array.isArray(term.difference)) return { difference: [evidencedTags(term.difference[0]), ...term.difference.slice(1)] };
  if (term.if !== undefined) return { if: term.if, then: evidencedTags(term.then) };
  if (term.method === "classify" || term.method === NATIVE_VALUE_STATUS || term.method === NATIVE_PAYLOAD) return none;
  if (term.method === NATIVE_KEYS || term.method === NATIVE_VISIBLE || term.method === NATIVE_INSTALL) {
    const args = term.method === NATIVE_KEYS && ["splat", "dropif", "select"].includes(term.args[0]?.string)
      ? [term.args[0], term.args[0].string === "splat" ? evidencedTags(term.args[1]) : term.args[1], ...term.args.slice(2)] : term.args;
    return term.method === NATIVE_INSTALL ? evidencedTags(term.receiver) : { ...term, receiver: evidencedTags(term.receiver), args };
  }
  // The tags of a capture, a span or a forest.
  return term;
}
