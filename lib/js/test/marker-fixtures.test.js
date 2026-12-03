// Format 50 counterparts of fixture rows that do not use the shared translator.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { LateClosePlan } from "../src/format50/late-close.js";
import { Loader50, validateStoredDom } from "../src/format50/loader.js";
import { resultRecord } from "../src/format50/result.js";
import { hooks } from "../src/testing.js";
import { runtimeErrorLocations } from "../src/errors.js";
import { createTransitionCompiler } from "../../../tools/transition-compiler.js";
import { compare, runSharedOutcome, sharedOutcome } from "./shared50.js";

const document = "p.md";
const fixture = name => JSON.parse(readFileSync(new URL("../../../tests/" + name + ".json", import.meta.url), "utf8"));
const ticks = String.fromCharCode(96).repeat(3);
const fence = source => ticks + "jbogenbau\n" + source + "\n" + ticks + "\n";
const head = "%stage main\n%ambiguity-resolution greedy\n";
const read = source => name => name === document ? source : readFileSync(new URL("../" + name, import.meta.url), "utf8");
const compiler = createTransitionCompiler();
const pipeline = grammar => {
  const source = fence(head + grammar);
  return new Loader50(read(source)).pipeline(document);
};

test("format 50 marker fixtures preserve the method and Boolean depth boundaries", () => {
  const cases = fixture("dom-depth");
  for (const { leaf, wrapper, dom, atLimit, description } of cases.slice(35, 40)) {
    const show = value => JSON.stringify(value, (_, item) => {
      if (item && typeof item === "object" && ["not","all","any","if","method"].some(key => Object.hasOwn(item,key))) {
        return { ...item, ...(item.method === "starts-input" && {method:"present"}), at:[1,1] };
      }
      return item;
    });
    for (const extra of [0, 1]) {
      let value = show(leaf);
      for (let i = 0; i < atLimit + extra; i++) value = show(wrapper).replace('"$inner"', () => value);
      const copy = JSON.parse(show(dom).replace('"$inner"', () => value));
      const record = {format:50, rules:copy.rules, constants:[], directives:[]};
      const validate = () => validateStoredDom(record, document, compiler.unicode);
      if (extra) assert.throws(validate, /nested more than 256/, description);
      else assert.doesNotThrow(validate, description);
    }
  }
});

test("format 50 marker fixtures preserve isolation arity and reached receiver errors", () => {
  const source = fence(head + '%rule text "a"');
  const original = compiler.compileDocument(source,document);
  const malformed = fixture("dom-malformed");
  for (const index of [59,80,81,82,83,135,406,407]) {
    const row = malformed[index];
    const method = structuredClone((row.directive ?? row.rule).conditions[0]);
    method.method = "isolated";
    method.at = [7,15];
    const copy = structuredClone(original);
    copy.rules[0].conditions = [method];
    const validate = () => validateStoredDom(copy,document,compiler.unicode);
    if (method.args.length) assert.throws(validate,/p\.md:7:15: method \.isolated has the wrong number of arguments/);
    else assert.doesNotThrow(validate);
  }
  const reached = pipeline('%rule text "a" %conditions "x".isolated').parse("a");
  assert.match(reached.error?.message ?? "", /p\.md:4:31: .*receiver/);
  const parameters = fixture("parameters");
  for (const index of [136,137,138,139,140,141,249,250,251]) {
    const grammar = parameters[index].grammar.replace(/\.(starts|ends)-input/g, ".isolated");
    assert.throws(() => compiler.compileDocument(fence(head + grammar), document), /method \.isolated omits parentheses/);
  }
  for (const index of [230,231]) {
    const row = parameters[index];
    const grammar = row.grammar.replace(/\.(starts|ends)-input/g, ".isolated");
    assert.equal(pipeline(grammar).parse(row.input).ok,true);
  }
});

test("format 50 marker fixtures ignore a cached isolation with an extra argument", () => {
  const source = fence(head + '%rule text "a"');
  const loader = new Loader50(read(source));
  const entry = createTransitionCompiler(read(source)).pipelineReadings(document).get(document)[0].entry;
  entry.dom.directives.push({name:"features",args:["f"],at:[5,1],
    conditions:[{method:"isolated",receiver:{capture:""},args:[{string:"x"}],at:[5,12]}]});
  loader.usePreparsed({format:50,bootstrap:loader.bootstrapHash,unicode:loader.unicodeHash,
    properties:loader.propertiesHash,documents:{[document]:entry}});
  assert.equal(loader.pipeline(document).parse("a").ok,true);
  assert.equal(loader.cacheHits.includes(document),false);
});

test("format 50 marker memo fixtures agree on fresh and reused pipelines in both orders", () => {
  const { grammar, texts } = fixture("shared-memo").runs[19];
  const real = grammar.replace('$mode = "p"', '$mode.span.tokens!\'value.join() = "p"')
    .replace('$mode = "q"', '$mode.span.tokens!\'value.join() = "q"')
    .replace("$.starts-input", "$.preceding-tokens.parse(… ⊢)");
  const old = real.replaceAll("$x.parse(", "$x.isolated.parse(").replace(".onward.parse(", ".onward.isolated.parse(");
  for (const [source, expected] of [[old, ["ok", "grammar"]], [real, ["rejected", "rejected"]]]) {
    const cold = texts.map(text => pipeline(source).parse(text));
    cold.forEach((result,index) => assert.equal(result.error?.kind ?? "ok", expected[index % 2]));
    const warm = pipeline(source);
    const forward = [...texts.keys()];
    for (const order of [forward,[...forward].reverse(),forward]) {
      for (const index of order) assert.deepEqual(resultRecord(warm.parse(texts[index])),resultRecord(cold[index]));
    }
  }
});

test("format 50 marker query twins distinguish an interior left or right edge", () => {
  const right = ['%rule text $x:("a" "b") "c"', '%conditions $x.parse(… tail)',
    '%rule tail "b" %conditions $.parse(inner)', '%rule inner "b" ⊣'].join("\n");
  const left = ['%rule text "a" $x:("b" "c")', '%conditions $x.parse(… start-b …)', '%rule start-b ⊢ "b"'].join("\n");
  for (const [source, receiver] of [[right,"$."],[left,"$x."]]) {
    const old = source.replace(receiver + "parse", receiver + "isolated.parse");
    assert.equal(pipeline(old).parse("abc").ok,true);
    assert.equal(pipeline(source).parse("abc").ok,false);
  }
  const restored = ['%rule text "q" $x:candidate', '%conditions $x.without-elision.parse(rival)',
    '%rule candidate "x" [+T]', '%rule rival $start:"x" [+T]', '%conditions $start.preceded-by(⊢)'].join("\n");
  assert.equal(pipeline(restored.replace(".without-elision.parse", ".without-elision.isolated.parse")).parse("qx").ok,true);
  assert.equal(pipeline(restored).parse("qx").ok,false);
});

test("format 50 marker fixture feature errors wait for the reached observation", () => {
  const feature = '%features f %conditions ({} ≠ {}) ∧ $.isolated\n%rule text ¬f? "a"';
  assert.equal(pipeline(feature).parse("a").ok,true);
  assert.match(pipeline(feature.replace("≠", "=")).parse("a").error?.message ?? "",
    /p\.md:4:\d+: a %features condition cannot use \.isolated/);

  const source = fence(head + '%features f %conditions $.split($.parse(ε)) = []\n%rule text "a"');
  const loader = new Loader50(read(source));
  const reached = loader.pipeline(document).parse("a");
  assert.match(reached.error?.message ?? "", /p\.md:4:26: a method has the wrong receiver or arguments/);
});

test("format 50 marker choices, primary bags and repeated bodies use the written factors", () => {
  const tokens = [{text:"p",props:{PAUSE:true},span:[0,1],source:[0,1]}];
  const choices = '%const $OUTPUTS {PAUSE}\n%const $DEFAULTS $n ↦ {value: "v", image: "i"}\n%rule text ';
  const plain = pipeline(choices + "PAUSE | ⊣\n%emit").parse("p",{tokens});
  const primary = pipeline(choices + "⊢ ^PAUSE\n%emit").parse("p",{tokens});
  assert.equal(plain.ok,true);
  assert.equal(plain.stages[0].output[0].props.has("PAUSE"),false);
  assert.equal(primary.ok,true);
  assert.equal(primary.stages[0].output[0].props.has("PAUSE"),true);
  const template = pipeline(choices + "pause(⊣)\n%emit\n%rule pause(@End) PAUSE | @End").parse("p",{tokens});
  assert.equal(template.ok,true,template.error?.message);
  assert.equal(template.stages[0].output[0].props.has("PAUSE"),false);

  const repetition = pipeline('%rule text "b" | "a" {⊣}');
  assert.equal(repetition.parse("b").ok,true);
  assert.match(repetition.parse("a").error?.message ?? "", /p\.md:4:1: an item of braces in text can match no tokens/);
  assert.equal(pipeline('%rule text {⊢ "a"}').parse("a").ok,true);
});

test("format 50 marker actuals cannot leave a synthetic sole-symbol value", () => {
  const grammar = '%rule f(@End) PAUSE | @End\n';
  const tokens = [{text:"p",props:{PAUSE:true},span:[0,1],source:[0,1]}];
  const marked = pipeline(grammar + '%rule text f(⊣)="p"').parse("p",{tokens});
  assert.match(marked.error?.message ?? "", /p\.md:5:16: the value test on the call f has no proof/);
  assert.equal(pipeline(grammar + '%rule text f(OTHER)="p"').parse("p",{tokens}).ok,true);
  const empty = pipeline('%rule f(@End) @End\n%rule text f(⊣)=""').parse("");
  assert.match(empty.error?.message ?? "", /p\.md:5:16: the value test on the call f has no proof/);
});

test("format 50 marker notation keeps the shared shape control outcomes", async () => {
  const {nodeBrackets50} = await import("../src/format50/render.js");
  const grammar = ['%rule text "q" tail | $y:"b" ["c"]',
    '%conditions $y ⟹ $y.preceding-tokens.parse(… ⊢) ∧ {}', '%rule tail t "r" | "s"', '%rule t "t"'].join("\n");
  const shape = fixture("notation-shapes");
  const parser = pipeline(grammar);
  const outcomes = shape.inputs.map(text => {
    const result = parser.parse(text);
    return result.ok ? nodeBrackets50(result.stages[0].root) : result.error.kind;
  });
  assert.deepEqual(outcomes,shape.control);
});

test("format 50 marker query pins distinguish the written request", () => {
  const {markerTwin, ...real} = sharedOutcome("engine","backward-ends-fixed-start.json");
  const pin = real.queryAnswers.find(answer => answer.kind === "whole");
  const suffix = real.queryAnswers.find(answer => answer.kind === "suffix");
  assert.equal(pin.answer,suffix.answer);
  assert.equal(runSharedOutcome({...real,markerTwin}).status,"pass");
  const wrong = {...pin,site:suffix.site};
  const result = runSharedOutcome({...real,queryAnswers:[wrong]});
  assert.equal(result.status,"fail");
  assert.match(result.detail,/missing query observation/);
});

test("format 50 marker recursive query pins reject an unrelated grammar fault", () => {
  const tokens = ["a","b"].map((text,index) => ({text,props:{[text.toUpperCase()]:true},span:[index,index+1],source:[index,index+1]}));
  const bad = pipeline("%rule text ^A ^B").parse("ab",{tokens});
  assert.match(bad.error?.message ?? "",/more than one primary/);
  for (const name of ["suffix-recursion-direct","suffix-recursion-local","suffix-recursion-tags","tree-boundary-54"]) {
    const outcome = sharedOutcome("engine",name+".json");
    assert.ok(compare(bad,outcome.reference,outcome).some(problem => problem.startsWith("expected message")),name);
    assert.equal(runSharedOutcome(outcome).status,"pass",name);
  }
});

/** @param {string[]} lines @param {boolean} dom */
function restorationPipeline(lines,dom) {
  const source = fence(head + ["%const $OUTPUTS {}", ...lines].join("\n"));
  const loader = new Loader50(read(source));
  if (dom) loader.supplyDom(document,JSON.stringify(loader.documentDom(document,[],true)));
  return loader.pipeline(document);
}

/** @param {any} parser @param {string} word */
function restorationOutput(parser,word) {
  const tokens = Array.from(word,(text,index) => ({ text,props:{[text.toUpperCase()]:true},
    span:[index,index + 1],source:[index,index + 1] }));
  const result = parser.parse(word,{tokens});
  assert.equal(result.ok,true,result.error?.message);
  return result.stages[0].output.map(token => [token.props.value("value"),token.props.value("image")]);
}

test("selected restoration keeps the requested RHS edge on cold and warm plans", () => {
  for (const dom of [false,true]) for (const omitted of [false,true]) {
    const parser = restorationPipeline([
      "%rule text A $x:bb $y:cc",
      '%emit $x.without-elision.parse(B) ? ε{value:"yes",image:"Y"}',
      "%rule bb B" + (omitted ? " [+T]" : ""), "%rule cc C",
    ],dom);
    const stage = parser.stages[0];
    const read = stage.lateQuery.bind(stage);
    const requests = [];
    stage.lateQuery = (data,kind,node,scope) => {
      const root = data.reading.root;
      requests.push([...root.production.lateClose50.parts]);
      assert.equal(data.context.closes,null);
      assert.equal(root.children[1].item.observation,null);
      assert.equal(root.children[2].item.observation,null);
      assert.equal(scope.querySpan.closeBinding.index,1);
      return read(data,kind,node,scope);
    };
    const expected = omitted ? [] : [["yes","Y"]];
    assert.deepEqual(restorationOutput(parser,"abc"),expected);
    assert.deepEqual(restorationOutput(parser,"abc"),expected);
    assert.deepEqual(requests,[[1],[1]]);
  }
});

test("selected close evidence keeps erased collapse for a dormant or reached query", () => {
  for (const dom of [false, true]) {
    for (const [guard, output] of [
      ['1 = 2 ∧ $x.without-elision.parse(B)', []],
      ['$x.without-elision.parse(B)', [["yes", "Y"]]],
    ]) {
      const parser = restorationPipeline([
        "%rule text $x:e",
        '%emit (' + guard + ') ? ε{value:"yes",image:"Y"}',
        "%rule e (B | B [+T])", "%erased",
      ], dom);
      assert.deepEqual(restorationOutput(parser, "b"), output);
    }
  }
});

test("selected marker queries bind each specialization before reading the target", () => {
  for (const dom of [false, true]) {
    const parser = restorationPipeline([
      "%rule text A use(⊣) | use(⊢) C",
      "%rule use(@M) $x:B",
      '%emit $x.parse(edge(@M)) ? ε{value:"yes",image:"Y"}',
      "%rule edge(@M) @M B | B @M",
      "%rule left = edge(⊢)", "%rule right = edge(⊣)",
    ], dom);
    assert.deepEqual(restorationOutput(parser, "ab"), [["yes", "Y"]]);
    assert.deepEqual(restorationOutput(parser, "bc"), [["yes", "Y"]]);
  }
});

test("selected marker forests keep a returned query through filters and consumers", () => {
  for (const dom of [false, true]) for (const close of ["", " [+T]"]) {
    for (const guard of ["$E($Q($x))", "$E($Q($x)).flags.has(K)", "$E($Q($x)).any()"]) {
      const parser = restorationPipeline([
        "%const $Q $n ↦ $n.without-elision.parse(rr)",
        "%const $E $f ↦ $f.error-free",
        "%rule text A $x:bb C",
        '%emit ' + guard + ' ? ε{value:"yes",image:"Y"}',
        "%rule bb B" + close, "%rule rr B → {K}",
      ], dom);
      assert.deepEqual(restorationOutput(parser, "abc"), close ? [] : [["yes", "Y"]]);
    }
  }
});

test("selected marker faults locate a forwarded actual at the selected call", () => {
  for (const dom of [false, true]) {
    const body = [
      "%rule unused g(A | ⊣)",
      "%rule text g(A | ⊣) C",
      "%rule g(@N) f(C | @N)",
      "%rule f(@M) B",
    ];
    const test = '$.preceded-by(@M)';
    const parser = restorationPipeline([...body,
      '%emit ε{value:(' + test + ' ? "yes" | "no"),image:"Y"}',
    ], dom);
    const result = parser.parse("bc", {tokens:[
      {text:"b",props:{B:true},span:[0,1],source:[0,1]},
      {text:"c",props:{C:true},span:[1,2],source:[1,2]},
    ]});
    assert.equal(result.ok, false);
    assert.match(result.error.message, /⊣ cannot be a target of \.preceded-by/);
    assert.deepEqual(runtimeErrorLocations.get(result.error), {document:"p.md",line:6,column:18});
  }
});

test("selected marker close requests share repeated calls and keep distinct actuals", () => {
  const formal = {capture:"n"};
  const restoration = {method:"without-elision",receiver:formal,args:[]};
  const query = {method:"parse",receiver:restoration,args:[{body:{ref:"B"}}]};
  const version = body => [{document:"p.md",record:{value:{lambda:"n",body}}}];
  const constants = new Map([["F0",version(query)]]);
  for (let level = 1; level <= 12; level++) {
    const call = {apply:"F" + (level - 1),arg:formal};
    constants.set("F" + level,version({any:[call,{...call}]}));
  }
  const plan = new LateClosePlan(constants);
  const guards = ["x","x","y"].map(capture => ({apply:"F12",arg:{capture}}));
  const requests = plan.queries({emit:{items:guards.map(guard => ({guard}))}}, {}, "p.md");
  assert.equal(requests.length, 1);
  assert.deepEqual(requests[0].from.map(flow => flow.from[0].name), ["x","y"]);
  assert.equal(requests[0].node, query);
});

test("selected restoration tests fields, list visits and witness proofs", () => {
  for (const dom of [false,true]) for (const omitted of [false,true]) {
    const target = "%rule bb B" + (omitted ? " [+T]" : "") + " → {K}";
    const field = restorationPipeline([
      '%const $W $n ↦ $n.without-elision.isolated',
      '%const $F $n ↦ $W($n).parse(B)',
      "%rule text $x:bb",
      '%emit ε{value:($F($x) ? "yes" | "no"),image:"Y"}',target,
    ],dom);
    assert.deepEqual(restorationOutput(field,"b"),[[omitted ? "no" : "yes","Y"]]);
    for (const guard of [
      '$x.any($n ↦ $n.without-elision.parse(B))',
      '$x.any($n ↦ ($n.parse(bb).error-free.flags.has(K) ∧ $n.parse(bb).error-free.all($root ↦ $root.without-elision.parse(B))))',
    ]) {
      const parser = restorationPipeline(["%rule text {$x:bb}",
        '%emit ' + guard + ' ? ε{value:"yes",image:"Y"}',target],dom);
      assert.deepEqual(restorationOutput(parser,"bb"),omitted ? [] : [["yes","Y"]]);
    }
    const suffix = restorationPipeline(["%rule text $x:(A B)",
      '%emit $x.parse(… bb).any($root ↦ $root.without-elision.parse(B)) ? ε{value:"yes",image:"Y"}',target],dom);
    assert.deepEqual(restorationOutput(suffix,"ab"),omitted ? [] : [["yes","Y"]]);
  }
});

test("selected restoration keeps ordered compound closes and family permissions", () => {
  for (const dom of [false,true]) {
    const guard = '%emit $x.without-elision.parse(B C) ? ε{value:"yes",image:"Y"}';
    for (const [body,expected] of [["B C",[["yes","Y"]]],["B [+T] C",[]]]) {
      const parser = restorationPipeline(["%rule text $x:(" + body + ")",guard],dom);
      assert.deepEqual(restorationOutput(parser,"bc"),expected);
    }
    const lines = ["%rule text $x:pair",
      '%emit $x.without-elision%s.parse(rival) ? ε{value:"yes",image:"Y"}',
      "%rule pair B C", "%rule rival extra C", "%rule extra B [+T]"];
    for (const [form,expected] of [["",[]],["-except(extra)",[["yes","Y"]]]]) {
      const parser = restorationPipeline(lines.map(line => line.replace("%s",form)),dom);
      assert.deepEqual(restorationOutput(parser,"bc"),expected);
    }
  }
});

test("selected restoration leaves a skipped query dormant", () => {
  for (const dom of [false,true]) {
    const parser = restorationPipeline(["%rule text $x:bb",
      '%emit (1 = 2 ∧ $x.without-elision.parse(… B)) ? ε{value:"yes",image:"Y"}',
      "%rule bb B [+T]"],dom);
    const previous = hooks.queryContext50;
    try {
      hooks.queryContext50 = () => { throw new Error("a skipped guard ran a query"); };
      assert.deepEqual(restorationOutput(parser,"b"),[]);
    } finally {
      hooks.queryContext50 = previous;
    }
  }
});

test("selected restoration of one captured token emits only for aligned closes", () => {
  for (const dom of [false,true]) for (const omitted of [false,true]) {
    const parser = restorationPipeline(["%rule text $x:bb",
      '%emit $x.without-elision.parse(B) ? ε{value:"yes",image:"Y"}',
      "%rule bb B" + (omitted ? " [+T]" : "")],dom);
    assert.deepEqual(restorationOutput(parser,"b"),omitted ? [] : [["yes","Y"]]);
  }
});

const WITNESS_YES = [["yes", "Y"]];
/** @param {string} condition */
const witnessEmit = condition => '%emit ' + condition + ' ? ε{value:"yes",image:"Y"}';
const TOKEN_B = {text:"b",props:{B:true},span:[0,1],source:[0,1]};

test("selected witness offers and identities use each operand's proof", () => {
  for (const dom of [false,true]) {
    const cases = [
      ["$x.parse(rr).any($w ↦ $w.followed-by(C | ⊣))", "bb", []],
      ["$x.parse(rr).any($w ↦ $w.tokens.any($t ↦ $t.followed-by(C | ⊣)))", "bb", []],
      ["$x.parse(rr).any($w ↦ $x.followed-by(C | ⊣))", "bb", WITNESS_YES],
      ["$x.isolated.parse(rr).any($w ↦ $w.followed-by(C | ⊣))", "bb", WITNESS_YES],
      ["$x.parse(rr).any($w ↦ $w ≅ $x)", "bb", []],
      ["$x.parse(rr).any($w ↦ $w ≅ $x)", "rr", WITNESS_YES],
      ["$x.parse(rr).any($w ↦ $w ≅ #·rr)", "bb", WITNESS_YES],
      ["$x.parse(rr).any($w ↦ $w ≅ #·bb)", "bb", []],
    ];
    for (const [condition,rule,output] of cases) {
      const parser = restorationPipeline(["%rule text A $x:" + rule + " C",witnessEmit(condition),
        "%rule bb B","%rule rr B"],dom);
      assert.deepEqual(restorationOutput(parser,"abc"),output,condition);
    }
  }
});

test("selected witness scopes retain outer and inner close evidence", () => {
  for (const dom of [false,true]) for (const [outer,inner,output] of [
    [" [+T]","",WITNESS_YES], [""," [+T]",[]],
  ]) {
    const parser = restorationPipeline([
      "%rule text A $x:bb C",
      witnessEmit("$x.parse(rr).any($w ↦ $w.parse(ss).all($z ↦ $z.without-elision.parse(B) ∧ $w.without-elision.parse(B) ∧ ¬$x.without-elision.parse(B)))"),
      "%rule bb B" + outer, "%rule rr B" + inner, "%rule ss B",
    ],dom);
    assert.deepEqual(restorationOutput(parser,"abc"),output);
  }
});

test("selected witness predicates short-circuit locally and retain later faults", () => {
  for (const dom of [false,true]) for (const quantifier of ["any","all"]) {
    /** @param {string} predicate */
    const reduce = predicate => witnessEmit("$x.parse(rr)." + quantifier + "($w ↦ " + predicate + ")");
    for (const [body,out] of [["Z",quantifier === "all" ? WITNESS_YES : []],["B [+T]",[]]]) {
      const parser = restorationPipeline(["%rule text $x:B",
        reduce("$w.without-elision.parse(B) ∧ $w'value = \"b\""),
        '%rule rr ' + body + ' → {value:"b"}'],dom);
      assert.deepEqual(restorationOutput(parser,"b"),out);
    }
    const left = quantifier === "any" ? "$w.has(K) ∨" : "¬$w.has(K) ∧";
    const later = restorationPipeline(["%rule text $x:B",
      reduce(left + " $w.without-elision.parse(… B)"),
      "%rule rr left | right","%rule left B → {K}","%rule right B"],dom);
    assert.match(later.parse("b",{tokens:[TOKEN_B]}).error?.message ?? "",/suffix parse requires an ordinary span/);
  }
});

test("selected witness predicates qualify the packed proof of each root", () => {
  for (const dom of [false,true]) for (const [close,out] of [["T",[]],["C",WITNESS_YES]]) {
    const parser = restorationPipeline(["%rule text $x:(B C)",
      witnessEmit("$x.parse(rr …).all($w ↦ $w.without-elision.parse(B …))"),
      "%rule rr inner","%rule inner ^B [+" + close + "] | ^B"],dom);
    assert.deepEqual(restorationOutput(parser,"bc"),out);
  }
});

test("the error-free witness filter keeps the blame and close evidence of one proof", () => {
  for (const dom of [false,true]) for (const filter of ["", ".error-free"]) {
    const forest = "$x.parse(rr)" + filter;
    const predicate = "($w ↦ $w.without-elision.parse(B))";
    const source = fence([
      "%stage first","%ambiguity-resolution greedy","%const $OUTPUTS {B}",
      "%rule text $x:bad",'%emit $x{B,value:"b",image:"b"}',"%rule bad B",'%error "broken"',
      "%stage later","%ambiguity-resolution greedy","%const $OUTPUTS {}","%rule text $x:B",
      witnessEmit("(" + forest + ".any" + predicate + " ∧ " + forest + ".all" + predicate + ")"),
      "%rule rr inner","%rule inner live | gone","%rule live ^B [+T]","%rule gone B","%erased",
    ].join("\n"));
    const loader = new Loader50(read(source));
    if (dom) loader.supplyDom(document,JSON.stringify(loader.documentDom(document,[],true)));
    const result = loader.pipeline(document).parse("b",{tokens:[TOKEN_B]});
    assert.equal(result.stages[0].output[0].errors.length,1);
    assert.equal(result.stages[1].output.length,filter ? 1 : 0);
  }
});

test("selected witness queries detect active recursion after a warm recognition", () => {
  for (const dom of [false,true]) {
    const parser = restorationPipeline(["%rule text $x:bb",
      witnessEmit("($x.without-elision.parse(rr) ∧ $x.parse(rr).any($w ↦ $w.isolated.parse(rr)))"),
      "%rule bb B","%rule rr B"],dom);
    const result = parser.parse("b",{tokens:[TOKEN_B]});
    assert.match(result.error?.message ?? "",/asks whether its own span parses as rr/);
  }
});

test("selected witness predicates can settle a flag shared by recursive proofs", () => {
  for (const dom of [false,true]) {
    const parser = restorationPipeline(["%rule pad ε","%rule a ε → {K}","%rule rr pad ^rr | a",
      "%rule spot ε","%rule text $x:spot",witnessEmit("$x.parse(rr).any($w ↦ $w.has(K))")],dom);
    assert.deepEqual(restorationOutput(parser,""),WITNESS_YES);
  }
});

test("a finite wrapped witness reads its own cyclic close observation", () => {
  for (const dom of [false,true]) {
    const make = condition => restorationPipeline(["%rule text $x:B",
      witnessEmit("$x.parse(rr).all($w ↦ $w.has(K) ∨ " + condition + ")"),
      "%rule rr ^rr<K> → {¬K}","  | B → {K}"],dom);
    assert.deepEqual(restorationOutput(make("$w.without-elision.parse(B)"),"b"),[]);
    assert.deepEqual(restorationOutput(make("¬$w.without-elision.parse(B)"),"b"),WITNESS_YES);
    const fault = make("$w.without-elision.parse(… B)").parse("b",{tokens:[TOKEN_B]});
    assert.match(fault.error?.message ?? "",/suffix parse requires an ordinary span/);
  }
});

test("cyclic selected witness fault order", () => {
  for (const dom of [false,true]) for (const routes of ["a | b","b | a"]) {
    for (const reverse of [false,true]) {
      const exits = ["%rule a ε → {K}","%rule b ε"];
      if (reverse) exits.reverse();
      const parser = restorationPipeline([
        "%rule pad ε",...exits,"%rule rr pad ^rr | " + routes,
        "%rule spot ε","%rule text $x:spot",
        witnessEmit("$x.parse(rr).any($w ↦ ($w.has(K) ∧ $x.without-elision.parse(… A)) ∨ (¬$w.has(K) ∧ $x.without-elision.parse(… B)))"),
      ],dom);
      const site = reverse ? 107 : 60;
      assert.equal(parser.parse("",{tokens:[]}).error?.message,
        `p.md:11:${site}: suffix parse requires an ordinary span, not a restored span`);
    }
  }
});

test("selected witness errors use window before count and count before action order", () => {
  const predicate = (/** @type {string} */ forest) => forest +
    ".any($w ↦ ($w.has(K) ∧ $x.without-elision.parse(… A)) ∨ (¬$w.has(K) ∧ $x.without-elision.parse(… B)))";
  for (const dom of [false,true]) {
    const finite = restorationPipeline([
      "%rule pad ε","%rule a ε → {K}","%rule b ε","%rule rr pad ^a | b",
      "%rule spot ε","%rule text $x:spot",witnessEmit(predicate("$x.parse(rr)")),
    ],dom);
    assert.match(finite.parse("",{tokens:[]}).error?.message ?? "",/^p\.md:11:107: suffix parse/);
    const windows = restorationPipeline([
      "%rule a A B C → {K}","%rule b B","%rule rr a | b",
      "%rule text $x:(A B C)",witnessEmit(predicate("$x.parse(… rr …)")),
    ],dom);
    const tokens = [..."abc"].map((text,index) => ({text,props:{[text.toUpperCase()]:true},
      span:[index,index + 1],source:[index,index + 1]}));
    // The longer root starts earlier. Calibrate the site against its only fault.
    const single = restorationPipeline([
      "%rule a A B C → {K}","%rule b B","%rule rr a",
      "%rule text $x:(A B C)",witnessEmit(predicate("$x.parse(… rr …)")),
    ],dom);
    const expected = single.parse("abc",{tokens}).error?.message;
    assert.match(expected ?? "",/suffix parse requires an ordinary span/);
    assert.equal(windows.parse("abc",{tokens}).error?.message,expected);
  }
});

test("selected witness predicates refuse when detailed coverage exceeds the bound", () => {
  for (const dom of [false,true]) {
    const parser = restorationPipeline([
      "%rule a ε → {K}","%rule b ε","%rule loop ^loop | b","%rule rr a | loop",
      "%rule spot ε","%rule text $x:spot",
      witnessEmit("$x.parse(rr).any($w ↦ ($w.has(K) ∧ $x.without-elision.parse(… A)) ∨ (¬$w.has(K) ∧ $w ≅ $x))"),
    ],dom);
    const error = parser.parse("",{tokens:[]}).error;
    assert.equal(error?.kind,"grammar");
    assert.equal(error?.message,"p.md:11:19: the forest predicate exceeds the work limit for eligible proofs");
  }
});

test("recognition forest predicates order root faults and read values at use", () => {
  const tokens = [..."abc"].map((text,index) => ({text,props:{[text.toUpperCase()]:true},
    span:[index,index + 1],source:[index,index + 1]}));
  const parse = (/** @type {boolean} */ dom, /** @type {string} */ routes, /** @type {string} */ body) =>
    restorationPipeline([
      "%rule text $x:(A B C)", "%conditions $x.parse(… rr …).any($w ↦ " + body + ")",
      '%rule rr → {value:"bad"}',...routes.split(" | ").map(route => "  | ^" + route),
      "%rule long A B C → {K}","%rule short B → {K}",
    ],dom).parse("abc",{tokens});
  for (const dom of [false,true]) {
    for (const [routes,alternative] of [["long | short",1],["short | long",2]]) {
      const fault = parse(dom,routes,"$w'value = \"pass\"").error;
      assert.match(fault?.message ?? "",new RegExp("rr: alternative " + alternative + " writes or keeps a value"));
      assert.equal(parse(dom,routes,"$w.has(K) ∨ $w'value = \"pass\"").ok,true);
    }
  }
});

test("recognition forest predicates keep the query active across a nested parse", () => {
  for (const dom of [false,true]) {
    const parser = restorationPipeline([
      "%rule text $x:bb","%conditions $x.parse(rr).any($w ↦ $w.has(K) ∧ $x.parse(bridge))",
      "%rule bb B","%rule rr B → {K}",
      "%rule bridge $y:B","%conditions $y.parse(rr)",
    ],dom);
    assert.match(parser.parse("b",{tokens:[TOKEN_B]}).error?.message ?? "",/asks whether its own span parses as rr/);
  }
});

test("selected witness errors order outer verbatim claims across refinement", () => {
  const tokens = [..."abc"].map((text,index) => ({text,props:{[text.toUpperCase()]:true},
    span:[index,index + 1],source:[index * 2,index * 2 + 1]}));
  for (const dom of [false,true]) for (const routes of ["a | b","b | a"]) {
    const parser = restorationPipeline([
      "%rule a A B C → {K}","%rule b B","%rule rr " + routes,"%rule text $a:A $b:B C",
      witnessEmit('$.parse(… rr …).any($w ↦ ($w.has(K) ∧ $a.verbatim-text = "a " ∧ $w ≇ $a) ∨ (¬$w.has(K) ∧ $b.verbatim-text = " b "))'),
    ],dom);
    assert.equal(parser.parse("a b c",{tokens}).error?.message,
      "p.md:9:98: different verbatim spans claim the same uncovered source text");
  }
});
