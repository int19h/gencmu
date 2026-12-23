// Format 50 checks of a load and of an installation: the evidence of
// stored engine memberships, and the names fingerprints of a cache entry.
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

/**
 * The outcome of one parse of text "a" from a token with keys A and,
 * with evidence, _Script_Latin: "load: MESSAGE", the error message, or "ok"
 * with the engine keys of the published tokens.
 * @param {string[]} lines
 * @param {boolean} [evidence] whether the token has _Script_Latin
 */
function installed(lines, evidence = true) {
  let pipeline;
  try {
    pipeline = pipelineOf(lines);
  } catch (error) {
    return `load: ${/** @type {Error} */ (error).message}`;
  }
  const result = pipeline.parse("a", { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props: { A: true, ...(evidence ? { _Script_Latin: true } : {}) } }] });
  if (!result.ok) return result.error.message;
  return `ok ${(result.stages.at(-1)?.output ?? []).map((/** @type {any} */ token) => [...token.props.keys()].filter(key => key.startsWith("_")).join("+")).join(",")}`;
}

const DEFAULTS = "%const $DEFAULTS $n ↦ {value: $n.children!'value.join(), image: $n.children!'image.join()}";

test("a stored engine membership needs evidence from a node, through every route of a value", () => {
  // Each route installs a permission set with no evidence, which fails at
  // the entry that installs it, also under an empty output mask.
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
    // A literal name gives no evidence, also in the stage defaults and in
    // the actual of a template.
    ["a literal through an alias", ["%const $P {_Script_Latin}", "%rule text {w}", "%rule w A → {*$P}", "%emit"]],
    ["a literal in the stage defaults", ["%const $DEFAULTS $n ↦ {_Script_Latin}", "%rule text {w}", "%rule w A", "%emit"]],
    ["$INPUTS as the actual of a template", ["%rule t(@P) A → {*@P}", "%emit", "%rule text t(= $INPUTS)"]],
  ];
  for (const [name, lines] of staged) {
    const mask = lines.some(line => line.startsWith("%const $OUTPUTS")) ? [] : ["%const $OUTPUTS {}"];
    assert.match(installed([...mask, ...lines], false), PERMISSION, name);
  }
  // A literal engine key written in a constructor fails at load.
  assert.match(installed(["%rule text {w}", "%rule w A → {_Script_Latin}", "%emit"]), /^load: p\.md:\d+:\d+: a constructor cannot write an engine key without provenance/);
  // A node is evidence, and a mask can name an engine key for its selection.
  // A selection of an ordinary key of $INPUTS holds no engine membership.
  for (const lines of [
    ["%rule text {w}", "%rule w A → {*$INPUTS.select({A})}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.select({A, _Script_Latin})}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.select($INPUTS)}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.flags}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {$a'_Script_Latin}", "%emit"],
    ["%rule text $a:A", "%emit $a{*$a.select({_Script_Latin})}"],
  ]) assert.match(installed(["%const $OUTPUTS {*$INPUTS}", DEFAULTS, ...lines]), /^ok /, lines.join(" / "));
});

test("an installation reads the evidence of the actual nodes and values that reach it", async () => {
  const { isRefusal } = await import("../src/format50/refusals.js");
  const mask = ["%const $OUTPUTS {_Script_Latin, B}", DEFAULTS];
  // A capture maps to its nodes, and the children and the tokens of a node
  // are nodes too. Their flags are evidence.
  for (const lines of [
    ["%rule text {w}", "%rule w $a:x → {*$a.children!.flags.union}", "%rule x A", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*$a.tokens!.flags.union}", "%emit"],
    ["%rule text {w}", "%rule w $a:A → {*($INPUTS ∩ $a.flags)}", "%emit"],
  ]) assert.equal(installed([...mask, ...lines]), "ok _Script_Latin", lines.join(" / "));
  // A key of a first-stage token is absent or bare, so its splat fails its
  // type where it runs. A permission set that a node stores fails where a
  // splat installs it, and a membership of the node passes within its stage.
  assert.equal(installed([...mask, "%rule text {w}", "%rule w $a:A → {*$a'x}", "%emit"]), "p.md:7:17: a bag splat needs a bag or node");
  assert.match(installed([...mask, "%rule text {v}", "%rule w A → {x: $INPUTS}", "%rule v $a:w → {*$a'x}", "%emit"]), PERMISSION);
  assert.equal(installed([...mask, "%rule text {v}", "%rule w $c:A → {x: $c.select({_Script_Latin})}", "%rule v $a:w → {*$a'x}", "%emit"]), "ok _Script_Latin");
  // A literal route is an error, not a refusal.
  const literal = pipelineOf([...mask, "%const $P {_Script_Latin}", "%rule text {w}", "%rule w A → {*($P ∪ {B})}", "%emit"])
    .parse("a", { tokens: [{ text: "a", span: [0, 1], source: [0, 1], props: { A: true } }] });
  assert.match(literal.error?.message ?? "", PERMISSION);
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

test("a feature declaration of a replaced stage never runs, and one that runs checks its operations", () => {
  /** @param {string} condition */
  const source = condition => ["```jbogenbau", "%stage main", "%features f", `  %conditions ${condition}`, "%ambiguity-resolution greedy", "%rule text \"x\"",
    "%redefine-stage main", "%ambiguity-resolution greedy", "%rule text \"a\"", "```", ""].join("\n");
  /** @param {Record<string, string>} documents */
  const read = documents => (/** @type {string} */ file) => documents[file] ?? readBundled(file);
  /** @param {() => any} run */
  const outcome = run => { try { run(); return "ok"; } catch (error) { return /** @type {Error} */ (error).message; } };
  // The error of each declaration where its stage decides its features.
  /** @type {[string, string | null][]} */
  const conditions = [
    ["\"x\" ∪ {A}", "p.md:4:19: ∪ requires compatible operands"],
    ["$.without-elision", "p.md:4:16: a %features condition cannot use .without-elision"],
    ["$.preceded-by(A)", "p.md:4:16: a %features condition cannot use .preceded-by"],
    ["$.span.tokens!'value.join(\"x\")", "p.md:4:16: a method has the wrong receiver or arguments"],
    ["$", null],
    ["$.verbatim-text = \"x\"", "p.md:4:16: a %features condition cannot use .verbatim-text"],
  ];
  for (const [condition, error] of conditions) {
    const text = source(condition);
    // A pipeline load discards the declaration with its stage, so it loads.
    const stitched = new Loader50(read({ "p.md": text }));
    assert.equal(stitched.pipeline("p.md").parse("a").ok, true, condition);
    const json = JSON.stringify(stitched.documentDom("p.md", [], true));
    // The document read alone runs no declaration, from its source and from
    // the same DOM supplied.
    assert.equal(outcome(() => new Loader50(read({ "p.md": text })).documentDom("p.md", [])), "ok", condition);
    const supplied = new Loader50(read({}));
    supplied.supplyDom("p.md", json);
    assert.equal(outcome(() => supplied.documentDom("p.md", [])), "ok", `${condition}, supplied`);
    assert.equal(outcome(() => supplied.pipeline("p.md").parse("a")), "ok", `${condition}, supplied to a pipeline`);
    // A stage that keeps the declaration runs it before it parses.
    const kept = new Loader50(read({ "p.md": ["```jbogenbau", "%stage main", "%features f", `  %conditions ${condition}`, "%ambiguity-resolution greedy", "%rule text \"x\"", "```", ""].join("\n") }));
    const result = kept.pipeline("p.md").parse("x");
    assert.equal(result.ok ? null : result.error.message, error, `${condition}, kept`);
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

test("a rule with a group or a try gets a marked refusal in each document that a pipeline reads", async () => {
  const { isRefusal } = await import("../src/format50/refusals.js");
  const head = ["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}"];
  const group = ["%rule text", "%group:", '  | "a"'], plain = '%rule text "a"';
  /** @param {string[][]} documents */
  const errorOf = (...documents) => {
    const [main, included] = documents.map(lines => ["```jbogenbau", ...lines, "```", ""].join("\n"));
    try {
      loaders.loadPipelineSources({ "x/pipeline.md": main, ...(included && { "x/included.md": included }) }, "x/pipeline.md").parse("a");
    } catch (error) {
      return error;
    }
    return null;
  };
  for (const [name, ...documents] of /** @type {[string, ...string[][]][]} */ ([
    ["a group", [...head, ...group]],
    ["a try", [...head, "%rule text", "%try", '  | "a"']],
    ["a clause before the header", [...head, "%rule text", "%conditions $.ends-input", "%group:", '  | "a"', "%group:", '  | "b"']],
    ["a header after a bar", [...head, plain, "%group:", '  | "b"']],
    ["a rule that no parse reaches", [...head, plain, "%rule other", "%try", '  | "a"']],
    ["a rule that a later one replaces", [...head, ...group, '%redefine-rule text "a"']],
    ["an included document", [...head, '%include "included.md"'], group],
  ])) {
    const error = errorOf(...documents);
    assert.ok(isRefusal(error) && /could not continue at token/.test(String(error)), `${name}: ${error}`);
  }
  // A document that is wrong before its first header gets an ordinary error.
  for (const [name, lines] of /** @type {[string, string[]][]} */ ([
    ["a header without a rule", [...head, "%group:", '  | "a"', plain]],
    ["another error before the header", [...head, '%rule text ) "a"', "%rule other", "%group:", '  | "a"']],
    ["a rule without a body before a rule with a header", [...head, "%rule text", "%conditions $.ends-input", "%rule other", "%group:", '  | "a"']],
  ])) {
    const error = errorOf(lines);
    assert.ok(error instanceof Error && !isRefusal(error), `${name}: ${error}`);
  }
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
  // The recognizer cannot read a key set as a literal terminal.
  const refused = errorOf(["%const $K {K}", "%rule text $K"]);
  assert.ok(refused instanceof Error && /cannot yet/.test(refused.message), String(refused));
  assert.equal(isRefusal(refused), true);
  const ordinary = errorOf(["%rule text undefined-rule"]);
  assert.ok(ordinary instanceof Error, String(ordinary));
  assert.equal(isRefusal(ordinary), false);
  // A copy with a new location keeps the mark through its cause.
  assert.equal(isRefusal(/** @type {any} */ (refused).withLocation({ stage: "main" })), true);
});
