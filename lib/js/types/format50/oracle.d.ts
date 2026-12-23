export type Disagreement = {
    stage: string;
    kind: string;
    rule: string;
    document?: string;
    at?: any;
    answer: boolean | null;
    detail: string;
};
export declare const REFUSED: Readonly<{
    recognizer: "recognizer-only";
    bag: "recognizer-bag";
    late: "late-form";
    restoration: "late-restoration";
    higher: "higher-other-children";
}>;
export declare const UNDECIDED: Readonly<{
    origin: "no-origin";
    routes: "route-limit";
    form: "body-form";
    higher: "higher-undecided";
    group: "ranked-group";
}>;
export type Evaluated = {
    kind: string;
    document?: string;
    statement?: any;
    path?: string | null;
    at: any;
    answer: boolean | null;
    option?: number;
    requirements?: (boolean | null)[];
};
/**
 * The path of an operand in the record of its statement: the members and
 * the indices from the record down to it, joined by slashes.
 * @param {any} record
 * @param {any} target
 * @returns {string | null}
 */
export declare function operandPath(record: any, target: any): string | null;
/**
 * Checks the chosen tree of one stage.
 * @param {any} root the occurrence of the chosen tree
 * @param {any} data the stage data, with its evaluator
 * @param {string} stage the name of the stage
 * @param {any} owner the stage, which makes compound bindings
 * @returns {{checked: number, refused: Disagreement[], undecided: Disagreement[], disagreements: Disagreement[], higher: {checked: number, refused: number, undecided: number},
 *   evaluated: Evaluated[]}}
 */
export declare function checkChosenTree(root: any, data: any, stage: string, owner: any): {
    checked: number;
    refused: Disagreement[];
    undecided: Disagreement[];
    disagreements: Disagreement[];
    higher: {
        checked: number;
        refused: number;
        undecided: number;
    };
    evaluated: Evaluated[];
};
/**
 * The ranked choices of a written body, in the order in which the
 * recognizer numbers the ranked groups of its alternative: each choice
 * before the choices inside it, and the operands in written order.
 * @param {any} expr
 * @returns {any[]}
 */
export declare function writtenGroups(expr: any): any[];
export type Route = {
    at: number;
    bindings: Map<string, any[]>;
    tests: any[];
    options: any[];
    taken: Map<string, boolean>;
};
/**
 * Sets the function that gives the capture slots of a body. The stage
 * owns it, and the oracle reads it.
 * @param {(body: any) => Map<string, string>} fn
 */
export declare function setCaptureKinds(fn: (body: any) => Map<string, string>): void;
