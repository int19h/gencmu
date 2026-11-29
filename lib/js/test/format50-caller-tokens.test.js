// Caller tokens of format 50 (docs/api.md, "Caller tokens"): one encoding,
// one snapshot of the tags, the range rules of source and span, and no
// origin fields from the caller. Each input gives a usage error or the
// answer of the stage.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loaders = loaderForNotation(50);
const any = loaders.loadPipelineSources({ "p.md": "```jbogenbau\n%stage main\n%ambiguity-resolution greedy\n%rule text _\n```\n" }, "p.md");
const tagged = loaders.loadPipelineSources({ "p.md": "```jbogenbau\n%stage main\n%ambiguity-resolution greedy\n%rule text A\n```\n" }, "p.md");
const base = { text: "a", span: [0, 1], source: [0, 1] };

/**
 * @param {any} pipeline
 * @param {any} token
 */
function outcome(pipeline, token) {
  try {
    const result = pipeline.parse("a", { tokens: [token] });
    return result.ok ? "ok" : result.error.kind;
  } catch (error) {
    if (/** @type {any} */ (error).kind === "usage") return "usage";
    throw error;
  }
}

test("a caller token gives a usage error or the answer of the stage", () => {
  /** @type {[string, any, any, string][]} */
  const cases = [
    ["props with tags", any, { ...base, props: {}, tags: ["A"] }, "usage"],
    ["props with a top-level value", any, { ...base, props: {}, value: "b" }, "usage"],
    ["a property that is no key", any, { ...base, props: { "not a key": true } }, "usage"],
    ["a negative span", any, { ...base, span: [-1, 1], tags: [] }, "usage"],
    ["a reversed span", any, { ...base, span: [1, 0], tags: [] }, "usage"],
    ["a fractional source", any, { ...base, source: [0, 0.5], tags: [] }, "usage"],
    ["no span", any, { text: "a", source: [0, 1], tags: [] }, "usage"],
    ["insertedBy from the caller", any, { ...base, tags: [], insertedBy: "x" }, "usage"],
    ["node from the caller", any, { ...base, tags: [], node: {} }, "usage"],
    ["a one-shot tag iterator keeps its tag", tagged, { ...base, tags: new Set(["A"]).values() }, "ok"],
    ["a tag list", tagged, { ...base, tags: ["A"] }, "ok"],
    ["props with a tag", tagged, { ...base, props: { A: true } }, "ok"],
    ["props with a lowercase key", any, { ...base, props: { note: true } }, "ok"],
    ["an explicit empty value", any, { ...base, props: { value: "" } }, "ok"],
  ];
  for (const [name, pipeline, token, expected] of cases) assert.equal(outcome(pipeline, token), expected, name);
});

test("each field of a caller token is read once, and the library checks and publishes that value", () => {
  /** @param {string} field @param {any} first @param {any} then */
  const changing = (field, first, then) => {
    let reads = 0;
    const token = { text: "a", props: { value: "a" }, span: [0, 1], source: [0, 1] };
    Object.defineProperty(token, field, { get: () => (reads++ === 0 ? first : then), enumerable: true });
    return { token, reads: () => reads };
  };
  /** @param {any} token */
  const published = token => {
    try {
      const result = any.parse("a", { tokens: [token] });
      const leaf = result.stages.at(-1).root.children[0];
      return result.ok ? { source: leaf.source, span: leaf.span, text: result.stages.at(-1).input[0].text } : result.error.kind;
    } catch (error) {
      return /** @type {any} */ (error).kind === "usage" ? "usage" : `${/** @type {Error} */ (error).constructor.name}`;
    }
  };
  /** @type {[string, any, any, any][]} */
  const cases = [
    ["source", [0, 1], [0, 0.5], { source: [0, 1], span: [0, 1], text: "a" }],
    ["source", [0, 0.5], [0, 1], "usage"],
    ["span", [0, 1], [0, 0.5], { source: [0, 1], span: [0, 1], text: "a" }],
    ["text", "\ud800", "z", "usage"],
    ["text", "a", "\ud800", { source: [0, 1], span: [0, 1], text: "a" }],
    ["props", { value: "a" }, null, { source: [0, 1], span: [0, 1], text: "a" }],
  ];
  for (const [field, first, then, expected] of cases) {
    const { token, reads } = changing(field, first, then);
    assert.deepEqual(published(token), expected, `${field}: ${JSON.stringify(first)}, then ${JSON.stringify(then)}`);
    assert.equal(reads(), 1, `${field} is read once`);
  }
});

test("the iterator method of a tag value is read once and runs on that value", () => {
  /** @param {any} token */
  const verdict = token => {
    try {
      const result = tagged.parse("a", { tokens: [token] });
      return result.ok ? "ok" : result.error.kind;
    } catch (error) {
      return /** @type {any} */ (error).kind === "usage" ? "usage" : /** @type {Error} */ (error).constructor.name;
    }
  };
  // The first read of the method gives the tag A. A second read would give
  // the tag B, no method, or the same method.
  for (const [name, second] of /** @type {[string, string | undefined][]} */ ([["another tag", "B"], ["no method", undefined], ["the same tag", "A"]])) {
    let reads = 0;
    const tags = {
      get [Symbol.iterator]() {
        reads++;
        if (reads === 1) return function* () { yield "A"; };
        return second === undefined ? undefined : function* () { yield second; };
      },
    };
    assert.equal(verdict({ ...base, tags }), "ok", name);
    assert.equal(reads, 1, `${name}: the method is read once`);
  }
  /** @type {any} */
  let receiver = null;
  const tags = { list: ["A"], [Symbol.iterator]() { receiver = this; return this.list[Symbol.iterator](); } };
  assert.equal(verdict({ ...base, tags }), "ok", "a method that reads its receiver");
  assert.equal(receiver, tags, "the method runs on the tag value");
});

test("the token list is read by index, not through a method of the caller's array", () => {
  const tokens = [{ ...base, tags: ["A"] }];
  let called = 0;
  Object.defineProperty(tokens, "map", { value: () => { called++; return [{ forged: true }]; } });
  assert.equal(tagged.parse("a", { tokens }).ok, true);
  assert.equal(called, 0);
});

test("the saved iterator method runs by the intrinsic call, whatever call property it has", () => {
  for (const [name, own] of /** @type {[string, any][]} */ ([["a shadow call", function* () { yield "B"; }], ["a call of null", null]])) {
    let calls = 0;
    function* iterator() { yield "A"; }
    Object.defineProperty(iterator, "call", { value: own === null ? null : function () { calls++; return own(); } });
    assert.equal(outcome(tagged, { ...base, tags: { [Symbol.iterator]: iterator } }), "ok", name);
    assert.equal(calls, 0, `${name}: the own call property does not run`);
  }
});
