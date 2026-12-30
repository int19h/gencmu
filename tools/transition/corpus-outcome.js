import { CASE_FIELDS, caseOutcome } from "../../lib/js/src/cases.js";
import { isDeepStrictEqual as equal } from "node:util";

const fields = [...CASE_FIELDS, "values"];
export const wordStages = new Map([
  ["eberban/refgram", "words"],
  ["eberban/joined", "wordView"],
  ["lojban/bpfk", "words"],
  ["lojban/cll", "words"],
  ["lojban/examples/kihei", "words"],
  ["lojban/experimental", "words"],
  ["lojban/zantufa", "words"],
]);

function wordsOf(result, name) {
  const stage = wordStages.get(name);
  if (!stage) throw new Error(`no word rule for ${name}`);
  if (stage === "wordView") return result.wordView?.words;
  return result.stages.find(report => report.name === stage)?.output;
}

function checkPositions(result) {
  const error = result.error;
  if (error?.kind === "ambiguous" && (error.source !== undefined || error.token !== undefined)) {
    throw new Error(`ambiguity has source ${JSON.stringify(error.source)} and token ${error.token}, expected no position`);
  }
  if (error?.kind === "rejected") {
    const stage = result.stages.at(-1);
    if (error.token >= stage.input.length) {
      const end = stage.input.at(-1)?.source[1] ?? 0;
      const expected = [end, end];
      if (!equal(error.source, expected)) {
        throw new Error(`rejection at exhaustion has source ${JSON.stringify(error.source)}, expected ${JSON.stringify(expected)}`);
      }
    }
  }
}

export function project(result, pipeline, render) {
  const error = result.error;
  if (error?.kind === "grammar" || error?.code === "elision-witness-lost") {
    throw new Error(error.message ?? error.code);
  }
  checkPositions(result);
  const got = caseOutcome({ ...result, tree: null });
  if (error?.kind === "reported") got.at = error.errors[0].source[0];
  const words = wordsOf(result, pipeline);
  got.words = words?.map(token => token.image);
  got.values = words?.map(token => token.value);
  if (result.ok) got.brackets = render(result.stages.at(-1));
  return got;
}

function diagnosticList(items) {
  return items?.map(({ stage, code, source }) => ({ stage, code, source }));
}

function stageShape(stage) {
  const { name, verdict, error, output, wordView } = stage;
  return {
    name, verdict: verdict ?? null,
    error: error ? { kind: error.kind, reason: error.reason, source: error.source } : null,
    words: (wordView?.words ?? output)?.map(({ image, value, source }) => ({ image, value, source })),
    warnings: diagnosticList(stage.warnings ?? []),
    errors: diagnosticList(stage.errors ?? []),
  };
}

export function firstStage(oldResult, newResult, renderOld, renderNew) {
  for (const [index, before] of oldResult.stages.entries()) {
    const after = newResult.stages[index];
    if (!after || !equal(stageShape(before), stageShape(after))) return before.name;
    if (renderOld(before) !== renderNew(after)) return before.name;
  }
  return newResult.stages[oldResult.stages.length]?.name ?? oldResult.stages.at(-1)?.name ?? null;
}

export function compareFields(row, before, after) {
  return fields.flatMap(field => {
    if ((field === "warnings" || field === "values") && !Object.hasOwn(row, field)) return [];
    const wanted = row[field];
    let old = before[field], current = after[field];
    if (field === "errors" && Array.isArray(wanted)) {
      const project = items => items?.map((entry, index) => wanted[index] && !Object.hasOwn(wanted[index], "stage")
        ? { code: entry.code, at: entry.at } : entry);
      old = project(old);
      current = project(current);
    }
    return equal(old, current) ? [] : [{ field, old: old ?? null, new: current ?? null }];
  });
}
