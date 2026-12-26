import assert from "node:assert/strict";
import { test } from "node:test";
import { Occurrence } from "../src/format50/evaluate.js";
import { isRefusal } from "../src/format50/refusals.js";
import { loaderForNotation } from "../src/node.js";
import { failedPhase, withPhases } from "./oracle.js";

const loader = loaderForNotation(50);
const ownBag = "a term cannot read the bag of $, which the term builds";
const publication = "own in publication";
const recognition = "own in recognition";
const messages = "own in messages";
const defaults = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}";
const hasR = "%const $HASR $n ↦ $n.has(R)";
const mark = "%const $MARK $n ↦ {$n.has(R) ? Q, ¬R}";
const id = "%const $ID $n ↦ $n";

const emit = value => `%emit ε{Seen,value:${value},image:""}`;
const emitTruth = predicate => emit(`(${predicate} ? "yes" | "no")`);
const rule = term => `%rule t ^$h:head [$c:w] "z" → ${term}`;
const guard = predicate => `{${predicate} ? Q, ¬R}`;

function pipeline(mode, term, {
  extra = [], consumer = "$t.has(Q)", emission = emitTruth(consumer),
  top = "%rule text $t:t", rules = [rule(term)],
} = {}) {
  const source = [
    "```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}",
    ...extra, top, ...(mode === "C" ? [`%conditions ${consumer}`] : []), emission,
    '%rule head "y" → {R} | "x"', '%rule w "a" → {K} | "b"', ...rules, "```",
  ].join("\n");
  return loader.loadPipelineSources({ "p.md": source }, "p.md");
}

function check(pipe, input, expected, position) {
  const { value, events } = withPhases(() => pipe.parse(input));
  const phase = failedPhase(events);
  const refused = events.some(event => event.edge === "exit" && event.refused);
  if (expected === "yes" || expected === "no" || expected === "q") {
    assert.equal(value.ok, true, JSON.stringify(value.error));
    assert.deepEqual(value.stages[0].output.map(token => token.value), [expected]);
  } else if (expected.startsWith("own in ")) {
    assert.equal(value.ok, false);
    assert.equal(value.error.kind, "grammar", value.error.message);
    assert.equal(value.error.stage, "main");
    if (position) {
      assert.equal(value.error.message, `p.md:${position}: ${ownBag}`);
    } else {
      assert.equal(value.error.message.replace(/^p\.md:\d+:\d+: /, ""), ownBag);
    }
    assert.equal(phase, expected.slice("own in ".length));
    assert.equal(refused, false);
    assert.equal(value.stages[0].output, null);
  } else if (expected === "refusal") {
    assert.equal(value.ok, false);
    assert.equal(value.error.kind, "grammar", value.error.message);
    assert.equal(value.error.stage, "main");
    assert.match(value.error.message, /the format 50 (engine|recognizer) cannot yet/);
    assert.equal(phase, "recognition");
  } else if (expected === "reported") {
    assert.equal(value.ok, false);
    assert.equal(value.error.kind, "reported", value.error.message);
    assert.deepEqual(value.error.errors.map(error => error.message), ["yes"]);
  } else {
    assert.equal(expected, "rejected");
    assert.equal(value.ok, false);
    assert.equal(value.error.kind, "rejected", value.error.message);
    assert.equal(phase, null);
  }
}

function pair(group, name, term, late = publication, early = recognition, options = {}) {
  const { input = "yaz", repeat = false, positions = {} } = options;
  for (const [mode, expected] of [["E", late], ["C", early]]) {
    test(`${group} ${name} (${mode})`, () => {
      const pipe = pipeline(mode, term, options);
      check(pipe, input, expected, positions[mode]);
      if (repeat) {
        check(pipe, input, expected, positions[mode]);
        check(pipeline(mode, term, options), input, expected, positions[mode]);
      }
    });
  }
}

for (const input of ["yaz", "xaz"]) {
  pair("reads", `bare guard on ${input}`, guard("$.has(R)"), publication, recognition, { input, repeat: true });
  pair("reads", `primary on ${input}`, guard("$h.has(R)"),
    input === "yaz" ? "yes" : "no", input === "yaz" ? "yes" : "rejected", { input });
  pair("reads", `undemanded key on ${input}`, "{$.has(R) ? P, Q}", "yes", "yes", { input, repeat: true });
}
for (const [name, predicate] of [
  ["selector", "$'R"], ["valued presence", "$.has-value(R)"],
  ["flags", "$.flags.overlaps({R})"], ["classes", "$.classes.overlaps({R})"],
  ["selection", "$.select({R})"], ["selected key", "$.select({R}).has(R)"],
  ["number", "$'n = 2"], ["image", `$'image = "yaz"`],
  ["implicit item", "$c.any(.has(K) ∧ $.has(R))"],
]) {
  pair("reads", name, guard(predicate), publication, recognition, { extra: name === "image" ? [defaults] : [] });
}

for (const [name, term, late, early, options] of [
  ["guarded splat", "{$.has(R) ? *{Q}, ¬R}"],
  ["deletion", "{Q, $.has(R) ? ¬Q}"],
  ["unmasked node splat", "{Q, *$}"],
  ["copy", "{$'Q}"],
  ["hidden guard", "{$.has(R) ? Q, Q}", "yes", "yes"],
  ["hidden copy", "{$'R, Q}", "yes", "yes"],
  ["flags splat", "{*$.flags, Q}", publication, publication],
  ["node splat", "{*$, Q}", publication, publication],
  ["selection splat", "{*$.select({R}), Q}", publication, publication],
  ["child flags splat", "{*$h.flags, Q}", "yes", "yes"],
  ["function guard", guard("$HASR($)"), publication, recognition, { extra: [hasR] }],
  ["child function guard", guard("$HASR($h)"), "yes", "yes", { extra: [hasR] }],
  ["returned bag", "{*$MARK($)}", publication, recognition, { extra: [mark] }],
  ["returned child bag", "{*$MARK($h)}", "yes", "yes", { extra: [mark] }],
  ["identity result", guard("$ID($).has(R)"), publication, recognition, { extra: [id] }],
  ["child identity result", guard("$ID($h).has(R)"), "yes", "yes", { extra: [id] }],
  ["statement reads alternative", null, publication, recognition, {
    rules: ["%rule t → {$.has(P) ? Q}", '  | ^$h:head [$c:w] "z" → {P}'],
  }],
  ["alternative reads statement", null, publication, recognition, {
    rules: ["%rule t → {P}", '  | ^$h:head [$c:w] "z" → {$.has(P) ? Q}'],
  }],
  ["template", null, publication, recognition, {
    rules: ["%rule tt(@H)", '  ^$h:@H [$c:w] "z" → {$.has(R) ? Q, ¬R}', "%rule t = tt(head)"],
  }],
  ["string payload", '{q: ($.has(R) ? "a" | "b")}', publication, recognition, {
    consumer: `$t'q = "a"`, emission: emit("$t'q"),
  }],
  ["nested presence", "{n: {$.has(R) ? Q}}", "yes", "yes", { consumer: "$t.has(n)" }],
  ["nested read", "{n: {$.has(R) ? Q}}", publication, "refusal", { consumer: "$t'n.has(Q)" }],
  ["keys subset", guard("({R} ⊆ $.keys)"), publication, "refusal"],
  ["list item bag", guard("[$].any(.has(R))"), publication, "refusal"],
  ["list item span", guard("[$].any(.ends-input)"), "yes", "refusal"],
  ["working children", guard("$.children.any(.has(R))"), "yes", "refusal"],
  ["skipped right operand", guard("($c.any(.has(K)) ∧ $.has(R))"), "no", "rejected", { input: "ybz" }],
  ["span join", '{$.span.tokens!\'value.join() = "yaz" ? Q}', "yes", "yes", { extra: [defaults] }],
  ["value", "{$'value = \"yaz\" ? Q}", publication, recognition, { extra: [defaults] }],
]) {
  pair("reads", name, term, late, early, options);
}
for (const predicate of ["$.span", "$.ends-input", "¬$.followed-by(head)"]) {
  pair("reads", predicate, guard(predicate), "yes", "yes");
}
for (const [predicate, extra] of [
  ["$.select({R}).has(S)"], ["$.select($h.flags).has(S)"],
  ["$ID($).select({R}).has(S)", [id]], ["($h.has(R) ? $ | $h).select({R}).has(S)"],
]) {
  pair("reads", predicate, guard(predicate), publication, "rejected", { extra });
}
pair("reads", "conditional selection of child", guard("($h.has(R) ? $ | $h).select({R}).has(S)"),
  "no", "rejected", { input: "xaz" });

for (const [name, predicate, late, early] of [
  ["own reader", "$.has(R)", messages, recognition],
  ["primary reader", "$h.has(R)", "reported", "reported"],
]) {
  pair("messages", name, null, late, early, {
    rules: [rule(guard(predicate)), '%error ($.has(Q) ? "yes" | "no")'],
  });
}

for (const [name, options] of [
  ["spliced", { top: "%rule text $t:*t" }],
  ["query-built", { top: '%rule text "y" "a" "z"', consumer: "$.parse(t).any($v ↦ $v.has(Q))" }],
]) {
  pair("occurrences", `${name} own reader`, guard("$.has(R)"), publication, recognition, options);
  pair("occurrences", `${name} primary reader`, guard("$h.has(R)"), "yes", "yes", options);
}
const chain = '%rule t {... head} → {R, (¬$.ends-input ∧ $.has(R)) ? Q}';
pair("occurrences", "direct chain", null, publication, recognition, {
  input: "yy", rules: ["%rule t {... head} → {R, $.has(R) ? Q}"],
  positions: { E: "9:27", C: "10:27" },
});
pair("occurrences", "outer chain", null, "no", recognition, { input: "yy", rules: [chain] });
pair("occurrences", "inner chain", null, publication, "refusal", {
  input: "yy", rules: [chain], consumer: "$t.children.any(.has(Q))",
});
pair("occurrences", "finished earlier level", null, "yes", "yes", {
  input: "yy", rules: ["%rule t {... head} → {R, ($ ≅ #⁅ t<R> head ⁆) ? Q}"],
});

for (const [name, predicate, late, early, options] of [
  ["resumed bag read", '($.span.parse(head w "z") ∧ $.has(R))'],
  ["resumed pattern read", '($.span.parse(head w "z") ∧ ($ ≅ #·t<R>))'],
  ["outer node", "$h.parse(head).any($v ↦ $.has(R))", publication, recognition, { repeat: true }],
  ["outer node after witness", "$h.parse(head).any($v ↦ $v.has(R) ∧ $.has(R))"],
  ["named argument", "$USE($)", publication, recognition, {
    extra: ['%const $USE $n ↦ $n.parse(head w "z").any($v ↦ $n.has(R))'],
  }],
  ["skipped outer read", "$h.parse(head).any($v ↦ $v.has(R) ∨ $.has(R))", "yes", "yes"],
  ["child read", "$h.parse(head).any($v ↦ $h.has(R))", "yes", "yes"],
  ["outer span and child", "$h.parse(head).any($v ↦ $.ends-input ∧ $h.has(R))", "yes", "yes"],
  ["empty forest", "$h.parse(w).any($v ↦ $.has(R))", "no", "rejected"],
]) {
  pair("queries", name, guard(predicate), late, early, options);
}

for (const [name, predicate, late, early, extra] of [
  ["own key", "($ ≅ #·t<R>)"], ["negated own key", "($ ≇ #·t<R>)"],
  ["constant", "($ ≅ $P)", publication, recognition, ["%const $P #·t<R>"]],
  ["own value", '($ ≅ #·t="yaz")', publication, recognition, [defaults]],
  ["downward path", "($ ≅ #(⋮t<R>))"], ["upward path", "($ ≅ #(t<R> ⋰))"],
  ["set union", "($ ≅ #(·t ∪ ·t<R>))"],
  ["another node", "($ ≅ $h)", "no", "rejected"],
  ["different atom", "($ ≅ #·head<R>)", "no", "rejected"],
  ["child list", "($ ≅ #⁅ head<R> w _ ⁆)", "yes", "yes"],
  ["child path", "($ ≅ #(⋮head<R>))", "yes", "yes"],
  ["empty mask", "($ ≅ #·t<$EMPTY>)", "yes", "yes", ["%const $EMPTY {}"]],
]) {
  pair("patterns", name, guard(predicate), late, early, { extra });
}
pair("patterns", "diagonal path", "{($ ≅ #(⋱t<R>)) ? Q}");
pair("patterns", "second writer", "{($ ≅ #·t<R>) ? P, ($ ≅ #·t<R>) ? Q, ¬R}");
pair("patterns", "finished comparison before term", null, recognition, recognition, {
  rules: [rule("{($ ≅ #·t<R>) ? Q}"), "%conditions $ ≅ #·t<R>"],
});
pair("patterns", "unary search", null, "yes", "yes", {
  input: "y", rules: ["%rule t ^$h:head → {($ ≅ #head<R>) ? Q}"],
});
pair("patterns", "recursive child", null, "yes", "yes", {
  input: "yz", rules: ['%rule t "y" → {R} | $h:t "z" → {($ ≅ #⁅ t<R> _ ⁆) ? Q}'],
});

test("occurrences share a lazy view across both terms", t => {
  const unfinished = Occurrence.prototype.unfinished;
  const view = t.mock.method(Occurrence.prototype, "unfinished", function (fail) {
    return unfinished.call(this, fail);
  });
  const termViews = () => view.mock.calls.filter(call => call.arguments.length === 0).length;
  check(pipeline("E", guard("$h.has(R)")), "yaz", "yes");
  assert.equal(termViews(), 0);

  const pipe = pipeline("E", null, {
    rules: ["%rule t → {$.span ? P}", '  | ^$h:head [$c:w] "z" → {$.ends-input ? Q}'],
    consumer: "$t.has(P) ∧ $t.has(Q)",
  });
  check(pipe, "yaz", "yes");
  assert.equal(termViews(), 1);
});

const defaultsRule = '%rule t "a" "b" → {Q,value:image:"ab"}';
const defaultsChild = {
  rules: [defaultsRule.replace('"a"', "h"), '%rule h "a" → {H,value:image:"a"}'],
};
const defaultsCompound = { top: '%rule text $t:("a" "b")', rules: [] };
const defaultsGuard = predicate => `{${predicate} ? P}`;
const defaultRead = (column = 26) => ({
  message: `p.md:5:${column}: the automatic call of $DEFAULTS cannot read the bag of its argument`,
  refused: false,
});
const defaultRefusal = message => ({ message, refused: true });
const defaultPattern = defaultRefusal("p.md:5:28: the format 50 engine cannot yet compare this node after the choice of a parse");
const defaultQuery = defaultRefusal("p.md:5:26: the format 50 recognizer cannot yet read the keys of a compound query, because the stage defaults can give it the key P, which its tags in recognition do not hold");
const defaultRecognition = defaultRefusal(/^p\.md:\d+:\d+: the format 50 recognizer cannot yet/);
const defaultShortCircuit = "($t.ends-input ∨ $t.has(P))";
const defaultJoins = {
  condition: `$t'value = "ab"`,
  emission: `%emit ε{Seen,value:$t'value,image:$t'image}`,
  early: ["ab", "ab"],
};

function defaultsPair(name, body, late, {
  before = [], layer = [], top = "%rule text $t:t", rules = [defaultsRule],
  consumer = "$t.has(P)", condition = consumer, emission = emitTruth(consumer),
  early = defaultRecognition,
} = {}) {
  for (const [mode, expected] of [["E", late], ["C", early]]) {
    test(`defaults ${name} (${mode})`, () => {
      const source = [
        "```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {Seen}",
        ...before, `%const $DEFAULTS $n ↦ ${body}`, ...layer, top,
        ...(mode === "C" ? [`%conditions ${condition}`] : []), emission, ...rules, "```",
      ].join("\n");
      const pipe = loader.loadPipelineSources({ "p.md": source }, "p.md");
      const { value, events } = withPhases(() => pipe.parse("ab"));
      const refused = isRefusal(value.error) || events.some(event => event.edge === "exit" && event.refused);
      if (typeof expected === "string" || Array.isArray(expected)) {
        assert.equal(value.ok, true, JSON.stringify(value.error));
        const output = typeof expected === "string" ? [expected, ""] : expected;
        assert.deepEqual(value.stages[0].output.map(token => [token.value, token.image]), [output]);
        return;
      }
      assert.equal(value.ok, false, "expected a grammar error");
      assert.equal(value.error.kind, "grammar", value.error.message);
      assert.equal(value.error.stage, "main");
      if (typeof expected.message === "string") {
        assert.equal(value.error.message, expected.message);
      } else {
        assert.match(value.error.message, expected.message);
      }
      assert.equal(failedPhase(events), mode === "E" ? "publication" : "recognition");
      assert.equal(refused, expected.refused);
      assert.equal(value.stages[0].output, null);
    });
  }
}

for (const [name, predicate, late, options] of [
  ["own key", "$n.has(Q)", defaultRead()],
  ["compound own key", "$n.has(Q)", defaultRead(), defaultsCompound],
  ["child rule own key", "$n.has(Q)", defaultRead(), defaultsChild],
  ["selector", `$n'value = "ab"`, defaultRead()],
  ["list", "[$n].any(.has(Q))", defaultRead(33)],
  ["keys", "$n.keys.overlaps({Q})", defaultRead()],
  ["flags", "$n.flags.overlaps({Q})", defaultRead()],
  ["selection", "$n.select({Q}).has(Q)", defaultRead()],
  ["function", "$READ($n)", defaultRead(21), { before: ["%const $READ $x ↦ $x.has(Q)"] }],
  ["previous version", "$n.has(Q)", defaultRead(), {
    layer: ["%extend-stage main", "%redefine-const $DEFAULTS $x ↦ {*$DEFAULTS($x)}"],
  }],
  ["rule span", "$n.ends-input", "yes"],
  ["compound span", "$n.ends-input", "yes", defaultsCompound],
  ["child bag", "$n.children.any(.has(H))", "yes", defaultsChild],
  ["skipped guard", "(¬$n.ends-input ∧ $n.has(Q))", "no"],
  ["later writer", "$n.has(Q)", "yes", { rules: [defaultsRule.replace("{Q", "{P,Q")] }],
  ["explicit call", "$n.has(Q)", "yes", { consumer: "$DEFAULTS($t).has(P)" }],
  ["skipped in both readers", "$n.has(Q)", "yes", { consumer: defaultShortCircuit, early: "yes" }],
  ["own pattern", "($n ≅ #·t<Q>)", defaultPattern],
  ["child pattern", "($n ≅ #⁅ h<H> _ ⁆)", defaultPattern, defaultsChild],
  ["query", '$n.parse("a" "b").any($v ↦ $n.has(Q))', defaultQuery],
]) {
  defaultsPair(name, defaultsGuard(predicate), late, options);
}

defaultsPair("whole bag", "{*$n}", defaultRead(24));
defaultsPair("own copy", "{$n'P}", defaultRead(24));
defaultsPair("hidden copy", "{$n'Q}", "yes", { consumer: "$t.has(Q)" });
defaultsPair("delayed payload", "{p: $n'value}", defaultRead(29), {
  condition: `$t'p = "ab"`, emission: emit("$t'p"),
});
defaultsPair("payload presence", "{p: $n'value}", "yes", { consumer: "$t.has(p)" });
defaultsPair("rule joins", defaults.slice("%const $DEFAULTS $n ↦ ".length), ["ab", "ab"], {
  ...defaultJoins, rules: ['%rule t "a" "b" → {Q}'],
});
defaultsPair("compound joins", defaults.slice("%const $DEFAULTS $n ↦ ".length), ["ab", "ab"], {
  ...defaultJoins, ...defaultsCompound,
});
