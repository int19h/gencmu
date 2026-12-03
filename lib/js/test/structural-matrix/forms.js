import { atom, entry, leaf, reference, rule } from "./oracle.js";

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
const hasK = { name: "r", requirements: [["K", true]], value: "a" };

const forms = {
  atom: {
    operand: '#·r<K>="a"', formal: '#·r<@P>="a"', actual: "<K>", other: "#·z",
    use: (operand, node) => node + " ≅ " + operand,
    rules: ['%rule r "a" → {K,value:"a"}', '%rule z "z"'],
    spliced: ['%rule r *piece → {K,value:"a"}', '%rule piece "a"', '%rule z "z"'],
    expect: variant => verdict(r, (oracle, node) => oracle.matches(variant.selectOther ? atom("z") : hasK, node)),
    finding: "AG3",
  },
  sets: {
    operand: "#·r", formal: "#·@P", actual: "r", other: "#·z",
    use: (operand, node) => node + " ≅ (" + operand + " ∪ #·z)",
    rules: ['%rule r "a"', '%rule z "z"'],
    spliced: ['%rule r *piece', '%rule piece "a"', '%rule z "z"'],
    expand(variant) {
      return [variant, {
        ...variant, name: variant.name + "-intersection",
        expr: variant.expr.replace(" ∪ #·z", " ∩ #·r"),
      }, {
        ...variant, name: variant.name + "-difference",
        expr: variant.expr.replace(" ∪ #·z", " ∖ #·z"),
      }];
    },
    expect: variant => verdict(r, (oracle, node) => oracle.matches({
      union: [atom(variant.selectOther ? "z" : "r"), atom("z")],
    }, node)),
  },
  substitution: {
    operand: '#·root⁅ ·r ⁆', formal: "#·root⁅ ·@P ⁆", actual: "r", other: "#·z",
    body: "$x:root",
    use: (operand, node) => node + " ≅ " + operand,
    rules: ['%rule root r', '%rule r "a"', '%rule z "z"'],
    spliced: ['%rule root *piece', '%rule piece r', '%rule r "a"', '%rule z "z"'],
    expect: variant => verdict(rule("root", [r]), (oracle, node) =>
      oracle.matches(variant.selectOther ? atom("z") : atom("root", [atom("r")]), node)),
  },
  selector: {
    operand: "{K}", formal: "@P", actual: "= {K}", other: "{Z}",
    use: (operand, node) => node + ".select(" + operand + ").has(K)",
    rules: ['%rule r "a" → {K:"v",value:"a"}'],
    spliced: ['%rule r *piece → {K:"v",value:"a"}', '%rule piece "a"'],
    expect: variant => !variant.selectOther && verdict(r, (oracle, node) => oracle.field(node, "K", "has")),
  },
  inventory: {
    operand: "#·a", formal: "#·@P", actual: "a", other: "#·z",
    use: (operand, node) => "1 = 1 ∨ (" + node + " ≅ " + operand + ")",
    choice: choose => '1 = 1 ∨ ($x ≅ (1 = ' + (choose ? '1' : '2') + ' ? #·a | #·z))',
    rules: ['%rule r *a', '%rule a "a"', '%rule z "z"'],
    spliced: ['%rule r *piece', '%rule piece "a"', '%rule a "a"', '%rule z "z"'],
    expand(variant, supplier) {
      return supplier !== "function" ? [variant] : [variant, {
        ...variant, name: variant.name + "-predecessor",
        definitions: [...variant.definitions, "%redefine-const $READ $node ↦ $READ($node)"],
      }];
    },
    expect: () => true,
    error: (variant, supplier) => supplier !== "splice" && !variant.selectOther ? spliceFault : undefined,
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
  if (phase === "recognition") lines.push("%conditions (" + variant.expr + ")");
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
              message: error } :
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
