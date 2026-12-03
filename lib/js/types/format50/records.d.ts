export type Field50 = true | 0 | string | typeof flag50;
export type Form50 = {
    slots: string[];
    fields: Record<string, Field50>;
    when: string[];
    tag?: string;
    open?: boolean;
};
declare const flag50: unique symbol;
export type Record50 = {
    kind: string;
    when: string[];
    tag?: string;
    members: Set<string>;
    names: string[];
    operands: [string, string][];
    flags: string[];
    open?: boolean;
};
export type Constraint50 = {
    required?: string[];
    values?: Record<string, any[]>;
    types?: Record<string, string>;
    min?: Record<string, number>;
    max?: Record<string, number>;
    kinds?: Record<string, string[]>;
    notKinds?: Record<string, string[]>;
    check?: (node: any, kindOf: (child: any, slot: string) => string | undefined) => string | undefined;
};
/**
 * A single literal has one argument record, with or without the marker.
 * Apply this after checking the written record.
 * @param {any} arg
 */
export declare function normalizeStringArgument(arg: any): any;
/**
 * Normalize actuals in a validated document from a cache or a supply.
 * The same argument records occur in bodies, patterns and exact edits.
 * @param {any} dom
 */
export declare function normalizeStoredArguments50(dom: any): any;
export {};
