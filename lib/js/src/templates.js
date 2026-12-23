// Load-time template expansion (engine §2.3). Source DOMs stay unresolved.
import { expandedDomProblem, isDomConstant } from "./dom.js";
import { countWork, hooks } from "./testing.js";
import { copyRankedLocation } from "./ranked.js";
import { copyRecipeLocation } from "./recipes.js";
import { copyBoundaryLocation } from "./boundary.js";
import { canonicalArgument } from "./template-text.js";
import { effectiveName, scheduleTemplates, templateFailure } from "./template-schedule.js";
import { copyPatternLocation, patternLocations } from "./pattern-shapes.js";

import { hasUnresolved, argumentOfExpression, normalizeArgument, patternTerm, patternConstantNames, sourceKeys, mentionsParameter } from "./template-nodes.js";
export { hasUnresolved, argumentOfExpression, normalizeArgument } from "./template-nodes.js";

/** @param {any} node @returns {string[]} */
function orderedKeys(node) {
  const order = ['if', 'then', 'op', 'left', 'right', 'not', 'any', 'all', 'body', 'targets', 'requirements', 'negated', 'value', 'pattern', 'child', 'children', 'expr', 'repeat', 'separator', 'optional', 'seq', 'choice', 'ranked', 'and', 'union', 'intersection', 'difference', 'concat', 'items', 'tags', 'image', 'before', 'after'];
  return [...order.filter(key=>Object.hasOwn(node,key)), ...Object.keys(node).filter(key=>key!=='at' && !order.includes(key)).sort()];
}


/** @param {any} value @param {Set<string>} [patterns] @returns {any} */
function normalizeTemplateArgument(value, patterns = new Set()) {
  return normalizeArgument(value,(source,target)=>{
    copyRankedLocation(source,target);
    copyRecipeLocation(source,target);
    copyBoundaryLocation(source,target);
    copyPatternLocation(source,target);
  },patterns);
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

/** @param {any[]} documents @param {any} unicode @returns {any} */
export function expandTemplates(documents,unicode) {
  if(!documents.some((/** @type {any} */ d)=>hasUnresolved(d.dom))) return {documents,order:null,templates:[],instances:[]};
  /** @type {{names:string[],name:string,where:{document:string,line:number|undefined,column:number|undefined}}[]} */
  const erasureChecks=[];
  const patterns=patternConstantNames(documents.flatMap(d=>d.dom.constants));
  const normalize=(/** @type {any} */ value)=>normalizeTemplateArgument(value,patterns);
  /** @type {(event:any,node:any,message:string)=>never} */
  const fail=(event,node,message)=>{throw templateFailure(event,node,message);};
  /** @type {(root:any,visit:(call:any)=>void)=>void} */
  const references=(root,visit)=>{
    /** @param {any} n */
    const walk=n=>{
      if(!n || typeof n!=='object') return;
      if(Array.isArray(n)) { n.forEach(walk); return; }
      if(n.alternatives) {
        n.alternatives.forEach((/** @type {any} */ alternative,/** @type {number} */ index)=>{
          walk(alternative.expr);walk(alternative.tags);walk(alternative.value);walk(alternative.image);
          if(index===0) {
            walk(n.tags);walk(n.value);walk(n.image);walk(n.conditions);walk(n.error);walk(n.warning);walk(n.emit);
          }
        });
        return;
      }
      for(const child of n.method?[n.receiver,n.args]:n.call?[n.args]:orderedKeys(n).map(key=>n[key])) walk(child);
      if(!n.call) return;
      visit(n);
      if(n.children) walk(n.children);
    };
    walk(root);
  };
  /** @type {(arg:any,position:string,event:any,use:any)=>any} */
  const convert=(arg,position,event,use)=>{
    arg=normalize(arg);
    if(position==='arg') return arg;
    if(position==='expr') {
      if(arg.body) return arg.body;
      if(arg.targets) return {choice:arg.targets.map((/** @type {any} */ x)=>convert(x,'expr',event,use))};
      if(arg.rule || arg.tag || arg.terminal) return {ref:arg.rule??arg.tag??arg.terminal};
      if('string' in arg || arg.const) return {literal:arg};
      if(arg.call || arg.splice || arg.test || arg.range || arg.wildcard) return arg;
    } else if(position==='pattern') {
      if(arg.rule) return {name:arg.rule,at:use.at};
      if(arg.tag || arg.terminal) return {terminal:arg.tag??arg.terminal,at:use.at};
      if(arg.pattern) return arg.pattern;
      if('string' in arg) return {literal:arg,at:use.at};
      if(arg.const) return {constant:arg.const,at:use.at};
      if(arg.test) return {...arg,expr:convert(argumentOfExpression(arg.expr),'pattern',event,use)};
      if(arg.range || arg.wildcard || arg.call) return {...arg,at:use.at};
    } else if(position==='target') {
      if(arg.tag) return {terminal:arg.tag};
      if(arg.rule || arg.terminal || arg.call) return arg;
    } else if(position==='term' && !arg.body && !arg.targets && !arg.requirements && !arg.rule && !arg.call && !arg.splice && !arg.test && !arg.range && !arg.wildcard) return arg;
    fail(event,use,`argument ${canonicalArgument(arg,unicode)} is invalid at @${use.param} in ${position} position`);
  };
  /** @type {(root:any,env:Map<string,any>,event:any,position?:string)=>any} */
  const substitute=(root,env,event,position='term')=>{
    if(!root || typeof root!=='object' || isDomConstant(root)) return root;
    if(Array.isArray(root)) return root.map((/** @type {any} */ x)=>substitute(x,env,event,position));
    if(root.param) {
      const converted=convert(env.get(root.param),position,event,root);
      if(position!=='pattern' || !root.exact && !('children' in root)) return converted;
      if(['union','intersection','difference','path'].some(key=>key in converted)) fail(event,root,'a compound pattern cannot carry node decorations');
      const result={...converted};
      if(root.exact) {
        if(converted.exact) fail(event,root,'an exact prefix conflicts with an argument prefix');
        result.exact=true;
      }
      if('children' in root) {
        if(!('name' in converted || 'call' in converted) || 'children' in converted) fail(event,root,'an attached list requires a rule test without children');
        result.children=substitute(root.children,env,event,'pattern-item');
      }
      return result;
    }
    /** @type {Record<string,any>} */
  const result={};
    for(const key of sourceKeys(root)) {
      const value=root[key];
      if(key==='at') {result.at=value;continue;}
      if(key==='args' && root.call) {
        result.args=value.map((/** @type {any} */ x)=>substitute(x,env,event,'arg'));
        continue;
      }
      if(key==='args' && root.method) {
        result.args=[];
        for(const arg of value) {
          const replacement=arg.param?env.get(arg.param):null;
          const query=['followed-by','preceded-by'].includes(root.method);
          const target=query || ['tags','without-elision-except'].includes(root.method);
          if(query && replacement?.targets) {
            for(const target of replacement.targets) result.args.push(convert(target,'target',event,arg));
          }
          else if(root.method==='parse') result.args.push({body:substitute(arg.body,env,event,'expr')});
          else result.args.push(substitute(arg,env,event,target?'target':'term'));
        }
        continue;
      }
      if(key==='requirements') {
        result.requirements=[];
        for(const requirement of value) {
          const replacement=requirement.value.param?env.get(requirement.value.param):null;
          if(replacement && Object.keys(replacement).length===1 && 'requirements' in replacement) {
            if(requirement.negated) fail(event,requirement.value,'a requirement list cannot replace a negated requirement');
            for(const entry of replacement.requirements) result.requirements.push(entry);
          } else result.requirements.push({...requirement,value:substitute(requirement.value,env,event,'term')});
        }
        continue;
      }
      if(key==='optional' && root.elidable) {
        let head=value.seq?value.seq[0]:value;
        while(head.test || head.capture) head=head.expr;
        if(head.param) {
          const arg=normalize(env.get(head.param));
          if(!arg.tag || !/^[A-Z]/.test(arg.tag) || Object.keys(arg).length!==1) fail(event,head,'an elidable parameter head requires one bare user tag');
        }
      }
      let next=position;
      if(['alternatives','conditions','error','warning','emit','tags','value','image','default','requirements','range','literal','concat','union','intersection','difference','left','right','receiver','if','then','not','all','any'].includes(key) && !(position==='pattern' && ['union','intersection','difference'].includes(key))) next='term';
      if(['seq','choice','ranked','and','optional','repeat','separator','splice'].includes(key) && position!=='pattern') next='expr';
      if(key==='expr') next=position==='pattern'?'pattern':'expr';
      if(key==='pattern' || key==='child') next='pattern';
      if(key==='children' || position==='pattern-item' && ['choice','optional','repeat','separator','splice'].includes(key)) next='pattern-item';
      result[key]=substitute(value,env,event,next);
      if(key==='default') {
        result[key]={...result[key]};
        copyRecipeLocation(value,result[key]);
      }
    }
    if(position==='pattern' && result.test && result.expr?.exact) {
      if(result.exact) {let use=root.expr;while(use.expr) use=use.expr;fail(event,use,'an exact prefix conflicts with an argument prefix');}
      result.exact=true;
      const {exact,...expr}=result.expr;
      result.expr=expr;
    }
    if(result.concat) result.concat=result.concat.flatMap((/** @type {any} */ x)=>x.concat??[x]);
    if(result.union) result.union=result.union.flatMap((/** @type {any} */ x)=>x.union??[x]);
    if((position==='pattern' || patternTerm(result,patterns)) && result.intersection) result.intersection=result.intersection.flatMap((/** @type {any} */ x)=>x.intersection??[x]);
    copyRankedLocation(root,result);
    copyRecipeLocation(root,result);
    copyBoundaryLocation(root,result);
    copyPatternLocation(root,result);
    return result;
  };
  // ARG preserves its category while parameters nested in another call bind.
  // Each instance expands on the lowered records of its template.
  /** @type {(event:any,env:Map<string,any>,context:any,name:string)=>any} */
  const definitionOf=(event,env,context,name)=>{
    const body={...event.rule,name};delete body.params;delete body.args;delete body.instance;
    const templateConditions=(body.conditions??[]).map((/** @type {any} */ condition)=>mentionsParameter(condition)?condition:undefined);
    const expanded=substitute(body,env,context);
    const problem=expandedDomProblem({format:documents[0].dom.format,rules:[expanded],directives:[],constants:[],classifiers:[],implications:[]},unicode,true,templateConditions);
    if(problem) fail(context,expanded,`rule ${expanded.name}: ${problem}`);
    return {...context,rule:expanded,templateConditions};
  };
  const {templates,instances,queue,events,sourceEvents,extraIndexes,ordinary,discover,instanceOf,order}=scheduleTemplates(documents,{
    nodes:templateNodes,references,normalize,captures:true,
    key:call=>JSON.stringify(templateIdentity(call)),
    print:node=>canonicalArgument(node,unicode),
    expand:(event,env,context,instance)=>definitionOf(event,env,context,effectiveName(instance)),
  });
  const validationKeys=new Set(instances.keys());
  /** @type {any[]} */
  const validationQueue=[];
  /** @type {(call:any,event:any)=>void} */
  const validateCall=(call,event)=>{
    const normalized={call:call.call,args:normalize(call.args),at:call.at};
    const key=JSON.stringify(templateIdentity(normalized));
    if(!validationKeys.has(key)) {
      validationKeys.add(key);
      validationQueue.push({call:normalized,origin:{document:event.path,at:call.at}});
    }
  };
  for(const event of events) if(!event.rule.params && !event.rule.args && !event.rule.instance) discover(event.rule,event,validateCall);
  for(const instance of queue) for(const event of instance.definitions) discover(event.rule,event,validateCall);
  /** @type {any[]} */
  const validationDefinitions=[];
  for(let cursor=0;cursor<validationQueue.length;cursor++) {
    const {call,origin}=validationQueue[cursor],name=canonicalArgument(call,unicode);
    for(const event of /** @type {any} */ (templates.get(call.call)).events) {
      const env=new Map(event.rule.params.map((/** @type {string} */ parameter,/** @type {number} */ i)=>[parameter,call.args[i]]));
      const definition=definitionOf(event,env,{...event,origin,instance:name},name);
      if(hooks.work) countWork(hooks.work,'templateValidations');
      validationDefinitions.push(definition);
      discover(definition.rule,definition,validateCall);
    }
  }
  /** @type {(root:any,event:any,position?:string)=>any} */
  const rewrite=(root,event,position='term')=>{
    if(!root || typeof root!=='object') return root;
    if(Array.isArray(root)) return root.map((/** @type {any} */ x)=>rewrite(x,event,position));
    /** @param {string[]} names @param {string} name */
    const erasedCheck=(names,name)=> {
      if(position==='pattern' && root.children && !(root.children.length===1 && root.children[0].siblings)) {
        const at=patternLocations.get(root) ?? root.at ?? event.rule.at;
        erasureChecks.push({names,name,where:{document:event.path,line:at?.[0],column:at?.[1]}});
      }
    };
    if(root.name && !templates.has(root.name)) erasedCheck([root.name],root.name);
    if(root.call) {
      const instance=instanceOf(root);
      const name=instance?effectiveName(instance):canonicalArgument(root,unicode);
      erasedCheck([name],name);
      return position==='pattern'?{name,...(root.exact?{exact:true}:{}),...(root.children?{children:rewrite(root.children,event,'pattern-item')}:{ }),at:root.at}:position==='expr'?{ref:name}:{rule:name};
    }
    if(position==='pattern' && root.name && templates.has(root.name)) {
      const instances=queue.filter((/** @type {any} */ x)=>x.call.call===root.name);
      erasedCheck(instances.map(effectiveName),root.name);
      const children=root.children ? rewrite(root.children,event,'pattern-item') : undefined;
      const members=instances.map((/** @type {any} */ x)=>({...root,name:effectiveName(x),...(children?{children}: {})}));
      return members.length===1?members[0]:members.length?{union:members}:{difference:[{name:'text',at:root.at,...(root.exact?{exact:true}:{})},{name:'text',at:root.at,...(root.exact?{exact:true}:{})}]};
    }
    if(root.ref && templates.has(root.ref) || root.rule && templates.has(root.rule)) {
      fail(event,root,'a bare template reference must name one instance');
    }
    /** @type {Record<string,any>} */
  const result={};
    for(const [key,value] of Object.entries(root)) {
      let next=position;
      if(['alternatives','conditions','error','warning','emit','tags','value','image','default','left','right','receiver','range','literal','args'].includes(key)) next='term';
      if(['seq','choice','ranked','and','optional','repeat','separator','expr','splice','body'].includes(key) && position!=='pattern') next='expr';
      if(key==='pattern' || key==='child') next='pattern';
      if(key==='children' || position==='pattern-item' && ['choice','optional','repeat','separator','splice'].includes(key)) next='pattern-item';
      result[key]=key==='at'?value:rewrite(value,event,next);
    }
    copyRankedLocation(root,result);
    copyRecipeLocation(root,result);
    copyBoundaryLocation(root,result);
    copyPatternLocation(root,result);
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
  for(const instance of queue) for(const event of instance.definitions) rewriteDefinition(event,{...event.rule,name:effectiveName(instance)});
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
  return {documents:expandedDocs,validation,argumentsToCheck,erasureChecks,parameterRules,order:order(),templates:[...templates.values()],instances:queue};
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
        if(byName.get(an).key!==JSON.stringify(templateIdentity(normalizeTemplateArgument({call:b.call,args:b.args})))) return false;
        a=expand(a,byName.get(an));
      }
      if(bn && byName.has(bn) && a?.call) {
        if(byName.get(bn).key!==JSON.stringify(templateIdentity(normalizeTemplateArgument({call:a.call,args:a.args})))) return false;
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
