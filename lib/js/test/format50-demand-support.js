import { readFileSync } from "node:fs";
import { GencmuError } from "../src/errors.js";
import { Loader50 } from "../src/format50/loader.js";
import { withPhases, failedPhase } from "./oracle.js";

/** @type {Map<string, string | undefined>} */
const bundledTexts = new Map();

/**
 * A file of this package, as the bundled loader reads it.
 * @param {string} file
 */
function readBundled(file) {
  if (!bundledTexts.has(file)) {
    const relative = file === "data/unicode/unicode-names-reference.txt" ? "data/unicode/unicode-names.txt" : file;
    let text;
    try {
      text = readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      text = undefined;
    }
    bundledTexts.set(file, text);
  }
  return bundledTexts.get(file);
}

/** @param {Record<string, string>} documents */
export const read = documents => (/** @type {string} */ file) => documents[file] ?? readBundled(file);

/** @param {string[]} lines */
export const fence = lines => ["```jbogenbau", ...lines, "```", ""].join("\n");

/**
 * The caller tokens of a list of letters: each has the text of its letter
 * and the key of its capital, and the given keys.
 * @param {string} letters
 * @param {Record<string, Record<string, any>>} [props]
 */
export function tokens(letters, props = {}) {
  return letters.split(" ").filter(Boolean).map((letter, index) => ({
    text: letter, props: props[letter] ?? { [letter.toUpperCase()]: true }, span: [index, index + 1], source: [index * 2, index * 2 + 1],
  }));
}

/**
 * The outcome of a pipeline on caller tokens, with the phase that failed:
 * `load: …`, `ok`, or `PHASE: KIND: …`. A precise refusal shows as
 * `PHASE refusal: KIND: …`.
 * @param {Loader50} loader
 * @param {string} letters
 * @param {any} [options]
 * @param {Record<string, Record<string, any>>} [props]
 */
export function run(loader, letters, options = {}, props = {}) {
  const { value, events } = withPhases(() => {
    let pipeline;
    try {
      pipeline = loader.pipeline("p.md");
    } catch (error) {
      if (!(error instanceof GencmuError)) throw error;
      return `load: ${/** @type {Error} */ (error).message}`;
    }
    const list = tokens(letters, props);
    const result = pipeline.parse(list.map(token => token.text).join(" "), { ...options, tokens: list });
    return result.ok ? "ok" : `${result.error.kind}: ${result.error.message}`;
  });
  if (value.startsWith("load: ") || value === "ok") return value;
  const refused = events.some(event => event.edge === "exit" && event.refused);
  return `${failedPhase(events) ?? "none"}${refused ? " refusal" : ""}: ${value}`;
}

/**
 * The outcome from the source, and from its DOM supplied in its place.
 * @param {string[]} lines
 * @param {string} letters
 * @param {any} [options]
 */
export function bothWays(lines, letters, options = {}) {
  const text = fence(lines);
  const fromSource = run(new Loader50(read({ "p.md": text })), letters, options);
  let json;
  try {
    json = JSON.stringify(new Loader50(read({ "p.md": text })).documentDom("p.md", [], true));
  } catch (error) {
    if (!(error instanceof GencmuError)) throw error;
    return { fromSource, fromDom: `load: ${/** @type {Error} */ (error).message}` };
  }
  const supplied = new Loader50(read({}));
  supplied.supplyDom("p.md", json);
  return { fromSource, fromDom: run(supplied, letters, options) };
}

/**
 * The outcome of a one-stage grammar on caller tokens.
 * @param {string[]} lines
 * @param {string} letters
 * @param {any} [options]
 * @param {Record<string, Record<string, any>>} [props]
 */
export function outcome(lines, letters, options = {}, props = {}) {
  return run(new Loader50(read({ "p.md": fence(["%stage main", "%ambiguity-resolution greedy", "%const $OUTPUTS {}", ...lines]) })), letters, options, props);
}

// The argument "zz" that supplies the invalid endpoint is at p.md:4:14.
export function endpointOutcome() {
  const lines = ["%stage main", "%ambiguity-resolution greedy", '%rule text f("zz")',
    '%rule f(@L) $x:"a"', '%conditions ($x ≅ #@L.."z")'];
  const loader = new Loader50(read({ "p.md": fence(lines) }));
  const expected = "recognition: grammar: p.md:6:20: a range endpoint is one scalar";
  let actual;
  try {
    actual = run(loader, "a");
  } catch (error) {
    return { status: "crash", detail: `crash: ${error.message}` };
  }
  if (actual === expected) return { status: "pass", detail: "" };
  const failure = `strictEqual ${JSON.stringify(actual)} vs ${JSON.stringify(expected)}`;
  return { status: "fail", detail: failure.slice(0, 200), failure };
}
