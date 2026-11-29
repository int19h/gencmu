import { StaticEvaluator } from "./static.js";
export type VersionSite = import("./versions.js").VersionSite;
export type RuleEvent = {
    rule: any;
    document: string;
    index: number;
};
export type Entry = {
    rule: any;
    alternative: any;
    document: string;
};
/**
 * The key of the instance that a closed call names.
 * @param {{call: string, args: any[]}} call
 */
export declare function instanceKey(call: {
    call: string;
    args: any[];
}): string;
export declare class Definitions {
    constants: Map<string, {
        record: any;
        document: string;
    }[]>;
    directives: any[];
    /** @type {StaticEvaluator} the one reader of the constant names of the stage */
    evaluator: StaticEvaluator;
    /** @type {Map<string, RuleEvent[]>} the events of each template */
    templates: Map<string, RuleEvent[]>;
    /** @type {Map<string, RuleEvent[]>} the definitions of each ordinary rule */
    ordinary: Map<string, RuleEvent[]>;
    /** @type {Map<string, string>} the instance that each public name binds at the end of the stage */
    bindings: Map<string, string>;
    /** @type {Map<string, RuleEvent[]>} the own edits of each instance */
    locals: Map<string, RuleEvent[]>;
    /** @type {Map<string, any>} the call of each instance key */
    calls: Map<string, any>;
    /** @type {Map<string, Entry[]>} */
    expanded: Map<string, Entry[]>;
    /** @type {Map<string, string>} the effective name of each instance, where the recognizer gives it */
    names: Map<string, string>;
    /** @type {string[] | null} */
    discovered: string[] | null;
    truncated: boolean;
    /** @type {RuleEvent[]} */
    events: RuleEvent[];
    /** @type {Map<string, string>} the public name of each bound instance */
    publicNames: Map<string, string>;
    /**
     * @param {{rule: any, document: string}[]} written the rule records of the stage, in stage order
     * @param {Map<string, {record: any, document: string}[]>} constants the versions of each constant of the stage
     * @param {any[]} [directives] the directives of the stage, whose patterns can call templates
     */
    constructor(written: {
        rule: any;
        document: string;
    }[], constants: Map<string, {
        record: any;
        document: string;
    }[]>, directives?: any[]);
    /**
     * The key of a closed call, remembering its call.
     * @param {{call: string, args: any[], at?: any}} call
     */
    intern(call: {
        call: string;
        args: any[];
        at?: any;
    }): string;
    /**
     * The definition that a body reference names: the instance that a public
     * name binds, the ordinary rule, or undefined for a name with neither.
     * @param {string} name
     * @returns {string | undefined}
     */
    idOfName(name: string): string | undefined;
    /**
     * The alternatives of a definition as it runs: an ordinary rule by name,
     * or an instance by key.
     * @param {string} id
     * @returns {Entry[]}
     */
    entries(id: string): Entry[];
    /**
     * The alternatives of an instance: the events of its template and its own
     * edits in source order, from the last event that is no extension.
     * @param {string} key
     * @returns {Entry[]}
     */
    instance(key: string): Entry[];
    /**
     * The records of the definitions that run: each retained record of an
     * ordinary rule, and of each instance with its arguments in place.
     * @returns {{id: string, records: {rule: any, document: string}[]}[]}
     */
    definitions(): {
        id: string;
        records: {
            rule: any;
            document: string;
        }[];
    }[];
    /**
     * Every live instance of the stage, in the order of discovery: the closed
     * calls of the retained definitions, of the bindings and of the edit
     * heads, then those of each instance found, until none is new.
     * @returns {string[]}
     */
    instances(): string[];
    /**
     * The live instances of a template.
     * @param {string} template
     * @returns {any[]} their calls
     */
    instancesOf(template: string): any[];
    /**
     * The name that a diagnostic gives a definition: an ordinary rule's name,
     * the public name of an instance, or the canonical spelling that the
     * recognizer gives it.
     * @param {string} id
     * @returns {string}
     */
    shownName(id: string): string;
    /**
     * Takes the effective names of the instances from the recognizer's
     * expansion. Each instance of the recognizer names the place of its
     * first call, and that call is a format 50 call of the stage.
     * @param {any[]} instances the instances of the recognizer's grammar
     * @param {Map<string, any>} origins the format 50 records by place
     */
    nameInstances(instances: any[], origins: Map<string, any>): void;
}
