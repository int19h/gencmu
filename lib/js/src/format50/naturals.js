// The natural numbers of format 50, exact at any size (docs/engine.md,
// "Number bounds"). A natural is a number up to Number.MAX_SAFE_INTEGER
// and a bigint above it. So two equal naturals have one form, and === and
// a Set compare them by value. Only a store bounds a natural, at 255.

/** @typedef {number | bigint} Natural */

const SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/**
 * The canonical form of a natural.
 * @param {bigint} value
 * @returns {Natural}
 */
function canonical(value) {
  return value <= SAFE ? Number(value) : value;
}

/**
 * The natural of a decimal literal.
 * @param {string} text
 * @returns {Natural}
 */
export function naturalOf(text) {
  return canonical(BigInt(text));
}

/**
 * Whether a value is a natural.
 * @param {unknown} value
 * @returns {value is Natural}
 */
export function isNatural(value) {
  return typeof value === "bigint" || typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/**
 * Whether a value is a number of the evaluator, of either form.
 * @param {unknown} value
 * @returns {value is Natural}
 */
export function isNumber(value) {
  return typeof value === "number" || typeof value === "bigint";
}

/**
 * The exact sum of two naturals. A sum of two small naturals stays a
 * number while it is exact.
 * @param {Natural} left
 * @param {Natural} right
 * @returns {Natural}
 */
export function addNaturals(left, right) {
  if (typeof left === "number" && typeof right === "number") {
    const sum = left + right;
    if (Number.isSafeInteger(sum)) return sum;
  }
  return canonical(BigInt(left) + BigInt(right));
}

/**
 * The smaller of two naturals.
 * @param {Natural} left
 * @param {Natural} right
 * @returns {Natural}
 */
export function minNatural(left, right) {
  return left <= right ? left : right;
}

/**
 * The order of two naturals, for a sort.
 * @param {Natural} left
 * @param {Natural} right
 * @returns {number}
 */
export function compareNaturals(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

/**
 * The JSON text of a value that can hold naturals: a string, a number or a
 * list of such values. A bigint becomes an object that holds its decimal
 * digits. Such a value holds no other object, so the texts of two values
 * are equal exactly where the values are.
 * @param {unknown} value
 * @returns {string}
 */
export function naturalJSON(value) {
  return JSON.stringify(value, (_, item) => typeof item === "bigint" ? { bigint: item.toString() } : item);
}
