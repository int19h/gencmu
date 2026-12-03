import { resolveDefaultUnit } from "./unit-vocabulary.js";
// The notes that the audit gives a stage of format 50 (docs/notation.md,
// "Errors before recognition"). Each note names a form that the language
// accepts but that can be a mistake: a class reference with no written
// supplying key in the stage, a neighbor target that no body reaches, and
// a shared clause that no unit of its rule admits. A note changes no
// parse, ranking, diagnostic or output.

import { clauseChildren, expressionChildren } from "../clause-walk.js";
import { NATIVE_PREFIX } from "../methods.js";
import { captureSlots50, conditionApplies50 } from "./validate.js";
import { versionIndex } from "./versions.js";
import { NATIVE_VIEW } from "../methods.js";
import { patternParts } from "../patterns.js";
import { patternDocuments, patternLocations } from "../pattern-shapes.js";
import { expressionChildren } from "../clause-walk.js";

/**
 * @typedef {{kind: "class-reference", name: string, document: string, line?: number, column?: number}
 *   | {kind: "unreachable-target", target: string, rule: string, document: string, line?: number, column?: number}
 *   | {kind: "unreachable-wait", target: string, waiting: string, rule: string, document: string, line?: number, column?: number}
 *   | {kind: "inert-clause", rule: string, document: string, line?: number, column?: number}
 *   | {kind: "step-at-root" | "erased-pattern", use: string, name?: string, document: string, line?: number, column?: number}} AuditNote50
 */

/**
 * The notes of a stage of format 50.
 * @param {any} stage the stage (stage.js, Stage50)
 * @returns {AuditNote50[]}
 */
export function auditNotes50(stage) {
  return [...classNotes(stage), ...targetNotes(stage), ...waitNotes(stage), ...clauseNotes(stage), ...patternNotes(stage)];
}

/** @param {any} stage @returns {AuditNote50[]} */
function patternNotes(stage) {
  const grammar = stage.probe;
  if (!grammar) return [];
  /** @type {AuditNote50[]} */
  const notes = [];
  const seen = new Set();
  const constants = new Set();
  /**
   * @param {any} pattern @param {string} use @param {string} document
   * @param {boolean} atRoot @param {boolean} exported @param {string|undefined} [direct]
   */
  const visit = (pattern, use, document, atRoot, exported, direct) => {
    if (!pattern) return;
    document = patternDocuments.get(pattern) ?? document;
    const at = patternLocations.get(pattern) ?? pattern.at;
    const add = (/** @type {"step-at-root"|"erased-pattern"} */ kind, /** @type {string|undefined} */ name = undefined) => {
      const key = JSON.stringify([kind, name, use, document, at]);
      if (seen.has(key)) return;
      seen.add(key);
      notes.push({ kind, use, document, ...(name && {name}), ...(at && {line:at[0], column:at[1]}) });
    };
    if (pattern.step && atRoot) add("step-at-root");
    if (pattern.name && exported && pattern.name !== direct) {
      const alternatives = grammar.rules.get(pattern.name)?.alternatives;
      if (alternatives?.length && alternatives.every((/** @type {any} */ alternative) => alternative.clauses.erased)) {
        add("erased-pattern", pattern.name);
      }
    }
    if (pattern.constant !== undefined && !constants.has(pattern.constant)) {
      const value = grammar.constants.get(pattern.constant);
      if (!value?.value.pattern) return;
      constants.add(pattern.constant);
      try {
        visit(value.value.pattern,use,value.document ?? document,atRoot,exported,direct);
      } finally {
        constants.delete(pattern.constant);
      }
    } else if (pattern.step) {
      if (!atRoot) visit(pattern.left, use, document, false, exported,direct);
      visit(pattern.right, use, document, atRoot, exported);
    } else if (pattern.path) visit(pattern.pattern, use, document, false, true);
    else if (pattern.children) {
      for (const child of pattern.children) visit(child, use, document, false, true);
    } else {
      for (const child of patternParts(pattern)) visit(child, use, document, atRoot, exported,direct);
    }
  };
  const directiveDocument = stage.runs.find((/** @type {any} */ run) =>
    run.dom.directives.some((/** @type {any} */ directive) => directive.name === "ambiguity-resolution"))?.path;
  for (const [index, step] of (grammar.resolution?.steps ?? []).entries()) {
    const document = grammar.constants.get(step.pattern.const)?.document ?? directiveDocument;
    visit(step.pattern, `ranking step ${index + 1} (${step.step})`, document, true, true);
  }
  for (const [name, version] of grammar.finalConstants) {
    for (const item of version.latePatterns50 ?? []) if (item.mask) {
      visit(item.pattern,`subtraction mask in $${name}`,version.path,false,true);
    }
  }
  for (const rule of grammar.rules.values()) for (const [index, alternative] of rule.alternatives.entries()) {
    const use = `alternative ${index + 1} of ${rule.name}`;
    const maskUse = `subtraction mask in ${use}`;
    const masks = (/** @type {any} */ (alternative).latePatterns50 ?? []).filter((/** @type {any} */ item) => item.mask);
    for (const item of masks) {
      const direct = item.rootCapture === "" ? rule.name : directCapture(alternative.expr,item.rootCapture);
      visit(item.pattern,maskUse,alternative.document,false,true,direct);
    }
    const pending = [alternative.clauses, alternative.tags,
      ...(/** @type {any} */ (alternative).latePatterns50 ?? []).filter((/** @type {any} */ item) => !item.mask)];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object" || node instanceof Set) continue;
      if (node.pattern) visit(node.pattern,use,alternative.document,true,false);
      else if (node.method === NATIVE_VIEW) {
        pending.push(node.receiver);
        const direct = directViewRoot(node.receiver,alternative.expr,rule.name);
        const operands = [node.args[0]];
        while (operands.length) {
          const mask = operands.pop();
          if (!mask || typeof mask !== "object") continue;
          if (mask.pattern) visit(mask.pattern,maskUse,alternative.document,false,true,direct);
          else if (mask.const && mask.value?.pattern) {
            const document = grammar.constants.get(mask.const)?.document ?? alternative.document;
            visit(mask.value.pattern,maskUse,document,false,true,direct);
          } else if (mask.else !== undefined) {
            pending.push(mask.if);
            operands.push(mask.then,mask.else);
          } else {
            for (const part of mask.union ?? mask.intersection ?? mask.difference ?? []) operands.push(part);
          }
        }
      } else for (const value of Object.values(node)) if (value && typeof value === "object") pending.push(value);
    }
  }
  return notes;
}

/** @param {any} source @param {any} expr @param {string} rule @returns {string|undefined} */
function directViewRoot(source,expr,rule) {
  if (!source) return undefined;
  if (source.method === NATIVE_VIEW) return directViewRoot(source.receiver,expr,rule);
  if (source.else !== undefined) {
    const name = directViewRoot(source.then,expr,rule);
    return name === directViewRoot(source.else,expr,rule) ? name : undefined;
  }
  return source.capture === "" ? rule : directCapture(expr,source.capture);
}

/** @param {any} expr @param {string|undefined} capture */
function directCapture(expr,capture) {
  if (capture === undefined) return undefined;
  const pending = [expr];
  let name;
  while (pending.length) {
    const node = pending.pop();
    if (!node) continue;
    if (node.capture === capture && node.expr) {
      let target = node.expr;
      while (target.test || target.capture !== undefined && target.expr) target = target.expr;
      if (typeof target.ref !== "string" || name !== undefined && name !== target.ref) return undefined;
      name = target.ref;
    }
    for (const child of expressionChildren(node)) pending.push(child);
  }
  return name;
}

/**
 * The written records of a stage: each rule once, and each constant version.
 * @param {any} stage
 */
function recordsOf(stage) {
  /** @type {Map<any, string>} */
  const rules = new Map();
  /** @type {{record: any, document: string}[]} */
  const constants = [];
  for (const origin of stage.origins.values()) {
    if (origin?.rule && !rules.has(origin.rule)) rules.set(origin.rule, origin.document);
    if (origin?.constant && !origin.inputs) constants.push({ record: origin.constant, document: origin.document });
  }
  return { rules, constants };
}

/**
 * A note for each class that a classifier table of the stage names in a
 * key set of references, where no written entry of the stage supplies that
 * key. A spelling that stands only as a reference target is a mention. A
 * table is the written bag that a classification reads, through aliases,
 * splats and the branches of a conditional, each by the version that the
 * read selects.
 * @param {any} stage
 * @returns {AuditNote50[]}
 */
function classNotes(stage) {
  const { rules, constants } = recordsOf(stage);
  /** @type {Map<string, {record: any, document: string}[]>} the versions of each constant, in stitched order */
  const versions = new Map();
  for (const constant of constants) {
    const list = versions.get(constant.record.name) ?? [];
    list.push(constant);
    versions.set(constant.record.name, list);
  }
  // The key sets of references in the entries of the tables.
  /** @type {Set<any>} */
  const referenceSets = new Set();
  /** @type {{name: string, document: string, at: any}[]} */
  const references = [];
  /** @typedef {import("./versions.js").VersionSite} Site */
  /** @typedef {{node:any, document:string, self:Site|null, bindings:Map<string, WrittenValue>}} WrittenValue */
  /** @type {WeakMap<object, number>} */
  const walked = new WeakMap();
  /** @type {Map<string, WrittenValue>} */
  const unbound = new Map();
  /** @param {string} name @param {Site|null} self */
  const resolve = (name, self) => {
    const versionsOfName = versions.get(name) ?? [];
    const index = versionIndex(name, self, versionsOfName.length);
    if (index < 0) return null;
    const { record, document } = versionsOfName[index];
    const key = `${name}#${index}`;
    let value = unbound.get(key);
    if (!value) {
      value = { node: record.value, document, self: { name, index }, bindings: new Map() };
      unbound.set(key, value);
    }
    return value;
  };
  /**
   * @param {WrittenValue} value
   * @param {"table"|"reference"|"find"} role
   * @param {Set<object>} active constant versions on the current path
   * @param {WrittenValue} [argument] actual for a function result
   */
  const walkRole = (value, role, active, argument) => {
    const { node, document, self, bindings } = value;
    if (!node || typeof node !== "object") return;
    /** @param {any} child */
    const part = child => ({ ...value, node: child });
    if (role === "find" && node.apply !== undefined && !argument) walkRole(part(node.arg), role, active);
    if (node.apply !== undefined || node.const !== undefined && (role !== "find" || argument)) {
      const selected = resolve(node.apply ?? node.const, self);
      if (!selected || active.has(selected)) return;
      const actual = node.apply !== undefined ? part(node.arg) : argument;
      const flag = role === "table" ? 1 : role === "reference" ? 2 : 4;
      const known = walked.get(selected) ?? 0;
      if (!actual && known & flag) return;
      if (!actual) walked.set(selected, known | flag);
      active.add(selected);
      walkRole(selected, role, active, actual);
      active.delete(selected);
      return;
    }
    if (node.lambda !== undefined && argument) {
      const bound = new Map(bindings);
      bound.set(node.lambda, argument);
      walkRole({ ...part(node.body), bindings: bound }, role, active);
      return;
    }
    const bound = bindings.get(node.capture);
    if (bound) {
      walkRole(bound, role, active, argument);
      return;
    }
    if (role === "find" && !argument) {
      if (node.method === "classify") walkRole(part(node.receiver), "table", active);
      for (const child of Object.values(node)) if (child && typeof child === "object") {
        walkRole(part(child), "find", active);
      }
      return;
    }
    if (node.if !== undefined && node.else !== undefined) {
      walkRole(part(node.then), role, active, argument);
      walkRole(part(node.else), role, active, argument);
      return;
    }
    if (!Array.isArray(node.bag) || argument) return;
    if (role === "reference") {
      if (referenceSets.has(node)) return;
      referenceSets.add(node);
      for (const item of node.bag) if (item.kind === "bare") {
        references.push({ name: item.key, document, at: item.at ?? node.at });
      }
    }
    for (const entry of node.bag) {
      if (entry.kind === "splat") walkRole(part(entry.value), role, active);
      if (role === "table" && entry.kind === "write") walkRole(part(entry.value), "reference", active);
    }
  };
  /** @param {any} node @param {string} document @param {Site|null} self */
  const findTables = (node, document, self) => walkRole({ node, document, self, bindings: new Map() }, "find", new Set());
  for (const [rule, document] of rules) findTables(rule, document, null);
  for (const [name, list] of versions) list.forEach(({ record, document }, index) => findTables(record.value, document, { name, index }));
  // The keys that a written entry supplies, outside the sets of references.
  /** @type {Set<string>} */
  const supplied = new Set();
  /** @param {any} node */
  const findKeys = node => {
    if (!node || typeof node !== "object" || referenceSets.has(node)) return;
    if (Array.isArray(node)) return node.forEach(findKeys);
    if (node.kind === "write") for (const key of node.keys) supplied.add(key);
    if ((node.kind === "bare" || node.kind === "copy") && typeof node.key === "string") supplied.add(node.key);
    for (const value of Object.values(node)) if (value && typeof value === "object") findKeys(value);
  };
  for (const rule of rules.keys()) findKeys(rule);
  for (const { record } of constants) findKeys(record.value);
  /** @type {AuditNote50[]} */
  const notes = [];
  const seen = new Set();
  for (const { name, document, at } of references) {
    if (supplied.has(name) || seen.has(name)) continue;
    seen.add(name);
    notes.push({ kind: "class-reference", name, document, ...(at ? { line: at[0], column: at[1] } : {}) });
  }
  return notes;
}

/**
 * A note for each neighbor target that no body of the stage reaches, from
 * text or from the body of a query.
 * @param {any} stage
 * @returns {AuditNote50[]}
 */
function targetNotes(stage) {
  const boundaries = stage.probe?.boundaries;
  if (!boundaries) return [];
  /** @type {AuditNote50[]} */
  const notes = [];
  const seen = new Set();
  for (const { rule, alternative, atom } of boundaries.atoms) for (const target of atom.args) {
    const name = target.rule ?? target.terminal;
    if ((target.rule ? boundaries.all.rules : boundaries.all.terminals).has(name)) continue;
    const key = JSON.stringify([rule, name]);
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({ kind: "unreachable-target", target: name, rule, document: alternative.document, ...alternative.at });
  }
  return notes;
}

/**
 * A wait whose target has no ordinary path to the requested call.
 * @param {any} stage @returns {AuditNote50[]}
 */
function waitNotes(stage) {
  const grammar = stage.probe;
  if (!grammar) return [];
  const defaultUnit = stage.auditDefaultUnit50();
  /** @type {AuditNote50[]} */
  const notes = [];
  const seen = new Set(), reach = new Map();
  /** @param {string} target */
  function calledFrom(target) {
    let calls = reach.get(target);
    if (calls) return calls;
    reach.set(target,calls = new Set());
    const todo = [target], visited = new Set();
    for (const name of todo) {
      if (visited.has(name)) continue;
      visited.add(name);
      for (const alternative of grammar.rules.get(name)?.alternatives ?? []) {
        const body = [alternative.expr];
        for (const part of body) {
          if (part.ref) {
            const family = resolveDefaultUnit(part.ref,defaultUnit)?.family;
            const producer = grammar.unitTargets50.get(family ?? part.ref);
            if (producer) todo.push(producer);
            else if (grammar.rules.has(part.ref)) {
              calls.add(part.ref);
              todo.push(part.ref);
            }
          }
          body.push(...expressionChildren(part));
        }
      }
    }
    return calls;
  }
  for (const [rule,definition] of grammar.rules) for (const alternative of definition.alternatives) {
    const pending = [...alternative.clauses.conditions];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (node.method === NATIVE_PREFIX && node.args[0].string === "waiting-for") {
        const target = node.args[1].rule, waiting = node.args[3].rule;
        const key = JSON.stringify([rule,target,waiting]);
        if (target && waiting && !seen.has(key) && !calledFrom(target).has(waiting)) {
          seen.add(key);
          const [document,at] = JSON.parse(node.args[4].string);
          notes.push({kind:"unreachable-wait",rule, target, waiting, document, line:at?.[0],column:at?.[1]});
        }
      }
      pending.push(...clauseChildren(node));
    }
  }
  return notes;
}

/** The most units of one alternative that the audit of a clause compares. */
const UNIT_LIMIT50 = 4096;

/**
 * The units of a body: the body with one option of each ranked choice. A
 * clause reads only its own captures, so two options of a ranked choice
 * that give those captures the same slots give the same answer. The units
 * keep one of them (docs/engine.md, "3.6 Clauses"). Null where the units
 * pass the limit, so that no union of units stands for one unit.
 * @param {any} body
 * @param {Set<string>} names the captures that the clause reads
 * @returns {any[] | null}
 */
function unitsOf(body, names) {
  if (!body || typeof body !== "object") return [body];
  if (Array.isArray(body)) {
    /** @type {any[][]} */
    let units = [[]];
    for (const item of body) {
      const options = unitsOf(item, names);
      if (options === null) return null;
      units = units.flatMap(prefix => options.map(option => [...prefix, option]));
      if (units.length > UNIT_LIMIT50) return null;
    }
    return units;
  }
  if (Array.isArray(body.ranked)) {
    /** @type {Map<string, any>} */
    const distinct = new Map();
    for (const option of body.ranked) {
      const units = unitsOf(option, names);
      if (units === null) return null;
      for (const unit of units) {
        const key = slotKey(captureSlots50(unit), names);
        if (!distinct.has(key)) distinct.set(key, unit);
      }
    }
    return [...distinct.values()];
  }
  /** @type {any[]} */
  let units = [{ ...body }];
  for (const [key, value] of Object.entries(body)) {
    if (key === "at" || !value || typeof value !== "object") continue;
    const options = unitsOf(value, names);
    if (options === null) return null;
    if (options.length === 1) continue;
    units = units.flatMap(unit => options.map(option => ({ ...unit, [key]: option })));
    if (units.length > UNIT_LIMIT50) return null;
  }
  return units;
}

/**
 * The names of the captures that an expression reads or tests. A name too
 * many only keeps two options apart.
 * @param {any} node
 * @param {Set<string>} [found]
 * @returns {Set<string>}
 */
function captureNames(node, found = new Set()) {
  if (!node || typeof node !== "object") return found;
  if (Array.isArray(node)) {
    for (const item of node) captureNames(item, found);
    return found;
  }
  if (typeof node.capture === "string" && node.capture) found.add(node.capture);
  if (typeof node.captured === "string") found.add(node.captured);
  for (const value of Object.values(node)) if (value && typeof value === "object") captureNames(value, found);
  return found;
}

/**
 * The slots of a set of captures, as a text that compares them.
 * @param {Map<string, boolean>} slots
 * @param {Set<string>} names
 */
function slotKey(slots, names) {
  return [...names].sort().map(name => `${name}:${slots.has(name) ? (slots.get(name) ? "list" : "node") : "-"}`).join(",");
}

/**
 * A note for each shared clause of a rule that no unit of the rule admits:
 * one alternative with one option of each ranked choice (docs/engine.md, "3.6
 * Clauses"). Such a clause runs nowhere.
 * @param {any} stage
 * @returns {AuditNote50[]}
 */
function clauseNotes(stage) {
  const { rules } = recordsOf(stage);
  /** @type {AuditNote50[]} */
  const notes = [];
  for (const [rule, document] of rules) {
    if (!rule.conditions?.length || !rule.alternatives?.length) continue;
    for (const condition of rule.conditions) {
      const captures = captureNames(condition);
      const units = rule.alternatives.map((/** @type {any} */ alternative) => unitsOf(alternative.expr, captures));
      // Where the units pass the limit, the audit gives no note.
      if (units.includes(null)) continue;
      const slots = units.flat().map(captureSlots50);
      if (slots.some((/** @type {any} */ slot) => conditionApplies50(condition, slot))) continue;
      const at = condition.at ?? rule.at;
      notes.push({ kind: "inert-clause", rule: rule.name, document, ...(at ? { line: at[0], column: at[1] } : {}) });
    }
  }
  return notes;
}
