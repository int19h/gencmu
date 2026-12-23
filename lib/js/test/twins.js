// The checks that hold for each structural twin (tests/README.md, "Structural
// twins").
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { analyse, checkTwin, copyProblem, makeTwin, parseWith, readWordList } from "../../../tools/twin.js";

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../..");
export const wordFile = path.join(root, "tests", "twin-words.tsv"), wordList = readWordList(fs.readFileSync(wordFile, "utf8"));
export const readings = (...names) => names.map((name) => ({ pipeline: `lojban/${name}` }));
export const ALL = readings("cll", "bpfk", "experimental");
const isContent = ({ tags }) => ["BRIVLA", "CMEVLA", "FOREIGN"].some((tag) => tags.has(tag));

// Makes a twin and tests what holds for each twin.
export function twinOf(text, given = ALL) {
  const made = makeTwin(text, given, wordList), { twin, report } = made;
  assert.notEqual(twin, undefined, JSON.stringify(report));
  assert.equal(checkTwin(text, twin, made.readings), null);
  const results = made.readings.map((reading) => parseWith(reading, text)), analysis = analyse(text, results), chars = [...twin];
  assert.equal(copyProblem(analysis, twin, made.readings, wordList), null);
  assert.equal(chars.length, analysis.chars.length);
  analysis.chars.forEach((char, index) => { if (!analysis.changed[index]) assert.equal(chars[index], char, `character ${index}`); });
  const inRaw = ({ source }) => analysis.raws.some(([start, end]) => source[0] < end && start < source[1] || source[0] === source[1] && start <= source[0] && source[0] <= end);
  const kept = (result) => result.stages.find(({ name }) => name === "forms").output.filter((token) => !isContent(token) && !inRaw(token)).map(({ value, source }) => [value, ...source]);
  made.readings.forEach((reading, index) => assert.deepEqual(kept(made.results[index]), kept(results[index]), reading.pipeline));
  return made;
}
