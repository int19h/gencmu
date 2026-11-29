// Format 50 load checks: the provenance of stored engine memberships, and
// the names fingerprints of a cache entry.
import test from "node:test";
import assert from "node:assert/strict";
import { fnv1a64 } from "../src/hash.js";
import { Loader50 } from "../src/format50/loader.js";
import { loaderForNotation } from "../src/node.js";
import { readFileSync } from "node:fs";

const loaders = loaderForNotation(50);
/** @param {string[]} lines */
const pipelineOf = lines => loaders.loadPipelineSources({ "p.md": ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", ...lines, "```", ""].join("\n") }, "p.md");
const PERMISSION = /a permission set such as \$INPUTS cannot supply stored engine memberships/;

test("a stored engine membership needs evidence from a node, through every route of a value", () => {
  // A route from $INPUTS reads the permissions of the invocation, so the
  // stage refuses the installation there, before recognition.
  /** @type {[string, string[]][]} */
  const staged = [
    ["a splat of $OUTPUTS made from $INPUTS", ["%const $OUTPUTS {*$INPUTS}", "%rule text {w}", "%rule w A → {*$OUTPUTS}", "%emit"]],
    ["a splat of an alias", ["%const $P $INPUTS", "%rule text {w}", "%rule w A → {*$P}", "%emit"]],
    ["a splat of a function", ["%const $F $n ↦ $INPUTS", "%rule text {w}", "%rule w $a:A → {*$F($a)}", "%emit"]],
    ["a splat of a later version", ["%const $P {B}", "%redefine-const $P {*$P, *$INPUTS}", "%rule text {w}", "%rule w A → {*$P}", "%emit"]],
    ["a splat of a union", ["%const $P {B}", "%rule text {w}", "%rule w A → {*($P ∪ $INPUTS)}", "%emit"]],
    ["a copy from $INPUTS", ["%rule text {w}", "%rule w A → {$INPUTS'_Script_Latin}", "%emit"]],
    ["a copy from an alias", ["%const $P $INPUTS", "%rule text {w}", "%rule w A → {$P'_Script_Latin}", "%emit"]],
    ["the stage defaults", ["%const $DEFAULTS $n ↦ {*$INPUTS}", "%rule text {w}", "%rule w A", "%emit"]],
    ["the stage defaults through an alias", ["%const $P $INPUTS", "%const $DEFAULTS $n ↦ {*$P}", "%rule text {w}", "%rule w A", "%emit"]],
    ["a braced item", ["%rule text $a:A", "%emit $a{*$INPUTS}"]],
    ["a braced item through an alias", ["%const $P $INPUTS", "%rule text $a:A", "%emit $a{*$P}"]],
    ["a braced item over the node", ["%rule text A", "%emit ${*$INPUTS}"]],
    ["an insertion", ["%rule text A", "%emit ε{value: \"x\", image: \"x\", *$INPUTS}"]],
    ["a copy in a braced item", ["%rule text $a:A", "%emit $a{$INPUTS'_Script_Latin}"]],
  ];
  for (const [name, lines] of staged) {
    const result = pipelineOf(lines).parse("a", { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props: { A: true } }] });
    assert.match(result.error?.message ?? "", PERMISSION, name);
  }
  // A literal name gives no evidence, and the load finds it.
  assert.throws(() => pipelineOf(["%const $P {_Script_Latin}", "%rule text {w}", "%rule w A → {*$P}", "%emit"]), PERMISSION);
  assert.throws(() => pipelineOf(["%const $DEFAULTS $n ↦ {_Script_Latin}", "%rule text {w}", "%rule w A", "%emit"]),
    /a constructor cannot write the engine key _Script_Latin/);
  // A template argument cannot carry $INPUTS into recognition.
  assert.throws(() => pipelineOf(["%rule t(@P) A → {*@P}", "%emit", "%rule text t($INPUTS)"]),
    /cannot yet read \$INPUTS, which the engine gives to the stage after recognition/);
  // A node is evidence, and a mask can name an engine key for its selection.
  // A selection of an ordinary key of $INPUTS holds no engine membership.
  for (const lines of [
    ["%rule text {w}", "%rule w A → {*$INPUTS.select({A})}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.select({A, _Script_Latin})}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.select($INPUTS)}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a}", "%emit"],
    ["%const $OUTPUTS {*$INPUTS}", "%rule text {w}", "%rule w $a:A → {*$a.flags}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {$a'_Script_Latin}", "%emit"],
    ["%rule text $a:A", "%emit $a{*$a.select({_Script_Latin})}"],
  ]) assert.doesNotThrow(() => pipelineOf(lines), lines.join(" / "));
});

test("the provenance check reads what the evaluator can tell, and refuses what it cannot", async () => {
  const { isRefusal } = await import("../src/format50/refusals.js");
  // A capture maps to its nodes, and the children and the tokens of a node
  // are nodes too. Their flags are evidence.
  for (const lines of [
    ["%rule text {w}", "%rule w A [$t:w] → {*$t!.flags.union}", "%emit"],
    ["%rule text {w}", "%rule w A {$t:B} → {*$t!.flags.union}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.children!.flags.union}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.tokens!.flags.union}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*($INPUTS ∩ $a.flags)}", "%emit"],
  ]) assert.doesNotThrow(() => pipelineOf(lines), lines.join(" / "));
  // A key of a first-stage token is absent or bare, so its splat fails its
  // type. A permission set that a node stores fails where a splat installs
  // it, and a membership of the node passes within its stage.
  assert.throws(() => pipelineOf(["%rule text {w}", "%rule w $a:A → {*$a'x}", "%emit"]), /a bag splat needs a bag or node/);
  const stored = pipelineOf(["%rule text {v}", "%rule w A → {x: $INPUTS}", "%rule v $a:w → {*$a'x}", "%emit"]);
  assert.match(stored.parse("a", { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props: { A: true } }] }).error?.message ?? "", PERMISSION);
  assert.doesNotThrow(() => pipelineOf(["%rule text {v}", "%rule w $c:A → {x: $c.select({_Script_Latin})}", "%rule v $a:w → {*$a'x}", "%emit"]));
  // A literal route is an error, not a refusal.
  assert.throws(() => pipelineOf(["%const $P {_Script_Latin}", "%rule text {w}", "%rule w A → {*($P ∪ {B})}", "%emit"]),
    (/** @type {any} */ error) => !isRefusal(error) && PERMISSION.test(error.message));
  // A name with no definition fails at its own site, also where a method,
  // a map or a property reads it.
  for (const term of ['{*$T.classify("a")}', "{*$T!.flags.union}", "{*$T'x}"]) {
    assert.throws(() => pipelineOf(["%rule text {w}", `%rule w $a:A → ${term}`, "%emit"]),
      (/** @type {any} */ error) => !isRefusal(error) && /\$T is not defined in stage main/.test(error.message), term);
  }
});

test("a cache entry made with other names resources is a miss", () => {
  const path = "grammars50/fam/pipeline.md";
  const names = "grammars50/fam/names.txt";
  const document = ["```jbogenbau", '%names "names.txt"', "%stage main", "%ambiguity-resolution greedy", '%rule text "‹TEST PRIVATE SCALAR›"', "```", ""].join("\n");
  const first = "unicode-names 15.1.0\nname E000 TEST PRIVATE SCALAR\n";
  const second = "unicode-names 15.1.0\nname E001 TEST PRIVATE SCALAR\n";
  /** @param {Map<string, string>} files */
  const loaderOver = files => new Loader50(file => files.has(file) ? files.get(file) : readBundled(file), file => files.has(file));
  // The entry that a loader with the first resource writes.
  const writer = loaderOver(new Map([[path, document], [names, first]]));
  const entry = writer.readDocument(document, path, []);
  assert.ok(entry.names, "the entry records its names dependency");
  const cache = JSON.stringify({
    format: 50, bootstrap: writer.bootstrapHash, unicode: writer.unicodeHash, properties: writer.propertiesHash,
    bundledNames: {}, documents: { [path]: entry },
  });
  for (const [resource, scalar, hit] of [[first, "", true], [second, "", false]]) {
    const loader = loaderOver(new Map([[path, document], [names, resource], ["data/preparsed50/fam.json", cache]]));
    const pipeline = loader.pipeline(path);
    assert.equal(loader.cacheHits.includes(path), hit, `a hit with ${JSON.stringify(scalar)}`);
    assert.equal(pipeline.parse(scalar).ok, true, `the text ${JSON.stringify(scalar)} parses`);
  }
  assert.equal(fnv1a64(first) === fnv1a64(second), false);
});

/** @type {Map<string, string | undefined>} */
const bundledTexts = new Map();

/**
 * A file of this package, as the bundled loader reads it.
 * @param {string} file
 */
function readBundled(file) {
  if (!bundledTexts.has(file)) {
    const relative = file === "data/unicode/unicode-names-reference.txt" ? "data/unicode/unicode-names.txt" : file;
    let text;
    try {
      text = readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");
    } catch {
      text = undefined;
    }
    bundledTexts.set(file, text);
  }
  return bundledTexts.get(file);
}

test("a supplied document gets the checks of the context that reads it", () => {
  /** @param {string} condition */
  const source = condition => ["```jbogenbau", "%stage main", "%features f", `  %conditions ${condition}`, "%ambiguity-resolution greedy", "%rule text \"x\"",
    "%redefine-stage main", "%ambiguity-resolution greedy", "%rule text \"a\"", "```", ""].join("\n");
  /** @param {Record<string, string>} documents */
  const read = documents => (/** @type {string} */ file) => documents[file] ?? readBundled(file);
  /** @param {() => any} run */
  const outcome = run => { try { run(); return "ok"; } catch (error) { return /** @type {Error} */ (error).message; } };
  /** @type {[string, RegExp | null][]} */
  const conditions = [
    ["\"x\" ∪ {A}", /∪ requires compatible operands/],
    ["$.without-elision", /a method has the wrong receiver or arguments/],
    ["$.preceded-by(A)", /a method has the wrong receiver or arguments/],
    ["$.span.tokens!'value.join(\"x\")", /a method has the wrong receiver or arguments/],
    ["$", null],
    ["$.verbatim-text = \"x\"", null],
  ];
  for (const [condition, error] of conditions) {
    const text = source(condition);
    // A pipeline load discards the declaration with its stage, so it loads.
    const stitched = new Loader50(read({ "p.md": text }));
    assert.equal(stitched.pipeline("p.md").parse("a").ok, true, condition);
    const json = JSON.stringify(stitched.documentDom("p.md", [], true));
    // The document read alone checks the declaration, from its source and
    // from the same DOM supplied.
    const alone = outcome(() => new Loader50(read({ "p.md": text })).documentDom("p.md", []));
    const supplied = new Loader50(read({}));
    supplied.supplyDom("p.md", json);
    const suppliedAlone = outcome(() => supplied.documentDom("p.md", []));
    if (error) {
      assert.match(alone, error, condition);
      assert.match(suppliedAlone, error, `${condition}, supplied`);
    } else {
      assert.equal(alone, "ok", condition);
      assert.equal(suppliedAlone, "ok", `${condition}, supplied`);
    }
    assert.equal(outcome(() => supplied.pipeline("p.md").parse("a")), "ok", `${condition}, supplied to a pipeline`);
  }
});

test("a supplied document replaces every cached read of its path, a read that found nothing included", () => {
  const bundled = (/** @type {string} */ file) => {
    try {
      return readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    } catch {
      return undefined;
    }
  };
  /** @param {Record<string, string>} sources */
  const loaderOf = sources => new Loader50(file => sources[file] ?? bundled(file), file => file in sources);
  const fence = (/** @type {string} */ rule) => ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", rule, "```", ""].join("\n");
  const replacement = JSON.stringify(loaderOf({ "q.md": fence("%rule text \"b\"") }).documentDom("q.md", [], false));
  /** @param {any} dom */
  const literal = dom => dom?.rules?.find((/** @type {any} */ rule) => rule.name === "text")?.alternatives?.[0]?.expr?.literal?.string;
  /** @param {Loader50} loader */
  const verdicts = loader => {
    const pipeline = loader.pipeline("p.md");
    return [pipeline.parse("a").ok, pipeline.parse("b").ok];
  };
  /** @type {[string, (loader: Loader50) => void][]} */
  const histories = [
    ["a fresh loader", () => {}],
    ["after both reads", loader => { loader.documentDom("p.md", [], false); loader.pipeline("p.md"); }],
    ["after a read of the document alone", loader => { loader.documentDom("p.md", [], false); }],
    ["after a pipeline", loader => { loader.pipeline("p.md"); }],
  ];
  for (const [name, warm] of histories) {
    const loader = loaderOf({ "p.md": fence("%rule text \"a\"") });
    warm(loader);
    loader.supplyDom("p.md", replacement);
    assert.equal(literal(loader.documentDom("p.md", [], false)), "b", `${name}: the document alone`);
    assert.deepEqual(verdicts(loader), [false, true], `${name}: a new pipeline`);
  }
  const loader = loaderOf({});
  assert.equal(loader.documentDom("p.md", [], false), undefined, "no source");
  loader.supplyDom("p.md", replacement);
  assert.equal(literal(loader.documentDom("p.md", [], false)), "b", "a read that found nothing");
  assert.deepEqual(verdicts(loader), [false, true], "a new pipeline after a read that found nothing");
});

test("a precise refusal carries its mark, and an ordinary error does not", async () => {
  const { isRefusal } = await import("../src/format50/refusals.js");
  /** @param {string[]} lines */
  const errorOf = lines => {
    try {
      pipelineOf(lines);
    } catch (error) {
      return error;
    }
    return null;
  };
  // The recognizer cannot compute a string that a tag term of a filter reads.
  const refused = errorOf(["%rule v $a:_ → {($a'value.split(\"x\").join(\"-\") = \"a\")? K}", "%rule text v<K>"]);
  assert.ok(refused instanceof Error && /cannot yet/.test(refused.message), String(refused));
  assert.equal(isRefusal(refused), true);
  const ordinary = errorOf(["%rule text undefined-rule"]);
  assert.ok(ordinary instanceof Error, String(ordinary));
  assert.equal(isRefusal(ordinary), false);
  // A copy with a new location keeps the mark through its cause.
  assert.equal(isRefusal(/** @type {any} */ (refused).withLocation({ stage: "main" })), true);
});
