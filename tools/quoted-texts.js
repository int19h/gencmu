#!/usr/bin/env node
// Whether every Lojban text that a grammar document of the CLL pipelines
// quotes is pinned by a corpus case, or listed in tests/quoted-allow.txt
// (tests/README.md, "Quoted texts"). A grammar change that makes the prose
// about a text false then fails a case, and the JavaScript corpus runner
// names the lines that quote the case's text, or the fragment that an
// allow-list entry pins with it (quotingPlaces). tools/sync.js --check runs
// the check, and so can a direct run: node tools/quoted-texts.js.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { markdownFiles } from "./documents.js";
import { sourceDoms, sourceLoader } from "./grammar-sources.js";
import { parseMarkdown, walk } from "./markdown.js";
import { PROSE, proseLineProblems } from "./prose-lines.js";
import { resolvePath } from "../lib/js/src/markdown.js";
import { countWork, hooks } from "../lib/js/src/testing.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/**
 * The pipelines whose documents the check reads. Every document that the
 * pipeline of one of them includes, at any depth, is checked, and its
 * claims are about each of these pipelines that includes it. The other
 * pipelines layer their own documents over these, so the check holds a
 * claim about one of them only where the prose names it.
 */
export const CHECKED_PIPELINES = ["lojban/cll", "lojban/bpfk"];

/**
 * The reasons that the check leaves out the pipeline documents of the
 * pipelines that it does not check, and any grammar document that no
 * pipeline includes. A document that only unchecked pipelines include needs
 * no entry: its reason is derived (uncheckedReasons). A grammar document
 * that is neither checked nor left out with a reason is an error, so that a
 * new document is not left out in silence.
 * @type {Record<string, string>}
 */
export const UNCHECKED = {
  "grammars/lojban/examples/kihei/pipeline.md": "the kihei example uses dedicated syntax tests instead of the CLL prose corpus",
  "grammars/lojban/experimental/pipeline.md": "the experimental pipeline: its texts are not pinned yet",
  "grammars/lojban/zantufa/pipeline.md": "the Zantufa pipeline: its texts are not pinned yet",
  "grammars/gencmu/jbogenbau/pipeline.md": "the notation pipeline reads jbogenbau, not Lojban",
  "grammars/eberban/refgram/pipeline.md": "the Eberban pipeline reads Eberban, not Lojban, and tests/corpus/eberban.jsonl pins its texts",
};

/** The least number of words that makes a code span a quoted text. */
export const MIN_WORDS = 2;

/**
 * The text of a code span as a quoted Lojban text: its words joined by
 * single spaces. A span is one when it has at least MIN_WORDS words,
 * separated by white space, each with a letter, and holds only lowercase
 * ASCII letters, apostrophes, full stops, commas and white space, with no
 * `...`. So a rule name (it has a hyphen or a digit), a selma'o or a token
 * (uppercase), a piece of jbogenbau (brackets, `#`, `$`, `|` and the like)
 * and a text with a gap (`...`, `…` or `. . .`) are not quoted texts.
 * @param {string} content
 * @returns {string | null}
 */
export function quotedText(content) {
  if (!/^[a-z'.,\s]+$/.test(content) || content.includes("...")) return null;
  const words = content.trim().split(/\s+/);
  if (words.some((word) => !/[a-z]/.test(word))) return null;
  return words.length >= MIN_WORDS ? words.join(" ") : null;
}

/**
 * The names of the Lojban pipelines that the prose checker can use.
 * Other families do not enter this Lojban text check.
 * @param {string} [base] the repository
 * @returns {string[]}
 */
export function pipelineNames(base = root) {
  return pipelineDocuments(base).map((document) => document.slice("grammars/".length, -"/pipeline.md".length)).filter((name) => name.startsWith("lojban/"));
}

/**
 * The quoted texts of a Markdown document, each with its line (counted
 * from 1) and the pipelines that its scope names. They are the code spans
 * that a CommonMark and GFM parser finds (tools/markdown.js), so a code
 * block holds none. Every paragraph, heading and table row is one line
 * (tools/prose-lines.js), so the line of a text is the block that quotes
 * it. The scope of a text is the list item that holds it, without the
 * lists nested in it, together with each item that encloses that item,
 * again without its nested lists. Outside a list item it is its block. So
 * a blank line inside a list item changes nothing, a name in a nested item
 * does not scope its parent, and a name in a parent scopes its nested
 * items.
 * @param {string} markdown
 * @param {string[]} [pipelines] the names that prose can name
 * @returns {{text: string, line: number, pipelines: string[]}[]}
 */
export function quotedTexts(markdown, pipelines = pipelineNames()) {
  const texts = [];
  /** @type {Map<object, string[]>} the pipelines that each scope names */
  const named = new Map();
  for (const { node, ancestors } of walk(parseMarkdown(markdown))) {
    if (node.type !== "inlineCode") continue;
    const text = quotedText(node.value);
    if (!text) continue;
    const items = ancestors.filter((ancestor) => ancestor.type === "listItem");
    const scope = items[items.length - 1] || [...ancestors].reverse().find((ancestor) => PROSE.has(ancestor.type));
    if (scope && !named.has(scope)) {
      // An item's own prose leaves out the lists nested in it, at any
      // depth: inside a block quote too. An enclosing item's own prose
      // scopes the item.
      named.set(scope, namedPipelines(items.length ? items.map((item) => proseOf(item, { lists: false })).join(" ") : proseOf(scope), pipelines));
    }
    texts.push({ text, line: node.position.start.line, pipelines: scope ? named.get(scope) : [] });
  }
  return texts;
}

/**
 * The prose of a block: its text, the text of its links included, with
 * each code span as a space and a space between paragraphs. So neither a
 * code span nor a link target names a pipeline. With `lists: false`, the
 * prose leaves out every list inside the block, whatever containers lie
 * between, so that it is a list item's own prose.
 * @param {import("./markdown.js").Node} block
 * @param {{lists?: boolean}} [options]
 * @returns {string}
 */
export function proseOf(block, { lists = true } = {}) {
  let prose = "";
  // An explicit stack, since Markdown can nest deeper than the call stack.
  /** @type {any[]} */
  const stack = [block];
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    if (node.type === "text") prose += node.value;
    else if (node.type === "inlineCode") prose += ` ${node.value} `;
    else if (PROSE.has(node.type)) prose += " ";
    const children = node.children || [];
    for (let index = children.length - 1; index >= 0; index--) if (lists || children[index].type !== "list") stack.push(children[index]);
  }
  return prose;
}

/**
 * The full pipeline names that stand on their own in prose.
 * Canonical spelling sets scope. A longer name or resource path does not.
 * @param {string} prose
 * @param {string[]} [pipelines] the names that prose can name
 * @returns {string[]}
 */
export function namedPipelines(prose, pipelines = pipelineNames()) {
  if (!pipelines.length) return [];
  const name = new RegExp(`(?<![\\p{L}\\p{N}_/-])(${pipelines.join("|")})(?![\\p{L}\\p{N}_/-])`, "gu");
  return [...new Set([...prose.matchAll(name)].map((match) => match[1]))];
}

/**
 * The pipeline documents of a repository, relative to it, sorted.
 * @param {string} base
 * @returns {string[]}
 */
function pipelineDocuments(base) {
  return markdownFiles(base).filter((file) => /^grammars\/.+\/pipeline\.md$/.test(file));
}

/**
 * The DOMs of the grammar documents of a repository, read from its source
 * documents (tools/grammar-sources.js), never from the generated
 * data/preparsed/lojban.json or a bundled copy.
 * @param {string} base
 * @returns {{get: (file: string) => any}}
 */
function repositoryDoms(base) {
  return sourceDoms(base, sourceLoader(base));
}

/**
 * The pipelines that include each grammar document, at any depth, as their
 * pipelines' %include directives say, read from the DOMs of the source
 * documents. A pipeline document belongs to its own pipeline.
 * @param {string} [base] the repository
 * @param {{get: (file: string) => any}} [doms]
 *   the DOMs by package-relative path; those of the source documents unless
 *   given
 * @returns {Map<string, string[]>} keyed by the path in the repository
 */
export function documentPipelines(base = root, doms = repositoryDoms(base)) {
  /** @type {Map<string, string[]>} */
  const pipelines = new Map();
  for (const document of pipelineDocuments(base)) {
    const pipeline = document.slice("grammars/".length, -"/pipeline.md".length);
    // The documents to visit, each package-relative path, in the order of a
    // walk down the includes. An explicit stack, since a chain of includes
    // can be longer than the call stack is deep.
    const stack = [document];
    for (let file = stack.pop(); file !== undefined; file = stack.pop()) {
      const key = file;
      if (!pipelines.has(key)) pipelines.set(key, []);
      if (pipelines.get(key).includes(pipeline)) continue;
      pipelines.get(key).push(pipeline);
      const directives = (doms.get(file) || { directives: [] }).directives;
      for (let index = directives.length - 1; index >= 0; index--) {
        // The path as the pipeline resolves it (lib/js/src/splice.js), so
        // leading parent segments remain there as here.
        if (directives[index].name === "include") stack.push(resolvePath(file, directives[index].args[0]));
      }
    }
  }
  return pipelines;
}

/**
 * The checked documents, each with the checked pipelines that include it.
 * @param {string} [base] the repository
 * @param {{get: (file: string) => any}} [doms]
 * @param {string[]} [checked] the checked pipelines
 * @returns {Map<string, string[]>}
 */
export function checkedDocuments(base = root, doms = repositoryDoms(base), checked = CHECKED_PIPELINES) {
  const documents = new Map();
  for (const [document, pipelines] of documentPipelines(base, doms)) {
    const claimed = pipelines.filter((pipeline) => checked.includes(pipeline));
    if (claimed.length) documents.set(document, claimed);
  }
  return new Map([...documents].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/**
 * Why the check leaves out each grammar document of a repository that no
 * checked pipeline includes. A pipeline document, or a document that no
 * pipeline includes, has the reason that `unchecked` gives it, if any. Any
 * other has the pipelines that include it, read from the pipelines, so the
 * reason cannot go stale.
 * @param {string} [base] the repository
 * @param {{get: (file: string) => any}} [doms]
 * @param {string[]} [checked] the checked pipelines
 * @param {Record<string, string>} [unchecked] the reasons given by hand
 * @returns {Map<string, string>} keyed by the path in the repository
 */
export function uncheckedReasons(base = root, doms = repositoryDoms(base), checked = CHECKED_PIPELINES, unchecked = UNCHECKED) {
  const including = documentPipelines(base, doms);
  const pipelineFiles = new Set(pipelineDocuments(base));
  const reasons = new Map();
  for (const file of markdownFiles(base)) {
    if (!file.startsWith("grammars/")) continue;
    const pipelines = including.get(file) || [];
    if (pipelines.some((pipeline) => checked.includes(pipeline))) continue;
    if (pipelineFiles.has(file) || !pipelines.length) {
      if (file in unchecked) reasons.set(file, unchecked[file]);
    } else {
      const names = [...pipelines].sort();
      reasons.set(file, `included only by the ${names.join(" and ")} pipeline${names.length > 1 ? "s" : ""}`);
    }
  }
  return reasons;
}

/**
 * @typedef {object} AllowEntry
 * @property {string} text
 * @property {string} document the document whose quotes the entry covers
 * @property {string[]} [locators] the phrases that name the lines of the
 *   document that the entry covers, one phrase for each line, when it names
 *   them
 * @property {number[]} [lines] the lines that the locators name, once
 *   locateEntries has found them; with no locators, every line that quotes
 *   the text
 * @property {number} line the entry's line in the allow-list
 * @property {string} [reason] why the text needs no case of its own
 * @property {{role: string, id: string}[]} [cases] the cases that show the
 *   text, each with its role: the rule of the node that spans the text in
 *   the case's tree, `words` for words that some stage gives as the
 *   labels of tokens in a row (roleProblem), or `reject` for a case that the
 *   pipeline rejects
 */

/**
 * The allow-list. Each line that is not empty and does not begin with `#`
 * is an entry for one document: a quoted text, ` # `, the document, with
 * ` @ "PHRASE"` for each line that the entry covers where it names them,
 * and then either ` # ` and the reason why no case pins the text, or ` = `
 * and the cases that show it. A phrase names the one line of the document
 * that quotes the text and holds the phrase (locateEntries), so an edit
 * elsewhere in the document never changes the entry. The cases are their ids, each after its role: a
 * rule name, `words` or `reject`. A role applies to the ids after it, up to the
 * next role.
 * @param {string} list
 * @returns {{entries: AllowEntry[], problems: string[]}}
 */
export function readAllowList(list) {
  /** @type {AllowEntry[]} */
  const entries = [];
  const problems = [];
  const keys = new Set();
  list.split(/\r\n|\r|\n/).forEach((line, index) => {
    if (!line.trim() || line.startsWith("#")) return;
    const at = `tests/quoted-allow.txt:${index + 1}`;
    const match = /^(.*?)\s+#\s+([^\s:@"]+)((?:\s+@\s+"[^"]+")*)\s+(?:#\s+(\S.*)|=\s+(\S.*))$/.exec(line);
    const text = match && quotedText(match[1]);
    if (!text) {
      const numbered = /\s#\s+[^\s:]+:\d/.test(line) ? `; name each line by a phrase of it, as DOCUMENT @ "PHRASE", not by its number` : "";
      problems.push(`${at}: not a quoted text, " # ", a document with the phrases of its lines or none, and " # " and a reason or " = " and roles and case ids${numbered}`);
      return;
    }
    const document = match[2];
    const locators = match[3] ? [...match[3].matchAll(/@\s+"([^"]+)"/g)].map((found) => found[1]) : null;
    // An entry with no phrases stands for every line, and is counted once.
    for (const place of locators ? locators.map((phrase) => `${document} @ "${phrase}"`) : [document]) {
      const key = `${place}\0${text}`;
      if (keys.has(key)) problems.push(`${at}: \`${text}\` is listed twice for ${place}`);
      keys.add(key);
    }
    /** @type {AllowEntry} */
    const entry = { text, document, line: index + 1 };
    if (locators) entry.locators = locators;
    if (match[4]) entry.reason = match[4];
    else {
      entry.cases = [];
      let role = null;
      let ids = 0;
      // An id has a full stop; a role, a rule name or `reject`, has none.
      // A role with no id after it covers nothing: often it is an id
      // mistyped without its full stop.
      const idless = () => role !== null && !ids && problems.push(`${at}: the role ${role} has no case id after it`);
      for (const word of match[5].trim().split(/\s+/)) {
        if (!word.includes(".")) {
          idless();
          role = word;
          ids = 0;
        } else if (!role) problems.push(`${at}: ${word} has no role before it`);
        else {
          entry.cases.push({ role, id: word });
          ids++;
        }
      }
      idless();
      if (!entry.cases.length) problems.push(`${at}: no case after " = "`);
    }
    entries.push(entry);
  });
  return { entries, problems };
}

/**
 * Finds the line that each phrase of an entry names: the one line of the
 * entry's document that quotes the entry's text and holds the phrase, in
 * its Markdown source. Each entry with phrases gets its `lines`. A phrase on
 * no such line, or on several, is a problem, and so is a line that two
 * entries of the same text name.
 * @param {AllowEntry[]} entries
 * @param {(document: string) => {source: string[], quoted: {text: string, line: number}[]} | null} read
 *   a document's lines and its quoted texts, or null where it is missing
 * @returns {string[]}
 */
export function locateEntries(entries, read) {
  const problems = [];
  const named = new Set();
  for (const entry of entries) {
    if (!entry.locators) continue;
    const document = read(entry.document);
    const quoting = document ? [...new Set(document.quoted.filter((quote) => quote.text === entry.text).map((quote) => quote.line))] : [];
    entry.lines = [];
    for (const phrase of entry.locators) {
      const found = quoting.filter((line) => /** @type {NonNullable<typeof document>} */ (document).source[line - 1].includes(phrase));
      const at = `tests/quoted-allow.txt:${entry.line}`;
      if (found.length !== 1) {
        problems.push(`${at}: "${phrase}" stands on ${found.length ? `${found.length} lines` : "no line"} of ${entry.document} that quote \`${entry.text}\`; give a phrase of exactly one of them`);
        continue;
      }
      const key = `${entry.document}:${found[0]}\0${entry.text}`;
      if (named.has(key)) problems.push(`${at}: \`${entry.text}\` is listed twice for ${entry.document}:${found[0]}, which "${phrase}" names`);
      named.add(key);
      entry.lines.push(found[0]);
    }
  }
  return problems;
}

/**
 * The allow-list of a repository, with the lines of its entries found.
 * @param {string} base the repository
 * @param {string[]} names the pipelines' names, for quotedTexts
 * @returns {{entries: AllowEntry[], problems: string[]}}
 */
function allowList(base, names) {
  const allowFile = path.join(base, "tests", "quoted-allow.txt");
  const { entries, problems } = readAllowList(fs.existsSync(allowFile) ? fs.readFileSync(allowFile, "utf8") : "");
  /** @type {Map<string, {source: string[], quoted: {text: string, line: number}[]} | null>} */
  const documents = new Map();
  const read = (/** @type {string} */ document) => {
    if (!documents.has(document)) {
      const file = path.join(base, document);
      const markdown = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null;
      documents.set(document, markdown === null ? null : { source: markdown.split(/\r\n|\r|\n/), quoted: quotedTexts(markdown, names) });
    }
    return /** @type {{source: string[], quoted: {text: string, line: number}[]} | null} */ (documents.get(document));
  };
  for (const problem of locateEntries(entries, read)) problems.push(problem);
  return { entries, problems };
}

/**
 * Every main corpus case of the repository.
 * @param {string} base
 * @returns {{id: string, text: string, pipeline: string, expect: string, brackets?: string, words?: string[], features?: string[], withoutFeatures?: string[]}[]}
 */
function corpusCases(base) {
  const cases = [];
  const corpus = path.join(base, "tests", "corpus");
  for (const file of fs.readdirSync(corpus).filter((name) => name.endsWith(".jsonl")).sort()) {
    for (const line of fs.readFileSync(path.join(corpus, file), "utf8").split("\n")) {
      if (!/^[ \t\r]*$/.test(line)) cases.push(JSON.parse(line));
    }
  }
  return cases;
}

/** @param {string} text */
const normal = (text) => text.trim().split(/\s+/).join(" ");

/** The words of a quoted text as the word stage labels them, with no full stop or comma around a word. @param {string} text */
const bare = (text) => text.split(" ").map((word) => word.replace(/^[.,]+|[.,]+$/g, "")).join(" ");

/**
 * Whether a case holds a quoted text as consecutive words: in its text, or
 * in the labels of its words. So the case of `fyno`, whose words are `fy`
 * and `no`, holds `fy no`.
 * @param {{text: string, words?: string[]}} c
 * @param {string} text
 * @returns {boolean}
 */
function holds(c, text) {
  return ` ${normal(c.text)} `.includes(` ${text} `) || ` ${(c.words || []).join(" ")} `.includes(` ${bare(text)} `);
}

/**
 * The words of a quoted text as the labels of the tokens that show it, one
 * label for each word: the word without the full stops and commas at its
 * edges, with each full stop inside it as a space. So `la djim.bu` is the
 * two labels `la` and `djim bu`, since a pause inside a word is a space in
 * its label (tests/README.md).
 * @param {string} text
 * @returns {string[]}
 */
export function wordLabels(text) {
  return text.split(" ").map((word) => {
    // The stops and commas at either end trimmed by a loop: /[.,]+$/ tries
    // each of a long inner run of them in turn.
    const stop = (/** @type {string} */ c) => c === "." || c === ",";
    let start = 0;
    let end = word.length;
    if (hooks.work) countWork(hooks.work, "text");
    while (start < end && stop(word[start])) {
      if (hooks.work) countWork(hooks.work, "text");
      start++;
    }
    while (end > start && stop(word[end - 1])) {
      if (hooks.work) countWork(hooks.work, "text");
      end--;
    }
    return word.slice(start, end).replace(/\./g, " ");
  });
}

/**
 * Where a list of strings holds another as a run, each start in order, by
 * Knuth, Morris and Pratt: a comparison of the run at every start would
 * cost the two lengths multiplied.
 * @param {string[]} haystack
 * @param {string[]} needle
 * @returns {number[]}
 */
export function runStarts(haystack, needle) {
  /** @type {number[]} */
  const starts = [];
  if (needle.length === 0) {
    for (let start = 0; start <= haystack.length; start++) starts.push(start);
    return starts;
  }
  // For each prefix of the needle, the length of its longest proper prefix
  // that is also its suffix.
  const border = [0];
  for (let index = 1, length = 0; index < needle.length; index++) {
    if (hooks.work) countWork(hooks.work, "text");
    while (length > 0 && needle[index] !== needle[length]) {
      if (hooks.work) countWork(hooks.work, "text");
      length = border[length - 1];
    }
    if (needle[index] === needle[length]) length++;
    border.push(length);
  }
  for (let index = 0, matched = 0; index < haystack.length; index++) {
    if (hooks.work) countWork(hooks.work, "text");
    while (matched > 0 && haystack[index] !== needle[matched]) {
      if (hooks.work) countWork(hooks.work, "text");
      matched = border[matched - 1];
    }
    if (haystack[index] === needle[matched]) matched++;
    if (matched === needle.length) {
      starts.push(index + 1 - needle.length);
      matched = border[matched - 1];
    }
  }
  return starts;
}

/**
 * Where a quoted text may stop a rejection of a case: each place where the
 * case's text holds its words, from the start of the first word to the end
 * of the word after the last, or to the end of the text. Positions are in
 * code points, as `at` is.
 * @param {string} caseText
 * @param {string} text
 * @returns {[number, number][]}
 */
export function rejectionWindows(caseText, text) {
  /** @type {string[]} */
  const points = [];
  for (const point of caseText) {
    if (hooks.work) countWork(hooks.work, "text");
    points.push(point);
  }
  /** @type {{start: number, end: number}[]} the words of the case's text */
  const words = [];
  points.forEach((point, index) => {
    if (hooks.work) countWork(hooks.work, "text");
    if (/\s/u.test(point)) return;
    if (index && !/\s/u.test(points[index - 1])) words[words.length - 1].end = index + 1;
    else words.push({ start: index, end: index + 1 });
  });
  const wanted = text.split(" ");
  /** @type {[number, number][]} */
  const windows = [];
  // Each word spelled from its points, each counted as it is read.
  const spelled = words.map((word) => {
    let spelling = "";
    for (let index = word.start; index < word.end; index++) {
      if (hooks.work) countWork(hooks.work, "text");
      spelling += points[index];
    }
    return spelling;
  });
  for (const first of runStarts(spelled, wanted)) {
    const after = words[first + wanted.length];
    windows.push([words[first].start, after ? after.end : points.length]);
  }
  return windows;
}

/**
 * Why a case does not show a quoted text in its role, or null when it does.
 *
 * - `reject`: the pipeline rejects the case, and both the stored `at` and the
 *   start of the parsed error's source fall where the case's text holds the
 *   quoted text, or within the word after it (rejectionWindows).
 * - `words`: some stage gives the text's words as the images of tokens in a
 *   row, one image for each word (wordLabels), and those tokens, with their
 *   attachments, stand together in the case's text: nothing between them
 *   holds a letter. So the case holds the text, read as those tokens.
 * - a rule: the tree of some stage has a node of the rule whose words are
 *   exactly the text's.
 * @param {{text: string, pipeline: string, at?: number, features?: string[], withoutFeatures?: string[]}} c
 * @param {string} role
 * @param {string} text
 * @param {Map<string, any>} pipelines the loaded pipelines, by name
 * @param {any} loader the loader of the repository's source grammars
 *   (tools/grammar-sources.js), never the bundled copies
 * @returns {string | null}
 */
export function roleProblem(c, role, text, pipelines, loader) {
  if (!pipelines.has(c.pipeline)) pipelines.set(c.pipeline, loader.pipeline(`grammars/${c.pipeline}/pipeline.md`));
  const result = pipelines.get(c.pipeline).parse(c.text, { features: c.features || [], withoutFeatures: c.withoutFeatures || [] });
  if (role === "reject") {
    if (result.ok) return `its pipeline accepts it`;
    const windows = rejectionWindows(c.text, text);
    const within = (/** @type {number | undefined} */ at) => typeof at === "number" && windows.some(([start, end]) => start <= at && at <= end);
    const source = result.error && result.error.source ? result.error.source[0] : undefined;
    if (!within(c.at)) return `its \`at\` ${c.at === undefined ? "is missing" : `is ${c.at}`}, outside the text and the word after it`;
    if (!within(source)) return `its rejection stops at ${source === undefined ? "no position" : source}, outside the text and the word after it`;
    return null;
  }
  if (role === "words") {
    const wanted = wordLabels(text);
    const points = Array.from(c.text);
    let apart = false;
    for (const stage of result.stages) {
      if (!stage.output) continue;
      // A pause token has an image of white space, and stands for no word.
      const tokens = stage.output.filter((/** @type {any} */ token) => token.image.trim());
      for (const first of runStarts(tokens.map((/** @type {any} */ token) => token.image), wanted)) {
        if (together(points, tokens.slice(first, first + wanted.length))) return null;
        apart = true;
      }
    }
    return apart ? "its stages give those words in a row only with other words of its text between them" : "no stage gives those words as tokens in a row, one image for each word";
  }
  if (!result.ok) return "its pipeline rejects it";
  const wanted = bare(text);
  for (const stage of result.stages) {
    if (stage.tree && hasNodeWithWords(stage.tree, stage.input, role, wanted)) return null;
  }
  return `no tree has a node of ${role} whose words are exactly the text's`;
}

/**
 * Whether a tree has a node of a rule whose words, the images of the
 * tokens under it that are not white space, joined by spaces, are a text.
 * One walk gives each node its range of words. A node's words are compared
 * only where their joined length is the text's, once for each range, since
 * gathering them for each node would cost a chain of nodes the square of
 * its length.
 * @param {any} tree
 * @param {{image: string}[]} input the stage's input tokens
 * @param {string} role
 * @param {string} wanted
 * @returns {boolean}
 */
export function hasNodeWithWords(tree, input, role, wanted) {
  /** @type {string[]} */
  const labels = [];
  // The joined length of the words before each word, spaces included.
  const before = [0];
  /** @type {any[]} the nodes of the rule, each with its range of words */
  const found = [];
  /** @type {{node: any, exit: boolean, start: number}[]} */
  const stack = [{ node: tree, exit: false, start: 0 }];
  for (let top = stack.pop(); top !== undefined; top = stack.pop()) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const { node } = top;
    if (top.exit) {
      if (node.kind === "rule" && node.rule === role) found.push([top.start, labels.length]);
      continue;
    }
    if (node.kind === "token") {
      const label = input[node.token].image;
      if (label.trim()) {
        labels.push(label);
        before.push(before[before.length - 1] + [...label].length + 1);
      }
      continue;
    }
    stack.push({ node, exit: true, start: labels.length });
    const children = node.children || [];
    for (let index = children.length - 1; index >= 0; index--) stack.push({ node: children[index], exit: false, start: 0 });
  }
  const length = [...wanted].length;
  /** @type {Set<string>} */
  const compared = new Set();
  for (const [start, end] of found) {
    const joined = end > start ? before[end] - before[start] - 1 : 0;
    if (joined !== length) continue;
    const key = `${start} ${end}`;
    if (compared.has(key)) continue;
    compared.add(key);
    if (joinsTo(labels, start, end, wanted)) return true;
  }
  return false;
}

/**
 * Whether the labels from `start` to `end`, joined by spaces, are
 * `wanted`. It compares them label by label, so that each label counts
 * before it is read, and a mismatch stops the comparison.
 * @param {string[]} labels
 * @param {number} start
 * @param {number} end
 * @param {string} wanted
 * @returns {boolean}
 */
function joinsTo(labels, start, end, wanted) {
  let offset = 0;
  for (let index = start; index < end; index++) {
    if (hooks.work) countWork(hooks.work, "text");
    if (index > start) {
      if (wanted[offset] !== " ") return false;
      offset++;
    }
    if (!wanted.startsWith(labels[index], offset)) return false;
    offset += labels[index].length;
  }
  return offset === wanted.length;
}

/**
 * Whether tokens, with their attachments, stand together in a text: no
 * letter lies between them that none of them covers.
 * @param {string[]} points the case's text, as code points, split once for
 *   every run tested
 * @param {any[]} tokens
 * @returns {boolean}
 */
function together(points, tokens) {
  const covered = new Set();
  // An explicit stack, since attachments can nest as deep as a text is long.
  /** @type {any[]} */
  const stack = [...tokens];
  for (let token = stack.pop(); token !== undefined; token = stack.pop()) {
    if (token.source) for (let index = token.source[0]; index < token.source[1]; index++) covered.add(index);
    for (const attached of token.before || []) stack.push(attached);
    for (const attached of token.after || []) stack.push(attached);
  }
  let start = Infinity;
  let end = -Infinity;
  for (const index of covered) {
    start = Math.min(start, index);
    end = Math.max(end, index);
  }
  for (let index = start; index <= end; index++) if (!covered.has(index) && /\p{L}/u.test(points[index])) return false;
  return true;
}

/**
 * Whether a case shows a quoted text in its role (roleProblem).
 * @param {{text: string, pipeline: string, at?: number, features?: string[], withoutFeatures?: string[]}} c
 * @param {string} role
 * @param {string} text
 * @param {Map<string, any>} pipelines
 * @param {any} loader
 * @returns {boolean}
 */
export function showsRole(c, role, text, pipelines, loader) {
  return roleProblem(c, role, text, pipelines, loader) === null;
}

/** How a case reads its text, to compare pipelines: its verdict and tree. */
const reading = (c) => JSON.stringify([c.expect, c.brackets]);

/**
 * Every problem of the quoted texts of the checked documents:
 *
 * - a quoted text that lacks a case of a pipeline of its document, or of a
 *   pipeline that its scope names, and that the allow-list does not cover;
 * - a quoted text whose cases read it differently in two needed pipelines
 *   that its scope does not name, comparing the cases of the whole text
 *   and the cases of its entry apart;
 * - an allow-list entry that is not needed, since the document does not
 *   quote the text, or cases pin it and the entry gives a reason; an entry
 *   that names no lines and covers several, or names a line that does not
 *   need it; and an entry whose cases are missing, do not hold the text, do
 *   not show it in their role, or leave out a pipeline that the text needs;
 * - a grammar document that is neither checked nor left out with a reason
 *   (uncheckedReasons), and one in UNCHECKED that is checked or whose
 *   reason is derived;
 * - a case that pins a quoted text and is not in tests/core.txt.
 * @param {string} [base] the repository
 * @param {{loader?: any, doms?: {get: (file: string) => any}, checked?: string[], unchecked?: Record<string, string>}} [scope]
 *   the loader of the repository's source grammars, which parses the cases
 *   of `=` entries, the DOMs of its grammar documents, the checked pipelines
 *   and UNCHECKED
 * @returns {string[]}
 */
export function quotedTextProblems(base = root, { loader, doms, checked = CHECKED_PIPELINES, unchecked = UNCHECKED, runCases = true } = {}) {
  // The loader of the sources, made when first needed.
  const sources = { readDocument: (/** @type {string} */ markdown, /** @type {string} */ file) => sourcesLoader().readDocument(markdown, file) };
  const sourcesLoader = () => (loader ??= sourceLoader(base));
  doms ??= sourceDoms(base, /** @type {any} */ (sources));
  const all = corpusCases(base);
  /** @type {Map<string, typeof all>} the cases of each text */
  const casesOf = new Map();
  /** @type {Map<string, (typeof all)[number]>} */
  const byId = new Map();
  for (const c of all) {
    const text = normal(c.text);
    if (!casesOf.has(text)) casesOf.set(text, []);
    casesOf.get(text).push(c);
    byId.set(c.id, c);
  }
  const { entries, problems } = allowList(base, pipelineNames(base));
  // The entries by document and text, so that finding one does not scan
  // the whole list for each quoted text.
  /** @type {Map<string, AllowEntry[]>} */
  const entriesOf = new Map();
  for (const entry of entries) {
    const key = `${entry.document}\0${entry.text}`;
    const list = entriesOf.get(key);
    if (list) list.push(entry);
    else entriesOf.set(key, [entry]);
  }
  /** The entry that covers a text on a line: one that names the line, or else one that names no line. */
  const entryAt = (/** @type {string} */ document, /** @type {string} */ text, /** @type {number} */ line) => {
    const candidates = entriesOf.get(`${document}\0${text}`) || [];
    return candidates.find((entry) => entry.lines && entry.lines.includes(line)) || candidates.find((entry) => !entry.lines);
  };
  /** @type {Map<AllowEntry, Set<number>>} the lines on which each entry is needed */
  const used = new Map();
  const documents = checkedDocuments(base, doms, checked);
  const names = pipelineNames(base);
  const files = new Set(markdownFiles(base));
  const reasons = uncheckedReasons(base, doms, checked, unchecked);
  // Every grammar document is checked, or left out with a reason.
  for (const file of files) {
    if (!file.startsWith("grammars/")) continue;
    if (!documents.has(file) && !reasons.has(file)) problems.push(`${file}: no checked pipeline includes this grammar document, and UNCHECKED in tools/quoted-texts.js gives no reason to leave it out`);
    if (documents.has(file) && file in unchecked) problems.push(`${file}: a checked pipeline includes this document, so UNCHECKED in tools/quoted-texts.js does not need it`);
    else if (file in unchecked && reasons.get(file) !== unchecked[file]) problems.push(`${file}: ${reasons.get(file)}, which is its reason, so UNCHECKED in tools/quoted-texts.js does not need it`);
  }
  for (const file of Object.keys(unchecked)) if (!files.has(file)) problems.push(`${file}: UNCHECKED in tools/quoted-texts.js lists a document that the repository does not have`);
  // Every case that pins a quoted text is in the core sample, which every
  // library runs on a pull request.
  const coreFile = path.join(base, "tests", "core.txt");
  const core = fs.existsSync(coreFile) ? new Set(fs.readFileSync(coreFile, "utf8").split(/\r\n|\r|\n/).filter(Boolean)) : null;
  const outsideCore = new Set();
  const inCore = (/** @type {string} */ id, /** @type {string} */ at) => {
    if (!core || core.has(id) || outsideCore.has(id)) return;
    outsideCore.add(id);
    problems.push(`${at}: ${id} pins a quoted text and is not in tests/core.txt`);
  };
  /** @type {Map<string, any>} */
  const loaded = new Map();
  /** @type {Map<string, string | null>} the problem of each case of an entry in its role, once judged */
  const judged = new Map();
  for (const [document, claimed] of documents) {
    if (!files.has(document)) continue;
    const markdown = fs.readFileSync(path.join(base, document), "utf8");
    // The quoted texts are read by the line of their block, which holds
    // only for the layout that the one-line check accepts.
    for (const problem of proseLineProblems(markdown, document)) problems.push(problem);
    for (const { text, line, pipelines } of quotedTexts(markdown, names)) {
      const at = `${document}:${line}`;
      const needed = [...new Set([...claimed, ...pipelines])];
      const pins = (casesOf.get(text) || []).filter((c) => needed.includes(c.pipeline));
      for (const c of pins) inCore(c.id, at);
      // One reading for each needed pipeline, from its pins and from the
      // cases of an entry apart, since the two read a text in different
      // terms. The pipelines that the scope does not name read the text
      // alike: the sentence speaks for them all.
      const disagree = (/** @type {Map<string, string>} */ readings) => {
        const unnamed = [...readings].filter(([name]) => !pipelines.includes(name));
        if (new Set(unnamed.map(([, value]) => value)).size > 1) {
          const names = unnamed.map(([name]) => name).join(" and ");
          problems.push(`${at}: \`${text}\` reads differently in ${names}, and its line names ${pipelines.length ? `only ${pipelines.join(" and ")}` : "no pipeline"}; say which pipeline the sentence is about`);
        }
      };
      /** @type {Map<string, string>} */
      const pinned = new Map();
      for (const c of pins) if (!pinned.has(c.pipeline)) pinned.set(c.pipeline, reading(c));
      disagree(pinned);
      const missing = needed.filter((name) => !pinned.has(name));
      const entry = entryAt(document, text, line);
      // A reason stands in for missing pins. The cases of a `=` entry show
      // the claim about the fragment, which a pin of the same words as a
      // whole text does not, so they are checked in every needed pipeline.
      if (!entry || (entry.reason && !missing.length)) {
        if (missing.length) problems.push(`${at}: \`${text}\` is pinned by no case of ${missing.join(" or of ")}; add one to tests/corpus/adhoc.jsonl, or list it in tests/quoted-allow.txt`);
        continue;
      }
      if (!used.has(entry)) used.set(entry, new Set());
      if (used.get(entry).has(line)) continue;
      used.get(entry).add(line);
      if (!entry.cases) continue;
      // The entry's cases hold the text and show it in their roles, in
      // every pipeline that it needs.
      /** @type {Map<string, string>} */
      const roles = new Map();
      for (const { role, id } of entry.cases) {
        const c = byId.get(id);
        const place = `tests/quoted-allow.txt:${entry.line}`;
        // An entry that covers several lines reports a case once.
        const key = `${entry.line}\0${role}\0${id}`;
        if (!judged.has(key)) {
          let problem = null;
          if (!c) problem = `${place}: no case has the id ${id}`;
          else if (role !== "words" && !holds(c, text)) problem = `${place}: neither the text nor the words of ${id} hold \`${text}\``;
          else {
            const why = runCases ? roleProblem(c, role, text, loaded, sourcesLoader()) : role === "reject" && c.expect !== "reject" ? "the stored case accepts the text" : null;
            if (why) problem = `${place}: ${id} does not show \`${text}\` as ${role === "reject" ? "a rejected text" : role === "words" ? "words" : `one ${role}`}: ${why}`;
          }
          judged.set(key, problem);
          if (problem) problems.push(problem);
          else inCore(id, place);
        }
        if (!judged.get(key) && !roles.has(c.pipeline)) roles.set(c.pipeline, JSON.stringify([c.expect, role]));
      }
      const uncovered = needed.filter((name) => !roles.has(name));
      if (uncovered.length) problems.push(`${at}: \`${text}\` is held by no listed case of ${uncovered.join(" or of ")} (tests/quoted-allow.txt:${entry.line})`);
      disagree(new Map([...roles].filter(([name]) => needed.includes(name))));
    }
  }
  for (const entry of entries) {
    const lines = [...(used.get(entry) || [])].sort((a, b) => a - b);
    const place = `tests/quoted-allow.txt:${entry.line}`;
    if (!lines.length) problems.push(`${place}: \`${entry.text}\` is not needed: ${entry.document} does not quote it unpinned${entry.locators ? " on the lines of its phrases" : ""}`);
    else if (entry.lines) {
      const needless = entry.lines.filter((line) => !lines.includes(line));
      const phrases = needless.map((line) => `"${/** @type {string[]} */ (entry.locators)[/** @type {number[]} */ (entry.lines).indexOf(line)]}"`);
      if (needless.length) problems.push(`${place}: \`${entry.text}\` is not needed on the line${needless.length > 1 ? "s" : ""} of ${phrases.join(" and ")} in ${entry.document}, which ${needless.length > 1 ? "do" : "does"} not quote it unpinned`);
    } else if (lines.length > 1) {
      // A sentence on each line makes its own claim, so the entry says
      // which lines it covers.
      problems.push(`${place}: \`${entry.text}\` is quoted unpinned on lines ${lines.join(", ")} of ${entry.document}; name each line that the entry covers by a phrase of it, as ${entry.document} @ "PHRASE"`);
    }
  }
  return problems;
}

/**
 * The places in the checked documents that each case pins, as
 * "DOCUMENT:LINE", keyed by the case's id: the lines that quote the case's
 * text, and those that quote the fragment of an allow-list entry that
 * names the case. The corpus runner names them when the case fails, since
 * the prose there may be false.
 * @param {string} [base] the repository
 * @param {{get: (file: string) => any}} [doms] the DOMs of the grammar documents
 * @returns {Map<string, string[]>}
 */
export function quotingPlaces(base = root, doms = repositoryDoms(base)) {
  /** @type {Map<string, string[]>} the lines that quote each text, by document */
  const quoted = new Map();
  const names = pipelineNames(base);
  for (const document of checkedDocuments(base, doms).keys()) {
    if (!fs.existsSync(path.join(base, document))) continue;
    for (const { text, line } of quotedTexts(fs.readFileSync(path.join(base, document), "utf8"), names)) {
      const key = `${document}\0${text}`;
      if (!quoted.has(key)) quoted.set(key, []);
      quoted.get(key).push(`${document}:${line}`);
    }
  }
  /** @type {Map<string, string[]>} */
  const places = new Map();
  // The places of each case as a set too, for a check that costs one
  // lookup rather than a scan of the list.
  /** @type {Map<string, Set<string>>} */
  const placeSets = new Map();
  const add = (/** @type {string} */ id, /** @type {string[]} */ lines) => {
    if (!lines.length) return;
    if (!places.has(id)) {
      places.set(id, []);
      placeSets.set(id, new Set());
    }
    const list = /** @type {string[]} */ (places.get(id));
    const set = /** @type {Set<string>} */ (placeSets.get(id));
    for (const place of lines) {
      if (set.has(place)) continue;
      set.add(place);
      list.push(place);
    }
  };
  /** @type {Map<string, string[]>} the lines that quote each text, in any document */
  const byText = new Map();
  for (const [key, lines] of quoted) {
    const text = key.slice(key.indexOf("\0") + 1);
    const list = byText.get(text);
    if (list) for (const place of lines) list.push(place);
    else byText.set(text, [...lines]);
  }
  for (const c of corpusCases(base)) add(c.id, byText.get(normal(c.text)) || []);
  for (const entry of allowList(base, names).entries) {
    const lines = (quoted.get(`${entry.document}\0${entry.text}`) || []).filter((place) => !entry.lines || entry.lines.includes(Number(place.slice(place.lastIndexOf(":") + 1))));
    for (const { id } of entry.cases || []) add(id, lines);
  }
  return places;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const problems = quotedTextProblems();
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  console.log("every quoted text is pinned or allowed");
}
