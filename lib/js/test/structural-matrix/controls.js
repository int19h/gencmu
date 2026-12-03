import { location, seen } from "./forms.js";
import { atom, entry, leaf, reference, rule, step } from "./oracle.js";

const output = { result: "accept", output: 1, token: ["seen", "S"] };

function twins(form, supplier, name, body, test, definitions, expect, finding, options = {}) {
  const before = ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy",
    "%const $OUTPUTS {Seen}", "%rule text " + body];
  return ["recognition", "publication"].map(phase => {
    const condition = phase === "recognition" ? "%conditions " + test : "%emit (" + test + ")? " + seen;
    const source = [...before, condition, ...definitions, "```"].join("\n");
    const expected = typeof expect === "function" ? expect(source, phase) :
      phase === "publication" ? expect ? output : { result: "accept", output: 0 } :
        { result: expect ? "accept" : "reject" };
    return { id: [form, supplier, name, phase].join("/"), form, supplier, phase, source, expected,
      input: "a", ...options, finding };
  });
}

const pair = ['%rule root left right', '%rule left "a"', '%rule right "b"'];
const mask = '#(·aside ∖ (·quote↘⋮·aside))';
const quoteRules = [
  '%rule root aside quote', '%rule quote verb', '%rule verb aside', '%rule aside "a"',
];
const ruleA = ['%rule r "a"', '%rule z "z"'];

export function controlCases() {
  const split = (source, phase) => ({
    result: "error", phase, message: "split has an empty delimiter", site: location(source, ".split"),
  });
  const atomK = atom("r");
  const watched = rule("r", [leaf("a")], { K: { ...entry("v"), fault: "bad K" }, value: entry("a") });
  const oracle = reference();
  const survives = oracle.subtract(watched, atom("z"));
  const left = rule("left", [leaf("a")]);
  const right = rule("right", [leaf("b")]);
  const projected = oracle.subtract(rule("root", [left, right]), atom("root", [atom("left")]));
  const reverse = oracle.matches(atom("root", [atom("left")]), oracle.subtract(projected, atom("right")));
  const use = "alternative 1 of text";
  const atomSite = source => {
    const [line, column] = location(source, "·r");
    return [line, column + 1];
  };
  const retained = ["%rule root r", '%rule r "a"', "%erased"];
  const audit = (name, body, test, defs, notes, supplier = "direct") => {
    const source = ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%rule text " + body, "%conditions " + test, ...defs, "```"].join("\n");
    return { id: "inventory/" + supplier + "/" + name + "/audit", form: "inventory", supplier, phase: "audit",
      source, input: "a", expected: { result: "audit", notes: notes(source) }, finding: name === "preceding-erased" ? "R4.3" : "R3.6" };
  };
  const bind = (name, lines, expected, bindings) => ({
    id: "atom/formal/" + name + "/binding", form: "atom", supplier: "formal", phase: "binding",
    source: ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", ...lines, "```"].join("\n"),
    input: "b", expected, bindings, finding: "R2.1",
  });
  const edit = ['%rule f(@X) @X', '%redefine-rule f("a") "b"', '%rule text $x:f("a")'];
  const order = [true, false].map(first => {
    const missing = first ? "missing" : "unknown";
    return bind(first ? "bad-body-first" : "bad-pattern-first",
      first ? ["%rule text missing", "%rule unused $x:r", "%conditions $x ≅ #·unknown", ...ruleA] :
        ["%rule text $x:r", "%conditions $x ≅ #·unknown", "%rule unused missing", ...ruleA],
      { result: "error", phase: "binding", document: "p.md", message: { pattern: missing }, site: first ? [4, 1] : [5, 20] });
  });
  return [
    bind("exact-definition", edit, { result: "bound", definitions: [['f("a")', [[5, 1]]]] }, ['f("a")']),
    ...order,
    ...twins("step", "direct", "bounded-bar", "$x:bar", "$x ≅ #(foo↘bar)",
      ['%rule foo bar', '%rule bar "a"'], false, "R1.7"),
    ...twins("step", "direct", "child-list-endpoint", "$x:foo", "$x ≅ #(⋮ (foo⁅ ·bar ⁆↘bar))",
      ['%rule foo bar', '%rule bar "a"'], true, "R3.1"),
    ...twins("subtraction", "splice", "compound-root", '$x:("a" "b")',
      '($x ∖ #·"b") ≅ #⁅ "a" ⁆', [], true, "R1.4", { input: "ab" }),
    ...twins("subtraction", "splice", "anonymous-splice", "$x:*r",
      "($x ∖ #·z).present", ruleA, (source, phase) => ({
        result: "error", phase, message: "node subtraction needs a structural node and a pattern", site: location(source, "∖"),
      }), "R1.4"),
    ...twins("subtraction", "direct", "quote-mask", "$x:root",
      "($x ∖ " + mask + ") ≅ #·root⁅ ·quote⁅ ·verb⁅ ·aside ⁆ ⁆ ⁆",
      quoteRules, true, "R1.8", { input: "aa", cost: true }),
    ...twins("subtraction", "direct", "quote-mask-new-root", "aside $x:verb",
      "($x ∖ " + mask + ") ≅ #·verb⁅⁆", quoteRules, true, "R1.8", { input: "aa", cost: true }),
    ...twins("subtraction", "direct", "same-span-cycle", '"b" | ($a:s $b:s)',
      "($a ∖ #·s) ≅ $b", ['%rule s "a" | s'], (source, phase) => ({
        result: "error", phase, message: { pattern: "cycle" }, site: location(source, "≅"),
      }), "R3.4", { input: "aa", cost: true }).filter(cell => cell.phase === "recognition"),
    ...twins("subtraction", "direct", "unreached-same-span-cycle", '"b" | ($a:s $b:s)',
      "($a ∖ #·s) ≅ $b", ['%rule s "a" | s'], true, "R3.4", { input: "b", cost: true })
      .filter(cell => cell.phase === "recognition"),
    ...twins("masks", "direct", "reverse", "$x:root",
      "(($x ∖ #·root⁅ ·left ⁆) ∖ #·right) ≅ #·root⁅ ·left ⁆",
      pair, reverse, "R3.3", { input: "ab" }),
    ...twins("selector", "function", "strict-argument", "$x:r", '¬($x ∖ $FIX("x".split(""))).present',
      ["%const $FIX $u ↦ #·r", ...ruleA], split, "R4.6"),
    ...twins("selector", "direct", "lazy-valued-key", "$x:r", "($x ∖ #·z).has-value(K)",
      ['%rule r "a" → {K:"q".split("").join()}', '%rule z "z"'], oracle.field(survives, "K", "valued"), "R4.1"),
    ...twins("selector", "direct", "force-payload", "$x:r", '($x ∖ #·z)\'K = "v"',
      ['%rule r "a" → {K:"q".split("").join()}', '%rule z "z"'], split, "R4.1"),
    ...twins("selector", "direct", "skip-payload", "$x:r", '1 = 1 ∨ (($x ∖ #·z)\'K = "v")',
      ['%rule r "a" → {K:"q".split("").join()}', '%rule z "z"'], true, "R4.1"),
    ...twins("selector", "direct", "removed-parent", "$x:root", '¬($x ∖ #(·root ∪ ·r="v")).present',
      ['%rule root r', '%rule r "a" → {value:"q".split("").join()}'],
      !oracle.subtract(rule("root", [watched]), { union: [atom("root"), { ...atomK, value: "v" }] }), "R1.3"),
    audit("direct-erased", "$x:r", "($x ∖ #·r).present", retained, () => []),
    audit("exported-erased", "$x:root", "($x ∖ #·r).present", retained,
      source => [{ kind: "erased-pattern", name: "r", document: "p.md", at: atomSite(source),
        use: "subtraction mask in " + use }]),
    audit("root-step", "$x:r", "$x ≅ #(root↘r)", retained,
      source => [{ kind: "step-at-root", name: null, document: "p.md", at: location(source, "↘"), use }]),
    audit("preceding-erased", "$x:root", "($x ∖ $M($x)).present",
      ["%const $M $q ↦ #·r", "%redefine-const $M $q ↦ $M($q)", ...retained],
      source => [{ kind: "erased-pattern", name: "r", document: "p.md", at: atomSite(source), use: "subtraction mask in " + use }], "function"),
  ];
}
