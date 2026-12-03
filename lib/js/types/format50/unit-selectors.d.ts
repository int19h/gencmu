export type UnitSelector = {
    family: string;
    key: string;
    positive: Set<string>;
    negative: Set<string>;
    values: {
        equal: boolean;
        text: string;
    }[];
    test?: import("../types.js").SymbolTest;
};
/** @typedef {{family:string,key:string,positive:Set<string>,negative:Set<string>,values:{equal:boolean,text:string}[],test?:import("../types.js").SymbolTest}} UnitSelector */
/** The grammar expands key lists and string operands before this step.
 * @param {string} family @param {import("../types.js").SymbolTest} test @returns {UnitSelector|null} */
export declare function unitSelector(family: string, test: import("../types.js").SymbolTest): UnitSelector | null;
/** @param {UnitSelector} selector @param {string} family @param {string} key
 * @param {boolean} written @param {{has:(key:string)=>boolean,value:(key:string)=>unknown}} bag */
export declare function matchesUnit(selector: UnitSelector, family: string, key: string, written: boolean, bag: {
    has: (key: string) => boolean;
    value: (key: string) => unknown;
}): boolean;
/** Distinct offer masks at one edge. Every matching selector sees the same read.
 * @param {{selector:UnitSelector,bit:bigint}[]} predicates @param {()=>void} charge */
export declare function possibleUnitOffers(predicates: {
    selector: UnitSelector;
    bit: bigint;
}[], charge: () => void): Set<bigint>;
