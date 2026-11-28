import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { createTransitionCompiler } from "./transition-compiler.js";

const headers = new Set(["%group", "%try"]);
const isHeader = token => token.tags.has("Keyword") && headers.has(token.text);
const ruleHeads = new Set(["%rule", "%extend-rule", "%redefine-rule"]);
const ruleClauses = new Set(["%conditions", "%emit", "%erased", "%error", "%warning", "%suppress-warnings"]);

export function isDirective(token) {
  return token.text.startsWith("%") &&
    (token.tags.has("Keyword") || token.tags.has(`KW-${token.text.slice(1).toUpperCase()}`));
}

export const isRuleHead = token => ruleHeads.has(token.text) && isDirective(token);
export const isRuleClause = token => ruleClauses.has(token.text) && isDirective(token);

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

function matchesStop(tokens, site, pending) {
  if (pending === "groups") return isHeader(tokens[site]);
  if (pending !== "groups-preheader" || !isRuleClause(tokens[site])) return false;
  const header = tokens.findIndex(isHeader);
  if (header <= site) return false;
  const head = tokens.slice(0, header).findLastIndex(token =>
    isDirective(token) && !isRuleClause(token));
  return head >= 0 && head < site && isRuleHead(tokens[head]);
}

function pendingDiagnostic(markdown, document, pending) {
  const reference = reader();
  try {
    reference.documentEntry(markdown, document);
  } catch (error) {
    if (error.kind !== "grammar") throw error;
    if (error.where?.stage !== "syntax" || error.where.document !== document) return;
    const { tokens, positions } = reference.lexDocument(markdown, document);
    const match = /^the syntax stage could not continue at token (\d+); expected /u.exec(error.description);
    const site = match ? Number(match[1]) : -1;
    const token = tokens?.[site];
    if (!token || !matchesStop(tokens, site, pending)) return;
    const [line, column] = positions[token.source[0]];
    if (line === error.where.line && column === error.where.column) return error;
  }
}

export function checkPendingGroup(markdown, document, {
  compiler = reader(), read = compiler.compileDocument, pending = "groups",
} = {}) {
  assert.throws(() => read(markdown, document), error => {
    const expected = pendingDiagnostic(markdown, document, pending);
    return expected !== undefined && error.kind === expected.kind &&
      error.description === expected.description && isDeepStrictEqual(error.where, expected.where);
  }, "the original document must fail with the reader's group or try diagnostic");
}
