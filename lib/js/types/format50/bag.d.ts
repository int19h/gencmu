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
    value?: any;
    constant?: any;
    evidence?: boolean;
};
/** @typedef {{document?: string, at?: [number, number], value?: any, constant?: any, evidence?: boolean}} Site the written place of an entry, its written payload, the version that holds it, and whether it gives evidence to an engine membership in a run of the oracle */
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
    constructor();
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
     * Whether the entry that wins a key has evidence, as a run of the oracle
     * tracks it for engine memberships (docs/engine.md, "Static evaluation"). An
     * entry with no written place comes from an input token or a node, whose
     * memberships the engine validated. A written place has evidence only
     * where it says so. A copy and a splat keep the evidence of their source.
     * An absent key needs none.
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
