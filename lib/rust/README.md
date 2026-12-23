# gencmu for Rust

gencmu is a parser for Lojban and other loglangs. Its grammars are literate Markdown documents, loaded at runtime. A literate grammar document mixes prose with grammar rules. This crate is the Rust library of [gencmu](https://github.com/int19h/gencmu). A clean-room implementation uses the specification alone.

The crate is a clean-room implementation of the engine specification, `docs/engine.md`, with no dependencies at all. The crate embeds the grammars that it bundles. An API is the operations that a library exposes.

The minimum supported Rust version is 1.75.

```rust
// in a function that returns Result<_, gencmu::Error>
let pipeline = gencmu::load_pipeline("lojban/cll")?;
let result = pipeline.parse("mi klama le zarci", &gencmu::ParseOptions::default())?;
if result.ok {
    println!("{}", gencmu::to_brackets(&result, true));
} else if let Some(error) = &result.error {
    println!("{error}");
}
println!("{}", gencmu::to_json(&result));
```

`bundled_pipelines()` lists bundled names without parsing their documents. Names use two or more lowercase path segments, as in `lojban/cll`. Invalid or absent bundled names cause usage errors.

A caller can enable or disable an unknown feature name. Unknown names do not change grammar behavior. Naming one feature in both lists is a usage error.

## Loading a pipeline

`load_pipeline(name)` loads a bundled pipeline, the pipeline document `grammars/NAME/pipeline.md`. `load_pipeline_file(path)` loads a pipeline document from disk, and finds the documents that it includes relative to it. `load_pipeline_sources(sources, pipeline)` loads documents held in memory, from any iterable of `(path, text)` pairs. Each returns `Result<Pipeline, gencmu::Error>`. A tie while the notation reads a document is an error of the kind `ErrorKind::Grammar` that names the document, with no line or column.

## Parsing

- `Pipeline::parse(&self, text, &ParseOptions) -> Result<ParseResult, Error>` parses a text. A text that does not parse is a result whose `ok` is false. The same holds for a grammar defect found while parsing, such as an entry that adds a class twice under the selected features. The `Error` is for a mistake of the caller. Examples are an unknown stage in `until`, and a feature named both to turn on and to turn off.
- `ParseOptions` has `features`, `without_features`, `until` and `elision_only`. `features` names the features to turn on, besides the pipeline's own. `without_features` names features to disable, including unconditional defaults.
- `Pipeline::features()` lists the features of the pipeline in code point order, the gates of its classifiers' entries included. Each is a `Feature` with its `name`, its `kind` (`FeatureKind::Gate` or `FeatureKind::Warning`), and whether the pipeline turns it on by `default`.

Warning codes are selectable features. Error codes are absent from the feature list and cannot appear in `%features` declarations. Caller feature lists do not affect error codes. One name cannot serve different roles across stages.

A `FeatureConflict` result names a disabled feature whose conditional declaration holds for the stage input. Its `stage` and `feature` fields identify the conflict.

## Results

- `to_json(&result)` writes the canonical JSON of `docs/output.md`.
- `to_brackets(&result, show_elided)` renders the tree as brackets. It shows each token by its image. A token with attachments is a group of its before-attachments, its image and its after-attachments, so `mi ui klama` in the `lojban/cll` pipeline is `([mi ui] klama)`.
- A `ParseResult` owns its stages, tree, error, and warnings. Each stage has its input and output tokens, verdict, and optional witness. A tied stage has no output. If its messages evaluate, its error reports `Ambiguous` with reason `Tie` and two readings.

  `AmbiguityReason::ElisionOnly` identifies a failure of the check of `elision-only`. Its `witness` holds the pair of actions where the readings first differ (engine §7.10). `Action::Elided` records a terminator that the check wrote back.

  An error whose `kind` is `ParseErrorKind::Grammar` and whose `code` is `Some(ErrorCode::ElisionWitnessLost)` marks a library defect. The check loses the stage's chosen derivation (engine §7.9). Such an error also has `chosen`, the stage's chosen tree, and `completion`, the terminators that the check wrote back. Each `Restoration` has its `terminal`, input position `at`, and the empty `source` of its elided node.

  A terminator with a default from `≝` or an equality test also has its `value`, including an explicit empty string. The JSON writes them after the message, as `docs/output.md` says. Other parse-result errors have no `code`, no `chosen` and an empty `completion`. Ranked-choice load errors use the separate diagnostic schema of `docs/output.md`.

  A token has its `text`, `value`, `image`, tags, span, and source range. Its `value` controls string terminals and value tests. Its `image` controls renderings for people. Both are exact strings, including an explicit empty string. Constituent and item recipes assign these channels. A missing image recipe follows the selected value recipe.

  A token also has its attachments, `before` and `after`. These are tokens that belong to it and that no later stage reads, such as the indicators after a word. Each is an `Attachment`, a token without a span, with attachments of its own. Both lists are empty unless an emission gives the token attachments.

  Tokens carry `errors` and `warnings` to later stages. Each diagnostic records its `stage`, `code`, `rule`, `span`, `source`, and `message`. When an emission produces no tokens, stage-level lists retain its unowned diagnostics. `%erased` drops diagnostics from its subtree. `%suppress-warnings` suppresses matching warning codes on its occurrence and descendants. Disabled or suppressed warnings evaluate no message.

  The reporting stage collects diagnostics in preorder, after pending earlier stage-level diagnostics. A token leaf supplies its carried lists in their stored order. Carrier diagnostics precede attachment groups within each stored list. Each attachment group uses raising stage and source occurrence order across its whole capture. The reporting stage is the stage that `until` names, or the last stage without `until`.

  Counted errors give `ParseErrorKind::Reported`, with named reports in `ParseError::errors`. The reporting stage keeps its tree, output, and verdict. Earlier stages continue despite chosen errors. Other error results have a null result tree. A direct ranked-option error can carry default rejection evidence in its `rejection` member.

  The recipe language has no message that can fail. Engine §12.1 defines the guard for a failure.

  Verdicts count only derivations with the best three-part measure. The measure minimizes blamed source width, then errors without a source, then maximizes the error count. Carried errors retain their fixed charges. Erased completions with equal observable state collapse and keep one interior as their shown tree.

  The `Warning` type represents either diagnostic kind. `Warning::new` constructs a public diagnostic. The engine alone assigns its private identity and charge.

  Source positions count Unicode code points. Spans and token indices count tokens of the relevant stage.

  A shared `BTreeSet<String>` backs the mutable `Tags` set. `Tags` copies shared storage before mutation. `Deref` and `DerefMut` expose the standard set methods. `From` converts owned `BTreeSet<String>` values in both directions.

  Stage zero stores every available Unicode property membership from the configured character resources. Later stages read those stored tags without reclassifying changed values. Grammar recipes supply normalization.

Stage zero applies Unicode Normalization Form D (NFD), the canonical decomposition of the input. It uses the bundled Unicode table or the caller's replacement table. Each decomposed scalar keeps its original source and text. Its value and image hold the decomposed scalar. Source ranges can overlap or appear out of order after decomposition. Caller tokens skip stage zero and keep their supplied strings.

Grammar documents decompose too. Escaped scalars inside strings remain exact. Resource paths decode escapes without decomposition. The cache requires matching document, bootstrap, Unicode, properties, and required names fingerprints.

The method `.decomposed-source-text` decomposes the original source text of a span with the configured table. It works in conditions and recipes. It also works on restored spans, where synthetic omissions add no source text. `.source-text` and `.verbatim-text` keep the original spelling.


Lowering can find grammar defects for the features of a parse. Examples include a chain beside another alternative or a repeated item that can match no tokens. The pipeline loads, but parsing returns a result whose error has kind `ParseErrorKind::Grammar` and the stage's name. It does not return an `Error`. Its message begins with the document, line and column of the definition that wrote the alternative at fault, as `g.md:4:1:`.

An error production that can match no tokens fails during loading. The structural test treats gates as present and ignores conditions and tests. Empty warnings remain legal.

`Pipeline` is `Send` and `Sync`, so threads can share one pipeline freely.

## Tools

For tests and tools: `Pipeline::parse_tokens` feeds tokens straight to the first stage. An `InputToken` has optional `value` and `image` fields. Each absent field defaults independently to its `text`. An `InputToken` has no attachments because a caller cannot supply them. Empty `errors` and `warnings` lists are accepted. A nonempty diagnostic list causes a usage error.

A DOM (document object model) is the parsed form of a grammar document. `gencmu::tools` reads a grammar document into a DOM. It tests that DOM as a preparsed DOM. It also splices bundled pipelines into stages and computes the hashes for the DOM cache. `gencmu::tools::DOM_FORMAT` is the version of the DOM's shape, which every cache key holds.

A DOM holds the document's constants, classifiers and implications as the document writes them, never their values. The loader gives each constant its value when it stitches a stage. A stage resolves its classifiers for the features of each parse, once for each set of features.

The DOM format is 49. The result format is 17. Braces are a `repeat`, with a `separator` for `{x / s}`. A chain has `chain` set to `left` or `right` and forms its alternative's whole expression. An elidable optional, `[+T x]`, is an `optional` with `elidable`.

`$x.parse(C)` supplies a forest of query witnesses for body `C`. One outer `…` selects a prefix or suffix. `…` at both outer edges selects a part. `.error-free` excludes carried errors outside erased parts. Ordinary witnesses allow carried errors. Both forms exclude unerased own error rules.

`$x.without-elision` restores the terminators omitted inside `$x` for a query that preserves those closes. A close records an omitted terminal and its boundary. The method takes one bare capture. `$x.without-elision.onward` extends the query through the following input.

`$x.without-elision-except(family)` takes a bare capture and one ordinary rule name or exact instance. The family permits extra closes from optionals that its members own. Each extra close needs a kept token or record on both sides inside the shared stretch. `.onward` preserves this permission. Other span methods drop it. Family membership follows the final written rules, before feature gates or lowering.

The Rust API exposes definition changes through `Pipeline::changes`. Rejections can name a failed boundary condition through `ParseError::boundary`. `Pipeline::ranking_reports` classifies each written erasure as semantic or inert. Its notes describe queries that reach error rules, unused suppression codes, and large expansions of guarded tags. `format_ranking_reports` formats these notes as text.

A capture wraps one symbol or splice. An elidable optional can capture its lone terminator with `[$j:+T]`. Flat braces can hold item captures, including inside a chain. Other captures cannot stand inside a chain.

A production holds each capture name once. A production can have any number of captures. Each capture forms part of the identity of a recognizer item. A capture whose rule can end in many places multiplies items (engine §4).

## Development

The crate's `grammars/` and `data/` directories are copies of those source trees in the repository. Do not edit these copies. After you change either source tree, run `node tools/sync.js` from the repository root.

`cargo test` uses optimization level 3, both locally and in CI. The standard Rust test harness runs each shared engine and notation fixture as a separate test. The harness defaults to the number of available CPUs.

From `lib/rust`, run these commands:

```sh
cargo test
cargo test -- --test-threads=4
GENCMU_CORPUS_WORKERS=1 cargo test -- --test-threads=1
CARGO_PROFILE_TEST_OPT_LEVEL=0 cargo test --test engine engine_case_deep_left_recursion -- --nocapture
```

`RUST_TEST_THREADS` also sets the harness concurrency. The corpus keeps its separate pool, which `GENCMU_CORPUS_WORKERS` controls. The last command disables optimization for one test, so you can investigate it with a debug build. Use a lowercase fixture name, with hyphens replaced by underscores and the `engine_case_` prefix. Cargo regenerates the list of tests when you add or remove a fixture.

The build script discovers shared fixtures only when the corresponding integration test exists inside the crate. The published crate excludes those tests, so dependency builds read no fixtures outside the crate.

From `lib/rust`, make sure that the packaged crate builds beside unrelated consumer fixtures:

```sh
cargo package
sh ../../tools/check-rust-package.sh target/package/gencmu-*.crate
```

The script unpacks the archive into a temporary consumer and runs `cargo build --offline` with a fresh target directory. The consumer has engine and notation fixtures whose names collide after test-name conversion. Both Rust CI versions run this procedure.

The shared engine runner enables `gencmu::tools::with_family_conformance` on each case thread. This hidden test hook compares every eligible family witness with an independent deletion test. It restores the prior switch when the case ends, including after a panic. Growth tests retain only the production summaries. For a direct engine test, wrap the parse in `gencmu::tools::with_family_conformance`.

`cargo test` runs these tests:

- The shared engine and notation cases of the repository's `tests/`, apart from cases with supplied fields that `InputToken` cannot express. The runner prints the reason for each skip
- All 19,074 Unicode 15.1 normalization rows and every scalar omitted from part 1
- The bootstrap fixpoint
- The DOM cache
- The API
- Local stage equivalents for unavailable caller source ranges, with unchanged downstream assertions
- The core sample of the Lojban corpus
- The ranking property test in `tests/ranking.rs` compares results with every derivation of small random grammars. These grammars contain optionals, marked optionals, flat braces, separated lists, and chains.
- The tests in `tests/engine.rs` compare the place and order of lowering errors. The tests in `src/earley.rs` measure captures with many ends, which keep one completed item per end.
- The eligibility property test in `src/eligible.rs` searches eligible proof trees for small random grammars. These grammars contain chained elidable optionals.
- The tests examine invariants of canonical results from shared cases. Examples include ties and ambiguous errors without positions. Other tests supply broken results to these tests.
- The witness of the check of `elision-only` (tests/README.md). The runners of the shared cases and of the corpus fail any result with the error `elision-witness-lost`. They also ask the hidden hook `gencmu::tools::with_elision_checks`, after each check, whether the check kept the chosen derivation, mapped to the reconstructed input. Every check marks that derivation's links before it ranks, whether or not a test watches it. The hook observes that runtime tracking.

  Its own ranking then says whether it counted them, and where its readings stand against them. The library's own tests lose that witness on purpose with `gencmu::tools::losing_witness`, which the documented API does not name. They also turn on faults of the library's own paths in the check with `gencmu::tools::with_fault`. `tests/faults.rs` shows that the shared cases catch each one, through the result or through the hook alone (tests/README.md).

`GENCMU_PROPERTY_CASES` and `GENCMU_PROPERTY_SEED` run a larger sweep.

`cargo test --release --test corpus` runs the core sample of the corpus. `GENCMU_CORPUS` selects other cases. `main` selects the main corpus in `tests/corpus/`, `extra` selects the extra corpus in `tests/corpus-extra/`, and `full` selects both. The default is `core`. A value that is none of these four fails. The runner uses `GENCMU_CORPUS_WORKERS` threads. By default, the number of threads is one fewer than the number of cores.

Set `GENCMU_BOUNDARY_SPLITS` to a log path when you run the corpus to record admission groups that retain lower options. Each entry names the case, recognition, group span, and prefix context. An empty file means that no such group survives in the run. `gencmu::tools::with_slot_statistics` exposes the same reports for focused tests.

The crate uses the MIT License.
