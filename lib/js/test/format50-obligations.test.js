// The checks of operations in format 50: each operation checks its actual
// operands where a parse reaches it, with the actual of each call, the gate
// and guard around it, the version that each use selects and the field
// that it demands (docs/engine.md, "Load and specialization"). An operation that no
// parse reaches gives no error.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { isRefusal } from "../src/format50/refusals.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The outcome of each parse: "load: MESSAGE" (with "refused" for a precise
 * refusal), or for each run "ok VALUES" or "KIND: MESSAGE".
 * @param {string[]} lines the lines of one document after its stage header
 * @param {{text?: string, features?: string[], props?: object}[]} runs
 */
function outcome(lines, runs = [{}]) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", ...lines]) }, "p.md");
  } catch (error) {
    return `load${isRefusal(error) ? " refused" : ""}: ${/** @type {Error} */ (error).message}`;
  }
  return runs.map(({ text = "a", features = [], props }) => {
    const result = pipeline.parse(text, { features, ...(props ? { tokens: [{ text, span: [0, 1], source: [0, 1], props }] } : {}) });
    if (!result.ok) return `${result.error.kind}: ${result.error.message}`;
    return `ok ${(result.stages.at(-1)?.output ?? []).map((/** @type {any} */ token) => token.props.value("value")).join(",")}`;
  }).join(" | ");
}

test("a call checks the operations of its body with its actual", () => {
  const rules = ['%rule r "a" → {k:"a", bag:{K:"a"}} | "b" → {k:["a"], bag:{K:{Never}}}', '  %emit'];
  /** @param {string} decl @param {string} expr */
  const call = (decl, expr) => outcome(["%const $OUTPUTS {}", decl, rules[0], `%rule text $x:r → {value:(${expr} ? "yes" | "no"), image:"d"}`, "  %emit"],
    [{ text: "a" }, { text: "b" }]);
  // The comparison and the concatenation in the body read the string of a
  // and the list of b, which fails at the operator in the body.
  assert.equal(call('%const $F $k ↦ ($k = "a")', "$F($x'k)"), "ok yes | grammar: p.md:5:20: = requires comparable operands of one type");
  assert.equal(call('%const $F $k ↦ (($k ++ "") = "a")', "$F($x'k)"), "ok yes | grammar: p.md:5:21: an operand of concatenation is of type list");
  assert.equal(call('%const $U 1', "$x'k = \"a\""), "ok yes | grammar: p.md:7:32: = requires comparable operands of one type");
  // A classifier receiver that a call binds has the table of its actual.
  // A reference to an absent class gives no match.
  const classify = '%const $F $b ↦ $b.classify("a")\'K';
  assert.equal(call(classify, "$F({K:{Never}})"), "ok no | ok no");
  assert.equal(call(classify, '$F({K:"a"})'), "ok yes | ok yes");
  // The table of a capture is the bag of its parse occurrence.
  assert.equal(call(classify, "$F($x'bag)"), "ok yes | ok no");
});

test("an expression actual of a template call in a query runs only where the template reads it", () => {
  /** @param {string} delimiter @param {string} owner @param {boolean} reads */
  const actual = (delimiter, owner, reads) => outcome([`%const $T ${delimiter}`, '%rule t(@X) "a"', ...(reads ? ['%conditions "a" ∈ @X'] : []),
    ...(owner === "text" ? ['%rule early "b"', '%rule text "a"'] : ['%rule text "a"', '%rule early "b"']), '%conditions $.parse(t(= "a".split($T)))']);
  // A query of a rule that the parse never reaches gives no error.
  assert.equal(actual("{K}", "early", true), "ok ");
  assert.equal(actual('","', "early", true), "ok ");
  // A template that never reads its argument never fails on it.
  assert.equal(actual("{K}", "text", false), "ok ");
  assert.equal(actual('","', "text", false), "ok ");
  // The recognizer cannot yet pass the expression to a template, so the
  // query refuses where the template reads the argument.
  assert.match(actual("{K}", "text", true), /^grammar: p\.md:\d+:25: the format 50 recognizer cannot yet pass this expression to a template/);
  assert.match(actual('","', "text", true), /^grammar: p\.md:\d+:25: the format 50 recognizer cannot yet pass this expression to a template/);
});

test("a gate around an operation makes its check wait for the invocation", () => {
  /** @param {string} decl @param {string} term */
  const gated = (decl, term) => outcome(["%const $OUTPUTS {}", decl, `%rule text "a" → {value:"v", image:"d", ${term}}`, "  %emit"],
    [{ features: [] }, { features: ["f"] }]);
  // The gate off skips the operand. The gate on runs it, where it fails or
  // gives its answer. A reference to an absent class gives no match.
  assert.equal(gated('%const $T {K:{Never}}', 'f? value:($T.classify("a")\'K ? "y" | "n")'), "ok v | ok n");
  assert.equal(gated('%const $E ""', 'f? value:"a".split($E).join()'), "ok v | grammar: p.md:6:53: split has an empty delimiter");
  assert.equal(gated('%const $L ["x"]', 'f? value:($L ++ "!")'), "ok v | grammar: p.md:6:51: an operand of concatenation is of type list");
  assert.equal(gated('%const $L "x"', 'f? value:($L ++ "!")'), "ok v | ok x!");
  // A stored number and an engine membership under a gate wait too.
  assert.equal(outcome(["%const $OUTPUTS {n}", '%rule text "a" → {f? n:(255 + 1), value:"v", image:"i"}', "  %emit"], [{ features: [] }, { features: ["f"] }]),
    "ok v | grammar: p.md:5:19: the stored number n can pass 255");
  assert.equal(outcome(["%const $OUTPUTS {_White_Space}", "%const $B {_White_Space}", '%rule text "a" → {f? *$B, value:"v", image:"d"}', "  %emit"],
    [{ features: [] }, { features: ["f"] }]), "ok v | grammar: p.md:6:19: a permission set such as $INPUTS cannot supply stored engine memberships");
});

test("an obligation reads the version that its use selects and the field that it demands", () => {
  /** @param {string[]} decls @param {string} term */
  const staged = (decls, term) => outcome(["%const $OUTPUTS {_White_Space}", ...decls, `%rule text "a" → ${term}`, "  %emit"],
    [{ props: {} }, { props: { K: true } }]);
  // A type that $INPUTS decides waits for the invocation.
  assert.equal(staged(['%const $B ($INPUTS.has(K) ? {k:["z"]} | {k:"s"})'], '{value:$B\'k ++ "!", image:"d"}'),
    "ok s! | grammar: p.md:6:27: an operand of concatenation is of type list");
  // The final version of $B installs a membership with no evidence, so the
  // splat fails where it runs, and so does a live field beside a sibling
  // that reads $INPUTS.
  const failure = /^grammar: p\.md:\d+:19: a permission set such as \$INPUTS cannot supply stored engine memberships \| grammar: /;
  assert.match(staged(["%const $B $INPUTS", "%redefine-const $B {_White_Space}"], '{*$B, value:"v", image:"d"}'), failure);
  assert.match(staged(["%const $B {_White_Space}"], '{*$B, value:"v", image:"d"}'), failure);
  assert.match(staged(["%const $B {x:{_White_Space}, other:$INPUTS}"], '{*$B\'x, value:"v", image:"d"}'), failure);
});

test("a mask that reads $INPUTS fails before recognition, also on an empty text", () => {
  const lines = ['%const $OUTPUTS ($INPUTS.has(K) ? {K:"x"} | {K:"y"})', '%rule text "a"'];
  assert.equal(outcome(lines, [{ text: "a" }, { text: "" }]),
    "grammar: p.md:4:46: $OUTPUTS cannot give the key K a value | grammar: p.md:4:46: $OUTPUTS cannot give the key K a value");
});
