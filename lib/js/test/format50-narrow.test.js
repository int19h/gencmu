// The narrow guarantee of format 50: the loader rejects a grammar only by
// its written form, its bindings, a duplicate direct entry or a closed
// final role. Every other operation fails where a parse reaches its fault
// (docs/engine.md, "Load and specialization"). Each case gives the outcome of one input. A
// case of shared clauses or neighbor targets also gives the notes of the
// audit, which change no outcome.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { audit } from "../src/diagnostics.js";
import { hooks, newWork } from "../src/testing.js";

const loaders = loaderForNotation(50);

/** @param {string[]} lines */
function pipelineOf(lines) {
  return loaders.loadPipelineSources({ "p.md": ["```jbogenbau", ...lines, "```", ""].join("\n") }, "p.md");
}

/**
 * The caller tokens of a case, each with its text and its keys.
 * @param {any[]} list
 */
function tokens(list) {
  return list.map((props, index) => ({ text: props.text ?? "t", props: Object.fromEntries(Object.entries(props).filter(([key]) => key !== "text")),
    span: [index, index + 1], source: [index * 2, index * 2 + 1] }));
}

/**
 * The outcome of a case: its load error, its parse error, or the value and
 * the image of each published token.
 * @param {any} item
 */
function outcome(item) {
  let pipeline;
  try {
    pipeline = pipelineOf(item.lines);
  } catch (/** @type {any} */ error) {
    return `load: ${error.message}`;
  }
  const result = item.list ? pipeline.parse(item.list.map((/** @type {any} */ token) => token.text ?? "t").join(" "), { tokens: tokens(item.list), ...item.options })
    : pipeline.parse(item.text, item.options);
  if (!result.ok) return `${result.error.kind}: ${result.error.message}`;
  return `ok [${(result.stages.at(-1).output ?? []).map((/** @type {any} */ token) => `${token.props.value("value")}/${token.props.value("image")}`).join(" ")}]`;
}

/**
 * The kinds of the notes of the audit of a case.
 * @param {string[]} lines
 */
function notes(lines) {
  return audit(pipelineOf(lines)).flatMap(stage => (/** @type {any} */ (stage).notes50 ?? []).map((/** @type {any} */ note) => note.kind));
}


/** @type {any[]} */
const ROUTES_AND_COMPOUND_USES = [
  {"name": "route twice, both bind", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text [$x:A] $x:B"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "grammar: p.md:6:1: a route binds $x twice"},
  {"name": "route twice, one binds", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text [$x:A] $x:B"], "list": [{"text": "b", "B": true}], "expected": "ok []"},
  {"name": "route twice in a subset", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:A & $x:B"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "grammar: p.md:6:1: a route binds $x twice"},
  {"name": "route once in a subset", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:A & $x:B"], "list": [{"text": "a", "A": true}], "expected": "ok []"},
  {"name": "exclusive branches", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text A ($x:B | $x:C)", "%conditions $x'B ∨ $x'C"], "list": [{"text": "a", "A": true}, {"text": "c", "C": true}], "expected": "ok []"},
  {"name": "nested label", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:{$x:A}"], "list": [{"text": "a", "A": true}, {"text": "a", "A": true}], "expected": "grammar: p.md:6:1: a route binds a capture twice"},
  {"name": "nested label, no input", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:{$x:A}"], "list": [{"text": "b", "B": true}], "expected": "rejected: the main stage could not continue at token 0; expected A"},
  {"name": "nested compounds", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $o:($o:(A B) C)"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}, {"text": "c", "C": true}], "expected": "grammar: p.md:6:1: a route binds a capture twice"},
  {"name": "primary on one route only, other route", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:(^A | B)"], "list": [{"text": "b", "B": true}], "expected": "grammar: p.md:6:1: each route must have one primary or every route must have none"},
  {"name": "primary on one route only, its route", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:(^A | B)"], "list": [{"text": "a", "A": true}], "expected": "ok []"},
  {"name": "primary missing in a choice", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text (^A | B) C"], "list": [{"text": "b", "B": true}, {"text": "c", "C": true}], "expected": "grammar: p.md:6:1: each route must have one primary or every route must have none"},
  {"name": "two primaries", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text ^A ^B"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "grammar: p.md:6:1: a route has more than one primary"},
  {"name": "zero-width error production, reached", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\" empty", "%rule empty ε %error \"empty\""], "text": "a", "expected": "grammar: p.md:6:1: an error production of empty can match no tokens"},
  {"name": "zero-width error production, unused", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\"", "%rule empty ε %error \"empty\""], "text": "a", "expected": "ok []"},
  {"name": "empty item of braces", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text {[A]}"], "list": [{"text": "a", "A": true}], "expected": "grammar: p.md:6:1: an item of braces in text can match no tokens"},
  {"name": "empty item of braces, unused rule", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text B", "%rule other {[A]}"], "list": [{"text": "b", "B": true}], "expected": "ok []"},
  {"name": "node equality, compound left", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:(A B) $y:Y", "%conditions $x ≅ $y"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}, {"text": "y", "Y": true}], "expected": "grammar: p.md:7:16: node equality cannot compare the compound binding $x"},
  {"name": "node equality, compound right", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:(A B) $y:Y", "%conditions $y ≇ $x"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}, {"text": "y", "Y": true}], "expected": "grammar: p.md:7:16: node equality cannot compare the compound binding $x"},
  {"name": "node equality, item of compounds", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text {P $x:(A B) D} $y:Y", "%conditions $x.any(' ≅ $y)"], "list": [{"text": "p", "P": true}, {"text": "a", "A": true}, {"text": "b", "B": true}, {"text": "d", "D": true}, {"text": "y", "Y": true}], "expected": "grammar: p.md:7:22: node equality cannot compare an item that is a compound binding"},
  {"name": "node equality, compound, not reached", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text $x:(A B) $y:Y", "%conditions $x ≅ $y"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "rejected: the main stage could not continue at token 2; expected Y"},
  {"name": "braced compound item", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text", "  | P $x:(A B)", "  | Q $x:Z", "%emit $x{image: value: \"x\"}"], "list": [{"text": "p", "P": true}, {"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "grammar: p.md:9:7: a braced item cannot take the compound binding $x as its part"},
  {"name": "braced plain item on its route", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text", "  | P $x:(A B)", "  | Q $x:Z", "%emit $x{image: value: \"x\"}"], "list": [{"text": "q", "Q": true}, {"text": "z", "Z": true}], "expected": "ok [x/x]"},
  {"name": "item predicate holds", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text {$x:A} B", "%conditions $x.all($i ↦ $i'A)"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "ok []"},
  {"name": "item predicate fails", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text {$x:A} B", "%conditions $x.all($i ↦ $i'B)"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "rejected: the main stage could not continue at token 0; expected A"},
  {"name": "items of two braces", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text {$x:A} {$y:B}", "%conditions $x.all($i ↦ $i'A) ∧ $y.all($j ↦ $j'B)"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "ok []"},
  {"name": "items and a later capture", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text {P $x:A D} $y:Y", "%conditions $x.any($i ↦ $i'A) ∧ $y'A"], "list": [{"text": "p", "P": true}, {"text": "a", "A": true}, {"text": "d", "D": true}, {"text": "y", "Y": true}], "expected": "grammar: p.md:7:15: the format 50 recognizer cannot yet run this predicate on the items of its braces, because the condition needs its answer for the whole list"},
  {"name": "shared presence test", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text → {¬$x? Missing}", "  | $x:(A A)", "  | B", "%conditions $'Missing"], "list": [{"text": "b", "B": true}], "expected": "ok []"},
  {"name": "own term reads another alternative", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}", "%rule text", "  | $x:(A A)", "  | B → {($x.span)? K}"], "list": [{"text": "b", "B": true}], "expected": "load: p.md:8:13: $x is absent from this expansion"},
];

for (const item of ROUTES_AND_COMPOUND_USES) {
  test(`routes and compound uses: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
    if (item.notes) assert.deepEqual(notes(item.lines), item.notes);
  });
}

/** @type {any[]} */
const SHARED_CLAUSES_AND_NEIGHBOR_TARGETS = [
  {"name": "dead target", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A", "%conditions $x.followed-by(dead)", "%rule dead B"], "list": [{"text": "a", "A": true}], "expected": "rejected: the main stage could not continue at token 0; expected A", "notes": ["unreachable-target"]},
  {"name": "dead target negated", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A", "%conditions ¬$x.followed-by(dead)", "%rule dead B"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": ["unreachable-target"]},
  {"name": "dead target undeclared", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A", "%conditions $x.followed-by(dead)"], "list": [{"text": "a", "A": true}], "expected": "load: p.md:5:1: stage main: dead is not a rule of stage main"},
  {"name": "clause on no unit, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B", "%conditions $x'value = $y'value"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "clause on no unit, B", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B", "%conditions $x'value = $y'value"], "list": [{"text": "b", "B": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "clause on no unit, unknown capture", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B", "%conditions $x'value = $z'value"], "list": [{"text": "a", "A": true}], "expected": "load: p.md:6:26: $z is captured by no alternative of text"},
  {"name": "third alternative, unequal", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B | $x:A $y:B", "%conditions $x'value = $y'value"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "rejected: the main stage could not continue at token 1; expected B", "notes": []},
  {"name": "third alternative, equal", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B | $x:A $y:B", "%conditions $x'value = $y'value"], "list": [{"text": "a", "A": true}, {"text": "a", "B": true}], "expected": "ok []", "notes": []},
  {"name": "third alternative, singleton", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B | $x:A $y:B", "%conditions $x'value = $y'value"], "list": [{"text": "b", "B": true}], "expected": "ok []", "notes": []},
  {"name": "unbuilt neighbor", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A B", "%conditions $x.followed-by(UNBUILT)"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true, "UNBUILT": true}], "expected": "rejected: the main stage could not continue at token 1; expected B", "notes": ["unreachable-target"]},
  {"name": "empty constant clause, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A | $y:C", "%conditions (($x.flags ∩ {Q}) ∪ ($E ∩ $y.flags)) ≠ {}"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "empty constant clause, A Q", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A | $y:C", "%conditions (($x.flags ∩ {Q}) ∪ ($E ∩ $y.flags)) ≠ {}"], "list": [{"text": "a", "A": true, "Q": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "nonempty constant clause, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {B}", "%rule text $x:A | $y:C", "%conditions (($x.flags ∩ {Q}) ∪ ($E ∩ $y.flags)) ≠ {}"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "input constant clause, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E ($INPUTS ∩ {Zz})", "%rule text $x:A | $y:C", "%conditions (($x.flags ∩ {Q}) ∪ ($y.flags ∩ $E)) ≠ {}"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "difference clause, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A | $y:C", "%conditions (($x.flags ∩ {Q}) ∪ ($E ∖ $y.flags)) ≠ {}"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "both operands, A C without Q", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A | $y:C | $x:A $y:C", "%conditions (($x.flags ∩ {Q}) ∪ ($E ∩ $y.flags)) ≠ {}"], "list": [{"text": "a", "A": true}, {"text": "c", "C": true}], "expected": "rejected: the main stage could not continue at token 1", "notes": []},
  {"name": "both operands, A C with Q", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A | $y:C | $x:A $y:C", "%conditions (($x.flags ∩ {Q}) ∪ ($E ∩ $y.flags)) ≠ {}"], "list": [{"text": "a", "A": true, "Q": true}, {"text": "c", "C": true}], "expected": "ok []", "notes": []},
  {"name": "binding guard, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A | $y:C", "%conditions ($x.flags ∩ {Q}) ≠ {} ∨ ($y ∧ ($E ∩ $y.flags) ≠ {})"], "list": [{"text": "a", "A": true}], "expected": "rejected: the main stage could not continue at token 0; expected A, C", "notes": []},
  {"name": "binding guard, A Q", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text $x:A | $y:C", "%conditions ($x.flags ∩ {Q}) ≠ {} ∨ ($y ∧ ($E ∩ $y.flags) ≠ {})"], "list": [{"text": "a", "A": true, "Q": true}], "expected": "ok []", "notes": []},
  {"name": "shared term splat", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E {}", "%rule text → {value: \"v\", image: \"i\", *($E ∩ $y.flags)}", "  | $x:A", "  | $y:C", "%emit"], "list": [{"text": "a", "A": true}], "expected": "grammar: p.md:6:48: $y is absent from this expansion", "notes": []},
  {"name": "ranked options, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ($x:A ≻ $y:B)", "%conditions $x'value = $y'value"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "ranked options, B", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ($x:A ≻ $y:B)", "%conditions $x'value = $y'value"], "list": [{"text": "b", "B": true}], "expected": "ok []", "notes": ["inert-clause"]},
  {"name": "three ranked options, A B unequal", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ($x:A ≻ $y:B ≻ $x:A $y:B)", "%conditions $x'value = $y'value"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "rejected: the main stage could not continue at token 1; expected B", "notes": []},
  {"name": "three ranked options, A B equal", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ($x:A ≻ $y:B ≻ $x:A $y:B)", "%conditions $x'value = $y'value"], "list": [{"text": "a", "A": true}, {"text": "a", "B": true}], "expected": "ok []", "notes": []},
  {"name": "three ranked options, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ($x:A ≻ $y:B ≻ $x:A $y:B)", "%conditions $x'value = $y'value"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": []},
  {"name": "binding test first, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:C", "%conditions $y ∧ $y.span.tokens!'value.join() = \"b\""], "list": [{"text": "a", "A": true}], "expected": "rejected: the main stage could not continue at token 0; expected C", "notes": []},
  {"name": "binding test last, A", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:C", "%conditions $y.span.tokens!'value.join() = \"b\" ∧ $y"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": []},
  {"name": "binding test first, C b", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:C", "%conditions $y ∧ $y.span.tokens!'value.join() = \"b\""], "list": [{"text": "b", "C": true}], "expected": "ok []", "notes": []},
  {"name": "binding test last, C z", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:C", "%conditions $y.span.tokens!'value.join() = \"b\" ∧ $y"], "list": [{"text": "z", "C": true}], "expected": "rejected: the main stage could not continue at token 0; expected A, C", "notes": []},
];

for (const item of SHARED_CLAUSES_AND_NEIGHBOR_TARGETS) {
  test(`shared clauses and neighbor targets: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
    if (item.notes) assert.deepEqual(notes(item.lines), item.notes);
  });
}

/** @type {any[]} */
const ATTEMPTS_TO_DISPROVE_THE_GUARANTEE = [
  {"name": "same endpoints, valued edge survives", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule r A → {K} | A → {K: []}", "%rule text $x:r", "%conditions ¬$x'K"], "list": [{"text": "a", "A": true}], "expected": "ok []", "notes": []},
  {"name": "unequal value after a true disjunct", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule r \"a\" → {value: \"z\", image: \"a\"}", "%rule text $x:r", "%conditions $x ∨ $x'value = \"z\""], "text": "a", "expected": "ok []", "notes": []},
  {"name": "unequal value before the disjunct", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule r \"a\" → {value: \"z\", image: \"a\"}", "%rule text $x:r", "%conditions $x'value = \"z\" ∨ $x"], "text": "a", "expected": "grammar: p.md:7:15: the read of the value of $x in recognition has no proof that the value equals the join of its input: r: alternative 1 writes or keeps a value that is not the join of its input", "notes": []},
  {"name": "final mask after a valued one", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {K: \"bad\"}", "%redefine-const $OUTPUTS {*$OUTPUTS, ¬K}", "%rule text \"a\"", "%emit"], "text": "a", "expected": "ok [a/a]", "notes": []},
  {"name": "empty split in an unused template", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule t(@X) @X → {k: \"a\".split(\"\").join()}", "%rule text \"a\""], "text": "a", "expected": "ok []", "notes": []},
  {"name": "empty split after a true disjunct", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:\"a\"", "%conditions $x ∨ \"a\".split(\"\").present"], "text": "a", "expected": "ok []", "notes": []},
  {"name": "membership under a disabled gate", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%features f", "%rule text \"a\" → {value: \"a\", image: \"a\", f? value: (\"a\" ∈ [1] ? \"yes\" | \"no\")}", "%emit"], "text": "a", "options": {"withoutFeatures": ["f"]}, "expected": "ok [a/a]", "notes": []},
  {"name": "membership under an enabled gate", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%features f", "%rule text \"a\" → {value: \"a\", image: \"a\", f? value: (\"a\" ∈ [1] ? \"yes\" | \"no\")}", "%emit"], "text": "a", "expected": "grammar: p.md:6:58: ∈ requires compatible operands", "notes": []},
  {"name": "missing edge beside a real one", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $LEX {A: \"a\", B: {A, Missing}, C: {Missing}}", "%const $OUTPUTS {*$LEX.keys}", "%rule text ^$x:\"a\" → {*$LEX.classify($x'value)}", "%emit"], "text": "a", "expected": "ok [a/a]", "notes": ["class-reference"]},
  {"name": "missing edge and a bare class", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $LEX {A: \"a\", B: {A, Missing}, C: {Missing}, D}", "%const $OUTPUTS {*$LEX.keys}", "%rule text ^$x:\"a\" → {*$LEX.classify($x'value)}", "%emit"], "text": "a", "expected": "grammar: p.md:4:53: the class D of $LEX has no value: an effective classifier entry cannot be bare", "notes": ["class-reference"]},
  {"name": "absent capture, binding test first", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B", "%conditions $y ∧ \"a\".split(\"\").present"], "list": [{"text": "a", "A": true}], "expected": "rejected: the main stage could not continue at token 0; expected B", "notes": []},
  {"name": "absent capture, split first", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A | $y:B", "%conditions \"a\".split(\"\").present ∧ $y"], "list": [{"text": "a", "A": true}], "expected": "grammar: p.md:6:16: split has an empty delimiter", "notes": []},
  {"name": "live target beside a dead one", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A B", "%conditions $x.followed-by(B | dead)", "%rule dead C"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "ok []", "notes": ["unreachable-target"]},
  {"name": "live target beside a dead one, negated", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:A B", "%conditions ¬$x.followed-by(B | dead)", "%rule dead C"], "list": [{"text": "a", "A": true}, {"text": "b", "B": true}], "expected": "rejected: the main stage could not continue at token 1; expected B", "notes": ["unreachable-target"]},
];

for (const item of ATTEMPTS_TO_DISPROVE_THE_GUARANTEE) {
  test(`attempts to disprove the guarantee: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
    if (item.notes) assert.deepEqual(notes(item.lines), item.notes);
  });
}

/** @type {any[]} */
const CHANGED_VERDICTS_OF_THE_EARLIER_CATALOGUE = [
  {"name": "membership int list", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $A \"a\"", "%const $B [1]", "%rule text \"a\" → {value:($A ∈ $B ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "grammar: p.md:7:29: ∈ requires compatible operands"},
  {"name": "membership string list", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $A \"a\"", "%const $B [\"a\"]", "%rule text \"a\" → {value:($A ∈ $B ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "named key set", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $A {K}", "%const $B [{K}]", "%rule text \"a\" → {value:($A ∈ $B ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "nested list", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $A [1]", "%const $B [[1]]", "%rule text \"a\" → {value:($A ∈ $B ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "join", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $B [1]", "%const $A 1", "%const $I $x ↦ $x", "%rule text \"a\" → {value:$B.join(),image:\"d\"}", "  %emit"], "text": "a", "expected": "grammar: p.md:8:27: .join() needs a list of strings"},
  {"name": "list splat", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $B [1]", "%const $A 1", "%const $I $x ↦ $x", "%rule text \"a\" → {value:[*$A].join(),image:\"d\"}", "  %emit"], "text": "a", "expected": "grammar: p.md:8:26: a list splat needs a list"},
  {"name": "any", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $B [1]", "%const $A 1", "%const $I $x ↦ $x", "%rule text \"a\" → {value:($B.any($I) ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "grammar: p.md:8:28: this operand does not have a truth value"},
  {"name": "string join", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $B [1]", "%const $A 1", "%const $I $x ↦ $x", "%rule text \"a\" → {value:[\"a\"].join(),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [a/d]"},
  {"name": "entry off", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $L [\"z\"]", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($L ++ \"!\")}", "  %emit"], "text": "a", "options": {"features": []}, "expected": "ok [v/d]"},
  {"name": "alternative off", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $L [\"z\"]", "%rule text f? \"a\" → {value:($L ++ \"!\"),image:\"d\"} | \"a\" → {value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "options": {"features": []}, "expected": "ok [v/d]"},
  {"name": "item off", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $L [\"z\"]", "%rule text \"a\" → {value:\"v\",image:\"d\"}", "  %emit f? ${value:($L ++ \"!\"),image:\"d\"}, ¬f? $"], "text": "a", "options": {"features": []}, "expected": "load: p.md:7:44: only a braced item can select the whole rule"},
  {"name": "inline off", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:([\"z\"] ++ \"!\")}", "  %emit"], "text": "a", "options": {"features": []}, "expected": "ok [v/d]"},
  {"name": "entry on", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $L [\"z\"]", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($L ++ \"!\")}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "grammar: p.md:6:49: an operand of concatenation is of type list"},
  {"name": "alternative on", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $L [\"z\"]", "%rule text f? \"a\" → {value:($L ++ \"!\"),image:\"d\"} | \"a\" → {value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "ambiguous: the main stage's text has two best readings, a tie"},
  {"name": "item on", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $L [\"z\"]", "%rule text \"a\" → {value:\"v\",image:\"d\"}", "  %emit f? ${value:($L ++ \"!\"),image:\"d\"}, ¬f? $"], "text": "a", "options": {"features": ["f"]}, "expected": "load: p.md:7:44: only a braced item can select the whole rule"},
  {"name": "inline on", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:([\"z\"] ++ \"!\")}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "grammar: p.md:5:55: an operand of concatenation is of type list"},
  {"name": "unused computed", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E \"\"", "%const $B {f? k:\"a\".split((\"\" ++ \"\")).join()}", "%rule text \"a\" → {value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [v/d]"},
  {"name": "splat computed", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E \"\"", "%const $B {f? k:\"a\".split((\"\" ++ \"\")).join()}", "%rule text \"a\" → {*$B,value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [v/d]"},
  {"name": "forced computed", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {k}", "%const $E \"\"", "%const $B {f? k:\"a\".split((\"\" ++ \"\")).join()}", "%rule text \"a\" → {*$B,value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "grammar: p.md:6:20: split has an empty delimiter"},
  {"name": "unused named", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E \"\"", "%const $B {f? k:\"a\".split($E).join()}", "%rule text \"a\" → {value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [v/d]"},
  {"name": "splat named", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E \"\"", "%const $B {f? k:\"a\".split($E).join()}", "%rule text \"a\" → {*$B,value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [v/d]"},
  {"name": "forced named", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {k}", "%const $E \"\"", "%const $B {f? k:\"a\".split($E).join()}", "%rule text \"a\" → {*$B,value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "grammar: p.md:6:20: split has an empty delimiter"},
  {"name": "unused comma", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E \"\"", "%const $B {f? k:\"a\".split(\",\").join()}", "%rule text \"a\" → {value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [v/d]"},
  {"name": "splat comma", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $E \"\"", "%const $B {f? k:\"a\".split(\",\").join()}", "%rule text \"a\" → {*$B,value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [v/d]"},
  {"name": "forced comma", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {k}", "%const $E \"\"", "%const $B {f? k:\"a\".split(\",\").join()}", "%rule text \"a\" → {*$B,value:\"v\",image:\"d\"}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "ok [v/d]"},
  {"name": "replaced gate", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $B {f? K}", "%redefine-const $B {K}", "%features f", "  %conditions $B.has(K)", "%rule text \"a\""], "text": "a", "expected": "ok []"},
  {"name": "only K", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $B {K}", "%features f", "  %conditions $B.has(K)", "%rule text \"a\""], "text": "a", "expected": "ok []"},
  {"name": "self splat", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $B {f? K}", "%redefine-const $B {*$B}", "%features f", "  %conditions $B.has(K)", "%rule text \"a\""], "text": "a", "expected": "grammar: p.md:4:12: a %features condition cannot read the gate f of its own stage, which $B reads"},
  {"name": "union", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS ({*$INPUTS,¬K} ∪ {})", "%rule text \"a\" → {value:\"a\",image:\"a\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $T {*($INPUTS ∩ {K}),¬K,F:{K},G:\"a\"}", "%rule text $x:_ → {value:($T.classify(\"a\")'G ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "intersection", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS ({*$INPUTS,¬K} ∩ $INPUTS)", "%rule text \"a\" → {value:\"a\",image:\"a\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $T {*($INPUTS ∩ {K}),¬K,F:{K},G:\"a\"}", "%rule text $x:_ → {value:($T.classify(\"a\")'G ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "difference", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS ({*$INPUTS,¬K} ∖ {})", "%rule text \"a\" → {value:\"a\",image:\"a\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $T {*($INPUTS ∩ {K}),¬K,F:{K},G:\"a\"}", "%rule text $x:_ → {value:($T.classify(\"a\")'G ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "difference union", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS (($INPUTS ∖ {K}) ∪ {})", "%rule text \"a\" → {value:\"a\",image:\"a\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $T {*($INPUTS ∩ {K}),¬K,F:{K},G:\"a\"}", "%rule text $x:_ → {value:($T.classify(\"a\")'G ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "K", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {K}", "%rule text \"a\" → {value:\"a\",image:\"a\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $T {*($INPUTS ∩ {K}),¬K,F:{K},G:\"a\"}", "%rule text $x:_ → {value:($T.classify(\"a\")'G ? \"yes\" | \"no\"),image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [yes/d]"},
  {"name": "two-route {k} a", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {k}", "%rule text ^\"a\" → {¬k, value:\"a\", image:\"a\"} | ^\"b\" → {k:\"s\", value:\"b\", image:\"b\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ^$x:_ → {$x.has(k)? value:$x'k}", "  %emit"], "text": "a", "expected": "ok [a/a]"},
  {"name": "two-route {k} b", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {k}", "%rule text ^\"a\" → {¬k, value:\"a\", image:\"a\"} | ^\"b\" → {k:\"s\", value:\"b\", image:\"b\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ^$x:_ → {$x.has(k)? value:$x'k}", "  %emit"], "text": "b", "expected": "ok [s/b]"},
  {"name": "two-route {*$INPUTS,k} a", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {*$INPUTS,k}", "%rule text ^\"a\" → {¬k, value:\"a\", image:\"a\"} | ^\"b\" → {k:\"s\", value:\"b\", image:\"b\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ^$x:_ → {$x.has(k)? value:$x'k}", "  %emit"], "text": "a", "expected": "ok [a/a]"},
  {"name": "two-route {*$INPUTS,k} b", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {*$INPUTS,k}", "%rule text ^\"a\" → {¬k, value:\"a\", image:\"a\"} | ^\"b\" → {k:\"s\", value:\"b\", image:\"b\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ^$x:_ → {$x.has(k)? value:$x'k}", "  %emit"], "text": "b", "expected": "ok [s/b]"},
  {"name": "selected off", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $OLD {t:{Gone:\"a\"}}", "%const $BOX {*$OLD.select({u}),t:{K:{Gone}}}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($BOX't.classify(\"a\")'K ? \"yes\" | \"no\")}", "  %emit"], "text": "a", "options": {"features": []}, "expected": "ok [v/d]"},
  {"name": "selected on", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $OLD {t:{Gone:\"a\"}}", "%const $BOX {*$OLD.select({u}),t:{K:{Gone}}}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($BOX't.classify(\"a\")'K ? \"yes\" | \"no\")}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "ok [no/d]"},
  {"name": "no splat off", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $OLD {t:{Gone:\"a\"}}", "%const $BOX {t:{K:{Gone}}}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($BOX't.classify(\"a\")'K ? \"yes\" | \"no\")}", "  %emit"], "text": "a", "options": {"features": []}, "expected": "ok [v/d]"},
  {"name": "no splat on", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $OLD {t:{Gone:\"a\"}}", "%const $BOX {t:{K:{Gone}}}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($BOX't.classify(\"a\")'K ? \"yes\" | \"no\")}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "ok [no/d]"},
  {"name": "unfiltered off", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $OLD {t:{Gone:\"a\"}}", "%const $BOX {*$OLD,t:{K:{Gone}}}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($BOX't.classify(\"a\")'K ? \"yes\" | \"no\")}", "  %emit"], "text": "a", "options": {"features": []}, "expected": "ok [v/d]"},
  {"name": "unfiltered on", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $OLD {t:{Gone:\"a\"}}", "%const $BOX {*$OLD,t:{K:{Gone}}}", "%rule text \"a\" → {value:\"v\",image:\"d\",f? value:($BOX't.classify(\"a\")'K ? \"yes\" | \"no\")}", "  %emit"], "text": "a", "options": {"features": ["f"]}, "expected": "ok [no/d]"},
  {"name": "child emit true", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {k}", "%rule leaf \"a\" → {k,value:\"z\",image:\"z\"}", "  %emit", "%rule text leaf → {k:\"s\",value:\"v\",image:\"d\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:_ → {value:$x'k ++ \"!\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [s!/d]"},
  {"name": "child emit false", "lines": ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {k}", "%rule leaf \"a\" → {k,value:\"z\",image:\"z\"}", "%rule text leaf → {k:\"s\",value:\"v\",image:\"d\"}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text $x:_ → {value:$x'k ++ \"!\",image:\"d\"}", "  %emit"], "text": "a", "expected": "ok [s!/d]"},
  {"name": "termless ab", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\" \"b\"", "  %emit"], "text": "ab", "expected": "grammar: p.md:5:1: the token of text can have no value"},
  {"name": "termless nonmatch", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\" \"b\"", "  %emit"], "text": "ax", "expected": "rejected: the main stage could not continue at token 1; expected \"b\""},
  {"name": "epsilon", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text ε", "  %emit"], "text": "", "expected": "grammar: p.md:5:1: the token of text can have no value"},
  {"name": "strings", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\" \"b\" → {value:\"v\",image:\"i\"}", "  %emit"], "text": "ab", "expected": "ok [v/i]"},
  {"name": "store 254 + 1", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {n}", "%rule tok(@X) \"a\" → {n:@X,value:\"v\",image:\"i\"}", "  %emit", "%rule text tok(= (254 + 1))"], "text": "a", "expected": "ok [v/i]"},
  {"name": "store 255 + 1", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {n}", "%rule tok(@X) \"a\" → {n:@X,value:\"v\",image:\"i\"}", "  %emit", "%rule text tok(= (255 + 1))"], "text": "a", "expected": "grammar: p.md:5:22: the stored number n can pass 255"},
  {"name": "permission {}", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $P {}", "%rule tok(@X) \"a\" → {*@X,value:\"v\",image:\"i\"}", "  %emit", "%rule text tok($P)"], "text": "a", "expected": "ok [v/i]"},
  {"name": "permission {_White_Space}", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $P {_White_Space}", "%rule tok(@X) \"a\" → {*@X,value:\"v\",image:\"i\"}", "  %emit", "%rule text tok($P)"], "text": "a", "expected": "grammar: p.md:6:22: a permission set such as $INPUTS cannot supply stored engine memberships"},
  {"name": "J", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule r _ → {value:$.span.tokens!'value.join(),image:\"d\"}", "%rule text $r:r → {value:$r'value,image:\"d\"}", "  %conditions $r'value = \"a\"", "  %emit"], "list": [{"text": "a"}], "expected": "ok [a/d]"},
  {"name": "J empty", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule r _ → {value:$.span.tokens!'value.join() ++ \"\",image:\"d\"}", "%rule text $r:r → {value:$r'value,image:\"d\"}", "  %conditions $r'value = \"a\"", "  %emit"], "list": [{"text": "a"}], "expected": "ok [a/d]"},
  {"name": "J alias empty", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $Q \"\"", "%rule r _ → {value:$.span.tokens!'value.join() ++ $Q,image:\"d\"}", "%rule text $r:r → {value:$r'value,image:\"d\"}", "  %conditions $r'value = \"a\"", "  %emit"], "list": [{"text": "a"}], "expected": "ok [a/d]"},
  {"name": "function", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $F $n ↦ $n.span.tokens!'value.join()", "%rule r _ → {value:$F($),image:\"d\"}", "%rule text $r:r → {value:$r'value,image:\"d\"}", "  %conditions $r'value = \"a\"", "  %emit"], "list": [{"text": "a"}], "expected": "ok [a/d]"},
  {"name": "J q", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $Q \"q\"", "%rule r _ → {value:$.span.tokens!'value.join() ++ $Q,image:\"d\"}", "%rule text $r:r → {value:$r'value,image:\"d\"}", "  %conditions $r'value = \"a\"", "  %emit"], "list": [{"text": "a"}], "expected": "grammar: p.md:8:17: the read of the value of $r in recognition has no proof that the value equals the join of its input: r: alternative 1 writes or keeps a value that is not the join of its input"},
  {"name": "plain", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule body \"a\" → {value:\"v\",image:\"d\"}", "%rule text \"a\"", "  %conditions $.parse(body).any($x ↦ $x'image = \"d\")"], "text": "a", "expected": "ok []"},
  {"name": ",*{}", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule body \"a\" → {value:\"v\",image:\"d\",*{}}", "%rule text \"a\"", "  %conditions $.parse(body).any($x ↦ $x'image = \"d\")"], "text": "a", "expected": "ok []"},
  {"name": ",*{K}", "lines": ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule body \"a\" → {value:\"v\",image:\"d\",*{K}}", "%rule text \"a\"", "  %conditions $.parse(body).any($x ↦ $x'image = \"d\")"], "text": "a", "expected": "ok []"},
];

for (const item of CHANGED_VERDICTS_OF_THE_EARLIER_CATALOGUE) {
  test(`changed verdicts of the earlier catalogue: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
    if (item.notes) assert.deepEqual(notes(item.lines), item.notes);
  });
}

// A part of a bag entry runs only where its guard holds, or where the test
// of its conditional selects it. A read of a constant whose value failed
// for the invocation fails where the parse reaches the read, at a terminal,
// a range, a value test, a delimiter or a pattern (docs/engine.md,
// "Load and specialization"). A splat of a written bag, of a branch of a
// conditional or of a constant gives its valued keys to the reads of the
// rule. The walks of a written value read each operand and each constant
// version once, so a value of many levels loads in time that grows with
// its size.
/** @type {any[]} */
const GUARDS_FAILED_CONSTANTS_AND_COST = [
  {"name":"a false guard skips a faulty splat","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 → {*$a, $a'Zzz? *\"x\"}","%rule r0 A → {T}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a true guard reaches a faulty splat","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 → {*$a, $a'T? *\"x\"}","%rule r0 A → {T}"],"list":[{"text":"a","A":true}],"expected":"grammar: p.md:5:24: a bag splat needs a bag or node"},
  {"name":"a false guard skips a faulty copy","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 → {*$a, $a'Zzz? $a'value'T}","%rule r0 A → {T}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a true guard reaches a faulty copy","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 → {*$a, $a'T? $a'value'T}","%rule r0 A → {T}"],"list":[{"text":"a","A":true}],"expected":"grammar: p.md:5:24: a copy needs a node or bag"},
  {"name":"an unselected branch of a splat","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 → {*$a, *($a'Zzz ? \"x\" | {})}","%rule r0 A → {T}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a selected faulty branch of a splat","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 → {*$a, *($a'T ? \"x\" | {})}","%rule r0 A → {T}"],"list":[{"text":"a","A":true}],"expected":"grammar: p.md:5:24: the format 50 recognizer cannot yet read the keys of this expression"},
  {"name":"a binding guard on an empty list","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 [$b:B] → {*$a, $b? *$b}","%rule r0 A → {T}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a binding guard on a bound list","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r1 %conditions $x'T","%rule r1 $a:r0 [$b:B] → {*$a, $b? *$b}","%rule r0 A → {T}"],"list":[{"text":"a","A":true},{"text":"b","B":true}],"expected":"grammar: p.md:5:31: a bag splat needs a bag or node"},
  {"name":"a failed constant as a reached terminal","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text $P"],"list":[{"text":"a","A":true}],"expected":"grammar: p.md:4:16: ∪ requires compatible operands"},
  {"name":"a failed constant as an unreached terminal","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text B | C $P"],"list":[{"text":"b","B":true}],"expected":"ok []"},
  {"name":"a failed constant at a reached range","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text $P..\"z\""],"list":[{"text":"a","A":true}],"expected":"grammar: p.md:4:16: ∪ requires compatible operands"},
  {"name":"a failed constant at an unreached range","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text B | C $P..\"z\""],"list":[{"text":"b","B":true}],"expected":"ok []"},
  {"name":"a failed constant in a reached value test","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text A=$P"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:4:16: ∪ requires compatible operands"},
  {"name":"a failed constant in an unreached value test","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text B | C A=$P"],"list":[{"text":"b","B":true}],"expected":"ok []"},
  {"name":"a failed constant as a reached delimiter","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text $x:A %conditions $x'value ∈ \"a b\".split($P)"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:4:16: ∪ requires compatible operands"},
  {"name":"a failed constant as an unreached delimiter","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%rule text B | C $x:A %conditions $x'value ∈ \"a b\".split($P)"],"list":[{"text":"b","B":true}],"expected":"ok []"},
  {"name":"a pattern that reads a failed constant, reached","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%const $Q #⁅ $P ⁆","%rule text $x:A %conditions $x ≅ $Q"],"list":[{"text":"a","A":true}],"expected":"grammar: p.md:4:16: ∪ requires compatible operands"},
  {"name":"a pattern that reads a failed constant, unreached","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" ∪ \"a\")","%const $Q #⁅ $P ⁆","%rule text B | C $x:A %conditions $x ≅ $Q"],"list":[{"text":"b","B":true}],"expected":"ok []"},
  {"name":"a pattern that reads a staged string","lines":["%stage main","%ambiguity-resolution greedy","%const $P (\"a\" = \"a\" ? \"a\" | \"b\")","%const $Q #⁅ $P ⁆","%rule text $x:w %conditions $x ≅ $Q","%rule w \"a\""],"list":[{"text":"a"}],"expected":"ok []"},
  {"name":"a constant of 256 nested differences","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'T","%rule r A → {*$K}","%const $K (((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((({T} ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B}) ∖ {B})"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"forty constants that each read the one before twice","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'T","%rule r A → {*$C40}","%const $C0 {T}","%const $C1 ($C0 ∪ $C0)","%const $C2 ($C1 ∪ $C1)","%const $C3 ($C2 ∪ $C2)","%const $C4 ($C3 ∪ $C3)","%const $C5 ($C4 ∪ $C4)","%const $C6 ($C5 ∪ $C5)","%const $C7 ($C6 ∪ $C6)","%const $C8 ($C7 ∪ $C7)","%const $C9 ($C8 ∪ $C8)","%const $C10 ($C9 ∪ $C9)","%const $C11 ($C10 ∪ $C10)","%const $C12 ($C11 ∪ $C11)","%const $C13 ($C12 ∪ $C12)","%const $C14 ($C13 ∪ $C13)","%const $C15 ($C14 ∪ $C14)","%const $C16 ($C15 ∪ $C15)","%const $C17 ($C16 ∪ $C16)","%const $C18 ($C17 ∪ $C17)","%const $C19 ($C18 ∪ $C18)","%const $C20 ($C19 ∪ $C19)","%const $C21 ($C20 ∪ $C20)","%const $C22 ($C21 ∪ $C21)","%const $C23 ($C22 ∪ $C22)","%const $C24 ($C23 ∪ $C23)","%const $C25 ($C24 ∪ $C24)","%const $C26 ($C25 ∪ $C25)","%const $C27 ($C26 ∪ $C26)","%const $C28 ($C27 ∪ $C27)","%const $C29 ($C28 ∪ $C28)","%const $C30 ($C29 ∪ $C29)","%const $C31 ($C30 ∪ $C30)","%const $C32 ($C31 ∪ $C31)","%const $C33 ($C32 ∪ $C32)","%const $C34 ($C33 ∪ $C33)","%const $C35 ($C34 ∪ $C34)","%const $C36 ($C35 ∪ $C35)","%const $C37 ($C36 ∪ $C36)","%const $C38 ($C37 ∪ $C37)","%const $C39 ($C38 ∪ $C38)","%const $C40 ($C39 ∪ $C39)"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a splat of a constant with a valued key","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'note = \"x\"","%rule r $c:A → {*$V0}","%const $V0 {T, note: \"x\"}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a splat of a written bag with a valued key","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'note = \"x\"","%rule r $c:A → {*{T, note: \"x\"}}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a splat of a conditional with a valued key","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'note = \"x\"","%rule r $c:A → {*($c ? {T, note: \"x\"} | {})}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a later splat replaces a valued key","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'note = \"x\"","%rule r $c:A → {note: \"y\", *{T, note: \"x\"}}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"forty valued constants that each splat the one before twice","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'note = \"x\"","%rule r $c:A → {*$V40}","%const $V0 {T, note: \"x\"}","%const $V1 {*$V0, *$V0}","%const $V2 {*$V1, *$V1}","%const $V3 {*$V2, *$V2}","%const $V4 {*$V3, *$V3}","%const $V5 {*$V4, *$V4}","%const $V6 {*$V5, *$V5}","%const $V7 {*$V6, *$V6}","%const $V8 {*$V7, *$V7}","%const $V9 {*$V8, *$V8}","%const $V10 {*$V9, *$V9}","%const $V11 {*$V10, *$V10}","%const $V12 {*$V11, *$V11}","%const $V13 {*$V12, *$V12}","%const $V14 {*$V13, *$V13}","%const $V15 {*$V14, *$V14}","%const $V16 {*$V15, *$V15}","%const $V17 {*$V16, *$V16}","%const $V18 {*$V17, *$V17}","%const $V19 {*$V18, *$V18}","%const $V20 {*$V19, *$V19}","%const $V21 {*$V20, *$V20}","%const $V22 {*$V21, *$V21}","%const $V23 {*$V22, *$V22}","%const $V24 {*$V23, *$V23}","%const $V25 {*$V24, *$V24}","%const $V26 {*$V25, *$V25}","%const $V27 {*$V26, *$V26}","%const $V28 {*$V27, *$V27}","%const $V29 {*$V28, *$V28}","%const $V30 {*$V29, *$V29}","%const $V31 {*$V30, *$V30}","%const $V32 {*$V31, *$V31}","%const $V33 {*$V32, *$V32}","%const $V34 {*$V33, *$V33}","%const $V35 {*$V34, *$V34}","%const $V36 {*$V35, *$V35}","%const $V37 {*$V36, *$V36}","%const $V38 {*$V37, *$V37}","%const $V39 {*$V38, *$V38}","%const $V40 {*$V39, *$V39}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"forty key sets that each splat the one before twice","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'T","%rule r $c:A → {*$K40}","%const $K0 {T}","%const $K1 {*$K0, *$K0}","%const $K2 {*$K1, *$K1}","%const $K3 {*$K2, *$K2}","%const $K4 {*$K3, *$K3}","%const $K5 {*$K4, *$K4}","%const $K6 {*$K5, *$K5}","%const $K7 {*$K6, *$K6}","%const $K8 {*$K7, *$K7}","%const $K9 {*$K8, *$K8}","%const $K10 {*$K9, *$K9}","%const $K11 {*$K10, *$K10}","%const $K12 {*$K11, *$K11}","%const $K13 {*$K12, *$K12}","%const $K14 {*$K13, *$K13}","%const $K15 {*$K14, *$K14}","%const $K16 {*$K15, *$K15}","%const $K17 {*$K16, *$K16}","%const $K18 {*$K17, *$K17}","%const $K19 {*$K18, *$K18}","%const $K20 {*$K19, *$K19}","%const $K21 {*$K20, *$K20}","%const $K22 {*$K21, *$K21}","%const $K23 {*$K22, *$K22}","%const $K24 {*$K23, *$K23}","%const $K25 {*$K24, *$K24}","%const $K26 {*$K25, *$K25}","%const $K27 {*$K26, *$K26}","%const $K28 {*$K27, *$K27}","%const $K29 {*$K28, *$K28}","%const $K30 {*$K29, *$K29}","%const $K31 {*$K30, *$K30}","%const $K32 {*$K31, *$K31}","%const $K33 {*$K32, *$K32}","%const $K34 {*$K33, *$K33}","%const $K35 {*$K34, *$K34}","%const $K36 {*$K35, *$K35}","%const $K37 {*$K36, *$K36}","%const $K38 {*$K37, *$K37}","%const $K39 {*$K38, *$K38}","%const $K40 {*$K39, *$K39}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a mask of forty key sets that each splat the one before twice","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'T","%rule r $c:A → {*$c.select($K40)}","%const $K0 {T}","%const $K1 {*$K0, *$K0}","%const $K2 {*$K1, *$K1}","%const $K3 {*$K2, *$K2}","%const $K4 {*$K3, *$K3}","%const $K5 {*$K4, *$K4}","%const $K6 {*$K5, *$K5}","%const $K7 {*$K6, *$K6}","%const $K8 {*$K7, *$K7}","%const $K9 {*$K8, *$K8}","%const $K10 {*$K9, *$K9}","%const $K11 {*$K10, *$K10}","%const $K12 {*$K11, *$K11}","%const $K13 {*$K12, *$K12}","%const $K14 {*$K13, *$K13}","%const $K15 {*$K14, *$K14}","%const $K16 {*$K15, *$K15}","%const $K17 {*$K16, *$K16}","%const $K18 {*$K17, *$K17}","%const $K19 {*$K18, *$K18}","%const $K20 {*$K19, *$K19}","%const $K21 {*$K20, *$K20}","%const $K22 {*$K21, *$K21}","%const $K23 {*$K22, *$K22}","%const $K24 {*$K23, *$K23}","%const $K25 {*$K24, *$K24}","%const $K26 {*$K25, *$K25}","%const $K27 {*$K26, *$K26}","%const $K28 {*$K27, *$K27}","%const $K29 {*$K28, *$K28}","%const $K30 {*$K29, *$K29}","%const $K31 {*$K30, *$K30}","%const $K32 {*$K31, *$K31}","%const $K33 {*$K32, *$K32}","%const $K34 {*$K33, *$K33}","%const $K35 {*$K34, *$K34}","%const $K36 {*$K35, *$K35}","%const $K37 {*$K36, *$K36}","%const $K38 {*$K37, *$K37}","%const $K39 {*$K38, *$K38}","%const $K40 {*$K39, *$K39}"],"list":[{"text":"a","A":true,"T":true}],"expected":"ok []"},
  {"name":"a table of forty constants that each splat the one before twice","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'A","%rule r $c:A → {*$T40.classify($c'value)}","%const $T0 {A: [\"a\"]}","%const $T1 {*$T0, *$T0}","%const $T2 {*$T1, *$T1}","%const $T3 {*$T2, *$T2}","%const $T4 {*$T3, *$T3}","%const $T5 {*$T4, *$T4}","%const $T6 {*$T5, *$T5}","%const $T7 {*$T6, *$T6}","%const $T8 {*$T7, *$T7}","%const $T9 {*$T8, *$T8}","%const $T10 {*$T9, *$T9}","%const $T11 {*$T10, *$T10}","%const $T12 {*$T11, *$T11}","%const $T13 {*$T12, *$T12}","%const $T14 {*$T13, *$T13}","%const $T15 {*$T14, *$T14}","%const $T16 {*$T15, *$T15}","%const $T17 {*$T16, *$T16}","%const $T18 {*$T17, *$T17}","%const $T19 {*$T18, *$T18}","%const $T20 {*$T19, *$T19}","%const $T21 {*$T20, *$T20}","%const $T22 {*$T21, *$T21}","%const $T23 {*$T22, *$T22}","%const $T24 {*$T23, *$T23}","%const $T25 {*$T24, *$T24}","%const $T26 {*$T25, *$T25}","%const $T27 {*$T26, *$T26}","%const $T28 {*$T27, *$T27}","%const $T29 {*$T28, *$T28}","%const $T30 {*$T29, *$T29}","%const $T31 {*$T30, *$T30}","%const $T32 {*$T31, *$T31}","%const $T33 {*$T32, *$T32}","%const $T34 {*$T33, *$T33}","%const $T35 {*$T34, *$T34}","%const $T36 {*$T35, *$T35}","%const $T37 {*$T36, *$T36}","%const $T38 {*$T37, *$T37}","%const $T39 {*$T38, *$T38}","%const $T40 {*$T39, *$T39}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"forty guarded constants that each splat the one before twice","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'U","%rule r $c:A → {*$G40}","%const $G0 {T, (\"a\" = \"a\")? U}","%const $G1 {*$G0, *$G0}","%const $G2 {*$G1, *$G1}","%const $G3 {*$G2, *$G2}","%const $G4 {*$G3, *$G3}","%const $G5 {*$G4, *$G4}","%const $G6 {*$G5, *$G5}","%const $G7 {*$G6, *$G6}","%const $G8 {*$G7, *$G7}","%const $G9 {*$G8, *$G8}","%const $G10 {*$G9, *$G9}","%const $G11 {*$G10, *$G10}","%const $G12 {*$G11, *$G11}","%const $G13 {*$G12, *$G12}","%const $G14 {*$G13, *$G13}","%const $G15 {*$G14, *$G14}","%const $G16 {*$G15, *$G15}","%const $G17 {*$G16, *$G16}","%const $G18 {*$G17, *$G17}","%const $G19 {*$G18, *$G18}","%const $G20 {*$G19, *$G19}","%const $G21 {*$G20, *$G20}","%const $G22 {*$G21, *$G21}","%const $G23 {*$G22, *$G22}","%const $G24 {*$G23, *$G23}","%const $G25 {*$G24, *$G24}","%const $G26 {*$G25, *$G25}","%const $G27 {*$G26, *$G26}","%const $G28 {*$G27, *$G27}","%const $G29 {*$G28, *$G28}","%const $G30 {*$G29, *$G29}","%const $G31 {*$G30, *$G30}","%const $G32 {*$G31, *$G31}","%const $G33 {*$G32, *$G32}","%const $G34 {*$G33, *$G33}","%const $G35 {*$G34, *$G34}","%const $G36 {*$G35, *$G35}","%const $G37 {*$G36, *$G36}","%const $G38 {*$G37, *$G37}","%const $G39 {*$G38, *$G38}","%const $G40 {*$G39, *$G39}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a guarded deletion in a splatted constant leaves the key around it","lines":["%stage main","%ambiguity-resolution greedy","%rule text $x:r %conditions $x'note = \"y\"","%rule r $c:A → {*$C1}","%const $C0 {note: \"x\", (\"a\" = \"a\")? ¬note}","%const $C1 {note: \"y\", *$C0}"],"list":[{"text":"a","A":true}],"expected":"ok []"},
];

for (const item of GUARDS_FAILED_CONSTANTS_AND_COST) {
  test(`guards, failed constants and cost: ${item.name}`, { timeout: 60000 }, () => {
    assert.equal(outcome(item), item.expected);
  });
}

// A natural is exact at any size, in evaluation, folding and recognition,
// and only a store bounds it, at 255 (docs/engine.md, "Number bounds").
// Each case stands on both sides of the last exact JavaScript number.
/** @type {any[]} */
const EXACT_NATURALS = [
  {"name":"an order past 2^52","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" → {value:($P > $N ? \"greater\" | \"equal\"),image:\"a\"}","%emit"],"text":"a","expected":"ok [greater/a]"},
  {"name":"an equality past 2^52","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" → {value:($P = $N ? \"same\" | \"differ\"),image:\"a\"}","%emit"],"text":"a","expected":"ok [differ/a]"},
  {"name":"a selected number value past 2^52","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" → {value:($P > $N ? 1 | \"equal\"),image:\"a\"}","%emit"],"text":"a","expected":"grammar: p.md:8:19: a value or image needs a string"},
  {"name":"a condition past 2^52","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" %conditions $P > $N"],"text":"a","expected":"ok []"},
  {"name":"a list membership past 2^52","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" %conditions $N ∉ [$P]"],"text":"a","expected":"ok []"},
  {"name":"a cap past 2^52","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1))))))))))))))))))))))))))))))))))))))))))))))))))))","%rule text \"a\" → {value:(($N + 1).at-most(5) = 5 ? \"five\" | \"other\"),image:\"a\"}","%emit"],"text":"a","expected":"ok [five/a]"},
  {"name":"a store of 2^52","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {count}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1))))))))))))))))))))))))))))))))))))))))))))))))))))","%rule text \"a\" → {count: $N, image: value: \"a\"}","%emit"],"text":"a","expected":"grammar: p.md:7:19: the stored number count can pass 255"},
  {"name":"an order past 2^53","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1)))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" → {value:($P > $N ? \"greater\" | \"equal\"),image:\"a\"}","%emit"],"text":"a","expected":"ok [greater/a]"},
  {"name":"an equality past 2^53","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1)))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" → {value:($P = $N ? \"same\" | \"differ\"),image:\"a\"}","%emit"],"text":"a","expected":"ok [differ/a]"},
  {"name":"a selected number value past 2^53","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1)))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" → {value:($P > $N ? 1 | \"equal\"),image:\"a\"}","%emit"],"text":"a","expected":"grammar: p.md:8:19: a value or image needs a string"},
  {"name":"a condition past 2^53","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1)))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" %conditions $P > $N"],"text":"a","expected":"ok []"},
  {"name":"a list membership past 2^53","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1)))))))))))))))))))))))))))))))))))))))))))))))))))))","%const $P ($N + 1)","%rule text \"a\" %conditions $N ∉ [$P]"],"text":"a","expected":"ok []"},
  {"name":"a cap past 2^53","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1)))))))))))))))))))))))))))))))))))))))))))))))))))))","%rule text \"a\" → {value:(($N + 1).at-most(5) = 5 ? \"five\" | \"other\"),image:\"a\"}","%emit"],"text":"a","expected":"ok [five/a]"},
  {"name":"a store of 2^53","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {count}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D($D(1)))))))))))))))))))))))))))))))))))))))))))))))))))))","%rule text \"a\" → {count: $N, image: value: \"a\"}","%emit"],"text":"a","expected":"grammar: p.md:7:19: the stored number count can pass 255"},
  {"name":"a store of 2^7","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {count}","%const $D $n ↦ ($n + $n)","%const $N $D($D($D($D($D($D($D(1)))))))","%rule text \"a\" → {count: $N, image: value: \"a\"}","%emit"],"text":"a","expected":"ok [a/a]"},
];

for (const item of EXACT_NATURALS) {
  test(`exact naturals: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
  });
}

// A splat copies only the present entries of its bag. A deletion inside
// that bag leaves the bag around the splat as it is, so a rule keeps the
// value of its primary. This holds for a written bag, a branch of a
// conditional and a constant, at an early read, a body value test and a
// late read (docs/notation.md, "Constructors").
/** @type {any[]} */
const SPLAT_SOURCES = [
  {"name":"{}, an early read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{}, a body value test","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r=\"a\"","%emit $x","%rule r ^$a:A → {}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{}, a late read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%emit $x","%rule r ^$a:A → {}","%emit"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok [a/a]"},
  {"name":"{}, a primary whose value is not its text","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {}","%emit"],"list":[{"text":"b","A":true,"value":"a"}],"expected":"ok [a/b]"},
  {"name":"{*{¬value}}, an early read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*{¬value}}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*{¬value}}, a body value test","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r=\"a\"","%emit $x","%rule r ^$a:A → {*{¬value}}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*{¬value}}, a late read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%emit $x","%rule r ^$a:A → {*{¬value}}","%emit"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok [a/a]"},
  {"name":"{*{¬value}}, a primary whose value is not its text","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*{¬value}}","%emit"],"list":[{"text":"b","A":true,"value":"a"}],"expected":"ok [a/b]"},
  {"name":"{*($a'A ? {¬value} | {})}, an early read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*($a'A ? {¬value} | {})}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*($a'A ? {¬value} | {})}, a body value test","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r=\"a\"","%emit $x","%rule r ^$a:A → {*($a'A ? {¬value} | {})}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*($a'A ? {¬value} | {})}, a late read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%emit $x","%rule r ^$a:A → {*($a'A ? {¬value} | {})}","%emit"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok [a/a]"},
  {"name":"{*($a'A ? {¬value} | {})}, a primary whose value is not its text","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*($a'A ? {¬value} | {})}","%emit"],"list":[{"text":"b","A":true,"value":"a"}],"expected":"ok [a/b]"},
  {"name":"{*{¬K}}, an early read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*{¬K}}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*{¬K}}, a body value test","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r=\"a\"","%emit $x","%rule r ^$a:A → {*{¬K}}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*{¬K}}, a late read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%emit $x","%rule r ^$a:A → {*{¬K}}","%emit"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok [a/a]"},
  {"name":"{*{¬K}}, a primary whose value is not its text","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*{¬K}}","%emit"],"list":[{"text":"b","A":true,"value":"a"}],"expected":"ok [a/b]"},
  {"name":"{*$C}, an early read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*$C}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*$C}, a body value test","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r=\"a\"","%emit $x","%rule r ^$a:A → {*$C}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*$C}, a late read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%emit $x","%rule r ^$a:A → {*$C}","%emit"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok [a/a]"},
  {"name":"{*$C}, a primary whose value is not its text","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*$C}","%emit"],"list":[{"text":"b","A":true,"value":"a"}],"expected":"ok [a/b]"},
  {"name":"{*$G}, an early read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*$G}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*$G}, a body value test","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r=\"a\"","%emit $x","%rule r ^$a:A → {*$G}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"{*$G}, a late read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%emit $x","%rule r ^$a:A → {*$G}","%emit"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok [a/a]"},
  {"name":"{*$G}, a primary whose value is not its text","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {*$G}","%emit"],"list":[{"text":"b","A":true,"value":"a"}],"expected":"ok [a/b]"},
  {"name":"{¬value}, an early read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {¬value}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:8:15: the read of the value of $x in recognition has no proof that the value equals the join of its input: r: alternative 1 writes or keeps a value that is not the join of its input"},
  {"name":"{¬value}, a body value test","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r=\"a\"","%emit $x","%rule r ^$a:A → {¬value}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:16: the value test on r has no proof that the value equals the join of its input: r: alternative 1 writes or keeps a value that is not the join of its input"},
  {"name":"{¬value}, a late read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%emit $x","%rule r ^$a:A → {¬value}","%emit"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:9:18: the token of r can have no value"},
  {"name":"{¬value}, a primary whose value is not its text","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {¬value}","%const $G {(\"a\" = \"a\")? ¬value}","%rule text $x:r","%conditions $x'value = \"a\"","%emit $x","%rule r ^$a:A → {¬value}","%emit"],"list":[{"text":"b","A":true,"value":"a"}],"expected":"grammar: p.md:8:15: the read of the value of $x in recognition has no proof that the value equals the join of its input: r: alternative 1 writes or keeps a value that is not the join of its input"},
];

for (const item of SPLAT_SOURCES) {
  test(`splat sources: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
  });
}

// Lowering shares the work of each constant version. A cycle of constant
// bags fails where a read reaches it, and stays dormant elsewhere. A splat
// of constants past the work limit refuses at its reader. A guarded
// deletion inside a constant leaves the key of the bag around its splat
// (docs/notation.md, "Constants").
/** @type {any[]} */
const CONSTANT_SPLATS = [
  {"name":"a dormant cycle of two constant bags","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $P {*$Q}","%const $Q {*$P}","%rule r ^$a:\"a\" → {*$P}","%rule text \"b\""],"text":"b","expected":"ok []"},
  {"name":"a cycle of two constant bags at a read of a key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $P {*$Q}","%const $Q {*$P}","%rule r ^$a:\"a\" → {*$P}","%rule text $x:r %conditions $x'T"],"text":"a","expected":"grammar: p.md:6:13: a cycle of constants reaches $P"},
  {"name":"a cycle of two constant bags at a read of the value","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $P {*$Q}","%const $Q {*$P}","%rule r ^$a:\"a\" → {*$P}","%rule text $x:r %conditions $x'value = \"a\""],"text":"a","expected":"grammar: p.md:6:13: a cycle of constants reaches $P"},
  {"name":"a dormant cycle of two aliases","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $P $Q","%const $Q $P","%rule r ^$a:\"a\" → {*$P}","%rule text \"b\""],"text":"b","expected":"ok []"},
  {"name":"a cycle of two aliases at a read of a key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $P $Q","%const $Q $P","%rule r ^$a:\"a\" → {*$P}","%rule text $x:r %conditions $x'T"],"text":"a","expected":"grammar: p.md:6:11: a cycle of constants reaches $P"},
  {"name":"a self-read of the earlier version","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $P {T}","%redefine-const $P {U, *$P}","%rule r ^$a:\"a\" → {*$P}","%rule text $x:r %conditions $x'T ∧ $x'U"],"text":"a","expected":"ok []"},
  {"name":"a first definition that splats itself","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $P {T, *$P}","%rule r ^$a:\"a\" → {*$P}","%rule text $x:r %conditions $x'T"],"text":"a","expected":"load: p.md:5:1: $P calls itself, a cycle of constants"},
  {"name":"forty constants with a guarded deletion that each splat the one before twice","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $D0 {T, (\"a\" = \"a\")? ¬U}","%const $D1 {*$D0, *$D0}","%const $D2 {*$D1, *$D1}","%const $D3 {*$D2, *$D2}","%const $D4 {*$D3, *$D3}","%const $D5 {*$D4, *$D4}","%const $D6 {*$D5, *$D5}","%const $D7 {*$D6, *$D6}","%const $D8 {*$D7, *$D7}","%const $D9 {*$D8, *$D8}","%const $D10 {*$D9, *$D9}","%const $D11 {*$D10, *$D10}","%const $D12 {*$D11, *$D11}","%const $D13 {*$D12, *$D12}","%const $D14 {*$D13, *$D13}","%const $D15 {*$D14, *$D14}","%const $D16 {*$D15, *$D15}","%const $D17 {*$D16, *$D16}","%const $D18 {*$D17, *$D17}","%const $D19 {*$D18, *$D18}","%const $D20 {*$D19, *$D19}","%const $D21 {*$D20, *$D20}","%const $D22 {*$D21, *$D21}","%const $D23 {*$D22, *$D22}","%const $D24 {*$D23, *$D23}","%const $D25 {*$D24, *$D24}","%const $D26 {*$D25, *$D25}","%const $D27 {*$D26, *$D26}","%const $D28 {*$D27, *$D27}","%const $D29 {*$D28, *$D28}","%const $D30 {*$D29, *$D29}","%const $D31 {*$D30, *$D30}","%const $D32 {*$D31, *$D31}","%const $D33 {*$D32, *$D32}","%const $D34 {*$D33, *$D33}","%const $D35 {*$D34, *$D34}","%const $D36 {*$D35, *$D35}","%const $D37 {*$D36, *$D36}","%const $D38 {*$D37, *$D37}","%const $D39 {*$D38, *$D38}","%const $D40 {*$D39, *$D39}","%rule r ^$a:\"a\" → {*$D40}","%rule text $x:r %conditions $x'T ∧ ¬$x'U"],"text":"a","expected":"ok []"},
  {"name":"a diamond whose one side deletes a key under a guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $B {U, note: \"x\"}","%const $L {*$B, (\"a\" = \"a\")? ¬note}","%const $R {*$B}","%const $D {*$L, *$R}","%rule r ^$a:\"a\" → {*$D}","%rule text $x:r %conditions $x'note = \"x\""],"text":"a","expected":"ok []"},
  {"name":"a guarded deletion in a splatted constant leaves the key around it, true guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {note: \"x\", (\"a\" = \"a\")? ¬note}","%const $D {note: \"y\", *$C}","%rule r ^$a:\"a\" → {*$D}","%rule text $x:r %conditions $x'note = \"y\""],"text":"a","expected":"ok []"},
  {"name":"a guarded deletion in a splatted constant, false guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $C {note: \"x\", (\"a\" = \"b\")? ¬note}","%const $D {note: \"y\", *$C}","%rule r ^$a:\"a\" → {*$D}","%rule text $x:r %conditions $x'note = \"x\""],"text":"a","expected":"ok []"},
  {"name":"a splat of constants past the work limit refuses at its reader","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $X \"x\"","%const $V0 {T, note: $X}","%const $V1 {*$V0, *$V0}","%const $V2 {*$V1, *$V1}","%const $V3 {*$V2, *$V2}","%const $V4 {*$V3, *$V3}","%const $V5 {*$V4, *$V4}","%const $V6 {*$V5, *$V5}","%const $V7 {*$V6, *$V6}","%const $V8 {*$V7, *$V7}","%const $V9 {*$V8, *$V8}","%const $V10 {*$V9, *$V9}","%const $V11 {*$V10, *$V10}","%const $V12 {*$V11, *$V11}","%const $V13 {*$V12, *$V12}","%rule r ^$a:\"a\" → {*$V13}","%rule text $x:r %conditions $x'T"],"text":"a","expected":"grammar: p.md:7:20: the format 50 recognizer cannot yet lower a splat of constants with more than 4096 parts"},
  {"name":"a splat of constants past the work limit stays dormant","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $X \"x\"","%const $V0 {T, note: $X}","%const $V1 {*$V0, *$V0}","%const $V2 {*$V1, *$V1}","%const $V3 {*$V2, *$V2}","%const $V4 {*$V3, *$V3}","%const $V5 {*$V4, *$V4}","%const $V6 {*$V5, *$V5}","%const $V7 {*$V6, *$V6}","%const $V8 {*$V7, *$V7}","%const $V9 {*$V8, *$V8}","%const $V10 {*$V9, *$V9}","%const $V11 {*$V10, *$V10}","%const $V12 {*$V11, *$V11}","%const $V13 {*$V12, *$V12}","%rule r ^$a:\"a\" → {*$V13}","%rule text \"b\""],"text":"b","expected":"ok []"},
  {"name":"a splat of constants within the work limit","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $X \"x\"","%const $V0 {T, note: $X}","%const $V1 {*$V0, *$V0}","%const $V2 {*$V1, *$V1}","%const $V3 {*$V2, *$V2}","%const $V4 {*$V3, *$V3}","%const $V5 {*$V4, *$V4}","%const $V6 {*$V5, *$V5}","%const $V7 {*$V6, *$V6}","%const $V8 {*$V7, *$V7}","%const $V9 {*$V8, *$V8}","%const $V10 {*$V9, *$V9}","%const $V11 {*$V10, *$V10}","%rule r ^$a:\"a\" → {*$V11}","%rule text $x:r %conditions $x'T"],"text":"a","expected":"ok []"},
];

for (const item of CONSTANT_SPLATS) {
  test(`constant splats: ${item.name}`, { timeout: 60000 }, () => {
    assert.equal(outcome(item), item.expected);
  });
}

// The audit notes a class reference that no written entry supplies, also
// where the table comes through an alias or a splat. It notes a clause that
// no unit admits at any count of ranked choices, and never merges the units
// of exclusive options (docs/notation.md, "Errors before recognition").
/** @type {any[]} */
const AUDIT_NOTES = [
  {"name":"a table named directly","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $LEX {A: \"a\", B: {Missing}}","%rule text ^$x:\"a\" → {*$LEX.classify($x'value)}"],"notes":["class-reference"]},
  {"name":"a table through an alias","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $REAL {A: \"a\", B: {Missing}}","%const $LEX $REAL","%rule text ^$x:\"a\" → {*$LEX.classify($x'value)}"],"notes":["class-reference"]},
  {"name":"a table through a splat","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $REAL {A: \"a\", B: {Missing}}","%const $LEX {*$REAL}","%rule text ^$x:\"a\" → {*$LEX.classify($x'value)}"],"notes":["class-reference"]},
  {"name":"a table through a splat, with a rule that supplies the key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%const $REAL {A: \"a\", B: {Missing}}","%const $LEX {*$REAL}","%rule text ^$x:\"a\" → {*$LEX.classify($x'value)}","%rule other \"b\" → {Missing}"],"notes":[]},
  {"name":"a clause over two exclusive ranked options and 0 more ranked choices","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ $y:B)","%conditions $x'value = $y'value"],"notes":["inert-clause"]},
  {"name":"a clause over two exclusive ranked options and 5 more ranked choices","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ $y:B) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D)","%conditions $x'value = $y'value"],"notes":["inert-clause"]},
  {"name":"a clause over two exclusive ranked options and 6 more ranked choices","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ $y:B) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D)","%conditions $x'value = $y'value"],"notes":["inert-clause"]},
  {"name":"a clause over two exclusive ranked options and 12 more ranked choices","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ $y:B) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D) (C ≻ D)","%conditions $x'value = $y'value"],"notes":["inert-clause"]},
];

for (const item of AUDIT_NOTES) {
  test(`audit notes: ${item.name}`, () => {
    assert.deepEqual(notes(item.lines), item.notes);
  });
}

// A failure at a completion or in a condition waits for the neighbor
// obligations of its proof. It fails once a proof meets them, even where
// another root wins, and goes away with a proof that breaks them. A part
// after a binding test waits for the capture of that test (docs/engine.md,
// "4.2 Boundary obligations" and "3.6 Clauses").
/** @type {any[]} */
const DEFERRED_FAILURES = [
  {"name":"a neighbor guard with a consequent that is not a literal tag set, no neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:x (b | c)","%conditions $x'Q","%rule x $y:\"a\" → {($.followed-by(b))? *$y.flags}","%rule b \"b\"","%rule c \"c\""],"list":[{"text":"a","Q":true},{"text":"c"}],"expected":"rejected: the main stage could not continue at token 2"},
  {"name":"a neighbor guard with a consequent that is not a literal tag set, neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:x (b | c)","%conditions $x'Q","%rule x $y:\"a\" → {($.followed-by(b))? *$y.flags}","%rule b \"b\"","%rule c \"c\""],"list":[{"text":"a","Q":true},{"text":"b"}],"expected":"grammar: p.md:7:42: a neighbour tag guard requires a literal tag set"},
  {"name":"a route that binds a name twice, no neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text (bad | good) (b | c)","%rule good \"a\" \"z\"","%rule bad $x:\"a\" $x:\"z\"","%conditions $.followed-by(b)","%rule b \"b\"","%rule c \"c\""],"text":"azc","expected":"ok []"},
  {"name":"a route that binds a name twice, neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text (bad | good) (b | c)","%rule good \"a\" \"z\"","%rule bad $x:\"a\" $x:\"z\"","%conditions $.followed-by(b)","%rule b \"b\"","%rule c \"c\""],"text":"azb","expected":"grammar: p.md:7:1: a route binds $x twice"},
  {"name":"an empty item of braces, no neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text {bad} (b | c)","%rule bad ε","%conditions $.followed-by(b)","%rule b \"b\"","%rule c \"c\""],"text":"c","expected":"rejected: the main stage could not continue at token 1"},
  {"name":"an empty item of braces, neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text {bad} (b | c)","%rule bad ε","%conditions $.followed-by(b)","%rule b \"b\"","%rule c \"c\""],"text":"b","expected":"grammar: p.md:5:1: an item of braces in text can match no tokens"},
  {"name":"a zero-width error production, no neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text [bad] (b | c)","%rule bad ε","%conditions $.followed-by(b)","%error \"bad\"","%rule b \"b\"","%rule c \"c\""],"text":"c","expected":"ok []"},
  {"name":"a zero-width error production on an eligible proof, neighbor","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text [bad] (b | c)","%rule bad ε","%conditions $.followed-by(b)","%error \"bad\"","%rule b \"b\"","%rule c \"c\""],"text":"b","expected":"grammar: p.md:6:1: an error production of bad can match no tokens"},
  {"name":"a binding test before a failing part, unbound","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:A | $y:B","%conditions $y ∧ \"a\".split(\"\").present"],"list":[{"A":true}],"expected":"rejected: the main stage could not continue at token 0; expected B"},
  {"name":"a binding test before a failing part, bound","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:A | $y:B","%conditions $y ∧ \"a\".split(\"\").present"],"list":[{"B":true}],"expected":"grammar: p.md:6:21: split has an empty delimiter"},
  {"name":"a failing part before a binding test, unbound","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:A | $y:B","%conditions \"a\".split(\"\").present ∧ $y"],"list":[{"A":true}],"expected":"grammar: p.md:6:16: split has an empty delimiter"},
  {"name":"a failing part before a binding test, bound","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:A | $y:B","%conditions \"a\".split(\"\").present ∧ $y"],"list":[{"B":true}],"expected":"grammar: p.md:6:16: split has an empty delimiter"},
];

for (const item of DEFERRED_FAILURES) {
  test(`deferred failures: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
  });
}

// A read that the format 49 builder rejected at load fails where it runs.
// A template argument that the recognizer cannot pass refuses where the
// template reads it. A condition that reads a private capture of a ranked
// choice outside its option refuses at that read. A message that reads one
// fails where the stage evaluates the message. A late emission reads the
// capture of the winning option (docs/engine.md, "Load and specialization").
/** @type {any[]} */
const READS_AFTER_LOAD = [
  {"name":"a template argument that the recognizer cannot pass and the template does not read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule g(@Q) \"a\"","%rule text g(= \"ab\".split(\"b\"))"],"list":[{"text":"a","A":true}],"expected":"ok []"},
  {"name":"a template argument that a condition reads, an input that never enters the template","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule g(@Q) \"a\" \"c\"","%conditions \"a\" ∈ @Q","%rule text Z g(= \"ab\".split(\"b\")) | \"b\""],"list":[{"text":"b","B":true}],"expected":"ok []"},
  {"name":"a template argument that a condition reads, an input that enters the template","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule g(@Q) \"a\" \"c\"","%conditions \"a\" ∈ @Q","%rule text Z g(= \"ab\".split(\"b\")) | \"b\""],"list":[{"text":"z","Z":true},{"text":"a","A":true},{"text":"c","C":true}],"expected":"ok []"},
  {"name":"a condition after a ranked choice, an input without the choice","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text W ($x:X ≻ Z) Y X","%conditions ($x ⟹ ¬$.preceded-by(X))"],"text":"","expected":"rejected: the main stage could not continue at token 0; expected W"},
  {"name":"a condition after a ranked choice, an input that stops after the choice","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text W ($x:X ≻ Z) Y X","%conditions ($x ⟹ ¬$.preceded-by(X))"],"list":[{"text":"w","W":true},{"text":"x","X":true},{"text":"q","Q":true}],"expected":"rejected: the main stage could not continue at token 2; expected Y"},
  {"name":"a condition after a ranked choice, an input that reaches the read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text W ($x:X ≻ Z) Y X","%conditions ($x ⟹ ¬$.preceded-by(X))"],"list":[{"text":"w","W":true},{"text":"x","X":true},{"text":"y","Y":true},{"text":"x","X":true}],"expected":"grammar: p.md:6:17: the format 50 recognizer cannot yet decide whether this condition reads beyond what the options of its ranked choice share"},
  {"name":"a condition over two ranked choices, an input without them","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ C) ($y:B ≻ D)","%conditions $x'value = $y'value"],"list":[{"text":"q","Q":true}],"expected":"rejected: the main stage could not continue at token 0; expected A, C"},
  {"name":"a condition over two ranked choices, an input that stops between them","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ C) ($y:B ≻ D)","%conditions $x'value = $y'value"],"list":[{"text":"a","A":true},{"text":"q","Q":true}],"expected":"rejected: the main stage could not continue at token 1; expected B, D"},
  {"name":"a condition over two ranked choices, an input that reaches the read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ C) ($y:B ≻ D)","%conditions $x'value = $y'value"],"list":[{"text":"a","A":true},{"text":"b","B":true}],"expected":"grammar: p.md:6:22: the format 50 recognizer cannot yet decide whether this condition reads beyond what the options of its ranked choice share"},
  {"name":"a neighbor test in a later option, an input without the rule","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text r","%rule r A ($x:A B ≻ $x:A)","%conditions $x ∧ $.preceded-by(A)"],"list":[{"text":"q","Q":true}],"expected":"rejected: the main stage could not continue at token 0; expected A"},
  {"name":"a neighbor test in a later option, an input that reaches the read","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text r","%rule r A ($x:A B ≻ $x:A)","%conditions $x ∧ $.preceded-by(A)"],"list":[{"text":"a","A":true},{"text":"a","A":true},{"text":"b","B":true}],"expected":"grammar: p.md:7:19: the format 50 recognizer cannot yet test what precedes the rule in an option of its ranked choice that can start later"},
  {"name":"a message that reads a private capture, an input without the rule","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ A)","%error $x'value"],"list":[{"text":"b","B":true}],"expected":"rejected: the main stage could not continue at token 0; expected A"},
  {"name":"a message that reads a private capture, an input that reaches the message","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ A)","%error $x'value"],"list":[{"text":"a","A":true}],"expected":"grammar: p.md:6:10: a message cannot read $x, a private capture of a ranked option"},
  {"name":"a message that reads no private capture","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ A)","%error \"e\""],"list":[{"text":"a","A":true}],"expected":"reported: the chosen derivation reports errors"},
  {"name":"a late emission that reads the private capture of the winner","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text ($x:A ≻ $x:B)","%emit $x? ε{image: value: $x'value ++ \"!\"}"],"list":[{"text":"a","A":true}],"expected":"ok [a!/a!]"},
];

for (const item of READS_AFTER_LOAD) {
  test(`reads after load: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
  });
}

// A read of a key raises only a failure that a search of the writers of
// that key, from the last one back, reaches. A later entry that writes or
// deletes the key settles it. A copy keeps the failures of its key, and the
// check of engine memberships reads every membership of the node
// (docs/engine.md, "Load and specialization" and "Engine-tag provenance").
/** @type {any[]} */
const KEYED_READS = [
  {"name":"a read of a key beside the failing guard of another key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {T, ($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"a read of the key of a failing guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'U","%rule r $a:A → {T, ($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:30: = requires comparable operands of one type"},
  {"name":"a read of a key that no entry writes beside a failing guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"rejected: the main stage could not continue at token 1"},
  {"name":"a read of a key that an entry after a failing splat writes","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {*\"x\", T}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"a read of another key after a failing splat","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'U","%rule r $a:A → {*\"x\", T}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:17: a bag splat needs a bag or node"},
  {"name":"a read of a key before a failing splat","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {T, *\"x\"}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:20: a bag splat needs a bag or node"},
  {"name":"a read of a key that an entry after its failing guard writes","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {($a'value = 1)? T, T}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"a read of a key whose last writer has a failing guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {T, ($a'value = 1)? T}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:30: = requires comparable operands of one type"},
  {"name":"a read of a key that a deletion after its failing guard removes","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions ¬$x'T","%rule r $a:A → {($a'value = 1)? T, ¬T}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"a read of a key whose deletion has a failing guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {T, ($a'value = 1)? ¬T}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:30: = requires comparable operands of one type"},
  {"name":"a named copy of a key beside the failing guard of another key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $y:s → {$y'T}","%rule s $a:A → {T, ($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"a named copy of the key of a failing guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'U","%rule r $y:s → {$y'U}","%rule s $a:A → {T, ($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:8:30: = requires comparable operands of one type"},
  {"name":"a splat of a node, a read of a key beside the failing guard of another key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $y:s → {*$y}","%rule s $a:A → {T, ($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"a splat of a node, a read of the key of a failing guard","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'U","%rule r $y:s → {*$y}","%rule s $a:A → {T, ($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:8:30: = requires comparable operands of one type"},
  {"name":"a splat of a node, a read of a key that a later entry writes","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'U","%rule r $y:s → {*$y, U}","%rule s $a:A → {T, ($a'value = 1)? U}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"an engine membership from a constant beside a read of another key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {*$B, T}","%const $B {_White_Space}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:17: a permission set such as $INPUTS cannot supply stored engine memberships"},
  {"name":"an engine membership that a later entry deletes","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {*$B, ¬_White_Space, T}","%const $B {_White_Space}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
  {"name":"an engine membership under a failing guard beside a read of another key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {T, ($a'value = 1)? *$B}","%const $B {_White_Space}"],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:30: = requires comparable operands of one type"},
  {"name":"a guard whose own set fails, a read of its key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'U","%rule r $a:A → {T, (\"a\" ∈ (\"b\".split($E) ∪ [\"c\"]))? U}","%const $E \"\""],"list":[{"text":"a","A":true,"value":"a"}],"expected":"grammar: p.md:7:31: split has an empty delimiter"},
  {"name":"a guard whose own set fails, a read of another key","lines":["%stage main","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:r","%conditions $x'T","%rule r $a:A → {T, (\"a\" ∈ (\"b\".split($E) ∪ [\"c\"]))? U}","%const $E \"\""],"list":[{"text":"a","A":true,"value":"a"}],"expected":"ok []"},
];

for (const item of KEYED_READS) {
  test(`keyed reads: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
  });
}

// The written checks of every stage of a pipeline come before the checks of
// closed roles, which follow in stage order (docs/engine.md, "Load and
// specialization").
/** @type {any[]} */
const LOAD_ORDER = [
  {"name": "a bad closed mask beside a later stage without its obligatory mask", "lines": ["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {K:\"bad\"}", "%rule text \"a\"", "%stage second", "%ambiguity-resolution greedy", "%rule text \"a\"", "%stage third", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\""], "text": "a", "expected": "load: p.md: stage second: the second stage has no $OUTPUTS, so it must be last"},
  {"name": "a bad closed mask beside an undefined constant of a later stage", "lines": ["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {K:\"bad\"}", "%rule text \"a\"", "%stage second", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\" → {*$MISSING}"], "text": "a", "expected": "load: p.md:9:20: $MISSING is not defined in stage second"},
  {"name": "a bad closed mask alone", "lines": ["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {K:\"bad\"}", "%rule text \"a\"", "%stage second", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text \"a\""], "text": "a", "expected": "load: p.md:4:18: $OUTPUTS cannot give the key K a value"},
];

for (const item of LOAD_ORDER) {
  test(`load order: ${item.name}`, () => {
    assert.equal(outcome(item), item.expected);
  });
}

test("audit notes keep classifier references through calls, parameters and aliases", () => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}"];
  const text = '%rule text ^$x:"a" → {*$LEX.classify($x\'value)}';
  for (const [lines, column] of [
    [["%const $LEX {K:{Missing}}"], 17],
    [['%const $F $t ↦ {K:{Missing}}', '%const $LEX $F("x")'], 20],
    [['%const $F $t ↦ $t', '%const $LEX $F({K:{Missing}})'], 20],
    [['%const $REF {Missing}', '%const $LEX {K:$REF}'], 14],
  ]) {
    const definitions = /** @type {string[]} */ (lines);
    const result = audit(pipelineOf([...head, ...definitions, text]));
    const classNotes = result.flatMap(stage => (/** @type {any} */ (stage).notes50 ?? []));
    assert.deepEqual(classNotes, [{ kind: "class-reference", name: "Missing", document: "p.md",
      line: definitions[0].includes("Missing") ? 5 : 6, column }]);
  }
  assert.deepEqual(notes([...head, "%const $LEX {K:{Missing}}", '%const $SUP {Missing:"x"}', text]), []);
  assert.deepEqual(notes([...head, '%const $F $t ↦ $t.classify("a")',
    '%rule text ^"a" → {*$F({K:{Missing}})}']), ["class-reference"]);
});

test("constant splats bound preparations and guarded writer copies", t => {
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $D0 {T, value: \"a\"}"];
  for (const form of ["identical splats", "distinct guards", "feature gates"]) {
    const constants = [...head];
    for (let i = 1; i <= 16; i++) {
      const previous = `*$D${i - 1}`;
      if (form === "identical splats") constants.push(`%const $D${i} {${previous}, ${previous}}`);
      else {
        const left = form === "distinct guards" ? '("a" = "b")' : "f";
        const right = form === "distinct guards" ? '("c" = "d")' : "¬f";
        constants.push(`%const $P${i} {${previous}, ${left}? ¬T, ${left}? ¬value}`,
          `%const $Q${i} {${previous}, ${right}? ¬T, ${right}? ¬value}`, `%const $D${i} {*$P${i}, *$Q${i}}`);
      }
    }
    const rules = ['%rule r ^"a" → {*$D16}'];
    const gated = form === "feature gates";
    const checkWork = (work, label) => {
      assert.ok(work.splatPreparations > 0 && work.splatPreparations <= constants.length, label);
      assert.ok(work.splatWriters > 0 && work.splatWriters <= 4096 * work.splatPreparations, label);
      t.diagnostic(`${label}: ${work.splatPreparations} preparations, ${work.splatWriters} writer copies`);
    };
    hooks.work = newWork();
    try {
      const pipeline = pipelineOf([...constants, ...rules, '%rule text "b"']);
      if (gated) {
        checkWork(hooks.work, "feature gates at load");
        hooks.work = newWork();
      }
      const result = pipeline.parse("b");
      assert.equal(result.ok, true, result.error?.message);
      assert.deepEqual(result.stages.at(-1).output, []);
      checkWork(hooks.work, form);
      if (form === "identical splats") assert.equal(hooks.work.splatWriters, 1);
    } finally {
      hooks.work = null;
    }
    for (const reader of ["$x'T", '$x\'value = "a"']) {
      const lines = [...constants, ...rules, `%rule text $x:r %conditions ${reader}`];
      const reached = outcome({ lines, text: "a" });
      if (form === "distinct guards") assert.match(reached, /^grammar: p\.md:\d+:\d+: the format 50 recognizer cannot yet lower a splat of constants with more than 4096 parts$/);
      else assert.equal(reached, "ok []");
      if (gated) assert.equal(outcome({ lines, text: "a", options: { features: ["f"] } }), "ok []");
    }
  }
});

test("constant splats measure guarded branches that rejoin", t => {
  const lines = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%const $D0 {T}"];
  for (let i = 1; i <= 8; i++) {
    lines.push(`%const $P${i} {*$D${i - 1}, ("a" = "b")? ¬T}`,
      `%const $Q${i} {*$D${i - 1}, ("c" = "d")? ¬T}`, `%const $D${i} {*$P${i}, *$Q${i}}`);
    if (![3, 6, 8].includes(i)) continue;
    const work = (hooks.work = newWork());
    try {
      assert.equal(outcome({ lines: [...lines, `%rule r ^A → {*$D${i}}`, "%rule text B"],
        list: [{text:"b", B:true}] }), "ok []");
      assert.ok(work.splatPreparations > 0 && work.splatPreparations <= 1 + 3 * i);
      assert.ok(work.splatWriters <= 4096 * work.splatPreparations);
      t.diagnostic(`depth ${i}: ${work.splatPreparations} preparations, ${work.splatWriters} writer copies`);
    } finally {
      hooks.work = null;
    }
  }
});
