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

/**
 * The declaration and scope of a constant read.
 * @internal
 * @param {Map<string, {record:any, document:string}[]>} constants
 * @param {string} name
 * @param {VersionSite | null} [self]
 */
export function boundConstant50(constants, name, self = null) {
  const versions = constants.get(name);
  const index = versionIndex(name, self, versions?.length ?? 0);
  const version = versions?.[index];
  return version && { ...version, site: { name, index } };
}

/**
 * Bind a unary function's name and current item to the same argument.
 * The caller supplies either a value or a written reference to it.
 * @internal
 * @template T
 * @param {{names: Map<string,T>, items:T[], origins?: Map<string, any>, itemOrigins?: any[]}} scope
 * @param {string} formal
 * @param {T} argument
 * @param {any} [origin] the origin of the binding that supplied the argument
 */
export function bindFunctionScope50(scope, formal, argument, origin = null) {
  const names = new Map(scope.names);
  if (formal) names.set(formal, argument);
  // The origin of the binding that supplied the argument: a splice or a
  // compound capture, or null. Node equality reads it (evaluate.js,
  // bindingOrigin).
  const origins = new Map(scope.origins ?? []);
  if (formal) origins.set(formal, origin);
  return { names, items: [...scope.items, argument], origins, itemOrigins: [...scope.itemOrigins ?? [], origin] };
}

/** @param {VersionSite} site */
export const versionKey = site => `${site.name}@${site.index}`;
