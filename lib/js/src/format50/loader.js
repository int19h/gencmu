// The format 50 loader: the bundle of notation 50, its bootstrap, the
// reader of grammar documents, and pipelines that parse text.

import { inPhase } from "../testing.js";
import { GencmuError } from "../errors.js";
import { extractGrammarText, resolvePath } from "../markdown.js";
import { splicePipeline } from "../splice.js";
import { Grammar } from "../grammar.js";
import { withNativeMethods } from "../dom.js";
import { UnicodeTable } from "../unicode.js";
import { PROPERTY_CATALOG } from "../unicode-property-catalog.js";
import { NamesScope, namesRegistry, selectedNames } from "../unicode-names.js";
import { DocumentStrings } from "../string-escapes.js";
import { characterTokens } from "../tokens.js";
import { fnv1a64 } from "../hash.js";
import { compareCodePoints, isTag } from "../tags.js";
import { BARE, Bag, valued } from "./bag.js";
import { bridgeDocument, hiddenKeys, isVisibleKey, alternativeKey, mentionedKeys } from "./bridge.js";
import { StaticEvaluator } from "./static.js";
import { Stage50, Token50, readingCollection } from "./stage.js";
import { DomBuilder } from "./walk.js";
import { validateDocument50, validateFeatureDeclaration50 } from "./validate.js";
import { StageCheck, emissionCovers, expressionArguments, undefinedConstants, lateEmissionForms, rankedPrivateReads, emissionNeighborTargets } from "./check.js";
import { Definitions } from "./definitions.js";
import { refusal } from "./refusals.js";
import { retainRenderContext } from "./render.js";

/** The bundle of notation 50 in the package. */
export const BUNDLE_50 = Object.freeze({
  format: 50,
  sourceRoot: "grammars50",
  notation: "grammars50/gencmu/jbogenbau/pipeline.md",
  bootstrap: "data/preparsed50/gencmu.json",
  cacheRoot: "data/preparsed50",
});

const UNICODE_PATH = "data/unicode/unicode.txt";
const PROPERTIES_PATH = "data/unicode/unicode-properties.txt";
const NAMES_PATH = "data/unicode/unicode-names.txt";

/**
 * Reads the bootstrap: the DOMs of the notation pipeline.
 * @param {string} text
 * @returns {Map<string, any>} each document's entry
 * @param {any} unicode
 */
export function readBootstrap50(text, unicode) {
  let data;
  try {
    data = JSON.parse(text);
  } catch (error) {
    throw new GencmuError("grammar", `${BUNDLE_50.bootstrap} is not JSON: ${/** @type {Error} */ (error).message}`, { document: BUNDLE_50.bootstrap });
  }
  if (!data || data.format !== 50 || !data.documents || typeof data.documents !== "object" || Array.isArray(data.documents)) {
    throw new GencmuError("grammar", "the bootstrap requires a document map of format 50", { document: BUNDLE_50.bootstrap });
  }
  const documents = new Map();
  for (const [path, entry] of Object.entries(data.documents)) {
    if (!entry || typeof entry.hash !== "string" || !entry.dom || entry.dom.format !== 50) {
      throw new GencmuError("grammar", `the bootstrap's entry for ${path} is malformed`, { document: BUNDLE_50.bootstrap });
    }
    validateDocument50(entry.dom, { document: path, unicode, stitched: true });
    documents.set(path, entry);
  }
  return documents;
}

/**
 * Validates a DOM that did not come from the reader: a cache entry or a
 * supplied DOM. The record table checks the members, positions and operand
 * forms of each record, as the reader writes them.
 * @param {any} dom
 * @param {any} path
 * @param {any} unicode
 * @param {boolean} [stitched] whether the DOM serves a pipeline (validate.js, DocumentValidation)
 */
export function validateStoredDom(dom, path, unicode, stitched = false) {
  validateDocument50(dom, { document: path, unicode, stitched });
}

export class Loader50 {
  /**
   * @param {(path: string) => string | undefined} read
   * @param {(path: string) => boolean} [namesOverride] whether the reader
   * gives a names resource of its own in place of the bundled one
   */
  constructor(read, namesOverride = () => true) {
    this.read = read;
    this.namesOverride = namesOverride;
    const unicodeText = this.need(UNICODE_PATH);
    this.unicode = new UnicodeTable(unicodeText, read(PROPERTIES_PATH));
    this.bootstrapText = this.need(BUNDLE_50.bootstrap);
    this.bootstrap = readBootstrap50(this.bootstrapText, this.unicode);
    /** @type {Pipeline50 | null} */
    this.notationPipeline = null;
    /** @type {Map<string, any>} */
    this.documents = new Map();
    /** @type {Map<string, any>} the optional cache entries by document */
    this.preparsed = new Map();
    /** @type {Set<string>} the cache files read so far */
    this.preparsedFiles = new Set();
    /** @type {Map<string, any>} the DOMs that a caller supplies by document */
    this.supplied = new Map();
    /** @type {string[]} the documents whose DOM came from a cache entry */
    this.cacheHits = [];
    this.bootstrapHash = fnv1a64(this.bootstrapText);
    this.unicodeHash = fnv1a64(unicodeText);
    const properties = read(PROPERTIES_PATH);
    this.propertiesHash = properties === undefined ? null : fnv1a64(properties);
  }

  /** @param {any} path */
  need(path) {
    const text = this.read(path);
    if (text === undefined) throw new GencmuError("grammar", `${path} was not found`, { document: path });
    return text;
  }

  /** The notation reader, built from the bootstrap alone. */
  notation() {
    if (this.notationPipeline === null) {
      this.notationPipeline = this.build(BUNDLE_50.notation, (/** @type {any} */ path) => this.bootstrap.get(path)?.dom);
    }
    return this.notationPipeline;
  }

  /**
   * Reads one grammar document with the notation reader (engine §8, §9).
   * @param {string} markdown
   * @param {string} path
   * @param {string[]} [inherited] the names resources of the including documents
   * @param {boolean} [stitched] whether the document is read for a pipeline (validate.js, DocumentValidation)
   * @returns {{hash: string, names?: any, dom: any}}
   */
  readDocument(markdown, path, inherited = [], stitched = false) {
    const unicode = this.unicode;
    const { text, positions } = extractGrammarText(markdown, path, unicode);
    /** @param {any} offset */
    const position = offset => positions[offset] ?? positions.at(-1) ?? [1, 1];
    const names = new NamesScope(file => this.namesResource(file), unicode, inherited);
    const strings = new DocumentStrings(path, unicode, names, position);
    const result = this.notation().parse(text, {
      /** @param {any} tokens */
      inspectLexical: tokens => strings.inspect(tokens.map((/** @type {any} */ token) => token.recognizerToken())),
    });
    if (!result.ok) {
      const error = result.error;
      if (error.kind === "ambiguous") throw new GencmuError("grammar", error.message, { document: path, stage: error.stage });
      const token = error.token !== undefined ? result.stages.at(-1).input[error.token] : undefined;
      const [line, column] = position(token?.source[0] ?? (error.token === undefined ? 0 : [...text].length));
      throw new GencmuError("grammar", error.message, { document: path, line, column, stage: error.stage });
    }
    const syntax = result.stages.at(-1);
    const dom = new DomBuilder(syntax.input, position, path, unicode, strings, stitched).build(syntax.root);
    return { hash: fnv1a64(markdown), ...(names.dependencies && { names: names.dependencies }), dom };
  }

  /**
   * A names resource from the reader. The reader supplies the reference
   * file under its reserved key, and no other file stands in for it
   * (engine §1, "Unicode names for string escapes").
   * @param {any} file
   */
  namesResource(file) {
    const text = this.read(file);
    if (text === undefined) throw new GencmuError("grammar", "the resource was not found", { document: file });
    return text;
  }

  /**
   * The DOM of a document, read from its source. A pipeline reads its
   * documents stitched (validate.js, DocumentValidation).
   * @param {any} path
   * @param {any} inherited
   * @param {boolean} [stitched]
   */
  documentDom(path, inherited, stitched = false) {
    const key = JSON.stringify([path, inherited, stitched]);
    if (!this.documents.has(key)) this.documents.set(key, this.findDom(path, inherited, stitched));
    return this.documents.get(key);
  }

  /**
   * @param {any} path
   * @param {any} inherited
   * @param {boolean} stitched
   */
  findDom(path, inherited, stitched) {
    // A supplied record stays input. Each read validates it for its own
    // context, as a read of the source does: a document read alone checks
    // every %features declaration, and a pipeline checks the surviving ones.
    if (this.supplied.has(path)) {
      const dom = this.supplied.get(path);
      validateStoredDom(dom, path, this.unicode, stitched);
      return dom;
    }
    const text = this.read(path);
    if (text === undefined) return undefined;
    this.loadPreparsed(path);
    const entry = this.preparsed.get(path);
    if (entry && entry.hash === fnv1a64(text)) {
      let valid = true;
      try {
        validateStoredDom(entry.dom, path, this.unicode, stitched);
      } catch (error) {
        // An entry that fails validation is a miss, and the source is read.
        if (!(error instanceof GencmuError)) throw error;
        valid = false;
      }
      // An entry made with other names resources is a miss too.
      if (valid && this.namesMatch(entry.names, selectedNames(path, entry.dom, inherited), entry.registry)) {
        this.cacheHits.push(path);
        return entry.dom;
      }
    }
    return this.readDocument(text, path, inherited, stitched).dom;
  }

  /**
   * Whether the names dependency of a cache entry matches the names
   * resources that the document selects now (docs/output.md, "Preparsed
   * DOMs"). An entry without the member loaded no names, so it matches.
   * A bundled resource that the reader does not override uses the
   * fingerprint of the registry, and any other resource is read.
   * @param {any} dependencies the names member of the entry
   * @param {string[]} extras the extra resources that the document selects
   * @param {Record<string, string> | undefined} registry the bundledNames
   * of the cache file
   * @returns {boolean}
   */
  namesMatch(dependencies, extras, registry) {
    if (dependencies === undefined) return true;
    if (!dependencies || typeof dependencies !== "object" || Array.isArray(dependencies) ||
        Object.values(dependencies).some(hash => typeof hash !== "string" || !/^[0-9a-f]{16}$/.test(hash))) return false;
    const paths = [...new Set([NAMES_PATH, ...extras])].sort(compareCodePoints);
    if (Object.keys(dependencies).length !== paths.length || paths.some(file => !Object.hasOwn(dependencies, file))) return false;
    if (registry && paths.every(file => Object.hasOwn(registry, file) && !this.namesOverride(file))) {
      return paths.every(file => registry[file] === dependencies[file]);
    }
    const names = new NamesScope(file => this.namesResource(file), this.unicode, extras);
    names.load();
    return paths.every(file => names.dependencies?.[file] === dependencies[file]);
  }

  /**
   * Uses the entries of an optional cache whose fingerprints match this
   * loader: the bootstrap, the Unicode table, its properties and the format.
   * Each entry keeps the names registry of its file.
   * @param {any} data
   */
  usePreparsed(data) {
    if (!data || data.format !== 50 || data.bootstrap !== this.bootstrapHash || data.unicode !== this.unicodeHash ||
        !Object.hasOwn(data, "properties") || data.properties !== this.propertiesHash ||
        !data.documents || typeof data.documents !== "object") return;
    // A missing or malformed registry gives no fingerprints, so each names
    // dependency is then compared with the resources that it names.
    const registry = namesRegistry(data.bundledNames);
    for (const [path, entry] of Object.entries(data.documents)) {
      if (entry && typeof entry.hash === "string" && entry.dom && !this.preparsed.has(path)) this.preparsed.set(path, { ...entry, registry });
    }
  }

  // The optional cache of a document's family under the cache root.
  /** @param {any} path */
  loadPreparsed(path) {
    const parts = path.split("/");
    if (parts[0] !== BUNDLE_50.sourceRoot || parts.length < 3) return;
    const file = `${BUNDLE_50.cacheRoot}/${parts[1]}.json`;
    if (file === BUNDLE_50.bootstrap || this.preparsedFiles.has(file)) return;
    this.preparsedFiles.add(file);
    try {
      const text = this.read(file);
      if (text !== undefined) this.usePreparsed(JSON.parse(text));
    } catch (error) {
      // An unreadable optional cache supplies no entries.
    }
  }

  /**
   * Supplies the DOM of a document in place of its source.
   * @param {string} path
   * @param {string} json the DOM as JSON
   */
  supplyDom(path, json) {
    let dom;
    try {
      dom = JSON.parse(json);
    } catch (error) {
      throw new GencmuError("grammar", `the supplied DOM of ${path} is not JSON: ${/** @type {Error} */ (error).message}`, { document: path });
    }
    if (!dom || dom.format !== 50) throw new GencmuError("grammar", `the supplied DOM of ${path} is not of format 50`, { document: path });
    // The checks that hold in every context run here. Each read runs those
    // of its own context too (findDom).
    validateStoredDom(dom, path, this.unicode, true);
    this.supplied.set(path, dom);
    // The supplied record replaces every read of the path that the cache
    // keeps, in each context, a read that found no document included. So
    // each later read of the path gives the supplied record.
    for (const key of [...this.documents.keys()]) if (JSON.parse(key)[0] === path) this.documents.delete(key);
  }

  /**
   * A pipeline from its pipeline document.
   * @param {string} path
   */
  pipeline(path) {
    return inPhase("load", null, () => this.build(path, (/** @type {any} */ document, /** @type {any} */ inherited) => this.documentDom(document, inherited, true)));
  }

  /**
   * @param {any} path
   * @param {any} domOf
   * @returns {Pipeline50}
   */
  build(path, domOf) {
    /** @type {Map<string, any>} the DOM 50 of each document */
    const doms = new Map();
    // The written records are stitched before any semantic fold (docs/engine.md, "Static evaluation"): the stages take the records of DOM 50, and each
    // document is lowered afterwards in each stage that it serves.
    /** @type {Map<any, any>} the DOM 50 that holds each written record */
    const owners = new Map();
    const written = splicePipeline(path, (document, inherited) => {
      const dom = domOf(document, inherited);
      if (!dom) return undefined;
      doms.set(document, dom);
      // A document that two includes read with other inherited names has
      // a DOM for each read, so each record names its own.
      for (const record of [...dom.rules, ...dom.constants, ...dom.directives]) owners.set(record, dom);
      return { format: dom.format, rules: dom.rules, directives: dom.directives, constants: dom.constants, classifiers: [], implications: [] };
    });
    /** @type {import("./static.js").StaticBag | null} the interface of the stage before, which its tokens give the next stage */
    let previousInterface = null;
    /** @type {((name: string) => boolean) | null} the names that the final mask of the stage before can hold */
    let previousMask = null;
    const spliced = { stages: written.stages.map(stage => lowerStage(stage, owners)), features: written.features };
    const stages = spliced.stages.map(({ stage, bridged, origins }) => {
      // A bag term whose keys have no tag term is legal only where no
      // recognizer test of the stage reads the keys of its rule.
      const documents = [...new Set(stage.documents.map(run => run.path))].map(document => bridged.get(document));
      /** @type {{rule: any, document: string}[]} */
      const written = [];
      for (const run of stage.documents) for (const rule of run.dom.rules) {
        // An instance binding, `%rule a = t(…)`, with its format 50 call,
        // which the bridge keeps beside the document.
        if (/** @type {any} */ (rule).instance) {
          const instances = bridged.get(run.path)?.instances50 ?? [];
          const at = JSON.stringify(rule.at);
          const instance = instances.find((/** @type {any} */ item) => item.name === rule.name && JSON.stringify(item.at) === at);
          if (instance) written.push({ rule: instance, document: run.path });
          continue;
        }
        if (!rule.alternatives?.length) continue;
        const origin = origins.get(rule.params ? `template:${alternativeKey(run.path, rule.at, 0)}` : alternativeKey(run.path, rule.at, 0));
        if (origin) written.push({ rule: origin.rule, document: run.path });
      }
      const stageConstants = new Map();
      for (const run of stage.documents) for (const placeholder of run.dom.constants) {
        const { constant, document } = origins.get(/** @type {any} */ (placeholder).origin50);
        if (!stageConstants.has(constant.name)) stageConstants.set(constant.name, []);
        stageConstants.get(constant.name).push({ record: constant, document });
      }
      // An argument fits each position of its parameter. The steps of the
      // resolution directives can call templates in their patterns.
      const stageDirectives = [...new Set(stage.documents.map(run => run.path))]
        .flatMap(document => (doms.get(document)?.directives ?? []).map((/** @type {any} */ directive) => ({ directive, document })));
      expressionArguments(written, [...stageConstants.values()].flat(), stageDirectives);
      // The definitions of the stage as they run, which every static check
      // reads: the stitched rules, the instances and the constant versions.
      const definitions = new Definitions(written, stageConstants, stageDirectives.map(({ directive }) => directive));
      const checker = new StageCheck(stageConstants, definitions);
      checker.inputShape = previousInterface;
      // A name of $INPUTS: a caller key or a supported engine membership in
      // the first stage, and a key of the final mask of the stage before
      // in a later one.
      definitions.evaluator.inputNames = previousMask ?? (name => name !== "value" && name !== "image" && isTag(name, this.unicode));
      checker.check(written);
      const inputInterface = previousInterface;
      // A rule is a key reader where a test reads its keys, or where its keys
      // flow into the keys of a key reader.
      const readers = new Set(documents.flatMap(document => [...document.keyReaders]));
      /** @type {Map<string, Set<string>>} */
      const sources = new Map();
      for (const document of documents) {
        for (const [rule, names] of document.tagSources) sources.set(rule, new Set([...(sources.get(rule) ?? []), ...names]));
      }
      // A key read through a parameter, the marker @template:param, reads the
      // rules that the actual of that parameter binds in each call. Each
      // statement of a template names its own parameters, and binding is by
      // position, so a name stands for each position that a statement gives it.
      /** @type {Map<string, Map<string, Set<number>>>} */
      const params = new Map();
      for (const { rule } of written) {
        if (!rule.params) continue;
        if (!params.has(rule.name)) params.set(rule.name, new Map());
        const own = /** @type {Map<string, Set<number>>} */ (params.get(rule.name));
        rule.params.forEach((/** @type {string} */ name, /** @type {number} */ index) => {
          if (!own.has(name)) own.set(name, new Set());
          own.get(name)?.add(index);
        });
      }
      /** @type {Map<string, string[][][]>} */
      const calls = new Map();
      for (const document of documents) {
        for (const { template, actuals } of document.templateCalls) {
          if (!calls.has(template)) calls.set(template, []);
          calls.get(template)?.push(actuals);
        }
      }
      /** @param {string} name */
      const reached = name => {
        const marker = /^@(.+):([^:]+)$/.exec(name);
        if (!marker) return [...sources.get(name) ?? []];
        const indexes = [...params.get(marker[1])?.get(marker[2]) ?? []];
        return (calls.get(marker[1]) ?? []).flatMap(actuals => indexes.flatMap(index => actuals[index] ?? []));
      };
      const pending = [...readers];
      while (pending.length) {
        for (const source of reached(/** @type {string} */ (pending.pop()))) {
          if (!readers.has(source)) {
            readers.add(source);
            pending.push(source);
          }
        }
      }
      // Each rule that an early read of a value reaches gives its completed
      // items a value status (earley.js, valueStatus).
      giveValueStatuses(documents, calls, params);
      // The tags of a node do not hold the keys of the stage defaults, so a
      // recognizer test cannot read the keys of a node whose bag starts with
      // defaults that write a key other than value and image, whatever form
      // reads them (observations.js, "rule-key").
      const defaultsWrites = checker.defaultsWrites();
      const compoundKeyReads = documents.flatMap(document => document.compoundKeyReads);
      const reader = [...readers].find(name => !name.startsWith("@") && written.some(({ rule }) => rule.name === name && !rule.erased)) ??
        (compoundKeyReads.length ? `the compound binding $${compoundKeyReads[0].capture} of ${compoundKeyReads[0].rule}` : undefined);
      if (defaultsWrites && reader !== undefined) {
        const key = defaultsWrites.written.size ? `the key ${[...defaultsWrites.written][0]}` : "keys through a splat";
        const owner = written.find(({ rule }) => rule.name === reader);
        const at = owner?.rule.at;
        throw refusal(new GencmuError("grammar", `${owner?.document ?? stage.name}${at ? `:${at[0]}:${at[1]}` : ""}: the format 50 recognizer cannot yet read ` +
          `the keys of ${reader}, because the stage defaults can give it ${key}, which its tags in recognition do not hold`,
          { document: owner?.document, ...(at ? { line: at[0], column: at[1] } : {}) }));
      }
      for (const document of documents) if (document.deferred.length) throw document.deferred[0];
      for (const document of documents) {
        for (const [rule, error] of document.untranslated) if (readers.has(rule)) throw error;
      }
      // The recognizer reads the final version of a constant in the whole
      // stage, so a placeholder in one document hides it from every read.
      // A read of a constant reads each constant that its lowered value
      // refers to.
      const opaque = new Set(documents.flatMap(document => [...document.opaque]));
      /** @type {Map<string, Set<string>>} */
      const deps = new Map();
      for (const document of documents) {
        for (const [name, names] of document.constantDeps) deps.set(name, new Set([...(deps.get(name) ?? []), ...names]));
      }
      // A read of the run-time value tag of a payload needs every write of
      // the key in the stage to give that tag.
      const untagged = new Set(documents.flatMap(document => [...document.untaggedPayloads]));
      for (const document of documents) {
        for (const [key, error] of document.nativeReads) if (untagged.has(key)) throw error;
      }
      // A read that enumerates the values of a payload key needs every value
      // from the writes of the stage. A caller token carries no payload but
      // its strings, and an earlier stage can hand on a key with a value.
      for (const document of documents) {
        for (const read of document.domainReads) {
          if (!inputInterface?.keys.get(read.key)?.states.some(state => state.kind !== "bare")) continue;
          const at = Array.isArray(read.at) ? { line: read.at[0], column: read.at[1] } : {};
          throw refusal(new GencmuError("grammar", `${read.document}${at.line ? `:${at.line}:${at.column}` : ""}: the format 50 recognizer cannot yet ` +
            `order or combine the payload ${read.key}, which the stage input can carry with values that the writes of the stage do not list`,
            { document: read.document, ...at }));
        }
      }
      for (const document of documents) {
        for (const [name, error] of document.constantReads) {
          // A read in tag terms only counts where a test reads their keys.
          const terms = /** @type {any} */ (error).tagTerms;
          if (terms && ![...terms].some((/** @type {string} */ rule) => readers.has(rule))) continue;
          const seen = new Set([name]);
          const pending = [name];
          while (pending.length) {
            const next = /** @type {string} */ (pending.pop());
            if (opaque.has(next)) throw error;
            for (const dep of deps.get(next) ?? []) if (!seen.has(dep)) seen.add(dep), pending.push(dep);
          }
        }
      }
      // A fallback of a closed part that reads a constant with a placeholder
      // cannot run in the recognizer, so the stage has none for that part.
      for (const origin of origins.values()) {
        if (!origin.closed || !origin.lowered || !origin.reads?.length) continue;
        const seen = new Set(origin.reads);
        const pending = [...origin.reads];
        while (pending.length) {
          const next = /** @type {string} */ (pending.pop());
          if (opaque.has(next)) {
            origin.lowered = null;
            break;
          }
          for (const dep of deps.get(next) ?? []) if (!seen.has(dep)) seen.add(dep), pending.push(dep);
        }
      }
      const constants = new Map();
      for (const run of stage.documents) {
        for (const placeholder of run.dom.constants) {
          const { constant, document } = origins.get(/** @type {any} */ (placeholder).origin50);
          if (!constants.has(constant.name)) constants.set(constant.name, []);
          constants.get(constant.name).push({ record: constant, document });
        }
      }
      /** @param {any} runs */
      const grammar = runs => withNativeMethods(() => new Grammar(stage.name, runs, this.unicode));
      const made = new Stage50(stage.name, stage.documents, origins, constants, grammar);
      // The recognizer has expanded the templates now and refused an
      // unbounded instantiation, so the checks below read every instance.
      definitions.nameInstances(made.probe?.instances, origins);
      // The interface that the tokens of the stage give the next stage, at
      // load and in each invocation (docs/engine.md, §10).
      const possible = checker.tokenInterface();
      previousInterface = possible;
      previousMask = checker.maskNames();
      made.interfaceOf = evaluator => checker.specialized(evaluator).invocationInterface(written, possible);
      // The reads of constants that only the stage evaluates, and the forms
      // of its emission lists that it cannot yet run.
      undefinedConstants(written, constants, stage.name);
      lateEmissionForms(written, definitions.evaluator);
      rankedPrivateReads(written);
      emissionNeighborTargets(written, made.probe);
      // The covers of the emission lists, after the stitching that the
      // stage did with its first grammar.
      emissionCovers(definitions);
      made.staticEvaluator = definitions.evaluator;
      // A version that waits for the invocation has its literal only there.
      // Where its value has none, the stage refuses a recognizer read of it
      // there, also a read through another constant.
      for (const document of documents) {
        for (const [name, error] of document.constantReads) {
          const terms = /** @type {any} */ (error).tagTerms;
          if (terms && ![...terms].some((/** @type {string} */ rule) => readers.has(rule))) continue;
          const seen = new Set([name]);
          const pending = [name];
          while (pending.length) {
            const next = /** @type {string} */ (pending.pop());
            if (!made.constantReads.has(next)) made.constantReads.set(next, error);
            for (const dep of deps.get(next) ?? []) if (!seen.has(dep)) seen.add(dep), pending.push(dep);
          }
        }
      }
      // The roots whose checks read the invocation get them again before
      // recognition, with the exact gates and permissions.
      if (checker.waitingRoots.length) made.specializedChecks.push(evaluator => checker.specialized(evaluator).rootFailures(checker.waitingRoots));
      made.featureDeclarations = stage.documents.flatMap(run => run.dom.directives
        .filter(directive => directive.name === "features")
        .map(directive => ({ directive, document: run.path })));
      checkConstants(constants, definitions.evaluator);
      for (const { directive, document } of made.featureDeclarations) {
        validateFeatureDeclaration50({ ...directive, conditions: directive.conditions50 ?? [] }, document, this.unicode);
        for (const condition of directive.conditions50 ?? []) {
          checkFeatureCondition(condition, constants, document, definitions.evaluator);
          checker.featureCondition(condition, document);
        }
      }
      for (const document of documents) {
        for (const [name, read] of document.reads50) made.reads50.set(name, read);
        for (const [name, text] of document.suppliers50) made.suppliers50.set(name, text);
      }
      return made;
    });
    checkFeatures(stages, spliced.features);
    return new Pipeline50(path, stages, this, spliced.features);
  }
}

/**
 * Lowers each document of a stitched stage in that stage (docs/engine.md, "Static evaluation"): the stage
 * gives one static evaluator over its constants in stitched order, and the
 * bridge reads every constant through it. The stage then holds the lowered
 * records of its runs, in the same order.
 * @param {import("../splice.js").SplicedStage} stage a stage of written records, as splicePipeline gives it
 * @param {Map<any, any>} owners the DOM 50 that holds each written record
 * @returns {{stage: import("../splice.js").SplicedStage, bridged: Map<string, any>, origins: Map<string, any>}}
 */
function lowerStage(stage, owners) {
  /** @type {Map<string, {record: any, document: string}[]>} */
  const constants = new Map();
  /** @type {Map<any, import("./versions.js").VersionSite>} */
  const sites = new Map();
  for (const run of stage.documents) {
    for (const constant of run.dom.constants) {
      if (!constants.has(constant.name)) constants.set(constant.name, []);
      const versions = /** @type {any[]} */ (constants.get(constant.name));
      sites.set(constant, { name: constant.name, index: versions.length });
      versions.push({ record: constant, document: run.path });
    }
  }
  const evaluator = new StaticEvaluator(constants);
  const context = { evaluator, siteOf: (/** @type {any} */ record) => sites.get(record) ?? null, defaults: defaultsForm(constants) };
  const origins = new Map();
  /** @type {Map<any, string>} the DOM 50 of each run, with its path */
  const sources = new Map();
  for (const run of stage.documents) {
    const record = run.dom.rules[0] ?? run.dom.constants[0] ?? run.dom.directives[0];
    const dom = owners.get(record);
    if (dom && !sources.has(dom)) sources.set(dom, run.path);
  }
  // A recognizer test reads the hidden keys of a node that another document
  // of its stage can write.
  const table = hiddenKeys([...sources.keys()], evaluator);
  /** @type {Map<string, any>} */
  const bridged = new Map();
  /** @type {Map<any, any>} the lowered record of each written record */
  const lowered = new Map();
  for (const [dom, document] of sources) {
    const result = bridgeDocument(dom, document, origins, relevantHiddenKeys(table, dom), context);
    bridged.set(document, result);
    dom.rules.forEach((/** @type {any} */ rule, /** @type {number} */ index) => lowered.set(rule, result.rules[index]));
    dom.constants.forEach((/** @type {any} */ constant, /** @type {number} */ index) => lowered.set(constant, result.constants[index]));
    dom.directives.forEach((/** @type {any} */ directive, /** @type {number} */ index) => lowered.set(directive, result.directives[index]));
  }
  /** @type {Set<string>} */
  const declared = new Set();
  const documents = stage.documents.map((/** @type {any} */ run) => {
    /** @type {any[]} */
    const classifiers = [];
    // The classifiers that the records of the stage in a document read
    // stand in its first run. A record of another stage in the same
    // document reads its own (docs/engine.md §2, "Classification").
    if (!declared.has(run.path)) {
      declared.add(run.path);
      const own = new Set(stage.documents.filter((/** @type {any} */ other) => other.path === run.path)
        .flatMap((/** @type {any} */ other) => [...other.dom.rules, ...other.dom.constants, ...other.dom.directives]));
      for (const classifier of bridged.get(run.path)?.classifiers ?? []) {
        if ([...classifier.readers50 ?? []].some(reader => own.has(reader))) classifiers.push(classifier);
      }
    }
    return { path: run.path, dom: { format: 49, rules: run.dom.rules.map((/** @type {any} */ rule) => lowered.get(rule)),
      directives: run.dom.directives.map((/** @type {any} */ directive) => lowered.get(directive)),
      constants: run.dom.constants.map((/** @type {any} */ constant) => lowered.get(constant)), classifiers, implications: [] } };
  });
  return { stage: { ...stage, documents: /** @type {any} */ (documents) }, bridged, origins };
}

export class Pipeline50 {
  /**
   * @param {any} path
   * @param {any} stages
   * @param {any} loader
   * @param {any} declared
   */
  constructor(path, stages, loader, declared) {
    this.path = path;
    this.stages = stages;
    this.loader = loader;
    this.declared = declared;
  }

  /**
   * Parses a text.
   * @param {string} text
   * @param {any} [options]
   */
  parse(text, options = {}) {
    const unicode = this.loader.unicode;
    // Each option is read once, as each field of a caller token is.
    const { tokens: supplied, features: featureList, withoutFeatures, stageTrees, until, elisionOnly, inspectLexical } = options;
    // A text is a sequence of scalar values, with caller tokens too, as in
    // format 49 (docs/api.md).
    if (typeof text !== "string" || /[\uD800-\uDFFF]/u.test(text)) throw new GencmuError("usage", "the text contains a lone surrogate");
    const sourceText = [...text];
    const origin = supplied ? callerTokens(supplied, text, unicode) : characterTokens(text, unicode).map(token =>
      new Token50({
        text: token.text, span: token.span, source: token.source,
        props: Bag.from(/** @type {[string, import("./bag.js").Entry][]} */ ([...[...token.tags].map(key => [key, BARE]),
          ["image", valued(token.image)], ["value", valued(token.value)]]).sort((a, b) => compareCodePoints(a[0], b[0]))),
      }));
    const on = [...(featureList ?? [])];
    const off = new Set(withoutFeatures ?? []);
    const both = on.find(name => off.has(name));
    if (both !== undefined) throw new GencmuError("usage", `the feature ${both} is named both to turn on and to turn off`);
    const features = new Set([...this.declared, ...on].filter(name => !off.has(name)));
    let last = this.stages.length - 1;
    // The caller chooses on the parse whether earlier stages keep their
    // full trees in the result (docs/api.md, "Parsing").
    if (stageTrees !== undefined && stageTrees !== "compact" && stageTrees !== "all") {
      throw new GencmuError("usage", `stageTrees must be "compact" or "all", not ${JSON.stringify(stageTrees)}`);
    }
    if (until !== undefined) {
      last = this.stages.findIndex((/** @type {any} */ stage) => stage.name === until);
      if (last < 0) throw new GencmuError("usage", `no stage is named ${JSON.stringify(until)}`);
    }
    const stages = [];
    let tokens = origin;
    // The first stage reads every canonical Unicode membership that the
    // table supports, whatever the text holds, and the user keys of
    // supplied tokens (engine §2).
    let inputKeys = new Set([...originKeys(unicode),
      ...origin.flatMap(token => token.props.keys().filter(key => key !== "value" && key !== "image"))]);
    /** @type {import("./static.js").StaticBag | null} the interface that the invocation of the stage before gives */
    let inputInterface = null;
    for (let index = 0; index <= last; index++) {
      const stage = this.stages[index];
      const conflict = stage.declareFeatures(tokens, sourceText, features, off, inputKeys);
      // An error that an earlier stage keeps for want of a token counts at
      // every later stage. An error that a token carries counts where the
      // chosen tree keeps its leaf, which the stage decides (engine §12.1).
      /** @type {number} */
      const stageErrors = stages.reduce((/** @type {number} */ total, /** @type {any} */ earlier) => total + (earlier.errors?.length ?? 0), 0);
      /** @type {any} */
      const report = conflict ?? stage.run(tokens, sourceText, unicode, { features, inputKeys, inputInterface, elisionOnly, stageErrors });
      report.input = tokens;
      report.inputIndex = index - 1;
      stages.push(report);
      if (report.error) break;
      if (index === 0 && report.output) inspectLexical?.(report.output);
      if (index === last) break;
      if (!report.output) {
        report.error = { kind: "grammar", stage: stage.name, message: `the ${stage.name} stage has no $OUTPUTS, so it must be last` };
        break;
      }
      tokens = report.output;
      inputKeys = new Set([...report.outputKeys].filter(key => key !== "value" && key !== "image"));
      inputInterface = report.outputInterface ?? null;
    }
    // The reports that reach the reporting stage: those that its input
    // tokens carry through its live leaves, its own, and those that earlier
    // stages kept for want of a token (engine §12.1).
    /** @type {Record<string, any[]>} */
    const collected = { errors: [], warnings: [] };
    for (const stage of stages.slice(0, -1)) for (const kind of ["errors", "warnings"]) for (const diagnostic of stage[kind] ?? []) collected[kind].push(diagnostic);
    const reporting = stages.at(-1);
    // The chosen derivation gives them in preorder: an own occurrence its
    // report, and a live leaf the reports that its token carries.
    if (reporting?.root && !reporting.error) {
      for (const { kind, diagnostic } of readingCollection(reporting.root, reporting.input, reporting.own ?? [])) collected[kind].push(diagnostic.record);
    }
    // A failed stage collects the reports of its input: through the
    // furthest token on a rejection, and all of it on other failures.
    const failedStage = stages.find(stage => stage.error);
    if (failedStage?.error.kind === "ambiguous" && failedStage.readingOwn) {
      // A tie collects the first reading, then what the second adds. A
      // carried report counts once. An own report is new only beyond the
      // number of equal reports that the first reading gave (engine §12.1).
      const carried = new Set();
      /** @type {Map<string, number>} */
      const seen = new Map();
      failedStage.readings.forEach((/** @type {any} */ reading, /** @type {number} */ index) => {
        /** @type {Map<string, number>} */
        const own = new Map();
        for (const { kind, diagnostic } of readingCollection(reading, failedStage.input, failedStage.readingOwn[index])) {
          if (diagnostic.own) {
            const key = kind + JSON.stringify(diagnostic.record);
            const count = (own.get(key) ?? 0) + 1;
            own.set(key, count);
            if (count <= (seen.get(key) ?? 0)) continue;
            collected[kind].push(diagnostic.record);
          } else {
            if (carried.has(diagnostic.record)) continue;
            carried.add(diagnostic.record);
            collected[kind].push(diagnostic.record);
          }
        }
        for (const [key, count] of own) seen.set(key, Math.max(seen.get(key) ?? 0, count));
      });
      if (collected.errors.length) failedStage.error.errors = collected.errors;
      if (collected.warnings.length) failedStage.error.warnings = collected.warnings;
    }
    // A failed check of elision-only collects warnings as a success does,
    // over the chosen derivation. No error counts there (engine §12.1).
    if (failedStage?.error.kind === "ambiguous" && failedStage.error.reason === "elision-only" && failedStage.root) {
      for (const { kind, diagnostic } of readingCollection(failedStage.root, failedStage.input, failedStage.own ?? [])) {
        if (kind === "warnings") collected.warnings.push(diagnostic.record);
      }
      if (collected.warnings.length) failedStage.error.warnings = collected.warnings;
    }
    if (failedStage && failedStage.error.kind !== "ambiguous") {
      // A grammar failure after the choice of a parse gives the reports of
      // the stage that it evaluated, in preorder, before the carried ones.
      if (failedStage.error.kind === "grammar") for (const { kind, diagnostic } of failedStage.own ?? []) collected[kind].push(diagnostic);
      const end = failedStage.error.kind === "rejected" ? Math.min(failedStage.input.length, (failedStage.error.token ?? failedStage.input.length) + 1) : failedStage.input.length;
      for (const token of failedStage.input.slice(0, end)) {
        for (const kind of ["errors", "warnings"]) for (const diagnostic of token[kind] ?? []) collected[kind].push(diagnostic);
      }
      if (collected.errors.length) failedStage.error.errors = collected.errors;
      if (collected.warnings.length && failedStage.error.kind !== "reported") failedStage.error.warnings = collected.warnings;
    }
    if (!failedStage && stages.length === last + 1 && collected.errors.length) {
      reporting.error = { kind: "reported", stage: reporting.name, errors: collected.errors, message: "the chosen derivation reports errors" };
    }
    const failed = stages.find(stage => stage.error);
    const result = {
      format: 18,
      stageTrees: stageTrees ?? "compact",
      ok: !failed && stages.length === last + 1,
      text,
      origin,
      stages,
      tree: failed && failed.error.kind !== "reported" ? null : stages.length - 1,
      error: failed ? failed.error : null,
      warnings: collected.warnings,
      features: [...features].sort(compareCodePoints),
    };
    retainRenderContext(result, unicode);
    return result;
  }
}

// The intrinsic call operation, taken when the module loads: invoke(f, x)
// runs f with x as its receiver. It reads no property of f, so a caller's
// function cannot replace how the library calls it.
const invoke = Function.prototype.call.bind(Function.prototype.call);

// The fields of a caller token that the library reads, each once.
const CALLER_FIELDS = ["text", "value", "image", "span", "source", "props", "tags", "node", "insertedBy", "before", "after", "errors", "warnings"];

/**
 * The tokens that a caller supplies instead of stage zero (docs/api.md).
 * @param {any[]} supplied
 * @param {string} text
 * @param {any} unicode
 */
function callerTokens(supplied, text, unicode) {
  if (!Array.isArray(supplied)) throw new GencmuError("usage", "tokens must be an array");
  const length = [...text].length;
  /** @param {number} index @param {string} message */
  const usage = (index, message) => new GencmuError("usage", `token ${index}: ${message}`);
  /** @param {unknown} value */
  const scalar = value => typeof value === "string" && !/[\uD800-\uDFFF]/u.test(value);
  // The list is read by index, not through its own methods, so a method
  // property of the caller's array does not stand in for the conversion.
  // Its length and each item are read once.
  const count = supplied.length;
  /** @type {any[]} */
  const items = [];
  for (let index = 0; index < count; index++) items.push(supplied[index]);
  return items.map((token, index) => {
    if (!token || typeof token !== "object") throw usage(index, "invalid input token");
    // The rules of docs/api.md for every caller token, as both libraries
    // apply them. Each field, and each endpoint of a range, is read once
    // into a snapshot. The checks and the conversion read only it, so an
    // accessor that answers differently on a second read changes nothing.
    /** @type {Record<string, any>} */
    const snapshot = {};
    for (const field of CALLER_FIELDS) snapshot[field] = token[field];
    /** @type {Record<string, [number, number]>} */
    const ranges = {};
    for (const field of ["span", "source"]) {
      const range = snapshot[field];
      const pair = Array.isArray(range) && range.length === 2 ? [range[0], range[1]] : null;
      if (!pair || !pair.every(Number.isInteger)) throw usage(index, `${field} must be a pair of integers`);
      ranges[field] = /** @type {[number, number]} */ (pair);
    }
    const { span, source } = ranges;
    const tokenText = snapshot.text;
    // The strings first, as format 49 checks them.
    for (const field of ["text", "value", "image"]) {
      if ((field === "text" || snapshot[field] !== undefined) && !scalar(snapshot[field])) throw usage(index, `${field} must contain scalar values`);
    }
    // The fields of the origin of a token are the library's own.
    for (const field of ["node", "insertedBy"]) {
      if (snapshot[field] !== undefined) throw usage(index, `${field} is a field of a token's origin, which a caller cannot supply`);
    }
    /** @param {any} list */
    const nonempty = list => list !== undefined && (!Array.isArray(list) || list.length > 0);
    if (nonempty(snapshot.before) || nonempty(snapshot.after)) {
      throw new GencmuError("usage", `token ${index} has attachments, which a caller cannot supply`);
    }
    if (nonempty(snapshot.errors) || nonempty(snapshot.warnings)) {
      throw new GencmuError("usage", `token ${index} has diagnostics, which a caller cannot supply`);
    }
    // One encoding: props, or else the bare tag list with the two string
    // fields. An explicit empty bag selects props, and a mix is refused.
    /** @type {[string, any][]} */
    let pairs;
    let value;
    let image;
    if (snapshot.props !== undefined) {
      if (snapshot.tags !== undefined || snapshot.value !== undefined || snapshot.image !== undefined) {
        throw usage(index, "mixes props with tags, value or image, which is one encoding or the other");
      }
      const props = snapshot.props;
      if (!props || typeof props !== "object" || Array.isArray(props)) throw usage(index, "props must be an object");
      // Each property of props is read once.
      pairs = Object.entries(props);
      for (const [key, entry] of pairs) {
        if (key === "value") value = entry;
        else if (key === "image") image = entry;
      }
      pairs = pairs.filter(([key]) => key !== "value" && key !== "image");
    } else {
      const tags = snapshot.tags;
      // The iterator method is a property of the caller's value, so it is
      // read once too. The intrinsic call runs that method on the tag value
      // itself, so a call property of the method plays no part. The checks
      // and the token read only the list.
      const method = tags ? tags[Symbol.iterator] : undefined;
      if (typeof method !== "function") throw usage(index, "invalid tags");
      const listed = Array.from({ [Symbol.iterator]: () => invoke(method, tags) });
      if (!listed.every(tag => isTag(tag, unicode))) throw usage(index, "invalid tags");
      pairs = listed.map(tag => [tag, true]);
      value = snapshot.value;
      image = snapshot.image;
    }
    for (const [field, entry] of [["value", value], ["image", image]]) {
      if (entry !== undefined && !scalar(entry)) throw usage(index, `${field} must contain scalar values`);
    }
    const entries = [];
    for (const [key, entry] of pairs) {
      if (entry !== true) throw usage(index, `the key ${key} cannot carry a value`);
      if (key === "_Elided") throw usage(index, "_Elided is not a key");
      // A key is a name of the notation: a tag, a lowercase key or a
      // supported engine membership (docs/engine.md §9).
      if (!/^(?!.*--)[A-Za-z][A-Za-z0-9_-]*$/.test(key) && !key.startsWith("_")) throw usage(index, `${JSON.stringify(key)} is not a key`);
      const canonical = key.startsWith("_") ? unicode.canonicalTag(key) : key;
      if (canonical === undefined || canonical === null) throw usage(index, `unsupported engine key ${key}`);
      entries.push([canonical, BARE]);
    }
    entries.push(["value", valued(value ?? tokenText)]);
    entries.push(["image", valued(image ?? tokenText)]);
    // A source counts code points of the text and lies within it. A span
    // counts tokens of the stage before, so only its order is checked.
    if (!(0 <= source[0] && source[0] <= source[1] && source[1] <= length)) {
      throw usage(index, `the source ${JSON.stringify(source)} is not a range within a text of ${length} code points`);
    }
    if (!(0 <= span[0] && span[0] <= span[1])) {
      throw usage(index, `the span ${JSON.stringify(span)} is not a range of tokens: it starts below 0 or ends before it starts`);
    }
    const sorted = /** @type {[string, import("./bag.js").Entry][]} */ (entries.sort((a, b) => compareCodePoints(a[0], b[0])));
    return new Token50({ text: tokenText, props: Bag.from(sorted), span, source });
  });
}

/**
 * The bootstrap file of a set of read documents, in the form that
 * `data/preparsed50/gencmu.json` uses.
 * @param {Map<string, any>} entries each document's entry
 * @param {(path: string) => string} read
 */
export function bootstrapText(entries, read, names = [NAMES_PATH]) {
  const header = {
    unicode: fnv1a64(read(UNICODE_PATH)),
    properties: fnv1a64(read(PROPERTIES_PATH)),
    bundledNames: Object.fromEntries([...names].sort(compareCodePoints).map(file => [file, fnv1a64(read(file))])),
  };
  const documents = Object.fromEntries([...entries].sort(([a], [b]) => compareCodePoints(a, b)));
  return JSON.stringify({ format: 50, ...header, documents }) + "\n";
}

/** @type {WeakMap<UnicodeTable, string[]>} */
const originKeyCache = new WeakMap();

/**
 * The canonical Unicode memberships that the origin producer can supply
 * with this table: each canonical tag of the catalog that the table
 * supports. Aliases are not canonical, so they are left out.
 * @param {UnicodeTable} unicode
 */
function originKeys(unicode) {
  let keys = originKeyCache.get(unicode);
  if (!keys) {
    keys = Object.keys(PROPERTY_CATALOG.tags).filter(tag => unicode.canonicalTag(tag) === tag);
    originKeyCache.set(unicode, keys);
  }
  return keys;
}


/**
 * The gates in the versions of the constants of a stage, with the place of
 * the entry or item that each one gates. A classifier is a constant, so its
 * gates are among them.
 * @param {any} stage
 * @returns {{gate: any, document: string, at: any}[]}
 */
function constantGates(stage) {
  const found = [];
  for (const versions of stage.constants.values()) for (const { record, document } of versions) {
    /** @type {any[]} */
    const pending = [record.value];
    while (pending.length) {
      const node = pending.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (let index = node.length - 1; index >= 0; index--) pending.push(node[index]);
        continue;
      }
      if (Array.isArray(node.gates)) for (const gate of node.gates) found.push({ gate, document, at: node.at ?? record.at });
      for (const [key, value] of Object.entries(node)) if (key !== "gates" && key !== "at" && value && typeof value === "object") pending.push(value);
    }
  }
  return found;
}

/**
 * The checks of features across the stages of a pipeline (engine §13), as
 * format 49 makes them. A name is a gate, a warning or an error code, and
 * never two of these. A stage cannot declare a feature with %features that
 * an earlier stage tests.
 * @param {any[]} stages
 * @param {string[]} declared the features that the pipeline declares
 */
function checkFeatures(stages, declared) {
  /** @type {Map<string, string>} */
  const kinds = new Map();
  for (const stage of stages) {
    const grammar = stage.probe;
    const roles = [];
    for (const rule of grammar.rules.values()) for (const alternative of rule.alternatives) {
      const where = { ...alternative.at, stage: stage.name };
      for (const gate of alternative.gates) roles.push({ name: gate.feature, kind: gate.kind, where });
      if (alternative.clauses.error) roles.push({ name: rule.name, kind: "error", where });
      if (alternative.clauses.warning) roles.push({ name: rule.name, kind: "warning", where });
    }
    for (const { gate, document, at } of constantGates(stage)) {
      roles.push({ name: gate.feature, kind: gate.kind, where: { document, line: at[0], column: at[1], stage: stage.name } });
    }
    for (const { name, kind, where } of roles) {
      const known = kinds.get(name);
      if (known !== undefined && known !== kind) {
        const category = known === "error" || kind === "error" ? "name" : "feature";
        throw new GencmuError("grammar", `the ${category} ${name} is used both as ${known} and ${kind}`, where);
      }
      kinds.set(name, kind);
    }
  }
  /** @type {Map<string, string>} */
  const tested = new Map();
  const local = [];
  for (const stage of stages) {
    const grammar = stage.probe;
    for (const { path: document, directive } of grammar.featureItems) for (const name of directive.args) {
      local.push(name);
      if (tested.has(name)) {
        throw new GencmuError("grammar", `${document}:${directive.at[0]}: stage ${tested.get(name)} tests local feature ${name}`,
          { document, line: directive.at[0], column: directive.at[1], stage: stage.name });
      }
    }
    for (const rule of grammar.rules.values()) for (const alternative of rule.alternatives) {
      for (const gate of alternative.gates) if (!tested.has(gate.feature)) tested.set(gate.feature, stage.name);
      if (alternative.clauses.warning && !tested.has(rule.name)) tested.set(rule.name, stage.name);
    }
    for (const { gate } of constantGates(stage)) if (!tested.has(gate.feature)) tested.set(gate.feature, stage.name);
  }
  for (const name of [...declared, ...local]) if (kinds.get(name) === "error") throw new GencmuError("grammar", `%features cannot name error code ${name}`);
}

// The methods that a %features condition cannot use: queries, neighbors,
// context beyond the input, restoration, verbatim text and classifiers.
const FEATURE_FORBIDDEN = new Set(["parse", "error-free", "followed-by", "preceded-by", "starts-input", "ends-input",
  "onward", "following-tokens", "preceding-tokens", "verbatim-text", "without-elision", "without-elision-except", "classify"]);

/**
 * A %features condition reads the whole input once (docs/notation.md, "Feature gates"). It can
 * read input strings, source, token slices, key sets, token bags and pure
 * functions of these and of closed constants. The check covers branches
 * that cannot run too.
 * @param {any} condition
 * @param {Map<string, any[]>} constants the constants of the stage
 * @param {string} document
 * @param {import("./static.js").StaticEvaluator} evaluator the static evaluator of the stage
 */
function checkFeatureCondition(condition, constants, document, evaluator) {
  /**
   * @param {string} description
   * @param {any} node
   * @returns {never}
   */
  const fail = (description, node) => {
    const at = node?.at;
    const place = at ? document + ":" + at[0] + ":" + at[1] : document;
    throw new GencmuError("grammar", place + ": a %features condition cannot " + description,
      { document, ...(at ? { line: at[0], column: at[1] } : {}) });
  };
  const closedString = (/** @type {any} */ node) => knownString(node, evaluator, null);
  /** @type {any[]} */
  const stack = [condition];
  /** @type {Set<string>} */
  const bound = new Set();
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    if (node.method !== undefined && FEATURE_FORBIDDEN.has(node.method)) fail("use ." + node.method, node);
    if (node.op === "≅" || node.op === "≇") fail("compare with " + node.op, node);
    if (node.capture !== undefined && node.capture !== "" && !bound.has(node.capture)) fail("read the capture $" + node.capture, node);
    if (node.const !== undefined && node.const !== "INPUTS" && !constants.has(node.const)) fail("read $" + node.const + ", which is not defined", node);
    if (node.method === "split" && closedString(node.args?.[0]) === "") fail("split with an empty delimiter", node);
    if (node.lambda !== undefined && node.lambda !== "") bound.add(node.lambda);
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") stack.push(value);
  }
  // The stage decides its features before it reads any gate, so a
  // condition reads no gate of its own stage, even in a branch that does
  // not run (docs/engine.md, "Static evaluation").
  const gate = conditionGate(condition, constants);
  if (gate) fail(`read the gate ${gate.gate.feature} of its own stage${gate.through ? `, which $${gate.through} reads` : ""}`, gate.reference ?? condition);
}

/**
 * The first gate that a %features condition reads, in the condition or in
 * a version of a constant that it reads, with the constant and the place
 * of its reference.
 * @param {any} condition
 * @param {Map<string, {record: any}[]>} constants
 * @returns {{gate: any, through: string | null, reference: any} | null}
 */
function conditionGate(condition, constants) {
  /** @type {{node: any, through: string | null, reference: any}[]} */
  const pending = [{ node: condition, through: null, reference: null }];
  const seen = new Set();
  while (pending.length) {
    const { node, through, reference } = /** @type {any} */ (pending.pop());
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (let index = node.length - 1; index >= 0; index--) pending.push({ node: node[index], through, reference });
      continue;
    }
    if (Array.isArray(node.gates) && node.gates.length) return { gate: node.gates[0], through, reference };
    for (const field of ["const", "apply"]) {
      const name = node[field];
      if (typeof name !== "string" || seen.has(name)) continue;
      seen.add(name);
      for (const version of constants.get(name) ?? []) pending.push({ node: version.record.value, through: through ?? name, reference: reference ?? node });
    }
    for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") pending.push({ node: value, through, reference });
  }
  return null;
}

/**
 * The string that an expression gives where the static evaluator knows it,
 * or undefined.
 * @param {any} node
 * @param {import("./static.js").StaticEvaluator} evaluator
 * @param {{name: string, index: number} | null} self the version of a constant that holds the expression
 * @returns {string | undefined}
 */
function knownString(node, evaluator, self) {
  if (!node || typeof node !== "object") return undefined;
  const value = evaluator.evaluate(node, { self });
  return value.length === 1 && value[0].kind === "string" && typeof value[0].value === "string" ? value[0].value : undefined;
}

/**
 * The checks of the constants of a stage at load (docs/notation.md, "Constants"): each
 * constant that a constant reads exists, and a split of a closed
 * expression has a delimiter that is not empty.
 * @param {Map<string, any[]>} constants
 * @param {import("./static.js").StaticEvaluator} evaluator the static evaluator of the stage
 */
function checkConstants(constants, evaluator) {
  for (const [name, versions] of constants) for (const [index, version] of versions.entries()) {
    const { record, document } = version;
    /**
     * @param {string} description
     * @param {any} at
     * @returns {never}
     */
    const fail = (description, at) => {
      throw new GencmuError("grammar", (at ? document + ":" + at[0] + ":" + at[1] : document) + ": " + description,
        { document, ...(at ? { line: at[0], column: at[1] } : {}) });
    };
    /** @type {any[]} */
    const stack = [record.value];
    while (stack.length) {
      const node = stack.pop();
      if (!node || typeof node !== "object") continue;
      if (Array.isArray(node)) {
        for (const item of node) stack.push(item);
        continue;
      }
      if (node.const !== undefined && node.const !== "INPUTS" && !constants.has(node.const)) fail("the constant $" + node.const + " is not defined", node.at);
      if (node.method === "split" && knownString(node.args?.[0], evaluator, { name, index }) === "") fail(".split() has an empty delimiter", record.at);
      for (const [key, value] of Object.entries(node)) if (key !== "at" && value && typeof value === "object") stack.push(value);
    }
  }
}

/**
 * The part of a table of hidden keys that changes how the bridge lowers a
 * document: the keys that it mentions, and the root rules that it defines or
 * that its forest predicates read.
 * @param {import("./bridge.js").HiddenKeys} table
 * @param {any} dom
 * @returns {import("./bridge.js").HiddenKeys}
 */
function relevantHiddenKeys(table, dom) {
  const mentioned = mentionedKeys(dom);
  const defined = new Set(dom.rules.map((/** @type {any} */ rule) => rule.name));
  for (const rules of hiddenKeys([dom]).roots.values()) for (const name of rules) defined.add(name);
  return {
    demanded: new Set([...table.demanded].filter(name => mentioned.has(name))),
    valued: new Set([...table.valued ?? []].filter(name => mentioned.has(name))),
    domains: new Map([...table.domains].filter(([name]) => mentioned.has(name))),
    roots: new Map([...table.roots].map(([key, rules]) => /** @type {[string, Set<string>]} */ ([key, new Set([...rules].filter(name => defined.has(name)))]))
      .filter(([, rules]) => rules.size)),
  };
}


/**
 * How the final stage defaults write value, by their written form: the
 * writers of value from the last back, each with its gates and its form.
 * The form is "children" for `value: $n.children!'value.join()`, "equal"
 * for the join of the input values of the node, "absent" for a deletion or
 * no writer, and "other" for any other form or a guarded writer. The list
 * ends at the first writer with no gate.
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @returns {{gates: any[], form: string}[]}
 */
function defaultsForm(constants) {
  const versions = constants.get("DEFAULTS");
  if (!versions?.length) return [{ gates: [], form: "absent" }];
  const value = versions.at(-1)?.record.value;
  if (!value || value.lambda === undefined || !Array.isArray(value.body?.bag)) return [{ gates: [], form: "other" }];
  const node = value.lambda;
  /** @type {{gates: any[], form: string}[]} */
  const layers = [];
  for (let index = value.body.bag.length - 1; index >= 0; index--) {
    const entry = value.body.bag[index];
    const writes = entry.kind === "write" ? entry.keys.includes("value") : entry.kind === "splat" || entry.key === "value";
    if (!writes) continue;
    let form = "other";
    if (entry.guard) form = "other";
    else if (entry.kind === "delete") form = "absent";
    else if (entry.kind === "write") {
      const join = entry.value;
      const map = join?.method === "join" && !join.args.length && join.receiver?.by?.property === "value" ? join.receiver.map : null;
      if (map?.method === "children" && map.receiver?.capture === node) form = "children";
      else if (map?.method === "tokens" && map.receiver?.method === "span" && map.receiver.receiver?.capture === node) form = "equal";
    }
    layers.push({ gates: entry.gates, form });
    if (!entry.gates.length || entry.guard) return layers;
  }
  // Defaults that write no value leave it absent.
  layers.push({ gates: [], form: "absent" });
  return layers;
}

/**
 * Gives a value status to each alternative of each rule that an early read
 * of a value reaches (docs/engine.md, "Recognition reads of a rule value"):
 * the targets of every read of a value, and then each rule whose status an
 * alternative of a reached rule reads, through the actuals of templates.
 * @param {any[]} documents the bridged documents of the stage
 * @param {Map<string, string[][][]>} calls the actuals of each call of each template
 * @param {Map<string, Map<string, Set<number>>>} params the positions of each parameter of each template
 */
function giveValueStatuses(documents, calls, params) {
  /** @type {Map<string, any[]>} */
  const statuses = new Map();
  for (const document of documents) {
    for (const entry of document.valueStatuses) {
      if (!statuses.has(entry.rule)) statuses.set(entry.rule, []);
      statuses.get(entry.rule)?.push(entry);
    }
  }
  /** @type {Set<string>} */
  const reached = new Set();
  /** @type {string[]} */
  const pending = [];
  /** @param {string} name */
  const reach = name => {
    if (reached.has(name)) return;
    reached.add(name);
    pending.push(name);
  };
  for (const document of documents) {
    for (const read of document.valueReads) {
      for (const target of read.targets) {
        if (target.ref !== undefined) reach(target.ref);
        else if (target.param !== undefined && read.template !== undefined) reach(`@${read.template}:${target.param}`);
      }
    }
  }
  while (pending.length) {
    const name = /** @type {string} */ (pending.pop());
    const marker = /^@(.+):([^:]+)$/.exec(name);
    if (marker) {
      const indexes = [...params.get(marker[1])?.get(marker[2]) ?? []];
      for (const actuals of calls.get(marker[1]) ?? []) for (const index of indexes) for (const actual of actuals[index] ?? []) reach(actual);
      continue;
    }
    for (const entry of statuses.get(name) ?? []) for (const symbol of entry.symbols) reach(symbol);
  }
  for (const [name, entries] of statuses) {
    if (!reached.has(name)) continue;
    for (const entry of entries) {
      const copy = entry.copy;
      if (!copy) continue;
      if (entry.wrap) copy.expr = { capture: entry.sole, expr: copy.expr };
      const own = copy.tags !== undefined ? copy.tags : entry.sole !== null ? { method: "tags", receiver: { capture: entry.sole }, args: [] } : undefined;
      copy.tags = own === undefined ? entry.choice : { union: [own, entry.choice] };
    }
  }
}
