import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {ParseContext, recognize, rootItems} from "../src/earley.js";
import {Ranker, internals} from "../src/rank.js";
import {caseTokens, loadEngineCase} from "./shared.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/unit-winning-proofs.json", import.meta.url)));

for (const row of rows) test(row.id, () => {
  const {pipeline} = loadEngineCase({grammar: row.rules.join("\n")});
  const lowered = pipeline.stages[0].grammar.lower(new Set());
  const {tokens, text} = caseTokens(row.tokens.map(tags => ({text: tags[0], tags})));
  const context = new ParseContext(lowered, tokens, [...text], pipeline.loader.unicode);
  const chart = recognize(context, "text", 0, tokens.length);
  const ranker = new Ranker(tokens, [], row.lean);
  ranker.rank(rootItems(chart, "text"));
  const closes = [];
  ranker.visitWinningProofs(proof => {
    const names = [...internals.actions(proof)].filter(action => action.kind === "close")
      .map(action => action.item.production).filter(p => !p.helper && p.lhs !== "text").map(p => p.lhs);
    closes.push(names.join(" "));
  }, () => {});
  assert.deepEqual(closes.sort(), row.closes);
  const limit = new Error("selection work limit");
  assert.throws(() => ranker.visitWinningProofs(() => assert.fail("partial winner"), () => { throw limit; }), error => error === limit);
});
