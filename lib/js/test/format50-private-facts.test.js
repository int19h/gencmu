// The private facts of the format 50 recognizer live in a namespace that no
// user name can spell (src/methods.js, PRIVATE_TAG). A user tag that spells
// the old form of a fact stays an ordinary tag, in both directions and both
// polarities: as a direct terminal, in a query, in a filter and in a ranked
// choice.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { audit, formatAudit } from "../src/diagnostics.js";
import { isPrivateTag, payloadFact, presentFact, privateFact, WRITTEN_FACT } from "../src/methods.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const pipelineOf = lines => loaders.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", ...lines, "```", ""].join("\n") }, "p.md");
/** @param {any} props */
const tokensOf = props => [{ text: "a", props, span: [0, 1], source: [0, 1] }];

test("a private fact has a spelling that no user name has", () => {
  for (const fact of [WRITTEN_FACT, presentFact("6e6f7465"), payloadFact("6e6f7465", ""), payloadFact("6e6f7465", "61")]) {
    assert.ok(isPrivateTag(fact), fact);
    assert.notEqual(privateFact(fact), null, fact);
    assert.ok(fact.includes(":"), fact);
  }
  for (const name of ["Written_token", "Present_6e6f7465", "_Elided", "note"]) {
    assert.equal(isPrivateTag(name), false, name);
    assert.equal(privateFact(name), null, name);
  }
});

test("a user tag that spells a private fact is an ordinary tag", () => {
  /** @type {[string, string[], string, any, string][]} */
  const cases = [
    ["a terminal of the old written spelling", ["%rule text Written_token"], "a", undefined, "rejected"],
    ["two terminals", ["%rule text \"a\" Written_token"], "aa", undefined, "rejected"],
    ["a query of the old written spelling", ["%rule text _", "  %conditions $.parse(Written_token)"], "a", undefined, "rejected"],
    ["a negated query of it", ["%rule text _", "  %conditions ¬$.parse(Written_token)"], "a", undefined, "ok"],
    ["a filter of the old presence spelling", ["%rule text _", "  %conditions $.parse(_<Present_6e6f7465>)"], "a", { note: true }, "rejected"],
    ["a query of the old presence spelling", ["%rule text $x:_", "  %conditions $.parse(Present_6e6f7465)"], "a", { note: true }, "rejected"],
    ["a key test against a caller tag of the old spelling", ["%rule text $x:_", "  %conditions $x.has(note)"], "a", { Present_6e6f7465: true }, "rejected"],
    ["the caller tag itself holds", ["%rule text $x:_", "  %conditions $x.has(Present_6e6f7465)"], "a", { Present_6e6f7465: true }, "ok"],
    ["a structural test of the old spelling", ["%rule text $x:_", "  %conditions $x ≅ #Written_token"], "a", undefined, "rejected"],
    ["a real tag of the old written spelling", ["%rule text Written_token"], "a", { Written_token: true }, "ok"],
    ["a real tag of the old presence spelling", ["%rule text _", "  %conditions $.parse(_<Present_6e6f7465>)"], "a", { Present_6e6f7465: true }, "ok"],
  ];
  for (const [name, lines, text, props, expected] of cases) {
    const result = pipelineOf(lines).parse(text, props ? { tokens: tokensOf(props) } : {});
    assert.equal(result.ok ? "ok" : result.error.kind, expected, name);
  }
});

test("a ranked choice decides on the user tag, not on a private fact", () => {
  for (const [condition, winner] of [["$.parse(Written_token)", "lo"], ["¬$.parse(Written_token)", "hi"]]) {
    const result = pipelineOf(["%rule hi _", `  %conditions ${condition}`, "%rule lo _", "%rule text (hi ≻ lo)"]).parse("a");
    assert.ok(result.ok, condition);
    assert.equal(result.stages[0].root.children[0].rule, winner, condition);
  }
});

test("a caller cannot supply a private fact", () => {
  const pipeline = pipelineOf(["%rule text _"]);
  for (const token of [{ text: "a", props: { [WRITTEN_FACT]: true }, span: [0, 1], source: [0, 1] }, { text: "a", tags: [WRITTEN_FACT], span: [0, 1], source: [0, 1] }]) {
    assert.throws(() => pipeline.parse("a", { tokens: [token] }), (/** @type {any} */ error) => error.kind === "usage");
  }
});

test("an expected terminal renders from its typed test, so a public literal stays as written", () => {
  /** @param {string[]} lines @param {any} props */
  const expected = (lines, props) => {
    const result = pipelineOf(lines).parse("x", { tokens: [{ text: "x", props, span: [0, 1], source: [0, 1] }] });
    return result.ok ? "ok" : `${result.error.expected.map((/** @type {any} */ item) => item.terminal).join(" ")} | ${result.error.message}`;
  };
  for (const literal of ["native50:written", "¬native50:written", "xnative50:writteny"]) {
    const shown = JSON.stringify(literal);
    assert.equal(expected([`%rule text ${shown}`], { value: "x" }), `${shown} | the main stage could not continue at token 0; expected ${shown}`, literal);
  }
  assert.equal(expected(["%rule text _<_Elided>"], { value: "x" }), "_<_Elided> | the main stage could not continue at token 0; expected _<_Elided>");
  assert.equal(expected(["%rule text _<A>"], { value: "x" }), "_<A> | the main stage could not continue at token 0; expected _<A>");
  const written = pipelineOf(["%rule text \"native50:written\""]).parse("n", { tokens: [{ text: "n", props: { value: "native50:written" }, span: [0, 1], source: [0, 1] }] });
  assert.ok(written.ok, "a token whose value spells the marker");
});

// A field that takes no expression reads a marked argument through a
// constant of the loader (docs/engine.md, "Identity and names").
test("the name of an instance spells the marked argument that a field holds", () => {
  const ends = ["%rule unit(@T) @T", "%rule u(@Q) @Q", '%rule r "a" → {A,K,value:"a"}', '%rule z "z"', '%const $S "a"', "%const $KS {A,K}"];
  const names = /** @type {[string, string, string][]} */ ([
    ["= {A,K}", "r<@P>", "unit(r<= {A, K}>)"], ["= {A,K}", "r<¬@P>", "unit(r<¬(= {A, K})>)"], ["= {A,K}", "r<A @P>", "unit(r<A (= {A, K})>)"],
    ["= {A,K}", "(r<@P> z)", "unit((r<= {A, K}> z))"], ["= {A,K}", "u(r<@P>)", "unit(u(r<= {A, K}>))"], ["= {A,K}", "= #·r<@P>", "unit(= #·r<= {A, K}>)"],
    ['= "a" ++ "b"', "r=@P", 'unit(r= "a" ++ "b")'], ['= "a" ++ "b"', "r≠@P", 'unit(r≠ "a" ++ "b")'], ['= "a" ++ "b"', "(r=@P z)", 'unit((r=(= "a" ++ "b") z))'],
    ['= "a" ++ "b"', "(@P z)", 'unit(((= "a" ++ "b") z))'], ['= "a" ++ "b"', '"a"..@P', 'unit("a"..(= "a" ++ "b"))'], ['= "a" ++ "b"', "= #r=@P", 'unit(= #r=(= "a" ++ "b"))'],
    ['= "a" ++ "b"', "= #@P", 'unit(= #(= "a" ++ "b"))'], ['= "a" ++ "b"', "@P", 'unit(= "a" ++ "b")'],
    // A bag of one key and an operation on patterns keep their written form.
    ["K", "r<@P>", "unit(r<K>)"], ["= {K}", "r<@P>", "unit(r<= {K}>)"], ["= {K}", "r<¬@P>", "unit(r<¬(= {K})>)"], ["= {K}", "r<A @P>", "unit(r<A (= {K})>)"],
    ["= {K}", "= #r<@P>", "unit(= #r<= {K}>)"], ["= #(r ∪ z)", "= #@P", "unit(= #(r ∪ z))"], ["= #r ∪ #z", "= #@P", "unit(= #(= #r ∪ #z))"],
    ["= $KS", "r<@P>", "unit(r<$KS>)"], ["= $S", "r=@P", "unit(r=$S)"], ['= "a"', "r=@P", 'unit(r="a")'],
    // A constant of another form keeps its name.
    ["= $S", "r<@P>", "unit(r<$S>)"], ["= $KS", "(@P z)", "unit(($KS z))"],
  ]);
  for (const [argument, field, name] of names) for (const before of [[], ["%rule text2 other(= {K,A})", "%rule other(@N) r<@N>"]]) {
    const pipeline = pipelineOf([`%rule text outer(${argument})`, `%rule outer(@P) "x" unit(${field}) | "y" unit(${field})`, ...before, ...ends]), report = audit(pipeline);
    const units = report[0].instances.map((/** @type {any} */ instance) => instance.name).filter((/** @type {string} */ text) => text.startsWith("unit("));
    assert.deepEqual(units, [name]);
    assert.doesNotMatch(formatAudit(report), /Argument--/);
  }
});

test("an edit of a call with a tag names another instance than a bag of one key", () => {
  for (const [argument, count] of /** @type {[string, number][]} */ ([["K", 1], ["= {K}", 2], ["= {K,A}", 2]])) {
    const pipeline = pipelineOf([`%rule text outer(${argument})`, "%rule outer(@P) unit(r<@P>)", "%rule unit(@T) @T", '%rule r "a" → {K,A}', '%redefine-rule unit(r<K>) "b"']);
    const units = audit(pipeline)[0].instances.filter((/** @type {any} */ instance) => instance.name.startsWith("unit("));
    assert.equal(units.length, count);
  }
});
