const header = /^\s*%(?:group|try)(?=\s|:|$)/u;
const rule = /^\s*%(?:rule|extend-rule|redefine-rule)\s/u;
const clause = /^\s*%(?:conditions|error|warning|suppress-warnings|emit|erased)(?=\s|$)/u;

export function groupHeader(lines) {
  return lines.findIndex(line => header.test(line));
}

// The reader without groups stops either at the first header or at a
// rule clause that occupies the place where it expects the plain body.
export function pendingGroupSyntax(error, lines, document, lineOffset) {
  if (error?.kind !== "grammar" || error.where?.stage !== "syntax" ||
      error.where.document !== document ||
      !/^the syntax stage could not continue at token \d+(?:; expected .+)?$/u.test(error.description)) return false;
  const firstHeader = groupHeader(lines);
  if (firstHeader < 0) return false;
  const at = error.where.line - lineOffset - 1;
  if (at < 0 || at > firstHeader) return false;
  const line = lines[at];
  if (error.where.column !== line.search(/\S/u) + 1) return false;
  if (at === firstHeader) return true;
  if (!clause.test(line)) return false;
  const head = lines.slice(0, at).findLastIndex(line => rule.test(line));
  if (head < 0) return false;
  return lines.slice(head + 1, at).every(line => !line.trim() || line.trimStart().startsWith("--")) &&
    lines.slice(at + 1, firstHeader).every(line => !rule.test(line));
}
