import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { createTransitionCompiler } from "./transition-compiler.js";

const headers = new Set(["%group", "%try"]);
const isHeader = token => token.tags.has("Keyword") && headers.has(token.text);

let bundledReader;
function reader() {
  return bundledReader ??= createTransitionCompiler();
}

export function fixtureMarkdown(entry) {
  const lines = entry.source ?? entry.overlay;
  return entry.document ?? (lines && "```jbogenbau\n" + lines.join("\n") + "\n```");
}

export function hasPendingGroupHeader(markdown) {
  if (markdown === undefined) return false;
  try {
    return reader().lexDocument(markdown, "fixture.md").tokens?.some(isHeader) === true;
  } catch (error) {
    if (error.kind !== "grammar") throw error;
    return false;
  }
}

function headerDiagnostic(markdown, document) {
  const reference = reader();
  try {
    reference.documentEntry(markdown, document);
  } catch (error) {
    if (error.kind !== "grammar") throw error;
    if (error.where?.stage !== "syntax" || error.where.document !== document) return;
    const { tokens, positions } = reference.lexDocument(markdown, document);
    const match = /^the syntax stage could not continue at token (\d+); expected /u.exec(error.description);
    const token = match && tokens?.[Number(match[1])];
    if (!token || !isHeader(token)) return;
    const [line, column] = positions[token.source[0]];
    if (line === error.where.line && column === error.where.column) return error;
  }
}

export function checkPendingGroup(markdown, document, {
  compiler = reader(), read = compiler.compileDocument,
} = {}) {
  assert.throws(() => read(markdown, document), error => {
    const expected = headerDiagnostic(markdown, document);
    return expected !== undefined && error.kind === expected.kind &&
      error.description === expected.description && isDeepStrictEqual(error.where, expected.where);
  }, "the original document must fail with the reader's group or try header diagnostic");
}
