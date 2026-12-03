# Structural conformance matrix

The matrix exercises the format 50 readers for steps and node subtraction. A cell is one generated or archived grammar, one reader phase, and one document form.

From the repository root, run `node --test lib/js/test/structural-matrix.test.js`. To save every observation as JSON lines, set `GENCMU_STRUCTURAL_MATRIX_REPORT` to a file path.

## Test inputs

`forms.js` crosses each structural form with each supplier and phase. Add a structural form to `forms` or a supplier to `suppliers`. The generator adds all matching cells. `controls.js` adds witnesses that need their own grammar.

The recognition version places the test in a condition. The publication version places it in an emission guard and compares the resulting token. Binding loads the grammar. Audit reads the notes and, for inventory cases, also tests the splice decision.

Each legal case runs once from source and once from a JSON copy of the document records. Source-only cases test invalid written forms that cannot produce those records.

`review-cases.ndjson` keeps the grammar texts and names of the regression cases. It also stores the required verdict for each input. The verdict `T` means a true condition or one emitted token. `F` means a rejected parse or zero emitted tokens. Other verdicts name the expected diagnostic, tie, or load failure.

## Expectations and evidence

`oracle.js` evaluates ordered fixture trees without the engine. It tracks which key and which part of the key each read needs. `trees.js` compares it with the production pattern machine and measures context rows and transitions.

An entry in `known-failing.json` names the case that found the discrepancy and records the current observation. The test still runs that cell. It fails if the observed result changes or the cell begins to pass. Remove the entry when the cell passes its specification expectation.

The baseline files record preparation, node, and rule identity calls, plus context and transition counts. A preparation count is a call to the pattern compiler. Node and rule identity counts include calls that reuse a cached result.
