// A case with the mark pending is a todo. Any other case that does not pass
// fails, unless known-failing50.json lists it with its cause.
import assert from "node:assert/strict";
import test from "node:test";
import { treeCases } from "./format50-cases.js";
import { registerKnown } from "./known50.js";

for (const [name, { pending, run }] of treeCases()) {
  const outcome = run();
  const detail = outcome.detail;
  if (pending) {
    if (outcome.status === "pending") test(name, { todo: detail.split("\n")[0].slice(0, 200) }, () => {});
    else test(name, () => assert.fail(`${name}: ${detail}`));
  } else {
    const visible = name.startsWith("tree emission ") ? detail.split("\n")[0] : detail;
    registerKnown(name, outcome, visible.slice(0, 200));
  }
}

test("loaderForNotation selects notation 50 and refuses other versions", async () => {
  const { loaderForNotation } = await import("../src/node.js");
  const loaders = loaderForNotation(50);
  // The bundle holds each pipeline whose document the package's grammars50
  // directory holds, the notation among them.
  const fs = await import("node:fs");
  const directory = new URL("../grammars50/", import.meta.url);
  const written = fs.readdirSync(directory, { recursive: true }).map(String)
    .filter(file => file.endsWith("/pipeline.md")).map(file => file.slice(0, -"/pipeline.md".length).split("\\").join("/")).sort();
  assert.deepEqual(loaders.bundledPipelines(), written);
  assert.ok(written.includes("gencmu/jbogenbau"));
  const pipeline = loaders.loadPipelineSources({
    "x/pipeline.md": "```jbogenbau\n%stage main\n%ambiguity-resolution greedy\n%const $OUTPUTS {}\n%rule text \"a\"\n%emit\n```\n",
  }, "x/pipeline.md");
  const record = JSON.parse(loaders.resultJson(pipeline.parse("a")));
  assert.equal(record.format, 18);
  assert.deepEqual(record.stages[0].output[0].props, { image: "a", value: "a" });
  assert.throws(() => loaderForNotation(49), error => error.kind === "usage");
});
