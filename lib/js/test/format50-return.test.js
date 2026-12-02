import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {ParseContext, recognize, recognizeTrial50, recognizeReturn50} from "../src/earley.js";
import {loadEngineCase, caseTokens} from "./shared.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/ordinary-returns.json", import.meta.url)));

for (const row of rows) test(row.id, () => {
  const {pipeline} = loadEngineCase({grammar: row.lines.join("\n")});
  const lowered = pipeline.stages[0].grammar.lower(new Set());
  const {tokens, text} = caseTokens(row.tokens.map(tag => ({text:tag.toLowerCase(), tags:[tag]})));
  const context = new ParseContext(lowered, tokens, [...text], pipeline.loader.unicode);
  const selected = recognize(context, "text", 0, tokens.length);
  const entries = selected.setAt(row.entry).items.filter(item =>
    item.production.lhs === row.owner && item.production.rhs[item.dot]?.name === "debris");
  assert.equal(entries.length, 1);
  const waiter = entries[0];
  const frame = selected.frames?.entry(waiter, "good");
  const strict = recognizeTrial50(context, "good", row.entry, tokens.length, frame);
  const child = strict.setAt(row.end).items.find(item => item.complete && strict.rootRequest(item));
  assert.ok(child);
  const replay = recognizeReturn50(context, waiter, child, tokens.length);
  const roots = replay.sets.flatMap(set => set?.items ?? []).filter(item => item.complete && replay.rootRequest(item));
  assert.deepEqual([...new Set(roots.map(item => item.end))].sort(), row.returns);
  assert.ok(roots.every(item => item.production === waiter.production));
  const sites = replay.failures.filter(item => item.production.lhs === "later").map(item => item.end);
  assert.deepEqual(sites, row.failures);
  assert.ok(selected.setAt(tokens.length).items.some(item => item.complete && selected.rootRequest(item)));
});
