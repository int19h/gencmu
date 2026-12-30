# The shared tests

A shared case supplies input and an expected outcome. A runner loads that case and compares the library's result with its expectations.

Every gencmu library runs every shared case that its API can express, except those in `tree-emission/`. A library skips a usage case when its token or string types cannot express the invalid field. If a case fails in one library and passes in another, there is a bug. The bug is in the library that disagrees with `docs/engine.md`, or in the specification itself.

A runner refuses unknown case members and control members with the wrong type. This includes configuration (`options`), parse lists (`parses`), and expectations (`expect`).

A runner reads serialized results as JSON. Object member names need quotation marks, and `NaN` and `Infinity` are invalid JSON values.

An expectation must apply to the actual outcome. Loading positions and diagnostic codes require a load error. Parse-time usage errors cannot satisfy result, rendering, warning, enabled-feature, or message expectations.

Token payload fields remain an exception for usage cases. A runner passes each present field unchanged to the library and supplies defaults only for absent fields. Unknown token members still invalidate the case.

Each element of an attachment list must be a token object, including in usage cases. Known fields inside that object can contain invalid payloads.

## Fixture shapes

`tools/fixture-shapes.js` defines the shared fixture shapes in one place. Each description lists required and optional members, their types, and the combinations that the fixture permits. `node tools/check-fixtures.js` inspects these shapes without running a grammar or a corpus case. `node tools/sync.js --check` runs the same check before generation checks.

This check is the fixture contract. Library readers can trust the checked shapes. The main case runners retain their own checks, because those checks also expose faults in the runners. For engine and notation cases, the central check covers the documented members and controls. The main case runners retain deeper payload and outcome checks.

A description follows the strictest library reader, except where this document makes a member optional.

JSON and JSONL fixtures use UTF-8 without an initial byte order mark. The reader refuses an initial mark before it ignores blank JSONL lines.

Blank JSONL lines contain only spaces, tabs, or carriage returns. A byte order mark outside a JSON string is invalid. The corpus reader, CLI, and corpus tools apply this rule to every line.

JSON numbers use integer spellings without decimal points or exponents. They must fit in a signed 64-bit integer. This rule also applies inside payload objects. Strings preserve their embedded text, including malformed JSON and noninteger number spellings.

Deliberately malformed grammar, DOM, notation, token, and result payloads remain library inputs. Their fixture wrappers still follow the declared shape. Text fixtures use their documented line or column formats. A new fixture file needs a shape description before a library reads it.

Every file of cases contains at least one case. Each memo run has nonempty input and configuration lists.

A test that selects fixtures by their names or contents must assert that its selection is not empty.

## Source records: `text-sources/*.json`

[Where the corpus comes from](CORPUS.md) names the sources of the corpus, their authors and their terms. The JSON files in `text-sources/` are the records behind it.

`sources.json` is the complete record, and each case of both corpus folders has exactly one source in it. A source is a `collection`, a `work` by one author, or the `tests` of a project. Its other members are optional:

- `cases` lists prefixes of case ids. A prefix ends at a point or a hyphen of the id, or it is a complete id. `numbers` gives ranges of the number that follows the prefix. Each range names existing cases.
- `records` names a file of excerpts. The source has the cases that the file lists.
- `part_of` names the collection around the source.
- `author`, `translator`, `collector`, `url`, `archive` and `date` give the credit. `terms` repeats the license or the terms that the source states.
- `changes` lists the changes of the texts, and `note` tells a reader one more fact.

If more than one source claims a case, the most specific claim wins. The cases of an excerpt come first, and then the longest prefix. A new family of cases needs a prefix in `sources.json`.

`node tools/case-source.js ID` prints the source of a case, so you can find the origin of a text that fails. After a change to the corpus or to a record, run `node tools/case-source.js --write`. It writes the two tables of [CORPUS.md](CORPUS.md), and a test compares them.

An excerpt is the source record of one text by another author. `excerpts.json` covers the short real texts, and `corpus/real-texts.jsonl` is their main file. `literary.json` covers the longer works in `corpus/literary.jsonl`. `borrowed.json` covers real sentences that other files use to test single rules. The three files have one form, and each file lists cases of both corpus folders. An excerpt has the text's public address in `url`, and it can name a fixed copy of the source in `archive`. No address and no name contains `@`, because the records hold no mail address.

`cases` lists every corpus case of the text. The cases share one text, and they can be in different folders. In `excerpts.json`, the name of each case is `real.`, the excerpt's `id` and the name of the pipeline, as in `real.web.024.twin.cll`. In `literary.json`, `texts.` takes the place of `real.`. A case with one of these prefixes needs an excerpt that lists it. In `borrowed.json`, each excerpt has one case, and the `id` is its name.

An `id` in `excerpts.json` has a kind and three digits, as in `irc.009`. If the text is a structural twin, `.twin` follows, as in `web.024.twin`. [Text sources](text-sources/README.md) lists the kinds. An `id` in `literary.json` has the name of the page and the name of the variant, as in `pw-the-book.twin`.

`author` is the name of the person who wrote the text. For a translation, `author` is the author of the original, and `translator` wrote the Lojban. If the source names no author or no translator, the record leaves the member out. `title` is the name of the page or the work, the subject of the message, or the channel. `list` is the mailing list. `place` is the part of the page that has the text. `note` tells a reader one more fact about the source or the text. `changes` lists each change of the source text, with its `kind` and its `description`, or with the words `before` and `after`.

`meant` is present if the author means another grouping than the expected brackets show. One or two short sentences state the grouping that the author means, and name the missing word if there is one. If the difference holds for some of the pipelines only, the sentences name these pipelines.

`date` is the day of the text. For mail, `date` is the UTC day of the message. A page without a date has the day of the visit in `fetched`. An excerpt has at least one of them. `marks` names the author's conventions, and [Text sources](text-sources/README.md) explains each one.

The repository holds no copy of a source page.

## Running the tests

After a change to `grammars/` or `data/`, run `node tools/sync.js` from the repository root. Each library runs all of its tests and the core sample of the corpus by default. `GENCMU_CORPUS` selects the corpus cases, and every library reads it in the same way:

| Value | Cases that run |
| --- | --- |
| `core`, or not set | The main cases that `core.txt` names |
| `main` | Every case of `corpus/*.jsonl`, the main corpus |
| `extra` | Every case of `corpus-extra/*.jsonl`, the extra corpus |
| `full` | Every case of both folders, the whole corpus |

Any other value fails, and so does an empty one. A runner also fails if a selected folder holds no case, or if two cases of the selected folders have one id.

Run each command from the named library directory:

- JavaScript, `lib/js`: `npm ci`, then `node --test`. Set `--test-concurrency=N` to select the number of processes.
- Rust, `lib/rust`: `cargo test`. Set `-- --test-threads=N` or `RUST_TEST_THREADS=N` to select the number of test threads.
- Go, `lib/go`: `go test ./...`. Set `-parallel N` to select the number of concurrent tests.
- Python, `lib/python`: install the `test` dependency group, then run `python -m pytest`. Set `-n N` to select the number of workers.

Rust tests use optimization level 3. For a debug build, set `CARGO_PROFILE_TEST_OPT_LEVEL=0` and select one test. Python needs version 3.14 or later. Its README gives the local interpreter and installation commands. CI runs the Python suite once, against the installed wheel. Local Python tests read `src/`.

Rust generates shared tests only when the corresponding integration test exists inside the crate. Published dependency builds read no external fixtures. The Rust README gives the packaged consumer procedure that both Rust CI versions run.

Rust, Go, and JavaScript have separate corpus pools, which `GENCMU_CORPUS_WORKERS` controls. Python schedules corpus cases through the same pytest workers as its other tests. Its `worksteal` scheduler moves queued tests to idle workers. For a serial Rust, Go, or JavaScript suite, set both controls to `1`. For a serial Python suite, use `python -m pytest -n 1`. Use Go's `-count=1` flag when you measure a suite, so Go does not reuse a cached result.

Tests must not depend on execution order. Go tests with process-wide controls or allocation counts stay serial. Other tests cannot enter these controls or change those counts.

## Running every CI check

`node tools/ci.js` runs every step of `.github/workflows/ci.yml` on one machine. It needs bash, so on Windows it needs WSL.

Each job of the workflow is a chain. A job with several toolchain versions or browsers has one chain for each, such as `rust-1.75` and `rust-stable`. Chains run in parallel, and the steps of a chain run in order. After a step fails, the rest of its chain does not run, and the command fails.

The command never installs a toolchain. If a toolchain is missing, its chain is skipped. Two steps need one more program: the Pages step needs `python3`, and the Go race step needs `cc`. If that program is missing, only that step is skipped. Any other missing program makes its step fail.

The summary lists each skipped step with its reason. If every other step passes, the command exits with 0. A skipped step still did not pass.

- `--list` shows the chains, the toolchains that the command found, and the steps.
- `--only rust,go-stable` runs only the chains or jobs with these names.
- `--skip-step "The main corpus"` leaves out the steps with this name. A later step can fail without the files of a step that you leave out.
- `--jobs N` sets how many chains run at once. The default is half of the CPUs, and at most 4. Four chains at once can need more than 18 GB of memory. If your machine has less, set a lower number.
- `--threads N` limits each worker pool of a chain. The default divides the CPUs among the chains that run at once. `--threads rust=N` sets the limit of one chain or job. The JavaScript suite has more than one pool, so it can use more threads for a time. A browser and a test of concurrency also start their own threads.
- `--out FOLDER` sets the output folder. The default is `.ci/`, which git ignores.

If you set `GENCMU_CORPUS_WORKERS` or `RUST_TEST_THREADS` yourself, the smaller of your value and the limit applies. `GENCMU_TEST_CONCURRENCY` sets the number of JavaScript test files in the same way. The command removes every other `GENCMU_` variable of yours, because some of them narrow the tests or rewrite expectations.

The output folder holds `summary.txt` and one folder for each chain. `logs/` holds one log per step. The JavaScript chains share one `npm ci`, and its log is in the first of them. `target/` holds the Cargo build, which the next run uses again. Each run replaces the other files of its chains. Do not start two runs with the same output folder at once.

The command runs `npm ci` in `lib/js` and downloads the browsers of Playwright. `cargo package` refuses uncommitted changes in `lib/rust`, so commit them first. To stop a run, press Ctrl+C. The command then ends every process that it started.

A local toolchain can differ from the one in CI. `stable` means the default Go or the installed stable Rust, and a Node later than version 24 also counts. `--list` shows the versions.

## Engine cases: `engine/*.json`

The bundled grammars use the current notation. A case that loads a bundled pipeline tests that pipeline's documents ([engine.md](../docs/engine.md)). The JavaScript runner executes every engine and notation case, and the corpus cases that `GENCMU_CORPUS` selects.

The corpus records full outcomes. These shared fixtures also express stage cutoffs and token metadata that the corpus cannot record. A description names the grammar documents when a case tests their rules.

The cases in `parameters.json` use the same case shape and require a string `name`. All four libraries run these shared parameter cases. The `name` member is valid only in this file, not in `engine/*.json`.

The cases in `parameter-structure.json` inspect parameter DOMs and expanded rules in all four libraries.

Parameter-structure readers also preserve every present `dom` value. A cache fallback case passes that value to the cache unchanged.

Each case supplies `grammar` source or a complete `dom`. The optional `argument` matches the last source rule's first call argument. `order` lists the expanded rule names. `instances` gives the instance count.

A `cacheFallback` case supplies valid source and a malformed cached DOM. Each library uses matching cache fingerprints and must parse `input` from the source.

A `public:true` case loads a complete pipeline through the public loader. It requires `grammar` and `order`. It permits only `grammar`, `order`, and `instances` beside `name`, `public`, and `cacheFallback`.

A `cacheFallback:true` case requires `grammar`, `dom`, and `input`. It forbids `argument`, `order`, `instances`, and `public:true`. Only this mode permits `input`.

An `instances` expectation compares the count even when it is zero. An `argument` expectation compares the argument even when the expected value is false or null.

Without template expansion, `instances` is zero. The `order` lists distinct source rule names in their first declaration order.

Each file is one case:

```
{
  "description": "what the case pins down, and which engine or grammar section defines it",
  "grammar": "%rule text A B",
  "documents": {"path.md": "Markdown text"},
  "pipelineDocument": "path.md",
  "tokens": [{"text": "a", "tags": ["A"]}, {"text": "b", "tags": ["B", "C"]}],
  "input": "characters",
  "options": {"features": ["f"], "withoutFeatures": ["g"], "elisionOnly": true, "until": "words"},
  "expect": {"result": PATTERN, "brackets": "(a b)", "warnings": [WARNING...], "features": [FEATURE...], "error": "grammar",
             "where": {"document": "main.md", "line": 4, "column": 12}}
}
```

The grammar comes from a bundled `pipeline`, from `grammar`, or from `documents` and `pipelineDocument`. `grammar` is rule text for a single stage named `main`. The document of this stage is those rules in one `jbogenbau` block. On a line of its own before the rules, the block has `%ambiguity-resolution greedy`, unless the text has its own `%ambiguity-resolution`. `pipelineDocument` names a pipeline document among `documents`. A bundled `pipeline` uses its full name, such as `lojban/cll`.

Shared cases for bundled-name validation use `pipeline` and expect a `usage` load error for invalid or unknown names. `expect.bundledPipelines` compares the public enumeration with its ordered list of full names. These cases use the existing engine-case runner.

The input is `input` or `tokens`. `input` supplies scalar characters as engine §1 states. `tokens` replaces the first stage input. With both members, `input` supplies the original source text. Without `input`, the runner joins token texts with single spaces. Each token gets these values:

- Its tags are its listed tags, including stored engine tags (`docs/output.md`).
- Its text is as given.
- Its value is the `value` member when present, otherwise its text.
- Its image is the `image` member when present, otherwise its text.
- Its strings default independently. Explicit empty strings remain empty.
- Its span is its `span` member when present, otherwise `[i, i+1)`.
- Its source is its `source` member when present, otherwise its position in the joined texts.
- Its attachments are its `before` and `after` members, when present, each a list of tokens in this same form. A caller cannot supply attachments. So a list that is not empty is a `usage` error, and the library drops an empty one (`docs/api.md`). The Rust library, whose input tokens have no attachments, skips a case whose tokens have either member.
- Its optional `errors` and `warnings` members are diagnostic lists. A nonempty list causes a usage error. Empty lists are accepted and dropped in every library.

A usage case can supply an invalid field. The runner passes that field to the library, which reports the usage error. If the API cannot express that field, the runner records its reason for skipping the case.

Each case follows the global and stage-local feature declarations of its pipeline (engine §13).

The condition-loading cases stop before the condition's stage, so a runtime failure cannot satisfy their expectation.

`options.features` and `options.withoutFeatures` are the features the caller turns on and off (engine §13).

If `options.until` is present, it names the last stage to run (engine §13). A name that is not a stage of the pipeline is a `usage` error. No case gives an empty name, because Go cannot tell an empty name from no name (`docs/api.md`). The same restriction applies to memo configurations. Each library tests an empty name in its own tests.

A pattern describes required result fields. `expect.result` is a pattern matched against the format 17 canonical result of `docs/output.md`. A pattern matches in these ways:

- An object matches when every member of the pattern matches the member of the same name.
- An array matches when it has the same length and each element matches.
- Anything else matches when it is equal.

`expect.error` accepts `grammar`, `usage`, `rejected`, `reported`, `ambiguous`, or `feature-conflict`. `expect.message` requires `expect.error: "grammar"`. It pins an agreed error reason, without a resource path, location prefix, or stage suffix. It applies to loading and runtime grammar errors. The runtime comparison removes exactly the prefix built from the error's structured document, line, and column. It preserves the public result.

The runner constructs that exact prefix from the originating error's document, line, and column. It preserves colons inside document names.

A result pattern rejects engine-generated error `message` assertions. Unit tests pin the common stitching and classifier messages specified in engine §2. Other wording stays library-specific.

A pattern matches a result that has members beyond its own. So the invariants, and not the patterns, say that a tied stage has no output.

`expect.diagnostic` pins the code of a ranked-choice loading error. The API supplies that code directly. Loading diagnostics also expose their written group, option, expression, and inheritance witness where available.

`expect.enabledFeatures` compares the result's enabled feature names as a complete list, outside canonical JSON (`docs/api.md`).

`treeRendering` pins the JavaScript tree listing in `lib/js/test/output.test.js`. Its `aliases` list supplies alternative abbreviations for U+000A. Its `text` gives the expected listing, with `ALIAS` replaced by each abbreviation. Its `decodedError` gives the error kind for rendering a result decoded from JSON. Other libraries inspect this object's shape and run the rest of the case.

`expect.brackets` is the bracket rendering, with elided terminators hidden. `expect.warnings` is the list of warnings of the result, compared whole. Each warning uses its raising `stage`, `code`, `rule`, `span`, `source`, and `message`, with no `feature` member. Warnings follow engine §12.1 rather than unconditional stage order.

So `[]` says that there are no warnings. `expect.features` is the list of features of the pipeline (`docs/api.md`), compared whole. Each feature is written as `{"name":..., "kind":..., "default":...}`.

A result pattern pins named errors through the ordered `error.errors` array. It also pins the envelope's kind, including `reported`, `rejected`, `grammar`, or `ambiguous` with reason `tie`. Each diagnostic can pin its `code`, `rule`, raising `stage`, original `span`, and `source`. Errors carried from earlier stages retain those coordinates. Patterns can also pin a ranked option's competitor `rejection` member. Array lengths and order must agree, so the pattern also pins the number of reports.

```json
{"expect":{"result":{"ok":false,"error":{"kind":"reported","errors":[{"code":"unmatched-fi","span":[0,1],"source":[0,2]}]}}}}
```

Named diagnostic messages come from grammar recipes and can be compared as ordinary data. The ban on result-pattern `message` assertions covers engine-generated errors, rather than named diagnostics or warnings.

A reported failure retains its chosen tree and `unique` or `resolved` verdict, with reporting-stage output retained. Invariants require a nonempty diagnostic list, the reporting stage last, and no `elision-only` run while an error counts. A tie collects diagnostics from its two shown readings, plus pending earlier stage-level diagnostics.

Expectation comparisons distinguish booleans from numbers, as JSON does.

This rule covers complete JSON values, nested members, scalar projections, DOMs, and serialization round trips. Numbers compare by value, so `1` and `1.0` are equal. Positive zero and negative zero are equal.

An own element belongs to the array itself. Array comparisons require an own element at every index on both sides. An inherited element does not fill a missing slot.

This rule includes actual line and column values in notation and loading diagnostics.

A case can also parse its input several times with the one loaded pipeline. Then it has `parses`, a list of objects, each with its own `options` and `expect`, in place of the case's `options` and `expect`:

```
"parses": [{"options": {}, "expect": {"brackets": "a"}}, {"options": {"features": ["f"]}, "expect": {"error": "grammar"}}]
```

The library loads the pipeline once, and then parses the input with each item's configuration in order. Each result matches its item's `expect`. So a case can show that one loaded pipeline gives each set of features its own result, whatever it parsed before.

`expect.error` is the error kind, when the case is about an error. For a grammar that cannot be loaded, the result is the error alone. For a mistake of the caller, `usage`, there is no result.

A load that fails gives only its error. Its kind is `grammar` for a grammar that cannot be loaded. A caller's mistake at load gives `usage`. One example is an in-memory document that is not a sequence of Unicode scalar values (engine §1). A case expects such an error with `expect.error` of that kind.

For a `grammar` error, it can also give `expect.where`. It gives no `result`, `brackets`, `warnings`, `features` or `enabledFeatures`, because only a loaded pipeline gives them. A runner fails a case when the load fails with another kind, or when the case expects one of these members. It also fails a case that gives `expect.where` with a kind other than `grammar`.

The conservative nullable-error test is a document loading error at the definition (engine §3.6). It considers gated alternatives present and ignores conditions and tests. Warning productions that match the empty sequence are exempt.

An error that lowering finds (engine §3), such as an item of braces that can match no tokens, is not a load error. The pipeline loads, and the parse gives a result whose error has the kind `grammar`, so a case expects it with `expect.error`. Its message names the definition at fault. Unit tests cover common messages, and shared cases compare the other result fields.

`expect.where`, when present, is where the error of a grammar that cannot be loaded stands. It is only for an error of kind `grammar`. It names a document of the case and a line and a column in it. For a case with `grammar`, the document is `main.md`. Its fence is line 1, so the rules start on line 3, or on line 2 when they hold their own `%ambiguity-resolution`.

A resource error names the resource key. Its position omits an unknown line or column. The reserved keys include `data/unicode/unicode.txt`, `data/unicode/unicode-names.txt`, and `data/unicode/unicode-names-reference.txt`.

### Zbalermorna conformance

The [Two encodings table](../grammars/lojban/common/zbalermorna.md#two-encodings) supplies the Explicit rule and No explicit rule labels for the character pairs.

Bundled cases decode all 100 zbalermorna names and distinguish both encodings. They cover every pair, both encodings of all four full diphthong letters, reserved gaps, and the tone mappings. Each Explicit rule pair shares grammar alternatives. Cases compare the token values and images that those alternatives set by recipe. Shared rules that copy source text retain the written scalar in values and images. All text and source metadata retain that scalar.

Cases preserve the shared pause and foreign readings for the seven No explicit rule pairs. No case warns about the older encoding.

### Result invariants and witness tests

An invariant is a required property of every result. Every runner also makes sure that each canonical result meets these invariants, whatever the case expects. A case cannot turn them off, and its pattern need not repeat them:

- Every error result except `reported` has a null `tree`, including message, emission, and elision-check failures after choice.
- A message recipe failure keeps the stage verdict and has no output. Its grammar envelope retains evaluated own messages outside erased subtrees, carried input diagnostics, and pending earlier stage-level diagnostics.
- Verdicts and summary totals count only derivations with the best three-part blame measure. Worse-measure readings do not change the verdict. Erased interiors collapse as engine §6 defines, while distinct outer routes remain distinct. No counted error, including a pending stage-level error, permits `elision-only`.
- An error of kind `ambiguous` has no member `token` and no member `source`.
- An error has no member `cycle`, `conflict`, or `chosenReading`.
- No stage has a member `tied`.
- Empty diagnostic arrays are omitted from canonical tokens, stages, and envelopes. Native collections remain available.
- A completed stage with empty output retains unowned diagnostics in stage-level `errors` and `warnings`.
- A `reported` result retains reporting-stage output. A `rejected` result has no failed-stage output.
- Failed envelopes collect diagnostics with the cutoff and order of engine §12.1. Rejection, feature-conflict, and grammar envelope warnings equal result warnings.
- A tie reports diagnostics only from its two shown readings, with carried identities deduplicated and own-stage objects compared by multiplicity.
- Erasure drops carried diagnostics, own diagnostics, and measure contributions. Attachment display copies never count twice.
- A stage whose verdict is `tie` has no member `output`, and it is the last stage of the result.
- Such a result has `ok` false and `tree` null. Its error has kind `ambiguous`, reason `tie`, and that stage's name. It contains exactly two readings.
- No result has an error with the code `elision-witness-lost`. Engine §7.8 proves raw witness membership when recognition meets no grammar error. Section 7.9 reports witness loss only for raw absence. So no grammar can give it, and it is a defect of the library, whatever the case expects.

A library's own tests lose the witness on purpose, through a private switch, and call the engine directly, not through the runner. They test the error's form. It has kind `grammar`, a `stage`, `chosen`, and `completion`. It has no `token`, `source`, `line`, `column`, `expected`, `reason`, or `readings`. Its stage has the verdict `unique` or `resolved` and no `output`, and it is the last stage of the result. A library's own tests also show that an ordinary error of the grammar in the check has no `code`.

Take each stage where the check of engine §7 ran and ended without an error of the grammar. Every runner also asks its library whether that check kept its witness. The library answers through a test-only export outside the documented API, such as `gencmu::tools` in Rust. It can also answer through a test module.

The answer records concrete raw W(D) before admission and erased collapse. It separately records whether W(D) is admitted and whether its collapsed class survives ranking. Admission can intentionally exclude W(D). Replacing an admitted class's canonical interior is not an exclusion. The hook observes the check's own ranking and ranks nothing itself:

- The walk: After reconstruction recognition, before admission or collapse, a walk locates concrete W(D) in the chart. It visits each derivation occurrence separately, including occurrences whose representation shares an object. It marks W(D)'s edges or links. JavaScript and Python use edge indexes within items.

  Go marks links. Rust marks links through their items and predecessor sets. Raw absence makes this channel fail. Later collapse cannot excuse raw absence.
- The count channel: The check passes the concrete marks to its ranker. Summaries retain their best measure and the number of classes attaining it, capped at two. A separate membership bit records whether an admitted member of a counted class is W(D).

  Class membership joins across admitted members before the canonical interior is selected. It stays separate from the kept interior's edges. A class can therefore retain W(D)'s membership while displaying another interior. A genuine admission exclusion instead leaves no membership bit for W(D).

  A cycle cut has no membership bit. Capping a count at two cannot stop the computation before its membership bit is settled. At the root, a counted class containing admitted W(D) must retain that bit. The same ranking transitions determine the count and the bit, in the same contexts and over the same admitted edges.
- The selection channel: The check passes only with W(D)'s admitted class as the sole best admitted class. The first ambiguity reading represents W(D). An admitted reading uses its class's kept interior, while an excluded W(D) remains the concrete raw reading. The second reading uses the T-first best admitted competitor class's kept representative. The selected representatives supply the actions for the witness comparison.

Every check tracks concrete raw membership, admission, and collapsed-class membership, whether or not a test watches it. The optional hook observes these facts and does not enable tracking. An intentional admission exclusion gives ordinary ambiguity, rather than witness loss. Losing membership solely through canonical interior replacement is a library defect.

The hook asks about the check's own ranking because another ranking can conceal faults in sibling handling. A chart holding W(D) proves only raw membership. A positive count proves neither W(D)'s admission nor its class membership. Conversely, the kept interior need not use W(D)'s concrete edges. The tests keep these distinctions separate.

The walk pins concrete W(D)'s shape, with tags determined by that derivation and the cases. Every runner requires its raw presence unless a grammar error ends recognition. After admission, the runner requires the class membership and selection policy of engine §7.10. A case or corpus result that violates those requirements fails.

Each library tests that a lowering error's message begins with the faulty definition's document, line and column. It also tests the error order of engine §3: a chain beside another alternative comes before an empty item of braces.

Each library also tests its recognizer on a capture of a rule that can end in many places (engine §4). The rule is `t → $l:t $r:t | A`, over n tokens. Then n − 1 completed items of that production span the input. With `t → t t | A`, one item does. A last test reads one production of C captures over C tokens, and counts C stored captured parts, not C².

### Faults

A shared case shows that a library is wrong where it fails. It cannot show that a library is right. So each library also breaks itself on purpose, one fault at a time, and makes sure that the shared cases see the break. A fault is a private switch of the library's own tests, which the documented API does not name. Each one changes one path of the engine, mostly a path of the check of engine §7, in a way that the specification forbids.

- The JavaScript library holds the full table. Its faults cover each observer of engine §7.5, the tags of synthetic tokens, and the routes and strictness of §7.4. They cover projection, queries (§7.6), cycles and ways to lose W(D). They also cover the order of steps 3 and 4 of §4. `lib/js/test/faults.json` names the cases that must catch each fault, and records every catch.

  Fault F17 counts one derivation twice and reports a false ambiguity. The shared case `engine/reparse-strict-shared-prediction.json` must reject that faulty result without a crash.

- Each other library has faults of its own paths. Some are paths that JavaScript does not have, such as a ranker that rebuilds the check's links from completed spans and applies the tests there. Others are paths that every library has in a form of its own. Examples are the strictness of route 3, a restoration's test, and the ways to lose W(D). Another is the processing again of an item that an ordinary step reaches after it was processed as strict. Its own tests name, for each fault, the shared cases that catch it.

A defined library error counts as a result failure when the library raises or returns it instead of a result. Defined kinds include `grammar` and `usage`. An internal fault counts as a crash and fails the fault test, even when the library returns it as an error.

JavaScript counts `GencmuError` as a library error, an error from the fault's recursion limit as `bound`, and any other exception as a crash. Python counts `GencmuError` as a library error and any other exception as a crash. Go counts an `*Error` whose message begins with `internal error: ` as a crash. Rust counts a panic as a crash.

Each library's fault test must establish three facts about each fault:

- How a case catches it: The test examines the result alone and the witness hook alone, so each test stands on its own. The catch is `result` where only the result fails the case, `hook` where only the hook does, and `result+hook` where both do. Each library has a fault whose only catch is `hook`, a mutation that the result alone does not show. An example is a count that skips W(D)'s edge where its item has siblings.

  Each library also has a case where the hook catches candidates that skip W(D)'s edge. This tests the selection channel independently of the result.

- Its sites: A fault can have several places in the code. Each place is a declared site, and the test asserts that the named cases enter every declared site while the fault is on. So a case that catches a fault at one site does not hide a site that nothing reaches.
- Completeness: The list of faults comes from the declarations, and every fault has an entry in the table.

A fault of the strict path shows only where that path comes first. The queue of a set is first in, first out in JavaScript, Go and Rust, and last in, first out in Python. So `reparse-strict-reclose-late` catches the processing-again fault of the first three, and `reparse-strict-reclose-swapped` that of Python.

Apart from the table, each library's own tests lose the witness on purpose after recognition. They leave no completed item of `text` over R (`lost:roots`), or no counted derivation (`lost:count`). They make sure that the required form holds for the error `elision-witness-lost`, as "Engine cases" says.

## Notation cases: `notation/*.json`

```
{"description": "...", "document": "Markdown text", "expect": {"dom": PATTERN} or {"error": {"line": 3, "column": 7}}}
```

Each library reads the document as a grammar document (engine §8, §9). The reading makes a DOM (document object model), as `docs/output.md` describes. The library matches the DOM against the pattern, or it compares the position of the error with the expected position. The reader reports a syntax error at the first token that cannot continue the document. It reports an error of §9 at the first token of the offending construct.

Every notation error expectation requires positive integer `line` and `column` members. The runner compares both coordinates exactly. A notation error can also specify `expect.error.message`. This member pins the diagnostic text without a location prefix. The reader diagnostics of engine §9.3 use this common text. Other error cases pin only their line and column.

A notation case with `cacheMisses: true` requires a DOM expectation. Every library also runs that case through its document loader. The document first loads without a preparsed entry. A matching preparsed entry must give the same DOM.

Four further loads each change one identity field. These fields are the document hash, the bootstrap fingerprint, the Unicode table hash, and the DOM format.

Each mismatched entry contains a valid DOM whose first rule has the name `cache-poison`. Each load must ignore that entry and give the original DOM. A second read with each loader must also give the original DOM. The preparsed cases in `json-keys.json` separately test the fifth identity field, the properties fingerprint. They include a changed-unused-data miss and matching-fingerprint hits.

JavaScript compares every notation case with the handwritten bootstrap reader. Both readers must produce the same DOM or error position.

The JavaScript library also reads each cache case with the handwritten bootstrap reader. Both DOMs must match every asserted name and equal each other. Each reader supplies the DOM for a separate cache exercise, including a cold load and all four mismatches.

Open names are names that grammar authors choose.

The `canonical-*` cases pair ASCII `K` with the canonically equivalent Kelvin sign in each open name context. Their DOM patterns assert rule names, tags, constant names, features, classifier names, classes, and query arguments. Patterns and elidable terminators assert their own names. Captures require lowercase ASCII, and fixed keywords, methods, step names, and engine names have no Kelvin spelling.

## Diagnostic notation: `diagnostic-notation.json`

`lib/js/test/diagnostics.test.js` reads these printer cases. Each case gives a `description`, `grammar`, input `term`, and expected notation `text`. An optional `abbreviation` appends Unicode table text before loading. The runner compares `formatTerm` output with `text` and reads that text as a constant. Other libraries have no diagnostics printer for these cases.

## Playground includes: `playground-includes.json`

`lib/js/test/playground.test.js` reads these editor cases. Each case gives a `description`, a `sources` map, and an expected `documents` list. The map contains the root pipeline document `p.md`. An optional `stages` list gives each stage's `name` and ordered `documents`. The runner compares the editor's resolved paths and stages, then parses `a` through the pipeline.

## Playground names paths: `playground-names-paths.json`

`tools/smoke-playground.js` reads this list of resource paths in its browser tests. The list supplies resource path strings. The runner serves a names table at each path and loads a grammar that names it. These cases exercise URL escaping and literal path characters in the playground.

## Layered pattern conformance

The `notation/layered-pattern-*.json` cases use the public reader and format-46 DOM. They cover node decorations, item arrays, operator binding, grouping, source spacing, parameters, and source error positions.

The `engine/layered-pattern-*.json` cases use the public loader. They cover exact matching, independent child searches, empty lists, seals, choices, constant binding, template families, and error positions.

Canonical pattern cases in `parameter-structure.json` load complete pipelines. They assert expanded names and instance counts. Repeated calls with equal arguments share one instance despite different source positions.

Malformed pattern cases in `json-keys.json` exercise matching preparsed entries through the public loader. They require source fallback for invalid constructors, operands, and fixed range constraints. Valid controls require cache hits. Depth pairs cover child predicates, sibling items, and empty lists at the constructor limit.

Small tests in each library cover state-reuse bounds, walk order, and codec preservation. They contain no shared conformance runners or prebound constant fixtures.

## Supplied notation values: `notation-values.json`

Each case gives a document, lexical aliases, and a DOM pattern or an error expectation. Every library adds each alias as a rule in the lexical document of its bundled bootstrap. The rule recognizes `spelling`, emits `tags`, and sets its value to `value`. The library puts the step `leftmost-longest #(·a1 ∪ ·a2 ∪ …)` first in the lexical directive, over the case's alias rule names, so the alias wins over ordinary lexical divisions. The library reads the document with this bootstrap and compares the DOM or error. A successful reading also exercises the cold, matching, and mismatched cache paths described above.

An error expectation in this file requires both `line` and `column` under `expect.error`. Each coordinate is a positive integer. Other members under `expect.error` are invalid. An `expect.error.message` member invalidates the case. Only `expect.message` pins an agreed reason. The invalid pattern-name cases cover constants, nested patterns and rule conditions.

The canonical-name cases use canonically equivalent ASCII and Kelvin spellings. These aliases test captures and fixed names through a supplied notation. The invalid-name cases supply semantic values that the bundled notation cannot produce. These cases add no spelling to the bundled notation. The handwritten reader implements the bundled notation, so these cases apply to library readers.

## Recipe diagnostics: `recipe-diagnostics.json`

This file lists recipe fragments, diagnostic markers, and templates for every recipe position. Each library substitutes both channel operators and every fragment into each template. A recipe contains exactly one term, which can be a `++` chain. The reader reports a second term at its first token and tells the author to use `++`. The marker identifies that token or the first string of an invalid run.

Ordinary controls require the concatenation type error without a recipe instruction. JavaScript also runs the handwritten bootstrap reader against the same cases.

## Bootstrap errors: `bootstrap-errors.json`

Each case supplies the preparsed bootstrap file or replaces the first place of `find` with `replace` in the bundled bootstrap, as "Places in fixtures" says. Each library loads a simple pipeline with that bootstrap and requires a grammar error. The error must name `data/preparsed/gencmu.json`, including failures that arise when the loader constructs the stages. If a case supplies `line` and `column`, the error must keep that position. A case of the bundled bootstrap gives nonempty `at` instead, and the error must stand where `at` stands in the document `context`.

## Notation shapes: `notation-shapes.json`

```
{"description": "...", "document": "Markdown text", "inputs": ["b", "qs"], "control": [OUTCOME...], "loads": {"guard": [OUTCOME...]}}
```

A caller can supply its own `data/preparsed/gencmu.json` (`docs/api.md`). Its notation can give the reader a tree of another shape, and engine §9 says how the reader reads it. Each library loads `document` as the one document of a stage `main`, with a bootstrap made from the bundled one. It then parses each of `inputs`, with the default API configuration. The outcome of an input is its bracket rendering if it parses, or else the kind of its error. A load that fails gives only the kind of its error.

- With the bundled bootstrap, the outcomes are `control`.
- Then each rule of the bundled bootstrap's syntax document, except `text`, gets a wrapper: a new rule whose one alternative is a reference to it. Every reference to the rule in that document becomes a reference to its wrapper. The outcomes are `control` again.
- Then each rule except `text` gets a name with `x` appended, in turn. The definition and every reference use that name. A rule named in `loads` gives a pipeline, and the outcomes are those of `loads`. Any other rule gives the load error `grammar`. No other error escapes the library.

Both transformations include `ref` references and `rule` query arguments. A query argument follows the same renamed rule or wrapper as a direct reference.

Each item of `extraParts` changes a rule of either notation stage. Its `find` stands once in the bundled bootstrap. The item's bootstrap has `replace` in that place ("Places in fixtures"). `find` and `replace` can be arrays of the same length.

The library then applies each pair in order. Each `find` stands once in the text that the earlier pairs produced. Each library loads the item's `document` with that bootstrap and parses its `inputs`, as above. The outcomes are those of `expect`.

An extra part holds text that the reader refuses if it reads it. An outcome other than `expect` then shows that the library read it. Other items change constructor shapes or supply tokens that the bundled lexical stage refuses. These tokens test reader validation, including guard errors and their priority (engine §9.3). An item whose `expect` is a load error can give `where`, `{"document": "g.md", "line": 3, "column": 21}`, the place of that error in its document. The load must then fail there, as `expect.where` says for an engine case.

## Disk names: `disk-names.json`

Each case gives `description`, a `files` map of document names to source text, and an `error` object. The error requires `document`, `line`, and `column`. Both coordinates are positive integers.

## External JSON cases: `json-keys.json`

The shared cases exercise exact member names, escaped names, duplicate members, ignored values, and raw DOM contents. Bootstrap cases change the bundled bootstrap and require either a working reader or a grammar error with its document attribution. Cache cases use different source and cached grammars, so the parsing result proves whether the loader reads the cache. The optional `document` field selects the included document name. The cache template uses `@unicode@` for the fingerprint of the Unicode table.

Each cache case names its core Unicode table, `data/unicode/unicode.txt`, explicitly. Without a companion in `sources`, its properties fingerprint is `null`. Property cases compare exact companion text fingerprints, even when no grammar names an additional property. An absent properties member always gives a miss.

Cache cases can supply resource text through `sources`. The value `@bundled-names@` selects pinned names text. The value `@unicode-16@` changes only the version line of the bundled `data/unicode/unicode.txt`.

An `error` names the required resource position. It requires `document` and accepts optional positive `line` and `column` members. Every reader compares both coordinates. An omitted coordinate requires its absence from the reported error.

A `portable` case also loads through the portable JavaScript entry point without bundled names text.

The `loads` and `cached` fields state the expected behavior. A cache case can omit `cached` when it expects a load error through `error`. Rust rejects ignored integers outside signed 64-bit range because of a reader limit. For those cases, `rustLoads` and `rustCached` record the current Rust behavior, and each note names the limit.

## Places in fixtures

No fixture names a line of a grammar document by its number. So an edit of a document never changes a fixture, unless it changes what the fixture is about. A fixture names a place by its content in two ways.

- In the `find` and `replace` of `bootstrap-errors.json` and `notation-shapes.json`, `"at":[*]` stands for a source position, `"at":[LINE,COLUMN]`, of any value. A place of `find` is a place where the text matches it, each `"at":[*]` matching one position. In `replace`, each `"at":[*]` takes the position that the one in the same order in `find` matched. So in `bootstrap-errors.json`, the `find` `"directives":[{"name":"ambiguity-resolution","steps":[{"step":"greedy"}],"at":[*]}]` finds the lexical document's directives wherever the directive stands. The text of `find` is literal apart from `"at":[*]`.
- In `bootstrap-errors.json`, `at` is a text that stands exactly once in the grammar document `context`. The expected line and column of the error are those of the first character of that text. A line ends at CR LF, CR or LF, and a column counts code points.

Each library's runner finds these places in the same way, and `places.json` holds cases for those helpers. Every runner makes sure that its helpers give the expected results. Each entry of its `positions` gives a text, a `needle`, a line and a column. The line and column are `null` where the needle is absent, repeated or empty.

Each entry of its `substitutions` gives a text, a `find`, a `replace`, the number of places of `find` and the expected result. The result is the text after the replacement, or `null` where `find` stands nowhere. `tests/quoted-allow.txt` names the lines of its entries by phrases, as "Quoted texts" says.

## Malformed DOMs: `dom-malformed.json`

```
[{"description": "...", "directive": DIRECTIVE, "malformed": true},
 {"description": "...", "rule": RULE, "malformed": false}, ...]
```

Each item supplies one `directive` or one `rule` of a DOM (`docs/output.md`). A library puts the supplied item alone in its corresponding array, with all other declaration arrays present and empty. The DOM uses the format in `docs/output.md`. The library tests it as a preparsed DOM (engine §9). The `malformed` field gives the required outcome of DOM inspection.

Instead, an item can supply `dom`, the complete DOM envelope. This form can test the envelope and interactions between declarations. An optional `message` requires that the problem contains that agreed text. An optional `code` requires the problem code before its first colon.

A runner uses a present `dom` unchanged, including `null`, `false`, zero, empty strings, empty arrays, and empty objects.

An optional `unicode` member supplies the contents of `data/unicode/unicode.txt` for that case. Without it, the case uses the bundled table.

A library that refuses a malformed preparsed DOM reads the document instead. That refusal does not appear in a parse result. These cases test the DOM operation directly. The rule cases include restored spans, their accepted compositions, and invalid arguments.

## DOM depth cases: `dom-depth.json` and `dom-depth-source.json`

The shared depth cases pin the compound-ancestor count of [engine §9.3](../docs/engine.md#93-conversion-and-validation). They cover recursive DOM forms, leaves, cross-form transitions, and independent declaration and emission roots.

Each DOM case supplies an envelope without `format`, a `leaf`, a `wrapper`, and `atLimit`. The envelope and wrapper each contain one string placeholder, `$inner`. A runner wraps the leaf `atLimit` times and substitutes the result into the envelope. It supplies the current DOM format. The resulting DOM must pass, and one additional wrapper must fail because of depth.

The source cases give `head`, `prefix`, `leaf`, `suffix`, and `tail`. A runner repeats each prefix and suffix `atLimit` times around the leaf, then adds the head and tail. It surrounds that text with a jbogenbau fence. That document must read, and one additional repetition must fail because of depth. Source cases also cover signed tag tests and pattern terms under their enclosing constructors.

## Engine measurements

Measure work on growing inputs for [shared observations](../docs/engine.md#41-shared-candidate-observations), [boundary obligations](../docs/engine.md#42-boundary-obligations), [ranking](../docs/engine.md#6-choosing-a-parse), and [ranked admission](../docs/engine.md#61-ranked-admission-before-ranking).

Record chart items, packed proof edges, structural observation states, close observations, cycle contexts, and summary contexts. Record elapsed time and peak memory. Measure boundary records separately from structural states and close observations.

Include nested omissions, repeated wrappers, recursive queries, and ambiguous ranked groups. Include increasingly long lists, unary chains, and independent ambiguous children. Include long NA-term runs, free-modifier runs, and nested parentheses. Include aligned queries over lists whose items each choose one of two omissions.

For ranked admission, record chart facts, admission groups, and retained edges. Measure loader cost separately from recognition. Include stored-value comparison work when interpreting admission costs.

The cases in `without-elision-growth.json` bound the measured close-summary fixtures. Their bounds do not establish a grammar-wide bound on summaries. A passing language corpus alone does not establish sharing and termination properties. The growth sections below define the fixture bounds. The growth tests of each library define its counters, as `lib/js/test/ranked-growth.test.js` and `lib/js/test/grammar-growth.test.js` do in JavaScript.

### Unicode property performance gate

`python3 tools/unicode-table.py --audit` compares shipped data with `unicode/property-digests.json`. It reads both character resources independently of UCD generation. Each of the 82 properties receives all 1,112,064 scalar records, including defaults and extension sets. Generation also runs this audit after writing resources. The command writes no files and requires Go for the shared digest helper.

The [engine guarantee](../docs/engine.md#property-conformance-and-performance) requires complete profiles without a meaningful slowdown for pipelines naming no additional property. This section defines the measurement policy. It separates timed samples from full-corpus outcome comparisons.

`python3 tools/bench-unicode-properties.py --baseline REF --output DIRECTORY` compares all four libraries with baseline revision REF. DIRECTORY holds the selection manifest, measurements, and worker builds. Both revisions use the same machine, runtime versions, character data from `data/unicode/unicode.txt`, build mode, corpus inputs, and parsing configuration. New abbreviation records remain available for candidate printing without changing the baseline's character classifications.

A later change uses the revision before that change as its baseline. That revision must include the complete property profiles. Such a change measures only the workloads that it can affect.

The command first runs the three concurrent table controls from `json-keys.json` through each public API. These controls require matching cache hits and each table's complete profile. `--conformance-only` runs those controls without timings. Native threads share loaded pipelines, and JavaScript workers load isolated tables. The separate worker processes keep this conformance work outside performance measurements.

`--library NAME` measures a selected library. Repeat the flag to select several libraries. `--resume` retains complete phases and continues an interrupted corpus comparison. It requires the same clean revision, baseline, `data/unicode/unicode.txt` data, and runtime versions. A partial report never passes the complete gate. Resume each remaining library into the same directory to complete that report.

The timed corpus sample contains 400 lojban/cll cases. Selection takes the first 400 case IDs in ASCII order from the baseline corpus. The manifest records their IDs, texts, features, and disabled features. The candidate uses those exact records rather than selecting its own sample. A missing record or an incompatible configuration fails the comparison.

The repeated-character workloads use this forwarding grammar:

```jbogenbau
%stage main
%ambiguity-resolution greedy
%rule text {token}
%rule token _
%emits $
```

The three inputs contain 4,096 ASCII a characters, 2,048 pairs of e and U+0301, or 1,365 Hangul 한 syllables. Every decomposed scalar passes through its own token rule and retains its tags. The text rule has no whole-constituent emission that merges those tokens.

Timings include stage-zero construction, parsing, and tag propagation. Each workload receives two warm-up runs, then nine paired timed runs with revision order alternating between pairs. Calibration selects one repetition count for both revisions of a workload, so each timed batch lasts at least one second. The report records that count and time per repetition. Median warm time per repetition can increase by at most five percent for each workload and library.

Cold runs use new processes and include loading and one timed corpus-sample batch. They use the same nine-pair ordering. The median increase cannot exceed five percent or 25 milliseconds, whichever is larger. The report also records peak memory and separate JSON serialization time. Those two measurements have no separate numerical gate.

Each revision also runs the full lojban/cll corpus once for outcome comparison. These runs are outside the timing protocol and need no warm-ups or paired repetitions. The comparison includes every case's acceptance, failure stage, verdict, bracket tree, emitted words, warnings, and error or witness data. Every changed outcome appears in the report with its cause. Unexplained changes fail the gate.

A tag projection compares the common classification inventory. It keeps all user tags, atomic and major general-category tags, `_White_Space`, `_Emoji_Presentation`, and `_Emoji_Component`. It excludes Canonical_Combining_Class and other property tags. It normalizes general-category aliases to their long spellings. The projection applies recursively to token and node tags, including attachments, witnesses, warnings, and error readings. Every other result field remains intact.

The workload comparison uses this projection for equality against the baseline. It still compares parse outcomes, complete tree structure, values, images, sources, spans, and all retained user tags. A reviewed full-corpus change does not excuse different parse work in a timed workload. Separate conformance cases inspect complete unprojected profiles, generic set operations, and serialization.

The harness records both revisions, environment, selection manifest, raw timings, medians, peak memory, serialization time, and full-corpus differences. It exits unsuccessfully for a timing failure, missing measurement, unexplained outcome change, or changed timed-workload result. CI requires this comparison for implementation changes that affect profiles. The gate cannot pass through omitted logical tags or reduced parse work.

## JavaScript calls

`lib/js/test/call-spreads.test.js` parses the libraries, tools, playground, and browser bundle. It refuses spread arguments in calls and constructors. It examines template expressions and optional calls. It also refuses calls to `apply`, including calls through a literal property name. Parentheses around a literal property name do not change this rule.

## Growth cases: `growth.json`

```
[{"description": "...", "pipeline": PIPELINE, "text": "mi {links} klama", "link": ".e do",
  "small": 10, "large": 40, "most": 5}, ...]
```

Each item says that a bundled pipeline's work on a long text grows in proportion to its length. A condition that reparses each whole prefix makes work grow faster than text length. No other case exposes this cost. The library builds two texts from `text`. It replaces `{links}` with `small` copies of `link`, joined by spaces, and then with `large` copies.

Both texts must parse. The library counts recognizer items for each text in the main parse and every nested parse. It excludes items made while loading the pipeline. A library with a shared memo (engine §4.3) counts with the memo off, so that answers from the small text never shorten the large one. The count for `large` copies must be at most `most` times the count for `small` copies.

## Notation growth cases: `notation-growth.json`

```
[{"name": "groups", "description": "...", "prefix": "%rule text ", "open": "(", "middle": "A",
  "close": ")", "suffix": ""}, ...]
```

Each item says that reading a document whose constructs nest deep costs work in proportion to its length. A reader that types or copies a whole subtree at each level of nesting makes a deep document cost the square of its depth. No other case shows that.

One item nests sequences that each capture the same name, so the check of repeated captures marks captures at every level. The library counts each marking among its reader's steps.

Some items repeat no nesting but one long token, such as a name, a comment or a string. Each says that the lexical stage reads a long token in work in proportion to its length. A lexer can try every prefix or scan to a token's end from each character. Either behavior makes work grow with squared token length.

The library builds the document `prefix`, `open` n times, `middle`, `close` n times and `suffix`, in a fence. It builds it for n = 250 and for n = 1000. It reads each once with its reader, after one read that loads the notation. The read can end in an error. The library counts the items that its recognizer makes and the steps of its reader and of the walks of what the reader reads. The count for 1000 must be at most five times the count for 250.

The JavaScript library also reads each document with the handwritten bootstrap reader, whose lexer counts its steps too. The Rust library reads each on a thread with a stack of 2 MiB, which no depth changes. The Go library also reads each nested 20,000 deep, with the stack of a goroutine held to 1 MiB. A reader or a walk that recursed as deep as the document nests ends the process there.

A library compares only its own two counts. Each library makes its items in its own way.

The Python tests need Python 3.14 or later. Their work counters use `sys.monitoring` to watch the selected code. Each nested counter uses a separate monitoring tool. Each counter disables its events and unregisters its callbacks before it frees the tool. The counters include calls, line steps, loop jumps, and weighted reads by C operations. A budget stops the work before the first unit past it runs.

## Query depth cases: `query-depth.json`

```
[{"name": "begins-chain", "description": "...", "grammar": "%rule text {x} ...", "link": "a",
  "count": 20000, "suffix": "b"}]
```

Each item says that nested queries nest as deep as the input makes them, with no bound (engine §4). A grammar whose conditions start a query inside each nested parse makes a chain of active queries as long as the text. A library that runs each nested parse on its call stack runs out of stack on such a chain.

The library loads `grammar` as the one stage of a pipeline, which reads the text's characters. It parses `link` repeated `count` times, then `suffix`, and the parse must succeed. The parse uses an ordinary stack. JavaScript and Python use the main thread. Rust uses a test thread of default size. Go uses a goroutine whose stack is held to 1 MiB.

## Query work cases: `query-work.json`

```
[{"name": "queries-in-one-step", "description": "...", "head": "%rule text \"a\"\n%conditions ",
  "item": "$.following-tokens.parse(r{i} …)", "joiner": ", ", "tail": "", "rule": "\n%rule r{i} ε",
  "count": 400, "text": "a", "most": 8}]
```

Each item bounds how often a step or term evaluates its parts when it starts many queries. A query whose answer is not yet known halts the evaluation while its nested parse runs. The evaluation must then go on from where it halted. Restarting from the first condition evaluates preceding parts once per query. The work then grows with the square of the query count.

The library joins `item` for each i from 0 to `count` − 1 with `joiner`. It puts `head` before them and `tail` after them. It then appends `rule` once per i. In `item` and `rule`, `{i}` stands for i.

It loads the grammar as the one stage of a pipeline and parses `text`, and the parse must succeed. The library counts every visit of a node of a condition or a term, before it evaluates the node, also in an evaluation that halts. The count has a budget of `most` times `count`, and the parse stops at the first visit past it.

## Shared memo runs: `shared-memo.json`

A shared memo caches query answers between parses on one pipeline (engine §4.3). Each run supplies inputs and options to test that reuse.

```
{"description": "...", "runs": [{"pipeline": "lojban/bpfk", "texts": ["klama"], "options": [{}, {"until": "forms"}]},
  {"grammar": "%rule text X", "inputs": [[{"text": "x", "tags": ["X"]}]], "options": [{}]}]}
```

Each run tests that parses on one pipeline do not depend on each other, which the shared memo of engine §4.3 must not change. A run names a bundled pipeline, or gives `grammar` as an engine case does. Its inputs are `texts`, or `inputs`, which are token lists in the form of engine cases. Its options are option sets in the form of engine cases.

The Go, JavaScript and Python libraries bound each generation at 8,192 entries. The bound-comparison workloads parse single words to the forms stage of the `lojban/bpfk` pipeline, once for each bound. In JavaScript, a bound of 8,192 entries saves about 90% of the time that 32,768 entries save. In Python, 8,192 entries save no more time than 4,096, and add about a third of the memory that 32,768 entries add. Go has no measurement of bounds. The Rust library keeps no shared memo.

The parses of a run are each input under each option set, input by input. A library first makes each parse on a pipeline whose shared memo holds nothing. These results are the reference. A library without a shared memo makes each reference parse on a fresh pipeline.

It then makes the parses on one pipeline, in order, then in reverse order, then in order again. A library with a shared memo uses its default bound there. It repeats the parses on one pipeline whose bound is one entry for each generation, so that eviction happens during each parse. Each result must equal its reference as canonical JSON. A parse that ends in an error must give the same error.

Where pipelines can serve several threads, a library also makes the parses from several threads at once on one pipeline. Each thread makes every parse of the run, from its own starting place, and the test checks that each parse runs. It compares each result in the same way. The Go library runs this threaded test under the race detector in continuous integration.

Some runs pin one field of the shared key each: a token's value, image, tags or source offsets, or the source text. The runs for the value, tags, offsets and source text ask one query in each parse. So the memo of one parse cannot hide a missing field there. The run for the image asks two queries in each parse, over spans that differ only in an image. No run pins a token's text, since no condition reads it.

Other runs keep prefix queries apart from whole queries, and serve forest tags and whole-query answers from one entry. Others turn on a gate of a classifier entry, or a conditional feature, over the same span content. One run asks a query that is an error of the grammar. One asks about a span longer than 64 tokens, and one puts separator characters in token values.

The runs with `without-elision` hold answers that read an aligned query, directly or through the memo of the parse. A library with a shared memo checks that the rules `driver` and `wrap` never enter it. Its test hooks see each served answer, and the start and end of each aligned nested parse. The shared memo must serve no answer while an aligned query is active, and the test must see some ordinary shared hits. The test also checks that aligned queries start, and that its own count agrees with the library's at each served answer.

The bound is a setting inside each library, for its own tests. It is not part of the API.

## Close growth cases: `without-elision-growth.json`

A nullable rule accepts an empty span. These cases bound close storage when a nullable rule repeats one shared child twice.

A close node stores an omitted terminator, a ranked seal, or a shared concatenation. A ranked seal records an uninspected ranked group.

`case` names the engine fixture that defines the family. `depths` gives the rule depths that each library tests.

`nodesPerDepth` and `slack` set the bound `nodesPerDepth*(depth+1)+slack`. Every library stops a growth case when close node creation passes this bound.

An aligned witness is a query proof with matching closes.

The runners replace `r16` with the selected deepest rule and regenerate each doubled rule. Each runner also demands that rule as an aligned witness, so the bound exercises close concatenation. A family entry with `itemsPerUnit` or `nodesPerDepth` also requires `slack`.

`unusedCases` is a nonempty list of ordinary fixtures that receive an unreachable facility rule. These fixtures must keep their expected results and allocate no close observations.

An observed capture retains close information for a query. A caller is a rule that uses another rule.

`callerScope` bounds an ordinary repetition beside an observed capture. The observed rule can reach that repetition through a parenthesis. Its demand must not split the ordinary caller into different close sequences.

`impossiblePrefix` bounds a capture whose first token cannot start its aligned witness. The capture cannot be empty or begin with an omission. It needs no close sequences because every possible witness fails before their comparison.

Both families repeat the fixture's unit for each count in `lengths`. `maxCloseNodes` bounds close sequence nodes. `maxCloseStates` bounds close observation states. `itemsPerUnit` and `slack` bound chart items by `itemsPerUnit*length+slack`. Each library stops before its first count past a bound.

A family run uses `.without-elision-except`. Its entry names an engine fixture in `case`, and its strict twin in `strictCase`. Every library runs both at each size in `lengths`. The strict twin uses `.without-elision` instead.

An entry with `depths` uses those rule depths instead of token lengths. It regenerates the doubled rules as the strict case does. Every entry keeps its absolute bounds beside its bounds over the strict twin.

Each library also runs the shared engine cases with a conformance switch for family alignment. The switch applies the whole-observation deletion test of engine §4 beside the item summaries of §4.1. Both answers must agree for every eligible family witness. Only this switch can retain permission marks for the independent test.

A library records chart items, proof edges, close observation states, close sequence nodes and cycle contexts, with elapsed time and peak memory. For the family run, it also records summary states and automaton steps. A summary state is one distinct summary that some item of a family query takes. The dead summary and the identity of an empty item count only once an item takes them. Automaton steps follow the costs of engine §4.1. A witness record costs `2(n+1)` steps, and an image or preimage costs one step for each row of its relation.

A join costs one image for each row. An empty item without records has the identity relation, and an image, preimage or join through it costs nothing. A close or block that the automaton does not read costs nothing, such as one beyond `b`. The JavaScript work counters call these seven `items`, `packedEdges`, `closeStates`, `closeSequences`, `summaryContexts`, `familySummaries` and `familySteps`. No library retains a marked close, so there is no count of marked events.

Most bounds compare a run with its strict twin in the same library. An entry can hold these fields:

| Field | Bound at each length |
| --- | --- |
| `overStrict.itemsPercent`, `.itemsPercentPerUnit` and `.itemsSlack` | items ≤ strict items × (itemsPercent + itemsPercentPerUnit × length) / 100 + itemsSlack |
| `overStrict.closeStatesPerUnit` | close states ≤ strict close states + closeStatesPerUnit × length |
| `strictBound.closeStatesPerUnit` and `.closeStatesSlack` | the strict twin's close states ≤ closeStatesPerUnit × length + closeStatesSlack |
| `summaries.perSquare` and `.slack` | summary states ≤ perSquare × length² + slack |
| `steps.perCube` and `.slack` | automaton steps ≤ perCube × length³ + slack |
| `equalsStrict` | items and close states equal the strict twin's |
| `atMostStrict` | items and close states do not exceed the strict twin's |

Within `overStrict`, a missing field is zero. An entry without `overStrict` has no bound over its twin. `itemsPerUnit` and `slack` set an absolute linear bound on items.

## Result mutants: `result-mutants.json`

```
{"mutants": [{"name": "...", "case": "attach-tie.json", "path": ["error", "token"], "set": 0}, ...]}
```

Each mutant is a change to a canonical result that breaks an invariant (above). Every library runs the engine case `case` under `engine/`, and makes sure that its result keeps the invariants. Then it applies the change, and requires two refusals. The engine runner refuses the changed result, and so does the corpus runner.

So the four runners hold the same invariants, and no library keeps a list of its own. Each runner requires at least one mutant, so an emptied file does not pass in silence. `node tools/sync.js --check` makes sure that the file and corpus meet their schemas (`tools/fixture-shapes.js`).

`path` leads from the result to the member or element that changes. A step is a member name or an index into a list, and the index -1 is the last element. No other negative index is defined. The change is one of these:

- `set`: the value there becomes the given value, `null` included.
- `copy`: the value there becomes a copy of the value at another path of the same result.
- `keep`: the list there keeps only its first `keep` elements.
- `remove`, with the value `true`: the runner removes that member. The last path step is a member name because the runners remove list elements in different ways.
- `append`: the runner adds the given value at the end of the list there.

## Corpus cases: `corpus/*.jsonl`, `corpus-extra/*.jsonl` and `core.txt`

Each line is one language text and its required result:

```
{"id": "cll.5.1.c5e1d1", "text": "do mamta mi", "pipeline": "lojban/cll", "expect": "accept",
 "verdict": "unique", "words": ["do", "mamta", "mi"], "brackets": "(do [mamta mi])"}
```

The corpus format cannot express `feature-conflict`, which has no input position. Shared engine cases pin this error for bundled pipelines.

Two folders hold the cases, in the same format:

- `corpus/*.jsonl` is the main corpus. It holds each case that a person wrote or chose for a purpose. It also holds some cases from collections, such as a case that shows a rare structure, word form or refusal.
- `corpus-extra/*.jsonl` is the extra corpus. It holds cases from collections, and most of them repeat what main cases show.

"The whole corpus" means both folders. "Rules for the two folders" below says where a case belongs.

Corpus identifiers stay stable when grammar rules change.

Pipeline and grammar documents define pipeline behavior. Corpus cases pin their texts, verdicts, and images. Shared engine cases also test stage values, recipes, attachment ownership, and source gaps. Image equality alone does not establish equal structure or ownership. Structural comparisons use each stage's input coordinates and map positions when token counts differ between stages.

`corpus/literary.jsonl` contains structural twins of stories, poems and songs, and paired repair cases for `lojban/cll` and `lojban/bpfk`. [Text sources](text-sources/README.md) records their sources and the changes of the texts.

`corpus/real-texts.jsonl` is the main file for short texts that speakers wrote in chat, mail, meetings, and web pages. The same document describes the records of their addresses, dates and authors. It also gives the rules for a new text in either folder.

- `pipeline` is the full name of a bundled pipeline. `features`, when present, lists the features that the case turns on. `withoutFeatures` lists those that it turns off.
- `expect` is `accept` or `reject`. For an accepted text, `verdict` is the verdict of the last stage, and `brackets` is its tree, with elided terminators hidden. For a rejected one, `stage` names the failed stage. A `reported` case requires `verdict`, the failed stage's retained `unique` or `resolved` verdict.
- In a plain rejection, `at` is the start of the error's `source` in the text. For a `reported` result, it is the first diagnostic's source start. A carried diagnostic keeps its raising stage's source coordinates. It counts code points from 0.

  At the end of the stage's input, `at` is the end of the source of its last token. If no pause, attached indicator, or erased word follows that token, the position equals the text length. In case `adhoc.syntax.at-end-after-attached-indicator`, format 49 stops at 5 in `mi le ui`. That is the end of `le`, which carries `ui`. Format 50 stops at 8.

  A change in a preceding stage can move the failing token's start or end. For example, splitting words differently can move `at`. A change of that position fails the case. Two different failures can stop at the same place, so `at` does not show the reason for the rejection. It and the accepted twins of a rejection make the cases stronger, and neither proves the reason.

  An error with no position, such as an ambiguity, gives no `at`.
- `error` is present for `ambiguous` and `reported` results. It is `{"kind": "ambiguous", "reason": "tie"}`, or the same with the reason `elision-only` (engine §6, §7). A named-error case uses `{"kind":"reported"}` and its ordered `errors` list below. Other results have no `error`, including plain rejections and grammar failures. A case expects an ambiguity with `expect` set to `reject`, its `stage`, and this `error`. A third value of `expect` is not needed.
- The `reason` inside `error` is the reason of the ambiguous error. It is a field of `error`, and it is not the case's own `reason`, which explains the expected verdict (below). A case can have both.
- `ties`, when present, contains exactly one nonempty stage name. It requires `expect: "reject"`, and its name equals `stage`. A tie ends the run, so at most one stage has it, and that stage can come before the last.
- `errors` is required for a `reported` case and whenever another failed envelope contains named errors. It is absent otherwise. Each entry is `{"code":"unmatched-fi","at":0}`, with optional `stage` to pin the raising stage. The complete nonempty list pins diagnostic count, codes, positions, and report order.

  A `reported` case's `at` equals its first entry's `at`. A plain rejection keeps its rejection position. Ambiguity still has no `at`. Carried diagnostics change neither rule.
- A present `warnings` field pins every warning in result order as `{"stage":"words","code":"y-cmavo","at":3}`. `at` is that warning's original source start. An empty list requires no warnings. The stage names the warning's origin, rather than its later reporting stage.

  Pending earlier stage-level warnings precede the reporting derivation's preorder collection. A token leaf supplies its carried warning list in its stored order, including the carrier and attachment order of engine §11.5. Ties use the two-reading collection of engine §12.1. Message wording and other coordinates belong in shared engine cases.
- `words` records the words stage's output when that output is present. The case writes each token as its image (engine §5). The pipeline's grammar recipes supply pause spaces and verbatim text.

A runner also tests tie invariants (above) for each corpus result. It fails a case whose result has the error code `elision-witness-lost`. Some corpus texts tie in their pipeline, and those cases expect the tie. Each library also tests that its runner refuses the result mutants above. A case uses its pipeline declarations and the caller configuration.

For fields other than `warnings`, every field present in the case or result must agree. Error entries compare `code` and `at`. A supplied `stage` also participates. Carried diagnostic coordinates never change to the reporting stage's token positions. A `reported` case requires `verdict`.

The optional `warnings` field is an exception. If present, it compares the complete projected list exactly and in order, including `[]`. If absent, it compares nothing.

Every runner compares the required fields, including diagnostic codes and positions. A present `warnings` field requires exact equality of its projected list.

The runners differ on input that this format does not allow, such as a field whose value is null. So `node tools/sync.js --check` first makes sure that every case meets its schema (`tools/fixture-shapes.js`). Each file is UTF-8, and each line is one JSON object. No object has a member name twice, at any depth, and every string is a sequence of Unicode scalar values, with no lone surrogate.

A case has only the fields above, and none of them is null. An accepted case has `verdict` and `brackets`. A `reported` case also requires `verdict`. A rejected case has `stage`. It has `at` for plain rejection or a `reported` result, and no `at` for ambiguity.

The optional `seeded` field records a reference fixture's verdict, `"accept"` or `"reject"`. When gencmu expects a different verdict, `reason` explains that expectation in terms of its grammar. A case can also have `reason` without `seeded`, to explain a grammar change or a pipeline policy. `node tools/corpus-departures.js` lists every such case, grouped by reason. A change to the `words` or `brackets` of a case needs no field of its own. It is a change to what gencmu produces, made in the same commit as the grammar change that causes it.

`core.txt` lists the ids of the core sample, which every library runs on each pull request. Each identifier must name a main case. The sample holds every case that pins a text that a checked document quotes ("Quoted texts" below). So a change that makes such prose false fails in every library. On a pull request, JavaScript also runs the main corpus, and Rust runs the whole corpus. Every library runs the whole corpus nightly. To run every case in JavaScript, run `GENCMU_CORPUS=full node --test test/corpus.test.js` in `lib/js/`.

### Rules for the two folders

The folder of a case states which corpus it belongs to, and no field repeats it. `node tools/check-fixtures.js` makes sure that these statements are true:

- An id is in one folder only.
- A case with a `reason` is a main case, and so is a case with `seeded`.
- `core.txt` names main cases only.

A new case goes into the main corpus. A person wrote it or chose it for a purpose, and its id or its `reason` states that purpose. The id of a real text names its source instead.

Sometimes a contributor takes many cases from a collection, and no person chooses each case. Such a set goes into the extra corpus. If one of these statements is true, the contributor then moves a case to the main corpus:

- The case shows a structure, a word form or a refusal that the contributor can name, and no main case shows it. The commit message names it.
- A grammar document quotes the text of the case.
- The case has a `reason`.

Before the move, a reader makes sure that the brackets or the rejection of the case follows from the grammar and the written words. An unusual structure often comes from a slip of the author of the text.

A real text is a text that a speaker wrote for other speakers. It needs a reader in either folder, also when it comes from a collection. Before the text becomes a case, the reader makes sure that its brackets or its rejection follows from the grammar and the written words. If the author means another grouping, the case stays valid, and `meant` in its excerpt states the difference. [Text sources](text-sources/README.md#rules-for-a-new-text) gives the rules for such a text and two limits.

The words of a structural twin are made up, so it has no meaning of an author, and no reader can judge its brackets. Its [meaning record](meanings/format.md), if there is one, gives only the sense of the structure. It takes its expectation from its original, after a reader approved that expectation. "Structural twins" below describes the tool that makes sure of the equality. If no reader approved the original, the twin only pins what the parser does.

A move between the folders changes no field of a case. The line of the case goes to the end of the file with the same name. For example, it goes from `corpus-extra/corpus.jsonl` to `corpus/corpus.jsonl`. An extra case that gets a `reason` moves to the main corpus in the same commit. No rule moves a main case to the extra corpus.

### Structural twins

A structural twin is a test text that parses in the same way as its original but does not hold its words. The corpus has a twin if the repository does not hold the original text.

A twin keeps the length, the cmavo, the letter words, the digits, the spaces and the punctuation. Random letters of the same shape replace each content word, which is a brivla, a name or a foreign word. Random letters also replace foreign quotations and the text after `fa'o`. One word of the original has one new word in the whole twin.

If a letter word of the text names the first letter of a content word, that letter stays. So a pronoun such as `gy` keeps its reference, and a name of that one letter stays. The predicate variables `broda` to `brodu` stay too.

`tools/twin.js` makes the twins:

```
node tools/twin.js make WORDS CASES --report REPORT
```

`CASES` is a file of corpus cases with the original texts, and each case has its approved expectation. `WORDS` is a list of known words, which no new word can repeat. Each line has a word, a tab and its type, such as `gismu`, `lujvo` or `cmevla`. `twin-words.tsv` is a small list for the tests. For a corpus case, use a list with all words of the dictionary and the corpus.

The command writes a case with the same id for each twin. It leaves out the `reason`, because a reason can quote the original. A maintainer writes the `reason` again, from the twin. The report has one line for each text, with counts and offsets but no word of the original.

The tool parses each twin and compares it with its original at every stage. The tokens, the trees, the verdicts, the warnings and the errors must be equal. Only the letters of the replaced words can differ. If a new word changes a result, the tool draws another word. If it finds no twin after 40 rounds, it reports the text as failed.

Some texts get no twin. For example, a `sa` inside a foreign quotation turns on a feature, and the random letters of a twin rarely form a `sa`. `lojban/cll` can divide a name at `la` or `doi`, and then the text gets a twin only for the other pipelines.

A random word can look like a rude word. Read each twin before you commit it, and make a new one if necessary.

If a grammar change moves the expectation of a twin, compare the twin with its original again:

```
node tools/twin.js check ORIGINALS
```

`ORIGINALS` has the original cases under the ids of their twins. The command finds the twins in the corpus, and it exits with 1 if a twin differs. The repository does not hold the originals, so ask a maintainer to run this check. If a twin differs, replace it with a new twin.

A rare word can take another pattern of vowels and consonants, but a name cannot. In the reports of both commands, `reshaped` counts these words.

### Grammar changes that change cases

The author of a grammar change runs both folders in Rust with `GENCMU_CORPUS=full`. A changed case is a case that needs a new outcome because of the grammar change. The pull request lists each cause of changed cases. For each cause it gives these facts:

- The id of each changed main case.
- The old and new outcome of one of these main cases, which shows the cause.
- The number of changed extra cases.

A reviewer reads the main cases. The extra cases of a cause get their new outcomes, and nobody has to read each one. They are right if they show the same difference as the main cases of that cause.

If a cause changes extra cases and no main case, the author first adds main cases that show it:

1. Take the two shortest changed extra cases of that cause, or the only one.
2. If the shortest text has at most 300 characters, move these cases to the main corpus.
3. If that text is longer, add a short case that shows the cause to `corpus/adhoc.jsonl` instead.
4. Name the cause and its main cases in the pull request.

So main cases show every cause.

### Accepted differences

`corpus-differences.json` lists the agreed differences between formats 49 and 50. The list includes cases from both corpus folders.

Each group has a reason and a list of changes. Each change gives a corpus ID, a field and its exact format 50 value. The corpus case supplies the pipeline and the format 49 pin. An ID and field pair occurs once in the list.

```json
[{
  "reason": "The failing unit starts at its marker ba'e. The error points to the start of that unit.",
  "changes": [{"id":"corpus.camxes.255","field":"at","new":1}]
}]
```

The list holds `at` as a nonnegative integer, `words` as an array of strings, and `brackets` as a string. The change that first pins `values` in a case also adds that field to the shape of the list.

`lib/js/test/format50-corpus.test.js` checks the whole format 50 outcome of each listed case of at most 600 Unicode scalars. CI compares a paired sample and all `eberban/refgram` cases. The full comparison below also covers the long listed cases, including Alice chapters 05, 06, 07 and 09.

At the switch to format 50, the new values move into the corpus cases. The list and the comparison go away.

#### Repair a difference

> A new difference can come from an earlier change because added cases move the sample. After changing cases or grammar, run the affected pipelines without `--step`. Inspect both results. Fix defects or add agreed fields to tests/corpus-differences.json. See “Accepted differences” in tests/README.md.

Run this command from the root. Replace `eberban/refgram` with the affected paired pipelines, separated by commas.

```sh
node tools/transition/corpus-compare.js tests/corpus tests/corpus-extra --pipelines eberban/refgram --accepted tests/corpus-differences.json --workers 4
```

Use both corpus folders and the complete list. Leave out the step, length and part limits. For a Lojban pipeline, keep `--max-chars 1500` or use the heap of the full command below.

Inspect both results, starting with the first differing stage and its grammar. A pin mismatch or a difference outside `at`, `words` and `brackets` is a defect and cannot go in the list.

For an intentional change, get agreement on the exact fields. Copy only `id`, `field` and `new` from each approved `notation` line into its reason group. Add a group for a new cause. Investigate stale entries before removing them and any empty groups. Rerun the affected pipelines. Only the full comparison checks every live difference.

```sh
node --max-old-space-size=14336 tools/transition/corpus-compare.js tests/corpus tests/corpus-extra --pipelines paired --accepted tests/corpus-differences.json --workers 1 --checkpoint OUT > differences.jsonl
```

Use a fresh checkpoint for changed code or selection. Keep raw output outside the input folders. On the shared VM, prefix corpus runs with `HEAVY_PRIORITY=normal HEAVY_LABEL=gencmu/accepted-map /build/locks/run-heavy`.

### CLL source identities

For examples from *The Complete Lojban Language* (CLL), `cll.NUMBER.ANCHOR` uses the CLL 1.1 display number and the XML source anchor. The anchor identifies the source. Suffixes distinguish fixtures for the same source. The `.inherited` suffix distinguishes a fixture when another case uses the canonical identifier.

Unnumbered illustrations have numeric fixture labels. Their reasons state that those labels are not example numbers in the local CLL 1.1 rendering.

Numeric suffixes in `adhoc.syntax.errata.*`, `adhoc.syntax.errata-controls.*`, `adhoc.syntax.elision-unforced.*`, and `adhoc.syntax.negation-scope.*` name their candidate positions. A missing position corresponds to a shared corpus record or duplicate erratum text. The shared records explain their cases, and `core.txt` includes their identifiers. Other identifiers describe their content.

## Meaning records in `meanings/`

The folder `meanings/` records what texts of the corpus mean, for tools that go further than a parse. No parser test reads these records.

In Lojban, `alice.jsonl` has the records of *Alice's Adventures in Wonderland*. The files `cll.jsonl` and `cll-1.0.jsonl` cover examples in *The Complete Lojban Language*. The file `real.jsonl` has the short real texts, and `muplis.jsonl` has the muplis phrases. The file `chat.jsonl` has the longer chat texts, and those with words such as `ri`. See the [Lojban format](meanings/format.md).

The file [`eberban.jsonl`](meanings/eberban.jsonl) gives meaning records for accepted Eberban cases. A newer accepted case can have no record yet. The records show which referents fill the places of each predicate. See the [Eberban format](meanings/format-eberban.md).

## CLL footnotes: `cll-footnotes.json`

A footnote is a reference whose definition follows the document. `tools/cll-footnotes.js` compares each CLL footnote with the published headings and example anchors in `cll-footnotes.json`. The file pins CLL 1.1 and the later versioned sources that the documents cite.

A source hash identifies the exact downloaded bytes. Page records include this hash, headings, and example numbers. The check reads the index once and uses no network. Both `tools/sync.js` and the JavaScript document tests run it.

Run `python3 tools/cll-footnotes-index.py` from the repository root to refresh the index from the published sources. The generator reads each source page once. To use saved source pages, add `--cache-dir PATH`. Read each citation's clause to make sure that its source supports the statement. Matching numbers alone do not prove that relationship.

## Quoted texts: `quoted-allow.txt`

A grammar document often says what gencmu does with a Lojban text that it quotes. A main corpus case pins that text. Then a grammar change that makes the sentence false fails the case. `node tools/quoted-texts.js` makes sure that each quoted text has a case or an entry in the allow-list `quoted-allow.txt`. `node tools/sync.js --check` runs the same check.

A quoted text is a code span in the prose of a document, outside code blocks, with these properties:

- It has two words or more, separated by white space. A single word is often a name or a part of a rule.
- It holds only lowercase ASCII letters, apostrophes, periods, commas and white space, and each word has a letter. So a rule name is not a quoted text, since it has a hyphen or a digit. Nor is a selma'o or a token, which is uppercase, or jbogenbau, which has brackets and other symbols.
- It holds no `...` or `…`, which mark a gap in the words.

The check finds the code spans with the CommonMark and GFM parser of `tools/markdown.js`, so a code block holds none. Every prose block is one line, with its code spans ("Documents" in `docs/design.md`). So the line of a text's code span is the paragraph, heading or table row that quotes it.

The check covers every document that the `lojban/cll` and `lojban/bpfk` pipelines include, at any depth, and the two pipeline documents themselves. `CHECKED_PIPELINES` in `tools/quoted-texts.js` names these pipelines. The includes come from the DOMs of the source documents, and each path resolves as the pipeline resolves it. A checked document has the pipelines that its claims are about: those of the two that include it.

The `lojban/experimental` and `lojban/zantufa` pipelines include some of these documents and layer their own over them. So a claim about one of them is checked only where the prose names it. Every other grammar document is left out with a reason. A document that only other pipelines include has the reason that names them, read from their pipelines.

The pipeline documents of those pipelines, and any document that no pipeline includes, have a reason in `UNCHECKED`. A grammar document with no reason is an error, so a new document is not left out in silence.

The words of a quoted text, joined by single spaces, are compared with the text of each main corpus case, written the same way. A quoted text needs a case of each pipeline of its document. Its scope can name more pipelines, as in "the `lojban/bpfk` pipeline rejects it" or "In `lojban/cll` and `lojban/bpfk`". The text then needs a case of each of those too.

The scope includes the list item that holds the text and every enclosing item, even inside a block quote. It excludes nested lists from each item. Outside a list item, the scope is the paragraph, heading or table row. A blank line inside an item changes no scope.

A name in a nested item does not scope its parent. A name scopes all nested items. A full name counts when it stands in prose, a code span, or the text of a link. Matching uses its canonical spelling.

The checker matches full pipeline names, including names in code spans. Link destinations do not set scope. Bare `CLL`, `cll`, and `experimental` do not name a pipeline. `gencmu/jbogenbau` is outside the Lojban prose check.

Each pipeline that a text needs has one reading of it. A case of the whole text gives its verdict and brackets. A case of an entry (below) gives its verdict and role. The two kinds are compared apart.

The pipelines that the scope does not name must read the text alike, since the sentence then speaks for all of them. A text with different readings in two pipelines is an error unless its scope names one of them. Naming a third pipeline does not change this. The sentence then says which pipeline it is about, and what the other does. This compares only the cases, never the sentence.

A sentence that says how a text reads quotes that exact text. For example, it says "Here `le poi blabi gerku cu klama` parses", not "the text without `ku'o` parses". Then the check sees the text that the claim is about.

The case pins what the sentence says about the text: its verdict, and its brackets or words where the sentence says how the text reads. Before you add a case, parse the quoted text to make sure that the claim holds. If the claim is false, correct the prose. No tool compares the verdict that a sentence states with the case.

When a case fails, the JavaScript corpus runner names the lines that the case pins, as `quoted at grammars/lojban/cll/syntax.md:669`. These are the lines that quote the case's text, and those that quote a fragment that an entry of `quoted-allow.txt` pins with the case. The prose there can be false.

A case that pins a quoted text is a main case, and the check does not read the extra corpus. If only an extra case has the text, move that case to `corpus/` and add its id to `core.txt`.

Every case that pins a quoted text, by its own text or through an entry of `quoted-allow.txt`, is in `core.txt`. So every library runs it on a pull request. The check reports a case that is not there.

Each entry of `quoted-allow.txt` covers one quoted text in one document: every line that quotes it there, or the lines that the entry names. Its line is the text, then ` # `, then the document, with ` @ "PHRASE"` for each line where it names them. An example is `va pu # grammars/lojban/cll/syntax.md @ "Space can precede time"`. Then comes one of these:

- ` = ` and cases, each as its id after its role. A role applies to the ids after it, and a role with no id after it is an error. A role is the name of a rule, `words` or `reject`. The check parses each case.

  With a rule, the tree of some stage has a node of that rule whose words are exactly the quoted text. With `words`, some stage gives the text's words as the images of tokens in a row, one image for each word. The pipeline's grammar recipes define these strings. For example, `la djim.bu` has the images `la` and `djim bu`.

  These tokens, with their attachments, also stand together in the case's text: no letter between them is outside them. So `mi ui klama` shows `mi klama`, and `mi do si klama` does not. With `reject`, the pipeline rejects the case. Both `at` and the parsed error's source start lie within the quoted text or its following word. The cases include each required pipeline, even when a whole-text case contains the fragment's words. Such a whole-text case does not pin the fragment's claim.

  This form is for a part of a text that the sentence makes a claim about: a special grouping, a rejection or a repair. An example is `na'e ka'e` as one `simple-tense-modal`. The author makes sure that the role is the one that the sentence gives the fragment.
- ` # ` and the reason. This form is for notation, such as `nu'i terms nu'u`, and for a shape that a rule produces as written, such as `mi .e do`. It is also for a part of a reading that the grammar does not choose, where the whole text has its own case. A reason that begins with "deferred:" names the branch responsible for the text's pin.

The sentence on each line makes its own claim. When a document quotes an unpinned text on several lines, its entry names those lines. Each line can also have its own entry.

A phrase names a line by its content, not by its number. So an edit above the line never changes the entry. The phrase is a part of the line's Markdown, such as a few words of the sentence that quotes the text. It names the one line of the document that quotes the text and holds the phrase. The check reports a phrase on no such line or on several. It also reports an entry that names no lines and covers several, and a named line that does not need the entry.

Lines that begin with `#` are comments. An entry that the check does not need is an error, so the list does not keep stale entries.

## Unicode normalization

`unicode/NormalizationTest.txt` is the complete Unicode 15.1 normalization conformance file from Unicode.org. Each library tests its canonical decomposition against every data line. Columns 1, 2 and 3 decompose to column 3. Columns 4 and 5 decompose to column 5. Every scalar that part 1 omits decomposes to itself.

The shared engine cases also pin original sources, canonical ordering, class-zero barriers, leading marks, Hangul arithmetic and caller tokens. Loader cases cover table-dependent caches, exact escaped scalars, original user-constant positions, and include paths. Escape-inspection cases pin the ordering between lexical recognition, escape errors, syntax errors, and reader errors.
