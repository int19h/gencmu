// The format 50 loader: the bundle of notation 50, its bootstrap, the
// reader of grammar documents, and pipelines that parse text.

import { inPhase } from "../testing.js";
import { GencmuError } from "../errors.js";
import { extractGrammarText, resolvePath } from "../markdown.js";
import { splicePipeline } from "../splice.js";
import { Grammar } from "../grammar.js";
import { withNativeMethods } from "../dom.js";
import { BODY_MARKS50 } from "../methods.js";
import { UnicodeTable } from "../unicode.js";
import { PROPERTY_CATALOG } from "../unicode-property-catalog.js";
import { NamesScope, namesRegistry, selectedNames } from "../unicode-names.js";
import { DocumentStrings } from "../string-escapes.js";
import { characterTokens } from "../tokens.js";
import { fnv1a64 } from "../hash.js";
import { compareCodePoints, isTag } from "../tags.js";
import { BARE, Bag, valued } from "./bag.js";
import { alternativeKey, bridgeDocument, hiddenKeys, isVisibleKey, publishedValues, WRITTEN } from "./bridge.js";
import { isPlainSymbol, Stage50, Token50, readingCollection } from "./stage.js";
import { DomBuilder } from "./walk.js";
import { validateDocument50, validateFeatureDeclaration50 } from "./validate.js";
import { bindWrittenNames50, expressionArguments } from "./written.js";
import { ConstantVersions50 } from "./versions.js";
import { expandStage50, writtenPlaces50 } from "./expand.js";
import { operandFields50 } from "./records.js";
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

/**
 * The written category of a directly named target (docs/engine.md, "Load
 * and specialization"). A body symbol, a query target or a neighbor target
 * that names a template family, and not one instance of it, fails at load.
 * The final definition of each name in the stitched stage decides whether
 * it is a template. A name that an argument passes is checked where the
 * template uses it. The error stands at the nearest written place around
 * the name.
 * @param {{rule: any, document: string}[]} written the written rules of the stage, in stitched order
 * @param {string} stageName
 */
function directTemplateTargets(written, stageName) {
  /** @type {Map<string, boolean>} */
  const templates = new Map();
  for (const { rule } of written) if (rule.op !== "extend") templates.set(rule.name, !!rule.params);
  for (const { rule, document } of written) {
    /** @type {[any, [number, number] | undefined][]} */
    const pending = [[rule, rule.at]];
    while (pending.length) {
      const [node, site] = /** @type {[any, [number, number] | undefined]} */ (pending.pop());
      if (!node || typeof node !== "object") continue;
      const at = Array.isArray(node.at) ? node.at : site;
      if (Array.isArray(node)) {
        for (let index = node.length - 1; index >= 0; index--) pending.push([node[index], at]);
        continue;
      }
      const name = typeof node.ref === "string" ? node.ref : typeof node.rule === "string" && !node.call ? node.rule : undefined;
      if (name !== undefined && templates.get(name)) {
        throw new GencmuError("grammar", "a bare template reference must name one instance",
          { document, ...(at ? { line: at[0], column: at[1] } : {}), stage: stageName });
      }
      // An argument of a call passes its name to the template.
      const keys = Object.keys(node).filter(key => key !== "at" && !(key === "args" && node.call));
      for (let index = keys.length - 1; index >= 0; index--) pending.push([node[keys[index]], at]);
    }
  }
}

const RULE_HEADS = new Set(["%rule", "%extend-rule", "%redefine-rule"]);
const RULE_CLAUSES = new Set(["%conditions", "%emit", "%erased", "%error", "%warning", "%suppress-warnings"]);
const HEADERS = new Set(["%group", "%try"]);

/**
 * Whether the notation reader stops at the first group or try header of a
 * rule, or at a rule clause before that header (docs/notation.md, "Groups
 * and tries"). This library cannot load such a rule yet.
 * @param {any[]} tokens the input of the syntax stage
 * @param {number} stop
 */
function stopsAtHeader(tokens, stop) {
  /** @param {any} token */
  const opens = token => token.text.startsWith("%") && !RULE_CLAUSES.has(token.text);
  if (!HEADERS.has(tokens[stop]?.text) && !RULE_CLAUSES.has(tokens[stop]?.text)) return false;
  return HEADERS.has(tokens.slice(stop).find(opens)?.text) && RULE_HEADS.has(tokens.slice(0, stop).filter(opens).at(-1)?.text);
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
      const failure = new GencmuError("grammar", error.message, { document: path, line, column, stage: error.stage });
      throw error.token !== undefined && stopsAtHeader(result.stages.at(-1).input, error.token) ? refusal(failure) : failure;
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
    return withinHost50(() => inPhase("load", null, () => this.build(path, (/** @type {any} */ document, /** @type {any} */ inherited) => this.documentDom(document, inherited, true))));
  }

  /**
   * @param {any} path
   * @param {any} domOf
   * @returns {Pipeline50}
   */
  build(path, domOf) {
    // The written records are stitched before any semantic fold
    // (docs/engine.md, "Load and specialization"): the stages take the
    // records of DOM 50, and each document is lowered afterwards in each
    // stage that it serves.
    const written = splicePipeline(path, (document, inherited) => {
      const dom = domOf(document, inherited);
      if (!dom) return undefined;
      return { format: dom.format, rules: dom.rules, directives: dom.directives, constants: dom.constants, classifiers: [], implications: [] };
    });
    const { features } = written;
    /** @type {(() => void)[]} the checks of the obligatory closed roles, in stage order */
    const roles = [];
    /** @type {import("./bridge.js").KeyValues} the values that the input tokens of the stage in hand can have */
    let inputs = new Map();
    const stages = written.stages.map(writtenStage => {
      const source = sourceStage(writtenStage);
      expressionArguments(source.rules, source.constants, source.directives);
      // A body symbol or a target that names a template family directly is
      // the wrong written category (directTemplateTargets).
      directTemplateTargets(source.rules, writtenStage.name);
      const bindings = new WeakMap();
      const bindRuleNames = bindWrittenNames50(source.declarations, source.rules, source.versions, writtenStage.name, bindings);
      const places = writtenPlaces50(writtenStage.documents);
      const expansion = expandStage50(writtenStage.documents, this.unicode, places);
      const incoming = inputs;
      /** @param {ReturnType<typeof expandStage50>} expansion @param {boolean} initial */
      const build = (expansion, initial) => {
        const { stage, bridged, origins, constants: stageConstants, pending50, queryLinks, values } = lowerStage(writtenStage, expansion, bindings, incoming, places);
        if (initial) inputs = values;
        const documents = [...bridged.values()];
        // Each rule that an early read of a value reaches gives its completed
        // items a value status (earley.js, valueStatus).
        giveValueStatuses(documents);
        // The written targets of the rules of each document, for the splice
        // inventory (grammar.js, checkDiagnosticsAndSplices).
        const writtenTargets50 = new Map([...bridged].map(([document, result]) => [document, result.writtenTargets50]));
        const templates50 = expansion.grammar && { ...expansion.grammar, order: expansion.grammar.order.filter(name => !pending50.has(name)), pending50 };
        const queryTags50 = (/** @type {any} */ body) => isPlainSymbol(body) ? undefined : {emptySet:true};
        /** @param {any} runs */
        const grammar = runs => withNativeMethods(() => new Grammar(stage.name, runs, this.unicode, { writtenTargets50, templates50, places50: places, queryTags50 }));
        const made = new Stage50(stage.name, stage.documents, origins, stageConstants, grammar);
        // The final rule names bind after the stage checks its resolution
        // directive and its start rule (docs/engine.md, "2. Grammars").
        if (initial) bindRuleNames();
        const featureDeclarations = stage.documents.flatMap((/** @type {any} */ run) => run.dom.directives
          .filter((/** @type {any} */ directive) => directive.name === "features")
          .map((/** @type {any} */ directive) => ({ directive, document: run.path })));
        made.defaultsKeys = defaultsKeys(stageConstants);
        made.queryLinks = queryLinks;
        made.places50 = places;
        made.featureDeclarations = featureDeclarations;
        if (initial) for (const { directive, document } of featureDeclarations) {
          validateFeatureDeclaration50({ ...directive, conditions: directive.conditions50 ?? [] }, document, this.unicode);
        }
        // An obligatory closed role fails at load where its evaluation fails
        // (closedRoles), after the written checks of every stage.
        if (initial) roles.push(() => closedRoles(stage.name, stageConstants, this.unicode));
        for (const document of documents) {
          for (const [name, read] of document.reads50) made.reads50.set(name, read);
          for (const [name, text] of document.suppliers50) made.suppliers50.set(name, text);
          for (const [name, error] of document.failures50) made.failures50.set(name, error);
          // A test that enumerates the values of a key reads the values that
          // the writes of the stage give it (stage.js, unreadPayload).
          for (const read of document.domainReads) made.domains50.set(read.key, document.domains.get(read.key) ?? []);
        }
        return made;
      };
      /** @type {Stage50 & {selectEntries?: (features: Set<string>) => Stage50}} */
      const base = build(expansion, true);
      /** @type {Set<string>} */
      const names = new Set();
      entryView(expansion, bindings, names);
      if (names.size) {
        const gateNames = [...names];
        /** @type {Map<string, Stage50>} each selected stage keeps its own input specializations */
        const selections = new Map();
        base.selectEntries = features => {
          const key = gateNames.map(name => features.has(name) ? "1" : "0").join("");
          let selected = selections.get(key);
          if (!selected) {
            selected = build(entryView(expansion, bindings, names, features), false);
            selections.set(key, selected);
          }
          return selected;
        };
      }
      return base;
    });
    // A stage that a later stage reads declares $OUTPUTS (the binding rule).
    for (const stage of stages.slice(0, -1)) {
      if (stage.publishes) continue;
      const document = stage.runs[0]?.path;
      throw new GencmuError("grammar", `the ${stage.name} stage has no $OUTPUTS, so it must be last`, { ...(document ? { document } : {}), stage: stage.name });
    }
    checkFeatures(stages, features);
    // The written checks of the whole pipeline come first, and then the
    // closed roles in stage order (docs/engine.md, "Load and specialization").
    for (const check of roles) check();
    return new Pipeline50(path, stages, this, features);
  }
}

/**
 * The written records of a stitched stage, before expansion: its rules, the
 * versions of its constants, the directives of its documents, and all of
 * its declarations in written order.
 * @param {import("../splice.js").SplicedStage} stage
 */
function sourceStage(stage) {
  /** @type {{rule: any, document: string}[]} */
  const rules = [];
  /** @type {import("./written.js").WrittenDeclaration50[]} */
  const declarations = [];
  /** @type {Map<string, {record: any, document: string}[]>} */
  const versions = new Map();
  for (const { path: document, dom } of stage.documents) {
    /** @type {{at:any, category:number, declaration:import("./written.js").WrittenDeclaration50}[]} */
    const here = [];
    for (const rule of /** @type {any[]} */ (dom.rules)) {
      rules.push({ rule, document });
      here.push({ at: rule.at, category: 0, declaration: { rule, document } });
    }
    for (const constant of /** @type {any[]} */ (dom.constants)) {
      const own = versions.get(constant.name) ?? [];
      versions.set(constant.name, own);
      here.push({ at: constant.at, category: 2, declaration: { constant, document, index: own.length } });
      own.push({ record: constant, document });
    }
    for (const directive of dom.directives) {
      if (directive.name === "features") here.push({ at: directive.at, category: 1, declaration: { feature: directive, document } });
    }
    // Equal positions keep category order (docs/engine.md, "2. Grammars").
    const place = (/** @type {any} */ at) => Array.isArray(at) ? at[0] * 1e6 + at[1] : Infinity;
    here.sort((left, right) => place(left.at) - place(right.at) || left.category - right.category);
    for (const { declaration } of here) declarations.push(declaration);
  }
  // The steps of the resolution directives can call templates in their
  // patterns.
  const directives = stage.documents.flatMap(({ path: document, dom }) => dom.directives.map((/** @type {any} */ directive) => ({ directive, document })));
  return { rules, constants: [...versions.values()].flat(), directives, versions, declarations };
}

/**
 * Lowers the expanded records of a stitched stage in that stage
 * (docs/engine.md, "Load and specialization"): the stage gives one static
 * evaluator over its constants in stitched order, and the bridge reads
 * every constant through it. The stage then holds the lowered records of
 * its runs, in the same order.
 * @param {import("../splice.js").SplicedStage} stage a stage of written records, as splicePipeline gives it
 * @param {ReturnType<typeof expandStage50>} expansion the same stage with an ordinary rule for each instance
 * @param {WeakMap<object, any[]>} bindings the written operands of each rule (written.js)
 * @param {import("./bridge.js").KeyValues} inputs the values that the input tokens of the stage can have (bridge.js, publishedValues)
 * @param {WeakMap<any, string>} places the document of each written place (expand.js, writtenPlaces50)
 */
function lowerStage(stage, expansion, bindings, inputs, places) {
  const constants = new ConstantVersions50();
  /** @type {Map<any, import("./versions.js").VersionSite>} */
  const sites = new Map();
  /** @type {Map<string, {format: 50, rules: any[], directives: any[], constants: any[]}>} the records of the stage in each document */
  const sources = new Map();
  for (const run of expansion.documents) {
    for (const constant of run.dom.constants) {
      if (!constants.has(constant.name)) constants.set(constant.name, []);
      const versions = /** @type {any[]} */ (constants.get(constant.name));
      sites.set(constant, { name: constant.name, index: versions.length });
      versions.push({ record: constant, document: run.path });
    }
    const source = sources.get(run.path) ?? { format: 50, rules: [], directives: [], constants: [] };
    sources.set(run.path, source);
    for (const key of /** @type {const} */ (["rules", "directives", "constants"])) for (const record of run.dom[key]) source[key].push(record);
  }
  /** @type {Map<string, GencmuError>} the failure of each reference that recognition cannot enter, by its name */
  const pending50 = new Map(expansion.grammar?.pending50);
  const context = { constants, bindings, siteOf: (/** @type {any} */ record) => sites.get(record) ?? null, defaults: defaultsForm(constants), defaultsKeys: defaultsKeys(constants),
    instances: expansion.instanceRules, failures: pending50, queryLinks: { bodies: new Map(), failures: new Map() }, places };
  const origins = new Map();
  // Every document reads one table of the whole stage, since a constant of
  // another document can read or write a key where this one uses it.
  const table = hiddenKeys([...sources.values()], constants, inputs);
  /** @type {Map<string, any>} */
  const bridged = new Map();
  /** @type {Map<any, any>} the lowered record of each written record */
  const lowered = new Map();
  for (const [document, dom] of sources) {
    const result = bridgeDocument(dom, document, origins, table, context);
    bridged.set(document, result);
    for (const key of /** @type {const} */ (["rules", "directives", "constants"])) {
      dom[key].forEach((record, index) => lowered.set(record, result[key][index]));
    }
  }
  /** @type {Set<string>} */
  const declared = new Set();
  const documents = expansion.documents.map((/** @type {any} */ run) => {
    // The classifiers that the records of a document read stand in its
    // first run (docs/engine.md §2, "Classification").
    const classifiers = declared.has(run.path) ? [] : bridged.get(run.path).classifiers;
    declared.add(run.path);
    return { path: run.path, dom: { format: 49, rules: run.dom.rules.filter((/** @type {any} */ rule) => !pending50.has(rule.name)).map((/** @type {any} */ rule) => lowered.get(rule)),
      directives: run.dom.directives.map((/** @type {any} */ directive) => lowered.get(directive)),
      constants: run.dom.constants.map((/** @type {any} */ constant) => lowered.get(constant)), classifiers, implications: [] } };
  });
  // The recognizer reads $INPUTS as a constant whose value specialization
  // gives: the permission set of the invocation, with its visible keys.
  if (documents.length) {
    const constant = { name: "INPUTS", op: "define", value: { inputs: true }, at: [1, 1] };
    const id = `inputs:${stage.name}`;
    origins.set(id, { constant, staged: { name: "INPUTS", index: 0 }, form: "keys", inputs: true, document: documents[0].path });
    documents[0].dom.constants = [{ name: "INPUTS", op: "define", value: { tag: WRITTEN }, at: [1, 1], origin50: id }, ...documents[0].dom.constants];
  }
  return { stage: { ...stage, documents: /** @type {any} */ (documents) }, bridged, origins, constants, pending50, queryLinks: context.queryLinks,
    values: publishedValues([...sources.values()], constants, inputs) };
}

/**
 * Runs work of the grammar API. A computation that exhausts the stack or
 * another limit of the host gives a marked refusal, never an exception of
 * the host (docs/engine.md, "Load and specialization").
 * @template T
 * @param {() => T} run
 * @returns {T}
 */
function withinHost50(run) {
  try {
    return run();
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    throw refusal(new GencmuError("grammar", `the format 50 engine cannot yet finish this work within the limits of the host: ${error.message}`));
  }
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
    return withinHost50(() => this.parseHere(text, options));
  }

  /**
   * @param {string} text
   * @param {any} [options]
   */
  parseHere(text, options = {}) {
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
    for (let index = 0; index <= last; index++) {
      const stage = this.stages[index];
      const conflict = stage.declareFeatures(tokens, sourceText, features, off, inputKeys);
      // An error that an earlier stage keeps for want of a token counts at
      // every later stage. An error that a token carries counts where the
      // chosen tree keeps its leaf, which the stage decides (engine §12.1).
      /** @type {number} */
      const stageErrors = stages.reduce((/** @type {number} */ total, /** @type {any} */ earlier) => total + (earlier.errors?.length ?? 0), 0);
      /** @type {any} */
      const report = conflict ?? (stage.selectEntries?.(features) ?? stage).run(tokens, sourceText, unicode, { features, inputKeys, elisionOnly, stageErrors });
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
 * The gates in the surviving rules and constant versions, with the place of
 * the entry or item that each one gates. A classifier is a constant, so its
 * gates are among them.
 * @param {any} stage
 * @returns {{gate: any, document: string, at: any}[]}
 */
function writtenGates(stage) {
  const found = [];
  const records = [...stage.constants.values()].flat();
  for (const rule of stage.probe.rules.values()) {
    const seen = new Set();
    for (const alt of rule.alternatives) {
      const owner = stage.origins.get(alternativeKey(alt.document, {name:rule.name, at:[alt.at.line,alt.at.column]}, 0));
      if (owner && !seen.has(owner.rule)) {
        seen.add(owner.rule);
        records.push({record:owner.rule, document:owner.document});
      }
    }
  }
  for (const { record, document } of records) {
    /** @type {any[]} */
    const pending = [record];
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
  const inventory = new Map(stages.map(stage => [stage,writtenGates(stage)]));
  for (const stage of stages) {
    const grammar = stage.probe;
    const roles = [];
    for (const rule of grammar.rules.values()) for (const alternative of rule.alternatives) {
      const where = { ...alternative.at, stage: stage.name };
      for (const gate of alternative.gates) roles.push({ name: gate.feature, kind: gate.kind, where });
      if (alternative.clauses.error) roles.push({ name: rule.name, kind: "error", where });
      if (alternative.clauses.warning) roles.push({ name: rule.name, kind: "warning", where });
    }
    for (const { gate, document, at } of inventory.get(stage) ?? []) {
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
    for (const { gate } of inventory.get(stage) ?? []) if (!tested.has(gate.feature)) tested.set(gate.feature, stage.name);
  }
  for (const name of [...declared, ...local]) if (kinds.get(name) === "error") throw new GencmuError("grammar", `%features cannot name error code ${name}`);
}

/**
 * The load rule of obligatory closed roles (docs/engine.md, "Load and specialization"):
 * the final $OUTPUTS and the final $DEFAULTS of a stage, where the written
 * expression of the role is closed. The ordinary evaluator evaluates it,
 * and the role test of specialization checks it, so a failure fails the
 * pipeline at load. A role that is not closed waits for specialization.
 * @param {string} stage
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @param {UnicodeTable} unicode
 */
function closedRoles(stage, constants, unicode) {
  const roles = ["OUTPUTS", "DEFAULTS"].filter(name => {
    const value = constants.get(name)?.at(-1)?.record.value;
    return value !== undefined && closedRole(value);
  });
  if (!roles.length) return;
  const probe = new Stage50(stage, [], new Map(), constants, () => null);
  const data = probe.stageData([], [], { features: new Set(), inputKeys: new Set(), unicode });
  if (roles.includes("OUTPUTS")) probe.maskKeys(data);
  if (roles.includes("DEFAULTS")) probe.defaultsRole(data);
}

/**
 * Whether the written expression of a role is closed (docs/engine.md, "Load
 * and specialization"): literals, groups, lists, bags with ungated entries,
 * closed operators, conditionals and closed methods on these. A literal
 * function is closed as a function, whatever its body. A name of a constant,
 * a call, a parameter, a gate, an occurrence, a span, a pattern, a forest, a
 * classification and $INPUTS are not closed.
 * @param {any} node
 * @returns {boolean}
 */
function closedRole(node) {
  if (node.lambda !== undefined) return true;
  const open = new Set(["const", "apply", "param", "capture", "item", "inputs", "pattern", "gates50"]);
  const methods = new Set(["keys", "flags", "classes", "select", "has", "has-value", "overlaps", "present", "join", "union", "all", "any", "split", "ngrams", "at-most"]);
  /** @type {any[]} */
  const stack = [node];
  while (stack.length) {
    const item = stack.pop();
    if (!item || typeof item !== "object") continue;
    if (Array.isArray(item)) {
      for (const each of item) stack.push(each);
      continue;
    }
    if ([...open].some(key => item[key] !== undefined)) return false;
    if (Array.isArray(item.gates) && item.gates.length) return false;
    if (item.method !== undefined && !methods.has(item.method)) return false;
    if (item.lambda !== undefined) return false;
    for (const [key, value] of Object.entries(item)) if (key !== "at" && value && typeof value === "object") stack.push(value);
  }
  return true;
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
 * The keys other than value and image that the final stage defaults can
 * write, by their written form, or null where they write none. Defaults of
 * another form than a bag, or a bag with a splat, can write any key.
 * @param {Map<string, {record: any, document: string}[]>} constants
 * @returns {string | null} how a message names the keys
 */
function defaultsKeys(constants) {
  const value = constants.get("DEFAULTS")?.at(-1)?.record.value;
  if (!value) return null;
  const bag = value.lambda !== undefined ? value.body?.bag : undefined;
  if (!bag) return "keys through its form";
  /** @type {Set<string>} */
  const written = new Set();
  for (const entry of bag) {
    if (entry.kind === "write") for (const key of entry.keys) written.add(key);
    else if (entry.kind === "bare" || entry.kind === "copy") written.add(entry.key);
    else if (entry.kind === "splat") return "keys through a splat";
  }
  written.delete("value");
  written.delete("image");
  return written.size ? `the key ${[...written][0]}` : null;
}

/**
 * Gives a value status to each alternative of each rule that an early read
 * of a value reaches (docs/engine.md, "Recognition reads of a rule value"):
 * the targets of every read of a value, and then each rule whose status an
 * alternative of a reached rule reads.
 * @param {any[]} documents the bridged documents of the stage
 */
function giveValueStatuses(documents) {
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
      }
    }
  }
  while (pending.length) {
    const name = /** @type {string} */ (pending.pop());
    for (const entry of statuses.get(name) ?? []) for (const symbol of entry.symbols) reach(symbol);
  }
  for (const [name, entries] of statuses) {
    if (!reached.has(name)) continue;
    for (const entry of entries) {
      const copy = entry.copy;
      if (!copy) continue;
      if (entry.wrap) {
        // The route record belongs to the root of the body, with the fault of a neighbor guard. The other marks name the symbol.
        const { routes, guardFault, ...marks } = BODY_MARKS50.get(copy.expr) ?? {};
        BODY_MARKS50.set(copy.expr, marks);
        copy.expr = { capture: entry.sole, expr: copy.expr };
        BODY_MARKS50.set(copy.expr, { routes, ...(guardFault && { guardFault }) });
      }
      const own = copy.tags !== undefined ? copy.tags : entry.sole !== null ? { method: "tags", receiver: { capture: entry.sole }, args: [] } : undefined;
      copy.tags = own === undefined ? entry.choice : { union: [own, entry.choice] };
    }
  }
}

/** @param {ReturnType<typeof expandStage50>} expansion @param {WeakMap<object, any[]>} bindings
 * @param {Set<string>} names @param {Set<string>} [features] */
function entryView(expansion, bindings, names, features) {
  const copies = new Map(), instanceRules = new Map();
  /** @param {any} node @param {string} [slot] @returns {any} */
  function select(node, slot) {
    if (copies.has(node)) return copies.get(node);
    const gates = slot === "bagEntry" || slot === "listItem" ? node.gates : [];
    if (gates.length && features && !gates.every((/** @type {any} */ gate) => features.has(gate.feature) !== gate.negated)) {
      copies.set(node, null);
      return null;
    }
    if (!features) for (const gate of gates) names.add(gate.feature);
    let result = gates.length && features ? { ...node, gates: [] } : node;
    for (const [key, value, kind] of operandFields50(node, slot)) {
      const next = select(value, kind);
      if (next === value) continue;
      if (result === node) result = Array.isArray(node) ? node.slice() : { ...node };
      result[key] = next;
    }
    if (result !== node) {
      if (slot === "bagEntry[]" || slot === "listItem[]") result = result.filter(Boolean);
      if (slot === "rules" || slot === "expression") Object.defineProperty(result, "written50", { value: node });
      if (bindings.has(node)) bindings.set(result, /** @type {any[]} */ (bindings.get(node)));
    }
    if (expansion.instanceRules?.has(node)) instanceRules.set(result, expansion.instanceRules.get(node));
    copies.set(node, result);
    return result;
  }
  const documents = expansion.documents.map(run => ({ ...run, dom: select(run.dom, "document") }));
  return { ...expansion, documents, instanceRules };
}
