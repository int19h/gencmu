# The library API

The common API gives every gencmu library the same operations on the same data. An API is the operations that a library exposes. Each library spells them the way its language spells things. This document says what the operations are. The engine specification, `docs/engine.md`, says what they compute. `docs/output.md` says what the results look like as JSON.

The audit is a JavaScript library and CLI tool outside the common API. Engine references to audit notes describe that tool. Other libraries discard template histories after expansion. Their conformance tests inspect instance names through an internal expansion result.

## What every library offers

### Loading a pipeline

A pipeline runs grammar stages in sequence. A stage is one step with its own grammar. A pipeline document names its stages and the grammar documents that each stage uses. The loaded object is a `Pipeline`. A library loads a pipeline in three ways:

- It loads a bundled pipeline by its full name. The name is its directory path under `grammars/`, such as `lojban/cll`. Its resource key is `grammars/NAME/pipeline.md`.
- It loads a pipeline document from disk. The library finds grammar documents relative to that pipeline document. Bundled resources supply `data/unicode/unicode.txt`, `data/unicode/unicode-properties.txt`, and `data/preparsed/gencmu.json`. The standard names file, `data/unicode/unicode-names.txt`, also comes from the bundle.

  The working directory never replaces these resources. A source map can supply replacement names data. The library loads properties and abbreviations with the core data. Core abbreviation escapes use the core map, and other source names require names data. Absolute paths identify documents in errors.
- It loads documents held in memory through a map of `/`-separated paths to text. The caller gives the pipeline document's path in that map. Resource keys are relative to the package root, which holds sibling `grammars/` and `data/` directories. The map can replace Unicode resources and any `data/preparsed/FAMILY.json`. Libraries fill missing entries from bundled resources except a properties companion for an overridden core.

Every pipeline path must be valid UTF-8. A loader refuses an invalid path with a `usage` error before it reads that path.

A bundled name has two or more segments separated by `/`. Each segment matches `[a-z0-9][a-z0-9-]*`. Names are case-sensitive and have no short aliases. Invalid names and missing bundled pipelines cause a `usage` error before grammar loading.

`bundledPipelines()` lists the package's bundled names in code-point order. Python and Rust call it `bundled_pipelines()`, and Go calls it `BundledPipelines()`. A directory defines a bundled pipeline exactly when it holds `pipeline.md`. Discovery removes the `grammars/` prefix and `/pipeline.md` suffix from each matching resource path. Enumeration includes only valid pipeline names. No separate catalog file defines the list.

The [README table](../README.md#the-pipelines) describes the language pipelines and the notation pipeline.

A `data/unicode/unicode.txt` in the map replaces the bundled table entirely, with no fallback to the bundled data. This holds for `White_Space`, `Emoji_Presentation`, and `Emoji_Component` too, so the table must list the white space that the documents use. The table must give `Emoji_Presentation` to every emoji name that the documents use. Those names must also lack `Emoji_Component`. A code point that the core table omits has category `Cn` and lacks all three core binary properties. A companion's explicit assignments and declared defaults still apply to it (engine §1).

A supplied `data/unicode/unicode-properties.txt` replaces bundled properties without fallback for omitted properties or values. Its Unicode version must match the core table. Even without an additional property reference, the loader reads every present properties file. An unavailable property reference is a grammar loading error at that reference. Missing bundled data, malformed files, and version mismatches are resource loading errors. Node bundle discovery, enumeration, and file reads report these failures as `grammar` errors.

A supplied `data/unicode/unicode-names.txt` replaces bundled names data without fallback for omitted names. Its declared Unicode version must match `data/unicode/unicode.txt`. If bundled resources exist and versions match, an omitted names file uses that bundle. Source names outside the core abbreviation map require names data. Names-dependent cache hits can use bundled fingerprints without reading names files (engine §8). Canonical printing uses the core abbreviation records.

A custom names file can omit standard entries and add names only for unnamed scalars (engine §1). An unnamed scalar has no pinned formal name, algorithmic name, or alias. Controls therefore cannot receive custom names.

A name is unknown only if neither the core abbreviation map nor the combined selected names files resolves it. Unknown names are document errors at `‹`. A missing required file, version mismatch, or malformed file is a grammar loading error (engine §1).

The decoded include target is a relative path, resolved against its declaring document's directory (engine §13). A target that starts with `/` is a grammar error at the directive. Lexical cleaning collapses `.` and each `..` with a parent segment, but keeps `..` that climbs above a relative base. An earlier `..` is not a parent segment. Above an absolute root, `..` stays at the root.

`%names "PATH"` uses the same resolution for extra names resources. A pipeline or grammar document declares extras in its preamble. The loader inherits them through nested includes and restores the parent's set after each include.

Disk loaders read the resolved file. Source-map loaders use that exact normalized key. They preserve caller-supplied keys and the pipeline path exactly. An absent resolved key gives the ordinary “was not found” error.

Bundled loaders supply selected names resources from any family. One example is `grammars/lojban/common/zbalermorna-names.txt`. If a document selects and needs it, the portable caller supplies it. Extras augment the selected standard names, without fallback for omitted standard entries.

Names-file inspection also requires the complete pinned standard reference, independently of selected lookup files. Bundled and disk loaders use the package's `data/unicode/unicode-names.txt`. If the selected base matches the pinned reference fingerprint, that text also serves as the reference. Otherwise, the portable map supplies the reference under `data/unicode/unicode-names-reference.txt`. The reference never supplies omitted lookup entries. Missing, mismatched, or wrong-version reference data causes a grammar loading error (engine §1).

A DOM (document object model) is the parsed form of a grammar document, as `docs/output.md` describes. Each `data/preparsed/FAMILY.json` holds the preparsed DOMs for one family. The required `gencmu.json` supplies the notation bootstrap.

Within one load, a document read serves every include with the same path and inherited names. Separate loads read the current text again.

Each document under `grammars/FAMILY/` uses only `data/preparsed/FAMILY.json`, besides the bootstrap. A bundled pipeline therefore reads only its own family's file. A missing, malformed or obsolete optional file gives cache misses. If no matching cache entry exists, the library reads the document through the notation grammar. An invalid record in a selected current DOM reports the same error as a supplied DOM.

An ordinary entry requires matching text hash, bootstrap fingerprint, core-table hash, properties fingerprint, and DOM format. Bootstrap entries bypass source text hash checks, as engine §8 defines. The properties fingerprint is mandatory, with `null` for a custom core without a companion. A document that loads names data requires matching paths and fingerprints for its standard file and selected extras.

The optional `bundledNames` cache registry supplies fingerprints for unoverridden bundled resources without names-file reads. Any caller-supplied names resource requires loading and inspecting the complete selected set. A portable cache can also declare bundled names resources through this registry. Absent resource keys select those declared bundled fingerprints for cache comparison, without supplying file text.

Core abbreviations depend only on the core hash. Numeric escapes alone add no names dependency. A caller's `data/unicode/unicode.txt` changes the table hash, so it never reuses a DOM that another table produced.

A pipeline that cannot be loaded is an error. A pipeline cannot be loaded when a document is missing, does not parse as the notation, or does not stitch (combine) into a valid grammar. It also cannot be loaded when a document on disk is not valid UTF-8 (engine §1).

For an unreadable document, the library reports a `grammar` error with the message “the document could not be read: REASON”. The message names the document path and the operating-system reason. An include read failure also identifies the `%include` line and column. A missing document keeps the “was not found” error.

An unreadable optional `data/preparsed/FAMILY.json` gives a cache miss. A tie while the notation reads a document is a load error too (engine §8).

The same error type reports loading failures and caller mistakes. The error is an exception in JavaScript and Python, and a returned error in Go and Rust. It carries a message with the document, line and column where known. A tie has no line or column.

A feature-role conflict stores a bare description. The formatter adds its document, position, and stage once.

A loading diagnostic recovers source positions from the exact document instance and names scope that supplied its failing definition.

A diagnostic copies its location fields, including independent copies of `group`, `expression`, and `inheritance`. Editing a caught diagnostic cannot change cached documents or later diagnostics. For the same input and configuration, repeated parsing preserves the formatted diagnostic.

Ranked-choice loading errors carry `code` and any available `group`, `option` and `expression` fields. A `ranked-choice-tags` error can also carry a supplier path in `inheritance`. `docs/output.md` defines their schema and canonical member order. These members remain outside parse-result warnings and document caches.

The JavaScript library writes result format 19 for notation 50. Its result decoder accepts formats 18 and 19. See [Output formats](output.md). All bundled, disk and source-map entry points select notation 50. Includes inherit that selection.

A chosen unit stage gives a `wordView`. The result also gives that view when it selects the reporting stage. A displayed tie gives one view for each reading. Each word gives its family, terminal key, tags, value, image, core span, advance span and producer occurrence.

The core span covers the word. The advance span also covers layout that the producer reads with the word. A capture of the unit gives the core. A capture of the surrounding rule can include the attached layout.

Layout, erasure and retained damage can give events. Each event names its interval and the occurrence that owns it. A unit inside another unit appears in the producer tree. An omitted unit appears as a syntax leaf with an empty span. Neither appears as another word in the view.

Use `loaderForNotation(50)` in JavaScript, `LoaderForNotation(50)` in Go or `loader_for_notation(50)` in Python and Rust to select it explicitly. The factory selects the loader for bundled, disk and source-map inputs. A request for an unsupported notation version returns a `usage` error.

The loader reads each source with the selected reader. A mismatched supplied DOM or mandatory bootstrap fails. An obsolete optional cache misses and the loader reads the source again. An invalid record in a selected current cache reports the same error and location as a supplied DOM.

### The pipeline's features

A feature is a named switch for a gate or warning code (engine §13).

A loaded pipeline lists its features (engine §13), in code point order of the names. The list includes gates in constant entries and every surviving warning rule, named by its code. Error codes are not selectable features. One name cannot serve different roles across stages. Each feature in the list has its name, its kind (`gate` or `warning`), and whether the pipeline turns it on by default. The CLI and the playground use the list to offer the features by name.

Unconditional declarations, global or stage-local, set `default:true`. The inventory does not depend on the caller's last stage. Conditional declarations contribute feature names without defaults. Warning codes use the same enable and disable arguments as gates. Disabling a warning changes reports only, including message evaluation. Suppression follows the grammar and cannot enable a disabled code.

### Parsing

A loaded pipeline parses a text with these configuration arguments. Each argument is optional:

| Argument | Default | Meaning |
| --- | --- | --- |
| features | none | feature names to turn on for every stage, besides those the pipeline's `%features` turns on. Unknown names are legal and do not change grammar behavior. |
| without features | none | feature names to turn off for every stage, including defaults. If a conditional declaration holds for a disabled feature, the result is `feature-conflict` with its feature and stage. Unknown names are legal and do not change grammar behavior. A name in both lists is a usage error. |
| until | the last stage | the reporting stage and last stage to run. Carried diagnostics report there. An unknown name is an error, and so is an empty name. Go is the exception, as its section says. |
| elision-only | the grammar's own | On or off for every stage that runs. This overrides the stage's `%elision-only` directive. |
| stage trees | compact | Retain the full records of earlier stages with `stageTrees:"all"`. |

Usage errors follow this order: the original text, each caller token in input order, the feature lists, then `until`. The first invalid category ends the call. Within one token, the order of field errors is not defined. When several features occur in both lists, the first one in the caller's enabled list names the error.

A text must be a sequence of Unicode scalar values, or it is a usage error (engine §1). So a JavaScript or Python string with a lone surrogate is a usage error. So is a Go string that is not valid UTF-8. The same holds for every source-map string, including Unicode resources and cached JSON. The loader inspects supplied strings in code point order of their keys before hashing or parsing any entry. A non-scalar string gives a `usage` error with its key and no line or column.

Each source-map loader copies the supplied entries. Later changes to the caller's map do not change that loader's strings.

A document read from disk is different: bytes that are not valid UTF-8 there are a `grammar` load error, with no line or column.

A text that does not parse gives a failed result. Its `ok` is false, and its `error` explains the failure. The kind of that error is `rejected`, `reported`, `ambiguous`, `feature-conflict`, or `grammar`. A grammar result message keeps the document location and description. Its separate `stage` field names the stage. This rule also applies to grammar errors from conditions, queries, and emission.

An `ambiguous` error has a reason. It is `tie` where a stage has two or more best readings (engine §6). It is `elision-only` where the check of engine §7 fails.

A `feature-conflict` error names a disabled feature whose conditional declaration holds for the stage input. It also names the stage. The failed stage has a null verdict and no output. Earlier stages retain their output. The failure collects diagnostics under engine §12.1, including earlier stage-level diagnostics.

An `elision-only` error also has a witness, the pair of actions where its two readings first differ, visible if there is one (engine §7.10). Such an action can be a read of a written-back terminator, with its position and terminal. A `tie` error has no witness of its own. The tied stage holds it (`docs/output.md`).

The check passes only with the admitted restored witness's class as the sole best admitted class (engine §7.10). A check that cannot recognize its chosen reconstruction before filtering and erased collapse reports a `grammar` error with the code `elision-witness-lost` (engine §7.9). It marks a defect of the library, not of the text.

Here, `grammar` is for a defect found only while parsing. One example is a nested parse asked about its own span as the same rule. Another is a reached call to `.split` with a computed empty delimiter. A classifier returns each matching class once, even when repeated spellings or reference paths reach it.

Parsing is synchronous, and you can use a loaded pipeline for any number of parses. In Python, Go and Rust, any number of threads can share one pipeline and parse at once. Each JavaScript pipeline runs on one thread, and the playground worker has its own pipelines.

### The result

The result exposes its origin input, stages, chosen tree reference, error and warnings. With no warnings, the native warning collection is empty and canonical JSON omits it.

A `reported` error contains the ordered `errors` that count at the reporting stage. Each diagnostic has `stage`, `code`, `rule`, `span`, `source`, and `message`. Errors can also have a competitor `rejection` member (engine §12.1). Warnings use the six-member shape and have no `feature` member.

A `reported` result gives `ok:false` and keeps the chosen tree and verdict. A publishing stage keeps its output, including an empty array. A tree-only stage omits output.

Earlier stages continue despite chosen errors, with diagnostics carried on output tokens. Errors cannot be disabled. Erasure drops both carried errors and warnings, while suppression applies only in the raising stage.

`until` selects the reporting stage. For example, inspection through forms reports surviving forms errors while preserving the emitted forms tokens. A tie lists errors and warnings from its two shown readings. Rejection, feature-conflict, and grammar envelopes also retain diagnostics under engine §12.1.

Other error results have a null top-level tree. A stage can retain its chosen structural root after a post-choice failure.

The result also has `features`, the enabled feature names in code point order, without duplicates. This field stays outside canonical JSON. Go calls it `Features`.

It includes caller-enabled names, including unknown names, and global defaults, except names that the caller disables. It also includes the features that declarations enable in stages that the run reaches. A cutoff before a stage excludes its declarations.

A failed result retains features enabled before the failure, including earlier declarations in the failed stage. Operands before a disabled operand do enable features before that declaration reports a conflict (engine §13). Each parse starts with a fresh feature set.

Verdicts count only [admitted derivations](notation.md#ranked-choices) with the best three-part blame measure (engine §6). `unique` means one such derivation. `resolved` means several such derivations with exactly one best. Several best derivations give a tie. Worse-measure derivations change no verdict. If no error counts, including pending stage-level errors, the `elision-only` check can run.

[Ambiguity](notation.md#ambiguity) defines how filtering and seals affect results.

The [pipeline guide](pipelines.md#phoneme-values-and-stress) describes the bundled stages and comparison values. The `until` argument must name a stage in the selected pipeline.

A stage exposes its name, input index, verdict and occurrence records. It can also give its root, displayed readings, tie witness, output and diagnostics. An empty publication has an empty output array. A tree-only stage leaves that member absent.

A published token stores its original text, source range, stage span, public `props` and producer ID. Its properties include `value` and `image` as strings. An insertion records its inserting rule and has empty source text. A display face can show satellites or an image that extends outside the token's source.

The first grammar stage reads the origin table. An output token's `node` is local to its own stage. Resolve a qualified reference `[stage,reading,id]` against the indicated occurrence table. A stage of minus one selects the origin table. [Output formats](output.md#a-parse-result) defines the table layout.

The native fields use these spellings. Diagnostic collections contain the objects specified by `docs/output.md`, with private identities retained only by the engine. Empty collections are available natively and omitted from canonical JSON.

| Library | Token and stage fields | Caller token fields |
| --- | --- | --- |
| JavaScript | `errors`, `warnings` arrays | Optional `errors`, `warnings` arrays |
| Python | `errors`, `warnings` lists | `Token.errors`, `Token.warnings` |
| Go | `Errors`, `Warnings` slices | `InputToken.Errors`, `InputToken.Warnings` |
| Rust | `errors`, `warnings` vectors | `InputToken.errors`, `InputToken.warnings` |

A named instance uses its public name everywhere, including `insertedBy`, warnings, expected lists, and error witnesses. A binding adds no tree node.

A node records its kind, identity, span and source. It can record children, a primary, an emitting occurrence, a part or a display face. A token leaf names the index that it reads in its stage input. An elided leaf uses the `default` member for a saved operand, including an explicit empty string.

Earlier stages retain compact records by default. Full retention keeps every occurrence and its children. Use the same configuration on the text and supplied-token entry points.

| Library | Retain full stage trees | Result token bag |
| --- | --- | --- |
| JavaScript | `pipeline.parse(text, {stageTrees: "all"})`, also with `tokens` | `token.props` of type `Props` |
| Python | `stage_trees="all"` on `Pipeline.parse` and `Pipeline.parse_tokens` | `Token.props` of type `Props` |
| Go | `gencmu.ParseOptions{StageTrees: "all"}` on `Parse` and `ParseTokens` | `Token.Props` of type `gencmu.Props` |
| Rust | `ParseOptions { stage_trees: StageTrees::All, ..Default::default() }` on `parse` and `parse_tokens` | `Token::props`, a public field of type `gencmu::Props` |

JavaScript, Python and Go accept `"compact"` and `"all"`. An omitted configuration selects compact mode. The zero-value empty string of Go's `StageTrees` field also selects compact mode. Other strings give a `usage` error. Rust's public `gencmu::StageTrees` enum has variants `Compact` and `All`. Its default is `Compact`.

### Native property bags

A payload is a string, bounded integer, list of payloads or another bag. JavaScript uses `Record<string, true | PropertyValue>` for `Props`. Only own properties are entries. JavaScript uses arrays for lists.

Python uses `dict[str, Literal[True] | PropertyValue]` for `Props`. A reader tests identity with `True` before it tests the integer type. Go uses `map[string]any` for `Props`. A Go entry holds `true` for a bare key or a payload of type `string`, `uint8`, `[]any` or `Props`.

Rust uses `BTreeMap<String, Option<PropertyValue>>` for `Props`. An entry with `None` represents a bare key. The public `PropertyValue` enum has variants `String(String)`, `Number(u8)`, `List(Vec<PropertyValue>)` and `Bag(Props)`.

An absent key has no entry. Zero, the empty string and an empty collection are values. The bare marker can occur only as the value of an entry in a bag. Every canonical writer uses `props`. The native type leaves the caller restrictions below in place.

### Result ownership

The reporting stage keeps its full chosen table. Every surviving reference resolves after the pipeline and caller data go away.

The result owns its public bags and records. Mutating a supplied buffer or a returned result cannot change a later parse. Source positions count Unicode scalars. Spans and token indices count tokens of their stage.

### Output

The JavaScript audit gives the static ranking reports of `docs/design.md`. Python and Rust expose `ranking_reports()`. Go exposes `RankingReports()`. Python prints them through `format_ranking_reports()`. Go uses `FormatRankingReports`. Rust uses `format_ranking_reports`.

Every library writes the canonical JSON of a result as text, in the key order that `docs/output.md` gives. Every library also renders a result as brackets, with elided terminators hidden or shown. The JavaScript library also renders the tree listing and the display JSON, for the CLI and the playground.

A parse result privately retains its immutable originating core table for canonical string rendering. This context survives the pipeline's lifetime and stays outside serialized JSON. `toTree(result)` uses that context, including custom abbreviations and escaping predicates. Without that context, it reports a usage error. A JSON-decoded result therefore needs no resource for plain JSON serialization but cannot supply a tree rendering.

Two pipelines can produce identical visible token fields with different core abbreviations. A shared case alternates rendering their results after both pipelines are dropped. One core supplies only `LF`, and the other supplies only `NL` for U+000A. Each quoted newline image retains its own core's spelling. Neither rendering loads names data or uses the last-loaded pipeline.

### Tokens for tests and tools

Some entry points exist for tests and tools, outside the common API. They supply pre-built tokens instead of stage-zero characters.

JavaScript supplies tokens in `pipeline.parse(text, { tokens, ...configuration })`. Python uses `Pipeline.parse_tokens(tokens, text, ...)`. Go uses `(*Pipeline).ParseTokens(text, tokens, options)`. Rust uses `Pipeline::parse_tokens(tokens, options)`.

JavaScript, Python and Go take the original text beside the tokens. Token sources, `.source-text`, and `.verbatim-text` use that text.

In JavaScript, Python and Go, a caller's token has a source and a span. Its source counts code points of the text. It must start at 0 or later, end at or after its start, and end within the text. The sources of two tokens can overlap or lie out of order (engine §11).

A caller's token span counts tokens of the stage before, not code points, so it has no upper bound. The span must start at 0 or later and end at or after its start. A token that breaks the source or span rules is a usage error.

The `.verbatim-text` method searches left and right separately. See [Verbatim claims](engine.md#112-verbatim-claims). Each neighbor bound limits only its own side. Token order remains the caller's order.

The `InputToken` of Rust has no source and no span. The library gives each token its span, and a source in a text of the tokens' texts joined with single spaces. The generated source range always lies within that text.

A caller token accepts `props` with bare ordinary keys and supported bare engine memberships. It can also supply the two strings `value` and `image`. Each omitted string defaults to the token's text. An explicit empty string stays empty.

If the caller omits `props`, the library accepts bare tag lists and the existing string fields. In JavaScript, leave out `props`. In Python, use `props=None`. In Go, leave `InputToken.Props` nil. In Rust, leave `InputToken.props` at its default of `None`.

An explicit empty bag selects the `props` encoding. Initialize Rust input tokens with `..Default::default()` to leave the fallback fields unset. Mixing the encodings is a usage error. Only a grammar stage can supply other valued properties.

With the bare tag-list encoding, JavaScript omits a field for the text default. Python uses `None`. Rust uses `None` in `Option<String>`. Go uses `nil` in `Value *string` and `Image *string`. Supply an empty string to preserve it, with a non-nil pointer in Go. The two fields default independently.

The library normalizes supported aliases before building the origin interface. It rejects invalid scalar strings, unsupported memberships and a membership with a value. It also rejects forged origin fields and nonempty diagnostic lists. Empty diagnostic lists are allowed.

The engine adds no memberships from the text, value or image. For example, `{"text":"A","props":{"Stressed":true,"value":"a","image":"A"}}` compares as `a` and displays as `A`. Include the range fields where the port requires them.

The first stage's `$INPUTS` includes the canonical Unicode inventory and the ordinary bare keys in the supplied table. An empty batch adds no ordinary names. The library can still test for a bare user key. It keeps a snapshot of supplied data and leaves caller objects unchanged.

### Tests

Every library runs each case of these tests that its API can express (`tests/README.md`):

- `tests/engine/`
- `tests/notation/`
- The fixpoint of the bootstrap, where a reading of `grammars/gencmu/jbogenbau/*.md` with the bootstrap reproduces the bootstrap
- A comparison of `data/preparsed/FAMILY.json` with a fresh reading, with the cache both used and bypassed

The language examples below use the bundled `lojban/cll` pipeline and its features. Their texts, stage names, and feature names illustrate API calls.

## JavaScript

`gencmu` works anywhere JavaScript runs. `gencmu/node` adds access to the disk.

```js
import { loadPipeline, loadPipelineFile } from "gencmu/node";
import { loadPipelineSources, toJson, toBrackets } from "gencmu";

const pipeline = loadPipeline("lojban/cll");
const result = pipeline.parse("mi klama", { features: ["y-cmavo"], until: "words", stageTrees: "all" });
const supplied = pipeline.parse("A", {
    tokens: [{ text: "A", props: {value: "a", image: "A", _General_Category_Uppercase_Letter: true, _General_Category_Letter: true}, span: [0, 1], source: [0, 1] }],
    until: "phonemes"
});
result.ok; result.tree; result.error; result.warnings;
pipeline.features; // [{ name: "cll-cyrillic", kind: "gate", default: true },
                  //  { name: "sa-su", kind: "gate", default: false },
                  //  { name: "su-boundary", kind: "gate", default: true },
                  //  { name: "y-cmavo", kind: "warning", default: false }]
toJson(result); toBrackets(result, { showElided: true });
```

- `loadPipeline(name)`, `loadPipelineFile(path)`, and `bundledPipelines()` come from `gencmu/node`. `loadPipelineSources(sources, path)` comes from both `gencmu` and `gencmu/node`, and its `sources` is a `Map` or a plain object. The `gencmu/node` version fills missing bundled resources with the custom-core exception above, and it loads names on demand. The portable `gencmu` version requires `data/unicode/unicode.txt` and `data/preparsed/gencmu.json` in the map. It also requires `data/unicode/unicode-names.txt` for source names outside the core abbreviation map. Additional properties require `data/unicode/unicode-properties.txt` in the map.
- `pipeline.parse(text, { tokens, features, withoutFeatures, until, elisionOnly, stageTrees })` returns a `ParseResult`.
- `pipeline.features` is an array of `{ name, kind, default }`.
- `toJson(result)` writes the canonical JSON as text, and `resultJson(result)` returns it as a value. `toBrackets`, `toTree`, `displayValue` and `prettyJson` render it. `toJson` and `prettyJson` do not recurse, because a tree can nest deeper than the call stack allows.
- Errors are `GencmuError`, with `kind` and `where`.
- The lower-level `Loader`, `loaderFromSources` and `loaderFromDirectory` are available for tools that load several pipelines over one set of documents. `Loader.splice(path)` expands includes into stage document runs. `Loader.pipeline(path)` returns a loaded `Pipeline`.

The JSON value that `resultJson` or `displayValue` returns owns its arrays independently of the input result.

Each JavaScript loader cache keeps at most 256 entries and 4,000,000 UTF-16 code units. Eviction removes the least recently used entries. The DOM cache counts source text. The preparsed cache counts DOM JSON. The preparsed-file cache counts paths.

The portable JavaScript entry point has no bundled resources. Its map must supply `data/unicode/unicode.txt` and `data/preparsed/gencmu.json`. It needs `data/unicode/unicode-names.txt` for source names outside the core abbreviation map. Numeric escape parsing alone does not need names data. The map supplies `data/unicode/unicode-properties.txt` to support additional properties. Without it, a supplied core supports only its five core properties.

Portable JavaScript accepts a source map or plain object as `bundledPipelines(sources)`. With no sources, it returns an empty list because that entry point has no bundle. The Node entry point supplies its package's resources by default. The CLI uses that function, and the playground supplies its bundled source map.

The JavaScript entry points also export helpers for the CLI and playground:

- `fnv1a64(text)` returns the FNV-1a hash of the UTF-8 bytes as 16 hexadecimal digits.
- `stitchText(pipeline)` returns one jbogenbau text with the pipeline's includes expanded and its strings in canonical spelling.
- `compactJson(value)` returns JSON text without spacing and supports values deeper than the call stack.
- `nodeBrackets(root, { showElided })` renders a native result root as brackets. The configuration argument is optional.
- `nodeTree(root, text)` renders a native result root as a tree listing. The source text is optional.
- `explainWarnings(result)` formats each warning's evaluated `message` and its source excerpt, in result order. It uses the warning's `code`, rule, stage, and position. The formatter uses the stored message and coordinates, including the raising-stage coordinates of carried warnings.
- `bundledGrammarsDirectory()` returns the bundled grammar directory and comes only from `gencmu/node`.

The portable `gencmu` entry point and `gencmu/node` both export the first six helpers.

Use `toBrackets(result)` or `toTree(result)` to render a complete result. For earlier-stage structure, parse with `stageTrees:"all"`. Find the stage by name and resolve its root ID in that stage's chosen occurrence table.

An input index of minus one names `result.input.tokens`. Any other input index names the predecessor stage's output. Resolve faces against the stage and reading that their references name. Pass a root from a native result to either helper. The root uses the result's rendering context to reach its occurrence table, input tokens and referenced face tables. A tree listing also uses the originating Unicode table.

The types are in the package's declarations (`lib/js/types/`).

## Python

`gencmu` loads pipelines and parses text in Python.

```python
import gencmu

pipeline = gencmu.load_pipeline("lojban/cll")
result = pipeline.parse("mi klama", features={"y-cmavo"}, until="words", stage_trees="all")
tokens = [gencmu.Token(text="A", value="a", image="A", tags={"_General_Category_Uppercase_Letter", "_General_Category_Letter"}, span=(0, 1), source=(0, 1))]
supplied = pipeline.parse_tokens(tokens, "A", until="phonemes")
result.ok, result.tree, result.error, result.warnings
pipeline.features  # (Feature(name="cll-cyrillic", kind="gate", default=True),
                  #  Feature(name="sa-su", kind="gate", default=False),
                  #  Feature(name="su-boundary", kind="gate", default=True),
                  #  Feature(name="y-cmavo", kind="warning", default=False))
gencmu.to_json(result)
gencmu.to_brackets(result, show_elided=True)
```

The Python loaders also take `use_cache=False`. With it, the loader reads every document through the notation.

- `bundled_pipelines() -> list[str]` lists the bundled full names.
- `load_pipeline(name)`, `load_pipeline_file(path)` and `load_pipeline_sources(sources, path)` load a pipeline. `sources` is a mapping from path to text.
- `Pipeline.parse(text, *, features=(), without_features=(), until=None, elision_only=None, stage_trees="compact") -> ParseResult` parses a text.
- `Pipeline.parse_tokens(tokens: Sequence[Token], text: str, *, features=(), without_features=(), until=None, elision_only=None, stage_trees="compact") -> ParseResult` parses supplied tokens.
- `Pipeline.features` is a tuple of `Feature`, a dataclass with `name`, `kind` and `default`.
- Other pipeline attributes and helpers are private and use names that start with `_`.
- `ParseResult`, `Stage`, `Node`, `Token`, `ParseWarning`, `ParseError`, `Action`, `Expected` and `Restoration` are dataclasses. The warning class is not called `Warning`, because `Warning` is a built-in exception.
- `ParseResult` exposes `ok`, `input`, `stages`, `tree`, `error`, `warnings`, and `features`, as defined above.
- `Expected` describes an expected terminal with `terminal` and `rules`. `ParseError.expected` holds a list of these records.
- `Action` describes a derivation step with `kind` and the applicable `token`, `terminal`, `rule`, `production`, `span`, or `at` fields. `ParseError.witness` holds two actions.
- `Restoration` describes an inserted terminator with `terminal`, `at`, `source`, and optional `value`. `ParseError.completion` holds a list of these frozen dataclasses.
- `to_json(result) -> str` writes the canonical JSON. `result_json(result)` returns it as plain data. `to_brackets(result, *, show_elided=False)` renders the tree as brackets.
- Errors raise `gencmu.GencmuError`, with `kind` and `where`.

The package needs Python 3.14 or later. It is pure Python with no runtime dependencies.

## Go

```go
import gencmu "github.com/int19h/gencmu/lib/go"

pipeline, err := gencmu.LoadPipeline("lojban/cll")
result, err := pipeline.Parse("mi klama", gencmu.ParseOptions{Features: []string{"y-cmavo"}, Until: "words", StageTrees: "all"})
ok, tree, parseError, warnings := result.OK, result.Tree, result.Error, result.Warnings
value, image := "a", "A"
supplied, err := pipeline.ParseTokens("A", []gencmu.InputToken{{
    Text: "A", Value: &value, Image: &image, Tags: []string{"_General_Category_Uppercase_Letter", "_General_Category_Letter"},
    Span: [2]int{0, 1}, Source: [2]int{0, 1},
}}, gencmu.ParseOptions{Until: "phonemes"})
pipeline.Features() // []gencmu.Feature{{Name: "cll-cyrillic", Kind: "gate", Default: true},
                   //   {Name: "sa-su", Kind: "gate", Default: false},
                   //   {Name: "su-boundary", Kind: "gate", Default: true},
                   //   {Name: "y-cmavo", Kind: "warning", Default: false}}
data, err := gencmu.MarshalResult(result)
gencmu.Brackets(result, gencmu.BracketOptions{ShowElided: true})
```

- `BundledPipelines() []string` lists the bundled full names.
- `LoadPipeline(name)`, `LoadPipelineFile(path)` and `LoadPipelineSources(sources map[string]string, path string)` each return `(*Pipeline, error)`. A load error is a `*gencmu.Error`.
- `(*Pipeline).Parse(text string, options ParseOptions) (*ParseResult, error)` parses a text. The error is for a mistake of the caller, such as an unknown stage name. A text that does not parse is a result. `ParseOptions` has `Features []string`, `WithoutFeatures []string`, `Until string`, `ElisionOnly *bool` and `StageTrees string`.

  `Until` is a string, so Go cannot distinguish an empty name from no name. An empty `Until` runs every stage.

- `(*Pipeline).ParseTokens(text string, tokens []InputToken, options ParseOptions) (*ParseResult, error)` parses supplied tokens with the same configuration.
- `(*Pipeline).Features() []Feature` lists the features. Each `Feature` has `Name`, `Kind` and `Default`.
- `MarshalResult(result) ([]byte, error)` writes the canonical JSON.
- A `*Pipeline` is safe for concurrent use by any number of goroutines.

## Rust

The Rust crate loads pipelines and parses text without dependencies.

```rust
let pipeline = gencmu::load_pipeline("lojban/cll")?;
let result = pipeline.parse("mi klama", &gencmu::ParseOptions {
    features: vec!["y-cmavo".into()],
    until: Some("words".into()),
    stage_trees: gencmu::StageTrees::All,
    ..Default::default()
})?;
let supplied = pipeline.parse_tokens(&[gencmu::InputToken {
    text: "A".into(),
    props: Some([
        ("value".into(), Some(gencmu::PropertyValue::String("a".into()))),
        ("image".into(), Some(gencmu::PropertyValue::String("A".into()))),
        ("_General_Category_Uppercase_Letter".into(), None),
        ("_General_Category_Letter".into(), None),
    ].into_iter().collect()),
    ..Default::default()
}], &gencmu::ParseOptions {
    until: Some("phonemes".into()), ..Default::default()
})?;
let (ok, tree, error, warnings) = (result.ok, &result.tree, &result.error, &result.warnings);
let features = pipeline.features(); // &[Feature { name, kind, default }]
gencmu::to_json(&result);
gencmu::to_brackets(&result, true);
```

Rust exposes the optional fields of ranked-choice loading errors through `code()`, `group()`, `option()`, `expression()`, and `inheritance()` on `Error`. These accessors borrow stored data without creating a diagnostic.

- `bundled_pipelines() -> Vec<String>` lists the bundled full names.
- `load_pipeline(name)`, `load_pipeline_file(path)` and `load_pipeline_sources(sources, path)` each return `Result<Pipeline, gencmu::Error>`.
- `Pipeline::parse(&self, text: &str, options: &ParseOptions) -> Result<ParseResult, Error>` parses a text. `ParseOptions` has `features`, `without_features`, `until`, `elision_only` and `stage_trees`.
- `Pipeline::parse_tokens(&self, tokens: &[InputToken], options: &ParseOptions) -> Result<ParseResult, Error>` parses supplied tokens with the same configuration.
- `Pipeline::features(&self) -> &[Feature]` lists the features. Each `Feature` has `name`, `kind` and `default`.
- `to_json(&ParseResult) -> String` writes the canonical JSON.
- `to_brackets(&ParseResult, show_elided: bool) -> String` renders the tree as brackets.
- A result owns its data (`String`, `Vec`) and borrows neither the text nor the pipeline. So it outlives both.
- The crate has no dependencies. It states its minimum supported Rust version.

The Rust `GrammarValue::to_json` writer uses an explicit stack for nested arrays and objects. Object members keep their stored order.
