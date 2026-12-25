import {lineIndex,excerptAt} from "./source-lines.js";
/** @typedef {import("./source-lines.js").LineIndex} LineIndex */
import { openLists } from "./list-presence.js";
import {queryOf,queryReferences} from './query-forms.js';
import {erasureAudit} from './erasure-audit.js';
import {diagnosticAudit} from "./diagnostic-audit.js";
import { rankingAudit } from './ranking-audit.js';
import { templateAudit } from "./templates.js";
import { canonicalArgument, templateBodyText } from "./template-text.js";
import { ownConditions } from "./methods.js";
import { boundaryAtoms, BOUNDARY_METHODS } from "./boundary.js";
import { auditNotes50 } from "./format50/audit.js";
// Diagnostics for people: what went wrong with a text or a grammar, said in
// the grammar's own terms. The CLI and the playground print these; nothing
// here changes what a parse computes.

import { UnicodeTable } from "./unicode.js";
import { GencmuError } from "./errors.js";
import { ParseContext, recognize, expectedAt, writtenSymbol, omissionAllowed } from "./earley.js";
import { familyCalls, memberEdges, ownedOptionals } from "./close-families.js";
import { attachmentText, nodeBrackets, nodeTree } from "./output.js";
import { compareCodePoints, stringName } from "./tags.js";
import { emissionIndex, prepareClause, prepareConditions, keptIndexes, presentItems, simplifyFor, capturesUsed } from "./dom.js";
import { run } from "./trampoline.js";
import { countWork, hooks } from "./testing.js";
import { clauseChildren, expressionChildren, lateQueries } from "./clause-walk.js";

/**
 * @import { WitnessAction, Condition, Expr, ParseResult, ResultNode, Span, StageReport, TagSet, Term, Argument, Production } from "./types.js"
 * @import { Token } from "./tokens.js"
 * @import { Pipeline } from "./pipeline.js"
 * @import { TraceEvent } from "./earley.js"
 * @import { StitchedAlternative } from "./grammar.js"
 */

// Standalone formatting has no selected resource. A caller can supply its
// table, and traces retain the table of their loaded pipeline.
const diagnosticUnicode = new UnicodeTable("unicode 15.1.0\n");
/** @type {WeakMap<Trace, UnicodeTable>} */
const traceUnicode = new WeakMap();
/** @type {WeakMap<StageAudit, UnicodeTable>} */
const auditUnicode = new WeakMap();

// ---- Where in the text --------------------------------------------------

/**
 * The line of the text holding a source range, and a caret line under the
 * range: at least one caret, at the end of the line for an empty range.
 * @param {string} text
 * @param {Span} source code point range
 * @returns {{line: number, column: number, excerpt: string}}
 */
export function sourceExcerpt(text, source) {
  return excerptAt(lineIndex(text), source);
}

/**
 * @param {string} text
 * @returns {string}
 */
function quoted(text) {
  return JSON.stringify(text);
}

// ---- Errors -------------------------------------------------------------

/**
 * A result's error explained: for a rejection, the stage, the line with a
 * caret under the token the stage could not read, and what could have come
 * there, grouped by the rules that could have read it; for an ambiguous
 * text, its two readings; for a grammar error, where. Empty for a result
 * with no error.
 * @param {ParseResult} result
 * @returns {string}
 */
export function explainError(result) {
  const error = result.error;
  if (!error) return "";
  /** @type {LineIndex|null} */ let index=null;
  /** @param {Span} source */
  const excerpt=source=>excerptAt(index??(index=lineIndex(result.text)),source);
  const lines = [];
  if (error.kind === "rejected") {
    const report = result.stages.find((stage) => stage.name === error.stage);
    const tokens = (report && report.input) || [];
    const at = error.token === undefined ? tokens.length : error.token;
    const what = at < tokens.length ? `at ${quoted(tokens[at].text)}` : "at the end of the text";
    lines.push(`The ${error.stage} stage cannot read the text ${what}:`);
    if (error.source) lines.push(excerpt(error.source).excerpt);
    const byRule = new Map();
    for (const expectation of error.expected || []) {
      for (const rule of expectation.rules) {
        if (!byRule.has(rule)) byRule.set(rule, []);
        byRule.get(rule).push(expectation.terminal);
      }
    }
    if (byRule.size === 0) lines.push("Nothing could have continued there.");
    else {
      lines.push("What could have come there, by the rule that would have read it:");
      for (const rule of [...byRule.keys()].sort(compareCodePoints)) lines.push(`  ${rule}: ${byRule.get(rule).join(", ")}`);
    }
  } else if (error.kind === "ambiguous" && error.reason === "tie") {
    // A tie is explained where its two readings first differ.
    const report = result.stages.find((stage) => stage.name === error.stage);
    if (report) lines.push(tieExplanations({ text: result.text, stages: [report] },excerpt));
    else lines.push(`The ${error.stage} stage's text is ambiguous: it has two best readings, a tie.`);
  } else if (error.kind === "ambiguous") {
    const report = result.stages.find((stage) => stage.name === error.stage);
    const tokens = (report && report.input) || [];
    lines.push(`The ${error.stage} stage's text is ambiguous even with every elided terminator written out,`);
    lines.push("so the ambiguity is not about terminators (elision-only). Two readings:");
    for (const reading of error.readings || []) lines.push("  " + nodeBrackets(reading, tokens, { showElided: true }));
    // Two readings can show the same brackets, so the witness says where
    // they first differ (engine §7.10).
    if (error.witness) {
      lines.push("They first differ where:");
      lines.push(`  the first reading ${describeAction(error.witness[0], tokens)}`);
      lines.push(`  the second reading ${describeAction(error.witness[1], tokens)}`);
    }
  } else if (error.kind === "reported") {
    // The ordered named diagnostics below explain this envelope.
  } else if (error.kind === "feature-conflict") {
    lines.push(error.message);
  } else {
    const location = [error.document, error.line, error.column].filter(part => part !== undefined).join(":");
    const where = location ? `${location}: ` : "";
    lines.push(`A grammar error${error.stage ? ` in the ${error.stage} stage` : ""}: ${where}${error.message}`);
  }
  const owners=error.errors?.length?attachmentDiagnosticOwners(result):new Map();
  for(const diagnostic of error.errors??[]) {
    lines.push(`Error ${diagnostic.code} in the ${diagnostic.stage} stage, rule ${diagnostic.rule}: ${diagnostic.message}`);
    if(owners.has(diagnostic))lines.push(/** @type {string} */(owners.get(diagnostic)));
    lines.push(excerpt(diagnostic.source).excerpt);
    if(diagnostic.rejection) {
      const evidence=diagnostic.rejection;
      lines.push(`The competing readings reach token ${evidence.token}, line ${evidence.line}, column ${evidence.column}:`);
      lines.push(excerpt(evidence.source).excerpt);
      for(const expectation of evidence.expected)lines.push(`  ${expectation.terminal}: ${expectation.rules.join(', ')}`);
      if(!evidence.expected.length)lines.push('No terminal can continue those readings.');
    }
  }
  return lines.join("\n");
}

// ---- Ties ----------------------------------------------------------------

/**
 * @param {WitnessAction} action
 * @param {Token[]} tokens
 * @returns {string}
 */
function describeAction(action, tokens) {
  if (action.kind === "read") return `reads ${quoted(tokens[action.token] ? tokens[action.token].text : "")} as ${action.terminal}`;
  if (action.kind === "elided") return `reads the ${action.terminal} written back at position ${action.at}`;
  const rule = action.helper ? `part of ${action.rule}` : action.rule;
  return `closes ${rule} over tokens ${action.span[0]} to ${action.span[1]}`;
}

/**
 * Two blocks of text side by side.
 * @param {string} left
 * @param {string} right
 * @param {string} leftTitle
 * @param {string} rightTitle
 * @returns {string}
 */
export function sideBySide(left, right, leftTitle, rightTitle) {
  const a = [leftTitle, ...linesOf(left)];
  const b = [rightTitle, ...linesOf(right)];
  // Each line's width, and the widest, in a loop: a long tree has more
  // lines than a call takes arguments. Each code point counts as it is
  // read.
  /** @type {number[]} */
  const widths = [];
  let width = 0;
  for (const line of a) {
    let length = 0;
    for (const _ of line) {
      if (hooks.work) countWork(hooks.work, "text");
      length++;
    }
    widths.push(length);
    width = Math.max(width, length);
  }
  width += 3;
  const out = [];
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    if (hooks.work) countWork(hooks.work, "text");
    let line = a[index] || "";
    // Each space of the padding counts as it is added.
    for (let column = index < a.length ? widths[index] : 0; column < width; column++) {
      if (hooks.work) countWork(hooks.work, "text");
      line += " ";
    }
    out.push(line + (b[index] || ""));
  }
  // Each line trimmed from its end, as trimEnd would. A trim by /\s+$/
  // tries each space of a long inner run in turn. Each character that the
  // trim reads counts before it is read.
  return out.map((line) => {
    let end = line.length;
    for (;;) {
      if (hooks.work) countWork(hooks.work, "text");
      if (end === 0 || !/\s/.test(line[end - 1])) break;
      end--;
    }
    return line.slice(0, end);
  }).join("\n");
}

/**
 * The lines of a text, split at each line feed, as text.split("\n") gives
 * them. Each character counts as it is read.
 * @param {string} text
 * @returns {string[]}
 */
function linesOf(text) {
  const lines = [];
  let start = 0;
  for (let index = 0; index < text.length; index++) {
    if (hooks.work) countWork(hooks.work, "text");
    if (text[index] !== "\n") continue;
    lines.push(text.slice(start, index));
    start = index + 1;
  }
  lines.push(text.slice(start));
  return lines;
}

/**
 * The tie of a result explained: where its two readings first differ, both
 * readings as brackets, and both trees side by side. A tie ends the run, so
 * at most one stage has one. Empty when no stage ties.
 * @param {{text: string, stages: StageReport[]}} result
 * @returns {string}
 */
export function explainTies(result) {
  /** @type {LineIndex|null} */ let index=null;
  return tieExplanations(result,source=>excerptAt(index??(index=lineIndex(result.text)),source));
}

/** @param {{text:string,stages:StageReport[]}} result @param {(source:Span)=>ReturnType<typeof excerptAt>} excerpt */
function tieExplanations(result,excerpt) {
  const blocks = [];
  for (const stage of result.stages) {
    if (stage.verdict !== "tie" || !stage.witness) continue;
    const tokens = stage.input || [];
    const [first, second] = stage.witness;
    // A tie in a stage has no written-back terminator, so its actions are
    // reads and closes.
    const at = first.kind === "read" ? first.token : first.kind === "close" ? first.span[1] : 0;
    const lines = [`The ${stage.name} stage is ambiguous: its grammar reads the text in two ways, and no rule ranks one above the other.`,
      "They first differ here:"];
    if (tokens.length) {
      const token = tokens[Math.min(at, tokens.length - 1)];
      /** @type {Span} */
      const source = at < tokens.length ? token.source : [token.source[1], token.source[1]];
      lines.push(excerpt(source).excerpt);
    }
    lines.push(`  the first reading ${describeAction(first, tokens)}`);
    lines.push(`  the second reading ${describeAction(second, tokens)}`);
    // The readings are in the stage's error (engine §6).
    const readings = stage.error && stage.error.readings;
    if (readings && readings.length === 2) {
      lines.push(`  first:  ${nodeBrackets(readings[0], tokens, { showElided: true })}`);
      lines.push(`  second: ${nodeBrackets(readings[1], tokens, { showElided: true })}`);
      lines.push("");
      lines.push(sideBySide(nodeTree(readings[0], tokens, result.text), nodeTree(readings[1], tokens, result.text), "first", "second"));
    }
    lines.push("The grammar must say which reading it means. Until it does, the text is an error.");
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

/**
 * Each warning's code and evaluated message, with its source excerpt.
 * @param {ParseResult} result
 * @returns {string}
 */
export function explainWarnings(result) {
  const warnings = result.warnings || [];
  if(!warnings.length)return "";
  const lines = warnings.length ? lineIndex(result.text) : null;
  const owners=attachmentDiagnosticOwners(result);
  return warnings.map((warning) => [
    `Warning ${warning.code} in the ${warning.stage} stage, rule ${warning.rule}: ${warning.message}`,
    ...(owners.has(warning)?[owners.get(warning)]:[]),
    excerptAt(/** @type {LineIndex} */ (lines), warning.source).excerpt,
  ].join("\n")).join("\n\n");
}

/** Identify display copies once, without reporting a carrier copy again.
 * @param {ParseResult} result @returns {Map<import('./types.js').ParseWarning,string>} */
function attachmentDiagnosticOwners(result) {
  const owners=new Map();
  for(const stage of result.stages??[]) {
    const pending=(stage.output??[]).map((token,index)=>({token,path:`token ${index}`,attached:false}));
    while(pending.length) {
      const {token,path,attached}=/** @type {NonNullable<ReturnType<typeof pending.pop>>} */(pending.pop());
      if(attached)for(const diagnostic of [...token.errors??[],...token.warnings??[]])owners.set(diagnostic,`Display owner: ${path} in the ${stage.name} stage.`);
      for(const side of /** @type {const} */(['before','after']))for(let index=token[side].length-1;index>=0;index--)pending.push({token:/** @type {Token} */(token[side][index]),path:`${side} attachment ${index} of ${path}`,attached:true});
    }
  }
  return owners;
}

// ---- Tokens --------------------------------------------------------------

/**
 * @param {TagSet} tags
 * @returns {string}
 */
function tagList(tags) {
  return [...tags].sort(compareCodePoints).join(" ");
}

/**
 * The tokens each stage handed on, or one stage's, as a table.
 * @param {ParseResult} result
 * @param {string} [stageName]
 * @returns {string}
 */
export function tokenTable(result, stageName) {
  const blocks = [];
  for (const stage of result.stages) {
    if (stageName && stage.name !== stageName) continue;
    if (!stage.output) {
      blocks.push(`${stage.name}: no tokens (${stage.error ? stage.error.kind : "not run"})`);
      continue;
    }
    const rows = stage.output.map((token, index) => [String(index), quoted(token.text), quoted(token.value || ""), quoted(token.image),
      `${token.span[0]}-${token.span[1]}`, `${token.source[0]}-${token.source[1]}`, tagList(token.tags) + (token.insertedBy ? `  (inserted by ${token.insertedBy})` : "") +
        (attachmentText(token) ? `  (attached: ${attachmentText(token)})` : "")]);
    const header = ["#", "text", "value", "image", "span", "source", "tags"];
    // The widest cell of each column, in a loop: a stage can hand on more
    // tokens than a call takes arguments.
    const widths = header.map((title) => [...title].length);
    for (const row of rows) row.forEach((cell, column) => { widths[column] = Math.max(widths[column], [...cell].length); });
    /** @type {(row: string[]) => string} */
    const format = (row) => row.map((cell, column) => (column === row.length - 1 ? cell : cell + " ".repeat(widths[column] - [...cell].length))).join("  ");
    blocks.push([`${stage.name}: ${stage.output.length} tokens, ${stage.verdict}`, format(header), ...rows.map(format)].join("\n"));
  }
  return blocks.join("\n\n");
}

// ---- The notation, printed back ------------------------------------------

/**
 * @param {Argument} term
 * @param {UnicodeTable} [unicode]
 * @returns {string}
 */
export function formatTerm(term, unicode = diagnosticUnicode) {
  return formatNotation({ term }, unicode);
}

/**
 * @param {Condition} condition
 * @param {UnicodeTable} [unicode]
 * @returns {string}
 */
export function formatCondition(condition, unicode = diagnosticUnicode) {
  return formatNotation({ condition }, unicode);
}

/**
 * A term or a condition, as formatNotation reads it.
 * @typedef {{term: Argument} | {condition: Condition}} Notation
 */

/**
 * A term or condition printed back, with an explicit stack: a caller can
 * hand in one nested deeper than the call stack allows, since only a
 * document's DOM is held to DOM_MAX_DEPTH.
 * @param {Notation} root
 * @param {UnicodeTable} unicode
 * @returns {string}
 */
function formatNotation(root, unicode) {
  /** @type {{shape: {parts: Notation[], combine: (texts: string[]) => string}, next: number, texts: string[]}[]} */
  const frames = [{ shape: notationShape(root, unicode), next: 0, texts: [] }];
  for (;;) {
    const frame = frames[frames.length - 1];
    if (frame.next < frame.shape.parts.length) {
      frames.push({ shape: notationShape(frame.shape.parts[frame.next++], unicode), next: 0, texts: [] });
      continue;
    }
    frames.pop();
    const text = frame.shape.combine(frame.texts);
    if (frames.length === 0) return text;
    frames[frames.length - 1].texts.push(text);
  }
}

/**
 * The parts of a term or condition, and how their texts make its own, in
 * the order in which the parts are written.
 * @param {Notation} notation
 * @param {UnicodeTable} unicode
 * @returns {{parts: Notation[], combine: (texts: string[]) => string}}
 */
function notationShape(notation, unicode) {
  /** @type {(text: string) => {parts: Notation[], combine: () => string}} */
  const leaf = (text) => ({ parts: [], combine: () => text });
  /** @type {(item: Argument) => Notation} */
  const asTerm = (item) => ({ term: item });
  /** @type {(item: Condition) => Notation} */
  const asCondition = (item) => ({ condition: item });
  if ("condition" in notation) {
    const condition = notation.condition;
    if ("any" in condition) return { parts: condition.any.map(asCondition), combine: (texts) => texts.join(" ∨ ") };
    if ("all" in condition) {
      const items = condition.all;
      return { parts: items.map(asCondition), combine: (texts) => texts.map((text, index) => ("any" in items[index] ? `(${text})` : text)).join(" ∧ ") };
    }
    if ("not" in condition) return { parts: [asCondition(condition.not)], combine: ([inner]) => `¬(${inner})` };
    if ("captured" in condition) return leaf(`$${condition.captured}`);
    if ("listed" in condition) return leaf(`$${/** @type {any} */ (condition).listed}`);
    if ("if" in condition) return { parts: [asCondition(condition.if), asCondition(/** @type {Condition} */ (condition.then))], combine: ([left, right]) => `(${left} ⟹ ${right})` };
    if ("method" in condition) return notationShape({ term: condition }, unicode);
    if ("nonempty" in condition) return { parts: [asTerm((/** @type {any} */ (condition)).nonempty)], combine: ([inner]) => inner };
    return { parts: [asTerm(condition.left), asTerm(condition.right)], combine: ([left, right]) => `${left} ${condition.op} ${right}` };
  }
  const term = notation.term;
  if ("body" in term) return leaf(templateBodyText(term.body,unicode));
  if ("rule" in term) return leaf(term.rule);
  if ("classifier" in term) return leaf(term.classifier);
  if ("string" in term) return leaf(stringName(term.string, unicode));
  if ("pattern" in term) return leaf(canonicalArgument(term, unicode));
  // Stored tags use their written names.
  if ("tag" in term) return leaf(term.tag);
  if ("emptySet" in term) return leaf("∅");
  if ("const" in term) return leaf(`$${term.const}`);
  /** @type {(item: Term, text: string) => string} */
  const grouped = (item, text) => ("union" in item || "difference" in item ? `(${text})` : text);
  if ("union" in term) {
    const items = term.union;
    return { parts: items.map(asTerm), combine: (texts) => texts.map((text, index) => (index > 0 && "difference" in items[index] ? grouped(items[index], text) : text)).join(" ∪ ") };
  }
  if ("difference" in term) {
    const [, right] = term.difference;
    return { parts: term.difference.map(asTerm), combine: ([first, second]) => `${first} ∖ ${grouped(right, second)}` };
  }
  if ("intersection" in term) {
    const items = term.intersection;
    return { parts: items.map(asTerm), combine: (texts) => texts.map((text, index) => grouped(items[index], text)).join(" ∩ ") };
  }
  if ("method" in term) return { parts: [asTerm(term.receiver), ...term.args.map(asTerm)], combine: ([receiver, ...args]) => `${["union", "difference", "intersection", "concat"].some(key => key in term.receiver) ? `(${receiver})` : receiver}.${term.method}${args.length ? `(${args.join(["followed-by","preceded-by"].includes(term.method) ? " | " : ", ")})` : ""}` };
  if ("concat" in term) return {parts: term.concat.map(asTerm), combine: texts => texts.join(" ++ ")};
  if ("if" in term) return { parts: [asCondition(term.if), asTerm(term.then)], combine: ([guard, value]) => `(${guard} ⟹ ${value})` };
  if ("terminal" in term) return leaf(term.terminal);
  if ("integer" in term) return leaf(term.integer);
  if ("param" in term) return leaf(`@${term.param}`);
  if ("call" in term) return leaf(canonicalArgument(term, unicode));
  return leaf(`$${term.capture}`);
}

/**
 * A production with a dot, its captures shown, a helper as the rule it
 * belongs to.
 * @param {Production} production
 * @param {number} dot
 * @returns {string}
 */
export function formatItem(production, dot) {
  const symbols = production.rhs.map((symbol, index) => {
    const name = symbol.name.includes("·") ? `‹${symbol.name.split("·")[0]} part›` : writtenSymbol(symbol);
    const slot = production.captureAt[index];
    if (hooks.work) countWork(hooks.work, "captureLookups");
    const capture = slot >= 0 && !production.captures[slot].name.startsWith("\u0000") ? production.captures[slot] : undefined;
    return capture ? `$${capture.name}:${name}` : name;
  });
  symbols.splice(dot, 0, "•");
  const lhs = production.helper ? `‹${production.owner} part›` : production.lhs;
  return `${lhs} ≔ ${symbols.join(" ")}`;
}

// ---- Audit ---------------------------------------------------------------

/**
 * The rules an expression refers to. Each node counts before it is read,
 * so that a walk of an expression for each of its parts fails its budget.
 * @param {Expr} expr
 * @param {Set<string>} into
 */
function referencedRules(expr, into) {
  const stack = [expr];
  for (let current = stack.pop(); current !== undefined; current = stack.pop()) {
    if (hooks.work) countWork(hooks.work, "clauses");
    if ("ref" in current) into.add(current.ref);
    for (const item of expressionChildren(current)) stack.push(item);
  }
}

/** @typedef {{step:number,pattern:string,status?:"impossible"}} RankingStepReport */
/** @typedef {import("./grammar.js").RuleChange & {step:number}} CountedRuleChange */

/**
 * @typedef {object} StageAudit
 * @property {any[]} templates
 * @property {any[]} instances
 * @property {string} name
 * @property {string} resolution
 * @property {any[]} [diagnosticNotes]
 * @property {any[]} boundaryNotes
 * @property {FamilyAudit[]} families close families in first-call order
 * @property {import("./splice.js").StageChange[]} stageChanges
 * @property {number} rules
 * @property {string[]} unreachable rules no derivation of `text` can reach
 * @property {import("./grammar.js").RuleChange[]} changes
 * @property {ReturnType<typeof erasureAudit>} erasures conservative kinds of every written erased alternative
 * @property {{rule: string, document: string}[]} idleErasures erased definitions with no possible semantic effect
 * @property {Membership[]} memberships every membership of a key in a class
 *   that an entry of a classifier adds or removes, in the order of the
 *   first entry that touches it
 * @property {RankingStepReport[]} keySteps
 * @property {CountedRuleChange[]} countedChanges
 */

/** @typedef {{terminal:string, owner:string, document:string, line:number, column:number}} PermittedOptional */
/** @typedef {{kind:"empty"} | ({kind:"never-omitted"} & PermittedOptional) | {kind:"inert-member"|"unnamed-member", rule:string}} FamilyNote */
/**
 * @typedef {object} FamilyAudit
 * @property {string} family
 * @property {{rule:string, document:string, line:number, column:number}[]} calls
 * @property {string[]} members
 * @property {PermittedOptional[]} permitted
 * @property {FamilyNote[]} notes
 */

/** @param {import("./grammar.js").Grammar} grammar @returns {FamilyAudit[]} */
function auditFamilies(grammar) {
  if (grammar.families.size === 0) return [];
  /** @type {Map<string,FamilyAudit>} */
  const reports = new Map();
  for (const {rule, alternative, node} of familyCalls(grammar.rules)) {
    const family = node.args[0].rule;
    let report = reports.get(family);
    if (!report) {
      report = {family, calls:[], members:[.../** @type {Set<string>} */ (grammar.families.get(family))], permitted:[], notes:[]};
      reports.set(family, report);
    }
    const {document, at} = alternative;
    if (!report.calls.some(call => call.rule === rule && call.document === document && call.line === at.line && call.column === at.column)) {
      report.calls.push({rule, document, line:at.line ?? 0, column:at.column ?? 0});
    }
  }
  // Body references, whatever their tests or conditions, decide whether
  // a rule outside a family names a member. Clause names do not count.
  const references = new Map([...grammar.rules].map(([name, rule]) => {
    const names = new Set();
    for (const alternative of rule.alternatives) referencedRules(alternative.expr, names);
    return [name, names];
  }));
  for (const report of reports.values()) {
    for (const owner of report.members) {
      const rule = /** @type {import("./grammar.js").StitchedRule} */ (grammar.rules.get(owner));
      let owns = false, edges = false;
      for (const alternative of rule.alternatives) {
        edges ||= memberEdges(alternative.expr).length !== 0;
        for (const optional of ownedOptionals(alternative.expr)) {
          owns = true;
          let first = "seq" in optional.optional ? optional.optional.seq[0] : optional.optional;
          const test = "test" in first ? grammar.symbolTest(first, alternative.document, alternative.at) : null;
          while ("test" in first) first = first.expr;
          const terminal = /** @type {{ref:string}} */ (first).ref;
          const permitted = {terminal, owner, document:alternative.document, line:alternative.at.line ?? 0, column:alternative.at.column ?? 0};
          report.permitted.push(permitted);
          if (!omissionAllowed({elided:terminal, elidedTest:test})) report.notes.push({kind:"never-omitted", ...permitted});
        }
      }
      if (owner !== report.family && !owns && !edges) report.notes.push({kind:"inert-member", rule:owner});
    }
    if (!report.permitted.length) report.notes.unshift({kind:"empty"});
    const members = new Set(report.members), namedOutside = new Set();
    for (const [name, names] of references) if (!members.has(name)) for (const reference of names) namedOutside.add(reference);
    for (const member of report.members) {
      if (member !== report.family && !namedOutside.has(member)) {
        report.notes.push({kind:"unnamed-member", rule:member});
      }
    }
  }
  return [...reports.values()];
}

/**
 * Where the entries of a classifier add and remove one membership of a key
 * in a class, whatever the features (engine §2).
 * @typedef {object} Membership
 * @property {string} classifier
 * @property {string} key
 * @property {string} class
 * @property {{op: "∈" | "∉", gates: string, document: string, line: number, column: number}[]} changes
 *   each entry that adds (`∈`) or removes (`∉`) it, in stitching order, with
 *   its gates as written
 */

/**
 * A structural index of captures, without expanding choices or optionals.
 * Each node's interval identifies its capture declarations. The loader
 * checks private ownership and readiness (engine §2.1).
 * @param {StitchedAlternative} alternative
 * @param {CaptureScopes} scopes
 * @returns {CaptureStructure}
 */
function scopesFor(alternative, scopes) {
  let structure = scopes.get(alternative);
  if (structure) return structure;
  /** @type {Map<string, number[]>} */
  const names = new Map([["", [-1]]]);
  let next = 0;
  /** @type {(expr: Expr) => Generator<any, CapturePart, any>} */
  const visit = function* (expr) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    /** @type {CapturePart} */
    const part = { expr, from: next, to: next, children: [] };
    if ("capture" in expr) {
      const positions = names.get(expr.capture);
      if (positions) positions.push(next);
      else names.set(expr.capture, [next]);
      next++;
    } else {
      for (const child of expressionChildren(expr)) part.children.push(yield visit(child));
    }
    part.to = next;
    return part;
  };
  structure = { root: run(visit(alternative.expr)), names };
  scopes.set(alternative, structure);
  return structure;
}

/** @typedef {{expr: Expr, from: number, to: number, children: CapturePart[]}} CapturePart */
/** @typedef {{root: CapturePart, names: Map<string, number[]>}} CaptureStructure */
/** @typedef {WeakMap<StitchedAlternative, CaptureStructure>} CaptureScopes */

/**
 * The feasible presence patterns projected onto one clause's captures.
 * Unmentioned captures never become bits. Declaration intervals let the
 * walk skip unrelated subtrees, including independent optional captures.
 * @param {CaptureStructure} structure
 * @param {Set<string>} names
 * @returns {{bits: Map<string, bigint>, patterns: Set<bigint>}}
 */
function projectedPresence(structure, names) {
  /** @type {Map<string, bigint>} */
  const bits = new Map();
  /** @type {{position: number, bit: bigint}[]} */
  const positions = [];
  for (const name of names) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (name === "" || !structure.names.has(name)) continue;
    const bit = 1n << BigInt(bits.size);
    bits.set(name, bit);
    for (const position of structure.names.get(name) ?? []) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      positions.push({ position, bit });
    }
  }
  positions.sort((left, right) => {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    return left.position - right.position;
  });
  /** @param {Set<bigint>} left @param {Set<bigint>} right */
  const product = (left, right) => {
    const joined = new Set();
    for (const a of left) for (const b of right) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      joined.add(a | b);
    }
    return joined;
  };
  /** @type {(part: CapturePart, entries: typeof positions) => Generator<any, Set<bigint>, any>} */
  const visit = function* (part, entries) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (!entries.length) return new Set([0n]);
    if ("capture" in part.expr) return new Set([entries[0].bit]);
    /** @type {Map<number, typeof positions>} */
    const requests = new Map();
    for (const entry of entries) {
      let low = 0, high = part.children.length;
      while (low < high) {
        if (hooks.work) countWork(hooks.work, "walkSteps");
        const middle = (low + high) >>> 1;
        if (part.children[middle].to <= entry.position) low = middle + 1;
        else high = middle;
      }
      let list = requests.get(low);
      if (!list) requests.set(low, list = []);
      list.push(entry);
    }
    const choice = "choice" in part.expr || "ranked" in part.expr;
    const subsequence = "and" in part.expr;
    let patterns = new Set(choice ? [] : [0n]);
    let emptyChild = requests.size < part.children.length;
    if (choice && emptyChild) patterns.add(0n);
    for (const [index, requested] of requests) {
      const child = yield visit(part.children[index], requested);
      if (choice) {
        for (const pattern of child) {
          if (hooks.work) countWork(hooks.work, "walkSteps");
          patterns.add(pattern);
        }
      } else {
        if (subsequence) {
          emptyChild ||= child.has(0n);
          child.add(0n);
        }
        patterns = product(patterns, child);
      }
    }
    // Flat braces select a nonempty subsequence. A zero projection still
    // exists when a selected item mentions none of the clause's captures.
    if (subsequence && !emptyChild) patterns.delete(0n);
    if ("optional" in part.expr) patterns.add(0n);
    return patterns;
  };
  return { bits, patterns: run(visit(structure.root, positions)) };
}

/**
 * Query targets left by the engine's own clause reducer, for each feasible
 * presence pattern. Conditions with missing value reads do not apply.
 * An emission tag applies only when its carrier is present.
 * @param {unknown} node
 * @param {CaptureStructure} structure
 * @param {Set<string>} into
 * @param {boolean} condition
 * @param {string | undefined} [carrier]
 */
function scopedRules(node, structure, into, condition, carrier) {
  const mentioned = new Set(carrier === undefined ? [] : [carrier]);
  const pending = [node];
  for (let current = pending.pop(); current !== undefined; current = pending.pop()) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    if (!current || typeof current !== "object") continue;
    const value = /** @type {Record<string, any>} */ (current);
    if (typeof value.capture === "string") mentioned.add(value.capture);
    if (typeof value.captured === "string") mentioned.add(value.captured);
    for (const child of clauseChildren(value)) pending.push(child);
  }
  const { bits, patterns } = projectedPresence(structure, mentioned);
  const prepared = prepareClause(node);
  for (const pattern of patterns) {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    const has = (/** @type {string} */ name) => name === "" || ((bits.get(name) ?? 0n) & pattern) !== 0n;
    if (carrier !== undefined && !has(carrier)) continue;
    const names = new Set([""]);
    for (const [name] of bits) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      if (has(name)) names.add(name);
    }
    // The test of a list of format 50 can hold and can fail on one pattern.
    const reduced = simplifyFor(prepared, openLists(has), names);
    if (condition && !capturesUsed(reduced).every(has)) continue;
    const remaining = [reduced];
    for (let current = remaining.pop(); current !== undefined; current = remaining.pop()) {
      if (hooks.work) countWork(hooks.work, "walkSteps");
      if (!current || typeof current !== "object") continue;
      const value = /** @type {Record<string, any>} */ (current);
      if (typeof value.rule === "string") into.add(value.rule);
      if(value.method==="parse")for(const name of queryReferences(value.args[0].body))into.add(name);
      for (const child of clauseChildren(value)) remaining.push(child);
    }
  }
}

/**
 * Whether a shared clause names any query target, indexed once. Literal
 * tag terms and value-only conditions need no capture-scope analysis.
 * @param {unknown} node
 * @param {WeakMap<object, boolean>} known
 * @returns {boolean}
 */
function hasRuleQuery(node, known) {
  if (!node || typeof node !== "object") return false;
  const old = known.get(node);
  if (old !== undefined) return old;
  /** @param {object} value */
  const frame = (value) => {
    if (hooks.work) countWork(hooks.work, "walkSteps");
    return { value, children: clauseChildren(value), next: 0, found: typeof /** @type {Record<string, unknown>} */ (value).rule === "string" || /** @type {any} */(value).method === "parse" };
  };
  const pending = [frame(node)];
  while (pending.length) {
    const part = pending[pending.length - 1];
    if (!part.found && part.next < part.children.length) {
      const child = part.children[part.next++];
      if (!child || typeof child !== "object") continue;
      const cached = known.get(child);
      if (cached !== undefined) part.found ||= cached;
      else pending.push(frame(child));
    } else {
      known.set(part.value, part.found);
      pending.pop();
      if (!pending.length) return part.found;
      pending[pending.length - 1].found ||= part.found;
    }
  }
  return false;
}

/**
 * Whether an alternative's emission lists an item, less those naming
 * captures it lacks, as effectiveItems would. Each of its own captures is
 * looked up in the index of the items by carrier, which is built once for
 * every alternative that shares the emission, not scanned for each.
 * @param {StitchedAlternative} alternative
 * @param {CaptureScopes} scopes
 * @returns {boolean}
 */
function emitsAny(alternative, scopes) {
  const index = emissionIndex(alternative.clauses.emit ? alternative.clauses.emit.items : []);
  if (index.fixed.length > 0 || index.carriers.has("")) return true;
  for (const name of scopesFor(alternative, scopes).names.keys()) {
    if (name === "") continue;
    if (hooks.work) countWork(hooks.work, "closures");
    if (index.carriers.has(name)) return true;
  }
  return false;
}

/**
 * What a grammar author should know about a pipeline's grammars: per stage,
 * the rules nothing reaches, every rule a later document replaced or
 * extended, and `%erased` that changes nothing.
 * @param {Pipeline} pipeline
 * @returns {StageAudit[]}
 */
export function audit(pipeline) {
  return pipeline.stages.map((stage) => {
    // A stage of format 50 audits the grammar that it stitches, with the
    // notes of its own forms (format50/audit.js).
    const grammar = stage.grammar ?? /** @type {any} */ (stage).probe;
    const ranking=rankingAudit(grammar);
    const resolution = grammar.resolution;
    /** @type {CaptureScopes} */
    const scopes = new WeakMap();
    /** @type {WeakMap<object, boolean>} */
    const queries = new WeakMap();
    const reachable = new Set(["text"]);
    const pending = ["text"];
    for (let name = pending.pop(); name !== undefined; name = pending.pop()) {
      const rule = grammar.rules.get(name);
      if (!rule) continue;
      const found = new Set();
      for (const alternative of rule.alternatives) {
        referencedRules(alternative.expr, found);
        // Rules named in clauses count only where the clause applies to the
        // alternative (engine §3.6).
        const clauses = alternative.clauses;
        const conditions = ownConditions(clauses.conditions, alternative);
        for (const query of lateQueries(clauses)) for (const name of queryReferences(queryOf(query).args[0].body)) found.add(name);
        if ([alternative.tags, clauses.tags, conditions, clauses.emit?.items].some((part) => hasRuleQuery(part, queries))) {
          const structure = scopesFor(alternative, scopes);
          const has = (/** @type {string} */ name) => structure.names.has(name);
          for (const term of [alternative.tags, clauses.tags]) if (hasRuleQuery(term, queries)) scopedRules(term, structure, found, false);
          if (hasRuleQuery(conditions, queries)) {
            const prepared = prepareConditions(conditions);
            for (const index of keptIndexes(prepared.fixed, prepared.guards, has, structure.names)) {
              const part = prepared.parts[index];
              if (hasRuleQuery(part, queries)) scopedRules(part, structure, found, true);
            }
          }
          const items = clauses.emit?.items ?? [];
          if (hasRuleQuery(items, queries)) {
            for (const index of presentItems(items, has, structure.names)) if (hasRuleQuery(items[index], queries)) scopedRules(items[index].tags, structure, found, false, items[index].capture);
          }
        }
      }
      for (const next of found) {
        if (!reachable.has(next) && grammar.rules.has(next)) {
          reachable.add(next);
          pending.push(next);
        }
      }
    }
    const erasures=erasureAudit(grammar,alternative=>!!alternative.clauses.emit&&emitsAny(alternative,scopes));
    // Keep the earlier inert-erasure projection beside the complete list.
    const erasedDefinitions=new Map();
    for(const entry of erasures) {
      const clauses=grammar.rules.get(entry.rule)?.alternatives[entry.alternative].clauses;
      const prior=erasedDefinitions.get(clauses);
      if(prior)prior.inert&&=entry.kind==='inert';
      else erasedDefinitions.set(clauses,{rule:entry.rule,document:entry.document,inert:entry.kind==='inert'});
    }
    const idleErasures=[...erasedDefinitions.values()].filter(entry=>entry.inert).map(({rule,document})=>({rule,document}));
    // Where each membership of each classifier is added and removed.
    /** @type {Map<string, Membership>} */
    const memberships = new Map();
    for (const { path, classifier } of grammar.classifierItems) {
      for (const entry of classifier.entries) {
        const gates = entry.gates.map((gate) => `${gate.negated ? "¬" : ""}${gate.feature}?`).join(" ");
        for (const key of /** @type {string[]} */ (grammar.classifierKeys.get(entry))) {
          const id = JSON.stringify([classifier.name, key, entry.class]);
          let membership = memberships.get(id);
          if (!membership) memberships.set(id, (membership = { classifier: classifier.name, key, class: entry.class, changes: [] }));
          membership.changes.push({ op: entry.op, gates, document: path, line: entry.at[0], column: entry.at[1] });
        }
      }
    }
    const diagnosticNotes=diagnosticAudit(grammar);
    const report = {
      ...(diagnosticNotes.length?{diagnosticNotes}:{}),
      name: stage.name,
      stageChanges: (stage.stageChanges ?? []).slice(),
      resolution: resolution ? describeResolution(resolution) : "none",
      rules: grammar.rules.size,
      unreachable: [...grammar.rules.keys()].filter((name) => !reachable.has(name)).sort(compareCodePoints),
      changes: grammar.changes.slice(),
      ...ranking,
      erasures,
      idleErasures,
      memberships: [...memberships.values()],
      ...templateAudit(grammar),
      families: auditFamilies(grammar),
      boundaryNotes: auditBoundaries(grammar),
      .../** @type {any} */ (stage).probe ? { notes50: auditNotes50(stage) } : {},
    };
    auditUnicode.set(report, grammar.unicode);
    return report;
  });
}

/**
 * A stage's directive as written: its steps, then `elision-only` where the
 * stage declares it.
 * @param {import("./types.js").Resolution} resolution
 * @returns {string}
 */
function describeResolution(resolution) {
  const steps = resolution.steps.map((step) => `${step.step} ${formatTerm({pattern:step.pattern})}`);
  if (resolution.lean !== "none") steps.push(resolution.lean);
  return steps.join(", ") + (resolution.elisionOnly ? " elision-only" : "");
}

/**
 * An audit as text.
 * @param {StageAudit[]} stages
 * @returns {string}
 */
export function formatAudit(stages) {
  const blocks = [];
  for (const stage of stages) {
    const unicode = auditUnicode.get(stage) ?? diagnosticUnicode;
    const lines = [`${stage.name}: ${stage.rules} rules, ${stage.resolution}`];
    for (const change of stage.stageChanges) lines.push(`  stage ${change.kind} at ${change.document}:${change.line}:${change.column}`);
    for (const template of stage.templates) lines.push(`  template ${template.template}(${template.parameters.map((/** @type {string} */ parameter) => "@"+parameter).join(", ")}) at ${template.document}:${template.line}:${template.column}${template.notes.length ? ": "+template.notes.map((/** @type {any} */ note) => note.kind+(note.parameter ? " "+note.parameter : "")).join(", ") : ""}`);
    for (const instance of stage.instances) {
      lines.push(`  instance ${instance.name} from ${instance.template}(${instance.arguments.map((/** @type {any} */ argument) => canonicalArgument(argument, unicode)).join(", ")}), first call ${instance.firstCall.document}:${instance.firstCall.line}:${instance.firstCall.column}`);
      if (instance.binding) lines.push(`    binding: ${instance.binding.document}:${instance.binding.line}:${instance.binding.column}`);
      for (const event of instance.events) lines.push(`    ${event.scope} ${event.op}: ${event.document}:${event.line}:${event.column}`);
      for (const note of instance.notes) lines.push(`    ${note.kind}: ${note.instances.join(", ")}`);
    }
    if (stage.unreachable.length) lines.push(`  unreachable from text: ${stage.unreachable.join(", ")}`);
    for (const change of stage.changes) {
      lines.push(`  ${change.rule} ${change.kind} by ${change.document} (defined in ${change.previous})`);
    }
    for(const step of stage.keySteps??[]) if(step.status) lines.push(`  ranking step ${step.step+1}: ${step.status}`);
    for(const change of stage.countedChanges??[]) lines.push(`  counted rule ${change.rule}: ${change.kind}, step ${change.step+1}`);
    for (const note of stage.boundaryNotes) {
      if (note.kind === "query-rule") lines.push(`  boundary note: ${note.rule} is reached by ${note.query} in ${note.document}:${note.line}:${note.column}`);
      else {
        const surface = note.condition === null ? "emission tags" : `condition ${note.condition}`;
        const source = `${note.document}:${note.line}:${note.column}`;
        const atom = `$${note.receiver}.${note.method}(${note.targets.join(" | ")})`;
        lines.push(`  boundary note: target ${note.target} of ${atom} in ${note.rule} ${surface} at ${source} is built only by queries`);
      }
    }
    for (const note of /** @type {any} */ (stage).notes50 ?? []) {
      const place = `${note.document}:${note.line}:${note.column}`;
      if (note.kind === "class-reference") lines.push(`  class note: ${note.name} has no written supplying key in the stage, at ${place}`);
      else if (note.kind === "unreachable-target") lines.push(`  boundary note: target ${note.target} of ${note.rule} is unreachable from text and the query bodies, at ${place}`);
      else lines.push(`  clause note: a condition of ${note.rule} applies to no alternative, at ${place}`);
    }
    for (const note of stage.diagnosticNotes ?? []) {
      if (note.kind==="query-error") lines.push(`  diagnostic note: query target ${note.target} in ${note.rule} contains error productions. Witnesses exclude unerased own errors${note.filtered?" and carried errors outside erased parts":" but allow carried errors"}`);
      else if (note.kind==="unused-suppression") lines.push(`  diagnostic note: ${note.rule} cannot raise suppressed code ${note.code}`);
      else lines.push(`  diagnostic note: ${note.rule} has ${note.variants} guarded tag variants`);
    }
    for(const entry of stage.erasures??[])lines.push(`  ${entry.kind} erasure: ${entry.rule}, alternative ${entry.alternative+1}, at ${entry.document}:${entry.line}:${entry.column}${entry.effects.length?": "+entry.effects.join(", "):""}`);
    for (const family of stage.families) {
      lines.push(`  family ${family.family}, named by ${family.calls.map(call => `${call.rule} at ${call.document}:${call.line}:${call.column}`).join(", ")}: members ${family.members.join(", ")}`);
      for (const optional of family.permitted) lines.push(`    permits ${optional.terminal} of ${optional.owner} at ${optional.document}:${optional.line}:${optional.column}`);
      for (const note of family.notes) {
        if (note.kind === "empty") lines.push("    empty: queries equal without-elision");
        else if (note.kind === "never-omitted") lines.push(`    never-omitted: ${note.terminal} of ${note.owner} at ${note.document}:${note.line}:${note.column}`);
        else lines.push(`    ${note.kind}: ${note.rule}`);
      }
    }
    // A classifier: how many memberships its entries make, and each one that
    // a gate guards or that more than one entry touches, with every place
    // that adds or removes it.
    /** @type {Map<string, Membership[]>} */
    const byClassifier = new Map();
    for (const membership of stage.memberships) {
      let list = byClassifier.get(membership.classifier);
      if (!list) byClassifier.set(membership.classifier, (list = []));
      list.push(membership);
    }
    for (const [name, list] of byClassifier) {
      const keys = new Set(list.map((membership) => membership.key)).size;
      lines.push(`  classifier ${name}: ${list.length} memberships of ${keys} keys`);
      for (const membership of list) {
        if (membership.changes.length === 1 && membership.changes[0].gates === "") continue;
        const places = membership.changes.map((change) =>
          `${change.op === "∈" ? "added" : "removed"} ${change.gates ? `under ${change.gates} ` : ""}at ${change.document}:${change.line}:${change.column}`);
        lines.push(`    ${JSON.stringify(membership.key)} ${membership.class}: ${places.join(", ")}`);
      }
    }
    if (lines.length === 1) lines.push("  nothing to report");
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

// ---- Trace ---------------------------------------------------------------

/**
 * @typedef {object} Trace
 * @property {string} stage
 * @property {number} position the position between input tokens traced
 * @property {Token[]} tokens the stage's input
 * @property {TraceEvent[]} events
 * @property {{terminal: string, rules: string[]}[]} expected terminals items at the position could read
 */

/**
 * The parse failure that prevents a stage from being traced.
 * @param {Pipeline} pipeline
 * @param {import("./types.js").ParseResult} result
 * @param {string} name
 * @returns {string | null}
 */
export function traceProblem(pipeline, result, name) {
  const index = pipeline.stages.findIndex(stage => stage.name === name);
  if (index < 0) throw new GencmuError("usage", `no stage is named ${name}`);
  const report = result.stages[index];
  if (result.error && !report?.input) return `the ${name} stage is not reached: ${explainError(result)}`;
  if (report?.input && report.error && report.verdict === null && report.error.kind !== "rejected") {
    return `the ${name} stage failed: ${explainError(result)}`;
  }
  return null;
}

/**
 * What one stage's recognizer did at one position of its input: which items
 * it predicted, advanced and completed there, and which advances a
 * condition refused, with the condition. This is the tool for "why does my
 * grammar not accept this text here".
 * @param {Pipeline} pipeline
 * @param {string} text
 * @param {{stage: string, position: number, features?: Iterable<string>, withoutFeatures?: Iterable<string>, elisionOnly?: boolean | null}} options
 * @returns {Trace}
 */
export function trace(pipeline, text, options) {
  if (!Number.isInteger(options.position)) throw new GencmuError("usage", "a trace position must be a finite integer");
  const index = pipeline.stages.findIndex((stage) => stage.name === options.stage);
  if (index < 0) throw new GencmuError("usage", `no stage is named ${options.stage}`);
  // The parse the caller would get up to that stage, so that the traced
  // stage reads the same tokens under the same features, stage-local features
  // included.
  const run = pipeline.parse(text, { features: options.features, withoutFeatures: options.withoutFeatures, until: options.stage, elisionOnly: options.elisionOnly });
  const problem = traceProblem(pipeline, run, options.stage);
  if (problem) throw new GencmuError("usage", problem);
  const report = run.stages[index];
  const tokens = /** @type {Token[]} */ (report.input);
  const features = new Set(run.features);
  const stage = pipeline.stages[index];
  const lowered = stage.grammar.lower(features);
  const context = new ParseContext(lowered, tokens, [...text], pipeline.loader.unicode);
  const position = Math.max(0, Math.min(options.position, tokens.length));
  context.trace = { position, events: [], depth: 0 };
  const chart = recognize(context, "text", 0, tokens.length);
  const traced = { stage: stage.name, position, tokens, events: context.trace.events, expected: expectedAt(chart, position) };
  traceUnicode.set(traced, pipeline.loader.unicode);
  return traced;
}

/**
 * A trace as text.
 * @param {Trace} traced
 * @returns {string}
 */
export function formatTrace(traced) {
  const { tokens, position } = traced;
  const before = position > 0 ? quoted(tokens[position - 1].text) : "the start";
  const after = position < tokens.length ? quoted(tokens[position].text) : "the end";
  const lines = [`The ${traced.stage} stage at position ${position}, after ${before} and before ${after}:`];
  const order = ["completed", "advanced", "predicted", "dropped"];
  for (const kind of order) {
    // An optional's or a repetition's empty step is noise here.
    const events = traced.events.filter((event) => event.kind === kind &&
      !(kind === "completed" && event.production.helper && event.production.rhs.length === 0));
    if (!events.length) continue;
    lines.push(`${kind}:`);
    for (const event of events) {
      const item = formatItem(event.production, event.kind === "dropped" ? event.dot + 1 : event.dot);
      const span = event.kind === "dropped" ? "" : `  [${event.origin}..${position}]`;
      const refused = event.test !== undefined ? `\n      refused: the test of ${writtenSymbol(event.production.rhs[event.dot])} does not hold of what it spans`
        : event.condition ? `\n      refused: ${formatCondition(event.condition, traceUnicode.get(traced))}` : "";
      lines.push(`  ${item}${span}${refused}`);
    }
  }
  if (traced.expected.length) {
    lines.push("could read next:");
    for (const expectation of traced.expected) lines.push(`  ${expectation.terminal} (${expectation.rules.join(", ")})`);
  } else {
    lines.push("could read nothing next");
  }
  return lines.join("\n");
}

/** @param {any} grammar */
function auditBoundaries(grammar) {
  const {atoms,queries,text,all} = grammar.boundaries, notes = [], seen = new Set();
  const byClause = new WeakMap();
  const conditionAtoms = atoms.filter((/** @type {any} */ entry) => {
    const {alternative, atom} = entry;
    let found = byClause.get(alternative.clauses);
    if (!found) { found = new Set(boundaryAtoms(alternative.clauses.conditions)); byClause.set(alternative.clauses, found); }
    return found.has(atom);
  });
  for (const query of queries) for (const {rule,alternative} of conditionAtoms) {
    if (!query.reached.rules.has(rule)) continue;
    const key = `${rule}/${query.rule}/${query.alternative.order}`;
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({kind:"query-rule",rule,query:query.rule,document:query.alternative.document,...query.alternative.at});
  }
  for (const {rule,alternative,atom} of atoms) for (const target of atom.args) {
    const name = target.rule ?? target.terminal;
    if ((target.rule ? text.rules : text.terminals).has(name)) continue;
    // A target that no query builds either is unreachable, which format 50
    // notes on its own (format50/audit.js).
    if (!(target.rule ? all.rules : all.terminals).has(name)) continue;
    const condition = grammar.boundarySites.get(alternative.clauses)?.get(atom)?.condition ?? null;
    const receiver = atom.receiver.capture;
    const targets = atom.args.map((/** @type {any} */ target)=>target.rule ?? target.terminal);
    const key = JSON.stringify([rule,alternative.order,condition,receiver,atom.method,targets,name]);
    if (seen.has(key)) continue;
    seen.add(key);
    notes.push({kind:"query-target",rule,target:name,condition,receiver,targets,
      method:atom.method,document:alternative.document,...alternative.at});
  }
  return notes;
}
