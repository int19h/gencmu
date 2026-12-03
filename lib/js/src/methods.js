// Receiver-first method signatures (engine §10).
import { queryBody } from "./query-forms.js";
import { hasUnresolved } from "./template-nodes.js";

const METHOD_SIGNATURE_PROBLEM = "a method has the wrong receiver or arguments";

/** @internal An explicit span always uses the physical input. */
export const NATIVE_SPAN = "native50:span";

/**
 * A choice with a marker or an explicit empty alternative cannot copy a
 * sole symbol. Grouping and a label around the choice leave its routes.
 * @param {{expr:any}[]} alternatives
 * @param {Map<string,any>} [actuals] template actuals before substitution
 */
export function hasEmptyAlternative50(alternatives, actuals) {
  /** @param {any} body @returns {boolean} */
  const empty = body => {
    const actual = body?.param && actuals?.get(body.param);
    return !!(body?.marker || body?.empty || actual?.marker || actual?.body && empty(actual.body) || actual?.targets?.some(empty) ||
      body?.choice?.some(empty) || body?.capture !== undefined && empty(body.expr) ||
      body?.compound50 && empty(body.seq[0]));
  };
  return alternatives.some(alternative => empty(alternative.expr));
}

/** @internal The isolated span of format 50. */
export const NATIVE_ISOLATED = "native50:isolated";

export const SPAN_METHODS = new Set([NATIVE_SPAN, NATIVE_ISOLATED, "first-token", "tokens-after-first", "last-token", "onward", "following-tokens", "preceding-tokens", "without-elision", "without-elision-except"]);
export const QUERY_METHODS = new Set(["starts-input", "ends-input", "parse", "error-free", "followed-by", "preceded-by"]);
export const INPUT_STRINGS = new Set(["value", "image", "source-text", "decomposed-source-text"]);
export const TARGET_METHODS = new Set(["followed-by", "preceded-by"]);
/**
 * @internal The tag of a payload value that the format 50 bridge computes in
 * recognition: the prefix in its one argument, then the hex of the JSON of
 * the receiver's string. The notation cannot spell the name, and the record
 * check admits it only in a document of the bridge.
 */
export const NATIVE_PAYLOAD = "native50:payload";

/**
 * @internal The tags of the receiver's tag set without those that start
 * with one of the string arguments: the visible keys of a node of the
 * format 50 bridge, whose hidden keys share those prefixes. The record check
 * admits it only in a document of the bridge.
 */
export const NATIVE_VISIBLE = "native50:visible";

/**
 * @internal The private facts of the format 50 bridge: the mark of a written
 * token, and for each key its presence, its payload and one payload value.
 * The recognizer reads them as tags of a namespace of their own, which no
 * public name can spell. A user tag starts with a capital letter and an
 * engine tag with an underscore, and neither holds a colon. The reader, the
 * record check outside the bridge and the check of caller tokens refuse the
 * namespace, so only the bridge and the stage write it.
 */
export const PRIVATE_TAG = "native50:";

/** @internal The private fact of a written token, which an omitted leaf lacks. */
export const WRITTEN_FACT = `${PRIVATE_TAG}written`;

/**
 * @internal The private fact of the presence of a key, bare or valued.
 * @param {string} key the hex of the key's name
 */
export function presentFact(key) {
  return `${PRIVATE_TAG}present:${key}`;
}

/**
 * @internal The private fact of a payload of a key, or of one value of it.
 * @param {string} key the hex of the key's name
 * @param {string} [value] the hex of the JSON text of the value
 */
export function payloadFact(key, value) {
  return value === undefined ? `${PRIVATE_TAG}payload:${key}` : `${PRIVATE_TAG}payload:${key}:${value}`;
}

/**
 * @internal Whether a tag is a private fact.
 * @param {unknown} tag
 */
export function isPrivateTag(tag) {
  return typeof tag === "string" && tag.startsWith(PRIVATE_TAG);
}

/**
 * @internal The parts of a private fact, or null for any other tag.
 * @param {string} tag
 * @returns {{kind: "written"} | {kind: "argument-keys", key: string} | {kind: "present", key: string} | {kind: "payload", key: string, value?: string} | {kind: "refuse", key: string, value?: string} | {kind: "rulefault", key: string} | null}
 */
export function privateFact(tag) {
  if (!isPrivateTag(tag)) return null;
  if (tag === WRITTEN_FACT) return { kind: "written" };
  const [kind, key, value, ...rest] = tag.slice(PRIVATE_TAG.length).split(":");
  if (rest.length || !/^[0-9a-f]*$/.test(key ?? "x") || value !== undefined && !/^[0-9a-f]*$/.test(value)) return null;
  if ((kind === "present" || kind === "argument-keys") && value === undefined) return { kind, key };
  if (kind === "payload") return value === undefined ? { kind, key } : { kind, key, value };
  if (kind === "refuse") return value === undefined ? { kind, key } : { kind, key, value };
  if (kind === "rulefault" && value === undefined) return { kind, key };
  return null;
}

/**
 * @typedef {{all: boolean, keys: Set<string>}} Reach the keys, as the hex
 * of their names, whose reads a fact concerns, or with `all` every key but
 * these
 */

/**
 * @internal The fact of a failure that only a read of a key in its reach
 * raises. A part of a bag that fails gives it for the keys that the part
 * writes, so a read of another key never meets it (docs/engine.md, "Load
 * and specialization").
 * @param {string} name the name of the failure
 * @param {Reach} reach
 * @returns {string}
 */
export function keyedRefuseFact(name, reach) {
  const text = `${reach.all ? "*" : ""}${[...reach.keys].sort().join(",")}`;
  return `${refuseFact(name)}:${[...new TextEncoder().encode(text)].map(byte => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * @internal The reach of a refuse fact, or null for a fact that every read
 * raises.
 * @param {string} tag
 * @returns {Reach | null}
 */
export function refuseReach(tag) {
  const fact = privateFact(tag);
  if (fact?.kind !== "refuse" || fact.value === undefined) return null;
  const text = new TextDecoder().decode(Uint8Array.from((fact.value.match(/../g) ?? []).map(byte => Number.parseInt(byte, 16))));
  const all = text.startsWith("*");
  const rest = all ? text.slice(1) : text;
  return { all, keys: new Set(rest ? rest.split(",") : []) };
}

/**
 * @internal The private fact of a payload of a key that the recognizer
 * cannot read on this node: its value has no tag form, or its computation
 * failed. It stands in the group of its key, as a payload fact whose value
 * starts with the hex of "!", which no JSON text starts with. A reader of a
 * payload of the key raises the failure that it names.
 * @param {string} key the hex of the key's name
 * @param {string} name the name of the failure
 */
export function unreadPayloadFact(key, name) {
  return payloadFact(key, `21${[...new TextEncoder().encode(name)].map(byte => byte.toString(16).padStart(2, "0")).join("")}`);
}

/**
 * @internal The private fact of a node whose keys the bridge cannot give
 * the recognizer: a reader of its tags raises the failure that it names.
 * @param {string} name the name of the failure
 */
export function refuseFact(name) {
  return `${PRIVATE_TAG}refuse:${[...new TextEncoder().encode(name)].map(byte => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * @internal The private fact that a negated requirement of a test carries
 * where the test can only apply to a token: the test raises the failure
 * that it names where it applies to a node of a rule. No node holds it.
 * @param {string} name the name of the failure
 */
export function ruleFaultFact(name) {
  return `${PRIVATE_TAG}rulefault:${[...new TextEncoder().encode(name)].map(byte => byte.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * @internal The private facts of keys of the format 50 bridge, by key. Each
 * key has a group of facts: its presence, its payload and each payload
 * value (presentFact, payloadFact). The first argument names the mode. "drop" gives the
 * receiver's tags without the groups of the keys of the other arguments,
 * and "take" gives only those groups. "splat" gives the receiver's tags
 * without the group of each key that the second argument holds, then the
 * tags of that argument. The record check admits it only in a document of
 * the bridge. "dropif" drops the groups of the keys after its second
 * argument only where that argument, a tag term, is not empty. "require"
 * passes a set through or gives the failure fact of its second argument.
 * "truth" uses the same test and raises the failure when the term runs.
 */
export const NATIVE_KEYS = "native50:keys";

/** A bound format 50 expression argument, read at its use. */
export const NATIVE_ARGUMENT = "native50:argument";

/** A template argument whose actual key set a body filter reads. */
export const ARGUMENT_KEYS50 = `${PRIVATE_TAG}argument-keys:`;

/**
 * @internal The join of the values or the images of the original tokens of
 * a span, which a synthetic token of a reconstruction does not join. Its one
 * argument names the key, "value" or "image". The record check admits it
 * only in a document of the bridge.
 */
export const NATIVE_JOIN = "native50:input-join";

/**
 * The condition of the bridge that stands for a closed part whose early
 * evaluation failed: the recognizer raises that failure where the condition
 * reaches the part, as a short circuit asks (docs/engine.md, "Load and
 * specialization"). Its argument names the part. It stands only in a
 * document of the bridge.
 */
export const NATIVE_FAILS = "native50:fails";
/** @internal */
export const NATIVE_VIEW = "native50:view";
/** @internal */
export const NATIVE_VIEW_PRESENT = "native50:view-present";

/** @internal @param {any} operand @returns {boolean} */
export function proofLocalTreeOperand(operand) {
  return operand?.method === NATIVE_VIEW || operand?.else !== undefined ||
    (operand?.union ?? operand?.intersection ?? operand?.difference ?? []).some(proofLocalTreeOperand);
}
/**
 * The failures of format 50 that a pending call or a splice raises where a
 * caller enters it. Recognition returns such a failure to the callers that
 * request the entry (docs/engine.md, "4.2 Boundary obligations").
 * @type {WeakSet<object>}
 */
export const ENTRY_FAULTS50 = new WeakSet();

/** @internal Conditions whose operand needs the caller of a span query. */
export const REQUEST_FAILURES50 = new WeakSet();

/**
 * A template conversion failure can stand in any typed operand.
 * @param {any} term
 */
export function isArgumentFailure50(term) {
  return term?.method === NATIVE_FAILS && /!argument[0-9]+$/.test(term.args?.[0]?.string ?? "");
}

/**
 * @internal The value status of a completed item of the format 50 bridge:
 * whether the stored value of the node equals the join of the original
 * input values of its window (docs/engine.md, "Recognition reads of a rule
 * value"). Its receiver is the empty set. Its arguments are the mode, the
 * operand of the mode, and the supplier that a message names. The modes
 * are "string", which compares a string term, "inherit", which compares
 * the stored value of a captured child, "children", which reads the running
 * status of the children, "erased", and "none". The term gives one status
 * fact, and the completed item keeps only its own one. The record check
 * admits it only in a document of the bridge.
 */
export const NATIVE_VALUE_STATUS = "native50:value-status";

/**
 * @internal An early read of the value of a node in a condition or a test:
 * the join of the input values of its window where its status is equal,
 * and the diagnostic of the read otherwise. Its receiver is the node, and
 * its argument names the read. The record check admits it only in a
 * document of the bridge.
 */
export const NATIVE_EARLY_VALUE = "native50:early-value";

/**
 * @internal The stored value of a node, which a term of the bridge reads to
 * compute a payload or a status: the join of the input values where its
 * status is equal, and the stored string otherwise. Its receiver is the
 * node, and its argument names the read. The record check admits it only
 * in a document of the bridge.
 */
export const NATIVE_STORED_VALUE = "native50:stored-value";

/**
 * @internal The condition of the bridge that a read of the value of the
 * roots of a forest checks first: it holds where no root of its receiver,
 * a tag term, has a value status that is not equal, and fails at the read
 * otherwise. Its argument names the read. The record check admits it only
 * in a document of the bridge.
 */
export const NATIVE_VALUE_EQUAL = "native50:value-equal";

/** @internal Require the bound endpoint to lie within the bound receiver. */
export const NATIVE_ENDPOINT = "native50:endpoint";
export const NATIVE_PREFIX = "native50:prefix";
/** @internal The lexical entry already has a physical action on its left. */
export const LEXICAL_ACTION50 = "lexical-entry50/action";

/**
 * @internal The read of each value test of the format 50 bridge on a rule,
 * by its record, which a diagnostic of the test names.
 * @type {WeakMap<object, string>}
 */
export const VALUE_TEST_READS = new WeakMap();
/** @internal An operand fault observed only when its symbol test runs. */
export const VALUE_TEST_FAILURES50 = new WeakMap();

/**
 * @internal The written place of each binder and primary mark of a body
 * that the format 50 bridge lowers, by its lowered record, and the primary
 * rule of each lowered alternative, by its lowered body. A route that binds
 * a name twice, or that breaks the primary rule, fails where recognition
 * completes it (docs/engine.md, "3.5 Captures" and "3.7 Ordered bags and
 * demand").
 * A lowered shared clause holds the units of the alternatives that admit
 * it, where some alternative does not.
 * The body of an alternative also holds the fault of a neighbour guard of
 * its terms that is not one atom on $, which recognition raises where the
 * production completes.
 * @type {WeakMap<object, {site?: any, primary?: any, routes?: {primary: boolean, site: any, unit: object}, units?: Set<object>, guardFault?: any, soleCopy?: {capture: string, wrapped: boolean, fallback: any}}>}
 */
export const BODY_MARKS50 = new WeakMap();

/**
 * The string of a constant version of format 50 that waits for the
 * invocation, which the grammar holds until specialization gives the
 * actual literal (bridge.js, stagedPlaceholder).
 */
export const STAGED_STRING50 = "\uE000";

/**
 * The written place of a lowered condition or tag term of format 50, which
 * a fault that recognition finds in it names, such as the form of a
 * neighbour guard (grammar.js, addRuleProduction).
 * @type {WeakMap<object, [number, number]>}
 */
export const WRITTEN_AT50 = new WeakMap();

/** @internal The template parameter of a substituted range endpoint, or the written arguments on a call. */
export const RANGE_ORIGINS50 = new WeakMap();

/** @typedef {{from:string, to:string, document:string, at:[number, number], argument:string|null}} TemplateFlow50 */
/** @type {WeakMap<object, TemplateFlow50[]>} */
export const TEMPLATE_FLOW50 = new WeakMap();

/**
 * Notes the written place of a lowered record, unless the record has one.
 * @template T
 * @param {any} written
 * @param {T} lowered
 * @returns {T}
 */
export function withWrittenAt50(written, lowered) {
  if (Array.isArray(written?.at) && lowered && typeof lowered === "object" && !WRITTEN_AT50.has(lowered)) WRITTEN_AT50.set(lowered, written.at);
  return lowered;
}

/**
 * @internal The installation check of the tags of a completed item of the
 * format 50 bridge (docs/engine.md, "Engine-tag provenance"): its receiver
 * gives the tags, and its first argument the tags with evidence, the keys
 * that come from a node or an input token. An engine membership of the
 * tags without evidence adds the private fact of its second argument, a
 * refusal fact that names the installation error, which a reader of the
 * tags raises. The record check admits it only in a document of the bridge.
 */
export const NATIVE_INSTALL = "native50:install";

/** @internal The prefix of the value status facts of the format 50 bridge. */
export const STATUS_FACT = `${PRIVATE_TAG}status:`;

/** @internal The status fact of a node whose stored value equals its input join. */
export const EQUAL_STATUS = `${STATUS_FACT}equal`;

/**
 * @internal Whether a tag is a value status fact.
 * @param {string} tag
 */
export function isStatusFact(tag) {
  return tag.startsWith(STATUS_FACT);
}

/** The bridge's natives that the record check admits only in its documents. */
export const BRIDGE_NATIVES = new Set([NATIVE_ISOLATED, NATIVE_ARGUMENT, NATIVE_ENDPOINT,NATIVE_PREFIX, NATIVE_PAYLOAD, NATIVE_VISIBLE, NATIVE_KEYS, NATIVE_JOIN, NATIVE_FAILS, NATIVE_VALUE_STATUS, NATIVE_EARLY_VALUE, NATIVE_STORED_VALUE, NATIVE_VALUE_EQUAL, NATIVE_INSTALL, NATIVE_VIEW, NATIVE_VIEW_PRESENT, NATIVE_SPAN]);

/** A qualified neighbor is a filtered physical or unit terminal.
 * @internal @param {any} arg
 */
export function qualifiedNeighborTarget50(arg) {
  if (!arg?.test) return false;
  while (arg?.test) arg = arg.expr;
  return arg?.wildcard === true || typeof arg?.ref === "string" && /^[A-Z]/.test(arg.ref);
}

export const METHODS = new Set([...SPAN_METHODS, ...QUERY_METHODS, ...INPUT_STRINGS, "tags", "classes", "split", "ngrams", "classify", "verbatim-text", "emitted"]);

/**
 * Structural signatures do not read operand types or stage bindings (engine §9).
 * @param {unknown} name
 * @param {any} receiver
 * @param {any} args
 * @param {boolean} [recipe]
 * @param {boolean} [format50]
 * @returns {string | null}
 */
export function methodShapeProblem(name, receiver, args, recipe = false, format50 = false) {
  if (typeof name !== "string") return "unknown method name";
  const object = (/** @type {any} */ value) => value !== null && typeof value === "object" && !Array.isArray(value);
  if (name === NATIVE_PAYLOAD) {
    const prefix = args?.[0]?.string;
    return object(receiver) && Array.isArray(args) && args.length === 1 && object(args[0]) && Object.keys(args[0]).length === 1 &&
      typeof prefix === "string" && /^native50:payload:[0-9a-f]*:$/.test(prefix) ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_VISIBLE) {
    return object(receiver) && Array.isArray(args) && args.length > 0 &&
      args.every(arg => object(arg) && Object.keys(arg).length === 1 && typeof arg.string === "string" && arg.string !== "") ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_JOIN) {
    const key = args?.[0]?.string;
    return object(receiver) && Array.isArray(args) && args.length === 1 && object(args[0]) && Object.keys(args[0]).length === 1 &&
      (key === "value" || key === "image") ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_PREFIX) return object(receiver) && args.length === 5 ? null : METHOD_SIGNATURE_PROBLEM;
  if (name === NATIVE_ENDPOINT) {
    return typeof receiver?.capture === "string" && args?.length === 2 &&
      typeof args[0]?.capture === "string" && typeof args[1]?.string === "string" ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_VIEW || name === NATIVE_VIEW_PRESENT || name === NATIVE_SPAN) {
    return object(receiver) && Array.isArray(args) && args.length === (name === NATIVE_VIEW ? 1 : 0) ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_FAILS || name === NATIVE_ARGUMENT) {
    return object(receiver) && Array.isArray(args) && args.length === 1 && object(args[0]) && typeof args[0].string === "string" ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_VALUE_STATUS) {
    return object(receiver) && Array.isArray(args) && args.length === 3 && typeof args[0]?.string === "string" && object(args[1]) &&
      typeof args[2]?.string === "string" ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_INSTALL) {
    return object(receiver) && Array.isArray(args) && args.length === 2 && object(args[0]) && typeof args[1]?.string === "string" ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_EARLY_VALUE || name === NATIVE_STORED_VALUE || name === NATIVE_VALUE_EQUAL) {
    return object(receiver) && Array.isArray(args) && args.length === 1 && typeof args[0]?.string === "string" ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (name === NATIVE_KEYS) {
    const mode = args?.[0]?.string;
    const named = (/** @type {any} */ arg) => object(arg) && Object.keys(arg).length === 1 && typeof arg.string === "string" && /^[0-9a-f]+$/.test(arg.string);
    if (!object(receiver) || !Array.isArray(args) || !object(args[0]) || Object.keys(args[0]).length !== 1) return METHOD_SIGNATURE_PROBLEM;
    if (mode === "drop" || mode === "take") return args.length > 1 && args.slice(1).every(named) ? null : METHOD_SIGNATURE_PROBLEM;
    if (mode === "dropif") return args.length > 2 && object(args[1]) && args.slice(2).every(named) ? null : METHOD_SIGNATURE_PROBLEM;
    if (mode === "require" || mode === "truth") {
      const validLength = args.length === 2 || mode === "require" && args.length === 3 && object(args[2]);
      return validLength && typeof args[1]?.tag === "string" && refuseReach(args[1].tag)?.all ? null : METHOD_SIGNATURE_PROBLEM;
    }
    return (mode === "splat" || mode === "select") && args.length === 2 && object(args[1]) ? null : METHOD_SIGNATURE_PROBLEM;
  }
  if (!METHODS.has(name)) return `unknown method ${name}`;
  if (!object(receiver) || !Array.isArray(args)) return "a malformed method";
  const bare = typeof receiver.capture === "string" && Object.keys(receiver).length === 1 || "param" in receiver || "call" in receiver;
  const span = bare || SPAN_METHODS.has(receiver.method) || receiver.method === NATIVE_VIEW || receiver.method === NATIVE_FAILS || receiver.else !== undefined;
  const named = (/** @type {any} */ arg, /** @type {string} */ key) => object(arg) && Object.keys(arg).length === 1 && typeof arg[key] === "string";
  const rule = (/** @type {any} */ arg) => named(arg,"rule") || object(arg) && ("param" in arg || "call" in arg);
  const term = (/** @type {any} */ arg) => object(arg) && !["rule", "classifier", "terminal", "integer"].some(key => key in arg);
  let valid;
  if (name === "parse") {
    if (args.length !== 1 || !object(args[0]) || Object.keys(args[0]).length !== 1 || !object(args[0].body)) return METHOD_SIGNATURE_PROBLEM;
    if (!format50 && restored(receiver) && ["suffix","part"].includes(queryBody(args[0].body).mode)) return "suffix parse requires an ordinary span, not a restored span";
    valid = span;
  } else if (name === "error-free") valid = ["parse","error-free"].includes(receiver.method) && args.length === 0;
  else if (name === "ngrams") valid = args.length === 1 && named(args[0], "integer") && /^[1-9][0-9]*$/.test(args[0].integer);
  else if (name === "split") valid = args.length === 1 && term(args[0]) && !(hasUnresolved([receiver,args]) && args[0].string === "");
  else if (name === "classify") valid = args.length === 1 && named(args[0], "classifier");
  else if (name === "tags") valid = (span || ["parse","error-free"].includes(receiver.method)) && args.length === 0;
  else if (name === "followed-by" || name === "preceded-by") valid = bare && args.length > 0 && args.every(arg => rule(arg) || named(arg, "terminal") || format50 && qualifiedNeighborTarget50(arg) || arg?.marker === (name === "followed-by" ? "⊣" : "⊢"));
  else if (name === "without-elision-except") valid = bare && args.length === 1 && rule(args[0]);
  else if (name === "without-elision") valid = bare && args.length === 0;
  else if (name === "verbatim-text") valid = recipe && bare && args.length === 0;
  else if (name === "emitted") valid = bare && args.length === 0;
  else valid = args.length === 0 && (span || receiver.method === "emitted" && (name === "value" || name === "image"));
  return valid ? null : METHOD_SIGNATURE_PROBLEM;
}

/**
 * @param {string} name
 * @param {any} receiver
 * @param {any[]} args
 * @param {string} type
 * @param {string[]} argumentTypes
 * @param {boolean} [recipe]
 * @param {boolean} [deferSplit] a format 50 split checks the delimiter when it runs
 * @param {boolean} [format50]
 * @returns {string | null}
 */
export function methodProblem(name, receiver, args, type, argumentTypes, recipe = false, deferSplit = false, format50 = false) {
  // The receiver of the bridge's value tag is a string, and the receiver of
  // its visible keys is a tag set.
  if (name === NATIVE_PAYLOAD) return type === "string" || type === "any" ? null : METHOD_SIGNATURE_PROBLEM;
  if (name === NATIVE_ARGUMENT) return null;
  if (name === NATIVE_KEYS && ["require", "truth"].includes(args[0]?.string)) return null;
  if (name === NATIVE_VISIBLE || name === NATIVE_KEYS) return type === "tags" || type === "set" || type === "any" ? null : METHOD_SIGNATURE_PROBLEM;
  if (name === NATIVE_ENDPOINT || name === NATIVE_PREFIX || name === NATIVE_JOIN || name === NATIVE_FAILS || name === NATIVE_VALUE_STATUS || name === NATIVE_EARLY_VALUE || name === NATIVE_STORED_VALUE || name === NATIVE_VALUE_EQUAL || name === NATIVE_INSTALL || name === NATIVE_VIEW || name === NATIVE_VIEW_PRESENT || name === NATIVE_SPAN) return null;
  if (!METHODS.has(name)) return `unknown method ${name}`;
  const span = type === "span" || receiver?.method === NATIVE_FAILS;
  const string = type === "string" || type === "any" || span;
  const rule = (/** @type {number} */ index) => args[index] && typeof args[index].rule === "string";
  if (name === "parse") {
    if (!span || args.length !== 1 || !args[0]?.body) return METHOD_SIGNATURE_PROBLEM;
    if (!format50 && restored(receiver) && ["suffix","part"].includes(queryBody(args[0].body).mode)) return "suffix parse requires an ordinary span, not a restored span";
  } else if (name === "error-free") {
    if (type !== "forest" || args.length) return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "without-elision") {
    if (args.length || typeof receiver.capture !== "string" || Object.keys(receiver).length !== 1) {
      return "without-elision requires a bare capture: write $x.without-elision.onward";
    }
  } else if (name === "without-elision-except") {
    if (typeof receiver.capture !== "string" || Object.keys(receiver).length !== 1) {
      return "without-elision-except requires a bare capture: write $x.without-elision-except(family).onward";
    }
    if (args.length !== 1 || !rule(0)) return "without-elision-except requires one rule name";
  } else if (SPAN_METHODS.has(name)) {
    if (!span || args.length) return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "followed-by" || name === "preceded-by") {
    if (typeof receiver.capture !== "string" || Object.keys(receiver).length !== 1) return `${name} requires a bare capture`;
    if (!args.length || args.some(arg => !(typeof arg.rule === "string" || typeof arg.terminal === "string" && /^[A-Z][A-Za-z0-9_-]*$/.test(arg.terminal) || qualifiedNeighborTarget50(arg) || arg.marker === (name === "followed-by" ? "⊣" : "⊢")))) return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "starts-input" || name === "ends-input") {
    if (!span || args.length) return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "tags") {
    if (type === "forest") { if (args.length) return METHOD_SIGNATURE_PROBLEM; }
    else if (!span || args.length) return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "classes") {
    if (!span || args.length) return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "ngrams") {
    if (!string || args.length !== 1 || typeof args[0].integer !== "string" || !/^[1-9][0-9]*$/.test(args[0].integer)) return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "split") {
    if (!string || args.length !== 1 || !["string", "span", "any"].includes(argumentTypes[0])) return METHOD_SIGNATURE_PROBLEM;
    if (!deferSplit && args[0].string === "") return "split has an empty delimiter";
  } else if (name === "classify") {
    if (!string || args.length !== 1 || typeof args[0].classifier !== "string") return METHOD_SIGNATURE_PROBLEM;
  } else if (name === "emitted") {
    if (!recipe || args.length || typeof receiver.capture !== "string" || Object.keys(receiver).length !== 1) return "emitted requires a bare capture in a recipe";
  } else if (name === "verbatim-text") {
    if (!recipe || !span || args.length) return "verbatim-text requires a capture in a recipe";
  } else if (!span && !(type === "emitted" && (name === "value" || name === "image"))) {
    return METHOD_SIGNATURE_PROBLEM;
  } else if (args.length) return METHOD_SIGNATURE_PROBLEM;
  return null;
}

/** @param {string} name @returns {string} */
export function methodType(name) {
  if (name === NATIVE_VIEW) return "span";
  if (name === NATIVE_VIEW_PRESENT) return "condition";
  if (name === NATIVE_ARGUMENT) return "any";
  if (name === "parse" || name === "error-free") return "forest";
  if (SPAN_METHODS.has(name)) return "span";
  if (name === NATIVE_ENDPOINT || name === NATIVE_PREFIX || QUERY_METHODS.has(name) || name === NATIVE_FAILS || name === NATIVE_VALUE_EQUAL) return "condition";
  if (name === "emitted") return "emitted";
  if (name === "split" || name === "ngrams") return "strings";
  if (name === "tags" || name === "classes" || name === "classify" || name === NATIVE_PAYLOAD || name === NATIVE_VISIBLE || name === NATIVE_KEYS || name === NATIVE_VALUE_STATUS || name === NATIVE_INSTALL) return "tags";
  return "string";
}

/** @param {any} receiver @returns {boolean} */
function restored(receiver) {
  const seen = new Set();
  while (receiver?.method === "onward") {
    if (seen.has(receiver)) return false;
    seen.add(receiver);
    receiver = receiver.receiver;
  }
  return receiver?.method === "without-elision" || receiver?.method === "without-elision-except";
}
