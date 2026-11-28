import assert from "node:assert/strict";
import fs from "node:fs";
import { after, test } from "node:test";
import { createDifferential } from "./differential.js";
import { fixtureMarkdown, checkPendingGroup } from "../tree-emission-pending.js";
import { checkCompilerCase } from "./case-checks.js";

const fixture = new URL("../../tests/tree-emission/pairs.json", import.meta.url);
const pairs = JSON.parse(fs.readFileSync(fixture, "utf8"));
const differential = createDifferential();
after(() => differential.finish("compiler inputs"));
const compiler = differential.compiler();

test("a custom emoji rule name can also be an ASCII tag spelling", () => {
  const unicode = [
    "unicode 15.1.0",
    "white-space 0009 000D",
    "white-space 0020 0020",
    "emoji-presentation 0041 0041",
    "emoji-presentation 0061 0061",
  ].join("\n") + "\n";
  const custom = differential.compiler(file => file === "data/unicode/unicode.txt" ? unicode : undefined);
  const { rules } = custom.compileDocument(`\`\`\`jbogenbau
%rule A "a"
%rule a(@p) @p
%rule A(@p) @p
%rule text a(A) A(A)
\`\`\`\n`);
  assert.deepEqual(rules.map(rule => rule.name), ["A", "a", "A", "text"]);
  const calls = rules.at(-1).alternatives[0].expr.seq;
  assert.deepEqual(calls.map(call => [call.call, call.args[0].tag]), [["a", "A"], ["A", "A"]]);
});

function cases(pair) {
  return [
    ["valid", pair.valid], ["malformed", pair.malformed],
    ...(pair.controls ?? []).map((entry, index) => [`control/${index}`, entry]),
  ];
}

for (const pair of pairs) {
  for (const [name, entry] of cases(pair)) {
    const markdown = fixtureMarkdown(entry);
    if (markdown === undefined) continue;
    const id = `${pair.id}/${name}`;
    const skip = entry.pending === "groups-preheader" && "the legacy reader stops at a clause before the header";
    test(id, { skip }, () => {
      if (entry.pending === "groups") {
        const document = entry.pipeline ? `grammars50/${entry.pipeline}/pipeline.md` : `${id}.md`;
        const original = entry.pipeline
          ? fs.readFileSync(new URL(`../../${document}`, import.meta.url), "utf8") + "\n" + markdown
          : markdown;
        checkPendingGroup(original, document, { compiler, read: compiler.compileDocument });
      } else {
        checkCompilerCase(compiler, entry, id);
      }
    });
  }
}
