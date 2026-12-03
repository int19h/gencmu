export type TagSet = Set<string>;
export type Span = [number, number];
export type Position = [number, number];
export type ErrorLocation = {
    document?: string;
    line?: number;
    column?: number;
    stage?: string;
    rule?: string;
    code?: string;
    group?: import("./ranked.js").GroupSite;
    option?: number;
    expression?: unknown;
    inheritance?: import("./ranked.js").GroupSite[];
};
export type Resources = (path: string) => string | undefined;
export type Verdict = "unique" | "resolved" | "tie";
export type TokenNode = {
    kind: "token";
    /**
     * the terminal the token was read as
     */
    terminal: string;
    /**
     * the token's index in the stage's input
     */
    token: number;
    span: Span;
    source: Span;
};
export type ElidedNode = {
    kind: "elided";
    terminal: string;
    span: Span;
    source: Span;
    /**
     * the string of the terminator's `=` test, if it
     * has one, which a restored token stores (engine §7)
     */
    value?: string;
};
export type RuleNode = {
    kind: "rule";
    rule: string;
    span: Span;
    source: Span;
    tags: TagSet;
    children: ResultNode[];
};
export type ResultNode = TokenNode | ElidedNode | RuleNode;
export type Expectation = {
    terminal: string;
    rules: string[];
};
export type ParseError = {
    kind: "rejected" | "reported" | "ambiguous" | "grammar" | "feature-conflict";
    feature?: string;
    /**
     * the envelope's collected errors
     */
    errors?: ParseWarning[];
    /**
     * warnings of a rejected, feature, or grammar failure
     */
    warnings?: ParseWarning[];
    stage?: string;
    /**
     * why an ambiguous error is
     * one: a tie (engine §6) or the check of elision-only (engine §7)
     */
    reason?: "tie" | "elision-only";
    /**
     * a defect that the check of
     * elision-only found: it lost its chosen derivation (engine §7.9)
     */
    code?: "elision-witness-lost";
    /**
     * for that defect, the chosen tree
     */
    chosen?: ResultNode;
    /**
     * for that defect, the terminators
     * that the check wrote back, in their order of insertion
     */
    completion?: Restoration[];
    token?: number;
    source?: Span;
    line?: number;
    column?: number;
    boundary?: {
        rule: string;
        condition: number;
        at: number;
    };
    expected?: Expectation[];
    readings?: ResultNode[];
    /**
     * for an error of elision-only, where its
     * two readings first differ (engine §7.10)
     */
    witness?: Witness;
    document?: string;
    message: string;
};
export type Restoration = {
    terminal: string;
    at: number;
    source: Span;
    value?: string;
};
export type Action = ReadAction | CloseAction;
export type ReadAction = {
    kind: "read";
    token: number;
    terminal: string;
};
export type CloseAction = {
    kind: "close";
    item: Item;
};
export type StageReport = TiedStageReport | SettledStageReport;
export type TiedStageReport = StageReportBase & {
    verdict: "tie";
    witness: Witness;
};
export type SettledStageReport = StageReportBase & {
    verdict: "unique" | "resolved" | null;
    witness: null;
};
export type Witness = [WitnessAction, WitnessAction];
export type WitnessAction = WitnessRead | WitnessClose | WitnessElided;
export type WitnessElided = {
    kind: "elided";
    /**
     * the position in the stage's input where the
     * terminator was written back
     */
    at: number;
    /**
     * the terminal that read it
     */
    terminal: string;
};
export type WitnessRead = {
    kind: "read";
    /**
     * the index of the token in the stage's input
     */
    token: number;
    /**
     * the terminal that read it
     */
    terminal: string;
};
export type WitnessClose = {
    kind: "close";
    /**
     * the rule of the production; for a helper, the
     * rule whose alternative introduced it
     */
    rule: string;
    /**
     * the number of the production (engine §3)
     */
    production: number;
    /**
     * whether the production is a helper's
     */
    helper: boolean;
    /**
     * the tokens that the production covers
     */
    span: Span;
};
export type StageReportBase = {
    name: string;
    /**
     * the tokens handed to the next stage
     */
    output: Token[] | null;
    /**
     * the chosen tree, or null for a stage
     * that rejected its input or tied
     */
    tree: ResultNode | null;
    error: ParseError | null;
    /**
     * the tokens the stage read
     */
    input?: Token[];
    /**
     * diagnostics without a token after successful empty emission
     */
    errors: ParseWarning[];
    /**
     * diagnostics without a token after successful empty emission
     */
    warnings: ParseWarning[];
};
export type ParseWarning = {
    stage: string;
    code: string;
    rule: string;
    message: string;
    /**
     * the node's span over the stage's input tokens
     */
    span: Span;
    /**
     * the node's range of the original text
     */
    source: Span;
    /**
     * default rejection evidence for an error's competing options
     */
    rejection?: CompetitorRejection;
};
export type CompetitorRejection = {
    token: number;
    source: Span;
    line: number;
    column: number;
    expected: Expectation[];
};
export type Feature = {
    name: string;
    kind: "gate" | "warning";
    /**
     * whether an unconditional global or local declaration enables it
     */
    default: boolean;
};
export type ParseResult = {
    ok: boolean;
    stages: StageReport[];
    /**
     * the last stage's tree
     */
    tree: ResultNode | null;
    error: ParseError | null;
    text: string;
    /**
     * the reporting collection
     */
    warnings: ParseWarning[];
    /**
     * the features enabled for this parse,
     * including activation before failure and only stages reached.
     * Unknown caller-enabled names are included. Not part of canonical JSON.
     */
    features: string[];
};
export type InputToken = {
    tags: Iterable<string>;
    span: Span;
    source: Span;
    text: string;
    value?: string;
    image?: string;
    before?: unknown[];
    after?: unknown[];
    errors?: unknown[];
    warnings?: unknown[];
};
export type ParseOptions = {
    /**
     * the features to turn on, besides
     * those the pipeline turns on
     */
    features?: Iterable<string>;
    /**
     * the features to turn off,
     * including defaults. A holding conditional declaration for a disabled
     * feature gives a feature-conflict result. A name in both lists is a
     * usage error
     */
    withoutFeatures?: Iterable<string>;
    /**
     * the name of the last stage to run
     */
    until?: string;
    /**
     * override the grammar's own
     * elision-only setting
     */
    elisionOnly?: boolean | null;
    /**
     * the first stage's input, in place of the
     * text's characters
     */
    tokens?: InputToken[];
};
export type GrammarDom = {
    format: number;
    rules: DomRule[];
    directives: DomDirective[];
    constants: DomConstant[];
    classifiers: DomClassifier[];
    implications: DomImplication[];
};
export type DomClassifier = {
    name: string;
    entries: DomEntry[];
    at: Position;
};
export type DomEntry = {
    /**
     * gates only
     */
    gates: Gate[];
    /**
     * the unresolved string keys
     */
    keys: Term[];
    op: "∈" | "∉";
    /**
     * an identifier tag that starts and ends with an uppercase ASCII letter
     */
    class: string;
    at: Position;
};
export type DomImplication = {
    if: Term;
    then: Term;
    at: Position;
};
export type DomConstant = {
    name: string;
    op: "define" | "redefine";
    value: Term;
    at: Position;
};
export type Recipe = {
    concat: Term[];
};
export type DomDirective = {
    conditions?: Condition[];
    name: string;
    /**
     * the operands, which `ambiguity-resolution`
     * lacks: it has `steps` instead
     */
    args: string[];
    /**
     * the steps of `ambiguity-resolution`
     */
    steps?: RankingStep[];
    at: Position;
};
export type DomRule = BodyRule | InstanceBinding;
export type BodyRule = {
    params?: string[];
    args?: TemplateArgument[];
    instance?: never;
    name: string;
    op: "define" | "redefine" | "extend";
    tags?: Term;
    alternatives: DomAlternative[];
    emit?: Emission;
    conditions: Condition[];
    erased?: true;
    value?: Recipe;
    image?: Recipe;
    error?: Recipe;
    warning?: Recipe;
    suppressWarnings?: string[];
    at: Position;
};
export type InstanceBinding = {
    name: string;
    op: "define" | "redefine";
    instance: TemplateCall;
    conditions: [];
    at: Position;
    params?: never;
    args?: never;
    tags?: never;
    alternatives?: never;
    emit?: never;
    erased?: never;
    value?: never;
    image?: never;
    error?: never;
    warning?: never;
    suppressWarnings?: never;
};
export type DomAlternative = {
    gates: Gate[];
    expr: Expr;
    tags?: Term;
    value?: Recipe;
    image?: Recipe;
};
export type Gate = {
    feature: string;
    kind: "gate";
    negated: boolean;
};
export type Parameter = {
    param: string;
    at: Position;
};
export type TemplateCall = {
    call: string;
    args: TemplateArgument[];
    at: Position;
};
export type QueryTarget = {
    rule: string;
} | {
    terminal: string;
} | TemplateCall | Parameter;
export type TemplateArgument = Term | {
    rule: string;
} | TemplateCall | Parameter | {
    range: [Term, Term];
} | {
    wildcard: true;
} | Splice | TestedSymbol | {
    body: Expr;
} | {
    targets: QueryTarget[];
} | {
    requirements: Requirement[];
};
export type Pattern = ((PatternRuleAtom & {
    exact?: true;
    children?: PatternChildren;
}) | ((PatternAtom | {
    test: "=" | "≠";
    value: Term;
    expr: PatternTestTarget;
} | PatternTagTest) & {
    exact?: true;
}) | {
    any: true;
    exact?: true;
    children: PatternChildren;
} | {
    union: Pattern[];
} | {
    intersection: Pattern[];
} | {
    difference: [Pattern, Pattern];
} | {
    path: "descendant" | "first" | "last";
    pattern: Pattern;
});
export type PatternRuleAtom = {
    name: string;
    at: Position;
} | TemplateCall | Parameter;
export type PatternTerminal = {
    terminal: string;
    at: Position;
};
export type PatternAtom = Parameter | PatternTerminal | {
    literal: {
        string: string;
    };
    at: Position;
} | {
    range: [Term, Term];
    at: Position;
} | {
    wildcard: true;
    at: Position;
} | {
    constant: string;
    at: Position;
};
export type PatternTagTest = {
    test: "tags";
    requirements: Requirement[];
    expr: PatternAtom | PatternRuleAtom;
};
export type PatternTestTarget = PatternAtom | PatternRuleAtom | {
    test: "tags";
    requirements: Requirement[];
    expr: PatternAtom | PatternRuleAtom;
};
export type PatternChildren = PatternItem[];
export type PatternItem = {
    child: Pattern;
} | {
    siblings: true;
} | {
    optional: PatternChildren;
} | {
    repeat: PatternChildren;
    separator?: PatternChildren;
} | {
    choice: PatternChildren[];
};
export type Splice = {
    splice: {
        ref: string;
    } | TemplateCall;
};
export type PositionMarker50 = {
    marker: "⊢" | "⊣";
    at: Position;
};
export type Expr = {
    choice: Expr[];
} | {
    ranked: Expr[];
} | {
    and: Expr[];
} | {
    seq: Expr[];
} | {
    repeat: Expr;
    separator?: Expr;
    chain?: "left" | "right";
} | {
    optional: Expr;
    elidable?: true;
    default?: Term;
} | {
    capture: string;
    expr: Expr;
} | Splice | {
    ref: string;
} | {
    range: [Term, Term];
} | {
    literal: Term;
} | {
    wildcard: true;
} | {
    test: "=" | "≠";
    value: Term;
    expr: TestedSymbol;
} | {
    test: "tags";
    requirements: Requirement[];
    expr: TestedSymbol;
} | {
    empty: true;
} | TemplateCall | Parameter | PositionMarker50;
export type TestOp = "tags" | "=" | "≠";
export type TestedSymbol = TemplateCall | Parameter | Splice | {
    ref: string;
} | {
    range: [Term, Term];
} | {
    literal: Term;
} | {
    wildcard: true;
} | {
    test: "tags";
    requirements: Requirement[];
    expr: TestedSymbol;
};
export type Emission = {
    items: EmitItem[];
};
export type EmitItem = {
    capture?: string;
    insert?: true;
    tags?: Term;
    value?: Recipe;
    image?: Recipe;
    before?: string[];
    after?: string[];
};
export type Comparator = "=" | "≠" | "∈" | "∉" | "⊆" | "⊈" | "≅" | "≇";
export type Condition = {
    method: string;
    receiver: Term;
    args: Argument[];
} | {
    any: Condition[];
} | {
    all: Condition[];
} | {
    not: Condition;
} | {
    captured: string;
} | {
    if: Condition;
    then: Condition;
} | {
    nonempty: Term;
} | {
    op: Comparator;
    left: Term;
    right: Term;
};
export type Term = {
    method: string;
    receiver: Term;
    args: Argument[];
} | {
    concat: Term[];
} | {
    pattern: Pattern;
} | {
    string: string;
} | {
    tag: string;
} | {
    emptySet: true;
} | {
    union: Term[];
} | {
    if: Condition;
    then: Term;
} | {
    intersection: Term[];
} | {
    difference: [Term, Term];
} | {
    capture: string;
} | ConstantTerm | TemplateCall | Parameter;
export type ConstantTerm = {
    const: string;
    at: Position;
    value?: TermValue;
};
export type Argument = Term | {
    body: Expr | {
        seq: (Expr | {
            remainder: true;
        })[];
    };
} | {
    rule: string;
} | {
    terminal: string;
} | {
    classifier: string;
} | {
    integer: string;
} | PositionMarker50;
export type GrammarSymbol = {
    slot?: import("./ranked.js").RankedGroup;
    name: string;
    terminal: boolean;
    optionalRoute?: "empty" | "written";
    /**
     * the test on the symbol's own span; not part
     * of the terminal's identity (engine §4)
     */
    test?: SymbolTest;
    literal?: string;
    /**
     * written parameter transfers along this call
     */
    flow50?: import("./methods.js").TemplateFlow50[];
    /**
     * a call outside the preparation limit
     */
    pendingCall50?: import("./errors.js").GencmuError;
    /**
     * a failed operand of this terminal
     */
    scanFailure50?: import("./errors.js").GencmuError;
    wildcard?: true;
    /**
     * the endpoints of a range. Its name
     * records the written range (engine §4)
     */
    characters?: CharacterClass;
};
export type Requirement = {
    negated: boolean;
    value: Term;
};
export type SymbolTest = {
    op: TestOp;
    value?: string;
    positive?: TagSet;
    negative?: TagSet;
    inner?: SymbolTest;
    written: string;
};
export type CharacterClass = {
    from: number;
    to: number;
};
export type Capture = {
    name: string;
    /**
     * a captured terminator forwarded through its helper
     */
    terminal?: boolean;
    /**
     * the position of the captured symbol
     */
    index: number;
};
export type ReadyCondition = {
    condition: Condition;
    readyAt: number;
    /**
     * whether this step introduces a whole-rule boundary literal
     */
    wholeBoundary?: boolean;
};
export type Production = {
    positionMarker?: PositionMarker50["marker"];
    treeRequested?: boolean;
    observesTrees?: boolean;
    walksTrees?: boolean;
    treePrefixUntil?: number;
    source?: import("./grammar.js").StitchedAlternative;
    logicalSource?: import("./grammar.js").StitchedAlternative;
    writtenExpression?: Expr;
    rankedGroup?: import("./ranked.js").RankedGroup;
    rankedOption?: number;
    sourcePrivate?: Set<string>;
    contextual?: boolean;
    /**
     * the alternative whose braces this helper production lowers, when it has item captures
     */
    itemAlternative?: import("./grammar.js").StitchedAlternative;
    /**
     * the item captures of the helper (engine §3.5)
     */
    itemNames?: string[];
    /**
     * the item conditions of the helper, which frames attach (engine §3.6, §4)
     */
    itemConditions?: Condition[];
    rankedDeferred?: Condition[];
    /**
     * effective conditions across static ranked entry contexts
     */
    rankedConditions?: ReadyCondition[];
    parentTags?: Term;
    lexicalFrame?: any;
    lateClose50?: {
        whole: boolean;
        parts: Set<number>;
        uses: {
            query: any;
            restoration: any;
            witness?: any;
            site?: {
                document: string;
                at: any;
            };
        }[];
    };
    closeRequested?: boolean;
    observesCloses?: boolean;
    baseProduction?: Production;
    writtenTags?: Term[];
    id: number;
    lhs: string;
    rhs: GrammarSymbol[];
    logical?: import("./logical.js").LogicalSymbol[];
    helper: boolean;
    treeRoot?: boolean;
    spliceOf?: string;
    sourceId?: number;
    error?: Recipe;
    warning?: Recipe;
    suppressWarnings?: string[];
    /**
     * the rule the production was lowered from
     */
    owner: string;
    /**
     * the terminator an empty helper stands for
     */
    elided: string | null;
    /**
     * the test of that terminator, an
     * `=` test whose value a restored token stores, or null (engine §7)
     */
    elidedTest: SymbolTest | null;
    /**
     * the explicit or equality default
     */
    elidedValue?: string;
    captures: Capture[];
    /**
     * for each position of `rhs`, the index in
     * `captures` of the capture there, or -1
     */
    captureAt: number[];
    /**
     * each capture's name, with its
     * index in `captures`
     */
    captureSlot: Map<string, number>;
    conditions: ReadyCondition[];
    guardConditions?: ReadyCondition[];
    /**
     * the conditions ready after
     * each position, at `readyAt + 1`, in written order
     */
    conditionsAt: ReadyCondition[][];
    tags: Term | null;
    emit: Emission | null;
    erased: boolean;
    value?: Recipe;
    image?: Recipe;
};
export type KeyStep = {
    step: "leftmost-longest" | "fewest" | "most" | "late" | "early";
    pattern: Pattern;
};
export type RankingStep = (Omit<KeyStep, "pattern"> & {
    pattern: Pattern | {
        const: string;
        at: Position;
    };
}) | {
    step: "greedy" | "lazy";
};
export type Resolution = {
    /**
     * the key steps of the stage's directive, in
     * order (engine §6)
     */
    steps: KeyStep[];
    /**
     * the directive's last step if it is a lean, or none
     */
    lean: Lean;
    /**
     * whether the stage declares `%elision-only`
     */
    elisionOnly: boolean;
};
export type LoweredGrammar = {
    format50?: boolean;
    queryTargets: Map<string, string>;
    queryNames: Map<string, string>;
    /**
     * the failures of neighbour guards of format 50, which recognition raises where it reads them
     */
    guardFailures50?: Map<string, import("./errors.js").GencmuError>;
    treeComparisons: boolean;
    boundarySites: WeakMap<object, WeakMap<object, {
        rule: string;
        condition: number;
        order: number;
    }>>;
    productions: Production[];
    byLhs: Map<string, Production[]>;
    resolution: Resolution;
    ranked: import("./ranked.js").RankedGroups;
    /**
     * whether a production is contextual, so that recognition keeps frames (engine §4)
     */
    contextual?: boolean;
    /**
     * static members from written rules
     */
    families: Map<string, Set<string>>;
    /**
     * each classifier
     * of the stage, resolved for these features: each key's classes (engine
     * §2)
     */
    classifiers: Map<string, Map<string, TagSet>>;
    /**
     * the stage's
     * implications, which its emitted tokens take (engine §11)
     */
    implications: {
        if: TagSet;
        then: TagSet;
    }[];
};
export type Lean = "greedy" | "lazy" | "none";
export type Captured = {
    parent: Captured;
    jump: Captured;
    depth: number;
    index: number;
    start: number;
    end: number;
    tags: number;
    structure: number;
    observation: import("./close-observations.js").CloseObservation | null;
    treeIdentity?: number;
    id: number;
} | null;
export type Edge = {
    kind: "seed";
} | {
    kind: "scan";
    previous: Item;
    token: number;
    terminal: string;
} | {
    kind: "complete";
    previous: Item;
    child: Item;
} | {
    kind: "restore";
    token: number;
    terminal: string;
};
export type TermValue = {
    pattern: any;
} | {
    string: string;
} | {
    set: Set<string>;
};
export type SpanValue = {
    /**
     * context in original coordinates
     */
    ambient?: [number, number];
    treeIdentity?: number;
    patternName?: string | null;
    patternPrefix?: number;
    observation?: import("./close-observations.js").CloseObservation | null;
    aligned?: AlignedSpan;
    structure?: number;
    patterns?: import("./patterns.js").PatternMachine | null;
    start: number;
    end: number;
    tags?: TagSet;
    /**
     * in the check of engine §7, a span of the
     * reconstructed input that an observation projects ("R"), or one that a
     * fault reads as it is ("raw"); absent for a span of the stage's input
     */
    space?: "R" | "raw";
    /**
     * for a span of the stage's
     * input that a function computed in the check, the span of R behind it,
     * which only faults read
     */
    reconstructed?: [number, number];
    /**
     * for such a span, the exact span of R
     * behind it: one original token for head and last, and from the first
     * original token of the span for tail, from and after; only faults read
     * it
     */
    exact?: [number, number];
};
export type AlignedSpan = {
    observation: import("./close-observations.js").CloseObservation;
    candidateEnd: number;
    matchEnd: number;
    contextEnd: number;
    family: string | null;
};
export type Scope = {
    boundaryValue?: boolean;
    /**
     * the bound root facts in a forest predicate
     */
    forestRootTags?: TagSet;
    /**
     * deferred reads of a chosen query predicate
     */
    lateStrings50?: Map<string, () => string>;
    boundary?: (atom: any) => boolean;
    capture: (name: string) => SpanValue;
};
export type Rope = {
    empty: true;
    size: number;
} | RopeLeaf | RopeConcat;
export type RopeLeaf = {
    leaf: Action;
    size: number;
};
export type RopeConcat = {
    left: Rope;
    right: Rope;
    size: number | bigint;
};
export type Derivation = DerivationRead | DerivationRule;
export type DerivationRead = {
    read: ReadAction;
    start: number;
    end: number;
};
export type DerivationRule = {
    item: Item;
    production: Production;
    /**
     * the exact dotted items of a query proof
     */
    prefixes?: Item[];
    children: Derivation[];
    start: number;
    end: number;
};
export type Token = import("./tokens.js").Token;
export type Item = import("./earley.js").Item & {
    slotOriginal?: import("./earley.js").Item;
    slotScope?: import("./slot-forest.js").SlotScope | null;
};
export type ParseContext = import("./earley.js").ParseContext;
/**
 * A tag set: tags in their canonical spelling (engine §1), which have no
 * strength.
 * @typedef {Set<string>} TagSet
 */
/**
 * A half-open range `[start, end)`: of a stage's input tokens, or of the
 * text's code points.
 * @typedef {[number, number]} Span
 */
/**
 * A place in a document, `[line, column]`, both from 1.
 * @typedef {[number, number]} Position
 */
/**
 * Where a grammar error was found, as far as it is known.
 * @typedef {object} ErrorLocation
 * @property {string} [document]
 * @property {number} [line]
 * @property {number} [column]
 * @property {string} [stage]
 * @property {string} [rule]
 * @property {string} [code]
 * @property {import("./ranked.js").GroupSite} [group]
 * @property {number} [option]
 * @property {unknown} [expression]
 * @property {import("./ranked.js").GroupSite[]} [inheritance]
 */
/**
 * A function from a resource key or document path to text.
 * Resource keys are relative to the package root. A missing file gives `undefined`.
 * @typedef {(path: string) => string | undefined} Resources
 */
/**
 * What a stage concluded about its derivations (engine §6).
 * @typedef {"unique" | "resolved" | "tie"} Verdict
 */
/**
 * A result tree node that reads one token.
 * @typedef {object} TokenNode
 * @property {"token"} kind
 * @property {string} terminal the terminal the token was read as
 * @property {number} token the token's index in the stage's input
 * @property {Span} span
 * @property {Span} source
 */
/**
 * A result tree node for a terminator the text left out.
 * @typedef {object} ElidedNode
 * @property {"elided"} kind
 * @property {string} terminal
 * @property {Span} span
 * @property {Span} source
 * @property {string} [value] the string of the terminator's `=` test, if it
 *   has one, which a restored token stores (engine §7)
 */
/**
 * A result tree node for a rule.
 * @typedef {object} RuleNode
 * @property {"rule"} kind
 * @property {string} rule
 * @property {Span} span
 * @property {Span} source
 * @property {TagSet} tags
 * @property {ResultNode[]} children
 */
/** @typedef {TokenNode | ElidedNode | RuleNode} ResultNode */
/**
 * A terminal a rejected stage could have read, and the rules that could
 * have read it.
 * @typedef {object} Expectation
 * @property {string} terminal
 * @property {string[]} rules
 */
/**
 * Why a text did not parse: rejected by a stage, ambiguous with a tie or
 * under elision-only, or a defect of the grammar found while running it.
 * @typedef {object} ParseError
 * @property {"rejected" | "reported" | "ambiguous" | "grammar" | "feature-conflict"} kind
 * @property {string} [feature]
 * @property {ParseWarning[]} [errors] the envelope's collected errors
 * @property {ParseWarning[]} [warnings] warnings of a rejected, feature, or grammar failure
 * @property {string} [stage]
 * @property {"tie" | "elision-only"} [reason] why an ambiguous error is
 *   one: a tie (engine §6) or the check of elision-only (engine §7)
 * @property {"elision-witness-lost"} [code] a defect that the check of
 *   elision-only found: it lost its chosen derivation (engine §7.9)
 * @property {ResultNode} [chosen] for that defect, the chosen tree
 * @property {Restoration[]} [completion] for that defect, the terminators
 *   that the check wrote back, in their order of insertion
 * @property {number} [token]
 * @property {Span} [source]
 * @property {number} [line]
 * @property {number} [column]
 * @property {{rule:string,condition:number,at:number}} [boundary]
 * @property {Expectation[]} [expected]
 * @property {ResultNode[]} [readings]
 * @property {Witness} [witness] for an error of elision-only, where its
 *   two readings first differ (engine §7.10)
 * @property {string} [document]
 * @property {string} message
 */
/**
 * A terminator that the check of elision-only wrote back (engine §7.9): its
 * terminal, its position in the stage's input, the empty source of its
 * elided node, and the value of a terminator with an `=` test.
 * @typedef {object} Restoration
 * @property {string} terminal
 * @property {number} at
 * @property {Span} source
 * @property {string} [value]
 */
/**
 * One step of a derivation, read bottom-up: a token read, or a production
 * closed.
 * @typedef {ReadAction | CloseAction} Action
 */
/**
 * @typedef {object} ReadAction
 * @property {"read"} kind
 * @property {number} token
 * @property {string} terminal
 */
/**
 * @typedef {object} CloseAction
 * @property {"close"} kind
 * @property {Item} item
 */
/**
 * What one stage did. A stage whose verdict is `tie` has a witness, and
 * its two readings are in its error. Any other stage has no witness.
 * @typedef {TiedStageReport | SettledStageReport} StageReport
 */
/**
 * @typedef {StageReportBase & {verdict: "tie", witness: Witness}} TiedStageReport
 */
/**
 * @typedef {StageReportBase & {verdict: "unique" | "resolved" | null, witness: null}} SettledStageReport
 */
/**
 * Where the two readings of a tie first differ: their actions there.
 * Neither is ever missing (engine §6). The witness is plain data of the
 * result's own, and shares nothing with the grammar.
 * @typedef {[WitnessAction, WitnessAction]} Witness
 */
/**
 * An action of a witness: a token read, a production closed, or, in the
 * witness of an error of elision-only, a read of a terminator that the
 * check wrote back (engine §7.10).
 * @typedef {WitnessRead | WitnessClose | WitnessElided} WitnessAction
 */
/**
 * @typedef {object} WitnessElided
 * @property {"elided"} kind
 * @property {number} at the position in the stage's input where the
 *   terminator was written back
 * @property {string} terminal the terminal that read it
 */
/**
 * @typedef {object} WitnessRead
 * @property {"read"} kind
 * @property {number} token the index of the token in the stage's input
 * @property {string} terminal the terminal that read it
 */
/**
 * @typedef {object} WitnessClose
 * @property {"close"} kind
 * @property {string} rule the rule of the production; for a helper, the
 *   rule whose alternative introduced it
 * @property {number} production the number of the production (engine §3)
 * @property {boolean} helper whether the production is a helper's
 * @property {Span} span the tokens that the production covers
 */
/**
 * What every stage report has.
 * @typedef {object} StageReportBase
 * @property {string} name
 * @property {Token[] | null} output the tokens handed to the next stage
 * @property {ResultNode | null} tree the chosen tree, or null for a stage
 *   that rejected its input or tied
 * @property {ParseError | null} error
 * @property {Token[]} [input] the tokens the stage read
 * @property {ParseWarning[]} errors diagnostics without a token after successful empty emission
 * @property {ParseWarning[]} warnings diagnostics without a token after successful empty emission
 */
/**
 * An enabled, unsuppressed warning from the chosen derivation (engine §12).
 * @typedef {object} ParseWarning
 * @property {string} stage
 * @property {string} code
 * @property {string} rule
 * @property {string} message
 * @property {Span} span the node's span over the stage's input tokens
 * @property {Span} source the node's range of the original text
 * @property {CompetitorRejection} [rejection] default rejection evidence for an error's competing options
 */
/**
 * Default rejection evidence over a ranked error's competitor slice.
 * @typedef {object} CompetitorRejection
 * @property {number} token
 * @property {Span} source
 * @property {number} line
 * @property {number} column
 * @property {Expectation[]} expected
 */
/**
 * One of a pipeline's features (engine §13).
 * @typedef {object} Feature
 * @property {string} name
 * @property {"gate" | "warning"} kind
 * @property {boolean} default whether an unconditional global or local declaration enables it
 */
/**
 * The result of parsing a text.
 * @typedef {object} ParseResult
 * @property {boolean} ok
 * @property {StageReport[]} stages
 * @property {ResultNode | null} tree the last stage's tree
 * @property {ParseError | null} error
 * @property {string} text
 * @property {ParseWarning[]} warnings the reporting collection
 * @property {string[]} features the features enabled for this parse,
 *   including activation before failure and only stages reached.
 *   Unknown caller-enabled names are included. Not part of canonical JSON.
 */
/**
 * A caller token with independently optional value and image strings.
 * @typedef {object} InputToken
 * @property {Iterable<string>} tags
 * @property {Span} span
 * @property {Span} source
 * @property {string} text
 * @property {string} [value]
 * @property {string} [image]
 * @property {unknown[]} [before]
 * @property {unknown[]} [after]
 * @property {unknown[]} [errors]
 * @property {unknown[]} [warnings]
 */
/**
 * @typedef {object} ParseOptions
 * @property {Iterable<string>} [features] the features to turn on, besides
 *   those the pipeline turns on
 * @property {Iterable<string>} [withoutFeatures] the features to turn off,
 *   including defaults. A holding conditional declaration for a disabled
 *   feature gives a feature-conflict result. A name in both lists is a
 *   usage error
 * @property {string} [until] the name of the last stage to run
 * @property {boolean | null} [elisionOnly] override the grammar's own
 *   elision-only setting
 * @property {InputToken[]} [tokens] the first stage's input, in place of the
 *   text's characters
 */
/**
 * A grammar document as read by the notation.
 * @typedef {object} GrammarDom
 * @property {number} format
 * @property {DomRule[]} rules
 * @property {DomDirective[]} directives
 * @property {DomConstant[]} constants
 * @property {DomClassifier[]} classifiers
 * @property {DomImplication[]} implications
 */
/**
 * A `%classifier` item: the classifier's name and the entries it adds
 * (engine §2).
 * @typedef {object} DomClassifier
 * @property {string} name
 * @property {DomEntry[]} entries
 * @property {Position} at
 */
/**
 * An entry of a classifier: its gates, its keys, `∈` or `∉`, and its class
 * (engine §2).
 * @typedef {object} DomEntry
 * @property {Gate[]} gates gates only
 * @property {Term[]} keys the unresolved string keys
 * @property {"∈" | "∉"} op
 * @property {string} class an identifier tag that starts and ends with an uppercase ASCII letter
 * @property {Position} at
 */
/**
 * An implication, `%implies A ⟹ B`: two closed terms whose type is a tag set
 * (engine §2, §11).
 * @typedef {object} DomImplication
 * @property {Term} if
 * @property {Term} then
 * @property {Position} at
 */
/**
 * A constant's definition: `%const` or `%redefine-const`, the name without
 * `$`, and its value, a closed term (engine §2, §10).
 * @typedef {object} DomConstant
 * @property {string} name
 * @property {"define" | "redefine"} op
 * @property {Term} value
 * @property {Position} at
 */
/** @typedef {{concat:Term[]}} Recipe */
/**
 * @typedef {object} DomDirective
 * @property {Condition[]} [conditions]
 * @property {string} name
 * @property {string[]} args the operands, which `ambiguity-resolution`
 *   lacks: it has `steps` instead
 * @property {RankingStep[]} [steps] the steps of `ambiguity-resolution`
 * @property {Position} at
 */
/**
 * @typedef {BodyRule | InstanceBinding} DomRule
 */
/**
 * @typedef {object} BodyRule
 * @property {string[]} [params]
 * @property {TemplateArgument[]} [args]
 * @property {never} [instance]
 * @property {string} name
 * @property {"define" | "redefine" | "extend"} op
 * @property {Term} [tags]
 * @property {DomAlternative[]} alternatives
 * @property {Emission} [emit]
 * @property {Condition[]} conditions
 * @property {true} [erased]
 * @property {Recipe} [value]
 * @property {Recipe} [image]
 * @property {Recipe} [error]
 * @property {Recipe} [warning]
 * @property {string[]} [suppressWarnings]
 * @property {Position} at
 */
/**
 * A public binding adds no body or runtime node.
 * @typedef {object} InstanceBinding
 * @property {string} name
 * @property {"define" | "redefine"} op
 * @property {TemplateCall} instance
 * @property {[]} conditions
 * @property {Position} at
 * @property {never} [params]
 * @property {never} [args]
 * @property {never} [tags]
 * @property {never} [alternatives]
 * @property {never} [emit]
 * @property {never} [erased]
 * @property {never} [value]
 * @property {never} [image]
 * @property {never} [error]
 * @property {never} [warning]
 * @property {never} [suppressWarnings]
 */
/**
 * @typedef {object} DomAlternative
 * @property {Gate[]} gates
 * @property {Expr} expr
 * @property {Term} [tags]
 * @property {Recipe} [value]
 * @property {Recipe} [image]
 */
/**
 * @typedef {object} Gate
 * @property {string} feature
 * @property {"gate"} kind
 * @property {boolean} negated
 */
/** @typedef {{param:string, at:Position}} Parameter */
/** @typedef {{call:string, args:TemplateArgument[], at:Position}} TemplateCall */
/** @typedef {{rule:string} | {terminal:string} | TemplateCall | Parameter} QueryTarget */
/**
 * One argument before template expansion.
 * @typedef {Term | {rule:string} | TemplateCall | Parameter | {range:[Term,Term]}
 *   | {wildcard:true} | Splice | TestedSymbol | {body:Expr} | {targets:QueryTarget[]}
 *   | {requirements:Requirement[]}} TemplateArgument
 */
/**
 * A structural node predicate in a grammar DOM (output §2).
 * @typedef {((PatternRuleAtom & {exact?:true,children?:PatternChildren})
 *   | ((PatternAtom | {test:"="|"≠", value:Term, expr:PatternTestTarget} | PatternTagTest) & {exact?:true})
 *   | {any:true, exact?:true, children:PatternChildren}
 *   | {union:Pattern[]} | {intersection:Pattern[]} | {difference:[Pattern,Pattern]}
 *   | {path:"descendant"|"first"|"last", pattern:Pattern})} Pattern
 */
/** @typedef {{name:string,at:Position} | TemplateCall | Parameter} PatternRuleAtom */
/** @typedef {{terminal:string, at:Position}} PatternTerminal */
/** @typedef {Parameter | PatternTerminal | {literal:{string:string},at:Position} | {range:[Term,Term],at:Position} | {wildcard:true,at:Position} | {constant:string,at:Position}} PatternAtom */
/** @typedef {{test:"tags",requirements:Requirement[],expr:PatternAtom | PatternRuleAtom}} PatternTagTest */
/** @typedef {PatternAtom | PatternRuleAtom | {test:"tags",requirements:Requirement[],expr:PatternAtom | PatternRuleAtom}} PatternTestTarget */
/** @typedef {PatternItem[]} PatternChildren */
/** @typedef {{child:Pattern} | {siblings:true} | {optional:PatternChildren} | {repeat:PatternChildren,separator?:PatternChildren} | {choice:PatternChildren[]}} PatternItem */
/** @typedef {{splice:{ref:string}|TemplateCall}} Splice */
/** @typedef {{marker:"⊢"|"⊣",at:Position}} PositionMarker50 */
/**
 * A rule body expression.
 * @typedef {{choice: Expr[]} | {ranked: Expr[]} | {and: Expr[]} | {seq: Expr[]}
 *   | {repeat: Expr, separator?: Expr, chain?: "left" | "right"}
 *   | {optional: Expr, elidable?: true, default?: Term} | {capture: string, expr: Expr} | Splice | {ref: string}
 *   | {range: [Term, Term]} | {literal: Term} | {wildcard: true}
 *   | {test: "="|"≠", value: Term, expr: TestedSymbol} | {test: "tags", requirements: Requirement[], expr: TestedSymbol} | {empty: true} | TemplateCall | Parameter | PositionMarker50} Expr
 */
/**
 * The comparator of a test in a body (engine §2).
 * @typedef {"tags" | "=" | "≠"} TestOp
 */
/**
 * What a test follows: a reference, a terminal, a range or a property.
 * @typedef {TemplateCall | Parameter | Splice | {ref: string} | {range: [Term, Term]} | {literal: Term} | {wildcard: true} | {test: "tags", requirements: Requirement[], expr: TestedSymbol}} TestedSymbol
 */
/**
 * An emission clause.
 * @typedef {{items: EmitItem[]}} Emission
 */
/**
 * One item of an emission clause: a capture, `""` for `$`, the whole
 * constituent, with the tags to give it; or an inserted token, whose one
 * tag `insert` is. A named capture, the item's carrier, can name
 * attachment captures before it and after it (engine §11).
 * @typedef {object} EmitItem
 * @property {string} [capture]
 * @property {true} [insert]
 * @property {Term} [tags]
 * @property {Recipe} [value]
 * @property {Recipe} [image]
 * @property {string[]} [before]
 * @property {string[]} [after]
 */
/**
 * @typedef {"=" | "≠" | "∈" | "∉" | "⊆" | "⊈" | "≅" | "≇"} Comparator
 */
/**
 * A condition.
 * @typedef {{method: string, receiver: Term, args: Argument[]} | {any: Condition[]} | {all: Condition[]} | {not: Condition} | {captured: string}
 *   | {if: Condition, then: Condition} | {nonempty: Term}
 *   | {op: Comparator, left: Term, right: Term}} Condition
 */
/**
 * A term of a condition or a tags clause: a string, a tag literal, the
 * empty set, a set expression, a guarded term, a method, or a span
 * (engine §10).
 * @typedef {{method: string, receiver: Term, args: Argument[]} | {concat: Term[]} | {pattern: Pattern} | {string: string} | {tag: string} | {emptySet: true} | {union: Term[]} | {if: Condition, then: Term}
 *   | {intersection: Term[]} | {difference: [Term, Term]} | {capture: string} | ConstantTerm | TemplateCall | Parameter} Term
 */
/**
 * A reference to a constant, with the position of the reference. In a
 * stitched grammar, it also holds the constant's final value (engine §2).
 * @typedef {{const: string, at: Position, value?: TermValue}} ConstantTerm
 */
/**
 * A function's argument: a term, the name of a rule, or the name of a
 * classifier.
 * @typedef {Term | {body: Expr | {seq: (Expr | {remainder:true})[]}} | {rule: string} | {terminal:string} | {classifier: string} | {integer: string} | PositionMarker50} Argument
 */
/**
 * @typedef {object} GrammarSymbol
 * @property {import("./ranked.js").RankedGroup} [slot]
 * @property {string} name
 * @property {boolean} terminal
 * @property {"empty"|"written"} [optionalRoute]
 * @property {SymbolTest} [test] the test on the symbol's own span; not part
 *   of the terminal's identity (engine §4)
 * @property {string} [literal]
 * @property {import("./methods.js").TemplateFlow50[]} [flow50] written parameter transfers along this call
 * @property {import("./errors.js").GencmuError} [pendingCall50] a call outside the preparation limit
 * @property {import("./errors.js").GencmuError} [scanFailure50] a failed operand of this terminal
 * @property {true} [wildcard]
 * @property {CharacterClass} [characters] the endpoints of a range. Its name
 *   records the written range (engine §4)
 */
/**
 * A positive or negated term in a tag-set test.
 * @typedef {object} Requirement
 * @property {boolean} negated
 * @property {Term} value
 */
/**
 * A test of a lowered symbol, with its string or tag-set operands.
 * Its written form appears in expected-terminal lists (docs/output.md).
 * @typedef {object} SymbolTest
 * @property {TestOp} op
 * @property {string} [value]
 * @property {TagSet} [positive]
 * @property {TagSet} [negative]
 * @property {SymbolTest} [inner]
 * @property {string} written
 */
/**
 * The inclusive scalar endpoints of a written range.
 * @typedef {{from: number, to: number}} CharacterClass
 */
/**
 * @typedef {object} Capture
 * @property {string} name
 * @property {boolean} [terminal] a captured terminator forwarded through its helper
 * @property {number} index the position of the captured symbol
 */
/**
 * A condition of a production, with the position after which it can be
 * checked (-1 for before any symbol).
 * @typedef {object} ReadyCondition
 * @property {Condition} condition
 * @property {number} readyAt
 * @property {boolean} [wholeBoundary] whether this step introduces a whole-rule boundary literal
 */
/**
 * A production of a lowered grammar (engine §3).
 * @typedef {object} Production
 * @property {PositionMarker50["marker"]} [positionMarker]
 * @property {boolean} [treeRequested]
 * @property {boolean} [observesTrees]
 * @property {boolean} [walksTrees]
 * @property {number} [treePrefixUntil]
 * @property {import("./grammar.js").StitchedAlternative} [source]
 * @property {import("./grammar.js").StitchedAlternative} [logicalSource]
 * @property {Expr} [writtenExpression]
 * @property {import("./ranked.js").RankedGroup} [rankedGroup]
 * @property {number} [rankedOption]
 * @property {Set<string>} [sourcePrivate]
 * @property {boolean} [contextual]
 * @property {import("./grammar.js").StitchedAlternative} [itemAlternative] the alternative whose braces this helper production lowers, when it has item captures
 * @property {string[]} [itemNames] the item captures of the helper (engine §3.5)
 * @property {Condition[]} [itemConditions] the item conditions of the helper, which frames attach (engine §3.6, §4)
 * @property {Condition[]} [rankedDeferred]
 * @property {ReadyCondition[]} [rankedConditions] effective conditions across static ranked entry contexts
 * @property {Term} [parentTags]
 * @property {any} [lexicalFrame]
 * @property {{whole:boolean,parts:Set<number>,uses:{query:any,restoration:any,witness?:any,site?:{document:string,at:any}}[]}} [lateClose50]
 * @property {boolean} [closeRequested]
 * @property {boolean} [observesCloses]
 * @property {Production} [baseProduction]
 * @property {Term[]} [writtenTags]
 * @property {number} id
 * @property {string} lhs
 * @property {GrammarSymbol[]} rhs
 * @property {import("./logical.js").LogicalSymbol[]} [logical]
 * @property {boolean} helper
 * @property {boolean} [treeRoot]
 * @property {string} [spliceOf]
 * @property {number} [sourceId]
 * @property {Recipe} [error]
 * @property {Recipe} [warning]
 * @property {string[]} [suppressWarnings]
 * @property {string} owner the rule the production was lowered from
 * @property {string | null} elided the terminator an empty helper stands for
 * @property {SymbolTest | null} elidedTest the test of that terminator, an
 *   `=` test whose value a restored token stores, or null (engine §7)
 * @property {string} [elidedValue] the explicit or equality default
 * @property {Capture[]} captures
 * @property {number[]} captureAt for each position of `rhs`, the index in
 *   `captures` of the capture there, or -1
 * @property {Map<string, number>} captureSlot each capture's name, with its
 *   index in `captures`
 * @property {ReadyCondition[]} conditions
 * @property {ReadyCondition[]} [guardConditions]
 * @property {ReadyCondition[][]} conditionsAt the conditions ready after
 *   each position, at `readyAt + 1`, in written order
 * @property {Term | null} tags
 * @property {Emission | null} emit
 * @property {boolean} erased
 * @property {Recipe} [value]
 * @property {Recipe} [image]
 */
/**
 * A step of `%ambiguity-resolution` that compares the occurrences of one
 * node pattern (engine §6).
 * @typedef {{step: "leftmost-longest" | "fewest" | "most" | "late" | "early", pattern: Pattern}} KeyStep
 */
/**
 * A step of `%ambiguity-resolution`: a key step, or a lean, which can stand
 * only last (engine §6).
 * @typedef {(Omit<KeyStep,"pattern"> & {pattern:Pattern | {const:string,at:Position}}) | {step: "greedy" | "lazy"}} RankingStep
 */
/**
 * @typedef {object} Resolution
 * @property {KeyStep[]} steps the key steps of the stage's directive, in
 *   order (engine §6)
 * @property {Lean} lean the directive's last step if it is a lean, or none
 * @property {boolean} elisionOnly whether the stage declares `%elision-only`
 */
/**
 * A grammar lowered for one set of features.
 * @typedef {object} LoweredGrammar
 * @property {boolean} [format50]
 * @property {Map<string,string>} queryTargets
 * @property {Map<string,string>} queryNames
 * @property {Map<string, import("./errors.js").GencmuError>} [guardFailures50] the failures of neighbour guards of format 50, which recognition raises where it reads them
 * @property {boolean} treeComparisons
 * @property {WeakMap<object,WeakMap<object,{rule:string,condition:number,order:number}>>} boundarySites
 * @property {Production[]} productions
 * @property {Map<string, Production[]>} byLhs
 * @property {Resolution} resolution
 * @property {import("./ranked.js").RankedGroups} ranked
 * @property {boolean} [contextual] whether a production is contextual, so that recognition keeps frames (engine §4)
 * @property {Map<string,Set<string>>} families static members from written rules
 * @property {Map<string, Map<string, TagSet>>} classifiers each classifier
 *   of the stage, resolved for these features: each key's classes (engine
 *   §2)
 * @property {{if: TagSet, then: TagSet}[]} implications the stage's
 *   implications, which its emitted tokens take (engine §11)
 */
/**
 * The lean of a ranking: the directive's, or none for a directive without
 * one and for elision-only's check (engine §6).
 * @typedef {"greedy" | "lazy" | "none"} Lean
 */
/**
 * The captured parts of a chart item, the last one first: each part's
 * capture by its index in the production, its span and the number of its
 * tag set, after the parts before it. A context makes each sequence once,
 * with its number (engine §4). `depth` counts the parts, and `jump` is an
 * earlier sequence that a search for a part can skip to.
 * @typedef {{parent: Captured, jump: Captured, depth: number, index: number, start: number, end: number, tags: number, structure: number, observation: import("./close-observations.js").CloseObservation|null, treeIdentity?:number, id: number} | null} Captured
 */
/**
 * How an item was built.
 * @typedef {{kind: "seed"} | {kind: "scan", previous: Item, token: number, terminal: string}
 *   | {kind: "complete", previous: Item, child: Item}
 *   | {kind: "restore", token: number, terminal: string}} Edge
 */
/**
 * A value a term evaluates to: a string, or a set, of strings or of tags,
 * whose kind the reader has checked (engine §10).
 * @typedef {{pattern: any} | {string: string} | {set: Set<string>}} TermValue
 */
/**
 * A span a term denotes, with the tags of the captured part when it is a
 * whole capture.
 * @typedef {object} SpanValue
 * @property {[number,number]} [ambient] context in original coordinates
 * @property {number} [treeIdentity]
 * @property {string|null} [patternName]
 * @property {number} [patternPrefix]
 * @property {import("./close-observations.js").CloseObservation|null} [observation]
 * @property {AlignedSpan} [aligned]
 * @property {number} [structure]
 * @property {import("./patterns.js").PatternMachine | null} [patterns]
 * @property {number} start
 * @property {number} end
 * @property {TagSet} [tags]
 * @property {"R" | "raw"} [space] in the check of engine §7, a span of the
 *   reconstructed input that an observation projects ("R"), or one that a
 *   fault reads as it is ("raw"); absent for a span of the stage's input
 * @property {[number, number]} [reconstructed] for a span of the stage's
 *   input that a function computed in the check, the span of R behind it,
 *   which only faults read
 * @property {[number, number]} [exact] for such a span, the exact span of R
 *   behind it: one original token for head and last, and from the first
 *   original token of the span for tail, from and after; only faults read
 *   it
 */
/**
 * A restored span keeps its candidate observation and original context.
 * @typedef {object} AlignedSpan
 * @property {import("./close-observations.js").CloseObservation} observation
 * @property {number} candidateEnd
 * @property {number} matchEnd
 * @property {number} contextEnd
 * @property {string|null} family
 */
/**
 * Where a term looks up its captures.
 * @typedef {object} Scope
 * @property {boolean} [boundaryValue]
 * @property {TagSet} [forestRootTags] the bound root facts in a forest predicate
 * @property {Map<string,()=>string>} [lateStrings50] deferred reads of a chosen query predicate
 * @property {(atom:any)=>boolean} [boundary]
 * @property {(name: string) => SpanValue} capture
 */
/**
 * A sequence of actions, shared between the sequences built on it. Its
 * size is the number of its visible actions, exact however large (see
 * Count in rank.js).
 * @typedef {{empty: true, size: number} | RopeLeaf | RopeConcat} Rope
 */
/** @typedef {{leaf: Action, size: number}} RopeLeaf */
/** @typedef {{left: Rope, right: Rope, size: number | bigint}} RopeConcat */
/**
 * A derivation, every production closed, helpers and all.
 * @typedef {DerivationRead | DerivationRule} Derivation
 */
/**
 * @typedef {object} DerivationRead
 * @property {ReadAction} read
 * @property {number} start
 * @property {number} end
 */
/**
 * @typedef {object} DerivationRule
 * @property {Item} item
 * @property {Production} production
 * @property {Item[]} [prefixes] the exact dotted items of a query proof
 * @property {Derivation[]} children
 * @property {number} start
 * @property {number} end
 */
/** @typedef {import("./tokens.js").Token} Token */
/** @typedef {import("./earley.js").Item & {slotOriginal?: import("./earley.js").Item, slotScope?: import("./slot-forest.js").SlotScope | null}} Item */
/** @typedef {import("./earley.js").ParseContext} ParseContext */
export {};
