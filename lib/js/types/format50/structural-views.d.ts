export declare const EMPTY_PATTERN50: {
    difference: {
        terminal: string;
        exact: boolean;
    }[];
};
export declare class PatternValue {
    pattern: any;
    /** @param {any} pattern */
    constructor(pattern: any);
}
export declare class StructuralView {
    occurrence: any;
    masks: any[];
    present: boolean;
    /** @param {any} occurrence @param {any[]} masks @param {boolean} present */
    constructor(occurrence: any, masks: any[], present: boolean);
}
/**
 * @param {any} data @param {any} occurrence @param {any[]} masks
 * @param {any} [test] @param {boolean} [exact]
 */
export declare function selectedStructure(data: any, occurrence: any, masks: any[], test?: any, exact?: boolean): any;
