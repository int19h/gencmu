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

/** @internal @param {any} source @param {any} target */
export function copyWrittenActual50(source, target) {
  const written = writtenActuals50.get(source);
  if (written !== undefined) writtenActuals50.set(target, written);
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
    if (arg.literal || "string" in arg) return { literal: arg.literal ?? arg, at };
    if (arg.const) return { constant: arg.const, at };
    if (arg.test) return { ...arg, expr: atom(argumentOfExpression(arg.expr)) };
    if (arg.range || arg.wildcard || arg.call) return { ...arg, at };
    return invalid("a pattern parameter requires a rule, terminal, string or pattern");
  };
  const result = atom(actual?.expression ?? actual);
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
  const written = writtenActuals50.get(actual) ?? actual;
  /** @param {string} message */
  const invalid = message => {
    const value = { emptySet: true };
    patternBindingFaults50.set(value, fault(message));
    return [{ ...requirement, value }];
  };
  if (written?.requirements) {
    if (requirement.negated) return invalid("a requirement list cannot replace a negated requirement");
    return written.requirements;
  }
  const value = written?.expression ?? written;
  if (typeof value?.tag === "string" || typeof value?.const === "string") return [{ ...requirement, value }];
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
