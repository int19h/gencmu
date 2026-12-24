// The owner and the step of a condition (docs/engine.md, "4. Recognition").
// The productions of rules and helpers and the frames of ranked options all
// ask here, so a condition has one step, whatever code installs it.
import { bindingTests50 } from "./dom.js";
import { listsReadyAt } from "./list-presence.js";

/**
 * One route through an alternative, as the production of one owner reads it.
 * @typedef {object} OwnerRoute
 * @property {(name: string) => number | undefined} at the position of the symbol that binds a name, or that completes `$`; -1 where the entry frame has the binding; undefined where this owner never has it
 * @property {any} production
 */

/**
 * The position whose advance makes a condition ready, with -1 for the
 * prediction. The answer is null where this owner does not run the condition,
 * because the route lacks a capture that it reads or because another owner
 * has it.
 * @param {any} condition the condition as the route leaves it
 * @param {Iterable<string>} reads the names that it reads
 * @param {OwnerRoute} route
 * @param {any} [written] the clause of format 50 before the route decided any part of it
 * @returns {number | null}
 */
export function conditionStep(condition, reads, { at, production }, written) {
  let last = listsReadyAt(condition, production);
  for (const name of reads) {
    const position = at(name);
    if (position === undefined) return null;
    last = Math.max(last, position);
  }
  // A declaration alone does not settle a binding test. A route that binds the
  // capture waits for the binding, also where no part of the test is left.
  if (written) for (const name of bindingTests50(written)) last = Math.max(last, at(name) ?? -1);
  return last;
}
