// The cases of reached checks in format 50: each input with the outcome
// that the load rules and the reached checks give it (docs/engine.md,
// "Load rules" and "Reached errors"). One test stands for each group of
// inputs.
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

test("a split delimiter is checked where the split runs, so an uncalled template loads", () => {
  const TEMPLATE = ["%rule f(@P) @P", '  %conditions "a" ∈ "a".split($E)', '%rule text "a"'];
  // An uncalled template never runs its split.
  assert.equal(single(['%const $E "x".ngrams(3).join()', ...TEMPLATE], ["a"]), "a: accept", "n-grams joined, in an uncalled template");
  assert.equal(single(['%const $E (1 = 1 ? "" | $D)', '%const $D ["q"].join("")', ...TEMPLATE], ["a"]), "a: accept", "a closed conditional");
  assert.equal(single(['%const $E ""', "%rule f(@P) @P", '  %conditions "a" ∈ "a".split(($E))', '%rule text "a"'], ["a"]), "a: accept", "a grouped constant");
  // A rule that the parse reaches fails at its split.
  assert.equal(single(['%const $E "x".ngrams(3).join()', '%rule text "a"', '  %conditions "a" ∈ "a".split($E)'], ["a"]), "a: grammar: p.md:6:24: split has an empty delimiter", "the same on the rule");
  assert.equal(single(['%const $E (1 = 1 ? "" | $D)', '%const $D ["q"].join("")', '%rule text "a"', '  %conditions "a" ∈ "a".split($E)'], ["a"]),
    "a: grammar: p.md:7:24: split has an empty delimiter", "a closed conditional on the rule");
  assert.equal(single(['%const $E ""', '%rule text "a"', '  %conditions "a" ∈ "a".split(($E))'], ["a"]), "a: grammar: p.md:6:24: split has an empty delimiter", "a grouped constant on the rule");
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

test("an operation checks the actual types of a key on the route that the parse takes", () => {
  /** @param {string} value @param {string} [other] */
  const extended = (value, other = '["bad"]') => ["%const $OUTPUTS {}", '%rule r "a" → {k:"ok"}', `%extend-rule r "b" → {k:${other}}`,
    `%rule text $x:r → {value:${value},image:"display"}`, "  %emit"];
  // The route of b gives a list, which fails where the parse reads it.
  assert.equal(published(extended('($x\'k = "ok" ? "yes" | "no")'), ["a", "b"]), "a: yes | b: grammar: p.md:7:32: = requires comparable operands of one type");
  assert.equal(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"ok"}', '%extend-rule r "b" → {k:["bad"]}', "%rule text $x:r", '  %conditions $x\'k = "ok"'], ["a", "b"]),
    "a:  | b: grammar: p.md:8:20: = requires comparable operands of one type");
  assert.equal(published(extended("$x'k"), ["a", "b"]), "a: ok | b: grammar: p.md:7:20: a value or image needs a string");
  assert.equal(published(extended('$x\'k ++ ""'), ["a", "b"]), "a: ok | b: grammar: p.md:7:28: an operand of concatenation is of type list");
  assert.equal(published(extended('($x\'k = "ok" ? "yes" | "no")', '"stored"'), ["a", "b"]), "a: yes | b: no");
  assert.equal(published(extended("$x'k", '"stored"'), ["a", "b"]), "a: ok | b: stored");
  // A test of one key guards the read of another only where it holds.
  assert.equal(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"ok",S} | "b" → {k:["bad"]}', '%rule text $x:r → {value:($x\'S ? $x\'k ++ "" | "n"),image:"d"}', "  %emit"], ["a", "b"]),
    "a: ok | b: n");
  assert.equal(published(["%const $OUTPUTS {}", '%rule r "a" → {k:"ok"} | "b" → {k:["bad"],S}', '%rule text $x:r → {value:($x\'S ? $x\'k ++ "" | "n"),image:"d"}', "  %emit"], ["a", "b"]),
    "a: n | b: grammar: p.md:6:36: an operand of concatenation is of type list");
  // Two reads of one node, and one key with itself, compare the payloads of
  // one proof, which have one type. Two nodes can give unlike types.
  for (const condition of ["$x'k = $x'm", "$x'k = $x'k"]) {
    assert.equal(letters(["%const $OUTPUTS {}", '%rule r "a" → {k:"s",m:"t"} | "b" → {k:1,m:2}', "%rule text $x:r", `  %conditions ${condition}`], ["a", "b"]),
      condition === "$x'k = $x'k" ? "accept | accept" : "reject | reject", condition);
  }
  assert.equal(letters(["%const $OUTPUTS {}", '%rule r "a" → {k:"s",m:"t"} | "b" → {k:1,m:2}', "%rule text $x:r $y:r", "  %conditions $x'k = $y'm"], ["aa", "ab", "bb"]),
    "reject | grammar: p.md:7:20: = requires comparable operands of one type | reject");
  // A replaced definition leaves no route, and the replacement supplies k.
  assert.equal(published(['%const $DEFAULTS $n ↦ {value:"a",image:"a"}', "%const $OUTPUTS {memo}", '%rule r "a" → {k:"z"}', '%redefine-rule r "a" → {k:["z"]}',
    "%rule text $x:r → {memo:$x'k ++ \"\"}", "  %emit"], ["a"]), "a: grammar: p.md:8:27: an operand of concatenation is of type list");
  // A function keeps its bound argument.
  assert.equal(published(["%const $MAKE $q ↦ {k:$q}", '%const $B $MAKE("stored")', "%const $OUTPUTS {}", '%rule text "a" → {value:$B\'k, image:"display"}', "  %emit"], ["a"]), "a: stored");
});

test("a closed conditional evaluates only the branch that its test selects", () => {
  const read = (/** @type {string} */ constant) => ["%const $OUTPUTS {}", constant, '%rule text "a" → {value:$C\'k ++ "", image:"d"}', "  %emit"];
  assert.equal(published(read('%const $C (1 = 1 ? {k:"s"} | {k:["l"]})'), ["a"]), "a: s");
  assert.equal(published(read('%const $C (1 = 1 ? {k:"s"} | 3)'), ["a"]), "a: s");
  assert.equal(published(read('%const $C (1 = 2 ? {k:"s"} | 3)'), ["a"]), "a: grammar: p.md:6:27: a property read needs a node or bag");
  // A test that fails fails at its split, before any read of k.
  assert.equal(published(['%const $E ""', ...read('%const $C ("a" ∈ "a".split($E ++ $E) ? {k:"s"} | {k:["l"]})')], ["a"]), "a: grammar: p.md:6:21: split has an empty delimiter");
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
  // A mask that reads a name is checked at specialization.
  assert.match(mask(['%const $B {K:"bad"}', "%const $OUTPUTS {*$B}"]), /^grammar: p\.md:4:12: \$OUTPUTS cannot give the key K a value/);
  // The invocation gives $INPUTS, and the mask passes K through.
  assert.equal(mask(["%const $OUTPUTS ($INPUTS ∩ {K})"]), "stored+K");
  assert.equal(mask(["%const $OUTPUTS ({K} ∩ $INPUTS)"]), "stored+K");
  assert.match(mask(['%const $OUTPUTS ["K"]']), /^load: p\.md:4:1: \$OUTPUTS must be a key set/);
  // The check reads the final version. An earlier version gets the checks
  // of its own uses.
  assert.equal(mask(['%const $OUTPUTS {K:"bad"}', "%redefine-const $OUTPUTS {*$OUTPUTS, ¬K}"]), "stored");
  assert.match(mask(["%const $OUTPUTS {}", '%redefine-const $OUTPUTS {*$OUTPUTS, K:"bad"}']), /^grammar: p\.md:5:38: \$OUTPUTS cannot give the key K a value/);
  assert.equal(mask(['%const $OUTPUTS ["K"]', '%redefine-const $OUTPUTS ($OUTPUTS.join() = "K" ? {} | {Q})']), "stored");
  assert.match(mask(['%const $OUTPUTS "s"', "%redefine-const $OUTPUTS {*$OUTPUTS}"]), /^grammar: p\.md:5:27: a bag splat needs a bag or node/);
  // A mask that reads $INPUTS waits for the invocation, even where every
  // invocation fails.
  const staged = (/** @type {object} */ props) => publishedKeys(['%const $OUTPUTS ($INPUTS.has(K) ? {Q:"left"} | {Q:"right"})', '%rule text "a" → {value:"v",image:"d"}', "  %emit"], props);
  assert.match(staged({ K: true }), /^grammar: .*\$OUTPUTS cannot give the key Q a value/);
  assert.match(staged({}), /^grammar: .*\$OUTPUTS cannot give the key Q a value/);
  // A mask that reads $INPUTS is checked at specialization. A valued K
  // that the input replaces leaves no valued member.
  assert.match(mask(['%const $OUTPUTS {*$INPUTS, K:"bad"}']), /^grammar: p\.md:4:28: \$OUTPUTS cannot give the key K a value/);
  const replaced = (/** @type {object} */ props) => publishedKeys(['%const $OUTPUTS {K:"bad", *$INPUTS}', '%rule text "a" → {K,value:"v",image:"d"}', "  %emit"], props);
  assert.equal(replaced({ K: true }), "v+K");
  assert.match(replaced({}), /^grammar: p\.md:4:18: \$OUTPUTS cannot give the key K a value/);
});

test("the stage defaults are a function in their final version", () => {
  const defaults = (/** @type {string[]} */ definitions) => published([...definitions, "%const $OUTPUTS {}", '%rule text "a" → {Z}', "  %emit"], ["a"]);
  // An earlier string version is data for the final function.
  assert.equal(defaults(['%const $DEFAULTS "seed"', '%redefine-const $DEFAULTS $n ↦ {value:$DEFAULTS,image:"d"}']), "a: seed");
  assert.match(defaults(['%const $DEFAULTS $n ↦ {value:"a",image:"d"}', '%redefine-const $DEFAULTS "seed"']), /^load: p\.md:5:1: \$DEFAULTS must be a function of a node/);
  // A role that reads $INPUTS is checked at specialization.
  assert.equal(defaults(["%const $DEFAULTS {*$INPUTS}"]), "a: grammar: p.md:4:1: $DEFAULTS must be a function of a node");
  // A replaced version constructs no node, so its engine key is data.
  assert.equal(defaults(['%const $DEFAULTS $n ↦ {_White_Space}', '%redefine-const $DEFAULTS $n ↦ {value:"b",image:"d"}']), "a: b");
  // A version that the final one reads constructs the node too, and its
  // engine key fails where the node installs it.
  assert.equal(defaults(['%const $DEFAULTS $n ↦ {_White_Space, value:"b",image:"d"}', "%redefine-const $DEFAULTS $n ↦ {*$DEFAULTS($n)}"]),
    "a: grammar: p.md:5:33: a permission set such as $INPUTS cannot supply stored engine memberships");
});

test("a key set read in recognition takes the exact value of its constant", () => {
  const tags = (/** @type {string[]} */ definitions) => published([...definitions, "%const $OUTPUTS {}", '%rule text $x:t → {value:"v",image:"d"}',
    "  %conditions $x.flags ∩ $M = {}", "  %emit", '%rule t "a" → {K}'], ["a"]);
  assert.equal(tags(["%const $M {}"]), "a: v");
  assert.equal(tags(['%const $M {K:"x",¬K}']), "a: v");
  assert.equal(tags(["%const $M {K}"]), "a: reject");
  // A string at a key-set reader fails at that reader.
  assert.equal(tags(['%const $A "x"', "%const $M $A"]), "a: grammar: p.md:8:24: ∩ requires compatible operands");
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
      "accept | grammar: p.md:7:38: split has an empty delimiter | grammar: p.md:7:38: split has an empty delimiter | accept", column);
    const decision = [M, "%features g", "  %conditions $M.has(K)", "%const $OUTPUTS {}", '%rule text $x:_ → {value:"v", g? value:"w", image:"d"}', "  %emit"];
    // A feature decision reads the input of its invocation, and no gate of
    // its own stage. Specialization fails where the decision reads one.
    if (column === "input") assert.equal(invocations(decision, both), "v | w | w | v");
    else {
      const gate = "grammar: p.md:4:12: a %features condition cannot read the gate f of its own stage, which $M reads";
      assert.equal(invocations(decision, both), [gate, gate, gate, gate].join(" | "));
    }
  }
  // A key of a first-stage token is absent or bare, so its read is a truth.
  assert.equal(invocations(["%const $OUTPUTS {}", '%rule text $t:_ → {value:$t\'Extra ++ "", image:"d"}', "  %emit"], [["a", {}]]), "grammar: p.md:5:28: an operand of concatenation is of type truth");
  assert.equal(invocations(["%features on", "  %conditions $INPUTS.has(Extra)", "%const $OUTPUTS {}", '%rule text $x:_ → {value:"v", on? value:"w", image:"d"}', "  %emit"],
    [["a", null], ["a", {}], ["a", { Extra: true }]]), "v | v | w");
  // A tag term that reads $INPUTS takes its exact value in each invocation.
  assert.equal(invocations(["%const $B ($INPUTS ∩ {X})", "%rule text A<$B>"], [["a", { A: true, X: true }], ["a", { A: true }]]), "accept | accept");
});

test("a classifier reference to a class that the effective table lacks gives no match", () => {
  const publish = (/** @type {string} */ table) => ["%const $OUTPUTS {}", `%rule text $x:_ → {value:(${table}.classify($x'value)'K ? "yes" | "no"), image:"d"}`, "  %emit"];
  const history = ['%const $T {Gone:"a"}', "%redefine-const $T {K:{Gone}}"];
  // The final table has no Gone, through an alias, a call, a splat in a
  // function and a conditional of the actual too.
  for (const [table, extra] of [["$T", []], ["$X", ["%const $X $T"]], ["$ID($T)", ["%const $ID $n ↦ $n"]], ["$W($T)", ["%const $W $n ↦ {*$n}"]],
    ["$C($T)", ["%const $C $n ↦ (1 = 1 ? $n | {})"]]]) {
    assert.equal(invocations([...history, ...extra, ...publish(table)], [["a", {}]]), "no", table);
  }
  // A fresh literal and a property of a constant read only their own table.
  assert.equal(invocations(publish("{K:{Gone}}"), [["a", {}]]), "no");
  assert.equal(invocations(['%const $BOX {t:{Gone:"a"}}', "%redefine-const $BOX {t:{K:{Gone}}}", ...publish("$BOX't")], [["a", {}]]), "no");
  assert.equal(invocations(['%const $BOX {u:{Gone:"a"}}', "%redefine-const $BOX {t:{K:{Gone}}}", ...publish("$BOX't")], [["a", {}]]), "no");
  // A list union and a classification supply their element and table keys.
  for (const table of ["{*[{Old}].union, ¬Old, F:{Old}}", '{*{Old:"a"}.classify("a"), ¬Old, F:{Old}}']) {
    assert.equal(invocations([`%const $T ${table}`, "%const $OUTPUTS {}", '%rule text $x:_ → {value:($T.classify("a")\'F ? "y" | "n"), image:"d"}', "  %emit"], [["a", {}]]), "n", table);
  }
  // A name inside a reference payload declares nothing, and every route to
  // a missing name gives no match.
  assert.equal(invocations(["%const $R {Absent}", "%const $T {K:$R}", ...publish("$T")], [["a", {}]]), "no");
  for (const [table, extra] of [["$U", ["%const $U {K:{Never}}"]], ["{*$U}", ["%const $U {K:{Never}}"]], ["{$U'K}", ["%const $U {K:{Never}}"]],
    ["$I({K:{Never}})", ["%const $I $n ↦ $n"]], ["$MK({Never})", ["%const $MK $q ↦ {K:$q}"]]]) {
    assert.equal(invocations([...extra, ...publish(table)], [["a", {}]]), "no", table);
  }
  assert.equal(invocations(["%const $T {K:{Never},*({} ∖ {Never})}", "%rule text $x:_", "  %conditions ¬$T.classify($x'value)'K"], [["a", {}]]), "accept");
  // An input class has a possible supplier, and a deletion removes it
  // before the check of the effective table.
  assert.equal(invocations(["%const $OUTPUTS {}", '%const $T {*($INPUTS ∩ {K}), ¬K, F:{K}, G:"s"}',
    '%rule text $x:_ → {value:($T.classify("s")\'G ? "G" | "-") ++ ($T.classify("s")\'F ? "F" | "-"), image:"d"}', "  %emit"], [["s", {}], ["s", { K: true }]]), "G- | G-");
});

test("a classifier table that reads $INPUTS, a gate or a parse is checked where the lookup runs", () => {
  // The caller K installs a bare class.
  assert.match(invocations(["%const $M ($INPUTS ∩ {K})", "%const $OUTPUTS {}", "%const $T {*$M, F:{K}}", '%rule text $x:_ → {value:($T.classify("s")\'F ? "y" | "n"), image:"d"}', "  %emit"],
    [["yes", {}], ["yes", { K: true }], ["yes", { K: true }], ["yes", {}]]), /^n \| grammar: .*the class K .*has no value.* \| grammar: .*the class K .*has no value.* \| n$/);
  // A gated reference to an absent class gives no match in either state.
  assert.equal(invocations(["%const $OUTPUTS {}", "%const $T {f? K:{Never}}", '%rule text "s" → {value:($T.classify("s")\'K ? "y" | "n"), image:"d"}', "  %emit"],
    [["s", null], ["s", null, ["f"]], ["s", null]]), "n | n | n");
  // A table from a parse occurrence, or from a function of one, classifies
  // by its actual entries.
  for (const [lines, want] of /** @type {[string[], string][]} */ ([
    [["%const $OUTPUTS {}", "%rule r $t:_ → {x:{K:{Never}}}", '%rule text $a:r → {value:($a\'x.classify("a")\'K ? "yes" | "no"),image:"display"}', "  %emit"], "no"],
    [["%const $OUTPUTS {}", "%rule r $t:_ → {x:{K:$t'value}}", '%rule text $a:r → {value:($a\'x.classify("a")\'K ? "yes" | "no"),image:"display"}', "  %emit"], "yes"],
    [["%const $OUTPUTS {}", "%const $F $n ↦ $n'x", "%rule r $t:_ → {x:{K:\"a\"}}", '%rule text $a:r → {value:($F($a).classify("a")\'K ? "yes" | "no"),image:"d"}', "  %emit"], "yes"],
  ])) {
    assert.equal(invocations(lines, [["a", {}]]), want, lines.join(" "));
  }
  // Recognition cannot yet read the keys of a table that a parse gives, so
  // the condition refuses where it runs.
  assert.match(invocations(["%rule r $t:_ → {x:{K:\"a\"}}", "%rule text $a:r", '  %conditions $a\'x.classify("a")\'K'], [["a", {}]]),
    /^grammar: p\.md:6:19: the format 50 recognizer cannot yet read the keys of this expression$/);
});

test("an engine membership on a node needs evidence, key by key, from a node or an input token", () => {
  const MASK = "%const $OUTPUTS {K, _White_Space}";
  const B = '%const $B {_White_Space, value:"stored", image:"d"}';
  const K = { K: true }, KW = { K: true, _White_Space: true };
  // A literal name that wins gives no evidence: through the defaults, an
  // alias, a call or a true conditional. A body filter does not change that.
  for (const defaults of ["$B", "$F($n)", "(1 = 1 ? $B | {})"]) {
    assert.equal(invocations([MASK, B, "%const $F $n ↦ $B", `%const $DEFAULTS $n ↦ ${defaults}`, '%rule text "a"', "  %emit"], [["a", K]]),
      "grammar: p.md:5:12: a permission set such as $INPUTS cannot supply stored engine memberships", defaults);
  }
  // An admitted token that gives the membership with evidence wins over the
  // defaults.
  assert.equal(invocations([MASK, B, "%const $DEFAULTS $n ↦ $B", "%rule text _<_White_Space>", "  %emit"], [["a", KW]]), "a+K+_White_Space");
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
  assert.equal(invocations([MASK, '%rule text $a:_ → {*({_White_Space} ∪ $a.select({K})), value:"v", image:"d"}', "  %emit"], [["a", KW]]),
    "grammar: p.md:5:20: a permission set such as $INPUTS cannot supply stored engine memberships");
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
  // A payload of the stage before holds no evidence, so the splat that
  // installs it fails there.
  assert.match(run(nested("{*$INPUTS}", install)), /^a: grammar: .*cannot supply stored engine memberships/);
  assert.equal(run(nested("$c.select({_White_Space})", install)), "a: grammar: p.md:12:20: a permission set such as $INPUTS cannot supply stored engine memberships");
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

test("a node that installs an engine membership without evidence fails at its installation, even under an empty mask", () => {
  /** @param {string[]} lines @param {object} props */
  const run = (lines, props) => {
    const pipeline = loaders.loadPipelineSources({ "p.md": fence(lines) }, "p.md");
    const value = pipeline.parse("a", { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props }] });
    return value.ok ? "ok" : `${value.error.location?.line}:${value.error.location?.column}: ${value.error.message}`;
  };
  const term = (/** @type {string} */ entry) => [...HEAD, "%const $OUTPUTS {}", `%rule text $a:_ → {${entry}, value:"v", image:"d"}`, "  %emit"];
  const K = { K: true }, KW = { K: true, _White_Space: true };
  // A permission alone installs a membership without evidence, even where
  // the mask hides it.
  assert.match(run(term("*($a.keys ∪ $INPUTS)"), K), /a permission set such as \$INPUTS cannot supply stored engine memberships/);
  // An intersection with the input and a selection of the node keep the
  // evidence of the node, and a deleted entry installs nothing.
  for (const [lines, props] of /** @type {[string[], object][]} */ ([[term("*($a.keys ∩ $INPUTS)"), K], [term("*($a.keys ∩ $INPUTS)"), KW],
    [term("*$a.select({_White_Space})"), KW], [term("*$a"), KW],
    [[...HEAD, "%const $OUTPUTS {}", '%const $B {_White_Space, value:"stored", image:"d"}', "%const $DEFAULTS $n ↦ $B", '%rule text "a" → {¬_White_Space}', "  %emit"], K]])) {
    assert.equal(run(lines, props), "ok", lines.join(" / "));
  }
  // Nested evidence ends at the stage boundary.
  const nested = ["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {x}", "%rule text {letter}",
    "%rule letter $c:_ → {value:$c'value, image:$c'image, x:$c.select({_White_Space})}", "  %emit", "%stage two", "%ambiguity-resolution greedy",
    "%const $OUTPUTS {_White_Space}", "%rule text {item}", '%rule item $t:_ → {$t.has-value(x)? *$t\'x, value:"v", image:"i"}', "  %emit"];
  assert.match(run(nested, KW), /a permission set such as \$INPUTS cannot supply stored engine memberships/);
});

test("a stored number stays within 0 through 255, and an input that every token carries needs no presence test", () => {
  const head = ["%const $OUTPUTS {}"];
  // A recursive step that adds 1 stores 255 and fails at the writer of 256,
  // where the publication forces it. A cap bounds it.
  const count = ["%const $OUTPUTS {n}", '%rule c "a" → {n: 1} | $p:c "a" → {n: $p\'n + 1}', '%rule text $x:c → {n: $x\'n, value:"v", image:"d"}', "  %emit"];
  assert.equal(letters(count, ["a".repeat(255), "a".repeat(256)]), "accept | grammar: p.md:5:36: the stored number n can pass 255");
  assert.equal(letters([...head, '%rule c "a" → {n: 1} | $p:c "a" → {n: ($p\'n + 1).at-most(10)}', "%rule text $x:c", "  %conditions $x'n = 10"], ["aa", "a".repeat(256)]),
    "reject | accept");
  assert.equal(letters([...head, '%rule c "a" → {n: 0} | $p:c "a" → {n: ($p\'n + 1).at-most(200)}', "%rule text $x:c"], ["aa"]), "accept");
  // Recognition cannot yet compute a sum with no finite set of values, so a
  // recognizer read of it refuses where it runs.
  assert.match(letters([...head, '%rule c "a" → {n: 1} | $p:c "a" → {n: $p\'n + 1}', "%rule text $x:c", "  %conditions $x'n = 2"], ["aa"]),
    /^grammar: .*the format 50 recognizer cannot yet /);
  // A chain of copies that a rule written before it joins late adds no bound.
  const chain = ['%rule top "z" → {n: 1} | $x:c20 → {n: $x\'n}', ...Array.from({ length: 19 }, (_, at) => `%rule c${20 - at} $x:c${19 - at} → {n: $x'n}`), '%rule c1 "a" → {n: 5}'];
  assert.equal(single([...head, ...chain, "%rule text $y:top"], ["a", "z"]), "a: accept | z: accept");
  // A store that no reader forces stays dormant.
  assert.equal(single([...head, '%rule c "a" → {n: 200}', "%rule d $x:c → {n: $x'n + 100}", "%rule text $y:d"], ["a"]), "a: accept");
  assert.equal(single(["%const $OUTPUTS {n}", '%rule c "a" → {n: 200}', "%rule d $x:c → {n: $x'n + 100, value:\"v\", image:\"d\"}", "%rule text d", "  %emit"], ["a"]),
    "a: grammar: p.md:6:17: the stored number n can pass 255");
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
  assert.equal(single([...head, '%rule top "z" → {n: "s"} | $x:c2 → {n: $x\'n}', "%rule c2 $x:c1 → {n: $x'n}", '%rule c1 "a" → {n: ["l"]}', "%rule text $y:top", '  %conditions $y\'n = "s"'], ["a", "z"]),
    "a: grammar: p.md:9:20: = requires comparable operands of one type | z: accept");
});

test("calls nested past the limit of the bridge refuse where recognition runs them", () => {
  /** @param {number} depth */
  const chain = depth => [...Array.from({ length: depth }, (_, index) => `%const $F${index} $v ↦ ${index === depth - 1 ? "$v" : `$F${index + 1}($v)`}`),
    "%rule text $x:_", '  %conditions $F0($x\'value) = "a"'];
  assert.equal(single(chain(10), ["a", "b"]), "a: accept | b: reject");
  assert.match(single(chain(40), ["a"]), /^a: grammar: .*the format 50 recognizer cannot yet inline calls nested deeper than 32$/);
  // The same chain in an emission runs after the choice of a parse.
  const emitted = depth => [...chain(depth).slice(0, depth), "%const $OUTPUTS {}", '%rule text $x:_ → {value:$F0($x\'value), image:"d"}', "  %emit"];
  assert.equal(published(emitted(40), ["a"]), "a: a");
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
