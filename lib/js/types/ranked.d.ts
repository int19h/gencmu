import { GencmuError } from "./errors.js";
export type GroupSite = {
    document?: string;
    at?: [number, number];
    rule: string;
    alternative: number;
    path: string;
};
export type RankedGroup = {
    id: number;
    site: GroupSite;
    expr: any;
    source: any;
    final: boolean;
    parent: string;
    helper: string;
    captures: Set<string>;
    fault50?: GencmuError;
};
export type Span = {
    productive: boolean;
    nonempty: boolean;
};
export type ProjectedPath = {
    length: number;
    span: Span;
    captures: Map<string, {
        owner: RankedGroup | null;
        at: number;
    }>;
    ends: Map<RankedGroup, {
        start: Span;
        at: number;
        option: number;
    }>;
    bindings: Map<string, RankedGroup>;
};
/** @typedef {{productive:boolean,nonempty:boolean}} Span */
/** @typedef {{length:number,span:Span,captures:Map<string,{owner:RankedGroup|null,at:number}>,ends:Map<RankedGroup,{start:Span,at:number,option:number}>,bindings:Map<string,RankedGroup>}} ProjectedPath */
/** @type {WeakMap<object,[number,number]>} */
export declare const rankedLocations: WeakMap<object, [number, number]>;
/** @type {WeakMap<object,object>} */
export declare const writtenOrigins: WeakMap<object, object>;
/** @type {WeakMap<GencmuError,object>} */
export declare const rankedFailures: WeakMap<GencmuError, object>;
/**
 * The refusal of a condition of format 50 in one alternative, which
 * recognition raises where it reads the condition (ranked-frame.js). The
 * alternatives of a rule share the condition, but each has its own choices.
 * @param {any} condition
 * @param {any} alternative
 * @returns {GencmuError|undefined}
 */
export declare function rankedRefusal50(condition: any, alternative: any): GencmuError | undefined;
/** @param {object} source @param {object} target */
export declare function copyRankedLocation(source: object, target: object): void;
/** @param {import("./types.js").GrammarDom} dom @param {{text:string}[]} tokens @param {(token:any)=>[number,number]} positionOf */
export declare function restoreRankedLocations(dom: import("./types.js").GrammarDom, tokens: {
    text: string;
}[], positionOf: (token: any) => [number, number]): void;
/** @param {{text:string}[]} tokens @param {number} at */
export declare function rankedSyntaxFailure(tokens: {
    text: string;
}[], at: number): boolean;
export declare class RankedGroups {
    /** @type {RankedGroup[]} */
    groups: RankedGroup[];
    rules: Map<string, import("./grammar.js").StitchedRule>;
    /** @type {WeakMap<object,{own:any[],conditions:Set<string>[],exports:Set<string>,paths:Map<string,ProjectedPath[]>}>} */
    clauseAnalyses: WeakMap<object, {
        own: any[];
        conditions: Set<string>[];
        exports: Set<string>;
        paths: Map<string, ProjectedPath[]>;
    }>;
    /** @type {ReturnType<typeof rankedWrittenSpans>|undefined} */
    spans: ReturnType<typeof rankedWrittenSpans> | undefined;
    /** @type {WeakMap<object,RankedGroup>} */
    byExpression: WeakMap<object, RankedGroup>;
    /** @type {WeakMap<object,RankedGroup>} */
    owners: WeakMap<object, RankedGroup>;
    /** @type {WeakMap<object,string>} */
    paths: WeakMap<object, string>;
    sourceSites: WeakMap<object, any>;
    /** @param {Map<string,import("./grammar.js").StitchedRule>} rules */
    constructor(rules: Map<string, import("./grammar.js").StitchedRule>);
    /** @param {RankedGroup} group @param {string} code @param {string} message @param {any} [fields] @returns {never} */
    fail(group: RankedGroup, code: string, message: string, fields?: any): never;
    /**
     * In format 50, a condition that reads a private capture of a ranked
     * choice outside its option fails where recognition reads it, and only
     * where the read tells the options apart (docs/engine.md, "Load and
     * specialization"). The recognizer cannot yet decide that, so it refuses
     * the read. The refusal names the condition.
     * @param {RankedGroup} group
     * @param {any} condition
     * @param {string} message
     * @param {any} [site] the written part that the refusal names, if not the condition
     * @returns {boolean} whether the condition waits for recognition
     */
    refuseCondition50(group: RankedGroup, condition: any, message: string, site?: any): boolean;
    /** @param {RankedGroup} group */
    validateClauses(group: RankedGroup): void;
    validate(): void;
}
/** @param {any} value @returns {Set<string>} */
export declare function rankedCaptureReads(value: any): Set<string>;
/**
 * The captures that decide where a condition of a ranked rule runs: those
 * that its record reads. In format 50, a name of an option also counts where
 * its choice decides whether the unit admits the clause, or where it decides
 * whether the condition waits. A constant can take out any other name.
 * @param {any} condition
 * @param {any} alternative
 * @returns {Set<string>}
 */
export declare function rankedClauseNames(condition: any, alternative: any): Set<string>;
/**
 * The slots that an option of a ranked choice of format 50 declares, or
 * undefined in format 49 and for a choice in a repetition, whose slots
 * every unit declares.
 * @param {RankedGroup} group
 * @param {number} option
 * @returns {Map<string, boolean>|undefined}
 */
export declare function rankedOptionSlots50(group: RankedGroup, option: number): Map<string, boolean> | undefined;
/** The selection binds absent descendants unless an active nested group does.
 * @param {RankedGroup} group @param {Iterable<RankedGroup>} nested */
export declare function rankedBoundCaptures(group: RankedGroup, nested: Iterable<RankedGroup>): Set<string>;
/** Finite structural derivations over a compact graph of written branches.
 * @param {Map<string,import("./grammar.js").StitchedRule>} rules
 */
declare function rankedWrittenSpans(rules: Map<string, import("./grammar.js").StitchedRule>): {
    productive: Set<any>;
    nonempty: Set<any>;
};
export {};
