import assert from "node:assert/strict";
import { test } from "node:test";
import { Loader50 } from "../src/format50/loader.js";
import { isRefusal } from "../src/format50/refusals.js";
import { resultRecord } from "../src/format50/result.js";
import { Stage50 } from "../src/format50/stage.js";
import { fence, read } from "./format50-demand-support.js";
import { failedPhase, withPhases } from "./oracle.js";

const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}"];
const vectors = [[], ["f"], []];
const accept = "accept";
const reject = "reject";
const numberError = { message: "p.md:7:25: > requires number operands", refused: false };
const defaultsRefusal = {
  message: "p.md:7:15: the format 50 recognizer cannot yet read the keys of a compound query, because the stage defaults can give it the key X, which its tags in recognition do not hold",
  refused: true,
};

function loaders(lines, includes = {}) {
  const files = { "p.md": fence(lines), ...includes };
  const source = new Loader50(read(files));
  return [
    ["source", () => source.pipeline("p.md")],
    ["DOM", () => {
      const stored = new Loader50(read({}));
      for (const path of Object.keys(files)) {
        stored.supplyDom(path, JSON.stringify(source.documentDom(path, [], true)));
      }
      return stored.pipeline("p.md");
    }],
  ];
}

function checkResult(result, events, expected, label) {
  const refused = isRefusal(result.error) || events.some(event => event.refused);
  assert.equal(refused, expected.refused ?? false, label);
  if (expected === accept || Array.isArray(expected)) {
    assert.equal(result.ok, true, `${label}: ${result.error?.message}`);
    if (Array.isArray(expected)) {
      for (const field of ["value", "image"]) {
        assert.deepEqual(result.stages.map(stage => stage.output.map(token => token[field])), expected, label);
      }
    }
  } else {
    assert.equal(result.ok, false, label);
    assert.equal(result.error.kind, expected === reject ? "rejected" : "grammar", label);
    assert.equal(result.error.stage, "main", label);
    assert.equal(result.stages.at(-1).output, null, label);
    const { phase = "recognition" } = expected;
    assert.equal(failedPhase(events), expected === reject ? null : phase, label);
    if (expected.message) assert.equal(result.error.message, expected.message, label);
  }
}

function row(name, lines, off, on, { includes, inputs = ["a", "a", "a"], flags = vectors } = {}) {
  test(name, () => {
    for (const [source, load] of loaders(lines, includes)) {
      const pipeline = load();
      const records = inputs.map((input, i) => {
        const { value, events } = withPhases(() => pipeline.parse(input, { features: flags[i] }));
        checkResult(value, events, i === 1 ? on : off, `${source}, run ${i + 1}`);
        return resultRecord(value);
      });
      assert.deepEqual(records[2], records[0], source);
    }
  });
}

function loadError(name, lines, message, includes) {
  test(name, () => {
    for (const [source, load] of loaders(lines, includes)) {
      assert.throws(load, error => {
        assert.equal(error.kind, "grammar", source);
        assert.equal(error.message, message, source);
        assert.equal(isRefusal(error), false, source);
        return true;
      });
    }
  });
}

const hasN = "%conditions $w.has(n)";
const term = entries => `%rule m $c:u → {${entries}}`;
const gatedWriter = '%rule u "a" → {¬f? n:2}';
const writer = '%rule u "a" → {K,n:1,k:"x"}';
const original = [...head, "%rule text $w:m", hasN, term("$c'n"), gatedWriter];

for (const [name, lines] of [
  ["copy", [term("$c'n"), gatedWriter]],
  ["select", [term("*$c.select({n})"), gatedWriter]],
  ["spread", [term("*$c"), gatedWriter]],
  ["direct capture", [gatedWriter]],
]) {
  const rule = `%rule text $w:${name === "direct capture" ? "u" : "m"}`;
  row(`entry gates in recognition: ${name}`, [...head, rule, hasN, ...lines], accept, reject);
  row(`entry gates in emission: ${name}`, [...head, rule, '%emit ($w.has(n))? ε{value:image:"Y"}', ...lines], [["Y"]], [[]]);
}

for (const [name, entries, condition, off = accept, on = reject] of [
  ["bare write", "¬f? n", hasN],
  ["chained write", "¬f? k:n:2", hasN],
  ["named copy", "¬f? $c'n", hasN],
  ["spread", "¬f? *{n:2}", hasN],
  ["deletion", "n:2, f? ¬n", hasN],
  ["conditional arm", "*(1 = 1 ? {¬f? n:2} | {})", hasN],
  ["true guard", "¬f? $c.has(K)? n:2", hasN],
  ["false guard", "¬f? $c.has(W)? n:2", hasN, reject],
  ["bad guard", "f? $c'k > 0? n:2", hasN, reject, numberError],
  ["later write", "n:2, f? n:3", "%conditions $w'n = 2"],
  ["selection mask", "*$c.select({¬f? n})", hasN],
]) {
  row(`gated term: ${name}`, [...head, "%rule text $w:m", condition, term(entries), writer], off, on);
}

row("gated constant selection mask", [...head, "%rule text $w:m", hasN, "%const $MASK {¬f? n}", term("*$c.select($MASK)"), writer], accept, reject);
row("gated intersection operand", [...head, "%rule text $w:m", "%conditions {K} ⊆ ({¬f? K} ∩ $w.flags)", '%rule m "a" → {K}'], accept, reject);
for (const item of ['"a"', '*["a"]']) {
  row(`gated list item: ${item}`, [...head, "%rule text $w:m", `%conditions $w'value ∈ [¬f? ${item},"b"]`, '%rule m ^"a"'], accept, reject);
}
row("gated template term", [...head, "%rule text $w:m", hasN, '%rule m t("a")', "%rule t(@X) @X → {¬f? n:2}"], accept, reject);
row("gated classifier entry", [...head, "%rule text $w:m", "%conditions $w.has(K)", '%const $T {¬f? K:"a"}', "%rule m $c:_ → {*$T.classify($c'value)}"], accept, reject);
row("an empty selected term still replaces the inherited bag", [...head, "%rule text $w:m", "%conditions $w.has(K)", "%rule m u → {f? Z}", '%rule u "a" → {K}'], reject, reject);

const outputOnly = [...head, '%rule text ^"a"', '%emit f? ε{value:image:"z"}'];
row("an outer emission item keeps its gate", outputOnly, [[]], [["z"]]);
loadError("duplicate keys in a gated entry fail at load", [...head, '%rule text "a" → {f? k:k:1}'], "p.md:5:19: duplicate direct write for k");

const listCondition = '%conditions "a" ∈ [f? $x\'value, "b"]';
for (const body of ['$x:"b" | "a"', '($x:"b" ≻ "a")', '("a" ≻ $x:"b")']) {
  row(`written clause admission: ${body}`, [...head, `%rule text ${body}`, listCondition], accept, accept);
}
row("written clause admission: the alternative with the capture", [...head, '%rule text $x:"a" | "b"', listCondition], reject, accept);
row("written clause admission: a binding test", [...head, '%rule text $x:"b" | "a"', listCondition.replace("f? ", "f? $x? ")], reject, reject);

const includes = { "m.md": fence(["%const $M {¬f? K}"]) };
const include = '%include "m.md"';
const emit = '%emit ε{image:value:($M.has(K) ? "a" | "b")}';
function stages(local = []) {
  return [
    "%stage first", ...head.slice(1), include, '%rule text ^"a"', emit,
    "%stage second", "%ambiguity-resolution greedy", ...local, include, "%const $OUTPUTS {}", "%rule text _", emit,
  ];
}
row("an included gated constant is selected in each stage", stages(), [["a"], ["a"]], [["b"], ["b"]], { includes });
loadError("a stage cannot declare a feature an earlier include reads", stages(["%features f"]), "p.md:10:1: stage second: stage first tests local feature f", includes);
row("a stage can declare a different local feature", stages(["%features g"]), [["a"], ["a"]], [["b"], ["b"]], { includes });

row("an input-dependent feature is declared before selection", [
  ...head, "%features f", "%conditions $.tokens.any('_Lu)", "%rule text $w:m", hasN, "%rule m _ → {¬f? n:2}",
], accept, reject, { inputs: ["a", "A", "a"], flags: [[], [], []] });

const featureInputs = { inputs: ["a", "b", "a"], flags: [[], [], []] };
const featureRules = condition => [...head.slice(0, 2), "%features f", `%conditions ${condition}`, "%rule text f? _"];
row("a feature condition skips a gated classifier override", featureRules(
  '$.source-text = "a" ∨ {A:"c", f? A:"b"}.classify($.source-text).has(A)',
), accept, {
  message: "p.md:5:43: a %features condition cannot read the gate f of its own stage",
  phase: null,
}, featureInputs);
row("a feature classifier keeps the later unconditional write", featureRules(
  '{f? A:"b", A:"a"}.classify($.source-text).has(A)',
), accept, reject, featureInputs);

row("a compound query only needs a default key when its gate holds", [
  ...head, "%const $DEFAULTS $n ↦ {f? X}", '%rule text "a" "b"', '%conditions ¬$.parse("a" "b").flags.has(X)',
], accept, defaultsRefusal, { inputs: ["ab", "ab", "ab"] });

test("builds one selected stage per entry-gate vector", t => {
  const loader = new Loader50(read({ "p.md": fence(original), "output.md": fence(outputOnly) }));
  const pipeline = loader.pipeline("p.md");
  const output = loader.pipeline("output.md");
  const stagesRun = new Set();
  const run = Stage50.prototype.run;
  t.mock.method(Stage50.prototype, "run", function (tokens, source, unicode, options) {
    stagesRun.add(this);
    return run.call(this, tokens, source, unicode, options);
  });
  assert.deepEqual(vectors.map(features => {
    pipeline.parse("a", { features });
    return stagesRun.size;
  }), [1, 2, 2]);
  const [off, on] = stagesRun;
  const [written] = pipeline.stages;
  assert.equal(written.specializations.size, 0);
  assert.notEqual(off.specializations, on.specializations);
  assert.equal(off.specializations.size, 1);
  assert.equal(on.specializations.size, 1);

  stagesRun.clear();
  assert.deepEqual(vectors.map(features => {
    output.parse("a", { features });
    return [...stagesRun].filter(stage => stage !== output.stages[0]).length;
  }), [0, 0, 0]);
});
