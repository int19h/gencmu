import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {Loader50} from "../src/format50/loader.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/unit-selection.json", import.meta.url)));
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

function units(root) {
  if (root.family && root.kind === "token") return [root];
  return root.children.flatMap(units);
}

for (const row of rows) test(row.id, () => {
  const order = row.lines.some(line => line.startsWith("%ambiguity-resolution")) ? [] : ["%ambiguity-resolution lazy"];
  const source = ["```jbogenbau", "%stage main", ...order, ...row.lines, "```"].join("\n");
  const written = new Loader50(path => path === "p.md" ? source : resource(path));
  const supplied = new Loader50(resource);
  supplied.supplyDom("p.md", JSON.stringify(written.documentDom("p.md", [], true)));
  for (const loader of [written,supplied]) {
    const pipeline = loader.pipeline("p.md");
    for (let visit = 0; visit < 2; visit++) for (const run of row.runs) {
      const physical = run.tags ?? [...run.input].map(text => /[a-z]/.test(text) ? [text.toUpperCase()] : []);
      const tokens = [...run.input].map((text, index) => ({
        text, props:Object.fromEntries(physical[index].map(key => [key,true])),
        span:[index,index+1], source:[index,index+1],
      }));
      const result = pipeline.parse(run.input, {tokens, features:run.features});
      assert.equal(result.ok ? "ok" : result.error.kind, run.result, result.error?.message);
      if (run.warnings) assert.deepEqual(result.warnings.map(warning => warning.message),run.warnings);
      if (!run.detail) continue;
      if (!result.ok) {
        const messages = [result.error.message,...(result.error.errors ?? []).map(error => error.message)];
        assert.ok(messages.some(message => message.includes(run.detail)), messages.join("\n"));
        continue;
      }
      const leaves = units(result.stages[0].root);
      assert.equal(leaves.length, 1);
      const [leaf] = leaves;
      assert.equal(leaf.terminal, run.detail);
      if (row.id === "U2" || row.id.startsWith("U3")) {
        assert.deepEqual(leaf.span,[0,2]);
        assert.equal(leaf.bag().value("value"),"ab");
      }
      if (row.id === "C4") {
        assert.deepEqual(leaf.span,[0,1]);
        assert.deepEqual(leaf.advance,[0,2]);
      }
      if (row.id === "C5") {
        const pending = [result.stages[0].root];
        for (const node of pending) pending.push(...node.children);
        const omitted = pending.filter(node => node.kind === "elided");
        assert.deepEqual(omitted.map(node => [node.family,node.terminal,node.span]),[["W","K",[1,1]]]);
        assert.deepEqual(leaf.span,[0,1]);
      }
      if (row.id === "C7") assert.equal(units(leaf.producer)[0].family, "Inner");
      if (row.id === "Caller names in late bags") assert.equal(leaf.bag().value("side"),9);
    }
  }
});
