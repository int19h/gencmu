import { openLists } from "./list-presence.js";
import { queryBody, queryCapture } from "./query-forms.js";
import {guardedTagVariants} from "./guarded-tags.js";
import { readsNodeTags } from './ranking-patterns.js';
import { hasUnresolved, argumentReadsCapture, sourceKeys } from "./template-nodes.js";
import { BOUNDARY_METHODS, boundaryProblem } from "./boundary.js";
// Validate source, cached, supplied, and expanded grammar DOMs before use.

import { BRIDGE_NATIVES, methodProblem, methodShapeProblem, methodType, METHODS, NATIVE_FAILS, NATIVE_INSTALL, NATIVE_KEYS, NATIVE_VALUE_EQUAL, NATIVE_VISIBLE, QUERY_METHODS, SPAN_METHODS, TARGET_METHODS, privateFact } from "./methods.js";

let nativeDepth = 0;

/**
 * @internal Whether the record check runs inside a build of a grammar of
 * the format 50 bridge (withNativeMethods).
 */
export function bridgeBuild() {
  return nativeDepth > 0;
}

/**
 * @internal Runs a step that builds a grammar of the format 50 bridge. Only
 * inside it does the record check admit the bridge's own forms: the methods
 * of BRIDGE_NATIVES, and the private facts of the namespace PRIVATE_TAG as tags (methods.js). This
 * holds also in the documents that template expansion builds. Loading is
 * synchronous, so no format 49 load runs inside it.
 * @template T
 * @param {() => T} build
 * @returns {T}
 */
export function withNativeMethods(build) {
  nativeDepth++;
  try {
    return build();
  } finally {
    nativeDepth--;
  }
}
import { patternParts } from "./patterns.js";
import { layeredPatternProblem } from "./pattern-shapes.js";
import { NATIVE_APPLY50, NATIVE_CHOOSE50, ownsCondition } from "./methods.js";
import { run } from "./trampoline.js";
import { countWork, hooks } from "./testing.js";
import { clauseChildren, expressionChildren } from "./clause-walk.js";
import { ngrams, splitString } from "./tags.js";

/** @import { Argument, GrammarDom, Term } from "./types.js" */
/** @import { Step } from "./trampoline.js" */

const DOM_COMPARATORS = new Set(["=", "≠", "∈", "∉", "⊆", "⊈", "≅", "≇"]);
// The directives of the notation (engine §9).
const DIRECTIVE_NAMES = new Set(["ambiguity-resolution", "elision-only", "stage", "extend-stage", "redefine-stage", "include", "names", "features"]);
/** The steps of `%ambiguity-resolution` that take a pattern (engine §6). */
export const KEY_STEPS = new Set(["leftmost-longest", "fewest", "most", "late", "early"]);
/** The steps of `%ambiguity-resolution` that compare actions (engine §6). */
export const LEANS = new Set(["greedy", "lazy"]);
/** @param {unknown} steps @returns {boolean} */
export function validSteps(steps) {
  if (!Array.isArray(steps) || !steps.length) return false;
  return steps.every((step,index) => {
    if (!isDomObject(step) || typeof step.step !== "string") return false;
    if (LEANS.has(step.step)) return index === steps.length-1 && Object.keys(step).length === 1;
    return KEY_STEPS.has(step.step) && Object.keys(step).length === 2 && "pattern" in step && isDomObject(step.pattern);
  });
}
// A capture's name is all lower case (engine §9).
export const CAPTURE_NAME = /^(?!.*--)[a-z][a-z0-9_-]*$/;
// The nesting the notation allows (engine §9): deeper than any grammar a
// person writes, and shallow enough for the recursive walks over a DOM.
export const DOM_MAX_DEPTH = 256;

// The version of the DOM's shape (docs/output.md), part of every cache key.
export const DOM_FORMAT = 49;
// A constant's name, without its `$`, begins with a capital (engine §2).
export const CONSTANT_NAME = /^(?!.*--)[A-Z][A-Za-z0-9_-]*$/;
// A classifier name starts with a lowercase letter. A class name starts
// and ends with an uppercase ASCII letter (engine §2, §9).
export const CLASSIFIER_NAME = /^(?!.*--)[a-z][A-Za-z0-9_-]*$/;
const CLASS_NAME = /^(?!.*--)[A-Z](?:[A-Za-z0-9_-]*[A-Z])?$/;
const FEATURE_NAME = /^(?!.*--)[A-Za-z][A-Za-z0-9-]*$/;

// The comparators of a test in a body (engine §2): the two value tests and
// signed tag requirements.
export const TEST_OPS = new Set(["=", "≠", "tags"]);

/**
 * Whether a test's comparator is a value test, whose value is a string,
 * rather than a tag test, whose value is a tag set (engine §2).
 * @param {string} op
 * @returns {boolean}
 */
export function isSoundTest(op) {
  return op === "=" || op === "≠";
}

/**
 * What is wrong with a range (engine §1, §9), or null: visible endpoints
 * must each contain one scalar, with the start not above the end.
 * @param {unknown} range
 * @returns {string | null}
 */
export function rangeProblem(range) {
  if (!Array.isArray(range) || range.length !== 2) return "a malformed range";
  const strings = range.map(end => {
    if (isDomObject(end) && typeof end.string === "string") return end.string;

    return null;
  });
  if (strings.some(value => value !== null && [...value].length !== 1)) return "a range endpoint is one scalar";
  if (strings.every(value => value !== null) && /** @type {number} */ (strings[0]?.codePointAt(0)) > /** @type {number} */ (strings[1]?.codePointAt(0))) return "a range starts above its end";
  return null;
}



/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isDomObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isDomPosition(value) {
  return Array.isArray(value) && value.length === 2 && value.every((n) => Number.isSafeInteger(n));
}




/**
 * Whether a node has exactly the members of one of its forms, and no
 * other. So a node that joins two forms, such as {"tag":…,"string":…}, is
 * refused before it is read, and no library reads it one way where
 * another reads it another way. A member that ends in `?` may be absent.
 * @param {Record<string, unknown>} value
 * @param {string[][]} forms
 * @returns {boolean}
 */
function hasOneForm(value, forms) {
  const form = forms.find((members) => members[0] in value);
  if (form === undefined) return false;
  const names = form.map((member) => member.replace(/\?$/, ""));
  return form.every((member) => member.endsWith("?") || member in value) && Object.keys(value).every((key) => names.includes(key));
}

/**
 * Why a value is not a grammar DOM, or null when it is one.
 * The loader's Unicode table supplies engine-tag and emoji-name identities.
 * @param {unknown} dom
 * @param {{isMark(code: number): boolean, changesInDocument?(code:number):boolean, isEmojiName(name:string):boolean, canonicalTag(name:string):string|null}} unicode
 * @param {boolean} [deferEmission] slot checks precede absent-carrier pruning
 * @returns {string | null}
 */
export function domProblem(dom, unicode, deferEmission = true) {
  return inspectDom(dom, unicode, deferEmission, false);
}

/**
 * @internal
 * @param {unknown} dom
 * @param {Parameters<typeof domProblem>[1]} unicode
 * @param {boolean} [deferEmission]
 * @returns {string|null}
 */
export function expandedDomProblem(dom, unicode, deferEmission = true, templateConditions = undefined) {
  return inspectDom(dom, unicode, deferEmission, true, templateConditions);
}

/**
 * @param {unknown} dom
 * @param {Parameters<typeof domProblem>[1]} unicode
 * @param {boolean} deferEmission
 * @param {boolean} expanded
 * @param {any[]} [templateConditions] per condition of the one rule, its
 *   form as its template writes it, where it held a parameter (§3.6)
 * @returns {string|null}
 */
function inspectDom(dom, unicode, deferEmission, expanded, templateConditions = undefined) {
  /** @type {(value: unknown) => value is Record<string, any>} */
  const object = isDomObject;
  if (!object(dom) || !Object.keys(dom).every(key => ["format", "rules", "directives", "constants", "classifiers", "implications"].includes(key)) || dom.format !== DOM_FORMAT || !["rules", "directives", "constants", "classifiers", "implications"].every(key => Array.isArray(dom[key]))) return `not a DOM of format ${DOM_FORMAT}`;
  /** @type {(value: any) => boolean} */
  const position = value => isDomPosition(value) && value.every((/** @type {number} */ n) => n >= 1);
  /** @type {(value: any, fields: string[]) => boolean} */
  const exact = (value, fields) => object(value) && Object.keys(value).every(key => fields.includes(key));
  /** @type {(value: any) => boolean} */
  const stringAtom = value => object(value) && ["string", "const"].some(key => key in value);
  /** @type {(value: any) => boolean} */
  const stringTerm = value => stringAtom(value) || object(value) && "param" in value;
  /** @type {(value: any) => boolean} */
  // A private fact of the format 50 bridge is a tag only in a document of
  // the bridge (methods.js, PRIVATE_TAG).
  const tag = value => typeof value === "string" && (/^(?!.*--)[A-Z][A-Za-z0-9_-]*$/.test(value) || (value.startsWith("_") && value !== "_" && unicode.canonicalTag(value) === value) ||
    nativeDepth > 0 && privateFact(value) !== null);
  /** @type {(value: any) => boolean} */
  const constant = value => typeof value === "string" && CONSTANT_NAME.test(value);
  /** @type {(values: any) => boolean} */
  const gates = values => Array.isArray(values) && values.every((/** @type {any} */ gate) => exact(gate, ["feature", "kind", "negated"]) && Object.keys(gate).length === 3 && typeof gate.feature === "string" && FEATURE_NAME.test(gate.feature) && typeof gate.negated === "boolean" && gate.kind === "gate");
  /** @type {any[]} */
  const pending = [];
  const tagClauses = new Map();
  let activeParams = new Set();
  /** @type {(kind: string, value: any, depth?: number, context?: any) => void} */
  const push = (kind, value, depth = 0, context = {}) => pending.push({ kind, value, depth, params:activeParams, ...context });
  const ruleName = (/** @type {string} */ name) => typeof name === "string" && (CLASSIFIER_NAME.test(name) || unicode.isEmojiName(name) || expanded && name.includes("(") && name.endsWith(")"));
  const positions = new Set();
  for (const item of [...dom.rules, ...dom.directives, ...dom.constants, ...dom.classifiers, ...dom.implications]) {
    if (!object(item) || !position(item.at)) return "a malformed declaration position";
    const key = `${item.at[0]}:${item.at[1]}`;
    if (positions.has(key)) return "two items at one position";
    positions.add(key);
  }
  for (const directive of dom.directives) {
    const { name, args } = directive;
    if ("conditions" in directive) {
      if (name !== "features" || !Array.isArray(directive.conditions) || !directive.conditions.length) return "malformed feature conditions";
      for (const condition of directive.conditions) push("condition", condition);
    }
    if (!DIRECTIVE_NAMES.has(name)) return "a malformed directive";
    if (name === "ambiguity-resolution") {
      if ("args" in directive || !validSteps(directive.steps)) return "a malformed directive";
      for (const step of directive.steps) if ("pattern" in step) {
        if (Object.hasOwn(step.pattern,"const")) push("term",step.pattern);
        else push("pattern",step.pattern);
      }
      continue;
    }
    if (!Array.isArray(args) || args.some(arg => typeof arg !== "string")) return "a malformed directive";
    if (name === "elision-only" && args.length !== 0) return "a malformed directive";
    if (["stage", "extend-stage", "redefine-stage"].includes(name) && !(args.length === 1 && CLASSIFIER_NAME.test(args[0]))) return "a malformed directive";
    if ((name === "include" || name === "names") && args.length !== 1 || name === "features" && !(args.length > 0 && args.every(arg => FEATURE_NAME.test(arg)))) return "a malformed directive";
  }
  const firstStatement = [...dom.rules,...dom.constants,...dom.classifiers,...dom.implications,...dom.directives.filter((/** @type {any} */ d) => d.name !== "names")].map(item => item.at).sort((a,b) => a[0]-b[0] || a[1]-b[1])[0];
  if (firstStatement && dom.directives.some((/** @type {any} */ d) => d.name === "names" && (d.at[0] > firstStatement[0] || d.at[0] === firstStatement[0] && d.at[1] > firstStatement[1]))) return "%names must precede every other statement";
  for (const definition of dom.constants) {
    if (!exact(definition, ["name", "op", "value", "at"]) || !CONSTANT_NAME.test(definition.name) || !["define", "redefine"].includes(definition.op)) return "a malformed constant";
    push("term", definition.value);
  }
  for (const classifier of dom.classifiers) {
    if (!exact(classifier, ["name", "entries", "at"]) || !(typeof classifier.name === "string" && CLASSIFIER_NAME.test(classifier.name)) || !Array.isArray(classifier.entries)) return "a malformed classifier";
    for (const entry of classifier.entries) {
      if (!exact(entry, ["gates", "keys", "op", "class", "at"]) || !position(entry.at) || !gates(entry.gates) || entry.gates.some((/** @type {any} */ gate) => gate.kind !== "gate") || !CLASS_NAME.test(entry.class) || !["∈", "∉"].includes(entry.op) || !Array.isArray(entry.keys) || !entry.keys.length) return "a malformed classifier entry";
      for (const key of entry.keys) { if (!stringTerm(key)) return "a malformed classifier key"; push("term", key); }
    }
  }
  for (const implication of dom.implications) {
    if (!exact(implication, ["if", "then", "at"])) return "a malformed implication";
    push("term", implication.if); push("term", implication.then);
  }
  for (const rule of dom.rules) {
    activeParams = new Set(Array.isArray(rule.params) ? rule.params : []);
    if ("params" in rule && (!Array.isArray(rule.params) || !rule.params.length || rule.params.some((/** @type {any} */ p) => typeof p !== "string" || !/^(?!.*--)[A-Za-z][A-Za-z0-9_-]*$/.test(p)) || activeParams.size !== rule.params.length || "args" in rule)) return "malformed template parameters";
    if (rule.instance) {
      if (!exact(rule,["name","op","instance","conditions","at"]) || !ruleName(rule.name) || !["define","redefine"].includes(rule.op) || !Array.isArray(rule.conditions) || rule.conditions.length) return "a malformed instance binding";
      push("call",rule.instance);
      continue;
    }
    if ("args" in rule) {
      if (!["redefine","extend"].includes(rule.op)) return "an instance head requires an edit";
      push("call",{call:rule.name,args:rule.args,at:rule.at});
    }
    if (!exact(rule, ["name", "params", "args", "op",  "tags", "value", "image", "alternatives", "emit", "conditions", "erased", "error", "warning", "suppressWarnings", "at", ...nativeDepth > 0 ? ["queries50", "conditionCount50"] : []]) || !(typeof rule.name === "string" && ruleName(rule.name)) || !["define", "redefine", "extend"].includes(rule.op) || !Array.isArray(rule.alternatives) || !rule.alternatives.length || !Array.isArray(rule.conditions)) return "a malformed rule";
    if ("erased" in rule && (rule.erased !== true || rule.emit || rule.value || rule.image)) return "a malformed erased rule";
    if (rule.error !== undefined && rule.warning !== undefined || rule.params && (rule.error !== undefined || rule.warning !== undefined)) return "a definition accepts one diagnostic, and a template accepts none";
    if (rule.suppressWarnings !== undefined && (!Array.isArray(rule.suppressWarnings) || !rule.suppressWarnings.length || !(rule.suppressWarnings.length === 1 && rule.suppressWarnings[0] === "_") && !rule.suppressWarnings.every((/** @type {any} */ code) => typeof code === "string" && FEATURE_NAME.test(code)))) return "a malformed warning suppression";
    for (const kind of ["error","warning"]) if (rule[kind] !== undefined) {
      if (capturesMentioned(rule[kind]).some(name => typeof name !== "string")) return "a malformed message recipe";
      const nodes=[rule[kind]];
      while(nodes.length) { const n=nodes.pop(); if(n?.method === "emitted") return "a message recipe cannot read .emitted"; for(const child of clauseChildren(n)) nodes.push(child); }
      push("recipe",rule[kind]);
    }
    if (rule.tags !== undefined) push("tags", rule.tags, 0, { constituent: true, owner: rule });
    if (rule.value !== undefined) push("recipe", rule.value);
    if (rule.image !== undefined) push("recipe", rule.image);
    if (rule.emit !== undefined) push("emission", rule.emit, 0, { owner: rule });
    for (const condition of rule.conditions) push("condition", condition, 0, {});
    for (const alternative of rule.alternatives) {
      if (!exact(alternative, ["gates", "expr", "tags", "value", "image"]) || !gates(alternative.gates)) return "a malformed alternative";
      push("expr", alternative.expr, 0, { whole: true });
      if (alternative.tags !== undefined) push("tags", alternative.tags, 0, { constituent: true, owner: rule });
      for (const channel of ["value", "image"]) if (alternative[channel] !== undefined) { if (rule.erased) return "a recipe beside erasure"; push("recipe", alternative[channel]); }
    }
  }
  /** @type {(value: any) => boolean} */
  const base = value => object(value) && ("param" in value || "call" in value || "splice" in value || (typeof value.ref === "string") || "literal" in value || "range" in value || value.wildcard === true);
  /** @type {(value: any) => boolean} */
  const target = value => base(value) || object(value) && value.test === "tags" && base(value.expr);
  for (let task = pending.pop(); task; task = pending.pop()) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const { kind, value, depth } = task;
    activeParams=task.params;
    if (depth > DOM_MAX_DEPTH) return "nested too deeply";
    if (!object(value)) return `a malformed ${kind}`;
    /** @type {(kind: string, value: any, context?: any) => void} */
    const child = (kind, value, context = {}) => push(kind, value, depth + 1, {params:task.params,...context});
    const fields = Object.keys(value);
    if (kind === "pattern") {
      const problem = layeredPatternProblem(value, {depth, name:name=>ruleName(name) && !tag(name), terminal:name=>name === "_Elided" || tag(name)});
      if (problem) return problem;
      push("pattern-part",value,depth,{params:task.params});
      continue;
    }
    if (kind === "pattern-part") {
      if (value.param && !task.params.has(value.param)) return "an undeclared parameter";
      if (value.call) {
        const nodes=[value.args];
        while(nodes.length) {
          const node=nodes.pop();
          if(!node || typeof node!=="object") continue;
          if(node.rule && tag(node.rule)) return "a pattern argument rule reads back as a tag";
          for(const operand of Object.values(node)) if(operand && typeof operand==="object") nodes.push(operand);
        }
        for (const arg of value.args) child("arg",arg);
      }
      if (value.literal) push("term",value.literal,depth,{params:task.params});
      if (value.range) {
        const problem = rangeProblem(value.range); if (problem) return problem;
        for (const endpoint of value.range) push("term",endpoint,depth,{params:task.params});
      }
      if (value.test === "tags") for (const requirement of value.requirements) child("term",requirement.value,{patternTag:true});
      else if (value.test) child("term",value.value);
      if (value.expr) child("pattern-part",value.expr);
      if (value.path) child("pattern-part",value.pattern);
      for (const key of ["union","intersection","difference"]) if (value[key]) for (const operand of value[key]) child("pattern-part",operand);
      if (value.children) for (const item of value.children) child("pattern-item",item);
      continue;
    }
    if (kind === "pattern-item") {
      if (value.child) child("pattern-part",value.child);
      for (const key of ["optional","repeat","separator"]) if (value[key]) for (const item of value[key]) child("pattern-item",item);
      if (value.choice) for (const arm of value.choice) for (const item of arm) child("pattern-item",item);
      continue;
    }
    // Unresolved leaves still obey the category of their position.
    if ("param" in value) {
      if (!["expr", "arg", "term", "tags", "target", "pattern", "pattern-part"].includes(kind)) return `a malformed ${kind}`;
      if (!exact(value,["param","at"]) || !position(value.at) || typeof value.param !== "string" || !task.params.has(value.param)) return "an undeclared or malformed parameter";
      continue;
    }
    if ("call" in value || kind === "call") {
      if (!["expr", "arg", "term", "tags", "target", "pattern", "pattern-part", "call"].includes(kind)) return `a malformed ${kind}`;
      if (!exact(value,["call","args","at"]) || !ruleName(value.call) || !position(value.at) || !Array.isArray(value.args) || !value.args.length) return "a malformed call";
      for (const arg of value.args) child("arg",arg);
      continue;
    }
    if (kind === "arg") {
      if (argumentReadsCapture(value)) return "an argument cannot read or declare captures";
      if ("capture" in value || "classifier" in value || "integer" in value) return "an argument cannot read or declare captures";
      if ("body" in value) {
        if (!exact(value,["body"])) return "a malformed body argument";
        push("expr",value.body,depth,{params:task.params,whole:true});
      } else if ("targets" in value) {
        if (!exact(value,["targets"]) || !Array.isArray(value.targets) || value.targets.length<2) return "a malformed target choice";
        for (const target of value.targets) push("target",target,depth,{params:task.params});
      } else if ("requirements" in value && !value.test) {
        if (!exact(value,["requirements"]) || !Array.isArray(value.requirements)) return "a malformed requirement list";
        for (const entry of value.requirements) {
          if (!exact(entry,["negated","value"]) || typeof entry.negated !== "boolean" || !(entry.value?.tag || entry.value?.const || entry.value?.param)) return "a malformed requirement";
          push("term",entry.value,depth,{params:task.params});
        }
      } else if (value.rule) {
        if (!exact(value,["rule"]) || !ruleName(value.rule)) return "a malformed nominal rule argument";
      } else if (value.splice || value.test || value.range || value.wildcard) push("expr",value,depth,{params:task.params});
      else push("term",value,depth,{params:task.params});
      continue;
    }
    if (kind === "target") {
      if (!(exact(value,["rule"]) && ruleName(value.rule) || exact(value,["terminal"]) && /^(?!.*--)[A-Z][A-Za-z0-9_-]*$/.test(value.terminal))) return "a malformed query target";
      continue;
    }
    if (kind === "method-shape") {
      const problem = methodShapeProblem(value.method, value.receiver, value.args, task.recipe);
      if (problem) return problem;
    } else if (kind === "expr") {
      if ("splice" in value) {
        if (!exact(value,["splice"]) || !object(value.splice) || !(typeof value.splice.ref === "string" && ruleName(value.splice.ref) || value.splice.call)) return "a malformed splice";
        child("expr",value.splice,{sealed:task.sealed,chain:task.chain,item:task.item,ranked:task.ranked});
      } else if (value.test) {
        if (!TEST_OPS.has(value.test) || !exact(value, value.test === "tags" ? ["test", "requirements", "expr"] : ["test", "value", "expr"]) || !(value.test === "tags" ? base(value.expr) : target(value.expr))) return "a malformed test";
        child("expr", value.expr, { sealed: task.sealed, chain: task.chain, item: task.item, ranked: task.ranked });
        if (value.test === "tags") {
          if (!Array.isArray(value.requirements)) return "a malformed tag test";
          for (const requirement of value.requirements) {
            if (!exact(requirement, ["negated", "value"]) || typeof requirement.negated !== "boolean" || !object(requirement.value) || !("tag" in requirement.value || "const" in requirement.value || "param" in requirement.value)) return "a malformed requirement";
            child("term", requirement.value);
          }
        } else { if (!stringTerm(value.value)) return "a malformed value test"; child("term", value.value); }
      } else if ("capture" in value && nativeDepth > 0 && exact(value, ["capture", "expr"]) && exact(value.expr, ["empty"]) && value.expr?.empty === true) {
        // The capture of the internal compound form of format 50 binds its
        // name on each visit (docs/notation.md, "Captures"). Only that loader builds it.
        if (!(typeof value.capture === "string" && CAPTURE_NAME.test(value.capture)) || task.chain) return "a malformed capture";
      } else if ("capture" in value) {
        if (!exact(value, ["capture", "expr"]) || !(typeof value.capture === "string" && CAPTURE_NAME.test(value.capture)) || task.sealed && !task.capturedTerminator || task.chain || task.item && task.ranked || !(target(value.expr) || ["=", "≠"].includes(value.expr?.test) && target(value.expr.expr))) return "a malformed capture";
        child("expr", value.expr, { sealed: task.sealed, chain: task.chain, item: task.item, ranked: task.ranked });
      } else if (["seq", "choice", "ranked", "and"].some(key => key in value)) {
        // The internal compound form of format 50: the operand, then the
        // capture of the empty expression.
        const compound = "compound50" in value && nativeDepth > 0 && fields.length === 2 && fields.includes("seq") &&
          Array.isArray(value.seq) && value.seq.length === 2 && object(value.compound50) && typeof value.compound50.name === "string";
        if (fields.length !== 1 && !compound) return "a malformed expression";
        const key = compound ? "seq" : fields[0];
        if (!Array.isArray(value[key]) || value[key].length < 2 || key === "and" && value[key].length > 16) return key === "ranked" ? "ranked-choice-syntax: a ranked expression requires two options" : "a malformed expression";
        for (const item of value[key]) child("expr", item, { sealed: task.sealed, chain: task.chain, item: task.item, ranked: task.ranked || key === "ranked" });
      } else if ("optional" in value) {
        if (!exact(value, ["optional", "elidable", "default"]) || "elidable" in value && (value.elidable !== true || !elidableHead(value.optional))) return "a malformed optional";
        if ("default" in value) {
          if (value.elidable !== true || !stringTerm(value.default)) return "a malformed default";
          child("term", value.default);
        }
        child("expr", value.optional, { sealed: task.sealed || value.elidable, capturedTerminator:!task.sealed && value.elidable && typeof value.optional?.capture === "string", chain: task.chain, item: task.item, ranked: task.ranked });
      } else if ("repeat" in value) {
        if (!exact(value, ["repeat", "separator", "chain"]) || "chain" in value && (!task.whole || !["left", "right"].includes(value.chain))) return "a malformed repetition";
        // A chain holds no capture, and the braces of a flat list hold item
        // captures, also inside a chain, but not inside a ranked group
        // (engine §3.5). An elidable optional seals everything inside it.
        const inside = { sealed: task.sealed, chain: "chain" in value, item: !("chain" in value), ranked: false };
        child("expr", value.repeat, inside);
        if ("separator" in value) child("expr", value.separator, inside);
      } else if ("literal" in value) { if (fields.length !== 1 || !stringTerm(value.literal)) return "a malformed literal"; push("term", value.literal, depth); }
      else if ("range" in value) {
        if (fields.length !== 1 || !Array.isArray(value.range) || value.range.length !== 2 || !value.range.every(stringTerm)) return "a malformed range";
        for (const end of value.range) push("term", end, depth);
        const problem = rangeProblem(value.range); if (problem) return problem;
      } else if ("ref" in value) { if (fields.length !== 1 || !(ruleName(value.ref) || tag(value.ref))) return "a malformed reference"; }
      else if (!(fields.length === 1 && (value.empty === true || value.wildcard === true))) return "a malformed expression";
    } else if (kind === "tags") {
      if (!tagClauses.has(task.owner)) tagClauses.set(task.owner, []);
      tagClauses.get(task.owner).push({value, constituent: task.constituent});
      push("term", value, depth);
    } else if (kind === "emission") {
      if (fields.length !== 1 || !Array.isArray(value.items) || !value.items.length) return "a malformed emission";
      const names = [];
      for (const item of value.items) {
        if (!exact(item, ["capture", "insert", "tags", "value", "image", "before", "after"]) || ("capture" in item) === ("insert" in item) || "capture" in item && typeof item.capture !== "string" || "insert" in item && item.insert !== true || typeof item.capture === "string" && item.capture !== "" && !CAPTURE_NAME.test(item.capture)) return "a malformed emission item";
        if (item.capture) names.push(item.capture);
        for (const side of ["before", "after"]) if (side in item) {
          if (!item.capture || !Array.isArray(item[side]) || !item[side].length || !item[side].every(name => typeof name === "string" && CAPTURE_NAME.test(name))) return "a malformed attachment";
          for (const name of item[side]) names.push(name);
        }
        if (item.tags !== undefined) push("tags", item.tags, depth, { owner: task.owner });
        for (const channel of ["value", "image"]) if (item[channel] !== undefined) push("recipe", item[channel], depth);
      }
      if (new Set(names).size !== names.length) return "an emission lists a capture twice";
    } else if (kind === "recipe") {
      if (fields.length !== 1 || !Array.isArray(value.concat) || !value.concat.length) return "a malformed recipe";
      for (const atom of value.concat) {
        if (!object(atom)) return "a malformed recipe atom";
        if (!stringAtom(atom) && !atom.param) {
          if (!object(atom) || !["value", "image", "source-text", "decomposed-source-text", "verbatim-text"].includes(atom.method) || atom.args?.length !== 0) return "a malformed recipe atom";
          const receiver = atom.receiver;
          if (!(typeof receiver?.capture === "string" && Object.keys(receiver).length === 1) && !(["value", "image"].includes(atom.method) && receiver?.method === "emitted" && receiver.args?.length === 0 && typeof receiver.receiver?.capture === "string" && Object.keys(receiver.receiver).length === 1)) return "a malformed recipe receiver";
        }
        child("term", atom, { recipe: true });
      }
    } else if (kind === "condition") {
      if (!hasOneForm(value, [["method", "receiver", "args"], ["op", "left", "right"], ["not"], ["any"], ["all"], ["captured"], ["if", "then"], ["nonempty"], ...(nativeDepth > 0 ? [["listed"]] : [])])) return "a malformed condition";
      if ("method" in value) {
        // A condition of the bridge stands where a document of it holds it.
        if (!QUERY_METHODS.has(value.method) && !(nativeDepth > 0 && (value.method === NATIVE_FAILS || value.method === NATIVE_VALUE_EQUAL))) return "a malformed query";
        push("term", value, depth, { query: true });
      }
      else if ("nonempty" in value) push("term", value.nonempty, depth + 1, {});
      else if (value.op) {
        if (!DOM_COMPARATORS.has(value.op) || ["≅", "≇"].includes(value.op) && !(typeof value.left?.capture === "string" && Object.keys(value.left).length === 1)) return "a malformed comparison";
        child("term", value.left); child("term", value.right);
      } else if ("listed" in value) { if (typeof value.listed !== "string" || !CAPTURE_NAME.test(value.listed)) return "a malformed presence"; }
      else if ("captured" in value) { if (typeof value.captured !== "string" || value.captured !== "" && !CAPTURE_NAME.test(value.captured)) return "a malformed presence"; }
      else if (value.not) child("condition", value.not);
      else if (value.if) { child("condition", value.if); child("condition", value.then); }
      else {
        const values = value.any ?? value.all;
        if (!Array.isArray(values) || values.length < 2) return "a malformed connective";
        for (const condition of values) child("condition", condition);
      }
    } else {
      if (!hasOneForm(value, [["string"], ["concat"], ["tag"], ["const", "at"], ["emptySet"], ["capture"], ["method", "receiver", "args"], ["union"], ["intersection"], ["difference"], ["if", "then"], ["pattern"]])) return "a malformed term";
      if ("string" in value) { if (typeof value.string !== "string" || /[\uD800-\uDFFF]/u.test(value.string)) return "a malformed scalar string"; }
      else if (value.tag) { if (!(task.patternTag && value.tag === "_Elided") && !tag(value.tag)) return "a malformed tag"; }
      else if (value.const) { if (!constant(value.const) || !position(value.at)) return "a malformed constant reference"; }
      else if ("emptySet" in value) { if (value.emptySet !== true) return "a malformed empty set"; }
      else if ("capture" in value) { if (typeof value.capture !== "string" || value.capture !== "" && !CAPTURE_NAME.test(value.capture)) return "a malformed capture reference"; }
      else if ("method" in value) {
        // A native method of the bridge is no method of a written document.
        if (BRIDGE_NATIVES.has(value.method) && nativeDepth === 0) return `unknown method ${value.method}`;
        if (["classify","ngrams"].includes(value.method) && Array.isArray(value.args) && value.args.some(hasUnresolved)) return "a parameter cannot replace a classifier name or integer argument";
        if (!Array.isArray(value.args) || !object(value.receiver) || (!task.recipe && (value.method === "verbatim-text" || value.method === "emitted")) || (!task.query && QUERY_METHODS.has(value.method) && !["parse","error-free"].includes(value.method))) return "a malformed method";
        push("method-shape", value, depth, { recipe: task.recipe });
        child("term", value.receiver, { recipe: task.recipe });
        for (const arg of value.args) {
          if (object(arg) && "body" in arg) {
            if (value.method !== "parse" || !exact(arg,["body"])) return "a malformed parse argument";
            const parsed = queryBody(arg.body);
            if (parsed.problem) return parsed.problem;
            if (queryCapture(parsed.body)) return "a parse argument cannot declare captures";
            // A stripped outer sequence charges one level, however many
            // remainder leaves it held (engine §9).
            push("expr",parsed.body,depth + (Array.isArray(arg.body.seq) && !Array.isArray(parsed.body.seq) ? 2 : 1),{params:task.params});
          } else if (object(arg) && typeof arg.rule === "string") { if (Object.keys(arg).length !== 1 || !["without-elision-except", "followed-by", "preceded-by"].includes(value.method) || !ruleName(arg.rule)) return "a malformed rule argument"; }
          else if (object(arg) && typeof arg.terminal === "string") { if (Object.keys(arg).length !== 1 || !TARGET_METHODS.has(value.method) || !/^(?!.*--)[A-Z][A-Za-z0-9_-]*$/.test(arg.terminal)) return "a malformed boundary target"; }
          else if (object(arg) && "integer" in arg) { if (Object.keys(arg).length !== 1 || value.method !== "ngrams" || typeof arg.integer !== "string" || !/^[1-9][0-9]*$/.test(arg.integer)) return "a malformed integer argument"; }
          else if (object(arg) && typeof arg.classifier === "string") { if (Object.keys(arg).length !== 1 || value.method !== "classify" || !CLASSIFIER_NAME.test(arg.classifier)) return "a malformed classifier argument"; }
          else child("term", arg);
        }
      } else if (value.concat) {
        if (!Array.isArray(value.concat) || value.concat.length < 2) return "a malformed concatenation";
        for (const segment of value.concat) child("term", segment, {});
      } else if (value.pattern) child("pattern", value.pattern);
      else if (value.if) { child("condition", value.if); child("term", value.then); }
      else {
        const items = value.union ?? value.intersection ?? value.difference;
        if (!Array.isArray(items) || items.length < 2 || value.difference && items.length !== 2) return "a malformed set operation";
        for (const item of items) child("term", item, {});
      }
    }
  }
  // Each declaration retains its local semantic phases after shape inspection.
  const declarations = [];
  for (const rule of dom.rules) declarations.push({kind:"rule", value:rule});
  for (const constant of dom.constants) declarations.push({kind:"constant", value:constant});
  for (const implication of dom.implications) declarations.push({kind:"implication", value:implication});
  declarations.sort((a,b) => a.value.at[0]-b.value.at[0] || a.value.at[1]-b.value.at[1]);
  for (const {kind, value} of declarations) {
    if (kind === "rule") {
      const rule = value;
      for (const {value, constituent} of tagClauses.get(rule) ?? []) {
        if (constituent && readsOwnTags(value)) return "a constituent reads its own tags";
        if (engineLiterals(value).size) return "a tag clause introduces an engine tag";
      }
      if (rule.instance) continue;
      if (rule.alternatives.some((/** @type {any} */ alternative) => duplicateCaptures(alternative.expr).length || repeatsItemCapture(alternative.expr))) return "a duplicate capture";
      const problem = boundaryProblem(rule)?.problem || definitionProblem(rule, deferEmission, dom.rules.length === 1 ? templateConditions : undefined) || ruleTypeProblem(rule); if (problem) return problem;
    } else if (kind === "constant") {
      if (openPart(value.value)) return "a constant is not closed";
      if (hasEngineLiteral(value.value)) return "a constant contains an engine-tag literal";
      const problem = valueTypeProblem(value.value, value.op === "redefine"); if (problem) return problem;
    } else for (const side of [value.if, value.then]) {
      if (openPart(side)) return "an implication is not closed";
      if (hasEngineLiteral(side)) return "an implication contains an engine-tag literal";
      const found = termType(side); if ("problem" in found) return found.problem;
      const problem = expectedProblem(found.type, "tags"); if (problem) return problem;
    }
  }
  return null;
}

/** @param {any} term @returns {Set<string>} */
export function engineLiterals(term) {
  return run(literalNames(term));
}

/** @param {any} term @returns {Generator<Step, Set<string>, any>} */
function* literalNames(term) {
  if (!term || typeof term !== "object") return new Set();
  if (typeof term.tag === "string" && term.tag.startsWith("_")) return new Set([term.tag]);
  if (term.if) return yield literalNames(term.then);
  if (term.difference) return yield literalNames(term.difference[0]);
  const operands = term.union ?? term.intersection;
  if (!operands) return new Set();
  /** @type {Set<string>[]} */
  const sets = [];
  for (const operand of operands) sets.push(yield literalNames(operand));
  if (term.union) return new Set(sets.flatMap(set => [...set]));
  return new Set([...sets[0]].filter(name => sets.every(set => set.has(name))));
}

/** @param {any} term @returns {boolean} */
function hasEngineLiteral(term) {
  const pending = [term];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== "object") continue;
    if (typeof value.tag === "string" && value.tag.startsWith("_")) return true;
    if (value.pattern) continue;
    for (const child of clauseChildren(value)) if (child && typeof child === "object") pending.push(child);
  }
  return false;
}


/**
 * Whether a value is a grammar DOM, by the loader's table.
 * @param {unknown} dom
 * @param {{isMark(code: number): boolean, changesInDocument?(code:number):boolean, isEmojiName(name:string):boolean, canonicalTag(name:string):string|null}} unicode
 * @param {boolean} [deferEmission] slot checks precede absent-carrier pruning
 * @returns {dom is GrammarDom}
 */
export function isDom(dom, unicode, deferEmission = true) {
  return domProblem(dom, unicode, deferEmission) === null;
}

/**
 * Whether a term, or a condition inside one, reads the tags of `$`, the
 * constituent whose tags it defines: `$.tags` or `$.classes`.
 * A string method such as `$.value` reads tokens, not tags.
 * The DOM's shape need not have been checked: anything malformed reads
 * nothing, and the check of its shape refuses it.
 * @param {unknown} node
 * @returns {boolean}
 */
export function readsOwnTags(node) {
  // Only $.tags and $.classes read the constituent's own tags.
  // Bare $ and $.value read input values.
  // The parts to look at, with an explicit stack: the depth of a term is
  // bounded only once the whole document is read (engine §9).
  const stack = [node];
  while (stack.length > 0) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const current = stack.pop();
    if (!isDomObject(current)) continue;
    if (typeof current.method === "string") {
      if ((current.method === "tags" || current.method === "classes") && /** @type {any} */ (current).args?.length === 0 && /** @type {any} */ (current).receiver?.capture === "") return true;
      if (current.method === "tags" || QUERY_METHODS.has(current.method)) continue;
      stack.push(/** @type {any} */ (current).receiver);
      for (const arg of /** @type {any} */ (Array.isArray(current.args) ? current.args : [])) stack.push(arg);
      continue;
    }
    if (current.op === "≅" || current.op === "≇") {
      if(/** @type {any} */ (current).left?.capture === "" && /** @type {any} */ (current).right?.pattern && readsNodeTags(/** @type {any} */ (current).right.pattern)) return true;
      continue;
    }
    const key = ["union", "intersection", "difference", "concat", "any", "all"].find((name) => Array.isArray(current[name]));
    if (key) for (const item of /** @type {unknown[]} */ (current[key])) stack.push(item);
    else for (const name of ["left", "right", "not", "if", "then"]) stack.push(current[name]);
  }
  return false;
}

// ---- Clauses against the captures of alternatives (engine §3.6, §9) ----

/** A condition that simplifies to true or false for a production. */
export const DOM_TRUE = Object.freeze({ constant: true });
export const DOM_FALSE = Object.freeze({ constant: false });
/** A term that simplifies to the empty set. */
const DOM_EMPTY = Object.freeze({ emptySet: true });

/**
 * Whether a node is one of the shared constants of simplification:
 * DOM_TRUE, DOM_FALSE or the empty set. The simplifier tests them by
 * identity, so a copy of a clause keeps each one as it is.
 * @param {unknown} node
 * @returns {boolean}
 */
export function isDomConstant(node) {
  return node === DOM_TRUE || node === DOM_FALSE || node === DOM_EMPTY;
}

/**
 * A clause simplified for a production that has the captures `has`: each
 * presence test becomes true or false, and guards and logic over them are
 * reduced (engine §3.6). A condition may become DOM_TRUE or DOM_FALSE; a term may
 * become the empty set. An undefined answer retains its presence test
 * for a partial assignment.
 * @param {any} node a condition or a term
 * @param {(name: string) => boolean | undefined} has
 * @returns {any}
 */
export function simplify(node, has) {
  return run(simplifying(node, has))[0];
}

/** @type {WeakMap<object, boolean>} */
const failing50 = new WeakMap();
/** @type {WeakMap<object, boolean>} */
const failingEmptyFold50 = new WeakMap();

/**
 * Whether a part of a condition holds a method of the format 50 bridge, or a
 * query or a split that the bridge marks, which can fail where it runs. No
 * part of format 49 is one of these. Two parts that cannot fail give the same
 * truth in both orders. But an item test that runs before another part can
 * drop a list early, and the list then blocks no other reading
 * (docs/engine.md, "4. Recognition").
 * @param {any} node
 * @returns {boolean}
 */
export function canFail50(node) {
  return findFailure50(node, false);
}

/** @param {any} node */
function canFailInEmptyFold50(node) {
  return findFailure50(node, true);
}

/** @param {any} node @param {boolean} emptyFold */
function findFailure50(node, emptyFold) {
  if (!node || typeof node !== "object") return false;
  const cache = emptyFold ? failingEmptyFold50 : failing50;
  const known = cache.get(node);
  if (known !== undefined) return known;
  /** @type {any[]} */
  const pending = [node];
  let found = false;
  while (pending.length && !found) {
    const item = pending.pop();
    if (!item || typeof item !== "object") continue;
    if (Array.isArray(item)) {
      for (const each of item) pending.push(each);
      continue;
    }
    // The visible-key filter can only inherit failures from its receiver.
    const native = typeof item.method === "string" && item.method.startsWith("native50:") &&
      !(emptyFold && item.method === NATIVE_VISIBLE);
    if (item.fails50 || native) found = true;
    else for (const value of Object.values(item)) if (value && typeof value === "object") pending.push(value);
  }
  cache.set(node, found);
  return found;
}

// The truth values that a fold keeps after a reached part that can fail.
// The recognizer folds a truth constant away together with the parts
// before it, so these are comparisons that hold or fail on their own.
export const REACHED_TRUE = Object.freeze({ op: "=", left: Object.freeze({ string: "" }), right: Object.freeze({ string: "" }) });
export const REACHED_FALSE = Object.freeze({ op: "≠", left: Object.freeze({ string: "" }), right: Object.freeze({ string: "" }) });

/**
 * The truths that a lowered part can give where recognition reaches it. A
 * part that fails there gives none, and so does an operation that cannot
 * pass such a part.
 * @param {any} part
 * @returns {boolean[]}
 */
export function truthResults(part) {
  if (part === DOM_TRUE || part === REACHED_TRUE) return [true];
  if (part === DOM_FALSE || part === REACHED_FALSE) return [false];
  if (part?.method === NATIVE_FAILS) return [];
  if (part?.not !== undefined) return truthResults(part.not).map(value => !value);
  /** @type {any[] | undefined} */
  const parts = part?.all ?? part?.any;
  if (Array.isArray(parts)) {
    // The truth that goes on to the next part, and the one that ends here.
    const goes = part.all !== undefined;
    const found = new Set();
    for (const item of parts) {
      const results = truthResults(item);
      if (results.includes(!goes)) found.add(!goes);
      if (!results.includes(goes)) return [...found];
    }
    return [...found, goes];
  }
  if (part?.if !== undefined && part.then !== undefined && part.else === undefined) {
    const test = truthResults(part.if);
    return [...new Set([...test.includes(false) ? [true] : [], ...test.includes(true) ? truthResults(part.then) : []])];
  }
  return [true, false];
}

/**
 * The steps of simplify, run without the call stack.
 * @param {any} node
 * @param {(name: string, list?: boolean) => boolean | undefined} has
 * @param {WeakMap<object, any>} [fixed]
 * @returns {Generator<Step, any, any>}
 */
function* simplifying(node, has, fixed) {
  if (!isDomObject(node)) return [node, undefined];
  if (fixed?.has(node)) {
    let known = fixed.get(node);
    if (known === null) { known = yield simplifying(node, has); fixed.set(node, known); }
    return known;
  }
  if (typeof node.captured === "string") {
    const present = has(node.captured);
    return present === undefined ? [node, node.captured] : [present ? DOM_TRUE : DOM_FALSE, undefined];
  }
  // The binding test of a list of format 50 (list-presence.js).
  if (typeof node.listed === "string") {
    const present = has(node.listed, true);
    return [present === undefined ? node : present ? DOM_TRUE : DOM_FALSE, undefined];
  }
  if ("not" in node) {
    const [inner, guard] = yield simplifying(node.not, has, fixed);
    return inner === DOM_TRUE ? [DOM_FALSE, undefined] : inner === DOM_FALSE ? [DOM_TRUE, undefined]
      : [inner === node.not ? node : {not:inner}, guard];
  }
  if (Array.isArray(node.all) || Array.isArray(node.any)) {
    const key = node.all ? "all" : "any";
    const deciding = key === "all" ? DOM_FALSE : DOM_TRUE;
    const dropped = key === "all" ? DOM_TRUE : DOM_FALSE;
    const parts = [];
    let guard, unchanged = true;
    for (const item of /** @type {any[]} */ (node[key])) {
      const [part, next] = yield simplifying(item, has, fixed);
      // A part of format 50 can fail, and it runs before a later part that
      // decides the connective, so the fold keeps it (engine §10).
      if (part === deciding) return parts.some(canFail50) ? [{ [key]: [...parts, deciding] }, guard] : [deciding, undefined];
      if (part !== dropped) { parts.push(part); guard ??= next; }
      unchanged &&= part === item;
    }
    return parts.length === 0 ? [dropped, undefined] : parts.length === 1 ? [parts[0], guard]
      : [unchanged ? node : {[key]:parts}, guard];
  }
  if ("if" in node) {
    const [antecedent, guard] = yield simplifying(node.if, has, fixed);
    const isTerm = !isCondition(node.then);
    if (antecedent === DOM_FALSE) return [isTerm ? DOM_EMPTY : DOM_TRUE, undefined];
    const [consequent, next] = yield simplifying(node.then, has, fixed);
    if (antecedent === DOM_TRUE) return [consequent, next];
    if (isTerm && isEmptySet(consequent)) return [DOM_EMPTY, undefined];
    if (!isTerm && consequent === DOM_TRUE) return canFail50(antecedent) ? [{ any: [antecedent, DOM_TRUE] }, guard] : [DOM_TRUE, undefined];
    if (!isTerm && consequent === DOM_FALSE) return [{not:antecedent}, guard];
    return [antecedent === node.if && consequent === node.then ? node : {if:antecedent, then:consequent}, guard ?? next];
  }
  if ("nonempty" in node) {
    const [term, guard] = yield simplifying(node.nonempty, has, fixed);
    // A set term that simplifies to the empty set is false (engine §3.6).
    if (isEmptySet(term)) return [DOM_FALSE, guard];
    // A closed set term that is not empty is true (engine §3.6).
    const closed = closedSetValue(term);
    if (closed !== null && closed.size > 0) return [DOM_TRUE, guard];
    return [term === node.nonempty ? node : {nonempty:term}, guard];
  }
  if (Array.isArray(node.union) || Array.isArray(node.intersection)) {
    const key = node.union ? "union" : "intersection";
    const parts = [];
    let guard, unchanged = true;
    for (const item of /** @type {any[]} */ (node[key])) {
      const [part, next] = yield simplifying(item, has, fixed);
      if (isEmptySet(part) && (key === "union" || !canFailInEmptyFold50(node))) {
        if (key === "intersection") return [DOM_EMPTY, undefined];
        unchanged = false;
      } else { parts.push(part); guard ??= next; }
      unchanged &&= part === item;
    }
    if (key === "union" && parts.length === 0) return [DOM_EMPTY, undefined];
    if (key === "union" && parts.length === 1) return [parts[0], guard];
    return [unchanged ? node : {[key]:parts}, guard];
  }
  if (Array.isArray(node.difference)) {
    const [left, guard] = yield simplifying(node.difference[0], has, fixed);
    const [right, next] = yield simplifying(node.difference[1], has, fixed);
    return isEmptySet(left) && !canFailInEmptyFold50(right) ? [DOM_EMPTY, undefined]
      : isEmptySet(right) ? [left, guard]
      : [left === node.difference[0] && right === node.difference[1] ? node : {difference:[left,right]}, guard ?? next];
  }
  if (typeof node.op === "string") {
    const [left, guard] = yield simplifying(node.left, has, fixed);
    const [right, next] = yield simplifying(node.right, has, fixed);
    return [left === node.left && right === node.right ? node : {...node,left,right}, guard ?? next];
  }
  // A concatenation holds string terms.
  if (Array.isArray(node.concat)) {
    const parts = [];
    let guard, unchanged = true;
    for (const item of node.concat) {
      const [part, next] = yield simplifying(item, has, fixed);
      parts.push(part);
      unchanged &&= part === item;
      guard ??= next;
    }
    return [unchanged ? node : { ...node, concat: parts }, guard];
  }
  if (node.method === NATIVE_CHOOSE50 && Array.isArray(node.args)) {
    const [test, guard] = yield simplifying(node.receiver, has, fixed);
    if (isEmptySet(test) || typeof test.tag === "string") {
      return yield simplifying(node.args[isEmptySet(test) ? 1 : 0], has, fixed);
    }
    const [yes, yesGuard] = yield simplifying(node.args[0], has, fixed);
    const [no, noGuard] = yield simplifying(node.args[1], has, fixed);
    return [test === node.receiver && yes === node.args[0] && no === node.args[1] ? node :
      { ...node, receiver: test, args: [yes, no] }, guard ?? yesGuard ?? noGuard];
  }
  if (node.method === NATIVE_APPLY50 && Array.isArray(node.args)) {
    const [argument, guard] = yield simplifying(node.receiver, has, fixed);
    const [body, next] = yield simplifying(node.args[1], has, fixed);
    return [argument === node.receiver && body === node.args[1] ? node :
      { ...node, receiver: argument, args: [node.args[0], body] }, guard ?? next];
  }
  // A failure of the format 50 bridge reads the captures that it waits for.
  // It fails wherever it runs, also where it waits for none of them.
  if (node.method === NATIVE_FAILS) {
    const [receiver, guard] = yield simplifying(node.receiver, has, fixed);
    return [receiver === node.receiver ? node : { ...node, receiver }, guard];
  }
  // The installation check of the format 50 bridge holds tag terms in its
  // receiver and in its first argument.
  if (node.method === NATIVE_INSTALL && Array.isArray(node.args)) {
    const [receiver, guard] = yield simplifying(node.receiver, has, fixed);
    const [evidenced, next] = yield simplifying(node.args[0], has, fixed);
    if (isEmptySet(receiver)) return [DOM_EMPTY, undefined];
    return [receiver === node.receiver && evidenced === node.args[0] ? node : { ...node, receiver, args: [evidenced, node.args[1]] }, guard ?? next];
  }
  // The hidden key groups of the format 50 bridge (methods.js) hold tag
  // terms in their receiver and in their argument after the mode.
  if (node.method === NATIVE_KEYS && Array.isArray(node.args)) {
    const [receiver, guard] = yield simplifying(node.receiver, has, fixed);
    const mode = node.args[0]?.string;
    let args = node.args, next;
    if (mode === "splat" || mode === "dropif") {
      const [term, inner] = yield simplifying(node.args[1], has, fixed);
      next = inner;
      if (term !== node.args[1]) args = [node.args[0], term, ...node.args.slice(2)];
      // A splat of nothing and a drop under an empty gate keep the tags.
      if (isEmptySet(term)) return [receiver, guard];
      if (mode === "splat" && isEmptySet(receiver)) return [term, next];
    }
    if (isEmptySet(receiver)) return [DOM_EMPTY, undefined];
    return [receiver === node.receiver && args === node.args ? node : {...node, receiver, args}, guard ?? next];
  }
  // Any other method holds terms in its receiver and in its arguments. An
  // argument that is no term, such as a name, a mode or a query body, has no
  // form that this function knows, so it stays as it is.
  if (typeof node.method === "string" && Array.isArray(node.args)) {
    let [receiver, guard] = [node.receiver, undefined];
    if (isDomObject(receiver)) [receiver, guard] = yield simplifying(receiver, has, fixed);
    const args = [];
    let unchanged = receiver === node.receiver;
    for (const item of node.args) {
      const [part, next] = yield simplifying(item, has, fixed);
      args.push(part);
      unchanged &&= part === item;
      guard ??= next;
    }
    return [unchanged ? node : { ...node, receiver, args }, guard];
  }
  return [node, undefined];
}

/**
 * Whether a bare empty set stands as the term of a wrapper anywhere in a
 * condition, in a Boolean position or in the guard of a term inside one.
 * @param {any} condition
 * @returns {boolean}
 * @internal
 */
export function hasBareEmptySet(condition) {
  const pending = [condition];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) { for (let index = node.length - 1; index >= 0; index--) pending.push(node[index]); continue; }
    if (isDomObject(node.nonempty) && node.nonempty.emptySet === true && Object.keys(node.nonempty).length === 1) return true;
    for (const key of Object.keys(node)) if (key !== "at") pending.push(node[key]);
  }
  return false;
}

/**
 * The value of a closed set term, or null where the term is not closed or
 * its value is not fixed. A closed term is the term of §10, read as the
 * template writes it: it holds no capture, no span, no query, no
 * classifier and no guarded term.
 * @param {any} node
 * @returns {Set<string> | null}
 */
function closedSetValue(node) {
  if (!isDomObject(node)) return null;
  if (node.emptySet === true && Object.keys(node).length === 1) return new Set();
  if (typeof node.tag === "string" && Object.keys(node).length === 1) return new Set([node.tag]);
  if (typeof node.string === "string" && Object.keys(node).length === 1) return new Set([node.string]);
  if (typeof node.const === "string" && isDomObject(node.value) && node.value.set instanceof Set) return /** @type {Set<string>} */ (node.value.set);
  if (Array.isArray(node.union) || Array.isArray(node.intersection)) {
    const key = node.union ? "union" : "intersection";
    /** @type {Set<string> | null} */
    let result = node.union ? new Set() : null;
    for (const part of /** @type {any[]} */ (node[key])) {
      const value = closedSetValue(part);
      if (value === null) return null;
      result = result === null ? value : node.union ? new Set([...result, ...value]) : new Set([...result].filter((/** @type {string} */ item) => value.has(item)));
    }
    return result ?? new Set();
  }
  if (Array.isArray(node.difference)) {
    const left = closedSetValue(node.difference[0]);
    const right = closedSetValue(node.difference[1]);
    if (left === null || right === null) return null;
    return new Set([...left].filter((item) => !right.has(item)));
  }
  // `.split` and `.ngrams` on a closed string are closed (§10). Every
  // other method, `.classify` among them, keeps the term open.
  if ((node.method === "split" || node.method === "ngrams") && isDomObject(node.receiver) && Array.isArray(node.args)) {
    const receiver = closedStringValue(node.receiver);
    if (receiver === null) return null;
    if (node.method === "ngrams") {
      const arg = node.args[0];
      if (!isDomObject(arg) || typeof arg.integer !== "string" || !/^[1-9][0-9]*$/.test(arg.integer)) return null;
      return ngrams(receiver, arg.integer);
    }
    const delimiter = node.args.length === 1 ? closedStringValue(node.args[0]) : null;
    if (delimiter === null || delimiter === "") return null;
    return splitString(receiver, delimiter);
  }
  return null;
}

/**
 * The value of a closed string term, or null where the term is not a
 * closed string (§10): a string, a string constant, or a concatenation
 * of closed strings.
 * @param {any} node
 * @returns {string | null}
 */
function closedStringValue(node) {
  if (!isDomObject(node)) return null;
  if (typeof node.string === "string" && Object.keys(node).length === 1) return node.string;
  if (typeof node.const === "string" && isDomObject(node.value) && typeof node.value.string === "string") return node.value.string;
  if (Array.isArray(node.concat)) {
    let result = "";
    for (const part of node.concat) {
      const value = closedStringValue(part);
      if (value === null) return null;
      result += value;
    }
    return result;
  }
  return null;
}

/**
 * Whether a term is the empty set, written or left by a guard.
 * @param {any} node
 * @returns {boolean}
 */
function isEmptySet(node) {
  if (!isDomObject(node)) return false;
  if (node.emptySet === true && Object.keys(node).length === 1) return true;
  // A constant is its value here, once the loader has given it one (engine
  // §3.6).
  return typeof node.const === "string" && isDomObject(node.value) && node.value.set instanceof Set && node.value.set.size === 0;
}

/**
 * Whether a DOM node is a condition rather than a term.
 * @param {any} node
 * @returns {boolean}
 */
function isCondition(node) {
  // Down the chain of guards, in a loop.
  let current = node;
  while (isDomObject(current) && !(typeof current.op === "string" || "not" in current || "all" in current || "any" in current || "nonempty" in current ||
    (typeof current.method === "string" && ["parse", "error-free", "starts-input", "ends-input", "followed-by", "preceded-by"].includes(current.method)) || "captured" in current || "listed" in current || "constant" in current)) {
    if (!("if" in current)) return false;
    current = current.then;
  }
  return isDomObject(current);
}

// ---- A clause simplified for many productions (engine §3.6) ----------

/**
 * A clause prepared once for the productions of a definition. Its parts
 * are the items of a top-level union of a term, or ∧ or ∨ of a condition,
 * the conditions of a list, or the clause alone. A part that tests no
 * presence simplifies the same for every production, and a part `$c ⟹ X`,
 * whose X tests none, simplifies to X's value or to its value without c.
 * Those values are kept, and the guarded parts are indexed by capture. So
 * a production's simplification costs its own captures and its output, not
 * the number of parts. Parts of any other shape are simplified for each
 * production.
 * @typedef {object} PreparedClause
 * @property {"union" | "all" | "any" | null} join how the parts join, or
 *   null for a clause alone
 * @property {any[]} parts
 * @property {boolean} list whether the parts are the conditions of a list,
 *   each of which is prepared in turn
 * @property {number[]} fixed the parts that every production keeps, in
 *   order: those that test no presence and do not vanish, and the others
 * @property {(any | undefined)[]} values each part's simplified value,
 *   where it is the same for every production that keeps it
 * @property {Map<string, number[]>} guards the parts that a production
 *   keeps only if it has a capture, by that capture, each list in order
 * @property {any} absent for a guarded clause alone, its value for a
 *   production without the capture
 */

/**
 * The captures of a production, each once.
 * @typedef {{size: number, keys(): Iterable<string>}} CaptureNames
 */

/** @type {WeakMap<object, PreparedClause>} */
const preparedClauses = new WeakMap();

/**
 * Whether a clause tests the presence of no capture anywhere inside it.
 * @param {unknown} node
 * @returns {boolean}
 */
function testsNoPresence(node) {
  const stack = [node];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (!isDomObject(current) && !Array.isArray(current)) continue;
    if (isDomObject(current) && ("captured" in current || "listed" in current)) return false;
    for (const value of clauseChildren(current)) if (value && typeof value === "object") stack.push(value);
  }
  return true;
}

/**
 * The capture that a part `$c ⟹ X` tests, where X tests no presence, so
 * that the part's value for a production depends on that capture alone.
 * @param {any} part
 * @returns {string | null}
 */
function guardOf(part) {
  if (!isDomObject(part) || Object.keys(part).length !== 2 || !("if" in part) || !("then" in part)) return null;
  const test = part.if;
  if (!isDomObject(test) || Object.keys(test).length !== 1 || typeof test.captured !== "string") return null;
  return testsNoPresence(part.then) ? test.captured : null;
}

/** @type {(name: string) => boolean} */
const hasNone = () => false;

/**
 * The parts of a clause or a list, classified, with the values of those
 * that are the same for every production.
 * @param {any[]} parts
 * @param {"union" | "all" | "any" | null} join
 * @param {boolean} list
 * @returns {PreparedClause}
 */
function prepareParts(parts, join, list) {
  /** @type {PreparedClause} */
  const prepared = { join, parts, list, fixed: [], values: [], guards: new Map(), absent: undefined };
  // Only fixed terms can vanish. A condition with no presence test stays open.
  const vanishes = (/** @type {any} */ value) => join === "union" && isEmptySet(value);
  /** @type {(name: string, index: number) => void} */
  const index = (name, at) => {
    const names = prepared.guards.get(name);
    if (names) names.push(at);
    else prepared.guards.set(name, [at]);
  };
  parts.forEach((part, at) => {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const name = guardOf(part);
    if (name !== null) {
      const absent = isCondition(part.then) ? DOM_TRUE : DOM_EMPTY;
      // Without its capture, a guarded part vanishes from a union or an
      // ∧, and makes a ∨ true.
      if (join === null || vanishes(absent) || ((join === "all" || join === "any") && absent === DOM_TRUE)) {
        const value = simplify(part.then, hasNone);
        prepared.values[at] = value;
        prepared.absent = absent;
        // A part that vanishes where its capture is present too is never
        // kept.
        if (join !== null && vanishes(value)) return;
        index(name, at);
        return;
      }
    } else if (testsNoPresence(part)) {
      const value = simplify(part, hasNone);
      prepared.values[at] = value;
      if (join !== null && vanishes(value)) return;
      // A condition of a list that uses a capture is dropped by every
      // production without it. So it is kept under the first such name,
      // and a production without that name never looks at it.
      if (list) {
        let first = null;
        for (const used of capturesUsed(value)) if (used !== "" && (first === null || used < first)) first = used;
        if (first !== null) {
          index(first, at);
          return;
        }
      }
    }
    prepared.fixed.push(at);
  });
  return prepared;
}

/**
 * A clause prepared for the productions of its definition, once for each
 * clause.
 * @param {any} node a condition or a term
 * @returns {PreparedClause}
 */
export function prepareClause(node) {
  const known = isDomObject(node) ? preparedClauses.get(node) : undefined;
  if (known) return known;
  // The join that simplifying reads first decides, as it does there.
  /** @type {"union" | "all" | "any" | null} */
  let join = null;
  if (isDomObject(node) && typeof node.captured !== "string" && !("not" in node)) {
    if (Array.isArray(node.all)) join = "all";
    else if (Array.isArray(node.any)) join = "any";
    else if (!("if" in node) && Array.isArray(node.union)) join = "union";
  }
  const prepared = prepareParts(join === "all" ? node.all : join === "any" ? node.any : join === "union" ? node.union : [node], join, false);
  if (isDomObject(node)) preparedClauses.set(node, prepared);
  return prepared;
}

/**
 * A list of conditions prepared for the productions of its definition,
 * once for each list. A condition false for a production removes it, and
 * one true is dropped, as the items of an ∧ are. A condition that uses a
 * capture the production lacks is left out, which the caller would drop.
 * @param {any[]} conditions
 * @returns {PreparedClause}
 */
export function prepareConditions(conditions) {
  const known = preparedClauses.get(conditions);
  if (known) return known;
  const prepared = prepareParts(conditions, "all", true);
  preparedClauses.set(conditions, prepared);
  return prepared;
}

/**
 * The indexes of the parts kept for a production, in order: those every
 * production keeps, and those under the captures it has.
 * @param {number[]} fixed
 * @param {Map<string, number[]>} guards
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {number[]}
 */
export function keptIndexes(fixed, guards, has, names) {
  // The guarded parts this production keeps, found from whichever is
  // fewer, its captures or the captures that guard parts.
  /** @type {number[]} */
  const kept = [];
  /** @type {(name: string) => void} */
  const take = (name) => {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const list = guards.get(name);
    if (!list || !has(name)) return;
    for (const index of list) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      kept.push(index);
    }
  };
  if (names.size <= guards.size) for (const name of names.keys()) take(name);
  else for (const name of guards.keys()) take(name);
  kept.sort((left, right) => {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    return left - right;
  });
  /** @type {number[]} */
  const merged = [];
  let next = 0;
  for (const index of fixed) {
    while (next < kept.length && kept[next] < index) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      merged.push(kept[next++]);
    }
    if (hooks.work) countWork(hooks.work, "walkSteps");
    merged.push(index);
  }
  while (next < kept.length) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    merged.push(kept[next++]);
  }
  return merged;
}

/**
 * The values of a prepared clause's parts that a production keeps, in
 * order: each simplified, without those its join drops.
 * @param {PreparedClause} prepared
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @param {any[] | null} [origins] receives the written part of each kept item, in order
 * @returns {any[]}
 */
export function partsFor(prepared, has, names, origins = null) {
  const { join, parts, values } = prepared;
  /** @type {any[]} */
  const items = [];
  for (const index of keptIndexes(prepared.fixed, prepared.guards, has, names)) {
    let value = values[index];
    if (value === undefined) value = prepared.list ? simplifyFor(prepareClause(parts[index]), has, names) : simplify(parts[index], has);
    if (join === "union" ? !isEmptySet(value) : join === "any" ? value !== DOM_FALSE : value !== DOM_TRUE) {
      items.push(value);
      origins?.push(parts[index]);
    }
  }
  return items;
}

/**
 * The captures of the binding tests of a condition, which its simplified
 * form can lose where a production declares them.
 * @param {any} node
 * @param {Set<string>} [tested]
 * @returns {Set<string>}
 */
export function bindingTests50(node, tested = new Set()) {
  if (!node || typeof node !== "object") return tested;
  if (Array.isArray(node)) {
    for (const item of node) bindingTests50(item, tested);
    return tested;
  }
  // A refused predicate holds a route only by the tests that its clause wrote.
  if (node.tests50) return bindingTests50(node.tests50.map((/** @type {string} */ captured) => ({ captured })), tested);
  if (typeof node.captured === "string") tested.add(node.captured);
  for (const value of Object.values(node)) if (value && typeof value === "object") bindingTests50(value, tested);
  return tested;
}

/**
 * A prepared clause simplified for a production, the same as simplify
 * gives (engine §3.6).
 * @param {PreparedClause} prepared
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {any}
 */
export function simplifyFor(prepared, has, names) {
  const { join, parts, fixed, values, guards } = prepared;
  // A connective of format 50 with a part that can fail folds in the order
  // of evaluation, which keeps that part before a deciding one (simplify).
  if ((join === "all" || join === "any") && parts.some(canFail50)) return simplify({ [join]: parts }, has);
  if (join === null) {
    if (fixed.length === 1) return values[0] !== undefined ? values[0] : simplify(parts[0], has);
    // A guarded clause alone is its value or vanishes.
    const [name] = guards.keys();
    return has(name) ? values[0] : prepared.absent;
  }
  if (join === "any") {
    // A guarded part whose capture the production lacks makes the ∨ true.
    if (names.size < guards.size) return DOM_TRUE;
    for (const name of guards.keys()) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      if (!has(name)) return DOM_TRUE;
    }
  }
  const items = partsFor(prepared, has, names);
  if (join === "union") return items.length === 0 ? DOM_EMPTY : items.length === 1 ? items[0] : { union: items };
  if (join === "any") {
    if (items.includes(DOM_TRUE)) return DOM_TRUE;
    return items.length === 0 ? DOM_FALSE : items.length === 1 ? items[0] : { any: items };
  }
  if (items.includes(DOM_FALSE)) return DOM_FALSE;
  return items.length === 0 ? DOM_TRUE : items.length === 1 ? items[0] : { all: items };
}

/**
 * The items of an emission indexed once for the productions of its
 * definition: those with no carrier, which every production keeps, those
 * with one, by its name, and those with attachments, by each attachment's
 * name.
 * @typedef {{fixed: number[], carriers: Map<string, number[]>, attached: Map<string, number[]>}} EmissionIndex
 */

/** @type {WeakMap<object, EmissionIndex>} */
const emissionIndexes = new WeakMap();

/**
 * The index of an emission's items, once for each list of items.
 * @param {any[]} items
 * @returns {EmissionIndex}
 */
export function emissionIndex(items) {
  const known = emissionIndexes.get(items);
  if (known) return known;
  /** @type {EmissionIndex} */
  const index = { fixed: [], carriers: new Map(), attached: new Map() };
  /** @type {(map: Map<string, number[]>, name: string, at: number) => void} */
  const add = (map, name, at) => {
    const list = map.get(name);
    if (list) {
      // An item that attaches one name twice is listed once.
      if (list[list.length - 1] !== at) list.push(at);
    } else map.set(name, [at]);
  };
  items.forEach((item, at) => {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (item.capture === undefined) index.fixed.push(at);
    else add(index.carriers, item.capture, at);
    for (const name of attachmentsOf(item)) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      add(index.attached, name, at);
    }
  });
  emissionIndexes.set(items, index);
  return index;
}

/**
 * The indexes of the emission items that a production keeps, in order:
 * those whose carrier it has, and those with none (engine §3.6).
 * @param {any[]} items
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {number[]}
 */
export function presentItems(items, has, names) {
  const index = emissionIndex(items);
  return keptIndexes(index.fixed, index.carriers, has, names);
}

/**
 * The first emission item, in order, whose carrier a production lacks but
 * one of whose attachments it has (engine §9), or -1.
 * @param {any[]} items
 * @param {(name: string) => boolean} has
 * @param {CaptureNames} names
 * @returns {number}
 */
export function strayAttachment(items, has, names) {
  const index = emissionIndex(items);
  let first = -1;
  /** @type {(name: string) => void} */
  const look = (name) => {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const list = index.attached.get(name);
    if (!list || !has(name)) return;
    for (const at of list) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      const carrier = items[at].capture;
      if (carrier !== undefined && !has(carrier) && (first === -1 || at < first)) first = at;
    }
  };
  if (names.size <= index.attached.size) for (const name of names.keys()) look(name);
  else for (const name of index.attached.keys()) look(name);
  return first;
}

/**
 * The captures a clause uses as values or spans, presence tests aside.
 * @param {unknown} node
 * @returns {string[]}
 */
export function capturesUsed(node) {
  /** @type {string[]} */
  const names = [];
  const stack = [node];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (!isDomObject(current) && !Array.isArray(current)) continue;
    if (isDomObject(current) && typeof current.capture === "string" && Object.keys(current).length === 1) names.push(current.capture);
    const children = clauseChildren(current);
    for (let index = children.length - 1; index >= 0; index--) {
      const value = children[index];
      if (value && typeof value === "object") stack.push(value);
    }
  }
  return names;
}

/**
 * The captures a clause mentions at all, presence tests included.
 * @param {unknown} node
 * @returns {string[]}
 */
export function capturesMentioned(node) {
  const names = [], stack = [node];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (!isDomObject(current) && !Array.isArray(current)) continue;
    if (isDomObject(current)) {
      if (typeof current.capture === "string") names.push(current.capture);
      if (typeof current.captured === "string") names.push(current.captured);
    }
    const children = clauseChildren(current);
    for (let index = children.length - 1; index >= 0; index--) {
      const value = children[index];
      if (value && typeof value === "object") stack.push(value);
    }
  }
  return names;
}

/**
 * The item captures of an expression: the captures inside flat braces, each
 * with the innermost flat braces around it and the outermost ones (engine
 * §3.5). The production of the alternative reads the outermost braces as
 * one symbol, so the check of item conditions places them among its
 * captures. A chain holds no capture, which the reader makes sure of, so a
 * capture inside a chain's braces is not listed.
 * @param {any} expr
 * @returns {Map<string, {braces: any, outer: any}>} name to its innermost
 *   and outermost flat braces
 */
export function itemCaptures(expr) {
  /** @type {Map<string, {braces: any, outer: any}>} */
  const found = new Map();
  // A loop rather than recursion, since the reader calls this on every
  // alternative, however deeply it nests (engine §9).
  /** @type {[any, {braces: any, outer: any} | null][]} */
  const stack = [[expr, null]];
  for (let top = stack.pop(); top !== undefined; top = stack.pop()) {
    const [node, place] = top;
    if (!isDomObject(node)) continue;
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (typeof node.capture === "string") {
      if (place !== null && !found.has(node.capture)) found.set(node.capture, place);
      stack.push([node.expr, place]);
      continue;
    }
    if ("repeat" in node) {
      const inner = node.chain === undefined ? { braces: node, outer: place ? place.outer : node } : place;
      if (node.separator !== undefined) stack.push([node.separator, inner]);
      stack.push([node.repeat, inner]);
      continue;
    }
    const children = expressionChildren(/** @type {any} */ (node));
    for (let index = children.length - 1; index >= 0; index--) stack.push([children[index], place]);
  }
  return found;
}

/**
 * Whether the name of an item capture stands more than once in an
 * expression, inside its braces or outside them (engine §3.5, §9).
 * @param {any} expr
 * @returns {boolean}
 */
function repeatsItemCapture(expr) {
  const items = itemCaptures(expr);
  if (items.size === 0) return false;
  /** @type {Set<string>} */
  const seen = new Set();
  const stack = [expr];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (!isDomObject(node)) continue;
    if (typeof node.capture === "string" && items.has(node.capture)) {
      if (seen.has(node.capture)) return true;
      seen.add(node.capture);
    }
    for (const child of expressionChildren(/** @type {any} */ (node))) stack.push(child);
  }
  return false;
}

/**
 * The sequences of captures that the productions of an expression read, as
 * `captureSequences` lists them, with each pair of flat braces that the
 * production reads as the braces node itself. The item captures inside the
 * braces stay out, as in every production. The check of item conditions
 * compares the place of the braces with the places of the captures a
 * condition reads (engine §3.6).
 * @param {any} expr
 * @returns {unknown[][]}
 */
export function bracesSequences(expr) {
  /** @type {(node: any) => unknown[][]} */
  const visit = (node) => {
    if (!isDomObject(node)) return [[]];
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (typeof node.capture === "string") return [[node.capture]];
    if ("repeat" in node) {
      if (node.chain === undefined) return [[node]];
      // A chain holds no capture, and its levels read its item and
      // separator, with any flat braces inside them (engine §3.3).
      const items = visit(node.repeat);
      if (node.separator === undefined) return items;
      const separators = visit(node.separator);
      return [...items, ...separators.flatMap((left) => items.map((right) => [...left, ...right]))];
    }
    if (Array.isArray(node.seq)) {
      /** @type {unknown[][]} */
      let sequences = [[]];
      for (const item of node.seq) {
        const next = visit(item);
        sequences = sequences.flatMap((left) => next.map((right) => [...left, ...right]));
      }
      return sequences;
    }
    if (Array.isArray(node.choice) || Array.isArray(node.ranked)) return /** @type {unknown[]} */ (node.choice ?? node.ranked).flatMap(visit);
    if (Array.isArray(node.and)) {
      const parts = node.and.map(visit);
      /** @type {unknown[][]} */
      const result = [];
      for (let mask = 1; mask < 1 << parts.length; mask++) {
        /** @type {unknown[][]} */
        let sequences = [[]];
        parts.forEach((/** @type {unknown[][]} */ part, /** @type {number} */ index) => {
          if (mask & (1 << index)) sequences = sequences.flatMap((left) => part.map((right) => [...left, ...right]));
        });
        for (const sequence of sequences) result.push(sequence);
      }
      return result;
    }
    if ("optional" in node) {
      if (node.elidable === true && !/** @type {any} */ (node.optional)?.capture) return [[]];
      return [[], ...visit(node.optional)];
    }
    return [[]];
  };
  return visit(expr);
}

/**
 * Whether each production completes the braces of some item captures before
 * it starts the braces of others.
 * @param {any} rule
 * @param {string[]} first
 * @param {string[]} second
 * @returns {boolean}
 */
export function bracesPrecede(rule, first, second) {
  return rule.alternatives.every((/** @type {any} */ alternative) => {
    const places = itemCaptures(alternative.expr);
    /** @param {string[]} names */
    const outer = names => names.flatMap(name => places.get(name)?.outer ?? []);
    const before = outer(first), later = outer(second);
    if (!before.length || !later.length) return true;
    const sequences = bracesSequences(alternative.expr);
    return sequences.some(sequence => sequence.includes(before[0])) && sequences.every(sequence =>
      later.every(braces => !sequence.includes(braces) || before.every(other => sequence.indexOf(other) < sequence.indexOf(braces))));
  });
}

/** @typedef {{kind: "a clause" | "condition" | "%emits", clause: any, names: string[], alternative?: any}} RuleClause */

/**
 * The clauses of a rule in the inspection order of engine §2, each with its
 * kind and mentioned captures. A clause of one alternative comes with it.
 * @param {any} rule
 * @returns {Generator<RuleClause>}
 */
function* ruleClauses(rule) {
  for (const owner of [rule, ...rule.alternatives]) for (const clause of [owner.tags, owner.value, owner.image]) {
    if (clause !== undefined) yield { kind: "a clause", clause, names: capturesMentioned(clause), ...(owner !== rule && { alternative: owner }) };
  }
  for (const clause of rule.conditions) {
    yield { kind: "condition", clause, names: capturesMentioned(clause) };
  }
  for (const clause of [rule.error, rule.warning]) {
    if (clause !== undefined) yield { kind: "a clause", clause, names: capturesMentioned(clause) };
  }
  for (const item of rule.emit ? rule.emit.items : []) {
    const names = [
      ...(typeof item.capture === "string" ? [item.capture] : []),
      ...capturesMentioned(item.tags),
      ...capturesMentioned(item.value),
      ...capturesMentioned(item.image),
      ...attachmentsOf(item),
    ];
    yield { kind: "%emits", clause: item, names };
  }
}

/**
 * Why the item captures of a definition cannot be read (engine §3.6, §9),
 * or null. Only a condition reads an item capture. In each alternative
 * whose item captures it reads, such a condition reads the item captures
 * of one pair of braces, no `$`, and no capture that a production binds
 * after those braces. A pattern comparison names no item capture. Like
 * any condition, an item condition must apply to some production: here a
 * production of its braces' helper, with the captures that the enclosing
 * production binds before the braces.
 * @param {any} rule
 * @param {(clause: unknown) => boolean} waits whether a clause waits for
 *   the value of a constant
 * @param {Iterable<RuleClause>} [clauses]
 * @returns {string | null}
 */
export function itemCaptureProblem(rule, waits, clauses = ruleClauses(rule)) {
  const places = rule.alternatives.map((/** @type {any} */ alternative) => itemCaptures(alternative.expr));
  /** @type {Set<string>} */
  const itemNames = new Set(places.flatMap((/** @type {Map<string, {braces: any, outer: any}>} */ place) => [...place.keys()]));
  if (itemNames.size === 0) return null;
  /** @type {Map<any, unknown[][]>} */
  const sequences = new Map();
  /** @type {Map<any, string[][]>} */
  const helperSequences = new Map();
  for (const { kind, clause, names, alternative: source } of clauses) {
    if (kind !== "condition") {
      // In format 50, a term reads the captures of its own alternative.
      const own = source && bridgeBuild() ? places[rule.alternatives.indexOf(source)] : itemNames;
      const item = names.find((name) => own.has(name));
      if (item !== undefined) return `${kind} of ${rule.name} names $${item}, an item capture, which only a condition reads`;
      continue;
    }
    const condition = clause;
    const mentioned = [...new Set(names)];
    // A lowered condition of format 50 runs only on the alternatives of its owner.
    const owned = rule.alternatives.map((/** @type {any} */ alternative) => ownsCondition(condition, alternative));
    const inside = mentioned.filter((name) => places.some((/** @type {Map<string, any>} */ place, /** @type {number} */ index) => owned[index] && place.has(name)));
    if (inside.length === 0) continue;
    if (mentioned.includes("")) return `a condition of ${rule.name} reads $${inside[0]}, an item capture, together with $, which is not complete at each item`;
    const prepared = waits(condition) ? null : prepareClause(condition);
    let applies = prepared === null;
    for (const [index, alternative] of rule.alternatives.entries()) {
      if (!owned[index]) continue;
      const place = places[index];
      const here = inside.filter((name) => place.has(name));
      if (here.length === 0) {
        // The condition reads no item capture of this alternative, so
        // here it is an ordinary condition of the alternative's
        // productions.
        if (!applies) applies = ordinaryApplies(prepared, alternative);
        continue;
      }
      const first = /** @type {{braces: any, outer: any}} */ (place.get(here[0]));
      const other = here.find((name) => /** @type {{braces: any}} */ (place.get(name)).braces !== first.braces);
      if (other !== undefined) return `a condition of ${rule.name} reads $${here[0]} and $${other}, item captures of two pairs of braces`;
      const outer = mentioned.filter((name) => !place.has(name));
      let listed = sequences.get(alternative);
      if (!listed) sequences.set(alternative, (listed = bracesSequences(alternative.expr)));
      let helper = helperSequences.get(first.braces);
      if (!helper) helperSequences.set(first.braces, (helper = braceHelperSequences(first.braces)));
      for (const sequence of listed) {
        const at = sequence.indexOf(first.outer);
        if (at === -1) continue;
        const late = outer.find((name) => sequence.indexOf(name) > at);
        if (late !== undefined) return `a condition of ${rule.name} reads $${late} with the item capture $${here[0]}, but a production binds $${late} after the braces`;
        if (applies) continue;
        // The frame holds the captures bound before the braces (engine §4).
        const before = /** @type {string[]} */ (sequence.slice(0, at).filter((name) => typeof name === "string"));
        for (const items of helper) {
          /** @type {Map<string, number>} */
          const captures = new Map([["", -1]]);
          before.forEach((name) => captures.set(name, -1));
          items.forEach((name, position) => captures.set(name, position));
          const has = (/** @type {string} */ name) => captures.has(name);
          const simple = simplifyFor(/** @type {any} */ (prepared), has, captures);
          if ((applies = simple !== DOM_TRUE && capturesUsed(simple).every(has))) break;
        }
      }
    }
    // A format 50 clause that no unit admits runs nowhere (docs/engine.md,
    // "3.6 Clauses"), which the audit notes.
    if (!applies && !bridgeBuild()) return `a condition of ${rule.name} applies to no production`;
  }
  return null;
}

/**
 * The capture sequences of the productions of a flat list's helper: each
 * item, and each separator followed by an item (engine §3.2).
 * @param {any} braces
 * @returns {string[][]}
 */
function braceHelperSequences(braces) {
  const items = captureSequences(braces.repeat);
  if (braces.separator === undefined) return items;
  const separators = captureSequences(braces.separator);
  return [...items, ...separators.flatMap((left) => items.map((right) => [...left, ...right]))];
}

/**
 * Whether a prepared condition applies to some production of an
 * alternative, as an ordinary condition (engine §3.6).
 * @param {any} prepared
 * @param {any} alternative
 * @returns {boolean}
 */
function ordinaryApplies(prepared, alternative) {
  return alternativeCaptures(alternative).some((captures) => {
    const has = (/** @type {string} */ name) => captures.has(name);
    const simple = simplifyFor(prepared, has, captures);
    return simple !== DOM_TRUE && capturesUsed(simple).every(has);
  });
}

/**
 * The captures of each production of an alternative, name to its place in
 * the order that the production reads them, with `$` at -1 (engine §3.5).
 * @param {any} alternative
 * @returns {Map<string, number>[]}
 */
export function alternativeCaptures(alternative) {
  return captureSequences(alternative.expr).map((sequence) => {
    /** @type {Map<string, number>} */
    const captures = new Map([["", -1]]);
    sequence.forEach((name, index) => captures.set(name, index));
    return captures;
  });
}

/**
 * A sequence of capture names, as a node of a trie of all the sequences
 * of one expression: one node for each distinct sequence, which shares its
 * prefix with the sequences it extends.
 * @typedef {{parent: CaptureNode | null, name: string, length: number, children: Map<string, CaptureNode> | null}} CaptureNode
 */

/**
 * The distinct sequences of captures that the productions of an expression
 * read, each in the order read (engine §3.2, §3.5): a choice gives each
 * branch's, an `&` each subsequence's, a plain optional none or its
 * content's, and braces and an elidable optional none. Productions that
 * read the same names in the same order are one sequence. Gates do not
 * matter, since they drop whole alternatives.
 *
 * The sequences are nodes of a trie, so that extending one by a capture
 * costs one step and two equal sequences are one node. A copy of each
 * growing prefix would cost the square of a sequence's length.
 * @param {any} expr
 * @returns {string[][]}
 */
export function captureSequences(expr) {
  /** @type {CaptureNode} */
  const root = { parent: null, name: "", length: 0, children: null };
  /** @type {(node: CaptureNode, name: string) => CaptureNode} */
  const extended = (node, name) => {
    if (hooks.work) countWork(hooks.work, "lowering");
    const children = node.children ?? (node.children = new Map());
    let child = children.get(name);
    if (!child) children.set(name, (child = { parent: node, name, length: node.length + 1, children: null }));
    return child;
  };
  /** @type {(node: CaptureNode) => string[]} */
  const names = (node) => {
    const list = new Array(node.length);
    for (let at = node; at.parent !== null; at = at.parent) {
      if (hooks.work) countWork(hooks.work, "lowering");
      list[at.length - 1] = at.name;
    }
    return list;
  };
  /** @type {(lists: CaptureNode[]) => CaptureNode[]} */
  const distinct = (lists) => (lists.length < 2 ? lists : [...new Set(lists)]);
  /** @type {(left: CaptureNode[], right: CaptureNode[]) => CaptureNode[]} */
  const product = (left, right) => {
    /** @type {CaptureNode[]} */
    const result = [];
    const suffixes = right.map(names);
    for (const a of left) {
      for (const suffix of suffixes) {
        let node = a;
        for (const name of suffix) node = extended(node, name);
        result.push(node);
      }
    }
    return distinct(result);
  };
  /** @type {(node: any) => Generator<Step, CaptureNode[], any>} */
  const visit = function* (node) {
    if (!isDomObject(node)) return [root];
    if (typeof node.capture === "string") return [extended(root, node.capture)];
    if (Array.isArray(node.seq)) {
      /** @type {CaptureNode[]} */
      let sequences = [root];
      for (const item of node.seq) sequences = product(sequences, yield visit(item));
      return sequences;
    }
    if (Array.isArray(node.choice) || Array.isArray(node.ranked)) {
      /** @type {CaptureNode[]} */
      const all = [];
      for (const item of /** @type {unknown[]} */ (node.choice ?? node.ranked)) for (const sequence of yield visit(item)) all.push(sequence);
      return distinct(all);
    }
    if (Array.isArray(node.and)) {
      /** @type {CaptureNode[][]} */
      const parts = [];
      for (const item of node.and) parts.push(yield visit(item));
      /** @type {CaptureNode[]} */
      const result = [];
      for (let mask = 1; mask < 1 << parts.length; mask++) {
        /** @type {CaptureNode[]} */
        let sequences = [root];
        parts.forEach((part, index) => {
          if (mask & (1 << index)) sequences = product(sequences, part);
        });
        for (const sequence of sequences) result.push(sequence);
      }
      return distinct(result);
    }
    if ("optional" in node) {
      if (node.elidable === true && !/** @type {any} */ (node.optional)?.capture) return [root];
      /** @type {CaptureNode[]} */
      const all = [root];
      for (const sequence of yield visit(node.optional)) all.push(sequence);
      return distinct(all);
    }
    return [root];
  };
  return run(visit(expr)).map(names);
}

/**
 * The captures that some production of an expression reads after a
 * capture of the same name (engine §3.5, §9), found from the structure
 * alone: two captures are read by one production exactly when they stand
 * in different items of one sequence or one &, since each item is read in
 * any of its expansions. So no production is listed. A choice's branches
 * never meet. Braces isolate item captures. An elidable optional exports only its terminator capture.
 * @param {any} expr
 * @returns {{capture: string}[]}
 */
export function duplicateCaptures(expr) {
  /** @type {Set<{capture: string}>} */
  const duplicates = new Set();
  // Each node gives its captures by name, and their number, gathered after
  // its children, with an explicit stack, since the depth of a DOM is
  // bounded only by its check. An item of a sequence or an & meets the
  // items before it: the side with fewer captures is looked up in the
  // other, and the two are then joined, the smaller into the larger, so a
  // capture moves a number of times that grows with the logarithm of their
  // count, not with the depth of the expression. A name keeps its place
  // once its captures are marked, but its list of captures not yet marked
  // is emptied, so that a capture is marked once and not again at each
  // level above it.
  /** @typedef {{names: Map<string, {capture: string}[]>, size: number}} Found */
  /** @type {{node: any, index: number, parts: Found[]}[]} */
  const stack = [{ node: expr, index: 0, parts: [] }];
  /** @type {(node: any) => any[]} */
  const children = (node) => {
    if (!isDomObject(node) || typeof node.capture === "string") return [];
    if (Array.isArray(node.seq)) return node.seq;
    if (Array.isArray(node.choice)) return node.choice;
    if (Array.isArray(node.ranked)) return node.ranked;
    if (Array.isArray(node.and)) return node.and;
    if ("optional" in node && node.elidable !== true) return [node.optional];
    return [];
  };
  for (;;) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const frame = stack[stack.length - 1];
    const node = frame.node;
    const list = children(node);
    if (frame.index < list.length) {
      stack.push({ node: list[frame.index++], index: 0, parts: [] });
      continue;
    }
    /** @type {Found} */
    let joined = { names: new Map(), size: 0 };
    if (isDomObject(node) && typeof node.capture === "string") {
      joined = { names: new Map([[node.capture, [/** @type {{capture: string}} */ (node)]]]), size: 1 };
    } else {
      const meets = isDomObject(node) && (Array.isArray(node.seq) || Array.isArray(node.and));
      frame.parts.forEach((part, index) => {
        if (index === 0) {
          joined = part;
          return;
        }
        if (meets) {
          if (joined.size <= part.size) {
            for (const name of joined.names.keys()) {
              if (hooks.work) countWork(hooks.work, "walkSteps");
              const captures = part.names.get(name);
              if (!captures) continue;
              for (const capture of captures) {
                if (hooks.work) countWork(hooks.work, "walkSteps");
                duplicates.add(capture);
              }
              part.names.set(name, []);
            }
          } else {
            for (const [name, captures] of part.names) {
              if (hooks.work) countWork(hooks.work, "walkSteps");
              if (!joined.names.has(name)) continue;
              for (const capture of captures) {
                if (hooks.work) countWork(hooks.work, "walkSteps");
                duplicates.add(capture);
              }
              part.names.set(name, []);
            }
          }
        }
        let [large, small] = joined.size >= part.size ? [joined, part] : [part, joined];
        for (const [name, captures] of small.names) {
          if (hooks.work) countWork(hooks.work, "walkSteps");
          const found = large.names.get(name);
          if (!found) {
            large.names.set(name, captures);
            continue;
          }
          for (const capture of captures) {
            if (hooks.work) countWork(hooks.work, "walkSteps");
            found.push(capture);
          }
        }
        large.size += small.size;
        joined = large;
      });
    }
    stack.pop();
    if (stack.length === 0) break;
    stack[stack.length - 1].parts.push(joined);
  }
  return [...duplicates];
}

/**
 * The terminal at the head of an elidable optional's expression, or null
 * when the expression has no such head (engine §3.8, §9): a `ref` whose
 * name begins with a capital, or a declared parameter before expansion.
 * Only `=`, `≠`, and `tags` tests unwrap, after selecting the first `seq` item.
 * @param {any} expr
 * @returns {any}
 */
export function elidableHead(expr) {
  const head = isDomObject(expr) && typeof expr.capture === "string" ? expr.expr : isDomObject(expr) && Array.isArray(expr.seq) ? expr.seq[0] : expr;
  if (!isDomObject(head)) return null;
  /** @type {(node: any) => boolean} */
  const isTerminal = (node) => isDomObject(node) && (typeof node.param === "string" || Object.keys(node).length === 1 && typeof node.ref === "string" && /^(?!.*--)[A-Z][A-Za-z0-9_-]*$/.test(node.ref));
  if (isTerminal(head)) return head;
  /** @type {any} */
  let base = head;
  while (isDomObject(base) && typeof base.test === "string" && TEST_OPS.has(base.test)) base = base.expr;
  if (isTerminal(base)) return head;
  return null;
}

/** @type {WeakMap<object,{kind:"independent"|"recipe-capture"|"empty-emission",problem:string}>} */
const deferredDefinitionProblems = new WeakMap();
/** @param {object} rule */
export const deferredRecipeProblem = rule => {
  const issue = deferredDefinitionProblems.get(rule);
  return issue?.kind === "recipe-capture" ? issue.problem : undefined;
};
/** @param {object} rule @returns {string | undefined} */
export const deferredEmissionProblem = rule => {
  const issue = deferredDefinitionProblems.get(rule);
  return issue?.kind === "empty-emission" ? issue.problem : undefined;
};

/** @param {any} rule @returns {boolean} */
function ruleHasRanked(rule) {
  const pending = rule.alternatives.map((/** @type {any} */ alternative) => alternative.expr);
  while (pending.length) {
    const expr = pending.pop();
    if (!expr || typeof expr !== 'object') continue;
    if ('ranked' in expr) return true;
    for (const child of expressionChildren(expr)) pending.push(child);
  }
  return false;
}

/** @typedef {{count:number, names:any, key:any, mask?:number, present?:Set<string>}} CaptureWitness */
/** @param {any} tree @returns {any[]} */
function witnessList(tree) {
  const out=[], pending=[tree];
  while(pending.length) {
    const part=pending.pop();
    if(Array.isArray(part)) { pending.push(part[1]); pending.push(part[0]); }
    else if(part!==null && part!==undefined) out.push(part);
  }
  return out;
}
/** @param {CaptureWitness} a @param {CaptureWitness} b @returns {number} */
function witnessOrder(a,b) {
  const x=[a.key],y=[b.key];
  while(x.length && y.length) {
    const u=x[x.length-1],v=y[y.length-1];
    if(u===null || u===undefined) {x.pop();continue;}
    if(v===null || v===undefined) {y.pop();continue;}
    if(u===v) {x.pop();y.pop();continue;}
    if(Array.isArray(u)) {x.pop();x.push(u[1]);x.push(u[0]);continue;}
    if(Array.isArray(v)) {y.pop();y.push(v[1]);y.push(v[0]);continue;}
    return u-v;
  }
  return x.some(v=>v!==null&&v!==undefined)?1:y.some(v=>v!==null&&v!==undefined)?-1:0;
}
/** One bounded-state walk, with no product of production capture lists.
 * @param {any} expr @param {Set<string>} required @param {Set<string>} forbidden
 * @param {string[]} [order] @returns {CaptureWitness|null} */
function captureWitness(expr,required,forbidden,order=[]) {
  if(forbidden.has('') || [...required].some(name=>forbidden.has(name))) return null;
  required=new Set([...required].filter(name=>name!==''));
  const empty=()=>({count:0,names:null,key:null});
  const pick=(/** @type {Map<number,CaptureWitness>} */ into,/** @type {number} */ state,/** @type {CaptureWitness} */ candidate)=>{
    const old=into.get(state);
    if(!old || candidate.count>old.count || candidate.count===old.count && witnessOrder(candidate,old)<0) into.set(state,candidate);
  };
  const join=(/** @type {Map<number,CaptureWitness>} */ left,/** @type {Map<number,CaptureWitness>} */ right)=>{
    const out=new Map();
    for(const [a,x] of left) for(const [b,y] of right) {
      if(a&b || a&2 && b&1) continue;
      pick(out,a|b,{count:x.count+y.count,names:[x.names,y.names],key:[x.key,y.key]});
    }
    return out;
  };
  /** @param {any} node @returns {Generator<any,Map<number,CaptureWitness>,any>} */
  function* visit(node) {
    if(hooks.work) countWork(hooks.work,'clauses');
    if(node.capture!==undefined) return forbidden.has(node.capture) ? new Map() : new Map([[order[0]===node.capture?1:order[1]===node.capture?2:0,{count:+required.has(node.capture),names:node.capture,key:null}]]);
    const children=node.seq??node.choice??node.ranked??node.and;
    if(children) {
      let all=new Map([[0,empty()]]);
      if(node.choice || node.ranked) {
        all.clear();
        for(let i=0;i<children.length;i++) for(const [state,w] of yield visit(children[i])) pick(all,state,{...w,key:[i,w.key]});
      } else if(node.and) {
        // States include the selected mask, but keep only its earliest value.
        let selected=new Map();
        for(let i=0;i<children.length;i++) {
          const part=yield visit(children[i]);
          const next=new Map(selected);
          for(const [state,w] of part) pick(next,state,{...w,key:[1<<i,w.key],mask:1<<i});
          for(const [a,x] of selected) for(const [b,y] of part) {
            if(a&b || a&2 && b&1) continue;
            const mask=(x.mask??0)|(1<<i);
            // Remove the old mask before joining child keys.
            pick(next,a|b,{count:x.count+y.count,names:[x.names,y.names],key:[mask,[x.key[1],y.key]],mask});
          }
          selected=next;
        }
        all=selected;
      } else for(const child of children) all=join(all,yield visit(child));
      return all;
    }
    if(node.optional && (!node.elidable || node.optional.capture)) {
      const out=new Map([[0,{...empty(),key:0}]]);
      for(const [state,w] of yield visit(node.optional)) pick(out,state,{...w,key:[1,w.key]});
      return out;
    }
    if(node.test) return yield visit(node.expr);
    return new Map([[0,empty()]]);
  }
  const result=run(visit(expr)).get(order.length?3:0);
  if(result?.count!==required.size) return null;
  result.present=new Set(['',...witnessList(result.names)]);
  return result;
}
/** @param {any} expr @returns {boolean} */
function variableCaptures(expr) {
  /** @type {any[][]} */ const pending=[[expr,false]];
  /** @type {{has:boolean,variable:boolean}[]} */ const done=[];
  while(pending.length) {
    const [node,ready]=/** @type {any[]} */ (pending.pop());
    const children=node.seq??node.choice??node.ranked??node.and??(node.optional&&(!node.elidable||node.optional.capture)?[node.optional]:node.test?[node.expr]:[]);
    if(!ready) { pending.push([node,true]); for(let i=children.length-1;i>=0;i--) pending.push([children[i],false]); continue; }
    const parts=done.splice(done.length-children.length,children.length);
    /** @type {boolean} */ const has=node.capture!==undefined || parts.some(x=>x.has);
    const variable=parts.some(x=>x.variable) || has && !!(node.optional || children.length>1 && (node.choice||node.ranked||node.and));
    done.push({has,variable});
  }
  return !!done[0].variable;
}
/** @param {any} expr @returns {Map<string,number>[] | null} */
function independentCaptureChoices(expr) {
  const branches = [expr], seen = new Set();
  /** @type {Map<string,number>[]} */
  const lists = [];
  while (branches.length) {
    const branch = branches.pop();
    if (branch.choice || branch.ranked) {
      const parts = branch.choice ?? branch.ranked;
      for (let i = parts.length - 1; i >= 0; i--) branches.push(parts[i]);
      continue;
    }
    if (branch.test) { branches.push(branch.expr); continue; }
    if (variableCaptures(branch)) return null;
    const caps = new Map([["", -1]]), pending = [branch];
    while (pending.length) {
      const node = pending.pop();
      if (node.capture !== undefined) caps.set(node.capture, caps.size - 1);
      else if (node.seq) for (let i = node.seq.length - 1; i >= 0; i--) pending.push(node.seq[i]);
      else if (node.choice || node.ranked || node.and) pending.push((node.choice ?? node.ranked ?? node.and)[0]);
      else if (node.test) pending.push(node.expr);
    }
    const key = JSON.stringify([...caps.keys()]);
    if (!seen.has(key)) { seen.add(key); lists.push(caps); }
  }
  return lists;
}

/** Fixed clause parts keep the same reduction across guard assignments.
 * @param {any} value @returns {WeakMap<object,any>} */
function fixedClauseParts(value) {
  const fixed = new WeakMap(), free = new WeakMap();
  const pending = [[value, false]];
  while (pending.length) {
    const [node, ready] = /** @type {[any,boolean]} */ (pending.pop());
    if (!node || typeof node !== "object" || free.has(node)) continue;
    const children = clauseChildren(node);
    if (!ready) {
      pending.push([node,true]);
      for (const child of children) pending.push([child,false]);
    } else {
      const stable = (typeof node.captured !== "string" || node.captured === "") && node.listed === undefined && children.every(child => !child || typeof child !== "object" || free.get(child) !== false);
      free.set(node,stable);
      if (stable) fixed.set(node,null);
    }
  }
  return fixed;
}

/** @param {any} rule @param {any} alternative @returns {Map<string,number>[]} */
export function validationCaptures(rule,alternative) {
  const lists = independentCaptureChoices(alternative.expr);
  if (lists !== null) return lists;
  /** @type {CaptureWitness[]} */ const witnesses=[];
  const ask=(/** @type {Iterable<string>} */ required=[],/** @type {Iterable<string>} */ forbidden=[],/** @type {string[]} */ order=[])=>{
    const found=captureWitness(alternative.expr,new Set(required),new Set(forbidden),order);
    if(found) witnesses.push(found);
  };
  const initial=captureWitness(alternative.expr,new Set(),new Set(),[]);
  if(initial) witnesses.push(initial);
  const items=rule.emit?.items??[];
  const mentioned=[rule.tags,rule.value,rule.image,rule.error,rule.warning,...rule.conditions,...rule.alternatives.flatMap((/** @type {any} */ a)=>[a.tags,a.value,a.image]),...items];
  for(const clause of mentioned) for(const name of capturesMentioned(clause)) ask([name]);
  for(const item of items) if(item.capture!==undefined) for(const name of [item.capture,...attachmentsOf(item)]) ask([name]);
  const clause=(/** @type {any} */ value,/** @type {boolean} */ condition,/** @type {string[]} */ carrier=[])=>{
    if(value===undefined || constantsIn(value).some(ref=>!('value' in ref))) return;
    if(!condition && value.union) { for(const part of value.union) clause(part,false,carrier); return; }
    const fixed=fixedClauseParts(value);
    const branch=(/** @type {any} */ part,/** @type {string[]} */ yes,/** @type {string[]} */ no,/** @type {CaptureWitness} */ witness)=>{
      const [simple,guard]=run(simplifying(part,name=>name===''||yes.includes(name)?true:no.includes(name)?false:undefined,fixed));
      if(simple===DOM_TRUE) return;
      const extend=(/** @type {string[]} */ required,/** @type {string[]} */ forbidden)=>{
        const names=/** @type {Set<string>} */ (witness.present);
        return required.every(name=>names.has(name)) && forbidden.every(name=>!names.has(name))
          ? witness : captureWitness(alternative.expr,new Set(required),new Set(forbidden),[]);
      };
      if(guard!==undefined) {
        const absent=[...no,guard], present=[...yes,guard];
        const without=extend(yes,absent);
        if(without) branch(simple,yes,absent,without);
        const withGuard=extend(present,no);
        if(withGuard) branch(simple,present,no,withGuard);
        return;
      }
      const used=capturesUsed(simple);
      if(condition) {
        const found=extend([...carrier,...yes,...used],no);
        if(found) witnesses.push(found);
      } else for(const name of used) {
        const found=extend([...carrier,...yes],[...no,name]);
        if(found) witnesses.push(found);
      }
    };
    if(initial) branch(value,[],[],initial);
  };
  for(const c of rule.conditions) clause(c,true);
  for(const t of [rule.tags,alternative.tags]) clause(t,false);
  for(const t of [alternative.value??rule.value,alternative.image??rule.image??alternative.value??rule.value,rule.error,rule.warning]) if(t) for(const name of capturesUsed(t)) ask([],[name]);
  if(items.length && !items.some((/** @type {any} */ item)=>item.insert || item.capture==='')) ask([],items.map((/** @type {any} */ item)=>item.capture));
  const written=[];
  for(const item of items) {
    const carrier=item.capture===undefined?[]:[item.capture];
    if(item.capture!==undefined) for(const name of attachmentsOf(item)) ask([name],[item.capture]);
    for(const recipe of [item.value,item.image]) if(recipe) for(const name of capturesUsed(recipe)) ask(carrier,[name]);
    clause(item.tags,false,carrier);
    if(item.capture) for(const name of [...(item.before??[]),item.capture,...(item.after??[])]) written.push({name,carrier:item.capture});
    if(item.capture!==undefined) ask([],[item.capture]);
  }
  for(let i=0;i<written.length;i++) for(let j=i+1;j<written.length;j++) if(written[i].name!==written[j].name) ask([written[i].name,written[i].carrier,written[j].name,written[j].carrier],[],[written[j].name,written[i].name]);
  witnesses.sort(witnessOrder);
  const seen=new Set();
  return witnesses.map(w=>new Map([['',-1],...witnessList(w.names).map((name,i)=>/** @type {[string,number]} */ ([name,i]))])).filter(caps=>{const key=JSON.stringify([...caps]); if(seen.has(key)) return false; seen.add(key); return true;});
}

/**
 * Why a definition, a rule's alternatives with its own clauses, cannot be
 * read (engine §9), or null. The DOM's shape must already be checked. The
 * checks that simplification decides skip a clause that holds a constant
 * without its value.
 * @param {any} rule
 * @param {boolean} [deferEmission] slot checks precede absent-carrier pruning
 * @param {any[]} [templateConditions] per condition, its form as its
 *   template writes it, where it held a parameter (engine §3.6)
 * @returns {string | null}
 */
export function definitionProblem(rule, deferEmission = false, templateConditions = undefined) {
  if (rule.error && rule.warning || rule.params && (rule.error || rule.warning)) return "a definition accepts one diagnostic, and a template accepts none";
  if (rule.suppressWarnings !== undefined && (!Array.isArray(rule.suppressWarnings) || !rule.suppressWarnings.length || !(rule.suppressWarnings.length === 1 && rule.suppressWarnings[0] === "_") && !rule.suppressWarnings.every((/** @type {any} */ code) => typeof code === "string" && FEATURE_NAME.test(code)))) return "a malformed warning suppression";
  deferredDefinitionProblems.delete(rule);
  const defer = deferEmission && ruleHasRanked(rule);
  for (const issue of definitionIssues(rule, templateConditions)) {
    if (defer && (issue.kind === "recipe-capture" || issue.kind === "empty-emission")) {
      const previous = deferredDefinitionProblems.get(rule);
      if (!previous || previous.kind === "empty-emission" && issue.kind === "recipe-capture") deferredDefinitionProblems.set(rule, issue);
    } else return issue.problem;
  }
  return null;
}

/** @param {any} rule @param {any[]} [templateConditions] @returns {Generator<{kind:"independent"|"recipe-capture"|"empty-emission",problem:string}, void, unknown>} */
function* definitionIssues(rule, templateConditions = undefined) {
  // A constant is its value in simplification (engine §3.6). A clause that
  // holds a constant without one waits for the loader, which checks the
  // definition again once the constants have their values (engine §9).
  // Each clause is looked at once, since the checks below ask again for
  // every production.
  /** @type {Map<unknown, boolean>} */
  const waiting = new Map();
  const waits = (/** @type {unknown} */ clause) => {
    let known = waiting.get(clause);
    if (known === undefined) waiting.set(clause, (known = hasUnresolved(clause) || constantsIn(clause).some((reference) => !("value" in reference))));
    return known;
  };
  // A definition with no clause has nothing to check about its captures,
  // and its productions, whose number can be exponential, are not listed.
  if (rule.tags === undefined && rule.conditions.length === 0 && rule.emit === undefined &&
      rule.alternatives.every((/** @type {any} */ alternative) => alternative.tags === undefined && alternative.value === undefined && alternative.image === undefined) && rule.value === undefined && rule.image === undefined && rule.error === undefined && rule.warning === undefined) return;
  // Each production of each alternative, with the captures it reads
  // (engine §3.5, §9); productions that read the same captures in the same
  // order are one.
  const productions = rule.alternatives.flatMap((/** @type {any} */ alternative) => validationCaptures(rule,alternative).map((captures) => ({ captures, alternative })));
  const alternatives = productions.map((/** @type {{captures: Map<string, number>}} */ production) => production.captures);
  // The names some production captures, and those every one does, found
  // once rather than by a scan of the productions for each name.
  // The productions that capture each name, in order, which also gives
  // the names some production captures.
  /** @type {Map<string, number[]>} */
  const capturing = new Map();
  alternatives.forEach((/** @type {Map<string, number>} */ captures, /** @type {number} */ index) => {
    for (const name of captures.keys()) {
      if (hooks.work) countWork(hooks.work, "clauses");
      const list = capturing.get(name);
      if (list) list.push(index);
      else capturing.set(name, [index]);
    }
  });
  /** @type {Set<string>} */
  const everywhere = new Set(alternatives.length ? alternatives[0].keys() : []);
  for (const captures of alternatives) {
    for (const name of everywhere) {
      if (hooks.work) countWork(hooks.work, "clauses");
      if (!captures.has(name)) everywhere.delete(name);
    }
  }
  const itemNames = new Set(rule.alternatives.flatMap((/** @type {any} */ alternative) => [...itemCaptures(alternative.expr).keys()]));
  const anyHas = (/** @type {string} */ name) => capturing.has(name) || itemNames.has(name);
  const items = rule.emit ? rule.emit.items : [];
  const clauses = [...ruleClauses(rule)];
  for (const { names } of clauses) for (const name of names) {
    if (!anyHas(name)) yield {kind:"independent", problem:`$${name} is captured by no alternative of ${rule.name}`};
  }
  if (itemNames.size > 0) {
    const problem = itemCaptureProblem(rule, waits, clauses);
    if (problem) yield {kind:"independent", problem};
  }
  // A bare empty set in a Boolean position has no kind, so it is an
  // error wherever it stands: in a condition, or in the guard of a
  // guarded term in a tag clause (engine §10).
  for (const { clause } of clauses) {
    if (hasBareEmptySet(clause)) yield {kind:"independent", problem:`a condition of ${rule.name} is the empty set`};
  }
  for (const [conditionIndex, condition] of rule.conditions.entries()) {
    if (hasBareEmptySet(condition)) { yield {kind:"independent", problem:`a condition of ${rule.name} is the empty set`}; continue; }
    if (waits(condition)) continue;
    // An item condition applies to the productions of its braces' helper
    // (engine §3.6), which itemCaptureProblem checks.
    if (itemNames.size > 0 && capturesMentioned(condition).some((name) => itemNames.has(name))) continue;
    const prepared = prepareClause(condition);
    const applies = (/** @type {number} */ index) => {
      if (hooks.work) countWork(hooks.work, "clauses");
      const captures = alternatives[index];
      const has = openLists((/** @type {string} */ name) => captures.has(name));
      let simple = simplifyFor(prepared, has, captures);
      const template = templateConditions?.[conditionIndex];
      if (simple === DOM_TRUE && template !== undefined) {
        // The closed-set rule reads the condition as its template
        // writes it (engine §3.6): a parameter is never closed, and
        // every other part keeps the rule. So the truth is asked of
        // the template's form, where a parameter never reduces.
        const open = simplify(template, has);
        if (open !== DOM_TRUE) simple = open;
      }
      return simple !== DOM_TRUE && capturesUsed(simple).every((name) => captures.has(name));
    };
    // A condition made only of guarded parts is true for a production
    // that has none of their captures, so only those that have one can
    // apply. A condition the same for every production applies only where
    // each capture it uses is present, so only the productions with the
    // first of them can.
    /** @type {Iterable<string> | null} */
    let candidates = null;
    const guarded = prepared.guards.size > 0 || prepared.join === "all";
    if (prepared.fixed.length === 0 && guarded && (prepared.join === "all" || prepared.join === "any" || (prepared.join === null && prepared.absent === DOM_TRUE))) {
      candidates = prepared.guards.keys();
    } else if (prepared.join === null ? prepared.guards.size === 0 && prepared.values[0] !== undefined : testsNoPresence(condition)) {
      // A condition that tests no presence anywhere, alone or joined, has
      // one value for every production.
      const value = prepared.join === null ? prepared.values[0] : simplify(condition, hasNone);
      let first = null;
      for (const used of capturesUsed(value)) if (used !== "" && (first === null || used < first)) first = used;
      if (first !== null) candidates = [first];
    }
    let found = false;
    if (candidates !== null) {
      for (const name of candidates) {
        for (const index of capturing.get(name) ?? []) {
          if ((found = applies(index))) break;
        }
        if (found) break;
      }
    } else {
      found = alternatives.some((/** @type {unknown} */ _, /** @type {number} */ index) => applies(index));
    }
    if (!found && !bridgeBuild()) yield {kind:"independent", problem:`a condition of ${rule.name} applies to no production`};
  }
  for (const { captures, alternative } of productions) {
    const has = (/** @type {string} */ name) => captures.has(name);
    for (const term of [rule.tags, alternative.tags]) {
      if (term === undefined || waits(term)) continue;
      const missing = capturesUsed(simplifyFor(prepareClause(term), has, captures)).find((name) => !has(name));
      if (missing !== undefined) yield {kind:"independent", problem:`a tag term of ${rule.name} uses $${missing}, which a production lacks; guard it with $${missing} ⟹`};
    }
    const effectiveTags=[rule.tags,alternative.tags].filter(term=>term!==undefined);
    if (effectiveTags.length && !effectiveTags.some(waits)) {
      const terms=effectiveTags.map(term=>simplifyFor(prepareClause(term),has,captures));
      try { guardedTagVariants(terms.length===1?terms[0]:{union:terms}); }
      catch(error) {yield {kind:"independent",problem:/** @type {Error} */ (error).message};}
    }
    const recipes = new Set([
      alternative.value ?? rule.value,
      alternative.image ?? rule.image ?? alternative.value ?? rule.value,
      rule.error, rule.warning,
    ]);
    for (const recipe of recipes) {
      if (recipe === undefined) continue;
      const missing = capturesUsed(recipe).find((name) => !has(name));
      if (missing !== undefined) {
        const problem = `a recipe of ${rule.name} uses $${missing}, which a production lacks`;
        yield {kind:"recipe-capture", problem};
      }
    }
    if (!rule.emit) continue;
    // The items this production keeps, found from an index of the items
    // by their carriers, not by a scan of every item.
    const present = presentItems(items, has, captures).map((index) => items[index]);
    if (items.length > 0 && present.length === 0) {
      const problem = `%emits of ${rule.name} leaves a production nothing to emit`;
      yield {kind:"empty-emission", problem};
    }
    // A production without an item's carrier lacks its attachments too
    // (engine §9). The first such item, in order, is found from the index
    // of attachments.
    const strayAt = strayAttachment(items, has, captures);
    if (strayAt !== -1) {
      const item = items[strayAt];
      const stray = attachmentsOf(item).find(has);
      yield {kind:"independent", problem:`%emits of ${rule.name} attaches $${stray} in a production without its carrier $${item.capture}`};
    }
    // The written order of the captures, attachments included, is the order
    // they stand in (engine §9).
    const written = present.flatMap((/** @type {any} */ item) => (item.capture ? [...(item.before ?? []), item.capture, ...(item.after ?? [])] : []));
    const positions = written.filter(has).map((/** @type {string} */ name) => /** @type {number} */ (captures.get(name)));
    if (positions.some((/** @type {number} */ position, /** @type {number} */ at) => at > 0 && position < positions[at - 1])) {
      yield {kind:"independent", problem:`%emits of ${rule.name} lists captures out of the order they stand in`};
    }
    for (const item of present) {
      for (const recipe of [item.value, item.image]) {
        if (recipe === undefined) continue;
        const missing = capturesUsed(recipe).find((name) => !has(name));
        if (missing !== undefined) {
          const problem = `an item recipe of ${rule.name} uses absent capture $${missing}`;
          yield {kind:"recipe-capture", problem};
        }
      }
      if (!item.tags || waits(item.tags)) continue;
      const missing = capturesUsed(simplifyFor(prepareClause(item.tags), has, captures)).find((name) => !has(name));
      if (missing !== undefined) yield {kind:"independent", problem:`a tag term of ${rule.name} uses $${missing}, which a production lacks; guard it with $${missing} ⟹`};
    }
  }
  // Each inserted tag's anchor is the next capture item, found in one
  // backward pass.
  /** @type {any[]} */
  const anchors = new Array(items.length);
  for (let index = items.length - 1, next = undefined; index >= 0; index--) {
    if (hooks.work) countWork(hooks.work, "clauses");
    anchors[index] = next;
    if (items[index].capture !== undefined) next = items[index];
  }
  /** @type {(name: string) => boolean} */
  const allHave = (name) => alternatives.length === 0 || everywhere.has(name);
  for (let index = 0; index < items.length; index++) {
    if (items[index].insert === undefined) continue;
    const next = anchors[index];
    if (next && next.capture !== "" && !allHave(next.capture)) {
      yield {kind:"independent", problem:`%emits of ${rule.name} inserts a tag before $${next.capture}, which a production lacks`};
    }
  }

}

/**
 * An emission item's attachment captures, before and after it, in order.
 * @param {any} item
 * @returns {string[]}
 */
export function attachmentsOf(item) {
  return [...(item.before ?? []), ...(item.after ?? [])];
}

// ---- Types (engine §10) -------------------------------------------------

/**
 * A term's type: a string, a set of strings, a tag set, a span, a set
 * whose kind nothing has given yet, such as `∅`, or, for a constant that
 * the reader cannot know, any type but a span (engine §9).
 * @typedef {"string" | "strings" | "tags" | "span" | "pattern" | "set" | "any" | "emitted" | "condition" | "forest"} TermType
 */

/**
 * The type of each constant, where the loader knows it (engine §2); the
 * reader knows none, and gives every constant the type `any`.
 * @typedef {(name: string) => TermType} ConstantTypes
 */

const SET_KINDS = new Set(["strings", "tags", "pattern", "set"]);
/** @type {Record<string, string>} */
const TYPE_NAMES = { forest: "a witness forest", string: "a string", strings: "a set of strings", tags: "a tag set", span: "a span", pattern: "a pattern", set: "a set", any: "a value", emitted: "an emitted pair", condition: "a condition" };
/** @type {ConstantTypes} */
const UNKNOWN_CONSTANTS = () => "any";


/**
 * The kind of sets joined by ∪, ∩ or ∖, or why they cannot be joined: each
 * is a set, and all whose kind is known have one kind. A constant whose
 * type is not known yet fits any set.
 * @param {TermType[]} types
 * @param {string} operator
 * @returns {{type: TermType} | {problem: string}}
 */
export function joinedType(types, operator) {
  if (types.includes("span")) return { problem: "a span is not a value: $x.tags is the tag set of $x" };
  const known = types.filter((type) => type !== "any").map(type => type === "string" ? "strings" : type);
  const bad = known.find((type) => !SET_KINDS.has(type));
  if (bad) return { problem: `${operator} joins sets, not ${TYPE_NAMES[bad]}` };
  const kinds = new Set(known.filter((type) => type !== "set"));
  if (kinds.size > 1) return { problem: `${operator} joins two sets of one kind, not different value types` };
  if (kinds.size) return { type: /** @type {TermType} */ ([...kinds][0]) };
  return { type: known.length < types.length ? "any" : "set" };
}

/**
 * Why a comparison's two sides do not fit its comparator, or null. A side
 * of type `any` fits, and the loader checks it again (engine §9).
 * @param {string} op
 * @param {TermType} left
 * @param {TermType} right
 * @returns {string | null}
 */
export function comparisonProblem(op, left, right) {
  if (op === "≅" || op === "≇") {
    if (left !== "span") return "a tree comparison requires a bare capture";
    return expectedProblem(right, "pattern");
  }
  if ((op === "⊆" || op === "⊈") && (left === "span" || right === "span")) return "a span cannot convert to a set";
  if ((op === "∈" || op === "∉") && right === "span") return "a span cannot convert to a set";
  if (left === "pattern" || right === "pattern") return `${op} cannot compare pattern values`;
  if (!["∈", "∉"].includes(op) && (left === "span" || right === "span") && (["strings", "tags", "set"].includes(left) || ["strings", "tags", "set"].includes(right))) return "a span cannot convert to a set";
  if (left === "span") left = "string";
  if (right === "span") right = "string";
  if (op === "∈" || op === "∉") {
    if (left !== "string" && left !== "any") return `${op} tests a string, not ${TYPE_NAMES[left]}, in a set of strings; ⊆ and ⊈ compare two sets`;
    if (right !== "string" && right !== "strings" && right !== "set" && right !== "any") return `${op} tests a string in a set of strings, not in ${TYPE_NAMES[right]}`;
    return null;
  }
  if (op === "⊆" || op === "⊈") {
    const joined = joinedType([left, right], op);
    if ("problem" in joined) return joined.problem;
    return joined.type === "set" ? `the kind of the sets that ${op} compares is not given` : null;
  }
  // = and ≠ compare two values of one type.
  if (left === "any" || right === "any") return null;
  if (left === "string" && right === "string") return null;
  const joined = joinedType([left, right], op);
  if ("problem" in joined) return joined.problem;
  return joined.type === "set" ? `the kind of the sets that ${op} compares is not given` : null;
}

/**
 * Why a term of type `type` cannot stand where `expected` is needed, or
 * null. A set of open kind takes the kind it is given, and a constant of
 * unknown type fits.
 * @param {TermType} type
 * @param {"string" | "tags" | "pattern"} expected
 * @returns {string | null}
 */
export function expectedProblem(type, expected) {
  if (type === expected || type === "any" || (type === "set" && (expected === "tags" || expected === "pattern"))) return null;
  if (type === "span" && expected === "string") return null;
  if (type === "span") return "a span cannot convert to this value type";
  return `${TYPE_NAMES[expected]} is needed here, not ${TYPE_NAMES[type]}`;
}

/**
 * A disagreement of types, and the smallest construct that holds it.
 * @typedef {{problem: string, node: any}} TypeFault
 */

/**
 * The type of a term, or why its parts do not agree (engine §10), with the
 * smallest construct whose parts disagree. The term's shape must already
 * be checked. `constants` gives the type of each constant.
 * @param {any} term
 * @param {ConstantTypes} [constants]
 * @returns {{type: TermType} | TypeFault}
 */
export function termType(term, constants = UNKNOWN_CONSTANTS) {
  return run(typing(term, constants));
}

/**
 * The types found, by the constants' types and the term or condition: a
 * reader asks the type of each term it reads and of the terms around it,
 * so each is found once, and a deep term costs no more than its size. A
 * DOM is never changed once read.
 * @type {WeakMap<ConstantTypes, WeakMap<object, any>>}
 */
const typesFound = new WeakMap();

/**
 * The memo of types for one way of typing constants.
 * @param {ConstantTypes} constants
 * @returns {WeakMap<object, any>}
 */
function typesFor(constants) {
  let found = typesFound.get(constants);
  if (!found) {
    found = new WeakMap();
    typesFound.set(constants, found);
  }
  return found;
}

/**
 * The steps of termType, run without the call stack.
 * @param {any} term
 * @param {ConstantTypes} constants
 * @returns {Generator<Step, {type: TermType} | TypeFault, any>}
 */
function* typing(term, constants) {
  const memo = typesFor(constants);
  if (memo.has(term)) return memo.get(term);
  const found = yield typingOnce(term, constants);
  memo.set(term, found);
  return found;
}

/**
 * The steps of the type of one term, whose parts are typed through the
 * memo.
 * @param {any} term
 * @param {ConstantTypes} constants
 * @returns {Generator<Step, {type: TermType} | TypeFault, any>}
 */
function* typingOnce(term, constants) {
  if (term.param) return {type:"any"};
  if (term.call) return {type:"any"};
  if ("pattern" in term) {
    const pending = [term.pattern];
    while (pending.length) {
      const n = pending.pop();
      if (n.constant) {
        const type = constants(n.constant);
        if (!["string","pattern","any"].includes(type)) return {problem:"a pattern atom requires a string or pattern constant",node:n};
        if(type==="pattern" && (n.exact || n.children)) return {problem:"a pattern-valued constant cannot carry node decorations",node:n};
      }
      if (n.literal || n.range) for (const operand of n.range ?? [n.literal]) {
        const found = yield typing(operand,constants);
        if ("problem" in found) return found;
        const problem = expectedProblem(found.type,"string");
        if (problem) return {problem,node:operand};
      }
      if (n.test) {
        let base = n.expr;
        while (base?.test) base = base.expr;
        if (base?.constant && !["string","any"].includes(constants(base.constant))) return {problem:"a tested pattern constant requires a string",node:base};
        const operands = n.test === "tags" ? n.requirements.map((/** @type {any} */ requirement) => requirement.value) : [n.value];
        for (const operand of operands) {
          const found = yield typing(operand,constants);
          if ("problem" in found) return found;
          const problem = expectedProblem(found.type,isSoundTest(n.test)?"string":"tags");
          if (problem) return {problem,node:operand};
        }
      }
      for (const child of patternParts(n)) pending.push(child);
    }
    return {type:"pattern"};
  }
  if (typeof term.string === "string") return { type: "string" };
  if (Array.isArray(term.concat)) {
    for (const part of term.concat) {
      const found = yield typing(part, constants);
      if ("problem" in found) return found;
      const wrong = !["string", "any"].includes(found.type) ? "++ requires string operands" : null;
      if (wrong) return { problem: wrong, node: term };
    }
    return { type: "string" };
  }
  if (typeof term.method === "string") {
    const receiver = yield typing(term.receiver, constants);
    if ("problem" in receiver) return receiver;
    const types = [];
    for (const arg of term.args) {
      if (arg.body || arg.rule || arg.classifier || arg.terminal || arg.integer) types.push("name");
      else {
        const found = yield typing(arg, constants);
        if ("problem" in found) return found;
        types.push(found.type);
      }
    }
    const nominal = TARGET_METHODS.has(term.method) || term.method === "tags" || term.method === "without-elision-except";
    const args = nominal ? term.args.map((/** @type {any} */ arg) => arg.param || arg.call ? {rule:"unresolved"} : arg) : term.args;
    const receiverType = receiver.type === "any" && hasUnresolved(term.receiver) ? "span" : receiver.type;
    const receiverNode = term.receiver.param || term.receiver.call ? {capture:""} : term.receiver;
    const problem = methodProblem(term.method, receiverNode, args, receiverType, types, true);
    return problem ? { problem, node: term } : { type: /** @type {TermType} */ (methodType(term.method)) };
  }
  if (typeof term.tag === "string") return { type: "tags" };
  if (term.emptySet === true) return { type: "set" };
  if (typeof term.capture === "string") return { type: "span" };
  if (typeof term.const === "string") return { type: constants(term.const) };
  for (const [key, operator] of [["union", "∪"], ["intersection", "∩"], ["difference", "∖"]]) {
    if (!Array.isArray(term[key])) continue;
    /** @type {TermType[]} */
    const types = [];
    for (const item of term[key]) {
      const found = /** @type {{type: TermType} | TypeFault} */ (yield typing(item, constants));
      if ("problem" in found) return found;
      types.push(found.type);
    }
    const joined = joinedType(types, operator);
    return "problem" in joined ? { problem: joined.problem, node: term } : joined;
  }
  if ("if" in term) {
    const fault = /** @type {TypeFault | null} */ (yield conditionTyping(term.if, constants));
    if (fault) return fault;
    const then = /** @type {{type: TermType} | TypeFault} */ (yield typing(term.then, constants));
    if ("problem" in then) return then;
    const joined = joinedType([then.type], "⟹");
    if ("problem" in joined) return {problem:joined.problem,node:term};
    return joined.type === "pattern" ? {problem:"a guarded term requires a tag set or string set",node:term} : joined;
  }
  return { problem: "a malformed term", node: term };
}

/**
 * Why a condition's terms do not agree in type, with the smallest
 * construct that disagrees, or null (engine §10).
 * @param {any} condition
 * @param {ConstantTypes} [constants]
 * @returns {TypeFault | null}
 */
export function conditionTypeFault(condition, constants = UNKNOWN_CONSTANTS) {
  return run(conditionTyping(condition, constants));
}

/**
 * The steps of conditionTypeFault, run without the call stack.
 * @param {any} condition
 * @param {ConstantTypes} constants
 * @returns {Generator<Step, TypeFault | null, any>}
 */
function* conditionTyping(condition, constants) {
  const memo = typesFor(constants);
  if (memo.has(condition)) return memo.get(condition);
  const found = yield conditionTypingOnce(condition, constants);
  memo.set(condition, found);
  return found;
}

/**
 * The steps of the type fault of one condition, whose parts are typed
 * through the memo.
 * @param {any} condition
 * @param {ConstantTypes} constants
 * @returns {Generator<Step, TypeFault | null, any>}
 */
function* conditionTypingOnce(condition, constants) {
  if (condition.method) {
    const found = yield typing(condition, constants);
    if ("problem" in found) return found;
    return ["condition","forest","tags","strings"].includes(found.type) ? null : { problem: "a condition requires a query method", node: condition };
  }
  if ("nonempty" in condition) {
    const found = yield typing(condition.nonempty, constants);
    if ("problem" in found) return found;
    return ["tags","strings","set","any"].includes(found.type) ? null : { problem: "a condition requires a set, a forest, or a query method", node: condition };
  }
  if (Array.isArray(condition.any) || Array.isArray(condition.all)) {
    for (const item of condition.any ?? condition.all) {
      const fault = yield conditionTyping(item, constants);
      if (fault) return fault;
    }
    return null;
  }
  if ("not" in condition) return yield conditionTyping(condition.not, constants);
  if ("if" in condition) return (yield conditionTyping(condition.if, constants)) || (yield conditionTyping(condition.then, constants));
  if (typeof condition.op === "string") {
    const left = /** @type {{type: TermType} | TypeFault} */ (yield typing(condition.left, constants));
    if ("problem" in left) return left;
    const right = /** @type {{type: TermType} | TypeFault} */ (yield typing(condition.right, constants));
    if ("problem" in right) return right;
    if ((condition.op === "≅" || condition.op === "≇") && typeof condition.right.capture === "string") {
      return condition.left.capture === condition.right.capture ? {problem:"a tree comparison cannot compare a capture with itself",node:condition} : null;
    }
    const problem = comparisonProblem(condition.op, left.type, right.type);
    return problem ? { problem, node: ["≅","≇"].includes(condition.op) ? condition.right : condition } : null;
  }
  return null;
}

/**
 * Why a condition's terms do not agree in type, or null (engine §10).
 * @param {any} condition
 * @returns {string | null}
 */
export function conditionTypeProblem(condition) {
  const fault = conditionTypeFault(condition);
  return fault ? fault.problem : null;
}

/**
 * Why a term that must be a tag set, a constituent's or an item's, is not
 * one, with the construct at fault, or null.
 * @param {any} term
 * @param {ConstantTypes} [constants]
 * @returns {TypeFault | null}
 */
function tagTermFault(term, constants) {
  const found = termType(term, constants);
  if ("problem" in found) return found;
  const problem = expectedProblem(found.type, "tags");
  return problem ? { problem, node: term } : null;
}

/**
 * Why a rule's terms and conditions do not agree in type, with the
 * construct at fault, or null.
 * @param {any} rule
 * @param {ConstantTypes} [constants]
 * @returns {TypeFault | null}
 */
export function ruleTypeFault(rule, constants) {
  const faults = [...ruleTypeFaults(rule, constants)];
  if (faults.length <= 1) return faults[0] ?? null;
  // The canonical clause order supplies positions absent from the DOM.
  const roots = [rule.tags, rule.value, rule.image,
    ...rule.alternatives.flatMap((/** @type {any} */ alt) => [alt.expr, alt.tags, alt.value, alt.image]),
    ...rule.conditions,
    ...(rule.emit?.items ?? []).flatMap((/** @type {any} */ item) => [item.tags, item.value, item.image])];
  const order = new Map();
  roots.forEach((root, index) => {
    const pending = [root];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object" || order.has(node)) continue;
      order.set(node, index);
      if (node.const || node.constant) continue;
      for (const child of Object.values(node)) pending.push(child);
    }
  });
  faults.sort((a,b) => order.get(a.node)-order.get(b.node));
  let first = null;
  let next = [Infinity, Infinity];
  let position = [Infinity, Infinity, 2];
  // A construct without a coordinate stands before the next positioned fault.
  for (let index = faults.length - 1; index >= 0; index--) {
    const fault = faults[index];
    const at = constantsIn(fault.node).map(reference => reference.at).sort((a,b) => a[0]-b[0] || a[1]-b[1])[0];
    if (at) next = at;
    const key = [...next, at ? 1 : 0];
    if (key[0] < position[0] || key[0] === position[0] && (key[1] < position[1] || key[1] === position[1] && key[2] <= position[2])) {
      first = fault; position = key;
    }
  }
  return first;
}

/** @param {any} rule @param {ConstantTypes} [constants] @returns {Generator<TypeFault>} */
function* ruleTypeFaults(rule, constants) {
  const recipes = [rule.value, rule.image, rule.error, rule.warning,
    ...rule.alternatives.flatMap((/** @type {any} */ alternative) => [alternative.value, alternative.image]),
    ...(rule.emit ? rule.emit.items.flatMap((/** @type {any} */ item) => [item.value, item.image]) : [])];
  for (const recipe of recipes) {
    if (recipe === undefined) continue;
    for (const atom of recipe.concat) {
      const found = termType(atom, constants);
      if ("problem" in found) { yield found; continue; }
      const problem = expectedProblem(found.type, "string");
      if (problem) yield { problem, node: atom };
    }
  }
  const tagTerms = [rule.tags, ...rule.alternatives.map((/** @type {any} */ alternative) => alternative.tags),
    ...(rule.emit ? rule.emit.items.map((/** @type {any} */ item) => item.tags) : [])];
  for (const term of tagTerms) {
    if (term === undefined) continue;
    const fault = tagTermFault(term, constants);
    if (fault) yield fault;
  }
  for (const condition of rule.conditions) {
    const fault = conditionTypeFault(condition, constants);
    if (fault) yield fault;
  }
  for (const alternative of rule.alternatives) {
    const pending = [alternative.expr];
    while (pending.length) {
      const expr = pending.pop();
      const operands = expr.literal ? [expr.literal] : expr.range ?? [];
      for (const operand of operands) {
        const found = termType(operand,constants);
        if ("problem" in found) { yield found; continue; }
        const problem = expectedProblem(found.type,"string");
        if (problem) yield {problem,node:operand};
      }
      for (const key of ["seq","choice","ranked","and"]) if (expr[key]) for (let i = expr[key].length - 1; i >= 0; i--) pending.push(expr[key][i]);
      for (const key of ["expr","splice","separator","repeat","optional"]) if (expr[key]) pending.push(expr[key]);
    }
  }
  // A test's value is a string for a value test and a tag set for a tag
  // test (engine §9, §10).
  for (const alternative of rule.alternatives) {
    for (const test of testsIn(alternative.expr)) {
      const operands = test.test === "tags" ? /** @type {any} */ (test).requirements.map((/** @type {any} */ requirement) => requirement.value) : [test.value];
      for (const value of operands) {
        const found = termType(value, constants);
        if ("problem" in found) { yield found; continue; }
        const problem = expectedProblem(found.type, test.test === "tags" ? "tags" : "string");
        if (problem) yield { problem, node: value };
      }
    }
  }

}

/**
 * The tested symbols of an expression, in the order written.
 * @param {any} expr
 * @returns {{test: string, value: any, expr: any}[]}
 */
export function testsIn(expr) {
  /** @type {{test: string, value: any, expr: any}[]} */
  const found = [];
  const stack = [expr];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (!isDomObject(current)) continue;
    if (current.default !== undefined) found.push({test:"=",value:current.default,expr:current.optional});
    if (typeof current.test === "string") found.push(/** @type {any} */ (current));
    for (const key of ["choice", "ranked", "and", "seq"]) {
      const items = current[key];
      if (Array.isArray(items)) for (let index = items.length - 1; index >= 0; index--) stack.push(items[index]);
    }
    // In reverse, so that a repeat's item comes before its separator.
    for (const key of ["expr", "separator", "repeat", "optional"]) if (key in current) stack.push(current[key]);
  }
  return found;
}

/**
 * Why a rule's terms and conditions do not agree in type, or null.
 * @param {any} rule
 * @returns {string | null}
 */
function ruleTypeProblem(rule) {
  const fault = ruleTypeFault(rule);
  return fault ? fault.problem : null;
}

/**
 * The type of a constant's value, or why it cannot be one (engine §2,
 * §10): a string, a set of strings or a tag set. A redefinition keeps the
 * constant's type, which gives `∅` its kind, so its value can be of open
 * kind.
 * @param {any} value
 * @param {boolean} redefine
 * @param {ConstantTypes} [constants]
 * @returns {{type: TermType} | TypeFault}
 */
export function constantValueType(value, redefine, constants) {
  const found = termType(value, constants);
  if ("problem" in found) return found;
  if (found.type === "span") return { problem: "a constant's value is a string or a set, never a span", node: value };
  if (found.type === "set" && !redefine) return { problem: "the kind of the set that the constant holds is not given", node: value };
  return found;
}

/**
 * Why a constant's value cannot be one, or null.
 * @param {any} value
 * @param {boolean} redefine
 * @returns {string | null}
 */
function valueTypeProblem(value, redefine) {
  const found = constantValueType(value, redefine);
  return "problem" in found ? found.problem : null;
}

// ---- Constants (engine §2, §10) -----------------------------------------

/**
 * The first part of a term that is not closed (engine §10), or null: a
 * capture, a guarded term, or a call of anything but split and ngrams. The
 * shape of the term need not be checked.
 * @param {unknown} term
 * @returns {any}
 */
export function openPart(term) {
  // In the order written, with an explicit stack.
  const stack = [term];
  while (stack.length > 0) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const current = stack.pop();
    if (!isDomObject(current)) continue;
    if ("capture" in current || "if" in current) return current;
    /** @type {unknown[]} */
    let items = [];
    if (typeof current.method === "string") {
      if (!["split", "ngrams"].includes(current.method)) return current;
      items = [current.receiver, .../** @type {any} */ (current).args];
    } else {
      const key = ["union", "intersection", "difference", "concat"].find((name) => Array.isArray(current[name]));
      if (key) items = /** @type {unknown[]} */ (current[key]);
    }
    for (let index = items.length - 1; index >= 0; index--) stack.push(items[index]);
  }
  return null;
}

/**
 * The references to constants in a term, a condition, a rule or any part
 * of a DOM, in the order written.
 * @param {unknown} node
 * @returns {import("./types.js").ConstantTerm[]}
 */
export function constantsIn(node) {
  /** @type {import("./types.js").ConstantTerm[]} */
  const found = [];
  // In the order written, with an explicit stack.
  const stack = [node];
  while (stack.length > 0) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const current = stack.pop();
    /** @type {unknown[]} */
    let children = [];
    if (Array.isArray(current)) children = current;
    else if (isDomObject(current)) {
      if (typeof current.constant === "string") found.push(/** @type {any} */ ({const: current.constant, at: current.at}));
      else if (typeof current.const === "string") found.push(/** @type {any} */ (current));
      else children = sourceKeys(current).filter(key => key !== "at").map(key => current[key]);
    }
    for (let index = children.length - 1; index >= 0; index--) stack.push(children[index]);
  }
  return found;
}

// Feature conditions read tokens before any grammar is lowered.
/** @param {any[]} conditions @returns {string|null} */
export function inputConditionsProblem(conditions) {
  const allowed = new Set(["tags", "classes", "value", "image", "source-text", "decomposed-source-text", "first-token", "tokens-after-first", "last-token", "split", "ngrams"]);
  const pending = [...conditions];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (node.capture !== undefined && node.capture !== "" || node.captured !== undefined && node.captured !== "") return "feature conditions can read only $";
    if (node.op === "≅" || node.op === "≇" || node.method && (!allowed.has(node.method) || node.method === "tags" && node.args.length)) return "feature conditions can read only tokens";
    for (const child of clauseChildren(node)) pending.push(child);
  }
  for (const condition of conditions) {
    const problem = conditionTypeProblem(condition);
    if (problem) return problem;
  }
  return null;
}
