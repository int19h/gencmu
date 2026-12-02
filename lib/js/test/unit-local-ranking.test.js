import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {recognizeTrial50} from "../src/earley.js";
import {Loader50} from "../src/format50/loader.js";
import {Ranker, internals} from "../src/rank.js";
import {RankedAdmission} from "../src/ranked-admission.js";
import {restorationForest} from "../src/restoration-forest.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/unit-local-ranking.json", import.meta.url)));
const resources = new Map();
function resource(path) {
  if (!resources.has(path)) {
    const file = path.replace("unicode-names-reference.txt", "unicode-names.txt");
    try { resources.set(path, readFileSync(new URL("../" + file, import.meta.url), "utf8")); }
    catch (error) {
      if (error.code !== "ENOENT") throw error;
      resources.set(path, undefined);
    }
  }
  return resources.get(path);
}

for (const row of rows) test(row.id, () => {
  const input = row.start ? "xab" : "ab";
  const lines = ["%stage main", "%ambiguity-resolution lazy", ...row.lines, "%rule text " + [...input].map(c => JSON.stringify(c)).join(" ")];
  const source = ["```jbogenbau", ...lines, "```"].join("\n");
  const reader = new Loader50(path => path === "p.md" ? source : resource(path));
  const supplied = new Loader50(resource);
  supplied.supplyDom("p.md", JSON.stringify(reader.documentDom("p.md", [], true)));
  for (const loader of [reader, supplied]) {
    const pipeline = loader.pipeline("p.md"), stage = pipeline.stages[0];
    const tree = stage.tree;
    stage.tree = function(root, data, context) {
      const chart = recognizeTrial50(context, "i", row.start, input.length, null);
      const roots = chart.sets.flatMap(set => set.items.filter(item => item.complete && item.origin === row.start &&
        item.production.lhs === row.target && (!row.onlyQ || item.boundary.end === 0n)));
      const {steps,lean} = data.grammar.unitOrders50.get("W");
      for (const [index,expected] of row.winners.entries()) {
        const ranker = new Ranker(context.tokens, steps, lean);
        ranker.restorationForest = restorationForest(chart);
        const view = ranker.restorationForest?.chart ?? chart;
        if (context.lowered.ranked.groups.length) ranker.admission = new RankedAdmission(view, context.lowered.ranked);
        const names = [];
        const machine = context.boundaries;
        const resolution = {machine, left:0n, right:gap => index && gap === row.start + 1 ? machine.names.get("b") ?? 0n : 0n,
          physical:at => at === row.start + 1 ? machine.names.get("B") ?? 0n : 0n, scan:edge => machine.names.get(edge.terminal) ?? 0n, charge:() => {}};
        if (roots.length && ranker.rank(roots, resolution)) ranker.visitWinningProofs(proof => {
          names.push(...[...internals.actions(proof)].filter(a => a.kind === "close")
            .map(a => a.item.production.lhs).filter(name => ["p", "q", "z", "x"].includes(name)));
        }, resolution.charge);
        assert.deepEqual(names.sort(), expected);
        if (row.masks) {
          const kept = new Set();
          for (const contexts of ranker.admission.qualified.values()) for (const peers of contexts.values()) {
            for (const peer of peers) kept.add(peer.option);
          }
          assert.deepEqual([...kept].sort(), row.masks[index]);
        }
      }
      return tree.call(this, root, data, context);
    };
    assert.ok(pipeline.parse(input).ok);
  }
});

for (const [order,expected] of [["lazy","ambiguous"], ["fewest #·p, lazy","q"]]) test("R1 ordinary choice with " + order, () => {
  const source = ["```jbogenbau","%stage main","%ambiguity-resolution " + order,"%rule text body b",
    "%rule body p ≻ q",'%rule p "a"',"%conditions $.followed-by(b)",'%rule q "a"','%rule b "b"',"```"].join("\n");
  const result = new Loader50(path => path === "p.md" ? source : resource(path)).pipeline("p.md").parse("ab");
  const observed = result.ok ? result.stages[0].root.children[0].children[0].rule : result.error.kind;
  assert.equal(observed, expected);
});
