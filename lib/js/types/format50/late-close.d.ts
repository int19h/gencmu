export type Flow = {
    kind: string;
    name?: string;
    param?: object;
    node?: any;
    from?: Flow[];
    query?: any;
    site?: {
        document: string;
        at: any;
    };
};
export type QueryUse = {
    node: any;
    from: Flow[];
};
export type FunctionFlow = {
    param: object;
    result: Flow[];
    queries: QueryUse[];
};
/** @typedef {{kind:string, name?:string, param?:object, node?:any, from?:Flow[], query?:any, site?:{document:string,at:any}}} Flow */
/** @typedef {{node:any, from:Flow[]}} QueryUse */
/** @typedef {{param:object, result:Flow[], queries:QueryUse[]}} FunctionFlow */
export declare class LateClosePlan {
    constants: Map<string, any[]>;
    /** @type {WeakMap<object,FunctionFlow|null>} */
    functions: WeakMap<object, FunctionFlow | null>;
    /** @type {Set<object>} */
    active: Set<object>;
    /** @param {Map<string,any[]>} constants */
    constructor(constants: Map<string, any[]>);
    /** @param {any} rule @param {any} alternative @param {string} document */
    queries(rule: any, alternative: any, document: string): QueryUse[];
    /** @param {string} name @param {any} self */
    lookup(name: string, self: any): any;
    /** @param {any} found @param {Flow[]} actual @param {QueryUse[]} queries @returns {Flow[]} */
    call(found: any, actual: Flow[], queries: QueryUse[]): Flow[];
    /** @param {any} node @param {any} state @returns {FunctionFlow} */
    summary(node: any, state: any): FunctionFlow;
    /** @param {FunctionFlow} fn @param {Flow[]} actual @param {QueryUse[]} queries */
    instantiate(fn: FunctionFlow, actual: Flow[], queries: QueryUse[]): Flow[];
    /** @param {any} predicate @param {Flow[]} actual @param {any} state */
    predicate(predicate: any, actual: Flow[], state: any): Flow[];
    /** @param {any} node @param {any} state @returns {Flow[]} */
    read(node: any, state: any): Flow[];
}
/** @param {Flow[]} origins @returns {Flow[]} */
export declare function closeOrigins(origins: Flow[]): Flow[];
