// The format 50 loader recognizes a stage with the format 49 recognizer.
// This module lowers one DOM 50 document to the records that the recognizer
// reads. Recognition sees the visible keys of a bag as tags, the certified
// rule values as strings, and the conditions as format 49 conditions. Bags,
// emission and results stay in the format 50 modules.

import { GencmuError, OWN_BAG_TEXT } from "../errors.js";
import { Evaluator, isPatternSet } from "./evaluate.js";
import { listedNames } from "../list-presence.js";
import { DOM_TRUE, DOM_FALSE, REACHED_FALSE, REACHED_TRUE, bindingTests50, bracesPrecede, canFail50, capturesMentioned, definitionProblem, isDomConstant, itemCaptureProblem, truthResults, withNativeMethods } from "../dom.js";
import { BODY_MARKS50, RANGE_ORIGINS50, TEMPLATE_FLOW50, STAGED_STRING50, methodShapeProblem, withWrittenAt50, NATIVE_EARLY_VALUE, NATIVE_FAILS, NATIVE_INSTALL, NATIVE_JOIN, NATIVE_VALUE_EQUAL, VALUE_TEST_READS, NATIVE_KEYS, NATIVE_PAYLOAD, NATIVE_STORED_VALUE, NATIVE_VALUE_STATUS, NATIVE_VISIBLE, PRIVATE_TAG, WRITTEN_FACT, isPrivateTag, keyedRefuseFact, payloadFact, presentFact, privateFact, refuseFact, ruleFaultFact, unreadPayloadFact } from "../methods.js";
import { observationRow, OBSERVATIONS } from "./observations.js";
import { operandFields50, recordKind50 } from "./records.js";
import { BOUNDARY_METHODS, boundaryAtoms } from "../clause-walk.js";
import { DEFAULT_SITES50 } from "./walk.js";
import { recipeLocations } from "../recipes.js";
import { patternBindingFaults50, patternDecorationFaults50 } from "../pattern-shapes.js";
import { captureNames50, captureSlots50, conditionApplies50, isCompoundCapture50, ITEM_CAPTURES50, rankedOnlyNames, sharedSlots50, typeFaults50, unitSlots50 } from "./validate.js";
import { isRefusal, refusal } from "./refusals.js";
import { boundConstant50, constantName50, ConstantVersions50, pinVersions50, versionIndex } from "./versions.js";
import { writtenRuleKey, bindWrittenRulesAndPatterns50 } from "./written.js";
import { NATIVE_APPLY50, NATIVE_ARGUMENT50, NATIVE_CHOOSE50 } from "../methods.js";
import { countWork, hooks } from "../testing.js";
import { addNaturals, compareNaturals, isNumber, minNatural, naturalJSON, naturalOf } from "./naturals.js";
// A condition that never holds, in a form that the recognizer reads in a
// written document.
export const NEVER = Object.freeze({ not: { op: "=", left: { string: "" }, right: { string: "" } } });

/**
 * The capture name that marks a primary without a written label. The
 * bridge adds underscores until no capture of the rule has the name.
 */
export const PRIMARY_CAPTURE = "primary_";

export const SYMBOL_KEYS = ["ref", "call", "param", "literal", "range", "wildcard", "splice", "test"];
const SPAN_READS = new Set([
  "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens",
  "starts-input", "ends-input", "source-text", "decomposed-source-text",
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
 * A lowered copy keeps what the expansion of templates notes beside the
 * written record (expand.js).
 * @template T
 * @param {any} written
 * @param {T} lowered
 * @returns {T}
 */
export function keepExpansionMarks50(written, lowered) {
  for (const marks of [RANGE_ORIGINS50, TEMPLATE_FLOW50, patternBindingFaults50, patternDecorationFaults50]) {
    const mark = marks.get(written);
    if (mark) marks.set(/** @type {any} */ (lowered), /** @type {any} */ (mark));
  }
  return lowered;
}

/**
 * The facts about the captures of some alternatives of a rule, which the
 * bridge holds in fields with the same names (captureFacts).
 * @typedef {object} CaptureFacts
 * @property {Set<string>} atMostOne the captures that bind at most one node on every route
 * @property {Set<string>} repeated the other captures
 * @property {Set<string>} braceCaptures the captures inside flat braces
 * @property {Set<string>} compounds the compound labels
 * @property {Map<string, any>} captureSymbols the symbol of each capture
 * @property {Map<string, any>} captureRules the rules of each capture
 * @property {Map<string, any[]>} captureTargets the symbols that each capture binds
 * @property {Map<string, boolean>} typedSlots the slots that decide the type faults
 * @property {Set<string>} listSlots the captures that bind a list on some alternative
 */

/**
 * Adds marks to a lowered part of a clause (methods.js, BODY_MARKS50).
 * Every rule shares the constants, so a part that holds nowhere gets an own
 * record.
 * @param {any} part
 * @param {object} marks
 * @returns {any}
 */
function markPart(part, marks) {
  if (part === DOM_TRUE) return part;
  const own = part === DOM_FALSE || part === NEVER ? { ...NEVER } : part;
  BODY_MARKS50.set(own, { ...BODY_MARKS50.get(own), ...marks });
  return own;
}

/**
 * The names of a clause that an option of a ranked choice declares.
 * @param {Set<string>} names the names of the clause
 * @param {import("./validate.js").UnitSlots50} unit the slots of an alternative (validate.js, unitSlots50)
 * @returns {string[]}
 */
function optionNames(names, { options }) {
  const declared = new Set([...options.values()].flat().flatMap(slots => [...slots.keys()]));
  return [...names].filter(name => declared.has(name));
}

/**
 * The names of a clause that belong to a ranked choice whose option can
 * change the decision whether the unit admits the clause. A name can close a
 * read of a capture that the unit lacks, and it can also open one.
 * @param {any} node the written clause
 * @param {import("./validate.js").UnitSlots50} unit
 * @returns {string[]}
 */
function decidingNames(node, unit) {
  const names = captureNames50(node), found = new Set();
  // The different slots of the options and of a unit without this choice.
  // Only the names of the clause count.
  const choices = [...unit.options.values()].map(options => [...new Map([...options, new Map()].map(slots => {
    const named = [...slots].filter(([name]) => names.has(name)).sort(([a], [b]) => a < b ? -1 : 1);
    return [JSON.stringify(named), named];
  })).values()]).filter(options => options.length > 1);
  /** The decisions for each option of the choices from one on. @param {number} at @param {[string, boolean][]} slots @returns {string} */
  const decide = (at, slots) => {
    if (at === choices.length) return conditionApplies50(node, new Map([...unit.shared, ...slots])) ? "1" : "0";
    const decisions = choices[at].map(option => decide(at + 1, [...slots, ...option]));
    if (new Set(decisions).size > 1) for (const [name] of choices[at].flat()) found.add(name);
    return decisions.join("");
  };
  decide(0, []);
  return [...found];
}

/**
 * The decision which units of an alternative admit a shared clause
 * (docs/engine.md, "3.6 Clauses"). A unit is the alternative with the slots
 * of each ranked option on its path. Without a path, a clause that names a
 * capture of an option can run, since only the option decides. Each set of
 * slots gets one decision.
 * @param {any} node the written clause
 * @param {import("./validate.js").UnitSlots50} unit the slots of the alternative
 * @returns {(path?: Map<string, boolean>[]) => boolean}
 */
function unitDecision(node, unit) {
  const names = captureNames50(node);
  /** @type {Map<string, boolean>} */
  const decisions = new Map();
  return path => {
    if (!path && optionNames(names, unit).length) return true;
    const slots = new Map(unit.shared);
    for (const option of path ?? []) for (const [name, list] of option) slots.set(name, list || !!slots.get(name));
    const key = JSON.stringify([...names].map(name => slots.get(name) ?? null));
    let admits = decisions.get(key);
    if (admits === undefined) decisions.set(key, admits = conditionApplies50(node, slots));
    return admits;
  };
}

/**
 * The format 49 records of one DOM 50 document, for recognition.
 * @param {any} dom a valid DOM 50
 * @param {string} path the document
 * @returns {any} a DOM 49 with the extra members `format50` and `origins`
 * @param {any} origins
 * @param {HiddenKeys} [hidden] the hidden keys of the stage of the document,
 * where they are not those of the document alone
 * @param {StageContext} [stage] the stitched stage that the document is lowered in
 */
export function bridgeDocument(dom, path, origins, hidden, stage) {
  return new Bridge(dom, path, origins, hidden, stage).document();
}

/**
 * @typedef {{constants: Map<string, {record: any, document: string}[]>, siteOf: (record: any) => import("./versions.js").VersionSite | null, defaults?: {gates: any[], form: string}[], defaultsKeys?: string | null, instances?: Map<any, import("./expand.js").InstanceRule50>, failures?: Map<string, GencmuError>, queryLinks?: QueryLinks50, places: WeakMap<any, string>}} StageContext
 * The stitched stage that a document is lowered in: the document of each
 * place that a lowered part holds from another one, the versions of each
 * constant in stitched order, the version of each constant record, how the
 * final stage defaults write value (loader.js, defaultsForm), and the keys
 * other than value and image that they write.
 */

/**
 * @typedef {{definingSite: import("./versions.js").VersionSite | null, path: string, ownerAt: any}} LexicalScope
 * Where an expression is written: the version of the constant that holds
 * it, its document, and the place of its record.
 */

/**
 * @typedef {{bodies: Map<any, number>, failures: Map<number, GencmuError>}} QueryLinks50
 * The links of the queries of a stage that run after the choice of a
 * parse: the number of each written body, and the failure of each body
 * that has no recognizer form.
 */

/** The names of the reads of values and of the suppliers of statuses, unique in a run. */
let valueNames = 0;

/**
 * @typedef {{demanded: Set<string>, valued?: Set<string>, domains: Map<string, any[]>, roots: Map<string, Set<string>>}} HiddenKeys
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

/** The diagnostic of a part or suffix query on a restored span. */
const RESTORED_QUERY50 = "suffix parse requires an ordinary span, not a restored span";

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
    /** The document of the written part in hand, which each diagnostic names (inVersion). */
    this.path = path;
    /** The document that the bridge lowers. The names that it gives begin with it, so no other bridge of the stage gives them. */
    this.home = path;
    this.origins = origins;
    this.stageHidden = stageHidden;
    /** @type {StageContext} */
    this.stage = stage ?? documentStage(dom, path);
    this.writtenOperands = /** @type {StageContext & {bindings?: Parameters<typeof bindWrittenRulesAndPatterns50>[1]}} */ (this.stage).bindings ?? new WeakMap();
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
    /** Whether the bridge lowers a clause of a rule, whose faults wait for the recognizer. */
    this.dormant = false;
    /** @type {Map<any, any> | undefined} the body of each alternative of the rule being lowered */
    this.bodies = undefined;
    /** @type {Map<any, object>} the owner of each alternative of the rule being lowered (clauseOwners) */
    this.owners = new Map();
    /** @type {WeakMap<object, Map<string, boolean>>} the capture slots of each body (slotsOf) */
    this.slots = new WeakMap();
    /** @type {WeakMap<object, import("./validate.js").UnitSlots50>} the capture slots of the units of each body (unitsOf) */
    this.units = new WeakMap();
    /** @type {Map<any, Map<string, boolean>[]>} the slots of each option of the ranked choices of the body being lowered */
    this.optionSlots = new Map();
    /** @type {Set<string>} the compound labels of the rule being lowered */
    this.compounds = new Set();
    /** @type {Set<string>} the captures that bind at most one node on every route of the alternatives in hand, and the other ones */
    this.atMostOne = new Set();
    this.repeated = new Set();
    /** @type {Map<string, any[]>} the written targets of each rule by its place (writtenUses50) */
    this.writtenTargetsByRule50 = new Map();
    /** @type {Map<string, (() => void)[]>} for each compound label of the rule in hand, what gives each of its bindings a value status */
    this.compoundStatuses = new Map();
    /** @type {Set<string>} the compound labels of the rule in hand whose value an early read or a copy reaches */
    this.valuedCompounds = new Set();
    /** @type {Set<string>} the captures whose value status the alternative in hand inherits through a copy */
    this.inherited = new Set();
    /** @type {Map<any, import("./validate.js").TypeFault50>} the type faults of the clauses or terms in hand (validate.js, typeFaults50) */
    this.typeFaults = new Map();
    /** @type {Map<string, boolean>} the capture slots that decide them */
    this.typedSlots = new Map();
    /** @type {Set<string>} the captures of the clauses or terms in hand that bind a list on some alternative */
    this.listSlots = new Set();
    /** @type {string[]} the calls being inlined, each by its function and its argument */
    this.inlining = [];
    /** @type {WeakMap<object, {method:string, receiver:any, args:any[]}>} */
    this.argumentSlots50 = new WeakMap();
    /** @type {((body: any) => any) | undefined} the body of a query that runs after the choice of a parse (stage.js, linkedQuery) */
    this.linkedBody = undefined;
    /** @type {((node: any) => boolean) | undefined} the truth of a closed part of a query that runs after the choice of a parse, in the scope in hand (stage.js, lateQuery) */
    this.closedTruth = undefined;
    /** @type {WeakMap<object, LexicalScope>} the scope of each predicate that stands in another scope than the query that it reads (stage.js, lateQuery) */
    this.predicateScopes = new WeakMap();
    this.nextArgument50 = 0;
    this.nextComparison50 = 0;
    /** @type {any} the place of the body in hand, for its nodes that have none */
    this.bodyAt = undefined;
    /** @type {any} the place of the clause or entry in hand, for its nodes that have none */
    this.ownerAt = undefined;
    /** @type {Set<string>} the captures of the rule in hand that bind inside flat braces */
    this.braceCaptures = new Set();
    /** @type {Set<string>} the captures that the predicate in hand reads as one item of a list (itemTruth) */
    this.itemScope = new Set();
    /** @type {string | null} the list whose binding tests hold on the visit in hand (boundCases) */
    this.boundList = null;
    /** @type {WeakMap<object, ItemResult>} the parts that hold the result of a predicate for one item (itemResult) */
    this.itemResults = new WeakMap();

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
    /** @type {Map<string, Set<string>>} */
    this.captureRules = new Map();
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
    // The reads that enumerate the values of a payload key: the writes of
    // the stage and the published values of the stage before it. An input
    // token with another value carries the fact of an unread payload
    // (stage.js, unreadPayload).
    /** @type {{key: string, at: any}[]} */
    this.domainReads = [];
    // The reads of the value of a node that recognition makes, with the
    // symbols that the receiver can bind. Each compares the stored value of
    // every such symbol with the join of its input (observations.js, "certified-value"). A read inside
    // a tag term counts where a recognizer test reads that rule's keys.
    /** @type {{targets: any[], shown: string, at: any, term: string | null}[]} */
    this.valueReads = [];
    /** @type {{rule: string, copy: any, choice: any, sole: string | null, wrap: boolean, symbols: string[]}[]} the value status of each alternative, which the loader gives the rules that an early read reaches */
    this.valueStatuses = [];
    /** @type {Map<string, {shown: string, document: string, at: any}>} each early or stored read of a value, by its name */
    this.reads50 = new Map();
    /** @type {Map<string, string>} each supplier of a value status, by its name */
    this.suppliers50 = new Map();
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

  // Each bridged record names its format 50 record, so that the stage can
  // find it after stitching copies the record. An expression in the record
  // keeps the version of the constant whose value holds it, because its
  // names select from that version (docs/notation.md, "Constants").
  /** @param {any} record */
  origin(record) {
    const id = `${this.home}#${this.origins.size}`;
    this.origins.set(id, { site: this.definingSite, ...record, document: this.path });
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
      this.siteAt(at)));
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
      // A value that a call or a conditional computes has the form of the
      // written value that it resolves to (resolvedValue50).
      const caller = this.definingSite;
      this.definingSite = site;
      let written;
      try {
        written = this.resolvedValue50(constant.value);
      } finally {
        this.definingSite = caller;
      }
      // A field that takes no expression reads its marked argument in the
      // form that the field needs (expand.js).
      const form = constant.argument50 && constant.argument50.form !== "pattern" ? constant.argument50.form : formOf(written, this.stage.constants, site);
      if (form === "pattern") {
        const value = this.reading(constant, () => this.patternConstant(constant));
        // A closed conditional selects its pattern at specialization.
        if (value.test !== undefined || value.operation) {
          const origin50 = this.origin({ constant, site, staged: site, form, choice: value });
          constants.push({ name: constant.name, op: constant.op, value: { pattern: { wildcard: true } }, at: constant.at, origin50 });
          continue;
        }
        constants.push({ name: constant.name, op: constant.op, value, at: constant.at, origin50: this.origin({ constant }) });
        continue;
      }
      const origin50 = this.origin({ constant, staged: site, form });
      constants.push({ name: constant.name, op: constant.op, value: placeholderOf(form), at: constant.at, origin50 });
    }
    return {
      format: 49,
      rules: this.dom.rules.map((/** @type {any} */ rule) => this.reading(rule, () => this.stage.instances?.has(rule) ? this.instanceRule(rule) : this.rule(rule))),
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
      writtenTargets50: this.writtenTargetsByRule50,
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
    };
  }

  /**
   * The recognizer's value of a pattern constant: its written pattern, a set
   * of patterns, or a reference to another constant.
   * @param {any} constant
   * @param {{remaining: number}} [budget]
   * @returns {any}
   */
  patternConstant(constant, budget = { remaining: 256 }, value = constant.value) {
    this.defining = constant.name;
    this.definingSite = this.stage.siteOf(constant);
    try {
      // A closed conditional gives the patterns of its branches, and
      // specialization selects one (stage.js, chosenPattern).
      if (value.if !== undefined && value.else !== undefined) {
        return { test: value.if, then: this.patternConstant(constant, budget, value.then), else: this.patternConstant(constant, budget, value.else) };
      }
      // Lower each operand once. Only the selected patterns enter the set.
      const operation = value.union ? "union" : value.intersection ? "intersection" : value.difference ? "difference" : null;
      if (operation && patternChoice50(value)) {
        return { operation, parts: value[operation].map((/** @type {any} */ part) => this.patternConstant(constant, budget, part)) };
      }
      if (--budget.remaining < 0) return { limit: true };
      if (value.pattern !== undefined) return { pattern: this.pattern(value.pattern) };
      if (value.emptySet || isPatternSet(value, true)) {
        return { pattern: this.pattern(patternSet(value)) };
      }
      if (value.const !== undefined) {
        this.noteConstantRead(value.const, value.at);
        return { const: value.const, ...(value.at ? { at: value.at } : {}) };
      }
      // Readers must refuse unsupported calls and mixed sets before this placeholder can match.
      return { pattern: { wildcard: true, empty: true } };
    } finally {
      this.defining = null;
      this.definingSite = null;
    }
  }

  /**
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
      nested(this.tagSources), nested(this.captureRules), this.untaggedPayloads.size,
      this.nativeReads.size, this.domainReads.length, this.valueReads.length];
  }

  /**
   * Copies of the records whose values are collections.
   * @returns {[Map<any, any>, Map<any, any>][]}
   */
  nestedRecords() {
    const copy = (/** @type {any} */ value) => value instanceof Set ? new Set(value) : Array.isArray(value) ? [...value] : value;
    return [this.tagSources, this.captureRules]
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
    const [classifierReads, untranslated, deferred, keyReaders, compoundKeyReads, , , untaggedPayloads,
      nativeReads, domainReads, valueReads] = snapshot.sizes;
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
    this.finalRead(node.const, node.at);
    this.noteConstantRead(node.const, node.at);
    const found = node.const === "INPUTS" ? "keys" : this.constantForm(node.const);
    // A name whose versions refer to each other in a cycle has no value.
    // A read of it fails where it runs, as the evaluator reports it.
    if (found === "other" && node.const !== "INPUTS" && !!this.stage.constants.get(node.const)?.length &&
      followConstant(node.const, this.stage.constants, this.definingSite) === null) throw this.cycleError(node.const);
    if (found !== form && !(form === "pattern" && found === "string")) this.fail(`read the constant $${constantName50(node.const)}, whose written form is not ${FORM_NAMES[form]}, in this place`, node.at);
    return { const: node.const, ...(node.at ? { at: node.at } : {}) };
  }

  /**
   * Refuses a read of an earlier version of a constant. The recognizer holds
   * the final version of each name. A pattern constant reads its own earlier
   * version, which the grammar finds by itself.
   * @param {string} name
   * @param {any} at
   */
  finalRead(name, at) {
    if (this.defining === name) return;
    const versions = this.stage.constants.get(constantName50(name)) ?? [];
    const selected = this.stage.constants.get(name) ?? [];
    if (selected[versionIndex(name, this.definingSite, selected.length)] !== versions.at(-1)) {
      this.fail(`read an earlier version of the constant $${constantName50(name)} in this place`, at);
    }
  }

  /**
   * The version of a constant that a read selects, with each alias followed
   * to its value, and the site of that version. Null for a cycle.
   * @param {string} name
   * @returns {{value: any, site: {name: string, index: number}, document: string} | null}
   */
  writtenVersion(name) {
    return constantDefinition(name, this.stage.constants, this.definingSite);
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
   * pattern and an argument of a template.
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
      this.fail(`read the constant $${constantName50(name)}, whose value it cannot hold`, at);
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
    if (directive.steps) copy.steps = directive.steps.map((/** @type {any} */ step) => step.pattern ? { ...step, pattern: this.pattern(step.pattern) } : step);
    return copy;
  }

  /** @param {any} rule */
  rule(rule) {
    // A part with no place of its own stands at the place of the rule, as a
    // written diagnostic gives it (validate.js, withOwner50).
    return this.owned(rule.at, () => this.ownRule(rule));
  }

  /**
   * Lowers a definition of a template instance, or gives null where the
   * definition has no valid form. The instance then fails where recognition
   * enters it (docs/engine.md, "Load and specialization").
   * @param {any} rule
   */
  instanceRule(rule) {
    const before = this.snapshot();
    try {
      const lowered = this.rule(rule);
      // The check has the rules of format 50, as the check of a plain rule has.
      const problem = withNativeMethods(() => definitionProblem(lowered, true));
      if (!problem) return lowered;
      throw new GencmuError("grammar", `${this.path}:${rule.at[0]}:${rule.at[1]}: rule ${rule.name}: ${problem}${this.stage.instances?.get(rule)?.call}`, { document: this.path, line: rule.at[0], column: rule.at[1] });
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      this.restoreRecords(before);
      if (!this.stage.failures?.has(rule.name)) this.stage.failures?.set(rule.name, error);
      return null;
    }
  }

  /** @param {any} rule */
  ownRule(rule) {
    /** @type {any} */
    const copy = { name: rule.name, op: rule.op };
    this.typeFaults = new Map();
    this.currentRule = rule.name;
    // A diagnostic names the rule that the author wrote.
    this.shownRule = this.stage.instances?.get(rule)?.template ?? rule.name;
    // A compound label (docs/notation.md, "Captures") binds one node for each visit. Its
    // operand lowers in place, so the label is transparent to recognition,
    // and the recognizer gives its window and tags.
    const bodies = new Map(rule.alternatives.map((/** @type {any} */ alternative) => [alternative, alternative.expr]));
    this.bodies = bodies;
    const facts = this.captureFacts(rule, rule.alternatives);
    Object.assign(this, facts);
    this.compoundStatuses = new Map();
    this.valuedCompounds = new Set();
    // The compound bindings that a structural comparison reads need the
    // structure of each position of their operand.
    this.structural = this.compounds.size ? structurallyCompared(rule) : new Set();
    this.owners = this.clauseOwners(rule);
    // The tags of each alternative read the capture sets of this rule.
    /** @type {Map<string, any>} */
    const used = new Map();
    for (const body of bodies.values()) collectCaptureSymbols(body, used);
    copy.alternatives = rule.alternatives.map((/** @type {any} */ alternative) => this.withFacts(facts, () => this.alternative(alternative, rule, used, facts)));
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
        const name = this.keepFailure(refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet read the ${key} of a root of a forest, which an alternative of ${this.shownRule} does not write in its term`,
          this.siteAt(alternative.term?.at ?? rule.at))));
        const fact = { tag: unreadPayloadFact(hex(key), name) };
        const lowered = copy.alternatives[index];
        lowered.tags = lowered.tags === undefined ? fact : { union: [lowered.tags, fact] };
      });
    }
    if (rule.conditions.length) copy.conditionCount50 = rule.conditions.length;
    try {
      this.dormant = true;
      try {
        copy.conditions = this.ownedConditions(copy, rule, facts);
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
      // The splice inventory reads the written targets of every owner before
      // lowering folds or drops a comparison (writtenUses50).
      const uses = this.writtenUses50(rule);
      if (rule.at) this.writtenTargetsByRule50.set(writtenRuleKey(rule.name, rule.at), uses.targets);
      const links = this.queryLinks(rule, uses.queries);
      if (links.length) copy.queries50 = links;
      const carriers = rule.erased ? [] : this.comparisonCarriers(rule);
      if (carriers.length) {
        // One item carries everything, since items of one node cannot
        // overlap. A comparison carrier ends in a hidden tag, so that
        // lowering does not fold it away. It reads its captures only where
        // they are present, since a route can lack one.
        const tags = carriers.map(({ condition, captures, marker }) => {
          /** @type {any} */
          let tag = { if: condition, then: { tag: marker } };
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
    // evaluates it (engine §12.1). The recognizer needs the severity and
    // rule name. Its comparison carriers already hold the pattern uses.
    if (rule.error) copy.error = { concat: [{ string: LATE_MESSAGE }] };
    if (rule.warning) copy.warning = { concat: [{ string: LATE_MESSAGE }] };
    if (rule.suppressWarnings) copy.suppressWarnings = rule.suppressWarnings;
    if (rule.erased) copy.erased = true;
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
   * The facts about captures that the lowering of a clause or a term reads,
   * for some alternatives of a rule. The bindings of these alternatives alone
   * decide them (docs/engine.md, "3.6 Clauses").
   *
   * A clause can guard a read of a name that these alternatives lack. The
   * production folds that read away, but the bridge lowers it. So the read
   * takes its symbol and its slot from the facts of the rule, and it binds
   * no node.
   * @param {any} rule
   * @param {any[]} alternatives
   * @param {CaptureFacts} [wide] the facts of the rule
   * @returns {CaptureFacts}
   */
  captureFacts(rule, alternatives, wide) {
    const written = alternatives.map(alternative => this.bodies?.get(alternative)), slots = alternatives.map(alternative => this.slotsOf(alternative));
    /** @type {CaptureFacts} */
    const facts = { atMostOne: new Set(), repeated: new Set(), braceCaptures: braceCaptures(written), compounds: compoundLabels(written),
      captureSymbols: new Map(), captureRules: new Map(), captureTargets: new Map(), typedSlots: sharedSlots50(slots),
      listSlots: new Set(slots.flatMap(slot => [...slot].filter(([, list]) => list).map(([name]) => name))) };
    const counts = new Map([...wide?.atMostOne ?? [], ...wide?.repeated ?? []].map(name => [name, 0]));
    for (const body of written) {
      for (const [name, count] of maxBindings(body)) counts.set(name, Math.max(counts.get(name) ?? 0, count));
      collectCaptureSymbols(body, facts.captureSymbols);
      collectCaptureRules(body, facts.captureRules);
      collectCaptureTargets(body, facts.captureTargets, rule.name);
    }
    for (const [name, count] of counts) (count > 1 ? facts.repeated : facts.atMostOne).add(name);
    if (!wide) return facts;
    const bound = new Set(facts.captureSymbols.keys());
    /** @type {[Map<string, any>, Map<string, any>][]} */
    const borrowed = [[facts.captureSymbols, wide.captureSymbols], [facts.captureRules, wide.captureRules], [facts.captureTargets, wide.captureTargets], [facts.typedSlots, wide.typedSlots]];
    for (const [own, all] of borrowed) for (const [name, value] of all) if (!bound.has(name)) own.set(name, value);
    for (const name of wide.compounds) if (!bound.has(name)) facts.compounds.add(name);
    return facts;
  }

  /**
   * Runs a lowering with the facts of some alternatives, and puts the
   * earlier ones back.
   * @template T
   * @param {CaptureFacts} facts
   * @param {() => T} lower
   * @returns {T}
   */
  withFacts(facts, lower) {
    const bridge = /** @type {any} */ (this), outer = Object.fromEntries(Object.keys(facts).map(key => [key, bridge[key]]));
    Object.assign(this, facts);
    try {
      return lower();
    } finally {
      Object.assign(this, outer);
    }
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
    if (emitted && typeof emitted === "object") this.observed.add(/** @type {object} */ (emitted));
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
      const read = typeof (item.captured ?? item.listed) === "string" || item.method !== undefined && typeof item.receiver?.capture === "string" ||
        (item.op === "≅" || item.op === "≇") && typeof item.left?.capture === "string";
      if (read && !this.observed.has(item)) {
        return this.fail(`read ${describeRead(item)}, which has no row in the table of recognition observations`, item.at);
      }
      for (const [key, value] of Object.entries(item)) if (key !== "at" && value && typeof value === "object") stack.push(value);
    }
  }

  /**
   * The capture slots of the body of an alternative (validate.js,
   * captureSlots50). Each clause of the rule reads them.
   * @param {any} alternative
   * @returns {Map<string, boolean>}
   */
  slotsOf(alternative) {
    const body = this.bodies?.get(alternative) ?? alternative.expr;
    let slots = this.slots.get(body);
    if (!slots) this.slots.set(body, slots = /** @type {Map<string, boolean>} */ (captureSlots50(body)));
    return slots;
  }

  /**
   * The capture slots of the body of an alternative, by the units that
   * declare them (validate.js, unitSlots50).
   * @param {any} alternative
   * @returns {import("./validate.js").UnitSlots50}
   */
  unitsOf(alternative) {
    const body = this.bodies?.get(alternative) ?? alternative.expr;
    let units = this.units.get(body);
    if (!units) this.units.set(body, units = unitSlots50(body));
    return units;
  }

  /**
   * Whether a unit of a rule can admit a shared clause.
   * @param {any} rule
   * @param {any} condition the written clause
   * @returns {boolean}
   */
  admitted(rule, condition) {
    return (rule.alternatives ?? []).some((/** @type {any} */ alternative) => unitDecision(condition, this.unitsOf(alternative))());
  }

  /**
   * @param {any} alternative
   * @param {any} rule
   * @param {Map<string, any>} used the captures of every alternative of the rule
   * @param {CaptureFacts} facts the facts of the rule
   */
  alternative(alternative, rule, used, facts) {
    const written = this.bodies?.get(alternative) ?? alternative.expr;
    this.bodyAt = written?.at ?? alternative.at ?? rule.at;
    let synthetic = PRIMARY_CAPTURE;
    while ([...used.keys()].includes(synthetic)) synthetic += "_";
    /** @type {{name: any, synthetic: string, found?: boolean, used?: Set<string>}} */
    const primary = { name: null, synthetic, used: new Set(used.keys()) };
    this.optionSlots = this.unitsOf(alternative).options;
    const expr = this.body(written, primary);
    const record = { rule, alternative, ...(primary.name !== null ? { primary: primary.name, primarySynthetic: primary.name === synthetic } : {}) };
    this.origins.set(alternativeKey(this.path, rule, rule.alternatives.indexOf(alternative)), { ...record, document: this.path });
    /** @type {any} */
    const copy = { gates: alternative.gates, expr };
    // The keys of a primary or a sole symbol become the keys of this rule.
    const sources = primary.name !== null ? primaryNames(written)
      : !rule.term && !alternative.term && isSingleSymbol(written) ? symbolNames(written) : new Set();
    for (const source of sources) this.addTagSource(rule.name, source);
    // The value status of the alternative, which the loader gives it where
    // an early read reaches the rule. A sole symbol gives its value, as the
    // stage gives it (stage.js, ruleBag), and the status reads it through a
    // capture.
    const index = rule.alternatives.indexOf(alternative);
    // Each term reads the captures of its own alternative.
    if (rule.alternatives.length > 1) Object.assign(this, this.captureFacts(rule, [alternative], facts));
    this.typeFaults = this.termFaults(rule, alternative, written);
    const supplier = this.valueSupplier(`${this.shownRule}: alternative ${index + 1} writes or keeps a value that is not the join of its input`);
    const single = primary.name === null && !rule.term && !alternative.term && (plainBody(written) || isSingleSymbol(written));
    const sole = single ? (written.capture !== undefined && !isCompoundCapture50(written) ? written.capture : uniqueCapture("sole_", used)) : null;
    const plain = single && !rule.erased && plainBody(written);
    const own = [...(primary.name !== null ? primaryNames(written) : plain ? symbolNames(written) : [])];
    this.inherited = new Set();
    const choice = this.valueChoice(rule, alternative, primary.name, plain ? sole : null, supplier);
    const joins = mentionsChildren(choice);
    // A copy of the value of a capture reads the status of each symbol
    // that the capture can bind.
    const copied = [...this.inherited].flatMap(capture => this.captureTargets.get(capture) ?? [])
      .map(target => target.ref).filter(name => typeof name === "string");
    this.valueStatuses.push({ rule: rule.name, copy: null, choice, sole, wrap: single && sole !== written.capture,
      symbols: [...joins ? bodySymbols(written) : own.filter(isRuleName), ...copied.filter(isRuleName)] });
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
        this.siteAt(at));
      tags = { method: NATIVE_INSTALL, receiver: tags, args: [evidencedTags(tags), { string: this.refuseTag(error) }] };
    }
    if (tags !== undefined) copy.tags = tags;
    // The tags of a node do not hold the keys that the stage defaults give
    // it, so a reader of its keys refuses where it reads them.
    const keys = this.stage.defaultsKeys;
    if (keys && !rule.erased) {
      const error = refusal(new GencmuError("grammar", `${this.path}: the format 50 recognizer cannot yet read the keys of ${this.shownRule}, ` +
        `because the stage defaults can give it ${keys}, which its tags in recognition do not hold`,
        this.siteAt(rule.at)));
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
    BODY_MARKS50.set(copy.expr, { ...BODY_MARKS50.get(copy.expr), routes: { primary: primary.name !== null, site: this.bodySite(written), owner: this.owners.get(alternative) },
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
          this.siteAt(site));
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
    return this.siteAt(at);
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
    const outer = this.inTagTerm, dormant = this.dormant;
    this.inTagTerm = rule.name;
    this.dormant = true;
    try {
      for (const term of terms) tags = this.bagTags(term, tags);
    } finally {
      this.inTagTerm = outer;
      this.dormant = dormant;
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
    for (const entry of term.bag) this.owned(entry.at, () => {
      /** @param {any} key */
      const hidden = key => this.hidden.demanded.has(key) || !!this.hidden.roots.get(key)?.has(this.currentRule);
      if (entry.gates.length && this.entryReadsKeys(entry, hidden)) this.fail("gate an entry of a bag", entry.at);
      // The guard is lowered only for an entry that changes the tags. A
      // guard that the bridge decides adds no test, as the recognizer has
      // no constant truth. A part runs only where its guard holds, so a
      // part whose lowering fails raises the failure there (loweredPart).
      /** @param {any} part */
      const guarded = part => entry.guard || entry.cancel50 ? guardedPart(this.loweredPart(() => this.entryTest(entry), "condition"), part, { emptySet: true }) : part;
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
            return this.tagsOf(entry.source, entry.at);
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
    const call = this.inline(value);
    if (call) return this.inlinedCall(call, body => this.splatTags(body, this.ownerAt, hidden));
    if (value?.bag) return this.bagTags(value, null) ?? { emptySet: true };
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
        return this.constantSplat(version, value.at ?? at, error => ({ tag: this.refuseTag(error) }), () => this.splatTags(version.value, this.ownerAt, hidden));
      }
    }
    if (value?.method === "select") {
      const receiver = this.tagsOf(value.receiver, at);
      const keys = this.closedKeys(value.args[0], this.definingSite);
      // A closed mask gives its visible keys as written, through constants.
      const shown = keys?.filter(isVisibleKey).map(key => ({ tag: key }));
      const mask = shown === undefined ? this.tagsOf(value.args[0], at) : shown.length === 0 ? { emptySet: true } : shown.length === 1 ? shown[0] : { union: shown };
      const visible = { intersection: [receiver, mask] };
      if (keys === null) {
        // A mask whose keys are not closed can name a hidden key that a
        // recognizer test reads.
        if ([...this.hidden.demanded].length) return this.fail("splat a selection by a mask whose keys are not closed, where a test reads a hidden key", at);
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
   * @param {{value: any, site: {name: string, index: number}, document: string}} version
   * @param {any} at the place of the read
   * @param {(error: GencmuError) => any} failed the part that raises an error
   * @param {() => any} lower
   * @returns {any}
   */
  constantSplat(version, at, failed, lower) {
    const key = `${version.site.name}#${version.site.index}`;
    if (this.activeSplats.has(key)) {
      return failed(new GencmuError("grammar", `a cycle of constants reaches $${version.site.name}`,
        this.siteAt(at)));
    }
    if (++this.splatWork > SPLAT_WORK_LIMIT50) {
      return failed(this.splatLimit(at));
    }
    this.activeSplats.add(key);
    try {
      return this.inVersion(version, lower);
    } finally {
      this.activeSplats.delete(key);
      if (this.activeSplats.size === 0) this.splatWork = 0;
    }
  }

  /** @param {any} at */
  splatLimit(at) {
    return refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet lower a splat of constants with more than ${SPLAT_WORK_LIMIT50} parts`,
      this.siteAt(at)));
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
   * The query of a written `parse`, for its link to a target. A term, an
   * emission item and the function that either calls run after the choice
   * of a parse, so recognition does not meet these queries. The target
   * reads the body alone, and the receiver says which observations of its
   * captures the query needs. A receiver that recognition cannot read, or
   * the item of a function, stands for the node itself.
   * @param {any} rule
   * @param {any} query a `parse` with its receiver bound (writtenUses50)
   * @returns {any}
   */
  queryTerm(rule, query) {
    let base = query;
    while (base.receiver) base = base.receiver;
    const slot = base.capture !== undefined && rule.alternatives.some((/** @type {any} */ alternative) =>
      base.capture === "" || this.slotsOf(alternative).has(base.capture));
    if (slot) {
      try {
        return this.expression(query);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
      }
    }
    return this.expression({ ...query, receiver: { capture: "" } });
  }

  /**
   * The links of the queries of a rule that run after the choice of a
   * parse. The number of a link belongs to the written body of its query,
   * which each reader finds again (stage.js, lateQuery). A body that has no
   * recognizer form keeps its failure, which the query raises.
   * @param {any} rule
   * @param {{query: any, body: any}[]} queries
   * @returns {{link: number, term: any}[]}
   */
  queryLinks(rule, queries) {
    const { bodies, failures } = this.stage.queryLinks ??= { bodies: new Map(), failures: new Map() };
    const linked = [];
    for (const { query, body } of queries) {
      if (!bodies.has(body)) bodies.set(body, bodies.size);
      const link = /** @type {number} */ (bodies.get(body));
      try {
        linked.push({ link, term: this.queryTerm(rule, query) });
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        failures.set(link, error);
      }
    }
    return linked;
  }

  /**
   * The written operands of a rule that can name a splice target, before
   * lowering: the bodies and terms of its alternatives, the conditions that
   * an alternative admits, its messages and its emission items. A call of a
   * written function adds the body of the version that it selects, with its
   * argument bound. A function reference in the slot of `all`, `any` or a
   * map counts as that call on an item (docs/notation.md, "Lists,
   * functions and numbers"). A Boolean test cannot hide a written use, so
   * both arms of a conditional count. Only a conditional that produces a
   * pattern selects its target. One whose guard folds keeps the arm that it
   * selects. Another keeps both arms as a choice, so that a name counts as
   * definite only where both arms name it (written.js, boundPatternUses50).
   * The same walk finds each query that a term or an emission item reaches,
   * with its written body and with its receiver bound by the calls.
   * @param {any} rule
   * @returns {{targets: any[], queries: {query: any, body: any}[]}}
   */
  writtenUses50(rule) {
    const early = (rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.expr);
    const late = [rule.term, ...(rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term), rule.emit];
    early.push(rule.error, rule.warning);
    for (const condition of rule.conditions ?? []) {
      if (this.admitted(rule, condition)) early.push(condition);
    }
    /** @type {{query: any, body: any}[]} */
    const queries = [];
    /** @type {Set<string>} */
    const active = new Set();
    /**
     * @param {any} node
     * @param {any} site
     * @returns {any}
     */
    /** @param {any} node @returns {boolean} */
    const producesPattern = node => !!node && typeof node === "object" && (node.pattern !== undefined ||
      node.if !== undefined && node.else !== undefined && (producesPattern(node.then) || producesPattern(node.else)) ||
      ["union", "intersection", "difference"].some(key => Array.isArray(node[key]) && node[key].some(producesPattern)));
    /**
     * @param {any} node
     * @param {any} site
     * @param {boolean} [pattern] whether the node produces the pattern of a comparison
     * @returns {any}
     */
    const expand = (node, site, pattern = false) => {
      if (!node || typeof node !== "object") return node;
      if (Array.isArray(node)) return node.map(item => expand(item, site, pattern));
      // A function reference in a function slot is a call on an item.
      /** @param {any} slot */
      const called = slot => slot?.const !== undefined && Object.keys(slot).every(key => key === "const" || key === "at")
        ? { apply: slot.const, arg: { item: true }, ...(slot.at ? { at: slot.at } : {}) } : slot;
      if ((node.method === "all" || node.method === "any") && node.args?.length === 1 && called(node.args[0]) !== node.args[0]) {
        return expand({ ...node, args: [called(node.args[0])] }, site);
      }
      if (node.map !== undefined && node.by?.const !== undefined) return expand({ ...node, by: called(node.by) }, site);
      if (node.op === "≅" || node.op === "≇") {
        return { ...node, left: expand(node.left, site), right: expand(node.right, site, true) };
      }
      if (node.apply !== undefined) {
        const definition = constantDefinition(node.apply, this.stage.constants, site);
        const key = definition ? `${node.apply}#${definition.site.index}` : null;
        if (!definition || definition.value?.lambda === undefined || active.has(/** @type {string} */ (key)) || active.size >= MAX_INLINING) {
          return { arg: expand(node.arg, site) };
        }
        active.add(/** @type {string} */ (key));
        try {
          const body = bindCallBody(pinVersions50(node.arg, site, definition.site, this.stage.constants), definition.value) ?? definition.value.body;
          return { arg: expand(node.arg, site), body: expand(body, definition.site, pattern) };
        } finally {
          active.delete(/** @type {string} */ (key));
        }
      }
      if (node.if !== undefined && node.else !== undefined) {
        if (!pattern && !producesPattern(node)) {
          return { guard: expand(node.if, site), then: expand(node.then, site), else: expand(node.else, site) };
        }
        const truth = foldedTruth50(node.if);
        const receiver = truth === true ? { tag: WRITTEN } : truth === false ? { emptySet: true } : { if: { unknown: true } };
        return { guard: expand(node.if, site), choice: { method: NATIVE_CHOOSE50, receiver, args: [expand(node.then, site, true), expand(node.else, site, true)] } };
      }
      if (pattern && ["union", "intersection", "difference"].some(key => Array.isArray(node[key]))) {
        return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, key === "at" ? value : expand(value, site, true)]));
      }
      /** @type {Record<string, any>} */
      const copy = {};
      for (const [key, value] of Object.entries(node)) copy[key] = key === "at" ? value : expand(value, site);
      // The rule lowers the query outside the constant that holds it.
      if (node.method === "parse") queries.push({ query: pinVersions50(copy, site, null, this.stage.constants), body: node.args[0].body });
      return copy;
    };
    /** @param {any[]} roots */
    const walk = roots => roots.filter(root => root !== undefined && root !== null).map(root => expand(root, this.definingSite));
    const targets = walk(early);
    queries.length = 0;
    return { targets: [...targets, ...walk(late)], queries };
  }

  /**
   * The late structural comparisons of a rule with a pattern on the right.
   * The recognizer compiles only the patterns that its records name, so
   * each such comparison rides to lowering on an emission item that the
   * format 50 stage never runs (engine §4).
   * @param {any} rule
   */
  comparisonCarriers(rule) {
    const carriers = [];
    const admitted = new Map();
    // The captures of the rule's alternatives. A function formal is written
    // as a capture too, but it binds no slot of the rule, and the call that
    // binds it supplies its node (docs/notation.md, "Lists, functions and
    // numbers"). A binder cannot hide a live capture, so a name of a slot
    // is never a formal.
    /** @type {Set<string>} */
    const slots = new Set();
    for (const alternative of rule.alternatives ?? []) {
      for (const name of this.slotsOf(alternative).keys()) slots.add(name);
    }
    for (const { node: comparison, owner, use } of bindWrittenRulesAndPatterns50(rule, this.writtenOperands)) {
      if (comparison.op !== "≅" && comparison.op !== "≇" || comparison.left?.capture === undefined ||
          comparison.right?.capture !== undefined) continue;
      if (comparison.left.capture !== "" && !slots.has(comparison.left.capture)) continue;
      if (use === "condition") {
        if (!admitted.has(owner)) admitted.set(owner, this.admitted(rule, owner));
        if (!admitted.get(owner)) continue;
      }
      /** @type {any} */
      let condition;
      const before = this.snapshot();
      // A list cannot supply the receiver of a structural comparison.
      // The late reader reports that error before it asks for a pattern.
      // Retain the written pattern's names without asking the format 49
      // emission validator for a capture of an item inside a repetition.
      // The empty name then stands for the left operand, and a read of `$` in
      // the right operand has the same name. So the mark `compared50` tells
      // the late reader which record compares the left operand (stage.js,
      // lateQuery).
      const name = this.listSlots.has(comparison.left.capture) ? "" : comparison.left.capture;
      try {
        condition = this.truth(name === comparison.left.capture ? comparison : { ...comparison, left:{capture:name}, compared50:true });
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        condition = this.failing(error, comparison);
      } finally {
        this.restoreRecords(before,{ readsOnly:true });
      }
      if (condition === DOM_TRUE || condition === DOM_FALSE) {
        CARRIED.set(comparison, { result: condition === DOM_TRUE });
      } else {
        const marker = presentTag(`${this.home}!comparison${this.nextComparison50++}`);
        CARRIED.set(comparison, { marker });
        carriers.push({ condition, captures: [name], marker });
      }
    }
    return carriers;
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
        // A failure with no place of its own stands at the entry.
        const name = this.keepFailure(error.where?.line === undefined && at ? error.withLocation(this.siteAt(at)) : error);
        parts.push({ tag: unreadPayloadFact(hex(key), name) });
      }
      return { union: parts };
    }
    this.checkTypes(value);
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
    const version = node.const === undefined ? null : this.writtenVersion(node.const);
    if (version) return this.inVersion(version, () => this.valueTest(version.value, value));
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
      const known = { domains: this.hidden.domains, unknown: new Set(), constants: this.stage.constants, versions: new Map() };
      const domains = operands.map(operand => valuesOf(operand, known, this.definingSite) ?? [null]);
      if (domains.some(domain => !domain.every(isNumber))) return this.fail("compute this number", node.at);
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
    if (node.if !== undefined && node.else !== undefined) return this.chooseOperand(node, part => this.tagsOf(part, at));
    const argument = this.argumentSlots50.get(node);
    if (argument) return argument;
    const inlined = this.inline(node);
    if (inlined) return this.inlinedCall(inlined, body => this.tagsOf(body, at));
    if (node.capture !== undefined) return this.capturedTags(node.capture);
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
      if (receiver?.method === "union" && receiver.receiver?.map?.capture !== undefined && receiver.receiver.by?.method === node.method) return this.listKeys(receiver, at);
      if (receiver?.capture !== undefined) return keys(method === "tags" ? this.capturedTags(receiver.capture) : this.nodeKeys(method, receiver.capture));
      if (receiver?.method === "parse" || receiver?.method === "error-free") return keys(this.forestTags(receiver, method));
      // The keys of a span are those of its input tokens.
      if (receiver?.method !== undefined) return keys(this.observe("key-set", "span", { method, receiver: this.expression(receiver), args: [] }));
      return this.fail("read the keys of this expression", node.at ?? at);
    }
    if (node.method === "union" && node.receiver?.map?.capture !== undefined && node.receiver.by?.method === "keys") {
      return this.fail("read .keys of a node, which holds keys that the recognizer does not tag", node.at ?? at);
    }
    if (node.method === "union" && node.receiver?.map?.capture !== undefined && ["flags", "classes"].includes(node.receiver.by?.method)) {
      return this.listKeys(node, at);
    }
    if (node.method === "select") {
      return { intersection: [this.tagsOf(node.receiver, at), this.tagsOf(node.args[0], at)] };
    }
    if (node.method === "classify" && node.receiver.const !== undefined) {
      const at50 = node.at ?? at ?? [1, 1];
      // The stage reads the table outside every constant, so the name of
      // the classifier holds the version that this read selects.
      const table = pinVersions50(node.receiver, this.definingSite, null, this.stage.constants).const;
      if (!this.classifierReads.has(table)) this.classifierReads.set(table, [at50[0], at50[1]]);
      if (!this.classifierReaders.has(table)) this.classifierReaders.set(table, new Set());
      if (this.reader) /** @type {Set<any>} */ (this.classifierReaders.get(table)).add(this.reader);
      return { method: "classify", receiver: this.string(node.args[0]), args: [{ classifier: classifierName(table) }] };
    }
    // A filtered forest is a forest too (docs/notation.md, "Conditions").
    if (node.method === "parse" || node.method === "error-free") return this.forestTags(node);
    return this.fail("read the keys of this expression", node.at ?? at);
  }

  /**
   * The union of the keys of the nodes of a list, as a tag term. An optional
   * capture binds one node at most, so its keys are the union. No step of the
   * recognizer holds all the nodes of a list in flat braces, so a read of
   * their union refuses, also inside a predicate on an item of that list.
   * @param {any} node the union of an ordered map of `.flags` or `.classes` over a capture
   * @param {any} [at] the place of the part around it
   * @returns {any}
   */
  listKeys(node, at) {
    const capture = node.receiver.map.capture, method = node.receiver.by.method;
    if (this.braceCaptures.has(capture)) return this.fail(`join the keys of the items of $${capture}, which binds in braces`, node.at ?? at);
    return { if: this.presence("list", capture), then: method === "classes" ? this.nodeKeys(method, capture) : visibleOf(this.capturedTags(capture, true)) };
  }

  /**
   * The written value of a constant, where the build can find it
   * without running an operation: a call of a written function whose own
   * argument is a written value, a conditional whose closed guard folds, and
   * the read of a constant version. A result that is no written value keeps
   * the value as it is written. An operation that can fail stays where it
   * is, and runs where a reader reads the constant.
   * @param {any} node
   * @param {number} [depth]
   * @returns {any}
   */
  resolvedValue50(node, depth = 0) {
    if (!node || typeof node !== "object" || depth > MAX_INLINING) return node;
    /** @type {any} */
    let next = null;
    if (node.apply !== undefined && writtenValue50(node.arg)) {
      const definition = this.writtenVersion(node.apply);
      if (definition?.value?.lambda !== undefined) next = pinVersions50(bindCallBody(node.arg, definition.value), definition.site, this.definingSite, this.stage.constants);
    } else if (node.if !== undefined && node.else !== undefined) {
      const truth = foldedTruth50(node.if);
      if (truth !== null) next = truth ? node.then : node.else;
    } else if (node.const !== undefined && node.const !== "INPUTS" && depth > 0) {
      // A constant that is only another constant stays a reference. One that
      // a call or a conditional reaches is resolved.
      next = this.writtenVersion(node.const)?.value ?? null;
    }
    if (!next) return node;
    const resolved = this.resolvedValue50(next, depth + 1);
    return writtenValue50(resolved) ? resolved : node;
  }

  // A target of a neighbor test: a rule or a terminal.
  /** @param {any} target */
  target(target) {
    const kind = recordKind50(target, "target");
    switch (kind) {
      case "ruleTarget": case "terminalTarget": return { ...target };
      default: return this.fail(`read ${kind === undefined ? "this target" : `the target form ${kind}`}`, target.at);
    }
  }

  // A requirement of a filter. A test of _Elided on a terminal is a test of
  // the hidden key that every written token carries, with the opposite
  // sign. A template instance then passes the same check as a written test.
  /** @param {any} item */
  requirementItem(item) {
    if (item.value.tag === "_Elided") return { negated: !item.negated, value: { tag: WRITTEN } };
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
          if (target) this.valueReads.push({ targets: [target], shown: `the value test on ${shownTarget(target)}`, at: node.at, term: null });
          if (target) read = this.valueRead(`the value test on ${shownTarget(target)}`, node.at);
        }
        /** @type {any} */
        const copy = { test: node.test };
        if (read !== undefined) VALUE_TEST_READS.set(copy, read);
        if (node.requirements) copy.requirements = node.requirements.map((/** @type {any} */ item) => this.requirementItem(item));
        // The origin test applies only to a terminal. A template can apply it
        // to a rule, where it fails as the recognizer applies it.
        let tested = node.expr;
        while (tested?.capture !== undefined && tested.expr) tested = tested.expr;
        if (node.test === "tags" && typeof tested?.ref === "string" && !/^[A-Z_]/.test(tested.ref) &&
            node.requirements.some((/** @type {any} */ item) => item.value?.tag === "_Elided")) {
          const name = this.keepFailure(new GencmuError("grammar", "the _Elided origin test applies only to a terminal, and the argument is a rule",
            this.siteAt(node.at)));
          copy.requirements.push({ negated: true, value: { tag: ruleFaultFact(name) } });
        }
        if (node.value) copy.value = this.stringOperand(node.value);
        copy.expr = this.body(node.expr, primary);
        return copy;
      }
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
      case "sequence": case "choice": case "ranked": case "subset": case "optional": case "chain": case "repeat":
      case "reference": case "wildcard": case "empty": case "remainder": case "splice": {
        /** @type {Record<string, any>} */
        const copy = {};
        for (const [key, value] of Object.entries(node)) copy[key] = this.body(value, primary);
        // A splice keeps its written place, where it fails (grammar.js,
        // spliceFault50).
        const site = kind === "splice" ? DEFAULT_SITES50.get(node) ?? node.splice?.at ?? node.at : undefined;
        if (site) recipeLocations.set(copy, site);
        const options = this.optionSlots.get(node);
        if (options) BODY_MARKS50.set(copy, { options });
        keepExpansionMarks50(node, copy);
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
    const rule = this.currentRule, shown = this.shownRule;
    const give = () => {
      if (record.status50) return;
      const supplier = this.valueSupplier(`${shown}: the compound binding $${node.capture} keeps a value that is not the join of its input`);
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
        symbols: bodySymbols(node.expr) });
    };
    if (!this.compoundStatuses.has(node.capture)) this.compoundStatuses.set(node.capture, []);
    this.compoundStatuses.get(node.capture)?.push(give);
    if (this.valuedCompounds.has(node.capture)) give();
    record.site50 = this.bodySite(node);
    return { seq: [operand, { capture: node.capture, expr: { empty: true } }], compound50: record };
  }

  /**
   * The type faults of the shared clauses of a rule, by the capture slots
   * that the alternatives in hand share.
   * @param {any} rule
   * @returns {Map<any, import("./validate.js").TypeFault50>}
   */
  clauseFaults(rule) {
    /** @type {Map<any, import("./validate.js").TypeFault50>} */
    const faults = new Map();
    for (const condition of rule.conditions ?? []) this.noteFaults(faults, condition, { truth: true, constantType: name => this.constantType(name) });
    return faults;
  }

  /**
   * Notes the type faults of an expression, by the capture slots of the
   * clause or the term in hand. The body of a call is such an expression too,
   * where its argument stands in the place of its parameter.
   * @param {Map<any, import("./validate.js").TypeFault50>} faults
   * @param {any} root
   * @param {{truth?: boolean, nodeTerm?: boolean, constantType?: (name: string) => string | undefined}} [options]
   */
  noteFaults(faults, root, options) {
    for (const [node, description] of typeFaults50(root, { ...options, slots: this.typedSlots })) faults.set(node, typeof description === "string" ? { description } : description);
  }

  /**
   * The type faults of the terms of an alternative, by its capture slots.
   * @param {any} rule
   * @param {any} alternative
   * @param {any} written the body of the alternative
   * @returns {Map<any, import("./validate.js").TypeFault50>}
   */
  termFaults(rule, alternative, written) {
    /** @type {Map<any, import("./validate.js").TypeFault50>} */
    const faults = new Map();
    const slots = captureSlots50(written);
    this.listSlots = new Set([...slots].filter(([, list]) => list).map(([name]) => name));
    this.typedSlots = slots;
    for (const term of [rule.term, alternative.term]) {
      if (!term) continue;
      this.noteFaults(faults, term, { nodeTerm: true, constantType: name => this.constantType(name) });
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
    return form === "string" || form === "pattern" || form === "keys" ? form : undefined;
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
    // A part or suffix query needs an ordinary span, which a restored span
    // is not. The query fails where it runs (docs/engine.md, "3.10 Query helpers").
    if (node?.method === "parse" && methodShapeProblem("parse", node.receiver, node.args) === RESTORED_QUERY50) {
      const at = node.at ?? this.ownerAt;
      throw new GencmuError("grammar", RESTORED_QUERY50, this.siteAt(at));
    }
    const fault = node && typeof node === "object" ? this.typeFaults.get(node) : undefined;
    if (fault === undefined) return;
    // A node with no place of its own stands at the place of the record
    // around it, as a written diagnostic gives it (validate.js, withOwner50).
    const at = fault.at ?? node.at ?? this.ownerAt;
    const site = this.siteAt(at);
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
   * pattern: one that lists children.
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
    if (value.tag !== undefined) return { ...value };
    if (patternBindingFaults50.has(value)) return keepExpansionMarks50(value, { ...value });
    if (value.const !== undefined) return this.constantRead(value, "keys");
    return this.fail("read this requirement", value.at);
  }

  /** @param {any} node */
  stringOperand(node) {
    if (node.string !== undefined) return keepExpansionMarks50(node, { string: node.string });
    if (node.const !== undefined) return keepExpansionMarks50(node, this.constantRead(node));
    return this.fail("read this string operand", node.at);
  }

  /**
   * Bind the pattern's fields and record the facts its atoms request.
   * @param {any} node
   * @param {string} [slot]
   * @returns {any}
   */
  pattern(node, slot = "pattern") {
    if (Array.isArray(node)) return node.map(item => this.pattern(item, slot.replace(/\[\]$/, "")));
    if (!node || typeof node !== "object") return node;
    const copy = keepExpansionMarks50(node, { ...node });
    if (node.test) {
      let base = node.expr;
      while (base && (base.test !== undefined || base.capture !== undefined)) base = base.expr;
      if (node.test === "tags") {
        if (typeof base?.name === "string") this.readKeysOf(base.name);
      } else {
        // A value test of a rule atom compares the join of the input values.
        const target = typeof base?.name === "string" ? { ref: base.name } : valueTarget(base, this.currentRule);
        if (target) this.valueReads.push({ targets: [target], shown: `the value test of the pattern atom ${shownTarget(target)}`, at: node.at, term: null });
      }
    }
    if (typeof node.constant === "string") {
      this.finalRead(node.constant, node.at);
      this.noteConstantRead(node.constant, node.at);
    }
    // Test and set positions are implicit in the lowered format.
    if (node.test || node.union || node.intersection || node.difference) delete copy.at;
    for (const [key, value, field] of operandFields50(node,slot)) {
      copy[key] = this.pattern(value,field);
    }
    return copy;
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
    if (Array.isArray(node.all)) return node.all.flatMap((/** @type {any} */ item) => this.clauses(item));
    if (isItemPredicate(node, this)) return this.itemPredicate(node);
    // A guard outside the braces holds for each item: G ⟹ ∀x P(x) is
    // ∀x (G ⟹ P(x)), which an item condition of the braces tests.
    if (node.if !== undefined && node.else === undefined && isItemPredicate(node.then, this) && !capturesOfNode(node.if).has(node.then.receiver.capture)) {
      const test = this.truth(node.if);
      if (test === DOM_FALSE) return [DOM_TRUE];
      let parts;
      try {
        this.checkTypes(node.then);
        parts = this.itemPredicate(node.then);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        parts = [this.failing(error, node.then)];
      }
      return test === DOM_TRUE ? parts : parts.map(part => {
        const result = this.itemResults.get(part);
        return result ? this.itemResult({ if: test, then: part }, { ...result, guard: test, once: result.once && orderedImplication(test, () => result.once) })
          : orderedImplication(test, () => part);
      });
    }
    const part = this.truth(node);
    // A clause with a guard that tests the list itself waits for the list too.
    if (node.if !== undefined && node.else === undefined && isItemPredicate(node.then, this) && !isDomConstant(part))
      return [this.itemResult(part, { list: node.then.receiver.capture, node: node.then, guard: this.truth(node.if) })];
    return [part];
  }

  // Prepare a call using the definition selected in the caller's scope.
  /** @param {any} node */
  inline(node) {
    if (node?.apply === undefined) return null;
    const definition = this.writtenVersion(node.apply);
    if (!definition || definition.value.lambda === undefined) return null;
    // The argument leaves the scope of the call, so each name that the
    // body can read as another version names its own (versions.js).
    const arg = this.pinned(node.arg, definition.site);
    const key = JSON.stringify([definition.site, stripPlaces(arg)]);
    const site = this.siteAt(node.at);
    if (this.inlining.includes(key)) throw new GencmuError("grammar", `a cycle of constants reaches $${constantName50(node.apply)}`, site);
    if (this.inlining.length >= MAX_INLINING) throw refusal(new GencmuError("grammar", `the format 50 recognizer cannot yet inline calls nested deeper than ${MAX_INLINING}`, site));
    const body = bindCallBody(arg, definition.value);
    return body && { ...definition, key, arg, body };
  }

  /**
   * Lowers a part of the value of a constant version. A read inside it
   * selects from that version, and a diagnostic names the document and the
   * place of the version (docs/notation.md, "Constants").
   * @template T
   * @param {{site: import("./versions.js").VersionSite, document: string}} version
   * @param {() => T} run
   * @returns {T}
   */
  inVersion(version, run) {
    return this.inScope({ definingSite: version.site, path: version.document,
      ownerAt: this.stage.constants.get(version.site.name)?.[version.site.index]?.record.at }, run);
  }

  /**
   * Lowers a part of an expression in the scope where the part is written.
   * @template T
   * @param {LexicalScope} scope
   * @param {() => T} run
   * @returns {T}
   */
  inScope(scope, run) {
    const { definingSite, path, ownerAt } = this;
    Object.assign(this, { definingSite: scope.definingSite, path: scope.path, ownerAt: scope.ownerAt });
    try {
      return run();
    } finally {
      Object.assign(this, { definingSite, path, ownerAt });
    }
  }

  /**
   * The rest of a comparison of the caller, which the body of a function
   * runs for each pattern that it returns. The caller writes the rest, so it
   * runs in the scope of the caller. The call in hand is no cycle for it.
   * @param {(pattern: any) => any} read
   * @returns {(pattern: any) => any}
   */
  inPlace(read) {
    const scope = { definingSite: this.definingSite, path: this.path, ownerAt: this.ownerAt };
    const calls = [...this.inlining];
    return pattern => {
      const { inlining } = this;
      this.inlining = [...calls];
      try {
        return this.inScope(scope, () => read(pattern));
      } finally {
        this.inlining = inlining;
      }
    };
  }

  /**
   * An expression that moves from the scope in hand to another one, where
   * each name keeps the version that it selects here (versions.js).
   * @param {any} node
   * @param {import("./versions.js").VersionSite | null} to
   * @returns {any}
   */
  pinned(node, to) {
    return pinVersions50(node, this.definingSite, to, this.stage.constants, (part, copy) => {
      const slot = this.argumentSlots50.get(part);
      if (slot) this.argumentSlots50.set(copy, slot);
    });
  }

  /**
   * Lowers the body of an inlined call, with the call on the stack of the
   * calls being inlined.
   * @param {{site: import("./versions.js").VersionSite, document:string, key:string, arg:any, body:any}} call
   * @param {(body:any) => any} lower
   * @param {boolean} [truth]
   * @returns {any}
   */
  inlinedCall(call, lower, truth = false) {
    const { arg } = call;
    const outer = this.argumentSlots50.get(arg);
    /** @type {any} */
    let receiver = outer;
    /** @type {any} */
    let name;
    if (!outer && arg.string === undefined) {
      const form = formOf(arg, this.stage.constants, this.definingSite);
      if (form === "strings") receiver = this.strings(arg);
      else if (form === "string" || ["value", "image"].includes(arg.property)) receiver = this.string(arg);
      else if (arg.not || arg.any || arg.all || arg.op && arg.op !== "+" ||
               ["has", "has-value", "present", "overlaps"].includes(arg.method)) receiver = truthTerm50(this.truth(arg));
    }
    // An argument that no slot holds is still evaluated where the call
    // runs, before the body, which reads its written form (docs/engine.md,
    // "Operators and truth"). The demand evaluates it for its faults only.
    const demand = receiver || outer ? null : this.argumentDemand(arg);
    if (receiver || demand) name = { string: `${this.home}!${this.nextArgument50++}` };
    this.inlining.push(call.key);
    try {
      return this.inVersion(call, () => {
        this.noteFaults(this.typeFaults, call.body);
        if (!name) return lower(call.body);
        if (receiver) this.argumentSlots50.set(arg, { method: NATIVE_ARGUMENT50, receiver: { emptySet: true }, args: [name] });
        const value = this.operandTerm(() => {
          const body = lower(call.body);
          return truth ? truthTerm50(body) : body;
        });
        const applied = { method: NATIVE_APPLY50, receiver: receiver ?? demand, args: [name, value] };
        return truth ? termTruth50(applied) : applied;
      });
    } finally {
      if (outer) this.argumentSlots50.set(arg, outer);
      else this.argumentSlots50.delete(arg);
      this.inlining.pop();
    }
  }

  /**
   * A term that evaluates an argument for its faults, where the call keeps
   * the written form of the argument in its body. A written value, a
   * capture, a pattern and a bag, whose fields stay lazy, need none. A call
   * runs with its own argument. A form that the recognizer cannot compute
   * refuses where the call runs.
   * @param {any} node
   * @returns {any} a term, or null where the argument cannot fail
   */
  argumentDemand(node) {
    if (!node || typeof node !== "object") return null;
    if (node.capture !== undefined || node.item || node.string !== undefined || node.integer !== undefined || node.lambda !== undefined ||
      node.pattern !== undefined || node.emptySet || isPatternSet(node) || Array.isArray(node.bag)) return null;
    return this.operandTerm(() => {
      if (node.apply !== undefined) {
        const call = this.inline(node);
        if (!call) return this.fail("evaluate this argument", node.at);
        return this.inlinedCall(call, body => this.argumentDemand(body) ?? truthTerm50(DOM_TRUE));
      }
      const form = formOf(node, this.stage.constants, this.definingSite);
      if (form === "strings") return this.strings(node);
      if (form === "string") return this.string(node);
      if (form === "keys" || node.union || node.intersection || node.difference) return this.keySet(node);
      if (node.not || node.any || node.all || node.op && !ARITHMETIC50.has(node.op) || node.method !== undefined && TRUTH_METHODS50.has(node.method)) {
        return truthTerm50(this.truth(node));
      }
      if (node.op || node.property !== undefined) return this.string(node);
      return truthTerm50(DOM_TRUE);
    });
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
      if (!this.dormant) return withWrittenAt50(node, this.truthOf(node));
      try {
        return withWrittenAt50(node, this.truthOf(node));
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        return this.failing(error, node);
      }
    } finally {
      this.ownerAt = outer;
    }
  }

  /**
   * The site of a diagnostic at a place: the document that writes the
   * place, or the document in hand for a place that the loader makes.
   * @param {any} [at]
   * @returns {{document: string, line?: number, column?: number}}
   */
  siteAt(at) {
    return { document: this.stage.places.get(at) ?? this.path, ...(at ? { line: at[0], column: at[1] } : {}) };
  }

  /**
   * Keeps a failure for the part of the grammar that raises it.
   * @param {GencmuError} error
   * @returns {string} its name in the stage
   */
  keepFailure(error) {
    const name = `${this.home}!${this.failures50.size}`;
    this.failures50.set(name, error);
    return name;
  }

  /**
   * The private fact of a node whose keys have no tag form here: a reader
   * of its tags raises the error (methods.js, refuseFact).
   * @param {GencmuError} error
   * @param {import("../methods.js").Reach} [reach] the keys whose reads raise it, where not every key
   */
  refuseTag(error, reach = undefined) {
    const name = this.keepFailure(error);
    return reach ? keyedRefuseFact(name, reach) : refuseFact(name);
  }

  /**
   * A condition that raises a failure where the recognizer reaches it. It
   * reads the captures that its written part reads or tests, so it becomes
   * ready where the part would.
   * @param {GencmuError} error
   * @param {any} node the written part
   * @returns {any}
   */
  failing(error, node) {
    const name = this.keepFailure(error);
    // Only the captures of the rule give readiness. A binder of a predicate
    // or a map is no capture, and a condition that read it would stand on
    // no production. A capture inside flat braces binds in the helper of
    // the braces, which a part of the rule never reads, so an error waits
    // for the ends of its lists and for the rest of its captures. A refusal
    // leaves the lists out, because another reading can still give the
    // answer. An error that reads an item runs on its visit.
    const free = [...namedCaptures(node)].filter(capture => capture === "" || this.captureTargets.has(capture) || this.compounds.has(capture));
    const captures = free.filter(capture => !this.braceCaptures.has(capture) || this.itemScope.has(capture));
    const lists = isRefusal(error) || captures.some(capture => this.itemScope.has(capture)) ? [] : free.filter(capture => !captures.includes(capture));
    const ends = lists.map(name => ({ if: this.presence("list", name), then: { tag: NATIVE_FAILS } }));
    if (!captures.length && free.length && !ends.length) captures.push("");
    // A unit can lack a capture, and a list can be empty on a route, where
    // its slot still stands (docs/engine.md, "3.6 Clauses"). There the part
    // still runs, so the failure waits for the captures that the route
    // binds. Where a route binds none of them, it waits for the rule itself.
    // The item of a predicate or of braces is always bound.
    /** @type {(capture: string) => any} */
    const bound = capture => this.observe("presence", "rule", { captured: capture });
    /** @type {(capture: string) => any} */
    const read = capture => this.observe("tag-term", "rule", { method: "tags", receiver: { capture }, args: [] });
    /** @param {string} capture */
    const always = capture => capture === "" || this.itemScope.has(capture);
    const reads = [...ends, ...captures.map(capture => always(capture) ? read(capture) : { if: bound(capture), then: read(capture) })];
    if (captures.length && !captures.some(always)) reads.push({ if: { not: { any: captures.map(bound) } }, then: read("") });
    return { method: NATIVE_FAILS, receiver: reads.length === 0 ? { emptySet: true } : reads.length === 1 ? reads[0] : { union: reads }, args: [{ string: name }] };
  }

  /**
   * The owner of each alternative of a rule: one object for each alternative
   * that binds a name of a clause, and one object for all the others. The
   * clauses have the same form for each of the others, because they read no
   * binding of them.
   * @param {any} rule
   * @returns {Map<any, object>}
   */
  clauseOwners(rule) {
    const named = new Set(rule.conditions.flatMap((/** @type {any} */ node) => [...captureNames50(node)])), others = {};
    return new Map(rule.alternatives.map((/** @type {any} */ alternative) => {
      const symbols = new Map();
      collectCaptureSymbols(this.bodies?.get(alternative), symbols);
      return [alternative, [...symbols.keys()].some(name => named.has(name)) ? {} : others];
    }));
  }

  /**
   * The lowered shared clauses of a rule, once for each owner, with the facts
   * of the alternatives of that owner (docs/engine.md, "3.6 Clauses" and "4.
   * Recognition"). ownConditions in methods.js selects the parts of an
   * alternative.
   * @param {any} copy the lowered rule, with its lowered alternatives
   * @param {any} rule the written rule
   * @param {CaptureFacts} facts the facts of the rule
   * @returns {any[]}
   */
  ownedConditions(copy, rule, facts) {
    const owners = [...new Set(this.owners.values())];
    return owners.flatMap(owner => {
      /** @param {any} _ @param {number} index */
      const owned = (_, index) => this.owners.get(rule.alternatives[index]) === owner;
      const alternatives = rule.alternatives.filter(owned), lowered = { ...copy, alternatives: copy.alternatives.filter(owned) };
      return this.withFacts(owners.length > 1 ? this.captureFacts(rule, alternatives, facts) : facts, () => {
        this.typeFaults = this.clauseFaults(rule);
        return rule.conditions.flatMap((/** @type {any} */ node, /** @type {number} */ source) => {
          // One alternative decides for its owner, since the others differ in no name of a clause.
          const unit = this.unitsOf(alternatives[0]), admits = unitDecision(node, unit), names = optionNames(captureNames50(node), unit);
          // A clause that the owner does not admit runs nowhere, so it has no lowered form here.
          if (rule.alternatives.length > 1 && !admits()) return [];
          const marks = { source, ...(owners.length > 1 && { owner }), ...(names.length && { admits, names, deciding: new Set(decidingNames(node, unit)) }) };
          // A clause of one owner that holds nowhere removes the whole rule (ownRule).
          const parts = this.clauses(node);
          return [...this.boundCases(lowered, node, parts), ...this.orderedClause(lowered, node, parts)].map(part => part === DOM_FALSE && owners.length === 1 && !names.length ? part : markPart(part, marks));
        });
      });
    });
  }

  /**
   * Why no visit of flat braces can run a part of a clause, or null.
   * @param {any} rule the lowered rule
   * @param {any} part
   * @returns {string | null}
   */
  visitProblem(rule, part) {
    if (listedNames(part).size) return "a condition reads an item of a list and also tests whether a list has an item";
    const problem = itemCaptureProblem({ ...rule, conditions: [] }, () => false, [{ kind: "condition", clause: part, names: capturesMentioned(part) }]);
    // A clause that no unit admits runs nowhere, which is no fault.
    return problem !== null && / applies to no production$/.test(problem) ? null : problem;
  }

  /**
   * The conditions of the visits that decide a binding test (docs/engine.md,
   * "4. Recognition"). A visit that binds a list makes each test of it true
   * for the rest of the proof. So the clause with that test true is a
   * universal over the list, whose result reads no item. The clause keeps its
   * own scope, because no written function binds a name here. The clause
   * itself still waits for the list. So a part that the visit cannot run, or
   * a clause that can fail there, gets no condition here.
   * @param {any} copy the lowered rule, with its lowered alternatives
   * @param {any} node the written condition
   * @param {any[]} parts its lowered parts
   * @returns {any[]}
   */
  boundCases(copy, node, parts) {
    const tested = new Set(parts.flatMap(part => [...listedNames(part)]));
    if (!tested.size || parts.some(part => this.itemResults.has(part) || capturesMentioned(part).some(name => this.braceCaptures.has(name)))) return [];
    return [...tested].flatMap(list => {
      const before = this.snapshot();
      /** @type {any} */
      let test = DOM_TRUE;
      this.boundList = list;
      try {
        test = this.truth(node);
      } catch (error) {
        // The clause itself reports the failure.
        if (!(error instanceof GencmuError)) throw error;
      } finally {
        this.boundList = null;
      }
      const cases = canFail50(test) ? [] : (Array.isArray(test.all) ? test.all : [test]).map((/** @type {any} */ part) => universalTruth(this.itemBound(list), part));
      const kept = cases.filter((/** @type {any} */ part) => visitDecides(part, list) && this.visitProblem(copy, part) === null);
      if (!kept.length) this.restoreRecords(before);
      for (const part of kept) BODY_MARKS50.set(part, { visit: list });
      return kept;
    });
  }

  /**
   * The conditions of a written clause, from its lowered conjuncts in their
   * order (docs/engine.md, "3.6 Clauses"). A universal predicate over a list
   * of flat braces runs on each visit, where it can prune, after the earlier
   * parts of the clause. The other parts run once, in order, after the
   * braces, whatever the predicate answers. They owe their answer also where
   * no visit binds an item.
   *
   * A visit cannot run each earlier part, since a part can read a capture
   * that binds after the braces, a whole list or the items of the same
   * braces. Where neither part can fail, the predicate runs on the visits
   * without it (docs/engine.md, "4. Recognition"). Otherwise the recognizer
   * refuses, at the place of the predicate in the clause.
   * @param {any} copy the lowered rule, with its lowered alternatives
   * @param {any} node the written condition
   * @param {any[]} parts
   * @returns {any[]}
   */
  orderedClause(copy, node, parts) {
    /** @param {any} part */
    const itemsOf = part => capturesMentioned(part).filter(name => this.braceCaptures.has(name));
    /** @param {any} part */
    const problemOf = part => this.visitProblem(copy, part);
    /** @type {any[]} the conditions of the visits */
    const visits = [];
    /** @type {Map<string, any>} the lists of the predicates, each with the parts that decide whether the clause reaches one */
    const after = new Map();
    /** @type {any[]} the parts that run once */
    const rest = [];
    // The lists of the written clause, also where a constant takes out the
    // test of one (list-presence.js, awaitsList).
    const lists = new Set([...captureNames50(node)].filter(name => this.braceCaptures.has(name)));
    const read = parts.map(visitRead50);
    /** @type {any} the last predicate that a visit cannot run from some part on */
    let late;
    parts.forEach((written, index) => {
      const part = read[index], names = itemsOf(part), result = this.itemResults.get(written);
      if (result) {
        // Each earlier part can stop the clause, also one that no visit knows.
        const reach = orderedFold("all", [...read.slice(0, index).filter(earlier => !itemsOf(earlier).length), result.guard ?? DOM_TRUE]);
        for (const name of new Set([...names, result.list])) after.set(name, after.has(name) ? { any: [after.get(name), reach] } : reach);
      }
      if (!names.length) {
        rest.push(written);
        return;
      }
      let problem = result?.node === late ? "" : problemOf(part);
      const first = [];
      for (const [at, earlier] of read.slice(0, index).entries()) {
        const items = itemsOf(earlier), same = items.length && this.itemResults.get(parts[at])?.node === result?.node;
        const blocked = same ? null : !items.length ? problemOf({ all: [earlier, part] }) :
          bracesPrecede(copy, items, names) ? null : "a condition reads the items of a list after another part that reads items, so write the parts as two clauses";
        if (blocked === null) {
          if (!items.length || same) first.push(earlier);
        } else if (canFail50(earlier) || canFail50(part)) problem ??= blocked;
      }
      const { list, guard = DOM_TRUE, once } = /** @type {ItemResult} */ (result);
      if (problem !== null) {
        if (once) {
          late = result?.node;
          rest.push(once);
          return;
        }
        // An empty list needs no visit, so it needs no refusal.
        const refused = orderedImplication(this.presence("list", list, node.at), () => ({ ...this.refusedItems(/** @type {string} */ (problem), node), tests50: [...bindingTests50(part)] }));
        rest.push(orderedImplication(guard, () => refused));
        return;
      }
      const visit = orderedFold("all", [...first, part]);
      if (!visitDecides(visit, list)) return;
      BODY_MARKS50.set(visit, { visit: list });
      visits.push(visit);
      // Without a visit, the guard of the predicate still runs.
      if (canFail50(guard)) rest.push(orderedImplication(guard, () => DOM_TRUE));
    });
    let last = orderedFold("all", rest);
    if (last === DOM_TRUE || !lists.size) return [...visits, last];
    // Every rule shares the constant, so the condition gets an own record.
    if (last === DOM_FALSE) last = { ...NEVER };
    BODY_MARKS50.set(last, { lists, after });
    return [...visits, last];
  }

  /**
   * The refusal of a universal predicate that no visit of its braces can run.
   * @param {string} problem
   * @param {any} node the written condition
   * @returns {any}
   */
  refusedItems(problem, node) {
    try {
      // A node equality on a compound binding is a fault of the grammar,
      // which comes before what recognition cannot do.
      const equality = compoundEquality(node, this.compounds);
      if (equality) {
        const at = equality.at ?? node.at;
        throw new GencmuError("grammar", `node equality cannot compare ${equality.shown}`, this.siteAt(at));
      }
      return this.fail(`run this condition on the items of its braces, because ${problem.replace(/^a condition of \S+ /, "it ")}`, node.at);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return this.failing(error, node);
    }
  }

  /**
   * The binding test of a capture. The item of a predicate is bound. A
   * capture inside flat braces binds a list over all the visits, which no
   * single visit can test (list-presence.js).
   * @param {string} kind the kind of the receiver
   * @param {string} name
   * @param {any} [at]
   * @returns {any}
   */
  presence(kind, name, at) {
    if (this.itemScope.has(name) || name === this.boundList) return DOM_TRUE;
    return this.observe("presence", kind, this.braceCaptures.has(name) ? { listed: name } : { captured: name }, at);
  }

  /**
   * The truth of a predicate on a capture whose result has one truth for
   * every item: .all needs it where there is an item, and .any needs an
   * item too.
   * @param {any} node
   * @param {any} test the truth of the result
   * @returns {any}
   */
  predicateTruth(node, test) {
    const bound = this.presence(this.receiverKind(node.receiver), node.receiver.capture, node.at);
    if (node.method === "all") return universalTruth(bound, test);
    return test === DOM_TRUE ? bound : test === DOM_FALSE ? DOM_FALSE : { all: [bound, test] };
  }

  /**
   * Notes that a part holds the result of a predicate for one item, so all
   * of it runs on the items.
   * @param {any} part
   * @param {ItemResult} result
   * @returns {any}
   */
  itemResult(part, result) {
    this.itemResults.set(part, result);
    return part;
  }

  /**
   * A test that holds on each visit that binds an item. It reads the item,
   * so a result under it stays with the visit where a constant decides it.
   * @param {string} name
   * @returns {any}
   */
  itemBound(name) {
    return { any: [{ ...REACHED_TRUE }, this.observe("span", "rule", { method: "starts-input", receiver: { capture: name }, args: [] })] };
  }

  /**
   * The lowered parts of a universal predicate over a list. Its result runs
   * on each item, where it can prune, also where it reads nothing of the
   * item (docs/engine.md, "4. Recognition"). A part that tests a list waits
   * for the end of that list.
   * @param {any} node
   * @returns {any[]}
   */
  itemPredicate(node) {
    const name = node.receiver.capture;
    const test = this.itemTruth(node.args[0], name);
    /** @param {any} part */
    const reads = part => capturesMentioned(part).includes(name);
    /** @param {any} part */
    const visit = part => reads(part) && !foldable(part) ? this.itemResult(part, { list: name, node })
      : this.itemResult(universalTruth(this.itemBound(name), part), { list: name, node, once: reads(part) ? undefined : this.predicateTruth(node, part) });
    // Such a part still belongs to the predicate. So the clause waits for this
    // list too, also where a route decides the test of the other list.
    /** @param {any} part */
    const whole = part => this.itemResult(this.predicateTruth(node, part), { list: name, node });
    /** @type {any[]} */
    const parts = Array.isArray(test.all) ? test.all : [test];
    const late = parts.filter(part => listedNames(part).size);
    // ∀x (A ∧ B) is ∀x A ∧ ∀x B, but only where no part can fail.
    if (late.length && (late.some(reads) || canFail50(test))) return [reads(test) ? visit(test) : whole(test)];
    const items = parts.filter(part => !late.includes(part));
    // Without a read of the item, each part finds its own step, because one
    // can read a capture that binds after the braces.
    return [...(items.some(reads) ? [orderedFold("all", items)] : items).map(visit), ...late.length ? [whole(orderedFold("all", late))] : []];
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
    const item = { capture: name };
    ITEM_CAPTURES50.add(item);
    try {
      return this.truth(this.boundBody(item, predicate) ?? this.fail("bind the item of this predicate", predicate.at));
    } finally {
      if (!outer) this.itemScope.delete(name);
    }
  }

  /**
   * The body of a predicate or a function with its argument bound. An
   * operation that reads the argument keeps its written type fault, its
   * argument slot and the scope of its predicate.
   * @param {any} argument
   * @param {any} written the function
   * @returns {any}
   */
  boundBody(argument, written) {
    return bindCallBody(argument, written, (part, copy) => {
      for (const known of /** @type {Map<any, any>[]} */ ([this.typeFaults, this.argumentSlots50, this.predicateScopes])) {
        const mark = known.get(part);
        if (mark !== undefined) known.set(copy, mark);
      }
      keepExpansionMarks50(part, copy);
    });
  }

  /**
   * @param {any} node
   * @returns {any}
   */
  truthOf(node) {
    // A closed part runs in the evaluator, which checks each operation
    // after its operands, so a failing constant comes first (closed50).
    if (!isClosed(node) || this.loweringClosed) this.checkTypes(node);
    const argument = this.argumentSlots50.get(node);
    if (argument) return { op: "≠", left: argument, right: { emptySet: true } };
    const inlined = this.inline(node);
    if (inlined) return this.inlinedCall(inlined, body => this.truth(body), true);
    // A closed expression reads only constants and literals. The stage
    // evaluates it for its features and input, before recognition. Its
    // lowered form stands beside it: where the early evaluation fails, the
    // recognizer evaluates the part itself, only where the condition
    // reaches it, as a short circuit asks (docs/engine.md §10).
    if (isClosed(node) && !this.loweringClosed) {
      if (this.closedTruth) {
        try {
          return this.closedTruth(node) ? DOM_TRUE : DOM_FALSE;
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          return this.failing(error, node);
        }
      }
      this.hasClosed = true;
      return { closed50: this.origin({ closed: node, owner: this.ownerAt, ...this.closedFallback(node) }) };
    }
    // A span is true where its input window holds a token.
    if (isSpan(node)) {
      let base = node;
      while (base.receiver) base = base.receiver;
      return this.observe("span", this.receiverKind(base), { method: "parse", receiver: this.expression(node), args: [{ body: { seq: [{ wildcard: true }, { remainder: true }] } }] }, node.at);
    }
    // The occurrence itself is present wherever a condition reads it.
    if (node.capture !== undefined) return node.capture === "" ? DOM_TRUE : this.presence(this.receiverKind(node), node.capture, node.at);
    // .present says what the bare name says, on a node and on a list
    // (docs/notation.md, "Captures"). The item of a predicate is bound.
    if (isPresence(node)) return node.receiver.item ? DOM_TRUE : this.truth(node.receiver);
    if (node.method === "present" && node.receiver) {
      const receiver = node.receiver;
      if (receiver.if !== undefined && receiver.else !== undefined) {
        return termTruth50(this.chooseOperand(receiver, part => truthTerm50(this.truth({ ...node, receiver: part }))));
      }
      const form = formOf(receiver, this.stage.constants, this.definingSite);
      if (form === "strings") return termTruth50(this.strings(receiver));
      if (form === "string" || form === "keys") {
        const location = node.at ?? this.ownerAt;
        throw new GencmuError("grammar", "a method has the wrong receiver or arguments",
          this.siteAt(location));
      }
    }
    // A predicate of presence holds of each item of a list.
    if ((node.method === "all" || node.method === "any") && node.receiver?.capture && node.args[0]?.lambda !== undefined &&
        isPresence(node.args[0].body, node.args[0].lambda)) {
      return node.method === "all" ? DOM_TRUE : this.presence("list", node.receiver.capture, node.at);
    }
    // A constant part folds into its connective, since the recognizer reads
    // a constant only as a whole condition.
    if (node.not) {
      const inner = this.truth(node.not);
      return inner === DOM_TRUE ? DOM_FALSE : inner === DOM_FALSE ? DOM_TRUE : { not: inner };
    }
    if (node.all || node.any) return orderedFold(node.all ? "all" : "any", (node.all ?? node.any).map((/** @type {any} */ item) => this.truth(item)));
    if (node.if !== undefined && node.else === undefined) return orderedImplication(this.truth(node.if), () => this.truth(node.then));
    if (node.method === "classify" && node.receiver.const !== undefined) {
      return { op: "≠", left: this.tagsOf(node), right: { emptySet: true } };
    }
    if (node.method === "parse" || node.method === "error-free" || node.method === "starts-input" || node.method === "ends-input" ||
        node.method === "followed-by" || node.method === "preceded-by") return this.expression(node);
    // A predicate on a capture that binds at most one node: .all(P) holds
    // where the capture is absent or P holds of it, .any(P) where it is
    // present and P holds of it. The same holds of a list where P reads
    // nothing of the item, since P then has one truth for every item. Inside
    // a predicate over the same list, the list has at least that item.
    if ((node.method === "all" || node.method === "any") && node.receiver?.capture && node.args[0]?.lambda !== undefined) {
      const name = node.receiver.capture;
      const one = this.atMostOne?.has(name);
      /** @type {any} */
      const test = one || this.braceCaptures.has(name) ? this.itemTruth(node.args[0], name) : undefined;
      if (test !== undefined && (one || !capturesMentioned(test).includes(name))) return this.predicateTruth(node, test);
    }
    if ((node.method === "has" || node.method === "has-value") && node.args[0]?.key !== undefined &&
        (!node.receiver?.item || this.forestRoot)) {
      return this.keyObservation(node, node.receiver);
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
      const present = symbol === flag ? this.presence(this.receiverKind(node.receiver), node.receiver.capture, node.at) :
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
      throw new GencmuError("grammar", `node equality cannot compare ${equality.shown}`, this.siteAt(at));
    }
    if ((node.method === "all" || node.method === "any") && this.braceCaptures.has(node.receiver?.capture)) {
      return this.fail("run this predicate on the items of its braces, because the condition needs its answer for the whole list", node.at);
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
      this.siteAt(node.at)), node);
    const truthy = (domain ?? []).filter(value => Array.isArray(value) ? value.length > 0 : value !== null && typeof value === "object").map(has);
    const holds = truthy.length ? { any: [{ not: valued }, ...truthy] } : { not: valued };
    return { all: [{ if: { all: [valued, unread, badTest] }, then: fails }, present, holds] };
  }

  /** @internal @param {any} node */
  ownComparison(node) {
    if (node.left.capture !== "" || this.inTagTerm === null || node.right.capture !== undefined) return {};
    return { fails50: true, ownBag50: this.keepFailure(new GencmuError("grammar", OWN_BAG_TEXT, this.siteAt(node.at))) };
  }

  /** @internal A bag read that raises its error only when demanded. */
  ownBagRead() {
    const name = this.keepFailure(new GencmuError("grammar", OWN_BAG_TEXT, this.siteAt(this.ownerAt)));
    // This record can never yield a lowered read's result.
    return /** @type {never} */ ({ method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] });
  }

  /**
   * The key set of a captured node by .classes, as a tag term.
   * @param {string} method
   * @param {string} capture
   */
  nodeKeys(method, capture) {
    if (capture === "" && this.inTagTerm !== null) return this.ownBagRead();
    return this.observe("key-set", this.receiverKind({ capture }), { method, receiver: { capture }, args: [] });
  }

  /**
   * Notes a recognition read of the value of a node, with the symbols that
   * its receiver can bind.
   * @param {any} receiver
   * @param {any} at
   */
  noteValueRead(receiver, at) {
    const kind = this.receiverKind(receiver);
    if (kind === "token" || kind === "span") return;
    if (kind === "omitted") return this.fail(`read the value of ${this.shownReceiver(receiver)}, which can be an omitted leaf with a default`, at);
    const targets = receiver.capture === "" ? [{ ref: this.currentRule }] : this.captureTargets.get(receiver.capture) ?? [];
    if (!targets.length) return this.fail(`read the value of ${this.shownReceiver(receiver)}`, at);
    this.valueReads.push({ targets, shown: `the read of the value of ${this.shownReceiver(receiver)} in recognition`, at, term: this.inTagTerm });
  }

  /**
   * Names a read of a value, which its diagnostic names.
   * @param {string} shown
   * @param {any} at
   * @returns {string}
   */
  valueRead(shown, at) {
    const name = `r${++valueNames}`;
    this.reads50.set(name, { shown, document: this.siteAt(at).document, at });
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
    if (rule.erased) return status("erased");
    const bottom = () => {
      if (primary !== null) return status("inherit", { capture: primary });
      if (sole !== null) return status("inherit", { capture: sole });
      return this.defaultsStatus(status);
    };
    const outer = this.inTagTerm;
    this.inTagTerm = rule.name;
    try {
      const entries = [rule.term, alternative.term].filter(Boolean).flatMap((/** @type {any} */ term) => term.bag);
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
      const name = this.keepFailure(error);
      return status("string", { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] });
    }
  }

  /**
   * The status of a splat whose value stands in a constant. The caller
   * writes the layer below the splat, so that layer is lowered after the
   * constant, in the scope of the caller. It then takes the place that the
   * status of the constant left for it.
   * @param {() => any} below the status of the layer below the splat
   * @param {(place: () => any) => any} lower the status of the splat, from the place of the layer below
   * @returns {any}
   */
  aboveLayer(below, lower) {
    // Splats can nest, so a place can hold another place that is still empty.
    /** @type {{union: any[]}} */
    const place = { union: [] };
    let reached = false;
    const own = lower(() => {
      reached = true;
      return place;
    });
    if (!reached) return own;
    const layer = below();
    if (own === place) return layer;
    place.union.push(layer);
    return own;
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
    const call = this.inline(value);
    if (call) {
      const bound = this.aboveLayer(below, place => this.inlinedCall(call, body => this.splatStatus(body, status, place) ?? place()));
      return bound.method === NATIVE_APPLY50 ? status("call", bound) : bound;
    }
    // The bag of a splat is its own bag, which starts empty: an entry that
    // it lacks leaves the bag around the splat as it is.
    if (value?.bag) {
      const entries = value.bag;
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
        const name = this.keepFailure(error);
        return status("failure", { string: name });
      };
      if (flat === SPLAT_LIMIT50) return failed(this.splatLimit(value.at));
      if (version) return this.aboveLayer(below, place => this.constantSplat(version, value.at, failed, () => this.splatStatus(version.value, status, place)));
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
   * @param {Set<string>} [seen] the versions of constants on the path
   * @returns {boolean}
   */
  tableNames(table, name, seen = new Set(), none = new Set()) {
    if (table?.const !== undefined) {
      if (table.const === "INPUTS") return name !== "value" && name !== "image";
      const version = this.writtenVersion(table.const);
      if (!version) return true;
      const key = versionKey(version.site);
      if (seen.has(key)) return true;
      // A walk that finds no class met no cycle, since a cycle can have
      // one. So a version that has none on one path has none on another,
      // and a table that reads it twice walks it once.
      if (none.has(key)) return false;
      const found = this.inVersion(version, () => this.tableNames(version.value, name, new Set([...seen, key]), none));
      if (!found) none.add(key);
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
   * @param {{value: any, site: {name: string, index: number}, document: string}} version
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
        const inner = this.inVersion(version, () => {
          const found = this.writtenVersion(read);
          return found && Array.isArray(found.value?.bag) ? this.flatEntries(found) : null;
        });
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
    if (receiver?.capture === "") return `$, the node of ${this.shownRule}`;
    if (receiver?.capture !== undefined) return `${this.compounds.has(receiver.capture) ? "the compound binding " : ""}$${receiver.capture}`;
    return "this receiver";
  }

  // The tags of the receiver of a key read: a capture, the rule, or the
  // root of a forest predicate.
  /** @param {any} receiver */
  receiverTags(receiver) {
    if (receiver?.capture !== undefined && this.forestRoot && receiver.capture === this.forestRoot) return { forestRoot: true };
    if (receiver?.item && this.forestRoot) return { forestRoot: true };
    if (receiver?.capture !== undefined) return this.capturedTags(receiver.capture);
    return this.fail("read the keys of this receiver", receiver?.at);
  }

  /**
   * A membership or valued-membership read. A selection passes the same
   * key to its source if its mask admits that key.
   * @param {any} use
   * @param {any} receiver
   * @returns {any}
   */
  keyObservation(use, receiver) {
    const key = use.args[0].key;
    const valued = use.method === "has-value";
    if (receiver.if !== undefined && receiver.else !== undefined) {
      return termTruth50(this.chooseOperand(receiver, part => truthTerm50(this.keyObservation(use, part))));
    }
    const call = this.inline(receiver);
    if (call) return this.inlinedCall(call, body => this.keyObservation(use, body), true);
    const read = (/** @type {string} */ tag, /** @type {any} */ tags) => ({ op: "⊆", left: { tag }, right: tags });
    if (receiver.method === "select") {
      return { all: [
        read(isVisibleKey(key) ? key : presentTag(key), this.splatTags(receiver.args[0], use.at, name => name === key)),
        this.keyObservation(use, receiver.receiver),
      ] };
    }
    const tag = valued ? payloadTag(key) : isVisibleKey(key) ? key : presentTag(key);
    if (this.forestRoot && (receiver.item || receiver.capture === this.forestRoot)) return read(tag, this.receiverTags(receiver));
    if (receiver.capture !== undefined) {
      if (!valued && this.captureSymbols.get(receiver.capture) === key) {
        return this.presence(this.receiverKind(receiver), receiver.capture, use.at);
      }
      return read(tag, this.receiverTags(receiver));
    }
    return read(tag, this.splatTags(receiver,use.at, name => name === key));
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
      const keys = this.stage.defaultsKeys;
      if (keys && (parts.length !== 1 || parts[0].choice || !plainBody(parts[0])))
        this.fail(`read the keys of a compound query, because the stage defaults can give it ${keys}, which its tags in recognition do not hold`, query.at);
      if (parts.length === 1) for (const name of symbolNames(parts[0])) this.readKeysOf(name);
    }
    return this.observe("root-key", "root", { method, receiver: this.expression(forest), args: [] });
  }

  // A recognizer test reads the keys of the rule that a name gives.
  /** @param {string} name */
  readKeysOf(name) {
    if (!isRuleName(name)) return;
    this.keyReaders.add(name);
  }

  // The keys of a rule flow into the keys of another, through its primary
  // or its sole symbol.
  /** @param {string} rule @param {string} source */
  addTagSource(rule, source) {
    if (!isRuleName(source)) return;
    if (!this.tagSources.has(rule)) this.tagSources.set(rule, new Set());
    this.tagSources.get(rule)?.add(source);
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
  /**
   * @param {string} capture
   * @param {boolean} [union] whether the read is the union of the keys of a list (listKeys)
   */
  capturedTags(capture, union = false) {
    this.notForestRoot(capture);
    if (capture === "" && this.inTagTerm !== null) return this.ownBagRead();
    // The typing walk knows no result of a call, so a list can come to the
    // read of one node here, as `$c` in `$ID($c).has(K)`.
    if (!union && this.listSlots.has(capture) && !this.itemScope.has(capture)) this.fail(`read the list $${capture} as one node`, undefined);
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
    /** @param {any} side */
    const onRoot = side => !!side && this.forestRoot !== undefined && this.forestRoot !== null &&
      (side.receiver?.capture === this.forestRoot || !!side.receiver?.item);
    /** @param {any} side */
    const read = side => rootRead(side) || side?.property !== undefined && side.property !== "value" && side.property !== "image" &&
      ((!isVisibleKey(side.property) || this.hidden.demanded.has(side.property)) && (side.receiver?.capture !== undefined || side.receiver?.item) ||
        tokenCapture(side.receiver)) ? side : null;
    const [left, right] = [read(node.left), read(node.right)];
    if (!left && !right) return null;
    // A read of the value of a root in recognition compares the stored value
    // of its rule with the join of its input, as any recognition read of a
    // rule value does (docs/engine.md, "Recognition reads of a rule value").
    for (const side of [left, right]) {
      if (side && side.property === "value" && rootRead(side)) {
        const shown = `the read of the value of a root of a forest of ${this.forestRootRule}`;
        this.valueReads.push({ targets: [{ ref: this.forestRootRule }], shown, at: node.at, term: this.inTagTerm });
        this.rootValueReads?.push(this.valueRead(shown, node.at));
      }
    }
    if (this.linkedBody && (node.op === "=" || node.op === "≠") && !onRoot(left) && !onRoot(right)) {
      const literal = literalPayload(left ? node.right : node.left);
      if (literal !== undefined) {
        const side = left ?? right;
        const key = hex(side.property);
        const constant = { tag: payloadTag(side.property, literal) };
        return { op: "=", actual50: node.op, key50: key, site50: this.siteAt(node.at),
          member50: isVisibleKey(side.property) ? side.property : presentFact(key),
          left: left ? this.receiverTags(left.receiver) : constant,
          right: right ? this.receiverTags(right.receiver) : constant };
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
    const tagTest = (side, value) => ({ op: "⊆", left: { tag: payloadTag(side.property, value) }, right: this.receiverTags(side.receiver) });
    // A payload and a string: every writer of a string or number payload
    // gives the tag of its value, so equality is one tag, and inequality a
    // payload without that tag (observations.js, "payload-string").
    if ((node.op === "=" || node.op === "≠") && !left !== !right) {
      const side = left ?? right;
      const other = literalPayload(left ? node.right : node.left);
      const tags = this.receiverTags(side.receiver);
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
        this.siteAt(node.at)), node);
      const guard = { if: wrong.length === 1 ? wrong[0] : { any: wrong }, then: fails };
      return { all: [guard, node.op === "=" ? test : { not: test }] };
    }
    // An order or a comparison of two payloads enumerates the values of the
    // keys: the writes of the stage and the published values of the stage
    // before it. An input token with another value carries the fact of an
    // unread payload (observations.js, "payload-domain").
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
      // A read of one value raises an unread payload of the key, also where
      // no write gives the key a value (stage.js, unreadPayload).
      const probe = tagTest(side, "");
      wrong.push({ all: [probe, { not: probe }] });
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
    const fails = this.failing(new GencmuError("grammar", message, this.siteAt(node.at)), node);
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
      body = this.inScope(this.predicateScopes.get(predicate) ?? this, () => this.truth(predicate.body));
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
    if (node.method !== "any") return null;
    // The query gives the roots before the predicate reads one, and .any is
    // false on an empty forest. So the query stands once before the
    // disjuncts, also where the predicate is false on every root.
    const nonempty = this.truth(node.receiver);
    const tests = disjuncts.map((/** @type {any} */ conjuncts) => orderedFold("all", conjuncts.map(replace)));
    const found = orderedFold("all", [nonempty, ...(tests.length === 1 ? tests[0].all ?? [tests[0]] : [orderedFold("any", tests)])]);
    // A read of the value of a root checks every root first.
    return reads.length ? { all: [...reads.map(name => ({ method: NATIVE_VALUE_EQUAL, receiver: forest, args: [{ string: name }] })), found] } : found;
  }

  /** @param {any} node */
  comparison(node) {
    const op = node.op;
    if ((op === "≅" || op === "≇") && node.left.capture !== undefined && patternChoice50(node.right)) {
      return this.patternChoice(node.right, right => this.comparison({ ...node, right }), { remaining: 256 });
    }
    // Node equality cannot compare a compound binding. Only a pattern on the
    // right can read its structure (docs/notation.md, "Captures"). The
    // comparison fails where it runs.
    /** @type {any} */
    let origins50 = null;
    if (op === "≅" || op === "≇") {
      const site = this.siteAt(node.at);
      const compound = (/** @type {any} */ operand) => operand?.capture !== undefined && this.compounds.has(operand.capture);
      const pattern = isPatternSet(node.right) || node.right.emptySet || node.right.pattern !== undefined || node.right.const !== undefined;
      // An item of braces is a compound binding on every route.
      const item = [node.left, node.right].find(operand => ITEM_CAPTURES50.has(operand) && compound(operand) && (operand === node.right || !pattern));
      if (item) return this.failing(new GencmuError("grammar", "node equality cannot compare an item that is a compound binding", site), node);
      // Node equality rejects a splice or a compound capture on either side.
      // A capture that binds the same way on every route fails wherever the
      // comparison runs. The left operand runs first, so it decides first.
      // Otherwise each route binds the capture in its own way, and the
      // recognizer tests the binding of the route that it reaches
      // (earley.js, bindingOrigin50).
      if (node.right.capture !== undefined) {
        const kinds = (/** @type {any} */ operand) => {
          if (operand.capture === undefined || operand.capture === "") return null;
          // An item runs in its callback, so its route decides there.
          const item = ITEM_CAPTURES50.has(operand);
          const targets = this.captureTargets.get(operand.capture) ?? [];
          const ref = compoundRuleName(this.currentRule, operand.capture);
          const splice = targets.some((/** @type {any} */ target) => target.splice);
          const every = targets.length > 0 && targets.every((/** @type {any} */ target) => target.ref === ref) ? "compound" :
            targets.length > 0 && targets.every((/** @type {any} */ target) => target.splice) ? "splice" : null;
          return { splice, compound: compound(operand), every: item ? null : every };
        };
        const left = kinds(node.left), right = kinds(node.right);
        const decided = left?.every ? [node.left, left.every] : !left?.splice && !left?.compound && right?.every ? [node.right, right.every] : null;
        if (decided) return this.failing(new GencmuError("grammar", `node equality cannot compare the ${decided[1]} binding $${decided[0].capture}`, site), node);
        for (const [side, operand] of /** @type {[string, any][]} */ ([["left", node.left], ["right", node.right]])) {
          if (operand.capture === undefined || operand.capture === "") continue;
          const splice = (side === "left" ? left : right)?.splice;
          if (!splice && !compound(operand)) continue;
          /** @param {string} kind */
          const failure = kind => {
            const name = this.keepFailure(new GencmuError("grammar", `node equality cannot compare the ${kind} binding $${operand.capture}`, site));
            return name;
          };
          (origins50 ??= {})[side] = { capture: operand.capture, ...(splice ? { splice: failure("splice") } : {}),
            ...(compound(operand) ? { compound: failure("compound") } : {}) };
        }
      }
    }
    // The recognizer reads a compound binding as an anonymous node over the
    // pieces of its operand, which hold no list of children.
    if ((op === "≅" || op === "≇") && node.left.capture !== undefined && this.compounds.has(node.left.capture)) {
      const problem = this.compoundPatternProblem(node.right);
      if (problem) this.fail(`compare the compound binding $${node.left.capture} with ${problem}`, node.at);
    }
    // Structural comparisons keep the pattern records of the recognizer.
    if ((op === "≅" || op === "≇") && node.left.capture !== undefined && node.right.emptySet) {
      return op === "≅" ? DOM_FALSE : DOM_TRUE;
    }
    if ((op === "≅" || op === "≇") && node.left.capture !== undefined && isPatternSet(node.right)) {
      const pattern = this.pattern(patternSet(node.right));
      return this.observe("pattern", this.receiverKind(node.left), { op, left: { capture: node.left.capture }, right: { pattern }, ...this.ownComparison(node), ...(node.compared50 ? { compared50: true } : {}) }, node.at);
    }
    if ((op === "≅" || op === "≇") && (node.left.capture !== undefined || node.left.item)) {
      const right = node.right.pattern !== undefined ? { pattern: this.pattern(node.right.pattern) } :
        node.right.capture !== undefined ? { capture: node.right.capture } :
        node.right.const !== undefined ? this.constantRead(node.right, "pattern") : null;
      if (right && node.left.capture !== undefined) {
        return this.observe("pattern", this.receiverKind(node.left), { op, left: { capture: node.left.capture }, right, ...this.ownComparison(node), ...(origins50 ? { origins50 } : {}), ...(node.compared50 ? { compared50: true } : {}) }, node.at);
      }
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

  /**
   * The alternatives of a pattern operand. Preparation gives each chosen
   * expression the same consumer. Recognition runs only the chosen arm.
   * @param {any} node
   * @param {(pattern: any) => any} read
   * @param {{remaining: number}} budget
   * @returns {any}
   */
  patternChoice(node, read, budget) {
    try {
      if (--budget.remaining < 0) return this.fail("prepare this pattern choice within its operand limit", node.at);
      if (node.if !== undefined && node.else !== undefined) {
        return termTruth50(this.chooseOperand(node, part => truthTerm50(this.patternChoice(part, read, budget))));
      }
      if (node.apply !== undefined) {
        const call = this.inline(node);
        // The pattern goes back to the comparison of the caller.
        const to = this.definingSite, back = this.inPlace(read);
        if (call) return this.inlinedCall(call, body => this.patternChoice(body, pattern => back(this.pinned(pattern, to)), budget), true);
        return this.fail("read a pattern from this function", node.at);
      }
      const operation = ["union", "intersection", "difference"].find(key => node[key]);
      if (operation && patternChoice50(node)) {
        const operands = node[operation];
        /** @param {number} index @param {any[]} parts @returns {any} */
        const next = (index, parts) => index === operands.length ? read({ ...node, [operation]: parts }) :
          this.patternChoice(operands[index], operand => next(index + 1, [...parts, operand]), budget);
        return next(0, []);
      }
      return read(node);
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return this.failing(error, node);
    }
  }

  /**
   * One chosen value of a conditional. A failure in the other arm waits
   * there, and the guard reads its facts once.
   * @param {any} node
   * @param {(part: any) => any} lower
   */
  chooseOperand(node, lower) {
    const condition = this.truth(node.if);
    if (condition === DOM_TRUE) return lower(node.then);
    if (condition === DOM_FALSE) return lower(node.else);
    /** @param {any} part */
    const arm = part => this.operandTerm(() => lower(part));
    return { method: NATIVE_CHOOSE50, receiver: truthTerm50(condition), args: [arm(node.then), arm(node.else)] };
  }

  /** @param {() => any} read */
  operandTerm(read) {
    try {
      return read();
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      const name = this.keepFailure(error);
      return { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] };
    }
  }

  /** @param {any} node */
  strings(node) {
    this.checkTypes(node);
    if (node.if !== undefined && node.else !== undefined) return this.chooseOperand(node, part => this.strings(part));
    const argument = this.argumentSlots50.get(node);
    if (argument) return argument;
    const call = this.inline(node);
    if (call) return this.inlinedCall(call, body => this.strings(body));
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
        return item.guard ? guardedPart(this.truth(item.guard), part, setOf([])) : part;
      });
      return parts.length === 1 ? parts[0] : { union: parts };
    }
    // The recognizer names the written split where its delimiter is empty.
    if (node.method === "split") {
      const delimiter = this.string(node.args[0]);
      // A split at an empty string fails (dom.js, canFail50).
      const fails = delimiter.string ? {} : { fails50: true };
      return { method: "split", receiver: this.string(node.receiver), args: [delimiter], ...fails, ...(node.at ? { site50: { document: this.siteAt(node.at).document, at: node.at } } : {}) };
    }
    if (node.method === "ngrams") return { method: "ngrams", receiver: this.string(node.receiver), args: [{ integer: node.args[0].integer }] };
    // A difference of two lists keeps the strings of the first that the
    // second lacks, and a set of strings needs only that.
    if (node.difference && node.difference.length === 2) return { difference: node.difference.map((/** @type {any} */ part) => this.strings(part)) };
    if (node.const !== undefined) return this.constantRead(node, "strings");
    return this.fail("read this list", node.at);
  }

  // A key set of visible keys, as a tag term.
  /** @param {any} node */
  keySet(node) {
    return this.tagsOf(node, node.at);
  }

  // An expression with a string value.
  /**
   * @param {any} node
   * @returns {any}
   */
  string(node) {
    this.checkTypes(node);
    if (node.if !== undefined && node.else !== undefined) return this.chooseOperand(node, part => this.string(part));
    const argument = this.argumentSlots50.get(node);
    if (argument) return argument;
    const inlined = this.inline(node);
    if (inlined) return this.inlinedCall(inlined, body => this.string(body));
    if (node.string !== undefined) return { string: node.string };
    if (node.const !== undefined) return this.constantRead(node);
    if (node.concat) return { concat: node.concat.map((/** @type {any} */ item) => this.string(item)) };
    // A leaf bound under T="s" has the value s, written or omitted.
    if (node.property === "value" && node.receiver?.capture !== undefined && typeof this.captureSymbols.get(`${node.receiver.capture}=`) === "string") {
      return this.observe("token-value", "token", { string: this.captureSymbols.get(`${node.receiver.capture}=`) }, node.at);
    }
    if ((node.property === "value" || node.property === "image") && node.receiver?.capture === "" && this.inTagTerm !== null) return this.owned(node.at, () => this.ownBagRead());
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
   * @returns {any}
   */
  expression(node) {
    this.checkTypes(node);
    if (node.capture !== undefined) {
      this.notForestRoot(node.capture);
      return { capture: node.capture };
    }
    if (node.method === "span") return this.expression(node.receiver);
    if (node.method !== undefined && SPAN_READS.has(node.method)) {
      // A restoration needs the close observations of the operand of a
      // compound binding, which the recognizer does not keep.
      if ((node.method === "without-elision" || node.method === "without-elision-except") && this.receiverKind(node.receiver) === "compound") {
        this.fail(`restore the compound binding $${node.receiver.capture}`, node.at);
      }
      const args = node.args.map((/** @type {any} */ arg) => {
        if (arg.body) return { body: this.linkedBody?.(arg.body) ?? this.body(arg.body, { name: null }) };
        if (arg.rule !== undefined || arg.terminal !== undefined) return this.target(arg);
        return this.fail(`pass this argument to .${node.method}`, node.at);
      });
      // The rules of a query can fail (dom.js, canFail50).
      const fails = node.method === "parse" ? { fails50: true } : {};
      return this.observe("span", this.receiverKind(node.receiver), { method: node.method, receiver: this.expression(node.receiver), args, ...fails }, node.at);
    }
    return this.fail("read this expression", node.at);
  }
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
export const WRITTEN = WRITTEN_FACT;

/**
 * An identity for a bound comparison that survives shifts in an instance's
 * carrier list. A comparison folded during binding keeps its result.
 * @type {WeakMap<object, {marker:string} | {result:boolean}>}
 */
export const CARRIED = new WeakMap();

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
 * The body of a function with its argument in the place of its parameter
 * and of its implicit item. A part that does not read the argument stays
 * the written record, so what the bridge knows of that record still holds.
 * @param {any} arg
 * @param {any} value the function
 * @param {(part: any, copy: any) => void} [copied] sees each part that reads the argument, with its copy
 * @returns {any} null where a binder of the body hides a name of the argument
 */
function bindCallBody(arg, value, copied) {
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
  collect(arg, names, "capture");
  for (const name of names) if (binders.has(name)) return null;
  // An implicit function has no name, and its item stands as an apostrophe.
  // A bare $ in its body has an empty name too, but it is the enclosing rule.
  /** @param {any} name */
  const binds = name => !!value.lambda && name === value.lambda;
  /**
   * @param {any} item
   * @param {boolean} [implicit]
   * @returns {any}
   */
  const substitute = (item, implicit = true) => {
    if (Array.isArray(item)) {
      const items = item.map(child => substitute(child, implicit));
      return items.every((child, index) => child === item[index]) ? item : items;
    }
    if (!item || typeof item !== "object") return item;
    if (binds(item.capture) && !item.expr || item.item && implicit) {
      return arg;
    }
    if (binds(item.lambda)) return item;
    const entries = Object.entries(item).map(([key, child]) => [key, key === "at" ? child : substitute(child, implicit && item.lambda === undefined)]);
    if (entries.every(([key, child]) => child === item[key])) return item;
    const copy = Object.fromEntries(entries);
    copied?.(item, copy);
    return copy;
  };
  return substitute(value.body);
}

/**
 * The writes of keys in the written records of a stage: the entries of each
 * bag of a term or of a constant, also of a bag inside a call or a
 * conditional. A published token takes its keys from an emission too, which
 * no recognizer test of the stage itself reads.
 * @param {any[]} doms
 * @param {boolean} [emissions] whether the entries of emission items count
 * @returns {any[]}
 */
function keyWrites(doms, emissions = false) {
  /** @type {any[]} */
  const writes = [];
  /** @param {any} node */
  const collect = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(collect);
    if (Array.isArray(node.bag)) for (const entry of node.bag) writes.push(entry);
    for (const [key, value] of Object.entries(node)) if (key !== "at") collect(value);
  };
  for (const dom of doms) {
    for (const constant of dom.constants) collect(constant.value);
    for (const rule of dom.rules) {
      collect([rule.term, (rule.alternatives ?? []).map((/** @type {any} */ alternative) => alternative.term)]);
      if (emissions) collect(rule.emit?.items);
    }
  }
  return writes;
}

/**
 * The result of a predicate for one item: the list, the written predicate,
 * the antecedent around it, which runs also without an item, and its form
 * for a rule whose visits cannot run it.
 * @typedef {{list: string, node: any, guard?: any, once?: any}} ItemResult
 */
/** @typedef {Map<string, any[] | null>} KeyValues the values that a key can have, or null where they are not known */

/**
 * The finite set of values that writes give each key. A key whose values
 * are not known has no domain.
 * @param {Set<string>} keys
 * @param {any[]} entries the writes of the stage
 * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant of the stage of the writes
 * @param {KeyValues} inputs the values that the input tokens of the stage can have
 * @returns {Map<string, any[]>}
 */
function valueDomains(keys, entries, constants, inputs) {
  /** @type {Map<string, any[]>} */
  const domains = new Map();
  /** @type {Set<string>} */
  const unknown = new Set();
  for (const key of keys) {
    const values = inputs.get(key);
    if (values === null) unknown.add(key);
    else domains.set(key, [...values ?? []]);
  }
  const writes = entries.filter(entry => entry.kind === "write"), known = { domains, unknown, constants, versions: new Map() };
  for (let changed = true; changed;) {
    changed = false;
    for (const entry of writes) {
      for (const key of entry.keys.filter((/** @type {any} */ item) => domains.has(item))) {
        let values = valuesOf(entry.value, known);
        const allowed = guardValues(entry.guard, entry.value, constants);
        if (allowed) values = values === null ? allowed : values.filter((/** @type {any} */ value) => allowed.includes(value));
        const domain = /** @type {any[]} */ (domains.get(key));
        // A list value compares by its JSON text.
        for (const value of values ?? []) if (!domain.some(known => naturalJSON(known) === naturalJSON(value))) {
          domain.push(value);
          changed = true;
        }
        if (values === null || domain.length > MAX_DOMAIN) {
          unknown.add(key);
          domains.delete(key);
          changed = true;
        }
      }
    }
  }
  for (const domain of domains.values()) domain.sort((a, b) => scalarKind(a) === scalarKind(b) ? (isNumber(a) ? compareNaturals(a, b) : a < b ? -1 : a > b ? 1 : 0) : isNumber(a) ? -1 : 1);
  return domains;
}

/**
 * Adds the keys that an expression reads from a node: those whose presence
 * or value it reads, and those whose value it reads. A key that only
 * .has(k) and .has-value(k) read needs its presence and payload tags alone.
 * @param {any} node
 * @param {Set<string>} demanded
 * @param {Set<string>} valued
 */
function keyReads(node, demanded, valued) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) keyReads(item, demanded, valued);
    return;
  }
  // A selector of a visible key of a node gives false, true or the
  // payload, so recognition reads its presence, payload and value facts
  // as it reads those of a hidden key.
  if (node.property !== undefined && (isVisibleKey(node.property) ? node.property !== "_Elided" && (node.receiver?.capture !== undefined || node.receiver?.item)
    : node.property !== "value" && node.property !== "image")) {
    demanded.add(node.property);
    valued.add(node.property);
  }
  if (node.args?.[0]?.key !== undefined && (node.method === "has-value" || node.method === "has" && !isVisibleKey(node.args[0].key))) {
    demanded.add(node.args[0].key);
  }
  for (const value of Object.values(node)) if (value && typeof value === "object") keyReads(value, demanded, valued);
}

/**
 * Adds the keys that the writers of the valued keys read, to a fixed point.
 * @param {any[]} entries
 * @param {Set<string>} demanded
 * @param {Set<string>} valued
 */
function closeReads(entries, demanded, valued) {
  for (let size = -1; size !== demanded.size + valued.size;) {
    size = demanded.size + valued.size;
    for (const entry of entries) if (entry.kind === "write" && entry.keys.some((/** @type {any} */ key) => valued.has(key))) keyReads(entry.value, demanded, valued);
  }
}

/**
 * @internal The keys that are not visible and that a recognizer test of a
 * stage reads, with the finite set of values that each one can have. A key
 * whose values are not known has no domain. A test reads the keys of a node
 * that any document of the stage writes, and the keys of a token that an
 * earlier stage published. So the loader passes all documents of the stage
 * and the values of the stages before it (publishedValues).
 * @param {any[]} doms
 * @param {Map<string, {record: any, document: string}[]>} [constants] the versions of each constant of the stitched stage, which a guard reads
 * @param {KeyValues} [inputs] the values that the input tokens of the stage can have
 * @returns {HiddenKeys}
 */
export function hiddenKeys(doms, constants = documentStage({ constants: doms.flatMap(dom => dom.constants ?? []) }, "").constants, inputs = new Map()) {
  /** @type {Set<string>} */
  const demanded = new Set();
  /** @type {Set<string>} the keys whose values recognition reads */
  const valued = new Set();
  const entries = keyWrites(doms);
  for (const dom of doms) {
    // A function is inlined where a condition calls it, so a key that its
    // body reads is read there.
    for (const constant of dom.constants) keyReads(constant.value, demanded, valued);
    for (const rule of dom.rules) keyReads(rule.conditions, demanded, valued);
  }
  for (const entry of entries) keyReads(entry.guard, demanded, valued);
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
      // A predicate that runs after the choice of a parse reads the same tags.
      keyReads(node.args[0].body, demanded, valued);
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
  closeReads(entries, demanded, valued);
  return { demanded, valued, domains: valueDomains(demanded, entries, constants, inputs), roots };
}

/**
 * @internal The values that the tokens of a stage can have, for the stage
 * that reads them. They come from the terms, the constants and the
 * emissions of the stage and from its own input tokens. Only a key that
 * $OUTPUTS can name leaves the stage: a key in the text of its last version
 * or of a version that it reaches, and with $INPUTS each key of the input.
 * @param {any[]} doms the expanded written records of the stage
 * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant of the stage
 * @param {KeyValues} inputs the values that the input tokens of the stage can have
 * @returns {KeyValues}
 */
export function publishedValues(doms, constants, inputs) {
  /** @type {Set<string>} */
  const published = new Set();
  const reached = new Set();
  /** @param {string} name @param {import("./versions.js").VersionSite | null} site the version that holds the read */
  const read = (name, site) => {
    if (name === "INPUTS") for (const key of inputs.keys()) published.add(key);
    const version = boundConstant50(constants, name, site);
    if (!version || reached.has(version.record)) return;
    reached.add(version.record);
    visit(version.record.value, version.site);
  };
  /** @param {any} node @param {import("./versions.js").VersionSite} site */
  const visit = (node, site) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(item => visit(item, site));
    for (const entry of node.bag ?? []) for (const key of entry.keys ?? [entry.key]) if (typeof key === "string") published.add(key);
    if (typeof (node.const ?? node.apply) === "string") read(node.const ?? node.apply, site);
    for (const [key, value] of Object.entries(node)) if (key !== "at") visit(value, site);
  };
  read("OUTPUTS", null);
  const entries = keyWrites(doms, true);
  const keys = new Set([...published].filter(key => inputs.has(key) || entries.some(entry => entry.kind === "write" && entry.keys.includes(key))));
  const demanded = new Set(keys);
  closeReads(entries, demanded, new Set(keys));
  const domains = valueDomains(demanded, entries, constants, inputs);
  return new Map([...keys].map(key => [key, domains.get(key) ?? null]));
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
      const shown = side => side?.item && items.has("") || side?.capture && items.has(side.capture) ? "an item that is a compound binding" :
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
 * whose selected version is one, only where an entry names the key.
 * @param {any} value
 * @param {string} key
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {import("./versions.js").VersionSite | null} [self] the version of a constant that holds the splat
 * @param {Set<string>} [seen] the versions of constants on the path
 * @returns {boolean}
 */
function splatCanGive(value, key, constants, self = null, seen = new Set()) {
  if (value?.const !== undefined) {
    const version = value.const === "INPUTS" ? null : constantDefinition(value.const, constants, self);
    if (!version || seen.has(versionKey(version.site))) return true;
    return splatCanGive(version.value, key, constants, version.site, new Set([...seen, versionKey(version.site)]));
  }
  // The flags and the classes of a node are user keys with no value, so a
  // splat of them gives neither string of a node.
  if ((value?.method === "flags" || value?.method === "classes") && (key === "value" || key === "image")) return false;
  if (!Array.isArray(value?.bag)) return true;
  return value.bag.some((/** @type {any} */ entry) => entry.kind === "splat" ? splatCanGive(entry.value, key, constants, self, seen)
    : entry.kind === "write" ? entry.keys.includes(key) : entry.key === key);
}

/**
 * @typedef {object} KnownValues what the values of an expression depend on
 * @property {Map<string, any[]>} domains the values of each key that has a finite set of them
 * @property {Set<string>} unknown the keys whose values are not known
 * @property {Map<string, {record: any, document: string}[]>} constants the versions of each constant
 * @property {Map<string, any[] | null>} versions the values of each version that a read reached
 */

/**
 * The values that an expression can have, or null where they are not known.
 * A read outside a constant can select any version of its name, since a
 * version of the same constant can hold it, so it gives the values of each.
 * @param {any} node
 * @param {KnownValues} known
 * @param {import("./versions.js").VersionSite | null} [site] the version of a constant that holds the expression
 * @returns {any[] | null}
 */
function valuesOf(node, known, site = null) {
  const literal = literalValue(node);
  if (literal !== undefined) return [literal];
  if (node.const !== undefined) {
    const versions = site ? [boundConstant50(known.constants, node.const, site)]
      : (known.constants.get(node.const) ?? []).map((version, index) => ({ ...version, site: { name: constantName50(node.const), index } }));
    /** @type {any[]} */
    const values = [];
    for (const version of versions) {
      if (!version) return null;
      const key = `${version.site.name}#${version.site.index}`;
      if (!known.versions.has(key)) {
        // A version that its own value reaches is in a cycle, which gives
        // no value.
        known.versions.set(key, null);
        known.versions.set(key, valuesOf(version.record.value, known, version.site));
      }
      const found = known.versions.get(key);
      if (!found) return null;
      for (const value of found) if (!values.includes(value)) values.push(value);
      if (values.length > MAX_DOMAIN) return null;
    }
    return values.length ? values : null;
  }
  if (node.property !== undefined && node.receiver?.capture !== undefined && !known.unknown.has(node.property)) {
    return known.domains.get(node.property) ?? null;
  }
  if (node.if !== undefined && node.else !== undefined) {
    const then = valuesOf(node.then, known, site), other = valuesOf(node.else, known, site);
    return then && other && [...new Set([...then, ...other])];
  }
  if (node.op === "+") {
    const left = valuesOf(node.left, known, site), right = valuesOf(node.right, known, site);
    // A sum with an operand that is no number fails, so its values are not known.
    if (left === null || right === null || ![...left, ...right].every(isNumber)) return null;
    return [...new Set(left.flatMap((/** @type {any} */ a) => right.map((/** @type {any} */ b) => addNaturals(a, b))))];
  }
  if (node.method === "at-most") {
    const values = valuesOf(node.receiver, known, site);
    return values === null || !values.every(isNumber) ? null : [...new Set(values.map((/** @type {any} */ value) => minNatural(value, naturalOf(node.args[0].integer))))];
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
 * position of its definition, its effective rule and its index there. The
 * instances of one template share its position.
 * @param {any} document
 * @param {{name: string, at: any}} rule
 * @param {any} index
 */
export function alternativeKey(document, { name, at }, index) {
  return `${document}#${at[0]}:${at[1]}#${index}#${name}`;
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
const SPAN_RESULTS = new Set(["span", "first-token", "last-token", "tokens-after-first", "onward", "following-tokens", "preceding-tokens"]);

/** @param {any} node */
function isSpan(node) {
  return node.method !== undefined && SPAN_RESULTS.has(node.method);
}

// Whether an expression reads no capture, no item, no parameter and no
// occurrence, outside the functions that it holds.
/**
 * @param {any} node
 * @returns {any}
 */
export function isClosed(node, bound = new Set()) {
  if (node === null || typeof node !== "object") return true;
  if (Array.isArray(node)) return node.every(item => isClosed(item, bound));
  if (node.capture !== undefined) return node.capture !== "" && bound.has(node.capture);
  if (node.item || node.body !== undefined && node.lambda === undefined) return false;
  if (node.lambda !== undefined) {
    if (node.lambda === "") return false;
    return isClosed(node.body, new Set([...bound, node.lambda]));
  }
  if (node.pattern !== undefined) return false;
  return Object.entries(node).every(([key, value]) => key === "at" || isClosed(value, bound));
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
  const versions = new ConstantVersions50();
  /** @type {Map<any, import("./versions.js").VersionSite>} */
  const sites = new Map();
  for (const constant of dom.constants ?? []) {
    if (!versions.has(constant.name)) versions.set(constant.name, []);
    const list = /** @type {any[]} */ (versions.get(constant.name));
    sites.set(constant, { name: constant.name, index: list.length });
    list.push({ record: constant, document: path });
  }
  return { constants: versions, siteOf: record => sites.get(record) ?? null, places: new WeakMap() };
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
// symbols, reads: a rule or a terminal.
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
  if (typeof (item.captured ?? item.listed) === "string") return `the presence of $${item.captured ?? item.listed}`;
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
  return null;
}

/** @param {any} target */
function shownTarget(target) {
  if (typeof target.ref === "string") return target.ref.startsWith("\u0000compound:") ? `the compound binding $${target.ref.split(":").at(-1)}` : target.ref;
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
        else if (inner?.splice !== undefined) list.push(inner);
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


/**
 * Whether a written expression is a value that needs no operation: a string,
 * a number, a pattern, a bag of plain keys, or a set of such parts.
 * @param {any} node
 * @returns {boolean}
 */
function writtenValue50(node) {
  if (!node || typeof node !== "object") return false;
  if (node.string !== undefined || node.integer !== undefined || node.pattern !== undefined || node.emptySet || typeof node.tag === "string") return true;
  if (Array.isArray(node.bag)) return node.bag.every((/** @type {any} */ entry) => entry.kind === "bare" && !entry.gates?.length && !entry.guard);
  const operands = node.union ?? node.intersection ?? node.difference;
  return Array.isArray(operands) && operands.every(writtenValue50);
}

/**
 * The truth of a closed guard that reads no constant and calls nothing, or
 * null.
 * @param {any} node
 * @returns {boolean | null}
 */
function foldedTruth50(node) {
  if (!isClosed(node) || JSON.stringify(node).includes('"const"') || JSON.stringify(node).includes('"apply"')) return null;
  try {
    const value = new Evaluator({ tokens: [], sourceText: [], features: new Set(), constants: new Map(), leaf: () => null }).truth(node, { items: [], names: new Map() });
    return typeof value === "boolean" ? value : null;
  } catch (error) {
    if (error instanceof GencmuError) return null;
    throw error;
  }
}

/** The operators of numbers, whose value the recognizer reads as a string. */
const ARITHMETIC50 = new Set(["+", "-", "×", "÷", "*", "/"]);
/** The methods whose value is a truth. */
const TRUTH_METHODS50 = new Set(["has", "has-value", "present", "overlaps", "all", "any"]);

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

/**
 * A part as one visit of flat braces reads it. A failure that waits for the
 * rule where its route binds none of its captures (failing) waits for
 * nothing there, since the visit knows the captures of its route. Every
 * operation stays its own record.
 * @param {any} node
 * @returns {any}
 */
function visitRead50(node) {
  if (!node || typeof node !== "object" || !canFail50(node)) return node;
  if (node.method === NATIVE_FAILS) {
    const reads = node.receiver.union?.filter((/** @type {any} */ item) => item.if === undefined || item.then.receiver?.capture !== "");
    return reads && reads.length < node.receiver.union.length ? { ...node, receiver: { union: reads } } : node;
  }
  const entries = Object.entries(node), read = entries.map(([, value]) => visitRead50(value));
  if (read.every((value, index) => value === entries[index][1])) return node;
  return Array.isArray(node) ? read : Object.fromEntries(entries.map(([key], index) => [key, read[index]]));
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
  // A conjunction goes on only after a part that is true, and a disjunction
  // only after one that is false. So no part runs after one that cannot give
  // that truth. A later part that reads a capture that a unit lacks must not
  // take the clause off the unit.
  const last = parts.findIndex(part => !truthResults(part).includes(key === "all"));
  if (last >= 0) parts = parts.slice(0, last + 1);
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
 * The truth of a universal predicate whose result does not read its item.
 * It needs that result only where the list has an item.
 * @param {any} bound the test of the list
 * @param {any} test the truth of the result
 * @returns {any}
 */
export function universalTruth(bound, test) {
  return test === DOM_FALSE ? { not: bound } : orderedImplication(bound, () => test);
}

/**
 * Whether a constant or a route can decide a part, so that a fold can take
 * its reads out. The reads of a failure give only its step.
 * @param {any} part
 * @returns {boolean}
 */
const foldable = part => !!part && typeof part === "object" && part.method !== NATIVE_FAILS &&
  (part.closed50 !== undefined || part.captured !== undefined || part.emptySet !== undefined || Object.values(part).some(foldable));

/**
 * Whether a visit can drop its proof or fail. The visit of a predicate that
 * a constant cuts off reads no item, and one that holds for each item needs
 * no test.
 * @param {any} visit the folded condition of the visit
 * @param {string} list
 * @returns {boolean}
 */
export function visitDecides(visit, list) {
  return capturesMentioned(visit).includes(list) && (canFail50(visit) || truthResults(visit).includes(false));
}

/**
 * An implication with its constant parts folded: the antecedent runs first,
 * so one that can fail stays before a consequent that holds.
 * A failure term reads as a term under a guard, whose absent value is the
 * empty set (dom.js, isCondition). A failing consequent therefore stands in
 * a conjunction, which raises the failure where it runs.
 * @param {any} test the folded antecedent
 * @param {() => any} consequent the folded consequent, which runs only where the antecedent can hold
 * @param {any} [base] the other fields of the written form
 * @returns {any}
 */
export function orderedImplication(test, consequent, base = {}) {
  if (test === DOM_FALSE) return DOM_TRUE;
  // The consequent runs only where the antecedent is true.
  if (!truthResults(test).includes(true)) return { ...base, if: test, then: REACHED_TRUE };
  const then = consequent();
  if (test === DOM_TRUE) return then;
  if (then === DOM_TRUE) return foldSafe(test) ? DOM_TRUE : { ...base, if: test, then: REACHED_TRUE };
  return { ...base, if: test, then: then?.method === NATIVE_FAILS ? { all: [then, REACHED_TRUE] } : then };
}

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

/** The pattern set that matches nothing. @type {any} */
const EMPTY_PATTERN = Object.freeze({ difference: [{ wildcard:true }, { wildcard:true }] });

/** @param {any} node @returns {boolean} */
function patternChoice50(node) {
  if (node.apply !== undefined || node.if !== undefined && node.else !== undefined) return true;
  return (node.union ?? node.intersection ?? node.difference)?.some(patternChoice50) ?? false;
}

/** @param {any} condition */
function truthTerm50(condition) {
  if (condition === DOM_FALSE) return { emptySet: true };
  if (condition === DOM_TRUE) return { tag: WRITTEN };
  return { if: condition, then: { tag: WRITTEN } };
}

/** @param {any} term */
function termTruth50(term) {
  return { op: "≠", left: term, right: { emptySet: true } };
}

/**
 * One pattern of the recognizer for a set of patterns. Keep every
 * operand so that an empty intersection still binds and reads its fields.
 * @param {any} node
 * @returns {any}
 */
export function patternSet(node) {
  if (node.pattern !== undefined) return node.pattern;
  // A constant inside a pattern of the recognizer is a constant atom, with
  // its place for the error of an undefined constant.
  if (node.const !== undefined) return { constant: node.const, ...(node.at ? { at: node.at } : {}) };
  if (node.emptySet) return EMPTY_PATTERN;
  if (node.difference) return { difference: node.difference.map(patternSet) };
  const kind = node.union ? "union" : "intersection";
  const parts = [];
  for (const item of node[kind].map(patternSet)) {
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
 * The rules that a body reads as symbols.
 * @param {any} body
 * @returns {string[]}
 */
function bodySymbols(body) {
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
 * The captures that an expression reads or tests, `$` included, and its
 * binders.
 * @param {any} node
 * @param {Set<string>} [into]
 * @returns {Set<string>}
 */
function namedCaptures(node, into = new Set()) {
  if (!node || typeof node !== "object") return into;
  if (typeof node.capture === "string") into.add(node.capture);
  for (const [key, value] of Object.entries(node)) if (key !== "at") namedCaptures(value, into);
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
  return constantDefinition(name, constants, self)?.value ?? null;
}

/**
 * The key of a version of a constant in a walk.
 * @param {import("./versions.js").VersionSite} site
 */
const versionKey = site => `${site.name}#${site.index}`;

/**
 * @param {string} name
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {import("./versions.js").VersionSite | null} self
 */
function constantDefinition(name, constants, self) {
  const seen = new Set();
  let site = self;
  let current = name;
  for (;;) {
    const declaration = boundConstant50(constants, current, site);
    if (!declaration) return null;
    const key = `${current}#${declaration.site.index}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const value = declaration.record.value;
    if (value?.const === undefined) return { value, site: declaration.site, document: declaration.document };
    site = declaration.site;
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
      const argument = versions[index].record.argument50;
      if (argument && argument.form !== "pattern") return argument.form;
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
      const form = walk(versions[index].record.value, { name: constantName50(node.const), index });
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
 * An item under a gate or a guard is no written item, and a cycle of
 * constants gives no list.
 * @param {any} node
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {{name: string, index: number} | null} [self]
 * @param {Set<string>} [seen] the versions of constants on the path
 * @returns {string[] | null}
 */
function literalStringList(node, constants, self = null, seen = new Set()) {
  if (node?.const !== undefined) {
    const version = constantDefinition(node.const, constants, self);
    if (!version || seen.has(versionKey(version.site))) return null;
    return literalStringList(version.value, constants, version.site, new Set([...seen, versionKey(version.site)]));
  }
  if (!Array.isArray(node?.list)) return null;
  /** @type {string[]} */
  const strings = [];
  for (const item of node.list) {
    if (item.gates?.length || item.guard) return null;
    if (item.kind === "splat") {
      const inner = literalStringList(item.value, constants, self, seen);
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
    const keys = closedKeySet(versions[index].record.value, constants, { name: constantName50(node.const), index }, new Set([...seen, key]), known);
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
    if (node.const !== undefined || node.method === "classify") return true;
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
  if (term.tag !== undefined || term.const !== undefined || term.emptySet || term.string !== undefined) return none;
  if (Array.isArray(term.union)) return { union: term.union.map(evidencedTags) };
  if (Array.isArray(term.intersection)) return { intersection: [{ union: term.intersection.map(evidencedTags) }, ...term.intersection] };
  if (Array.isArray(term.difference)) return { difference: [evidencedTags(term.difference[0]), ...term.difference.slice(1)] };
  if (term.if !== undefined) return { if: term.if, then: evidencedTags(term.then) };
  if (term.method === "classify" || term.method === NATIVE_VALUE_STATUS || term.method === NATIVE_PAYLOAD) return none;
  if (term.method === NATIVE_KEYS || term.method === NATIVE_VISIBLE || term.method === NATIVE_INSTALL) {
    const args = term.method === NATIVE_KEYS && ["splat", "dropif"].includes(term.args[0]?.string)
      ? [term.args[0], term.args[0].string === "splat" ? evidencedTags(term.args[1]) : term.args[1], ...term.args.slice(2)] : term.args;
    return term.method === NATIVE_INSTALL ? evidencedTags(term.receiver) : { ...term, receiver: evidencedTags(term.receiver), args };
  }
  // The tags of a capture, a span or a forest.
  return term;
}
