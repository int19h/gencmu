// A test mode of the format 50 stage. After the choice of a parse, it
// checks the chosen tree against the written format 50 records, on the real
// bags. For each rule occurrence, it matches the written body of its
// alternative against the working children of the occurrence, binds the
// captures itself and checks the symbol tests of the body on the children.
// Of those routes, it keeps the one with the identity of the recognizer's
// candidate: the same binding of each capture to the same children, the
// same option of each ranked group, and the same instance of each call.
// It then evaluates each condition that applies on that route. Where no
// route has that identity, or a check of it fails, recognition and the
// stage disagree.
//
// The module reads no lowered production and no lowered test. It reads the
// candidate's identity from the occurrence, and checks it against the
// written body. A query, a neighbor test and a structural comparison run
// only through the recognizer, so the oracle refuses them, and so it does
// a read of a bag whose term holds one of them. Each refusal and each
// undecided check carries a typed reason. A thrown error on a condition or
// a test is a disagreement, unless it carries a reason. It runs only where
// a test sets hooks.oracle50.
import { GencmuError } from "../errors.js";
import { Evaluator } from "./evaluate.js";
import { rankedOnlyNames } from "./validate.js";

/**
 * @typedef {{stage: string, kind: string, rule: string, document?: string,
 *   at?: any, answer: boolean | null, detail: string}} Disagreement
 */

// The most routes that the oracle follows for one occurrence.
const ROUTE_LIMIT = 512;

// The reasons of a refused check: a decision that only the recognizer
// makes, a read of a bag that holds such a decision, a form that the late
// path cannot run, and a higher ranked option over other children.
export const REFUSED = Object.freeze({
  recognizer: "recognizer-only", bag: "recognizer-bag", late: "late-form", restoration: "late-restoration", higher: "higher-other-children",
});
// The reasons of an undecided check, each a limit of the oracle.
export const UNDECIDED = Object.freeze({ origin: "no-origin", routes: "route-limit", form: "body-form", higher: "higher-undecided", group: "ranked-group" });
const ORACLE_REFUSAL = "the oracle does not evaluate a query, a neighbor test or a structural read of the recognized proof";

// The methods that only the recognizer decides, as the late path asks it.
const RECOGNIZER_METHODS = new Set(["parse", "followed-by", "preceded-by", "without-elision", "without-elision-except"]);

/** @param {any} node */
function markerOnly(node) {
  return (node.method === "followed-by" || node.method === "preceded-by") &&
    node.args.length !== 0 && node.args.every((/** @type {any} */ target) => target.marker !== undefined);
}

/** A check that the oracle refuses, with its reason. */
class OracleRefusal extends Error {
  /** @param {string} reason @param {string} detail */
  constructor(reason, detail) {
    super(detail);
    this.reason = reason;
  }
}

/**
 * The reason of a refusal, or null for an error that is no refusal.
 * @param {unknown} error
 * @returns {string | null}
 */
function refusalReason(error) {
  if (error instanceof OracleRefusal) return error.reason;
  if (error instanceof GencmuError && typeof (/** @type {any} */ (error)).refusal === "string") return /** @type {any} */ (error).refusal;
  return null;
}

/**
 * @typedef {{kind: string, document?: string, statement?: any, path?: string | null, at: any, answer: boolean | null,
 *   option?: number, requirements?: (boolean | null)[]}} Evaluated
 */

/** @type {WeakMap<object, Map<object, string>>} the path of each operand in a statement */
const operandPaths = new WeakMap();

/**
 * The path of an operand in the record of its statement: the members and
 * the indices from the record down to it, joined by slashes.
 * @param {any} record
 * @param {any} target
 * @returns {string | null}
 */
export function operandPath(record, target) {
  if (!record || typeof record !== "object" || !target || typeof target !== "object") return null;
  let paths = operandPaths.get(record);
  if (!paths) {
    paths = new Map();
    /** @type {[any, string][]} */
    const pending = [[record, ""]];
    while (pending.length) {
      const [node, path] = /** @type {[any, string]} */ (pending.pop());
      if (!node || typeof node !== "object" || paths.has(node)) continue;
      paths.set(node, path);
      const entries = Array.isArray(node) ? node.map((item, index) => [String(index), item]) : Object.entries(node).filter(([key]) => key !== "at");
      for (const [key, value] of entries) if (value && typeof value === "object") pending.push([value, path ? `${path}/${key}` : key]);
    }
    operandPaths.set(record, paths);
  }
  return paths.get(target) ?? null;
}

/**
 * Checks the chosen tree of one stage.
 * @param {any} root the occurrence of the chosen tree
 * @param {any} data the stage data, with its evaluator
 * @param {string} stage the name of the stage
 * @param {any} owner the stage, which makes compound bindings
 * @returns {{checked: number, refused: Disagreement[], undecided: Disagreement[], disagreements: Disagreement[], higher: {checked: number, refused: number, undecided: number},
 *   evaluated: Evaluated[]}}
 */
export function checkChosenTree(root, data, stage, owner) {
  const result = {
    checked: 0, refused: /** @type {Disagreement[]} */ ([]), undecided: /** @type {Disagreement[]} */ ([]),
    disagreements: /** @type {Disagreement[]} */ ([]), higher: { checked: 0, refused: 0, undecided: 0 },
    // Each condition, symbol test and ranked choice that the oracle
    // evaluated, on the chosen routes and on the higher options, by its
    // identity: the document, the statement and the path of the operand in
    // the statement. Each has the answer that the oracle gave, or null for
    // a refusal or an error. A test of a mutated document reads where its
    // target ran (test/oracle-twins.js).
    evaluated: /** @type {Evaluated[]} */ ([]),
  };
  // The evaluator of the oracle refuses the reads that only the recognizer
  // runs, and it is the stage's evaluator in every other way.
  const evaluator = new Evaluator(Object.assign(Object.create(data), {
    lateQuery: (/** @type {string} */ kind, /** @type {any} */ node, /** @type {any} */ scope) => {
      if (kind === "truth" && markerOnly(node)) {
        const receiver = node.receiver ? evaluator.receiverOf(node,scope) : evaluator.item(node,scope);
        return node.method === "followed-by" ? receiver.span[1] === data.tokens.length : receiver.span[0] === 0;
      }
      throw new OracleRefusal(REFUSED.recognizer, ORACLE_REFUSAL);
    },
    readStructure: () => { throw new OracleRefusal(REFUSED.recognizer, ORACLE_REFUSAL); },
  }));
  evaluator.inputs = data.evaluator.inputs;
  const context = { data, evaluator, owner, stage, result, late: new WeakMap(), guards: new WeakMap() };
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (!node || (node.kind !== "rule" && node.kind !== "splice")) continue;
    for (let index = node.children.length - 1; index >= 0; index--) stack.push(node.children[index]);
    checkOccurrence(node, context);
    // Each engine membership that the node receives needs evidence
    // (docs/engine.md, "Load and specialization").
    checkEvidence(node, context);
  }
  return result;
}

/**
 * Records a disagreement for each node that receives an engine membership
 * without evidence, in a run of the oracle.
 * @param {any} node a rule or splice occurrence
 * @param {any} context
 */
function checkEvidence(node, context) {
  /** @type {string[]} */
  let lacking;
  try {
    const bag = node.bag();
    lacking = bag.keys().filter((/** @type {string} */ key) => key.startsWith("_") && !bag.evidenceOf(key));
  } catch (error) {
    // A bag that the late path cannot build gets its refusal from the
    // other checks of the node.
    if (error instanceof GencmuError) return;
    throw error;
  }
  if (!lacking.length) return;
  context.result.checked++;
  context.result.disagreements.push({ stage: context.stage, kind: "evidence", rule: node.rule ?? node.origin?.rule?.name ?? "a node",
    detail: `the node receives the engine membership ${lacking[0]}${lacking.length > 1 ? `, and ${lacking.length - 1} more` : ""} without evidence` });
}

/**
 * @param {any} node a rule or splice occurrence
 * @param {any} context
 */
function checkOccurrence(node, context) {
  const { result, stage } = context;
  const origin = node.origin;
  const report = (/** @type {Disagreement[]} */ list, /** @type {string} */ kind, /** @type {string} */ detail, /** @type {any} */ at, /** @type {string} */ reason = "") =>
    list.push({ stage, kind, rule: node.rule, document: origin?.document, at, answer: null, detail, ...(reason ? { reason } : {}) });
  if (!origin) {
    report(result.undecided, "occurrence", "the occurrence has no written origin", undefined, UNDECIDED.origin);
    return;
  }
  const expr = origin.alternative.expr;
  const kinds = captureKindsOf(expr);
  const matcher = new Matcher(node, context, kinds);
  let routes;
  try {
    routes = matcher.routes();
  } catch (error) {
    if (error instanceof OracleLimit) {
      report(result.undecided, "occurrence", error.message, origin.alternative.at, error.reason);
      return;
    }
    throw error;
  }
  // The recognizer's candidate names one route: its bindings and ranked
  // options. A route of the written body with another identity is not the
  // candidate, even where its tests and conditions hold.
  const candidate = node.recognized;
  const written = writtenGroups(expr);
  const exact = candidate ? routes.filter(route => sameIdentity(route, candidate, node, kinds, written)) : routes;
  if (routes.length && !exact.length) {
    report(result.disagreements, "identity", `the recognizer's bindings and ranked options match no route of the written body: ${shownIdentity(candidate, node, kinds)}`, origin.alternative.at);
    return;
  }
  // Each option that names its written group matches that group. Where the
  // evidence is missing, as for a candidate that the stage did not give or
  // an option that names no group, the routes that fit can assign the
  // options to other groups. Then the oracle cannot tell which one the
  // recognizer took. Each option that the candidate gives implies the
  // options above it, which count as undecided higher options.
  const complete = !!candidate && candidate.options.every((/** @type {any} */ choice) => namesGroup(choice, written));
  if (!complete && new Set(exact.map(route => groupAssignment(route, written))).size > 1) {
    report(result.undecided, "occurrence", candidate ? "the recognizer's ranked options fit more than one assignment of the written ranked groups"
      : "the recognizer gave no candidate, and the routes of the written body take other ranked groups", origin.alternative.at, UNDECIDED.group);
    result.higher.undecided += (candidate?.options ?? []).reduce((/** @type {number} */ total, /** @type {any} */ choice) => total + choice.option, 0);
    return;
  }
  routes = exact;
  const conditions = applicableConditions(origin.rule.conditions ?? [], kinds, expr);
  /** @type {any} */
  let best = null;
  for (const route of routes) {
    const verdict = judge(route, conditions, node, context);
    if (verdict.state === "holds") {
      best = verdict;
      break;
    }
    if (!best || rank(verdict.state) < rank(best.state)) best = verdict;
  }
  /** @param {any} item */
  const identified = item => {
    const { node: written, ...rest } = item;
    return { ...rest, document: origin.document, statement: origin.rule.at, path: operandPath(origin.rule, written) };
  };
  if (!best) {
    report(result.disagreements, "body", "the recognizer accepted the occurrence, and no route of its written body matches its children", origin.alternative.at);
    return;
  }
  result.checked += best.checked;
  for (const item of best.refused) report(result.refused, item.kind, item.detail, item.at, item.reason);
  for (const item of best.evaluated) result.evaluated.push(identified(item));
  for (const choice of best.route.options) result.evaluated.push(identified({ kind: "ranked", node: choice.group, at: choice.group.at, answer: true, option: choice.index }));
  if (best.state === "fails" || best.state === "error") {
    report(result.disagreements, best.failure.kind, best.failure.detail, best.failure.at);
    return;
  }
  // Each higher option gets its own result, also where a check of the
  // winner is undecided.
  higherOptions(best.route, conditions, node, context, identified);
}

/** @param {string} state */
function rank(state) {
  return state === "holds" ? 0 : state === "undecided" ? 1 : state === "error" ? 2 : 3;
}

/**
 * The verdict of one route: its symbol tests, then each condition that
 * applies to it. Its state is "holds", "undecided" for a refusal, "fails"
 * for a false answer, or "error" where the stage fails on a test or a
 * condition. An error gives no Boolean answer.
 * @param {any} route
 * @param {any[]} conditions
 * @param {any} node
 * @param {any} context
 */
function judge(route, conditions, node, context) {
  const verdict = { state: "holds", checked: 0, refused: /** @type {any[]} */ ([]), failure: /** @type {any} */ (null), route,
    evaluated: /** @type {any[]} */ ([]) };
  /** @param {string} state @param {string} kind @param {string} detail @param {any} at */
  const stop = (state, kind, detail, at) => {
    if (verdict.state !== "fails" && verdict.state !== "error") {
      verdict.failure = { kind, detail, at };
      verdict.state = state;
    }
  };
  for (const test of route.tests) {
    verdict.evaluated.push({ kind: "filter", node: test.node, at: test.at, answer: test.outcome === true ? true : test.outcome === false ? false : null,
      ...(test.requirements ? { requirements: test.requirements } : {}) });
    if (test.outcome === true) verdict.checked++;
    else if (test.outcome === "refused") {
      verdict.refused.push({ kind: "filter", detail: test.detail, at: test.at, reason: test.reason });
      if (verdict.state === "holds") verdict.state = "undecided";
    } else stop(test.outcome === "error" ? "error" : "fails", "filter", test.detail, test.at);
  }
  if (verdict.state === "fails" || verdict.state === "error") return verdict;
  const scope = routeScope(route, node, context);
  for (const { written, condition, names } of conditions) {
    if (!applies(names, route)) continue;
    let answer;
    try {
      answer = condition === false ? false : context.evaluator.truth(condition, scope);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const reason = refusalReason(error);
      if (reason !== null) {
        verdict.refused.push({ kind: "condition", detail: message, at: written.at, reason });
        verdict.evaluated.push({ kind: "condition", node: written, at: written.at, answer: null });
        if (verdict.state === "holds") verdict.state = "undecided";
        continue;
      }
      verdict.evaluated.push({ kind: "condition", node: written, at: written.at, answer: null });
      stop("error", "condition", `the recognizer held the condition, and the stage fails on it: ${message}`, written.at);
      return verdict;
    }
    verdict.evaluated.push({ kind: "condition", node: written, at: written.at, answer: answer === true });
    if (answer !== true) {
      stop("fails", "condition", "the recognizer held the condition, and the stage gives false", written.at);
      return verdict;
    }
    verdict.checked++;
  }
  return verdict;
}

/**
 * For each ranked group of the chosen route, each higher option that
 * matches the same children must fail: its symbol tests or the conditions
 * that read its own captures. Otherwise recognition rejected an option
 * that qualifies.
 * @param {any} route
 * @param {any[]} conditions
 * @param {any} node
 * @param {any} context
 * @param {(item: any) => Evaluated} identified the identity of an evaluated record
 */
function higherOptions(route, conditions, node, context, identified) {
  const { result } = context;
  for (const choice of route.options) {
    for (let index = 0; index < choice.index; index++) {
      const option = choice.group.ranked[index];
      const matcher = new Matcher(node, context, route.kinds);
      /** @param {boolean | null} answer */
      const evaluated = answer => result.evaluated.push(identified({ kind: "ranked", node: choice.group, at: choice.group.at, answer, option: index }));
      let routes;
      try {
        routes = matcher.over(option, choice.start, choice.end, route);
      } catch (error) {
        if (!(error instanceof OracleLimit)) throw error;
        evaluated(null);
        result.higher.undecided++;
        result.undecided.push({ stage: context.stage, kind: "ranked", rule: node.rule, document: node.origin.document, at: choice.group.at,
          answer: null, detail: error.message, reason: UNDECIDED.higher });
        continue;
      }
      // A higher option that cannot read the same children could read
      // other children, which the oracle cannot recognize.
      if (!routes.length) {
        evaluated(null);
        result.higher.refused++;
        result.refused.push({ stage: context.stage, kind: "ranked", rule: node.rule, document: node.origin.document, at: choice.group.at,
          answer: null, detail: `option ${index + 1} of a ranked choice cannot read the children of option ${choice.index + 1}`, reason: REFUSED.higher });
        continue;
      }
      const own = rankedNames(option);
      const relevant = conditions.filter(({ names }) => [...names].some(name => own.has(name)));
      // The check is decided only where each route gives a Boolean answer:
      // it holds, which recognition should have taken, or it fails. A
      // refusal leaves it refused, and an error of the stage leaves it
      // undecided, since an error is no answer.
      let refused = false;
      let failed = false;
      for (const other of routes) {
        const verdict = judge(other, relevant, node, context);
        for (const item of verdict.evaluated) result.evaluated.push(identified(item));
        if (verdict.state === "holds") {
          evaluated(true);
          result.higher.checked++;
          result.disagreements.push({ stage: context.stage, kind: "ranked", rule: node.rule, document: node.origin.document,
            at: choice.group.at, answer: null,
            detail: `the recognizer rejected option ${index + 1} of a ranked choice, and its tests and conditions hold on the children of option ${choice.index + 1}` });
          return;
        }
        if (verdict.state === "undecided") refused = true;
        if (verdict.state === "error") failed = true;
      }
      if (failed) {
        evaluated(null);
        result.higher.undecided++;
        result.undecided.push({ stage: context.stage, kind: "ranked", rule: node.rule, document: node.origin.document, at: choice.group.at,
          answer: null, detail: `the stage fails on a check of option ${index + 1} of a ranked choice`, reason: UNDECIDED.higher });
      } else if (refused) {
        evaluated(null);
        result.higher.refused++;
        result.refused.push({ stage: context.stage, kind: "ranked", rule: node.rule, document: node.origin.document, at: choice.group.at,
          answer: null, detail: `option ${index + 1} of a ranked choice reads a check that the oracle refuses`, reason: REFUSED.recognizer });
      } else {
        evaluated(false);
        result.higher.checked++;
      }
    }
  }
}

/**
 * The scope of the conditions of a route: the occurrence and the captures
 * that the route binds.
 * @param {any} route
 * @param {any} node
 * @param {any} context
 */
function routeScope(route, node, context) {
  const captures = new Map();
  for (const [name, kind] of route.kinds) {
    const values = route.bindings.get(name) ?? [];
    if (kind === "list") captures.set(name, values.map((/** @type {any} */ value) => guarded(bindingNode(value, node, context), context)));
    else if (values.length) captures.set(name, guarded(bindingNode(values[0], node, context), context));
  }
  return { node: guarded(node, context), captures, declared: new Set(route.kinds.keys()), items: [], names: new Map(), document: node.origin.document, shared: true };
}

/**
 * Whether the bag of an occurrence holds a decision that only the
 * recognizer makes: a term of its alternative or the stage defaults use a
 * query, a neighbor test or a structural comparison, or the bag reads a
 * child whose bag does.
 * @param {any} node
 * @param {any} context
 * @returns {boolean}
 */
function usesRecognizer(node, context) {
  if (!node || (node.kind !== "rule" && node.kind !== "splice")) return false;
  if (context.late.has(node)) return context.late.get(node);
  context.late.set(node, false);
  const origin = node.origin;
  const own = !origin || holdsRecognizerForm(origin.rule?.term, context) || holdsRecognizerForm(origin.alternative?.term, context) ||
    holdsRecognizerForm({ const: "DEFAULTS" }, context);
  const late = own || (node.children ?? []).some((/** @type {any} */ child) => usesRecognizer(child, context)) ||
    (node.primary ? usesRecognizer(node.primary, context) : false);
  context.late.set(node, late);
  return late;
}

/**
 * Whether an expression uses a form that only the recognizer decides, also
 * through the constants and the functions that it reads. The static
 * evaluator follows each name by the version that its use selects
 * (docs/notation.md, "Constants").
 * @param {any} node
 * @param {any} context
 * @returns {boolean}
 */
function holdsRecognizerForm(node, context) {
  return reaches(node, context.data.constants ?? new Map(), (/** @type {any} */ current) =>
    RECOGNIZER_METHODS.has(current.method) && !markerOnly(current) || current.op === "≅" || current.op === "≇");
}

/**
 * Whether an expression, or a version of a constant that it names, holds a
 * node that a test admits. The walk follows every version of each name.
 * @param {any} root
 * @param {Map<string, {record: any}[]>} constants
 * @param {(node: any) => boolean} visit
 * @returns {boolean}
 */
function reaches(root, constants, visit) {
  const pending = [root];
  const seen = new Set();
  while (pending.length) {
    const node = pending.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) pending.push(item);
      continue;
    }
    if (visit(node)) return true;
    for (const field of ["const", "constant", "apply"]) {
      const name = node[field];
      if (typeof name !== "string" || name === "INPUTS" || seen.has(name)) continue;
      seen.add(name);
      for (const version of constants.get(name) ?? []) pending.push(version.record.value);
    }
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push(value);
  }
  return false;
}

/**
 * A node for the scope of a condition. Its bag, and the bags of the nodes
 * below it, refuse to give a decision that only the recognizer makes.
 * @param {any} node
 * @param {any} context
 * @returns {any}
 */
function guarded(node, context) {
  if (!node || typeof node !== "object" || (node.kind !== "rule" && node.kind !== "splice")) return node;
  const known = context.guards.get(node);
  if (known) return known;
  const proxy = new Proxy(node, {
    get(target, property) {
      if (property === "bag") {
        return () => {
          if (usesRecognizer(target, context)) {
            throw new OracleRefusal(REFUSED.bag, `the bag of ${target.rule} at [${target.span}] holds a decision that only the recognizer makes`);
          }
          return target.bag();
        };
      }
      if (property === "children") return target.children.map((/** @type {any} */ child) => guarded(child, context));
      const value = Reflect.get(target, property, target);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  context.guards.set(node, proxy);
  return proxy;
}

/**
 * The ranked choices of a written body, in the order in which the
 * recognizer numbers the ranked groups of its alternative: each choice
 * before the choices inside it, and the operands in written order.
 * @param {any} expr
 * @returns {any[]}
 */
export function writtenGroups(expr) {
  /** @type {any[]} */
  const found = [];
  /** @param {any} node */
  const visit = node => {
    if (!node || typeof node !== "object") return;
    if (node.ranked) found.push(node);
    for (const key of ["seq", "choice", "ranked", "and"]) if (Array.isArray(node[key])) node[key].forEach(visit);
    for (const key of ["expr", "primary", "optional", "repeat", "separator"]) if (node[key] && typeof node[key] === "object") visit(node[key]);
  };
  visit(expr);
  return found;
}

/**
 * Whether an option of the candidate names its written group. The
 * recognizer names a group by its order among the groups of the
 * alternative, which holds where it counts as many groups as the body has.
 * @param {{group?: number, groups?: number}} choice
 * @param {any[]} written
 */
function namesGroup(choice, written) {
  return typeof choice.group === "number" && choice.groups === written.length;
}

/**
 * Whether each option of the candidate matches a distinct option of a
 * route: the same tokens and index, and the same written group where the
 * option names one.
 * @param {{group: number | null, tokens: string, option: number}[]} chosen
 * @param {{group: number, tokens: string, option: number}[]} taken
 */
function optionsMatch(chosen, taken) {
  if (chosen.length !== taken.length) return false;
  const used = taken.map(() => false);
  /** @param {number} index @returns {boolean} */
  const visit = index => {
    if (index === chosen.length) return true;
    const want = chosen[index];
    for (let at = 0; at < taken.length; at++) {
      const have = taken[at];
      if (used[at] || have.tokens !== want.tokens || have.option !== want.option || want.group !== null && have.group !== want.group) continue;
      used[at] = true;
      if (visit(index + 1)) return true;
      used[at] = false;
    }
    return false;
  };
  return visit(0);
}

/**
 * The written group, the tokens and the option of each ranked choice of a
 * route, as one key.
 * @param {any} route
 * @param {any[]} written
 */
function groupAssignment(route, written) {
  return route.options.map((/** @type {any} */ choice) => `${written.indexOf(choice.group)}:${choice.start}:${choice.end}:${choice.index}`).sort().join("|");
}

/**
 * Whether a route has the identity of the recognizer's candidate: the same
 * children for each binding of a written capture, and the same option of
 * each ranked group over the same tokens. Where an option names its
 * written group, the group must match too.
 * @param {any} route
 * @param {{bindings: {name: string, start: number, end: number}[], options: {option: number, start: number, end: number, group?: number, groups?: number}[]}} candidate
 * @param {any} node
 * @param {Map<string, string>} kinds
 * @param {any[]} written the ranked choices of the written body (writtenGroups)
 */
function sameIdentity(route, candidate, node, kinds, written) {
  const recognized = [...new Set(candidate.bindings.filter(binding => kinds.has(binding.name)).map(binding => `${binding.name}:${binding.start}:${binding.end}`))].sort();
  /** @type {string[]} */
  const own = [];
  for (const [name, values] of route.bindings) {
    for (const value of values) {
      if (value.compound) own.push(`${name}:${value.start}:${value.end}`);
      else {
        const index = node.children.indexOf(value.node);
        own.push(`${name}:${index}:${index + 1}`);
      }
    }
  }
  if (recognized.join("|") !== [...new Set(own)].sort().join("|")) return false;
  /** @param {number} start @param {number} end */
  const tokens = (start, end) => start < end
    ? [node.children[start].span[0], node.children[end - 1].span[1]]
    : [start > 0 ? node.children[start - 1].span[1] : node.span[0], start > 0 ? node.children[start - 1].span[1] : node.span[0]];
  const taken = route.options.map((/** @type {any} */ choice) => {
    const [from, to] = tokens(choice.start, choice.end);
    return { group: written.indexOf(choice.group), tokens: `${from}:${to}`, option: choice.index };
  });
  const chosen = candidate.options.map(choice => ({ group: namesGroup(choice, written) ? /** @type {number} */ (choice.group) : null,
    tokens: `${choice.start}:${choice.end}`, option: choice.option }));
  return optionsMatch(chosen, taken);
}

/**
 * The candidate's identity, for a message.
 * @param {any} candidate
 * @param {any} node
 * @param {Map<string, string>} kinds
 */
function shownIdentity(candidate, node, kinds) {
  const bindings = candidate.bindings.filter((/** @type {any} */ binding) => kinds.has(binding.name))
    .map((/** @type {any} */ binding) => `$${binding.name} on children ${binding.start} to ${binding.end}`);
  const options = candidate.options.map((/** @type {any} */ choice) =>
    `option ${choice.option + 1}${typeof choice.group === "number" ? ` of ranked choice ${choice.group + 1}` : ""} on tokens ${choice.start} to ${choice.end}`);
  return [...bindings, ...options].join(", ") || `the children of ${node.rule}`;
}

/**
 * The node of a binding: a child, or a compound binding over a run of the
 * children, which the stage makes as it does for the recognizer's bindings.
 * @param {any} value
 * @param {any} node
 * @param {any} context
 */
function bindingNode(value, node, context) {
  if (!value.compound) return value.node;
  if (value.made) return value.made;
  const span = value.start < value.end
    ? [node.children[value.start].span[0], node.children[value.end - 1].span[1]]
    : [value.point, value.point];
  const made = context.owner.compoundOccurrence({ name: value.name, start: value.start, end: value.end, span, compound: true },
    node.children, node.origin, context.data);
  made.primary = node.primary && made.children.includes(node.primary) ? node.primary : null;
  value.made = made;
  return made;
}

/**
 * The conditions of a statement, each simplified for the names that the
 * alternative declares, with the names that it reads.
 * @param {any[]} written
 * @param {Map<string, string>} kinds
 * @param {any} expr
 */
function applicableConditions(written, kinds, expr) {
  const declared = new Set(kinds.keys());
  const ranked = rankedOnlyNames(expr);
  const list = [];
  for (const item of written) {
    // The loader simplifies the presence tests of the names that this
    // alternative does not declare. The clause applies where the
    // alternative declares every name that remains (docs/notation.md,
    // "Conditions").
    const condition = simplified(item, declared);
    if (condition === true) continue;
    const names = capturesOf(condition === false ? item : condition);
    if (condition !== false && [...names].some(name => !declared.has(name))) continue;
    list.push({ written: item, condition, names, ranked: new Set([...names].filter(name => ranked.has(name))) });
  }
  return list;
}

/**
 * Whether a condition applies on a route: each name that only a ranked
 * option declares belongs to an option that the route took.
 * @param {Set<string>} names
 * @param {any} route
 */
function applies(names, route) {
  for (const name of names) if (route.privateNames.has(name) && !route.taken.has(name)) return false;
  return true;
}

/**
 * The capture names that the options of a ranked choice declare, each in
 * one option alone.
 * @param {any} option
 */
function rankedNames(option) {
  // A name that only a ranked choice nested in the option declares belongs
  // to that choice, whose own option the route records.
  const nested = rankedOnlyNames(option);
  return new Set([...captureKindsOf(option).keys()].filter(name => !nested.has(name)));
}

class OracleLimit extends Error {
  /** @param {string} message @param {string} [reason] */
  constructor(message, reason = UNDECIDED.routes) {
    super(message);
    this.reason = reason;
  }
}

// A route of a body over the children of an occurrence: the next child,
// the bindings so far, the symbol tests with their outcomes, the ranked
// options taken, and the names that a taken option declares.
/**
 * @typedef {{at: number, bindings: Map<string, any[]>, tests: any[], options: any[], taken: Set<string>}} Route
 */

class Matcher {
  /**
   * @param {any} node
   * @param {any} context
   * @param {Map<string, string>} kinds
   */
  constructor(node, context, kinds) {
    this.node = node;
    this.children = node.children;
    this.context = context;
    this.kinds = kinds;
    this.count = 0;
    this.scope = { node, items: [], names: new Map(), document: node.origin?.document };
    this.privateNames = rankedOnlyNames(node.origin.alternative.expr);
  }

  /** The complete routes of the alternative over all the children. */
  routes() {
    const start = { at: 0, bindings: new Map(), tests: [], options: [], taken: new Set() };
    return this.match(this.node.origin.alternative.expr, [start], true)
      .filter(route => route.at === this.children.length)
      .map(route => this.finish(route));
  }

  /**
   * The complete routes of one ranked option over a run of the children,
   * with the bindings of the rest of a chosen route.
   * @param {any} option
   * @param {number} start
   * @param {number} end
   * @param {any} outer
   */
  over(option, start, end, outer) {
    const begin = { at: start, bindings: new Map(), tests: [], options: [], taken: new Set() };
    return this.match(option, [begin], false)
      .filter(route => route.at === end)
      .map(route => this.finish({ ...route, bindings: merged(outer.bindings, route.bindings),
        taken: new Set([...outer.taken, ...rankedNames(option), ...route.taken]) }));
  }

  /** @param {Route} route */
  finish(route) {
    return { ...route, kinds: this.kinds, privateNames: this.privateNames };
  }

  /**
   * Each route that continues the given routes over one body record.
   * @param {any} expr
   * @param {Route[]} routes
   * @param {boolean} top whether the record is the whole alternative
   * @returns {Route[]}
   */
  match(expr, routes, top = false) {
    if (!routes.length) return routes;
    this.count += routes.length;
    if (this.count > ROUTE_LIMIT * 64) throw new OracleLimit("the oracle stops at its limit of routes");
    if (!expr || typeof expr !== "object") return [];
    if (expr.seq) {
      let current = routes;
      for (const part of expr.seq) current = this.match(part, current);
      return current;
    }
    if (expr.choice) return expr.choice.flatMap((/** @type {any} */ part) => this.match(part, routes));
    if (expr.ranked) {
      return expr.ranked.flatMap((/** @type {any} */ part, /** @type {number} */ index) => routes.flatMap(route => {
        const names = rankedNames(part);
        return this.match(part, [route]).map(next => ({
          ...next, options: [...next.options, { group: expr, index, start: route.at, end: next.at }],
          taken: new Set([...next.taken, ...names]),
        }));
      }));
    }
    if (expr.and) return this.subsets(expr.and, routes);
    if (expr.empty) return routes;
    if (expr.marker) return routes.filter(route => {
      const gap = route.at ? this.children[route.at - 1].span[1] : this.node.span[0];
      return gap === (expr.marker === "⊢" ? 0 : this.context.data.tokens.length);
    });
    if (expr.primary) return this.match(expr.primary, routes);
    if (expr.optional) return this.optional(expr, routes);
    if (expr.repeat) {
      if (expr.chain) return top ? this.chain(expr, routes) : [];
      return this.repeat(expr.repeat, expr.separator, routes);
    }
    if (expr.capture !== undefined && expr.expr) return this.capture(expr, routes);
    if (expr.test !== undefined) return this.tested(expr, routes);
    if (expr.remainder || expr.param !== undefined) throw new OracleLimit(`the oracle cannot yet match the body form ${JSON.stringify(Object.keys(expr))}`, UNDECIDED.form);
    return routes.flatMap(route => {
      const child = this.children[route.at];
      return child && this.symbol(expr, child) ? [{ ...route, at: route.at + 1 }] : [];
    });
  }

  /**
   * An ordered subset: one operand or more, in their written order.
   * @param {any[]} parts
   * @param {Route[]} routes
   */
  subsets(parts, routes) {
    /** @type {Route[]} */
    const out = [];
    /** @type {[number, Route[], boolean][]} */
    const pending = [[0, routes, false]];
    while (pending.length) {
      const [index, current, some] = /** @type {[number, Route[], boolean]} */ (pending.pop());
      if (index === parts.length) {
        if (some) for (const route of current) out.push(route);
        continue;
      }
      pending.push([index + 1, current, some]);
      const taken = this.match(parts[index], current);
      if (taken.length) pending.push([index + 1, taken, true]);
    }
    return out;
  }

  /**
   * An optional: absent, written, or for an elidable optional, an omitted
   * head leaf.
   * @param {any} expr
   * @param {Route[]} routes
   */
  optional(expr, routes) {
    const written = this.match(expr.optional, routes);
    if (!expr.elidable) return [...routes, ...written];
    const head = headTerminal(expr.optional);
    const omitted = routes.flatMap(route => {
      const child = this.children[route.at];
      if (!child || child.kind !== "elided" || child.terminal !== head) return [];
      // An omitted head binds no capture, since a binder inside the
      // optional names a written terminal only.
      return [{ ...route, at: route.at + 1 }];
    });
    return [...routes, ...written, ...omitted];
  }

  /**
   * One item or more, with a separator between items.
   * @param {any} item
   * @param {any} separator
   * @param {Route[]} routes
   */
  repeat(item, separator, routes) {
    // An item reads one child at least, so each round moves on.
    const out = [];
    let frontier = this.match(item, routes);
    for (let round = 0; frontier.length && round <= this.children.length; round++) {
      for (const route of frontier) out.push(route);
      if (out.length > ROUTE_LIMIT) throw new OracleLimit("the oracle stops at its limit of routes");
      const next = separator ? this.match(separator, frontier) : frontier;
      frontier = this.match(item, next);
    }
    return out;
  }

  /**
   * A chain: its base level, or an inner level of the same rule with a
   * separator and an item.
   * @param {any} expr
   * @param {Route[]} routes
   */
  chain(expr, routes) {
    const base = this.match(expr.repeat, routes);
    const level = (/** @type {Route[]} */ current) => current.flatMap(route => {
      const child = this.children[route.at];
      return child && (child.kind === "rule" || child.kind === "splice") && child.rule === this.node.rule ? [{ ...route, at: route.at + 1 }] : [];
    });
    const sep = (/** @type {Route[]} */ current) => expr.separator ? this.match(expr.separator, current) : current;
    const inner = expr.chain === "left"
      ? this.match(expr.repeat, sep(level(routes)))
      : level(sep(this.match(expr.repeat, routes)));
    return [...base, ...inner];
  }

  /**
   * A capture binds a child, or a compound binding over the children of
   * one visit of its operand.
   * @param {any} expr
   * @param {Route[]} routes
   */
  capture(expr, routes) {
    const compound = isCompound(expr.expr);
    return routes.flatMap(route => this.match(expr.expr, [route]).map(next => {
      const value = compound
        ? { compound: true, name: expr.capture, start: route.at, end: next.at, point: this.point(route.at) }
        : { node: this.children[route.at] };
      const bindings = new Map(next.bindings);
      bindings.set(expr.capture, [...(bindings.get(expr.capture) ?? []), value]);
      return { ...next, bindings };
    }));
  }

  /**
   * The place of an empty compound binding: the end of the child before
   * it, or the start of the occurrence.
   * @param {number} at
   */
  point(at) {
    return at > 0 ? this.children[at - 1].span[1] : this.node.span[0];
  }

  /**
   * A tested symbol: the symbol, then its test on the child that it reads.
   * @param {any} expr
   * @param {Route[]} routes
   */
  tested(expr, routes) {
    return routes.flatMap(route => this.match(expr.expr, [route]).map(next => {
      const child = this.children[route.at];
      return { ...next, tests: [...next.tests, this.test(expr, child)] };
    }));
  }

  /**
   * The outcome of a symbol test on a child, from its real bag.
   * @param {any} expr
   * @param {any} child
   */
  test(expr, child) {
    const shown = `the test at ${expr.at?.join?.(":") ?? "?"} on ${child.rule ?? child.terminal} at [${child.span}]`;
    if (usesRecognizer(child, this.context)) {
      return { outcome: "refused", detail: `${shown} reads a bag that holds a decision that only the recognizer makes`, at: expr.at, reason: REFUSED.bag, node: expr };
    }
    try {
      const bag = child.bag();
      if (expr.test === "tags") {
        // Each requirement gets its own answer, so that a test of one
        // requirement reads it.
        /** @type {boolean[]} */
        const requirements = [];
        let failure = null;
        for (const requirement of expr.requirements) {
          let answer = true;
          for (const key of this.requirementKeys(requirement.value)) {
            const held = key === "_Elided" ? child.kind === "elided" : bag.has(key);
            if (held === requirement.negated) {
              answer = false;
              failure ??= `the recognizer held ${shown}, and its bag fails it on ${key}`;
              break;
            }
          }
          requirements.push(answer);
        }
        if (failure) return { outcome: false, detail: failure, at: expr.at, node: expr, requirements };
        return { outcome: true, at: expr.at, node: expr, requirements };
      }
      const value = bag.value("value");
      const expected = this.context.evaluator.string(expr.value, this.scope);
      const equal = value === expected;
      if (equal !== (expr.test === "=")) return { outcome: false, detail: `the recognizer held ${shown}, and its value is ${JSON.stringify(value)}`, at: expr.at, node: expr };
      return { outcome: true, at: expr.at, node: expr };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const reason = refusalReason(error);
      if (reason !== null) return { outcome: "refused", detail: message, at: expr.at, reason, node: expr };
      return { outcome: "error", detail: `the recognizer held ${shown}, and the stage fails on it: ${message}`, at: expr.at, node: expr };
    }
  }

  /**
   * The keys that a requirement names: a tag, or the keys of a key-set
   * constant.
   * @param {any} value
   * @returns {string[]}
   */
  requirementKeys(value) {
    if (value.tag !== undefined) return [value.tag];
    const keys = this.context.evaluator.evaluate(value, this.scope);
    return keys.keys();
  }

  /**
   * Whether a child is an occurrence of a symbol.
   * @param {any} expr
   * @param {any} child
   */
  symbol(expr, child) {
    if (expr.ref !== undefined) {
      const name = expr.ref;
      if (isTerminalTag(name)) {
        if (child.kind === "elided") return child.terminal === name;
        return child.kind === "token" && child.bag().has(name);
      }
      return child.kind === "rule" && child.rule === name;
    }
    if (expr.call !== undefined) return child.kind === "rule" && this.sameInstance(child, expr);
    if (expr.splice) {
      if (child.kind !== "splice") return false;
      const target = expr.splice;
      return target.ref !== undefined ? child.rule === target.ref : this.sameInstance(child, target);
    }
    if (expr.wildcard) return child.kind === "token";
    // A string argument of an instance stands in its body as the string.
    if (expr.string !== undefined) return child.kind === "token" && child.bag().value("value") === expr.string;
    if (expr.literal !== undefined) {
      if (child.kind !== "token") return false;
      return child.bag().value("value") === this.context.evaluator.string(expr.literal, this.scope);
    }
    if (expr.range) {
      if (child.kind !== "token") return false;
      const value = child.bag().value("value");
      const [low, high] = expr.range.map((/** @type {any} */ bound) => this.context.evaluator.string(bound, this.scope));
      if (typeof value !== "string" || [...value].length !== 1) return false;
      const code = /** @type {number} */ (value.codePointAt(0));
      return code >= /** @type {number} */ (low.codePointAt(0)) && code <= /** @type {number} */ (high.codePointAt(0));
    }
    throw new OracleLimit(`the oracle cannot yet match the body form ${JSON.stringify(Object.keys(expr))}`, UNDECIDED.form);
  }

  /**
   * Whether a rule occurrence is the instance that a written call names:
   * the same template and the same written arguments, without their
   * positions. The arguments of an instance are those of the written call
   * that made it, which the stage keeps by its place.
   * @param {any} child
   * @param {any} call
   */
  sameInstance(child, call) {
    const lhs = child.derivation?.production?.spliceOf ?? child.derivation?.production?.lhs;
    const instance = this.context.data.grammar?.instances?.find((/** @type {any} */ item) => (item.name ?? item.canonical) === lhs);
    if (!instance || instance.call?.call !== call.call || instance.call.args.length !== call.args.length) return false;
    // Each argument of the written call against the argument of the
    // instance, both in the plain form of an argument key.
    for (let index = 0; index < call.args.length; index++) {
      const written = argumentKey(call.args[index]);
      const actual = argumentKey(instance.call.args[index]);
      if (written === null || actual === null) {
        throw new OracleLimit(`the oracle cannot yet tell the instance of a call of ${call.call} by argument ${index + 1}`, UNDECIDED.form);
      }
      if (written !== actual) return false;
    }
    return true;
  }
}

/**
 * The bindings of a chosen route with those of an option over its run.
 * @param {Map<string, any[]>} outer
 * @param {Map<string, any[]>} inner
 */
function merged(outer, inner) {
  const bindings = new Map(outer);
  for (const [name, values] of inner) bindings.set(name, values);
  return bindings;
}

/**
 * The key of an argument of a call, from its written record or from the
 * record of an instance: a string, a tag, a rule, a constant, a call, or a
 * union of these, with unions flattened. Null for any other form, which
 * the oracle cannot yet compare.
 * @param {any} arg
 * @returns {string | null}
 */
function argumentKey(arg) {
  /** @param {any} node @returns {any} */
  const plain = node => {
    if (!node || typeof node !== "object") return null;
    if (node.expression !== undefined) return plain(node.expression);
    if (node.literal !== undefined) return plain(node.literal);
    if (typeof node.string === "string") return { string: node.string };
    if (typeof node.tag === "string") return { tag: node.tag };
    if (typeof node.rule === "string") return { rule: node.rule };
    if (typeof node.const === "string") return { const: node.const };
    if (typeof node.call === "string" && Array.isArray(node.args)) {
      const args = node.args.map(plain);
      return args.includes(null) ? null : { call: node.call, args };
    }
    // A key set of bare tags is the union of its tags.
    if (Array.isArray(node.bag)) {
      if (!node.bag.every((/** @type {any} */ entry) => entry.kind === "bare" && !entry.gates?.length && !entry.guard)) return null;
      const tags = node.bag.map((/** @type {any} */ entry) => ({ tag: entry.key }));
      return tags.length === 1 ? tags[0] : { union: tags };
    }
    if (Array.isArray(node.union)) {
      const parts = node.union.map(plain);
      if (parts.includes(null)) return null;
      return { union: parts.flatMap((/** @type {any} */ part) => part.union ?? [part]) };
    }
    return null;
  };
  const key = plain(arg);
  return key === null ? null : JSON.stringify(key);
}

/** @param {string} name */
function isTerminalTag(name) {
  return /^[A-Z_]/.test(name);
}

/**
 * The head terminal of the body of an elidable optional.
 * @param {any} body
 * @returns {string | undefined}
 */
function headTerminal(body) {
  let current = body;
  while (current) {
    if (current.seq) current = current.seq[0];
    else if (current.capture !== undefined && current.expr) current = current.expr;
    else if (current.test !== undefined) current = current.expr;
    else if (current.primary) current = current.primary;
    else return current.ref;
  }
  return undefined;
}

/** @param {any} expr */
function isCompound(expr) {
  return Boolean(expr.seq || expr.choice || expr.ranked || expr.and || expr.optional || (expr.repeat && !expr.chain));
}

/**
 * The capture slots of a body: one node, or a list, as the stage gives
 * them. A compound operand is one node for each visit too.
 * @param {any} body
 * @returns {Map<string, string>}
 */
function captureKindsOf(body) {
  return captureKindsCache.get(body) ?? computeKinds(body);
}

/** @type {WeakMap<object, Map<string, string>>} */
const captureKindsCache = new WeakMap();
/** @type {(body: any) => Map<string, string>} */
let kindsOf = () => new Map();

/**
 * @param {any} body
 */
function computeKinds(body) {
  const kinds = kindsOf(body);
  if (body && typeof body === "object") captureKindsCache.set(body, kinds);
  return kinds;
}

/**
 * Sets the function that gives the capture slots of a body. The stage
 * owns it, and the oracle reads it.
 * @param {(body: any) => Map<string, string>} fn
 */
export function setCaptureKinds(fn) {
  kindsOf = fn;
}

/**
 * A clause with each presence test of an undeclared name as false, and the
 * truth operators around it folded: true, false or the clause.
 * @param {any} node
 * @param {Set<string>} declared
 * @returns {any}
 */
function simplified(node, declared) {
  if (!node || typeof node !== "object") return node;
  const presence = node.capture !== undefined && node.capture !== "" ? node.capture
    : node.method === "present" && node.receiver?.capture !== undefined && node.receiver.capture !== "" ? node.receiver.capture : null;
  if (presence !== null) return declared.has(presence) ? node : false;
  if (node.not !== undefined) {
    const inner = simplified(node.not, declared);
    return inner === true ? false : inner === false ? true : { ...node, not: inner };
  }
  if (Array.isArray(node.all) || Array.isArray(node.any)) {
    const conjunction = Array.isArray(node.all);
    const parts = [];
    for (const item of node.all ?? node.any) {
      const part = simplified(item, declared);
      if (part === !conjunction) return !conjunction;
      if (part !== conjunction) parts.push(part);
    }
    if (!parts.length) return conjunction;
    return parts.length === 1 ? parts[0] : { ...node, [conjunction ? "all" : "any"]: parts };
  }
  if (node.if !== undefined) {
    const test = simplified(node.if, declared);
    if (node.else === undefined) {
      if (test === false) return true;
      const then = simplified(node.then, declared);
      if (then === true) return true;
      if (test === true) return then;
      if (then === false) return { not: test };
      return { ...node, if: test, then };
    }
    const then = simplified(node.then, declared);
    const otherwise = simplified(node.else, declared);
    if (test === true) return then;
    if (test === false) return otherwise;
    return { ...node, if: test, then, else: otherwise };
  }
  return node;
}

/**
 * The capture names that an expression reads, outside the functions that
 * bind them again.
 * @param {any} node
 * @param {Set<string>} [into]
 * @returns {Set<string>}
 */
function capturesOf(node, into = new Set()) {
  /** @type {[any, Set<string>][]} */
  const pending = [[node, new Set()]];
  while (pending.length) {
    const [current, bound] = /** @type {[any, Set<string>]} */ (pending.pop());
    if (!current || typeof current !== "object") continue;
    if (Array.isArray(current)) {
      for (const item of current) pending.push([item, bound]);
      continue;
    }
    if (current.lambda !== undefined) {
      pending.push([current.body, new Set([...bound, current.lambda])]);
      continue;
    }
    if (typeof current.capture === "string" && current.capture !== "" && !bound.has(current.capture)) into.add(current.capture);
    for (const [key, value] of Object.entries(current)) if (key !== "at" && value && typeof value === "object") pending.push([value, bound]);
  }
  return into;
}
