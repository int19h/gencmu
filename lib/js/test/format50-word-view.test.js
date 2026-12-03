import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {Loader50} from "../src/format50/loader.js";
import {decodeResult50,resultRecord} from "../src/format50/result.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/word-view.json", import.meta.url)));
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
  const written = ["```jbogenbau","%stage main","%ambiguity-resolution lazy",...row.lines,"```"].join("\n");
  const source = new Loader50(path => path === "p.md" ? written : resource(path));
  const supplied = new Loader50(resource);
  supplied.supplyDom("p.md", JSON.stringify(source.documentDom("p.md", [], true)));
  for (const loader of [source,supplied]) {
    const pipeline = loader.pipeline("p.md");
    pipeline.stages[0].wordRoleAt = node => {
      if (node.rule === "leading") return {kind:"layout"};
      if (node.rule === "erasure") return {kind:"erasure",bodySpan:node.children[0].span,coreSpans:[node.children[1].span]};
      return null;
    };
    if (row.id === "Astra 11 damage on two displayed readings") {
      pipeline.stages[0].damageRoleAt = (bearer,request) =>
        bearer.production.lhs === "raw" && request.owner.production.lhs === "slot"
          ? {strict:"need",exit:bearer.end,ordinary:{alternative:0,position:0,gate:"normal"}} : null;
    }
    const result = pipeline.parse(row.input,{features:["good"]});
    assert.equal(result.ok ? "ok" : result.error.kind,row.result,result.error?.message);
    assert.equal(result.format,19);
    const record = resultRecord(result);
    assert.deepEqual(decodeResult50(JSON.stringify(record)),record);
    if (row.id === "V3") assert.equal(result.wordView,undefined);
    if (row.id === "V3 omitted control") {
      for (const reading of record.stages[0].readings) {
        assert.equal(reading.wordView.words.length,1);
        assert.equal(reading.nodes.filter(node => node.kind === "elided" && node.family === "W").length,1);
      }
    }
    if (row.id === "V1" || row.id === "V4") {
      assert.deepEqual(record.wordView.words.map(({producer,...word}) => word), [{
        family:"W",terminal:"K",tags:["K"],value:"v",image:"a",coreSpan:[0,1],advanceSpan:[0,2],
      }]);
      assert.equal(result.stages[0].root.children[0].input.text,"a");
      const [, , producer] = record.wordView.words[0].producer;
      assert.equal(record.stages[0].nodes.find(node => node.id === producer).rule,"i");
      assert.throws(() => decodeResult50(JSON.stringify({...record,wordView:{
        ...record.wordView,words:[{...record.wordView.words[0],producer:[0,0,999]}],
      }})), error => error.message.includes("word producer"));
    }
    if (row.id === "V2") {
      assert.deepEqual(record.wordView.words.map(word => [word.value,word.image]),[["to","3"],["to","t"]]);
    }
    if (row.id === "C8") {
      const view = record.wordView;
      assert.deepEqual(view.words.map(word => [word.family,word.terminal,word.coreSpan]),[["W","K",[1,2]]]);
      assert.deepEqual(view.events.map(event => [event.kind,event.owner,event.span,event.bodySpan,event.coreSpans]),[
        ["layout",[0,0,0],[0,1],null,[]],
        ["erasure",[0,0,0],[2,4],[2,3],[[3,4]]],
      ]);
    }
    if (row.id === "Tie") {
      assert.equal(record.wordView,undefined);
      const views = record.stages[0].readings.map(reading => reading.wordView);
      assert.deepEqual(views.map(view => view.words[0].family).sort(),["V","W"]);
      views.forEach((view,index) => assert.equal(view.words[0].producer[1],index+1));
    }
    if (row.id === "Astra 11 damage on two displayed readings") {
      assert.equal(result.stages[0].trials,undefined);
      record.stages[0].readings.forEach((reading,index) => {
        assert.deepEqual(reading.wordView.words,[]);
        const [event] = reading.wordView.events;
        assert.equal(event.kind,"damage");
        assert.deepEqual(event.bodySpan,[0,1]);
        assert.equal(event.owner[1],index+1);
        assert.equal(event.occurrence[1],index+1);
        assert.equal(reading.nodes.find(node => node.id === event.owner[2]).rule,"slot");
        assert.equal(reading.nodes.find(node => node.id === event.occurrence[2]).rule,"raw");
      });
    }
    if (row.id === "Lexical diagnostics") {
      assert.deepEqual(result.warnings.map(warning => warning.message),["selected word"]);
      assert.ok(result.wordView.words[0].tags.includes("Good"));
    }
  }
});
