// The judgments of format 50 that each have one place (docs/engine.md,
// "Static evaluation"): the possible suppliers of a classifier, the owner
// of a classifier read, the site of a recognizer failure, the safety of a
// fold, the kind of a constant in the bridge, and the signature that a run
// of the oracle checks on concrete operands.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { foldSafe, Bridge } from "../src/format50/bridge.js";
import { StaticEvaluator } from "../src/format50/static.js";
import { Evaluator } from "../src/format50/evaluate.js";
import { withOracle, withPhases, failedPhase, oracleProblems } from "./oracle.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The outcome of a pipeline: "load: MESSAGE", or for each run "ok VALUES"
 * or "KIND: MESSAGE".
 * @param {string[]} lines
 * @param {{text?: string, props?: object}[]} runs
 */
function outcome(lines, runs = [{}]) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence(lines) }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return runs.map(({ text = "a", props }) => {
    const result = pipeline.parse(text, props ? { tokens: [{ text, span: [0, 1], source: [0, 1], props }] } : {});
    if (!result.ok) return `${result.error.kind}: ${result.error.message}`;
    return `ok ${(result.stages.at(-1)?.output ?? []).map((/** @type {any} */ token) => token.props.value("value")).join(",")}`;
  }).join(" | ");
}

test("a supplier query keys each answer by its expression and its actuals", () => {
  /** @param {string} receiver */
  const classified = receiver => outcome(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", '%const $T {Gone:"a"}', "%redefine-const $T {K:{Gone}}",
    "%const $I $s ↦ $s", "%const $J $q ↦ $q", `%rule text "a" → {value:(${receiver}.classify("a")'K ? "yes" | "no"), image:"d"}`, "  %emit"]);
  // The first version of $T supplies Gone, through every chain of calls.
  for (const receiver of ["$T", "$I($T)", "$I($I($T))", "$J($I($T))", "$I($J($I($T)))"]) assert.equal(classified(receiver), "ok no", receiver);
});

test("a list supplies the keys of its elements through a flatten and a map", () => {
  /** @param {string} elements */
  const supplied = elements => outcome(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $ID $x ↦ $x", `%const $T {*${elements}, ¬Old, F:{Old}, G:"a"}`,
    '%rule text "a" → {value:($T.classify("a")\'G ? "yes" | "no"), image:"d"}', "  %emit"]);
  for (const elements of ["[{Old}].union", "[[{Old}]]↓.union", "([{Old}]!($x ↦ $x)).union", "([{Old}]!($ID)).union", "([{k:{Old}}]!'k).union"]) {
    assert.equal(supplied(elements), "ok yes", elements);
  }
  assert.match(supplied("[{}].union"), /^load: p\.md:6:\d+: Old has no supplier in any version of the classifier \$T/);
});

test("the final mask of the stage before keeps its exclusions for the suppliers of the next stage", () => {
  /** @param {string} mask */
  const masked = mask => outcome(["%stage one", "%ambiguity-resolution greedy", `%const $OUTPUTS (${mask})`, '%rule text "a" → {value:"a", image:"d"}', "  %emit",
    "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", '%const $T {*($INPUTS ∩ {K}), ¬K, F:{K}, G:"a"}',
    '%rule text "a" → {value:($T.classify("a")\'G ? "yes" | "no"), image:"d"}', "  %emit"], [{ props: {} }, { props: { K: true } }]);
  const missing = /^load: p\.md:10:\d+: K has no supplier in any version of the classifier \$T/;
  assert.match(masked("$INPUTS ∖ {K}"), missing);
  assert.match(masked("{*$INPUTS, ¬K}"), missing);
  assert.match(masked("{}"), missing);
  assert.equal(masked("{K}"), "ok yes | ok yes");
});

test("a stage installs only the classifiers that its own records read", () => {
  /** @param {string} second */
  const staged = second => outcome(["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {A, X, Z}", '%rule text ^$w:"a" → {*$LEX.classify($w.source-text), *$K}', "%emit",
    "%stage second", "%ambiguity-resolution greedy", second, "%rule text X", "%extend-stage first", "%const $K {Z}", '%const $LEX {A:"a", X:{A}}']);
  for (const second of ["%const $Q 3", "%const $LEX 3", "%const $LEX {Local}", '%const $LEX {Local:"a"}']) assert.equal(staged(second), "ok ", second);
});

test("a split in recognition names its written site", () => {
  /** @param {string} condition */
  const split = condition => {
    const pipeline = loaders.loadPipelineSources({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", '%const $E ""', "%rule text $x:_", condition]) }, "p.md");
    const { value, events } = withPhases(() => pipeline.parse("q"));
    return `${failedPhase(events)}: ${value.error?.message}`;
  };
  assert.equal(split("  %conditions \"a\" ∈ $x'value.split($E ++ $E)"), "recognition: p.md:6:29: split has an empty delimiter");
  assert.equal(split("  %conditions $x'value = \"q\", \"a\" ∈ $x'value.split($E ++ $E)"), "recognition: p.md:6:45: split has an empty delimiter");
});

test("a fold keeps each reached part that can fail before a decisive constant, and the failure names its site", () => {
  /** @param {string} first */
  const ordered = first => outcome(["%stage main", "%ambiguity-resolution greedy", '%const $S "s"', '%const $E ""', "%rule text $w:_ $x:_",
    `  %conditions ${first}, "a" ∈ $w'value.split($E ++ $E)`], [{ text: "ab" }, { text: "a" }]);
  assert.equal(ordered("$x'value = \"q\""), "grammar: p.md:7:45: split has an empty delimiter | grammar: p.md:7:45: split has an empty delimiter");
  assert.equal(ordered("(($x'value = \"q\") ∧ ($S = \"x\"))"), "grammar: p.md:7:62: split has an empty delimiter | grammar: p.md:7:62: split has an empty delimiter");
  assert.equal(ordered("($x'Nope ∧ ($S = \"x\"))"), "grammar: p.md:7:53: split has an empty delimiter | grammar: p.md:7:53: split has an empty delimiter");
  assert.equal(ordered("($S = \"x\")"), "rejected: the main stage could not continue at token 0 | rejected: the main stage could not continue at token 0");
});

test("the engine reports the phase that fails, so a check of the invocation is told from recognition", () => {
  const pipeline = loaders.loadPipelineSources({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", '%const $OUTPUTS ($INPUTS.has(K) ? {K:"x"} | {K:"y"})', '%rule text "a"']) }, "p.md");
  for (const text of ["a", ""]) {
    const { value, events } = withPhases(() => pipeline.parse(text));
    assert.equal(`${failedPhase(events)}: ${value.error?.message}`, "specialization: p.md:4:46: $OUTPUTS cannot give the key K a value", JSON.stringify(text));
    // The specialization fails inside the lowering of the stage.
    assert.deepEqual(events.filter(event => event.edge === "exit").map(event => `${event.phase}${event.failed ? " failed" : ""}`), ["specialization failed", "lowering failed"]);
  }
});

test("a fold erases only the parts of a form that the list of safe forms names", () => {
  for (const [part, safe] of /** @type {[any, boolean][]} */ ([
    [{ const: "F" }, false], [{ newPrimitive: { string: "x" } }, false], [{ op: "future-op", left: { string: "x" }, right: { string: "y" } }, false],
    [{ method: "future-method", receiver: { string: "x" } }, false], [{ string: "x" }, true],
    [{ method: "split", receiver: { string: "x" }, args: [{ string: "" }] }, false], [{ method: "split", receiver: { string: "x" }, args: [{ string: "," }] }, true],
    [{ op: "=", left: { string: "x" }, right: { string: "y" } }, true], [{ all: [{ constant: true }, { not: { string: "x" } }] }, true],
  ])) assert.equal(foldSafe(part), safe, JSON.stringify(part));
});

test("the bridge reads the kind of a constant from the static evaluator, at any depth of aliases", () => {
  for (const depth of [2, 34, 40]) {
    const constants = Array.from({ length: depth + 1 }, (_, index) => ({ name: `V${index}`, op: "define",
      value: index === depth ? { bag: [{ kind: "bare", key: "K", gates: [] }] } : { const: `V${index + 1}` } }));
    const evaluator = new StaticEvaluator(new Map(constants.map(constant => [constant.name, [{ record: constant, document: "p.md" }]])));
    const bridge = new Bridge({ constants }, "p.md", new Map());
    /** @type {any} */ (bridge).stage = { evaluator };
    assert.equal(bridge.formKind({ const: "V0" }), "keys", `depth ${depth}`);
  }
});

test("a comparison checks the types of its concrete operands before it answers", () => {
  const evaluator = new Evaluator(/** @type {any} */ ({ tokens: [], sourceText: [], leaf: () => null, features: new Set(), constants: new Map(), stageName: "main" }));
  /** @param {any} left @param {string} op @param {any} right */
  const compared = (left, op, right) => {
    try {
      return evaluator.evaluate({ op, left, right, at: [5, 3] }, { items: [], names: new Map(), document: "p.md" });
    } catch (error) {
      return /** @type {any} */ (error).message;
    }
  };
  const list = (/** @type {any[]} */ ...items) => ({ list: items.map(value => ({ kind: "item", value, gates: [] })) });
  assert.equal(compared(list({ string: "a" }), "=", { string: "a" }), "p.md:5:3: = requires comparable operands of one type");
  assert.equal(compared({ string: "a" }, "=", { string: "a" }), true);
  // A membership compares like types, nested lists and key sets included.
  assert.equal(compared({ string: "a" }, "∈", list({ integer: "1" })), "p.md:5:3: ∈ requires compatible operands");
  assert.equal(compared({ string: "a" }, "∈", list({ string: "a" })), true);
  assert.equal(compared(list({ integer: "1" }), "∈", list(list({ integer: "1" }))), true);
  assert.equal(compared({ bag: [{ kind: "bare", key: "K", gates: [] }] }, "∈", list({ bag: [{ kind: "bare", key: "K", gates: [] }] })), true);
  assert.equal(compared({ integer: "1" }, "<", { string: "2" }), "p.md:5:3: < requires number operands");
});
