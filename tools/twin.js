#!/usr/bin/env node
// Makes and compares structural twins of Lojban texts (tests/README.md,
// "Structural twins"). A twin keeps every cmavo of its original, and each
// content word gets random letters of the same shape.
//
//   node tools/twin.js make WORDS CASES [--report FILE]
//       writes the twin of each corpus case in CASES. WORDS is a list of known
//       words, one line for each: the word, a tab, and its type.
//   node tools/twin.js check ORIGINALS [TWINS]
//       compares each case of ORIGINALS with the case of the same id in TWINS,
//       or in the corpus.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPipeline, resultJson } from "../lib/js/src/node.js";
import { caseDifference, caseOutcome } from "../lib/js/src/cases.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const VOWELS = "aeiou", CONSONANTS = "bcdfgjklmnprstvxz", FALLING = ["ai", "ei", "oi", "au"];
const CONTENT_TAGS = ["BRIVLA", "CMEVLA", "FOREIGN"];
// The rules of the words stage that read raw text.
const RAW_RULES = new Set(["zoi-body", "single-run-payload", "raw-tokens"]);
const PREDICATE_VARIABLES = new Set(["broda", "brode", "brodi", "brodo", "brodu"]);
// These pipelines need a pause at each end of a name. The others can divide a
// name at `la` or `doi`.
const WHOLE_NAMES = new Set(["lojban/bpfk", "lojban/experimental", "lojban/zantufa"]);
const EARLY_STAGES = new Set(["phonemes", "forms"]);
const MAX_ROUNDS = 40, MAX_DRAWS = 1000, SMALL_CLASS = 10, FAILURES_BEFORE_WINDOW = 8, LONGEST_WINDOW = 4;

// The pair tables come from the grammar document that every pipeline reads.
const tables = fs.readFileSync(path.join(root, "grammars/lojban/common/consonant-tables.md"), "utf8");
const pairTable = (name) => {
  const block = new RegExp(`^%const \\$${name}\\n((?: .*\\n)+)`, "m").exec(tables);
  if (!block) throw new Error(`consonant-tables.md has no table $${name}`);
  return new Set([...block[1].matchAll(/"(..)"/g)].map((match) => match[1]));
};
const INITIAL = pairTable("INITIAL"), PERMISSIBLE = pairTable("PERMISSIBLE"), AFFRICATES = pairTable("AFFRICATES");
const pairClass = (a, b) => (INITIAL.has(a + b) ? 1 : 0) + (PERMISSIBLE.has(a + b) ? 2 : 0) + (AFFRICATES.has(a + b) ? 4 : 0) + (a + b === "mz" ? 8 : 0);

// ---- Letters ----

// The plain lower-case Latin letter of a character, or "".
const baseOf = (char) => /^[a-z]/i.exec(char.normalize("NFD"))?.[0].toLowerCase() ?? "";
// The same character with another letter: the case and the marks stay.
const withBase = (char, letter) => {
  const parts = char.normalize("NFD");
  return ((parts[0] !== parts[0].toLowerCase() ? letter.toUpperCase() : letter) + parts.slice(1)).normalize("NFC");
};
const cut = (chars, [start, end]) => chars.slice(start, end);
const keyOf = (chars) => chars.map((char) => baseOf(char) || char);
const isTransparent = (char) => char === "," || /^\p{M}$/u.test(char);
const plainWord = (key) => key.filter((char) => !isTransparent(char) && char !== ".").join("");
// A name ends in a consonant, and no other content word does.
const isName = (key) => CONSONANTS.includes(plainWord(key).at(-1));
// The indexes of the characters that count as neighbors of each other.
const solidIndexes = (key) => key.flatMap((char, index) => isTransparent(char) ? [] : [index]);
const isLetterOrDigit = (char) => /[\p{L}\p{N}]/u.test(char);
const choose = (list) => list[crypto.randomInt(list.length)];

// The shape of a word: what a twin shows about it. Each group of letters is
// drawn together. `options` lists the letters for each position of the group,
// and `links` says which letters can follow each other. Two words of the same
// shape have the same `signature`.
export function shapeOf(key) {
  const at = solidIndexes(key);
  const letter = (k) => key[at[k]] ?? "";
  const isVowel = (k) => letter(k) !== "" && VOWELS.includes(letter(k));
  const isConsonant = (k) => letter(k) !== "" && CONSONANTS.includes(letter(k));
  const groups = [], signature = [...key];
  const single = (k, options, sign) => { groups.push({ positions: [at[k]], options: [options], links: [] }); signature[at[k]] = sign; };
  for (let k = 0; k < at.length;) {
    if (isVowel(k)) {
      let end = k + 1;
      while (isVowel(end)) end++;
      const besideY = letter(k - 1) === "y" || letter(end) === "y";
      if (end - k === 1 && !besideY) single(k, VOWELS, "V");
      else if (end - k === 2 && !besideY && FALLING.includes(letter(k) + letter(k + 1))) {
        groups.push({ positions: [at[k], at[k + 1]], options: [VOWELS, VOWELS], links: [(a, b) => FALLING.includes(a + b)] });
        signature[at[k]] = "F";
        signature[at[k + 1]] = "F";
      } else for (let j = k; j < end; j++) {
        if ("iu".includes(letter(j))) continue;
        if (letter(j + 1) !== "u") single(j, "aeo", "A");
        else if (letter(j) !== "a") single(j, "eo", "E");
      }
      k = end;
    } else if (isConsonant(k)) {
      const group = { positions: [], options: [], links: [] }, classes = [];
      for (let j = k, last = -1; ;) {
        if (last >= 0) {
          const wanted = pairClass(letter(last), letter(j));
          classes.push(wanted);
          group.links.push((a, b) => pairClass(a, b) === wanted);
        }
        const beforeAffricate = AFFRICATES.has(letter(j + 1) + letter(j + 2));
        group.positions.push(at[j]);
        group.options.push(!beforeAffricate ? CONSONANTS : letter(j) === "n" ? "n" : CONSONANTS.replace("n", ""));
        signature[at[j]] = !beforeAffricate ? "C" : letter(j) === "n" ? "n" : "M";
        last = j;
        k = j + 1;
        if (isConsonant(j + 1)) j += 1;
        else if (letter(j + 1) === "y" && isConsonant(j + 2)) j += 2;
        else break;
      }
      signature.push(classes.join("."));
      groups.push(group);
    } else {
      if (letter(k) !== "" && "qw".includes(letter(k))) single(k, "qw", "Q");
      k++;
    }
  }
  return { groups, signature: signature.join(" ") };
}

// The letters of each position that at least one valid assignment of a group
// has. `allows` narrows the letters of a position. `weights` counts the valid
// assignments of the rest of the group after each letter, in proportion.
function lettersOf({ positions, options, links }, allows) {
  const letters = options.map((list, k) => [...list].filter((letter) => allows(positions[k], letter)));
  const after = letters.map((list) => list.map(() => 1));
  for (let k = letters.length - 2; k >= 0; k--) {
    after[k] = letters[k].map((a) => letters[k + 1].reduce((sum, b, j) => sum + (links[k](a, b) ? after[k + 1][j] : 0), 0));
    const most = after[k].reduce((a, b) => Math.max(a, b), 0);
    if (most > 0) after[k] = after[k].map((weight) => weight / most);
  }
  const possible = letters.map(() => []);
  for (const [k, list] of letters.entries()) possible[k] = list.filter((b, j) => after[k][j] > 0 && (k === 0 || possible[k - 1].some((a) => links[k - 1](a, b))));
  return { letters, weights: after, possible };
}

// Draws one group at random from all its valid assignments. The result is null
// without one.
function drawGroup(group, allows) {
  const { letters, weights } = lettersOf(group, allows), drawn = [];
  for (const [k, list] of letters.entries()) {
    const next = list.map((letter, j) => ({ letter, weight: k && !group.links[k - 1](drawn[k - 1], letter) ? 0 : weights[k][j] })).filter(({ weight }) => weight > 0);
    if (!next.length) return null;
    let rest = crypto.randomInt(2 ** 47) / 2 ** 47 * next.reduce((sum, { weight }) => sum + weight, 0);
    drawn.push((next.find(({ weight }) => (rest -= weight) < 0) ?? next.at(-1)).letter);
  }
  return drawn;
}

// ---- The word list ----

export function readWordList(text) {
  const types = new Map(), bySignature = new Map(), byLength = new Map();
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const [written, type] = line.split("\t");
    if (!type) throw new Error("each line of the word list needs a word, a tab and a type");
    const key = keyOf([...written]), word = plainWord(key);
    if (types.has(word)) continue;
    types.set(word, type);
    if (type !== "gismu" && type !== "lujvo") continue;
    const signature = shapeOf([...word]).signature;
    bySignature.set(signature, [...bySignature.get(signature) ?? [], word]);
    const kind = `${type} ${word.length}`;
    byLength.set(kind, [...byLength.get(kind) ?? [], word]);
  }
  const fits = (word, first, named) => named.has(first) ? word[0] === first : !named.has(word[0]);
  return {
    has: (word) => types.has(word),
    // The listed gismu and lujvo of which a twin shows the same.
    classSize: (word, named) => !["gismu", "lujvo"].includes(types.get(word)) ? undefined
      : bySignature.get(shapeOf([...word]).signature).filter((other) => fits(other, word[0], named)).length,
    donors: (word, named) => {
      const { signature } = shapeOf([...word]);
      return byLength.get(`${types.get(word)} ${word.length}`).filter((other) => fits(other, word[0], named) && shapeOf([...other]).signature !== signature);
    },
  };
}

// ---- Reading the original ----

const pipelines = new Map();
export function parseWith({ pipeline, features = [], withoutFeatures = [] }, text, options = {}) {
  if (!pipelines.has(pipeline)) pipelines.set(pipeline, loadPipeline(pipeline));
  return pipelines.get(pipeline).parse(text, { features, withoutFeatures, ...options });
}

const stageOf = (result, name) => result.stages.find((stage) => stage.name === name);
const overlaps = ([a, b], [c, d]) => a < d && c < b;
const inside = ([a, b], [c, d]) => c <= a && b <= d;

function* nodesOf(tree) {
  const stack = tree ? [tree] : [];
  while (stack.length) {
    const node = stack.pop();
    const enter = yield node;
    if (enter !== false) for (let k = (node.children?.length ?? 0) - 1; k >= 0; k--) stack.push(node.children[k]);
  }
}

// A failure names its kind and offsets, and never a word of the text.
class TwinFailure extends Error {
  constructor(kind, facts = {}) { super(kind); this.facts = { kind, ...facts }; }
}

// The content words, the raw stretches and the named letters of a text. A
// character belongs to one of them if it does so in one of the results.
export function analyse(text, results) {
  const chars = [...text], raws = [], spans = [], named = new Set();
  const name = ([start, end]) => { const letter = keyOf(chars.slice(start, end)).find((char) => /^[a-z]$/.test(char)); if (letter) named.add(letter); };
  for (const result of results) {
    const forms = stageOf(result, "forms"), words = stageOf(result, "words");
    if (!forms?.output) throw new TwinFailure("no-words");
    for (const token of forms.output) {
      if (CONTENT_TAGS.some((tag) => token.tags.has(tag))) spans.push([...token.source]);
      if (token.tags.has("BY")) name(token.source);
    }
    for (const token of words?.output ?? []) if (token.tags.has("BY")) name(token.source);
    const walk = nodesOf(words?.tree);
    for (let step = walk.next(); !step.done;) {
      const node = step.value;
      if (node.rule === "lerfu-word") name(node.source);
      const isRaw = RAW_RULES.has(node.rule);
      if (isRaw) raws.push([...node.source]);
      step = walk.next(!isRaw);
    }
  }
  for (const raw of raws) {
    while (raw[0] < raw[1] && /\s/u.test(chars[raw[0]])) raw[0]++;
    while (raw[1] > raw[0] && /\s/u.test(chars[raw[1] - 1])) raw[1]--;
  }
  const rawRanges = merge(raws.filter(([start, end]) => start < end));
  const uses = merge(spans).map((source) => ({ source, key: keyOf(cut(chars, source)) }))
    .filter(({ source, key }) => !rawRanges.some((raw) => overlaps(raw, source)) && key.some(isLetterOrDigit) && !PREDICATE_VARIABLES.has(plainWord(key)));
  const changed = chars.map(() => false);
  for (const [start, end] of [...rawRanges, ...uses.map(({ source }) => source)]) changed.fill(true, start, end);
  return { chars, raws: rawRanges, uses, named, changed };
}

// Overlapping ranges become one range.
function merge(ranges) {
  const merged = [];
  for (const range of ranges.toSorted((a, b) => a[0] - b[0] || b[1] - a[1])) {
    if (merged.length && range[0] < merged.at(-1)[1]) merged.at(-1)[1] = Math.max(merged.at(-1)[1], range[1]);
    else merged.push([...range]);
  }
  return merged;
}

// ---- The comparison ----

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const tagsOf = (item) => [...item.tags ?? []].sort().join(" ");

// The uses of the words of the twin that have another shape than their
// originals. Such a word took the shape of another word, and only its outside is
// compared. A name never takes another shape, so it is compared in full.
const reshapedUses = ({ uses }, twinChars) => uses.filter(({ source, key }) =>
  !isName(key) && shapeOf(key).signature !== shapeOf(keyOf(cut(twinChars, source))).signature);
export const reshapedWords = (analysis, twinChars) => reshapedUses(analysis, twinChars).map(({ source }) => source);

// The first difference between the results of an original and of its twin, or
// null. It names the level and the offsets in the text.
export function compareResults(original, twin, { raws, changed }, reshaped = []) {
  const differ = (level, source) => ({ level, ...source && { offsets: [...source] } });
  const touchesChanged = ([start, end]) => changed.slice(start, end).includes(true);
  for (const [index, a] of original.stages.entries()) {
    const b = twin.stages[index];
    if (a.name !== b?.name) return differ("stages", twin.error?.source);
    const early = EARLY_STAGES.has(a.name);
    // An empty token beside raw text comes from a digit inside it.
    const inRaw = (source, atEdge) => raws.some((raw) => inside(source, raw) && (atEdge || source[0] < source[1]));
    const inWord = (source) => reshaped.some((word) => inside(source, word));
    const skipsToken = (stage) => ({ source }) => inRaw(source, EARLY_STAGES.has(stage)) || stage === "phonemes" && inWord(source);
    const skipsNode = ({ source }) => inRaw(source, early) || early && inWord(source);
    // A position in the input of the stage counts the tokens that are compared.
    const counter = (stage) => {
      const skips = index ? skipsToken(original.stages[index - 1].name) : ({ source }) => inRaw(source, true) || inWord(source);
      const counts = [0];
      for (const token of stage.input ?? []) counts.push(counts.at(-1) + (skips(token) ? 0 : 1));
      return (position) => counts[position] ?? counts.at(-1) + position - counts.length + 1;
    };
    const countA = counter(a), countB = counter(b);
    const sameSpan = (x, y) => !x.span === !y.span && (!x.span || x.span.every((position, k) => countA(position) === countB(y.span[k])));

    const tokens = (x, y, level) => {
      for (let k = 0; k < Math.max(x.length, y.length); k++) {
        if (!x[k] || !y[k]) return differ(`${level}.count`, (y[k] ?? x[k]).source);
        if (!same(x[k].source, y[k].source)) return differ(`${level}.source`, y[k].source);
        if (tagsOf(x[k]) !== tagsOf(y[k])) return differ(`${level}.tags`, y[k].source);
        if (!sameSpan(x[k], y[k]) || x[k].insertedBy !== y[k].insertedBy) return differ(`${level}.span`, y[k].source);
        if (!touchesChanged(x[k].source) && (x[k].value !== y[k].value || x[k].image !== y[k].image)) return differ(`${level}.value`, y[k].source);
        for (const side of ["before", "after"]) {
          const found = tokens(x[k][side] ?? [], y[k][side] ?? [], `${level}.${side}`);
          if (found) return found;
        }
      }
      return null;
    };
    if (!a.output !== !b.output) return differ(`${a.name}.output`, (twin.error ?? original.error)?.source);
    const skips = skipsToken(a.name);
    const inOutput = tokens((a.output ?? []).filter((token) => !skips(token)), (b.output ?? []).filter((token) => !skips(token)), `${a.name}.output`);
    if (inOutput) return inOutput;

    // A leaf of a morphology tree names its letter, so a changed letter counts
    // by its class.
    const labelOf = (node) => {
      const letter = node.kind === "token" && touchesChanged(node.source) ? /^"(.)"$/u.exec(node.terminal)?.[1] : undefined;
      if (letter === undefined) return node.rule ?? node.terminal;
      const base = baseOf(letter);
      return base && VOWELS.includes(base) ? "vowel" : base && CONSONANTS.includes(base) ? "consonant" : "other";
    };
    // The early stages list the runs of the whole text in one chain, and raw
    // text can hold another number of runs. So a node around a skipped part
    // gives way to its children there.
    const nodes = (list) => {
      const found = [], stack = list.toReversed();
      while (stack.length) {
        const node = stack.pop();
        if (skipsNode(node)) continue;
        if (early && [...raws, ...reshaped].some((range) => overlaps(range, node.source))) for (const child of node.children.toReversed()) stack.push(child);
        else found.push(node);
      }
      return found;
    };
    const trees = (first, second, level) => {
      if (!first !== !second) return differ(level);
      const stack = [];
      const push = (x, y, source) => {
        if (x.length !== y.length) return differ(`${level}.children`, source);
        for (let k = x.length - 1; k >= 0; k--) stack.push([x[k], y[k]]);
        return null;
      };
      let found = first ? push(nodes([first]), nodes([second]), first.source) : null;
      while (!found && stack.length) {
        const [x, y] = stack.pop();
        if (x.kind !== y.kind || labelOf(x) !== labelOf(y)) found = differ(`${level}.${x.kind === "rule" ? "rule" : "terminal"}`, y.source);
        else if (!same(x.source, y.source) || !sameSpan(x, y)) found = differ(`${level}.source`, y.source);
        else if (RAW_RULES.has(x.rule)) continue;
        else if (tagsOf(x) !== tagsOf(y)) found = differ(`${level}.tags`, y.source);
        else if (x.value !== y.value) found = differ(`${level}.value`, y.source);
        else found = push(nodes(x.children ?? []), nodes(y.children ?? []), y.source);
      }
      return found;
    };
    const inTree = trees(a.tree, b.tree, `${a.name}.tree`);
    if (inTree) return inTree;
    if (a.verdict !== b.verdict) return differ(`${a.name}.verdict`);
    const witness = (stage, count) => (stage.witness ?? []).map((action) => JSON.stringify(action, (key, value) =>
      key === "token" || key === "at" ? count(value) : key === "span" ? value.map(count) : value));
    if (!same(witness(a, countA), witness(b, countB))) return differ(`${a.name}.witness`);
    if (original.error?.stage === a.name && original.error.readings && twin.error?.readings) {
      for (const k of [0, 1]) {
        const found = trees(original.error.readings[k], twin.error.readings[k], `${a.name}.reading`);
        if (found) return found;
      }
    }
  }
  if (original.stages.length !== twin.stages.length) return differ("stages", original.error?.source);
  const diagnostics = (list) => (list ?? []).map(({ stage, code, rule, source }) => [stage, code, rule, source]);
  const { error: errorA, warnings: warningsA } = resultJson(original), { error: errorB, warnings: warningsB } = resultJson(twin);
  for (const key of ["kind", "stage", "source", "expected", "reason", "code", "feature"]) {
    if (!same(errorA?.[key], errorB?.[key])) return differ(`error.${key}`, errorB?.source ?? errorA?.source);
  }
  if (!same(diagnostics(errorA?.errors), diagnostics(errorB?.errors))) return differ("error.errors");
  if (original.ok !== twin.ok) return differ("ok");
  if (!same(diagnostics(warningsA), diagnostics(warningsB))) return differ("warnings");
  if (!same([...original.features].sort(), [...twin.features].sort())) return differ("features");
  return null;
}

// Compares a twin with its original in each reading, a pipeline with its
// features. The result is the first difference or null. `report` gets the number
// of words with another shape.
export function checkTwin(text, twin, readings, report = {}) {
  const originals = readings.map((reading) => parseWith(reading, text));
  const analysis = analyse(text, originals), chars = [...twin];
  const kept = analysis.chars.findIndex((char, index) => !analysis.changed[index] && char !== chars[index]);
  if (chars.length !== analysis.chars.length) return { level: "length" };
  if (kept >= 0) return { level: "kept", offsets: [kept, kept + 1] };
  const reshaped = reshapedWords(analysis, chars);
  report.reshaped = new Set(reshapedUses(analysis, chars).map(({ key }) => key.join(""))).size;
  if (reshaped.some((source) => !standsAlone(analysis.chars, source))) return { level: "shape", offsets: reshaped.find((source) => !standsAlone(analysis.chars, source)) };
  for (const [index, reading] of readings.entries()) {
    const found = compareResults(originals[index], parseWith(reading, twin), analysis, reshaped);
    if (found) return { pipeline: reading.pipeline, ...found };
  }
  return null;
}

const runAround = (chars, [start, end]) => {
  while (start > 0 && !/\s/u.test(chars[start - 1])) start--;
  while (end < chars.length && !/\s/u.test(chars[end])) end++;
  return [start, end];
};
// No other letter or digit stands in the run of the word.
const standsAlone = (chars, source) => {
  const [start, end] = runAround(chars, source);
  return ![...chars.slice(start, source[0]), ...chars.slice(source[1], end)].some(isLetterOrDigit);
};

// ---- The twin ----

const divides = (key) => {
  const word = plainWord(key);
  return isName(key) ? ["la", "doi"].flatMap((part) => [...word.matchAll(new RegExp(part, "g"))].map(({ index }) => [index, index + part.length])) : [];
};

// Each different content word of a text, with its limits for a new word.
export class Words {
  constructor(analysis, wordList, readings) {
    const keepsDividers = readings.some(({ pipeline }) => !WHOLE_NAMES.has(pipeline));
    Object.assign(this, { analysis, wordList, keepsDividers, entries: new Map() });
    const { uses, named, chars } = analysis;
    for (const { source, key } of uses) {
      const id = key.join("");
      if (key.some((char) => /\p{L}/u.test(char) && !/^[a-z]$/.test(char))) throw new TwinFailure("script", { offsets: source });
      const entry = this.entries.get(id) ?? { id, key, sources: [], failures: 0, window: null };
      entry.sources.push(source);
      this.entries.set(id, entry);
    }
    for (const entry of this.entries.values()) {
      entry.shape = shapeOf(entry.key);
      entry.first = entry.key.findIndex((char) => /^[a-z]$/.test(char));
      entry.free = this.freePositions(entry, entry.shape).sort((a, b) => a - b);
      const word = plainWord(entry.key), size = wordList.classSize(word, named);
      if (size === undefined || size >= SMALL_CLASS) continue;
      entry.donors = wordList.donors(word, named);
      if (entry.donors.length < SMALL_CLASS || word !== entry.id || !entry.sources.every((source) => standsAlone(chars, source))) throw new TwinFailure("small-class", { offsets: entry.sources[0] });
    }
  }

  // The limits of a new word: the kept strings, the first letter, and the
  // characters that a letter and the marks of the original make together.
  limits(entry) {
    const { named, chars } = this.analysis, kept = new Set(), at = solidIndexes(entry.key);
    if (this.keepsDividers) for (const [start, end] of divides(entry.key)) for (let k = start; k < end; k++) kept.add(at[k]);
    if (named.has(entry.key[entry.first])) kept.add(entry.first);
    return (position, letter) => {
      if (kept.has(position)) return letter === entry.key[position];
      if (position === entry.first && named.has(letter)) return false;
      return entry.sources.every(([start]) => [...withBase(chars[start + position], letter)].length === 1);
    };
  }

  // The positions of a shape whose letter can change.
  freePositions(entry, { groups }) {
    const allows = this.limits(entry);
    return groups.flatMap((group) => lettersOf(group, allows).possible.flatMap((list, k) => list.length > 1 ? [group.positions[k]] : []));
  }

  // Draws a new word, and says if a valid one exists. The map of new words is
  // only here, in memory.
  draw(entry) {
    const allows = this.limits(entry), window = new Set(entry.window ?? []);
    const inWindow = (position, letter) => window.has(position) ? letter === entry.key[position] : allows(position, letter);
    entry.drawn = null;
    for (let turn = 0; turn < MAX_DRAWS && !entry.drawn; turn++) {
      const pattern = entry.donors ? [...choose(entry.donors)] : entry.key, shape = entry.donors ? shapeOf(pattern) : entry.shape;
      const letters = [...pattern], drawn = shape.groups.map((group) => drawGroup(group, inWindow));
      if (drawn.includes(null)) continue;
      shape.groups.forEach(({ positions }, k) => positions.forEach((position, j) => { letters[position] = drawn[k][j]; }));
      const free = entry.donors ? this.freePositions(entry, shape) : entry.free;
      if (!free.length || this.accepts(entry, letters, free)) entry.drawn = letters;
    }
    return entry.drawn !== null;
  }

  accepts(entry, letters, free) {
    if (free.filter((position) => letters[position] !== entry.key[position]).length < leastChange(free.length)) return false;
    const word = letters.join("");
    if (this.wordList.has(plainWord(letters)) || PREDICATE_VARIABLES.has(plainWord(letters)) || this.entries.has(word)) return false;
    if (this.keepsDividers && !same(divides(letters), divides(entry.key))) return false;
    for (const other of this.entries.values()) if (other !== entry && other.drawn?.join("") === word) return false;
    return true;
  }

  // After some failures, a window of the word keeps its letters. It moves
  // along the letters that can change, and then it grows.
  fail(entry) {
    entry.failures++;
    if (entry.donors || entry.failures < FAILURES_BEFORE_WINDOW) return;
    const { free } = entry, windows = [], longest = Math.min(LONGEST_WINDOW, free.length - leastChange(free.length));
    if (longest < 1) return;
    for (let length = 1; length <= longest; length++) for (let start = 0; start + length <= free.length; start++) windows.push(free.slice(start, start + length));
    entry.window = windows[(entry.failures - FAILURES_BEFORE_WINDOW) % windows.length];
  }

  write(entry, out) {
    for (const [start] of entry.sources) entry.drawn.forEach((letter, k) => {
      const char = this.analysis.chars[start + k];
      out[start + k] = letter === entry.key[k] ? char : /^[a-z]$/.test(letter) ? withBase(char, letter) : letter;
    });
  }
}

const leastChange = (letters) => letters < 2 ? letters : Math.max(2, Math.ceil(letters / 2));

function drawRaw(chars, [start, end], out) {
  while (start < end && !isLetterOrDigit(chars[start])) start++;
  while (end > start && !isLetterOrDigit(chars[end - 1])) end--;
  for (let k = start; k < end; k++) out[k] = choose(CONSONANTS + VOWELS);
  if (!chars.slice(start, end).some((char) => /\s/u.test(char))) return;
  for (let k = start + 1 + crypto.randomInt(6); k < end - 1; k += 2 + crypto.randomInt(7)) out[k] = " ";
}

// The offsets of the names that `result` divides and the pipelines of whole
// names read as one word.
function dividedNames(text, result, wholeResult) {
  const chars = [...text], starts = (stageOf(result, "forms")?.output ?? []).map(({ source }) => source[0]);
  return (stageOf(wholeResult, "forms")?.output ?? []).filter(({ tags, source }) => tags.has("CMEVLA")
    && divides(keyOf(cut(chars, source))).length && starts.some((start) => source[0] < start && start < source[1])).map(({ source }) => [...source]);
}

// Makes the twin of a text for some readings. A reading is a pipeline with its
// features, and it can be a corpus case with an expectation. The result has
// `twin` and `readings` only if a twin exists. Its `report` holds counts and
// offsets, and no word of the text.
export function makeTwin(text, readings, wordList) {
  const report = { characters: [...text].length, pipelines: readings.map(({ pipeline }) => pipeline), rounds: 0 };
  try {
    let results = readings.map((reading) => parseWith(reading, text));
    for (const [index, reading] of readings.entries()) {
      const difference = reading.expect && caseDifference(reading, caseOutcome(results[index]));
      if (difference) throw new TwinFailure("expectation", { pipeline: reading.pipeline, field: difference.split(" ")[0] });
    }
    // A pipeline that divides a name at `la` or `doi` keeps the cmavo of the
    // name, so it gets no twin.
    let whole = results[readings.findIndex(({ pipeline }) => WHOLE_NAMES.has(pipeline))];
    const leftOut = new Map();
    for (const [index, reading] of readings.entries()) {
      if (WHOLE_NAMES.has(reading.pipeline)) continue;
      whole ??= parseWith({ pipeline: "lojban/bpfk" }, text, { until: "forms" });
      const offsets = dividedNames(text, results[index], whole);
      if (offsets.length) leftOut.set(reading, offsets);
    }
    if (leftOut.size) report.leftOut = [...leftOut].map(([reading, offsets]) => ({ pipeline: reading.pipeline, offsets }));
    results = results.filter((_, index) => !leftOut.has(readings[index]));
    readings = readings.filter((reading) => !leftOut.has(reading));
    if (!readings.length) throw new TwinFailure("divided-name", { offsets: report.leftOut[0].offsets[0] });

    const analysis = analyse(text, results), { chars, raws, uses } = analysis;
    const words = new Words(analysis, wordList, readings);
    const entries = [...words.entries.values()], out = [...chars];
    Object.assign(report, { uses: uses.length, words: entries.length, raws: raws.length, digitRuns: digitRuns(results[0]), reshaped: entries.filter(({ donors }) => donors).length });
    if (!uses.length && !raws.length) return { twin: text, readings, results, report: { result: "unchanged", ...report } };
    const drawWords = (list) => {
      for (const entry of list) entry.drawn = null;
      for (const entry of list) {
        if (!words.draw(entry)) throw new TwinFailure("no-draw", { offsets: entry.sources[0] });
        words.write(entry, out);
      }
    };
    drawWords(entries);
    for (const raw of raws) drawRaw(chars, raw, out);
    for (let difference; ; report.rounds++) {
      const twin = out.join(""), reshaped = reshapedWords(analysis, out), twins = [];
      difference = null;
      for (const [index, reading] of readings.entries()) {
        twins.push(parseWith(reading, twin));
        const found = compareResults(results[index], twins[index], analysis, reshaped);
        if (found) { difference = { pipeline: reading.pipeline, ...found }; break; }
      }
      if (!difference) {
        const problem = copyProblem(analysis, twin, readings, wordList);
        if (problem) throw new TwinFailure("copy", problem);
        const windows = entries.filter(({ window }) => window);
        report.windows = windows.map(({ sources, window }) => ({ offsets: sources[0], letters: window.length }));
        return { twin, readings, results: twins, report: { result: "twin", ...report } };
      }
      if (report.rounds === MAX_ROUNDS) throw new TwinFailure("difference", difference);
      const redraw = (range) => {
        const touches = ([start, end]) => start <= range[1] && range[0] <= end;
        const hitWords = entries.filter(({ sources }) => sources.some(touches)), hitRaws = raws.filter(touches);
        for (const entry of hitWords) words.fail(entry);
        drawWords(hitWords);
        for (const raw of hitRaws) drawRaw(chars, raw, out);
        return hitWords.length + hitRaws.length > 0;
      };
      const { offsets } = difference;
      if (!(offsets && (redraw(offsets) || redraw(runAround(chars, offsets))))) redraw([0, chars.length]);
    }
  } catch (error) {
    if (!(error instanceof TwinFailure)) throw error;
    return { report: { result: "failed", failure: error.facts, ...report } };
  }
}

// Long numbers stay in a twin, so the report counts the runs of four or more
// digits.
function digitRuns(result) {
  let runs = 0, length = 0;
  for (const token of [...stageOf(result, "forms").output, { tags: new Set() }]) {
    if (token.tags.has("PA")) length++;
    else { if (length >= 4) runs++; length = 0; }
  }
  return runs;
}

// The test "not a copy" for a twin in some readings. The result is the first
// problem or null.
export function copyProblem(analysis, twin, readings, wordList) {
  const chars = [...twin], words = new Words(analysis, wordList, readings);
  const reshaped = new Set(reshapedWords(analysis, chars).map(([start]) => start));
  for (const entry of words.entries.values()) for (const source of entry.sources) {
    const key = keyOf(cut(chars, source));
    if (entry.donors && !reshaped.has(source[0])) return { test: "small-class", offsets: source };
    const free = words.freePositions(entry, shapeOf(key));
    if (!free.length) continue;
    if (free.filter((position) => key[position] !== entry.key[position]).length < leastChange(free.length)) return { test: "near", offsets: source };
    if (wordList.has(plainWord(key))) return { test: "known-word", offsets: source };
    if (words.entries.has(key.join(""))) return { test: "original-word", offsets: source };
  }
  for (const raw of analysis.raws) {
    const before = cut(analysis.chars, raw).join("");
    if ((before.match(/\p{L}/gu) ?? []).length >= 3 && before === cut(chars, raw).join("")) return { test: "raw", offsets: raw };
  }
  return null;
}

// ---- Commands ----

const readCases = (file) => fs.readFileSync(file, "utf8").split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line));

const byText = (cases) => {
  const groups = new Map();
  for (const entry of cases) groups.set(entry.text, [...groups.get(entry.text) ?? [], entry]);
  return [...groups];
};

// The case of the twin has the fields of the original case. A reason can quote
// the original, so it does not come along.
export function twinCase(original, twin, result) {
  const outcome = caseOutcome(result), made = {};
  for (const [key, value] of Object.entries(original)) if (key !== "reason" && key !== "seeded") made[key] = key === "text" ? twin : outcome[key] ?? value;
  return made;
}

function make(wordFile, caseFile, reportFile) {
  const wordList = readWordList(fs.readFileSync(wordFile, "utf8")), reports = [];
  let failed = false;
  for (const [text, cases] of byText(readCases(caseFile))) {
    const { twin, readings, results, report } = makeTwin(text, cases, wordList);
    reports.push({ ids: cases.map(({ id }) => id), ...report });
    if (twin === undefined) failed = true;
    else readings.forEach((original, index) => console.log(JSON.stringify(twinCase(original, twin, results[index]))));
  }
  const lines = reports.map((report) => JSON.stringify(report)).join("\n");
  if (reportFile) fs.writeFileSync(reportFile, `${lines}\n`);
  else console.error(lines);
  return failed ? 1 : 0;
}

// The first member of a case that gives the twin another reading.
function otherReading(original, twin) {
  const values = (entry, member) => [entry[member] ?? []].flat().sort();
  const member = ["pipeline", "features", "withoutFeatures"].find((name) => !same(values(original, name), values(twin, name)));
  return member && { level: "case", id: original.id, member };
}

function check(originalFile, twinFile) {
  const originals = readCases(originalFile), corpus = ["corpus", "corpus-extra"].map((folder) => path.join(root, "tests", folder));
  const files = twinFile ? [twinFile] : corpus.flatMap((folder) => fs.readdirSync(folder).filter((name) => name.endsWith(".jsonl")).map((name) => path.join(folder, name)));
  const ids = new Set(originals.map(({ id }) => id)), twins = new Map();
  for (const file of files) for (const entry of readCases(file)) if (ids.has(entry.id)) twins.set(entry.id, entry);
  let failed = false;
  for (const [text, cases] of byText(originals)) {
    const names = cases.map(({ id }) => id), texts = new Set(names.map((id) => twins.get(id)?.text)), report = {};
    const found = texts.has(undefined) ? { level: "no twin" } : texts.size > 1 ? { level: "more than one twin" }
      : cases.map((entry) => otherReading(entry, twins.get(entry.id))).find(Boolean) ?? checkTwin(text, [...texts][0], cases, report);
    if (found) failed = true;
    console.log(JSON.stringify({ ids: names, result: found ? "different" : "equal", ...report, ...found }));
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, ...given] = process.argv.slice(2);
  const option = given.indexOf("--report"), reportFile = option < 0 ? undefined : given.splice(option, 2)[1];
  if (command === "make" && given.length === 2 && (option < 0 || reportFile)) process.exitCode = make(given[0], given[1], reportFile);
  else if (command === "check" && option < 0 && (given.length === 1 || given.length === 2)) process.exitCode = check(given[0], given[1]);
  else {
    console.error("usage: node tools/twin.js make WORDS CASES [--report FILE]\n       node tools/twin.js check ORIGINALS [TWINS]");
    process.exitCode = 2;
  }
}
