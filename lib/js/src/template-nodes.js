// Shared unresolved template nodes. This module has no loader dependencies.

import { patternBindingFaults50 } from "./pattern-shapes.js";

/**
 * The written actual that a format 50 argument passes to a lowered call.
 * The lowered fragment is useful to the chart, but does not say which
 * argument category the caller supplied.
 * @internal
 * @type {WeakMap<object, any>}
 */
export const writtenActuals50 = new WeakMap();

/**
 * The pending failure of a written actual that the bridge cannot compute,
 * keyed by the written record. A field that consumes the actual raises this
 * failure itself, by identity.
 * @internal
 * @type {WeakMap<object, Error>}
 */
export const actualFailures50 = new WeakMap();

/** @param {any} actual @returns {Error | undefined} */
function pendingFailure50(actual) {
  const written = actual && typeof actual === "object" ? writtenActuals50.get(actual) : undefined;
  return written ? actualFailures50.get(written) : undefined;
}

/**
 * The written expression of a computed actual of format 50, without source
 * positions, and its canonical spelling. An instance key and a canonical
 * name read them, and never the value that the bridge computes for field
 * conversion (docs/engine.md, "Identity and names").
 * @internal
 * @type {WeakMap<object, { expression: any, text: (unicode: any) => string }>}
 */
export const actualKeys50 = new WeakMap();

/** @internal @param {any} source @param {any} target */
export function copyActualKey50(source, target) {
  const key = actualKeys50.get(source);
  if (key !== undefined) actualKeys50.set(target, key);
}

/** @internal @param {any} source @param {any} target */
export function copyWrittenActual50(source, target) {
  const written = writtenActuals50.get(source);
  if (written !== undefined) writtenActuals50.set(target, written);
  const key = actualKeys50.get(source);
  if (key !== undefined) actualKeys50.set(target, key);
}

/**
 * Bind the written category before adding a pattern atom's decorations.
 * @internal
 * @param {any} actual
 * @param {any} use
 * @param {() => any} children
 * @param {(message: string) => Error} fault
 * @returns {any}
 */
export function bindPatternSlot50(actual, use, children, fault) {
  const { at } = use;
  const pending = pendingFailure50(actual);
  if (pending) {
    const part = { wildcard: true, at };
    patternBindingFaults50.set(part, pending);
    return part;
  }
  /** @param {string} message */
  const invalid = message => {
    const part = { wildcard: true, at };
    patternBindingFaults50.set(part, fault(message));
    return part;
  };
  /** @param {any} arg @returns {any} */
  const atom = arg => {
    if (!arg || typeof arg !== "object") return invalid("a pattern parameter requires a rule, terminal, string or pattern");
    if (arg.rule) return { name: arg.rule, at };
    if (arg.tag || arg.terminal) return { terminal: arg.tag ?? arg.terminal, at };
    if (arg.pattern) return arg.pattern;
    if (arg.literal || "string" in arg) return { literal: bindPatternString50(arg,fault,"literal"), at };
    if (arg.const) return { constant: arg.const, at };
    if (arg.test) return { ...arg, expr: atom(argumentOfExpression(arg.expr)) };
    if (arg.range || arg.wildcard || arg.call) return { ...arg, at };
    return invalid("a pattern parameter requires a rule, terminal, string or pattern");
  };
  const written = writtenActuals50.get(actual);
  // A lowered pattern includes the converted names and exact calls.
  const supplied = actual?.pattern ? actual : written ?? actual;
  const result = atom(supplied?.expression ?? supplied);
  if (patternBindingFaults50.has(result) || !use.exact && !("children" in use)) return result;
  if (["union", "intersection", "difference", "path"].some(key => key in result)) {
    return invalid("a compound pattern cannot carry node decorations");
  }
  if (use.exact && result.exact) return invalid("an exact prefix conflicts with an argument prefix");
  if ("children" in use && (!("name" in result || "call" in result) || "children" in result)) {
    return invalid("an attached list requires a rule test without children");
  }
  return { ...result, ...(use.exact && { exact: true }), ...("children" in use && { children: children() }) };
}

/**
 * Binds a formal in a pattern requirement at the field that consumes it.
 * A failure remains on that field. The rest of the atom still supplies its
 * written names and can belong to an expression that never runs.
 * @internal
 * @param {any} requirement
 * @param {any} actual
 * @param {(message: string) => Error} fault
 * @returns {any[]}
 */
export function bindRequirement50(requirement, actual, fault) {
  const pending = pendingFailure50(actual);
  if (pending) {
    const value = { emptySet: true };
    patternBindingFaults50.set(value, pending);
    return [{ ...requirement, value }];
  }
  const written = writtenActuals50.get(actual) ?? actual;
  /** @param {string} message */
  const invalid = message => {
    const value = { emptySet: true };
    patternBindingFaults50.set(value, fault(message));
    return [{ ...requirement, value }];
  };
  if (written?.requirements) {
    if (requirement.negated) return invalid("a requirement list cannot replace a negated requirement");
    return written.requirements.map((/** @type {any} */ member) => ({
      negated: member.negated,
      value: typeof member.value.tag === "string" ? { tag: member.value.tag } : member.value,
    }));
  }
  const value = written?.expression ?? written;
  if (typeof value?.tag === "string") return [{ ...requirement, value: { tag: value.tag } }];
  if (typeof value?.const === "string") return [{ ...requirement, value }];
  if (value?.emptySet) return [];
  const tags = value?.bag?.every((/** @type {any} */ entry) => entry.kind === "bare" && !entry.guard && !entry.gates.length)
    ? value.bag.map((/** @type {any} */ entry) => ({ tag: entry.key }))
    : actual?.union?.every((/** @type {any} */ entry) => typeof entry.tag === "string") ? actual.union : null;
  if (tags) return tags.map((/** @type {any} */ tag) => ({ ...requirement, value: tag }));
  // A closed expression keeps its lowered scalar key or empty set.
  if (typeof actual?.tag === "string") return [{ ...requirement, value: actual }];
  if (actual?.emptySet) return [];
  return invalid("a pattern test needs a key set");
}

/**
 * The string value of a literal, endpoint or pattern test supplied by an
 * actual. A failed conversion stays on the consuming field.
 * @internal
 * @param {any} actual
 * @param {(message: string) => Error} fault
 * @param {"literal" | "range" | "test"} role
 */
export function bindPatternString50(actual, fault, role) {
  const pending = pendingFailure50(actual);
  if (pending) {
    const placeholder = { string: "" };
    patternBindingFaults50.set(placeholder, pending);
    return placeholder;
  }
  const value = actual?.expression ?? actual?.literal ?? actual;
  if (typeof value?.string === "string") return { string: value.string };
  if (typeof value?.const === "string") return value;
  const placeholder = { string: "" };
  const message = role === "test" ? "a pattern test needs a string" :
    role === "range" ? "a range endpoint needs a string" : "a pattern literal needs a string";
  patternBindingFaults50.set(placeholder, fault(message));
  return placeholder;
}

/** @param {any} node @returns {string[]} */
export function sourceKeys(node) {
  const prefix = node.name && node.op ? ['instance','args','tags','value','image','alternatives','conditions','error','warning','suppressWarnings','emit']
    : node.expr && !node.test ? ['expr','tags','value','image']
    : 'capture' in node || node.insert ? ['tags','value','image'] : [];
  const order = [...prefix,'if','then','left','right','not','any','all','receiver','args','expr','splice','body','targets','requirements','negated','tags','value','image','pattern','child','children','repeat','separator','optional','seq','choice','ranked','and','union','intersection','difference','concat','items','before','after'];
  return [...new Set(order)].filter(key=>Object.hasOwn(node,key)).concat(Object.keys(node).filter(key=>!order.includes(key)).sort());
}

/** @param {any} root @returns {boolean} */
export function hasUnresolved(root) {
  const pending=[root];
  while(pending.length) {
    const n=pending.pop();
    if(!n || typeof n!=="object") continue;
    if(n.param || n.call || n.params || n.instance || n.args && n.name && n.op) return true;
    for(const value of Object.values(n)) if(value && typeof value==="object") pending.push(value);
  }
  return false;
}

/** @internal @param {any} root */
export function mentionsParameter(root) {
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (typeof node.param === "string") return true;
    for (const child of Object.values(node)) if (child && typeof child === "object") pending.push(child);
  }
  return false;
}

/** @param {any} expr @returns {any} */
export function argumentOfExpression(expr) {
  if(expr.ref) return /^[A-Z_]/.test(expr.ref)?{tag:expr.ref}:{rule:expr.ref};
  if(expr.literal) return expr.literal;
  if(expr.param || expr.call || expr.splice || expr.test || expr.range || expr.wildcard) return expr;
  return {body:expr};
}

/** @param {any} value @param {((source:any,target:any)=>void)|null} [copyLocation] @param {Set<string>} [patterns] @returns {any} */
export function normalizeArgument(value, copyLocation = null, patterns = new Set()) {
  if(!value || typeof value!=="object") return value;
  if(Array.isArray(value)) return value.map(item => normalizeArgument(item,copyLocation,patterns));
  if(value.method === "parse") {
    const result={...value,receiver:normalizeArgument(value.receiver,copyLocation,patterns),
      args:value.args.map((/** @type {any} */ arg)=>({body:normalizeArgument(arg.body,copyLocation,patterns)}))};
    copyLocation?.(value,result);
    return result;
  }
  if(value.body) {
    const converted=argumentOfExpression(normalizeArgument(value.body,copyLocation,patterns));
    copyWrittenActual50(value,converted);
    return converted;
  }
  /** @type {Record<string,any>} */
  const result={};
  for(const [key,item] of Object.entries(value)) {
    result[key]=normalizeArgument(item,copyLocation,patterns);
    if(["union","concat"].includes(key) && Array.isArray(result[key])) result[key]=result[key].flatMap((/** @type {any} */ n)=>n[key]??[n]);
  }
  if(result.intersection && patternTerm(result,patterns)) result.intersection=result.intersection.flatMap((/** @type {any} */ n)=>n.intersection??[n]);
  if(copyLocation) copyLocation(value,result);
  return result;
}

/** @param {any} root @returns {boolean} */
export function argumentReadsCapture(root) {
  const pending=[root];
  while(pending.length) {
    const node=pending.pop();
    if(!node || typeof node!=='object') continue;
    if('capture' in node || 'captured' in node) return true;
    for(const value of Object.values(node)) if(value && typeof value==='object') pending.push(value);
  }
  return false;
}

/** @param {any} root @param {Set<string>} patterns @returns {boolean} */
export function patternTerm(root, patterns) {
  const pending=[root];
  while(pending.length) {
    const n=pending.pop();
    if(n?.pattern || patterns.has(n?.const)) return true;
    for(const key of ['union','intersection','difference']) if(n?.[key]) for (const child of n[key]) pending.push(child);
  }
  return false;
}

/** @param {any[]} definitions @returns {Set<string>} */
export function patternConstantNames(definitions) {
  // All versions of a valid constant share its type, including self redefinitions.
  const patterns=new Set(), users=new Map();
  for(const definition of definitions) {
    const pending=[definition.value];
    while(pending.length) {
      const n=pending.pop();
      if(n?.pattern) patterns.add(definition.name);
      if(n?.const) {
        if(!users.has(n.const)) users.set(n.const,new Set());
        users.get(n.const).add(definition.name);
      }
      for(const key of ['union','intersection','difference']) if(n?.[key]) for (const child of n[key]) pending.push(child);
    }
  }
  const queue=[...patterns];
  for(let i=0;i<queue.length;i++) for(const user of users.get(queue[i])??[]) if(!patterns.has(user)) {patterns.add(user);queue.push(user);}
  return patterns;
}
