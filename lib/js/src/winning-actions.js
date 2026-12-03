// The action language shares equal suffixes. The proof expressions retain
// the edges that produce those actions, including invisible differences.

/** @typedef {import("./rank.js").WinningProofs} Proofs */
/** @typedef {{key:string,kind:"read"|"close"}} Action */
/** @typedef {{kind:"atom",proof:Proofs,action:Action|null} | {kind:"product",left:Expression,right:Expression} | {kind:"choice",arms:Expression[]}} Expression */
/** @typedef {{id:number,end:boolean,edges:Map<string,Actions>}} Actions */
/** @typedef {Map<Actions,Proofs>} Returns */

export class WinningActions {
  /**
   * @param {import("./types.js").Lean} lean
   * @param {(left:Proofs,right:Proofs)=>Proofs} product
   * @param {(choices:Proofs[])=>Proofs} union
   * @param {()=>void} charge
   */
  constructor(lean,product,union,charge) {
    this.lean = lean;
    this.productProofs = product;
    this.unionProofs = union;
    this.charge = charge;
    /** @type {Map<string,Actions>} */
    this.states = new Map();
    /** @type {Map<string,Actions>} */
    this.unions = new Map();
    /** @type {Map<Actions,Map<Actions,Actions>>} */
    this.products = new Map();
    /** @type {Map<Expression,Actions>} */
    this.languages = new Map();
    /** @type {Map<Expression,Map<Actions,Returns>>} */
    this.intersections = new Map();
    /** @type {Map<Actions,"r"|"c"|null>} */
    this.preferred = new Map();
    this.empty = this.intern(false,new Map());
    this.end = this.intern(true,new Map());
  }

  /** @param {boolean} end @param {Map<string,Actions>} edges */
  intern(end,edges) {
    const key = JSON.stringify([end,[...edges].sort((a,b) => a[0] < b[0] ? -1 : 1).map(([action,next]) => [action,next.id])]);
    let found = this.states.get(key);
    if (!found) {
      this.charge();
      this.states.set(key,found = {id:this.states.size,end,edges});
    }
    return found;
  }

  /** @param {Action} action */
  key(action) {
    return (action.kind === "read" ? "r" : "c") + action.key;
  }

  /** @param {Actions} left @param {Actions} right */
  union(left,right) {
    /** @param {Actions} a @param {Actions} b */
    const key = (a,b) => a.id < b.id ? a.id + "/" + b.id : b.id + "/" + a.id;
    /** @param {Actions} a @param {Actions} b */
    const known = (a,b) => a === b || b === this.empty ? a : a === this.empty ? b : this.unions.get(key(a,b));
    const stack = [{left,right}];
    while (stack.length) {
      const {left:a,right:b} = /** @type {{left:Actions,right:Actions}} */ (stack.at(-1));
      if (known(a,b)) {stack.pop();continue;}
      this.charge();
      const edges = new Map(a.edges);
      let pending = false;
      for (const [symbol,there] of b.edges) {
        this.charge();
        const here = a.edges.get(symbol);
        if (!here) {edges.set(symbol,there);continue;}
        const next = known(here,there);
        if (next) edges.set(symbol,next);
        else {stack.push({left:here,right:there});pending = true;break;}
      }
      if (!pending) this.unions.set(key(a,b),this.intern(a.end || b.end,edges));
    }
    return /** @type {Actions} */ (known(left,right));
  }

  /** @param {Actions} left @param {Actions} right */
  concatenate(left,right) {
    /** @param {Actions} a */
    const known = a => a === this.end ? right : a === this.empty || right === this.end ? a : this.products.get(right)?.get(a);
    const stack = [left];
    while (stack.length) {
      const at = /** @type {Actions} */ (stack.at(-1));
      if (known(at)) {stack.pop();continue;}
      this.charge();
      const next = [...at.edges.values()].find(tail => !known(tail));
      if (next) {stack.push(next);continue;}
      const edges = new Map([...at.edges].map(([symbol,tail]) => {
        this.charge();
        return [symbol,/** @type {Actions} */ (known(tail))];
      }));
      const result = this.intern(false,edges);
      let prefixes = this.products.get(right);
      if (!prefixes) this.products.set(right,prefixes = new Map());
      prefixes.set(at,at.end ? this.union(right,result) : result);
    }
    return /** @type {Actions} */ (known(left));
  }

  /** @param {Expression} root */
  language(root) {
    const stack = [root];
    while (stack.length) {
      const at = /** @type {Expression} */ (stack.at(-1));
      if (this.languages.has(at)) {stack.pop();continue;}
      this.charge();
      if (at.kind === "atom") {
        this.languages.set(at,at.action ? this.intern(false,new Map([[this.key(at.action),this.end]])) : this.end);
      } else {
        const parts = at.kind === "choice" ? at.arms : [at.left,at.right];
        const next = parts.find(part => !this.languages.has(part));
        if (next) {stack.push(next);continue;}
        const languages = parts.map(part => /** @type {Actions} */ (this.languages.get(part)));
        const result = at.kind === "choice" ? languages.reduce((a,b) => this.union(a,b),this.empty)
          : this.concatenate(languages[0],languages[1]);
        this.languages.set(at,result);
      }
    }
    return /** @type {Actions} */ (this.languages.get(root));
  }

  /**
   * Keep each ending path. At a shared prefix a lean keeps its preferred
   * action kind when both kinds follow. Distinct identities of that kind
   * retain their own branches.
   * @param {Actions} state @param {Action} action
   */
  advance(state,action) {
    const symbol = this.key(action);
    if (!this.preferred.has(state)) {
      const kind = this.lean === "lazy" ? "c" : this.lean === "greedy" ? "r" : null;
      this.preferred.set(state,kind && [...state.edges.keys()].some(key => key[0] === kind) ? kind : null);
    }
    const wanted = this.preferred.get(state);
    return wanted && symbol[0] !== wanted ? undefined : state.edges.get(symbol);
  }

  /**
   * Read one proof expression against the winning action language. Each
   * result groups only the proofs that reach the same suffix state.
   * @param {Expression} root @param {Actions} start
   */
  supported(root,start) {
    /** @param {Expression} expr @param {Actions} state */
    const known = (expr,state) => this.intersections.get(expr)?.get(state);
    /** @param {Expression} expr @param {Actions} state @param {Returns} result */
    const store = (expr,state,result) => {
      let starts = this.intersections.get(expr);
      if (!starts) this.intersections.set(expr,starts = new Map());
      starts.set(state,result);
    };
    const stack = [{expr:root,state:start}];
    while (stack.length) {
      const {expr,state} = /** @type {{expr:Expression,state:Actions}} */ (stack.at(-1));
      if (known(expr,state)) {stack.pop();continue;}
      this.charge();
      if (expr.kind === "atom") {
        const end = expr.action ? this.advance(state,expr.action) : state;
        store(expr,state,end ? new Map([[end,expr.proof]]) : new Map());
        continue;
      }
      const arms = expr.kind === "choice" ? expr.arms : [expr.left];
      const unprepared = arms.find(arm => !known(arm,state));
      if (unprepared) {stack.push({expr:unprepared,state});continue;}
      /** @type {Map<Actions,Proofs[]>} */
      const found = new Map();
      const append = (/** @type {Actions} */ end,/** @type {Proofs} */ proof) => {
        this.charge();
        let choices = found.get(end);
        if (!choices) found.set(end,choices = []);
        choices.push(proof);
      };
      if (expr.kind === "choice") {
        for (const arm of arms) for (const [end,proof] of /** @type {Returns} */ (known(arm,state))) append(end,proof);
      } else {
        const before = /** @type {Returns} */ (known(expr.left,state));
        const next = [...before.keys()].find(at => !known(expr.right,at));
        if (next) {stack.push({expr:expr.right,state:next});continue;}
        for (const [at,prefix] of before) for (const [end,suffix] of /** @type {Returns} */ (known(expr.right,at))) {
          append(end,this.productProofs(prefix,suffix));
        }
      }
      store(expr,state,new Map([...found].map(([end,proofs]) => [end,this.unionProofs(proofs)])));
    }
    return /** @type {Returns} */ (known(root,start));
  }

  /** @param {Expression[]} entries */
  winners(entries) {
    const start = entries.reduce((before,entry) => this.union(before,this.language(entry)),this.empty);
    /** @type {Map<Expression,Proofs>} */
    const result = new Map();
    for (const entry of entries) {
      const choices = [...this.supported(entry,start)].filter(([state]) => state.end).map(([,proof]) => proof);
      if (choices.length) result.set(entry,this.unionProofs(choices));
    }
    return result;
  }
}
