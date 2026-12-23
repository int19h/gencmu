#!/usr/bin/env node
// Finds where a corpus case comes from. tests/text-sources/sources.json maps
// each case of both corpus folders to one source, by id prefix, by a range of
// numbers after the prefix, or through a file of excerpts.
//
//   node tools/case-source.js ID...     prints the source of each case
//   node tools/case-source.js --write   writes the tables of tests/CORPUS.md
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIRECTORY = "text-sources/";

// A prefix ends at a point or a hyphen of the id, or is the whole id.
const startsWithPart = (id, prefix) => id.startsWith(prefix)
  && (id.length === prefix.length || /[.-]$/.test(prefix) || id[prefix.length] === ".");

const numberAfter = (id, prefix) => {
  const digits = /^\d+(?=\.|$)/.exec(id.slice(prefix.length));
  return digits ? Number(digits[0]) : undefined;
};

// An index answers which sources claim an id. The most specific claim wins: a
// case that an excerpt lists, then the longest prefix. `readRecords` returns
// the excerpts of a file of tests/text-sources/.
export function sourceIndex(sources, readRecords) {
  const listed = new Map(), selectors = [];
  for (const source of sources) {
    if (source.records) for (const excerpt of readRecords(source.records)) for (const id of excerpt.cases) {
      listed.set(id, [...listed.get(id) ?? [], { source, excerpt }]);
    }
    for (const selector of source.cases ?? []) selectors.push({ source, selector });
  }
  selectors.sort((a, b) => b.selector.prefix.length - a.selector.prefix.length);
  const claims = (id) => {
    if (listed.has(id)) return listed.get(id);
    const found = [];
    for (const { source, selector: { prefix, numbers } } of selectors) {
      if (found.length && prefix.length < found[0].prefix.length) break;
      if (!startsWithPart(id, prefix)) continue;
      const number = numberAfter(id, prefix);
      if (numbers && !numbers.some(([first, last]) => first <= number && number <= last)) continue;
      found.push({ source, prefix, ...numbers && { number } });
    }
    return found;
  };
  return { claims, selectors };
}

// Every case has exactly one source, and every claim names existing cases.
export function sourceProblems(sources, ids, readRecords) {
  const problems = [], byId = new Map(), used = new Set();
  for (const source of sources) {
    if (byId.has(source.id)) problems.push(`${source.id}: repeated source id`);
    byId.set(source.id, source);
  }
  const parents = new Set(sources.map((source) => source.part_of));
  for (const source of sources) {
    if (source.part_of && !byId.has(source.part_of)) problems.push(`${source.id}: unknown source ${source.part_of}`);
    if (!source.cases && !source.records && !parents.has(source.id)) problems.push(`${source.id}: the source has no case and no part`);
  }
  const { claims, selectors } = sourceIndex(sources, readRecords);
  const numbers = new Map(selectors.map(({ selector }) => [selector, new Set()]));
  for (const id of ids) {
    const found = claims(id);
    if (found.length !== 1) problems.push(`the case ${id} has ${found.length ? `${found.length} sources: ${found.map((c) => c.source.id).join(", ")}` : "no source"}`);
    for (const { source } of found) used.add(source.id);
    for (const { selector } of selectors) if (startsWithPart(id, selector.prefix)) numbers.get(selector).add(numberAfter(id, selector.prefix));
  }
  for (const { source, selector } of selectors) {
    const present = numbers.get(selector);
    if (!present.size) problems.push(`${source.id}: no case starts with ${selector.prefix}`);
    for (const [first, last] of selector.numbers ?? []) {
      if (first > last) problems.push(`${source.id}: the range ${first} to ${last} is empty`);
      for (let number = first; number <= last; number++) {
        if (!present.has(number)) { problems.push(`${source.id}: no case has the number ${number} of the range ${first} to ${last}`); break; }
      }
    }
  }
  for (const source of sources) if ((source.cases || source.records) && !used.has(source.id)) problems.push(`${source.id}: the source has no case`);
  return problems;
}

export function readSources(base = root) {
  const json = (name) => JSON.parse(fs.readFileSync(path.join(base, "tests", DIRECTORY, name), "utf8"));
  return { sources: json("sources.json").sources, readRecords: (name) => json(name).excerpts };
}

export function readCases(base = root) {
  const cases = [];
  for (const folder of ["corpus", "corpus-extra"]) {
    const directory = path.join(base, "tests", folder);
    for (const name of fs.readdirSync(directory).filter((file) => file.endsWith(".jsonl")).sort()) {
      fs.readFileSync(path.join(directory, name), "utf8").split("\n").forEach((line, index) => {
        if (!line) return;
        const { id, text } = JSON.parse(line);
        cases.push({ id, text, folder, place: `tests/${folder}/${name}:${index + 1}` });
      });
    }
  }
  return cases;
}

const FACTS = [
  ["title", "title"], ["author", "author"], ["translator", "translator"], ["collector", "collected by"], ["date", "date"], ["fetched", "visited"],
  ["url", "link"], ["archive", "copy"], ["place", "place"], ["list", "mailing list"], ["terms", "terms"], ["note", "note"],
];
const changeText = (change) => typeof change === "string" ? change
  : change.description ?? `\`${change.before}\` became \`${change.after}\`.`;
const facts = (record) => [
  ...FACTS.filter(([key]) => record[key]).map(([key, label]) => `  ${label}: ${record[key]}`),
  ...(record.changes ?? []).map((change) => `  change: ${changeText(change)}`),
];

// The lines that the command prints for one case.
export function describeCase(id, { sources, readRecords, cases }) {
  const found = cases.find((entry) => entry.id === id);
  if (!found) return undefined;
  const byId = new Map(sources.map((source) => [source.id, source]));
  const claim = sourceIndex(sources, readRecords).claims(id)[0];
  let lines = [id, `  case: ${found.place}`];
  if (claim?.number !== undefined) lines.push(`  entry: ${claim.number}, from zero`);
  if (claim?.excerpt) lines = lines.concat(facts(claim.excerpt));
  for (let source = claim?.source; source; source = byId.get(source.part_of)) {
    const label = source === claim.source && !claim.excerpt ? "source" : "part of";
    lines = lines.concat(`  ${label}: ${source.id}`, facts(source).map((line) => `  ${line}`));
  }
  // The pipelines of one text differ only in the last part of the id.
  const same = cases.filter((entry) => entry.text === found.text && entry.id !== id && entry.id.replace(/\.[^.]*$/, "") !== id.replace(/\.[^.]*$/, ""));
  if (same.length) lines.push(`  same text: ${same.slice(0, 10).map((entry) => entry.id).join(", ")}${same.length > 10 ? `, and ${same.length - 10} more` : ""}`);
  return lines;
}

const escapeCell = (text) => text.replaceAll("|", "\\|");

// One row for each source. A work counts with the collection around it, if the
// collection has cases of its own.
export function countTable({ sources, readRecords, cases }) {
  const byId = new Map(sources.map((source) => [source.id, source])), { claims } = sourceIndex(sources, readRecords);
  const parent = (source) => source.kind === "work" ? byId.get(source.part_of) : undefined;
  const owner = (source) => parent(source)?.cases || parent(source)?.records ? parent(source) : source;
  const rows = new Map(sources.map((source) => [source, { corpus: 0, "corpus-extra": 0, texts: new Set() }]));
  for (const { id, text, folder } of cases) {
    const row = rows.get(owner(claims(id)[0].source));
    row[folder]++;
    row.texts.add(text);
  }
  const lines = ["| Source | Texts | Main cases | Extra cases | Share of all cases |", "| --- | ---: | ---: | ---: | ---: |"];
  for (const [source, row] of rows) {
    const count = row.corpus + row["corpus-extra"];
    const title = parent(source) ? `${source.title}, in: ${parent(source).title}` : source.title;
    if (count) lines.push(`| ${escapeCell(title)} | ${row.texts.size} | ${row.corpus} | ${row["corpus-extra"]} | ${(100 * count / cases.length).toFixed(1)}% |`);
  }
  return lines;
}

// One row for each published work: each source of the kind `work`, and each
// excerpt from a page that has a title. The row says where the corpus has only
// structural twins of the work.
export function workTable({ sources, readRecords, cases }) {
  const rows = new Map(), { claims } = sourceIndex(sources, readRecords);
  const twins = (ids) => ids.every((id) => /\.twin(?![a-z])/.test(id)) ? " (twin)" : "";
  const owned = new Map(sources.map((source) => [source, []]));
  for (const { id } of cases) owned.get(claims(id)[0].source).push(id);
  const add = (work, where) => {
    const key = [work.title, work.author, work.translator, work.url].join("\n");
    const row = rows.get(key) ?? { ...work, where: new Set() };
    rows.set(key, row);
    row.where.add(where);
  };
  for (const source of sources) {
    if (source.kind === "work") for (const { prefix, numbers } of source.cases) {
      add(source, `\`${prefix}\`${numbers ? ` ${numbers.map(([a, b]) => a === b ? a : `${a} to ${b}`).join(", ")}` : ""}${twins(owned.get(source))}`);
    }
    if (source.records) for (const excerpt of readRecords(source.records)) {
      if (excerpt.fetched && excerpt.title) add(excerpt, `\`${source.records.replace(".json", "")}\`${twins(excerpt.cases)}`);
    }
  }
  const sorted = [...rows.values()].sort((a, b) => a.title.localeCompare(b.title, "en") || (a.author ?? "").localeCompare(b.author ?? "", "en"));
  return ["| Work | Author | Translator into Lojban | Cases |", "| --- | --- | --- | --- |",
    ...sorted.map((row) => `| [${escapeCell(row.title)}](${row.url}) | ${escapeCell(row.author ?? "not named")} | ${escapeCell(row.translator ?? "")} | ${[...row.where].join(", ")} |`)];
}

// The two tables stand in tests/CORPUS.md, each one below its heading.
export function withTables(document, data) {
  let lines = document.split("\n");
  for (const [heading, table] of [["## Counts", countTable(data)], ["## Published works", workTable(data)]]) {
    const start = lines.findIndex((line, index) => index > lines.indexOf(heading) && line.startsWith("|"));
    if (!lines.includes(heading) || start < 0) throw new Error(`tests/CORPUS.md needs a table below ${heading}`);
    let end = start;
    while (lines[end]?.startsWith("|")) end++;
    lines = lines.slice(0, start).concat(table, lines.slice(end));
  }
  return lines.join("\n");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ids = process.argv.slice(2);
  if (!ids.length) {
    console.error("usage: node tools/case-source.js ID... | --write");
    process.exit(2);
  }
  const data = { ...readSources(), cases: readCases() };
  if (ids[0] === "--write") {
    const file = path.join(root, "tests", "CORPUS.md");
    fs.writeFileSync(file, withTables(fs.readFileSync(file, "utf8"), data));
  } else for (const id of ids) {
    const lines = describeCase(id, data);
    if (lines) console.log(lines.join("\n"));
    else { console.error(`no corpus case has the id ${id}`); process.exitCode = 1; }
  }
}
