/**
 * Work counts of the format 50 engine, for the cost measurements of its
 * tests: the values that bags compute, the writes into bags, the lookups of
 * one key, and the parts that string joins share. A caller resets them.
 */
export declare const counts50: {
    values: number;
    writes: number;
    lookups: number;
    joinParts: number;
};
export type Site = {
    document?: string;
    at?: [number, number];
    kind?: string;
    value?: any;
    constant?: any;
    evidence?: boolean;
};
/** @typedef {{document?: string, at?: [number, number], kind?: string, value?: any, constant?: any, evidence?: boolean}} Site the written place of an entry, its written kind and payload, the version that holds it, and whether it gives evidence to an engine membership */
/** A key that names a class (engine §3.7). */
export declare const CLASS_KEY: RegExp;
/** The entry of a key with no value. */
export declare const BARE: Readonly<{
    bare: true;
}>;
/**
 * A written value whose expression runs once, and only when a reader needs
 * the payload.
 */
export declare class Deferred {
    compute: () => any;
    done: boolean;
    computing: boolean;
    /** @type {any} */
    payload: any;
    /** @param {() => any} compute */
    constructor(compute: () => any);
    force(): any;
    /** @private */
    private run;
}
export type Entry = typeof BARE | {
    deferred: Deferred;
};
/**
 * A key with no value, or a key with a value that runs on demand.
 * @typedef {typeof BARE | {deferred: Deferred}} Entry
 */
/**
 * An entry with a value.
 * @param {any} payload a payload, or a deferred computation of one
 * @returns {Entry}
 */
export declare function valued(payload: any): Entry;
export declare class Bag {
    /** @type {any[]} */
    writes: any[];
    /** @type {Map<string, any>} */
    resolved: Map<string, any>;
    /** @type {string[] | null} */
    keyList: string[] | null;
    /** @type {Set<string>} */
    resolving: Set<string>;
    /** Whether a walk of the keys of the bag runs. */
    listing: boolean;
    constructor();
    /**
     * Runs a walk of the keys of the bag. A splat whose source reaches this
     * bag again is a cycle of constants, which fails at that splat
     * (docs/notation.md, "Constants").
     * @template T
     * @param {() => T} walk
     * @returns {T}
     */
    listed<T>(walk: () => T): T;
    /**
     * A bag that holds these entries, in key order.
     * @param {Iterable<[string, Entry]>} entries
     */
    static from(entries: Iterable<[string, Entry]>): Bag;
    /**
     * Writes one entry under each key.
     * @param {string[]} keys
     * @param {any} entry BARE, or an entry with a value
     * @param {(() => boolean) | null} guard
     * @param {Site} [site] the written place of the entry
     */
    write(keys: string[], entry: any, guard: (() => boolean) | null, site?: Site): void;
    /**
     * Writes the entry that `source` has for `key`, where it has one.
     * @param {string} key
     * @param {() => Bag} source
     * @param {(() => boolean) | null} guard
     * @param {Site} [site]
     */
    copy(key: string, source: () => Bag, guard: (() => boolean) | null, site?: Site): void;
    /**
     * Removes a key.
     * @param {string} key
     * @param {(() => boolean) | null} guard
     * @param {Site} [site]
     */
    delete(key: string, guard: (() => boolean) | null, site?: Site): void;
    /**
     * Writes each entry of a bag as it is.
     * @param {() => Bag} source
     * @param {(() => boolean) | null} guard
     * @param {Site} [site]
     */
    splat(source: () => Bag, guard: (() => boolean) | null, site?: Site): void;
    /**
     * The winning entry for a key with the written place of its writer, or
     * null where the key is absent. A copy and a splat give the place of the
     * entry in their source where it has one, and their own place otherwise.
     * The static checks read it for the site of a diagnostic.
     * @param {string} key
     * @returns {{entry: Entry, site: Site | undefined} | null}
     */
    winner(key: string): {
        entry: Entry;
        site: Site | undefined;
    } | null;
    /**
     * The write of this bag that gives a key its entry, with its kind and its
     * written place, or null where the key is absent.
     * @param {string} key
     * @returns {{kind: string, site: Site | undefined} | null}
     */
    topWrite(key: string): {
        kind: string;
        site: Site | undefined;
    } | null;
    /**
     * The written entry that installs a key: the first write on the path to
     * the winning entry that has a written place. A layer of a node, such as
     * its defaults or its primary, has none, so the search goes into it.
     * @param {string} key
     * @returns {Site | undefined}
     */
    writerSite(key: string): Site | undefined;
    /**
     * The written deletion that makes a key absent, if a deletion does.
     * @param {string} key
     * @returns {Site | undefined}
     */
    deletionSite(key: string): Site | undefined;
    /**
     * The present keys that a test admits, so that the guards of the
     * writes of other keys stay dormant. A splat runs its guard and then its
     * source, as a read of all keys does.
     * @param {(key: string) => boolean} test
     * @returns {string[]}
     */
    keysWhere(test: (key: string) => boolean): string[];
    /**
     * The keys a reader of this bag can name explicitly. A failed splat can
     * still affect other keys. The caller reads each candidate separately
     * against the complete writer order.
     */
    candidateKeys(): any[];
    /** Read the splats that can affect a key outside the candidate set. */
    readUnlistedKey(): void;
    /**
     * Whether the entry that wins a key has evidence for an engine membership
     * (docs/engine.md, "Engine-tag provenance"). An entry with no written place
     * comes from an input token or a node, whose memberships the engine
     * checked. A written place has evidence only where it says so. A copy and
     * a splat keep the evidence of their source. An absent key needs none.
     * @param {string} key
     * @returns {boolean}
     */
    evidenceOf(key: string): boolean;
    /**
     * The winning entry for a key, or null where the key is absent.
     * @param {string} key
     */
    entry(key: string): any;
    /**
     * @param {string} key
     * @returns {Entry | null}
     */
    resolve(key: string): Entry | null;
    /** @param {string} key */
    has(key: string): boolean;
    /** @param {string} key */
    hasValue(key: string): boolean;
    /**
     * The payload of a key, or undefined where it has none.
     * @param {string} key
     * @returns {any}
     */
    value(key: string): any;
    /** The present keys, in code point order. */
    keys(): string[];
    get size(): number;
}
/**
 * A bag of bare keys.
 * @param {Iterable<string>} keys
 */
export declare function keySet(keys: Iterable<string>): Bag;
/** The place of an entry that a permission set or closed data gives: it has no evidence. */
export declare const WITHOUT_EVIDENCE: Readonly<{
    evidence: false;
}>;
/** A read-only set of the keys that a view admits. */
export declare class KeyView extends Bag {
    source: Bag;
    keep: (key: string) => boolean;
    /** @param {Bag} source @param {(key:string)=>boolean} keep */
    constructor(source: Bag, keep: (key: string) => boolean);
    /** @override @param {string} key */
    resolve(key: string): Readonly<{
        bare: true;
    }> | null;
    /** @override @param {string} key */
    writerSite(key: string): Readonly<{
        evidence: false;
    }> | undefined;
    /** @override @param {string} key */
    winner(key: string): {
        entry: Readonly<{
            bare: true;
        }>;
        site: Readonly<{
            evidence: false;
        }> | undefined;
    } | null;
    /** @override @param {string} key */
    topWrite(key: string): {
        kind: string;
        site: Readonly<{
            evidence: false;
        }> | undefined;
    } | null;
    /** @override @param {string} key */
    evidenceOf(key: string): boolean;
    /** @override @param {(key:string)=>boolean} test */
    keysWhere(test: (key: string) => boolean): string[];
    /** @override */
    keys(): string[];
}
/**
 * A key set whose entries carry the evidence that a function gives each
 * key, for a run of the oracle.
 * @param {Iterable<string>} keys
 * @param {(key: string) => boolean} evidence
 */
export declare function evidencedKeySet(keys: Iterable<string>, evidence: (key: string) => boolean): Bag;
/**
 * A payload with the evidence of every engine entry inside it cleared, as
 * the stage boundary clears it in a run of the oracle.
 * @param {any} value
 * @returns {any}
 */
export declare function withoutNestedEvidence(value: any): any;
/**
 * Whether every present entry of a bag has no value.
 * @param {Bag} bag
 */
export declare function isKeySet(bag: Bag): boolean;
