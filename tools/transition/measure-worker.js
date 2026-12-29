import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { project } from "./corpus-outcome.js";

const [tree, format] = process.argv.slice(2);
const api = await import(pathToFileURL(path.join(tree, "lib/js/src/node.js")));
const loader = format === "49" ? api : api.loaderForNotation(50);
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const send = data => console.log(JSON.stringify(data));
async function read() {
  const { value, done } = await lines.next();
  if (done) throw new Error("measurement driver stopped");
  return JSON.parse(value);
}

send({ phase: "ready" });
const row = await read();
const pipeline = loader.loadPipeline(row.pipeline);
send({ phase: "loaded" });
const options = { features: row.features, withoutFeatures: row.withoutFeatures };
if (await read() !== "first") throw new Error("expected first parse");
pipeline.parse(row.warm, options);
send({ phase: "first-parsed" });
if (await read() !== "collect") throw new Error("expected garbage collection");
globalThis.gc();
send({ phase: "collected" });
if (await read() !== "parse") throw new Error("expected parse");
const result = pipeline.parse(row.text, options);
send({ phase: "parsed" });
if (await read() !== "output") throw new Error("expected output");
const render = format === "49" ? stage => api.nodeBrackets(stage.tree, stage.input, { showElided: false })
  : stage => loader.nodeBrackets(stage.root, { showElided: false });
const outcome = project(result, row.pipeline, render);
send({ phase: "output", outcome });
