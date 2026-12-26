import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { ALL, root, twinOf } from "./twins.js";

// One text of the corpus for each feature that a twin must keep. Each text goes
// with all its cases of the three pipelines.
const NAMES = ["real.mail.009", "real.web.047", "cll.4.41", "real.web.011", "cll.19.76", "cll.19.83", "corpus.camxes.248", "cll.19.47",
  "real.irc.008", "real.irc.010", "real.wiki.005", "cll.9.52", "real.wiki.014", "cll.19.66", "real.web.046", "cll.17.22", "cll.7.25"];
const byText = new Map();
const corpusFiles = ["corpus", "corpus-extra"].map((folder) => path.join(root, "tests", folder))
  .flatMap((folder) => fs.readdirSync(folder).filter((name) => name.endsWith(".jsonl")).map((name) => path.join(folder, name)));
for (const line of corpusFiles.flatMap((file) => fs.readFileSync(file, "utf8").split("\n"))) {
  if (!line) continue;
  const entry = JSON.parse(line);
  if (ALL.some(({ pipeline }) => pipeline === entry.pipeline)) byText.set(entry.text, [...byText.get(entry.text) ?? [], entry]);
}
const corpusTexts = new Map(NAMES.map((name) => [name, [...byText].find(([, cases]) => cases.some(({ id }) => `${id}.`.startsWith(`${name}.`)))]));

test("a twin of each corpus text keeps the results, the cmavo and the length", () => {
  for (const [name, found] of corpusTexts) {
    assert.ok(found, `no corpus case for ${name}`);
    const [text, cases] = found, { report } = twinOf(text, cases);
    assert.equal(report.leftOut, undefined, name);
  }
});

test("a twin keeps the results of texts with difficult morphology", () => {
  for (const text of ["kocatluledactinoitrajimelbi", "koCATluleDACtinoiTRAjiMELbi", "la .alis. cu klama fa'o this is the end", "mi viska le ro'inre'o",
    "le soirsai cu cmalu", "mi citka le cidjrspageti", "le atkuila cu vofli", "le vacrytisykla cu jinpluta", "mi nelci la .lai,ACac. noi cmene", "la .ian. .e la .iulias. cu klama"]) twinOf(text);
});

test("the twin of a rejected text fails at the same place", () => {
  const [text, cases] = corpusTexts.get("real.irc.008"), { results } = twinOf(text, cases);
  assert.equal(results[0].ok, false);
  cases.forEach((entry, index) => assert.deepEqual([results[index].error.stage, results[index].error.source[0]], [entry.stage, entry.at]));
});
