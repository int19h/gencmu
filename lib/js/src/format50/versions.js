// The version of a constant that a use selects (docs/notation.md,
// "Constants"). Inside version k of a constant, a use of its own name
// selects version k − 1. Every other use selects the final version. The
// runtime evaluator and the static evaluator both read this rule, and no
// other code selects a version.

/**
 * @typedef {{name: string, index: number}} VersionSite the version of a constant whose value holds a use
 */

/**
 * The index of the version that a use of a name selects, or -1 where none.
 * @param {string} name
 * @param {VersionSite | null | undefined} self the version that holds the use
 * @param {number} count the number of versions of the name
 */
export function versionIndex(name, self, count) {
  if (!count) return -1;
  return self && self.name === name ? self.index - 1 : count - 1;
}

/** @param {VersionSite} site */
export const versionKey = site => `${site.name}@${site.index}`;
