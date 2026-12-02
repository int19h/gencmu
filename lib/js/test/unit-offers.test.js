import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {Loader50} from "../src/format50/loader.js";
import {unitSelector, matchesUnit, possibleUnitOffers} from "../src/format50/unit-selectors.js";
import {Bag, BARE, valued} from "../src/format50/bag.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/unit-offers.json", import.meta.url)));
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
  const names = ["one", "two", "three"];
  const source = ["```jbogenbau","%stage main","%ambiguity-resolution lazy","%unit V = j","%unit W = j",
    '%rule j "b" → {K2, P, K3}', '%rule text "a"', ...row.tests.map((term,i) => "%rule " + names[i] + " " + term), "```"].join("\n");
  const reader = new Loader50(path => path === "p.md" ? source : resource(path));
  const supplied = new Loader50(resource);
  supplied.supplyDom("p.md", JSON.stringify(reader.documentDom("p.md", [], true)));
  for (const loader of [reader,supplied]) {
    const pipeline = loader.pipeline("p.md"), stage = pipeline.stages[0], tree = stage.tree;
    stage.tree = function(root, data, context) {
      const predicates = row.tests.map((_,i) => {
        const symbol = context.lowered.byLhs.get(names[i])[0].rhs[0];
        const selector = unitSelector(symbol.name, symbol.test);
        assert.ok(selector);
        return {selector, bit:1n << BigInt(i)};
      });
      const actual = new Set();
      for (const family of ["V","W","X"]) for (const key of ["K2","K3"]) {
        for (const p of [true,false]) for (const k3 of [true,false]) for (const written of [true,false]) {
          for (const value of [undefined,BARE,"a","b","else",5]) {
            const bag = Bag.from([["K2",BARE], ...k3 || key === "K3" ? [["K3",BARE]] : [],
              ...p ? [["P",BARE]] : [], ...value === undefined ? [] : [["value",value === BARE ? BARE : valued(value)]]]);
            let mask = 0;
            for (const {selector,bit} of predicates) if (matchesUnit(selector,family,key,written,bag)) mask |= Number(bit);
            actual.add(mask);
          }
        }
      }
      assert.deepEqual([...actual].sort((a,b) => a-b),row.masks);
      for (const order of [predicates, [...predicates].reverse()]) {
        const masks = [...possibleUnitOffers(order, () => {})].map(Number).sort((a,b) => a-b);
        assert.deepEqual(masks,row.masks);
      }
      const limit = new Error("offer limit");
      assert.throws(() => possibleUnitOffers(predicates, () => {throw limit;}), error => error === limit);
      return tree.call(this,root,data,context);
    };
    for (let warm = 0; warm < 2; warm++) assert.ok(pipeline.parse("a").ok);
  }
});
