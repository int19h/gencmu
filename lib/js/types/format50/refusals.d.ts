/**
 * Marks an error as a precise refusal of a valid form.
 * @template {Error} E
 * @param {E} error
 * @returns {E}
 */
export declare function refusal<E extends Error>(error: E): E;
/**
 * Whether an error, or an error that it copies, is a precise refusal.
 * @param {unknown} error
 * @returns {boolean}
 */
export declare function isRefusal(error: unknown): boolean;
