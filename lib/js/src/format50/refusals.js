// The precise refusals of format 50: errors for a valid form that the
// engine cannot yet load or run. Each one carries a mark of its kind, so a
// test or a tool tells a refusal from another error by the mark, never by
// the text of its message. A copy of an error with a new location keeps the
// mark through its cause.

/** @type {WeakSet<Error>} */
const marked = new WeakSet();

/**
 * Marks an error as a precise refusal of a valid form.
 * @template {Error} E
 * @param {E} error
 * @returns {E}
 */
export function refusal(error) {
  marked.add(error);
  return error;
}

/**
 * Whether an error, or an error that it copies, is a precise refusal.
 * @param {unknown} error
 * @returns {boolean}
 */
export function isRefusal(error) {
  for (let current = error; current instanceof Error; current = /** @type {any} */ (current).cause) {
    if (marked.has(current)) return true;
  }
  return false;
}
