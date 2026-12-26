// The shared cases of tests/engine and tests/notation on the format 50
// loader, through their format 50 translations. They take about an hour in
// one process, so PARTS test files run them, each in a process of its own.
// A new case lands in a part by its place in the list.
// Set SHARED50_LIMIT to run fewer cases of each family.
import { PARTS, sharedPart } from "./format50-cases.js";
import { registerKnown } from "./known50.js";

export { PARTS };

/**
 * A case without a format 50 source is skipped.
 * A failure listed with its cause in known-failing50.json stays a todo.
 * @param {number} part from 1 to PARTS
 */
export function testSharedPart(part) {
  const limit = Number(process.env.SHARED50_LIMIT ?? Infinity);
  for (const [name, { run }] of sharedPart(part, limit)) registerKnown(name, run());
}
