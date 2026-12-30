// Check the corpus cases listed under "Accepted differences" in tests/README.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { loaderForNotation } from "../src/node.js";
import { compareFields, project } from "../../../tools/transition/corpus-outcome.js";
import { describeDifference, readAccepted, readCases, repairHint } from "../../../tools/transition/corpus-differences.js";

const fixture = name => fileURLToPath(new URL(`../../../tests/${name}`, import.meta.url));

test("each listed short case has the approved format 50 outcome", () => {
  const cases = readCases(["corpus", "corpus-extra"].map(fixture));
  const accepted = readAccepted(fixture("corpus-differences.json"), cases);
  const loader = loaderForNotation(50);
  const pipelines = new Map();
  const problems = [];
  for (const [id, changes] of accepted) {
    const record = cases.get(id);
    const { pipeline, text, features = [], withoutFeatures = [] } = record;
    if ([...text].length > 600) continue;
    if (!pipelines.has(pipeline)) pipelines.set(pipeline, loader.loadPipeline(pipeline));
    const expected = { ...record };
    for (const [field, approval] of changes) expected[field] = approval.new;
    const result = pipelines.get(pipeline).parse(text, { features, withoutFeatures });
    const got = project(result, pipeline, stage => stage.root ? loader.nodeBrackets(stage.root, { showElided: false }) : "");
    for (const difference of compareFields(expected, expected, got)) {
      problems.push(describeDifference("format 50", { id, pipeline, ...difference }, difference.old, changes.get(difference.field)?.reason));
    }
  }
  assert.ok(!problems.length, [...problems, repairHint].join("\n"));
});
