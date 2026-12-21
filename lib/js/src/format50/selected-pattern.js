// Supply a resolved pattern with the facts of one selected occurrence.
import { GencmuError } from "../errors.js";
import { PatternMachine } from "../patterns.js";
import { rawObservations } from "../earley.js";

/**
 * @internal
 * @param {any} occurrence
 * @param {any} pattern
 * @param {any} context
 * @param {boolean} working
 */
export function selectedPatternMatches50(occurrence, pattern, context, working) {
  const machine = new PatternMachine([pattern]);
  // A rule node and a leaf each keep the proof of the chart that made it.
  const root = occurrence.derivation ?? occurrence.leafProof;
  const made = occurrence.reading?.made;
  /** @type {Map<any,{node:number, sequence:number}>} */
  const states = new Map();
  // The public children of a compound flatten its helpers. Its pattern
  // sees the original production slots, which can include ranked seals.
  const range = occurrence.patternRange;
  /** @type {{proof: any, sealed: boolean}[]} */
  const pieces = [];
  if (range) {
    const { node, from, to } = range;
    for (let index = from; index < to; index++) {
      pieces.push({ proof: node.children[index], sealed: !!node.production.rhs[index].slot });
    }
  } else if (!root) {
    for (const child of occurrence.children) pieces.push({ proof: child.derivation ?? child.leafProof ?? child, sealed: false });
  }
  /** @type {[any,boolean][]} */
  const pending = root ? [[root,false]] : pieces.filter(piece => !piece.sealed).map(piece => [piece.proof,false]);
  const leafFields = new Map([[root, occurrence]]);
  for (const child of occurrence.children) leafFields.set(child.derivation ?? child.leafProof ?? child, child);
  while (pending.length) {
    const [proof, reduce] = /** @type {[any,boolean]} */ (pending.pop());
    if (states.has(proof)) continue;
    const production = proof.production;
    const node = leafFields.get(proof) ?? made?.get(proof);
    if (proof.read || production?.helper && production.elided && !proof.children.length || !production && node?.terminal != null) {
      const index = proof.read?.token ?? node?.token;
      const omitted = index === undefined;
      const terminal = proof.read?.terminal ?? production?.elided ?? node?.terminal;
      const tags = omitted ? new Set([terminal,"_Elided"]) : context.tokens[index].tags;
      const value = omitted ? production?.elidedValue ?? node?.value ?? "" : node?.bag().value("value") ?? context.tokens[index].value;
      const state = !omitted && context.synthetic?.[index] && !rawObservations(context)
        ? machine.empty : machine.node(null,machine.empty,{terminal,value,tags});
      states.set(proof,{node:state,sequence:state});
      continue;
    }
    const children = proof.children;
    const erased = production?.erased && (proof !== root || !working);
    if (!reduce && !erased) {
      pending.push([proof,true]);
      for (let index = children.length - 1; index >= 0; index--) {
        if (!production?.rhs[index]?.slot) pending.push([children[index],false]);
      }
      continue;
    }
    let prefix = erased ? machine.seal : machine.empty;
    if (!erased) for (let index = 0; index < children.length; index++) {
      const sequence = production?.rhs[index]?.slot ? machine.seal : states.get(children[index])?.sequence ?? machine.empty;
      prefix = machine.concat(prefix,sequence);
    }
    const helper = production?.helper;
    const named = !helper || node?.kind === "compound";
    // The matcher asks for a field after the local name or terminal matches.
    const fields = node && {
      has: (/** @type {string} */ key) => node.bag().has(key),
      value: () => node.bag().value("value"),
    };
    const state = named || proof === root ? machine.node(helper ? null : production?.lhs ?? node?.rule ?? null,prefix,null,undefined,undefined,fields) : prefix;
    states.set(proof,{node:state,sequence:helper ? prefix : state});
  }
  if (root) {
    const result = states.get(root);
    if (result === undefined) throw new GencmuError("grammar","a selected pattern has no captured occurrence");
    return machine.matches(result.node,pattern);
  }
  // A compound is an anonymous root over its captured pieces.
  let prefix = machine.empty;
  for (const { proof, sealed } of pieces) {
    prefix = machine.concat(prefix, sealed ? machine.seal : states.get(proof)?.sequence ?? machine.empty);
  }
  return machine.matches(machine.node(null,prefix),pattern);
}
