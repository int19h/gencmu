// Cells for the instances of templates: the key of a call, the names that
// an instance uses, a closed guard in an instance, the scope of a function
// argument, and a query after the choice of a parse. A cell whose name ends
// in "direct" writes the same rule with no template.
import { cell, fault, none, one, P, R, seen } from "./review.js";

const reject = { result: "reject" };
const phases = /** @type {[string, (guard: string) => string[]][]} */ ([["recognition", R], ["publication", P]]);
const splice = fault("recognition", "splice", "*a");
/** @type {typeof fault} a refusal with its phase, message and the site of its needle */
const refusal = (phase, message, needle, last) => source => ({ ...fault(phase, message, needle, last)(source), result: "refusal" });

/**
 * An edit of one call beside another call of the same template. An input
 * of `b` is accepted only where the two calls have one key.
 */
function argumentKeys() {
  const letter = '%rule letter "a" → {J,K,value:"a"}';
  const word = (/** @type {string} */ call, /** @type {string} */ edit) => [`%rule text word(${call})`, `%emit ${seen}`,
    "%rule word(@Q) $x:letter", "%conditions $x ≅ #·letter<@Q>", letter, `%extend-rule word(${edit}) "b"`];
  const group = (/** @type {string} */ inner, /** @type {string} */ edit) => ["%rule text group(= {J})", `%emit ${seen}`, `%rule group(@P) word(${inner})`,
    "%rule word(@Q) $x:letter", "%conditions $x ≅ #·letter<@Q>", letter, `%extend-rule word(${edit}) "b"`];
  const named = (/** @type {string[]} */ constants, /** @type {string} */ call, /** @type {string} */ edit) => [...constants, `%rule text word(${call})`, `%emit ${seen}`,
    `%rule word(@Q) $x:letter`, "%conditions $x ≅ @Q ∨ ¬($x ≅ @Q)", letter, `%extend-rule word(${edit}) "b"`];
  const test = (/** @type {string[]} */ constants, /** @type {string} */ call, /** @type {string} */ edit) => [...constants, `%rule text word(${call})`, `%emit ${seen}`,
    `%rule word(@Q) $x:letter`, "%conditions $x'value = @Q ∨ ¬($x'value = @Q)", letter, `%extend-rule word(${edit}) "b"`];
  const sets = ["%const $X {J}", "%const $Y {J,K}", "%const $Z {J}"];
  const patterns = ["%const $X #·letter", "%const $Y #·letter<J>"];
  const rows = /** @type {[string, string[], any][]} */ ([
    ["word(J) and word(J)", word("J", "J"), one],
    ["word(J) and word(= {J})", word("J", "= {J}"), reject],
    ["word(= {J}) and word(J)", word("= {J}", "J"), reject],
    ["word(= {J}) and word(= {J})", word("= {J}", "= {J}"), one],
    ["a formal in a union and its value", group("= (@P ∪ {K})", "= ({J} ∪ {K})"), one],
    ["a formal in a union and another union", group("= (@P ∪ {K})", "= ({J} ∪ {Z})"), reject],
    ["a formal in a union and the reversed union", group("= (@P ∪ {K})", "= ({K} ∪ {J})"), reject],
    ["a marked formal and its value", group("= @P", "= {J}"), one],
    ["a forwarded formal and its value", group("@P", "= {J}"), one],
    ["a nested and a flat intersection of constants", [...sets, ...word("= ($X ∩ ($Y ∩ $Z))", "= ($X ∩ $Y ∩ $Z)")], reject],
    ["two nested intersections of constants", [...sets, ...word("= ($X ∩ ($Y ∩ $Z))", "= ($X ∩ ($Y ∩ $Z))")], one],
    ["a nested and a flat intersection with a pattern", named(patterns, "= (#·letter ∩ ($X ∩ $Y))", "= (#·letter ∩ $X ∩ $Y)"), one],
    ["a string and a marked string", test([], '"a"', '= "a"'), one],
    ["a marked string and a string", test([], '= "a"', '"a"'), one],
    ["a string and a constant of the same value", test(['%const $S "a"'], '"a"', "= $S"), reject],
    ["a string and a join of the same value", test([], '"a"', '= ("a" ++ "")'), reject],
  ]);
  const second = ["%rule text named", `%emit ${seen}`, "%rule f(@P) @P", '%rule named = f(= "a")', '%rule other = f("a")'];
  return [...rows.flatMap(([name, lines, expected]) => [
    cell(`instances/an edit beside a call, ${name}, a`, "instances", "recognition", lines, "a", one),
    cell(`instances/an edit beside a call, ${name}, b`, "instances", "recognition", lines, "b", expected),
  ]),
  cell("instances/a second name for one string argument", "instances", "recognition", second, "a", fault("binding", "an instance has at most one public name", "%rule other"))];
}

/** The names that a definition uses conflict with a splice of the same rule. */
function usedNames() {
  const ends = ['%rule a "a"', '%rule z "z"', '%rule r "b"'];
  const helper = (/** @type {string} */ guard, /** @type {(guard: string) => string[]} */ wrap) => ['%rule helper(@P) "c" [$x:r]', ...wrap(guard)];
  /** @type {any[]} */
  const cells = [];
  for (const [name, expected] of /** @type {[string, any][]} */ ([["a", splice], ["z", none]])) {
    const callback = `%const $F $u ↦ ($u ≅ #·${name})`;
    const add = (/** @type {string} */ id, /** @type {string} */ phase, /** @type {string[]} */ lines) =>
      cells.push(cell(`instances/${id} uses ${name}, ${phase}`, "inventory", phase.split(",")[0], lines, "a", expected));
    for (const [phase, wrap] of phases) for (const [method, call] of [["any", "$x.any(F)"], ["all", "$x.all(F)"], ["a map", "($x!(F)).all($v ↦ $v)"]]) {
      add(method, `${phase}, direct`, [callback, "%rule text *a | helper", ...ends, '%rule helper "c" [$x:r]', ...wrap(call.replace("F", "$F").replace("$$", "$"))]);
      add(method, phase, [callback, "%rule text *a | helper(= $F)", ...ends, ...helper(call.replace("F", "@P"), wrap)]);
    }
    add("a forwarded function", "recognition", [callback, "%rule text *a | outer(= $F)", ...ends, "%rule outer(@Q) helper(@Q)", ...helper("$x.any(@P)", R)]);
    add("a named instance", "recognition", [callback, "%rule text *a | named", "%rule named = helper(= $F)", ...ends, ...helper("$x.any(@P)", R)]);
    add("a function argument", "recognition", [`%rule text *a | helper(= $u ↦ ($u ≅ #·${name}))`, ...ends, ...helper("$x.any(@P)", R)]);
  }
  for (const [list, expected] of /** @type {[string, any][]} */ ([["a | z", splice], ["z | r", none]])) for (const [phase, wrap] of phases) {
    const add = (/** @type {string} */ id, /** @type {string[]} */ lines) =>
      cells.push(cell(`instances/${id} uses ${list}, ${phase}`, "inventory", phase, lines, "a", expected));
    const near = ['%rule helper(@P) "c" $x:r', ...wrap("$x.followed-by(@P)")];
    add("a neighbor test, direct,", ["%rule text *a | helper", ...ends, '%rule helper "c" $x:r', ...wrap(`$x.followed-by(${list})`)]);
    add("a neighbor test", [`%rule text *a | helper(${list})`, ...ends, ...near]);
    add("a neighbor test that does not decide", [`%rule text *a | helper(${list})`, ...ends, '%rule helper(@P) "c" $x:r', ...wrap("(1 = 1 ∨ $x.followed-by(@P))")]);
    add("a forwarded list", [`%rule text *a | outer(${list})`, ...ends, "%rule outer(@Q) helper(@Q)", ...near]);
    add("the list of a named instance", ["%rule text *a | named", `%rule named = helper(${list})`, ...ends, ...near]);
  }
  return cells;
}

/** A closed guard selects a pattern for the features and the constants of the parse. */
function closedGuards() {
  const lines = (/** @type {string} */ set, /** @type {string} */ call, /** @type {string} */ head, /** @type {string} */ choice) => [`%const $MODE {${set}}`,
    `%rule text ${call}`, `%rule ${head}`, `%conditions ($x ≅ ($MODE.has(Strict) ? ${choice}))`, `%emit ${seen}`, '%rule r "a" → {K,value:"a"}', '%rule z "z"'];
  return /** @type {[string, any][]} */ ([["Strict", one], ["Other", reject]]).flatMap(([set, expected]) => [
    cell(`instances/a closed guard with ${set}, direct`, "instances", "recognition", lines(set, "helper", "helper $x:r", "#·r | #·z"), "a", expected),
    cell(`instances/a closed guard with ${set}`, "instances", "recognition", lines(set, "helper(r)", "helper(@P) $x:@P", "#·r | #·z"), "a", expected),
    cell(`instances/a closed guard with ${set} before a formal`, "instances", "recognition", lines(set, "helper(r)", "helper(@P) $x:@P", "#·@P | #·z"), "a", expected),
  ]);
}

/**
 * A filtered term as an argument, which holds requirements as a requirement
 * list does. A requirement position takes only the list.
 */
function filteredArguments() {
  const rules = [`%emit ${seen}`, "%rule t(@X) $x:@X"], r = '%rule r "a" → {A,K,value:"a"} | "b" → {A,value:"b"}';
  const forms = /** @type {[string, string, string[], string[]][]} */ ([
    ["a filter", "t(r<K>)", rules, ["a"]],
    ["a negated filter", "t(r<¬K>)", rules, ["b"]],
    ["a filter and a value", 't(r<K>="a")', rules, ["a"]],
    ["a filter whose value a condition reads", "t(r<K>)", [...rules, "%conditions $x'value = \"a\""], ["a"]],
    ["a filter that a second template passes on", "s(r<K>)", [...rules, "%rule s(@Y) t(@Y)"], ["a"]],
    ["a requirement list", "t(<K>)", [rules[0], "%rule t(@X) $x:r<A @X>"], ["a"]],
  ]);
  return [
    ...forms.flatMap(([name, call, lines, accepted]) => ["a", "b"].map(input => cell(`instances/${name} as an argument, ${input}`, "instances", "recognition",
      [`%rule text ${call}`, ...lines, r], input, accepted.includes(input) ? one : reject))),
    cell("instances/a filtered term in a requirement", "instances", "recognition", ["%rule text t(r<K>)", rules[0], "%rule t(@X) $x:r<A @X>", r], "a",
      fault("recognition", "argument r<K> is invalid at @X in requirement position", "@X>")),
    // A message names the template that the author wrote, not its instance.
    cell("instances/a value that an instance writes", "instances", "recognition", ["%rule text $x:n", "%conditions $x'value = \"a\"", rules[0], "%rule n = t(r)", '%rule t(@X) @X → {value:"z"}', r], "a",
      fault("recognition", "join of its input: t: alternative 1 writes", "'value = ")),
  ];
}

/**
 * An instance fails as a whole where a parse enters it, also where another
 * definition of it can take the argument.
 */
function failedDefinitions() {
  const rules = [`%emit ${seen}`, "%rule f(@P) r<@P>"], ends = ['%rule q "a"', '%rule r "a" → {A,K,value:"a"} | "b" → {A,K,value:"b"}'];
  const invalid = fault("recognition", "argument q is invalid at @P in requirement position", "@P>");
  const forms = /** @type {[string, string[]][]} */ ([
    ["one definition", []],
    ["an extension", ["%extend-rule f(@P) @P"]],
    ["a new definition", ["%redefine-rule f(@P) @P"]],
    ["an extension of the instance", ["%extend-rule f(q) q"]],
    ["a new definition of the instance", ["%redefine-rule f(q) q"]],
  ]);
  return forms.flatMap(([name, edits]) => ["a", "xa"].map(input => cell(`instances/a failed definition and ${name}, ${input}`, "instances", "recognition",
    ['%rule text q | "x" f(q)', ...rules, ...edits, ...ends], input, input === "a" ? one : invalid)));
}

/**
 * A failed call, its splice and the splice of a name that a pattern holds
 * fail where a parse enters them, also under a label or a test.
 */
function labelledFailures() {
  const ends = ["%rule f(@P) r<@P>", '%rule q "a"', '%rule r "a" → {A,K,value:"a"}', '%rule z "z"', "%rule other $w:r", "%conditions $w ≅ #q"];
  const invalid = fault("recognition", "argument q is invalid at @P in requirement position", "@P>"), conflict = fault("recognition", "splice", "*q");
  const forms = ["$x:X", "X<A>", 'X="a"', "$x:X<A>", "[$x:X]", "{$x:X}", "{z / $x:X}", "$y:(z $x:X)", "(z | $x:X)", "$y:(X | z)", "{X<A>}"];
  return forms.flatMap(form => /** @type {[string, string, any][]} */ ([["f(q)", "instances", invalid], ["*f(q)", "instances", invalid], ["*q", "inventory", conflict]]).map(([symbol, area, expected]) =>
    cell(`instances/a failure in z ${form.replace("X", symbol)}`, area, "recognition", [`%rule text z ${form.replace("X", symbol)}`, `%emit ${seen}`, ...ends], "zza".slice(/^\{z|^\$y:\(z/.test(form) ? 0 : 1), expected)));
}

/**
 * A pattern field that cannot take its argument fails, also beside a valid
 * call that has the same pattern in its place.
 */
function failedPatterns() {
  const ends = [`%emit ${seen}`, "%rule t(@Q) $y:r", "%conditions $y ≅ @Q", '%rule r "a" → {A,K,value:"a"}'];
  const forms = /** @type {[string, string, string, string, string][]} */ ([
    ["a bag as an atom", "= #@P", "= {A,K}", "= #_", "a pattern parameter requires a rule, terminal, string or pattern"],
    ["a second exact prefix", "= #·@P<A>", "= #·r", "= #·r<A>", "an exact prefix conflicts with an argument prefix"],
  ]);
  return forms.flatMap(([name, field, argument, twin, message]) => [`"x" f(${argument}) | "y" t(${twin})`, `"y" t(${twin}) | "x" f(${argument})`].flatMap((body, order) => ["xa", "ya"].map(input =>
    cell(`instances/${name} beside ${twin}, order ${order}, ${input}`, "instances", "recognition", [`%rule text ${body}`, ends[0], `%rule f(@P) t(${field})`, ...ends.slice(1)], input,
      input === "ya" ? one : fault("recognition", message, field.includes("<") ? "@P<A>" : "@P)", true)))));
}

/** A constant whose value a field cannot take fails where a parse reaches the field, also in an instance. */
function failedFields() {
  const tail = [`%emit ${seen}`, '%rule r "a" → {K,value:"a"}'];
  return [
    cell("instances/a string in a requirement, direct", "instances", "recognition", ['%const $B "b"', "%rule text $x:r", "%conditions $x ≅ #·r<$B>", ...tail], "a", fault("recognition", "a tag set is needed here, not a string", "$B>")),
    cell("instances/a string in a requirement", "instances", "recognition", ['%const $B "b"', "%rule text helper(= $B)", `%emit ${seen}`, "%rule helper(@Q) $x:r", "%conditions $x ≅ #·r<@Q>", tail[1]], "a", fault("recognition", "a pattern test needs a key set, in helper", "@Q>")),
  ];
}

/** An argument of a function reads the names of the call that writes it. */
function argumentScopes() {
  const identity = "%const $ID $v ↦ $v", letter = '%rule r "a" → {A,K,value:"a"}';
  const rows = /** @type {[string, string[], string][]} */ ([
    ["a predicate reads its predecessor", ["%const $F $n ↦ $n.has(A)", "%redefine-const $F $n ↦ $F($n)"], "$F($x)"],
    ["an argument reads the predecessor", [identity, "%const $F $n ↦ $n.has(A)", "%redefine-const $F $n ↦ $ID($F($n))"], "$F($x)"],
    ["a nested argument reads the predecessor", [identity, "%const $F $n ↦ $n.has(A)", "%redefine-const $F $n ↦ $ID($ID($F($n)))"], "$F($x)"],
    ["a negated argument reads the predecessor", ["%const $NOT $b ↦ ¬$b", "%const $F $n ↦ $n.has(B)", "%redefine-const $F $n ↦ $NOT($F($n))"], "$F($x)"],
    ["a key-set argument reads the predecessor", [identity, "%const $G $n ↦ ({A} ∪ {K})", "%redefine-const $G $n ↦ $ID($G($n))"], "$G($x).has(A)"],
    ["a string argument reads the predecessor", [identity, "%const $V $n ↦ $n'value", "%redefine-const $V $n ↦ $ID($V($n))"], '$V($x) = "a"'],
  ]);
  const layers = ["%const $FLAGS {Base}", "%const $ALLOW $v ↦ ($v ∧ $FLAGS.has(Base))", "%const $F $n ↦ $n.has(A)",
    "%redefine-const $F $n ↦ ($ALLOW($F($n)) ∨ $n.has(B))", "%redefine-const $F $n ↦ ($ALLOW($F($n)) ∨ $n.has(C))"];
  const letters = '%rule r "a" → {A,value:"a"} | "b" → {B,value:"b"} | "c" → {C,value:"c"} | "d" → {D,value:"d"}';
  const cycle = ["%const $F $n ↦ $G($n)", "%const $G $n ↦ $F($n)"];
  return phases.flatMap(([phase, wrap]) => [
    ...rows.map(([name, constants, guard]) => cell(`instances/${name}, ${phase}`, "strict-call", phase, [...constants, "%rule text $x:r", ...wrap(guard), letter], "a", one)),
    ...["a", "b", "c", "d"].map(input => cell(`instances/three layers of one predicate, ${input}, ${phase}`, "strict-call", phase,
      [...layers, "%rule text $x:r", ...wrap("$F($x)"), letters], input, input !== "d" ? one : phase === "recognition" ? reject : none)),
    cell(`instances/two functions that call each other, ${phase}`, "strict-call", phase, [...cycle, "%rule text $x:r", ...wrap("$F($x)"), letter], "a",
      fault(phase, "a cycle of constants reaches", "$F($n)")),
  ]);
}

/**
 * A query of a node, which recognition answers in a condition and which
 * publication asks after the choice of a parse. A rule that nothing calls
 * and that holds the same query changes neither answer.
 */
function queries() {
  const q = '%rule q "a"', r = '%rule r "a" → {A,K,value:"a"} | "b" → {A,K,value:"b"}';
  const f = "%rule f(@P) @P", text = "%rule text $x:r";
  const forms = /** @type {[string, string[], string, string[]][]} */ ([
    ["a rule", [text], "$x.parse(q)", [q]],
    ["a call", [text], "$x.parse(f(q))", [f, q]],
    ["a call that also stands in a body", ["%rule text $x:r | f(q) z"], "$x.parse(f(q))", [f, q, '%rule z "z"']],
    ["a named instance", [text], "$x.parse(named)", ["%rule named = f(q)", f, q]],
    ["a string call", [text], '$x.parse(f("a"))', [f, q]],
    ["the keys of a call", [text], "$x.parse(f(q)).flags.has(T)", ["%rule f(@P) @P → {T}", q]],
    ["an actual that is a call", ["%rule text g(f(q))", "%rule g(@Q) $x:r"], "$x.parse(@Q)", [f, q]],
    ["a constant value test", ['%const $S "a"', text], "$x.parse(q=$S)", ['%rule q "a" | "b"']],
    ["a function", ["%const $Q $n ↦ $n.parse(f(q))", text], "$Q($x)", [f, q]],
  ]);
  /** @type {any[]} */
  const cells = [];
  for (const [name, head, guard, more] of forms) for (const [phase, wrap] of phases) for (const [input, holds] of /** @type {[string, boolean][]} */ ([["a", true], ["b", false]])) {
    const expected = holds ? one : phase === "recognition" ? reject : none;
    const lines = [...head, ...wrap(guard), ...more];
    cells.push(cell(`instances/a query of ${name}, ${input}, ${phase}`, "query", phase, [...lines, r], input, expected));
    if (phase === "recognition") continue;
    const other = guard.replace("$x", "$u").replace("@Q", "f(q)");
    cells.push(cell(`instances/a query of ${name} beside an unused rule, ${input}, ${phase}`, "query", phase, [...lines, "%rule unused $u:r", `%conditions ${other}`, r], input, expected));
  }
  for (const [input, value] of [["a", "s"], ["b", "t"]]) {
    cells.push(cell(`instances/a query in a payload, ${input}`, "query", "publication",
      [text, '%emit ε{Seen,value:($x.parse(f(q)) ? "s" | "t"),image:"s"}', f, q, r], input, { ...one, token: [value, "s"] }));
    cells.push(cell(`instances/a query of an item, ${input}`, "query", "publication", [text, ...P("[$x].any(.parse(q))"), q, r], input, input === "a" ? one : none));
    cells.push(cell(`instances/a query in an erased rule, ${input}`, "query", "publication",
      ["%rule text $x:t", `%emit ($x'k = "s")? ${seen}`, '%rule t $x:r → {k:($x.parse(q) ? "s" | "t")}', "%erased", q, r], input, input === "a" ? one : none));
  }
  return cells;
}

/**
 * An edit of the call that a tag or one pattern gives, beside a call whose
 * field holds a marked expression of the same value. The edit replaces `a` by
 * `b` in its own call only.
 */
function editedFields() {
  const bag = /** @type {[string, boolean][]} */ ([["K", true], ["= {K}", false], ["= {K,A}", false]]);
  const set = /** @type {[string, boolean][]} */ ([["= #(r ∪ q)", true], ["= #r ∪ #q", false], ["= #q ∪ #r", false]]);
  const forms = /** @type {[string, string, string, string[], [string, boolean][]][]} */ ([
    ["r<@P>", "r<K>", "{K,A}", ["%rule unit(@T) @T"], bag],
    ["r<¬@P>", "r<¬K>", "{B}", ["%rule unit(@T) @T"], bag],
    ["r<A @P>", "r<A K>", "{K,A}", ["%rule unit(@T) @T"], bag],
    ["= #r<@P>", "= #r<K>", "{K,A}", ["%rule unit(@T) $y:r", "%conditions $y ≅ @T"], bag],
    ["= #r<¬@P>", "= #r<¬K>", "{B}", ["%rule unit(@T) $y:r", "%conditions $y ≅ @T"], bag],
    ["= #@P", "= #(r ∪ q)", "{K}", ["%rule unit(@T) $y:r", "%conditions $y ≅ @T"], set],
  ]);
  return forms.flatMap(([field, edited, keys, unit, rows]) => rows.flatMap(([argument, same]) => ["a", "b"].map(input =>
    cell(`instances/an edit of unit(${edited}) and ${argument} in ${field}, ${input}`, "instances", "recognition",
      [`%rule text outer(${argument})`, `%emit ${seen}`, `%rule outer(@P) unit(${field})`, ...unit, `%rule r "a" → ${keys}`, '%rule q "q"', `%redefine-rule unit(${edited}) "b"`],
      input, same === (input === "b") ? one : reject))));
}

/**
 * A test on a formal of a pattern. The argument has to be one node test that
 * accepts the test. Every other argument fails, where a phase reads the use.
 */
function testedArguments() {
  const compound = "a compound pattern cannot carry node decorations", conflict = "a test conflicts with a test of the argument", list = "a test requires an atom without a child list";
  const phases = /** @type {[string, (guard: string) => string[], any][]} */ ([["recognition", R, reject], ["publication", P, none]]);
  const rules = ['%rule r "a" → {K,A,value:"a"}', '%rule q "b"', '%rule f(@Q) "a" → {K,A,value:"a"} | @Q', '%rule g(@Q) @Q'];
  const use = (/** @type {string} */ argument, /** @type {string} */ guard, /** @type {(guard: string) => string[]} */ wrap, body = "r") =>
    [`%rule text pick(${argument})`, `%rule pick(@P) $x:${body}`, ...wrap(guard), ...rules];
  const tests = ["@P<K>", '@P="a"', '@P<K>="a"', "·@P<K>"];
  const failing = /** @type {[string, string[], string][]} */ ([
    ...["= #r ∪ #q", "= #(r ∪ q)", "= #r ∩ #r", "= #(r ∩ r)", "= #r ∖ #q", "= #(r ∖ q)", "= #(⋮ r)", "= #(r ⋰)"].map(argument => [argument, tests, compound]),
    ...["= #r<A>", "r<A>"].map(argument => [argument, ["@P<K>", '@P<K>="a"'], conflict]),
    ...['= #r="a"', 'r="a"'].map(argument => [argument, tests, conflict]),
    ...["= #r⁅ ⋯ ⁆", "= #⁅ ⋯ ⁆"].map(argument => [argument, tests, list]),
    // The value of a computed pattern is a whole predicate, also where it is one rule name.
    ["= (1 = 1 ? #r | #q)", ["·@P", ...tests], "a computed pattern cannot carry node decorations"],
  ]);
  const passing = /** @type {[string, string[], string][]} */ ([
    ...["r", "= #r", "= #·r"].map(argument => [argument, argument === "= #·r" ? tests.slice(0, 3) : tests, "r"]),
    ...["= #r<A>", "r<A>"].map(argument => [argument, ['@P="a"'], "r"]),
    // The family f has two instances, and g has none.
    ["= #f", tests, "f(q)"], ["= #f(q)", tests, "f(q)"],
  ]);
  return phases.flatMap(([phase, wrap, no]) => [
    ...failing.flatMap(([argument, patterns, message]) => patterns.flatMap(pattern => [
      cell(`instances/${argument} under #${pattern}, ${phase}`, "instances", phase, use(argument, `$x ≅ #${pattern}`, wrap), "a", fault(phase, message, pattern.replace("·", ""), true)),
      cell(`instances/${argument} under a skipped #${pattern}, ${phase}`, "instances", phase, use(argument, `1 = 2 ∧ $x ≅ #${pattern}`, wrap), "a", no),
    ])),
    ...passing.flatMap(([argument, patterns, body]) => patterns.map(pattern =>
      cell(`instances/${argument} under #${pattern}, ${phase}`, "instances", phase, [...use(argument, `$x ≅ #${pattern}`, wrap, body), "%rule other f(r)"], "a", one))),
    cell(`instances/a family with no instance under a test, ${phase}`, "instances", phase, use("= #g", "$x ≅ #@P<K>", wrap), "a", no),
    cell(`instances/another key under a test of the formal, ${phase}`, "instances", phase, use("= #f", "$x ≅ #@P<Z>", wrap, "f(q)"), "a", no),
  ]);
}

/**
 * A choice that a formal splices into the target choice of another call gives
 * the call with the flat choice. A use that takes no choice fails.
 */
function splicedChoices() {
  const rules = ['%rule a "a"', '%rule b "b"', '%rule c "c"', '%rule z "z"', "%rule any a | b | c | z", "%rule id(@I) @I"];
  const forms = /** @type {[string, string[], string, string][]} */ ([
    ["a body", ["@Y"], "c", "z"],
    ["a neighbor", ["$x:z any", "$x.followed-by(@Y)"], "zc", "zz"],
    ["a list of neighbors", ["$x:any any", "$x.followed-by(z | @Y)"], "zc", "z"],
    ["a call that is spliced", ["*id(@Y)"], "c", "z"],
    ["a call in a pattern", ["$x:id(@Y)", "$x ≅ #id(@Y)"], "c", "z"],
  ]);
  const lines = (/** @type {string} */ argument, /** @type {string[]} */ [body, guard]) =>
    [`%rule text f(${argument})`, `%emit ${seen}`, "%rule f(@X) g(a | @X)", `%rule g(@Y) ${body}`, ...(guard ? [`%conditions ${guard}`] : []), ...rules];
  return [
    ...forms.flatMap(([name, use, accepted, rejected]) => /** @type {[string, any][]} */ ([[accepted, one], [rejected, reject]]).map(([input, expected]) =>
      cell(`instances/a choice in a target choice, ${name}, ${input}`, "instances", "recognition", lines("b | c", use), input, expected))),
    cell("instances/a choice in a target choice, a pattern", "instances", "recognition", lines("b | c", ["$x:any", "$x ≅ #@Y"]), "c",
      fault("recognition", "a pattern parameter requires a rule, terminal, string or pattern", "@Y", true)),
    cell("instances/a grouped choice in a target choice", "instances", "recognition", lines("(b | c)", ["@Y"]), "c",
      fault("recognition", "is invalid at @X in target position", "@X)", true)),
  ];
}

/**
 * A closed part in the body of a version of a constant. Inside version k, the
 * own name selects version k - 1 (docs/notation.md, "Constants"), also in a
 * part that reads no node, which the stage evaluates before recognition. The
 * twin names that version by an alias, which selects it from every scope.
 * Each form gives a wrong answer if its call selects another version: the
 * version before the last one holds One, and the last one holds Two.
 */
function closedVersionParts() {
  const forms = /** @type {[string, (call: string) => string, any?][]} */ ([
    ["a call", call => `${call}({One})`],
    ["a negation", call => `¬${call}({Two})`],
    ["a slot of any", call => `[{Zero},{One}].any(${call}) ∧ ¬${call}({Zero})`],
    ["a negated slot of any", call => `¬[{Two}].any(${call})`],
    ["a slot of all", call => `[{One}].all(${call})`],
    ["a function in a slot", call => `¬[{Two}].any($i ↦ ${call}($i))`],
    ["a map", call => `([{Two}]!($i ↦ (${call}($i) ? "x" | "y"))).join() = "y"`],
    ["a conditional", call => `(${call}({Two}) ? 1 | 2) = 2`],
    ["a conditional string", call => `$n'value = (${call}({Two}) ? "z" | "a")`],
    ["an implication", call => `¬(${call}({One}) ⟹ ${call}({Two}))`],
    ["an argument", call => `$NOT(${call}({Two}))`],
    ["a pattern choice", call => `$n ≅ (${call}({Two}) ? #q | #r)`, "cannot yet compare this node after the choice of a parse"],
    ["a query beside it", call => `$n.parse(l) ∧ ¬${call}({Two})`],
    ["a query behind it", call => `(${call}({One}) ⟹ $n.parse(l)) ∧ ¬${call}({Two})`],
  ]);
  const rules = ['%rule r l → {K,value:"a"}', '%rule l "a"', '%rule q "b"'];
  const first = "$n ↦ $n.has(One)", middle = (/** @type {string} */ call) => `$n ↦ $n.has(One) ∧ ¬${call}({One})`;
  const last = (/** @type {string} */ part) => `%redefine-const $T $n ↦ $n.has(Two) ∨ ($n.has(K) ∧ ${part})`;
  const zero = "$n ↦ $n.has(Zero)";
  /** The versions before the last one, and an alias of each. */
  const versions = /** @type {[string, string[], string[]][]} */ ([
    ["two versions", [`%const $T ${first}`], [`%const $Before ${first}`, `%const $T ${first}`]],
    ["three versions", [`%const $T ${zero}`, `%redefine-const $T ${middle("$T")}`],
      [`%const $First ${zero}`, `%const $Before ${middle("$First")}`, `%const $T ${zero}`, `%redefine-const $T ${middle("$First")}`]],
  ]);
  const cells = [];
  for (const [phase, wrap] of phases) for (const [count, own, alias] of versions) for (const [writer, constants, call] of /** @type {[string, string[], string][]} */ ([["the own name", own, "$T"], ["an alias", alias, "$Before"]])) {
    const id = (/** @type {string} */ name) => `instances/${name} of ${writer} in the last of ${count}, ${phase}`;
    for (const [name, part, late] of forms) {
      const lines = ["%const $NOT $b ↦ ¬$b", ...constants, last(part(call)), "%rule text $x:r", ...wrap("$T($x)"), ...rules];
      cells.push(cell(id(name), "version", phase, lines, "a", late && phase === "publication" ? refusal(phase, late, "≅") : one));
    }
    // The whole call is closed, and only the body names the version.
    cells.push(cell(id("a closed call"), "version", phase, [...constants, last(`¬${call}({Two})`), "%rule text $x:r", ...wrap("$T({K})"), ...rules], "a", one));
    // The body of a rule writes the key, which recognition reads early.
    cells.push(cell(id("the guard of a key"), "version", phase, [...constants, last(`¬${call}({Two})`), "%rule text $x:s", ...wrap("$x.has(K)"), '%rule s "a" → {($T({K}))? K,value:"a"}'], "a", one));
    // The guard of a pattern constant selects its pattern before recognition.
    for (const [name, guard, sets] of /** @type {[string, string, string[]][]} */ ([
      ["the choice of a pattern constant", ".has(One)", ["{One}"]], ["a nested choice of a pattern constant", ".has(One)", ["{One}"]],
    ])) {
      const before = writer === "an alias" ? "$Set" : "$P", choice = `(${before}${guard} ? #r | #q)`;
      if (count === "three versions") sets.unshift("{Zero}");
      cells.push(cell(id(name), "version", phase, [`%const $Set ${sets.at(-1)}`, ...sets.map((set, index) => `${index ? "%redefine-const" : "%const"} $P ${set}`),
        `%redefine-const $P ${name.startsWith("a nested") ? `(1 = 2 ? #q | ${choice})` : choice}`, "%rule text $x:r", ...wrap("$x ≅ $P"), ...rules], "a", one));
    }
  }
  return cells;
}

/**
 * The failure of one version of a pattern constant. A read of that version
 * fails with it, and a later version that does not read it stays valid.
 */
function failedVersions() {
  const bad = "($B(1) ? #r | #q)", rules = ['%rule r "a"', '%rule q "b"'];
  const forms = /** @type {[string, string, boolean][]} */ ([
    ["replaced by a pattern", "#r", false], ["replaced by a choice", "($B.has(K) ? #r | #q)", false],
    ["in a union of the next version", "($P ∪ #q)", true], ["in an arm of the next version", "($B.has(K) ? $P | #q)", true],
    ["in an arm that the next version does not select", "($B.has(K) ? #r | $P)", false],
  ]);
  return phases.flatMap(([phase, wrap]) => forms.map(([name, next, fails]) => cell(`instances/a failed version ${name}, ${phase}`, "version", phase,
    ["%const $B {K}", `%const $P ${bad}`, `%redefine-const $P ${next}`, "%rule text $x:r", ...wrap("$x ≅ $P"), ...rules], "a",
    fails ? fault(phase, "only a function can take an argument", "$B(1)") : one)));
}

/**
 * A function that replaces a constant of another kind and reads it. The
 * recognizer holds the last version only, so the read fails where a parse
 * reaches it, and the grammar loads. The check of the receiver of a method
 * comes before the read of its argument, so a node as a key set is an error.
 */
function earlierKinds() {
  const rules = ['%rule r "a" → {K,value:"a"}'];
  const earlier = "cannot yet read an earlier version of the constant \\$T";
  const forms = /** @type {[string, string, string, string, ReturnType<typeof fault>?][]} */ ([
    ["a key set", "{K}", "$n.flags.overlaps($T)", "$T)"], ["a string", '"a"', "$n'value = $T", "$T\n"],
    ["a list", '["a"]', "$n'value ∈ $T", "$T\n"], ["an argument", "{K}", "$n.flags.overlaps($ID($T))", "$T))"],
    ["a key set as the argument of a node", "{K}", "$n.overlaps($T)", "", fault("recognition", "a method has the wrong receiver or arguments", ".overlaps")],
  ]);
  return forms.flatMap(([name, value, body, needle, error]) => ["$T($x)", "1 = 2 ∧ $T($x)"].map((guard, skipped) =>
    cell(`instances/a function that reads ${name} of its own name${skipped ? ", skipped" : ""}`, "version", "recognition",
      ["%const $ID $v ↦ $v", `%const $T ${value}`, `%redefine-const $T $n ↦ ${body}`, "%rule text $x:r", ...R(guard), ...rules], "a",
      skipped ? reject : error ?? refusal("recognition", earlier, needle))));
}

export function instanceCases() {
  return [...argumentKeys(), ...usedNames(), ...closedGuards(), ...failedDefinitions(), ...labelledFailures(), ...failedPatterns(), ...splicedChoices(), ...editedFields(), ...testedArguments(), ...failedFields(), ...filteredArguments(), ...argumentScopes(), ...closedVersionParts(), ...failedVersions(), ...earlierKinds(), ...queries()];
}
