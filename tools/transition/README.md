# Compile format 50 source

The transition compiler uses the format 49 JavaScript engine. Its lexical and syntax stages build a tree. The DOM builder turns the tree into written declarations.

For resource generation, the transition compiler builds only the seed. The seed contains the records for the notation grammar. The native reader starts from that seed and builds the other format 50 caches.

Run a command from the repository root.

```sh
node tools/transition-compiler.js document PATH
node tools/transition-compiler.js pipeline PATH
node tools/write-bootstrap50.js
node tools/check-seed50.js
```

Use the document and pipeline commands to inspect what the seed compiler reads. The document command prints one format 50 DOM. The pipeline command prints the documents that the pipeline includes, with their source fingerprints. If a document has different readings, the command prints each entry with its inherited names files.

The bootstrap command writes the required seed and prints its SHA-256 digest. The seed check compares the package copy and inspects the method calls and property selectors.

The JavaScript package ships two source roots. The bundle manifest names each root, its bootstrap and its cache directory.

A cache omits a document with different readings. Diagrams use the first reading in pipeline and include order. The layout check includes documents that have no cache entry.

Run `node tools/sync.js` to update generated resources. Use these commands to test the generated files and source checks in separate runs.

```sh
node tools/sync.js --check --part=generated
node tools/sync.js --check --part=sources
```

Run `node tools/sync.js --check --part=format50` to compare only the format 50 resources and their browser bundle.

Add `--family=lojban` to the generated check to select one format 49 family. Use `eberban`, `gencmu` and `lojban` for the three legacy checks.

## Translate shared cases

The translator reads format 49 DOMs. It writes format 50 source and preserves the format 49 assertions as reference data. The diagnostic map records the old position and its corresponding declaration or operand. A position with no unique match needs review.

```sh
node tools/translate-shared-cases.js engine 0 200
node tools/translate-shared-cases.js notation
```

The optional start and count select a slice of the sorted case filenames. Each output line describes one case and its migration status.

- `translated` includes the source and any changes that the printer made.
- `hand-migrated` uses the written translation in `tools/shared-case-migrations.json`.
- `retained-negative` or `portable-negative` gives a format 50 counterpart and preserves the old test.
- `retired` names the removed construct that the old test exercises.
- `deferred` names the bundled pipeline that still needs its format 50 migration.
- `needs-negative` records a format 49 error that still needs an assessed counterpart or retirement.
- `needs-hand` names a source decision that needs a written translation.

For a record with `native` in `tools/shared-negative-migrations.json`, `expected.phase` set to `"load"` means that the format 50 loader rejects the pipeline. For a native record with `expected`, a missing `phase` means that a parse reaches the fault. A record with `load: true` asks only for successful loading in the shared runner. Setting `expected.refusal` to `true` means that the engine marks the error as a refusal at an engine limit. Without `expected.refusal`, a refusal does not satisfy the record.

## Diagnostic parity

From `lib/js`, run `npm test` for the regular suite. It runs compiler, validator and translator checks in separate processes. It tests four shared fixtures and one applicable context for each matrix row. The translator runs its focused tests and samples the negative catalog and written migrations.

Run the full sweeps of the shared fixtures, matrix, negative catalog and written migrations from `lib/js`.

```sh
npm run test:transition
```

Each batch starts a fresh Node process with a 2 GiB old-space limit. Old space holds objects that survive garbage collection. The runner splits a batch if it takes more than three minutes.

The CI runs all five suites in five parts. Each part runs every fifth batch and reports its batch starts and case count for each suite.

From the repository root, run one part of all suites or select suites by name.

```sh
node tools/transition/sweep.js --part 3/5
node tools/transition/sweep.js --part 3/5 written
node tools/ci.js --skip-step "Every batch of this part"
```

The last command skips the transition sweep steps in a local workflow run. It still runs the other workflow steps.

To run one suite or slice, give its name and, for a slice, the first case index and count.

```sh
npm run test:transition -- notation
npm run test:transition -- engine 0 30
npm run test:transition -- matrix 0 120
npm run test:transition -- catalog 0 50
npm run test:transition -- written 0 5
```

The shared indices follow sorted filenames. The matrix indices follow the order of applicable pairs in the test table. Each batch prints its case count and the total for its suite.

The harness compares the first source diagnostic with two JSON readings. One reverses record members. One uses a fixed random seed. Both preserve all array order.

For a valid source, the harness also replaces operands in the converted records with invalid names. It tests each replacement alone and pairs it with a separate operand when possible. The source reader's declaration checks provide the diagnostic for these replacements because an invalid DOM name can have no legal source spelling. The harness counts source failures that produce no DOM by phase.

If one fixture exceeds the time limit, select it with a case count of 1. Set `GENCMU_DIFFERENTIAL_MUTATION_START` and `GENCMU_DIFFERENTIAL_MUTATION_COUNT` to select a range of replacements. Run adjacent ranges until they cover the reported operand count. A mutation count of 0 reports coverage totals with the original source comparison.

For large documents, the harness reuses validation of declarations that the replacement leaves unchanged. It preserves the names preamble and compares the full document for each set of edited declarations.

## Compare corpus results

Run both notations on the same selected cases. Name one or more folders of JSON Lines cases. Use `--pipelines` with a comma-separated list, `all` for every pipeline, or `paired` to compare the pipelines that both notations bundle.

```sh
node tools/transition/corpus-compare.js tests/corpus tests/corpus-extra --pipelines paired --accepted tests/corpus-differences.json --step 20 --max-chars 600 --part 1/5
```

The selection follows folder, sorted filename and line order. For `all` or a list, the step counts cases selected by pipeline. In paired mode, the step counts cases from all pipelines. A step of 20 takes indices 0, 20, 40 and so on. Next, the length limit counts Unicode scalars.

Paired mode then drops pipelines bundled by exactly one notation. It reports the support and sampled count of each dropped pipeline. It rejects an approval for any one-sided pipeline and checks bundling and word rules for the remaining sample. The `all` and list modes require support for every selected pipeline.

Use `--expect-ids FILE` to check IDs after filtering and before dividing the sample into parts. Part `K/N` takes every Nth sampled case starting at K. A sample must contain at least one case.

Run different parts in parallel with one checkpoint directory. Its `run.json` records the ordered sample, part count and engine signatures. Each part writes its own journal. Use the same directory to resume a part. Use a fresh directory if the sample, part count or engine changes.

Standard output gives a raw JSON line per changed field with the pipeline, old and new values, and first differing stage. An absent value is null. Standard error gives counts by pipeline and explains failures. The raw count gives the number of cases with an engine difference. The word counts show how often format 50 images and values match the pins.

Use `--accepted FILE` to supply the accepted differences. Omit it to run without approvals.

Each group has a reason and a list of changes. Each change gives a corpus ID, a field and its exact format 50 value. The corpus case supplies the pipeline and the format 49 pin. An ID and field pair occurs once in the list.

```json
[{
  "reason": "The failing unit starts at its marker ba'e. The error points to the start of that unit.",
  "changes": [{"id":"corpus.camxes.255","field":"at","new":1}]
}]
```

The list holds `at` as a nonnegative integer, `words` as an array of strings, and `brackets` as a string. The change that first pins `values` in a case also adds that field to the shape of the list.

The command validates the whole list against the input before sampling. Each part checks approvals for its own cases, using the current list on resume. A difference with comparison `pin49` always fails. Only a raw `notation` difference can use an approval. An unlisted difference is new, a different value is changed, and an unused approval for a completed case is stale.

### Repair a difference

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

## Measure loads and parses

Use a fresh process for each run. The two revisions take turns within each pair. The next pair starts with the other revision.

```sh
python3 tools/transition/measure.py BASE CANDIDATE javascript \
  tools/transition/measure-texts.jsonl
```

The text file holds JSON Lines corpus records with expected outputs. A record with `file` and `id` reads its case from the base tree. Use `--id ID` to select a text. Per-text `base` and `candidate` objects can supply different expected fields.

Each worker loads the pipeline in `load` and parses a short text in `first`. Set `warm` in a row to choose that short text. The defaults are `mi klama` for Lojban and `di a mi` for Eberban. The worker collects garbage before `parse`, which parses the row's text.

The driver measures elapsed time and reads processor time and peak resident memory from Linux. It resets the peak before each phase, after garbage collection for `parse`. Output rendering and validation follow the measurement. For each phase the report gives individual readings, median elapsed and processor seconds, and the largest peak RSS in KiB.

Set `--pairs` and `--timeout` to change the run count and timeout. `--wall-ratio` sets the ratio limit for both elapsed and processor time. `--rss-ratio` sets the memory ratio limit. `--max-seconds` and `--max-rss-kib` set absolute limits on each candidate run. These performance limits apply to `load` and `parse`. The default ratios are 1.5 for JavaScript and 1.25 for Rust.

Use `rust --base-language javascript --base-notation 50` to compare a Rust candidate with JavaScript 50. For this pair the default ratios are 0.5.

JavaScript uses the bundled loaders of each tree. Select notation with `--base-notation` and `--candidate-notation`. The defaults are 49 and 50. For Rust, give two release executables with `--base-worker` and `--candidate-worker`. Each executable takes the tree path and notation as arguments. It uses the same JSON Lines protocol as `measure-worker.js`.

The worker sends `ready`, then reads the input row and sends `loaded`. It answers `first` with `first-parsed`, `collect` with `collected`, and `parse` with `parsed`. A worker without a garbage collector answers `collect` at once. After `output`, the worker returns the projected outcome and exits.
