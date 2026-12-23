export type WrittenDeclaration50 = {
    rule: any;
    document: string;
} | {
    constant: any;
    document: string;
    index: number;
} | {
    feature: any;
    document: string;
};
/**
 * Each argument for a parameter that stands in an expression is a marked
 * expression, a string, a constant or a parameter. A tag, a rule, a body
 * or a call has no form as an expression (docs/engine.md, "Arguments and
 * substitution"). A parameter that a template passes on to such a
 * parameter stands in an expression too. The calls are those of the rules,
 * the constants and the directives of a stage, patterns included.
 * @param {{rule: any, document: string}[]} rules
 * @param {{record: any, document: string}[]} constants
 * @param {{directive: any, document: string}[]} directives
 */
export declare function expressionArguments(rules: {
    rule: any;
    document: string;
}[], constants: {
    record: any;
    document: string;
}[], directives: {
    directive: any;
    document: string;
}[]): void;
