export declare class RankedAdmission {
    forest: {
        chart: import("./earley.js").Chart;
        plain: Map<import("./types.js").Item, import("./types.js").Item>;
        helpers: Set<string>;
        rawIndices: WeakMap<import("./types.js").Edge, number>;
    } | null;
    groups: Map<any, any>;
    at: Map<any, any>;
    qualified: Map<any, any>;
    masks: Map<any, any>;
    stats: {
        chartFacts: number;
        groups: number;
        candidateEdges: number;
        retainedEdges: number;
        boundarySplits: any[];
    };
    reportSplit: (candidates: any[]) => void;
    /** @param {any} chart @param {any} ranked */
    constructor(chart: any, ranked: any);
    /** @param {any} item @param {string} context */
    availabilityKey(item: any, context: string): string;
    /** @param {any} item @param {string} context */
    dependencies(item: any, context: string): any[];
    /** @param {any} item @param {any} dependency @param {string} context */
    compute(item: any, dependency: any, context: string): Set<any> | null;
    /** @param {any} item @param {string} context */
    mask(item: any, context: string): any;
}
