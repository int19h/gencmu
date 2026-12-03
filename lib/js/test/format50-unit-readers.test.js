// The same written grammar binds its readers from source and serialized DOM.
// These fixtures stop at load except where an order needs specialization.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Loader50 } from "../src/format50/loader.js";
import { withPhases, failedPhase } from "./oracle.js";

const fixtures = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/unit-readers.json", import.meta.url), "utf8"));
const resources = new Map();
function readResource(path) {
  if (!resources.has(path)) {
    let text;
    try {
      text = readFileSync(new URL("../" + path.replace("unicode-names-reference.txt", "unicode-names.txt"), import.meta.url), "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    resources.set(path, text);
  }
  return resources.get(path);
}
const fence = lines => ["```jbogenbau", "%stage main", "%ambiguity-resolution lazy", ...lines, "```"].join("\n");

for (const fixture of fixtures) test(fixture.id, () => {
  const source = fence(fixture.lines);
  const sources = new Map([["p.md", source]]);
  for (const [path, lines] of Object.entries(fixture.documents ?? {})) {
    sources.set(path, ["```jbogenbau", ...lines, "```"].join("\n"));
  }
  const loader = new Loader50(path => sources.get(path) ?? readResource(path));
  const inspect = reader => {
    try {
      const pipeline = reader.pipeline("p.md");
      if (fixture.phase === "specialization") {
        for (let visit = 0; visit < 2; visit++) {
          const { value, events } = withPhases(() => pipeline.parse("a"));
          assert.equal(failedPhase(events), fixture.phase);
          assert.match(value.error.message, new RegExp(`p\\.md:${fixture.line}:${fixture.column ?? "\\d+"}:`));
          assert.ok(value.error.message.includes(fixture.error), value.error.message);
        }
      } else {
        assert.equal(fixture.error, undefined, "expected a load error");
        if (fixture.ordinary) assert.equal(pipeline.parse(fixture.ordinary).ok, true);
      }
    } catch (error) {
      if (error.kind !== "grammar") throw error;
      assert.equal(fixture.phase, undefined, "specialization failed at load");
      assert.equal(error.description, fixture.error);
      assert.equal(error.where.line, fixture.line);
      if (fixture.column) assert.equal(error.where.column, fixture.column);
    }
  };
  inspect(loader);
  let dom;
  try { dom = loader.documentDom("p.md", [], true); }
  catch (error) {
    assert.ok(fixture.error && error.kind === "grammar");
    return;
  }
  const supplied = new Loader50(readResource);
  supplied.supplyDom("p.md", JSON.stringify(dom));
  for (const path of Object.keys(fixture.documents ?? {})) {
    supplied.supplyDom(path, JSON.stringify(loader.documentDom(path, [], true)));
  }
  inspect(supplied);
});

test("unit and rule targets retain their forms and source positions", () => {
  const lines = ["%unit W = i", "%order greedy", "%default", '%rule i "a"', "%diagnose text",
    '%rule text "a"', "%conditions $.live-prefix(i, $), $.caller-takes($)"];
  const loader = new Loader50(readResource);
  const dom = loader.readDocument(fence(lines), "p.md").dom;
  assert.deepEqual(dom.directives.slice(2), [
    { name: "unit", family: "W", target: { rule: "i", at: [4, 11] }, at: [4, 1] },
    { name: "order", steps: [{ step: "greedy", at: [5, 8] }], at: [5, 1] },
    { name: "default", at: [6, 1] },
  ]);
  assert.deepEqual(dom.rules[0].diagnose, { target: { rule: "text", at: [8, 11] }, at: [8, 1] });
  const [prefix, returned] = dom.rules[1].conditions;
  assert.deepEqual(prefix.args, [{ rule: "i", at: [10, 27] }, { capture: "", at: [10, 30] }]);
  assert.deepEqual(returned.args, [{ capture: "", at: [10, 49] }]);

  for (const [record, message] of [[dom.directives[2], "invalid unit declaration"],
    [dom.rules[0].diagnose, "expected one diagnostic rule"]]) {
    const target = record.target;
    record.target = { terminal: "A" };
    assert.throws(() => loader.supplyDom("bad.md", JSON.stringify(dom)),
      error => error.description === message && error.where.line === record.at[0]);
    record.target = target;
  }
});

test("local ranking reads the input vocabulary of each specialization", () => {
  const lines = ["%const $P (($INPUTS ∩ {K}).has(K) ? #·i | #i)", "%unit W = i", "%order fewest $P",
    '%rule i "a"', '%rule text "a"'];
  const loader = new Loader50(path => path === "p.md" ? fence(lines) : readResource(path));
  const pipeline = loader.pipeline("p.md");
  for (const tagged of [false, true, true, false]) {
    const tokens = [{ text: "a", props: tagged ? { K: true } : {}, source: [0, 1], span: [0, 1] }];
    const { value, events } = withPhases(() => pipeline.parse("a", { tokens }));
    assert.equal(value.ok, tagged, value.error?.message);
    if (!tagged) {
      assert.equal(failedPhase(events), "specialization");
      assert.match(value.error.message, /p\.md:6:8: a key step needs an exact local pattern/);
    }
  }
});

test("two families can include the same order from the same document", () => {
  const source = fence(["%unit First = text", '%include "order.md"', "%unit Second = text",
    '%include "order.md"', '%rule text "a"']);
  const order = ["```jbogenbau", "%order greedy", "```"].join("\n");
  const loader = new Loader50(path => path === "p.md" ? source : path === "order.md" ? order : readResource(path));
  const pipeline = loader.pipeline("p.md");
  assert.equal(pipeline.parse("a").ok, true);
  const [grammar] = pipeline.stages[0].grammars.values();
  assert.equal(grammar.resolution.lean, "lazy");
  assert.deepEqual([...grammar.unitOrders50].map(([family, policy]) => [family, policy.lean]),
    [["First", "greedy"], ["Second", "greedy"]]);
});

test("waiting-for keeps the site of each rule argument in a supplied document", () => {
  const loader = new Loader50(readResource);
  const source = fence(['%rule text "a"', "%conditions $.waiting-for(text, text)"]);
  const dom = loader.readDocument(source, "p.md").dom;
  const [method] = dom.rules[0].conditions;
  assert.deepEqual(method.args, [{ rule: "text", at: [5, 27] }, { rule: "text", at: [5, 33] }]);
  for (let i = 0; i < method.args.length; i++) {
    const { at } = method.args[i];
    method.args[i] = { terminal: "A", at };
    assert.throws(() => loader.supplyDom("bad.md", JSON.stringify(dom)),
      error => error.description === "expected a rule target" && error.where.column === at[1]);
    method.args[i] = { rule: "text", at };
  }
});

const recognition = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/unit-recognition.json", import.meta.url), "utf8"));
for (const fixture of recognition) test(fixture.id, () => {
  const source = fence(fixture.lines);
  const written = new Loader50(path => path === "p.md" ? source : readResource(path));
  const supplied = new Loader50(readResource);
  supplied.supplyDom("p.md", JSON.stringify(written.documentDom("p.md", [], true)));
  for (const reader of [written, supplied]) {
    const pipeline = reader.pipeline("p.md");
    for (const { input, result, allowRefusal, line, column, message, erasures } of fixture.runs.concat(fixture.runs.slice().reverse())) {
      // The trial on ! also declares A for the growing call in its diagnostic rule.
      const tokens = [...input].map((text, index) => ({
        text, props: text === "a" || text === "!" ? { A: true } : {}, span: [index, index + 1], source: [index, index + 1],
      }));
      const { value, events } = withPhases(() => pipeline.parse(input, { tokens }));
      const refused = events.some(event => event.edge === "exit" && event.refused);
      if (result === "grammar") {
        assert.equal(failedPhase(events), "recognition");
        assert.equal(refused, false);
        assert.equal(value.error?.kind, "grammar");
        assert.equal(value.error.message, `p.md:${line}:${column}: ${message}`);
      } else if ((refused && allowRefusal) || result === "refusal" || result === "growth") {
        assert.equal(value.error?.kind, "grammar");
        assert.equal(failedPhase(events), "recognition");
        if (!allowRefusal) assert.equal(refused, result === "refusal");
        const part = refused ? fixture.refusalSite : "zz((@X @X))";
        const line = fixture.lines.findIndex(line => line.includes(part));
        assert.ok(line >= 0);
        const column = fixture.lines[line].indexOf(part) + 1;
        assert.ok(value.error.message.includes(`p.md:${line + 4}:${column}:`), value.error.message);
        assert.match(value.error.message, refused ? /zz/ : /unbounded-instantiation: zz/);
      } else if (result === "accepted") {
        assert.equal(value.ok, true, value.error?.message);
        if (erasures !== undefined) {
          const pending = [value.stages[0].root];
          let erased = 0;
          while (pending.length) {
            const node = pending.pop();
            if (node.erased) erased++;
            pending.push(...node.children ?? []);
          }
          assert.equal(erased, erasures);
          assert.equal(value.errors?.length ?? 0, 0);
          assert.equal(value.stages[0].trials?.length ?? 0, 0);
        }
      } else assert.equal(value.error?.kind, "rejected");
    }
  }
});
