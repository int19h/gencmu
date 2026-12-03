/** @param {any} test @param {string} input @param {{has:(key:string)=>boolean}} tags @returns {boolean} */
export declare function leafTest(test: any, input: string, tags: {
    has: (key: string) => boolean;
}): boolean;
/**
 * The value of a rule node that a value test of a pattern atom
 * cannot read: its stored value differs from the join of its input, or has
 * no form here (docs/engine.md, "Recognition reads of a rule value"). A
 * test that reads it poisons its bit, and a reader of the bit fails.
 */
export declare class UnreadValue {
    error: (test: any) => Error;
    /** @param {(test: any) => Error} error the error of a test that reads the value */
    constructor(error: (test: any) => Error);
}
/** The selected proof's fields wait until a matching atom needs them. */
export declare class DeferredPatternFields {
    has: (key: string) => boolean;
    value: () => string | undefined;
    /** @param {(key:string)=>boolean} has @param {() => string | undefined} value */
    constructor(has: (key: string) => boolean, value: () => string | undefined);
}
export type TerminalResolution50 = (key: string) => {
    family: string;
    ambiguous: boolean;
} | null;
/** @typedef {(key:string)=>{family:string,ambiguous:boolean}|null} TerminalResolution50 */
/** @param {any} pattern @param {string|null} name @param {{has:(key:string)=>boolean}} tags @param {any} leaf
 * @param {string|undefined|DeferredPatternFields} [value] @param {TerminalResolution50|null} [resolveTerminal] @returns {boolean} */
export declare function localNodeMatches(pattern: any, name: string | null, tags: {
    has: (key: string) => boolean;
}, leaf: any, value?: string | undefined | DeferredPatternFields, resolveTerminal?: TerminalResolution50 | null): boolean;
/** @param {any} node @returns {any[]} */
export declare function patternParts(node: any): any[];
/**
 * Inspect substitution before copying values. The cache records the greatest
 * depth already visited for each shared node and flattening context.
 * @param {any} term
 * @param {(name:string, at:[number,number], endpoint?:boolean) => any} constant
 * @returns {{at?:[number,number]}|null}
 */
export declare function patternDepthProblem(term: any, constant: (name: string, at: [number, number], endpoint?: boolean) => any): {
    at?: [number, number];
} | null;
/**
 * @param {any} root
 * @param {(name:string, at:[number,number], endpoint?:boolean) => any} constant
 * @param {(term:any, test:any) => any} value
 * @param {import("./unicode.js").UnicodeTable} unicode
 * @returns {any}
 */
export declare function resolvePattern(root: any, constant: (name: string, at: [number, number], endpoint?: boolean) => any, value: (term: any, test: any) => any, unicode: import("./unicode.js").UnicodeTable): any;
export type PatternColumn = {
    own: number;
    first: number;
    last: number;
    any: number;
    relation?: bigint[];
};
export type ProjectionRow = {
    state: number;
    fault: number;
    present: boolean;
};
export type ContextualPatternState = {
    count: number;
    columns: PatternColumn[][];
    projections: ProjectionRow[][];
    sequence?: number;
    identity?: number;
    trace?: number;
};
export type AncestorContext = (column: number) => number;
/** @typedef {{own:number, first:number, last:number, any:number, relation?:bigint[]}} PatternColumn */
/** @typedef {{state:number, fault:number, present:boolean}} ProjectionRow */
/** @typedef {{count:number, columns:PatternColumn[][], projections:ProjectionRow[][], sequence?:number, identity?:number, trace?:number}} ContextualPatternState */
/** @typedef {(column:number) => number} AncestorContext */
export declare class PatternMachine {
    deferredRows: boolean;
    /** @type {any[]} */ predicates: any[];
    /** @type {any[]} */ machines: any[];
    /** @type {Map<string,number>} */ ids: Map<string, number>;
    /** @type {any[]} */ states: any[];
    /** @type {Map<string,number>} */ stateIds: Map<string, number>;
    /** @type {Map<string,number>} */ transitions: Map<string, number>;
    /** @internal @type {{predicate:number, above:boolean, width:number}[]} */ ancestors: {
        predicate: number;
        above: boolean;
        width: number;
    }[];
    /** @internal @type {import("./tree-identities.js").TreeIdentities | null} */ trees: import("./tree-identities.js").TreeIdentities | null;
    /** @internal @type {{node:(source:number,children:number)=>number,concat:(left:number,right:number)=>number}|null} */
    trace: {
        node: (source: number, children: number) => number;
        concat: (left: number, right: number) => number;
    } | null;
    /** @type {Map<string,number>} */ faultIds: Map<string, number>;
    /** @type {Error[]} */ faults: Error[];
    /** @type {Map<UnreadValue|DeferredPatternFields,number> | undefined} the name of each unread value in the keys of the states */ unreadValues: Map<UnreadValue | DeferredPatternFields, number> | undefined;
    /** @type {TerminalResolution50|null} */ resolveTerminal50: TerminalResolution50 | null;
    /** @type {((tag: string, key?: string) => Error | undefined) | null} the failure of a node whose tags have no form, by its fact (earley.js, checkRefusals) */ refusalOf: ((tag: string, key?: string) => Error | undefined) | null;
    nodeTags: boolean;
    nodeValues: boolean;
    /** @internal */ contextual: boolean;
    /** @internal @type {{predicate:number, machine:PatternMachine}[]} */
    projections: {
        predicate: number;
        machine: PatternMachine;
    }[];
    empty: number;
    seal: number;
    /** @param {any[]} roots @param {any[][]} [plans] ordered masks for each projected read @param {boolean} [projected] */
    constructor(roots: any[], plans?: any[][], projected?: boolean, deferredRows?: boolean);
    /** @param {any} n @param {boolean} [anchored] @returns {number} */
    compile(n: any, anchored?: boolean): number;
    /** @param {any} body @returns {any} */
    sequence(body: any): any;
    /**
     * @template T @param {any[]} contexts @param {(row:any,index:number)=>T} read
     * @returns {T[]}
     */
    rows<T>(contexts: any[], read: (row: any, index: number) => T): T[];
    /** @param {any} s @returns {number} */
    intern(s: any): number;
    /** @param {bigint[]} a @param {bigint[]} b @returns {bigint[]} */
    compose(a: bigint[], b: bigint[]): bigint[];
    /** @param {number} left @param {number} right @returns {number} */
    concat(left: number, right: number): number;
    /** @param {bigint} bits @param {boolean} empty @param {bigint} [poison] @param {Error} [error] @returns {number} */
    nodeState(bits: bigint, empty: boolean, poison?: bigint, error?: Error): number;
    /** @param {string|null} name @param {number} children @param {any} [leaf] @param {Set<string>} [tags] @param {any} [value]
     * @param {number|true} [typed] a leaf identity, or true for a named or anonymous root
     * @param {number} [source] the selected source node @returns {number} */
    node(name: string | null, children: number, leaf?: any, tags?: Set<string>, value?: any, typed?: number | true, source?: number): number;
    /** @param {Set<string>} tags @param {string[]} refused */
    nodeKeys(tags: Set<string>, refused: string[]): Set<string> | {
        has: (/** @type {string} */ key: string) => boolean;
    };
    /**
     * The name of an unread value in the keys of the states.
     * @param {UnreadValue|DeferredPatternFields} value
     * @returns {number}
     */
    unread(value: UnreadValue | DeferredPatternFields): number;
    /** @param {number} state @param {any} pattern @returns {boolean} */
    matches(state: number, pattern: any): boolean;
}
