// Cells for the bound operations that the phases share: the binding that a
// node comparison reads, the strict argument of a call, the conversion of a
// computed template actual, the identity of a template instance, the
// written targets of the splice inventory,
// the binding of every declaration owner and the roles of the classifier
// audit. Each cell states its expected result, phase, site, output and
// notes, independently of either reader.
import { location } from "./forms.js";

const header = ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}"];
const suffix = ["```", ""];
export const seen = 'ε{Seen,value:"s",image:"s"}';
export const one = { result: "accept", output: 1 };
export const none = { result: "accept", output: 0 };
export const R = (/** @type {string} */ guard) => [`%conditions (${guard})`, `%emit ${seen}`];
export const P = (/** @type {string} */ guard) => [`%emit (${guard})? ${seen}`];

/**
 * @param {string} id
 * @param {string} form
 * @param {string} phase
 * @param {string[]} lines
 * @param {string} input
 * @param {any} expected an expected record, or a function of the source
 */
function reviewCell(id, form, phase, lines, input, expected) {
  const source = [...header, ...lines, ...suffix].join("\n");
  const result = typeof expected === "function" ? expected(source) : expected;
  // A body splice has no place in the DOM, so the rule that holds it gives
  // the place of a conflict there.
  return { id: `review/${id}`, form, supplier: "direct", phase, source, input, expected: result,
    ...(form === "inventory" && result.site && { domSite: [result.site[0], 1] }) };
}

/**
 * An error with its phase, message and the site of its needle.
 * @param {string} phase
 * @param {string} message
 * @param {string} needle
 * @param {boolean} [last]
 */
export const fault = (phase, message, needle, last = false) => (/** @type {string} */ source) =>
  ({ result: "error", phase, message: { pattern: message }, site: location(source, needle, last) });
/** @param {string} phase @param {string} message */
const refused = (phase, message) => ({ result: "refusal", phase, message: { pattern: message } });

export const cell = reviewCell;

/** The binding that a node comparison reads, through lists, functions and routes. */
function nodeEquality() {
  const rs = ['%rule r "a"', '%rule s "b"'];
  const abc = ['%rule a "a"', '%rule b "b"', '%rule c "c"'];
  const mixed = (/** @type {string} */ first, /** @type {string} */ second) => `%rule text (${first} | ${second}) $y:c`;
  const splice = (/** @type {string} */ name) => `node equality cannot compare the splice binding \\$${name}`;
  const compound = (/** @type {string} */ name) => `node equality cannot compare the compound binding \\$${name}`;
  return [
    cell("equality/item of a list, P, ab", "node-equality", "publication", ["%rule text [$x:r] $y:s", ...P("$x.all($i ↦ ($i ≇ $y))"), ...rs], "ab", one),
    cell("equality/item of a list, P, b", "node-equality", "publication", ["%rule text [$x:r] $y:s", ...P("$x.all($i ↦ ($i ≇ $y))"), ...rs], "b", one),
    cell("equality/item of a list, R, ab", "node-equality", "recognition", ["%rule text [$x:r] $y:s", ...R("$x.all($i ↦ ($i ≇ $y))"), ...rs], "ab", one),
    cell("equality/item of a written list, P", "node-equality", "publication", ["%rule text $x:r $y:s", ...P("[$x].all($i ↦ ($i ≇ $y))"), ...rs], "ab", one),
    cell("equality/bare $ in a list of a spliced rule, P", "node-equality", "publication", ["%rule text *q", "%rule q $x:r", ...P("[$].all($i ↦ ($i ≇ $x))"), '%rule r "a"'], "a", one),
    cell("equality/bare $ in a list of a called rule, P", "node-equality", "publication", ["%rule text q", "%rule q $x:r", ...P("[$].all($i ↦ ($i ≇ $x))"), '%rule r "a"'], "a", one),
    cell("equality/bare $ of a spliced rule, P", "node-equality", "publication", ["%rule text *q", "%rule q $x:r", ...P("$ ≇ $x"), '%rule r "a"'], "a", one),
    cell("equality/bare $ of a called rule, R", "node-equality", "recognition", ["%rule text q", "%rule q $x:r", ...R("$ ≇ $x"), '%rule r "a"'], "a", one),
    cell("equality/item of a list, R, b", "node-equality", "recognition", ["%rule text [$x:r] $y:s", ...R("$x.all($i ↦ ($i ≇ $y))"), ...rs], "b", one),
    cell("equality/splice route, equal sign, R", "node-equality", "recognition", [mixed("$x:*a", "$x:b"), ...R("$x ≅ $y"), ...abc], "ac", fault("recognition", splice("x"), "≅")),
    cell("equality/ordinary route beside a splice route, equal sign, R", "node-equality", "recognition", [mixed("$x:*a", "$x:b"), ...R("$x ≅ $y"), ...abc], "bc", { result: "reject" }),
    cell("equality/splice route, equal sign, P", "node-equality", "publication", [mixed("$x:*a", "$x:b"), ...P("$x ≅ $y"), ...abc], "ac", fault("publication", splice("x"), "≅")),
    cell("equality/splice route, R", "node-equality", "recognition", [mixed("$x:*a", "$x:b"), ...R("$x ≇ $y"), ...abc], "ac", fault("recognition", splice("x"), "≇")),
    cell("equality/ordinary route beside a splice route, R", "node-equality", "recognition", [mixed("$x:*a", "$x:b"), ...R("$x ≇ $y"), ...abc], "bc", one),
    cell("equality/splice route, P", "node-equality", "publication", [mixed("$x:*a", "$x:b"), ...P("$x ≇ $y"), ...abc], "ac", fault("publication", splice("x"), "≇")),
    cell("equality/ordinary route beside a splice route, P", "node-equality", "publication", [mixed("$x:*a", "$x:b"), ...P("$x ≇ $y"), ...abc], "bc", one),
    cell("equality/splice route, reversed operands and arms, R", "node-equality", "recognition", [mixed("$x:b", "$x:*a"), ...R("$y ≇ $x"), ...abc], "ac", fault("recognition", splice("x"), "≇")),
    cell("equality/splice route in its own alternative, R", "node-equality", "recognition", ["%rule text $x:*a $y:c | $x:b $y:c", ...R("$x ≇ $y"), ...abc], "ac", fault("recognition", splice("x"), "≇")),
    cell("equality/ordinary alternative beside a splice alternative, R", "node-equality", "recognition", ["%rule text $x:*a $y:c | $x:b $y:c", ...R("$x ≇ $y"), ...abc], "bc", one),
    cell("equality/compound route, R", "node-equality", "recognition", [mixed("$x:(a a)", "$x:b"), ...R("$x ≇ $y"), ...abc], "aac", fault("recognition", compound("x"), "≇")),
    cell("equality/ordinary route beside a compound route, R", "node-equality", "recognition", [mixed("$x:(a a)", "$x:b"), ...R("$x ≇ $y"), ...abc], "bc", one),
    cell("equality/compound route, P", "node-equality", "publication", [mixed("$x:(a a)", "$x:b"), ...P("$x ≇ $y"), ...abc], "aac", fault("publication", compound("x"), "≇")),
    cell("equality/ordinary route beside a compound route, P", "node-equality", "publication", [mixed("$x:(a a)", "$x:b"), ...P("$x ≇ $y"), ...abc], "bc", one),
    cell("equality/splice through a written list, P", "node-equality", "publication", ["%rule text $x:*a $y:c", ...P("[$x].all($i ↦ ($i ≇ $y))"), ...abc], "ac", fault("publication", splice("x"), "≇")),
    cell("equality/splice through a function, P", "node-equality", "publication", ["%const $F $u ↦ [$u]", "%rule text $x:*a $y:c", ...P("$F($x).all($i ↦ ($i ≇ $y))"), ...abc], "ac", fault("publication", splice("x"), "≇")),
    cell("equality/repeated splice, R", "node-equality", "recognition", ["%rule text [$x:*a] $y:c", ...R("$x.all($i ↦ ($i ≇ $y))"), ...abc], "ac", fault("recognition", splice("x"), "≇")),
    cell("equality/repeated splice, P", "node-equality", "publication", ["%rule text [$x:*a] $y:c", ...P("$x.all($i ↦ ($i ≇ $y))"), ...abc], "ac", fault("publication", splice("x"), "≇")),
    cell("equality/repeated splice, empty, R", "node-equality", "recognition", ["%rule text [$x:*a] $y:c", ...R("$x.all($i ↦ ($i ≇ $y))"), ...abc], "c", one),
    cell("equality/splice through a written list, R", "node-equality", "recognition", ["%rule text $x:*a $y:c", ...R("[$x].all($i ↦ ($i ≇ $y))"), ...abc], "ac",
      refused("recognition", "cannot yet test this expression")),
    ...rankedGroups(),
    cell("equality/ordinary captures, R", "node-equality", "recognition", ["%rule text $x:r $y:r", ...R("$x ≅ $y"), '%rule r "a"'], "aa", one),
    cell("equality/ordinary captures that differ, P", "node-equality", "publication", ["%rule text $x:r $y:s", ...P("$x ≅ $y"), ...rs], "ab", none),
  ];
}

/** Node equality beside a compound binding of a ranked group. */
function rankedGroups() {
  const rules = ['%rule hi "a"', '%rule lo "b"', '%rule c "c"'];
  const compound = "node equality cannot compare the compound binding \\$g";
  const mixed = "%rule text ($g:(hi ≻ lo) | $g:c) $y:c";
  return [
    cell("equality/ranked compound on every route, R", "node-equality", "recognition", ["%rule text $g:(hi ≻ lo) $y:c", ...R("$g ≅ $y"), ...rules], "ac", fault("recognition", compound, "≅")),
    cell("equality/ranked compound on every route, P", "node-equality", "publication", ["%rule text $g:(hi ≻ lo) $y:c", ...P("$g ≅ $y"), ...rules], "ac", fault("publication", compound, "≅")),
    cell("equality/ranked compound route, R", "node-equality", "recognition", [mixed, ...R("$g ≇ $y"), ...rules], "ac", fault("recognition", compound, "≇")),
    cell("equality/ordinary route beside a ranked compound route, R", "node-equality", "recognition", [mixed, ...R("$g ≇ $y"), ...rules], "cc", { result: "reject" }),
    cell("equality/ranked compound route, P", "node-equality", "publication", [mixed, ...P("$g ≇ $y"), ...rules], "ac", fault("publication", compound, "≇")),
    cell("equality/ordinary route beside a ranked compound route, P", "node-equality", "publication", [mixed, ...P("$g ≇ $y"), ...rules], "cc", none),
    cell("equality/another pair beside a ranked compound, R", "node-equality", "recognition", ["%rule text $g:(hi ≻ lo) $y:c $z:c", ...R("$y ≅ $z"), ...rules], "acc", one),
    cell("equality/another pair beside a mixed ranked compound, R", "node-equality", "recognition", ["%rule text ($g:(hi ≻ lo) | $g:c) $y:c $z:c", ...R("$y ≅ $z"), ...rules], "acc", one),
    cell("equality/a mixed splice on the left runs first, R", "node-equality", "recognition", ["%rule text ($x:*hi | $x:c) $g:(hi ≻ lo)", ...R("$x ≇ $g"), ...rules], "aa",
      fault("recognition", "node equality cannot compare the splice binding \\$x", "≇")),
    cell("equality/an ordinary left route before a compound right, R", "node-equality", "recognition", ["%rule text ($x:*hi | $x:c) $g:(hi ≻ lo)", ...R("$x ≇ $g"), ...rules], "ca",
      fault("recognition", compound, "≇")),
    cell("equality/a repeated ranked compound item, R", "node-equality", "recognition", ["%rule text [$g:(hi ≻ lo)] $y:c", ...R("$g.all($i ↦ ($i ≇ $y))"), ...rules], "ac",
      fault("recognition", "node equality cannot compare an item that is a compound binding", "≇")),
    cell("equality/a repeated ranked compound item, P", "node-equality", "publication", ["%rule text [$g:(hi ≻ lo)] $y:c", ...P("$g.all($i ↦ ($i ≇ $y))"), ...rules], "ac",
      fault("publication", compound, "≇")),
    cell("equality/a repeated ranked compound item, empty, R", "node-equality", "recognition", ["%rule text [$g:(hi ≻ lo)] $y:c", ...R("$g.all($i ↦ ($i ≇ $y))"), ...rules], "c", one),
  ];
}

/** A fault in the predicate of an optional capture, where the capture is present. */
function predicateFaults() {
  const rules = ['%rule hi "a"', '%rule c "c"'];
  /** @type {any[]} */
  const cells = [];
  for (const [phase, wrap] of /** @type {[string, (guard: string) => string[]][]} */ ([["recognition", R], ["publication", P]])) {
    for (const [name, body, message, needle] of [
      ["a closed split", '("a".split("") = [])', "split has an empty delimiter", ".split"],
      ["a closed sum", '(1 + "a" = 2)', "\\+ requires number operands", "+"],
      ["a compound item", "($i ≇ $y)", "node equality cannot compare", "≇"],
    ]) {
      const lines = name === "a compound item" ? ["%rule text [$g:(hi hi)] $y:c", ...wrap(`$g.all($i ↦ ${body})`), ...rules]
        : ["%rule text [$g:hi] $y:c", ...wrap(`$g.all($i ↦ ${body})`), ...rules];
      const input = name === "a compound item" ? "aac" : "ac";
      cells.push(cell(`predicates/${name}, ${phase}`, "predicate-fault", phase, lines, input, fault(phase, message, needle)));
      cells.push(cell(`predicates/${name}, absent, ${phase}`, "predicate-fault", phase, lines, "c", one));
    }
  }
  return cells;
}

/**
 * A selected leaf: a token or an omitted terminator. A late query needs the
 * rule node of a proof, so a query whose receiver is a leaf refuses. A
 * pattern and node equality read the leaf's own proof.
 */
function leaves() {
  /** Each letter is a token whose tag is the letter in upper case. */
  const cell = (/** @type {string} */ id, /** @type {string} */ form, /** @type {string} */ phase, /** @type {string[]} */ lines, /** @type {string} */ letters, /** @type {any} */ expected) => {
    const tokens = [...letters].map((letter, index) => ({ text: letter, props: { [letter.toUpperCase()]: true }, span: [index, index + 1], source: [index * 2, index * 2 + 1] }));
    return { ...reviewCell(id, form, phase, lines, [...letters].join(" "), expected), options: { tokens } };
  };
  const r = "%rule r A";
  const query = refused("publication", "cannot yet run this query after the choice of a parse");
  return [
    cell("leaves/a query of a token in a term, beside the empty set", "leaf", "publication", ["%rule text $a:A → {T, *({} ∩ $a.parse(r).flags)}", ...P("$.has(T)"), r], "a", query),
    cell("leaves/a query of a token guards an empty constant", "leaf", "publication", ["%const $E ({B} ∖ {B})", "%rule text $x:A → {Y, ($x.parse(r))? *$E}", ...P("$.has(Y)"), r], "a", query),
    cell("leaves/a query of a token guards a tag", "leaf", "publication", ["%rule text $x:A → {Y, ($x.parse(r))? M}", ...P("$.has(M)"), r], "a", query),
    cell("leaves/a query of a token beside a ranked group", "leaf", "publication",
      ["%rule text $p:A (($x:part ≻ fallback) B) → {($p.parse(r))? MARK}", "%conditions $x.parse(r)", ...P("$.has(MARK)"), "%rule part A", "%rule fallback A", r], "aab", query),
    cell("leaves/a query of a token item", "leaf", "publication", ["%rule text [$a:A]", ...P("$a.all($i ↦ $i.parse(r))"), r], "a", query),
    cell("leaves/a query of a token in a guard", "leaf", "publication", ["%rule text $a:A", ...P("$a.parse(r)"), r], "a", query),
    cell("leaves/a query of a token in a condition", "leaf", "recognition", ["%rule text $a:A", ...R("$a.parse(r)"), r], "a", one),
    cell("leaves/a pattern on a token, P", "leaf", "publication", ["%rule text $a:A", ...P("$a ≅ #A")], "a", one),
    cell("leaves/a pattern on a token, R", "leaf", "recognition", ["%rule text $a:A", ...R("$a ≅ #A")], "a", one),
    cell("leaves/a nominal pattern on a token, P", "leaf", "publication", ["%rule text $a:A", ...P("$a ≅ #·A")], "a", one),
    cell("leaves/another terminal's pattern on a token, P", "leaf", "publication", ["%rule text $a:A", ...P("$a ≅ #B")], "a", none),
    cell("leaves/two equal tokens, P", "leaf", "publication", ["%rule text $a:A $b:A", ...P("$a ≅ $b")], "aa", one),
    cell("leaves/two different tokens, P", "leaf", "publication", ["%rule text $a:A $b:B", ...P("$a ≅ $b")], "ab", none),
    cell("leaves/a token item and a token, P", "leaf", "publication", ["%rule text [$a:A] $b:A", ...P("$a.all($i ↦ ($i ≅ $b))")], "aa", one),
    cell("leaves/an omitted child, P", "leaf", "publication", ["%rule text A [+B]", ...P("$ ≅ #⁅ ⋯ B<_Elided> ⁆")], "a", one),
    cell("leaves/a written child, P", "leaf", "publication", ["%rule text A [+B]", ...P("$ ≅ #⁅ ⋯ B<_Elided> ⁆")], "ab", none),
  ];
}

/** The strict argument of each reached call, by its shape and its consumer. */
function strictCalls() {
  const r = '%rule r "a" → {value:"a",bad:"x".split("")}';
  const fns = ["%const $F $u ↦ (1 = 1)", "%const $G $v ↦ 1"];
  const split = "split has an empty delimiter";
  /** @type {any[]} */
  const cells = [];
  for (const [phase, wrap] of /** @type {[string, (guard: string) => string[]][]} */ ([["recognition", R], ["publication", P]])) {
    const run = (/** @type {string} */ name, /** @type {string} */ guard, /** @type {any} */ expected, /** @type {string[]} */ lines = fns) =>
      cells.push(cell(`calls/${name}, ${phase}`, "strict-call", phase, [...lines, "%rule text $x:r", ...wrap(guard), r], "a", expected));
    run("a nested call supplies the argument", '$F($G($x\'value.split("")))', fault(phase, split, ".split"));
    run("a valid nested call", '$F($G($x\'value.split(",")))', one);
    run("a skipped nested call", '1 = 1 ∨ $F($G($x\'value.split("")))', one);
    run("a number argument of the wrong type", '$F(1 + "a")', fault(phase, "\\+ requires number operands", "+"));
    run("a bag argument keeps its fields lazy", '$F({K:$x\'value.split("")})', one);
    run("a node argument", "$F($x)", one);
    run("a payload argument", "$F($x'bad)", phase === "recognition" ? refused(phase, "cannot yet compute this string") : fault(phase, split, '.split("")}'));
    for (const [consumer, fn] of [["truth", "(1 = 1)"], ["pattern", "($u ≅ #·r)"], ["string", '($u.join() = "")'], ["set", "({K} ∪ {J}).has(K)"], ["tag", '($u ∈ ["a"])'], ["splat", "({*{K}}.has(K))"]]) {
      run(`a ${consumer} consumer of a failing argument`, '$F($x\'value.split(""))', fault(phase, split, ".split"), [`%const $F $u ↦ ${fn}`]);
      run(`a ${consumer} consumer behind a skipped call`, '1 = 1 ∨ $F($x\'value.split(""))', one, [`%const $F $u ↦ ${fn}`]);
    }
  }
  return cells;
}

/** The conversion of a computed template actual at its consuming field. */
function computedActuals() {
  const tail = ['%rule r "a" → {K,J,value:"a"}', '%rule z "z"'];
  /** @type {any[]} */
  const cells = [];
  const rows = [
    ["a key set from a function", "$I({K})", "$x ≅ #·r<@P>"],
    ["a string from a function", '$I("a")', "$x ≅ #·r=@P"],
    ["a pattern from a function", "$I(#·r)", "$x ≅ #@P"],
    ["a pattern from a closed choice", "(1 = 1 ? #·r | #·z)", "$x ≅ #@P"],
    ["a string from a closed choice", '(1 = 1 ? "a" | "b")', "$x ≅ #·r=@P"],
    ["a key set from a closed choice", "(1 = 1 ? {K} | {J})", "$x ≅ #·r<@P>"],
  ];
  const routes = /** @type {[string, (actual: string) => string[]][]} */ ([
    ["direct", actual => [`%rule text f(= ${actual})`]],
    ["through a constant", actual => ["%const $A " + actual, "%rule text f(= $A)"]],
    ["forwarded", actual => [`%rule text g(= ${actual})`, "%rule g(@Q) f(@Q)"]],
  ]);
  for (const [phase, wrap] of /** @type {[string, (guard: string) => string[]][]} */ ([["recognition", R], ["publication", P]])) {
    for (const [name, actual, guard] of rows) for (const [how, write] of routes) {
      cells.push(cell(`actuals/${name}, ${how}, ${phase}`, "computed-actual", phase, ["%const $I $v ↦ $v", ...write(actual), "%rule f(@P) $x:r", ...wrap(guard), ...tail], "a", one));
    }
    const wrong = [
      ["a string where a key set is needed", '$I("a")', "$x ≅ #·r<@P>", "a pattern test needs a key set"],
      ["a key set where a string is needed", "$I({K})", "$x ≅ #·r=@P", "a pattern test needs a string"],
    ];
    for (const [name, actual, guard, message] of wrong) {
      cells.push(cell(`actuals/${name}, reached, ${phase}`, "computed-actual", phase, ["%const $I $v ↦ $v", `%rule text f(= ${actual})`, "%rule f(@P) $x:r", ...wrap(guard), ...tail], "a",
        fault(phase, message, "@P", true)));
      cells.push(cell(`actuals/${name}, skipped, ${phase}`, "computed-actual", phase, ["%const $I $v ↦ $v", `%rule text f(= ${actual})`, "%rule f(@P) $x:r", ...wrap(`1 = 1 ∨ ${guard}`), ...tail], "a", one));
    }
    cells.push(cell(`actuals/an actual that the bridge cannot compute, reached, ${phase}`, "computed-actual", phase,
      ["%const $I $v ↦ $v", '%rule text f(= $I("a".split("")))', "%rule f(@P) $x:r", ...wrap("$x ≅ #·r<@P>"), ...tail], "a",
      source => ({ ...refused(phase, "cannot yet pass this expression to a template"), site: location(source, '$I("a"') })));
  }
  return cells;
}

/**
 * The identity of a template instance. A computed actual names its instance
 * by its written expression, never by its value (docs/engine.md, "Identity
 * and names"). The value still converts the field that reads it.
 */
function identities() {
  const base = ["%const $I $v ↦ $v", '%const $C "a"'];
  const named = (/** @type {string} */ x, /** @type {string} */ y, body = '"a"') =>
    [...base, `%rule f(@P) ${body}`, "%rule text one two", `%emit ${seen}`, `%rule one = f(= ${x})`, `%rule two = f(= ${y})`];
  const collision = fault("binding", "an instance has at most one public name", "%rule two");
  /** @type {any[]} */
  const cells = [];
  const pairs = [
    ["a function of a string and the string", '$I("a")', '"a"', one],
    ["a closed choice and its arm", '(1 = 1 ? "a" | "b")', '"a"', one],
    ["a function of a key set and the key set", "$I({K})", "{K}", one],
    ["a closed choice of key sets and its arm", "(1 = 1 ? {K} | {Z})", "{K}", one],
    ["a sum and its value", "1 + 1", "2", one],
    ["a constant and its string", "$C", '"a"', one],
    ["two equal literals", '"a"', '"a"', collision],
    ["two equal computed actuals", '$I("a")', '$I("a")', collision],
  ];
  for (const [name, x, y, expected] of pairs) {
    cells.push(cell(`identity/${name}, named`, "identity", "recognition", named(/** @type {string} */ (x), /** @type {string} */ (y)), "aa", expected));
  }
  for (const [phase, wrap] of /** @type {[string, (guard: string) => string[]][]} */ ([["recognition", R], ["publication", P]])) {
    for (const [name, x, y, distinct] of [
      ["a function of a string and the string", '$I("a")', '"a"', true],
      ["a closed choice and its arm", '(1 = 1 ? "a" | "b")', '"a"', true],
      ["a function of a key set and the key set", "$I({K})", "{K}", true],
      ["two equal computed actuals", '$I("a")', '$I("a")', false],
      ["two equal literals", '"a"', '"a"', false],
    ]) {
      const same = phase === "recognition" ? { result: "reject" } : none;
      cells.push(cell(`identity/${name}, compared, ${phase}`, "identity", phase,
        [...base, '%rule f(@P) "a"', `%rule text $x:f(= ${x})`, ...wrap(`$x ≇ #f(= ${y})`)], "a", distinct ? one : same));
    }
  }
  const edit = ["%extend-rule one", '  "b"'];
  cells.push(cell("identity/each instance converts its own actual", "identity", "recognition", named('$I("a")', '"b"', "@P"), "ab", one));
  cells.push(cell("identity/an instance of equal value converts its own actual", "identity", "recognition", named('$I("a")', '"a"', "@P"), "aa", one));
  cells.push(cell("identity/an edit reaches its own instance", "identity", "recognition",
    [...base, '%rule f(@P) "a"', "%rule text one", `%emit ${seen}`, '%rule one = f(= $I("a"))', '%rule two = f(= "a")', ...edit], "b", one));
  cells.push(cell("identity/an edit leaves the instance of equal value", "identity", "recognition",
    [...base, '%rule f(@P) "a"', "%rule text two", `%emit ${seen}`, '%rule one = f(= $I("a"))', '%rule two = f(= "a")', ...edit], "b", { result: "reject" }));
  cells.push(cell("identity/an edit of a closed call leaves the call of equal value", "identity", "recognition",
    [...base, '%rule f(@P) "a"', '%rule text f(= "a")', `%emit ${seen}`, '%rule u f(= $I("a"))', '%extend-rule f(= $I("a"))', '  "b"'], "b", { result: "reject" }));
  cells.push(cell("identity/an equal call in two places names one instance", "identity", "recognition",
    [...base, '%rule f(@P) @P', '%rule text f(= $I("a")) g', '%rule g f(= $I("a"))', `%emit ${seen}`, '%extend-rule f(= $I("a"))', '  "b"'], "ab", one));
  cells.push(cell("identity/a rebinding to a computed actual", "identity", "recognition",
    [...base, '%rule f(@P) "a"', "%rule text one", `%emit ${seen}`, '%rule one = f(= "a")', '%redefine-rule one = f(= $I("a"))'], "a", one));
  return cells;
}

/**
 * A written actual after the fold of the closed parts of a grammar. The
 * fold copies each surviving actual with its written record, so the field
 * that reads it converts the written value in either order of the
 * statements (docs/engine.md, "Identity and names").
 */
function foldedActuals() {
  const unit = '%rule unit(@N) "a" → {count:@N}';
  const exact = (/** @type {string} */ actual) => ["%rule phrase(@U) $x:@U", `%conditions ($x ≅ #unit(= ${actual}))`, `%emit ${seen}`, unit];
  const keyed = ["%rule f(@P) $y:r", "%conditions ($y ≅ #·r<@P>)", `%emit ${seen}`, '%rule r "a" → {K,J,value:"a"}'];
  const pass = ["%rule text $x:t", "%conditions ($x ≅ #f(= $I($I({K}))))"];
  const passed = ["%rule t f(= $I($I({K})))"];
  const bagged = ["%rule text $x:t", '%conditions ($x ≅ #f(= {K:"v"}))'];
  const bag = ['%rule t $z:f(= {K:"v"})', `%emit ($z.has(K))? ${seen}`];
  const query = ["%rule g(@P) $x:@P", "%conditions $x.parse(f(= 2))", `%emit ${seen}`, '%rule f(@N) "a" → {count:@N}', '%rule r "a"'];
  const refusal = (/** @type {string} */ source) => ({ ...refused("recognition", "cannot yet pass this expression to a template"), site: location(source, "$I($I") });
  /** @type {[string, string[], any][]} */
  const rows = [
    ["a number in an exact pattern, call first", ["%rule text phrase(unit(= 2))", ...exact("2")], one],
    ["a number in an exact pattern, call last", [...exact("2"), "%rule text phrase(unit(= 2))"], one],
    ["a sum in an exact pattern, call first", ["%rule text phrase(unit(= 1 + 1))", ...exact("1 + 1")], one],
    ["a sum in an exact pattern, call last", [...exact("1 + 1"), "%rule text phrase(unit(= 1 + 1))"], one],
    ["an actual that the bridge cannot compute, pattern first", ["%const $I $v ↦ $v", ...pass, ...passed, ...keyed], refusal],
    ["an actual that the bridge cannot compute, rule first", ["%const $I $v ↦ $v", ...passed, ...pass, ...keyed], refusal],
    ["a bag in a pattern and a rule, pattern first", [...bagged, ...bag, '%rule f(@P) "a" → {*@P}'], one],
    ["a bag in a pattern and a rule, rule first", [...bag, ...bagged, '%rule f(@P) "a" → {*@P}'], one],
    ["a number in a query of a template, call first", ["%rule text g(r)", ...query], one],
    ["a number in a query of a template, call last", [...query, "%rule text g(r)"], one],
  ];
  return rows.map(([name, lines, expected]) => cell(`folded/${name}`, "folded-actual", "recognition", lines, "a", expected));
}

/** The written targets of the splice inventory in every owner. */
function inventory() {
  const head = (/** @type {string} */ target) => ["%rule text *a", '%rule a "a"', '%rule z "z"', '%rule r "r"', `%const $F $u ↦ ($u ≅ #·${target})`];
  const owners = [
    ["an emission guard", ["%rule helper $x:r", `%emit ($F($x))? ${seen}`]],
    ["a warning", ["%rule helper $x:r", '%warning ($F($x) ? "yes" | "no")']],
    ["a skipped condition", ["%rule helper $x:r", "%conditions (1 = 1 ∨ $F($x))"]],
    ["a condition", ["%rule helper $x:r", "%conditions $F($x)"]],
    ["a callback in an emission guard", ["%rule helper [$x:r]", `%emit ($x.all($i ↦ ($i ≅ #·TARGET)))? ${seen}`]],
    ["a skipped comparison in an erased rule", ["%rule helper $x:r", "%conditions (1 = 1 ∨ $x ≅ #·TARGET)", "%erased"]],
    ["a term", ['%rule helper $x:r → {k: ($F($x) ? "y" | "n")}']],
    ["an error message", ["%rule helper $x:r", '%error ($F($x) ? "y" | "n")']],
  ];
  /** @type {any[]} */
  const cells = [];
  for (const target of ["a", "z"]) for (const [name, lines] of owners) {
    cells.push(cell(`inventory/${name}, target ${target}`, "inventory", "recognition",
      [...head(target), .../** @type {string[]} */ (lines).map(line => line.replace("TARGET", target))], "a",
      target === "a" ? fault("recognition", "splice", "*a") : none));
  }
  // Every spelling of a definite use, in an ordinary rule and in each
  // instance of a template. A function reference in a function slot is a
  // call on an item. A Boolean test hides no use. Only a pattern choice
  // selects its target.
  const spellings = [
    ["a function reference in any", "[$x:r]", "%conditions (1 = 1 ∨ $x.any($F))"],
    ["a function reference in all", "[$x:r]", "%conditions (1 = 1 ∨ $x.all($F))"],
    ["a function reference in a map", "[$x:r]", "%conditions (1 = 1 ∨ ($x!($F)).all($v ↦ $v))"],
    ["a function reference in an emission guard", "[$x:r]", `%emit (1 = 1 ∨ $x.any($F))? ${seen}`],
    ["a skipped arm of a Boolean choice", "$x:r", `%emit ((1 = 1 ? 1 = 1 | $F($x)))? ${seen}`],
    ["a skipped condition", "$x:r", "%conditions (1 = 1 ∨ $F($x))"],
    ["a skipped neighbor test", "$x:r", "%conditions (1 = 1 ∨ $x.followed-by(TARGET))"],
  ];
  for (const template of [false, true]) for (const target of ["a", "z"]) for (const [name, binding, line] of spellings) {
    if (!template && name === "a skipped condition") continue;
    const helper = template ? "helper(@P)" : "helper";
    cells.push(cell(`inventory/${name}${template ? " of a template" : ""}, target ${target}`, "inventory", "recognition",
      [...head(target), '%rule u "u"', `%rule ${helper} ${binding}`, line.replace("TARGET", target), `%rule user ${template ? "helper(u)" : "helper"}`], "a",
      target === "a" ? fault("recognition", "splice", "*a") : none));
  }
  for (const [actual, expected] of [["a", fault("recognition", "splice", "*a")], ["z", none]]) {
    for (const [name, guard] of [["a pattern", "$x ≅ #·@P"], ["a neighbor test", "$x.followed-by(@P)"]]) {
      cells.push(cell(`inventory/${name} on a formal behind a Boolean test, actual ${actual}`, "inventory", "recognition",
        ["%rule text *a", '%rule a "a"', '%rule z "z"', '%rule r "r"', "%rule helper(@P) $x:r", `%conditions (1 = 1 ∨ ${guard})`, `%rule user helper(${actual})`], "a", expected));
    }
  }
  const base = ["%rule text *a", '%rule a "a"', '%rule z "z"', '%rule r "r"'];
  const controls = [
    ["both arms of a choice name the target", [...base, "%rule helper $x:r", "%conditions ($x ≅ ($x.has(K) ? #·a | #·a))"], "a", fault("recognition", "splice", "*a")],
    ["an unsettled choice can name the target", [...base, "%rule helper $x:r", "%conditions ($x ≅ ($x.has(K) ? #·a | #·z))"], "a",
      (/** @type {string} */ source) => ({ ...refused("recognition", "cannot yet decide whether"), site: location(source, "*a") })],
    ["a fixed choice names another rule", [...base, "%rule helper $x:r", "%conditions ($x ≅ (1 = 2 ? #·a | #·z))"], "a", none],
    ["a redefinition calls the predecessor that names the target", [...base, "%const $F $u ↦ ($u ≅ #·a)", "%redefine-const $F $u ↦ ($F($u) ∨ 1 = 2)", "%rule helper $x:r", `%emit ($F($x))? ${seen}`], "a",
      fault("recognition", "splice", "*a")],
    ["a replacement names another rule", [...base, "%const $F $u ↦ ($u ≅ #·a)", "%redefine-const $F $u ↦ ($u ≅ #·z)", "%rule helper $x:r", `%emit ($F($x))? ${seen}`], "a", none],
    ["a function that nothing calls", [...base, "%const $F $u ↦ ($u ≅ #·a)"], "a", none],
    ["a clause that applies to no alternative", ["%rule text *a", '%rule a "a"', '%rule r "r"', "%rule helper $x:r | $y:r", "%conditions ($x ≅ #·a ∧ $y ≅ #·a)"], "a", none],
    ["a star that no parse reaches", ['%rule text "b"', "%rule other *a", '%rule a "a"', '%rule r "r"', "%const $F $u ↦ ($u ≅ #·a)", "%rule helper $x:r", `%emit ($F($x))? ${seen}`], "b", none],
    ["a star that no parse reaches, with a function reference", ['%rule text "b"', "%rule other *a", '%rule a "a"', '%rule r "r"', "%const $F $u ↦ ($u ≅ #·a)", "%rule helper [$x:r]", "%conditions (1 = 1 ∨ $x.any($F))"], "b", none],
    ["a template that nothing calls", [...base, "%const $F $u ↦ ($u ≅ #·a)", "%rule helper(@P) $x:r", "%conditions (1 = 1 ∨ $F($x))"], "a", none],
    ["a reference to a function that names another rule", [...base, "%const $F $u ↦ ($u ≅ #·a)", "%const $G $u ↦ ($u ≅ #·z)", "%rule helper [$x:r]", "%conditions (1 = 1 ∨ $x.any($G))"], "a", none],
    // The lowered comparison does not yet fold the choice that the function returns.
    ["a function returns a fixed pattern choice", [...base, "%const $G $c ↦ ($c ? #·z | #·a)", "%rule helper $x:r", "%conditions ($x ≅ $G(1 = 1))"], "a",
      (/** @type {string} */ source) => ({ ...refused("recognition", "cannot yet decide whether"), site: location(source, "*a") })],
  ];
  for (const [name, lines, input, expected] of controls) {
    cells.push(cell(`inventory/${name}`, "inventory", "recognition", /** @type {string[]} */ (lines), /** @type {string} */ (input), expected));
  }
  return cells;
}

/** The binding of every declaration owner, in the order of engine §2. */
function owners() {
  const tail = ['%rule text "a"', '%rule r "r"', '%rule f(@P) "a"'];
  const missing = "missing is not a rule of stage main";
  /** @type {any[]} */
  const cells = [];
  const constants = [
    ["a parse target in a function body", "$u ↦ $u.parse(missing)", missing, "%const $F"],
    ["a neighbor target in a function body", "$u ↦ $u.followed-by(missing)", missing, "%const $F"],
    ["a family target in a function body", "$u ↦ $u.without-elision-except(missing).parse(r)", missing, "%const $F"],
    ["a rule actual of a pattern call", "#f(missing)", missing, "missing"],
    ["a pattern call in a function body", "$u ↦ ($u ≅ #missing(A))", "unknown template missing", "missing(A)"],
    ["a rule actual of a query call", "$u ↦ $u.parse(f(missing))", missing, "missing"],
  ];
  for (const [name, value, message, needle] of constants) {
    cells.push(cell(`binding/${name}`, "names", "binding", [`%const $F ${value}`, ...tail], "a", fault("binding", message, needle)));
    cells.push(cell(`binding/${name}, with a declared target`, "names", "binding", [`%const $F ${value.replaceAll("missing", "r")}`, ...tail], "a",
      value.includes("#missing(A)") ? fault("binding", "unknown template r", "r(A)") : { result: "bound" }));
  }
  cells.push(cell("binding/a top-level pattern call of an unknown template", "names", "binding", ["%const $F #missing(A)", ...tail], "a", fault("binding", "unknown template missing", "missing(A)")));
  cells.push(cell("binding/a nominal atom", "names", "binding", ["%const $F #·missing", ...tail], "a", { result: "bound" }));
  cells.push(cell("binding/a feature condition calls an undefined function", "names", "binding", ["%features f", '  %conditions (1 = 1 ∨ $BAD("a"))', '%rule text "a"'], "a",
    fault("binding", "a %features condition cannot read \\$BAD", "$BAD")));
  cells.push(cell("binding/a feature condition before a later unknown rule", "names", "binding", ["%features f", "  %conditions $BAD.has(K)", "%rule text missing"], "a",
    fault("binding", "a %features condition cannot read \\$BAD", "$BAD")));
  cells.push(cell("binding/a feature condition before a later unknown constant", "names", "binding", ["%features f", "  %conditions $BAD.has(K)", "%rule text $NEXT"], "a",
    fault("binding", "a %features condition cannot read \\$BAD", "$BAD")));
  cells.push(cell("binding/an unknown constant before a later feature condition", "names", "binding", ["%rule text $NEXT", "%features f", "  %conditions $BAD.has(K)"], "a",
    fault("binding", "\\$NEXT is not defined in stage main", "$NEXT")));
  return cells;
}

/** The roles of the classifier audit through set operations and selection. */
function audit() {
  const lines = (/** @type {string} */ table) => ["%const $I $v ↦ $v", `%const $LEX ${table}`, "%rule text ^$x:\"a\" → {*$LEX.classify($x'value)}"];
  /** @param {string[]} names @returns {(source: string) => any} */
  const notes = names => source => ({ result: "audit", notes: names.map(name => ({ kind: "class-reference", name, document: "p.md", at: location(source, `{${name}}`).map((n, i) => i ? n + 1 : n) })) });
  return [
    ["a union of references", "{K:({Missing} ∪ {Other})}", ["Missing", "Other"]],
    ["a selected table", "{K:{Missing}}.select({K})", ["Missing"]],
    ["a difference of references", "{K:({Missing} ∖ {Other})}", ["Missing"]],
    ["a direct table", "{K:{Missing}}", ["Missing"]],
    ["a union with one supplier", "{K:({Missing} ∪ {Other}), Missing}", ["Other"]],
    ["a difference whose mask is supplied", "{K:({Missing} ∖ {Other}), Other}", ["Missing"]],
    ["an intersection of references", "{K:({Missing} ∩ {Other})}", ["Missing", "Other"]],
    ["a table through nested identities", "$I($I({K:{Missing}}))", ["Missing"]],
    ["a selection that leaves a written reference out", "{K:{Missing}, J:{Other}}.select({K})", ["Missing", "Other"]],
  ].map(([name, table, expected]) => cell(`audit/${name}`, "audit", "audit", lines(/** @type {string} */ (table)), "a", notes(/** @type {string[]} */ (expected))));
}

/** @returns {any[]} */
export function reviewCases() {
  return [...nodeEquality(), ...leaves(), ...predicateFaults(), ...strictCalls(), ...computedActuals(), ...identities(), ...foldedActuals(), ...inventory(), ...owners(), ...audit()];
}
