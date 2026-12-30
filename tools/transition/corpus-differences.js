import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { fixtureProblems } from "../check-fixtures.js";

export const repairHint = "A new difference can come from an earlier change because added cases move the sample. "
  + "After changing cases or grammar, run the affected pipelines without --step. Inspect both results. "
  + "Fix defects or add agreed fields to tests/corpus-differences.json. See “Accepted differences” in tests/README.md.";

export function describeDifference(label, { id, pipeline, field, new: observed, firstStage }, expected, reason) {
  let offset = 0;
  const long = typeof expected === "string" && typeof observed === "string"
    && Math.max(expected.length, observed.length) > 120;
  if (long) {
    while (offset < Math.min(expected.length, observed.length) && expected[offset] === observed[offset]) offset++;
  }
  const display = value => value == null ? "absent"
    : JSON.stringify(long ? value.slice(Math.max(0, offset - 30), offset + 31) : value);
  return `${label}: ${id} ${pipeline} ${field}${reason ? ` (${reason})` : ""}`
    + `${firstStage ? ` at stage ${firstStage}` : ""}${long ? ` at offset ${offset}` : ""}`
    + `; expected ${display(expected)}, observed ${display(observed)}`;
}

export function readCases(folders) {
  const ids = new Map();
  for (const folder of folders) {
    const files = fs.readdirSync(folder).filter(name => name.endsWith(".jsonl")).sort();
    if (!files.length) throw new Error(`no corpus files in ${folder}`);
    for (const name of files) {
      const filename = path.join(folder, name);
      const text = new TextDecoder("utf-8", { fatal: true }).decode(fs.readFileSync(filename));
      for (const [index, line] of text.split("\n").entries()) {
        if (!line.trim()) continue;
        const row = JSON.parse(line);
        const where = `${filename}:${index + 1}`;
        if (typeof row?.id !== "string" || !row.id.trim() || typeof row.pipeline !== "string" || typeof row.text !== "string") {
          throw new Error(`invalid case at ${where}`);
        }
        if (ids.has(row.id)) throw new Error(`duplicate case ${row.id} at ${where}`);
        ids.set(row.id, row);
      }
    }
  }
  if (!ids.size) throw new Error("no corpus cases");
  return ids;
}

export function readAccepted(filename, cases) {
  const byId = new Map();
  if (filename === undefined) return byId;
  try {
    const bytes = fs.readFileSync(filename);
    const problems = fixtureProblems("corpus-differences.json", bytes);
    if (problems.length) {
      throw new Error(problems.map(problem => problem.slice("tests/corpus-differences.json: ".length)).join("\n"));
    }
    for (const { reason, changes } of JSON.parse(bytes)) {
      for (const { id, field, new: value } of changes) {
        const row = cases.get(id);
        const label = `${id} ${row?.pipeline ?? "(missing pipeline)"} ${field} (${reason})`;
        if (!row) throw new Error(`missing case ${label}`);
        if (!Object.hasOwn(row, field)) throw new Error(`missing format 49 pin for ${label}; approved ${JSON.stringify(value)}`);
        if (equal(row[field], value)) throw new Error(`approved value equals the format 49 pin for ${label}: ${JSON.stringify(value)}`);
        if (!byId.has(id)) byId.set(id, new Map());
        byId.get(id).set(field, { new: value, reason });
      }
    }
  } catch (error) {
    throw new Error(`${filename}: ${error.message}\n${repairHint}`);
  }
  return byId;
}
