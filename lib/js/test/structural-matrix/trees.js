import assert from "node:assert/strict";
import { PatternMachine } from "../../src/patterns.js";
import { TreeIdentities } from "../../src/tree-identities.js";
import { atom, leaf, reference, rule, step } from "./oracle.js";

function written(pattern) {
  if (pattern.down) return { path: "descendant", pattern: written(pattern.down) };
  if (pattern.step) return { step: pattern.step, left: written(pattern.left), right: written(pattern.right) };
  for (const op of ["union", "intersection", "difference"]) {
    if (pattern[op]) return { [op]: pattern[op].map(written) };
  }
  return {
    name: pattern.name, exact: true,
    ...(pattern.children && { children: pattern.children.map(child => ({ child: written(child) })) }),
  };
}

function append(machine, node) {
  if (node.terminal !== undefined) {
    const token = { terminal: "A", value: node.terminal, tags: new Set() };
    return machine.node(null, machine.empty, token);
  }
  let children = machine.empty;
  for (const child of node.children) children = machine.concat(children, append(machine, child));
  return machine.node(node.name, children);
}

export function finiteTrees() {
  const f = atom("f");
  const b = atom("b");
  const t = atom("t");
  const direct = step(f, b);
  const below = step(f, b, "below");
  const down = pattern => ({ down: pattern });
  const patterns = [
    direct, below, down(direct), down(below), down(atom("f", [direct, t])),
    down(step(atom("f", [b, t]), b)), down(step(step(t, f), b)),
    { difference: [down(below), down(direct)] },
  ];
  const machine = new PatternMachine(patterns.map(written));
  const oracle = reference();
  const a = leaf("a");
  const B = rule("b", [a]);
  const T = rule("t", [a]);
  const empty = rule("e");
  const pool = [B, T, empty, rule("f", [B]), rule("f", [B, T]), rule("f", [empty, B]), rule("t", [B])];
  let count = 0;
  for (const name of ["f", "t", "b"]) for (const [left, first] of pool.entries()) for (const [right, second] of pool.entries()) {
    const source = rule(name, [first, second]);
    const visible = stripEmpty(source);
    const state = append(machine, source);
    for (const [index, pattern] of patterns.entries()) {
      assert.equal(machine.matches(state, written(pattern)), oracle.matches(pattern, visible),
        ["review/R1/proofs", name, left, right, index].join("/"));
      count++;
    }
  }

  const shared = append(machine, B);
  const fParent = machine.node("f", shared);
  const tParent = machine.node("t", shared);
  const other = rule("t", [B]);
  const selected = rule("b", [rule("f", [B]), other]);
  assert.equal(machine.matches(shared, written(direct)), false, "shared child starts at a fresh walk root");
  assert.equal(machine.matches(fParent, written(down(direct))), true);
  assert.equal(machine.matches(tParent, written(down(direct))), false);
  for (const [first, second, tree] of [[fParent, tParent, selected], [tParent, fParent, rule("b", selected.children.toReversed())]]) {
    const combined = machine.node("b", machine.concat(first, second));
    assert.equal(machine.matches(combined, written(down(direct))), oracle.matches(down(direct), tree));
  }
  return count;
}

function stripEmpty(node) {
  const children = node.children.map(stripEmpty).filter(child => child.terminal !== undefined || child.children.length);
  return { ...node, children };
}

export function contextCosts() {
  const rows = [];
  const name = name => ({ name, exact: true });
  for (const size of [1, 2, 3, 4, 6]) {
    const steps = Array.from({ length: size }, (_, i) => ({ step: "below", left: name("f" + i), right: name("b") }));
    for (const mode of ["independent", "joined", "mixed"]) {
      const patterns = mode === "independent" ? steps : [{ union: mode === "joined" ? steps :
        steps.flatMap(pattern => [pattern, { ...pattern, step: "child" }]) }];
      const machine = new PatternMachine(patterns);
      const counts = machine.predicates.map(predicate => predicate.contexts.length);
      rows.push({ id: "review/R2/cost-rows/" + size + "/" + mode,
        total: counts.reduce((sum, count) => sum + count, 0), largest: counts.reduce((largest, count) => Math.max(largest, count), 0) });
    }
  }

  const match = { path: "descendant", pattern: { step: "child", left: { name: "s" }, right: { name: "s" } } };
  for (const projected of [false, true]) {
    const machine = new PatternMachine([match], projected ? [[name("unused")]] : []);
    let state = machine.node(null, machine.empty, { terminal: "A", value: "a", tags: new Set() });
    for (let depth = 1; depth <= 256; depth++) {
      state = machine.node("s", state);
      if (![1, 2, 3, 4, 8, 32, 128, 256].includes(depth)) continue;
      assert.equal(machine.matches(state, match), depth > 1);
      rows.push({ id: "review/R1/work/wrapper/" + projected + "/" + depth,
        states: machine.states.length, transitions: machine.transitions.size });
    }
  }
  return rows;
}

export function quoteContexts() {
  const mask = { difference: [atom("aside"), step(atom("quote"), atom("aside"), "below")] };
  const machine = new PatternMachine([], [[written(mask)]]);
  const identities = machine.trees = new TreeIdentities();
  const token = machine.node(null, machine.empty, { terminal: "a", value: "a", tags: new Set() },
    undefined, undefined, identities.written("a", "a"));
  const aside = machine.node("aside", token, null, undefined, undefined, true);
  const oracle = reference();
  const source = rule("aside", [leaf("a")]);
  for (const [name, state, tree] of [
    ["aside", aside, source],
    ["r", machine.node("r", aside, null, undefined, undefined, true), rule("r", [source])],
  ]) {
    const projection = machine.projections[0].machine;
    const actual = machine.states[state].projections[0].map(row => row.present ? identities.semantic(projection.states[row.state].identity) : null);
    const semantic = node => node.terminal !== undefined ? ["Written", node.terminal, node.terminal] :
      ["Rule", node.name, node.children.map(semantic)];
    const expected = [[], [rule("quote")]].map(ancestors => {
      const retained = oracle.subtract(tree, mask, ancestors);
      return retained ? JSON.stringify(semantic(retained)) : null;
    });
    assert.deepEqual(actual, expected, name);
  }
}
