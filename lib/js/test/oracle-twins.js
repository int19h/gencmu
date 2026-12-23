// The twins of a case: each changes one target in the format 50 DOM of the
// case's own documents, and the loader takes the changed DOM in place of
// the source. A target is a condition, a requirement or a value test of a
// symbol in a body, or a lower option of a ranked choice.
//
// - A condition is negated, and the other conditions of its statement go,
//   so that no sibling decides the twin.
// - A requirement or a value test of a body is negated.
// - A lower ranked option moves before the others.
//
// The twin runs the texts of the case with the oracle on. The oracle
// records each condition, test and ranked choice that it evaluated, by its
// identity: the document, the statement and the path of the operand in the
// statement. A twin keeps the identity of its target in the changed
// document, with the index of the original requirement or option. So each
// run of a twin gets an outcome:
// the target ran and the oracle answered it, or the oracle refused it, or
// the parse chose a tree without it, or the text was rejected, or the
// twin failed to load or to parse. A disagreement of the oracle is a
// problem. A text that recognition rejects with a wrong answer for a
// target can be accepted by its twin, and the oracle then sees that answer
// on the real bags. A rejected twin shows nothing about its target.
import { GencmuError } from "../src/errors.js";
import { Loader50 } from "../src/format50/loader.js";
import { withOracle, oracleProblems } from "./oracle.js";

/** The outcomes of a run of a twin, for a summary. */
export const TWIN_OUTCOMES = ["ran", "refused", "not-run", "rejected", "load-error", "parse-error"];

/** The counts of every twin that ran, for a summary. */
export const twinTotals = { twins: 0, runs: 0, problems: 0, outcomes: Object.fromEntries(TWIN_OUTCOMES.map(outcome => [outcome, 0])) };

/**
 * @typedef {{kind: string, at: any, rule: string, statement: any, path: string, original: number, requirement?: number, dom: any}} Twin
 * A twin: the kind and the written place of its target, the statement and
 * the path of the target in the changed document, the index of the
 * original condition, requirement or option, and the changed DOM.
 */

/**
 * The twins of one document.
 * @param {any} dom
 * @returns {Twin[]}
 */
function twinsOf(dom) {
  const text = JSON.stringify(dom);
  /** @type {Twin[]} */
  const twins = [];
  dom.rules.forEach((/** @type {any} */ rule, /** @type {number} */ ruleIndex) => {
    (rule.conditions ?? []).forEach((/** @type {any} */ condition, /** @type {number} */ conditionIndex) => {
      const twin = JSON.parse(text);
      const written = twin.rules[ruleIndex].conditions[conditionIndex];
      twin.rules[ruleIndex].conditions = [{ not: written, ...(written.at ? { at: written.at } : {}) }];
      // The negated condition stands alone, at the first place.
      twins.push({ kind: "condition", at: condition.at, rule: rule.name ?? "?", statement: rule.at, path: "conditions/0", original: conditionIndex, dom: twin });
    });
    (rule.alternatives ?? []).forEach((/** @type {any} */ alternative, /** @type {number} */ alternativeIndex) => {
      // Each test and ranked choice of the body, by its path in the body.
      /** @type {[any, (string | number)[]][]} */
      const pending = [[alternative.expr, []]];
      while (pending.length) {
        const [node, path] = /** @type {[any, (string | number)[]]} */ (pending.pop());
        if (!node || typeof node !== "object") continue;
        if (Array.isArray(node)) {
          node.forEach((item, index) => pending.push([item, [...path, index]]));
          continue;
        }
        /** @param {(copy: any) => void} change */
        const changed = change => {
          const twin = JSON.parse(text);
          let target = twin.rules[ruleIndex].alternatives[alternativeIndex].expr;
          for (const step of path) target = target[step];
          change(target);
          return twin;
        };
        // The path of the node in its statement, as the oracle writes it.
        const place = ["alternatives", alternativeIndex, "expr", ...path].join("/");
        const identity = { rule: rule.name ?? "?", statement: rule.at, path: place, at: node.at };
        if (node.test === "tags") {
          node.requirements.forEach((/** @type {any} */ _requirement, /** @type {number} */ index) => {
            twins.push({ kind: "filter", ...identity, original: index, requirement: index,
              dom: changed(copy => { copy.requirements[index].negated = !copy.requirements[index].negated; }) });
          });
        } else if (node.test === "=" || node.test === "≠") {
          twins.push({ kind: "filter", ...identity, original: 0, dom: changed(copy => { copy.test = copy.test === "=" ? "≠" : "="; }) });
        }
        // The moved option is option 0 of the changed choice.
        if (Array.isArray(node.ranked)) {
          for (let index = 1; index < node.ranked.length; index++) {
            twins.push({ kind: "ranked", ...identity, original: index, dom: changed(copy => { const [moved] = copy.ranked.splice(index, 1); copy.ranked.unshift(moved); }) });
          }
        }
        for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push([value, [...path, key]]);
      }
    });
  });
  return twins;
}

/**
 * Runs the twins of each target of the own documents of a case.
 * @param {{read: (file: string) => string | undefined, pipelinePath: string, own: string[],
 *   runs: {text: string, options: any}[]}} spec
 * @returns {{twins: number, runs: number, outcomes: Record<string, number>, problems: string[]}}
 */
export function twinChecks({ read, pipelinePath, own, runs }) {
  const stats = { twins: 0, runs: 0, outcomes: Object.fromEntries(TWIN_OUTCOMES.map(outcome => [outcome, 0])), problems: /** @type {string[]} */ ([]) };
  let base;
  try {
    base = new Loader50(read);
  } catch (error) {
    // A case whose resources the loader refuses has no twins to run.
    if (error instanceof GencmuError) return stats;
    throw error;
  }
  for (const path of own) {
    let dom;
    try {
      dom = base.documentDom(path, []);
    } catch (error) {
      if (error instanceof GencmuError) continue;
      throw error;
    }
    if (!dom) continue;
    for (const twin of twinsOf(dom)) {
      stats.twins++;
      const where = `the ${twin.kind} twin of ${path}, rule ${twin.rule}, at ${twin.at?.join?.(":") ?? twin.path}, of the original ${twin.kind === "ranked" ? "option" : twin.kind === "filter" ? "requirement" : "condition"} ${twin.original + 1}`;
      let pipeline;
      try {
        const loader = new Loader50(read);
        loader.supplyDom(path, JSON.stringify(twin.dom));
        pipeline = loader.pipeline(pipelinePath);
      } catch (error) {
        if (!(error instanceof GencmuError)) throw error;
        // A twin that the loader refuses runs no text.
        stats.outcomes["load-error"] += runs.length;
        stats.runs += runs.length;
        continue;
      }
      for (const run of runs) {
        stats.runs++;
        let outcome;
        try {
          outcome = withOracle(() => pipeline.parse(run.text, run.options));
        } catch (error) {
          if (!(error instanceof GencmuError)) throw error;
          stats.outcomes["parse-error"]++;
          continue;
        }
        for (const problem of oracleProblems(outcome.checks)) stats.problems.push(`${where}: ${problem}`);
        // Where the target ran, by its identity, and the answer: of its
        // requirement for a test of tags, of the moved option for a ranked
        // choice.
        const statement = JSON.stringify(twin.statement ?? null);
        const seen = outcome.checks.flatMap(check => check.evaluated ?? [])
          .filter(item => item.kind === twin.kind && item.document === path && JSON.stringify(item.statement ?? null) === statement &&
            item.path === twin.path && (twin.kind !== "ranked" || item.option === 0));
        const answer = (/** @type {any} */ item) => twin.requirement !== undefined && item.requirements ? item.requirements[twin.requirement] ?? null : item.answer;
        if (seen.length) stats.outcomes[seen.some(item => answer(item) !== null) ? "ran" : "refused"]++;
        else stats.outcomes[outcome.value.ok ? "not-run" : "rejected"]++;
      }
    }
  }
  twinTotals.twins += stats.twins;
  twinTotals.runs += stats.runs;
  twinTotals.problems += stats.problems.length;
  for (const outcome of TWIN_OUTCOMES) twinTotals.outcomes[outcome] += stats.outcomes[outcome];
  return stats;
}
