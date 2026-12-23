// Stages whose statements stand in several documents. A fact of a stage or
// of an earlier stage must not depend on the document that states it
// (docs/engine.md, "Identity and names"). Each form crosses the layouts of
// a pipeline, and each cell runs from the sources, from supplied DOMs and
// from the entries of a cache.

const seen = 'ε{Seen,value:"s",image:"s"}';
const one = { result: "accept", output: 1 }, none = { result: "accept", output: 0 }, reject = { result: "reject" };
/** @param {string[]} lines */
const fenced = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The layouts of a pipeline: how its documents hold the statements of each
 * stage. A statement is one string, whose clauses stand on lines of their
 * own.
 * @type {Record<string, (stages: {head: string, body: string[]}[]) => {main: string[], documents: Record<string, string[]>}>}
 */
const layouts = {
  "one document": stages => ({ main: stages.flatMap(({ head, body }) => [head, ...body]), documents: {} }),
  "a document for each stage": stages => include(stages, () => true, true),
  "a document for the rules of each stage": stages => include(stages, () => true, false),
  "the first stage in a document": stages => include(stages, index => index === 0, true),
  "the last stage in a document": stages => include(stages, index => index === stages.length - 1, true),
  "a document for each statement": stages => {
    /** @type {Record<string, string[]>} */
    const documents = {};
    const main = stages.flatMap(({ head, body }, index) => [head, ...body.map((statement, at) => {
      documents[`s${index}-${at}.md`] = [statement];
      return `%include "s${index}-${at}.md"`;
    })]);
    return { main, documents };
  },
};

/**
 * @param {{head: string, body: string[]}[]} stages
 * @param {(index: number) => boolean} moved
 * @param {boolean} whole whether the document also holds the %stage directive
 */
function include(stages, moved, whole) {
  /** @type {Record<string, string[]>} */
  const documents = {};
  const main = stages.flatMap(({ head, body }, index) => {
    if (!moved(index)) return [head, ...body];
    documents[`s${index}.md`] = whole ? [head, ...body] : body;
    return [...(whole ? [] : [head]), `%include "s${index}.md"`];
  });
  return { main, documents };
}

/**
 * The document and the place of a text that only one statement holds.
 * @param {Record<string, string>} documents
 * @param {string} text
 */
function placeOf(documents, text) {
  const places = Object.entries(documents).flatMap(([document, source]) => source.split("\n").flatMap((line, index) =>
    line.includes(text) ? [{ document, site: [index + 1, [...line.slice(0, line.indexOf(text))].length + 1] }] : []));
  if (places.length !== 1) throw new Error(`${text} stands at ${places.length} places`);
  return places[0];
}

/**
 * @param {string} name
 * @param {{head: string, body: string[]}[]} stages
 * @param {[string, any][]} runs the inputs, each with its outcome. The text
 * at in an outcome gives the place of an error.
 * @param {string} [phase]
 */
function crossed(name, stages, runs, phase = "recognition") {
  return Object.entries(layouts).flatMap(([layout, lay]) => {
    const { main, documents: parts } = lay(stages);
    const source = fenced(main), documents = Object.fromEntries(Object.entries(parts).map(([path, lines]) => [path, fenced(lines)]));
    return runs.map(([input, { at, ...expected }]) => ({ id: `documents/${name}, ${input}, ${layout}`, form: "documents", supplier: "source", phase, source, documents, input,
      cached: true, expected: at === undefined ? expected : { ...expected, ...placeOf({ "p.md": source, ...documents }, at) } }));
  });
}

const greedy = "%ambiguity-resolution greedy";
/** @param {string[]} body */
const first = body => ({ head: "%stage first", body: [greedy, "%const $OUTPUTS {A,kind,n}", '%const $DEFAULTS $n ↦ {value:"v",image:"v"}', "%rule text {item}", ...body] });
/** @param {string[]} body */
const last = body => ({ head: "%stage main", body: [greedy, "%const $OUTPUTS {Seen}", ...body] });
/** @param {string} condition */
const pair = condition => `%rule text $t:A $u:A\n%conditions ${condition}\n%emit ${seen}`;

/** A key whose value one stage writes and a later stage compares. */
function values() {
  const item = '%rule item "a" → {A,kind:"x"} | "b" → {A,kind:"y"} | "c" → {A,kind:"x"}\n%emit', equal = "$t'kind = $u'kind";
  const both = /** @type {[string, any][]} */ ([["aa", one], ["ab", reject], ["ac", one]]), two = both.slice(0, 2);
  const number = "%rule item \"a\" → {A,n:1} | \"b\" → {A,n:2}\n%emit";
  return [
    ...crossed("two payloads are equal", [first([item]), last([pair(equal)])], both),
    ...crossed("two payloads differ", [first([item]), last([pair("$t'kind ≠ $u'kind")])], [["aa", reject], ["ab", one]]),
    ...crossed("a late comparison of two payloads", [first([item]), last([`%rule text $t:A $u:A\n%emit (${equal})? ${seen}`])], [["aa", one], ["ab", none]], "publication"),
    ...crossed("the order of two payloads", [first([number]), last([pair("$t'n < $u'n")])], [["ab", one], ["ba", reject]]),
    ...crossed("a payload of a template", [first(['%rule item w("a","x") | w("b","y")\n%emit', "%rule w(@L,@K) @L → {A,kind:@K}"]), last([pair(equal)])], two),
    ...crossed("a payload of a bag in a call", [first(["%const $ID $v ↦ $v", '%rule item "a" → {*$ID({A,kind:"x"})} | "b" → {*$ID({A,kind:"y"})}\n%emit']), last([pair(equal)])], two),
    ...crossed("a payload of an emission", [first(['%rule item "a"\n%emit ε{A,kind:"x",value:"v",image:"v"}', '%extend-rule item "b"\n%emit ε{A,kind:"y",value:"v",image:"v"}']), last([pair(equal)])], two),
    ...crossed("a payload that the last stage copies", [first([item]), last([`%rule text $t:i $u:i\n%conditions ${equal}\n%emit ${seen}`, "%rule i $x:A → {kind:$x'kind}"])], two),
    ...crossed("a private key of the same name", [first(["%redefine-const $OUTPUTS {A}", "%rule item $x:(\"a\" | \"b\") → {A,kind:$x'value}\n%emit"]),
      last([`%rule text $t:i $u:i\n%conditions ${equal}\n%emit ${seen}`, '%rule i A → {kind:"x"}'])], [["ab", one]]),
    ...crossed("a payload that a middle stage passes on", [first([item]),
      { head: "%stage middle", body: [greedy, "%const $OUTPUTS {*$INPUTS}", '%const $DEFAULTS $n ↦ {value:"v",image:"v"}', "%rule text {step}", "%rule step $x:A → {*$x}\n%emit"] }, last([pair(equal)])], two),
  ];
}

/**
 * The ways to write a key in the first stage. Each one gives the result of
 * the direct write.
 */
function writers() {
  const forms = /** @type {[string, string[]][]} */ ([
    ["a direct write", ['%rule item "a" → {A,kind:"x"} | "b" → {A,kind:"y"}\n%emit']],
    ["a value of a formal", ['%rule item w("a","x") | w("b","y")\n%emit', "%rule w(@L,@K) @L → {A,kind:@K}"]],
    ["a splat of a formal", ['%rule item w("a",= {kind:"x"}) | w("b",= {kind:"y"})\n%emit', "%rule w(@L,@E) @L → {A,*@E}"]],
    ["an edit of an instance", ['%rule item w("a") | w("b")\n%emit', "%rule w(@L) @L → {A}", '%redefine-rule w("a") "a" → {A,kind:"x"}', '%redefine-rule w("b") "b" → {A,kind:"y"}']],
    ["a value from a constant", ['%const $X "x"', '%const $Y "y"', '%rule item "a" → {A,kind:$X} | "b" → {A,kind:$Y}\n%emit']],
    ["a value from a chain of constants", ['%const $X "x"', "%const $Z $X", '%const $Y "y"', "%redefine-const $Y $Y", '%rule item "a" → {A,kind:$Z} | "b" → {A,kind:$Y}\n%emit']],
    ["a marked constant through a formal", ['%const $X "x"', '%const $Y "y"', '%rule item w("a",= $X) | w("b",= $Y)\n%emit', "%rule w(@L,@K) @L → {A,kind:@K}"]],
    ["a splat of a constant", ['%const $X {kind:"x"}', '%const $Y {kind:"y"}', '%rule item "a" → {A,*$X} | "b" → {A,*$Y}\n%emit']],
  ]);
  const same = "$t.has-value(kind) ∧ $u.has-value(kind) ∧ $t'kind = $u'kind", other = "$t.has-value(kind) ∧ $u.has-value(kind) ∧ ¬($t'kind = $u'kind)";
  return forms.flatMap(([name, lines]) => [
    ...crossed(`${name}, equal`, [first(lines), last([pair(same)])], [["aa", one], ["ab", reject]]),
    ...crossed(`${name}, not equal`, [first(lines), last([pair(other)])], [["aa", reject], ["ab", one]]),
  ]);
}

/** A key that the constants of a stage write or read. */
function constants() {
  const text = (/** @type {string} */ condition) => `%rule text $t:i $u:i\n%conditions ${condition}\n%emit ${seen}`;
  const bags = ['%const $X {A,kind:"x"}', '%const $Y {A,kind:"y"}', '%rule i "a" → {*$X} | "b" → {*$Y}'];
  return [
    ...crossed("a literal and a constant bag", [last([text("$u'kind = \"x\""), ...bags])], [["aa", one], ["ab", reject]]),
    ...crossed("two constant bags", [last([text("$t'kind = $u'kind"), ...bags])], [["aa", one], ["ab", reject]]),
    ...crossed("a bag of a function", [last([text("$u'kind = \"x\""), "%const $B $v ↦ {A,kind:$v}", '%rule i "a" → {*$B("x")} | "b" → {*$B("y")}'])], [["aa", one], ["ab", reject]]),
    ...crossed("a function that deletes a key", [last([text("$u.has-value(kind)"), "%const $D $n ↦ {*$n,¬kind}", "%rule i $x:j → {*$D($x)}", '%rule j "a" → {A,kind:"x"} | "b" → {A}'])], [["aa", reject], ["ab", reject]]),
    ...crossed("a predicate that a statement redefines", [last([text("$P($u)"), "%const $P $n ↦ $n'kind = \"y\"", "%redefine-const $P $n ↦ $n'kind = \"x\"", ...bags])], [["aa", one], ["ab", reject]]),
  ];
}

/** An error names the document and the place of the part that fails. */
function faults() {
  const i = '%rule i "a" → {A,kind:"x"} | "b" → {A,kind:"y"}', types = "= requires comparable operands of one type";
  /** @param {string | {pattern: string}} message @param {string} at @param {string} [phase] */
  const fault = (message, at, phase = "recognition") => ({ result: "error", phase, message, at });
  const text = (/** @type {string} */ condition) => `%rule text $t:i $u:i\n%conditions ${condition}\n%emit ${seen}`;
  const late = (/** @type {string} */ condition) => `%rule text $t:i $u:i\n%emit (${condition})? ${seen}`;
  const cycle = ["%const $F $n ↦ $G($n)", "%const $G $n ↦ $F($n)"];
  const guard = ['%const $M {A,(1 = "z")? kind:"x"}', '%rule i "a" → {A} | "b" → {*$M}'];
  return [
    ...crossed("a fault in a function", [last([text("$P($u)"), "%const $P $n ↦ $n'kind = 1", i])], [["ab", fault(types, "= 1")]]),
    ...crossed("a cycle of functions", [last([text("$F($u)"), ...cycle, i])], [["ab", fault("a cycle of constants reaches $F", "$F($n)")]]),
    ...crossed("a late cycle of functions", [last([late("$F($u)"), ...cycle, i])], [["ab", fault("a cycle of constants reaches $F", "$F($n)", "publication")]], "publication"),
    ...crossed("a guard in a constant bag", [last([text("$u.has(kind)"), ...guard])], [["ab", fault(types, '= "z"')]]),
    ...crossed("a guard in an argument", [last([text("$u.has(kind)"), "%const $ID $v ↦ $v", '%rule i "a" → {A} | "b" → {*$ID({A,(1 = "z")? kind:"x"})}'])], [["ab", fault(types, '= "z"')]]),
    ...crossed("a sum in a constant bag", [last([late("$u'kind = 1"), '%const $M {A,kind:(1 + "z")}', '%rule i "a" → {A} | "b" → {*$M}'])], [["ab", fault("+ requires number operands", '+ "z"', "publication")]], "publication"),
    ...crossed("the presence of a sum that fails", [last([text("$u.has(kind)"), '%const $M {A,kind:(1 + "z")}', '%rule i "a" → {A} | "b" → {*$M}'])], [["ab", one]]),
    ...crossed("a guard in an argument of a template", [last([text("$u.has(kind)"), '%rule i "a" → {A} | w(= {A,(1 = "z")? kind:"x"})', '%rule w(@E) "b" → {*@E}'])], [["ab", fault(types, '= "z"')]]),
    ...crossed("a condition in an argument of a template", [last([text("$t.has(A) ∨ $u.has(A)"), '%rule i "a" → {A} | w(= (1 = "z"))', '%rule w(@P) "b"\n%conditions @P'])], [["ab", fault(types, '= "z"')]]),
    ...crossed("a sum in an argument of a template", [last([text("$u'kind = 1"), '%rule i "a" → {A} | w(= (1 + "z"))', '%rule w(@K) "b" → {A,kind:@K}'])], [["ab", fault("+ requires number operands", '+ "z"')]]),
    ...crossed("a late sum in an argument of a template", [last([late("$u'kind = 1"), '%rule i "a" → {A} | w(= (1 + "z"))', '%rule w(@K) "b" → {A,kind:@K}'])], [["ab", fault("+ requires number operands", '+ "z"', "publication")]], "publication"),
    ...crossed("a key set in a pattern of a template", [last(["%rule text w(i=$X)\n%emit " + seen, "%const $X {A}", "%rule w(@P) $x:i\n%conditions $x ≅ #·@P", i])], [["a", fault("a string is needed here, not a tag set", "$X)")]]),
    ...crossed("a pattern where a value test needs a string", [last([`%rule text w(= #·i)\n%emit ${seen}`, "%rule w(@P) i=@P z", i, "%rule z \"b\""])], [["ab", fault({ pattern: "a value test needs a string, in w\\(" }, "@P z")]]),
    ...shared(),
  ];
}

/**
 * A fault in a function of a document whose own rule holds another fault,
 * which no parse reaches. Each part keeps its own failure.
 */
function shared() {
  const rules = ["%const $P $n ↦ $n'kind = 1", "%rule spare $t:i $u:i\n%conditions $t ≅ \"q\"", '%rule i "a" → {A,kind:"x"}'];
  const main = ["%stage main", greedy, "%const $OUTPUTS {Seen}", `%rule text $t:i $u:i\n%conditions $P($t) ∧ $P($u)\n%emit ${seen}`];
  return [["after", [...main, '%include "b.md"']], ["before", [main[0], '%include "b.md"', ...main.slice(1)]]].map(([place, lines]) => ({
    id: `documents/two failures of one document, included ${place} the rule`, form: "documents", supplier: "source", phase: "recognition", source: fenced(/** @type {string[]} */ (lines)),
    documents: { "b.md": fenced(rules) }, input: "aa", cached: true,
    expected: { result: "error", phase: "recognition", message: "= requires comparable operands of one type", ...placeOf({ "b.md": fenced(rules) }, "= 1") } }));
}

/**
 * A formal in a field of a call that a template writes twice, in a body and
 * in a pattern or a splice. The field takes no expression, so a marked
 * argument gives it a computed value. The two calls name one instance.
 */
function repeatedCalls() {
  const letters = '%rule r "a" → {A,K,value:"a"} | "b" → {A,value:"b"}', z = '%rule z "z"', u = "%rule u(@Q) @Q";
  const body = "%rule unit(@T) @T", test = "%rule unit(@T) $y:r\n%conditions $y ≅ @T";
  // The argument, the field, the template of the inner call, an input that
  // the field takes and one that it rejects.
  const fields = /** @type {[string, string, string, string, string, string][]} */ ([
    ["a requirement", "= {A,K}", "r<@P>", body, "a", "b"],
    ["a negated requirement", "= {K,Z}", "r<¬@P>", body, "b", "c"],
    ["a requirement in a list", "= {A,K}", "r<A @P>", body, "a", "b"],
    ["a value test", '= "a" ++ ""', "r=@P", body, "a", "b"],
    ["a literal", '= "a" ++ ""', "(@P z)", body, "az", "bz"],
    ["a range endpoint", '= "b" ++ ""', '"a"..@P', body, "b", "c"],
    ["an inner call", "= {A,K}", "u(r<@P>)", body, "a", "b"],
    ["a pattern", "= {A,K}", "= #·r<@P>", test, "a", "b"],
    ["a pattern atom", "= (1 = 1 ? #·r<K> | #z)", "= #@P", test, "a", "b"],
  ]);
  /** @param {string} name @param {string[]} main @param {string[]} templates @param {[string, any][]} runs @param {string} [phase] */
  const laid = (name, main, templates, runs, phase = "recognition") => {
    const head = ["%stage main", greedy, "%const $OUTPUTS {Seen}", ...main], rules = [letters, z, u];
    return /** @type {[string, string[], Record<string, string>][]} */ ([
      ["one document", [...head, ...templates, ...rules], {}],
      ["the templates in a document", [...head, '%include "t.md"', ...rules], { "t.md": fenced(templates) }],
    ]).flatMap(([layout, lines, documents]) => runs.map(([input, { at, ...expected }]) => {
      const source = fenced(lines);
      return { id: `documents/${name}, ${input}, ${layout}`, form: "documents", supplier: "source", phase, source, documents, input, cached: true,
        expected: at === undefined ? expected : { ...expected, ...placeOf({ "p.md": source, ...documents }, at) } };
    }));
  };
  const between = ["%rule middle(@M) outer(@M)", "%rule other(@N) r<@N>"];
  const late = (/** @type {string} */ call) => `%rule outer(@P) $x:${call} | "x" $x:r\n%emit ($x ≅ #${call})? ${seen}`;
  const early = (/** @type {string} */ call) => `%rule outer(@P) $x:${call}\n%conditions $x ≅ #${call}\n%emit ${seen}`;
  const splice = (/** @type {string} */ call) => `%rule outer(@P) *${call} | "c" $x:r\n%conditions $x ≅ #${call}`;
  // The place of a splice is its mark in a source, and its call in a DOM.
  const conflict = { result: "error", phase: "recognition", message: "splice" };
  return [
    ...fields.flatMap(([name, argument, field, template, good, bad]) => {
      const call = `unit(${field})`, text = `%rule text outer(${argument})`;
      return [
        ...laid(`${name} of a repeated call in a condition`, [text], [early(call), template], [[good, one], [bad, reject]]),
        ...laid(`${name} of a repeated call in a guard`, [text], [late(call), template], [[good, one]], "publication"),
        ...laid(`${name} of a repeated call in a splice`, [text], [splice(call), template], [[good, conflict]]),
        ...laid(`${name} of a repeated call after another computed field`, [`%rule text "o" other(= {K,A}) | middle(${argument})`], [early(call), template, ...between], [[good, one], [bad, reject]]),
      ];
    }),
    // Equal values with different written forms name two instances.
    ...[["= {A,K}", "= {A,K}", one], ["= {A,K}", "= {K,A}", reject], ["= {A,K}", "= {A} ∪ {K}", reject], ["= {A,K}", "= $KS", reject], ["= $KS", "= $KS", one]].flatMap(([left, right, expected]) =>
      laid(`two calls with ${left} and ${right}`, ["%const $KS {A,K}", `%rule text outer(${left}, ${right})`],
        [`%rule outer(@P,@Q) $x:unit(r<@P>)\n%conditions $x ≅ #unit(r<@Q>)\n%emit ${seen}`, body], [["a", expected]])),
  ];
}

/** A call that wraps its own formal, in the argument of a template of another document. */
function growingCalls() {
  const error = { result: "error", phase: "recognition", message: { pattern: "unbounded-instantiation: f:0 → f:0" }, at: 'f((@P "z"))' };
  return crossed("a growing call in an argument", [last([`%rule text f("a")\n%emit ${seen}`, '%rule f(@P) "x" | "y" g(f((@P "z")))', "%rule g(@Q) @Q"])], [["x", one], ["yx", error]]);
}

export function documentCases() {
  return [...values(), ...writers(), ...constants(), ...faults(), ...repeatedCalls(), ...growingCalls()];
}
