export type VersionSite = {
    name: string;
    index: number;
};
/**
 * @typedef {{name: string, index: number}} VersionSite the version of a constant whose value holds a use
 */
/**
 * The index of the version that a use of a name selects, or -1 where none.
 * @param {string} name
 * @param {VersionSite | null | undefined} self the version that holds the use
 * @param {number} count the number of versions of the name
 */
export declare function versionIndex(name: string, self: VersionSite | null | undefined, count: number): number;
/** @param {VersionSite} site */
export declare const versionKey: (site: VersionSite) => string;
