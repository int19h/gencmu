// Cells for the instances of templates: the key of a call, the names that
// an instance uses, a closed guard in an instance, the scope of a function
// argument, and a query after the choice of a parse. A cell whose name ends
// in "direct" writes the same rule with no template.
import { cell, fault, none, one, P, R, seen } from "./review.js";

const reject = { result: "reject" };
const phases = /** @type {[string, (guard: string) => string[]][]} */ ([["recognition", R], ["publication", P]]);
const splice = fault("recognition", "splice", "*a");

/** A tag and a marked key set are two arguments, so an edit of one call leaves the other. */
function argumentCategories() {
  const word = (/** @type {string} */ call, /** @type {string} */ edit) => [`%rule text word(${call})`, `%emit ${seen}`,
    "%rule word(@Q) $x:letter", "%conditions $x ≅ #·letter<@Q>", '%rule letter "a" → {J,K,value:"a"}', `%extend-rule word(${edit}) "b"`];
  const rows = /** @type {[string, string, any][]} */ ([["J", "J", one], ["= {J}", "= {J}", one]]);
  return rows.flatMap(([call, edit, expected]) => [
    cell(`instances/an edit of word(${edit}) keeps word(${call})`, "instances", "recognition", word(call, edit), "a", one),
    cell(`instances/an edit of word(${edit}) beside word(${call})`, "instances", "recognition", word(call, edit), "b", expected),
  ]);
}

/** The names that a definition uses conflict with a splice of the same rule. */
function usedNames() {
  const ends = ['%rule a "a"', '%rule z "z"', '%rule r "b"'];
  /** @type {any[]} */
  const cells = [];
  for (const [name, expected] of /** @type {[string, any][]} */ ([["a", splice], ["z", none]])) {
    for (const [phase, wrap] of phases) for (const [method, guard] of [["any", "$x.any($F)"], ["all", "$x.all($F)"], ["a map", "($x!($F)).all($v ↦ $v)"]]) {
      cells.push(cell(`instances/${method} uses ${name}, ${phase}, direct`, "inventory", phase,
        [`%const $F $u ↦ ($u ≅ #·${name})`, "%rule text *a | helper", ...ends, '%rule helper "c" [$x:r]', ...wrap(guard)], "a", expected));
    }
  }
  for (const [list, expected] of /** @type {[string, any][]} */ ([["a | z", splice], ["z | r", none]])) for (const [phase, wrap] of phases) {
    cells.push(cell(`instances/a neighbor test uses ${list}, ${phase}, direct`, "inventory", phase,
      ["%rule text *a | helper", ...ends, '%rule helper "c" $x:r', ...wrap(`$x.followed-by(${list})`)], "a", expected));
  }
  return cells;
}

/** A closed guard selects a pattern for the features and the constants of the parse. */
function closedGuards() {
  const lines = (/** @type {string} */ set, /** @type {string} */ call, /** @type {string} */ head, /** @type {string} */ choice) => [`%const $MODE {${set}}`,
    `%rule text ${call}`, `%rule ${head}`, `%conditions ($x ≅ ($MODE.has(Strict) ? ${choice}))`, `%emit ${seen}`, '%rule r "a" → {K,value:"a"}', '%rule z "z"'];
  return /** @type {[string, any][]} */ ([["Strict", one], ["Other", reject]]).map(([set, expected]) =>
    cell(`instances/a closed guard with ${set}, direct`, "instances", "recognition", lines(set, "helper", "helper $x:r", "#·r | #·z"), "a", expected));
}

/** An argument of a function reads the names of the call that writes it. */
function argumentScopes() {
  return phases.map(([phase, wrap]) => cell(`instances/a predicate reads its predecessor, ${phase}`, "strict-call", phase,
    ["%const $F $n ↦ $n.has(A)", "%redefine-const $F $n ↦ $F($n)", "%rule text $x:r", ...wrap("$F($x)"), '%rule r "a" → {A,K,value:"a"}'], "a", one));
}

/** A query of a node in a condition, which recognition answers. */
function queries() {
  const tail = ['%rule q "a"', '%rule r "a" → {A,K,value:"a"} | "b" → {A,K,value:"b"}'];
  const f = "%rule f(@P) @P";
  const forms = /** @type {[string, string[], string, string[]][]} */ ([
    ["a rule", ["%rule text $x:r"], "$x.parse(q)", []],
    ["a call", ["%rule text $x:r"], "$x.parse(f(q))", [f]],
    ["a named instance", ["%rule text $x:r"], "$x.parse(named)", ["%rule named = f(q)", f]],
    ["an actual that is a call", ["%rule text g(f(q))", "%rule g(@Q) $x:r"], "$x.parse(@Q)", [f]],
    ["a function", ["%const $Q $n ↦ $n.parse(f(q))", "%rule text $x:r"], "$Q($x)", [f]],
  ]);
  return forms.flatMap(([name, head, guard, more]) => [["a", one], ["b", reject]].map(([input, expected]) =>
    cell(`instances/a query of ${name}, ${input}, recognition`, "query", "recognition", [...head, ...R(guard), ...more, ...tail], /** @type {string} */ (input), expected)));
}

export function instanceCases() {
  return [...argumentCategories(), ...usedNames(), ...closedGuards(), ...argumentScopes(), ...queries()];
}
