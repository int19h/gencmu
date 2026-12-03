export { BOUNDARY_METHODS, boundaryAtoms } from "./clause-walk.js";
/** @param {any} target @returns {string} */
export declare function boundaryTargetName(target: any): string;
/** @type {WeakMap<object, any>} */
export declare const boundaryLocations: WeakMap<object, any>;
/** Preserve positions when constants or patterns copy a clause.
 * @param {object} from @param {object} to */
export declare function copyBoundaryLocation(from: object, to: object): void;
/** @param {any} rule @returns {{problem:string,node:any}|null} */
export declare function boundaryProblem(rule: any): {
    problem: string;
    node: any;
} | null;
/**
 * The rules and the terminals that body references reach from some roots,
 * independently of gates and conditions.
 * @param {any} grammar
 * @param {string[]} roots
 */
export declare function bodyReach(grammar: any, roots: string[]): {
    rules: Set<any>;
    terminals: Set<any>;
};
/**
 * The boundary atoms and the query targets of the clauses of a grammar.
 * @param {any} grammar
 */
export declare function boundaryClauses(grammar: any): {
    queries: {
        rule: any;
        alternative: any;
        target: string;
    }[];
    atoms: {
        rule: any;
        alternative: any;
        atom: any;
    }[];
};
/** Body reachability, independently of gates and conditions. @param {any} grammar */
export declare function boundaryReachability(grammar: any): {
    text: {
        rules: Set<any>;
        terminals: Set<any>;
    };
    all: {
        rules: Set<any>;
        terminals: Set<any>;
    };
    queries: {
        rule: any;
        alternative: any;
        target: string;
        reached: {
            rules: Set<any>;
            terminals: Set<any>;
        };
    }[];
    atoms: {
        rule: any;
        alternative: any;
        atom: any;
    }[];
};
export type BoundaryLiteral = {
    bit: bigint;
    direction: string;
    target: bigint;
    positive: boolean;
};
export type BoundaryRecord = {
    id: number;
    empty: boolean;
    start: bigint;
    first: bigint;
    end: bigint;
    last: bigint;
};
/** @typedef {{bit:bigint,direction:string,target:bigint,positive:boolean}} BoundaryLiteral */
/** @typedef {{id:number,empty:boolean,start:bigint,first:bigint,end:bigint,last:bigint}} BoundaryRecord */
export declare class BoundaryRecords {
    names: Map<any, any>;
    forward: bigint;
    backward: bigint;
    empty: BoundaryRecord;
    /** @type {Map<bigint,BoundaryLiteral>} */
    literals: Map<bigint, BoundaryLiteral>;
    /** @type {Map<string,BoundaryLiteral>} */
    literalKeys: Map<string, BoundaryLiteral>;
    /** @type {Map<string,BoundaryRecord>} */
    records: Map<string, BoundaryRecord>;
    /** @type {Map<bigint,{target:bigint,error:Error}>} */
    offerFaults: Map<bigint, {
        target: bigint;
        error: Error;
    }>;
    faultBits: bigint;
    /** @param {any[]} productions @param {BoundaryRecords|null} [entry] the records of the caller */
    constructor(productions: any[], entry?: BoundaryRecords | null);
    /** @param {string} name */
    name(name: string): any;
    /** @param {any} atom */
    demand(atom: any): void;
    /** @param {any} atom @param {boolean} positive */
    literal(atom: any, positive: boolean): BoundaryLiteral;
    /** @param {boolean} empty @param {bigint} start @param {bigint} first @param {bigint} end @param {bigint} last */
    intern(empty: boolean, start: bigint, first: bigint, end: bigint, last: bigint): BoundaryRecord;
    /** @param {bigint} literals @param {bigint} offers @param {string} direction @param {boolean} final @param {(literal:any)=>void} fail @param {(error:Error)=>void} [readFault] */
    meet(literals: bigint, offers: bigint, direction: string, final: boolean, fail: (literal: any) => void, readFault?: (error: Error) => void): bigint | null;
    /** A qualifying leaf can carry a filter fault until a literal reads it.
     * @param {string} label @param {Error} error */
    offerFault(label: string, error: Error): string;
    /** @param {bigint} targets @param {bigint} offers */
    offeredFault(targets: bigint, offers: bigint): Error | undefined;
    /** @param {BoundaryRecord} record @param {bigint} bits */
    append(record: BoundaryRecord, bits: bigint): BoundaryRecord;
    /** @param {string} name @param {boolean} empty */
    leaf(name: string, empty: boolean): BoundaryRecord;
    /** @param {BoundaryRecord} prefix @param {BoundaryRecord} child @param {(literal:any)=>void} fail @param {(error:Error)=>void} [readFault] */
    advance(prefix: BoundaryRecord, child: BoundaryRecord, fail: (literal: any) => void, readFault?: (error: Error) => void): BoundaryRecord | null;
    /** @param {BoundaryRecord} record @param {string|null} name @param {bigint} backward @param {bigint} forward @param {(literal:any)=>void} fail @param {(error:Error)=>void} [readFault] */
    complete(record: BoundaryRecord, name: string | null, backward: bigint, forward: bigint, fail: (literal: any) => void, readFault?: (error: Error) => void): BoundaryRecord | null;
    /** @param {BoundaryRecord} record @param {(literal:any)=>void} fail */
    accepts(record: BoundaryRecord, fail?: (literal: any) => void): boolean;
    /** The option's facts after qualification, without the prefix's facts.
     * @param {BoundaryRecord} prefix @param {BoundaryRecord} child @returns {BoundaryRecord|null} */
    open(prefix: BoundaryRecord, child: BoundaryRecord): BoundaryRecord | null;
}
/** A higher proof must preserve every continuation of the lower proof.
 * @param {BoundaryRecord|null} higher @param {BoundaryRecord|null} lower */
export declare function boundaryDominates(higher: BoundaryRecord | null, lower: BoundaryRecord | null): boolean;
/** @param {any} condition */
export declare function firstBoundaryAtom(condition: any): any;
/** @param {any[]} productions */
export declare function boundaryMachine(productions: any[]): BoundaryRecords | null;
/** A cached document needs source positions only when it raises an error.
 * @type {WeakMap<object,{document:string,node:object}>} */
export declare const boundaryDocumentErrors: WeakMap<object, {
    document: string;
    node: object;
}>;
/** @param {any} dom */
export declare function needsTreeLocations(dom: any): boolean;
/** Recover positions through the same reader as an uncached document.
 * @param {any} dom @param {any} source */
export declare function restoreBoundaryLocations(dom: any, source: any): void;
/** @param {any[]} productions */
export declare function emissionTargets(productions: any[]): Set<string>;
