// The visits that decide the binding test of a list (docs/engine.md, "4.
// Recognition"). A visit that binds a list in braces makes the test of it true
// for the rest of the proof, so a clause that this makes false ends the proof
// there. The answer that no visit bound the list waits for its end.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines @returns {any} */
const pipelineOf = lines => loaders.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $Config {Strict}", "%const $NOT $p ↦ ¬$p", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The input tokens of a row. `A+X` is a token with the tags A and X.
 * @param {string} written
 */
function tokensOf(written) {
  let offset = 0;
  return written.split(" ").map((tag, index) => {
    const text = tag.toLowerCase(), start = offset;
    offset += text.length + 1;
    return { text, props: Object.fromEntries(tag.split("+").map(key => [key, true])), span: [index, index + 1], source: [start, start + text.length] };
  });
}

/** @param {any} pipeline @param {string} input */
const resultOf = (pipeline, input) => {
  const tokens = tokensOf(input);
  return pipeline.parse(tokens.map(token => token.text).join(" "), { tokens });
};

/** @param {any} result "ok", the token of a rejection, or the kind of another error */
const verdictOf = result => result.ok ? "ok" : result.error.kind === "rejected" ? String(result.error.token) : result.error.kind;

/**
 * Each row has a condition, and the inputs with their verdicts.
 * @param {string} rule
 * @param {[string, string][]} rows
 * @param {string[]} [rest] the other rules
 */
const check = (rule, rows, rest = []) => {
  for (const [condition, expected] of rows) {
    const pipeline = pipelineOf([`%rule ${rule}`, `%conditions ${condition}`, ...rest]);
    const given = expected.split(", ").map(row => row.slice(0, row.lastIndexOf(" "))).map(input => `${input} ${verdictOf(resultOf(pipeline, input))}`);
    assert.equal(given.join(", "), expected, `${rule} with ${condition}`);
  }
};

test("a visit that binds the list decides its binding test", () => {
  check("text {$a:A | $c:B}", [
    ["¬$a", "A B 0, B A B 1, B B ok, A A 0"],
    ["¬$a.present", "A B 0, B A B 1, B B ok"],
    ["$NOT($a)", "A B 0, B A B 1, B B ok"],
    ["¬$a ∧ ¬$c", "A B 0, B A B 0, B B 0"],
    // The read of $a stands before the operand that decides.
    ["¬($a ∨ $c)", "A B 0, B A B 1, B B 2"],
  ]);
  check("text $o:O {$a:A | $c:B}", [
    ["$a ⟹ $o.has(X)", "O B A 2, O A B B 1, O B ok, O+X B A ok"],
    ["¬$a ∨ $o.has(X)", "O B A 2, O A B B 1, O B ok, O+X B A ok"],
    ["$o.has(X) ∨ ¬$a", "O B A 2, O A B B 1, O B ok, O+X B A ok"],
    ["¬$o.has(X) ⟹ ¬$a", "O B A 2, O A B B 1, O B ok, O+X B A ok"],
    ["¬($a ∧ ¬$o.has(X))", "O B A 2, O A B B 1, O B ok, O+X B A ok"],
    ["($a ∨ $o.has(Y)) ⟹ $o.has(X)", "O B A 2, O A B B 1, O B ok, O+X B A ok, O+Y B 2"],
  ]);
});

test("a clause waits for the list where no visit decides it", () => {
  check("text {$a:A | $c:B}", [
    ["$a", "A B ok, B A B ok, B B 2"],
    ["$a ⟹ ¬$c", "A B 2, A A ok, B B ok"],
    ["$a ⟹ $c", "A A 2, A B ok, B B ok"],
    ["¬$a ∨ ¬$c", "A B 2, A A ok, B B ok"],
    // An item test runs on its own visits, and the other parts at the end.
    ["¬$a ∧ $c.all($i ↦ $i.has(K))", "A B 1, B+K A 2, B+K ok"],
    ["$c.all($i ↦ $i.has(K)) ∧ ¬$a", "A B 1, B+K A 2, B+K ok"],
  ]);
  // A capture after the braces is not ready at the visit.
  check("text {$a:A | $c:B} $o:O", [
    ["¬$a", "B A O 1, A B O+X 0, B O ok"],
    ["$a ⟹ $o.has(X)", "B A O 2, B O ok, A B O+X ok"],
  ]);
  // A part that can fail keeps its place.
  check("text $o:O {$a:A | $c:B}", [
    ["$a ⟹ $o.flags.overlaps({X})", "O B A 3, O B ok, O+X B A ok"],
    ["$o.flags.overlaps({X}) ∧ ¬$a", "O B A 3, O+X B ok, O+X B A 3"],
    // The binding of $a decides before that part, so the visit reaches no part that can fail.
    ["¬$a ∧ $o.flags.overlaps({X})", "O B A 2, O+X B ok, O+X B A 2"],
  ]);
});

test("the place of the braces does not change the step", () => {
  const rows = "O B A 2, O B ok, O+X A";
  check("text $o:O ({$a:A | $c:B} ≻ Z)", [["¬$a", "O B A 2, O Z ok, O B ok"], ["$a ⟹ $o.has(X)", "O B A 2, O Z ok, O+X A ok"]]);
  check("text $o:O {($a:A ≻ $c:B)}", [["¬$a", `${rows} 1`], ["$a ⟹ $o.has(X)", `${rows} ok`]]);
  check("text $o:O {$a:A | $c:B} | $o:O Z", [["¬$a", "O B A 2, O Z ok, O B ok"], ["$a ⟹ $o.has(X)", "O B A 2, O Z ok, O+X A ok"]]);
  check("text $o:O [{$a:A | $c:B}] Z", [["¬$a", "O B A Z 2, O Z ok, O B Z ok"], ["$a ⟹ $o.has(X)", "O B A Z 2, O Z ok, O+X A Z ok"]]);
  check("text {$c:B / $a:A}", [["¬$a", "B A B 1, B ok"]]);
  check("text {$c:B {$a:A}}", [["¬$a", "B A B 1"]]);
  check("text {$c:B [$a:A]}", [["¬$a", "B A B 1, B B ok"]]);
  check("text $r:{$a:A | $c:B}", [["¬$a", "B A B 1, B B ok"]]);
});

test("an optional capture is ready before the braces", () => {
  check("text $o:O [$a:A] $c:B", [["¬$a", "O A B 1, O B ok"], ["$a ⟹ $o.has(X)", "O A B 1, O+X A B ok"], ["$a", "O A B ok, O B 1"]]);
  check("text $o:O [$a:A] {$c:B}", [["¬$a", "O A B 1, O B ok"], ["$a ⟹ ¬$c", "O A B 2, O B ok"], ["¬$c", "O A B 2, O B 1"]]);
});

test("a compound capture binds at the end of its visit", () => {
  check("text {$a:(A Z) | $c:B}", [["¬$a", "B A Z B 2, B B ok"]]);
  check("text {$a:(A Z) | A B | $c:B}", [["¬$a", "A Z B 1, A B B ok"]]);
  // An omitted optional still binds its compound capture.
  check("text {$a:[A] $c:B}", [["¬$a", "A B 1, B B 0"], ["$a", "A B ok, B B ok"]]);
});

test("a template instance, a diagnostic rule and a constant keep the step", () => {
  const rule = "m(@P) {$a:@P | $c:B}";
  check("text m(A)", [["$.starts-input", "A B 0, B A B 1, B B ok"]], [`%rule ${rule}`, "%conditions ¬$a"]);
  check("text m(A) | O m(Z)", [["$.starts-input", "B A B 1, O B Z 2, O B B ok"]], [`%rule ${rule}`, "%conditions ¬$a"]);
  check("text wrong", [["$.starts-input", "B A B 1, B B reported"]], ["%rule wrong {$a:A | $c:B}", "%conditions ¬$a", '  %error "message"']);
  check("text {$a:A | $c:B}", [
    ["$Config.has(Strict) ⟹ ¬$a", "B A B 1, B B ok"],
    ["$Config.has(Loose) ⟹ ¬$a", "B A B ok, B B ok"],
    ["$Config.has(Loose) ∨ ¬$a", "B A B 1, B B ok"],
  ]);
});

test("a proof that ends at a binding visit forbids no omission", () => {
  for (const [condition, accepted] of /** @type {[string, boolean][]} */ ([["$c", false], ["$a", false], ["¬$a", true], ["$NOT($a)", true]])) {
    const pipeline = pipelineOf(["%rule text $s:all", "%conditions $s.parse(r)", "%rule all {W | A | T}", "%rule r {$c:w [$a:A] [+T]} $z:fin", `%conditions ${condition}`, "%rule w W", "%rule fin A T"]);
    assert.equal(resultOf(pipeline, "W A T").ok, accepted, condition);
  }
});

test("a rejection at a binding visit offers no terminal that the clause forbids", () => {
  for (const [condition, input, token, terminals] of /** @type {[string, string, number, string][]} */ ([
    ["¬$a", "O A B Z", 2, ""],
    ["¬$a", "O B O", 2, "A B Z"],
    // These clauses wait for the list, so another item can follow.
    ["$a ⟹ ¬$c", "O A B Z", 3, "A B"],
    ["$a", "O B Z", 2, "A B"],
  ])) {
    const { error } = resultOf(pipelineOf(["%rule text $o:O {$a:first | $c:B} $z:Z", `%conditions ${condition}`, "%rule first A"]), input);
    assert.equal(error.token, token, condition);
    assert.equal(error.expected.map((/** @type {any} */ each) => each.terminal).sort().join(" "), terminals, condition);
  }
});
