export type Item = import("./types.js").Item;
export type SlotScope = {
    id: number;
    frames: Item[];
    bounds: {
        carrier: Item;
    }[];
};
/** @typedef {import("./types.js").Item} Item */
/** @typedef {{id:number,frames:Item[],bounds:{carrier:Item}[]}} SlotScope */
/** Copy the item lists while keeping absolute position lookup.
 * @param {import("./earley.js").Chart} chart
 * @returns {import("./earley.js").Chart}
 */
export declare function copyChartSets(chart: import("./earley.js").Chart): import("./earley.js").Chart;
/** @param {import("./earley.js").Chart} chart @param {Set<string>} names */
export declare function helperSlotForest(chart: import("./earley.js").Chart, names: Set<string>): {
    chart: import("./earley.js").Chart;
    plain: Map<import("./types.js").Item, import("./types.js").Item>;
    helpers: Set<string>;
    rawIndices: WeakMap<import("./types.js").Edge, number>;
} | null;
