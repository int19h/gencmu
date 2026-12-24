// Template expansion of format 50 (docs/engine.md §2.3). Each template
// expands on the written records of a stitched stage, before the bridge
// lowers them. An instance is then an ordinary written rule with its
// effective name, and no later step reads a formal or a call.

import { GencmuError } from "../errors.js";
import { RANGE_ORIGINS50, TEMPLATE_CALLS50, TEMPLATE_FLOW50 } from "../methods.js";
import { copyPatternLocation, patternBindingFaults50, patternDecorationFaults50 } from "../pattern-shapes.js";
import { hasUnresolved } from "../template-nodes.js";
import { canonicalArgument } from "../template-text.js";
import { callSite, effectiveName, scheduleTemplates, templateFailure } from "../template-schedule.js";
import { formOf, patternSet } from "./bridge.js";
import { isPatternSet } from "./evaluate.js";
import { operandFields50, recordKind50 } from "./records.js";
import { validateQuery50 } from "./validate.js";
import { ConstantVersions50, pinVersions50 } from "./versions.js";
import { DEFAULT_SITES50 } from "./walk.js";

/** @typedef {import("../template-schedule.js").TemplateEvent} TemplateEvent */
/** @typedef {import("../template-schedule.js").TemplateInstance} TemplateInstance */
/** @typedef {{template: string, call: string}} InstanceRule50 the template of an instance, and the text that names its call */

/**
 * A constant that holds a marked expression for a field that takes no
 * expression. The evaluator gives its value at each specialization, and a
 * read of the field raises a failure.
 * @typedef {object} ArgumentConstant50
 * @property {string} name a name that no author can write
 * @property {"define"} op
 * @property {any} value the written expression
 * @property {[number, number]} at
 * @property {{form: "string" | "keys" | "pattern", error: GencmuError}} argument50 the form that the field needs, and the failure of a value of another form
 */

/**
 * What a field with a written actual needs from it. A field without a form
 * can take no value of the actual, and has only the failure. A field with
 * decorations or a test can take a string, and has the failure of a pattern.
 * @typedef {{form?: "string" | "keys" | "pattern", error: GencmuError, decorated?: GencmuError, document: string, at: [number, number]}} HeldActual50
 */

/**
 * The fields that hold a written actual (docs/engine.md, "Identity and
 * names"). Their record is `{actual}`, or the reference to a constant of
 * another form. So the key and the name of a call come from what the author
 * wrote, and only `resolve` makes the constant or the failure of the field.
 * @type {WeakMap<object, HeldActual50>}
 */
const HELD_ACTUALS50 = new WeakMap();

const NEIGHBOR_METHODS = new Set(["followed-by", "preceded-by"]);
const RULE_ARGUMENT_METHODS = new Set([...NEIGHBOR_METHODS, "without-elision-except"]);
const PATTERN_SLOTS = new Set(["pattern", "patternAtom", "resolutionPattern"]);
const SYMBOL_KINDS = new Set(["reference", "call", "splice", "literal", "wildcard", "range", "parameter", "bodyTags", "bodyTest"]);
/** @type {Record<string, string>} the failure of a string field, by its member */
const NO_STRING = { value: "a value test needs a string", range: "a range endpoint needs a string", literal: "a literal needs a string", default: "a default needs a string" };
/** @type {Record<string, string>} */
const NO_PATTERN_STRING = { ...NO_STRING, value: "a pattern test needs a string", literal: "a pattern literal needs a string" };
const NO_RULE = "a pattern parameter requires a rule, terminal, string or pattern";
const COMPOUND = "a compound pattern cannot carry node decorations";
const COMPUTED = "a computed pattern cannot carry node decorations";

/** @param {any} name */
const isTerminal = name => /^[A-Z_]/.test(name);

/**
 * The operands of a record that the expander can meet, with the written
 * actual of a field.
 * @param {any} node
 * @param {string} [slot]
 * @returns {[string, any, string?][]}
 */
const operandFields = (node, slot) => node.actual ? [["actual", node.actual, "argument"]] : operandFields50(node, slot);

const NO_FIELD = { key: "", pattern: false };

/** @param {string} [slot] */
const itemSlot = slot => slot?.endsWith("[]") ? slot.slice(0, -2) : slot;

/**
 * The slot of a root that the schedule walks: a declaration or an argument.
 * @param {any} root
 */
function rootSlot(root) {
  if (Array.isArray(root)) return "argument[]";
  if (root.op !== undefined && root.name !== undefined) return root.value === undefined ? "rules" : "constants";
  return Array.isArray(root.at) && (root.steps || Array.isArray(root.conditions) || root.name === "ambiguity-resolution") ? "directives" : "argument";
}

/**
 * The records below a root, in the reference order of docs/engine.md §2.2.
 * @param {any} root
 * @returns {any[]}
 */
function writtenNodes(root) {
  /** @type {any[]} */
  const found = [];
  /** @type {[any, string | undefined][]} */
  const pending = [[root, rootSlot(root)]];
  while (pending.length) {
    const [node, slot] = /** @type {[any, string | undefined]} */ (pending.pop());
    if (!Array.isArray(node)) found.push(node);
    const fields = operandFields(node, slot);
    for (let index = fields.length - 1; index >= 0; index--) pending.push([fields[index][1], fields[index][2]]);
  }
  return found;
}

/**
 * Visits each call below a root. The calls of the arguments come before
 * the call that holds them.
 * @param {any} root
 * @param {(call: any) => void} visit
 */
function visitCalls(root, visit) {
  /** @type {(node: any, slot: string | undefined) => void} */
  const walk = (node, slot) => {
    const call = typeof node.call === "string" && Array.isArray(node.args);
    for (const [key, child, field] of operandFields(node, slot)) if (!call || key === "args") walk(child, field);
    if (!call) return;
    visit(node);
    if (node.children) walk(node.children, "childItem[]");
  };
  walk(root, typeof root.call === "string" ? "body" : rootSlot(root));
}

/**
 * A copy of a record with other operands. It keeps what the reader notes
 * beside the record.
 * @param {any} source
 * @param {any} target
 */
function keepNotes(source, target) {
  copyPatternLocation(source, target);
  const site = DEFAULT_SITES50.get(source);
  if (site) DEFAULT_SITES50.set(target, site);
  const origin = RANGE_ORIGINS50.get(source);
  if (origin) RANGE_ORIGINS50.set(target, origin);
  const held = HELD_ACTUALS50.get(source);
  if (held) HELD_ACTUALS50.set(target, held);
  return target;
}

/**
 * Whether an expression is written as a pattern (docs/engine.md, "Arguments
 * and substitution"). A name, a call, a constant and a conditional are not,
 * whatever their values are.
 * @param {any} node
 * @returns {boolean}
 */
function writtenAsPattern(node) {
  return node.pattern !== undefined || node.emptySet === true || node.difference !== undefined && writtenAsPattern(node.difference[0]) ||
    (node.union ?? node.intersection)?.some(writtenAsPattern) === true;
}

/**
 * Flattens the set operations of a record that substitution can nest. The
 * operands are normalized already. An intersection of expressions is flat
 * only where one operand is written as a pattern.
 * @param {any} node
 * @param {boolean} pattern whether the record stands in a pattern
 */
function flatten(node, pattern) {
  for (const key of ["union", "concat"]) if (node[key]) node[key] = node[key].flatMap((/** @type {any} */ item) => item[key] ?? [item]);
  if (!node.intersection) return node;
  /** @type {any[]} */
  const operands = [];
  /** @param {any} item */
  const add = item => { if (item.intersection) item.intersection.forEach(add); else operands.push(item); };
  node.intersection.forEach(add);
  if (pattern || operands.some(writtenAsPattern)) node.intersection = operands;
  return node;
}

/**
 * The normalized record of an argument (docs/output.md, "A grammar DOM"). A
 * marked string literal is the string argument, and a body that is one
 * symbol is that symbol.
 * @param {any} argument
 * @returns {any}
 */
function normalized(argument) {
  if (argument.expression?.string !== undefined) return keepNotes(argument, { literal: { string: argument.expression.string }, at: argument.at });
  const body = argument.body;
  if (body === undefined) return argument;
  const kind = recordKind50(body, "body");
  if (kind === "reference") return { [isTerminal(body.ref) ? "tag" : "rule"]: body.ref, at: argument.at };
  return SYMBOL_KINDS.has(/** @type {string} */ (kind)) ? keepNotes(body, { ...body, at: body.at ?? argument.at }) : argument;
}

/**
 * The identity of a normalized record: its members without positions.
 * @param {any} node
 * @returns {any}
 */
function identity(node) {
  if (Array.isArray(node)) return node.map(identity);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(Object.keys(node).filter(key => key !== "at").sort().map(key => [key, identity(node[key])]));
}

/**
 * The document of each place that the written records of a stage hold. A
 * copy of a record keeps the place itself, so a part that the expander or
 * the bridge moves into another document still has its own one.
 * @param {{path: string, dom: any}[]} runs
 * @returns {WeakMap<any, string>}
 */
export function writtenPlaces50(runs) {
  /** @type {WeakMap<any, string>} */
  const places = new WeakMap();
  for (const { path, dom } of runs) {
    const pending = [dom.rules, dom.directives, dom.constants];
    while (pending.length) {
      const node = pending.pop();
      if (Array.isArray(node.at)) places.set(node.at, path);
      for (const key in node) if (key !== "at" && node[key] && typeof node[key] === "object") pending.push(node[key]);
    }
  }
  return places;
}

/**
 * The runs of a stage, where each version of a constant names the earlier
 * version that the arguments of its template calls read. An argument leaves
 * the version for the rules of an instance, where the name of the constant
 * selects the final version. So the argument, the key and the name of the
 * instance hold the version (docs/engine.md, "Identity and names").
 * @param {{path: string, dom: any}[]} runs
 * @param {ConstantVersions50} versions the versions of each constant, which this fills
 */
function pinnedArguments50(runs, versions) {
  return runs.map(run => ({ ...run, dom: { ...run.dom, constants: run.dom.constants.map((/** @type {any} */ record) => {
    const own = versions.get(record.name) ?? [];
    const site = { name: record.name, index: own.length };
    if (!own.length) versions.set(record.name, own);
    const pinned = !own.length ? record : pinCalls(record, "constants", site, versions);
    own.push({ record: pinned, document: run.path });
    return pinned;
  }) } }));
}

/**
 * A record of a version of a constant, with the arguments of each template
 * call pinned. The arguments of a call hold every call inside them.
 * @param {any} node
 * @param {string | undefined} slot
 * @param {import("./versions.js").VersionSite} site
 * @param {ConstantVersions50} versions
 * @returns {any}
 */
function pinCalls(node, slot, site, versions) {
  const call = typeof node.call === "string";
  let result = node;
  for (const [key, child, field] of operandFields50(node, slot)) {
    const next = call && key === "args" ? pinVersions50(child, site, null, versions, keepNotes) : pinCalls(child, field, site, versions);
    if (next === child) continue;
    if (result === node) result = Array.isArray(node) ? node.slice() : keepNotes(node, { ...node });
    result[key] = next;
  }
  return result;
}

/**
 * Expands the templates of one stitched stage.
 * @param {{path: string, dom: any}[]} runs the written records of the stage
 * @param {any} unicode
 * @param {WeakMap<any, string>} places the document of each place (writtenPlaces50)
 */
export function expandStage50(runs, unicode, places) {
  if (!runs.some(run => hasUnresolved(run.dom))) return { documents: runs, grammar: undefined, constants: /** @type {{record: any, document: string}[]} */ ([]), instanceRules: /** @type {Map<any, InstanceRule50>} */ (new Map()) };
  /** @type {{record: ArgumentConstant50, document: string}[]} */
  const constants = [];
  const versions = new ConstantVersions50();
  runs = pinnedArguments50(runs, versions);
  /** @type {WeakMap<GencmuError, number>} the position of an argument that a capture cannot bind */
  const uncapturable = new WeakMap();

  /** @typedef {{env: Map<string, any>, event: TemplateEvent, instance: TemplateInstance}} Use */
  /** @typedef {{key: string, pattern: boolean}} Field */

  /**
   * A copy of a record with each formal replaced by its actual, and with
   * its set operations flat. Without a use, the copy keeps the formals.
   * @param {any} node
   * @param {string | undefined} slot
   * @param {Use | null} use
   * @param {Field} [field] the member that holds the record
   * @returns {any}
   */
  const copy = (node, slot, use, field = NO_FIELD) => {
    if (Array.isArray(node)) {
      const item = itemSlot(slot);
      return node.flatMap(child => use && spliced(child, item, use, field) || [copy(child, item, use, field)]);
    }
    if (use && typeof node.param === "string") return converted(node, slot, use, field);
    /** @type {any} */
    const result = keepNotes(node, { ...node });
    const pattern = PATTERN_SLOTS.has(/** @type {string} */ (slot)) || slot === "requirement" && field.pattern;
    for (const [key, child, childSlot] of operandFields(node, slot)) {
      result[key] = copy(child, key === "args" && RULE_ARGUMENT_METHODS.has(node.method) ? "target[]" : childSlot, use, { key, pattern });
    }
    if (use) checkForms(node, result, slot, use);
    if (slot === "argument") return normalized(flatten(result, false));
    return flatten(result, PATTERN_SLOTS.has(/** @type {string} */ (slot)));
  };

  /**
   * The targets or the requirements that a formal splices into its list,
   * or null.
   * @param {any} node
   * @param {string | undefined} slot
   * @param {Use} use
   * @param {Field} field
   * @returns {any[] | null}
   */
  const spliced = (node, slot, use, field) => {
    if (slot === "target" && node.param !== undefined) {
      const actual = use.env.get(node.param);
      return actual.targets ? copy(actual.targets, "target[]", null) : null;
    }
    if (slot !== "requirement" || node.value?.param === undefined) return null;
    const actual = use.env.get(node.value.param);
    const requirements = requirementList(actual);
    if (!requirements) return null;
    if (node.negated) {
      const message = "a requirement list cannot replace a negated requirement";
      return field.pattern ? [{ ...node, value: heldActual(actual, node.value, use, message) }] : fail(use, node.value, message);
    }
    return copy(requirements, "requirement[]", null);
  };

  /** @type {(use: Use, node: any, message: string) => never} */
  const fail = (use, node, message) => { throw templateFailure(use.event, node, message, places); };

  /**
   * The actual of a formal, in the form that the slot of the formal takes
   * (docs/engine.md, "Arguments and substitution").
   * @param {any} node the formal
   * @param {string | undefined} slot
   * @param {Use} use
   * @param {Field} field
   * @returns {any}
   */
  const converted = (node, slot, use, field) => {
    let actual = use.env.get(node.param);
    // A literal whose string is a marked expression gives the expression.
    if (slot !== "argument" && actual.literal?.actual) actual = actual.literal.actual;
    switch (slot) {
      case "argument": {
        const forwarded = copy(actual, "argument", null);
        RANGE_ORIGINS50.set(forwarded, { instance: use.instance.canonical, index: use.event.rule.params.indexOf(node.param), at: node.at });
        return forwarded;
      }
      case "body": case "spliceTarget": return bodyOf(actual, node, use);
      case "target": return targetOf(actual, node, use);
      case "stringTerm": return stringOf(actual, node, use, field);
      case "requirementValue": return requirementOf(actual, node, use, field);
      case "pattern": case "patternAtom": case "resolutionPattern": return patternOf(actual, node, use);
      default: {
        if (actual.expression) return copy(actual.expression, "expression", null);
        if (actual.literal) return copy(actual.literal, "expression", null);
        return invalid(actual, node, use, "term");
      }
    }
  };

  /** @type {(actual: any, node: any, use: Use, position: string) => never} */
  const invalid = (actual, node, use, position) => fail(use, node, `argument ${canonicalArgument(actual, unicode)} is invalid at @${node.param} in ${position} position`);

  /**
   * A field that keeps the written actual, because its record cannot hold
   * the actual. Without a form, the field is the failure of the message.
   * @param {any} actual
   * @param {any} node the formal
   * @param {Use} use
   * @param {string} message the failure of the field, or of a value of another form
   * @param {"string" | "keys" | "pattern"} [form] the form that the field needs
   */
  const heldActual = (actual, node, use, message, form) => {
    const record = { actual: copy(actual, "argument", null), at: node.at };
    noteActual(record, actual, node, use, message, form);
    return record;
  };

  /** @type {(record: any, actual: any, node: any, use: Use, message: string, form?: "string" | "keys" | "pattern") => void} */
  const noteActual = (record, actual, node, use, message, form) => {
    HELD_ACTUALS50.set(record, { form, error: templateFailure(use.event, node, message, places), document: places.get(actual.at) ?? use.instance.origin.document, at: actual.at });
  };

  /**
   * The operand of a field that takes a constant as it is. A constant whose
   * written form is another one keeps its name, with the failure of the field.
   * @param {any} actual
   * @param {any} node
   * @param {Use} use
   * @param {"string" | "keys"} form
   * @param {string} message
   */
  const constantOperand = (actual, node, use, form, message) => {
    const operand = actual.literal ?? actual.expression;
    if (operand.const === undefined) return heldActual(actual, node, use, message, form);
    const found = operand.const === "INPUTS" ? "keys" : formOf(operand, versions);
    const constant = copy(operand, "expression", null);
    if (found !== form && found !== "other") noteActual(constant, actual, node, use, message, form);
    return constant;
  };

  /** @type {(actual: any, node: any, use: Use) => any} */
  const bodyOf = (actual, node, use) => {
    if (actual.expression) {
      if (staticForm(actual.expression) === "other") return invalid(actual, node, use, "expr");
      return { literal: constantOperand(actual, node, use, "string", "a body literal needs a string") };
    }
    if (requirementList(actual)) return invalid(actual, node, use, "expr");
    const clone = copy(actual, "argument", null);
    if (clone.body) return clone.body;
    if (clone.targets) return { choice: clone.targets.map((/** @type {any} */ target) => target.rule ?? target.terminal ? { ref: target.rule ?? target.terminal } : target) };
    if (clone.rule ?? clone.tag) return { ref: clone.rule ?? clone.tag };
    if (clone.literal) return { literal: clone.literal.const ? constantOperand(actual, node, use, "string", "a body literal needs a string") : clone.literal };
    // Only a call and a test of a body keep a place of their own.
    if (clone.call || clone.test) return clone;
    const { at, ...symbol } = clone;
    if (clone.splice && at) DEFAULT_SITES50.set(symbol, at);
    return symbol;
  };

  /** @type {(actual: any, node: any, use: Use) => any} */
  const targetOf = (actual, node, use) => {
    if (actual.tag) return { terminal: actual.tag };
    if (actual.rule) return { rule: actual.rule };
    return actual.call ? copy(actual, "target", null) : invalid(actual, node, use, "target");
  };

  /**
   * The string of a terminal, a value test, a default or a range endpoint.
   * @type {(actual: any, node: any, use: Use, field: Field) => any}
   */
  const stringOf = (actual, node, use, field) => {
    const message = (field.pattern ? NO_PATTERN_STRING : NO_STRING)[field.key];
    /** @type {any} */
    let operand;
    if (actual.literal?.string !== undefined) operand = copy(actual.literal, "stringTerm", null);
    else if (actual.literal ?? actual.expression) operand = constantOperand(actual, node, use, "string", message);
    else return field.pattern ? heldActual(actual, node, use, message) : invalid(actual, node, use, "term");
    if (field.key === "range") RANGE_ORIGINS50.set(operand, { instance: use.instance.canonical, index: use.event.rule.params.indexOf(node.param), at: node.at });
    return operand;
  };

  /** @type {(actual: any, node: any, use: Use, field: Field) => any} */
  const requirementOf = (actual, node, use, field) => {
    if (actual.tag) return { tag: actual.tag };
    const message = field.pattern ? "a pattern test needs a key set" : "a requirement needs a key set";
    if (!actual.expression && !actual.literal?.const) return field.pattern ? heldActual(actual, node, use, message) : invalid(actual, node, use, "requirement");
    return constantOperand(actual, node, use, "keys", message);
  };

  /**
   * The pattern of an actual, with the decorations of the formal.
   * @param {any} actual
   * @param {any} node
   * @param {Use} use
   */
  const patternOf = (actual, node, use) => {
    const children = node.children && copy(node.children, "childItem[]", use);
    /** @param {string} message */
    const wrong = message => Object.assign(heldActual(actual, node, use, message), node.exact && { exact: true }, children && { children });
    const result = atomOf(actual, node, use, wrong);
    const held = HELD_ACTUALS50.get(result);
    if (held && !held.form || !node.exact && !node.children) return result;
    if (held) held.decorated = templateFailure(use.event, node, COMPUTED, places);
    if (isCompoundPattern(result)) return wrong(COMPOUND);
    if (node.exact && result.exact) return wrong("an exact prefix conflicts with an argument prefix");
    if (node.children && (!("name" in result || "call" in result) || "children" in result)) return wrong("an attached list requires a rule test without children");
    if (node.exact) result.exact = true;
    if (children) result.children = children;
    return result;
  };

  /**
   * @param {any} actual
   * @param {any} node
   * @param {Use} use
   * @param {(message: string) => any} wrong
   * @returns {any}
   */
  const atomOf = (actual, node, use, wrong) => {
    const { at } = node;
    if (actual.literal?.actual) actual = actual.literal.actual;
    const { expression } = actual;
    if (expression) {
      if (expression.pattern) return copy(expression.pattern, "pattern", null);
      if (expression.const) return { constant: expression.const, at };
      return staticForm(expression) === "other" ? wrong(NO_RULE) : heldActual(actual, node, use, NO_RULE, "pattern");
    }
    if (actual.rule) return { name: actual.rule, at };
    if (actual.tag) return { terminal: actual.tag, at };
    if (actual.literal) return actual.literal.const ? { constant: actual.literal.const, at } : { literal: { ...actual.literal }, at };
    if (actual.range || actual.wildcard || actual.call) return { ...copy(actual, "argument", null), at };
    if (!actual.test) return wrong(NO_RULE);
    const test = copy(actual, "argument", null);
    const inner = recordKind50(test.expr, "body") === "reference" ? { [isTerminal(test.expr.ref) ? "tag" : "rule"]: test.expr.ref } : test.expr;
    return { ...test, expr: atomOf({ ...inner, at: test.at }, node, use, wrong), at };
  };

  /**
   * Checks the forms that a formal can fill, but whose record takes only
   * some actuals (docs/engine.md, "Arguments and substitution").
   * @param {any} node
   * @param {any} result
   * @param {string | undefined} slot
   * @param {Use} use
   */
  const checkForms = (node, result, slot, use) => {
    if (node.method === "parse" && hasUnresolved(node.args)) validateQuery50(result, (/** @type {any} */ _, /** @type {string} */ message) => fail(use, node, message));
    const rule = (/** @type {string} */ problem) => fail(use, { at: use.event.rule.at }, `rule ${effectiveName(use.instance)}: ${problem}`);
    if (slot === "body" || slot === "argument") {
      // A binder and a primary take the written form of their operand, so a
      // compound actual does not become a compound binding.
      const formal = (node.capture !== undefined ? node.expr : node.primary)?.param;
      if (formal !== undefined && !SYMBOL_KINDS.has(/** @type {string} */ (recordKind50(result.expr ?? result.primary, "body")))) {
        const error = captureFault(use.instance.canonical, use.instance.origin, use.env.get(formal).at, places);
        uncapturable.set(error, use.event.rule.params.indexOf(formal));
        throw error;
      }
      if (node.test !== undefined && node.expr.param !== undefined && !SYMBOL_KINDS.has(/** @type {string} */ (recordKind50(result.expr, "body")))) rule("a malformed test");
      if (node.splice?.param !== undefined && result.splice.ref === undefined && result.splice.call === undefined) rule("a malformed splice");
      if (node.elidable) {
        let head = node.optional.seq?.[0] ?? node.optional;
        while (head.expr || head.primary) head = head.expr ?? head.primary;
        const tag = head.param === undefined ? "A" : use.env.get(head.param).tag;
        if (!/^[A-Z]/.test(tag ?? "")) fail(use, head, "an elidable parameter head requires one bare user tag");
      }
      return;
    }
    if (!PATTERN_SLOTS.has(/** @type {string} */ (slot)) || node.test === undefined) return;
    const problem = node.expr.param === undefined ? null : testProblem(node.test, result.expr);
    if (problem) result.expr = heldActual(use.env.get(node.expr.param), node.expr, use, problem);
    const held = HELD_ACTUALS50.get(result.expr);
    if (held?.form && node.expr.param !== undefined) held.decorated = templateFailure(use.event, node.expr, COMPUTED, places);
    if (result.expr.exact === undefined) return;
    // An exact prefix of a tested atom belongs to the whole test.
    if (result.exact) {
      let formal = node.expr;
      while (formal.expr) formal = formal.expr;
      result.expr = heldActual(use.env.get(formal.param), formal, use, "an exact prefix conflicts with an argument prefix");
    } else delete result.expr.exact;
    result.exact = true;
  };

  const schedule = scheduleTemplates(runs, {
    nodes: writtenNodes,
    references: visitCalls,
    normalize: argument => copy(argument, "argument", null),
    key: call => JSON.stringify(identity(call)),
    print: node => canonicalArgument(node, unicode),
    expand: (event, env, context, instance) => {
      const { params, args, instance: binding, ...body } = event.rule;
      return { ...context, rule: copy({ ...body, name: effectiveName(instance) }, "rules", { env, event: context, instance }) };
    },
    lazy: true,
    places,
  });
  const { templates, queue } = schedule;

  /** @type {Map<string, GencmuError>} the failure of each reference that recognition cannot enter, by its name */
  const pending = new Map();
  /** @param {GencmuError} error */
  const pendingName = error => {
    // No written name takes this form.
    const name = `\u0000pending(${pending.size})`;
    pending.set(name, error);
    return name;
  };
  /** @type {any[]} the patterns with a child list, which cannot name an erased rule */
  const erasureChecks = [];
  /** @param {string[]} names @param {string} name @param {any} node @param {TemplateEvent} event */
  const noteChildren = (names, name, node, event) => {
    if (!node.children || node.children.length === 1 && node.children[0].siblings) return;
    const at = node.at ?? event.rule.at;
    erasureChecks.push({ names, name, where: { document: places.get(at) ?? event.path, line: at?.[0], column: at?.[1] } });
  };
  /** @type {Map<string, GencmuError>} */
  const failedNames = new Map(queue.filter(instance => instance.failure).map(instance => [effectiveName(instance), /** @type {GencmuError} */ (instance.failure)]));

  /**
   * The name that stands for a call in a body, or the name of the failure
   * that recognition raises there.
   * @param {any} call
   * @param {TemplateEvent} event
   */
  const callReference = (call, event) => {
    const instance = schedule.instanceOf(call);
    const site = callSite(event.path, call, places);
    const waiting = instance?.failure ?? (!instance?.discovered ? schedule.limited.get(site) : undefined);
    const index = waiting && uncapturable.get(waiting);
    /** @type {any} */
    let node;
    if (waiting && instance && index !== undefined) return { ref: pendingName(captureFault(instance.canonical, { document: places.get(call.at) ?? event.path, at: call.at }, call.args[index].at, places)) };
    if (waiting) {
      const failed = TEMPLATE_CALLS50.get(waiting);
      node = { ref: pendingName(failed && failed.instance === instance?.canonical ? failed.calledAt(places.get(call.at) ?? event.path, call.at) : waiting) };
    } else {
      node = { ref: instance ? effectiveName(instance) : canonicalArgument(schedule.identity(call).call, unicode) };
      RANGE_ORIGINS50.set(node, { instance: instance?.canonical, document: places.get(call.at) ?? event.path, at: call.at,
        args: call.args.map((/** @type {any} */ argument) => ({ at: argument.at, from: RANGE_ORIGINS50.get(argument) })) });
    }
    const flow = schedule.growing.size ? schedule.flows.get(site) : undefined;
    if (flow) TEMPLATE_FLOW50.set(node, flow);
    return node;
  };

  /**
   * What a field with a written actual holds in an effective definition: the
   * pattern of a set of patterns, a constant that the evaluator computes at
   * each specialization, or a record whose read raises the failure of the field.
   * @param {any} node
   * @param {HeldActual50} held
   * @param {string | undefined} slot
   * @param {TemplateEvent} event
   * @returns {any}
   */
  const effective = (node, held, slot, event) => {
    const { form, error, decorated, document, at } = held, pattern = PATTERN_SLOTS.has(/** @type {string} */ (slot));
    if (!form) {
      const failing = pattern ? { wildcard: true, at: node.at } : slot === "stringTerm" ? { string: "" } : { emptySet: true };
      patternBindingFaults50.set(failing, error);
      return failing;
    }
    const expression = node.actual?.expression;
    if (pattern && expression && isPatternSet(expression)) return resolve(patternSet(expression), slot, event);
    const name = `Argument--${constants.length}`;
    constants.push({ document, record: { name, op: "define", value: expression ?? { ...node }, at, argument50: { form, error } } });
    if (!pattern) return { const: name, at };
    const atom = { constant: name, ...(node.exact ? { exact: true } : {}), at: node.at };
    if (decorated) patternDecorationFaults50.set(atom, decorated);
    return atom;
  };

  /**
   * A copy of a record with each call and each family replaced by the names
   * of its instances.
   * @param {any} node
   * @param {string | undefined} slot
   * @param {TemplateEvent} event
   * @returns {any}
   */
  const resolve = (node, slot, event) => {
    if (Array.isArray(node)) {
      const item = itemSlot(slot);
      return node.map(child => resolve(child, item, event));
    }
    const pattern = PATTERN_SLOTS.has(/** @type {string} */ (slot));
    const held = HELD_ACTUALS50.get(node);
    if (held) return keepNotes(node, effective(node, held, slot, event));
    if (typeof node.call === "string") {
      if (slot === "body" || slot === "spliceTarget") return callReference(node, event);
      const instance = schedule.instanceOf(node);
      const name = instance ? effectiveName(instance) : canonicalArgument(schedule.identity(node).call, unicode);
      if (!pattern) return { rule: name };
      noteChildren([name], name, node, event);
      return { name, ...(node.exact ? { exact: true } : {}), ...(node.children ? { children: resolve(node.children, "childItem[]", event) } : {}), at: node.at };
    }
    if (pattern && typeof node.name === "string") {
      if (!templates.has(node.name)) noteChildren([node.name], node.name, node, event);
      else return family(node, event);
    }
    if ((slot === "body" || slot === "spliceTarget") && failedNames.has(node.ref)) return { ref: pendingName(/** @type {GencmuError} */ (failedNames.get(node.ref))) };
    const direct = slot === "body" || slot === "spliceTarget" ? node.ref : slot === "target" || slot === "methodArgument" ? node.rule : undefined;
    if (templates.has(direct)) {
      const message = "a bare template reference must name one instance";
      if (node.rule) throw templateFailure(event, node, message, places);
      const actual = familyArgument(direct, event);
      const error = actual ? templateFailure({ ...event, path: event.origin.document }, actual, message, places) : templateFailure(event, node, message, places);
      return { ref: pendingName(error) };
    }
    const result = keepNotes(node, { ...node });
    // A splice of a supplied document stands at its call.
    if (node.splice?.at && !DEFAULT_SITES50.has(node)) DEFAULT_SITES50.set(result, node.splice.at);
    for (const [key, child, field] of operandFields50(node, slot)) {
      result[key] = resolve(child, key === "args" && RULE_ARGUMENT_METHODS.has(node.method) ? "target[]" : field, event);
    }
    if (!pattern) return result;
    return node.test ? distributed(result) : flatten(result, true);
  };

  /**
   * The actual of the instance in hand that names a template as a whole.
   * @param {string} name
   * @param {TemplateEvent} event
   */
  const familyArgument = (name, event) => {
    const instance = event.key && schedule.instances.get(event.key);
    return instance?.call.args.find((/** @type {any} */ argument) => argument.rule === name);
  };

  /** @param {any} node @param {TemplateEvent} event */
  const family = (node, event) => {
    const members = queue.filter(instance => instance.call.call === node.name).map(effectiveName);
    noteChildren(members, node.name, node, event);
    const { at } = node;
    /** @param {string} name */
    const member = name => ({ ...node, name, ...(node.children ? { children: resolve(node.children, "childItem[]", event) } : {}) });
    if (members.length === 1) return member(members[0]);
    if (members.length) return { union: members.map(member), at };
    const text = () => ({ name: "text", ...(node.exact ? { exact: true } : {}), at });
    return { difference: [text(), text()], at };
  };

  const documents = runs.map(run => {
    /** @param {any} record @param {string} slot */
    const own = (record, slot) => resolve(record, slot, { path: run.path, rule: record, index: -1, inspectionRun: 0 });
    return { path: run.path, dom: { ...run.dom, rules: /** @type {any[]} */ ([]),
      constants: run.dom.constants.map((/** @type {any} */ constant) => own(constant, "constants")),
      directives: run.dom.directives.map((/** @type {any} */ directive) => own(directive, "directives")) } };
  });
  /** @param {string} path @param {Partial<{rules: any[], constants: any[]}>} records */
  const add = (path, records) => documents.push({ path, dom: { format: 50, rules: [], directives: [], constants: [], ...records } });
  for (const history of schedule.ordinary.values()) for (const event of history) add(event.path, { rules: [resolve(event.rule, "rules", event)] });
  /** @type {Map<any, InstanceRule50>} each definition of an instance */
  const instanceRules = new Map();
  for (const instance of queue) {
    // A call to a failed instance has the name of its failure, so no rule
    // holds the definitions that did expand.
    if (instance.failure) continue;
    const { document, at } = instance.origin;
    for (const event of instance.definitions) {
      const rule = resolve(event.rule, "rules", { ...event, key: instance.key });
      instanceRules.set(rule, { template: instance.call.call, call: `, in ${instance.canonical} called at ${document}:${at[0]}:${at[1]}` });
      add(event.path, { rules: [rule] });
    }
  }
  for (const { record, document } of constants) add(document, { constants: [resolve(record, "constants", { path: document, rule: record, index: -1, inspectionRun: 0 })] });
  return {
    documents,
    grammar: { order: schedule.order(), templates: [...templates.values()], instances: queue, pending50: pending, erasureChecks },
    constants,
    instanceRules,
  };
}

/**
 * The failure of a binder whose formal has a compound actual.
 * @param {string} instance
 * @param {{document: string, at: [number, number]}} call the place of the call
 * @param {[number, number]} at the place of the actual
 * @param {WeakMap<any, string>} places the document of each place
 */
function captureFault(instance, call, at, places) {
  return new GencmuError("grammar", `rule ${instance}: a malformed capture, in ${instance} called at ${call.document}:${call.at[0]}:${call.at[1]}`,
    { document: places.get(at) ?? call.document, line: at[0], column: at[1] });
}

/**
 * The requirements of an actual that is a requirement list, as `<A ¬B>`. A
 * filtered term, as `r<A>`, is a test and holds its own requirements.
 * @param {any} actual
 * @returns {any[] | undefined}
 */
function requirementList(actual) {
  return actual.test ? undefined : actual.requirements;
}

/**
 * What the written form of an expression says about its value: a string or
 * a pattern can come from it, or neither can.
 * @param {any} node
 * @returns {"open" | "other"}
 */
function staticForm(node) {
  return node.bag || node.list || node.integer !== undefined || node.lambda !== undefined || node.op !== undefined || node.not !== undefined ||
    node.all || node.any || node.if !== undefined && node.else === undefined ? "other" : "open";
}

/**
 * Whether the pattern of an actual is written as more than one node test.
 * @param {any} pattern
 */
function isCompoundPattern(pattern) {
  const written = pattern.actual?.expression ?? pattern;
  return ["union", "intersection", "difference", "path"].some(key => key in written);
}

/**
 * Why a test cannot stand on the pattern of an actual, or null. A test takes
 * one atom, and a value test can also follow the tag test of the atom
 * (docs/notation.md, "Pattern forms and binding").
 * @param {string} test
 * @param {any} pattern
 */
function testProblem(test, pattern) {
  if (isCompoundPattern(pattern)) return COMPOUND;
  if (pattern.children) return "a test requires an atom without a child list";
  return pattern.test && (test === "tags" || pattern.test !== "tags") ? "a test conflicts with a test of the argument" : null;
}

/**
 * A test of a family tests each instance.
 * @param {any} test
 * @returns {any}
 */
function distributed(test) {
  for (const key of ["union", "difference"]) {
    if (!test.expr[key]) continue;
    return { [key]: test.expr[key].map((/** @type {any} */ expr) => distributed(keepNotes(test, { ...test, expr }))), at: test.at };
  }
  return test;
}
