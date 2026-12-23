import { GencmuError } from "./errors.js";
export type TemplateEvent = {
    path: string;
    rule: any;
    index: number;
    inspectionRun: number;
    kind?: number;
    origin?: any;
    instance?: string;
    growthDepth?: number;
    [key: string]: any;
};
export type TemplateInstance = {
    key: string;
    call: any;
    canonical: string;
    name: string | null;
    binding?: any;
    origin: {
        document: string;
        at: any;
    };
    locals: TemplateEvent[];
    definitions: TemplateEvent[];
    discovered?: boolean;
    growthDepth?: number;
    failure?: GencmuError;
};
export type ScheduledTemplate = {
    name: string;
    arity: number;
    events: TemplateEvent[];
    at: any;
    path: string;
};
export type TemplateOperations = {
    /**
     * the records below a root, in source order
     */
    nodes: (root: any) => any[];
    /**
     * visits each call, with the calls of its arguments first
     */
    references: (root: any, visit: (call: any) => void) => void;
    /**
     * the normalized form of an argument
     */
    normalize: (argument: any) => any;
    /**
     * the key of a normalized call
     */
    key: (call: any) => string;
    /**
     * the canonical spelling of a call or an argument
     */
    print: (node: any) => string;
    /**
     * a definition of an instance
     */
    expand: (event: TemplateEvent, env: Map<string, any>, context: TemplateEvent, instance: TemplateInstance) => TemplateEvent;
    /**
     * whether the schedule rejects a capture in an argument
     */
    captures?: boolean;
    /**
     * whether a failure waits for a call that recognition enters
     */
    lazy?: boolean;
    /**
     * the document of each written place, where an expanded definition holds places of its call
     */
    places?: WeakMap<any, string>;
};
/**
 * An error at a node of an event, with the call that made the instance.
 * @param {TemplateEvent} event
 * @param {any} node
 * @param {string} message
 * @param {WeakMap<any, string>} [places] the document of each written place
 */
export declare function templateFailure(event: TemplateEvent, node: any, message: string, places?: WeakMap<any, string>): GencmuError;
/**
 * The place of a written call, which each instance of its definition shares.
 * A call in an argument keeps the document of its own place.
 * @param {string} path the document of the definition
 * @param {any} node
 * @param {WeakMap<any, string>} [places] the document of each written place
 */
export declare const callSite: (path: string, node: any, places?: WeakMap<any, string>) => string;
/** @param {TemplateInstance} instance */
export declare const effectiveName: (instance: TemplateInstance) => string;
/**
 * @param {{path: string, dom: any}[]} documents
 * @param {TemplateOperations} operations
 */
export declare function scheduleTemplates(documents: {
    path: string;
    dom: any;
}[], operations: TemplateOperations): {
    templates: Map<string, ScheduledTemplate>;
    instances: Map<string, TemplateInstance>;
    queue: TemplateInstance[];
    events: TemplateEvent[];
    sourceEvents: TemplateEvent[];
    extraIndexes: Set<any>;
    ordinary: Map<string, TemplateEvent[]>;
    retained: (list: TemplateEvent[]) => TemplateEvent[];
    discover: (root: any, event: TemplateEvent, record?: (call: any, event: TemplateEvent, discover: boolean) => any) => void;
    identity: (call: any) => {
        call: any;
        key: string;
    };
    instanceOf: (call: any) => TemplateInstance | undefined;
    order: () => string[];
    growing: Set<string>;
    flows: Map<string, import("./methods.js").TemplateFlow50[]>;
    limited: Map<string, GencmuError>;
    fail: (event: TemplateEvent, node: any, message: string) => never;
};
