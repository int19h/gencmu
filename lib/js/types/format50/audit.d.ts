export type AuditNote50 = {
    kind: "class-reference";
    name: string;
    document: string;
    line?: number;
    column?: number;
} | {
    kind: "unreachable-target";
    target: string;
    rule: string;
    document: string;
    line?: number;
    column?: number;
} | {
    kind: "unreachable-wait";
    target: string;
    waiting: string;
    rule: string;
    document: string;
    line?: number;
    column?: number;
} | {
    kind: "inert-clause";
    rule: string;
    document: string;
    line?: number;
    column?: number;
} | {
    kind: "step-at-root" | "erased-pattern";
    use: string;
    name?: string;
    document: string;
    line?: number;
    column?: number;
};
/**
 * @typedef {{kind: "class-reference", name: string, document: string, line?: number, column?: number}
 *   | {kind: "unreachable-target", target: string, rule: string, document: string, line?: number, column?: number}
 *   | {kind: "unreachable-wait", target: string, waiting: string, rule: string, document: string, line?: number, column?: number}
 *   | {kind: "inert-clause", rule: string, document: string, line?: number, column?: number}
 *   | {kind: "step-at-root" | "erased-pattern", use: string, name?: string, document: string, line?: number, column?: number}} AuditNote50
 */
/**
 * The notes of a stage of format 50.
 * @param {any} stage the stage (stage.js, Stage50)
 * @returns {AuditNote50[]}
 */
export declare function auditNotes50(stage: any): AuditNote50[];
