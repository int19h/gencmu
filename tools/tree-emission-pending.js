import { createTransitionCompiler } from "./transition-compiler.js";

const headers = new Set(["%group", "%try"]);
const ruleKeywords = ["KW-RULE", "KW-EXTEND-RULE", "KW-REDEFINE-RULE"];
const ruleClauses = ["KW-CONDITIONS", "KW-ERROR", "KW-WARNING", "KW-SUPPRESS-WARNINGS", "KW-EMIT", "KW-ERASED"];
const afterHead = [
  '"&"', '"("', '"*"', '"="', '"["', '"^"', '"_"', '"{"', '"|"', '"¬"', '"ε"', '"→"',
  "Call-Name", "Capture", "Constant", "Emoji-Name", "Engine-Tag", "Identifier",
  "Lowercase-Name", "Parameter", "String", "Uppercase-Name",
].join(", ");

let bundledReader;
function reader() {
  return bundledReader ??= createTransitionCompiler();
}

export function fixtureMarkdown(entry) {
  const lines = entry.source ?? entry.overlay;
  return entry.document ?? (lines && fenced(lines.join("\n")));
}

function fenced(text) {
  return "```jbogenbau\n" + text + "\n```";
}

function readHeaders(markdown, document, compiler) {
  try {
    const lexed = compiler.lexDocument(markdown, document);
    const header = lexed.tokens?.findIndex(token => token.tags.has("Keyword") && headers.has(token.text));
    return header >= 0 ? { ...lexed, header } : null;
  } catch (error) {
    if (error.kind !== "grammar") throw error;
    return null;
  }
}

export function hasPendingGroupHeader(markdown) {
  return markdown !== undefined && readHeaders(markdown, "fixture.md", reader()) !== null;
}

// The syntax rejection must leave a complete legacy declaration if the body
// was already read, or need only an empty body after a complete head or term.
export function pendingGroupSyntax(error, markdown, document, compiler = reader()) {
  if (error?.kind !== "grammar" || error.where?.stage !== "syntax" ||
      error.where.document !== document) return false;
  const failure = /^the syntax stage could not continue at token (\d+); expected (.+)$/u.exec(error.description);
  if (!failure) return false;
  const lexed = readHeaders(markdown, document, compiler);
  if (!lexed) return false;
  const { text, positions, tokens, header } = lexed;
  const index = Number(failure[1]);
  if (index > header) return false;
  const token = tokens[index];
  const owner = tokens.slice(0, index).findLast(token => ruleKeywords.some(key => token.tags.has(key)));
  if (!owner) return false;
  const [line, column] = positions[token.source[0]];
  if (error.where.line !== line || error.where.column !== column) return false;

  const expected = failure[2];
  const needsBody = expected === afterHead || expected === '"|"';
  if (index !== header && !(needsBody && ruleClauses.some(key => token.tags.has(key)))) return false;
  if (!needsBody && !expected.split(", ").includes("KW-RULE")) return false;

  const source = [...text];
  const beforeOwner = source.slice(0, owner.source[0]).join("");
  const declaration = source.slice(owner.source[0], token.source[0]).join("");
  // A newline prevents a trailing line comment from consuming the probe body.
  const body = expected === '"|"' ? "\n| ε" : needsBody ? "\nε" : "";
  try {
    compiler.compileDocument(fenced(beforeOwner), document);
    return compiler.recognizesPlainRule(declaration + body);
  } catch (error) {
    if (error.kind !== "grammar") throw error;
    return false;
  }
}
