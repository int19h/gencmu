import { readFileSync } from "node:fs";
import { location } from "./forms.js";

const diagnostics = {
  child: "pattern|list requires|child list",
  compound: "compound|splice",
  decoration: "a compound pattern cannot carry node decorations",
  diff: "subtraction|difference|operator",
  endpoint: "path step needs two patterns",
  equal: "compar|equal",
  erased: "erased",
  method: "a method has the wrong receiver or arguments",
  negated: "a requirement list cannot replace a negated requirement",
  pattern: "pattern",
  prefix: "prefix",
  recipe: "compound binding",
  "message-query": "a message cannot read a query",
  property: "property|receiver",
  query: "query|receiver",
  range: "a range endpoint needs a string",
  rank: "rank|exact",
  splice: "^splice$",
  split: "split has an empty delimiter",
  test: "a pattern test needs a string",
  tested: "a tested pattern parameter requires a node atom",
  type: "condition|guard|boolean|Boolean|truth value",
  value: "value",
};

function expected(cell) {
  const { verdict, source, phase } = cell;
  if (verdict === "T" || verdict === "F") {
    if (phase === "publication") return { result: "accept", output: Number(verdict === "T") };
    return { result: verdict === "T" ? "accept" : "reject" };
  }
  if (verdict === "accept") return { result: "accept" };
  if (verdict === "tie") return { result: "tie", reason: "tie" };
  if (verdict === "image-refusal") return { result: "refusal", phase: "recognition", message: { pattern: "certificate" } };
  if (verdict === "reported") return { result: "reported" };
  if (verdict.startsWith("B:")) return { result: "error", phase: "binding", message: { pattern: verdict.slice(2) } };
  if (verdict === "refusal") return { result: "refusal", phase: "recognition", site: location(source, "*a") };
  if (!Object.hasOwn(diagnostics, verdict)) throw new Error("Unknown review expectation " + verdict);
  return {
    result: "error", phase: verdict === "rank" ? "lowering" : verdict === "message-query" ? "messages" : verdict === "splice" ? "recognition" : phase,
    message: { pattern: diagnostics[verdict] },
    ...(verdict === "split" && { site: location(source, '.split("")') }),
    ...(verdict === "splice" && { site: location(source, "*") }),
  };
}

export function reviewCases() {
  const file = new URL("review-cases.ndjson", import.meta.url);
  return readFileSync(file, "utf8").trimEnd().split("\n").map(line => {
    const cell = JSON.parse(line);
    return { ...cell, expected: expected(cell) };
  });
}
