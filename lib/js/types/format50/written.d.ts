/**
 * Bind the declarations in stitch and operand order. Forward references
 * use the first declaration. Edits use the declarations that precede them.
 * @param {{rule:any,document:string,slot:string}[]} declarations
 * @param {Map<string,any[]>} constants
 * @param {string} stage
 * @param {Map<any,any>} lowered
 * @param {{dom:any}[]} documents
 */
export declare function bindWrittenNames50(declarations: {
    rule: any;
    document: string;
    slot: string;
}[], constants: Map<string, any[]>, stage: string, lowered: Map<any, any>, documents: {
    dom: any;
}[]): void;
