import { CASE_FIELDS, caseOutcome } from "../../lib/js/src/cases.js";
import { isDeepStrictEqual as equal } from "node:util";

export const fields = [...CASE_FIELDS, "values"];
export const wordStages = new Map([
  ["eberban/refgram", "words"],
  ["eberban/joined", "wordView"],
  ["lojban/bpfk", "words"],
  ["lojban/cll", "words"],
  ["lojban/examples/kihei", "words"],
  ["lojban/experimental", "words"],
  ["lojban/zantufa", "words"],
]);

export function wordsOf(result, name) {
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

// Read leaves against the complete word images, including the contents of quotes.
function bracketTree(text, words) {
  const root = [], stack = [root];
  let at = 0, word = 0;
  while (at < text.length) {
    if (text[at] === " ") { at++; continue; }
    const image = words[word];
    const end = at + (image?.length ?? 0);
    const leaf = image && text.startsWith(image, at) && (end === text.length || " )]}".includes(text[end]));
    const open = "([{".indexOf(text[at]), close = ")]}".indexOf(text[at]);
    if (leaf && (open >= 0 || close >= 0)) return null;
    if (leaf) {
      stack.at(-1).push(word++);
      at = end;
    } else if (open === (stack.length - 1) % 3) {
      const group = [];
      stack.at(-1).push(group);
      stack.push(group);
      at++;
    } else if (stack.length > 1 && close === (stack.length - 2) % 3) {
      if (!stack.pop().length) return null;
      at++;
    } else return null;
  }
  return stack.length === 1 && word === words.length && root.length === 1 ? root[0] : null;
}

function render(node, words, depth = 0) {
  if (typeof node === "number") return words[node];
  return "([{"[depth % 3] + node.map(child => render(child, words, depth + 1)).join(" ") + ")]}"[depth % 3];
}

function groups(node, found) {
  if (!Array.isArray(node)) return;
  if (node.length === 2 && node.every(child => typeof child === "number")) found.add(node[0]);
  for (const child of node) groups(child, found);
}

// The only permitted edit removes newly grouped UI/CAI + NAI in leading runs.
export function leadingNaiGroups(before, after, words) {
  if (before === after || !words?.length) return [];
  const images = words.map(token => token.image);
  const a = bracketTree(before, images), b = bracketTree(after, images);
  if (a === null || b === null || render(a, images) !== before || render(b, images) !== after) return [];
  const old = new Set(), leading = new Set(), added = [];
  groups(a, old);
  let inRun = true;
  for (const [index, { tags }] of words.entries()) {
    if (inRun && (tags.has("UI") || tags.has("CAI")) && words[index + 1]?.tags.has("NAI")) leading.add(index);
    inRun = tags.has("LU") || tags.has("LUhEI") || tags.has("CIhAU")
      || (inRun && (tags.has("Indicator") || tags.has("BAhE") || tags.has("NAI")));
  }
  function undo(node) {
    return node.flatMap(child => {
      if (!Array.isArray(child)) return [child];
      if (child.length === 2 && child[1] === child[0] + 1 && leading.has(child[0]) && !old.has(child[0])) {
        added.push(child[0]);
        return child;
      }
      return [undo(child)];
    });
  }
  const undone = typeof b === "number" ? b : undo(b);
  return added.length && render(undone, images) === before ? added : [];
}
