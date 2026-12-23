import { GencmuError } from "../errors.js";
export type TemplateEvent = import("../template-schedule.js").TemplateEvent;
export type TemplateInstance = import("../template-schedule.js").TemplateInstance;
export type InstanceRule50 = {
    template: string;
    call: string;
};
export type ArgumentConstant50 = {
    /**
     * a name that no author can write
     */
    name: string;
    op: "define";
    /**
     * the written expression
     */
    value: any;
    at: [number, number];
    /**
     * the form that the field needs, and the failure of a value of another form
     */
    argument50: {
        form: "string" | "keys" | "pattern";
        error: GencmuError;
    };
};
export type HeldActual50 = {
    form?: "string" | "keys" | "pattern";
    error: GencmuError;
    decorated?: GencmuError;
    document: string;
    at: [number, number];
};
/**
 * The document of each place that the written records of a stage hold. A
 * copy of a record keeps the place itself, so a part that the expander or
 * the bridge moves into another document still has its own one.
 * @param {{path: string, dom: any}[]} runs
 * @returns {WeakMap<any, string>}
 */
export declare function writtenPlaces50(runs: {
    path: string;
    dom: any;
}[]): WeakMap<any, string>;
/**
 * Expands the templates of one stitched stage.
 * @param {{path: string, dom: any}[]} runs the written records of the stage
 * @param {any} unicode
 * @param {WeakMap<any, string>} places the document of each place (writtenPlaces50)
 */
export declare function expandStage50(runs: {
    path: string;
    dom: any;
}[], unicode: any, places: WeakMap<any, string>): {
    documents: {
        path: string;
        dom: any;
    }[];
    grammar: undefined;
    constants: {
        record: any;
        document: string;
    }[];
    instanceRules: Map<any, InstanceRule50>;
} | {
    documents: {
        path: string;
        dom: any;
    }[];
    grammar: {
        order: string[];
        templates: import("../template-schedule.js").ScheduledTemplate[];
        instances: import("../template-schedule.js").TemplateInstance[];
        pending50: Map<string, GencmuError>;
        erasureChecks: any[];
    };
    constants: {
        record: ArgumentConstant50;
        document: string;
    }[];
    instanceRules: Map<any, InstanceRule50>;
};
