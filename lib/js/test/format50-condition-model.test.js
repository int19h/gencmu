// Random conditions against a direct reading of them (docs/engine.md, "3.6
// Clauses" and "4. Recognition"). Each grammar
// has a head, a list in braces and a tail. The model walks the written
// condition from left to right on each proof. It gives the first step that
// reaches an error, and the parts whose error is first there. It does not
// use the step that the source gives to a condition.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loader = loaderForNotation(50);
const SEED = 20261224;
// The rules of one grammar load together. The first letter of a text selects
// the rule, and only its conditions run.
const GRAMMARS = 10, RULES_OF_GRAMMAR = 10;

let state = SEED;
/** @param {number} n */
const random = n => {
  state = (state + 0x6d2b79f5) >>> 0;
  let value = state;
  value = Math.imul(value ^ value >>> 15, value | 1);
  value ^= value + Math.imul(value ^ value >>> 7, value | 61);
  return ((value ^ value >>> 14) >>> 0) % n;
};
/** @template T @param {T[]} list @returns {T} */
const pick = list => list[random(list.length)];

// The keys of the node of each letter. A comparison of `k` with a number
// fails where `k` is absent or a string.
/** @type {Record<string, Record<string, any>>} */
const HEAD = { a: {}, n: { k: 1 }, m: { k: 2 } };
/** @type {Record<string, Record<string, any>>} */
const WORD = { b: { k: "s" }, r: { R: true, k: 2 }, u: { R: true }, t: { k: 1 } };
// A word that fails in its own rule. Its error shows how far a list goes on.
const FAULT = "p", INNER = -1;
/** @type {Record<string, Record<string, any>>} */
const TAIL = { c: { k: 1 }, e: {} };
const RULES = [
  '%rule head "a" | "n" → {k:1} | "m" → {k:2}',
  '%rule word "b" → {k:"s"} | "r" → {R, k:2} | "u" → {R} | "t" → {k:1} | fault',
  '%rule fault $s:mark', "%conditions $s'k = 1", '%rule mark "p" → {k:"s"}',
  '%rule tail "c" → {k:1} | "e"',
];

/** @typedef {{lists: string[], ranked: boolean, optional: boolean, gap: boolean, separator: boolean, tail: string, end: boolean}} Body */
/** @typedef {{form: string, ref?: string, name?: string, list?: string, value?: any, id?: number, part?: any, parts?: any[]}} Part */

let comparisons = 0;
/** @param {string} ref @param {number} value @returns {Part} */
const key = (ref, value) => ({ form: "key", ref, value, id: comparisons++ });
/** @param {string} ref @param {string} name @returns {Part} */
const has = (ref, name) => ({ form: "has", ref, name });
/** @param {string} name @returns {Part} */
const bound = name => ({ form: "bound", name });
/** @param {Part} part @returns {Part} */
const not = part => ({ form: "not", part });

/** A part that reads no item of the braces. @param {Body} body @returns {Part} */
const ordinary = body => pick([
  () => key("z", pick([1, 2])),
  () => key("z", 1),
  () => has("z", "k"),
  () => not(has("z", "k")),
  () => ({ form: "ends", ref: "z" }),
  () => ({ form: "ends", ref: "" }),
  () => ({ form: "false" }),
  () => bound("v"),
  () => not(bound("v")),
  ...(body.tail === "plain" ? [() => key("w", 1), () => ({ form: "ends", ref: "w" })] : []),
  ...(body.tail === "optional" ? [
    () => bound("w"),
    () => not(bound("w")),
    () => ({ form: "any", list: "w", part: key("i", 1) }),
    () => ({ form: "all", list: "w", part: key("i", 1) }),
  ] : []),
])();
/** @returns {Part} */
const ofItem = () => pick([() => has("i", "R"), () => not(has("i", "R")), () => key("i", 2), () => key("i", 1), () => ({ form: "ends", ref: "i" }), () => ({ form: "later", ref: "i" })])();
/** A part of a predicate that reads no item. @returns {Part} */
const fixed = () => pick([() => ({ form: "false" }), () => not({ form: "false" }), () => key("z", 1), () => has("z", "k")])();
/** @returns {Part} */
const predicate = () => pick([
  ofItem,
  ofItem,
  fixed,
  () => ({ form: pick(["and", "or", "if"]), parts: [fixed(), ofItem()] }),
  () => ({ form: pick(["and", "or", "if"]), parts: [ofItem(), fixed()] }),
  () => ({ form: pick(["and", "or"]), parts: [ofItem(), ofItem()] }),
  () => ({ form: pick(["and", "or", "if"]), parts: [has("z", "k"), ofItem()] }),
  () => ({ form: "and", parts: [key("z", 1), ofItem()] }),
])();
/** @param {Body} body @returns {Part} */
const universal = body => ({ form: "all", list: pick(body.lists), part: predicate() });
/** @param {Body} body @returns {Part} */
const conjunct = body => pick([
  () => ordinary(body),
  () => ordinary(body),
  () => universal(body),
  () => universal(body),
  () => ({ form: "if", parts: [ordinary(body), universal(body)] }),
  () => ({ form: pick(["or", "if"]), parts: [ordinary(body), ordinary(body)] }),
])();

/**
 * The text of a part. It notes the column of the operator of each comparison.
 * @param {Part} part
 * @param {Map<number, number>} columns
 * @param {number} start
 * @returns {string}
 */
function render(part, columns, start) {
  const ref = `$${part.ref}`.replace(/^\$$/, "$");
  /** @param {string} sign */
  const join = sign => {
    let text = "(";
    (part.parts ?? []).forEach((each, index) => {
      if (index) text += ` ${sign} `;
      text += render(each, columns, start + text.length);
    });
    return `${text})`;
  };
  switch (part.form) {
    case "key":
      columns.set(/** @type {number} */ (part.id), start + `${ref}'k `.length);
      return `${ref}'k = ${part.value}`;
    case "has": return `${ref}.has(${part.name})`;
    case "ends": return `${ref}.ends-input`;
    case "later": return `¬${ref}.starts-input`;
    case "bound": return `$${part.name}`;
    case "false": return "1 = 2";
    case "not": return `¬(${render(part.part, columns, start + 2)})`;
    case "and": return join("∧");
    case "or": return join("∨");
    case "if": return join("⟹");
    default: {
      const head = `$${part.list}.${part.form}($i ↦ `;
      return `${head}${render(part.part, columns, start + head.length)})`;
    }
  }
}

/** The error of one comparison. */
class Fault {
  /** @param {number} id */
  constructor(id) {
    this.id = id;
  }
}

/**
 * The truth of a part, from left to right.
 * @param {Part} part
 * @param {any} env the bindings, and the length of the text
 * @returns {boolean}
 */
function truth(part, env) {
  const parts = part.parts ?? [], node = env[part.ref === "" ? "$" : part.ref ?? "z"];
  switch (part.form) {
    case "key":
      if (typeof node.keys.k !== "number") throw new Fault(/** @type {number} */ (part.id));
      return node.keys.k === part.value;
    case "has": return /** @type {string} */ (part.name) in node.keys;
    case "ends": return node.to === env.length;
    case "later": return node.from !== 0;
    case "bound": return env[/** @type {string} */ (part.name)].length > 0;
    case "false": return false;
    case "not": return !truth(part.part, env);
    case "and": return parts.every(each => truth(each, env));
    case "or": return parts.some(each => truth(each, env));
    case "if": return !truth(parts[0], env) || truth(parts[1], env);
    case "all": return env[/** @type {string} */ (part.list)].every((/** @type {any} */ i) => truth(part.part, { ...env, i }));
    default: return env[/** @type {string} */ (part.list)].some((/** @type {any} */ i) => truth(part.part, { ...env, i }));
  }
}

/** @param {Part} part @returns {Part[]} */
const within = part => [part, ...(part.parts ?? (part.part ? [part.part] : [])).flatMap(within)];
/** @param {Part} part */
const canFail = part => within(part).some(each => each.form === "key");
/** The captures that a part names. @param {Part} part */
const names = part => new Set(within(part).flatMap(each => each.list ?? (each.form === "bound" ? each.name : each.ref) ?? []).filter(name => name !== "i"));
/** @param {Part} part */
const waits = part => [...names(part)].some(name => name !== "z");

/** @type {(truth: boolean) => Part} */
const literal = truth => truth ? not({ form: "false" }) : { form: "false" };

/**
 * A part as the literal parts and a route without the tail leave it: a truth,
 * or the part without what they decide. A part that can fail stays in front
 * of a decided one.
 * @param {Part} part
 * @param {boolean | "settled"} tail whether the route has the tail, or that it settles the tests of the tail too
 * @returns {Part | boolean}
 */
function reduced(part, tail) {
  const { form, parts = [] } = part;
  if (form === "false") return false;
  if (!tail && (part.name === "w" && form === "bound" || part.list === "w")) return form === "all";
  if (tail === "settled" && part.name === "w" && form === "bound") return true;
  if (form === "not") {
    const inner = reduced(part.part, tail);
    return typeof inner === "boolean" ? !inner : part;
  }
  if (form === "if") {
    const guard = reduced(parts[0], tail);
    if (guard === false) return true;
    const then = reduced(parts[1], tail);
    if (guard === true) return then;
    if (then === true && !canFail(guard)) return true;
    return { form, parts: [guard, typeof then === "boolean" ? literal(then) : then] };
  }
  if (form !== "and" && form !== "or") return part;
  /** @type {Part[]} */
  const kept = [];
  for (const each of parts) {
    const next = reduced(each, tail);
    if (next === (form === "and")) continue;
    if (typeof next === "boolean") return kept.some(canFail) ? { form, parts: [...kept.slice(0, kept.findLastIndex(canFail) + 1), literal(next)] } : next;
    kept.push(next);
  }
  return kept.length ? { form, parts: kept } : form === "and";
}

/**
 * The conjuncts, each with the predicate over the list and its guard. A
 * predicate is blocked where a visit does not know a part before it, and an
 * error of one of them makes the order count.
 * @param {Body} body
 * @param {Part[]} parts
 */
const conjuncts = (body, parts) => parts.map((part, index) => {
  const inner = part.form === "if" ? /** @type {Part[]} */ (part.parts)[1] : part;
  if (inner.form !== "all" || !body.lists.includes(/** @type {string} */ (inner.list))) return { part };
  const guard = inner === part ? undefined : /** @type {Part[]} */ (part.parts)[0];
  // A literal part cuts the predicate off, so it has no visit.
  if (parts.slice(0, index).concat(guard ?? []).some(each => reduced(each, true) === false)) return { part };
  const blocked = guard !== undefined && waits(guard) || parts.slice(0, index).some(earlier => waits(earlier) && (canFail(earlier) || canFail(part)));
  return { part, guard, inner, blocked };
});

/**
 * Whether one visit lets the proof go on. It runs the predicates over its
 * list, each after the parts before it that the visit knows.
 * @param {ReturnType<typeof conjuncts>} units
 * @param {string} list
 * @param {any} env
 */
const visit = (units, list, env) => units.every((unit, index) => {
  if (unit.inner?.list !== list || unit.blocked) return true;
  if (!units.slice(0, index).every(earlier => earlier.inner || waits(earlier.part) || truth(earlier.part, env))) return false;
  return unit.guard && !truth(unit.guard, env) || truth(unit.inner.part, env);
});

/**
 * The complete proofs of a text, and the errors at each step.
 * @param {Body} body
 * @param {Part[]} parts
 * @param {string} text
 */
function proofs(body, parts, text) {
  const units = conjuncts(body, parts), clause = { form: "and", parts };
  // A test of the tail waits for it, unless a literal part decides the test.
  const open = reduced(clause, true), tests = typeof open !== "boolean" && within(open).some(each => each.name === "w" && each.form === "bound" || each.list === "w");
  /** @type {Map<number, Set<number>>} */
  const faults = new Map();
  let complete = 0;
  /** @param {number} at @param {() => boolean} run */
  const step = (at, run) => {
    try {
      return run();
    } catch (error) {
      if (!(error instanceof Fault)) throw error;
      faults.set(at, new Set([...faults.get(at) ?? [], error.id]));
      return false;
    }
  };
  /** @param {string} letter @param {Record<string, Record<string, any>>} keys @param {number} from */
  const node = (letter, keys, from) => ({ keys: keys[letter], from, to: from + 1 });
  // Each route has the tail or does not have it, from its start.
  for (const tail of body.tail === "optional" ? [true, false] : [body.tail === "plain"]) {
    const result = reduced(clause, tail), left = typeof result === "boolean" ? literal(result) : result, reads = names(left);
    /** @param {number} at @param {any} env */
    const whole = (at, env) => step(at, () => truth(left, env));
    if (tail && tests) reads.add("w");
    const listed = body.lists.some(name => reads.has(name)), late = reads.has("") || tail && reads.has("w");
    /** What follows the braces. @param {number} at @param {any} env */
    const rest = (at, env) => {
      let to = at;
      if (tail) {
        if (!(text[to] in TAIL)) return;
        const w = node(text[to], TAIL, to++);
        env = { ...env, w: body.tail === "plain" ? w : [w] };
        if (reads.has("w") && !reads.has("") && !whole(to, env)) return;
      }
      if (body.end && text[to++] !== "d") return;
      if (reads.has("") && !whole(to, { ...env, $: { keys: {}, from: 0, to } })) return;
      if (to === text.length) complete++;
    };
    const start = { length: text.length, z: node(text[0], HEAD, 0), v: [], u: [], w: [] };
    if (!listed && !late && !whole(1, start)) continue;
    if (body.optional && (!listed || late || whole(1, start))) rest(1, start);
    /** The next visit of the braces. @param {number} at @param {any} env */
    const go = (at, env) => {
      let from = at;
      if (body.separator && at > 1 && text[from++] !== ",") return;
      const letter = text[from], to = from + 1;
      if (body.gap && letter === "x") {
        if (!listed || late || whole(to, env)) rest(to, env);
        go(to, env);
      }
      if (letter === FAULT) step(to, () => { throw new Fault(INNER); });
      for (const list of letter in WORD ? body.lists : []) {
        const i = node(letter, WORD, from), next = { ...env, [list]: [...env[list], i] };
        if (!step(to, () => visit(units, list, { ...env, i }))) continue;
        // The parts that wait for the list run where the braces end.
        if (!listed || late || whole(to, next)) rest(to, next);
        go(to, next);
      }
    };
    go(1, start);
  }
  // A clause that is false on a route can end that route at once or at the
  // step of its reads. So an error inside a later word can stay hidden there.
  const early = [false, /** @type {const} */ ("settled")].some(tail => reduced(clause, tail) === false);
  return { faults, complete, blocked: units.some(unit => unit.blocked), early };
}

/** @returns {Body} */
const bodyOf = () => {
  const two = random(5) === 0;
  return { lists: two ? ["v", "u"] : ["v"], ranked: two && random(2) === 0, optional: random(2) === 0, gap: !two && random(4) === 0, separator: !two && random(4) === 0, tail: pick(["none", "plain", "optional"]), end: random(2) === 0 };
};

/** @param {Body} body */
const shown = body => {
  const items = body.lists.map(name => `$${name}:word`).join(body.ranked ? " ≻ " : " | ") + (body.gap ? ' | "x"' : "");
  const braces = `{(${items})${body.separator ? ' / ","' : ""}}`;
  const tail = { none: "", plain: " $w:tail", optional: " [$w:tail]" }[body.tail];
  return `$z:head ${body.optional ? `[${braces}]` : braces}${tail}${body.end ? ' "d"' : ""}`;
};

/** @param {Body} body */
const textsOf = body => {
  const words = [...Object.keys(WORD), FAULT, ...(body.gap ? ["x"] : [])];
  const lists = ["", ...words, ...Array.from({ length: 8 }, () => pick(words) + (body.separator ? "," : "") + pick(words))];
  const tails = body.tail === "none" ? [""] : ["", "c", "e"];
  const all = Object.keys(HEAD).flatMap(head => lists.flatMap(list => tails.map(tail => head + list + tail + (body.end ? "d" : ""))));
  return [...new Set(all)].filter(() => random(4) === 0);
};

/** The verdict of a result, and the column of an error. @param {any} result @param {number} line @returns {[string, number]} */
function verdictOf(result, line) {
  if (result.ok) return ["ok", 0];
  const { kind, message } = result.error;
  if (kind === "ambiguous") return ["tie", 0];
  if (kind === "rejected") return ["rejected", 0];
  // A refusal can name the rule instead of its condition.
  if (/recognizer cannot yet/.test(message)) return [/what the options of its ranked choice share/.test(message) ? "refused option" : "refused", 0];
  const place = /^p\.md:(\d+):(\d+): = requires comparable operands of one type$/.exec(message);
  assert.ok(place && (Number(place[1]) === line || Number(place[1]) > 5 + 3 * RULES_OF_GRAMMAR), `${message}, not on line ${line}`);
  return ["error", Number(place[1]) === line ? Number(place[2]) : 0];
}

test("random conditions around a list agree with a reading from left to right", () => {
  /** @type {Record<string, number>} */
  const counts = { ok: 0, tie: 0, rejected: 0, refused: 0, "refused option": 0, error: 0 };
  /** @param {number} at */
  const mark = at => String.fromCodePoint(0x4e00 + at);
  for (let round = 0; round < GRAMMARS; round++) {
    const rules = Array.from({ length: RULES_OF_GRAMMAR }, () => {
      const body = bodyOf(), parts = Array.from({ length: 1 + random(3) }, () => conjunct(body));
      /** @type {Map<number, number>} */
      const columns = new Map([[INNER, 0]]);
      let written = "";
      for (const part of parts) {
        if (written) written += " ∧ ";
        written += render(part, columns, 3 + written.length);
      }
      return { body, parts, columns, written, rule: random(2) ? `(${shown(body)} ≻ "q")` : shown(body) };
    });
    const lines = ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", `%rule text ${rules.map((_, at) => `"${mark(at)}" r${at}`).join(" | ")}`,
      ...rules.flatMap(({ rule, written }, at) => [`%rule r${at} ${rule}`, "%conditions", `  ${written}`]), ...RULES, "```", ""];
    const pipeline = loader.loadPipelineSources({ "p.md": lines.join("\n") }, "p.md");
    rules.forEach(({ body, parts, columns, written, rule }, at) => {
      let optionRefused = false, early = "";
      for (const text of textsOf(body)) {
        const [verdict, column] = verdictOf(pipeline.parse(mark(at) + text), 7 + 3 * at), { faults, complete, blocked, early: hides } = proofs(body, parts, text);
        counts[verdict]++;
        const label = `${rule} with ${written} on ${text}: ${verdict} ${column}, against ${complete} proofs and errors ${JSON.stringify([...faults].map(([step, ids]) => [step, [...ids].map(id => columns.get(id))]))}`;
        /** @param {Iterable<number>} ids */
        const placed = ids => [...ids].some(id => columns.get(id) === column);
        if (verdict === "refused option") {
          assert.ok(body.ranked, label);
          optionRefused = true;
        } else if (verdict === "rejected" && faults.size && !blocked && body.ranked && parts.some(waits)) {
          // The refusal of a condition on an option waits for the end of the
          // choice, and a text can end before that. A longer text shows it.
          assert.equal(complete, 0, label);
          early = label;
        } else if (blocked) {
          // A refusal can wait longer than the parts that it stands for, and
          // the end of its proof can come first. So only the proofs count.
          if (verdict === "error") assert.ok([...faults.values()].some(placed), label);
          else if (verdict !== "refused") assert.ok(verdict === "rejected" ? complete === 0 : complete > 0, label);
        } else if (hides && complete === 0 && (verdict === "rejected" || verdict === "error" && column === 0)) continue;
        else if (faults.size) assert.ok(verdict === "error" && placed(faults.get([...faults.keys()].sort((a, b) => a - b)[0]) ?? []), label);
        else if (complete > 1 && body.ranked) assert.ok(["ok", "tie"].includes(verdict), label);
        else assert.equal(verdict, complete === 0 ? "rejected" : complete === 1 ? "ok" : "tie", label);
      }
      assert.ok(!early || optionRefused, early);
    });
  }
  // Each verdict occurs, and refusals stay a small share.
  for (const [verdict, least] of Object.entries({ ok: 200, tie: 5, rejected: 400, refused: 20, error: 200 })) assert.ok(counts[verdict] >= least, JSON.stringify(counts));
  assert.ok(counts.refused * 4 < counts.ok + counts.tie + counts.rejected + counts.error, JSON.stringify(counts));
});
