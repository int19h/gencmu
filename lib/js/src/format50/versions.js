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
  return version && { ...version, site: { name: constantName50(name), index } };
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

/**
 * A read that names its version. An inlined argument moves from the scope
 * of its call to the scope of the function, where the names of the two
 * scopes select another version. So the argument reads those names by
 * version (pinVersions50).
 * @param {VersionSite} site
 */
const pinnedName = site => `${site.name}@${site.index}`;

/** The name of the constant that a read names, with or without a version. @internal @param {string} name */
export const constantName50 = name => name.split("@", 1)[0];

/**
 * The versions of each constant of a stage by its name. A read that names
 * its version finds the versions up to that one, so that it selects it as
 * the final version.
 * @internal
 * @extends {Map<string, {record: any, document: string}[]>}
 */
export class ConstantVersions50 extends Map {
  /** @override @param {string} name */
  get(name) {
    const at = name.indexOf("@");
    return at < 0 ? super.get(name) : super.get(name.slice(0, at))?.slice(0, Number(name.slice(at + 1)) + 1);
  }

  /** @override @param {string} name */
  has(name) {
    return super.has(constantName50(name));
  }
}

/**
 * An expression for a move from one scope to another. A read of the
 * constant of either scope names the version that it selects in the first
 * one. Every other name selects its final version in both scopes. A part
 * without such a read stays the same object.
 * @internal
 * @param {any} node
 * @param {VersionSite | null} from
 * @param {VersionSite | null} to
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {(part: any, copy: any) => void} [copied] receives each part that changes, with its copy
 * @returns {any}
 */
export function pinVersions50(node, from, to, constants, copied) {
  if (from?.name === to?.name && from?.index === to?.index) return node;
  /** @param {any} part @returns {any} */
  const pin = part => {
    if (!part || typeof part !== "object") return part;
    /** @type {any} */
    let copy = part;
    for (const [key, child] of Object.entries(part)) {
      if (key === "at") continue;
      let next = pin(child);
      if ((key === "apply" || key === "const" || key === "constant") && (child === from?.name || child === to?.name)) {
        const index = versionIndex(child, from, constants.get(child)?.length ?? 0);
        if (index >= 0) next = pinnedName({ name: child, index });
      }
      if (next === child) continue;
      if (copy === part) copy = Array.isArray(part) ? part.slice() : { ...part };
      copy[key] = next;
    }
    if (copy !== part) copied?.(part, copy);
    return copy;
  };
  return pin(node);
}
