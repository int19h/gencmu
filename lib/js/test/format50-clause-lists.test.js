// The lowered clauses of a rule with two or more alternatives (docs/engine.md,
// "3.6 Clauses" and "4. Recognition"). Each alternative has its own copy of
// the clauses that name one of its captures. So the readers of a copy do not
// ask which lists its alternative binds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loaderForNotation } from "../src/node.js";
import { itemCaptures } from "../src/dom.js";
import { listedNames } from "../src/list-presence.js";
import { BODY_MARKS50, ownConditions } from "../src/methods.js";

const loader = loaderForNotation(50);

/**
 * Asserts that the clauses of each alternative name no list of another
 * alternative, and that no two clauses are one record, because the marks of a
 * clause belong to its record.
 * @param {ReturnType<typeof loader.loadPipeline>} pipeline
 * @param {string} label
 * @returns {{visits: number, tests: number, waits: number}} the visits, the list tests, and the lists whose visits a clause waits for
 */
const ownLists = (pipeline, label) => {
  const counts = { visits: 0, tests: 0, waits: 0 };
  /** @type {Map<any, any[]>} */
  const arrays = new Map();
  for (const { probe } of /** @type {any[]} */ (pipeline.stages)) for (const rule of probe?.rules.values() ?? []) for (const alternative of rule.alternatives) {
    const { conditions } = alternative.clauses, lists = itemCaptures(alternative.expr);
    assert.equal(new Set(conditions).size, conditions.length, `${label}: ${rule.name} has one record for two conditions`);
    for (const condition of conditions) {
      assert.equal(arrays.get(condition) ?? conditions, conditions, `${label}: ${rule.name} shares a condition with another statement`);
      arrays.set(condition, conditions);
    }
    for (const condition of ownConditions(conditions, alternative)) {
      const { visit, after } = BODY_MARKS50.get(condition) ?? {}, waits = [...after?.keys() ?? []];
      const tests = [condition, ...after?.values() ?? []].flatMap(part => [...listedNames(part)]);
      for (const name of [...visit === undefined ? [] : [visit], ...tests, ...waits]) assert.ok(lists.has(name), `${label}: an alternative of ${rule.name} has no list $${name}`);
      counts.visits += visit === undefined ? 0 : 1;
      counts.tests += tests.length;
      counts.waits += waits.length;
    }
  }
  return counts;
};

test("a clause of a bundled pipeline names only the lists of its own alternative", () => {
  for (const name of ["lojban/experimental", "eberban/refgram", "lojban/bpfk", "lojban/cll", "lojban/examples/kihei"]) ownLists(loader.loadPipeline(name), name);
  // The syntax stage of the notation takes most of the time of its load, and no alternative of it has clauses of its own.
  const lexical = readFileSync(new URL("../../../grammars50/gencmu/jbogenbau/lexical.md", import.meta.url), "utf8");
  ownLists(loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage lexical", '%include "lexical.md"', "```", ""].join("\n"), "lexical.md": lexical }, "p.md"), "gencmu/jbogenbau");
});

test("a clause names only the lists of its own alternative beside another kind of the same name", () => {
  // The names stand in braces, in an optional, in a ranked option, in a separator, and in braces inside braces.
  const bodies = ["$z:word {$v:word} [$w:word]", '$z:word {$v:word} ($w:word ≻ "o")', "{$w:word} $z:word [$v:word]", '$z:word ({$v:word} ≻ "o") [$w:word]', "$z:word $v:word {$w:word}",
    "$z:word {word / $w:word} {$v:word}", "$z:word {word {$v:word}} [$w:word]"];
  const clauses = ["$v.all($i ↦ $w ∨ $i.has(R)) ∧ $z.has(R)", "$z.has(R) ∧ ($v ⟹ $w)", "$v.all($i ↦ $i.has(R)) ∧ ¬$w", "$w.all($i ↦ $i.has(R)) ∧ ($v ⟹ $z.has(R))"];
  const pairs = bodies.flatMap((body, at) => bodies.slice(at + 1).map(other => `"1" ${body} | "2" ${other}`));
  const rules = pairs.map((pair, at) => [pair, clauses[at % clauses.length]]);
  // The text reads each third rule through a splice.
  const pipeline = loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", `%rule text ${rules.map((_, at) => `${at % 3 ? "" : "*"}r${at}`).join(" | ")}`,
    ...rules.flatMap(([body, clause], at) => [`%rule r${at} ${body}`, `%conditions ${clause}`]), '%rule word "a" → {k:1} | "b" → {R}', "```", ""].join("\n") }, "p.md");
  const { visits, tests, waits } = ownLists(pipeline, "p.md");
  assert.ok(rules.length === 21 && visits >= 10 && tests >= 20 && waits >= 10, `${visits} visits, ${tests} list tests and ${waits} waits in ${rules.length} rules`);
});

test("a condition that tests a list beside a pattern or a constant gives the verdict of each alternative alone", () => {
  const words = ['%rule many "p" → {Many}', "%rule noun singular | plural", '%rule singular "a" → {K}', '%rule plural "b"'];
  /** The verdict on each text. @param {string[]} lines @param {string} texts */
  const verdicts = (lines, texts) => {
    const pipeline = loader.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", "%const $P #plural", "%const $KS {K}",
      "%rule text $x:phrase", '%emit ε{Seen,value:"ok",image:""}', ...lines, ...words, "```", ""].join("\n") }, "p.md");
    return texts.split(" ").map(text => { const result = pipeline.parse(text); return result.ok ? "yes" : result.error.kind === "rejected" ? "no" : result.error.message; });
  };
  const rule = (/** @type {string[]} */ alternatives, /** @type {string} */ conditions) => [`%rule phrase ${alternatives.join(" | ")}`, ...conditions ? [`%conditions ${conditions}`] : []];
  const LIST = "{$d:many} $n:noun", SECOND = '"-" $n:noun', TEXTS = "pa pb ppb", OTHERS = "-a -b";
  // Each row has the conditions, the conditions that the second alternative
  // keeps, the verdicts on the texts of each alternative, and the two alternatives.
  for (const [conditions, kept, first, second, one = LIST, two = SECOND, texts = TEXTS, others = OTHERS] of [
    ["$d ⟹ $n ≅ #plural", "", "no yes yes", "yes yes"],
    ["$n ≅ ($d ? #plural | #singular)", "$n ≅ #singular", "no yes yes", "yes no"],
    ["$d ⟹ $n ≅ $P", "", "no yes yes", "yes yes"],
    ["$d ⟹ ($n.flags ∩ $KS)", "", "yes no no", "yes yes"],
    ["¬$d ⟹ $n ≅ #singular", "$n ≅ #singular", "yes yes yes", "yes no"],
    ["$d ⟹ $n.has(K), $n ≅ #noun", "$n ≅ #noun", "yes no no", "yes yes"],
    ["($d ∧ $n ≅ #plural) ∨ (¬$d ∧ $n ≅ #singular)", "$n ≅ #singular", "no yes yes", "yes no"],
    // The pattern stands in another clause than the list test.
    ["$d ⟹ $n.has(K), $k ≅ #plural", "$k ≅ #plural", "yes no no", "yes yes no", `${LIST} $k:noun`, `${SECOND} $k:noun`, "pab pbb paa", "-ab -bb -aa"],
    ["$d ⟹ $n ≅ #plural", "", "no yes yes", "yes yes", LIST, '"-" $m:noun'],
    // These rows have no name after a list, or no pattern and no constant.
    ["$d ⟹ $n.has(K)", "", "yes no no", "yes yes"],
    ["$d ⟹ $n ≅ #plural", "", "no yes yes", "yes yes", "$n:noun {$d:many}", SECOND, "ap bp bpp"],
    ["$d ⟹ $n ≅ #plural", "", "yes yes no yes", "yes yes", "[$d:many] $n:noun", SECOND, "a b pa pb"],
  ]) {
    const label = `${one} | ${two} with ${conditions}`, both = `${first} ${second}`.split(" ");
    assert.deepEqual(verdicts(rule([one], conditions), texts), first.split(" "), `the first of ${label}`);
    assert.deepEqual(verdicts(rule([two], kept), others), second.split(" "), `the second of ${label}`);
    assert.deepEqual(verdicts(rule([one, two], conditions), `${texts} ${others}`), both, label);
    assert.deepEqual(verdicts(rule([two, one], conditions), `${texts} ${others}`), both, `${label}, in the other order`);
  }
  const template = ["%rule phrase t(noun)", `%rule t(@N) ${LIST.replace("noun", "@N")} | ${SECOND.replace("noun", "@N")}`, "%conditions $d ⟹ $n ≅ #plural"];
  assert.deepEqual(verdicts(template, `${TEXTS} ${OTHERS}`), ["no", "yes", "yes", "yes", "yes"], "a template");
});
