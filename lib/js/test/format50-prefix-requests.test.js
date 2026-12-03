import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {Loader50} from "../src/format50/loader.js";
import {audit,formatAudit} from "../src/diagnostics.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/prefix-requests.json", import.meta.url)));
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
  const source = ["```jbogenbau","%stage main","%ambiguity-resolution lazy",...row.lines,"```"].join("\n");
  const written = new Loader50(path => path === "p.md" ? source : resource(path));
  const supplied = new Loader50(resource);
  supplied.supplyDom("p.md", JSON.stringify(written.documentDom("p.md", [], true)));
  for (const loader of [written,supplied]) {
    const pipeline = loader.pipeline("p.md");
    if (row.audit) {
      const report = audit(pipeline);
      const note = report[0].notes50.find(note => note.kind === "unreachable-wait");
      assert.deepEqual([note?.rule,note?.target,note?.waiting],["text","s","unused"]);
      assert.match(formatAudit(report),/s cannot call unused in the test of text/);
    }
    for (let visit = 0; visit < 2; visit++) for (const run of row.runs) {
      const tokens = [...run.input].map((text, index) => ({
        text, props:{...(/[a-z]/.test(text) && {[text.toUpperCase()]:true}),...(run.both && text === "b" && {C:true})},
        span:[index,index+1], source:[index,index+1],
      }));
      const result = pipeline.parse(run.input,{tokens,features:run.features});
      if (run.warnings) assert.deepEqual(result.warnings.map(warning => warning.message), run.warnings);
      assert.equal(result.ok ? "ok" : result.error.kind,run.result,result.error?.message);
      if (run.detail) assert.ok(result.error?.message.includes(run.detail),result.error?.message);
      if (run.matches) {
        const pending = [result.stages[0].root], matched = [];
        for (const node of pending) {
          if (node.rule && node.bag().has("Match")) matched.push(node.rule);
          pending.push(...node.children);
        }
        assert.deepEqual(matched,run.matches);
      }
      if (run.publishedMatch !== undefined) {
        assert.equal(result.stages[0].output[0].props.has("Match"),run.publishedMatch);
      }
      if (run.route) {
        const pending = [result.stages[0].root], names = new Set();
        for (const node of pending) { names.add(node.rule); pending.push(...node.children); }
        assert.ok(names.has(run.route), [...names].filter(Boolean).join(", "));
      }
    }
  }
});
