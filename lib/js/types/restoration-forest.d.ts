export type Item = import('./types.js').Item;
export type Edge = import('./types.js').Edge;
/** @typedef {import('./types.js').Item} Item */
/** @typedef {import('./types.js').Edge} Edge */
/** @param {import('./earley.js').Chart} chart */
export declare function restorationForest(chart: import('./earley.js').Chart): {
    chart: import("./earley.js").Chart;
    plain: Map<import("./types.js").Item, import("./types.js").Item>;
    indices: Map<import("./types.js").Item, number[]>;
    /** @param {Map<Item,Set<number>>} marks */
    projectMarks(marks: Map<Item, Set<number>>): Map<import("./types.js").Item, Set<number>>;
} | null;
