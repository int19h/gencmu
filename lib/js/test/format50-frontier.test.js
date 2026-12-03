import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Ranker} from "../src/rank.js";
import {Loader50} from "../src/format50/loader.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/diagnostic-frontier.json", import.meta.url)));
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
  const text = ["```jbogenbau", "%stage main", "%ambiguity-resolution lazy", ...row.lines, "```"].join("\n");
  const source = new Loader50(name => name === path ? text : resource(name));
  const supplied = new Loader50(resource);
  supplied.supplyDom(path, JSON.stringify(source.documentDom(path, [], true)));
  for (const loader of [source, supplied]) {
    const pipeline = loader.pipeline(path);
    const trials = [];
    const stage = pipeline.stages[0], read = stage.readDiagnosticTrial;
    stage.readDiagnosticTrial = function(data, target, site) {
      trials.push(target);
      return read.call(this, data, target, site);
    };
    for (let visit = 0; visit < 2; visit++) {
      trials.length = 0;
      const tokens = row.tags && [...row.input].map((text,index) => ({
        text,props:Object.fromEntries(row.tags[index].map(key => [key,true])),
        span:[index,index + 1],source:[index,index + 1],
      }));
      let result, traversals = 0;
      const traverse = Ranker.prototype.traverse;
      if (row.maxTraversals !== undefined) Ranker.prototype.traverse = function(...args) {
        traversals++;
        return traverse.apply(this,args);
      };
      try {
        result = pipeline.parse(row.input,{tokens});
      } finally {
        Ranker.prototype.traverse = traverse;
      }
      if (row.maxTraversals !== undefined) assert.ok(traversals <= row.maxTraversals,`${traversals} traversals`);
      assert.equal(result.ok, row.ok, result.error?.message);
      if (!row.ok) assert.equal(result.error.kind, row.errorKind ?? "rejected");
      assert.deepEqual(trials, row.trials);
      if (row.messages) assert.deepEqual(result.error.errors.map(d => d.message), row.messages);
      assert.deepEqual((result.error?.errors ?? []).map(d => [d.code, ...d.span]), row.diagnostics);
    }
  }
});
