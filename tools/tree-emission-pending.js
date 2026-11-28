import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { createTransitionCompiler } from "./transition-compiler.js";

const headers = new Set(["%group", "%try"]);
const rules = new Set(["%rule", "%extend-rule", "%redefine-rule"]);
const clauses = new Set(["%conditions", "%error", "%warning", "%suppress-warnings", "%emit", "%erased"]);
const opens = new Set(["(", "[", "{", "⁅"]);
const closes = new Set([")", "]", "}", "⁆"]);

let bundledReader;
function reader() {
  return bundledReader ??= createTransitionCompiler();
}

function fenced(text) {
  return "```jbogenbau\n" + text + "\n```";
}

export function fixtureMarkdown(entry) {
  const lines = entry.source ?? entry.overlay;
  return entry.document ?? (lines && fenced(lines.join("\n")));
}

const isHeader = token => token.tags.has("Keyword") && headers.has(token.text);
const isDirective = token => token.text.startsWith("%") &&
  (token.tags.has("Keyword") || [...token.tags].some(tag => tag.startsWith("KW-")));

export function hasPendingGroupHeader(markdown) {
  if (markdown === undefined) return false;
  try {
    return reader().lexDocument(markdown, "fixture.md").tokens?.some(isHeader) === true;
  } catch (error) {
    if (error.kind !== "grammar") throw error;
    return false;
  }
}

function atDepthZero(tokens, start, end, text) {
  const result = [];
  let depth = 0;
  for (let i = start; i < end; i++) {
    const value = tokens[i].text;
    if (depth === 0 && value === text) result.push(i);
    if (opens.has(value)) depth++;
    if (closes.has(value)) depth--;
  }
  return result;
}

function expressionNames(tokens) {
  const result = new Set(tokens.filter((token, i) => token.tags.has("Capture") &&
    [":", "↦"].includes(tokens[i + 1]?.text)).map(token => token.text));
  result.add("$");
  return result;
}

function groupReads(tokens, names, labels) {
  const local = expressionNames(tokens);
  return tokens.some((token, index) => token.tags.has("Capture") && !local.has(token.text) &&
    (labels.has(token.text) || (!names.has(token.text) && tokens[index + 1]?.text === "." &&
      ["any", "all"].includes(tokens[index + 2]?.text))));
}

function replaceLabelTests(tokens, start, end, labels, slice) {
  let source = "";
  let current = start;
  for (let i = start; i + 4 < end; i++) {
    if (!labels.has(tokens[i].text) || tokens[i + 1].text !== "." ||
        tokens[i + 2].text !== "any" || tokens[i + 3].text !== "(" || tokens[i + 4].text !== ")") continue;
    source += slice(current, i) + "(0 = 0) ";
    current = i + 5;
    i += 4;
  }
  return source + slice(current, end);
}

function skipHeader(tokens, index, end) {
  if (tokens[index].text === "%try") return index + 1;
  let next = index + 1;
  if (next < end && tokens[next].tags.has("Capture")) next++;
  if (tokens[next]?.text === ":") next++;
  return next;
}

export function groupDocuments(markdown, document, compiler = reader()) {
  const { text, tokens } = compiler.lexDocument(markdown, document);
  const firstHeader = tokens?.findIndex(isHeader) ?? -1;
  if (firstHeader < 0) return null;

  const source = [...text];
  const offset = index => tokens[index]?.source[0] ?? source.length;
  const slice = (start, end) => source.slice(offset(start), offset(end)).join("");
  const declarations = tokens.flatMap((token, index) =>
    isDirective(token) && !clauses.has(token.text) && !isHeader(token) ? [index] : []);
  const used = new Set(tokens.map(token => token.value));
  let serial = 0;
  const helperName = () => {
    let name;
    do { name = `plain-group-${++serial}`; } while (used.has(name));
    return name;
  };
  let plain = source.slice(0, offset(declarations[0])).join("");
  let grouped = markdown;
  let observedHeader;
  const tiers = [];

  for (let d = 0; d < declarations.length; d++) {
    const start = declarations[d];
    const end = declarations[d + 1] ?? tokens.length;
    const markers = tokens.slice(start + 1, end).flatMap((token, index) =>
      isHeader(token) || (isDirective(token) && clauses.has(token.text)) ? [start + 1 + index] : []);
    const group = markers.find(index => isHeader(tokens[index]));
    if (group === undefined || !rules.has(tokens[start].text)) {
      plain += slice(start, end);
      continue;
    }

    const firstClause = markers[0];
    if (group === firstHeader) {
      observedHeader = offset(firstClause);
      if (firstClause < group) {
        // The legacy syntax cannot read a rule clause before the first bar.
        // Move only these clauses in the header probe. The twin checks them.
        grouped = fenced(source.slice(0, observedHeader).join("") + slice(group, end) + "\n" +
          slice(firstClause, group) + "\n" + source.slice(offset(end)).join(""));
      }
    }

    const labels = new Set(markers.filter(index => tokens[index].text === "%group" &&
      tokens[index + 1]?.tags.has("Capture")).map(index => tokens[index + 1].text));
    const parts = [];
    const names = expressionNames(tokens.slice(start, end));
    let part;
    const shared = [];
    const trailing = [];
    const head = replaceLabelTests(tokens, start, firstClause, labels, slice);
    for (const [n, index] of markers.entries()) {
      const next = markers[n + 1] ?? end;
      if (isHeader(tokens[index])) {
        const body = skipHeader(tokens, index, next);
        part = { body: replaceLabelTests(tokens, body, next, labels, slice), conditions: [] };
        parts.push(part);
        if (tokens[index].text === "%try") {
          tiers.push({ rule: tokens[start + 1].value, unit: parts.length - 1,
            bars: atDepthZero(tokens, body, next, "|").length });
        }
      } else if (tokens[index].text === "%conditions") {
        const commas = atDepthZero(tokens, index + 1, next, ",");
        // A leading comma is legal. Preserve malformed empty operands elsewhere.
        const starts = [index + 1, ...commas.map(i => i + 1)];
        const ends = [...commas, next];
        for (let i = 0; i < starts.length; i++) {
          if (i === 0 && starts[i] === ends[i] && commas.length) continue;
          if (!groupReads(tokens.slice(starts[i], ends[i]), names, labels)) {
            (index < group ? shared : part.conditions).push(slice(starts[i], ends[i]).trim());
          }
        }
      } else {
        trailing.push(replaceLabelTests(tokens, index, next, labels, slice));
      }
    }

    const bodies = parts.filter(part => part.body.trim());
    const local = [];
    plain += head;
    for (const part of bodies) {
      if (bodies.length === 1) {
        plain += "\n" + part.body;
        shared.push(...part.conditions);
      } else if (part.conditions.length) {
        const name = helperName();
        plain += `\n  | ${name}\n`;
        local.push(`%rule ${name}\n${part.body}\n%conditions ${part.conditions.join("\n  , ")}`);
      } else {
        plain += "\n" + part.body;
      }
    }
    if (!bodies.length) plain += "\n  | ε\n";
    if (shared.length) plain += "\n%conditions " + shared.join("\n  , ") + "\n";
    plain += "\n" + trailing.join("\n") + "\n" + local.join("\n") + "\n";
  }
  if (observedHeader === undefined) return null;
  return { grouped, plain: fenced(plain), observedHeader, tiers };
}

function attempt(read, markdown, document) {
  try { return { value: read(markdown, document) }; }
  catch (error) {
    if (error.kind !== "grammar") throw error;
    return { error };
  }
}

function headerDiagnostic(probe, document, compiler) {
  const { tokens, positions } = compiler.lexDocument(probe.grouped, document);
  const index = tokens?.findIndex(isHeader) ?? -1;
  if (index < 0 || tokens[index].source[0] !== probe.observedHeader) return null;
  const error = attempt(compiler.compileDocument, probe.grouped, document).error;
  const at = positions[probe.observedHeader];
  return error?.where?.stage === "syntax" && error.where.document === document &&
    error.where.line === at[0] && error.where.column === at[1] &&
    error.description.startsWith(`the syntax stage could not continue at token ${index}; expected `)
    ? error : null;
}

function sameHeaderDiagnostic(actual, expected) {
  return actual?.kind === "grammar" && expected &&
    actual.description === expected.description && isDeepStrictEqual(actual.where, expected.where);
}

export function checkPendingGroup(markdown, document, {
  compiler = reader(), read = compiler.compileDocument, plainError,
} = {}) {
  const documents = groupDocuments(markdown, document, compiler);
  assert.ok(documents, "no group or try header owned by a rule");
  const expected = headerDiagnostic(documents, document, compiler);
  assert.ok(expected, "the legacy reader did not reject the first header");
  if (read !== compiler.compileDocument) {
    assert.throws(() => read(documents.grouped, document), error => sameHeaderDiagnostic(error, expected),
      "the grouped probe must fail with the reader's first-header diagnostic");
  }

  const twin = attempt(read, documents.plain, document);
  if (!plainError) {
    assert.ok(!twin.error, `plain twin must load: ${twin.error?.message}`);
  } else {
    assert.equal(twin.error?.kind, "grammar", "the plain twin must fail during load");
    assert.equal(twin.error.description, plainError.cause);
    const where = twin.error.where;
    assert.deepEqual([where?.document, where?.line, where?.column, where?.stage],
      [document, plainError.at.line, plainError.at.column, plainError.stage]);
  }
}
