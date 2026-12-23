export type Natural = number | bigint;
/**
 * The natural of a decimal literal.
 * @param {string} text
 * @returns {Natural}
 */
export declare function naturalOf(text: string): Natural;
/**
 * Whether a value is a natural.
 * @param {unknown} value
 * @returns {value is Natural}
 */
export declare function isNatural(value: unknown): value is Natural;
/**
 * Whether a value is a number of the evaluator, of either form.
 * @param {unknown} value
 * @returns {value is Natural}
 */
export declare function isNumber(value: unknown): value is Natural;
/**
 * The exact sum of two naturals. A sum of two small naturals stays a
 * number while it is exact.
 * @param {Natural} left
 * @param {Natural} right
 * @returns {Natural}
 */
export declare function addNaturals(left: Natural, right: Natural): Natural;
/**
 * The smaller of two naturals.
 * @param {Natural} left
 * @param {Natural} right
 * @returns {Natural}
 */
export declare function minNatural(left: Natural, right: Natural): Natural;
/**
 * The order of two naturals, for a sort.
 * @param {Natural} left
 * @param {Natural} right
 * @returns {number}
 */
export declare function compareNaturals(left: Natural, right: Natural): number;
/**
 * The JSON text of a value that can hold naturals: a string, a number or a
 * list of such values. A bigint becomes an object that holds its decimal
 * digits. Such a value holds no other object, so the texts of two values
 * are equal exactly where the values are.
 * @param {unknown} value
 * @returns {string}
 */
export declare function naturalJSON(value: unknown): string;
