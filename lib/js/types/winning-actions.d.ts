export type Proofs = import("./rank.js").WinningProofs;
export type Action = {
    key: string;
    kind: "read" | "close";
};
export type Expression = {
    kind: "atom";
    proof: Proofs;
    action: Action | null;
} | {
    kind: "product";
    left: Expression;
    right: Expression;
} | {
    kind: "choice";
    arms: Expression[];
};
export type Actions = {
    id: number;
    end: boolean;
    edges: Map<string, Actions>;
};
export type Returns = Map<Actions, Proofs>;
/** @typedef {import("./rank.js").WinningProofs} Proofs */
/** @typedef {{key:string,kind:"read"|"close"}} Action */
/** @typedef {{kind:"atom",proof:Proofs,action:Action|null} | {kind:"product",left:Expression,right:Expression} | {kind:"choice",arms:Expression[]}} Expression */
/** @typedef {{id:number,end:boolean,edges:Map<string,Actions>}} Actions */
/** @typedef {Map<Actions,Proofs>} Returns */
export declare class WinningActions {
    lean: import("./types.js").Lean;
    productProofs: (left: Proofs, right: Proofs) => Proofs;
    unionProofs: (choices: Proofs[]) => Proofs;
    charge: () => void;
    /** @type {Map<string,Actions>} */
    states: Map<string, Actions>;
    /** @type {Map<string,Actions>} */
    unions: Map<string, Actions>;
    /** @type {Map<Actions,Map<Actions,Actions>>} */
    products: Map<Actions, Map<Actions, Actions>>;
    /** @type {Map<Expression,Actions>} */
    languages: Map<Expression, Actions>;
    /** @type {Map<Expression,Map<Actions,Returns>>} */
    intersections: Map<Expression, Map<Actions, Returns>>;
    /** @type {Map<Actions,"r"|"c"|null>} */
    preferred: Map<Actions, "r" | "c" | null>;
    empty: Actions;
    end: Actions;
    /**
     * @param {import("./types.js").Lean} lean
     * @param {(left:Proofs,right:Proofs)=>Proofs} product
     * @param {(choices:Proofs[])=>Proofs} union
     * @param {()=>void} charge
     */
    constructor(lean: import("./types.js").Lean, product: (left: Proofs, right: Proofs) => Proofs, union: (choices: Proofs[]) => Proofs, charge: () => void);
    /** @param {boolean} end @param {Map<string,Actions>} edges */
    intern(end: boolean, edges: Map<string, Actions>): Actions;
    /** @param {Action} action */
    key(action: Action): string;
    /** @param {Actions} left @param {Actions} right */
    union(left: Actions, right: Actions): Actions;
    /** @param {Actions} left @param {Actions} right */
    concatenate(left: Actions, right: Actions): Actions;
    /** @param {Expression} root */
    language(root: Expression): Actions;
    /**
     * Keep each ending path. At a shared prefix a lean keeps its preferred
     * action kind when both kinds follow. Distinct identities of that kind
     * retain their own branches.
     * @param {Actions} state @param {Action} action
     */
    advance(state: Actions, action: Action): Actions | undefined;
    /**
     * Read one proof expression against the winning action language. Each
     * result groups only the proofs that reach the same suffix state.
     * @param {Expression} root @param {Actions} start
     */
    supported(root: Expression, start: Actions): Returns;
    /** @param {Expression[]} entries */
    winners(entries: Expression[]): Map<Expression, import("./rank.js").WinningProofs>;
}
