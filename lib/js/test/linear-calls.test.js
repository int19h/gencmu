// Lowering whose calls must grow linearly with the grammar. A scan of a
// whole body for each of its helpers counts no work in linear-work.test.js,
// but its calls show here.
//
// This import stands first, because the counts start with it.
import { assertLinearCalls } from "./linear-calls.js";
import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { Loader50 } from "../src/format50/loader.js";
import { loadPipelineSources, loaderForNotation } from "../src/node.js";

/** @param {number} n */
const optionals = (n) => Array.from({ length: n }, () => "[A]").join(" ");

/** @param {string} body */
const document = (body) => ({ "p.md": `\`\`\`jbogenbau\n%stage main\n%ambiguity-resolution greedy\n${body}\n\`\`\`\n` });

test("lowering a rule with many optionals of format 49 calls no function once for each pair of them", () => {
  assertLinearCalls("lower", 100, (n) => {
    const { grammar } = loadPipelineSources(document(`%rule text ${optionals(n)} B`), "p.md").stages[0];
    return () => grammar.lower(new Set());
  });
});

test("the first parse with many optionals of format 50 calls no function once for each pair of them", () => {
  assertLinearCalls("the first parse", 50, (n) => {
    const pipeline = loaderForNotation(50).loadPipelineSources(document(`%const $OUTPUTS {}\n%rule text ${optionals(n).replaceAll("A", '"a"')} "z"`), "p.md");
    return () => assert.equal(pipeline.parse("z").ok, true);
  });
});

test("the load and the first parse with many alternatives of format 50 call no function once for each pair of them", () => {
  assertLinearCalls("the load and the first parse", 40, (n) => {
    const alternatives = Array.from({ length: n }, (_, index) => `$c:"${String.fromCodePoint(0x4e00 + index)}"`).join(" | ");
    const text = document(`%const $OUTPUTS {}\n%rule text ${alternatives}`)["p.md"];
    const loader = new Loader50((/** @type {string} */ path) => path === "p.md" ? text : fs.readFileSync(new URL("../" + path, import.meta.url), "utf8"));
    // The reader of the notation parses the document outside the count.
    loader.documentDom("p.md", [], true);
    return () => assert.equal(loader.pipeline("p.md").parse("一").ok, true);
  });
});
