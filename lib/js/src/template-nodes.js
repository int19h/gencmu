import { GencmuError } from "./errors.js";

/** The reader and use site of a lowered expression parameter. */
export const PARAMETER_READERS50 = new WeakMap();
/** A closed expression whose reader needs the template's bound values. */
export const PARAMETER_TRUTHS50 = new WeakMap();
/** @type {WeakMap<object,{document:string,at:number[]|undefined}>} */
export const ARGUMENT_SOURCE50 = new WeakMap();

/** @param {any} root @param {string} document @param {number[]|undefined} at */
export function markArgumentSource50(root, document, at) {
  if (!root || typeof root !== "object") return;
  const site = root.at ?? at;
  if (!Array.isArray(root)) ARGUMENT_SOURCE50.set(root, { document, at: site });
  for (const [key, value] of Object.entries(root)) {
    if (key !== "at") markArgumentSource50(value, document, site);
  }
}

/** An expression operand and the call that supplied its template argument. */
export const EXPRESSION_ARGUMENTS50 = new WeakMap();

/** The formal whose actual supplied an operand inside a marked expression. */
export const FORWARDED_EXPRESSION50 = new WeakMap();

/**
 * Find the operand that gave an expression error its location.
 * @param {any} root @param {GencmuError} error @param {any} [origin]
 */
export function argumentErrorOrigin50(root,error,origin) {
  const pending = [{node:root, origin, path:/** @type {string[]} */ ([]) }];
  while (pending.length) {
    const entry = /** @type {typeof pending[number]} */ (pending.pop());
    const {node} = entry;
    if (!node || typeof node !== "object") continue;
    const owner = EXPRESSION_ARGUMENTS50.get(node);
    const actual = owner ?? entry.origin;
    const path = owner ? [] : entry.path;
    const site = ARGUMENT_SOURCE50.get(node);
    if (actual && site?.document === error.where.document && site?.at &&
        site.at[0] === error.where.line && site.at[1] === error.where.column) {
      return {instance:actual.instance,index:actual.index,operandPath:path};
    }
    for (const [field,child] of Object.entries(node)) {
      if (field !== "at") pending.push({node:child,origin:actual,path:[...path,field]});
    }
  }
  return null;
}

/** @param {any} root @param {string[]} path */
export function argumentOperand50(root,path) {
  let node = root;
  for (let index = 0; index <= path.length; index++) {
    if (!node || typeof node !== "object") return {};
    const forwarded = FORWARDED_EXPRESSION50.get(node);
    if (forwarded) return {from:{...forwarded,operandPath:path.slice(index)}};
    if (index === path.length) return {site:ARGUMENT_SOURCE50.get(node)};
    node = node[path[index]];
  }
  return {};
}


/** @param {any} arg @param {boolean} format50 */
export function isBodyArgument(arg, format50) {
  return Boolean(arg.body || arg.targets || arg.requirements || arg.rule || arg.call ||
    arg.splice || arg.test || arg.range || arg.wildcard || format50 && arg.tag);
}

/** @param {string} param @param {string} template */
export function expressionArgumentMessage(param, template) {
  return `the argument for @${param} of ${template} stands in an expression, which takes a marked expression (=…), a string or a constant`;
}

/**
 * @param {string} reason
 * @param {{document:string, at:number[]}} actual
 * @param {{document:string, at:number[]}} use
 * @param {{document:string, at:number[]}} call
 * @param {string} instance
 */
export function templateArgumentError50(reason, actual, use, call, instance) {
  const [line, column] = actual.at;
  const site = `${actual.document}:${line}:${column}`;
  return new GencmuError("grammar", `${site}: ${reason} at ${use.document}:${use.at[0]}:${use.at[1]}, in ${instance} called at ${call.document}:${call.at[0]}:${call.at[1]}`,
    { document: actual.document, line, column });
}

// Shared unresolved template nodes. This module has no loader dependencies.
import { copyPatternLocation, patternBindingFaults } from "./pattern-shapes.js";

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

/** The declaration namespace of a rule record. @param {any} rule */
export function templateDeclaration(rule) {
  return rule.params ? "family" : rule.args ? "exact" : rule.instance ? "alias" : "rule";
}

/**
 * Bind a pattern parameter in its written position. An actual keeps its
 * category until this read, and the use supplies the node decorations.
 * @param {any} actual @param {any} use
 * @param {() => any} children @param {(message:string)=>any} fail
 * @param {boolean} [endpoint]
 */
export function bindPatternArgument(actual, use, children, fail, endpoint = false) {
  const at = use.at;
  const arg = actual?.expression ?? actual?.literal ?? actual;
  /** @param {any} value @returns {any} */
  const atom = value => {
    if (value.rule) return {name:value.rule,at};
    if (value.tag || value.terminal) return {terminal:value.tag ?? value.terminal,at};
    if (value.pattern) return value.pattern;
    if ("string" in value) return {literal:{string:value.string},at};
    if (value.const) return {constant:value.const,at};
    if (value.test) return {...value,expr:atom(argumentOfExpression(value.expr))};
    if (value.range || value.wildcard || value.call) return {...value,at};
    return fail(endpoint ? "path step needs two patterns" : "a pattern parameter requires a rule, terminal, string or pattern");
  };
  const result = atom(arg);
  if (patternBindingFaults.has(result)) return result;
  if (!use.exact && !("children" in use)) return result;
  if (["union","intersection","difference","path","step"].some(key => key in result)) {
    return fail("a compound pattern cannot carry node decorations");
  }
  const bound = {...result};
  if (use.exact) {
    if (bound.exact) return fail("an exact prefix conflicts with an argument prefix");
    bound.exact = true;
  }
  if ("children" in use) {
    if (!("name" in bound || "call" in bound) || "children" in bound) {
      return fail("an attached list requires a rule test without children");
    }
    bound.children = children();
  }
  return bound;
}

/**
 * A test uses the prefix of its atom. Only an undecorated node atom, or a
 * tag test inside a value test, can sit inside a test.
 * @param {any} test @param {(message:string)=>any} fail
 */
export function bindPatternTest(test, fail) {
  const atom = test.expr;
  const valid = ["name", "call", "terminal", "literal", "range", "wildcard", "constant", "param"].some(key => key in atom)
    || test.test !== "tags" && atom.test === "tags";
  if (!valid || atom.children) return fail("a tested pattern parameter requires a node atom");
  if (!atom.exact) return test;
  if (test.exact) return fail("an exact prefix conflicts with an argument prefix");
  const { exact, ...expr } = atom;
  copyPatternLocation(atom,expr);
  return { ...test, exact, expr };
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
  if (value.expression && typeof value.expression.string === "string") {
    const result = { string: value.expression.string };
    copyLocation?.(value, result);
    return result;
  }
  if(value.body && value.lambda === undefined) {
    const converted=argumentOfExpression(normalizeArgument(value.body,copyLocation,patterns));
    copyLocation?.(value,converted);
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


/** A named target argument retains each alternative and its writer position.
 * @param {any} argument
 * @returns {any[]}
 */
export function argumentTargets(argument) {
  return (argument.targets ?? [argument]).map((/** @type {any} */ target) =>
    target.tag === undefined ? target : { terminal: target.tag, ...(target.at && {at: target.at}) });
}

/**
 * A positional target can name only the edge in the method's direction.
 * @param {string} method @param {any} target
 * @returns {string|undefined}
 */
export function markerTargetProblem(method,target) {
  if (!target.marker) return undefined;
  const expected = method === "followed-by" ? "⊣" : method === "preceded-by" ? "⊢" : null;
  return target.marker === expected ? undefined : `${target.marker} cannot be a target of .${method}`;
}
