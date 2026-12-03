// Find late query requests without reading guards, bags, or payloads.
// A function summary describes the result and the queries in terms of
// its formal. Each call binds that formal to its own argument's origins.
import { versionIndex } from "./versions.js";

const RESTORE_METHODS = new Set(["without-elision", "without-elision-except"]);

/** @typedef {{kind:string, name?:string, param?:object, node?:any, from?:Flow[], query?:any, site?:{document:string,at:any}}} Flow */
/** @typedef {{node:any, from:Flow[]}} QueryUse */
/** @typedef {{param:object, result:Flow[], queries:QueryUse[]}} FunctionFlow */

export class LateClosePlan {
  /** @param {Map<string,any[]>} constants */
  constructor(constants) {
    this.constants = constants;
    /** @type {WeakMap<object,FunctionFlow|null>} */
    this.functions = new WeakMap();
    /** @type {Set<object>} */
    this.active = new Set();
    /** @type {WeakMap<object,number>} */
    this.ids = new WeakMap();
    /** @type {WeakMap<Flow,number>} */
    this.flowIds = new WeakMap();
    /** @type {Map<string,number>} */
    this.flows = new Map();
    /** @type {WeakMap<QueryUse[],Map<object,{use:QueryUse,origins:Set<number>}>>} */
    this.requests = new WeakMap();
    this.nextId = 0;
  }

  /** @param {object|undefined} node */
  id(node) {
    if (!node) return 0;
    let id = this.ids.get(node);
    if (id === undefined) this.ids.set(node,id = ++this.nextId);
    return id;
  }

  /** @param {Flow} flow */
  flowId(flow) {
    let id = this.flowIds.get(flow);
    if (id !== undefined) return id;
    const key = JSON.stringify([flow.kind,flow.name,this.id(flow.param),this.id(flow.node),
      this.id(flow.query),flow.site?.document,flow.site?.at,flow.from?.map(value => this.flowId(value)).sort((a,b) => a - b)]);
    id = this.flows.get(key);
    if (id === undefined) this.flows.set(key,id = this.flows.size);
    this.flowIds.set(flow,id);
    return id;
  }

  /** @param {Flow[]} flows */
  distinct(flows) {
    const seen = new Set();
    return flows.filter(flow => {
      const id = this.flowId(flow);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  /**
   * Keep one request per written query and effective receiver. The
   * receiver includes the producing binding and any restoration site.
   * @param {QueryUse[]} queries @param {any} node @param {Flow[]} flows
   */
  request(queries,node,flows) {
    let sites = this.requests.get(queries);
    if (!sites) this.requests.set(queries,sites = new Map());
    let entry = sites.get(node);
    if (!entry) {
      entry = {use:{node,from:[]},origins:new Set()};
      sites.set(node,entry);
      queries.push(entry.use);
    }
    for (const flow of flows) {
      const id = this.flowId(flow);
      if (entry.origins.has(id)) continue;
      entry.origins.add(id);
      entry.use.from.push(flow);
    }
  }

  /** @param {any} rule @param {any} alternative @param {string} document */
  queries(rule,alternative,document) {
    /** @type {QueryUse[]} */
    const queries = [];
    const state = {queries,names:new Map(),items:[],self:null,document,at:alternative.term?.at ?? rule.at};
    this.read([rule.term, alternative.term, rule.emit?.items.map(
      (/** @type {any} */ item) => [item.term,item.guard])],state);
    this.call(this.lookup("DEFAULTS",null),[{kind:"capture",name:""}],queries);
    return queries;
  }

  /** @param {string} name @param {any} self */
  lookup(name,self) {
    const versions = this.constants.get(name) ?? [];
    const index = versionIndex(name,self,versions.length);
    const version = versions[index];
    return version && {record:version.record,self:{name,index},document:version.document,at:version.record.at};
  }

  /** @param {any} found @param {Flow[]} actual @param {QueryUse[]} queries @returns {Flow[]} */
  call(found,actual,queries) {
    if (!found) return [];
    const {record,self,document,at} = found;
    if (this.functions.has(record)) {
      const fn = this.functions.get(record);
      return fn ? this.instantiate(fn,actual,queries) : [];
    }
    this.functions.set(record,null);
    let fn;
    if (record.value.lambda !== undefined) fn = this.summary(record.value,{queries:[],names:new Map(),items:[],self,document,at});
    else if (record.value.const !== undefined) {
      const param = {};
      /** @type {QueryUse[]} */
      const uses = [];
      const result = this.call(this.lookup(record.value.const,self),[{kind:"formal",param}],uses);
      fn = {param,result,queries:uses};
    }
    if (!fn) return [];
    this.functions.set(record,fn);
    return this.instantiate(fn,actual,queries);
  }

  /** @param {any} node @param {any} state @returns {FunctionFlow} */
  summary(node,state) {
    const param = {};
    /** @type {Flow[]} */
    const formal = [{kind:"formal",param}];
    const names = new Map(state.names);
    if (node.lambda) names.set(node.lambda,formal);
    /** @type {QueryUse[]} */
    const queries = [];
    const result = this.read(node.body,{...state,queries,names,items:[...state.items,formal]});
    return {param,result,queries};
  }

  /** @param {FunctionFlow} fn @param {Flow[]} actual @param {QueryUse[]} queries */
  instantiate(fn,actual,queries) {
    /** @param {Flow[]} list @returns {Flow[]} */
    const bind = list => this.distinct(list.flatMap(value => value.kind === "formal" && value.param === fn.param
      ? actual : [value.from ? {...value,from:bind(value.from)} : value]));
    for (const use of fn.queries) this.request(queries,use.node,bind(use.from));
    return bind(fn.result);
  }

  /** @param {any} predicate @param {Flow[]} actual @param {any} state */
  predicate(predicate,actual,state) {
    if (predicate.lambda !== undefined) return this.instantiate(this.summary(predicate,state),actual,state.queries);
    if (predicate.const !== undefined) return this.call(this.lookup(predicate.const,state.self),actual,state.queries);
    return this.read(predicate,{...state,items:[...state.items,actual]});
  }

  /** @param {any} node @param {any} state @returns {Flow[]} */
  read(node,state) {
    if (!node || typeof node !== "object") return [];
    if (Array.isArray(node)) return this.distinct(node.flatMap(item => this.read(item,state)));
    if (typeof node.capture === "string" && !node.expr) {
      return state.names.get(node.capture) ?? [{kind:"capture",name:node.capture}];
    }
    if (node.item) return state.items.at(-1) ?? [];
    if (node.lambda !== undefined) return [];
    if (node.apply !== undefined) {
      return this.call(this.lookup(node.apply,state.self),this.read(node.arg,state),state.queries);
    }
    if (node.const !== undefined) {
      const found = this.lookup(node.const,state.self);
      if (!found || this.active.has(found.record)) return [];
      this.active.add(found.record);
      try {
        return this.read(found.record.value,{...state,self:found.self,document:found.document,at:found.at,names:new Map(),items:[]});
      } finally {
        this.active.delete(found.record);
      }
    }
    if (node.map) return this.predicate(node.by,this.read(node.map,state),state);
    if (node.method) {
      const receiver = node.receiver ? this.read(node.receiver,state) : state.items.at(-1) ?? [];
      if (node.method === "parse") {
        this.request(state.queries,node,receiver);
        return [{kind:"forest",query:node,from:receiver}];
      }
      if (node.method === "all" || node.method === "any") {
        const items = receiver.map((/** @type {Flow} */ value) => value.kind === "forest"
          ? {kind:"witness",query:value.query,from:value.from} : value);
        if (node.args[0]) this.predicate(node.args[0],items,state);
        return [];
      }
      this.read(node.args,state);
      if (RESTORE_METHODS.has(node.method)) {
        return [{kind:"restored",node,from:receiver,site:{document:state.document,at:node.at ?? state.at}}];
      }
      if (["onward","isolated","error-free"].includes(node.method)) return receiver;
      if (node.method === "children") return [{kind:"children",from:receiver}];
      if (node.method === "tokens") return [{kind:"token"}];
      // An ordinary window has no binding to restore.
      return [];
    }
    if (node.if !== undefined) {
      this.read(node.if,state);
      return this.read([node.then,node.else],state);
    }
    // A list or bag can carry values as well as demand them. Plain operators
    // can demand a query but do not return a node, span or forest.
    const values = this.read(Object.values(node),state);
    return node.list || node.bag || node.kind || node.difference ? values : [];
  }
}

/** @param {Flow[]} origins @returns {Flow[]} */
export function closeOrigins(origins) {
  return origins.flatMap(value => value.kind === "children" ? closeOrigins(value.from ?? []) : [value]);
}
