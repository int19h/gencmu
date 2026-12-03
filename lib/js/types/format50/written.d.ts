/**
 * Bind constant reads and rule names in actuals against the stitched stage.
 * This also covers unused arguments and publication expressions.
 * Report the first unbound name of a declaration in written order.
 * @param {{rule: any, document: string, slot: string}[]} rules
 * @param {Map<string, any>} constants the versions of each constant of the stage
 * @param {string} stage the name of the stage
 */
export declare function bindWrittenNames50(rules: {
    rule: any;
    document: string;
    slot: string;
}[], constants: Map<string, any>, stage: string): void;
