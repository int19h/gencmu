// The notes that the audit gives a stage of format 50 (docs/notation.md,
// "Errors before recognition"). Each note names a form that the language
// accepts but that can be a mistake: a class reference with no written
// supplying key in the stage, a neighbor target that no body reaches, and
// a shared clause that no unit of its rule admits. A note changes no
// parse, ranking, diagnostic or output.

import { captureSlots50, conditionApplies50 } from "./validate.js";

/**
 * @typedef {{kind: "class-reference", name: string, document: string, line?: number, column?: number}
 *   | {kind: "unreachable-target", target: string, rule: string, document: string, line?: number, column?: number}
 *   | {kind: "inert-clause", rule: string, document: string, line?: number, column?: number}} AuditNote50
 */

/**
 * The notes of a stage of format 50.
 * @param {any} stage the stage (stage.js, Stage50)
 * @returns {AuditNote50[]}
 */
export function auditNotes50(stage) {
  return [...classNotes(stage), ...targetNotes(stage), ...clauseNotes(stage)];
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
 * key. A spelling that stands only as a reference target is a mention.
 * @param {any} stage
 * @returns {AuditNote50[]}
 */
function classNotes(stage) {
  const { rules, constants } = recordsOf(stage);
  // The constants that a classification reads as its table.
  /** @type {Set<string>} */
  const tables = new Set();
  /** @param {any} node */
  const findTables = node => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) return node.forEach(findTables);
    if (node.method === "classify" && node.receiver?.const !== undefined) tables.add(node.receiver.const);
    for (const value of Object.values(node)) if (value && typeof value === "object") findTables(value);
  };
  for (const rule of rules.keys()) findTables(rule);
  for (const { record } of constants) findTables(record.value);
  // The key sets of references in the entries of those tables.
  /** @type {Set<any>} */
  const referenceSets = new Set();
  /** @type {{name: string, document: string, at: any}[]} */
  const references = [];
  for (const { record, document } of constants) {
    if (!tables.has(record.name)) continue;
    for (const entry of record.value?.bag ?? []) {
      if (entry.kind !== "write" || !Array.isArray(entry.value?.bag)) continue;
      referenceSets.add(entry.value);
      for (const item of entry.value.bag) if (item.kind === "bare") references.push({ name: item.key, document, at: item.at ?? entry.at });
    }
  }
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
 * The units of a body: the body with one option of each ranked choice.
 * @param {any} body
 * @returns {any[]}
 */
function unitsOf(body) {
  if (!body || typeof body !== "object") return [body];
  if (Array.isArray(body)) {
    /** @type {any[][]} */
    let units = [[]];
    for (const item of body) {
      const options = unitsOf(item);
      units = units.flatMap(prefix => options.map(option => [...prefix, option]));
      if (units.length > 64) return [body];
    }
    return units;
  }
  if (Array.isArray(body.ranked)) return body.ranked.flatMap(unitsOf);
  /** @type {any[]} */
  let units = [{ ...body }];
  for (const [key, value] of Object.entries(body)) {
    if (key === "at" || !value || typeof value !== "object") continue;
    const options = unitsOf(value);
    if (options.length === 1) continue;
    units = units.flatMap(unit => options.map(option => ({ ...unit, [key]: option })));
    if (units.length > 64) return [body];
  }
  return units;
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
    const slots = rule.alternatives.flatMap((/** @type {any} */ alternative) => unitsOf(alternative.expr)).map(captureSlots50);
    for (const condition of rule.conditions) {
      if (slots.some((/** @type {any} */ slot) => conditionApplies50(condition, slot))) continue;
      const at = condition.at ?? rule.at;
      notes.push({ kind: "inert-clause", rule: rule.name, document, ...(at ? { line: at[0], column: at[1] } : {}) });
    }
  }
  return notes;
}
