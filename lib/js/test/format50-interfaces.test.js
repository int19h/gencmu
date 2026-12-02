// The data of format 50 nodes and tokens (docs/engine.md, "Load and
// specialization"): the tokens that a stage gives the next stage, the
// payloads of each route, the stores of a constructor, the evidence of stored
// memberships, and the early read of a rule value. Each check runs where an
// operation reaches the actual data.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";
import { withOracle, oracleProblems } from "./oracle.js";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The outcome of a pipeline on each run: "load: MESSAGE", or for each run
 * "ok VALUES" or "KIND: MESSAGE", with the problems of the oracle. A value
 * of a bare key shows as "bare", and an absent key as "absent".
 * @param {string[]} lines the lines of the pipeline document
 * @param {{text?: string, features?: string[], props?: object}[]} runs
 * @param {string} [key] the key of the output tokens to show
 */
function outcome(lines, runs = [{}], key = "value") {
  let pipeline;
  try {
    pipeline = loaders.loadPipelineSources({ "p.md": fence(lines) }, "p.md");
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  return runs.map(({ text = "a", features = [], props }) => {
    const { value: result, checks } = withOracle(() => pipeline.parse(text, { features, ...(props ? { tokens: [{ text, span: [0, 1], source: [0, 1], props }] } : {}) }));
    const problems = oracleProblems(checks);
    if (problems.length) return `oracle: ${problems.join("; ")}`;
    if (!result.ok) return `${result.error.kind}: ${result.error.message}`;
    return `ok ${(result.stages.at(-1)?.output ?? []).map((/** @type {any} */ token) => !token.props.has(key) ? "absent" : token.props.value(key) === undefined ? "bare" : String(token.props.value(key))).join(",")}`;
  }).join(" | ");
}

test("the interface of a stage comes from the tokens that its emitting rules publish, after its final mask", () => {
  /** @param {string} mask @param {string | null} entry @param {string} consumer @param {string[]} [extra] */
  const two = (mask, entry, consumer, extra = []) => outcome(["%stage one", "%ambiguity-resolution greedy", `%const $OUTPUTS ${mask}`, "%rule text {letter}",
    ...(entry ? [`%rule letter $c:_ → {value:$c'value, image:"d", ${entry}}`, "  %emit"] : ["%rule letter $c:_", '  %emit $ {x:"s", ¬x, value:"a", image:"d"}']),
    ...extra, "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", "%rule text {item}", `%rule item $t:_ → {value:${consumer}, image:"d"}`, "  %emit"]);
  const concat = "$t'x ++ \"!\"";
  assert.equal(two("{x}", 'x:"s"', concat), "ok s!");
  // A key that the mask drops is absent, and a list is no string, so the
  // concatenation fails where the second stage runs it.
  assert.equal(two("{}", 'x:"s"', concat), "grammar: p.md:12:28: an operand of concatenation is of type truth");
  assert.equal(two("{x}", 'x:["s"]', concat), "grammar: p.md:12:28: an operand of concatenation is of type list");
  // A rule that publishes no token supplies no shape.
  assert.equal(two("{x}", 'x:"s"', concat, ['%rule ghost "z" → {x}']), "ok s!");
  assert.equal(two("{x}", 'x:"s"', concat, ['%rule ghost "z" → {x:255}']), "ok s!");
  // A deletion in an emission list removes the key from its token.
  assert.equal(two("{x}", null, '($t\'x ? "present" | "missing")'), "ok missing");
  assert.equal(two("{x}", "x:1", '($t\'x = 1 ? "a" | "b")', ['%rule ghost "z" → {x:255}']), "ok a");
});

test("a rule shape keeps the payloads of its routes, so a copy through a splat keeps its type", () => {
  /** @param {string[]} lines */
  const main = lines => outcome(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {n}", ...lines], [{ text: "a" }, { text: "b" }]);
  const tail = ['%rule c1 "a" → {k:"s"}', "%rule text $z:top", '  %conditions $z\'k = "s"'];
  assert.equal(main(['%rule top "b" → {k:"t"} | $x:c1 → {*$x}', ...tail]), "ok  | rejected: the main stage could not continue at token 1");
  assert.equal(main(['%rule top "b" → {k:"t"} | $x:c1 → {$x\'k}', ...tail]), "ok  | rejected: the main stage could not continue at token 1");
  // A test of the payload proves it on its branch.
  for (const [value, b] of [['($x.has-value(k) ? $x\'k | "-")', "-"], ['(¬$x.has-value(k) ? "-" | $x\'k)', "-"], ['($x.has-value(k) ? $x\'k ++ "!" | "-")', "-"]]) {
    const found = main(['%rule r "a" → {k:"v"} | "b" → {}', `%rule text $x:r → {value:${value}, image:"d"}`, "  %emit"]);
    assert.match(found, new RegExp(`^ok v!? \\| ok ${b}$`), value);
  }
  // An unrefined read of a payload that a route leaves absent is false,
  // which the string value of the node cannot hold on that route. The
  // fault stands at the writer of value.
  assert.equal(main(['%rule r "a" → {k:"v"} | "b" → {}', '%rule text $x:r → {value:$x\'k, image:"d"}', "  %emit"]),
    "ok v | grammar: p.md:6:20: a value or image needs a string");
});

test("each store of a constructor stays within 0 through 255, and a published token has both strings", () => {
  /** @param {string} rule @param {string} emit */
  const store = (rule, emit = "") => outcome(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {n}", `%rule text "a" → ${rule}`, `  %emit ${emit}`],
    [{ features: [] }, { features: ["f"] }], "n");
  // Each store fails at its writer where the token leaves the stage.
  const fails = (/** @type {string} */ place, /** @type {string} */ key) => `grammar: p.md:${place}: the stored number ${key} can pass 255`;
  assert.equal(store('{n:(255 + 1), value:"v", image:"i"}'), `${fails("5:19", "n")} | ${fails("5:19", "n")}`);
  // A number inside a stored bag or list, and one that a braced item stores.
  assert.equal(store('{n:{q:(255 + 1)}, value:"v", image:"i"}'), `${fails("5:22", "q")} | ${fails("5:22", "q")}`);
  assert.equal(store('{n:[(255 + 1)], value:"v", image:"i"}'), `${fails("5:19", "n")} | ${fails("5:19", "n")}`);
  assert.equal(store('{value:"v", image:"i"}', '$ {n:(255 + 1), value:"v", image:"i"}'), `${fails("6:12", "n")} | ${fails("6:12", "n")}`);
  // A store under a gate waits for the gate.
  assert.equal(store('{f? n:(255 + 1), value:"v", image:"i"}'), "ok absent | grammar: p.md:5:19: the stored number n can pass 255");
  assert.equal(store('{¬value, image:"i"}'), "grammar: p.md:5:19: the token of text can have no value | grammar: p.md:5:19: the token of text can have no value");
  assert.equal(store('{n:(254 + 1), value:"v", image:"i"}'), "ok 255 | ok 255");
  assert.equal(store('{value:"v", image:"i"}', '$ {n:(254 + 1), value:"v", image:"i"}'), "ok 255 | ok 255");
});

test("a stored bag keeps the evidence of each of its memberships, until the stage boundary", () => {
  /** @param {string} data @param {string} install */
  const stored = (data, install) => outcome(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {_White_Space, _Script_Latin}", `%rule r $c:_ → {x:${data}}`,
    `%rule text $r:r → {*${install}, value:"v", image:"d"}`, "  %emit"], [{ props: {} }, { props: { _White_Space: true, _Script_Latin: true } }], "_White_Space");
  // An installation without evidence fails at the splat that installs it.
  const lacks = /^grammar: p\.md:6:20: a permission set such as \$INPUTS cannot supply stored engine memberships \| grammar: p\.md:6:20: /;
  assert.equal(stored("$c.select({_White_Space})", "$r'x"), "ok absent | ok bare");
  assert.match(stored("{_White_Space}", "$r'x"), lacks);
  // A selection that keeps no unevidenced membership installs nothing
  // without evidence.
  assert.equal(stored("{_White_Space}", "$r'x.select({_Script_Latin})"), "ok absent | ok absent");
  assert.match(stored("{inside:{_White_Space}}", "$r'x'inside"), lacks);
  assert.match(stored("[{_White_Space}]", "$r'x.union"), lacks);
  assert.equal(stored("[$c.select({_White_Space})]", "$r'x.union"), "ok absent | ok bare");
  assert.equal(stored("{_White_Space, *$c.select({_Script_Latin})}", "$r'x.select({_Script_Latin})"), "ok absent | ok absent");
});

test("the value certificate reads the writer that wins, so a guard that cannot hold writes nothing", () => {
  /** @param {string} term */
  const certified = term => outcome(["%stage main", "%ambiguity-resolution greedy", "%const $DEFAULTS $n ↦ {value:$n.children!'value.join(), image:\"d\"}", "%const $OUTPUTS {}",
    `%rule r _ → ${term}`, "%rule text $r:r → {value:$r'value, image:\"d\"}", "  %conditions $r'value = \"a\"", "  %emit"]);
  assert.equal(certified('{{}? value:"stored"}'), "ok a");
  assert.equal(certified('{(1 = 2)? value:"stored"}'), "ok a");
  assert.equal(certified("{}"), "ok a");
  assert.match(certified('{{K}? value:"stored"}'), /^grammar: p\.md:8:17: the read of the value of \$r in recognition has no proof that the value equals the join of its input/);
});

test("a permission set stored in a token of the stage before installs nothing in the next stage", () => {
  /** @param {boolean} installed @param {string} use */
  const boundary = (installed, use) => outcome(["%stage one", "%ambiguity-resolution greedy", "%const $OUTPUTS {x}", "%rule text {letter}",
    "%rule letter $c:_ → {value:$c'value, image:$c'image, x:{*$INPUTS}}", "  %emit", "%stage two", "%ambiguity-resolution greedy", "%const $OUTPUTS {_White_Space}",
    "%rule text {item}", `%rule item $t:${use} → {${installed ? "*$t'x, " : ""}value:"v", image:"i"}`, "  %emit"]);
  // The payload holds no evidence after the boundary, so the splat that
  // installs it fails there. A text that the rule does not match never
  // reaches the splat.
  assert.equal(boundary(true, "_"), "grammar: p.md:12:20: a permission set such as $INPUTS cannot supply stored engine memberships");
  assert.match(boundary(true, '"z"'), /^rejected: the two stage could not continue at token 0/);
  assert.equal(boundary(false, "_"), "ok v");
  assert.match(boundary(false, '"z"'), /^rejected: the two stage could not continue at token 0/);
});
