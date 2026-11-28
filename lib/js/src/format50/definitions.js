// The definitions of a stitched stage as they run, for the static checks
// of the loader. A check reads a rule, a template instance, a constant or a
// bag from here, and not from the name alone (docs/notation.md, "Stitching
// documents" and "Constants", docs/engine.md §2.3).
//
// - A rule has the alternatives of its last definition or redefinition and
//   of each later extension. Each alternative keeps the record that wrote
//   it, so it has that record's own clauses.
// - An instance has the events of its template and its own edits in source
//   order, from the last event that is no extension. Each template event
//   puts the arguments of the call in place of its own parameter names.
// - A use of a constant selects a version, and a value keeps the version
//   that holds it. A walk keys its recursion on the definition and the
//   version.
// - A bag constructor has one ordered reading: its writes, bare entries,
//   copies, splats, aliases and deletions apply in written order, and a
//   gate or a guard makes an entry conditional.

/**
 * @typedef {{name: string, index: number}} VersionSite the version of a constant whose value holds a use
 * @typedef {(name: string, self: VersionSite | null) => {value: any, self: VersionSite} | undefined} Resolve
 * @typedef {{rule: any, document: string, index: number}} RuleEvent a written rule record and its place in the stage
 * @typedef {{rule: any, alternative: any, document: string}} Entry an alternative of a definition with the record that wrote it
 * @typedef {{document: string | undefined, at: any}} Place a written place
 * @typedef {{kind: "valued" | "bare" | "unknown", value?: any, self?: VersionSite | null, document: string | undefined, at: any, via?: Place}} KeyState
 *   a state that a key of a bag can have: the payload and the version that holds it, the place that writes it, and the use of a
 *   constant that leads to it, if any
 * @typedef {{states: KeyState[], absent: boolean}} StaticKey the states of a key, and whether a route leaves it out
 * @typedef {{keys: Map<string, StaticKey>, open: boolean, suppliers: Set<string>, suppliersOpen: boolean}} StaticBag
 */

/**
 * The resolution of names of constants and functions, as evaluation
 * resolves them (docs/notation.md, "Constants"). Inside a version of a
 * constant, a use of its own name selects the version before it. Every
 * other use selects the final version.
 * @param {Map<string, any[]>} constants the versions of each constant of the stage
 * @returns {Resolve}
 */
export function versionResolver(constants) {
  return (name, self) => {
    const versions = constants.get(name);
    if (!versions?.length) return undefined;
    const index = self && self.name === name ? self.index - 1 : versions.length - 1;
    const version = versions[index];
    return version ? { value: version.record.value, self: { name, index } } : undefined;
  };
}

/** @param {VersionSite} site */
export const versionKey = site => `${site.name}@${site.index}`;

/**
 * A value with its written places removed and its members in key order,
 * which identifies a call (docs/engine.md §2.3, "Identity and names").
 * @param {any} value
 * @returns {any}
 */
function identity(value) {
  if (Array.isArray(value)) return value.map(identity);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).filter(key => key !== "at").sort().map(key => [key, identity(value[key])]));
}

/**
 * The key of the instance that a closed call names.
 * @param {{call: string, args: any[]}} call
 */
export function instanceKey(call) {
  return JSON.stringify(identity({ call: call.call, args: call.args }));
}

/**
 * Whether a node holds a parameter.
 * @param {any} node
 * @returns {boolean}
 */
function holdsParameter(node) {
  if (!node || typeof node !== "object") return false;
  if (Array.isArray(node)) return node.some(holdsParameter);
  if (node.param !== undefined) return true;
  return Object.entries(node).some(([key, value]) => key !== "at" && holdsParameter(value));
}

/**
 * A template record with the arguments of a call in place of its
 * parameters. A parameter in a body takes the body form of its argument,
 * and a parameter that is itself an argument of a nested call takes the
 * argument as written, so that the nested call names its own instance.
 * @param {any} record
 * @param {string[]} params
 * @param {any[]} args
 * @returns {any}
 */
function substituted(record, params, args) {
  const env = new Map(params.map((param, index) => [param, args[index]]));
  /** @param {any} arg */
  const bodyForm = arg => {
    if (arg.expression) return arg.expression;
    if (arg.tag !== undefined) return { ref: arg.tag };
    if (arg.rule !== undefined) return { ref: arg.rule };
    // A body argument, such as a group or ε, stands for its body.
    if (arg.body !== undefined) return arg.body;
    return arg;
  };
  /**
   * @param {any} node
   * @param {boolean} [slot] whether the node is an argument of a call
   * @returns {any}
   */
  const visit = (node, slot = false) => {
    if (Array.isArray(node)) return node.map(item => visit(item));
    if (!node || typeof node !== "object") return node;
    if (node.param !== undefined && env.has(node.param)) return slot ? env.get(node.param) : bodyForm(env.get(node.param));
    /** @type {any} */
    const copy = {};
    for (const [key, value] of Object.entries(node)) {
      if (key === "at") copy[key] = value;
      else if (key === "args" && typeof node.call === "string" && Array.isArray(value)) copy[key] = value.map(arg => visit(arg, true));
      else copy[key] = visit(value);
    }
    return copy;
  };
  const copy = visit(record);
  delete copy.params;
  return copy;
}

/**
 * The events that stay: those from the last event that is no extension.
 * @param {RuleEvent[]} events
 */
function retained(events) {
  let start = 0;
  events.forEach((event, index) => {
    if (event.rule.op !== "extend") start = index;
  });
  return events.slice(start);
}

/**
 * The closed calls of a record, in written order, with no parameter in
 * their arguments.
 * @param {any} root
 * @param {(call: any) => void} visit
 */
function closedCalls(root, visit) {
  /** @type {any[]} */
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (let index = node.length - 1; index >= 0; index--) pending.push(node[index]);
      continue;
    }
    if (typeof node.call === "string" && Array.isArray(node.args) && !holdsParameter(node.args)) visit(node);
    const children = Object.entries(node).filter(([key, value]) => key !== "at" && value && typeof value === "object").map(([, value]) => value);
    for (let index = children.length - 1; index >= 0; index--) pending.push(children[index]);
  }
}

// The most instances that a discovery reads. The recognizer refuses an
// unbounded instantiation before the checks that need every instance, so
// a stage that reaches this bound gives an undecided answer.
const INSTANCE_BOUND = 100000;

export class Definitions {
  /**
   * @param {{rule: any, document: string}[]} written the rule records of the stage, in stage order
   * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant of the stage
   * @param {any[]} [directives] the directives of the stage, whose patterns can call templates
   */
  constructor(written, constants, directives = []) {
    this.constants = constants;
    this.directives = directives;
    /** @type {Resolve} */
    this.resolve = versionResolver(constants);
    /** @type {Map<string, RuleEvent[]>} the events of each template */
    this.templates = new Map();
    /** @type {Map<string, RuleEvent[]>} the definitions of each ordinary rule */
    this.ordinary = new Map();
    /** @type {Map<string, string>} the instance that each public name binds at the end of the stage */
    this.bindings = new Map();
    /** @type {Map<string, RuleEvent[]>} the own edits of each instance */
    this.locals = new Map();
    /** @type {Map<string, any>} the call of each instance key */
    this.calls = new Map();
    /** @type {Map<string, Entry[]>} */
    this.expanded = new Map();
    /** @type {Map<string, string>} the effective name of each instance, where the recognizer gives it */
    this.names = new Map();
    /** @type {string[] | null} */
    this.discovered = null;
    this.truncated = false;
    /** @type {RuleEvent[]} */
    this.events = written.map(({ rule, document }, index) => ({ rule, document, index }));
    /** @type {Map<string, string>} */
    const current = new Map();
    for (const event of this.events) {
      const { rule } = event;
      if (rule.params) {
        if (!this.templates.has(rule.name)) this.templates.set(rule.name, []);
        this.templates.get(rule.name)?.push(event);
      } else if (rule.args) {
        const key = this.intern({ call: rule.name, args: rule.args, at: rule.at });
        if (!this.locals.has(key)) this.locals.set(key, []);
        this.locals.get(key)?.push(event);
      } else if (rule.instance) {
        // A binding takes the name from an ordinary rule or from the
        // instance that it bound before (docs/engine.md §2.3).
        current.set(rule.name, this.intern(rule.instance));
        this.ordinary.delete(rule.name);
      } else if (current.has(rule.name)) {
        const key = /** @type {string} */ (current.get(rule.name));
        if (!this.locals.has(key)) this.locals.set(key, []);
        this.locals.get(key)?.push(event);
      } else {
        if (!this.ordinary.has(rule.name)) this.ordinary.set(rule.name, []);
        this.ordinary.get(rule.name)?.push(event);
      }
    }
    this.bindings = current;
    /** @type {Map<string, string>} the public name of each bound instance */
    this.publicNames = new Map([...current].map(([name, key]) => [key, name]));
  }

  /**
   * The key of a closed call, remembering its call.
   * @param {{call: string, args: any[], at?: any}} call
   */
  intern(call) {
    const key = instanceKey(call);
    if (!this.calls.has(key)) this.calls.set(key, call);
    return key;
  }

  /**
   * The definition that a body reference names: the instance that a public
   * name binds, the ordinary rule, or undefined for a name with neither.
   * @param {string} name
   * @returns {string | undefined}
   */
  idOfName(name) {
    if (this.bindings.has(name)) return this.bindings.get(name);
    if (this.ordinary.has(name)) return name;
    return undefined;
  }

  /**
   * The alternatives of a definition as it runs: an ordinary rule by name,
   * or an instance by key.
   * @param {string} id
   * @returns {Entry[]}
   */
  entries(id) {
    if (this.ordinary.has(id)) {
      return retained(/** @type {RuleEvent[]} */ (this.ordinary.get(id))).flatMap(({ rule, document }) =>
        (rule.alternatives ?? []).map((/** @type {any} */ alternative) => ({ rule, alternative, document })));
    }
    if (this.bindings.has(id)) return this.entries(/** @type {string} */ (this.bindings.get(id)));
    return this.instance(id);
  }

  /**
   * The alternatives of an instance: the events of its template and its own
   * edits in source order, from the last event that is no extension.
   * @param {string} key
   * @returns {Entry[]}
   */
  instance(key) {
    const known = this.expanded.get(key);
    if (known) return known;
    const call = this.calls.get(key);
    const template = call ? this.templates.get(call.call) ?? [] : [];
    const events = [...template, ...this.locals.get(key) ?? []].sort((a, b) => a.index - b.index);
    /** @type {Entry[]} */
    const entries = [];
    for (const { rule, document } of retained(events)) {
      const record = rule.params ? substituted(rule, rule.params, call.args) : rule;
      for (const alternative of record.alternatives ?? []) entries.push({ rule: record, alternative, document });
    }
    this.expanded.set(key, entries);
    return entries;
  }

  /**
   * The records of the definitions that run: each retained record of an
   * ordinary rule, and of each instance with its arguments in place.
   * @returns {{id: string, records: {rule: any, document: string}[]}[]}
   */
  definitions() {
    /** @type {{id: string, records: {rule: any, document: string}[]}[]} */
    const out = [];
    for (const [name, events] of this.ordinary) {
      out.push({ id: name, records: retained(events).map(({ rule, document }) => ({ rule, document })) });
    }
    for (const key of this.instances()) {
      /** @type {Map<any, {rule: any, document: string}>} */
      const records = new Map();
      for (const entry of this.instance(key)) if (!records.has(entry.rule)) records.set(entry.rule, { rule: entry.rule, document: entry.document });
      out.push({ id: key, records: [...records.values()] });
    }
    return out;
  }

  /**
   * Every live instance of the stage, in the order of discovery: the closed
   * calls of the retained definitions, of the bindings and of the edit
   * heads, then those of each instance found, until none is new.
   * @returns {string[]}
   */
  instances() {
    if (this.discovered) return this.discovered;
    /** @type {string[]} */
    const found = [];
    const seen = new Set();
    /** @param {any} call */
    const add = call => {
      const key = this.intern(call);
      if (seen.has(key)) return;
      if (found.length >= INSTANCE_BOUND) {
        this.truncated = true;
        return;
      }
      seen.add(key);
      found.push(key);
    };
    // A call in retained syntax makes an instance, also in a template or a
    // pattern that no rule reads (docs/engine.md §2.3, "Finite expansion").
    const live = new Set();
    for (const events of [...this.ordinary.values(), ...this.templates.values()]) for (const event of retained(events)) live.add(event);
    for (const event of this.events) {
      const { rule } = event;
      if (rule.instance) closedCalls(rule.instance, add);
      else if (rule.args) add({ call: rule.name, args: rule.args, at: rule.at });
      else if (live.has(event)) closedCalls(rule, add);
    }
    for (const versions of this.constants.values()) for (const version of versions) closedCalls(version.record.value, add);
    for (const directive of this.directives) closedCalls(directive, add);
    for (let cursor = 0; cursor < found.length; cursor++) {
      const records = new Set(this.instance(found[cursor]).map(entry => entry.rule));
      for (const record of records) closedCalls(record, add);
    }
    this.discovered = found;
    return found;
  }

  /**
   * The live instances of a template.
   * @param {string} template
   * @returns {any[]} their calls
   */
  instancesOf(template) {
    return this.instances().map(key => this.calls.get(key)).filter(call => call?.call === template);
  }

  /**
   * The name that a diagnostic gives a definition: an ordinary rule's name,
   * the public name of an instance, or the canonical spelling that the
   * recognizer gives it.
   * @param {string} id
   * @returns {string}
   */
  shownName(id) {
    if (!this.calls.has(id)) return id;
    return this.publicNames.get(id) ?? this.names.get(id) ?? `${this.calls.get(id).call}(…)`;
  }

  /**
   * Takes the effective names of the instances from the recognizer's
   * expansion. Each instance of the recognizer names the place of its
   * first call, and that call is a format 50 call of the stage.
   * @param {any[]} instances the instances of the recognizer's grammar
   * @param {Map<string, any>} origins the format 50 records by place
   */
  nameInstances(instances, origins) {
    for (const item of instances ?? []) {
      const at = item.origin?.at;
      if (!Array.isArray(at)) continue;
      const call = origins.get(`call:${item.origin.document}#${at[0]}:${at[1]}`);
      if (call && typeof call.call === "string" && Array.isArray(call.args)) this.names.set(instanceKey(call), item.name ?? item.canonical);
    }
  }

  /**
   * The static reading of a bag value: its effective keys with their
   * states, and the keys that it can supply before gates and deletions. A
   * constant, an alias, a call of a function and a splat resolve by the
   * version that the use selects. A part that the loader cannot read, such
   * as a capture or a method, makes the bag open.
   * @param {any} value
   * @param {VersionSite | null} self the version that holds the value
   * @param {string | undefined} document the document that writes the value
   * @param {Place} [via] the use of a constant that leads to the value
   * @param {Set<string>} [seen] the versions being read
   * @returns {StaticBag}
   */
  bagOf(value, self, document, via = undefined, seen = new Set()) {
    /** @type {StaticBag} */
    const open = { keys: new Map(), open: true, suppliers: new Set(), suppliersOpen: true };
    if (!value || typeof value !== "object") return open;
    const named = typeof value.const === "string" && value.const !== "INPUTS" ? value.const : typeof value.apply === "string" ? value.apply : undefined;
    if (named !== undefined) {
      const found = this.resolve(named, self);
      if (!found || seen.has(versionKey(found.self))) return open;
      const body = value.apply !== undefined ? (found.value?.lambda !== undefined ? found.value.body : undefined) : found.value;
      if (body === undefined) return open;
      const home = this.constants.get(found.self.name)?.[found.self.index]?.document;
      return this.bagOf(body, found.self, home, via ?? (value.at ? { document, at: value.at } : undefined), new Set([...seen, versionKey(found.self)]));
    }
    if (value.emptySet) return { keys: new Map(), open: false, suppliers: new Set(), suppliersOpen: false };
    if (Array.isArray(value.bag)) {
      /** @type {StaticBag} */
      const bag = { keys: new Map(), open: false, suppliers: new Set(), suppliersOpen: false };
      for (const entry of value.bag) {
        const conditional = !!entry.guard || !!entry.gates?.length;
        const at = entry.at;
        if (entry.kind === "write") {
          for (const key of entry.keys) {
            bag.suppliers.add(key);
            this.setKey(bag, key, [{ kind: "valued", value: entry.value, self, document, at, via }], conditional);
          }
        } else if (entry.kind === "bare") {
          bag.suppliers.add(entry.key);
          this.setKey(bag, entry.key, [{ kind: "bare", document, at, via }], conditional);
        } else if (entry.kind === "copy") {
          // A copy writes the entry of its source where the source has one.
          bag.suppliers.add(entry.key);
          this.setKey(bag, entry.key, [{ kind: "unknown", document, at, via }], true);
        } else if (entry.kind === "delete") {
          // An unconditional deletion leaves the key out on every route.
          if (!conditional) bag.keys.set(entry.key, { states: [], absent: true });
          else {
            const known = bag.keys.get(entry.key);
            if (known) known.absent = true;
          }
        } else if (entry.kind === "splat") {
          this.overlay(bag, this.bagOf(entry.value, self, document, via, seen), conditional);
        }
      }
      return bag;
    }
    if (value.if !== undefined && value.else !== undefined) {
      /** @type {StaticBag} */
      const bag = { keys: new Map(), open: false, suppliers: new Set(), suppliersOpen: false };
      const branches = [this.bagOf(value.then, self, document, via, seen), this.bagOf(value.else, self, document, via, seen)];
      for (const branch of branches) this.overlay(bag, branch, true);
      return bag;
    }
    for (const operation of ["union", "intersection", "difference"]) {
      if (!Array.isArray(value[operation])) continue;
      const parts = value[operation].map((/** @type {any} */ part) => this.bagOf(part, self, document, via, seen));
      /** @type {StaticBag} */
      const bag = { keys: new Map(), open: parts.some((/** @type {StaticBag} */ part) => part.open), suppliers: new Set(), suppliersOpen: false };
      for (const part of parts) {
        for (const name of part.suppliers) bag.suppliers.add(name);
        if (part.suppliersOpen) bag.suppliersOpen = true;
      }
      const [first, ...rest] = parts;
      if (operation === "union") {
        for (const part of parts) for (const [key, known] of part.keys) {
          const states = bag.keys.get(key)?.states ?? [];
          const absent = parts.every((/** @type {StaticBag} */ other) => other.keys.get(key)?.absent ?? true);
          bag.keys.set(key, { states: [...states, ...known.states], absent });
        }
      } else if (operation === "intersection") {
        for (const [key, known] of first.keys) {
          if (rest.some((/** @type {StaticBag} */ part) => !part.keys.has(key) && !part.open)) continue;
          const absent = known.absent || rest.some((/** @type {StaticBag} */ part) => part.keys.get(key)?.absent ?? true);
          bag.keys.set(key, { states: [...known.states], absent });
        }
      } else {
        for (const [key, known] of first.keys) {
          const removed = rest.some((/** @type {StaticBag} */ part) => part.keys.has(key) && !part.keys.get(key)?.absent);
          if (removed) continue;
          const maybe = rest.some((/** @type {StaticBag} */ part) => part.keys.has(key) || part.open);
          bag.keys.set(key, { states: [...known.states], absent: known.absent || maybe });
        }
      }
      return bag;
    }
    return open;
  }

  /**
   * The place that a diagnostic gives a state: the use of a constant that
   * leads to it, or else the place that writes it.
   * @param {KeyState} state
   * @returns {Place}
   */
  static placeOf(state) {
    return state.via ?? { document: state.document, at: state.at };
  }

  /**
   * Sets the states of a key, in written order. A conditional entry keeps
   * the earlier states beside the new ones.
   * @param {StaticBag} bag
   * @param {string} key
   * @param {KeyState[]} states
   * @param {boolean} conditional
   */
  setKey(bag, key, states, conditional) {
    const earlier = bag.keys.get(key);
    if (!conditional) {
      bag.keys.set(key, { states, absent: false });
      return;
    }
    bag.keys.set(key, { states: [...earlier?.states ?? (bag.open ? [{ kind: "unknown", document: undefined, at: undefined }] : []), ...states],
      absent: earlier ? earlier.absent : true });
  }

  /**
   * Applies a splat of a source bag in written order: each key that the
   * source holds replaces the earlier states, and a key that the source can
   * leave out keeps them too.
   * @param {StaticBag} bag
   * @param {StaticBag} source
   * @param {boolean} conditional
   */
  overlay(bag, source, conditional) {
    for (const name of source.suppliers) bag.suppliers.add(name);
    if (source.suppliersOpen) bag.suppliersOpen = true;
    for (const [key, known] of source.keys) {
      const keep = conditional || known.absent;
      if (!keep) bag.keys.set(key, { states: [...known.states], absent: false });
      else {
        const earlier = bag.keys.get(key);
        bag.keys.set(key, {
          states: [...earlier?.states ?? (bag.open ? [{ kind: "unknown", document: undefined, at: undefined }] : []), ...known.states],
          absent: earlier ? earlier.absent : true,
        });
      }
    }
    if (source.open) {
      // A key that the source does not list can take any state from it.
      for (const [key, known] of bag.keys) if (!source.keys.has(key)) known.states.push({ kind: "unknown", document: undefined, at: undefined });
      bag.open = true;
    }
  }
}
