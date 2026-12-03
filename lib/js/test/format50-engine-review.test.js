import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Loader50 } from "../src/format50/loader.js";
import { failedPhase, withPhases } from "./oracle.js";

const resources = new Map();
function resource(path) {
  if (!resources.has(path)) {
    const file = path.replace("unicode-names-reference.txt", "unicode-names.txt");
    try { resources.set(path, readFileSync(new URL("../" + file, import.meta.url), "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  return resources.get(path);
}

function* readers(lines) {
  const source = ["```jbogenbau", "%stage main", "%ambiguity-resolution lazy", ...lines, "```"].join("\n");
  const sourceReader = new Loader50(path => path === "p.md" ? source : resource(path));
  yield sourceReader.pipeline("p.md");
  const domReader = new Loader50(resource);
  domReader.supplyDom("p.md", JSON.stringify(sourceReader.documentDom("p.md", [], true)));
  yield domReader.pipeline("p.md");
}

function parseInput(pipeline, input, features = []) {
  const tokens = [...input].map((text, index) => ({
    text, props:text === "a" ? {A:true} : {}, span:[index,index+1], source:[index,index+1],
  }));
  return withPhases(() => pipeline.parse(input,{tokens,features}));
}

const grow = name => `%rule ${name}(@X) ${name}((@X @X))`;
const failedProducer = need => [
  `%rule x "a" → {($.followed-by(${need}))? Q}`,
  "%rule bad $x:x zz(A)", "%conditions $x'Q", grow("zz"), '%rule b "b"',
];

test("a fault inquiry reads a fresh unit's selected terminal", () => {
  for (const [face, need, next, held] of [
    ["Other","b","K",false], ["K","b","K",false], ["K","K","K",true],
    ["K","V<K>","V<K>",true], ["Other","b","term",true],
  ]) {
    for (const pipeline of readers([
      "%unit V = term", "%default", "%unit W = bad",
      `%rule term b → {${face}} | "c" → {K}`, ...failedProducer(need),
      `%rule text W<K> ${next} | "a" "b"`,
    ])) {
      const { value, events } = parseInput(pipeline,"ab");
      assert.equal(value.ok,!held,value.error?.message);
      if (held) {
        assert.match(value.error.message,/unbounded-instantiation: zz/);
        assert.equal(events.some(event => event.refused),false);
      }
    }
  }
});

test("proof beats an open inquiry of the same entry through shared units", () => {
  for (const wrapper of ["bad","V<K>"]) for (const arms of [["broken","b"],["b","broken"],["broken"],["b"]]) {
    for (const pipeline of readers([
      ...failedProducer("b"), "%unit W = i", "%unit V = bad", `%rule i ${wrapper}`,
      '%rule broken "b" yy(A)', grow("yy"),
      "%rule text " + arms.map(name => "W<K> " + name).concat('"a" "b"').join(" | "),
    ])) {
      const { value, events } = parseInput(pipeline,"ab");
      assert.match(value.error.message,/unbounded-instantiation: zz/);
      assert.equal(events.some(event => event.refused),!arms.includes("b"),value.error.message);
    }
  }
});

function predicateLines(arm, clause, tail, extra = []) {
  return [
    "%const $OUTPUTS {Hit}", ...extra, `%rule text p ${arm}`, "%rule p $w:x",
    clause, '%rule x "a"', `%rule t $y:y zz(A)${tail ? " " + tail : ""}`,
    "%conditions $y'Q", '%rule y "a" → {($.followed-by(b))? Q}', grow("zz"),
    '%rule broken "b" yy(A)', grow("yy"), '%rule b "b"', '%rule c "b"', '%rule z "z"',
  ];
}

test("selected predicate refusal names the failed operation at the reader", () => {
  const predicate = "$w.waiting-for(t,z)";
  for (const [phase, clause, location] of [
    ["recognition", "%conditions ¬" + predicate, 16],
    ["messages", `%warning (${predicate} ? "yes" | "no")`, 13],
    ["publication", `%emit ε{(${predicate})? Hit,value:"v",image:"i"}`, 12],
  ]) for (const tail of ["b","c","broken"]) {
    for (const pipeline of readers(predicateLines('c "!"',clause,tail))) {
      const { value, events } = parseInput(pipeline,"ab!",["p"]);
      assert.equal(value.ok,tail === "c",value.error?.message);
      if (tail === "c") continue;
      assert.equal(failedPhase(events),tail === "broken" ? phase : "recognition");
      assert.match(value.error.message,/unbounded-instantiation: zz/);
      assert.equal(events.some(event => event.refused),tail === "broken");
      if (tail === "broken") assert.match(value.error.message,new RegExp(`^p.md:7:${location}:`));
    }
  }
});
