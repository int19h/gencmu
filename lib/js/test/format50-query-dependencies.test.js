import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {Loader50} from "../src/format50/loader.js";
import {queryDependencies} from "../src/query-dependencies.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/query-dependencies.json", import.meta.url)));
const resources = new Map();
function resource(path) {
  if (!resources.has(path)) {
    const file = path.replace("unicode-names-reference.txt", "unicode-names.txt");
    try {
      resources.set(path, readFileSync(new URL("../" + file, import.meta.url), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      resources.set(path, undefined);
    }
  }
  return resources.get(path);
}

for (const row of rows) test(row.id, () => {
  const path = "main.md";
  const source = ["```jbogenbau", "%stage main", "%ambiguity-resolution lazy", ...row.lines, "```"].join("\n");
  const reader = new Loader50(name => name === path ? source : resource(name));
  const supplied = new Loader50(resource);
  supplied.supplyDom(path, JSON.stringify(reader.documentDom(path, [], true)));
  for (const loader of [reader, supplied]) {
    const pipeline = loader.pipeline(path);
    const stage = pipeline.stages[0], tree = stage.tree;
    let walked = false;
    stage.tree = function(root, data, context) {
      const before = data.grammar.instances.slice();
      const {request} = queryDependencies(context.lowered);
      for (const name of row.marked) assert.ok(request.has(name), name);
      for (const name of row.independent) assert.ok(!request.has(name), name);
      assert.deepEqual(data.grammar.instances, before);
      walked = true;
      return tree.call(this, root, data, context);
    };
    const result = pipeline.parse(row.input, {tokens: [...row.input].map((text,i) =>
      ({text, props: {A:true}, source:[i,i+1], span:[i,i+1]}))});
    assert.equal(result.ok, true, result.error?.message);
    assert.ok(walked);
  }
});

test("a new instance supplies a query edge to existing callers", () => {
  const rule = (lhs, rhs, condition) => ({lhs, rhs: rhs.map(name => ({name})), conditions: [{condition}]});
  const clause = {method:"parse", args:[{body:{ref:"bound"}}]};
  const lowered = {byLhs:new Map([["site", []]]), productions:[rule("caller", ["site"]), rule("site", [], clause)], queryTargets:new Map()};
  const table = queryDependencies(lowered);
  assert.ok(table.request.has("caller"));
  assert.ok(!table.carried.has("caller"));
  lowered.productions.push(rule("instance", [], {method:"error-free", args:[]}));
  lowered.queryTargets.set('{"ref":"bound"}', "instance");
  assert.equal(queryDependencies(lowered), table);
  assert.ok(table.carried.has("caller"));
});
