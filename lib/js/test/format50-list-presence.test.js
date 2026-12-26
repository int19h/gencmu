// The binding tests of lists (docs/engine.md, "3.6 Clauses"). A capture in
// braces binds one list over all the visits, so its binding test asks about
// the whole list. The tests also hold the binding tests that run after the
// choice of a parse, in an emission, a message or a query.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { withOracle } from "./oracle.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines @returns {any} */
const pipelineOf = lines => loaders.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}", ...lines, "```", ""].join("\n") }, "p.md");

/**
 * The verdict of a result: "ok", "tie", "rejected", "refused" for a form that
 * the recognizer cannot yet decide, or the message of another error.
 * @param {any} result
 */
function verdictOf(result) {
  if (result.ok) return "ok";
  if (result.error.kind === "ambiguous") return "tie";
  if (result.error.kind === "rejected") return "rejected";
  if (/recognizer cannot yet/.test(result.error.message)) return "refused";
  return result.error.message.replace(/^p\.md:\d+:\d+: /, "");
}

/**
 * The verdicts of one rule text with one condition.
 * @param {string} body
 * @param {string} clause
 * @param {string} texts
 */
const verdicts = (body, clause, texts) => {
  const pipeline = pipelineOf([`%rule text ${body}`, "%conditions", `  ${clause}`]);
  return texts.split(" ").map(text => `${text} ${verdictOf(pipeline.parse(text))}`).join(", ");
};

/** @param {[string, string, string][]} rows a body, a clause, and the texts with their verdicts */
const check = rows => {
  for (const [body, clause, expected] of rows) {
    const texts = expected.split(", ").map(part => part.split(" ")[0]).join(" ");
    assert.equal(verdicts(body, clause, texts), expected, `${body} with ${clause}`);
  }
};

test("a binding test of a list asks about all the visits", () => {
  for (const body of ['{($v:"a" ≻ $w:"b")}', '{$v:"a" | $w:"b"}']) {
    check([
      [body, "¬($v ∧ $w)", "aa ok, bb ok, ab rejected, ba rejected, aab rejected, bba rejected"],
      [body, "$v.present ∧ $w.present", "aa rejected, bb rejected, ab ok, ba ok"],
      [body, "$v.present", "a ok, ba ok, ab ok, bb rejected"],
      [body, "$v ⟹ $w", "aa rejected, bb ok, ab ok, ba ok"],
      [body, "$v.all($i ↦ $i ∧ $w)", "aa rejected, bb ok, ab ok, ba ok"],
      [body, "$v.all($i ↦ $w)", "aa rejected, bb ok, ab ok, ba ok"],
      [body, "$v.any($i ↦ $w)", "aa rejected, bb rejected, ab ok, ba ok"],
    ]);
  }
});

test("the option or the rule around the braces sees the whole list", () => {
  for (const body of ['({$v:"a"} ≻ $w:"b")', '{$v:"a"} | $w:"b"']) {
    check([
      [body, "$v.present", "a ok, aa ok, b rejected"],
      [body, "$v ∨ $w", "a ok, aa ok, b ok"],
      [body, "¬$v", "a rejected, aa rejected, b ok"],
    ]);
  }
  check([
    // The choice in the braces settles no presence, so the outer option does.
    ['("x" ≻ {($v:"a" ≻ "b")})', "$v", "x rejected, a ok, ab ok, ba ok, b rejected"],
    ['({$v:"b"} $z:"a" ≻ $z:"a" {($v:"a" ≻ $w:"a" ≻ "b")})', "$v", "aba ok, aab ok, ab rejected"],
    // Another alternative declares the capture in an option of its own.
    ['"a" | ("a" {$v:"b" | $w:"b"} ≻ {$w:"b"}) | {$v:"a" / ($w:"a" ≻ "b")}', "$w", "a rejected, aaa ok, aba rejected"],
    ['{"p" {$v:"a" | $w:"b"}}', "$v ∧ $w", "papb ok, pab ok, pa rejected, papa rejected"],
  ]);
  for (const body of ['({$v:"a"} "x" ≻ {$v:"a"} $w:"b")', '{$v:"a"} "x" | {$v:"a"} $w:"b"']) {
    check([[body, "$v.all($i ↦ $i ∧ $w)", "ab ok, aab ok, ax rejected"]]);
  }
});

test("an option decides the test of a list that its alternative does not have", () => {
  check([
    ['$z:"a" {$w:"b"} | "a" ($z:"a" ≻ "a")', "$w ∧ $z", "a rejected, aa rejected, ab ok"],
    ['$z:"a" {$w:"b"} | "a" ($z:"a" ≻ "a")', "$w ∧ $z.ends-input", "a rejected, aa rejected, ab rejected"],
    ['$z:"a" {$w:"b"} | "a" ($z:"a" ≻ "a")', "¬$w ∧ $z.ends-input", "a rejected, aa ok, ab rejected"],
  ]);
});

test("an instance of a template and a tag term test the whole list", () => {
  /** @param {string[]} lines @param {string} texts */
  const answers = (lines, texts) => {
    const pipeline = pipelineOf(lines);
    return texts.split(" ").map(text => `${text} ${verdictOf(pipeline.parse(text))}`).join(", ");
  };
  for (const body of ['{$v:@X | $w:"b"}', '{($v:@X ≻ $w:"b")}']) {
    for (const [clause, expected] of [["¬($v ∧ $w)", "a ok, b ok, ab rejected, ba rejected"], ["$v ∧ $w", "a rejected, b rejected, ab ok, ba ok"], ["$v ⟹ $w", "a rejected, b ok, ab ok, ba ok"]]) {
      assert.equal(answers(["%rule text pair(a)", '%rule a "a"', `%rule pair(@X) ${body}`, "%conditions", `  ${clause}`], "a b ab ba"), expected, `${body} with ${clause}`);
    }
  }
  const part = ["%rule part → {$v ∧ $w ? Both}", '  | {$v:"a" | $w:"b"}'];
  assert.equal(answers(["%rule text $t:part", "%conditions", "  $t.has(Both)", ...part], "a b ab bba"), "a rejected, b rejected, ab ok, bba ok");
  assert.equal(answers(["%rule text $t:part", "%conditions", "  ¬$t.has(Both)", ...part], "a b ab bba"), "a ok, b ok, ab rejected, bba rejected");
  assert.equal(answers(['%rule text $t:({"a" | "b"})', "%conditions", "  $t.parse(part)", '%rule part {$v:"a" | $w:"b"}', "%conditions", "  $v ∧ $w"], "a b ab bba"), "a rejected, b rejected, ab ok, bba ok");
});

test("an omitted route and a separator count for the list", () => {
  check([
    ['[{$v:"a"}] "x"', "$v.present", "x rejected, ax ok"],
    ['[{$v:"a"}] "x"', "¬$v", "x ok, ax rejected"],
    // The predicate reads nothing of the item, and the list can be empty.
    ['[{$v:"a"}] "x"', "$v.all($i ↦ 1 = 2)", "x ok, ax rejected"],
    ['{["p" $v:"a"] $w:"b"}', "$v", "b rejected, bpab ok, pabb ok, bb rejected"],
    ['{$v:"a" / $s:","}', "$s.present", "a rejected, a,a ok"],
    ['{$v:"a" / ($s:"," | "-")}', "$s", "a-a rejected, a,a-a ok, a-a,a ok"],
    ['{$v:"a" / ($s:"," ≻ "-")}', "$s", "a rejected, a-a rejected, a,a-a ok, a-a,a ok"],
  ]);
});

test("competing proofs share no binding", () => {
  check([
    // The preferred option serves each visit where more bindings only help.
    ['{($v:"a" ≻ $w:"a")}', "$v.present", "a ok, aa ok"],
    // No proof of "a" binds both lists. In "aa" two proofs bind one $w.
    ['{($v:"a" ≻ $w:"a")}', "$v ∧ $w", "a rejected, aa tie"],
    ['{($v:"a" ≻ $w:"a")}', "$w ∧ ¬$v", "a ok, aa ok"],
    ['{$v:"a" | $w:"a" "b"} "z"', "¬$v", "az rejected, abz ok, aabz rejected"],
    ['{$v:"a" "b" | $w:"a" | "b"}', "$v ∧ $w", "ab rejected, aba ok, aab ok"],
  ]);
});

test("a conjunction keeps its parts that read no item where the list is empty", () => {
  for (const clause of ["$v.all($i ↦ ¬$i.ends-input) ∧ $z.ends-input", "$z.ends-input ∧ $v.all($i ↦ ¬$i.ends-input)", "$z.ends-input ∧ $v.all($i ↦ $i'k = 1)"]) {
    check([['$z:"b" {$v:"b" | "a"}', clause, "ba rejected, bb rejected"]]);
  }
  check([
    // The false part belongs to the predicate, which holds on no item.
    ['{$w:"b" | "a"}', "$w.all($i ↦ ¬$i.ends-input ∧ ¬$i)", "a ok, b rejected, ba rejected"],
    ['{$v:"a" | $w:"b"}', "$v.all($i ↦ $i.starts-input ∧ $w)", "a rejected, ab ok, ba rejected, aab rejected, b ok"],
    ['$z:"b" {$w:"b" | $v:"a"}', "$z.starts-input ⟹ $w.all($i ↦ $i.ends-input ∧ $v)", "ba ok, bb rejected, bab ok"],
  ]);
});

test("a predicate that reads an item and tests a list in one part refuses", () => {
  check([
    ['{$v:"a" | $w:"b"}', "$v.all($i ↦ $i.starts-input ⟹ $w)", "a refused, ab refused, ba refused"],
    // The refusal stands behind the guard, which is false without a $w.
    ['{$v:"a" | $w:"b"}', "$w ⟹ $v.all($i ↦ $i.starts-input)", "ab refused, ba refused, aa ok, b ok"],
  ]);
});

test("an inner predicate reads the item of the outer one", () => {
  check([
    ['[$v:"a"] [$w:"b"] ["c"]', "$v.all($i ↦ $w.any($j ↦ $i.ends-input))", "a rejected, ab rejected, ac rejected, b ok"],
    ['[$v:"a"] [$w:"b"] ["c"]', "$v.all($i ↦ $w.all($j ↦ $i.ends-input))", "a ok, ab rejected, ac ok, b ok"],
    ['{$v:"a" | $w:"b"}', "$v.all($i ↦ $w.any($j ↦ $i.starts-input))", "a rejected, ab ok, aab rejected, ba rejected"],
    ['{$v:"a" | $w:"b"}', "$v.any($i ↦ $w.any($j ↦ $v))", "a rejected, ab ok, ba ok, b rejected"],
  ]);
});

test("a predicate leaves the type of every other capture as it is", () => {
  const body = '[$z:"a"] [$v:"b"] "c"', wrong = "a method has the wrong receiver or arguments";
  const property = "a property read needs a node or bag";
  /** @param {string} clause @param {string} [fault] */
  const fails = (clause, fault = wrong) => /** @type {[string, string, string]} */ ([body, clause, `bc ${fault}, abc ${fault}, c ok, ac ok`]);
  check([
    // The list $z has no such method, with an item and without one. No item
    // of $v means no read.
    fails("$v.all($i ↦ $z.ends-input ∨ $z)"),
    fails("$v.all($i ↦ $z.source-text = $i.source-text)"),
    fails("$v.all($i ↦ $z.has(Allowed))"),
    fails("$v.all($i ↦ $z'Allowed)", property),
    fails("$v.all('Allowed ∨ $z.ends-input)"),
    fails("$v.all($i ↦ $v.ends-input)"),
    [body, "$v.any($i ↦ $z.ends-input)", `bc ${wrong}, abc ${wrong}, c rejected, ac rejected`],
    ['[$z:"a"] {$v:"b"} "c"', "$v.all($i ↦ $z.ends-input ∨ $z)", `bc ${wrong}, abc ${wrong}, bbc ${wrong}`],
    // An explicit reduction of $z reads its items.
    [body, "$v.all($i ↦ $z.any($j ↦ $j.starts-input) ∨ $i.ends-input)", "bc rejected, abc ok, c ok, ac ok"],
    [body, "$v.all($i ↦ $z)", "bc rejected, abc ok, c ok, ac ok"],
    // A decided part before the read skips it.
    [body, "$v.all($i ↦ $i.has(Hit) ∧ $z.ends-input)", "bc rejected, abc rejected, c ok, ac ok"],
    [body, "$v.all($i ↦ $i ∨ $z.ends-input)", "bc ok, abc ok, c ok, ac ok"],
    // A unit that does not declare $z skips the clause.
    ['[$z:"a"] [$v:"b"] "c" | [$v:"b"] "d"', "$v.all($i ↦ $z.ends-input)", `bc ${wrong}, abc ${wrong}, bd ok`],
  ]);
});

test("the body of a function reads its argument with the type of the argument", () => {
  const body = '[$z:"a"] [$v:"b"] "c"', wrong = "a method has the wrong receiver or arguments";
  for (const [clause, expected] of [
    ["$Ends($z)", `bc ${wrong}, abc ${wrong}, c ${wrong}, ac ${wrong}`],
    ["$z ∧ $Ends($z)", `bc rejected, abc ${wrong}, c rejected, ac ${wrong}`],
    ["$v.all($i ↦ $Ends($z))", `bc ${wrong}, abc ${wrong}, c ok, ac ok`],
    ["$v.all($i ↦ $Ends($i))", "bc rejected, abc rejected, c ok, ac ok"],
    ["$z.all($i ↦ $Ends($i)) ∨ $v", "bc ok, abc ok, c ok, ac rejected"],
  ]) {
    const pipeline = pipelineOf(["%const $Ends $x ↦ $x.ends-input", `%rule text ${body}`, "%conditions", `  ${clause}`]);
    assert.equal(["bc", "abc", "c", "ac"].map(text => `${text} ${verdictOf(pipeline.parse(text))}`).join(", "), expected, clause);
  }
});

test("a part that gives no truth ends the operation around it", () => {
  // The refused predicate stands under a negation or in an antecedent. The
  // first unit declares no $w, and it still admits the clause.
  for (const [body, named] of [['{$v:"a"} "x" | {$v:"a"} $w:"b"', '{$v:"a"} $x:"x" | {$v:"a"} $w:"b"'], ['({$v:"a"} "x" ≻ {$v:"a"} $w:"b")', '({$v:"a"} $x:"x" ≻ {$v:"a"} $w:"b")']]) {
    check([
      [body, "¬$v.all($i ↦ ¬$w ∨ $i.has(Bad)) ∧ $w.ends-input", "ax refused, ab refused"],
      [named, "($v.any($i ↦ $w ∧ $i.has(Bad)) ⟹ $w.ends-input) ∧ $x.starts-input", "ax refused, ab ok"],
      [named, "¬($v.any($i ↦ $w ∧ $i.has(Bad)) ∧ $w.ends-input)", "ax refused, ab refused"],
      // The refused part can be true or false, so the unit reads $w after it.
      [body, "$v.any($i ↦ $i.has(Bad)) ∧ $w.ends-input", "ax ok, ab refused"],
    ]);
  }
});

/** @param {any} pipeline @param {string} text @param {any} [options] */
const published = (pipeline, text, options) => {
  const result = pipeline.parse(text, options);
  const last = result.stages.at(-1);
  const reports = [...last?.errors ?? [], ...last?.warnings ?? []].map((/** @type {any} */ report) => report.message);
  if (reports.length) return reports.join(" ");
  if (!result.ok) return result.error.message.replace(/^p\.md:\d+:\d+: /, "");
  return last.output.map((/** @type {any} */ token) => token.props.value("value")).join(" ");
};
const TESTS = ["$w", "$w.present", "$v.any($i ↦ $w)", "$v.all($i ↦ $w)"];

test("a binding test in an emission or a message is false on an alternative without the capture", () => {
  const body = '[$v:"a"] "x" | [$v:"a"] $w:"b"';
  for (const each of TESTS) {
    const emission = pipelineOf([`%rule text ${body}`, `%emit ε{Seen,value:(${each} ? "yes" | "no"),image:"s"}`]);
    assert.deepEqual(["ax", "ab"].map(text => published(emission, text)), ["no", "yes"], each);
    for (const kind of ["%error", "%warning"]) {
      const message = pipelineOf(["%rule text part", `%rule part ${body}`, `${kind} (${each} ? "yes" | "no")`]);
      assert.deepEqual(["ax", "ab"].map(text => published(message, text, { features: ["part"] })), ["no", "yes"], `${kind} ${each}`);
    }
  }
  // A reached read of the value still fails, and an unknown name does not load.
  const read = pipelineOf([`%rule text ${body}`, '%emit ε{Seen,value:$w.source-text,image:"s"}']);
  assert.deepEqual(["ax", "ab"].map(text => published(read, text)), ["$w is absent from this expansion", "b"]);
  assert.throws(() => pipelineOf([`%rule text ${body}`, '%emit ε{Seen,value:($q ? "yes" | "no"),image:"s"}']), /\$q is captured by no alternative/);
});

test("a node capture has no list method after the choice of a parse", () => {
  /** @param {string} body @param {string} value @param {string} texts */
  const readings = (body, value, texts) => [
    [`%rule text ${body}`, `%emit ε{Seen,value:(${value}),image:"s"}`],
    [`%rule text ${body} → {k:(${value})}`, "%emit ε{Seen,value:$'k,image:\"s\"}"],
    [`%const $F $x ↦ (${value.replaceAll("$v", "$x")})`, `%rule text ${body}`, '%emit ε{Seen,value:$F($v),image:"s"}'],
  ].map(lines => texts.split(" ").map(text => published(pipelineOf(lines), text)));
  /** @param {string} body @param {string} value @param {string} texts */
  const message = (body, value, texts) => texts.split(" ").map(text =>
    published(pipelineOf(["%rule text part", `%rule part ${body}`, `%warning (${value})`]), text, { features: ["part"] }));
  const wrong = "a method has the wrong receiver or arguments";
  for (const [method, empty] of [["any", "no"], ["all", "yes"]]) {
    const value = `$v.${method}($i ↦ $i.starts-input) ? "yes" | "no"`;
    // A capture that every route binds once is a node, also in a ranked option.
    for (const body of ['$v:"a" "c"', '($v:"a" ≻ $w:"b") "c"', '$v:("a" "c")']) {
      for (const each of readings(body, value, "ac")) assert.deepEqual(each, [wrong], `${body} ${method}`);
      const reported = body.includes("≻") ? "a message cannot read $v, a private capture of a ranked option" : wrong;
      assert.deepEqual(message(body, value, "ac"), [reported], `${body} ${method}`);
    }
    // A list keeps its type with one item and with none. An operand of & can
    // be absent, so it binds a list.
    for (const body of ['[$v:"a"] "c"', '$v:"a" & "c"', '($v:"a" | "b") "c"']) {
      const texts = body.includes("|") ? "ac bc" : "ac c";
      for (const each of [...readings(body, value, texts), message(body, value, texts)]) assert.deepEqual(each, ["yes", empty], `${body} ${method}`);
    }
  }
  assert.deepEqual(readings('[$v:"a"] "c"', "$v.source-text", "ac c"), Array(3).fill([wrong, wrong]));
});

test("a predicate over the roots of a query reads the captures around the query", () => {
  /** @param {string} clause @param {string[]} body @param {string[]} [more] */
  const kept = (clause, body, more = []) => pipelineOf(['%rule scan ("x" | "b") → {Hit}', ...more, `%rule text → {k:(${clause} ? "p" | "q")}`, ...body.map(line => `  | ${line}`), "%emit ε{Seen,value:$'k,image:\"s\"}"]);
  /** @param {any} pipeline @param {string} texts */
  const values = (pipeline, texts) => texts.split(" ").map(text => published(pipeline, text)).join(" ");
  const plain = ['"x"', '$w:"b"'];
  for (const [clause, expected] of [
    ["$.parse(scan).any($i ↦ $i.has(Hit) ∧ $w)", "q p"],
    ["$.parse(scan).any($i ↦ $w.present ∧ $i.has(Hit))", "q p"],
    ["$.parse(scan).any($i ↦ $i.has(Hit) ∧ ¬$w)", "p q"],
    ["$.parse(scan).any($i ↦ $w)", "q p"],
    ['$.parse(scan).any($i ↦ $i.has(Hit) ∧ $w ∧ $w.source-text = "b")', "q p"],
  ]) assert.equal(values(kept(clause, plain), "x b"), expected, clause);
  // A forest without a root satisfies no .any, and its body never runs.
  assert.equal(values(kept('$.parse(none).any($i ↦ $w.source-text = "b")', plain, ['%rule none "z"']), "x b"), "q q");
  assert.equal(values(kept('$.parse(scan).any($i ↦ $w.source-text = "b")', plain), "x"), "$w is absent from this expansion");
  // The rule of the receiver has a $w of its own, which is another capture.
  const other = ['%rule other $w:"b"'];
  assert.equal(values(kept("$x.parse(scan).any($i ↦ $w)", ['$x:other "x"', '$x:other $w:"b"'], other), "bx bb"), "q p");
  assert.equal(values(kept('$x.parse(scan).any($i ↦ $w.source-text = "b")', ['$x:other $w:"a"'], other), "ba"), "q");
  // A condition runs the same predicate during recognition.
  const condition = pipelineOf(['%rule scan ("x" | "b") → {Hit}', '%rule text "x" | $w:"b"', "%conditions", "  $.parse(scan).any($i ↦ $i.has(Hit) ∧ $w)"]);
  assert.deepEqual(["x", "b"].map(text => verdictOf(condition.parse(text))), ["rejected", "ok"]);
});

test("the oracle keeps the reads of an antecedent and the list of each route", () => {
  /** @param {string} body @param {string} clause @param {string} texts */
  const audited = (body, clause, texts) => {
    const pipeline = pipelineOf([`%rule text ${body}`, "%conditions", `  ${clause}`]);
    return texts.split(" ").map(text => {
      const { value, checks } = withOracle(() => pipeline.parse(text));
      const checked = checks.reduce((sum, item) => sum + item.checked, 0);
      const wrong = checks.reduce((sum, item) => sum + item.disagreements.length, 0);
      return `${text} ${verdictOf(value)} ${checked} ${wrong}`;
    }).join(", ");
  };
  for (const body of ['[$v:"a"] $x:"x" | [$v:"a"] $w:"b"', '([$v:"a"] $x:"x" ≻ [$v:"a"] $w:"b")']) {
    // The first unit reads $w before the known consequent, so it skips the clause.
    assert.equal(audited(body, "$v.any($i ↦ $w.ends-input ⟹ $x)", "x ax"), "x ok 0 0, ax ok 0 0");
    assert.equal(audited(body, "¬$v.all($i ↦ $w.ends-input ⟹ $x)", "x ax"), "x ok 0 0, ax ok 0 0");
    assert.equal(audited(body, "$v.any($i ↦ $x)", "ax"), "ax ok 1 0");
  }
  // A higher option of one visit takes the place of the items of that visit.
  assert.equal(audited('{($v:"a" ≻ $w:"a" ≻ "b")}', "$w", "ab ba bab"), "ab ok 1 0, ba ok 1 0, bab ok 1 0");
  assert.equal(audited('({($v:"a" ≻ $w:"a")} ≻ "x")', "$w ∧ ¬$v", "a aa"), "a ok 1 0, aa ok 1 0");
  assert.equal(audited('({$v:"a" | $w:"b"} ≻ "a" "b")', "$v ∧ $w", "ab"), "ab ok 1 0");
});

// A small model of the section "3.6 Clauses" of the engine. It enumerates
// each derivation of a text and evaluates the clause on its bindings. A text
// is accepted where one derivation holds, since a proof that ranked admission
// excludes has a replacement.
/** @typedef {{lit: string} | {cap: string, name: string} | {seq: Body[]} | {choice: Body[], ranked: boolean} | {opt: Body} | {rep: Body, sep?: Body}} Body */

let seed = 20261223;
/** @param {number} n */
const random = n => {
  seed = (seed * 1103515245 + 12345) & 0x7fffffff;
  return (seed >> 8) % n;
};
/** @template T @param {T[]} list @returns {T} */
const pick = list => list[random(list.length)];
const letter = () => pick(["a", "b"]);
/** @returns {Body} */
const lit = () => ({ lit: letter() });
/** @param {string} name @returns {Body} */
const cap = name => ({ cap: letter(), name });
/** @param {...Body} seq @returns {Body} */
const seq = (...seq) => ({ seq });
/** @param {...Body} choice @returns {Body} */
const either = (...choice) => ({ choice, ranked: random(2) === 0 });
/** @param {...Body} choice @returns {Body} */
const ranked = (...choice) => ({ choice, ranked: true });
/** @param {Body} opt @returns {Body} */
const opt = opt => ({ opt });
/** @param {Body} rep @param {Body} [sep] @returns {Body} */
const rep = (rep, sep) => ({ rep, ...(sep ? { sep } : {}) });
const MODEL_BODIES = [
  () => rep(either(cap("v"), cap("w"))),
  () => seq(rep(either(cap("v"), cap("w"))), cap("z")),
  () => seq(cap("z"), rep(either(cap("v"), cap("w"), lit()))),
  () => rep(cap("v"), cap("w")),
  () => rep(cap("v"), either(cap("w"), lit())),
  () => seq(opt(rep(cap("v"))), lit()),
  () => seq(rep(cap("v")), opt(rep(cap("w")))),
  () => rep(seq(lit(), rep(either(cap("v"), cap("w"))))),
  () => rep(either(seq(cap("v"), cap("w")), lit())),
  () => rep(seq(opt(seq(lit(), cap("v"))), cap("w"))),
  () => seq(ranked(rep(cap("v")), cap("z")), lit()),
  () => ranked(seq(lit(), rep(either(cap("v"), cap("w")))), rep(cap("w"))),
  () => seq(ranked(cap("z"), lit()), rep(either(cap("v"), cap("w")))),
  () => seq(rep(either(cap("v"), lit())), ranked(cap("z"), lit())),
  () => seq(lit(), opt(ranked(rep(either(cap("v"), cap("w"))), cap("z")))),
  () => seq(lit(), cap("z")),
];

/** @param {any} body @param {boolean} [inner] @returns {string} */
function shown(body, inner = false) {
  if (body.lit) return `"${body.lit}"`;
  if (body.cap) return `$${body.name}:"${body.cap}"`;
  if (body.seq) return body.seq.map((/** @type {Body} */ part) => shown(part, true)).join(" ");
  if (body.opt) return `[${shown(body.opt)}]`;
  if (body.rep) return `{${shown(body.rep)}${body.sep ? ` / ${shown(body.sep)}` : ""}}`;
  const text = body.choice.map((/** @type {Body} */ part) => shown(part)).join(body.ranked ? " ≻ " : " | ");
  return body.ranked || inner ? `(${text})` : text;
}

/** @typedef {{name: string, end: number}} Bound */
/**
 * The matches of a body from a place, each with its end and its bindings.
 * @param {any} body
 * @param {string} text
 * @param {number} at
 * @returns {[number, Bound[]][]}
 */
function matches(body, text, at) {
  if (body.lit) return text[at] === body.lit ? [[at + 1, []]] : [];
  if (body.cap) return text[at] === body.cap ? [[at + 1, [{ name: body.name, end: at + 1 }]]] : [];
  /** @param {[number, Bound[]][]} found @param {any} part @returns {[number, Bound[]][]} */
  const then = (found, part) => found.flatMap(([end, bound]) => matches(part, text, end).map(([to, more]) => /** @type {[number, Bound[]]} */ ([to, [...bound, ...more]])));
  if (body.seq) return body.seq.reduce(then, [[at, []]]);
  if (body.opt) return [[at, []], ...matches(body.opt, text, at)];
  if (body.choice) return body.choice.flatMap((/** @type {Body} */ part) => matches(part, text, at));
  const all = [];
  for (let last = matches(body.rep, text, at); last.length; last = then(body.sep ? then(last, body.sep) : last, body.rep)) for (const match of last) all.push(match);
  return all;
}

/**
 * The units of a body, with one option of each ranked choice outside braces.
 * @param {any} body
 * @returns {Body[]}
 */
function unitsOf(body) {
  /** @param {Body[]} parts */
  const product = parts => parts.reduce((all, part) => all.flatMap(list => unitsOf(part).map(one => [...list, one])), /** @type {Body[][]} */ ([[]]));
  if (body.seq) return product(body.seq).map(list => ({ seq: list }));
  if (body.choice) return body.ranked ? body.choice.flatMap(unitsOf) : product(body.choice).map(choice => ({ choice, ranked: false }));
  if (!body.opt) return [body];
  // The skipped route takes no option of a ranked choice.
  const inner = unitsOf(body.opt);
  return inner.length === 1 ? [body] : [seq(), ...inner];
}

/** @param {any} body @param {boolean} [list] @param {Map<string, boolean>} [slots] whether each name is a list @returns {Map<string, boolean>} */
function slotsOf(body, list = false, slots = new Map()) {
  if (body.cap) slots.set(body.name, list);
  for (const part of [...body.seq ?? [], ...body.choice ?? [], ...body.opt ? [body.opt] : []]) slotsOf(part, list, slots);
  for (const part of [body.rep, body.sep]) if (part) slotsOf(part, true, slots);
  return slots;
}

const ITEMS = ["$i", "$j"];
/**
 * A random clause. An atom of an item names it by the number of the
 * predicate around it, and a predicate holds its own number.
 * @param {number} depth
 * @param {number} [inside] how many predicates stand around the clause
 * @returns {any}
 */
function clauseOf(depth, inside = 0) {
  const kind = random(9);
  if (depth <= 0 || kind < 3) {
    if (inside && random(3) === 0) return [pick(["item", "itemRead"]), random(inside)];
    return pick([["bound", "v"], ["bound", "w"], ["bound", "v"], ["bound", "w"], ["bound", "z"], ["read", "z"]]);
  }
  if (kind === 3) return ["not", clauseOf(depth - 1, inside)];
  if (kind < 6 || inside === ITEMS.length || inside && kind === 6) return [kind === 4 ? "and" : kind === 5 ? "or" : "imp", clauseOf(depth - 1, inside), clauseOf(depth - 1, inside)];
  if (kind === 6) return ["imp", clauseOf(depth - 1), clauseOf(depth - 1)];
  return [kind === 7 ? "any" : "all", clauseOf(depth - 1, inside + 1), pick(["v", "w"]), inside];
}

/** @param {any} clause @returns {string} */
function clauseText([kind, first, second, own]) {
  switch (kind) {
    case "bound": return `$${first}`;
    case "read": return `$${first}.ends-input`;
    case "item": return ITEMS[first];
    case "itemRead": return `${ITEMS[first]}.ends-input`;
    case "not": return `¬(${clauseText(first)})`;
    case "and": return `(${clauseText(first)}) ∧ (${clauseText(second)})`;
    case "or": return `(${clauseText(first)}) ∨ (${clauseText(second)})`;
    case "imp": return `(${clauseText(first)}) ⟹ (${clauseText(second)})`;
    default: return `$${second}.${kind}(${ITEMS[own]} ↦ ${clauseText(first)})`;
  }
}

const SKIPPED = Symbol("a read of an undeclared capture");
/**
 * What the slots of a unit decide of a clause: a truth, or undefined where
 * both stay open. A read of an undeclared capture throws.
 * @param {any} clause
 * @param {Map<string, boolean>} slots
 * @returns {boolean | undefined}
 */
function decided([kind, first, second], slots) {
  switch (kind) {
    case "bound": return !slots.has(first) ? false : slots.get(first) ? undefined : true;
    case "read": if (!slots.has(first)) throw SKIPPED; return undefined;
    case "item": case "itemRead": return undefined;
    case "not": { const inner = decided(first, slots); return inner === undefined ? inner : !inner; }
    case "and": case "or": case "imp": {
      const zero = kind !== "and";
      const test = decided(first, slots);
      const left = kind === "imp" && test !== undefined ? !test : test;
      if (left === zero) return zero;
      const right = decided(second, slots);
      return right === zero ? zero : left === undefined || right === undefined ? undefined : !zero;
    }
    default: {
      if (!slots.has(second)) throw SKIPPED;
      const inner = decided(first, slots);
      return inner === (kind === "all") ? inner : undefined;
    }
  }
}

/** @param {any} clause @param {Bound[]} bound @param {number} end @param {Bound[]} [items] @returns {boolean} */
function holds([kind, first, second], bound, end, items = []) {
  switch (kind) {
    case "bound": return bound.some(({ name }) => name === first);
    case "read": return bound.find(({ name }) => name === first)?.end === end;
    case "item": return true;
    case "itemRead": return items[first].end === end;
    case "not": return !holds(first, bound, end, items);
    case "and": return holds(first, bound, end, items) && holds(second, bound, end, items);
    case "or": return holds(first, bound, end, items) || holds(second, bound, end, items);
    case "imp": return !holds(first, bound, end, items) || holds(second, bound, end, items);
    default: {
      const list = bound.filter(({ name }) => name === second);
      return kind === "all" ? list.every(item => holds(first, bound, end, [...items, item])) : list.some(item => holds(first, bound, end, [...items, item]));
    }
  }
}

/** @param {Body[]} units @param {any} clause @param {string} text */
const accepted = (units, clause, text) => units.some(unit => {
  let applies = true;
  try {
    decided(clause, slotsOf(unit));
  } catch (error) {
    if (error !== SKIPPED) throw error;
    applies = false;
  }
  return matches(unit, text, 0).some(([end, bound]) => end === text.length && (!applies || holds(clause, bound, end)));
});

test("random clauses on random lists agree with a model of the clauses", () => {
  const texts = [1, 2, 3].flatMap(size => Array.from({ length: 1 << size }, (_, bits) => Array.from({ length: size }, (_, at) => bits >> at & 1 ? "b" : "a").join("")));
  /** @param {number} at */
  const mark = at => String.fromCodePoint(0x4e00 + at);
  let refused = 0, compared = 0;
  for (let round = 0; round < 12; round++) {
    /** @type {{units: Body[], body: string, clause: any}[]} */
    const rules = [];
    while (rules.length < 10) {
      const parts = Array.from({ length: 1 + random(3) }, () => pick(MODEL_BODIES)());
      const clause = clauseOf(3);
      const names = new Set(clauseText(clause).match(/\$[vwz]/g)?.map(name => name[1]));
      const known = new Set(parts.flatMap(part => [...slotsOf(part).keys()]));
      if (![...names].every(name => known.has(name)) || !names.has("v") && !names.has("w")) continue;
      const over = parts.length > 1 && random(2) === 0;
      rules.push({ units: parts.flatMap(unitsOf), clause, body: over ? shown({ choice: parts, ranked: true }) : parts.map(part => shown(part)).join(" | ") });
    }
    const pipeline = pipelineOf([`%rule text ${rules.map((_, at) => `"${mark(at)}" r${at}`).join(" | ")}`,
      ...rules.flatMap(({ body, clause }, at) => [`%rule r${at} ${body}`, "%conditions", `  ${clauseText(clause)}`])]);
    rules.forEach(({ units, clause, body }, at) => {
      for (const text of texts) {
        const found = verdictOf(pipeline.parse(mark(at) + text));
        if (found === "refused") {
          refused++;
          continue;
        }
        compared++;
        assert.equal(found === "tie" ? "ok" : found, accepted(units, clause, text) ? "ok" : "rejected", `${body} with ${clauseText(clause)} on ${text}`);
      }
    });
  }
  // A new refusal changes this share.
  assert.ok(refused * 6 < compared, `${refused} refusals beside ${compared} verdicts`);
});
