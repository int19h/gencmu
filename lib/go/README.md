# gencmu for Go

[gencmu](../../README.md) is a parser for Lojban and other loglangs. This is its Go library. A literate grammar document mixes prose with grammar rules. The library loads these Markdown documents at runtime.

It implements [`docs/engine.md`](../../docs/engine.md) from the specification alone, with the standard library only. It embeds the bundled grammars. An API is the operations that a library exposes.

CI runs automated tests for every change. The module states Go 1.22, and CI tests it on 1.22 and the current stable release. The code needs generics and the `min` builtin (1.21). It is also written for the per-iteration loop variables of 1.22. Long-lived distributions such as Ubuntu 24.04 package 1.22 too. Users of these distributions can build the module with their packaged toolchain.

```go
import gencmu "github.com/int19h/gencmu/lib/go"

pipeline, err := gencmu.LoadPipeline("lojban/cll")
if err != nil {
	log.Fatal(err) // a *gencmu.Error, with document, line and column
}
result, err := pipeline.Parse("mi klama le zarci", gencmu.ParseOptions{})
if err != nil {
	log.Fatal(err) // a caller's mistake, such as an unknown stage
}
if !result.OK {
	fmt.Println(result.Error.Message)
}
fmt.Println(gencmu.Brackets(result, gencmu.BracketOptions{ShowElided: true}))
data, _ := gencmu.MarshalResult(result) // canonical JSON, docs/output.md
```

`BundledPipelines()` lists bundled names without parsing their documents. Names use two or more lowercase path segments, as in `lojban/cll`. Invalid or absent bundled names cause usage errors.

A caller can enable or disable an unknown feature name. Unknown names do not change grammar behavior. Naming one feature in both lists is a usage error.

## Loading a pipeline

- `LoadPipeline(name)` loads a bundled pipeline. `name` is the directory path `NAME` of `grammars/NAME/pipeline.md`.
- `LoadPipelineFile(path)` loads a pipeline document from disk. The loader finds its grammar documents relative to it. A document that is not valid UTF-8 is a load error of kind `grammar`.
- `LoadPipelineSources(sources, pipeline)` loads documents held in memory, a map from `/`-separated path to text. The map can hold its own `data/unicode/unicode.txt` and `data/preparsed/FAMILY.json` files. The bundled ones fill in the rest. A `data/unicode/unicode.txt` in the map replaces the bundled table entirely, White_Space included (`docs/api.md`).

  For each of the three, a tie while the notation reads a grammar document is a load error of kind `grammar`. It names the document, and it has no line or column (engine §8).

## Parsing

`(*Pipeline).Parse(text, ParseOptions{Features, WithoutFeatures, Until, ElisionOnly})` parses a text. A text that is not valid UTF-8 is a usage error. The `Warnings` of a result form its reporting collection. This collection includes carried warnings and enabled, unsuppressed warning rules.

A `feature-conflict` result names a disabled feature whose conditional declaration holds for the stage input. Its `Stage` and `Feature` fields identify the conflict.

`(*Pipeline).Features()` lists the features of the pipeline, the gates of its classifiers' entries included. Each is a `Feature` with `Name`, `Kind` (`gate` or `warning`) and `Default`. `Default` says whether the pipeline turns the feature on. Warning features use their warning rule's code.

`$x.parse(C)` reads a forest of query witnesses for body `C`. One outer `…` selects a prefix or suffix. `…` at both outer edges selects a part. `.error-free` excludes carried errors outside erased parts. Ordinary witnesses allow carried errors. Both forms exclude unerased own error rules.

`$x.without-elision` and `$x.without-elision-except(F)` restore captured omitted terminators for an aligned query.

A close family is a set of rules. `F` names that family through its written rule references, as [engine §2.2](../../docs/engine.md#22-close-families) defines. The family method permits extra witness closes that family members own. Each extra close needs a kept token or candidate record on each side. The query preserves every candidate close and ranked block.

`.onward` extends either restored query through the original following input and retains its family. Other span methods return ordinary spans. Parse results use format 17. `RankingReports()` gives static notes about ranking, diagnostics, and semantic or inert erasures. `FormatRankingReports` renders those notes.

Boundary atoms `$x.followed-by(S)` and `$x.preceded-by(S)` read neighbors of the parse that the condition belongs to. These boundary conditions filter candidate derivations before ranking. In an emission item, they read the chosen tree. Their target accepts rule names and terminal names. Constituent tags can use these atoms as guards with literal tag sets.

`.ends-input` tests the end of the current input. The steps of `%ambiguity-resolution`, such as `leftmost-longest #·text` and `fewest #·link<Link>`, compare nodes that match their patterns. A rejected result can name its failed condition through `Error.Boundary`.

For tests and tools, `(*Pipeline).ParseTokens(text, tokens, options)` feeds `[]InputToken` to the first stage. `Value` and `Image` are optional `*string` fields. A nil pointer defaults to `Text`. A pointer to an empty string preserves that empty string.

The API copies the tokens and leaves the caller's records unchanged. Nonempty `Before`, `After`, `Errors`, or `Warnings` fields cause a usage error. Empty attachment and diagnostic lists are accepted.


## Results

A text that a stage reads in two or more best ways is a tie. If its messages evaluate, the result reports `ambiguous` with `Reason` `tie` and two `Readings`. The stage has verdict `tie`, a `Witness`, and no output. The recipe language has no message that can fail. Engine §12.1 defines the guard for a failure. The `Reason` of an `ElisionOnly` error is `elision-only`.

A text that does not parse gives a result whose `OK` is false. Its error kind is `rejected`, `ambiguous`, `feature-conflict`, `reported`, or `grammar` (`docs/api.md`).

Ranking first minimizes blamed source width, then sourceless errors, then maximizes the error count. Carried errors keep their original charges. A losing measure does not affect the verdict.

Earlier stages emit despite chosen errors. Erasure removes their diagnostics from later reporting. When `Until` is empty, the reporting stage is the last stage. Otherwise, it is the named stage.

If errors still count there, the result has kind `reported`. It retains its tree, verdict, and stage output, with ordered `Errors`. Every other error result has a null `Tree`.

Each named error and warning has `Stage`, `Code`, `Rule`, `Span`, `Source`, and an evaluated `Message`. Each code equals its rule name. A directly ranked error can also carry `Rejection` evidence from its competitors.

Reports visit the chosen derivation in preorder. A token leaf supplies its stored diagnostic lists in their existing order. Suppression removes warnings from the owning occurrence and its descendants.

Emitted tokens carry `Errors` and `Warnings` to later stages. An empty emission retains unowned diagnostics in the stage fields of those names. A `grammar` ending retains evaluated messages outside erased subtrees and carried diagnostics from the whole input.

Lowering can find grammar defects for a parse's features (engine §3). Examples include a chain `{... x / s}` beside another alternative, or a repeated item that can match no tokens. The pipeline loads. Parsing returns a result whose `Error` has kind `grammar`. The separate returned error is nil. The result error's `Message` starts with the faulty definition's document, line, and column, as `g.md:3:1:`.

An error of kind `grammar` with the `Code` `elision-witness-lost` (`CodeElisionWitnessLost`) marks a defect of the library in the check of `elision-only`. It also has `Chosen`, the stage's chosen tree, and `Completion`, the terminators that the check wrote back (engine §7.9). The canonical JSON writes `Chosen` and `Completion` as `chosen` and `completion` (`docs/output.md`).

Each `Restoration` has `Terminal`, `At`, and `Source`. Its `Value` holds the default from `≝` or an equality test, including an explicit empty string. `Tested` records whether a default exists. Without a default, `Value` is also empty. An ambiguous error of `elision-only` also has `Witness`, the pair of actions where its readings first differ.

Such an action can have `Elided`, a read of a terminator that the check wrote back (engine §7.10). Other parse-result errors have no `Code`. Ranked-choice load errors use the separate diagnostic schema of `docs/output.md`.


`MarshalResult(result)` writes the canonical JSON.

`Brackets(result, BracketOptions{ShowElided})` renders the tree as nested groups. It shows each token by its `Image`. A token with attachments is a group of its before-attachments, its image and its after-attachments, so `mi ui klama` is `([mi ui] klama)` in the `lojban/cll` pipeline.

A `*Pipeline` is safe for concurrent use. Source positions count Unicode code points. Spans and token indices count tokens of the relevant stage.

The `Tags` of a `Token` or a `Node` are a `[]string` in code point order. Each tag appears once. User tags start with an uppercase ASCII letter. Canonical Unicode tags include `_General_Category_Letter`, `_General_Category_Lowercase_Letter`, and `_White_Space`.

A `Token` has `Value`, the string that recognition reads, and `Image`, the string that brackets show. Both strings remain exact. Each grammar recipe computes its chosen output channel. Ordinary concatenation adds no separator. The engine applies no lowercase conversion, comma removal, or pause join.

Stage zero applies Unicode Normalization Form D (NFD). NFD splits precomposed characters and orders their combining marks. The shared Unicode table supplies all mappings and combining classes. The engine keeps the original text and source positions. `ParseTokens` bypasses decomposition.

Each stage-zero token stores every available Unicode property membership from the configured character resources. Later stages read those stored tags without reclassifying changed values.

Grammar documents use the same decomposition. Escaped scalars inside strings remain exact. Resource paths decode escapes without decomposition. The `.decomposed-source-text` method decomposes the original source text of a span.

The cache requires DOM format 49 and matching document, bootstrap, Unicode, properties, and required names fingerprints. Fingerprints use 64-bit FNV-1a over resource text.

A `Token` also has its attachments, `Before` and `After` (engine §11). These are tokens that belong to it and that no later stage reads, such as the indicators after a word. They are nil when there are none. An attached token has no span: its `Span` is zero, and the canonical JSON leaves it out.

## The resource copies

`node tools/sync.js`, run from the repository root, copies the repository's `grammars/` and `data/` trees into this module. The copies exist because `embed` cannot reach outside the module and refuses symbolic links. Do not edit them. After you change either source tree, run `node tools/sync.js` from the repository root. CI fails if a copy is out of date.

## Tests

From `lib/go`, run these commands:

```sh
go vet ./...
go test ./...
go test -race -run Concurrent ./...
```

The Go test runner runs independent tests and shared engine and notation cases in parallel. The `-parallel` flag sets the limit, which defaults to `GOMAXPROCS`. From `lib/go`, run `go test -parallel 4 ./...` to select four concurrent tests. Run `GENCMU_CORPUS_WORKERS=1 go test -count=1 -parallel 1 ./...` for a serial suite. The `-count=1` flag prevents Go from reusing a cached result.

Tests that use process-wide controls or allocation counts stay serial. These tests use work counters, stack limits, allocation counts, or changes to the working directory. Go finishes these tests before it starts the parallel tests. The corpus uses its separate pool, which `GENCMU_CORPUS_WORKERS` controls.

The tests read the shared cases in `../../tests/`. The runner skips caller fields that Go cannot represent, including explicit null strings or diagnostic lists. They run every notation case and each representable engine case, the core sample of the corpus and the fixpoint of the bootstrap. A case can require the position of a load error. The runner compares that position. An engine case with `parses` loads its pipeline once and parses its input with each item's configuration in turn.

The tests also compare `data/preparsed/lojban.json` with a fresh reading, with the cache both used and bypassed.

An engine case that takes longer than 30 seconds fails, so that a hang is a failure. `GENCMU_CASE_TIMEOUT` sets this time, as a Go duration such as `2m`.

`TestCorpus` runs the core sample of the Lojban corpus (`../../tests/core.txt`) on as many goroutines as there are CPUs. The goroutines share one `*Pipeline` for each pipeline. `GENCMU_CORPUS` selects other cases. `main` selects the main corpus in `../../tests/corpus/`, `extra` selects the extra corpus in `../../tests/corpus-extra/`, and `full` selects both. The default is `core`. A value that is none of these four fails. `GENCMU_CORPUS_WORKERS` sets the number of goroutines.

The shared and corpus runners also fail a result with the error `elision-witness-lost`. They fail a case in which a check of `elision-only` does not keep the witness of its chosen derivation too (`tests/README.md`). The runners ask a hook whether the check retains the chosen derivation's witness. A parse takes that hook from an unexported `ParseOptions` field, which no caller can set (`check.go`, `witness_test.go`).

The library's own tests lose the witness on purpose through the same field, and make sure that the error has the required form. The same field turns on faults of the library's own paths in the check. `faults_test.go` shows that the shared cases catch each one, through the result or through the hook alone (`tests/README.md`).

`TestRankingProperty` compares the ranking with a brute-force enumeration of every derivation of small random grammars. To run a larger sweep, run this command:

```sh
GENCMU_PROPERTY_CASES=200000 GENCMU_PROPERTY_SEED=1000 go test -run TestRankingProperty -timeout 30m ./...
```

For longer inputs, add `GENCMU_PROPERTY_TOKENS`. To set the percentage of cases ranked with no lean, as elision-only's check ranks them, add `GENCMU_PROPERTY_RULE1`. To run one case again and print its derivations, add `GENCMU_PROPERTY_ONLY=seed`.

`TestEligibleProperty` compares written-terminator priority (engine §4) with a search for eligible proof trees. It uses small random grammars with chained elidable optionals, `[+T]`. `GENCMU_PROPERTY_CASES` and `GENCMU_PROPERTY_SEED` set its sweep too.

The random grammars of `TestRankingProperty` write flat braces `{x}`, `[{x}]` and `{x / s}`, left and right chains, and elidable optionals `[+T]`. The test skips a grammar that lowering refuses. One example repeats an item that can match no tokens.

A captured part's span is part of an item's identity (engine §4), so the recognizer keys an item by its captures. A production can have any number of them: the key keeps the first inline and interns the rest. `TestCaptureGrowth` pins the cost of a capture of a rule that can end in many places.

`TestWithoutElisionParserGrowth` measures chart items, proof edges, close states, cycle contexts, time, and allocated memory on growing inputs. It covers nested omissions and ranked groups. Storage tests bound shared close links and retained ancestry at each partial prefix. Other tests cover emission queries, original token observations, attachments, and nested whole guards.

`TestFamilyGrowth` runs every family fixture and its strict twin at the sizes in `tests/without-elision-growth.json`. It also measures family summaries, automaton steps, and sampled peak heap memory. `TestFamilyDeletionOracle` runs the shared engine cases with a private conformance switch. The switch compares each eligible family witness with the whole-observation deletion test. Permission marks exist only in this test oracle.
