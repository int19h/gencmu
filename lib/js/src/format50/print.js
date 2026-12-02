// The canonical spelling of a template call of format 50 (engine §2.3,
// "Identity and names"). A marked expression argument prints `= ` and its
// normalized expression, with the parentheses that recover its tree
// (docs/engine.md, "Expression grammar"). Other arguments keep the spellings of format 49.

import { layeredPatternText } from "../pattern-shapes.js";
import { stringName } from "../tags.js";
import { methods50 } from "./signatures.js";
import { normalizeStringArgument } from "./records.js";

// Binding strength, strongest first (docs/engine.md, "Expression grammar").
const LEVEL = { atom: 0, post: 1, sum: 2, inter: 3, union: 4, comparison: 5, neg: 6, conj: 7, disj: 8, implication: 9 };

/** @param {any} node */
function levelOf(node) {
  if (node.concat || node.op === "+") return LEVEL.sum;
  if (node.intersection) return LEVEL.inter;
  if (node.union || node.difference) return LEVEL.union;
  if (node.op !== undefined) return LEVEL.comparison;
  if (node.not !== undefined) return LEVEL.neg;
  if (node.all) return LEVEL.conj;
  if (node.any) return LEVEL.disj;
  if (node.if !== undefined && node.else === undefined) return LEVEL.implication;
  if (node.lambda !== undefined && node.lambda !== "") return LEVEL.implication;
  if (node.property !== undefined || node.method !== undefined || node.map !== undefined || node.flatten !== undefined) return LEVEL.post;
  return LEVEL.atom;
}

/**
 * The canonical spelling of an expression.
 * @param {any} node
 * @param {any} unicode
 * @returns {any}
 */
export function printExpression(node, unicode) {
  /** @param {any} item */
  const print = item => printExpression(item, unicode);
  // An operand that binds more weakly than its place takes parentheses.
  /**
   * @param {any} item
   * @param {any} limit
   */
  const operand = (item, limit) => levelOf(item) > limit ? `(${print(item)})` : print(item);
  if (node.string !== undefined) return stringName(node.string, unicode);
  if (node.integer !== undefined) return node.integer;
  if (node.capture !== undefined) return `$${node.capture}`;
  if (node.const !== undefined) return `$${node.const}`;
  if (node.apply !== undefined) return `$${node.apply}(${print(node.arg)})`;
  if (node.param !== undefined) return `@${node.param}`;
  if (node.item) return "'";
  if (node.pattern !== undefined) return canonicalArgument({ pattern: node.pattern }, unicode);
  if (node.emptySet) return "∅";
  if (node.bag) return `{${node.bag.map((/** @type {any} */ entry) => printEntry(entry, unicode)).join(", ")}}`;
  if (node.list) return `[${node.list.map((/** @type {any} */ item) => prefix(item, unicode) + (item.kind === "splat" ? "*" : "") + print(item.value)).join(", ")}]`;
  if (node.if !== undefined && node.else !== undefined) return `(${print(node.if)} ? ${print(node.then)} | ${print(node.else)})`;
  if (node.if !== undefined) return `${operand(node.if, LEVEL.implication - 1)} ⟹ ${operand(node.then, LEVEL.implication)}`;
  if (node.lambda !== undefined) return node.lambda === "" ? print(node.body) : `$${node.lambda} ↦ ${print(node.body)}`;
  if (node.any) return node.any.map((/** @type {any} */ item) => operand(item, LEVEL.disj - 1)).join(" ∨ ");
  if (node.all) return node.all.map((/** @type {any} */ item) => operand(item, LEVEL.conj - 1)).join(" ∧ ");
  if (node.not !== undefined) return `¬${operand(node.not, LEVEL.neg)}`;
  if (node.op === "+") return `${operand(node.left, LEVEL.sum)} + ${operand(node.right, LEVEL.sum - 1)}`;
  if (node.op !== undefined) return `${operand(node.left, LEVEL.comparison - 1)} ${node.op} ${operand(node.right, LEVEL.comparison - 1)}`;
  if (node.concat) return node.concat.map((/** @type {any} */ item, /** @type {any} */ index) => operand(item, index ? LEVEL.sum - 1 : LEVEL.sum)).join(" ++ ");
  if (node.intersection) return node.intersection.map((/** @type {any} */ item, /** @type {any} */ index) => operand(item, index ? LEVEL.inter - 1 : LEVEL.inter)).join(" ∩ ");
  // A union is flat. A difference after its first operand takes parentheses.
  if (node.union) return node.union.map((/** @type {any} */ item, /** @type {any} */ index) => operand(item, index ? LEVEL.union - 1 : LEVEL.union)).join(" ∪ ");
  if (node.difference) return `${operand(node.difference[0], LEVEL.union)} ∖ ${operand(node.difference[1], LEVEL.union - 1)}`;
  const receiver = node.receiver ? operand(node.receiver, LEVEL.post) : "";
  if (node.property !== undefined) return `${receiver}'${node.property}`;
  if (node.flatten !== undefined) return `${operand(node.flatten, LEVEL.post)}↓`;
  if (node.map !== undefined) {
    const by = node.by;
    const selector = by.property !== undefined && !by.receiver ? `'${by.property}`
      : by.method !== undefined && !by.receiver ? `.${method(by, unicode)}` : `(${print(by)})`;
    return `${operand(node.map, LEVEL.post)}!${selector}`;
  }
  if (node.method !== undefined) return `${receiver}.${method(node, unicode)}`;
  if (node.body || node.rule || node.call || node.tag || node.targets || node.requirements) return canonicalArgument(node, unicode);
  return JSON.stringify(node);
}

/**
 * @param {any} node
 * @param {any} unicode
 */
function method(node, unicode) {
  const takes = (methods50.get(node.method)?.max ?? 0) > 0;
  if (!takes) return node.method;
  const args = node.args.map((/** @type {any} */ arg) => {
    if (arg.test) return templateBodyText(arg, unicode);
    if (arg.key !== undefined) return arg.key;
    if (arg.body !== undefined) return templateBodyText(arg.body, unicode);
    if (arg.call !== undefined) return printCall(arg, unicode);
    if (arg.marker !== undefined || arg.rule !== undefined || arg.terminal !== undefined) return canonicalArgument(arg, unicode);
    return printExpression(arg, unicode);
  });
  const separator = node.method === "followed-by" || node.method === "preceded-by" ? " | " : ", ";
  return `${node.method}(${args.join(separator)})`;
}

/**
 * @param {any} item
 * @param {any} unicode
 */
function prefix(item, unicode) {
  const gates = (item.gates ?? []).map((/** @type {any} */ gate) => `${gate.negated ? "¬" : ""}${gate.feature}? `).join("");
  return gates + (item.guard ? `${printExpression(item.guard, unicode)}? ` : "");
}

/**
 * @param {any} entry
 * @param {any} unicode
 */
function printEntry(entry, unicode) {
  const head = prefix(entry, unicode);
  switch (entry.kind) {
    case "bare": return head + entry.key;
    case "write": return head + entry.keys.map((/** @type {any} */ key) => `${key}: `).join("") + printExpression(entry.value, unicode);
    case "copy": return head + `${printExpression(entry.source, unicode)}'${entry.key}`;
    case "splat": return head + `*${printExpression(entry.value, unicode)}`;
    case "delete": return head + `¬${entry.key}`;
    default: return head + JSON.stringify(entry);
  }
}

/**
 * The canonical spelling of a template call of format 50.
 * @param {any} call a call record of a DOM 50
 * @param {any} unicode
 */
export function printCall(call, unicode) {
  const args = call.args.map(normalizeStringArgument).map((/** @type {any} */ arg) => canonicalArgument(arg, unicode));
  return `${call.call}(${args.join(", ")})`;
}

/** @param {any} value @param {any} unicode @returns {string} */
function templateQuoted(value,unicode) { return stringName(value,unicode); }

/** @param {any} n @param {any} unicode @returns {string} */
export function canonicalArgument(n,unicode) {
  const print=(/** @type {any} */ x)=>canonicalArgument(x,unicode);
  if (n.expression) return `= ${printExpression(n.expression, unicode)}`;
  if(n.set instanceof Set) return [...n.set].sort().join(' ') || '∅';
  if(n.call) return `${n.call}(${n.args.map(print).join(", ")})`;
  if(n.param) return '@'+n.param;
  if(n.integer || n.classifier) return n.integer??n.classifier;
  if(n.rule || n.tag || n.terminal || n.ref || n.name) return n.rule??n.tag??n.terminal??n.ref??n.name;
  if(n.const || n.constant) return '$'+(n.const??n.constant);
  if('string' in n) return templateQuoted(n.string,unicode);
  if(n.literal) return print(n.literal);
  if(n.range) return n.range.map(print).join('..');
  if(n.wildcard) return '_';
  if(n.empty) return 'ε';
  if(n.marker) return n.marker;
  if(n.remainder) return '…';
  if(n.emptySet) return '∅';
  if(n.requirements && !n.test) return '<'+n.requirements.flatMap((/** @type {any} */ x)=>x.value.set instanceof Set ? [...x.value.set].sort().map(tag=>(x.negated?'¬':'')+tag) : [(x.negated?'¬':'')+print(x.value)]).join(' ')+'>';
  if(n.targets) return n.targets.map(print).join(' | ');
  if(n.body) {
    const body=templateBodyText(n.body,unicode);
    return n.body.empty || n.body.optional || n.body.repeat ? body : '('+body+')';
  }
  if(n.test) return print(n.expr)+(n.test==='tags'?print({requirements:n.requirements}):n.test+print(n.value));
  if(n.pattern) return layeredPatternText(n.pattern,x=>canonicalArgument(x,unicode));
  if(n.concat || n.union || n.intersection || n.difference) {
    const key=/** @type {string} */ (['concat','union','intersection','difference'].find((/** @type {any} */ k)=>n[k]));
    const values=n[key];
    if(key==='union' && (values.every((/** @type {any} */ x)=>x.tag) || values.every((/** @type {any} */ x)=>'string' in x))) return values.map(print).join(' ');
    const op={concat:' ++ ',union:' ∪ ',intersection:' ∩ ',difference:' ∖ '}[key];
    return values.map((/** @type {any} */ x,/** @type {number} */ i)=>templateTermGroup(x,key,i)?'('+print(x)+')':print(x)).join(op);
  }
  if(n.method === 'parse') return print(n.receiver)+'.parse('+templateBodyText(n.args[0].body,unicode)+')';
  if(n.method) {
    const receiver=print(n.receiver);
    const grouped=templateTermGroup(n.receiver,'method',0);
    return (grouped?'('+receiver+')':receiver)+'.'+n.method+(n.args.length?'('+n.args.map(print).join(['followed-by','preceded-by'].includes(n.method)?' | ':', ')+')':'');
  }
  if(n.capture!==undefined) return '$'+n.capture;
  if(n.if) return (templateBooleanGroup(n.if,'if')?'('+print(n.if)+')':print(n.if))+' ⟹ '+print(n.then);
  if(n.op) return [n.left,n.right].map(x=>x.if?'('+print(x)+')':print(x)).join(' '+n.op+' ');
  if(n.not) return '¬'+(templateBooleanGroup(n.not,'not')?'('+print(n.not)+')':print(n.not));
  if(n.any || n.all) {
    const key=n.any?'any':'all';
    return n[key].map((/** @type {any} */ x)=>templateBooleanGroup(x,key)?'('+print(x)+')':print(x)).join(n.any?' ∨ ':' ∧ ');
  }
  if(n.splice) return "*"+print(n.splice);
  if(n.captured!==undefined) return '$'+n.captured;
  throw new Error('unprintable argument '+JSON.stringify(n));
}

/** @param {any} n @param {string} parent @param {number} index @returns {boolean} */
function templateTermGroup(n,parent,index) {
  if(n.if) return true;
  const key=['concat','union','intersection','difference'].find(k=>k in n);
  if(!key) return false;
  const run=key==='union' && (n.union.every((/** @type {any} */ x)=>x.tag) || n.union.every((/** @type {any} */ x)=>'string' in x));
  if(run) return parent==='intersection' || parent==='difference';
  /** @type {Record<string,number>} */
  const priority={union:1,difference:1,intersection:2,concat:3,method:4};
  return priority[key]<priority[parent] || (priority[key]===priority[parent] && (parent==='intersection' || index>0 && (parent==='union' || parent==='difference')));
}

/** @param {any} n @param {string} parent @returns {boolean} */
function templateBooleanGroup(n,parent) {
  const key=['if','any','all','not'].find(k=>k in n);
  if(!key) return false;
  /** @type {Record<string,number>} */
  const priority={if:1,any:2,all:3,not:4};
  return priority[key]<priority[parent] || priority[key]===priority[parent] && parent!=='not';
}

/** @param {any} n @param {any} unicode @param {string} [parent] @returns {string} */
export function templateBodyText(n,unicode,parent='') {
  const key=['seq','and','choice','ranked'].find((/** @type {any} */ k)=>n[k]);
  if(key) {
    /** @type {Record<string,number>} */
    const priority={seq:3,and:2,choice:1,ranked:1};
    const text=n[key].map((/** @type {any} */ x)=>templateBodyText(x,unicode,key)).join({seq:' ',and:' & ',choice:' | ',ranked:' ≻ '}[key]);
    return parent && priority[key]<=priority[parent]?'('+text+')':text;
  }
  if(n.optional) {
    const open = n.elidable ? '[+' : '[';
    if (n.default === undefined) return open + templateBodyText(n.optional,unicode) + ']';
    const parts = n.optional.seq ?? [n.optional];
    const parent = n.optional.seq ? 'seq' : '';
    const [head,...rest] = parts.map((/** @type {any} */ part)=>templateBodyText(part,unicode,parent));
    return open + [head + ' ≝ ' + canonicalArgument(n.default,unicode),...rest].join(' ') + ']';
  }
  if(n.repeat) return '{'+(n.chain==='left'?'... ':'')+templateBodyText(n.repeat,unicode)+(n.chain==='right'?' ...':'')+(n.separator?' / '+templateBodyText(n.separator,unicode):'')+'}';
  return canonicalArgument(n,unicode);
}
