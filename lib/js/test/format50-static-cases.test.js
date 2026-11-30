// The cases of static evaluation in format 50: each input with the outcome
// that the rules of static evaluation give it (docs/engine.md, "Static
// evaluation"). One test stands for each group of inputs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loaderForNotation } from "../src/node.js";
import { Loader50 } from "../src/format50/loader.js";

const loaders = loaderForNotation(50);
const HEAD = ["%stage main", "%ambiguity-resolution greedy"];
/** @param {string[]} lines */
const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The outcome of a pipeline on each text: "accept", "reject", the kind and
 * message of another failed parse, or the load error.
 * @param {Record<string, string>} files
 * @param {string} main
 * @param {string[]} texts
 * @param {(text: string) => any} [options]
 */
function outcomes(files, main, texts, options = text => ({ tokens: [{ text, span: [0, 1], source: [0, 1], props: { value: text } }] })) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources(files, main);
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return texts.map(text => {
    const result = pipeline.parse(text, options(text));
    return `${text}: ${result.ok ? "accept" : result.error.kind === "rejected" ? "reject" : `${result.error.kind}: ${result.error.message}`}`;
  }).join(" | ");
}

/** @param {string[]} lines @param {string[]} texts */
const single = (lines, texts) => outcomes({ "p.md": fence([...HEAD, ...lines]) }, "p.md", texts);

test("a redefinition in a later document gives every read its final version", () => {
  /** @param {boolean} unused @param {string[]} [extra] */
  const a = (unused, extra = []) => fence(['%const $A "a"', "%const $B $A", ...(unused ? ['%const $UNUSED ($B = "q")'] : []), ...extra,
    '%const $L $B.split(":")', "%rule text $x:_", "  %conditions $x'value ∈ $L"]);
  for (const unused of [true, false]) {
    const redefined = { "p.md": fence([...HEAD, '%include "a.md"', '%include "b.md"']), "a.md": a(unused), "b.md": fence(['%redefine-const $A "b"']) };
    const alone = { "p.md": fence([...HEAD, '%include "a.md"']), "a.md": a(unused) };
    assert.equal(outcomes(redefined, "p.md", ["a", "b"]), "a: reject | b: accept", `redefined, unused ${unused}`);
    assert.equal(outcomes(alone, "p.md", ["a", "b"]), "a: accept | b: reject", `alone, unused ${unused}`);
  }
  // A delayed field reads the final version too.
  const field = (/** @type {boolean} */ redefine) => ({
    "p.md": fence([...HEAD, '%include "a.md"', ...(redefine ? ['%include "b.md"'] : [])]),
    "a.md": fence(['%const $A "a"', "%const $BOX {k: $A}", "%const $L $BOX'k.split(\":\")", "%rule text $x:_", "  %conditions $x'value ∈ $L"]),
    "b.md": fence(['%redefine-const $A "b"']),
  });
  assert.equal(outcomes(field(true), "p.md", ["a", "b"]), "a: reject | b: accept");
  assert.equal(outcomes(field(false), "p.md", ["a", "b"]), "a: accept | b: reject");
  // One loader reads the documents cold and then warm, and each stage gives
  // the same answers.
  const files = new Map(Object.entries({ "p.md": fence([...HEAD, '%include "a.md"', '%include "b.md"']), "a.md": a(true), "b.md": fence(['%redefine-const $A "b"']) }));
  const loader = new Loader50(path => files.get(path) ?? readFileSync(new URL("../" + path, import.meta.url), "utf8"), path => files.has(path));
  for (let round = 0; round < 2; round++) {
    const pipeline = loader.pipeline("p.md");
    const got = ["a", "b"].map(text => pipeline.parse(text, { tokens: [{ text, span: [0, 1], source: [0, 1], props: { value: text } }] }).ok);
    assert.deepEqual(got, [false, true], `round ${round}`);
  }
  // A self-use in the first definition fails, even where a later version follows.
  assert.match(single(["%const $A $A", '%redefine-const $A "x"', '%rule text "a"'], ["a"]), /^load: .*\$A calls itself, a cycle of constants/);
});

test("a constant delimiter is checked at load by its exact string, and a computed one where it runs", () => {
  const TEMPLATE = ["%rule f(@P) @P", '  %conditions "a" ∈ "a".split($E)', '%rule text "a"'];
  const EMPTY = /^load: .*a split delimiter cannot be empty/;
  assert.match(single(['%const $E "x".ngrams(3).join()', ...TEMPLATE], ["a"]), EMPTY, "n-grams joined, in an uncalled template");
  assert.match(single(['%const $E "x".ngrams(3).join()', '%rule text "a"', '  %conditions "a" ∈ "a".split($E)'], ["a"]), EMPTY, "the same on the rule");
  assert.match(single(['%const $E (1 = 1 ? "" | $D)', '%const $D ["q"].join("")', ...TEMPLATE], ["a"]), EMPTY, "a closed conditional");
  assert.match(single(['%const $E ""', "%rule f(@P) @P", '  %conditions "a" ∈ "a".split(($E))', '%rule text "a"'], ["a"]), EMPTY, "a grouped constant");
  // A computed delimiter keeps its demand: an uncalled template loads, and a
  // reached split fails at its evaluation.
  assert.equal(single(['%const $E ""', "%rule f(@P) @P", '  %conditions "a" ∈ "a".split($E ++ $E)', '%rule text "a"'], ["a", "b"]), "a: accept | b: reject");
  assert.match(single(['%const $E ""', '%rule text "a"', '  %conditions "a" ∈ "a".split($E ++ $E)'], ["a"]), /^a: grammar: .*empty delimiter/);
  // A parameter is a computed use, so a reached call fails where it runs.
  assert.match(single(['%const $F $d ↦ "a".split($d)', "%rule text $x:_", '  %conditions "a" ∈ $F("")'], ["a"]), /^a: grammar: .*empty delimiter/);
});

/**
 * The values that a pipeline publishes on each text, or the load error.
 * @param {string[]} lines
 * @param {string[]} texts
 */
function published(lines, texts) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence([...HEAD, ...lines]) }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return texts.map(text => {
    const result = pipeline.parse(text);
    if (!result.ok) return `${text}: ${result.error.kind === "rejected" ? "reject" : `${result.error.kind}: ${result.error.message}`}`;
    return `${text}: ${(result.stages.at(-1).output ?? []).map((/** @type {any} */ token) => token.props.value("value")).join(",")}`;
  }).join(" | ");
}

test("each combination of the possible types of a key must fit the operation, also beside a good route", () => {
  /** @param {string} value @param {string} [other] */
  const extended = (value, other = '["bad"]') => ["%const $OUTPUTS {}", '%rule r "a" → {k:"ok"}', `%extend-rule r "b" → {k:${other}}`,
    `%rule text $x:r → {value:${value},image:"display"}`, "  %emit"];
  assert.match(published(extended('($x\'k = "ok" ? "yes" | "no")'), ["a", "b"]), /^load: .*= requires comparable operands of one type/);
  assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"ok"}', '%extend-rule r "b" → {k:["bad"]}', "%rule text $x:r", '  %conditions $x\'k = "ok"'], ["a"]),
    /^load: .*= requires comparable operands of one type/);
  assert.match(published(extended("$x'k"), ["a", "b"]), /^load: .*a value or image needs a string/);
  assert.match(published(extended('$x\'k ++ ""'), ["a", "b"]), /^load: .*an operand of concatenation is of type list/);
  assert.equal(published(extended('($x\'k = "ok" ? "yes" | "no")', '"stored"'), ["a", "b"]), "a: yes | b: no");
  assert.equal(published(extended("$x'k", '"stored"'), ["a", "b"]), "a: ok | b: stored");
  // A test of one key does not refine another key.
  assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"ok",S} | "b" → {k:["bad"]}', '%rule text $x:r → {value:($x\'S ? $x\'k ++ "" | "n"),image:"d"}', "  %emit"], ["a"]),
    /^load: .*an operand of concatenation is of type list/);
  // Two reads of one node, and one key with itself, take every pair of types.
  for (const condition of ["$x'k = $x'm", "$x'k = $x'k"]) {
    assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"s",m:"t"} | "b" → {k:1,m:2}', "%rule text $x:r", `  %conditions ${condition}`], ["a"]),
      /^load: .*= requires comparable operands of one type/, condition);
  }
  assert.match(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"s",m:"t"} | "b" → {k:1,m:2}', "%rule text $x:r $y:r", "  %conditions $x'k = $y'm"], ["aa"]),
    /^load: .*= requires comparable operands of one type/);
  // A replaced definition leaves the shape, and the replacement supplies k.
  assert.match(published(['%const $DEFAULTS $n ↦ {value:"a",image:"a"}', "%const $OUTPUTS {}", '%rule r "a" → {k:"z"}', '%redefine-rule r "a" → {k:["z"]}',
    "%rule text $x:r → {memo:$x'k ++ \"\"}"], ["a"]), /^load: .*an operand of concatenation is of type list/);
  // A function keeps its bound argument.
  assert.equal(published(["%const $MAKE $q ↦ {k:$q}", '%const $B $MAKE("stored")', "%const $OUTPUTS {}", '%rule text "a" → {value:$B\'k, image:"display"}', "  %emit"], ["a"]), "a: stored");
});

test("a closed conditional test selects the type of its branch, and both branches must fit", () => {
  const read = (/** @type {string} */ constant) => ["%const $OUTPUTS {}", constant, '%rule text "a" → {value:$C\'k ++ "", image:"d"}', "  %emit"];
  assert.equal(published(read('%const $C (1 = 1 ? {k:"s"} | {k:["l"]})'), ["a"]), "a: s");
  assert.match(published(read('%const $C (1 = 1 ? {k:"s"} | 3)'), ["a"]), /^load: .*a conditional requires compatible branch types/);
  // A test that fails gives no truth value, so the branch types join, and
  // the failure of its split stays dormant.
  assert.match(published(['%const $E ""', ...read('%const $C ("a" ∈ "a".split($E ++ $E) ? {k:"s"} | {k:["l"]})')], ["a"]), /^load: .*an operand of concatenation is of type list/);
});

/**
 * The tokens that a pipeline publishes on the caller token a with the given
 * keys: the value of each, with its other keys, or the load error.
 * @param {string[]} lines
 * @param {object} props
 */
function publishedKeys(lines, props) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence([...HEAD, ...lines]) }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  const result = pipeline.parse("a", { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props }] });
  if (!result.ok) return `${result.error.kind === "rejected" ? "reject" : `${result.error.kind}: ${result.error.message}`}`;
  return (result.stages.at(-1).output ?? []).map((/** @type {any} */ token) =>
    [token.props.value("value"), ...[...token.props.keys()].filter(key => key !== "value" && key !== "image")].join("+")).join(",");
}

test("the output mask is the effective key set of its final version", () => {
  const mask = (/** @type {string[]} */ definitions) => publishedKeys([...definitions, '%rule text "a" → {K,value:"stored",image:"display"}', "  %emit"], { K: true });
  // A later deletion, a false guard and an empty set leave no valued K.
  for (const definitions of [['%const $OUTPUTS {K:"bad", ¬K}'], ['%const $B {K:"bad", ¬K}', "%const $OUTPUTS $B"], ['%const $B {K:"bad"}', "%const $OUTPUTS {*$B, ¬K}"],
    ['%const $OUTPUTS {{}? K:"bad"}'], ["%const $OUTPUTS {}"]]) {
    assert.equal(mask(definitions), "stored", definitions.join(" "));
  }
  // A nonempty guard selects the valued writer, which fails where it stands.
  assert.match(mask(['%const $OUTPUTS {{K}? K:"bad"}']), /^load: p\.md:4:18: \$OUTPUTS cannot give the key K a value/);
  assert.match(mask(['%const $OUTPUTS {K:"bad"}']), /^load: p\.md:4:18: \$OUTPUTS cannot give the key K a value/);
  assert.match(mask(['%const $B {K:"bad"}', "%const $OUTPUTS {*$B}"]), /^load: p\.md:4:12: \$OUTPUTS cannot give the key K a value/);
  // The invocation gives $INPUTS, and the mask passes K through.
  assert.equal(mask(["%const $OUTPUTS ($INPUTS ∩ {K})"]), "stored+K");
  assert.equal(mask(["%const $OUTPUTS ({K} ∩ $INPUTS)"]), "stored+K");
  assert.match(mask(['%const $OUTPUTS ["K"]']), /^load: p\.md:4:1: \$OUTPUTS must be a key set/);
  // The check reads the final version. An earlier version gets the checks
  // of its own uses.
  assert.equal(mask(['%const $OUTPUTS {K:"bad"}', "%redefine-const $OUTPUTS {*$OUTPUTS, ¬K}"]), "stored");
  assert.match(mask(["%const $OUTPUTS {}", '%redefine-const $OUTPUTS {*$OUTPUTS, K:"bad"}']), /^load: p\.md:5:38: \$OUTPUTS cannot give the key K a value/);
  assert.equal(mask(['%const $OUTPUTS ["K"]', '%redefine-const $OUTPUTS ($OUTPUTS.join() = "K" ? {} | {Q})']), "stored");
  assert.match(mask(['%const $OUTPUTS "s"', "%redefine-const $OUTPUTS {*$OUTPUTS}"]), /^load: p\.md:5:27: a bag splat needs a bag or node/);
  // A mask that reads $INPUTS waits for the invocation, even where every
  // invocation fails.
  const staged = (/** @type {object} */ props) => publishedKeys(['%const $OUTPUTS ($INPUTS.has(K) ? {Q:"left"} | {Q:"right"})', '%rule text "a" → {value:"v",image:"d"}', "  %emit"], props);
  assert.match(staged({ K: true }), /^grammar: .*\$OUTPUTS cannot give the key Q a value/);
  assert.match(staged({}), /^grammar: .*\$OUTPUTS cannot give the key Q a value/);
  // Each member takes the phase of the writer that wins it. A write after
  // the input fails at load. A write that the input can replace waits.
  assert.match(mask(['%const $OUTPUTS {*$INPUTS, K:"bad"}']), /^load: p\.md:4:28: \$OUTPUTS cannot give the key K a value/);
  const replaced = (/** @type {object} */ props) => publishedKeys(['%const $OUTPUTS {K:"bad", *$INPUTS}', '%rule text "a" → {K,value:"v",image:"d"}', "  %emit"], props);
  assert.equal(replaced({ K: true }), "v+K");
  assert.match(replaced({}), /^grammar: p\.md:4:18: \$OUTPUTS cannot give the key K a value/);
});

test("the stage defaults are a function in their final version", () => {
  const defaults = (/** @type {string[]} */ definitions) => published([...definitions, "%const $OUTPUTS {}", '%rule text "a" → {Z}', "  %emit"], ["a"]);
  // An earlier string version is data for the final function.
  assert.equal(defaults(['%const $DEFAULTS "seed"', '%redefine-const $DEFAULTS $n ↦ {value:$DEFAULTS,image:"d"}']), "a: seed");
  assert.match(defaults(['%const $DEFAULTS $n ↦ {value:"a",image:"d"}', '%redefine-const $DEFAULTS "seed"']), /^load: p\.md:5:1: \$DEFAULTS must be a function of a node/);
  // The kind of a bag is known at load, even where its entries read $INPUTS.
  assert.match(defaults(["%const $DEFAULTS {*$INPUTS}"]), /^load: p\.md:4:1: \$DEFAULTS must be a function of a node/);
  // A replaced version constructs no node, so its engine key is data.
  assert.equal(defaults(['%const $DEFAULTS $n ↦ {_White_Space}', '%redefine-const $DEFAULTS $n ↦ {value:"b",image:"d"}']), "a: b");
  // A version that the final one reads constructs the node too.
  assert.match(defaults(['%const $DEFAULTS $n ↦ {_White_Space, value:"b",image:"d"}', "%redefine-const $DEFAULTS $n ↦ {*$DEFAULTS($n)}"]), /^load: .*engine key _White_Space/);
});

test("a key set read in recognition takes the exact value of its constant", () => {
  const tags = (/** @type {string[]} */ definitions) => published([...definitions, "%const $OUTPUTS {}", '%rule text $x:t → {value:"v",image:"d"}',
    "  %conditions $x.flags ∩ $M = {}", "  %emit", '%rule t "a" → {K}'], ["a"]);
  assert.equal(tags(["%const $M {}"]), "a: v");
  assert.equal(tags(['%const $M {K:"x",¬K}']), "a: v");
  assert.equal(tags(["%const $M {K}"]), "a: reject");
  assert.match(tags(['%const $A "x"', "%const $M $A"]), /^load: (?!.*cannot yet)/);
});

/**
 * The outcome of each run of one pipeline, in order: the values that the
 * last stage publishes with their other keys, "accept", "reject", the
 * kind and message of another failed parse, or the load error. A run is a
 * caller token with its text as its value and the given keys, or literal
 * text where the keys are null, with the given features on.
 * @param {string[]} lines
 * @param {[string, object | null, string[]?][]} list
 */
function invocations(lines, list) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence([...HEAD, ...lines]) }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return list.map(([text, props, features]) => {
    const result = pipeline.parse(text, { ...(props ? { tokens: [{ text, span: [0, 1], source: [0, 1], props: { value: text, ...props } }] } : {}), ...(features ? { features } : {}) });
    if (!result.ok) return result.error.kind === "rejected" ? "reject" : `${result.error.kind}: ${result.error.message}`;
    const out = (result.stages.at(-1).output ?? []).map((/** @type {any} */ token) =>
      [token.props.value("value"), ...[...token.props.keys()].filter(key => key !== "value" && key !== "image")].join("+"));
    return out.length ? out.join(",") : "accept";
  }).join(" | ");
}

test("a proof that reads $INPUTS waits for the invocation, and a closed one fails at load", () => {
  const JOIN = "%const $DEFAULTS $n ↦ {value:$n.children!'value.join(), image:$n.children!'image.join()}";
  for (const X of ["$INPUTS ∩ {K}", "{K} ∩ $INPUTS"]) {
    const early = [JOIN, "%const $OUTPUTS {}", `%const $P ((${X}).has(K) ? {value:"stored"} | {})`, "%rule r _ → {*$P}", "%rule text $r:r → {value:$r'value,image:\"d\"}"];
    // An early read needs the certificate, which the caller K breaks.
    assert.match(invocations([...early, '  %conditions $r\'value = "yes"', "  %emit"], [["yes", {}], ["yes", { K: true }], ["yes", {}]]),
      /^yes \| grammar: p\.md:9:17: the read of the value of \$r in recognition has no proof that the value equals the join of its input: .* \| yes$/, X);
    // A late read needs no certificate.
    assert.equal(invocations([...early, "  %emit"], [["yes", {}], ["yes", { K: true }]]), "yes | stored", X);
    // A recognizer read of a list that waits takes its exact value.
    assert.equal(invocations([`%const $L ((${X}).has(K) ? ["yes"] | ["no"])`, "%rule text $x:_", "  %conditions $x'value ∈ $L"],
      [["yes", {}], ["no", {}], ["yes", { K: true }], ["no", { K: true }]]), "reject | accept | accept | reject", X);
  }
  // A difference of $INPUTS views. Literal text has its own registry.
  const writer = (/** @type {string} */ test) => ["%const $DEFAULTS $n ↦ {value:$n.children!'value.join(), image:\"d\"}", "%const $OUTPUTS {}",
    `%const $P ((${test}).has(Word) ? {value:"stored"} | {})`, "%rule r _ → {*$P}", "%rule text $r:r → {value:$r'value,image:\"d\"}", '  %conditions $r\'value = "y"', "  %emit"];
  assert.match(invocations(writer("$INPUTS.flags ∖ $INPUTS.classes"), [["y", {}], ["y", { Word: true }], ["y", null]]), /^y \| grammar: .*has no proof.* \| y$/);
  assert.equal(invocations(writer("$INPUTS.classes ∖ $INPUTS.flags"), [["y", {}], ["y", { Word: true }], ["y", null]]), "y | y | y");
  // A gated writer of the defaults waits for the gate.
  const gated = ["%features f", "%const $DEFAULTS $n ↦ {f? value:$n.children!'value.join(), image:$n.children!'image.join()}", '%rule r "a" "b"', "%rule text $r:r",
    '  %conditions $r\'value = "ab"'];
  assert.equal(outcomes({ "p.md": fence([...HEAD, ...gated]) }, "p.md", ["ab"], () => ({})), "ab: accept");
  assert.match(outcomes({ "p.md": fence([...HEAD, ...gated]) }, "p.md", ["ab"], () => ({ withoutFeatures: ["f"] })), /^ab: grammar: .*has no proof/);
});

test("each consumer of a constant that reads $INPUTS or a gate decides at the invocation", () => {
  for (const [column, M, pair] of /** @type {[string, string, [string, object, string[]][]][]} */ ([
    ["input", "%const $M ($INPUTS ∩ {K})", [["yes", {}, []], ["yes", { K: true }, []]]],
    ["gate", "%const $M {f? K}", [["yes", {}, []], ["yes", {}, ["f"]]]],
  ])) {
    // Each plan serves again in the opposite order.
    const both = [...pair, ...[...pair].reverse()];
    assert.equal(invocations([M, '%const $L ($M.has(K) ? ["yes"] | ["no"])', "%rule text $x:_", "  %conditions $x'value ∈ $L"], both), "reject | accept | accept | reject", column);
    assert.match(invocations([M, "%const $DEFAULTS $n ↦ {value:$n.children!'value.join(), image:$n.children!'image.join()}", "%const $OUTPUTS {}",
      '%const $P ($M.has(K) ? {value:"stored"} | {})', "%rule r _ → {*$P}", "%rule text $r:r", '  %conditions $r\'value = "yes"'], both),
      /^accept \| grammar: .*has no proof.* \| grammar: .*has no proof.* \| accept$/, column);
    assert.equal(invocations([M, "%const $OUTPUTS $M", '%rule text $x:_ → {K, value:"v", image:"d"}', "  %emit"], both), "v | v+K | v+K | v", column);
    assert.equal(invocations([M, '%const $D ($M.has(K) ? "" | ":")', "%rule text $x:_", "  %conditions \"yes\" ∈ $x'value.split($D)"], both),
      "accept | grammar: p.md:7:38: a split delimiter cannot be empty | grammar: p.md:7:38: a split delimiter cannot be empty | accept", column);
    const decision = [M, "%features g", "  %conditions $M.has(K)", "%const $OUTPUTS {}", '%rule text $x:_ → {value:"v", g? value:"w", image:"d"}', "  %emit"];
    // A feature decision reads the input of its invocation, and no gate of
    // its own stage.
    if (column === "input") assert.equal(invocations(decision, both), "v | w | w | v");
    else assert.match(invocations(decision, both), /^load: p\.md:6:15: a %features condition cannot read the gate f of its own stage, which \$M reads/);
  }
  // A key of a first-stage token is absent or bare, so its read is a truth.
  assert.match(invocations(["%const $OUTPUTS {}", '%rule text $t:_ → {value:$t\'Extra ++ "", image:"d"}', "  %emit"], [["a", {}]]), /^load: .*an operand of concatenation is of type truth/);
  assert.equal(invocations(["%features on", "  %conditions $INPUTS.has(Extra)", "%const $OUTPUTS {}", '%rule text $x:_ → {value:"v", on? value:"w", image:"d"}', "  %emit"],
    [["a", null], ["a", {}], ["a", { Extra: true }]]), "v | v | w");
  // A tag term that reads $INPUTS takes its exact value in each invocation.
  assert.equal(invocations(["%const $B ($INPUTS ∩ {X})", "%rule text A<$B>"], [["a", { A: true, X: true }], ["a", { A: true }]]), "accept | accept");
});

test("a classifier reference needs a possible supplier of its receiver, over every version that the receiver reads", () => {
  const publish = (/** @type {string} */ table) => ["%const $OUTPUTS {}", `%rule text $x:_ → {value:(${table}.classify($x'value)'K ? "yes" | "no"), image:"d"}`, "  %emit"];
  const history = ['%const $T {Gone:"a"}', "%redefine-const $T {K:{Gone}}"];
  // A historical version supplies Gone, through an alias, a call, a splat
  // in a function and a conditional of the actual too.
  for (const [table, extra] of [["$T", []], ["$X", ["%const $X $T"]], ["$ID($T)", ["%const $ID $n ↦ $n"]], ["$W($T)", ["%const $W $n ↦ {*$n}"]],
    ["$C($T)", ["%const $C $n ↦ (1 = 1 ? $n | {})"]]]) {
    assert.equal(invocations([...history, ...extra, ...publish(table)], [["a", {}]]), "no", table);
  }
  // A fresh literal declares only its own keys.
  assert.match(invocations(publish("{K:{Gone}}"), [["a", {}]]), /^load: .*(Gone has no supplier|unknown class Gone)/);
  // A historical payload of a property supplies, and a sibling key does not.
  assert.equal(invocations(['%const $BOX {t:{Gone:"a"}}', "%redefine-const $BOX {t:{K:{Gone}}}", ...publish("$BOX't")], [["a", {}]]), "no");
  assert.match(invocations(['%const $BOX {u:{Gone:"a"}}', "%redefine-const $BOX {t:{K:{Gone}}}", ...publish("$BOX't")], [["a", {}]]), /^load: .*Gone has no supplier in the classifier \$BOX't/);
  // A list union and a classification supply their element and table keys.
  for (const table of ["{*[{Old}].union, ¬Old, F:{Old}}", '{*{Old:"a"}.classify("a"), ¬Old, F:{Old}}']) {
    assert.equal(invocations([`%const $T ${table}`, "%const $OUTPUTS {}", '%rule text $x:_ → {value:($T.classify("a")\'F ? "y" | "n"), image:"d"}', "  %emit"], [["a", {}]]), "n", table);
  }
  // A name inside a reference payload declares nothing, and every route to
  // a missing name fails.
  assert.match(invocations(["%const $R {Absent}", "%const $T {K:$R}", ...publish("$T")], [["a", {}]]), /^load: .*Absent has no supplier/);
  for (const [table, extra] of [["$U", ["%const $U {K:{Never}}"]], ["{*$U}", ["%const $U {K:{Never}}"]], ["{$U'K}", ["%const $U {K:{Never}}"]],
    ["$I({K:{Never}})", ["%const $I $n ↦ $n"]], ["$MK({Never})", ["%const $MK $q ↦ {K:$q}"]]]) {
    assert.match(invocations([...extra, ...publish(table)], [["a", {}]]), /^load: .*Never has no supplier/, table);
  }
  assert.match(invocations(["%const $T {K:{Never},*({} ∖ {Never})}", "%rule text $x:_", "  %conditions ¬$T.classify($x'value)'K"], [["a", {}]]), /^load: .*Never has no supplier/);
  // An input class has a possible supplier, and a deletion removes it
  // before the check of the effective table.
  assert.equal(invocations(["%const $OUTPUTS {}", '%const $T {*($INPUTS ∩ {K}), ¬K, F:{K}, G:"s"}',
    '%rule text $x:_ → {value:($T.classify("s")\'G ? "G" | "-") ++ ($T.classify("s")\'F ? "F" | "-"), image:"d"}', "  %emit"], [["s", {}], ["s", { K: true }]]), "G- | G-");
});

test("a classifier table that reads $INPUTS or a gate is checked at the invocation, and one that a parse gives is refused", () => {
  // The caller K installs a bare class.
  assert.match(invocations(["%const $M ($INPUTS ∩ {K})", "%const $OUTPUTS {}", "%const $T {*$M, F:{K}}", '%rule text $x:_ → {value:($T.classify("s")\'F ? "y" | "n"), image:"d"}', "  %emit"],
    [["yes", {}], ["yes", { K: true }], ["yes", { K: true }], ["yes", {}]]), /^n \| grammar: .*the class K .*has no value.* \| grammar: .*the class K .*has no value.* \| n$/);
  // A gated reference needs its supplier where the gate keeps it.
  assert.match(invocations(["%const $OUTPUTS {}", "%const $T {f? K:{Never}}", '%rule text "s" → {value:($T.classify("s")\'K ? "y" | "n"), image:"d"}', "  %emit"],
    [["s", null], ["s", null, ["f"]], ["s", null]]), /^n \| grammar: .*Never has no supplier.* \| n$/);
  // A table from a parse occurrence, or from a function of one.
  for (const lines of [
    ["%const $OUTPUTS {}", "%rule r $t:_ → {x:{K:{Never}}}", '%rule text $a:r → {value:($a\'x.classify("a")\'K ? "yes" | "no"),image:"display"}', "  %emit"],
    ["%const $OUTPUTS {}", "%rule r $t:_ → {x:{K:$t'value}}", '%rule text $a:r → {value:($a\'x.classify("a")\'K ? "yes" | "no"),image:"display"}', "  %emit"],
    ["%rule r $t:_ → {x:{K:\"a\"}}", "%rule text $a:r", '  %conditions $a\'x.classify("a")\'K'],
    ["%const $OUTPUTS {}", "%const $F $n ↦ $n'x", "%rule r $t:_ → {x:{K:\"a\"}}", '%rule text $a:r → {value:($F($a).classify("a")\'K ? "yes" | "no"),image:"d"}', "  %emit"],
  ]) {
    assert.match(invocations(lines, [["a", {}]]), /^load: .*the format 50 loader cannot yet classify by a table that a parse occurrence gives/, lines.join(" "));
  }
});

test("an engine membership on a node needs evidence, key by key, from a node or an input token", () => {
  const MASK = "%const $OUTPUTS {K, _White_Space}";
  const B = '%const $B {_White_Space, value:"stored", image:"d"}';
  const K = { K: true }, KW = { K: true, _White_Space: true };
  // A literal name that wins gives no evidence: through the defaults, an
  // alias, a call or a true conditional. A body filter does not change that.
  for (const defaults of ["$B", "$F($n)", "(1 = 1 ? $B | {})"]) {
    assert.match(invocations([MASK, B, "%const $F $n ↦ $B", `%const $DEFAULTS $n ↦ ${defaults}`, '%rule text "a"', "  %emit"], [["a", K]]),
      /^load: .*cannot supply stored engine memberships/, defaults);
  }
  assert.match(invocations([MASK, B, "%const $DEFAULTS $n ↦ $B", "%rule text _<_White_Space>", "  %emit"], [["a", KW]]), /^load: .*cannot supply stored engine memberships/);
  assert.equal(invocations([MASK, B, '%rule text "a" → {value:"v", image:"d"}', "  %emit"], [["a", K]]), "v");
  assert.equal(invocations([MASK, B, "%const $DEFAULTS $n ↦ $B", '%rule text "a" → {¬_White_Space}', "  %emit"], [["a", K]]), "stored");
  // A selection, a deletion and an intersection keep only what the node gives.
  const term = (/** @type {string} */ entry) => [MASK, `%rule text $a:_ → {${entry}, value:"stored", image:"d"}`, "  %emit"];
  assert.equal(invocations(term("*$INPUTS.select({K})"), [["a", K]]), "stored+K");
  assert.equal(invocations(["%const $B {_White_Space, ¬_White_Space}", ...term("*$B")], [["a", K]]), "stored");
  assert.equal(invocations(term("*$a.select({_White_Space})"), [["a", K], ["a", KW]]), "stored | stored+_White_Space");
  assert.equal(invocations(term("*($a.keys ∩ $INPUTS)"), [["a", K], ["a", KW]]), "stored+K | stored+K+_White_Space");
  // A union with $INPUTS installs a permission alone, at the invocation.
  assert.match(invocations(term("*($a.keys ∪ $INPUTS)"), [["a", K], ["a", KW]]), /^grammar: .*cannot supply stored engine memberships \| grammar: /);
  // Evidence for one key does not justify another.
  assert.match(invocations([MASK, '%rule text $a:_ → {*({_White_Space} ∪ $a.select({K})), value:"v", image:"d"}', "  %emit"], [["a", KW]]), /^load: .*cannot supply/);
  assert.equal(invocations([MASK, '%rule text $a:_ → {*({_White_Space} ∩ $a.keys), value:"v", image:"d"}', "  %emit"], [["a", KW], ["a", K]]), "v+_White_Space | v");
  // A membership that a constant selects with the input waits for it.
  for (const [M, pair] of /** @type {[string, [string, object, string[]][]][]} */ ([["%const $M ($INPUTS ∩ {K})", [["a", {}, []], ["a", K, []]]], ["%const $M {f? K}", [["a", {}, []], ["a", {}, ["f"]]]]])) {
    assert.match(invocations([M, MASK, "%const $P ($M.has(K) ? {_White_Space} | {})", '%const $B {*$P, value:"stored", image:"d"}', "%const $DEFAULTS $n ↦ $B", '%rule text "a"', "  %emit"], pair),
      /^a \| grammar: .*cannot supply stored engine memberships/, M);
  }
});

test("nested evidence ends at the stage boundary", () => {
  const nested = (/** @type {string} */ x, /** @type {string} */ item) => ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {x}", "%rule text {letter}",
    `%rule letter $c:_ → {value:$c'value, image:$c'image, x:${x}}`, "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {_White_Space}", "%rule text {item}", item, "  %emit"];
  const run = (/** @type {string[]} */ lines) => outcomes({ "p.md": fence(lines) }, "p.md", ["a"], text => ({ tokens: [{ text, span: [0, 1], source: [0, 1], props: { K: true, _White_Space: true } }] }));
  const install = '%rule item $t:_ → {$t.has-value(x)? *$t\'x, value:"v", image:"i"}';
  // A payload that reads $INPUTS waits for the invocation. One that reads
  // only a parse occurrence fails at load (docs/engine.md, "Static
  // evaluation").
  assert.match(run(nested("{*$INPUTS}", install)), /^a: grammar: .*cannot supply stored engine memberships/);
  assert.match(run(nested("$c.select({_White_Space})", install)), /^load: p\.md:12:20: .*cannot supply stored engine memberships/);
  assert.equal(run(nested("{*$INPUTS}", '%rule item $t:_ → {value:"v", image:"i"}')), "a: accept");
  // Within its stage a stored membership of a node keeps its evidence.
  assert.doesNotThrow(() => loaders.loadPipelineSources({ "p.md": fence([...HEAD, "%rule text {v}", "%rule w $c:A → {x: $c.select({_Script_Latin})}", "%rule v $a:w → {*$a'x}", "%emit"]) }, "p.md"));
});

/**
 * The outcome of a pipeline on each text of caller tokens, one per letter,
 * each with its letter as its value: "accept", "reject", "split error" for
 * the error of an empty split delimiter, another failure, or the load error.
 * @param {string[]} lines
 * @param {string[]} texts
 */
function letters(lines, texts) {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence([...HEAD, ...lines]) }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return texts.map(text => {
    const tokens = [...text].map((letter, index) => ({ text: letter, span: [index, index + 1], source: [index, index + 1], props: { value: letter } }));
    const result = pipeline.parse(text, { tokens });
    if (result.ok) return "accept";
    if (result.error.kind === "rejected") return "reject";
    return /empty delimiter|delimiter cannot be empty/.test(result.error.message) ? "split error" : `${result.error.kind}: ${result.error.message}`;
  }).join(" | ");
}

test("a fold keeps the order of evaluation: a reached part that can fail stays before a decisive constant", () => {
  const head = ['%const $E ""', '%const $S "s"'];
  const P = '(($x\'value = "a") ∧ ("a" ∈ "a".split($E ++ $E)))', T = '($S = "s")', F = '($S = "x")';
  for (const [condition, want] of [[P, "split error | reject"], [`${P} ∨ ${T}`, "split error | accept"], [`${T} ∨ ${P}`, "accept | accept"],
    [`${P} ∧ ${F}`, "split error | reject"], [`${F} ∧ ${P}`, "reject | reject"], [`${P} ⟹ ${T}`, "split error | accept"]]) {
    assert.equal(letters([...head, "%rule text $x:_", `  %conditions ${condition}`], ["a", "b"]), want, condition);
  }
  // A closed false clause prunes at prediction, before P binds.
  for (const clauses of [`${P}, ${F}`, `${F}, ${P}`]) assert.equal(letters([...head, "%rule text $x:_", `  %conditions ${clauses}`], ["a", "b"]), "reject | reject", clauses);
  // A guard keeps its failure for the demand of its entry, and a disabled
  // gate before it skips it.
  assert.equal(letters([...head, "%const $OUTPUTS {K}", `%rule text $x:_ → {${P}? K, value:"v", image:"d"}`, "  %emit"], ["a", "b"]), "split error | accept");
  assert.equal(letters([...head, "%const $OUTPUTS {K}", `%rule text $x:_ → {g? ${P}? K, value:"v", image:"d"}`, "  %emit"], ["a", "b"]), "accept | accept");
});

test("a clause runs at its first ready step, and written order breaks a tie", () => {
  // The second clause reads only w, so it runs as soon as w binds.
  for (const first of ['$x\'value = "q"', "$x'Nope"]) {
    assert.equal(letters(['%const $E ""', "%rule text $w:_ $x:_", `  %conditions ${first}, "a" ∈ $w'value.split($E ++ $E)`], ["ab", "a"]), "split error | split error", first);
  }
  const head = ['%const $E ""', '%const $S "s"'];
  assert.equal(letters([...head, '%rule text "a"', '  %conditions "a" ∈ "a".split($E ++ $E), ($S = "x")'], ["a"]), "split error");
  assert.equal(letters([...head, '%rule text "a"', '  %conditions ($S = "x"), "a" ∈ "a".split($E ++ $E)'], ["a"]), "reject");
  // A call that a short circuit skips does not run.
  assert.equal(letters(['%const $F $d ↦ "a".split($d)', '%rule text "a"', '  %conditions "a" ∈ $F("")'], ["a"]), "split error");
  assert.equal(letters(['%const $F $d ↦ "a".split($d)', '%rule text "a"', '  %conditions ("x" = "x") ∨ ("a" ∈ $F(""))'], ["a"]), "accept");
  // A reached map reports the error of a later item, and a direct
  // existential stops at its first true item.
  assert.equal(letters([...head, "%rule text $x:_", '  %conditions ["b", "a"]!($v ↦ ($v = "b") ∨ ("a" ∈ $v.split($E ++ $E))).any($t ↦ $t)'], ["a"]), "split error");
  assert.equal(letters([...head, "%rule text $x:_", '  %conditions ["b", "a"].any($v ↦ ($v = "b") ∨ ("a" ∈ $v.split($E ++ $E)))'], ["a"]), "accept");
});

test("a run of the oracle carries an evidence bit on each engine entry and fails at a node that receives one without it", async () => {
  const { hooks } = await import("../src/testing.js");
  const { withOracle, oracleProblems } = await import("./oracle.js");
  /** @param {string[]} lines @param {object} props */
  const oracleRun = (lines, props) => {
    // The fixture skips the check of the loader, so that the oracle judges
    // the installation that the parse runs.
    hooks.skipInstallations50 = true;
    try {
      const pipeline = loaders.loadPipelineSources({ "p.md": fence(lines) }, "p.md");
      const { value, checks } = withOracle(() => pipeline.parse("a", { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props }] }));
      return { ok: value.ok, problems: oracleProblems(checks) };
    } finally {
      hooks.skipInstallations50 = false;
    }
  };
  const term = (/** @type {string} */ entry) => [...HEAD, "%const $OUTPUTS {}", `%rule text $a:_ → {${entry}, value:"v", image:"d"}`, "  %emit"];
  const K = { K: true }, KW = { K: true, _White_Space: true };
  // A permission alone installs a membership without evidence, even where
  // the mask hides it.
  const union = oracleRun(term("*($a.keys ∪ $INPUTS)"), K);
  assert.equal(union.ok, true);
  assert.match(union.problems.join("\n"), /evidence of text: the node receives the engine membership _\w+(, and \d+ more)? without evidence/);
  // An intersection with the input and a selection of the node keep the
  // evidence of the node, and a deleted entry installs nothing.
  for (const [lines, props] of /** @type {[string[], object][]} */ ([[term("*($a.keys ∩ $INPUTS)"), K], [term("*($a.keys ∩ $INPUTS)"), KW],
    [term("*$a.select({_White_Space})"), KW], [term("*$a"), KW],
    [[...HEAD, "%const $OUTPUTS {}", '%const $B {_White_Space, value:"stored", image:"d"}', "%const $DEFAULTS $n ↦ $B", '%rule text "a" → {¬_White_Space}', "  %emit"], K]])) {
    assert.deepEqual(oracleRun(lines, props).problems, [], lines.join(" / "));
  }
  // Nested evidence ends at the stage boundary.
  const nested = ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {x}", "%rule text {letter}",
    "%rule letter $c:_ → {value:$c'value, image:$c'image, x:$c.select({_White_Space})}", "  %emit", "%stage two", "%ambiguity-resolution greedy",
    "%const $OUTPUTS {_White_Space}", "%rule text {item}", '%rule item $t:_ → {$t.has-value(x)? *$t\'x, value:"v", image:"i"}', "  %emit"];
  assert.match(oracleRun(nested, KW).problems.join("\n"), /the two stage, evidence of item: the node receives the engine membership _White_Space without evidence/);
});

test("a stored number stays within 0 through 255, and an input that every token carries needs no presence test", () => {
  const head = ["%const $OUTPUTS {}"];
  // A recursive step that adds 1 passes 255 at its writer, and a cap
  // bounds it. The interval is the least one, so a cap far above the first
  // values holds too.
  assert.match(single([...head, '%rule c "a" → {n: 1} | $p:c "a" → {n: $p\'n + 1}', "%rule text $x:c", "  %conditions $x'n = 2"], ["aa"]),
    /^load: p\.md:5:36: the stored number n can pass 255/);
  assert.doesNotMatch(single([...head, '%rule c "a" → {n: 1} | $p:c "a" → {n: ($p\'n + 1).at-most(10)}', "%rule text $x:c", "  %conditions $x'n = 2"], ["aa"]),
    /stored number/);
  assert.equal(letters([...head, '%rule c "a" → {n: 0} | $p:c "a" → {n: ($p\'n + 1).at-most(200)}', "%rule text $x:c"], ["aa"]), "accept");
  // A chain of copies that a rule written before it joins late adds no bound.
  const chain = ['%rule top "z" → {n: 1} | $x:c20 → {n: $x\'n}', ...Array.from({ length: 19 }, (_, at) => `%rule c${20 - at} $x:c${19 - at} → {n: $x'n}`), '%rule c1 "a" → {n: 5}'];
  assert.equal(single([...head, ...chain, "%rule text $y:top"], ["a", "z"]), "a: accept | z: accept");
  assert.match(single([...head, '%rule c "a" → {n: 200}', "%rule d $x:c → {n: $x'n + 100}", "%rule text $y:d"], ["a"]), /^load: p\.md:6:17: the stored number n can pass 255/);
  // Alternatives and chains of rules settle without a false bound.
  assert.equal(letters([...head, '%rule c "a" → {n: 1} | "b" → {n: 2}', "%rule text $x:c $y:c", "  %conditions $x'n = 1"], ["ab"]), "accept");
  // Every token of the first stage carries x, so the next stage reads it
  // without a presence test, and its number keeps its interval.
  const two = ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {x, n}", "%rule text {letter}", "%rule letter $c:_ → {value:$c'value, image:$c'image, x:\"s\", n: 1}", "  %emit",
    "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {m}", "%rule text {item}", '%rule item $t:_ → {value:$t\'x, image:"i", m: $t\'n + 1}', "  %emit"];
  assert.equal(outcomes({ "p.md": fence(two) }, "p.md", ["ab"], () => ({})), "ab: accept");
});

test("each pass of the rule bags reads only the nodes that exist", () => {
  const head = ["%const $OUTPUTS {}"];
  // A rule that reads a rule written after it, a recursive alternative
  // written first, and a chain of rules in reverse order each read the
  // payload of a real node, never the empty bag of a rule with no node yet.
  for (const lines of [
    ["%rule top $x:c1 → {n: $x'n}", '%rule c1 "a" → {n: "s"}', "%rule text $y:top", '  %conditions $y\'n = "s"'],
    ['%rule c $p:c "a" → {n: $p\'n} | "a" → {n: "s"}', "%rule text $x:c", '  %conditions $x\'n = "s"'],
    ["%rule top $x:c3 → {n: $x'n}", "%rule c3 $x:c2 → {n: $x'n}", "%rule c2 $x:c1 → {n: $x'n}", '%rule c1 "a" → {n: "s"}', "%rule text $y:top", '  %conditions $y\'n = "s"'],
  ]) assert.equal(single([...head, ...lines], ["a", "b"]), "a: accept | b: reject", lines.join(" / "));
  // A real node of another type still fails the comparison.
  assert.match(single([...head, '%rule top "z" → {n: "s"} | $x:c2 → {n: $x\'n}', "%rule c2 $x:c1 → {n: $x'n}", '%rule c1 "a" → {n: ["l"]}', "%rule text $y:top", '  %conditions $y\'n = "s"'], ["a"]),
    /^load: p\.md:\d+:\d+: = requires comparable operands of one type/);
});

test("a proof past a work limit of the loader is a precise refusal that names the count and the limit", async () => {
  const { hooks } = await import("../src/testing.js");
  const { isRefusal } = await import("../src/format50/refusals.js");
  /** @param {object} limits @param {string[]} lines */
  const load = (limits, lines) => {
    hooks.limits50 = limits;
    try {
      loaders.loadPipelineSources({ "p.md": fence([...HEAD, "%const $OUTPUTS {}", ...lines]) }, "p.md");
      return { refused: false, message: "load ok" };
    } catch (error) {
      return { refused: isRefusal(error), message: /** @type {Error} */ (error).message };
    } finally {
      hooks.limits50 = null;
    }
  };
  const recursive = ['%rule c "a" → {n: 0} | $p:c "a" → {n: ($p\'n + 1).at-most(10)}', "%rule text $x:c"];
  const templates = ['%rule text f("a") | f("b")', "%rule f(@V) @V"];
  // Each limit gives the same marked refusal on every load, never a
  // grammar error. The same grammars load within the limits of the library.
  for (const [limits, lines, message] of /** @type {[object, string[], RegExp][]} */ ([
    [{ steps: 5 }, recursive, /stops the static evaluation of the stage at step 6, past its limit of 5 steps/],
    [{ passes: 2 }, recursive, /stops the fixed point of the rule bags of the stage at pass 2, at its limit of 2 passes/],
    [{ instances: 1 }, templates, /stops the discovery of template instances at instance 2, past its limit of 1 instances/],
  ])) {
    const first = load(limits, lines), second = load(limits, lines);
    assert.deepEqual(first, second);
    assert.equal(first.refused, true, first.message);
    assert.match(first.message, message);
    assert.deepEqual(load({}, lines), { refused: false, message: "load ok" });
  }
});

test("the plan of an invocation keeps each condition that the bridge folds to a constant", () => {
  // $OUTPUTS reads $INPUTS, so the stage folds its plan for each invocation.
  // A structural test against the empty pattern is a constant condition.
  const lines = (/** @type {string} */ op) => ["%const $OUTPUTS {*$INPUTS}", "%rule text $x:_", `  %conditions ($ ${op} ∅)`];
  assert.equal(single(lines("≅"), ["a"]), "a: reject");
  assert.equal(single(lines("≇"), ["a"]), "a: accept");
});

test("a list union keeps the name class of its elements, also where the list has no known items", () => {
  // The flags of an optional capture never hold value or image, so their
  // union beside the defaults gives the node no bare string key.
  const files = { "p.md": fence([...HEAD, "%const $DEFAULTS $node ↦ {value: $node.children!'value.join(), image: $node.children!'image.join()}",
    "%const $OUTPUTS {*$INPUTS, A, B}", "%rule text → {($b)? *$b!.flags.union}", "  | A [$b:B]"]) };
  const tokens = (/** @type {string} */ text) => ({ tokens: [...text].map((letter, index) => ({ text: letter, span: [index, index + 1], source: [index, index + 1], props: { [letter.toUpperCase()]: true } })) });
  assert.equal(outcomes(files, "p.md", ["a", "ab"], tokens), "a: accept | ab: accept");
});

test("each stage reads its own classifiers, also where a later section of the document extends an earlier stage", () => {
  // The document holds both stages, so the second stage lowers the rule of
  // the first too. It builds no table for the classifier of the first.
  const files = { "p.md": fence(["%stage first", "%ambiguity-resolution greedy", "%const $OUTPUTS {A, X, Z}", '%rule text ^$w:"a" → {*$LEX.classify($w.source-text), *$K}', "  %emit",
    "%stage second", "%ambiguity-resolution greedy", "%rule text X", "%extend-stage first", "%const $K {Z}", '%const $LEX {A: "a", X: {A}}']) };
  assert.equal(outcomes(files, "p.md", ["a"], () => ({})), "a: accept");
});

test("a set operation over a template parameter leaves its keys to each instance", () => {
  // The parameter can stand for any value, so the difference holds keys
  // that the loader cannot tell. A splat of them gives the strings of the
  // node no bare state at the definition.
  const lines = ["%const $DEFAULTS $node ↦ {value: $node.children!'value.join(), image: $node.children!'image.join()}", "%const $OUTPUTS {*$INPUTS, X}",
    "%rule unused(@X) → {*(@X ∖ {_General_Category_Uppercase_Letter})}", "  | $x:@X", '%rule text "a"'];
  assert.equal(single(lines, ["a"]), "a: accept");
});
