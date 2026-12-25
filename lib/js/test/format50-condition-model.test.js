// Random conditions against a direct reading of them (docs/engine.md, "3.6
// Clauses" and "4. Recognition"). Each grammar has a head, a list in braces
// and a tail. A second alternative can bind a name that a ranked option
// lacks. It can also bind a list of the first alternative as an optional
// node, or an optional node as a list. The model walks the written condition
// from left to right on each proof. It gives the complete proofs, and the steps that reach an error.
// Only a wrong acceptance or a lost proof counts, not which error, refusal or
// rejection comes first. A query with an elidable terminator shows a step in
// its verdict. The model does not use the step that the source gives to a
// condition.
import test from "node:test";
import assert from "node:assert/strict";
import { loaderForNotation } from "../src/node.js";

const loader = loaderForNotation(50);
// Another seed checks other rules. The least numbers of the verdicts hold for the fixed one.
const FIXED = 3;
const SEED = FIXED;
/**
 * The clauses of the plain profile have one predicate for each list, with at
 * most one guard of at most two tests, and at most two other conjuncts. The
 * profile "full" has more conjuncts and deeper guards.
 * @type {string}
 */
const PROFILE = "plain";
// The rules of one grammar load together. The first letter of a text selects
// the rule, and only its conditions run.
const GRAMMARS = 6, RULES_OF_GRAMMAR = 10;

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

/** @typedef {Record<string, any>} Keys */
/** @typedef {[string, Keys][]} Readings the texts of a rule, each with the keys of its node */
/** @typedef {{list?: string, shape: string, next: boolean}} Option an option of the braces */
/**
 * @typedef {object} Body
 * @property {Option[]} options
 * @property {boolean} ranked
 * @property {string} flag "optional" or "choice" where a flag stands first
 * @property {boolean} first whether the braces stand before the head
 * @property {boolean} optional
 * @property {boolean} separator
 * @property {string} tail
 * @property {boolean} end
 * @property {boolean} other whether a second alternative binds the captures of the ranked choices beside the braces, and `$m`
 * @property {Body} [second] a second alternative with a head of its own, which shares the conditions
 * @property {string[]} [nodes] the captures of optional words that this alternative has in place of the braces
 * @property {boolean} query whether a query reads the rule, with an elidable terminator after the head or the braces that stand first
 */
/** @typedef {{form: string, ref?: string, name?: string, list?: string, value?: any, id?: number, part?: any, parts?: any[]}} Part */

// The keys of the node of each text. A comparison of `k` with a number
// fails where `k` is absent or a string.
/** @type {{head: Readings, word: Readings, tail: Readings}} */
const PLAIN = {
  head: [["a", {}], ["n", { k: 1 }], ["m", { k: 2 }]],
  word: [["b", { k: "s" }], ["r", { R: true, k: 2 }], ["u", { R: true }], ["t", { k: 1 }]],
  tail: [["c", { k: 1 }], ["e", {}]],
};
// A longer head or word can read what follows a shorter one, also the
// terminator T. So the step that drops the longer one decides the omission.
/** @type {typeof PLAIN} */
const QUERIED = {
  head: [["a", { R: true }], ["ab", {}], ["n", {}], ["nr", { R: true, k: 1 }], ["ac", { k: 1 }]],
  word: [["b", { R: true }], ["r", { k: 1 }], ["T", { R: true }], ["a", {}], ["br", {}]],
  tail: [["c", { k: 1 }], ["b", {}]],
};
// A word that fails in its own rule. Its error shows how far a list goes on.
const FAULT = "p", INNER = -1;
/** @param {typeof PLAIN} words @returns {string[]} */
const rulesOf = words => Object.entries(words).map(([rule, readings]) => `%rule ${rule} ${readings.map(([text, keys]) =>
  `${[...text].map(letter => letter === "T" ? "T" : `"${letter}"`).join(" ")} → {${Object.entries(keys).map(([name, value]) => value === true ? name : `${name}:${JSON.stringify(value)}`).join(", ")}}`).join(" | ")}`);
const RULES = [...rulesOf(PLAIN), '%rule flag "y"', '%rule fault $s:mark', "%conditions $s'k = 1", '%rule mark "p" → {k:"s"}'].map(line => line.startsWith("%rule word") ? `${line} | fault` : line);
const QUERY_RULES = [...rulesOf(QUERIED), '%rule flag "y"', `%rule any ${[..."abcdeghnorxy,;"].map(letter => `"${letter}"`).join(" | ")} | T`];

let comparisons = 0;
/** @param {string} ref @param {number} value @returns {Part} */
const key = (ref, value) => ({ form: "key", ref, value, id: comparisons++ });
/** @param {string} ref @param {string} name @returns {Part} */
const has = (ref, name) => ({ form: "has", ref, name });
/** @param {string} name @returns {Part} */
const bound = name => ({ form: "bound", name });
/** @param {Part} part @returns {Part} */
const not = part => ({ form: "not", part });
/** @param {boolean} value @returns {Part} */
const constant = value => ({ form: "constant", value });
/** Whether a ranked choice stands in the rule. @param {Body} body */
const chosen = body => body.ranked || body.flag === "choice" || body.tail === "choice";
/** Whether such a choice stands beside the braces. @param {Body} body */
const beside = body => body.flag === "choice" || body.tail === "choice";
/** The captures of these choices. @param {Body} body */
const choicesOf = body => [...body.flag === "choice" ? ["y"] : [], ...body.tail === "choice" ? ["w"] : []];
/** The lists of the braces. @param {Body} body */
const listsOf = body => [...new Set(body.options.flatMap(option => option.list ?? []))];

/** A comparison, or a test that cannot fail in a query. @param {Body} body @param {string} ref @param {number} value */
const compared = (body, ref, value) => body.query ? has(ref, pick(["R", "k"])) : key(ref, value);
/** A part that a constant or the route decides. @param {Body} body @returns {Part} */
const settled = body => pick([
  () => constant(false),
  () => constant(true),
  ...(body.flag ? [() => bound("y"), () => not(bound("y"))] : []),
  ...(body.tail === "optional" || body.tail === "choice" ? [() => bound("w"), () => not(bound("w"))] : []),
])();
/** A guard that joins such parts. @param {Body} body @returns {Part} */
const mixed = body => {
  const joined = { form: pick(["and", "or", "if"]), parts: [settled(body), pick([settled, settled, ordinary])(body)] };
  if (random(2)) joined.parts.reverse();
  return random(4) ? joined : not(joined);
};
/** A part that reads no item of the braces. @type {(body: Body) => Part} */
const ordinary = body => pick([
  () => compared(body, "z", pick([1, 2])),
  () => compared(body, "z", 1),
  () => has("z", "k"),
  () => not(has("z", "k")),
  () => ({ form: "ends", ref: "z" }),
  () => ({ form: "ends", ref: "" }),
  () => ({ form: "false" }),
  () => bound("v"),
  () => not(bound("v")),
  () => settled(body),
  () => settled(body),
  ...(body.tail === "plain" ? [() => compared(body, "w", 1), () => ({ form: "ends", ref: "w" })] : []),
  ...(body.tail === "optional" ? [
    () => ({ form: "any", list: "w", part: compared(body, "i", 1) }),
    () => ({ form: "all", list: "w", part: compared(body, "i", 1) }),
  ] : []),
])();
/** @param {Body} body @returns {Part} */
const ofItem = body => pick([() => has("i", "R"), () => not(has("i", "R")), () => compared(body, "i", 2), () => compared(body, "i", 1), () => ({ form: "ends", ref: "i" }), () => ({ form: "later", ref: "i" })])();
/** A part of a predicate that reads no item. @param {Body} body @returns {Part} */
const fixed = body => pick([() => ({ form: "false" }), () => not({ form: "false" }), () => compared(body, "z", 1), () => has("z", "k"), () => settled(body), () => settled(body)])();
/** @param {Body} body @returns {Part} */
const predicate = body => pick([
  () => ofItem(body),
  () => ofItem(body),
  () => fixed(body),
  () => ({ form: pick(["and", "or", "if"]), parts: [fixed(body), ofItem(body)] }),
  () => ({ form: pick(["and", "or", "if"]), parts: [ofItem(body), fixed(body)] }),
  () => ({ form: pick(["and", "or"]), parts: [ofItem(body), ofItem(body)] }),
  () => ({ form: pick(["and", "or", "if"]), parts: [has("z", "k"), ofItem(body)] }),
  () => ({ form: "and", parts: [compared(body, "z", 1), ofItem(body)] }),
])();
/** @param {Body} body @returns {Part} */
const universal = body => ({ form: "all", list: pick(listsOf(body)), part: predicate(body) });
/** @param {Body} body @returns {Part} */
const guarded = body => ({ form: "if", parts: [pick([ordinary, mixed, mixed])(body), universal(body)] });
/** A predicate whose guard needs a constant and the route. @param {Body} body @returns {Part} */
const decided = body => {
  const route = ["y", ...body.tail === "optional" ? ["w"] : []].slice(body.flag ? 0 : 1), parts = [constant(random(2) === 0), route.length ? pick([bound, name => not(bound(name))])(pick(route)) : constant(random(2) === 0)];
  if (random(2)) parts.reverse();
  const guard = { form: pick(["and", "or", "if"]), parts };
  return { form: "if", parts: [random(3) ? guard : not(guard), universal(body)] };
};
/** A part that reads `$m` of the second alternative, under a test of an option that can open or close the read. @param {Body} body @returns {Part} */
const across = body => {
  const test = bound(pick(choicesOf(body))), read = has("m", "k");
  return pick([
    () => ({ form: "if", parts: [test, read] }),
    () => ({ form: "if", parts: [not(test), read] }),
    () => ({ form: "and", parts: [test, read] }),
    () => ({ form: "or", parts: [not(test), read] }),
    () => ({ form: "or", parts: [test, read] }),
  ])();
};
/** The conjuncts of one choice. @param {Body} body @returns {Part[]} */
const conjunct = body => pick([
  () => [ordinary(body)],
  () => [ordinary(body)],
  () => [universal(body)],
  () => [universal(body)],
  () => [guarded(body)],
  () => [guarded(body), guarded(body)],
  () => [decided(body), body.query ? has("z", "R") : key("z", pick([1, 2]))],
  () => [decided(body), body.query ? has("z", "R") : key("z", 1)],
  () => [mixed(body)],
  ...(body.other ? [() => [across(body)], () => [settled(body), across(body)]] : []),
  () => [{ form: pick(["or", "if"]), parts: [ordinary(body), ordinary(body)] }],
])();

/** The conjuncts of a clause of the plain profile. @param {Body} body @returns {Part[]} */
const plain = body => {
  const predicates = listsOf(body).filter((_, index) => !index || random(3) === 0).map(list => /** @type {Part} */ ({ form: "all", list, part: predicate(body) }))
    .map(each => random(3) ? { form: "if", parts: [pick([ordinary, mixed, mixed])(body), each] } : each);
  const others = Array.from({ length: random(3) }, () => pick([ordinary, ordinary, mixed])(body));
  if (random(2)) others.push(body.query ? has("z", "R") : key("z", pick([1, 2])));
  if (body.other) others.push(pick([settled, ordinary])(body), across(body));
  const parts = [...predicates.slice(0, 1), ...others.slice(-2), ...predicates.slice(1)];
  return parts.map(part => ({ part, at: random(1000) })).sort((a, b) => a.at - b.at).map(({ part }) => part);
};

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
    case "constant": return `$C.has(${part.value ? "Plain" : "Strict"})`;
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
    case "later": return node.from !== env.start;
    case "bound": return env[/** @type {string} */ (part.name)].length > 0;
    case "constant": case "kept": return part.value;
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

/** The highest position, or -1. @param {number[]} positions */
const highest = positions => positions.reduce((most, position) => Math.max(most, position), -1);

/** @type {(truth: boolean) => Part} */
const literal = truth => truth ? not({ form: "false" }) : { form: "false" };

/**
 * A part as the constants leave it (docs/engine.md, "Load and
 * specialization"). A part that reads something stays in front of a decided
 * one, and so do its reads. The decided one then has the form "kept".
 * @param {Part} part
 * @returns {Part | boolean}
 */
function folded(part) {
  const { form, parts = [] } = part;
  if (form === "false") return false;
  if (form === "constant") return part.value;
  if (form === "not") {
    const inner = folded(part.part);
    return typeof inner === "boolean" ? !inner : not(inner);
  }
  if (form === "if") {
    const guard = folded(parts[0]);
    if (guard === false) return true;
    const then = guard === true || truths(guard, {}).includes(true) ? folded(parts[1]) : true;
    if (guard === true) return then;
    return { form, parts: [guard, then === true ? { form: "kept", value: true } : then === false ? literal(false) : then] };
  }
  if (form !== "and" && form !== "or") return part;
  /** @type {Part[]} */
  const left = [];
  for (const each of parts) {
    const next = folded(each);
    if (next === (form === "and")) continue;
    if (typeof next === "boolean") return left.length ? { form, parts: [...left, { form: "kept", value: next }] } : next;
    left.push(next);
    if (!truths(next, {}).includes(form === "and")) break;
  }
  return left.length > 1 ? { form, parts: left } : left[0] ?? form === "and";
}

/** A read of a capture that the unit does not declare. */
const MISSING = Symbol("missing");
/**
 * What a part gives in the decision which units admit the clause
 * (docs/engine.md, "3.6 Clauses"): a truth, undefined, or MISSING.
 * @param {Part} part
 * @param {Record<string, string>} slots "node" or "list" for each capture of the unit
 * @returns {boolean | undefined | typeof MISSING}
 */
function decision(part, slots) {
  const { form, parts = [] } = part;
  if (form === "bound") return slots[/** @type {string} */ (part.name)] === undefined ? false : slots[/** @type {string} */ (part.name)] === "node" ? true : undefined;
  if (form === "not") {
    const inner = decision(part.part, slots);
    return typeof inner === "boolean" ? !inner : inner;
  }
  if (form === "if") return decision({ form: "or", parts: [not(parts[0]), parts[1]] }, slots);
  if (form === "and" || form === "or") {
    let unknown = false;
    for (const each of parts) {
      const next = decision(each, slots);
      if (next === MISSING || next === (form === "or")) return next;
      unknown ||= next === undefined;
    }
    return unknown ? undefined : form === "and";
  }
  if (part.list) {
    const inner = part.list in slots ? decision(part.part, { ...slots, i: "node" }) : MISSING;
    return inner === MISSING || inner === (form === "all") ? inner : undefined;
  }
  return part.ref && !(part.ref in slots) ? MISSING : undefined;
}
/** The captures that no part of the body declares, which every route decides. @param {Body} body @returns {Route} */
const absent = body => Object.fromEntries([...body.tail === "none" ? ["w"] : [], "u"].filter(name => !listsOf(body).includes(name)).map(name => [name, false]));
/** Whether the unit of a route admits the clause. @param {Body} body @param {Part[]} parts @param {boolean} y @param {boolean} w */
const admits = (body, parts, y, w) => decision({ form: "and", parts }, {
  z: "node", ...Object.fromEntries(listsOf(body).map(list => [list, "list"])),
  ...body.flag === "optional" ? { y: "list" } : body.flag && y ? { y: "node" } : {},
  ...body.tail === "optional" ? { w: "list" } : body.tail !== "none" && w ? { w: "node" } : {},
}) !== MISSING;

/** @typedef {Record<string, boolean>} Route whether the route binds each optional capture that it decides */
/**
 * A part as the route leaves it: a truth, or the part without what the route
 * decides. Only a part that can fail stays in front of a decided one.
 * @param {Part} part
 * @param {Route} route
 * @returns {Part | boolean}
 */
function reduced(part, route) {
  const { form, parts = [] } = part;
  if (form === "false") return false;
  if (form === "bound" && /** @type {string} */ (part.name) in route) return route[/** @type {string} */ (part.name)];
  if (part.list && route[part.list] === false) return form === "all";
  // The route can decide the result for every item.
  if (part.list && reduced(part.part, route) === (form === "all")) return form === "all";
  if (form === "not") {
    const inner = reduced(part.part, route);
    return typeof inner === "boolean" ? !inner : not(inner);
  }
  if (form === "if") {
    const guard = reduced(parts[0], route);
    if (guard === false) return true;
    // A guard that cannot be true leaves no read of what follows it, but it keeps its own.
    const then = guard === true || truths(guard, route).includes(true) ? reduced(parts[1], route) : { form: "kept", value: true };
    if (guard === true) return then;
    if (then === true && !canFail(guard)) return true;
    return { form, parts: [guard, typeof then === "boolean" ? literal(then) : then] };
  }
  if (form !== "and" && form !== "or") return part;
  /** @type {Part[]} */
  const kept = [];
  for (const each of parts) {
    const next = reduced(each, route);
    if (next === (form === "and")) continue;
    if (typeof next === "boolean") return kept.some(canFail) ? { form, parts: [...kept.slice(0, kept.findLastIndex(canFail) + 1), literal(next)] } : next;
    kept.push(next);
    // No later part runs, so none has a read.
    if (!truths(next, route).includes(form === "and")) break;
  }
  return kept.length ? { form, parts: kept } : form === "and";
}

/**
 * The truths that a part can still have, after the constants and the route.
 * @param {Part} part
 * @param {Route} route
 * @returns {boolean[]}
 */
function truths(part, route) {
  const { form, parts = [] } = part, left = reduced(part, route);
  if (typeof left === "boolean") return [left];
  if (form === "kept") return [part.value];
  if (form === "not") return truths(part.part, route).map(value => !value);
  if (form === "if") return truths({ form: "or", parts: [not(parts[0]), parts[1]] }, route);
  if (form !== "and" && form !== "or") return [true, false];
  const each = parts.map(inner => truths(inner, route)), goes = form === "and";
  return [...each.every(found => found.includes(goes)) ? [goes] : [], ...each.some(found => found.includes(!goes)) ? [!goes] : []];
}

/**
 * The universal predicates that a part reaches. A part that the constants or
 * the route decide can stop it before one of them.
 * @param {Part} part
 * @param {Route} route
 * @returns {Part[]}
 */
function reached(part, route) {
  const { form, parts = [] } = part;
  if (form === "not") return reached(part.part, route);
  if (form === "all") return [part];
  /** @type {Part[]} */
  let found = [];
  for (const each of parts) {
    found = found.concat(reached(each, route));
    if (!truths(each, route).includes(form !== "or")) break;
  }
  return found;
}

/** @param {Part[]} parts @returns {Part} */
const clauseOf = parts => {
  const left = folded({ form: "and", parts });
  return typeof left === "boolean" ? literal(left) : left;
};

/**
 * The conjuncts, each with the predicate over the list and its guard. A
 * predicate is blocked where a visit does not know a part before it, and an
 * error of one of them makes the order count. A result that reads no item is
 * never blocked. It runs once, with the clause.
 * @param {Body} body
 * @param {Part[]} parts
 */
const conjuncts = (body, parts) => {
  const known = (body.first ? ["y"] : ["y", "z"]).filter(name => !listsOf(body).includes(name)), visited = parts.flatMap((_, index) => reached(clauseOf(parts.slice(0, index + 1)), {})).map(part => part.part);
  /** @param {Part} part */
  const waits = part => [...names(part)].some(name => !known.includes(name));
  // A library can take the constant of an invocation for a part that can
  // fail, and refuse the clause.
  /** @param {Part} part */
  const risky = part => canFail(part) || within(part).some(each => each.form === "constant");
  return parts.map((part, index) => {
    const inner = part.form === "if" ? /** @type {Part[]} */ (part.parts)[1] : part, late = waits(part);
    // A constant part cuts the predicate off, so it has no visit.
    if (inner.form !== "all" || !listsOf(body).includes(/** @type {string} */ (inner.list)) || !visited.includes(inner.part)) return { part, late };
    const guard = inner === part ? undefined : /** @type {Part[]} */ (part.parts)[0];
    /** @param {(part: Part) => boolean} fails */
    const unready = fails => guard !== undefined && waits(guard) || waits(inner.part) || parts.slice(0, index).some(earlier => waits(earlier) && (fails(earlier) || fails(part)));
    const once = unready(canFail), ofItems = within(inner.part).some(each => each.ref === "i");
    return { part, late, guard, inner, once, blocked: once ? ofItems : unready(risky) };
  });
};

/**
 * Whether one visit lets the proof go on. It runs the predicates over its
 * list that the route reaches, each after the parts before it that the visit
 * knows.
 * @param {ReturnType<typeof conjuncts>} units
 * @param {Set<any>} live the bodies of the predicates that the route reaches
 * @param {string} list
 * @param {any} env
 */
const visit = (units, live, list, env) => units.every((unit, index) => {
  if (unit.inner?.list !== list || unit.once || !live.has(unit.inner.part)) return true;
  if (!units.slice(0, index).every(earlier => earlier.inner || earlier.late || truth(earlier.part, env))) return false;
  return unit.guard && !truth(unit.guard, env) || truth(unit.inner.part, env);
});

/**
 * The complete proofs of a text, and the errors at each step.
 * @param {Body} body
 * @param {Part[]} parts
 * @param {string} text
 * @param {number} start the place of the first element
 */
function proofs(body, parts, text, start = 0) {
  const units = conjuncts(body, parts), written = clauseOf(parts), words = body.query ? QUERIED : PLAIN, lists = listsOf(body);
  // A test of the tail waits for it, unless a constant part decides the test.
  const tests = within(written).some(each => each.name === "w" && each.form === "bound" || each.list === "w");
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
  /** The nodes of a rule that start at a position. @param {keyof typeof PLAIN} rule @param {number} from */
  const nodes = (rule, from) => {
    if (rule === "word" && !body.query && text[from] === FAULT) step(from + 1, () => { throw new Fault(INNER); });
    return words[rule].filter(([letters]) => text.startsWith(letters, from)).map(([letters, keys]) => ({ keys, from, to: from + letters.length }));
  };
  /** The items of an option, each with its node. @param {Option} option @param {number} from @returns {any[]} */
  const items = ({ shape }, from) => {
    if (shape === "gap") return text[from] === "x" ? [{ to: from + 1 }] : [];
    if (shape === "word") return nodes("word", from);
    // An item of two symbols takes the keys of neither one.
    const starts = [...shape === "literal" ? [] : [from], ...(shape === "opened" || shape === "literal") && text[from] === "g" ? [from + 1] : []];
    const ends = starts.flatMap(at => nodes("word", at)).flatMap(({ to }) => [...shape === "pair" ? [] : [to], ...(shape === "pair" || shape === "closed") && text[to] === "g" ? [to + 1] : []]);
    return ends.map(to => ({ keys: {}, from, to }));
  };
  if (body.other && text[0] === ";") {
    // The second alternative needs no step, since no other reading shares its text.
    const own = choicesOf(body), after = text.slice(1 + (own[0] === "y" ? 1 : 0)), slots = Object.fromEntries([...own, "m"].map(name => [name, "node"]));
    const runs = decision({ form: "and", parts }, slots) !== MISSING, tail = /** @param {string} letter */ letter => ({ keys: words.tail.find(([each]) => each === letter)?.[1] });
    const env = { v: [], u: [], y: own.includes("y") ? [true] : [], w: own.includes("w") ? [tail(after[0])] : [], m: tail(/** @type {string} */ (after.at(-1))), $: { keys: {}, from: 0, to: text.length }, start: body.query ? 0 : -1, length: text.length };
    if (!runs || step(text.length, () => truth(written, env))) complete++;
    return { faults, complete, blocked: false };
  }
  // Each route has an optional part or does not have it, from its start.
  for (const y of body.flag ? [true, false] : [false]) for (const w of ["optional", "choice"].includes(body.tail) ? [true, false] : [body.tail === "plain"]) {
    // A unit that does not admit the clause skips it.
    const clause = admits(body, parts, y, w) ? written : literal(true);
    const before = { ...absent(body), ...lists.includes("y") ? {} : { y } }, route = { ...body.tail === "none" ? {} : { w }, ...before }, result = reduced(clause, route), left = typeof result === "boolean" ? literal(result) : result;
    const elements = [...y ? ["y"] : body.flag === "choice" ? ["o"] : [], ...body.first ? ["braces", "T", "z"] : ["z", "T", "braces"], ...w ? ["w"] : body.tail === "choice" ? ["o"] : [], ...body.end ? ["d"] : []].filter(each => body.query || each !== "T");
    // A clause that reaches a predicate waits for the list, whatever follows.
    const awaited = reached(clause, route).flatMap(part => part.list && lists.includes(part.list) ? part.list : []);
    // A visit knows what the route decides before the braces, but not the tail.
    const live = new Set(reached(clause, before).map(part => part.part));
    // A route makes a clause false at once where the clause reaches no list.
    // The options of a choice share what stands before it, so a clause that
    // names a capture of one waits for the choice.
    const shared = body.tail === "choice" && (names(written).has("w") || admits(body, parts, y, true) !== admits(body, parts, y, false));
    if (result === false && !awaited.length && !shared) continue;
    const reads = new Set([...names(left), ...awaited, ...tests && w && clause === written || shared ? ["w"] : []]);
    const due = highest([...reads].map(name => name === "" ? elements.length - 1 : elements.lastIndexOf(lists.includes(name) || ["v", "u"].includes(name) ? "braces" : name === "w" && !w ? "o" : name)));
    if (due < 0 && !truth(left, {})) continue;
    /** The advances over the next element. @param {number} index @param {number} at @param {any} env @returns {[number, any][]} */
    const advances = (index, at, env) => {
      /** @type {[number, any][]} */
      const found = [], element = elements[index];
      /** @param {number} to @param {any} next */
      const pass = (to, next) => {
        if (index !== due || step(to, () => truth(left, { ...next, $: { keys: {}, from: 0, to } }))) found.push([to, next]);
      };
      // An option without a capture has all its reads before it starts.
      if (shared && !w && index === due && !reads.has("") && !step(at, () => truth(left, env))) return found;
      if ("yod".includes(element)) {
        if (text[at] === element) pass(at + 1, env);
      } else if (element === "z") for (const z of nodes("head", at)) pass(z.to, { ...env, z });
      else if (element === "w") for (const node of nodes("tail", at)) pass(node.to, { ...env, w: Object.assign([node], node) });
      else {
        if (body.optional) pass(at, env);
        /** The next visit of the braces. @param {number} place @param {any} seen @param {boolean} again */
        const go = (place, seen, again) => {
          if (body.separator && again && text[place++] !== ",") return;
          for (const option of body.options) for (const i of items(option, place)) {
            if (option.list && !step(i.to, () => visit(units, live, /** @type {string} */ (option.list), { ...seen, i }))) continue;
            if (option.next && text[i.to] !== "h") continue;
            const to = i.to + (option.next ? 1 : 0), next = option.list ? { ...seen, [option.list]: [...seen[option.list], i] } : seen;
            pass(to, next);
            go(to, next, true);
          }
        };
        go(at, env, false);
      }
      return found;
    };
    /** @param {number} index @param {number} at @param {any} env */
    const go = (index, at, env) => {
      if (index === elements.length) {
        if (at === text.length) complete++;
        return;
      }
      const found = advances(index, at, env);
      if (elements[index + 1] !== "T") {
        for (const [to, next] of found) go(index + 1, to, next);
        return;
      }
      // An advance over the same element that reaches a written terminator
      // forbids the omission at an earlier position, and at its own.
      const written = highest(found.flatMap(([to]) => text[to] === "T" ? to : []));
      for (const [to, next] of found) {
        if (text[to] === "T") go(index + 2, to + 1, next);
        if (to > written) go(index + 2, to, next);
      }
    };
    // The letter of the rule stands before the text, but outside a query.
    go(0, start, { start: body.query ? 0 : -1, length: text.length, v: [], u: [], w: [], y: y ? [true] : [] });
  }
  // A condition can need the answer of a predicate for the whole list, where no visit can cut the list.
  const whole = parts.some(part => within(part).some(each => lists.includes(/** @type {string} */ (each.list)) && within(each.part).some(({ ref }) => ref === "i")
    && !(each.form === "all" && (each === part || part.form === "if" && each === part.parts?.[1]))));
  return { faults, complete, blocked: whole || units.some(unit => unit.blocked) };
}

/** @param {boolean} query @returns {Body} */
const bodyOf = query => {
  /** @param {string} [list] @returns {Option} */
  const option = list => ({ list, shape: list ? pick(["word", "word", "pair", "closed", "opened", "literal"]) : "gap", next: random(5) === 0 });
  const more = pick([[], [], [], ["u"], ["v"], [undefined]]);
  /** @type {Body} */
  const body = { options: [option("v"), ...more.map(option)], ranked: more.length > 0 && random(2) === 0, flag: pick(["", "", "optional", "optional", "choice"]), first: random(4) === 0, optional: random(2) === 0,
    separator: random(4) === 0, tail: pick(["none", "none", "plain", "plain", "optional", "optional", "choice"]), end: random(2) === 0, other: false, query };
  return { ...body, other: beside(body) && random(2) === 0 };
};
/**
 * A second alternative where a name has another kind than in the first one.
 * It binds each list of the first one as an optional word, or it binds the
 * optional captures of the first one in its braces.
 * @param {Body} body
 * @returns {Body}
 */
const secondOf = body => {
  const own = bodyOf(body.query), moved = [...body.flag ? ["y"] : [], ...["optional", "choice"].includes(body.tail) ? ["w"] : []];
  /** The kinds of a tail that the parts of the first alternative can read. @type {string[]} */
  const tails = body.tail === "plain" ? ["plain"] : body.tail === "none" ? ["none", "plain", "optional", "choice"] : body.tail === "optional" ? ["optional"] : ["optional", "optional", "choice"];
  // Such an alternative also loads alone, so it binds each name of the conditions.
  if (!moved.length || random(2)) return { ...own, options: [], nodes: listsOf(body), ranked: false, separator: false, flag: own.flag || (body.flag && "optional"), tail: pick(tails), other: false };
  return { ...own, options: [...own.options, ...moved.map(list => ({ list, shape: "word", next: false }))], ranked: own.ranked || random(2) === 0,
    flag: moved.includes("y") ? "" : own.flag, tail: moved.includes("w") ? "none" : pick(["none", ...tails]), other: false };
};
/** The rules in which a name of the conditions has two kinds. @param {Body} body @param {Part[]} parts */
const mixes = ({ second }, parts) => !!second && [...second.nodes ?? listsOf(second).filter(list => list === "y" || list === "w")].some(name => parts.some(part => names(part).has(name)));

/** @type {Record<string, string>} */
const SHAPES = { word: "word", pair: '(word "g")', closed: '(word ["g"])', opened: '(["g"] word)', literal: '("g" word)' };
/** @param {Body} body */
const shown = body => {
  const items = body.options.map(({ list, shape, next }) => (list ? `$${list}:${SHAPES[shape]}` : '"x"') + (next ? ' "h"' : "")).join(body.ranked ? " ≻ " : " | ");
  const braces = `{(${items})${body.separator ? ' / ","' : ""}}`, list = body.nodes ? body.nodes.map(name => `[$${name}:word]`).join(" ") : body.optional ? `[${braces}]` : braces, elided = body.query ? " [+T] " : " ";
  const tail = { none: "", plain: " $w:tail", optional: " [$w:tail]", choice: ' ($w:tail ≻ "o")' }[body.tail];
  return `${{ "": "", optional: "[$y:flag] ", choice: '($y:flag ≻ "o") ' }[body.flag]}${body.first ? `${list}${elided}$z:head` : `$z:head${elided}${list}`}${tail}${body.end ? ' "d"' : ""}`;
};

/** @param {Body} body */
const textsOf = body => {
  const words = body.query ? QUERIED : PLAIN;
  const letters = [...words.word.map(([text]) => text), ...(body.query ? [] : [FAULT])];
  /** @param {Option} option @param {string} [word] */
  const item = ({ shape, next }, word = pick(letters)) => (shape === "gap" ? "x" : (shape === "literal" || shape === "opened" && random(2) ? "g" : "") + word +
    (shape === "pair" || shape === "closed" && random(2) ? "g" : "")) + (next && random(8) ? "h" : "");
  const some = () => item(pick(body.options)), between = body.separator ? "," : "";
  const lists = body.nodes ? ["", ...letters, ...Array.from({ length: 6 }, () => pick(letters) + pick(letters))] : ["", ...letters.map(word => item(body.options[0], word)), ...body.options.slice(1).map(option => item(option)), ...Array.from({ length: 6 }, () => some() + between + some()), some() + between + some() + between + some()];
  const tails = body.tail === "none" ? [""] : [body.tail === "choice" ? "o" : "", ...words.tail.map(([text]) => text)], elided = body.query ? ["", "T"] : [""];
  const all = words.head.flatMap(([head]) => lists.flatMap(list => elided.flatMap(stop => tails.map(tail =>
    (body.flag ? random(2) ? "y" : body.flag === "choice" ? "o" : "" : "") + (body.first ? list + stop + head : head + stop + list) + tail + (body.end ? "d" : "")))));
  // A head with no word, or with a word that fails, shows what waits for a
  // list. In a query, a longer head that reads the terminator shows it.
  const bare = body.first ? [] : body.query ? ["", "y"].flatMap(flag => ["abT", "abTb"].map(text => (body.flag ? flag || (body.flag === "choice" ? "o" : "") : "") + text + (body.tail === "plain" ? "c" : body.tail === "choice" ? "o" : "") + (body.end ? "d" : ""))) : words.head.flatMap(([head]) => ["", FAULT].flatMap(word => body.flag ? [`y${head}${word}`, `${body.flag === "choice" ? "o" : ""}${head}${word}`] : [head + word]));
  const letter = words.tail.map(([text]) => text), others = !body.other ? [] : letter.flatMap(m => (body.tail === "choice" ? letter : [""]).map(w => `;${body.flag === "choice" ? "y" : ""}${w}${m}`));
  return [...new Set([...others, ...bare, ...all.filter(() => random(body.query ? 8 : 4) === 0)])];
};

/**
 * The texts of a rule, each with the alternative that reads it. The model
 * gives the proofs, but not for an alternative with optional words in place
 * of the braces. A rule with that alternative alone gives its answers.
 * @param {Body} body
 * @param {Part[]} parts
 */
const casesOf = (body, parts) => {
  const { second } = body;
  return {
    cases: [...textsOf(body).map(text => ({ text, unit: body, ...proofs(body, parts, text) })),
      ...second && !second.nodes ? textsOf(second).map(text => ({ text: `;${text}`, unit: second, ...proofs(second, parts, `;${text}`, 1) })) : []],
    alone: second?.nodes ? textsOf(second).filter(() => random(2)).map(text => `;${text}`) : [],
  };
};

/** The verdict of a result, and the column of an error. @param {any} result @param {number} line @param {number} rules the number of the random rules @returns {[string, number]} */
function verdictOf(result, line, rules) {
  if (result.ok) return ["ok", 0];
  const { kind, message } = result.error;
  if (kind === "ambiguous") return ["tie", 0];
  if (kind === "rejected") return ["rejected", 0];
  // A refusal can name the rule instead of its condition.
  if (/recognizer cannot yet/.test(message)) return [/what the options of its ranked choice share/.test(message) ? "refused option" : "refused", 0];
  const place = /^p\.md:(\d+):(\d+): = requires comparable operands of one type$/.exec(message);
  assert.ok(place && (Number(place[1]) === line || Number(place[1]) > FIRST_LINE + 3 * rules), `${message}, not on line ${line}`);
  return ["error", Number(place[1]) === line ? Number(place[2]) : 0];
}

const HEADER = ["```jbogenbau", "%stage main", "%ambiguity-resolution greedy", "%const $C {Plain}"], FIRST_LINE = HEADER.length + 1;
/** @param {number} at */
const mark = at => String.fromCodePoint(0x4e00 + at);
/** Random rules with their conditions, and then the rules of the alternatives that stand alone. @param {boolean} query */
const randomRules = query => {
  const rules = Array.from({ length: RULES_OF_GRAMMAR }, () => randomRule(query));
  return { rules, all: [...rules, ...rules.flatMap(each => each.body.second?.nodes ? [{ ...each, rule: `";" ${shown(each.body.second)}`, of: each }] : [])] };
};
/** @param {boolean} query */
const randomRule = query => {
  const first = bodyOf(query), body = first.other || random(3) ? first : { ...first, second: secondOf(first) }, parts = PROFILE === "plain" ? plain(body) : Array.from({ length: 1 + random(random(2) ? 1 : 3) }, () => conjunct(body)).flat();
  /** @type {Map<number, number>} */
  const columns = new Map([[INNER, 0]]);
  let written = "";
  for (const part of parts) {
    if (written) written += " ∧ ";
    written += render(part, columns, 3 + written.length);
  }
  return { body, parts, columns, written, rule: (random(2) ? `(${shown(body)} ≻ "q")` : shown(body)) + (body.other ? ` | ";" ${choicesOf(body).map(name => name === "y" ? "$y:flag " : "$w:tail ").join("")}$m:tail` : body.second ? ` | ";" ${shown(body.second)}` : "") };
};
/** @param {ReturnType<typeof randomRules>["all"]} rules @param {string} top @param {string[]} more */
const pipelineOf = (rules, top, more) => loader.loadPipelineSources({ "p.md": [...HEADER, top,
  ...rules.flatMap(({ rule, written }, at) => [`%rule r${at} ${rule}`, "%conditions", `  ${written}`]), ...more, "```", ""].join("\n") }, "p.md");

test("random conditions around a list agree with a reading from left to right", () => {
  /** @type {Record<string, number>} */
  const counts = { ok: 0, tie: 0, rejected: 0, refused: 0, "refused option": 0, error: 0 };
  let kinds = 0;
  for (let round = 0; round < GRAMMARS; round++) {
    const { rules, all } = randomRules(false), pipeline = pipelineOf(all, `%rule text ${all.map((_, at) => `"${mark(at)}" r${at}`).join(" | ")}`, RULES);
    /** @param {number} at @param {string} text */
    const answer = (at, text) => verdictOf(pipeline.parse(mark(at) + text), FIRST_LINE + 3 + 3 * at, all.length);
    rules.forEach((each, at) => {
      const { body, parts, columns, written, rule } = each, { cases, alone } = casesOf(body, parts), twin = all.findIndex(other => "of" in other && other.of === each);
      kinds += mixes(body, parts) ? 1 : 0;
      for (const text of alone) {
        const own = answer(at, text);
        assert.deepEqual(own, answer(twin, text), `${rule} with ${written} on ${text}, against the second alternative alone`);
        counts[own[0]]++;
      }
      for (const { text, unit, faults, complete, blocked } of cases) {
        const [verdict, column] = answer(at, text);
        counts[verdict]++;
        const label = `${rule} with ${written} on ${text}: ${verdict} ${column}, against ${complete} proofs and errors ${JSON.stringify([...faults].map(([step, ids]) => [step, [...ids].map(id => columns.get(id))]))}`;
        const accepted = verdict === "ok" || verdict === "tie", refusable = blocked || chosen(unit);
        if (accepted) {
          // A refused or a private part has its own steps, so an error of the
          // direct reading need not occur there.
          assert.ok(!faults.size || refusable, label);
          assert.ok(complete > 1 ? verdict === "tie" || chosen(unit) : complete === 1 && verdict === "ok", label);
        } else if (!faults.size) assert.ok(complete ? refusable && verdict.startsWith("refused") : refusable || verdict === "rejected" || parts.some(canFail), label);
      }
    });
  }
  if (SEED !== FIXED) return;
  // Each verdict occurs, and refusals stay a small share.
  for (const [verdict, least] of Object.entries({ ok: 100, tie: 5, rejected: 400, refused: 20, error: 200 })) assert.ok(counts[verdict] >= least, JSON.stringify(counts));
  assert.ok(kinds >= 10, `${kinds} rules with two kinds of a name`);
  assert.ok(counts.refused * 4 < counts.ok + counts.tie + counts.rejected + counts.error, JSON.stringify(counts));
});

test("random conditions beside an elidable terminator give a query the same answer", () => {
  /** @type {Record<string, number>} */
  const counts = { ok: 0, rejected: 0, refused: 0, "refused option": 0 };
  let kinds = 0;
  for (let round = 0; round < GRAMMARS; round++) {
    const { rules, all } = randomRules(true), pipeline = pipelineOf(all, `%rule text ${all.map((_, at) => `"${mark(at)}" q${at}`).join(" | ")}`,
      [...all.flatMap((_, at) => [`%rule q${at} {any}`, `%conditions $.parse(r${at})`]), ...QUERY_RULES]);
    /** @param {number} at @param {string} text */
    const answer = (at, text) => {
      const tokens = [mark(at), ...text].map((letter, place) => ({ text: letter, props: letter === "T" ? { T: true } : {}, span: [place, place + 1], source: [place, place + 1] }));
      return verdictOf(pipeline.parse(mark(at) + text, /** @type {any} */ ({ tokens })), 0, all.length)[0];
    };
    rules.forEach((each, at) => {
      const { body, parts, written, rule } = each, { cases, alone } = casesOf(body, parts), twin = all.findIndex(other => "of" in other && other.of === each);
      kinds += mixes(body, parts) ? 1 : 0;
      for (const text of alone) assert.equal(answer(at, text), answer(twin, text), `${rule} with ${written} on ${text}, against the second alternative alone`);
      for (const { text, unit, complete, blocked } of cases) {
        const verdict = answer(at, text);
        counts[verdict]++;
        const label = `${rule} with ${written} on ${text}: ${verdict}, against ${complete} proofs`;
        if (verdict === "refused" && blocked || verdict === "refused option" && chosen(unit)) continue;
        assert.equal(verdict, complete ? "ok" : "rejected", label);
      }
    });
  }
  if (SEED !== FIXED) return;
  assert.ok(kinds >= 10, `${kinds} rules with two kinds of a name`);
  for (const [verdict, least] of Object.entries({ ok: 200, rejected: 400 })) assert.ok(counts[verdict] >= least, JSON.stringify(counts));
});
