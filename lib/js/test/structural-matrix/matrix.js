import { readFileSync } from "node:fs";
import { crossedCases } from "./forms.js";
import { controlCases } from "./controls.js";
import { reviewCases } from "./reviews.js";
import { agrees, runner } from "./run.js";

const source = name => readFileSync(new URL(name, import.meta.url), "utf8");
export const known = JSON.parse(source("known-failing.json"));

export function fixtureCases() {
  return [...crossedCases(), ...controlCases(), ...reviewCases()];
}

export function replay(cases, mode, write = () => {}) {
  const run = runner();
  const records = [];
  for (const cell of cases) {
    for (const form of mode ? [mode] : ["source", "dom"]) {
      if (form === "dom" && cell.sourceOnly) continue;
      const actual = run(cell, form);
      const id = cell.id + "/" + form;
      const matches = agrees(cell.expected, actual);
      const failure = known[id];
      const status = matches ? failure ? "unexpected-pass" : "pass"
        : failure && agrees(failure.observed, actual) ? "known-failure" : "fail";
      const record = { id, form:cell.form, supplier:cell.supplier, phase:cell.phase, finding:cell.finding, status, expected:cell.expected, actual };
      records.push(record);
      write(record);
    }
  }
  return records;
}
