export type UnitVocabulary = {
    keys: Set<string>;
    open: boolean;
    required?: Set<string>;
    value?: string;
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
/** The specialized producers and the rules from which they can copy a bag.
 * @param {any} lowered @param {Map<string,string>} targets @param {Set<string>} input
 */
export declare function unitVocabularies(lowered: any, targets: Map<string, string>, input: Set<string>): {
    named: Map<string, {
        keys: Set<any>;
        open: boolean;
    }>;
    routes: Map<any, any>;
};
