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
// - The constants of the stage have one static evaluator (static.js), the
//   only reader of a constant name, which every check shares.

import { StaticEvaluator } from "./static.js";
import { GencmuError } from "../errors.js";
import { hooks } from "../testing.js";
import { refusal } from "./refusals.js";

/**
 * @typedef {import("./versions.js").VersionSite} VersionSite
 * @typedef {{rule: any, document: string, index: number}} RuleEvent a written rule record and its place in the stage
 * @typedef {{rule: any, alternative: any, document: string}} Entry an alternative of a definition with the record that wrote it
 */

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

// The most instances that a discovery reads. The loader rejects an
// unbounded instantiation by the rules of finite expansion. A finite one
// past this bound is a precise refusal that names the count and the limit
// (docs/engine.md, "Static evaluation").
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
    /** @type {StaticEvaluator} the one reader of the constant names of the stage */
    this.evaluator = new StaticEvaluator(constants);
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
    const bound = hooks.limits50?.instances ?? INSTANCE_BOUND;
    /** @type {string | undefined} the document of the record whose calls the discovery reads */
    let document;
    /** @param {any} call */
    const add = call => {
      const key = this.intern(call);
      if (seen.has(key)) return;
      if (found.length >= bound) {
        throw refusal(new GencmuError("grammar", `the format 50 loader stops the discovery of template instances at instance ${found.length + 1}, past its limit of ${bound} instances`,
          { document, ...(call.at ? { line: call.at[0], column: call.at[1] } : {}) }));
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
      document = event.document;
      if (rule.instance) closedCalls(rule.instance, add);
      else if (rule.args) add({ call: rule.name, args: rule.args, at: rule.at });
      else if (live.has(event)) closedCalls(rule, add);
    }
    for (const versions of this.constants.values()) for (const version of versions) {
      document = version.document;
      closedCalls(version.record.value, add);
    }
    for (const directive of this.directives) closedCalls(directive, add);
    for (let cursor = 0; cursor < found.length; cursor++) {
      const entries = this.instance(found[cursor]);
      const records = new Map(entries.map(entry => [entry.rule, entry.document]));
      for (const [record, at] of records) {
        document = at;
        closedCalls(record, add);
      }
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
}
