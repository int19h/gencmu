import { readFileSync } from "node:fs";
import { crossedCases } from "./forms.js";
import { documentCases } from "./documents.js";
import { instanceCases } from "./instances.js";
import { reviewCases } from "./review.js";
import { agrees, runner } from "./run.js";

const source = name => readFileSync(new URL(name, import.meta.url), "utf8");
export const known = JSON.parse(source("known-failing.json"));

export function fixtureCases() {
  return [...crossedCases(), ...reviewCases(), ...instanceCases(), ...documentCases()];
}

export function replay(cases, mode, write = () => {}) {
  const run = runner();
  const records = [];
  for (const cell of cases) {
    for (const form of mode ? [mode] : ["source", "dom", ...(cell.cached ? ["cache"] : [])]) {
      if (form === "dom" && cell.sourceOnly) continue;
      const actual = run(cell, form);
      const id = cell.id + "/" + form;
      const expected = form === "dom" && cell.domSite ? { ...cell.expected, site:cell.domSite } : cell.expected;
      const matches = agrees(expected, actual);
      const failure = known[id];
      const status = matches ? failure ? "unexpected-pass" : "pass"
        : failure && agrees(failure.observed, actual) ? "known-failure" : "fail";
      const record = { id, form:cell.form, supplier:cell.supplier, phase:cell.phase, finding:cell.finding, status, expected, actual };
      records.push(record);
      write(record);
    }
  }
  return records;
}
