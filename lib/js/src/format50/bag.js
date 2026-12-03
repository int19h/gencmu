// The bag of a node, a constant or a token (engine §3.7). A key is absent,
// present with no value, or present with a value. A bag is an ordered list
// of writes. A later write wins for its key. A reader of one key looks for
// the winning write from the last write back, so a hidden write is never
// evaluated, and its errors never surface.

import { GencmuError } from "../errors.js";
import { compareCodePoints } from "../tags.js";

/**
 * Work counts of the format 50 engine, for the cost measurements of its
 * tests: the values that bags compute, the writes into bags, the lookups of
 * one key, and the parts that string joins share. A caller resets them.
 */
export const counts50 = { values: 0, writes: 0, lookups: 0, joinParts: 0 };

/** @typedef {{document?: string, at?: [number, number], kind?: string, value?: any, constant?: any, evidence?: boolean}} Site the written place of an entry, its written kind and payload, the version that holds it, and whether it gives evidence to an engine membership */

/** A key that names a class (engine §3.7). */
export const CLASS_KEY = /^[A-Z](.*[A-Z])?$/;

/** The entry of a key with no value. */
export const BARE = Object.freeze({ bare: true });

// A value can read a value of a child, which reads a value of its own
// child. A long run of one rule nests these reads as deep as the tree. A
// read that is deeper than DEPTH stops, and the outermost read runs that
// deeper value first, so the host stack stays bounded (engine §3.7).
const DEPTH = 64;
let depth = 0;

/** The signal that a read went too deep. It is not an error of a grammar. */
class TooDeep {
  /** @param {Deferred} deferred */
  constructor(deferred) {
    this.deferred = deferred;
  }
}

/**
 * A written value whose expression runs once, and only when a reader needs
 * the payload.
 */
export class Deferred {
  /** @param {() => any} compute */
  constructor(compute) {
    this.compute = compute;
    this.done = false;
    this.computing = false;
    /** @type {any} */
    this.payload = undefined;
  }

  force() {
    if (this.done) return this.payload;
    if (depth > 0) return this.run();
    // The outermost read. Each value that went too deep runs first, from a
    // short stack, and then the reads above it run again. A value that is
    // done keeps its payload, so each run gets further.
    const pending = [/** @type {Deferred} */ (this)];
    while (pending.length) {
      const next = /** @type {Deferred} */ (pending.at(-1));
      if (next.done) {
        pending.pop();
        continue;
      }
      try {
        next.run();
        pending.pop();
      } catch (signal) {
        if (!(signal instanceof TooDeep)) throw signal;
        pending.push(signal.deferred);
      }
    }
    return this.payload;
  }

  /** @private */
  run() {
    if (this.done) return this.payload;
    if (depth >= DEPTH) throw new TooDeep(this);
    // A value that its own computation reads is a term that reads the bag
    // that it builds (docs/engine.md, "Load and specialization").
    if (this.computing) throw new GencmuError("grammar", "a term cannot read the bag of $, which the term builds");
    this.computing = true;
    depth++;
    counts50.values++;
    try {
      this.payload = this.compute();
      this.done = true;
    } finally {
      depth--;
      this.computing = false;
    }
    return this.payload;
  }
}

/**
 * A key with no value, or a key with a value that runs on demand.
 * @typedef {typeof BARE | {deferred: Deferred}} Entry
 */

/**
 * An entry with a value.
 * @param {any} payload a payload, or a deferred computation of one
 * @returns {Entry}
 */
export function valued(payload) {
  return { deferred: payload instanceof Deferred ? payload : new Deferred(() => payload) };
}

/**
 * A guard or a gate that runs once.
 * @param {(() => boolean) | null} test
 */
function once(test) {
  if (test === null) return null;
  let known;
  return () => (known ??= test());
}

export class Bag {
  constructor() {
    /** @type {any[]} */
    this.writes = [];
    /** @type {Map<string, any>} */
    this.resolved = new Map();
    /** @type {string[] | null} */
    this.keyList = null;
    /** @type {Set<string>} */
    this.resolving = new Set();
    /** Whether a walk of the keys of the bag runs. */
    this.listing = false;
  }

  /**
   * Runs a walk of the keys of the bag. A splat whose source reaches this
   * bag again is a cycle of constants, which fails at that splat
   * (docs/notation.md, "Constants").
   * @template T
   * @param {() => T} walk
   * @returns {T}
   */
  listed(walk) {
    if (this.listing) {
      const site = this.writes.find(write => write.kind === "splat")?.site;
      const name = site?.value?.const;
      throw new GencmuError("grammar", name !== undefined ? `a cycle of constants reaches $${name}` : "a splat of a bag reaches the same bag",
        { ...(site?.document ? { document: site.document } : {}), ...(site?.at ? { line: site.at[0], column: site.at[1] } : {}) });
    }
    this.listing = true;
    try {
      return walk();
    } finally {
      this.listing = false;
    }
  }

  /**
   * A bag that holds these entries, in key order.
   * @param {Iterable<[string, Entry]>} entries
   */
  static from(entries) {
    const bag = new Bag();
    for (const [key, entry] of entries) bag.write([key], entry, null);
    return bag;
  }

  /**
   * Writes one entry under each key.
   * @param {string[]} keys
   * @param {any} entry BARE, or an entry with a value
   * @param {(() => boolean) | null} guard
   * @param {Site} [site] the written place of the entry
   */
  write(keys, entry, guard, site) {
    counts50.writes++;
    this.writes.push({ kind: "write", keys: new Set(keys), entry, guard: once(guard), site });
  }

  /**
   * Writes the entry that `source` has for `key`, where it has one.
   * @param {string} key
   * @param {() => Bag} source
   * @param {(() => boolean) | null} guard
   * @param {Site} [site]
   */
  copy(key, source, guard, site) {
    this.writes.push({ kind: "copy", key, source: new Deferred(source), guard: once(guard), site });
  }

  /**
   * Removes a key.
   * @param {string} key
   * @param {(() => boolean) | null} guard
   * @param {Site} [site]
   */
  delete(key, guard, site) {
    this.writes.push({ kind: "delete", key, guard: once(guard), site });
  }

  /**
   * Writes each entry of a bag as it is.
   * @param {() => Bag} source
   * @param {(() => boolean) | null} guard
   * @param {Site} [site]
   */
  splat(source, guard, site) {
    this.writes.push({ kind: "splat", source: new Deferred(source), guard: once(guard), site });
  }

  /**
   * The winning entry for a key with the written place of its writer, or
   * null where the key is absent. A copy and a splat give the place of the
   * entry in their source where it has one, and their own place otherwise.
   * The static checks read it for the site of a diagnostic.
   * @param {string} key
   * @returns {{entry: Entry, site: Site | undefined} | null}
   */
  winner(key) {
    for (let index = this.writes.length - 1; index >= 0; index--) {
      const write = this.writes[index];
      if (write.kind === "write") {
        if (!write.keys.has(key) || (write.guard && !write.guard())) continue;
        return { entry: write.entry, site: write.site };
      }
      if (write.kind === "delete") {
        if (write.key !== key || (write.guard && !write.guard())) continue;
        return null;
      }
      if (write.kind === "copy" && (write.key !== key || (write.guard && !write.guard()))) continue;
      if (write.kind === "splat" && write.guard && !write.guard()) continue;
      const found = write.source.force().winner(key);
      if (found === null) continue;
      return { entry: found.entry, site: found.site ?? write.site };
    }
    return null;
  }

  /**
   * The write of this bag that gives a key its entry, with its kind and its
   * written place, or null where the key is absent.
   * @param {string} key
   * @returns {{kind: string, site: Site | undefined} | null}
   */
  topWrite(key) {
    for (let index = this.writes.length - 1; index >= 0; index--) {
      const write = this.writes[index];
      if (write.kind === "write") {
        if (!write.keys.has(key) || (write.guard && !write.guard())) continue;
        return { kind: "write", site: write.site };
      }
      if (write.kind === "delete") {
        if (write.key !== key || (write.guard && !write.guard())) continue;
        return null;
      }
      if (write.kind === "copy" && (write.key !== key || (write.guard && !write.guard()))) continue;
      if (write.kind === "splat" && write.guard && !write.guard()) continue;
      if (write.source.force().entry(key) === null) continue;
      return { kind: write.kind, site: write.site };
    }
    return null;
  }

  /**
   * The written entry that installs a key: the first write on the path to
   * the winning entry that has a written place. A layer of a node, such as
   * its defaults or its primary, has none, so the search goes into it.
   * @param {string} key
   * @returns {Site | undefined}
   */
  writerSite(key) {
    for (let index = this.writes.length - 1; index >= 0; index--) {
      const write = this.writes[index];
      if (write.kind === "write") {
        if (!write.keys.has(key) || (write.guard && !write.guard())) continue;
        return write.site;
      }
      if (write.kind === "delete") {
        if (write.key !== key || (write.guard && !write.guard())) continue;
        return undefined;
      }
      if (write.kind === "copy" && (write.key !== key || (write.guard && !write.guard()))) continue;
      if (write.kind === "splat" && write.guard && !write.guard()) continue;
      const source = write.source.force();
      if (source.entry(key) === null) continue;
      return write.site?.at !== undefined ? write.site : source.writerSite(key);
    }
    return undefined;
  }

  /**
   * The written deletion that makes a key absent, if a deletion does.
   * @param {string} key
   * @returns {Site | undefined}
   */
  deletionSite(key) {
    for (let index = this.writes.length - 1; index >= 0; index--) {
      const write = this.writes[index];
      if (write.kind === "write") {
        if (!write.keys.has(key) || (write.guard && !write.guard())) continue;
        return undefined;
      }
      if (write.kind === "delete") {
        if (write.key !== key || (write.guard && !write.guard())) continue;
        return write.site;
      }
      if (write.kind === "copy" && (write.key !== key || (write.guard && !write.guard()))) continue;
      if (write.kind === "splat" && write.guard && !write.guard()) continue;
      const source = write.source.force();
      if (source.entry(key) !== null) return undefined;
      const inner = write.kind === "splat" ? source.deletionSite(key) : undefined;
      if (inner) return inner;
    }
    return undefined;
  }

  /**
   * The present keys that a test admits, so that the guards of the
   * writes of other keys stay dormant. A splat runs its guard and then its
   * source, as a read of all keys does.
   * @param {(key: string) => boolean} test
   * @returns {string[]}
   */
  keysWhere(test) {
    return this.listed(() => {
      const candidates = new Set();
      for (const write of this.writes) {
        if (write.kind === "write") {
          for (const key of write.keys) if (test(key)) candidates.add(key);
        } else if (write.kind === "copy") {
          if (test(write.key)) candidates.add(write.key);
        } else if (write.kind === "splat" && (!write.guard || write.guard())) {
          for (const key of write.source.force().keysWhere(test)) candidates.add(key);
        }
      }
      return [...candidates].sort(compareCodePoints).filter(key => this.has(key));
    });
  }

  /**
   * The keys a reader of this bag can name explicitly. A failed splat can
   * still affect other keys. The caller reads each candidate separately
   * against the complete writer order.
   */
  candidateKeys() {
    const candidates = new Set();
    const seen = new Set();
    const pending = [this];
    while (pending.length) {
      const bag = /** @type {Bag} */ (pending.pop());
      if (seen.has(bag)) continue;
      seen.add(bag);
      for (const write of bag.writes) {
        if (write.kind === "write") {
          for (const key of write.keys) candidates.add(key);
        } else if (write.kind === "splat") {
          try {
            if (!write.guard || write.guard()) pending.push(write.source.force());
          } catch (error) {
            if (!(error instanceof GencmuError)) throw error;
          }
        } else {
          candidates.add(write.key);
        }
      }
    }
    return [...candidates].sort(compareCodePoints);
  }

  /** Read the splats that can affect a key outside the candidate set. */
  readUnlistedKey() {
    this.listed(() => {
      for (let index = this.writes.length - 1; index >= 0; index--) {
        const write = this.writes[index];
        if (write.kind === "splat" && (!write.guard || write.guard())) {
          write.source.force().readUnlistedKey();
        }
      }
    });
  }

  /**
   * Whether the entry that wins a key has evidence for an engine membership
   * (docs/engine.md, "Engine-tag provenance"). An entry with no written place
   * comes from an input token or a node, whose memberships the engine
   * checked. A written place has evidence only where it says so. A copy and
   * a splat keep the evidence of their source. An absent key needs none.
   * @param {string} key
   * @returns {boolean}
   */
  evidenceOf(key) {
    for (let index = this.writes.length - 1; index >= 0; index--) {
      const write = this.writes[index];
      if (write.kind === "write") {
        if (!write.keys.has(key) || (write.guard && !write.guard())) continue;
        return write.site ? write.site.evidence === true : true;
      }
      if (write.kind === "delete") {
        if (write.key !== key || (write.guard && !write.guard())) continue;
        return true;
      }
      if (write.kind === "copy" && (write.key !== key || (write.guard && !write.guard()))) continue;
      if (write.kind === "splat" && write.guard && !write.guard()) continue;
      const source = write.source.force();
      if (!source.has(key)) continue;
      return source.evidenceOf(key);
    }
    return true;
  }

  /**
   * The winning entry for a key, or null where the key is absent.
   * @param {string} key
   */
  entry(key) {
    if (this.resolved.has(key)) return this.resolved.get(key);
    if (this.resolving.has(key)) throw new GencmuError("grammar", `the key ${key} of a bag reads itself`);
    this.resolving.add(key);
    try {
      const found = this.resolve(key);
      this.resolved.set(key, found);
      return found;
    } finally {
      this.resolving.delete(key);
    }
  }

  /**
   * @param {string} key
   * @returns {Entry | null}
   */
  resolve(key) {
    counts50.lookups++;
    let found = null;
    for (let index = this.writes.length - 1; index >= 0; index--) {
      const write = this.writes[index];
      if (write.kind === "write") {
        if (!write.keys.has(key) || (write.guard && !write.guard())) continue;
        found = write.entry;
        break;
      }
      if (write.kind === "delete") {
        if (write.key !== key || (write.guard && !write.guard())) continue;
        break;
      }
      if (write.kind === "copy") {
        if (write.key !== key || (write.guard && !write.guard())) continue;
        const source = write.source.force();
        const entry = source.entry(key);
        if (entry === null) continue;
        found = entry;
        break;
      }
      if (write.guard && !write.guard()) continue;
      const entry = write.source.force().entry(key);
      if (entry !== null) {
        found = entry;
        break;
      }
    }
    return found;
  }

  /** @param {string} key */
  has(key) {
    return this.entry(key) !== null;
  }

  /** @param {string} key */
  hasValue(key) {
    const entry = this.entry(key);
    return entry !== null && entry !== BARE;
  }

  /**
   * The payload of a key, or undefined where it has none.
   * @param {string} key
   * @returns {any}
   */
  value(key) {
    const entry = this.entry(key);
    return entry === null || entry === BARE ? undefined : entry.deferred.force();
  }

  /** The present keys, in code point order. */
  keys() {
    if (this.keyList !== null) return this.keyList;
    this.keyList = this.listed(() => {
      const candidates = new Set();
      for (const write of this.writes) {
        if (write.kind === "write") for (const key of write.keys) candidates.add(key);
        else if (write.kind === "copy") candidates.add(write.key);
        else if (write.kind === "splat" && (!write.guard || write.guard())) {
          for (const key of write.source.force().keys()) candidates.add(key);
        }
      }
      return [...candidates].sort(compareCodePoints).filter(key => this.has(key));
    });
    return this.keyList;
  }

  get size() {
    return this.keys().length;
  }
}

/**
 * A bag of bare keys.
 * @param {Iterable<string>} keys
 */
export function keySet(keys) {
  return Bag.from([...new Set(keys)].sort(compareCodePoints).map(key => [key, BARE]));
}

/** The place of an entry that a permission set or closed data gives: it has no evidence. */
export const WITHOUT_EVIDENCE = Object.freeze({ evidence: false });

/** A read-only set of the keys that a view admits. */
export class KeyView extends Bag {
  /** @param {Bag} source @param {(key:string)=>boolean} keep */
  constructor(source,keep) {
    super();
    this.source = source;
    this.keep = keep;
  }

  /** @override @param {string} key */
  resolve(key) {
    return this.keep(key) && this.source.has(key) ? BARE : null;
  }

  /** @override @param {string} key */
  writerSite(key) {
    return this.has(key) && !this.evidenceOf(key) ? WITHOUT_EVIDENCE : undefined;
  }

  /** @override @param {string} key */
  winner(key) {
    return this.has(key) ? {entry:BARE,site:this.writerSite(key)} : null;
  }

  /** @override @param {string} key */
  topWrite(key) {
    return this.has(key) ? {kind:"write",site:this.writerSite(key)} : null;
  }

  /** @override @param {string} key */
  evidenceOf(key) {
    return !this.keep(key) || this.source.evidenceOf(key);
  }

  /** @override @param {(key:string)=>boolean} test */
  keysWhere(test) {
    return this.source.keysWhere(key => this.keep(key) && test(key));
  }

  /** @override */
  keys() {
    return (this.keyList ??= this.source.keysWhere(this.keep));
  }
}

/**
 * A key set whose entries carry the evidence that a function gives each
 * key, for a run of the oracle.
 * @param {Iterable<string>} keys
 * @param {(key: string) => boolean} evidence
 */
export function evidencedKeySet(keys, evidence) {
  const bag = new Bag();
  for (const key of [...new Set(keys)].sort(compareCodePoints)) bag.write([key], BARE, null, evidence(key) ? undefined : WITHOUT_EVIDENCE);
  return bag;
}

/**
 * A payload with the evidence of every engine entry inside it cleared, as
 * the stage boundary clears it in a run of the oracle.
 * @param {any} value
 * @returns {any}
 */
export function withoutNestedEvidence(value) {
  if (Array.isArray(value)) return value.map(withoutNestedEvidence);
  if (!(value instanceof Bag)) return value;
  const bag = new Bag();
  for (const key of value.keys()) {
    const entry = value.entry(key);
    bag.write([key], entry === BARE ? BARE : valued(new Deferred(() => withoutNestedEvidence(/** @type {any} */ (entry).deferred.force()))), null, WITHOUT_EVIDENCE);
  }
  return bag;
}

/**
 * Whether every present entry of a bag has no value.
 * @param {Bag} bag
 */
export function isKeySet(bag) {
  return bag instanceof KeyView || bag.keys().every(key => bag.entry(key) === BARE);
}
