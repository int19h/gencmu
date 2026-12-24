// The order in which templates expand (docs/engine.md §2.3, "Finite
// expansion and errors"). The schedule reads the events of a stage, finds
// each instance and replays its events. The records of a grammar format
// differ, so each format supplies its own operations on them (templates.js,
// format50/expand.js).
import { GencmuError } from "./errors.js";
import { refusal } from "./format50/refusals.js";
import { TEMPLATE_CALLS50 } from "./methods.js";
import { countWork, hooks } from "./testing.js";

/** @typedef {{path: string, rule: any, index: number, inspectionRun: number, kind?: number, origin?: any, instance?: string, growthDepth?: number, [key: string]: any}} TemplateEvent */
/** @typedef {{key: string, call: any, canonical: string, name: string | null, binding?: any, origin: {document: string, at: any},
 *   locals: TemplateEvent[], definitions: TemplateEvent[], discovered?: boolean, growthDepth?: number, failure?: GencmuError}} TemplateInstance */
/** @typedef {{name: string, arity: number, events: TemplateEvent[], at: any, path: string}} ScheduledTemplate */

/**
 * The operations of one format on its records.
 * @typedef {object} TemplateOperations
 * @property {(root: any) => any[]} nodes the records below a root, in source order
 * @property {(root: any, visit: (call: any) => void) => void} references visits each call, with the calls of its arguments first
 * @property {(argument: any) => any} normalize the normalized form of an argument
 * @property {(call: any) => string} key the key of a normalized call
 * @property {(node: any) => string} print the canonical spelling of a call or an argument
 * @property {(event: TemplateEvent, env: Map<string, any>, context: TemplateEvent, instance: TemplateInstance) => TemplateEvent} expand a definition of an instance
 * @property {boolean} [captures] whether the schedule rejects a capture in an argument
 * @property {boolean} [lazy] whether a failure waits for a call that recognition enters
 * @property {WeakMap<any, string>} [places] the document of each written place, where an expanded definition holds places of its call
 */

const KINDS = ["rules", "constants", "directives", "classifiers", "implications"];
const INSPECTION_KINDS = ["rules", "directives", "constants", "classifiers", "implications"];

/**
 * An error at a node of an event, with the call that made the instance.
 * @param {TemplateEvent} event
 * @param {any} node
 * @param {string} message
 * @param {WeakMap<any, string>} [places] the document of each written place
 */
export function templateFailure(event, node, message, places) {
  const at = node?.at ?? event.rule.at, document = places?.get(at) ?? event.path;
  /** @param {string} context */
  const failure = context => new GencmuError("grammar", `${document}:${at[0]}:${at[1]}: ${message}${context}`,
    { document, line: at[0], column: at[1], ...(message.startsWith("unbounded-instantiation:") ? { code: "unbounded-instantiation" } : {}) });
  const { origin, instance } = event;
  if (!origin || instance === undefined) return failure("");
  /** @type {Map<string, GencmuError>} one error for each call, because recognition tells failures apart by their identity */
  const failures = new Map();
  /** @type {(document: string, at: [number, number]) => GencmuError} */
  const calledAt = (path, place) => {
    const call = `${path}:${place[0]}:${place[1]}`;
    let error = failures.get(call);
    if (!error) {
      failures.set(call, error = failure(`, in ${instance} called at ${call}`));
      TEMPLATE_CALLS50.set(error, { instance, calledAt });
    }
    return error;
  };
  return calledAt(origin.document, origin.at);
}

/**
 * The place of a written call, which each instance of its definition shares.
 * A call in an argument keeps the document of its own place.
 * @param {string} path the document of the definition
 * @param {any} node
 * @param {WeakMap<any, string>} [places] the document of each written place
 */
export const callSite = (path, node, places) => `${places?.get(node.at) ?? path}:${node.at?.[0]}:${node.at?.[1]}:${node.call}`;

/** @param {TemplateInstance} instance */
export const effectiveName = instance => instance.name ?? instance.canonical;

/**
 * @param {{path: string, dom: any}[]} documents
 * @param {TemplateOperations} operations
 */
export function scheduleTemplates(documents, operations) {
  const { nodes, normalize, print, lazy, places } = operations;
  /** @type {Map<string, ScheduledTemplate>} */
  const templates = new Map();
  const names = new Map();
  /** @type {Map<string, TemplateInstance>} */
  const instances = new Map();
  /** @type {string[]} */
  const slots = [];
  /** @type {TemplateEvent[]} */
  const events = [];
  /** @type {TemplateInstance[]} */
  const queue = [];
  /** @type {TemplateEvent[]} */
  const sourceEvents = [];
  const extraIndexes = new Set();
  /** @type {(event: TemplateEvent, node: any, message: string) => never} */
  const fail = (event, node, message) => { throw templateFailure(event, node, message, places); };
  /** @type {Set<string>} the calls whose wrapping can grow around a written cycle */
  const growing = new Set();
  /** @type {Map<string, import("./methods.js").TemplateFlow50[]>} */
  const flows = new Map();
  /** @type {Map<string, GencmuError>} */
  const limited = new Map();

  let serial = 0;
  for (const [inspectionRun, document] of documents.entries()) {
    const declarations = KINDS.flatMap(kind => (document.dom[kind] ?? []).map((/** @type {any} */ rule) => ({ kind, rule })))
      .sort((a, b) => a.rule.at[0] - b.rule.at[0] || a.rule.at[1] - b.rule.at[1]);
    for (const { kind, rule } of declarations) {
      const event = { path: document.path, rule, index: serial++, inspectionRun, kind: INSPECTION_KINDS.indexOf(kind) };
      sourceEvents.push(event);
      if (kind !== "rules") {
        extraIndexes.add(event.index);
        continue;
      }
      events.push(event);
      if (rule.params) {
        const previous = templates.get(rule.name);
        if (rule.op === "define") {
          if (previous || names.has(rule.name)) fail(event, rule, `duplicate template ${rule.name}`);
          templates.set(rule.name, { name: rule.name, arity: rule.params.length, events: [event], at: rule.at, path: event.path });
        } else {
          if (!previous || previous.arity !== rule.params.length) fail(event, rule, `template ${rule.name} requires an earlier declaration with the same arity`);
          /** @type {ScheduledTemplate} */ (previous).events.push(event);
        }
      } else if (!rule.args) {
        if (templates.has(rule.name)) fail(event, rule, "a template and an ordinary rule cannot share a name");
        const previous = names.get(rule.name);
        if (rule.op === "define") {
          if (previous) fail(event, rule, `duplicate rule ${rule.name}`);
          names.set(rule.name, true);
          slots.push(rule.name);
        } else if (!previous) fail(event, rule, `${rule.name} requires an earlier definition`);
      }
    }
  }

  // Inspect every definition, including discarded and uncalled definitions.
  /** @type {Map<string, any[]>} */
  const edges = new Map();
  for (const template of templates.values()) for (let i = 0; i < template.arity; i++) edges.set(template.name + ":" + i, []);
  for (const event of sourceEvents) {
    const { rule } = event, params = rule.params ?? [];
    for (const n of nodes(rule)) {
      if (n.param && !params.includes(n.param)) fail(event, n, `undeclared parameter @${n.param}`);
      if (!n.call) continue;
      const target = templates.get(n.call);
      if (!target) return fail(event, n, `unknown template ${n.call}`);
      if (n.args.length !== target.arity) fail(event, n, `template ${n.call} expects ${target.arity} arguments`);
      n.args.forEach((/** @type {any} */ arg, /** @type {number} */ i) => {
        let normalized;
        for (const part of nodes(arg)) {
          if (operations.captures && (part.capture !== undefined || part.captured !== undefined)) fail(event, part, "an argument cannot read or declare captures");
          if (!part.param || !params.includes(part.param)) continue;
          const from = rule.name + ":" + params.indexOf(part.param);
          const to = n.call + ":" + i;
          const wraps = (normalized ??= normalize(arg)).param !== part.param;
          edges.get(from)?.push({ to, growing: wraps, event, node: n, argument: arg });
          if (!lazy) continue;
          const key = callSite(event.path, n);
          const list = flows.get(key) ?? [];
          if (!list.some(flow => flow.from === from && flow.to === to)) {
            list.push({ from, to, document: event.path, at: n.at, argument: wraps ? print(arg) : null });
          }
          flows.set(key, list);
        }
      });
    }
  }
  // Every growing edge must lack a return path. Unchanged cycles are finite.
  for (const [from, list] of edges) for (const edge of list) if (edge.growing) {
    /** @type {any[]} */
    const pending = [{ to: edge.to, previous: null }];
    const seen = new Set();
    while (pending.length) {
      const state = pending.pop();
      if (state.to === from) {
        const steps = [];
        for (let step = state.previous; step; step = step.previous) steps.push(step);
        steps.reverse();
        const trail = [{ from, edge }, ...steps]
          .map(({ from, edge }) => `${from} → ${edge.to} at ${edge.event.path}:${edge.node.at[0]}:${edge.node.at[1]}`).join(" then ");
        if (!lazy) fail(edge.event, edge.node, `unbounded-instantiation: ${trail}, growing argument ${print(edge.argument)}`);
        // A possible cycle bounds preparation. Its verdict belongs to the
        // actual calls that reach a return to the growing parameter.
        growing.add(callSite(edge.event.path, edge.node));
        break;
      }
      if (seen.has(state.to)) continue;
      seen.add(state.to);
      for (const next of edges.get(state.to) ?? []) pending.push({ to: next.to, previous: { from: state.to, edge: next, previous: state.previous } });
    }
  }

  /** @param {any} call @returns {{call: any, key: string}} */
  const identity = call => {
    const normalized = { call: call.call, args: call.args.map(normalize), at: call.at };
    return { call: normalized, key: operations.key(normalized) };
  };
  /** @param {any} call @param {TemplateEvent} event */
  const originOf = (call, event) => ({ document: places?.get(call.at) ?? event.path, at: call.at });
  /** @type {(call: any, event: TemplateEvent, discover?: boolean) => TemplateInstance} */
  const intern = (call, event, discover = false) => {
    const signature = templates.get(call.call);
    if (!signature || !Array.isArray(call.args) || signature.arity !== call.args.length) return fail(event, call, "an instance call requires the declared arity");
    const { call: normalized, key } = identity(call);
    let instance = instances.get(key);
    if (!instance) {
      instance = { key, call: normalized, canonical: print(normalized), name: null, origin: originOf(call, event), locals: [], definitions: [] };
      instances.set(key, instance);
    }
    if (discover && !instance.discovered) {
      instance.discovered = true;
      instance.origin = originOf(call, event);
      instance.growthDepth = (event.growthDepth ?? 0) + Number(growing.has(callSite(event.path, call, places)));
      queue.push(instance);
    }
    return instance;
  };
  /** @type {(root: any, event: TemplateEvent, record?: (call: any, event: TemplateEvent, discover: boolean) => any) => void} */
  const discover = (root, event, record = intern) => operations.references(root, call => {
    if (nodes(call.args).some(x => x.param)) return;
    const site = callSite(event.path, call, places);
    if (growing.has(site) && ((event.growthDepth ?? 0) >= 2 || queue.length >= 4096)) {
      if (!limited.has(site)) limited.set(site, refusal(templateFailure(event, call, "the format 50 recognizer cannot yet prepare this template call within its expansion limit", places)));
    } else record(call, event, true);
  });

  // Resolve public-name edits at their written position, before final bindings.
  /** @type {Map<string, TemplateInstance>} */
  const current = new Map();
  /** @type {Map<string, TemplateEvent[]>} */
  const ordinary = new Map();
  for (const event of events) {
    const { rule } = event;
    if (rule.params) continue;
    if (rule.args) {
      const template = templates.get(rule.name);
      if (!template || template.events[0].index >= event.index) fail(event, rule, "an instance edit requires an earlier template");
      intern({ call: rule.name, args: rule.args, at: rule.at }, event).locals.push(event);
      continue;
    }
    if (rule.instance) {
      const instance = intern(rule.instance, event), old = current.get(rule.name);
      if (instance.name && instance.name !== rule.name) fail(event, rule, "an instance has at most one public name");
      if (old === instance) fail(event, rule, "repeating an instance binding is invalid");
      if (old) {
        old.name = null;
        old.binding = null;
      }
      instance.name = rule.name;
      instance.binding = { document: event.path, line: rule.at[0], column: rule.at[1] };
      current.set(rule.name, instance);
      ordinary.delete(rule.name);
      continue;
    }
    const named = current.get(rule.name);
    if (named) named.locals.push(event);
    else {
      const list = ordinary.get(rule.name) ?? [];
      list.push(event);
      ordinary.set(rule.name, list);
    }
  }
  /** @type {(list: TemplateEvent[]) => TemplateEvent[]} */
  const retained = list => {
    let start = 0;
    list.forEach((event, i) => { if (event.rule.op !== "extend") start = i; });
    return list.slice(start);
  };
  const retainedIndexes = new Set();
  /** @param {TemplateEvent[][]} histories */
  const rememberRetained = (...histories) => {
    let first = 0;
    for (const history of histories) for (const event of history) if (event.rule.op !== "extend") first = Math.max(first, event.index);
    for (const history of histories) for (const event of history) if (event.index >= first) retainedIndexes.add(event.index);
  };
  /** @param {TemplateInstance} instance */
  const templateOf = instance => /** @type {ScheduledTemplate} */ (templates.get(instance.call.call));
  for (const template of templates.values()) rememberRetained(template.events);
  for (const history of ordinary.values()) rememberRetained(history);
  for (const instance of instances.values()) rememberRetained(templateOf(instance).events, instance.locals);
  // Complete the source pass before processing expanded definitions.
  for (const event of sourceEvents) {
    const rule = event.rule;
    if (extraIndexes.has(event.index)) { discover(rule, event); continue; }
    if (rule.instance) { discover(rule.instance, event); continue; }
    if (rule.args) discover({ call: rule.name, args: rule.args, at: rule.at }, event);
    if (retainedIndexes.has(event.index)) {
      const body = { ...rule };
      delete body.args;
      discover(body, event);
    }
  }
  // Calls in expanded definitions stay structural until the complete queue exists.
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const instance = queue[cursor];
    const applicable = [...templateOf(instance).events, ...instance.locals].sort((a, b) => a.index - b.index);
    for (const event of applicable) {
      const env = new Map((event.rule.params ?? []).map((/** @type {string} */ name, /** @type {number} */ i) => [name, instance.call.args[i]]));
      const context = { ...event, origin: instance.origin, instance: instance.canonical, growthDepth: instance.growthDepth };
      try {
        instance.definitions.push(operations.expand(event, env, context, instance));
      } catch (error) {
        // A lazy instance whose expansion fails fails where a call to it is
        // demanded.
        if (!lazy || !(error instanceof GencmuError)) throw error;
        instance.failure ??= error;
        continue;
      }
      if (hooks.work) countWork(hooks.work, "templateExpansions");
    }
    if (instance.failure) continue;
    for (const event of retained(instance.definitions)) discover(event.rule, event);
  }
  /** @param {any} call @returns {TemplateInstance | undefined} */
  const instanceOf = call => instances.get(identity(call).key);
  const order = () => {
    const failed = new Set(queue.filter(x => x.failure).map(effectiveName));
    return [...slots.filter(name => (current.has(name) || ordinary.has(name)) && !failed.has(name)),
      ...queue.filter(x => !x.name && !x.failure).map(effectiveName)];
  };
  return { templates, instances, queue, events, sourceEvents, extraIndexes, ordinary, retained, discover, identity, instanceOf, order, growing, flows, limited, fail };
}
