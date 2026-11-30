import { PROPERTY_CATALOG } from "../unicode-property-catalog.js";

// Method arities from Engine §10, including short map selectors.
const zero = [
  "span", "children", "present", "without-elision", "tokens", "flags", "classes",
  "first-token", "last-token", "tokens-after-first", "onward", "following-tokens",
  "preceding-tokens", "starts-input", "ends-input", "source-text",
  "decomposed-source-text", "verbatim-text", "keys", "union", "error-free",
];
const unary = [
  "without-elision-except", "parse", "has", "has-value", "select", "overlaps",
  "classify", "all", "split", "ngrams", "at-most",
];

/**
 * The arity of each of these methods.
 * @param {string[]} names
 * @param {number} min
 * @param {number} max
 * @returns {[string, {min: number, max: number}][]}
 */
const arity = (names, min, max) => names.map(name => [name, { min, max }]);

export const methods50 = new Map([
  ...arity(zero, 0, 0),
  ...arity(unary, 1, 1),
  ...arity(["any", "join"], 0, 1),
  ...arity(["followed-by", "preceded-by"], 1, Infinity),
]);

/**
 * @param {any} name
 * @param {any} unicode
 */
export function validProperty50(name, unicode) {
  return typeof name === "string" && (/^(?!.*--)[a-zA-Z][a-zA-Z0-9_-]*$/.test(name) ||
    (name !== "_Elided" && (unicode ? unicode.canonicalTag(name) === name :
      Object.hasOwn(PROPERTY_CATALOG.tags, name))));
}

// The signatures of the comparisons, which the runtime does not enforce on
// its own: the static evaluator checks them on the possible types of the
// operands, and a run of the oracle on the concrete operands of each
// demanded use (docs/engine.md, "Static evaluation").

/** The comparisons whose operands need one type, a list or key sets. */
export const COMPARED = new Set(["=", "≠", "∈", "∉", "⊆", "⊈"]);

/**
 * The fault of a comparison or a sum on the possible types of its operands
 * (docs/engine.md, "Static evaluation"): each combination of the known
 * types must fit the signature. One type that fits and another that does
 * not is a fault. An unknown type takes no part.
 * @param {string} op
 * @param {Set<string>} left
 * @param {Set<string>} right
 * @returns {string | undefined}
 */
export function comparisonFault(op, left, right) {
  /** @param {Set<string>} types */
  const known = types => [...types].filter(type => type !== "unknown").map(type => type === "span" ? "string" : type);
  const [a, b] = [known(left), known(right)];
  if (op === "=" || op === "≠") {
    const comparable = new Set(["string", "number", "truth", "bag"]);
    if (a.some(x => b.some(y => x !== y || !comparable.has(x)))) return `${op} requires comparable operands of one type`;
  }
  if (op === "∈" || op === "∉") {
    if (b.some(type => type !== "list")) return `${op} requires a list on its right`;
    if (a.some(type => type !== "string" && type !== "number")) return `${op} requires compatible operands`;
  }
  if ((op === "⊆" || op === "⊈") && [...a, ...b].some(type => type !== "bag")) return `${op} requires key sets`;
  if (["<", "≤", ">", "≥", "+"].includes(op) && [...a, ...b].some(type => type !== "number")) return `${op} requires number operands`;
  return undefined;
}
