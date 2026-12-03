import { copySelectedQuerySite } from "./query-forms.js";
// Load-time template expansion (engine §2.3). Source DOMs stay unresolved.
import { bridgeBuild, expandedDomProblem, isDomConstant } from "./dom.js";
import { countWork, hooks } from "./testing.js";
import { copyRankedLocation } from "./ranked.js";
import { copyRecipeLocation, recipeLocations } from "./recipes.js";
import { copyBoundaryLocation } from "./boundary.js";
import { GencmuError } from "./errors.js";
import { refusal } from "./format50/refusals.js";
import { canonicalArgument } from "./format50/print.js";
export { canonicalArgument, templateBodyText } from "./format50/print.js";
import { layeredPatternText, copyPatternLocation, failedPatternBinding, patternLocations } from "./pattern-shapes.js";

import { bindPatternArgument, bindPatternTest, templateDeclaration, hasUnresolved, argumentOfExpression, argumentTargets, markerTargetProblem, normalizeArgument, patternTerm, patternConstantNames, sourceKeys, ARGUMENT_SOURCE50, EXPRESSION_ARGUMENTS50, PARAMETER_READERS50, PARAMETER_TRUTHS50, isBodyArgument, expressionArgumentMessage, templateArgumentError50, FORWARDED_EXPRESSION50 } from "./template-nodes.js";
import { ARGUMENT_KEYS50, keyedRefuseFact, NATIVE_ARGUMENT, NATIVE_FAILS, NATIVE_KEYS, BODY_MARKS50, NATIVE_VALUE_STATUS, hasEmptyAlternative50, RANGE_ORIGINS50, TEMPLATE_FLOW50, WRITTEN_AT50, VALUE_TEST_READS, refuseFact } from "./methods.js";
export { hasUnresolved, argumentOfExpression, normalizeArgument } from "./template-nodes.js";

/** @param {any} node @returns {string[]} */
function orderedKeys(node) {
  const order = ['if', 'then', 'op', 'left', 'right', 'not', 'any', 'all', 'body', 'targets', 'requirements', 'negated', 'value', 'pattern', 'child', 'children', 'expr', 'repeat', 'separator', 'optional', 'seq', 'choice', 'ranked', 'and', 'union', 'intersection', 'difference', 'concat', 'items', 'tags', 'image', 'before', 'after'];
  return [...order.filter(key=>Object.hasOwn(node,key)), ...Object.keys(node).filter(key=>key!=='at' && !order.includes(key)).sort()];
}


/** @param {any} value @param {Set<string>} [patterns] @returns {any} */
function normalizeTemplateArgument(value, patterns = new Set()) {
  return normalizeArgument(value,(source,target)=>{
    const at = WRITTEN_AT50.get(source);
    if (at) WRITTEN_AT50.set(target, at);
    copyRankedLocation(source,target);
    copyRecipeLocation(source,target);
    copyBoundaryLocation(source,target);
    copySelectedQuerySite(source,target);
    copyPatternLocation(source,target);
    copyTestRead(source,target);
    const site = ARGUMENT_SOURCE50.get(source);
    if (site) ARGUMENT_SOURCE50.set(target, site);
    const forwarded = FORWARDED_EXPRESSION50.get(source);
    if (forwarded) FORWARDED_EXPRESSION50.set(target,forwarded);
  },patterns);
}

/**
 * A copy of a value test of the format 50 bridge keeps the read that it
 * names (methods.js, VALUE_TEST_READS). A copy of a binder or a body keeps
 * its route marks (methods.js, BODY_MARKS50).
 * @param {any} source
 * @param {any} target
 */
function copyTestRead(source,target) {
  const read=VALUE_TEST_READS.get(source);
  if(read!==undefined) VALUE_TEST_READS.set(target,read);
  const marks=BODY_MARKS50.get(source);
  if(marks!==undefined) BODY_MARKS50.set(target,marks);
}

/** @param {any} test @returns {any} */
function distributeFamilyTest(test) {
  for(const key of ['union','intersection','difference']) if(test.expr?.[key]) {
    const result={ [key]:test.expr[key].map((/** @type {any} */ part)=>distributeFamilyTest({...test,expr:part})) };
    copyPatternLocation(test,result);
    return result;
  }
  return test;
}

/** @param {any} value @returns {any} */
function templateIdentity(value) {
  if(Array.isArray(value)) return value.map(templateIdentity);
  if(!value || typeof value!=="object") return value;
  return Object.fromEntries(Object.keys(value).filter((/** @type {any} */ k)=>k!=="at").sort().map((/** @type {any} */ k)=>[k,templateIdentity(value[k])]));
}

/** @param {any} root @returns {any[]} */
function templateNodes(root) {
  const found=[],pending=[root];
  while(pending.length) {
    const n=pending.pop();
    if(!n || typeof n!=="object") continue;
    if(!Array.isArray(n)) found.push(n);
    const children=(Array.isArray(n) ? n : sourceKeys(n).filter(k=>k!=="at").map(k=>n[k])).filter(v=>v && typeof v==="object");
    for(let i=children.length-1;i>=0;i--) pending.push(children[i]);
  }
  return found;
}

/**
 * The nominal category a reached selector requires from its argument.
 * @param {any} arg @param {string} param @param {string} method
 * @param {{has:(name:string)=>boolean}} families @param {any} unicode
 */
export function templateTargetProblem50(arg, param, method, families, unicode) {
  if (arg.marker) return arg.marker === (method === "followed-by" ? "⊣" : method === "preceded-by" ? "⊢" : "") ? null : `${arg.marker} cannot be a target of .${method}`;
  if (arg.rule && families.has(arg.rule)) return "a bare template reference must name one instance";
  if (arg.rule || arg.call || method !== "without-elision-except" && (arg.tag || arg.terminal)) return null;
  return `argument ${canonicalArgument(arg, unicode)} is invalid at @${param} in target position`;
}

/**
 * Whether a clause as written mentions a parameter (engine §3.6).
 * @param {any} node
 * @returns {boolean}
 */
function mentionsParameter(node) {
  const pending = [node];
  while (pending.length) {
    const current = pending.pop();
    if (!current || typeof current !== "object") continue;
    if (Array.isArray(current)) { for (let index = current.length - 1; index >= 0; index--) pending.push(current[index]); continue; }
    if (typeof current.param === "string") return true;
    for (const key of Object.keys(current)) if (key !== "at") pending.push(current[key]);
  }
  return false;
}

/** @param {any[]} documents @param {any} unicode @param {{call:any,document:string}} [trial] @returns {any} */
export function expandTemplates(documents,unicode,trial) {
  if(!documents.some((/** @type {any} */ d)=>hasUnresolved(d.dom))) return {documents,order:null,templates:[],instances:[]};
  /** @type {{names:string[],name:string,where:{document:string,line:number|undefined,column:number|undefined}}[]} */
  const erasureChecks=[];
  const patterns=patternConstantNames(documents.flatMap(d=>d.dom.constants));
  const normalize=(/** @type {any} */ value)=>normalizeTemplateArgument(value,patterns);
  const templates=new Map(), names=new Map(), instances=new Map();
  /** @type {string[]} */ const slots=[];
  /** @type {any[]} */ const events=[];
  /** @type {any[]} */ const queue=[];
  /** @type {any[]} */ const extraEvents=[];
  /** @type {any[]} */ const sourceEvents=[];
  /** @type {(event:any,node:any,message:string)=>never} */
  /** @type {(event:any,node:any,message:string)=>GencmuError} */
  const failure=(event,node,message)=>{
    const at=node?.at??event.rule.at;
    const context=event.origin ? `, in ${event.instance} called at ${event.origin.document}:${event.origin.at[0]}:${event.origin.at[1]}` : '';
    return new GencmuError('grammar',`${event.path}:${at[0]}:${at[1]}: ${message}${context}`,{document:event.path,line:at[0],column:at[1],...(message.startsWith('unbounded-instantiation:')?{code:'unbounded-instantiation'}:{})});
  };
  const fail=(/** @type {any} */ event,/** @type {any} */ node,/** @type {string} */ message)=>{throw failure(event,node,message);};
  // Format 50 prepares the instances that a finite expansion reaches, and
  // leaves a pending reference where an expansion needs more: at a call on
  // a growing cycle, at a family that a parameter passes to an exact target,
  // and at a call to an instance whose expansion failed. Recognition raises
  // the failure of a pending reference where the dot of its production
  // reaches it (docs/engine.md, "Load and specialization").
  const demand50=bridgeBuild();
  /** @type {WeakMap<GencmuError,{index:number,member:number,description:string}>} */
  const markerActual = new WeakMap();
  /** @param {any} event @param {any} use @param {any} marker @param {string} description @param {number} [member] */
  const failMarker = (event,use,marker,description,member = 0) => {
    const index = event.rule.params?.indexOf(use?.param) ?? -1;
    if (!demand50 || index < 0) return fail(event,marker,description);
    const error = failure(event,marker,description);
    markerActual.set(error,{index,member,description});
    throw error;
  };
  /** @param {any} instance @param {any} doc @param {any} callAt @param {any} at */
  const badCapture = (instance, doc, callAt, at) => new GencmuError("grammar",
    `rule ${instance}: a malformed capture, in ${instance} called at ${doc}:${callAt[0]}:${callAt[1]}`,
    { document: doc, line: at[0], column: at[1] });
  /** @type {Set<string>} Calls whose wrapping can grow around a written cycle. */
  const growing = new Set();
  /** @type {Map<string, import("./methods.js").TemplateFlow50[]>} */
  const flows = new Map();
  /** @type {Map<string, GencmuError>} */
  const limited = new Map();
  /** @type {(path:string, node:any)=>string} */
  const siteKey=(path,node)=>`${path}:${node.at?.[0]}:${node.at?.[1]}:${node.call}`;
  /** @type {Map<string, GencmuError>} the failure of each pending reference, by its name */
  const pending=new Map();
  /** @type {Map<string, any>} Expressions that a reached operand can demand. */
  const argumentValues = new Map();
  /** @type {(error:GencmuError)=>string} */
  const pendingName=(error)=>{
    // The form of an instance name, which no written name takes.
    const name=`\u0000pending(${pending.size})`;
    pending.set(name,error);
    return name;
  };
  let serial=0;
  for(const [inspectionRun, document] of documents.entries()) {
    const declarations=['rules','constants','directives','classifiers','implications'].flatMap(kind=>document.dom[kind].map((/** @type {any} */ rule)=>({kind,rule}))).sort((a,b)=>a.rule.at[0]-b.rule.at[0]||a.rule.at[1]-b.rule.at[1]);
    for(const {kind,rule} of declarations) {
    const event={path:document.path,rule,index:serial++,inspectionRun,kind:['rules','directives','constants','classifiers','implications'].indexOf(kind)};
    sourceEvents.push(event);
    if(kind!=='rules') {extraEvents.push(event);continue;}
    events.push(event);
    if(rule.params) {
      const previous=templates.get(rule.name);
      if(rule.op==='define') {
        if(previous || names.has(rule.name)) fail(event,rule,`duplicate template ${rule.name}`);
        templates.set(rule.name,{name:rule.name,arity:rule.params.length,events:[event],at:rule.at,path:event.path});
      } else {
        if(!previous || previous.arity!==rule.params.length) fail(event,rule,`template ${rule.name} requires an earlier declaration with the same arity`);
        previous.events.push(event);
      }
    } else if(!rule.args) {
      if(templates.has(rule.name)) fail(event,rule,'a template and an ordinary rule cannot share a name');
      const previous=names.get(rule.name);
      if(rule.op==='define') {
        if(previous) fail(event,rule,`duplicate rule ${rule.name}`);
        names.set(rule.name,{events:[event],binding:null});slots.push(rule.name);
      } else {
        if(!previous) fail(event,rule,`${rule.name} requires an earlier definition`);
        previous.events.push(event);
      }
    }
  }
  }
  // Inspect every definition, including discarded and uncalled definitions.
  const edges=new Map();
  for(const template of templates.values()) for(let i=0;i<template.arity;i++) edges.set(template.name+':'+i,[]);
  for(const event of sourceEvents) {
    const {rule}=event,params=rule.params??[];
    for(const n of templateNodes(rule)) {
      if(n.param && !params.includes(n.param)) fail(event,n,`undeclared parameter @${n.param}`);
      if(!n.call) continue;
      const target=templates.get(n.call);
      if(!target) fail(event,n,`unknown template ${n.call}`);
      if(n.args.length!==target.arity) fail(event,n,`template ${n.call} expects ${target.arity} arguments`);
      n.args.forEach((/** @type {any} */ arg,/** @type {number} */ i)=>{
        let normalized;
        for(const part of templateNodes(arg)) {
          if(part.capture!==undefined || part.captured!==undefined) fail(event,part,'an argument cannot read or declare captures');
          if (part.param && params.includes(part.param)) {
            const from = rule.name + ':' + params.indexOf(part.param);
            const to = n.call + ':' + i;
            normalized ??= normalize(arg);
            const wraps = normalized.param !== part.param && normalized.expression?.param !== part.param;
            edges.get(from)?.push({to, growing:wraps, event, node:n, argument:arg});
            if (demand50) {
              const key = siteKey(event.path, n);
              const list = flows.get(key) ?? [];
              if (!list.some(flow => flow.from === from && flow.to === to)) {
                list.push({ from, to, document: event.path, at: n.at,
                  argument: wraps ? canonicalArgument(arg, unicode) : null });
              }
              flows.set(key, list);
            }
          }
        }
      });
    }
  }
  // Every growing edge must lack a return path. Unchanged cycles are finite.
  for(const [from,list] of edges) for(const edge of list) if(edge.growing) {
    const pending=[{to:edge.to,previous:/** @type {any} */ (null)}],seen=new Set();
    while(pending.length) {
      const state=pending.pop();
      if(!state) break;
      if(state.to===from) {
        const steps=[];
        for(let step=state.previous;step;step=step.previous) steps.push(step);
        steps.reverse();
        const cycle=[{from,edge},...steps];
        const trail=cycle.map(({from,edge})=>`${from} → ${edge.to} at ${edge.event.path}:${edge.node.at[0]}:${edge.node.at[1]}`).join(' then ');
        const witness=failure(edge.event,edge.node,`unbounded-instantiation: ${trail}, growing argument ${canonicalArgument(edge.argument,unicode)}`);
        if(!demand50) throw witness;
        // A possible cycle bounds preparation. Its verdict belongs to the
        // actual calls that reach a return to the growing parameter.
        growing.add(siteKey(edge.event.path, edge.node));
        break;
      }
      if(seen.has(state.to)) continue;
      seen.add(state.to);
      for(const next of edges.get(state.to)??[]) pending.push({to:next.to,previous:{from:state.to,edge:next,previous:state.previous}});
    }
  }
  /** @type {(call:any,event:any,discover?:boolean)=>any} */
  const intern=(call,event,discover=false)=>{
    const signature=templates.get(call.call);
    if(!signature || !Array.isArray(call.args) || signature.arity!==call.args.length) fail(event,call,'an instance call requires the declared arity');
    const args=call.args.map(normalize);
    const normalized={call:call.call,args,at:call.at};
    const key=JSON.stringify(templateIdentity(normalized));
    if(!instances.has(key)) {
      const item={key,call:normalized,canonical:canonicalArgument(normalized,unicode),name:null,origin:{document:event.path,at:call.at},locals:[],definitions:[],
        // The written place of each actual that names a rule, where a
        // format 50 reader of it fails (rewrite).
        actuals:call.args.map((/** @type {any} */ arg)=>({name:arg?.rule ?? arg?.ref,at:WRITTEN_AT50.get(arg) ?? arg?.at ?? recipeLocations.get(arg)}))};
      instances.set(key,item);
    }
    const instance=instances.get(key);
    if(discover && !instance.discovered) {
      instance.discovered=true;instance.origin={document:event.path,at:call.at};
      instance.growthDepth = (event.growthDepth ?? 0) + Number(growing.has(siteKey(event.path, call)));
      queue.push(instance);
    }
    return instance;
  };
  /** @type {(root:any,event:any,record?:typeof intern)=>void} */
  const discover=(root,event,record=intern)=>{
    /** @type {(n:any)=>void} */
  const visit=(/** @type {any} */ n)=>{
      if(!n || typeof n!=='object') return;
      if(Array.isArray(n)) { n.forEach(visit); return; }
      if(n.alternatives) {
        n.alternatives.forEach((/** @type {any} */ alternative,/** @type {number} */ index)=>{
          visit(alternative.expr);visit(alternative.tags);visit(alternative.value);visit(alternative.image);
          if(index===0) {
            visit(n.tags);visit(n.value);visit(n.image);visit(n.conditions);visit(n.error);visit(n.warning);visit(n.emit);
          }
        });
        return;
      }
      const children=n.method?[n.receiver,n.args]:n.call?[n.args]:orderedKeys(n).map(key=>n[key]);
      for(const value of children) {
        if(Array.isArray(value)) value.forEach(visit);else if(value && typeof value==='object') visit(value);
      }
      if (n.call && !templateNodes(n.args).some((/** @type {any} */ x) => x.param)) {
        const site = siteKey(event.path, n);
        if (growing.has(site) && ((event.growthDepth ?? 0) >= 2 || queue.length >= 4096)) {
          if (!limited.has(site)) limited.set(site, refusal(failure(event, n, "the format 50 recognizer cannot yet prepare this template call within its expansion limit")));
        } else record(n, event, true);
      }
      if(n.call && n.children) visit(n.children);
    };
    visit(root);
  };
  // Resolve public-name edits at their written position, before final bindings.
  const current=new Map(),ordinary=new Map();
  for(const event of events) {
    const {rule}=event;
    const category = templateDeclaration(rule);
    if(category === "family") continue;
    if(category === "exact") {
      const template=templates.get(rule.name);
      if(!template || template.events[0].index>=event.index) fail(event,rule,'an instance edit requires an earlier template');
      const instance=intern({call:rule.name,args:rule.args,at:rule.at},event);instance.locals.push(event);
      continue;
    }
    if(category === "alias") {
      const instance=intern(rule.instance,event),old=current.get(rule.name);
      if(instance.name && instance.name!==rule.name) fail(event,rule,'an instance has at most one public name');
      if(old===instance) fail(event,rule,'repeating an instance binding is invalid');
      if(old) {old.name=null;old.binding=null;}
      instance.name=rule.name;instance.binding={document:event.path,line:rule.at[0],column:rule.at[1]};current.set(rule.name,instance);ordinary.delete(rule.name);
    } else if(current.has(rule.name)) current.get(rule.name).locals.push(event);
    else {
      const list=ordinary.get(rule.name)??[];list.push(event);ordinary.set(rule.name,list);
    }
  }
  /** @type {(list:any[])=>any[]} */
  const retained=(/** @type {any} */ list)=>{
    let start=0;
    list.forEach((/** @type {any} */ event,/** @type {number} */ i)=>{if(event.rule.op!=='extend') start=i;});
    return list.slice(start);
  };
  const extraIndexes=new Set(extraEvents.map(event=>event.index));
  const retainedIndexes=new Set();
  /** @param {any[][]} histories */
  const rememberRetained=(...histories)=>{
    let first=0;
    for(const history of histories) for(const event of history) if(event.rule.op!=='extend') first=Math.max(first,event.index);
    for(const history of histories) for(const event of history) if(event.index>=first) retainedIndexes.add(event.index);
  };
  for(const template of templates.values()) rememberRetained(template.events);
  for(const history of ordinary.values()) rememberRetained(history);
  for(const instance of instances.values()) rememberRetained(templates.get(instance.call.call).events,instance.locals);
  // Complete the source pass before processing expanded definitions.
  for(const event of sourceEvents) {
    const rule=event.rule;
    if(extraIndexes.has(event.index)) {discover(rule,event);continue;}
    if(rule.instance) {discover(rule.instance,event);continue;}
    if(rule.args) discover({call:rule.name,args:rule.args,at:rule.at},event);
    if(retainedIndexes.has(event.index)) {
      const body={...rule};delete body.args;
      discover(body,event);
    }
  }
  const trialInstance = trial && intern(trial.call,{path:trial.document,rule:trial.call},true);
  /** @param {any} arg @param {any} event @param {any} use @param {string} message @param {number[]} [site] */
  function argumentFailure(arg, event, use, message, site = use.at ?? event.rule.at) {
    const index = event.rule.params.indexOf(use.param);
    const at = WRITTEN_AT50.get(arg) ?? event.actuals?.[index]?.at ?? event.origin.at;
    const error = templateArgumentError50(message, { document: event.origin.document, at },
      { document: event.path, at: site }, event.origin, event.instance);
    RANGE_ORIGINS50.set(error, { instance: event.instance, index, at: site,
      argumentUse: { document: event.path, at: site, reason: message } });
    return error;
  }

  /** @param {any} arg @param {any} requirement @param {any} event @param {string} position */
  function bindRequirement(arg, requirement, event, position) {
    const use = requirement.value;
    const negated = requirement.negated;
    if (arg.requirements && !negated) return arg.requirements;
    if (arg.tag || arg.const) return [{ negated, value: arg }];
    const expression = arg.expression;
    if (expression?.const) return [{ negated, value: expression }];
    if (expression?.emptySet) return [];
    if (expression?.bag?.every((/** @type {any} */ entry) => entry.kind === "bare" && !entry.gates.length && !entry.guard)) {
      return expression.bag.map((/** @type {any} */ entry) => ({ negated, value: { tag: entry.key } }));
    }
    if (expression && position === "expr") {
      const name = String(argumentValues.size);
      argumentValues.set(name, { expression, document: event.path, at: use.at ?? event.rule.at,
        origin: {instance:event.instance,index:event.rule.params.indexOf(use.param)},
        reader: { kind: "keys", message: "a tag set is needed here", at: use.at },
        error: (/** @type {string} */ reason) => argumentFailure(arg, event, use, reason) });
      return [{ negated, value: { tag: ARGUMENT_KEYS50 + name } }];
    }
    const message = arg.requirements ? "a requirement list cannot replace a negated requirement" : "a tag set is needed here";
    const name = pendingName(argumentFailure(arg, event, use, message));
    return [{ negated: false, value: { tag: refuseFact(name) } }];
  }
  /** @type {(arg:any,position:string,event:any,use:any)=>any} */
  const convert=(arg,position,event,use)=>{
    arg=normalize(arg);
    if(position==='arg') return arg;
    if(arg.marker) {
      if(position==='expr' || position==='target') return arg;
      failMarker(event,use,arg,`a marker cannot supply @${use.param} in ${position} position`);
    }
    /** @param {string} message @param {number[]} [site] */
    const argumentError = (message, site = use.at ?? event.rule.at) => argumentFailure(arg, event, use, message, site);
    if (demand50 && arg.expression) {
      if (position === "term") {
        const name = String(argumentValues.size);
        argumentValues.set(name, { expression: arg.expression, document: event.path, at: use.at ?? event.rule.at,
          origin: {instance:event.instance,index:event.rule.params.indexOf(use.param)},
          error: argumentError, reader: PARAMETER_READERS50.get(use) });
        return { method: NATIVE_ARGUMENT, receiver: { emptySet: true }, args: [{ string: name }] };
      }
      if (position === "expr") {
        const message = `argument ${canonicalArgument(arg, unicode)} is invalid at @${use.param} in body position`;
        return { ref: pendingName(argumentError(message)) };
      }
    }
    if(position==='expr') {
      if(arg.body) return arg.body;
      if(arg.targets) return {choice:arg.targets.map((/** @type {any} */ x)=>convert(x,'expr',event,use))};
      if(arg.rule || arg.tag || arg.terminal) return {ref:arg.rule??arg.tag??arg.terminal};
      if('string' in arg || arg.const) return {literal:arg};
      if(arg.call || arg.splice || arg.test || arg.range || arg.wildcard) return arg;
    } else if(position==='target') {
      if (demand50) {
        const message = templateTargetProblem50(arg, use.param, use.method, templates, unicode);
        if (message) throw argumentError(message);
      }
      if(arg.tag) return {terminal:arg.tag};
      if(arg.rule || arg.terminal || arg.call) return arg;
    } else if(position==='term') {
      const reader = PARAMETER_READERS50.get(use);
      const nonExpression = isBodyArgument(arg, demand50);
      const wrongType = nonExpression || typeof arg.string === 'string' || arg.integer !== undefined;
      const checkList = reader?.kind === "list" && (wrongType);
      const checkSet = reader && reader.kind !== "list";
      if (demand50 && (nonExpression || checkSet || checkList)) {
        const reason = nonExpression && reader?.kind === "truth" || !reader ? expressionArgumentMessage(use.param, event.rule.name) : reader.message;
        const name = `\u0000pending!argument${pending.size}`;
        pending.set(name, argumentError(reason, reader?.at));
        if (!reader || reader.kind === "list" || wrongType) {
          return { method: NATIVE_FAILS, receiver: { emptySet: true }, args: [{ string: name }] };
        }
        const fault = { tag: keyedRefuseFact(name, { all: true, keys: new Set() }) };
        const mode = reader.kind === "truth" ? "truth" : "require";
        return { method: NATIVE_KEYS, receiver: arg, args: [{ string: mode }, fault, ...(reader.fallback ? [reader.fallback] : [])] };
      }
      if (!nonExpression) return arg;
    }
    fail(event,use,`argument ${canonicalArgument(arg,unicode)} is invalid at @${use.param} in ${position} position`);
  };
  // A parameter can add an empty alternative to a choice. Remove the
  // copy prepared for a plain symbol before binding that parameter.
  /** @param {any} alternative @returns {any} */
  const omitSoleCopy = alternative => {
    const written = alternative.expr;
    const inner = written.expr;
    const marks = BODY_MARKS50.get(written)?.soleCopy;
    const wrapped = inner && BODY_MARKS50.get(inner)?.soleCopy;
    const copy = marks ?? (wrapped?.wrapped && wrapped.capture === written.capture ? wrapped : null);
    if (!copy) return alternative;
    /** @param {any} term @returns {any} */
    const withoutCopy = term => {
      if (!term) return term;
      if (term.union) return { ...term, union:term.union.map(withoutCopy) };
      if (term.method === "tags" && term.receiver.capture === copy.capture) return {emptySet:true};
      if (term.method === NATIVE_VALUE_STATUS && term.args[0].string === "inherit" && term.args[1].capture === copy.capture) return copy.fallback;
      return term;
    };
    return { ...alternative, expr:marks ? written : inner,
      ...(alternative.tags && {tags:withoutCopy(alternative.tags)}) };
  };
  /** @param {any} event @param {any} node @param {string} message */
  const patternFault = (event, node, message) => {
    if (!demand50) return fail(event,node,message);
    const at = node.at ?? patternLocations.get(node) ?? event.rule.at;
    const error = new GencmuError("grammar",message,{document:event.path,line:at[0],column:at[1]});
    return failedPatternBinding(at,error);
  };
  /** @param {any} actual @returns {any[]|null} */
  const patternKeys = actual => {
    if (actual.tag || actual.const) return [actual];
    if (actual.emptySet) return [];
    if (actual.union?.every((/** @type {any} */ term) => term.tag)) return actual.union;
    return null;
  };
  /** @type {(root:any,env:Map<string,any>,event:any,position?:string,endpoint?:boolean)=>any} */
  const substitute=(root,env,event,position='term',endpoint=false)=>{
    if(!root || typeof root!=='object' || isDomConstant(root)) return root;
    if(Array.isArray(root)) return root.map((/** @type {any} */ x)=>substitute(x,env,event,position,endpoint));
    const truth = PARAMETER_TRUTHS50.get(root);
    if (truth) {
      const name = String(argumentValues.size);
      const expression = bindArgumentExpression(truth.expression, env, event, true);
      argumentValues.set(name, { ...truth, expression, reader: { kind: "truth" } });
      return { ...root, args: [{ string: name }] };
    }
    if (root.expression && position === "arg") {
      const expression = bindArgumentExpression(root.expression, env, event);
      return withArgumentSite(root, normalize({ expression }));
    }
    if(root.param) {
      const actual = env.get(root.param);
      if (position === "pattern") {
        return bindPatternArgument(actual,root,() => substitute(root.children,env,event,"pattern-item"),
          message => patternFault(event,root,message),endpoint);
      }
      const converted=convert(actual,position,event,root);
      if (demand50 && position === "arg" && (converted.marker || converted.targets)) {
        // A caller can put a forwarded marker inside a new target choice.
        // Keep each member relative to the formal that supplied it.
        /** @param {any} target @param {number} member */
        const forwarded = (target,member) => {
          if (!target.marker) return target;
          const copy = {...target};
          RANGE_ORIGINS50.set(copy,{instance:event.instance,index:event.rule.params.indexOf(root.param),member,at:root.at});
          return copy;
        };
        return converted.targets
          ? {...converted,targets:argumentTargets(converted).map(forwarded)}
          : forwarded(converted,0);
      }
      return converted;
    }
    /** @type {Record<string,any>} */
  const result={};
    for(const key of sourceKeys(root)) {
      const value=root[key];
      if(key==='at') {result.at=value;continue;}
      if (key === "alternatives" && demand50 && hasEmptyAlternative50(value,env)) {
        result.alternatives = value.map((/** @type {any} */ alternative) => substitute(omitSoleCopy(alternative),env,event,"term"));
        continue;
      }
      if (demand50 && position === "arg" && key === "targets") {
        const targets = substitute(value,env,event,"arg");
        result.targets = targets.flatMap((/** @type {any} */ target) => target.targets ?? [target]);
        continue;
      }
      if(key==='args' && root.call) {
        result.args=value.map((/** @type {any} */ x)=>{
          const arg=substitute(x,env,event,'arg');
          if (!demand50 || !x.param) return arg;
          const copy={...arg};
          const at = WRITTEN_AT50.get(arg);
          if (at) WRITTEN_AT50.set(copy, at);
          RANGE_ORIGINS50.set(copy, {instance:event.instance,index:event.rule.params.indexOf(x.param),at:x.at});
          return copy;
        });
        continue;
      }
      if(key==='args' && root.method) {
        result.args=[];
        const neighbor = root.method === "followed-by" || root.method === "preceded-by";
        const target = neighbor || root.method === "tags" || root.method === "without-elision-except";
        if (root.method === "parse") {
          result.args = [{ body: substitute(value[0].body, env, event, "expr") }];
          continue;
        }
        for (const arg of value) {
          if (demand50 && target && arg.param && env.has(arg.param)) {
            const actual = env.get(arg.param);
            const use = { ...arg, method: root.method, at: root.at ?? arg.at };
            try {
              const choices = neighbor ? argumentTargets(actual) : [actual];
              for (const [member, choice] of choices.entries()) {
                const problem = markerTargetProblem(root.method,choice);
                if (problem) failMarker(event,arg,choice,problem,member);
                result.args.push(convert(choice, "target", event, use));
              }
            } catch (error) {
              if (!(error instanceof GencmuError) || markerActual.has(error)) throw error;
              const receiver = substitute(root.receiver, env, event, "term");
              return { method: NATIVE_FAILS, receiver, args: [{ string: pendingName(error) }] };
            }
          } else {
            result.args.push(substitute(arg, env, event, target ? "target" : "term"));
          }
        }
        const wrong = result.args.find((/** @type {any} */ operand) => markerTargetProblem(root.method,operand));
        if (wrong) {
          const use = value.find((/** @type {any} */ arg) => arg.param && env.get(arg.param)?.marker);
          failMarker(event,use,wrong,/** @type {string} */ (markerTargetProblem(root.method,wrong)));
        }
        continue;
      }
      if(key==='requirements') {
        result.requirements=[];
        for(const requirement of value) {
          const replacement=requirement.value.param?env.get(requirement.value.param):null;
          if (demand50 && replacement) {
            result.requirements.push(...bindRequirement(replacement, requirement, event, position));
          } else if(replacement && Object.keys(replacement).length===1 && 'requirements' in replacement) {
            if(requirement.negated) fail(event,requirement.value,'a requirement list cannot replace a negated requirement');
            for(const entry of replacement.requirements) result.requirements.push(entry);
          } else if (demand50 && position === "pattern" && replacement) {
            const keys = patternKeys(replacement);
            if (keys === null) return patternFault(event,requirement.value,"a pattern test needs a key set");
            for (const value of keys) result.requirements.push({...requirement,value});
          } else result.requirements.push({...requirement,value:substitute(requirement.value,env,event,'term')});
        }
        continue;
      }
      if (demand50 && position === "pattern" && key === "value" && value.param) {
        const actual = env.get(value.param);
        if (typeof actual.string !== "string" && !actual.const) {
          return patternFault(event,value,"a pattern test needs a string");
        }
      }
      if (demand50 && position === "pattern" && key === "range") {
        for (const end of value) {
          if (!end.param) continue;
          const actual = env.get(end.param);
          if (typeof actual.string !== "string" && !actual.const) {
            return patternFault(event,end,"a range endpoint needs a string");
          }
        }
      }
      if(key==='optional' && root.elidable) {
        let head=value.seq?value.seq[0]:value;
        while(head.test || head.capture) head=head.expr;
        if(head.param) {
          const arg=normalize(env.get(head.param));
          if (arg.marker) failMarker(event,head,arg,'an elidable parameter head requires one bare user tag');
          if(!arg.tag || !/^[A-Z]/.test(arg.tag) || Object.keys(arg).length!==1) fail(event,head,'an elidable parameter head requires one bare user tag');
        }
      }
      let next=position;
      if(['alternatives','conditions','error','warning','emit','tags','value','image','default','requirements','range','literal','concat','union','intersection','difference','left','right','receiver','if','then','not','all','any'].includes(key) && !(position==='pattern' && ['union','intersection','difference'].includes(key))) next='term';
      if(['seq','choice','ranked','and','optional','repeat','separator','splice'].includes(key) && position!=='pattern') next='expr';
      if(key==='expr') next=position==='pattern'?'pattern':'expr';
      if(key==='pattern' || key==='child' || root.step && (key==='left' || key==='right')) next='pattern';
      if(key==='children' || position==='pattern-item' && ['choice','optional','repeat','separator','splice'].includes(key)) next='pattern-item';
      const endpointPart = root.step && (key === 'left' || key === 'right') ||
        endpoint && next === 'pattern' && ['union','intersection','difference','expr'].includes(key);
      result[key]=substitute(value,env,event,next,endpointPart);
      if (key === "expr" && result.expr?.marker && (root.capture !== undefined || root.test)) {
        failMarker(event,value,result.expr,"a marker cannot take a capture or a symbol test");
      }
      if (key === "splice" && result.splice?.marker) {
        failMarker(event,value,result.splice,"a marker cannot take a splice mark");
      }
      if (demand50 && key === "range") {
        for (const [index, endpoint] of value.entries()) {
          if (!endpoint.param) continue;
          const bound = result.range[index] = { ...result.range[index] };
          RANGE_ORIGINS50.set(bound, { instance: event.instance, index: event.rule.params.indexOf(endpoint.param), at: endpoint.at });
        }
      }
      if (demand50 && key === "expr" && root.capture !== undefined && value.param &&
          (result.expr.choice || result.expr.seq || result.expr.optional || result.expr.repeat || result.expr.ranked || result.expr.and)) {
        const index = event.rule.params.indexOf(value.param);
        const at = event.actuals?.[index]?.at ?? event.origin.at;
        const error = badCapture(event.instance, event.origin.document, event.origin.at, at);
        RANGE_ORIGINS50.set(error, { instance: event.instance, index, at: value.at,
          argumentUse: { document: event.path, at: value.at ?? event.rule.at, reason: `rule ${event.instance}: a malformed capture` } });
        throw error;
      }
      if(key==='default') {
        result[key]={...result[key]};
        copyRecipeLocation(value,result[key]);
      }
    }
    if(position==='pattern' && result.test && result.expr) {
      let use = root.expr;
      while (use.expr) use = use.expr;
      const test = bindPatternTest(result,message => patternFault(event,use,message));
      if (!test.test) return test;
      result.expr = test.expr;
      if (test.exact) result.exact = true;
    }
    if(result.concat) result.concat=result.concat.flatMap((/** @type {any} */ x)=>x.concat??[x]);
    if(result.union) result.union=result.union.flatMap((/** @type {any} */ x)=>x.union??[x]);
    if((position==='pattern' || patternTerm(result,patterns)) && result.intersection) result.intersection=result.intersection.flatMap((/** @type {any} */ x)=>x.intersection??[x]);
    copyRankedLocation(root,result);
    copyRecipeLocation(root,result);
    copyBoundaryLocation(root,result);
    copySelectedQuerySite(root,result);
    copyPatternLocation(root,result);
    copyTestRead(root,result);
    return result;
  };
  /** @param {any} source @param {any} result */
  function withArgumentSite(source, result) {
    const at = WRITTEN_AT50.get(source);
    if (at) WRITTEN_AT50.set(result, at);
    return result;
  }
  /**
   * Operands inside a marked expression are expression operands. A plain
   * forwarding argument follows the original category at its binding.
   * @param {any} node @param {Map<string,any>} env @param {any} event
   * @param {boolean} [reading]
   * @returns {any}
   */
  function bindArgumentExpression(node, env, event, reading = false) {
    if (Array.isArray(node)) return node.map(item => bindArgumentExpression(item, env, event, reading));
    if (!node || typeof node !== "object") return node;
    if (node.param && env.has(node.param)) {
      const arg = env.get(node.param);
      const operand = { ...(arg.expression ?? arg) };
      const source = arg.expression && ARGUMENT_SOURCE50.get(arg.expression);
      if (source) ARGUMENT_SOURCE50.set(operand, source);
      const index = event.rule.params.indexOf(node.param);
      if (!reading) {
        FORWARDED_EXPRESSION50.set(operand,{instance:event.instance,index});
        return operand;
      }
      const at = WRITTEN_AT50.get(arg) ?? event.actuals?.[index]?.at ?? event.origin.at;
      const use = { document: event.path, at: node.at ?? event.rule.at };
      EXPRESSION_ARGUMENTS50.set(operand, { instance: event.instance, index,
        actual: { document: event.origin.document, at }, call: event.origin, use,
        invalid: isBodyArgument(arg, true) ? expressionArgumentMessage(node.param, event.rule.name) : null });
      return operand;
    }
    if (node.call) return substitute(node, env, event, "arg");
    const bound = Object.fromEntries(Object.entries(node).map(([name, value]) => [name, bindArgumentExpression(value, env, event, reading)]));
    const source = ARGUMENT_SOURCE50.get(node);
    if (source) ARGUMENT_SOURCE50.set(bound, source);
    const forwarded = FORWARDED_EXPRESSION50.get(node);
    if (forwarded) FORWARDED_EXPRESSION50.set(bound,forwarded);
    return bound;
  }
  // ARG preserves its category while parameters nested in another call bind.
  // Calls in expanded definitions stay structural until the complete queue exists.
  for(let cursor=0;cursor<queue.length;cursor++) {
    const instance=queue[cursor],template=templates.get(instance.call.call);
    const applicable=[...template.events,...instance.locals].sort((a,b)=>a.index-b.index);
    for(const event of applicable) {
      const env=new Map((event.rule.params??[]).map((/** @type {string} */ name,/** @type {number} */ i)=>[name,instance.call.args[i]]));
      const body={...event.rule};delete body.params;delete body.args;delete body.instance;
      body.name=instance.name??instance.canonical;
      const templateConditions=(body.conditions??[]).map((/** @type {any} */ condition)=>mentionsParameter(condition)?condition:undefined);
      let expanded;
      try {
        expanded=substitute(body,env,{...event,origin:instance.origin,instance:instance.canonical,actuals:instance.actuals});
        const problem=expandedDomProblem({format:documents[0].dom.format,rules:[expanded],directives:[],constants:[],classifiers:[],implications:[]},unicode,true,templateConditions);
        if(problem) fail({...event,origin:instance.origin,instance:instance.canonical},expanded,`rule ${expanded.name}: ${problem}`);
      } catch (error) {
        // A format 50 instance whose expansion fails fails where a call to
        // it is demanded.
        if(!demand50 || !(error instanceof GencmuError)) throw error;
        instance.failure??=error;
        continue;
      }
      if(hooks.work) countWork(hooks.work,'templateExpansions');
      instance.definitions.push({...event,origin:instance.origin,instance:instance.canonical,rule:expanded,templateConditions,actuals:instance.actuals,growthDepth:instance.growthDepth});
    }
    if(instance.failure) continue;
    for(const event of retained(instance.definitions)) discover(event.rule,event);
  }
  const validationKeys=new Set(instances.keys());
  /** @type {any[]} */
  const validationQueue=[];
  /** @type {typeof intern} */
  const validateCall=(call,event)=>{
    const normalized={call:call.call,args:normalize(call.args),at:call.at};
    const key=JSON.stringify(templateIdentity(normalized));
    if(!validationKeys.has(key)) {
      validationKeys.add(key);
      validationQueue.push({call:normalized,origin:{document:event.path,at:call.at},
        growthDepth:(event.growthDepth ?? 0) + Number(growing.has(siteKey(event.path, call)))});
    }
  };
  for(const event of events) if(!event.rule.params && !event.rule.args && !event.rule.instance) discover(event.rule,event,validateCall);
  for(const instance of queue) for(const event of instance.definitions) discover(event.rule,event,validateCall);
  /** @type {any[]} */
  const validationDefinitions=[];
  for(let cursor=0;cursor<validationQueue.length;cursor++) {
    const {call,origin,growthDepth}=validationQueue[cursor],name=canonicalArgument(call,unicode);
    for(const event of templates.get(call.call).events) {
      const env=new Map(event.rule.params.map((/** @type {string} */ parameter,/** @type {number} */ i)=>[parameter,call.args[i]]));
      const body={...event.rule,name};delete body.params;
      const context={...event,origin,instance:name,growthDepth};
      const templateConditions=(body.conditions??[]).map((/** @type {any} */ condition)=>mentionsParameter(condition)?condition:undefined);
      let expanded;
      try {
        expanded=substitute(body,env,context);
        const problem=expandedDomProblem({format:documents[0].dom.format,rules:[expanded],directives:[],constants:[],classifiers:[],implications:[]},unicode,true,templateConditions);
        if(problem) fail(context,expanded,`rule ${expanded.name}: ${problem}`);
      } catch (error) {
        if(!demand50 || !(error instanceof GencmuError)) throw error;
        continue;
      }
      if(hooks.work) countWork(hooks.work,'templateValidations');
      const definition={...context,rule:expanded,templateConditions};
      validationDefinitions.push(definition);
      discover(expanded,definition,validateCall);
    }
  }
  /** @type {(instance:any)=>string} */
  const effective=(/** @type {any} */ instance)=>instance.name??instance.canonical;
  // The instances of format 50 whose expansion failed, by name. A reference
  // to one fails where recognition enters it, and it defines no rule.
  const failedNames=new Map(queue.filter((/** @type {any} */ x)=>x.failure).map((/** @type {any} */ x)=>[effective(x),x.failure]));
  /** @type {(root:any,event:any,position?:string)=>any} */
  const rewrite=(root,event,position='term')=>{
    if(!root || typeof root!=='object') return root;
    if(Array.isArray(root)) return root.map((/** @type {any} */ x)=>rewrite(x,event,position));
    /** @param {string[]} names @param {string} name */
    const erasedCheck=(names,name)=> {
      if(position==='pattern' && root.children && !(root.children.length===1 && root.children[0].siblings)) {
        const at=patternLocations.get(root) ?? root.at ?? event.rule.at;
        (event.patternChecks ?? erasureChecks).push({names,name,where:{document:event.path,line:at?.[0],column:at?.[1]}});
      }
    };
    if(root.name && !templates.has(root.name)) erasedCheck([root.name],root.name);
    if(root.call) {
      const instance=instances.get(JSON.stringify(templateIdentity(normalize({call:root.call,args:root.args,at:root.at}))));
      // A pending call of format 50 fails where recognition enters it.
      const site = siteKey(event.path, root);
      const flow = growing.size ? flows.get(site) : undefined;
      const waiting = demand50 && position === 'expr' ? instance?.failure ?? (!instance?.discovered ? limited.get(site) : undefined) : undefined;
      /** @param {string} ref */
      const reference = ref => {
        const node = { ref };
        if (flow) TEMPLATE_FLOW50.set(node, flow);
        if (demand50 && position === "expr") {
          RANGE_ORIGINS50.set(node, { instance: instance?.canonical, document: event.path, at: root.at, args: root.args.map(
            (/** @type {any} */ arg) => ({at: WRITTEN_AT50.get(arg) ?? recipeLocations.get(arg) ?? arg.at ?? root.at, from: RANGE_ORIGINS50.get(arg),expression:arg.expression})) });
        }
        return node;
      };
      if(waiting) {
        const marker = markerActual.get(waiting);
        if (marker) {
          const actual = root.args[marker.index];
          const target = argumentTargets(actual)[marker.member];
          const at = target?.at ?? actual.at ?? root.at;
          const [line,column] = at;
          const error = new GencmuError("grammar",
            `${marker.description}, in ${instance.canonical} called at ${event.path}:${root.at[0]}:${root.at[1]}`,
            {document:event.path,line,column});
          const from = RANGE_ORIGINS50.get(target) ?? RANGE_ORIGINS50.get(actual);
          if (from) RANGE_ORIGINS50.set(error,{...from,member:from.member ?? marker.member,marker:marker.description,invocation:instance.canonical});
          return reference(pendingName(error));
        }
        return reference(pendingName(waiting));
      }
      const name=instance?effective(instance):canonicalArgument(root,unicode);
      erasedCheck([name],name);
      if (demand50 && position === "expr") {
        const ref = reference(name);
        RANGE_ORIGINS50.set(ref, {instance: instance?.canonical, document: event.path, args: root.args.map(
          (/** @type {any} */ arg) => {
            const targets = argumentTargets(arg);
            return {at:WRITTEN_AT50.get(arg) ?? arg.at ?? root.at,from:RANGE_ORIGINS50.get(arg),
              markerSites:targets.map(part => part.marker ? part.at : undefined),
              markerOrigins:targets.map(part => part.marker ? RANGE_ORIGINS50.get(part) : undefined)};
          }),at:root.at});
        return ref;
      }
      return position==='pattern'?{name,...(root.exact?{exact:true}:{}),...(root.children?{children:rewrite(root.children,event,'pattern-item')}:{ }),at:root.at}:position==='expr'?{ref:name}:{rule:name};
    }
    if(position==='pattern' && root.name && templates.has(root.name)) {
      const instances=queue.filter((/** @type {any} */ x)=>x.call.call===root.name);
      erasedCheck(instances.map(effective),root.name);
      const children=root.children ? rewrite(root.children,event,'pattern-item') : undefined;
      const members=instances.map((/** @type {any} */ x)=>({...root,name:effective(x),...(children?{children}: {})}));
      return members.length===1?members[0]:members.length?{union:members}:{difference:[{name:'text',at:root.at,...(root.exact?{exact:true}:{})},{name:'text',at:root.at,...(root.exact?{exact:true}:{})}]};
    }
    if(demand50 && position==='expr' && root.ref && failedNames.has(root.ref)) return {ref:pendingName(failedNames.get(root.ref))};
    if(root.ref && templates.has(root.ref) || root.rule && templates.has(root.rule)) {
      // A family that a parameter of format 50 passes to an exact target
      // fails where its reader reads it. A directly written one failed at
      // load (format50/loader.js, directTemplateTargets).
      if(demand50 && position==='expr' && root.ref) {
        // The failure stands at the written actual, in the document of the
        // call, with the instance that reads it.
        const actual=event.actuals?.find((/** @type {any} */ item)=>item.name===root.ref && item.at);
        const error=actual && event.origin
          ? new GencmuError('grammar',`${event.origin.document}:${actual.at[0]}:${actual.at[1]}: a bare template reference must name one instance, in ${event.instance} called at ${event.origin.document}:${event.origin.at[0]}:${event.origin.at[1]}`,
            {document:event.origin.document,line:actual.at[0],column:actual.at[1]})
          : failure(event,root,'a bare template reference must name one instance');
        return {ref:pendingName(error)};
      }
      fail(event,root,'a bare template reference must name one instance');
    }
    /** @type {Record<string,any>} */
  const result={};
    for(const [key,value] of Object.entries(root)) {
      let next=position;
      if(['alternatives','conditions','error','warning','emit','tags','value','image','default','left','right','receiver','range','literal','args'].includes(key)) next='term';
      if(['seq','choice','ranked','and','optional','repeat','separator','expr','splice','body'].includes(key) && position!=='pattern') next='expr';
      if(key==='pattern' || key==='child' || root.step && (key==='left' || key==='right')) next='pattern';
      if(key==='children' || position==='pattern-item' && ['choice','optional','repeat','separator','splice'].includes(key)) next='pattern-item';
      result[key]=key==='at'?value:rewrite(value,event,next);
    }
    copyRankedLocation(root,result);
    copyRecipeLocation(root,result);
    copyBoundaryLocation(root,result);
    copySelectedQuerySite(root,result);
    copyPatternLocation(root,result);
    copyTestRead(root,result);
    if(position==='pattern' && result.test) return distributeFamilyTest(result);
    if(position==='pattern') for(const key of ['union','intersection']) if(result[key]) result[key]=result[key].flatMap((/** @type {any} */ part)=>part[key]??[part]);
    return result;
  };
  /** @type {any[]} */
  const argumentsToCheck=[];
  /** @param {any} argument @param {any} event */
  const inspectArgument=(argument,event)=>{
    const parts=templateNodes(argument),references=parts.filter(n=>n.const || n.constant);
    if(!references.length) return;
    const owner={path:event.path,kind:event.kind??0,origin:event.origin,instance:event.instance,inspectionRun:rewrittenDefinitions.get(event)?.inspectionRun??event.inspectionRun,at:event.rule.at,position:references[0].at};
    const add=(/** @type {any} */ term,tags=false)=>argumentsToCheck.push({...owner,term:rewrite(term,event),tags});
    const arg=normalize(argument);
    if (arg.expression) return; // The written format 50 reader binds its references.
    if(arg.body || arg.splice || arg.test || arg.range || arg.wildcard) {
      const rule={...(parts.some(n=>n.param)?{params:event.rule.params}:{}),name:extraIndexes.has(event.index)?'text':event.rule.name,op:'define',conditions:[],alternatives:[{gates:[],expr:rewrite(arg.body??arg,event,'expr')}],at:event.rule.at};
      argumentsToCheck.push({...owner,rule,fragment:true});
    } else if(arg.requirements) {
      for(const requirement of arg.requirements) add(requirement.value,true);
    } else if(!arg.call && !arg.rule && !arg.targets) add(arg);
  };
  /** @param {any} event */
  const inspectArguments=event=>{
    for(const node of templateNodes(event.rule)) if(node.call || node.name && node.args && node.op) {
      for(const argument of node.args) inspectArgument(argument,event);
    }
  };
  const validation=[],rewrittenDefinitions=new Map();
  let nextInspectionRun=documents.length;
  /** @param {any} event @param {any} [rule] */
  const rewriteDefinition=(event,rule=event.rule)=>{
    const rewritten={...event,rule:rewrite(rule,event),inspectionRun:event.origin ? nextInspectionRun++ : event.inspectionRun};
    validation.push(rewritten);
    rewrittenDefinitions.set(event,rewritten);
  };
  for(const event of events) {
    if(event.rule.params) {rewrite(event.rule,event);validation.push(event);}
    else if(!event.rule.args && !event.rule.instance) rewriteDefinition(event);
  }
  for(const instance of queue) for(const event of instance.definitions) rewriteDefinition(event,{...event.rule,name:effective(instance)});
  for(const event of validationDefinitions) rewriteDefinition(event);
  for(const event of sourceEvents) inspectArguments(event);
  for(const instance of queue) for(const event of instance.definitions) inspectArguments(event);
  for(const event of validationDefinitions) inspectArguments(event);
  for(const event of [...validation,...argumentsToCheck.filter(argument=>argument.rule)]) {
    if(event.rule.params) continue;
    const problem=expandedDomProblem({format:documents[0].dom.format,rules:[event.rule],directives:[],constants:[],classifiers:[],implications:[]},unicode,true,event.templateConditions);
    if(problem) fail(event,event.rule,problem);
  }
  const output=[];
  for(const list of ordinary.values()) for(const event of list) output.push(rewrittenDefinitions.get(event));
  for(const instance of queue) for(const event of instance.definitions) output.push(rewrittenDefinitions.get(event));
  const expandedDocs=documents.map((/** @type {any} */ d,inspectionRun)=>({...d,inspectionRun,dom:{...d.dom,rules:[],...Object.fromEntries(['constants','directives','classifiers','implications'].map(key=>[key,d.dom[key].map((/** @type {any} */ item)=>rewrite(item,{path:d.path,rule:item}))]))}}));
  for(const event of output) expandedDocs.push({path:event.path,inspectionRun:event.inspectionRun,dom:{format:documents[0].dom.format,rules:[event.rule],directives:[],constants:[],classifiers:[],implications:[]}});
  const parameterRules=output.filter((/** @type {any} */ event)=>event.templateConditions).map((/** @type {any} */ event)=>({path:event.path,inspectionRun:event.inspectionRun,at:event.rule.at,name:event.rule.name,templateConditions:event.templateConditions}));
  /** @param {any} pattern @param {string} path @param {[number,number]} at @param {any[]} patternChecks */
  const bindPattern50 = (pattern,path,at,patternChecks) => rewrite(pattern,{path,rule:{at},patternChecks},"pattern");
  return {documents:expandedDocs,validation,argumentsToCheck,erasureChecks,parameterRules,bindPattern50,pending50:pending,argumentValues50:argumentValues,order:[...slots.filter((/** @type {any} */ n)=>(current.has(n)||ordinary.has(n)) && !failedNames.has(n)),...queue.filter((/** @type {any} */ x)=>!x.name && !x.failure).map(effective)],templates:[...templates.values()],instances:queue,trialInstance};
}

/** @param {any} grammar @returns {{templates:any[],instances:any[]}} */
export function templateAudit(grammar) {
  const position=(/** @type {any} */ event)=>({document:event.path,line:event.rule.at[0],column:event.rule.at[1]});
  const positions=new Map([...grammar.rules.keys()].map((name,index)=>[name,index]));
  const templatesByName=new Map(grammar.templates.map((/** @type {any} */ template)=>[template.name,template]));
  const ordered=grammar.instances.slice().sort((/** @type {any} */ a,/** @type {any} */ b)=>(positions.get(a.name??a.canonical)??-1)-(positions.get(b.name??b.canonical)??-1));
  const usedTemplates=new Set(ordered.map((/** @type {any} */ instance)=>instance.call.call));
  const byName=new Map(ordered.filter((/** @type {any} */ item)=>item.name).map((/** @type {any} */ item)=>[item.name,item]));
  const aliases=(/** @type {any} */ a,/** @type {any} */ b)=>{
    /** @type {(a:any,b:any)=>boolean} */
    const same=(a,b)=>{
      const an=a?.rule??a?.ref??a?.name,bn=b?.rule??b?.ref??b?.name;
      const expand=(/** @type {any} */ node,/** @type {any} */ instance)=>({...instance.call,...Object.fromEntries(Object.entries(node).filter(([key])=>!['rule','ref','name'].includes(key)))});
      if(an && byName.has(an) && b?.call) {
        if(byName.get(an).key!==JSON.stringify(templateIdentity(normalizeArgument({call:b.call,args:b.args})))) return false;
        a=expand(a,byName.get(an));
      }
      if(bn && byName.has(bn) && a?.call) {
        if(byName.get(bn).key!==JSON.stringify(templateIdentity(normalizeArgument({call:a.call,args:a.args})))) return false;
        b=expand(b,byName.get(bn));
      }
      if(Array.isArray(a)||Array.isArray(b)) return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>same(x,b[i]));
      if(!a||!b||typeof a!=='object'||typeof b!=='object') return a===b;
      const ka=Object.keys(a).filter(k=>k!=='at'),kb=Object.keys(b).filter(k=>k!=='at');
      return ka.length===kb.length&&ka.every(k=>kb.includes(k)&&same(a[k],b[k]));
    };
    return same(a,b);
  };
  return {
    templates:grammar.templates.map((/** @type {any} */ template)=>{
      const used=new Set();
      let first=0;
      template.events.forEach((/** @type {any} */ event,/** @type {number} */ i)=>{if(event.rule.op!=='extend') first=i;});
      for(const event of template.events.slice(first)) for(const node of templateNodes(event.rule)) if(node.param) used.add(event.rule.params.indexOf(node.param));
      return {template:template.name,parameters:template.events[0].rule.params.slice(),document:template.path,line:template.at[0],column:template.at[1],notes:[
        ...template.events[0].rule.params.flatMap((/** @type {string} */ parameter,/** @type {number} */ i)=>used.has(i)?[]:[{kind:'unused-parameter',parameter}]),
        ...(usedTemplates.has(template.name)?[]:[{kind:'uncalled-template'}])
      ]};
    }),
    instances:ordered.map((/** @type {any} */ instance)=>{
      const eventIndexes=new Set(templatesByName.get(instance.call.call).events.map((/** @type {any} */ e)=>e.index));
      const events=instance.definitions.map((/** @type {any} */ event)=>{
        return {scope:eventIndexes.has(event.index)?'template':'instance',op:event.rule.op,...position(event)};
      });
      const twins=ordered.filter((/** @type {any} */ other)=>other!==instance&&other.call.call===instance.call.call&&aliases(other.call.args,instance.call.args)).map((/** @type {any} */ other)=>other.name??other.canonical);
      return {template:instance.call.call,arguments:templateIdentity(instance.call.args),name:instance.name??instance.canonical,binding:instance.binding??null,firstCall:{document:instance.origin.document,line:instance.origin.at[0],column:instance.origin.at[1]},events,notes:twins.length?[{kind:'argument-alias-twin',instances:twins}]:[]};
    })
  };
}
