export type UnitVocabulary = {
    keys: Set<string>;
    open: boolean;
    required?: Set<string>;
    value?: string | null;
    transferValue?: (captured: (name: string) => UnitVocabulary) => string | null | undefined;
};
export type DefaultUnitVocabulary = UnitVocabulary & {
    family: string;
    input: Set<string>;
};
/** @param {string} key @param {DefaultUnitVocabulary | undefined} vocabulary */
export declare function resolveDefaultUnit(key: string, vocabulary: DefaultUnitVocabulary | undefined): {
    family: string;
    ambiguous: boolean;
} | null;
/** An upper bound on a term's visible keys. A guard reads no output key.
 * @param {any} term @param {(name:string)=>UnitVocabulary} captured @returns {UnitVocabulary}
 */
export declare function keysOf(term: any, captured: (name: string) => UnitVocabulary): UnitVocabulary;
/** The specialized producers and the rules from which they can copy a bag.
 * @param {any} lowered @param {Map<string,string>} targets @param {Set<string>} input
 */
export declare function unitVocabularies(lowered: any, targets: Map<string, string>, input: Set<string>): {
    named: Map<string, {
        keys: Set<any>;
        open: boolean;
    }>;
    routes: Map<any, any>;
    capture: (production: any, name: string) => UnitVocabulary;
};
/**
 * Transfer the known intrinsic value along one unfinished route. Unknown
 * expressions supply no fact. An absent splat entry leaves the prior value.
 * @param {any} origin @param {boolean} sole @param {Set<string>} features
 * @param {Map<string,any[]>} constants @param {boolean} erased
 * @returns {NonNullable<UnitVocabulary["transferValue"]>}
 */
export declare function unitRouteValue(origin: any, sole: boolean, features: Set<string>, constants: Map<string, any[]>, erased: boolean): NonNullable<UnitVocabulary["transferValue"]>;
