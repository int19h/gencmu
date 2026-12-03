import { atom, entry, leaf, reference, rule, step } from "./oracle.js";

const seen = 'ε{Seen,value:"seen",image:"S"}';
const header = ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}"];
const suffix = ["```", ""];
const spliceFault = "splice";

const suppliers = {
  direct(row) {
    return [{ name: "written", expr: row.use(row.operand, "$x") }];
  },
  formal(row) {
    return [false, true].map(forward => ({
      name: forward ? "forwarded" : "actual",
      body: forward ? "relay(" + row.actual + ")" : "check(" + row.actual + ")",
      forward: forward ? "%rule relay(@Q) check(@Q)" : null,
      scoped: true,
      expr: row.use(row.formal, "$x"),
    }));
  },
  conditional(row) {
    return [true, false].map(choose => ({
      name: choose ? "first" : "second",
      expr: row.choice
        ? row.choice(choose)
        : row.use("($x." + (choose ? "present" : "has(Never)") + " ? " + row.operand + " | " + row.other + ")", "$x"),
      selectOther: !choose,
    }));
  },
  function(row) {
    return [false, true].map(implicit => ({
      name: implicit ? "item" : "formal",
      definitions: ["%const $READ $node ↦ " + (row.functionBody
        ? row.functionBody(implicit ? "'" : "$node")
        : row.operand)],
      expr: row.functionBody ? "$READ($x)" : row.use("$READ($x)", "$x"),
    }));
  },
  splice(row) {
    return [{ name: "retained", expr: row.use(row.operand, "$x"), rules: row.spliced ?? row.rules }];
  },
};

function verdict(node, operation) {
  const oracle = reference();
  return operation(oracle, node);
}

const r = rule("r", [leaf("a")], { K: entry("v"), value: entry("a") });
const ax = rule("foo", [rule("bar", [leaf("a")])]);
const ay = rule("other", [rule("bar", [leaf("a")])]);
const wrapper = rule("foo", [rule("middle", [rule("bar", [leaf("a")])])]);
const namedPair = rule("root", [rule("left", [leaf("a")]), rule("right", [leaf("b", [1, 2])])], {}, [0, 2]);
const pairRules = ['%rule root left right', '%rule left "a"', '%rule right "b"'];
const splicePair = ['%rule root *parts', '%rule parts left right', ...pairRules.slice(1)];
const down = pattern => ({ down: pattern });
const hasK = { name: "r", requirements: [["K", true]], value: "a" };

const forms = {
  atom: {
    operand: '#·r<K>="a"', formal: '#·r<@P>="a"', actual: "<K>", other: "#·z",
    use: (operand, node) => node + " ≅ " + operand,
    rules: ['%rule r "a" → {K,value:"a"}', '%rule z "z"'],
    spliced: ['%rule r *piece → {K,value:"a"}', '%rule piece "a"', '%rule z "z"'],
    expect: variant => verdict(r, (oracle, node) => oracle.matches(variant.selectOther ? atom("z") : hasK, node)),
    finding: "R4.4",
  },
  step: {
    operand: "#(⋮ (foo↘bar))", formal: "#(⋮ (@P↘bar))", actual: "foo", other: "#(⋮ (foo↘⋮bar))",
    body: "$x:parent",
    input: "ax",
    use: (operand, node) => node + " ≅ " + operand,
    rules: ['%rule parent foo "x" | other "y"', '%rule foo bar', '%rule other bar', '%rule bar "a"'],
    spliced: ['%rule parent foo "x" | other "y"', '%rule foo *piece', '%rule piece bar', '%rule other bar', '%rule bar "a"'],
    expand(variant, supplier) {
      if (supplier === "formal") {
        const right = { ...variant, name: variant.name + "-right", expr: "$x ≅ #(⋮ (foo↘@P))",
          body: variant.body.replace("(foo)", "(bar)") };
        return [variant, { ...variant, name: variant.name + "-other", input: "ay" }, right,
          { ...right, name: right.name + "-other", input: "ay" }];
      }
      if (supplier === "conditional") return [{ ...variant, rules: this.rules.map(line => line === "%rule foo bar" ? "%rule foo middle\n%rule middle bar" : line), wrap: true }];
      return [variant, { ...variant, name: variant.name + "-other", input: "ay" }];
    },
    expect: variant => verdict(rule("parent", [variant.input === "ay" ? ay : variant.wrap ? wrapper : ax]), (oracle, node) =>
      oracle.matches(down(step(atom("foo"), atom("bar"), variant.selectOther ? "below" : "child")), node)),
    finding: "R3.1",
  },
  subtraction: {
    operand: '#·"b"', formal: "#·@P", actual: '"b"', other: "#·root",
    body: "$x:root",
    input: "ab",
    use: (operand, node) => "((" + node + " ∖ " + operand + ') ≅ #·root⁅ ·left ⁆) ∧ ((' + node + " ∖ " + operand + ').source-text = "ab")',
    rules: pairRules, spliced: splicePair,
    functionBody: node => "((" + node + ' ∖ #·"b") ≅ #·root⁅ ·left ⁆) ∧ ((' + node + ' ∖ #·"b").source-text = "ab")',
    expect: variant => verdict(namedPair, (oracle, node) => {
      const view = oracle.subtract(node, variant.selectOther ? atom("root") : { terminal: "b" });
      return oracle.matches(atom("root", [atom("left")]), view) && view.span[1] === 2;
    }),
    finding: "R1.4",
  },
  masks: {
    operand: "#·right", formal: "#·@P", actual: "right", other: "#·z",
    body: "$x:root",
    input: "ab",
    use: (operand, node) => "¬((" + node + " ∖ (" + operand + " ∪ #·z)) ∖ #·root⁅ ·left ⁆).present",
    rules: [...pairRules, '%rule z "z"'],
    spliced: [...splicePair, '%rule z "z"'],
    expand(variant) {
      return [variant,
        { ...variant, name: variant.name + "-intersection", expr: variant.expr.replace(" ∪ #·z", " ∩ #·right") },
        { ...variant, name: variant.name + "-difference", expr: variant.expr.replace(" ∪ #·z", " ∖ #·z") }];
    },
    expect: variant => verdict(namedPair, (oracle, node) => {
      const first = oracle.subtract(node, atom(variant.selectOther ? "z" : "right"));
      return !oracle.subtract(first, atom("root", [atom("left")]));
    }),
    finding: "R3.3",
  },
  substitution: {
    operand: "#(⋮ (root↘r))", formal: "#(⋮ (root↘@P))", actual: "r", other: "#·z",
    body: "$x:root",
    use: (operand, node) => node + " ≅ " + operand,
    rules: ['%rule root r', '%rule r "a"', '%rule z "z"'],
    spliced: ['%rule root *piece', '%rule piece r', '%rule r "a"', '%rule z "z"'],
    expand(variant, supplier) {
      if (supplier !== "formal") return [variant];
      const bad = { ...variant, name: variant.name + "-bad", body: variant.body.replace("(r)", "(= 9)"),
        error: "path step needs two patterns", site: "@P", last: true };
      return [variant,bad,{ ...bad, name: bad.name + "-skipped", expr: "1 = 1 ∨ (" + bad.expr + ")", error: undefined }];
    },
    expect: variant => !variant.selectOther,
    finding: "R4.5",
  },
  selector: {
    operand: "#·z", formal: "#·@P", actual: "z", other: "#·r",
    use: (operand, node) => "(" + node + " ∖ " + operand + ").has-value(K)",
    choice: choose => "($x." + (choose ? "present" : "has(Never)") + ' ? ["a"] | ($x ∖ #·r)).present',
    functionBody: node => "(" + node + " ∖ #·z)",
    rules: ['%rule r "a" → {K:"v",value:"a"}', '%rule z "z"'],
    spliced: ['%rule r *piece → {K:"v",value:"a"}', '%rule piece "a"', '%rule z "z"'],
    expand(variant, supplier) {
      if (supplier === "conditional") return [
        variant,
        { ...variant, name: variant.name + "-string", expr: variant.expr.replace('["a"]', '"a"'),
          ...(variant.selectOther ? {} : { error: "a method has the wrong receiver or arguments", site: ".present", last: true }), finding: "R4.2" },
      ];
      const receiver = supplier === "function" ? variant.expr : variant.expr.slice(0, variant.expr.lastIndexOf(".has-value"));
      return [".has(K)", ".has-value(K)", "'K = \"v\""].map(selector => ({
        ...variant, name: variant.name + "-" + selector, expr: receiver + selector,
      }));
    },
    expect: variant => !variant.selectOther && verdict(r, (oracle, node) => oracle.field(oracle.subtract(node, atom("z")), "K", "valued")),
    finding: "R4.1",
  },
  inventory: {
    operand: "#·a", formal: "#·@P", actual: "a", other: "#·z",
    use: (operand, node) => "(" + node + " ∖ " + operand + ").present",
    rules: ['%rule r *a', '%rule a "a"', '%rule z "z"'],
    spliced: ['%rule r *piece', '%rule piece "a"', '%rule a "a"', '%rule z "z"'],
    expand(variant, supplier) {
      if (supplier === "conditional") return variant.selectOther ? [variant] : [variant,
        { ...variant, name: "both-mention", expr: "($x ∖ ($x.present ? #·a | #·a)).present", selectOther: false },
        { ...variant, name: "unsettled", expr: '($x ∖ ("q".split("").present ? #·a | #·z)).present', refusal: true }];
      if (supplier === "function") return [variant, { ...variant, name: variant.name + "-predecessor",
        definitions: [...variant.definitions, "%redefine-const $READ $node ↦ $READ($node)"] }];
      return [variant, { ...variant, name: variant.name + "-skipped", expr: "1 = 1 ∨ (" + variant.expr + ")" }];
    },
    expect: () => true,
    error: (variant, supplier) => supplier !== "splice" && !variant.selectOther ? spliceFault : undefined,
    finding: "R4.3",
  },
};

function document(row, variant, phase) {
  const lines = [...header, ...(variant.definitions ?? [])];
  if (variant.scoped) {
    lines.push("%rule text " + variant.body);
    if (variant.forward) lines.push(variant.forward);
    lines.push("%rule check(@P) " + (row.body ?? "$x:r"));
  } else {
    lines.push("%rule text " + (row.body ?? "$x:r"));
  }
  if (phase === "recognition") lines.push("%conditions " + variant.expr);
  else lines.push("%emit (" + variant.expr + ")? " + seen);
  return [...lines, ...(variant.rules ?? row.rules), ...suffix].join("\n");
}

export function location(source, needle, last = false) {
  const at = last ? source.lastIndexOf(needle) : source.indexOf(needle);
  if (at < 0) throw new Error("Missing fixture site " + needle);
  const before = source.slice(0, at).split("\n");
  return [before.length, [...before.at(-1)].length + 1];
}

export function crossedCases() {
  const cases = [];
  for (const [form, row] of Object.entries(forms)) {
    for (const [supplier, supply] of Object.entries(suppliers)) {
      for (const seed of supply(row)) for (const variant of row.expand?.(seed, supplier) ?? [seed]) {
        for (const phase of ["recognition", "publication", "binding", "audit"]) {
          const source = document(row, variant, phase);
          const error = variant.error ?? row.error?.(variant, supplier);
          const truth = row.expect(variant);
          const expected = phase === "binding" ? { result: "bound" } :
            phase === "audit" ? { result: "audit", notes: [], ...(form === "inventory" && { star: variant.refusal ? "refusal" : error ? "error" : "accept" }) } :
            variant.refusal ? { result: "refusal", phase: "recognition", site: location(source, "*a") } :
            error ? { result: "error", phase: error === spliceFault ? "recognition" : phase,
              message: error, site: location(source, variant.site ?? "*a", variant.last) } :
            phase === "recognition" ? { result: truth ? "accept" : "reject" } :
            { result: "accept", output: truth ? 1 : 0, ...(truth && { token: ["seen", "S"] }) };
          cases.push({
            id: [form, supplier, variant.name, phase].join("/"), form, supplier, phase, source, expected,
            input: variant.input ?? row.input ?? "a", finding: variant.finding ?? row.finding,
          });
        }
      }
    }
  }
  return cases;
}

// The semantic inputs are also used in the reference tests.
export { seen };
