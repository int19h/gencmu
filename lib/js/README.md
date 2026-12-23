# gencmu for JavaScript

gencmu is a parser for Lojban and other loglangs. This is its JavaScript library. A literate grammar document mixes prose with grammar rules. The library loads these documents at runtime. An API is the operations that a library exposes. The library needs nothing beyond the language, and Node's `fs` for loading grammars from disk.

`gencmu` works anywhere JavaScript runs, and it loads grammars from memory through `loadPipelineSources`. `gencmu/node` adds `loadPipeline`, for the grammars shipped with the package, and `loadPipelineFile`, for a pipeline document on disk.

```js
import { loadPipeline } from "gencmu/node";
import { toBrackets } from "gencmu";

const pipeline = loadPipeline("lojban/cll");
const result = pipeline.parse("mi klama le zarci");
console.log(result.ok, toBrackets(result));
```

`bundledPipelines()` from `gencmu/node` lists bundled names without parsing their documents. Portable `gencmu` accepts a source map with `bundledPipelines(sources)`. With no map, it returns an empty list. Names use two or more lowercase path segments, as in `lojban/cll`. Invalid or absent bundled names cause usage errors.

A caller can enable or disable an unknown feature name. Unknown names do not change grammar behavior. Naming one feature in both lists is a usage error.

## Results

Stage zero turns input characters into tokens. Each token stores every available Unicode property membership from the configured character resources. Later stages read those stored tags without reclassifying changed values.

A failed parse has error kind `rejected`, `reported`, `ambiguous`, `feature-conflict`, or `grammar` (`docs/api.md`).

A `reported` error lists named diagnostics in `errors`. Each diagnostic carries its code, rule, stage, span, source, and message. The result retains the chosen tree, verdict, and reporting-stage output. Earlier stages emit and continue despite chosen errors. Warnings use the same diagnostic fields and have no `feature` member.

Every other error result has a null tree. A `grammar` error with code `elision-witness-lost` marks a library defect during `elision-only`. It also has `chosen`, the stage's chosen tree, and `completion`, the restored terminators (engine §7.9). Other parse-result errors have no top-level `code`. Ranked-choice loading errors use the separate diagnostic schema of `docs/output.md`.

The recipe language has no message that can fail. Engine §12.1 defines the guard for a failure.

## The command line

Run `node cli.js` in `lib/js`. The commands are `parse`, `audit`, `stitch`, `test`, `pipelines`, `features`, and `help`. `stitch` prints a pipeline's documents as one jbogenbau text. A published package exposes the same commands through `npx gencmu`. `node cli.js help` lists the commands.

A parse prints its result on standard output. It explains any tie or error on standard error. A rejection shows the line, with a caret under the word that the stage failed to read. It also shows, by rule, what can come there. A tie shows where the two readings first differ, and both trees side by side.

A trace records parser work at one input position. `--trace STAGE:POSITION` prints a trace on standard output. The trace shows the items that a stage predicted, advanced, completed and dropped at one position. It also shows the condition that dropped each item.

The same explanations are functions of the library, for tools of your own: `explainError`, `explainTies`, `tokenTable`, `audit` with `formatAudit`, and `trace` with `formatTrace`.

## Types

The sources are plain JavaScript with JSDoc type annotations. TypeScript makes sure that their types agree, and it writes the declarations in `types/`. The repository holds the declarations, and the package publishes them. So TypeScript clients and editors see the types of the library. TypeScript is a development dependency only. Nothing needs it to run, test or use the library.

```sh
npm ci                  # installs TypeScript, Playwright, and the Markdown parser
npm test                # runs the tests
npm run check-types     # checks src/ and a client of the package, typecheck/client.ts
npm run types           # rewrites types/ after a change to the annotations
```

CI runs automated tests for every change. It fails if `types/` is not what `npm run types` writes.

The Node test runner runs files in separate processes. Its default concurrency is one fewer than the available CPUs. From `lib/js`, use `node --test --test-concurrency=4` to select four processes. Use `GENCMU_CORPUS_WORKERS=1 node --test --test-concurrency=1` for a serial suite. `GENCMU_CORPUS_WORKERS` controls the existing pool for corpus cases separately.

`node --test test/corpus.test.js` runs the core sample of the corpus. `GENCMU_CORPUS` selects other cases. `main` selects the main corpus in `tests/corpus/`, `extra` selects the extra corpus in `tests/corpus-extra/`, and `full` selects both. The default is `core`. A value that is none of these four fails.

## Tests of elision-only

`src/testing.js` holds switches and a hook for the library's own tests, which the API does not export. After each check of `elision-only`, the shared and corpus runners ask whether the hook retains the chosen derivation (`tests/README.md`, `test/witness.js`). `test/faults.test.js` turns on one fault at a time and runs the cases of the fault table (`tests/README.md`). `test/faults.json` records which cases catch each fault, and how. `GENCMU_FAULTS_WRITE=1 node --test test/faults.test.js` writes the record again.

## The playground's smoke test

`tools/smoke-playground.js` opens the playground in headless Chromium or Firefox. It makes sure that the playground parses, explains a rejection and never shows an out-of-date answer. It also compares token table contents, including values, images and nested attachments, with the expected result. It drives the browser with Playwright. Playwright is also a development dependency only.

The library and playground run without Playwright. The browser smoke test needs Playwright and its browser installation.

```sh
npm ci                                      # installs Playwright
npx playwright install chromium firefox     # its browsers, once
node ../../tools/smoke-playground.js --browser chromium  # index.html over loopback HTTP in Chromium
node ../../tools/smoke-playground.js --browser firefox   # in Firefox
node ../../tools/smoke-playground.js URL                 # a deployment, such as GitHub Pages
```
