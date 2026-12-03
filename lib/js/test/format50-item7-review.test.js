import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Loader50 } from "../src/format50/loader.js";
import { canonicalArgument } from "../src/format50/print.js";
import { withPhases, failedPhase } from "./oracle.js";

const fence = lines => ["```jbogenbau", ...lines, "```"].join("\n");
const head = ["%stage main", "%ambiguity-resolution lazy", "%const $OUTPUTS {}"];
const pending = { todo: "The structural reader refactor in advice-a13 and advice-a13b will bind these operands." };

function readers(input) {
  const documents = Array.isArray(input) ? {"p.md":fence([...head,...input])} : input;
  const read = path => {
    if (documents[path] !== undefined) return documents[path];
    try {
      return readFileSync(new URL("../" + path.replace("unicode-names-reference.txt","unicode-names.txt"),import.meta.url),"utf8");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  };
  const fresh = new Loader50(read);
  return [fresh, () => {
    const stored = new Loader50(read);
    for (const path of Object.keys(documents)) stored.supplyDom(path,JSON.stringify(fresh.documentDom(path,[],true)));
    return stored;
  }];
}
const both = input => {
  const [fresh,stored] = readers(input);
  return [fresh,stored()];
};

test("item 7 binds dormant names in every actual form", () => {
  for (const actual of ["ghost","known | ghost",'(ghost "a")',"= #ghost",'= ("a".parse(ghost))',
    'pass((ghost "a"))']) {
    const lines = ['%rule text "a"', '%rule dormant h('+actual+')',
      '%rule h(@P) "a"', '%rule pass(@P) @P', '%rule known "b"'];
    for (const loader of both(lines)) {
      assert.throws(() => loader.pipeline("p.md"), error =>
        /ghost is not a rule of stage main/.test(error.description) &&
        error.where.line === 6 && error.where.column >= 17, actual);
    }
  }
  for (const actual of ['later','later | alias','(later "a")','= #family','= #alias','{T}']) {
    const lines = ['%rule text "a"', '%rule dormant h('+actual+')', '%rule h(@P) "a"',
      '%rule later "b"', '%rule alias = family("z")', '%rule family(@X) @X'];
    for (const loader of both(lines)) assert.equal(loader.pipeline("p.md").parse("a").ok,true,actual);
  }
});

test("item 7 reports the first written binding error across namespaces", () => {
  const common = ['%rule text "a"','%rule h(@P) "a"','%rule ok(@X) @X'];
  for (const [body,message,column] of [
    ["missing h(ghost)","missing is not a rule",1],
    ["h(ghost) missing","ghost is not a rule",17],
    ['h((nope("a") ghost))',"unknown template nope",18],
    ['h((ghost nope("a")))',"ghost is not a rule",17],
    ['h(ok("a","b")) h(ghost)',"template ok expects 1 arguments",17],
    ['missing h(= $Absent)',"missing is not a rule",1],
  ]) {
    for (const loader of both([...common,"%rule dormant "+body])) {
      assert.throws(() => loader.pipeline("p.md"),error =>
        error.description.includes(message) && error.where.line === 8 && error.where.column === column,body);
    }
  }
  for (const [first,second,message] of [
    ['%rule dormant missing','%rule other h(ghost)',"missing is not a rule"],
    ['%rule dormant h(ghost)','%rule other missing',"ghost is not a rule"],
    ['%const $Bad $Absent','%rule other missing',"$Absent is not defined"],
    ['%rule dormant missing','%const $Bad $Absent',"missing is not a rule"],
  ]) {
    const docs = {
      "p.md":fence([...head,...common,'%include "a.md"','%include "b.md"']),
      "a.md":fence([first]), "b.md":fence([second]),
    };
    for (const loader of both(docs)) {
      assert.throws(() => loader.pipeline("p.md"),error =>
        error.description.includes(message) && error.where.document === "a.md",first);
    }
  }
});

test("fixture binding order includes captures and template formals", () => {
  for (const [other,diagnostic] of [
    [['%rule domain "a"','%conditions $x.present'],"$x is captured by no alternative"],
    [['%rule domain "a" → {K:$x} | $x:"b"'],"$x is absent from this expansion"],
    [['%rule schema(@P) @Q'],"unknown parameter @Q"],
    [['%extend-rule absent "a"'],"extends a rule that is not defined before it"],
    [['%redefine-const $Absent "a"'],"gives a value to no constant defined before it"],
  ]) for (const reverse of [false,true]) {
    const unrelated = ["%rule dormant missing"];
    const declarations = reverse ? [...other,...unrelated] : [...unrelated,...other];
    for (const loader of both(['%rule text "a"',...declarations])) {
      assert.throws(() => loader.pipeline("p.md"),error =>
        error.description.includes(reverse ? diagnostic : "missing is not a rule"),declarations.join("\n"));
    }
  }
});

test("item 7 prints distinct grouped optional bodies", () => {
  const first = 'h([(leaf(= "a") | "b") "c"])';
  const second = 'h([leaf("a") | "b" "c"])';
  const text = '%rule text "x" '+first+' | "y" '+second;
  const definitions = ['%rule h(@P) @P','%rule leaf(@S) @S'];
  for (const loader of both([text,...definitions])) {
    const alternatives = loader.documentDom("p.md",[],true).rules[0].alternatives;
    const calls = alternatives.map(alternative => alternative.expr.seq[1]);
    const printed = calls.map(call => canonicalArgument(call,loader.unicode));
    assert.deepEqual(printed,['h([(leaf("a") | "b") "c"])',second]);
    const [roundtrip] = readers(['%rule text "x" '+printed[0]+' | "y" '+printed[1],...definitions]);
    const reparsed = roundtrip.documentDom("p.md",[],true).rules[0].alternatives;
    const withoutPositions = value => JSON.parse(JSON.stringify(value,(field,node)=>field==="at"?undefined:node));
    assert.deepEqual(withoutPositions(reparsed),withoutPositions(alternatives));
    const pipeline = loader.pipeline("p.md");
    for (const [input,ok] of [["xa",false],["xac",true],["ya",true],["yac",false],["ybc",true],["xbc",true]]) {
      assert.equal(pipeline.parse(input).ok,ok,input);
    }
  }
});

test("item 7 keeps presence separate from payload for a bag actual", () => {
  for (const property of ["", "%silent", "%erased"]) for (const actual of [false,true]) {
    for (const [entry, condition, expected] of [
      ['k:"v"','$n.has(k)',"ok"],
      ['k:"v"','$n.has-value(k)',"ok"],
      ['k:"v"','¬$n.has-value(k)',"rejected"],
      ['k:"v"',"$n'k = \"v\"","ok"],
      ['k','$n.has-value(k)',"rejected"],
      ['q','$n.has(k)',"rejected"],
      ['k:"x".split("")','$n.has-value(k)',"ok"],
      ['k:"x".split("")',"$n'k = \"v\"","grammar"],
    ]) {
      const bag = "{"+entry+"}";
      const lines = [
        '%rule text $n:'+(actual ? "s(= "+bag+")":"s"), "%conditions "+condition,
        actual ? '%rule s(@P) "a" → {*@P}':'%rule s "a" → '+bag, ...(property?[property]:[]),
      ];
      for (const loader of both(lines)) {
        const result = loader.pipeline("p.md").parse("a");
        assert.equal(result.error?.kind??"ok",expected,lines.join("\n"));
        if (expected==="grammar") assert.match(result.error.message,
          actual ? /split has an empty delimiter/ : /cannot yet compute this string/);
      }
    }
  }
});

test("item 7 uses the reached actual's operator in conditions and payloads", () => {
  for (const [actual,condition,late] of [
    ['"x".split("")','@P',false],
    ['{K:"x".split("")}',"@P'K",false],
    ['{k:"x".split("")}',"$n'k = \"v\"",true],
  ]) for (const forwarded of [false,true]) {
    const call = (forwarded?"relay":"bad")+"(= "+actual+")";
    const text = '%rule text "b" left | "c" right';
    const route = name => late ? ['%rule '+name+' $n:'+call,"%conditions "+condition] : ['%rule '+name+' '+call];
    const body = late ? ['%rule bad(@P) "a" → {*@P}'] : ['%rule bad(@P) "a"',"%conditions "+condition];
    const docs = {
      "p.md":fence([...head,'%include "f.md"','%include "left.md"','%include "right.md"',text]),
      "f.md":fence([...body,...(forwarded?['%rule relay(@Q) bad(= @Q)']:[])]),
      "left.md":fence(route("left")), "right.md":fence(route("right")),
    };
    for (const loader of both(docs)) {
      const pipeline = loader.pipeline("p.md");
      for (const input of ["ba","ca","ba"]) {
        const file = input[0]==="b"?"left":"right";
        const {value,events} = withPhases(() => pipeline.parse(input));
        assert.equal(failedPhase(events),"recognition",value.error?.message);
        assert.equal(value.error?.message,`${file}.md:2:${route(file)[0].indexOf(".split")+1}: split has an empty delimiter`);
      }
    }
  }
});

test("item 7 keeps the selected supplier of an embedded expression in publication", () => {
  for (const expression of ["@Q",'@Q ++ ""']) {
    const docs = {
      "p.md":fence([...head,'%include "f.md"','%include "left.md"','%include "right.md"',
        '%rule text "b" left | "c" right']),
      "f.md":fence(['%rule bad(@P) "a"','%emit @P.present ? ε{value:"yes",image:"Y"}','%rule relay(@Q) bad(= '+expression+')']),
      "left.md":fence(['%rule left relay(= "x".split(""))']),
      "right.md":fence(['%rule right relay(= "x".split(""))']),
    };
    for (const loader of both(docs)) {
      const pipeline = loader.pipeline("p.md");
      for (const [input,site] of [["ba","left.md:2:23"],["ca","right.md:2:24"]]) {
        const {value,events} = withPhases(() => pipeline.parse(input));
        assert.equal(failedPhase(events),"publication",value.error?.message);
        assert.equal(value.error?.message,site+": split has an empty delimiter");
      }
    }
  }
});

test("item 7 follows bare links inside marked actuals to either formal slot", () => {
  for (const [operand,swap,index] of [["@B",false,1],['@B ++ ""',true,0],["[@A]",true,1]]) {
    const supplier = (name,space) => '%rule '+name+' relay(= "first".split(""),'+space+'= "second".split(""))';
    const left = supplier("left"," "), right = supplier("right","     ");
    const docs = {
      "p.md":fence([...head,'%include "f.md"','%include "left.md"','%include "right.md"',
        '%rule text "b" left | "c" right']),
      "f.md":fence(['%rule relay(@A,@B) mid('+(swap ? "@B,@A" : "@A,@B")+')',
        '%rule mid(@A,@B) bad(= '+operand+')','%rule bad(@P) "a"',
        '%emit @P.present ? ε{value:"yes",image:"Y"}']),
      "left.md":fence([left]), "right.md":fence([right]),
    };
    for (const loader of both(docs)) {
      const pipeline = loader.pipeline("p.md");
      for (const [input,file,line] of [["ca","right",right],["ba","left",left],["ca","right",right]]) {
        const {value,events} = withPhases(() => pipeline.parse(input));
        const column = [...line.matchAll(/\.split/g)][index].index + 1;
        assert.equal(failedPhase(events),"publication",value.error?.message);
        assert.equal(value.error?.message,`${file}.md:2:${column}: split has an empty delimiter`);
      }
    }
  }
});

test("item 7 pending pattern requirement in a silent production",pending,() => {
  const lines = ['%rule text $x:observe(= {K} ∪ {K})','%emit $x.has(k) ? ε{value:"yes",image:"Y"}',
    '%rule observe(@P) $n:child → {k}','%conditions $n ≅ #child<@P>','%silent','%rule child "a" → {K}'];
  assert.equal(both(lines)[0].pipeline("p.md").parse("a").ok,true);
});

test("item 7 pending short circuit before a whole pattern actual",pending,() => {
  const lines = ['%rule text f(= #child)','%rule f(@P) $n:child','%conditions $n.present ∨ $n ≅ #@P','%rule child "a"'];
  assert.equal(both(lines)[0].pipeline("p.md").parse("a").ok,true);
});

test("item 7 pending span query with a function receiver",pending,() => {
  const lines = ['%const $ASK $part ↦ $part.parse(f("a"))','%rule text $n:c',
    '%emit $ASK($n) ? ε{value:"yes",image:"Y"}','%rule c "a"','%rule f(@S) @S'];
  const result = both(lines)[0].pipeline("p.md").parse("a");
  assert.equal(result.ok,true,result.error?.message);
  assert.equal(result.stages[0].output[0].value,"yes");
});

test("item 7 pending query in an erased producer's exported key",pending,() => {
  const lines = ['%rule text $y:h("a")','%emit $y.has(K) ? ε{value:"yes",image:"Y"}',
    '%rule h(@P) $n:c → {$n.parse(f(@P))? K}','%erased','%rule c "a"','%rule f(@S) @S'];
  const result = both(lines)[0].pipeline("p.md").parse("a");
  assert.equal(result.ok,true,result.error?.message);
  assert.equal(result.stages[0].output[0].value,"yes");
});

test("a binding conflict and a missing name use one written order", () => {
  const common = ['%rule text "a"','%rule use(@P) @P','%rule h(@P) @P'];
  const missing = "%rule later use(ghost)";
  for (const [lines,expected,line] of [
    [['%rule clash "a"','%rule clash "b"'],/duplicate rule clash/,3],
    [['%const $D "a"','%const $D "b"'],/\$D is already defined/,3],
    [['%rule clash(@P) @P','%rule clash(@P,@Q) @P @Q'],/duplicate template clash/,3],
    [['%rule caller clash("a")','%rule clash(@P) @P','%rule clash(@P,@Q) @P @Q'],/duplicate template clash/,4],
    [['%rule a = h("a")','%rule b = h(= "a")'],/at most one public name/,3],
    [['%rule a = h("a")','%redefine-rule a = h(= "a")'],/repeating an instance binding/,3],
    [['%rule v "z"','%suppress-warnings absent'],/suppression code absent/,2],
    [['%extend-rule orphan "a"'],/extends a rule that is not defined before it/,2],
  ]) for (const order of ["alone","before","after","include"]) {
    const first = order === "before" ? [missing,...lines] : order === "after" ? [...lines,missing] : lines;
    const docs = {
      "p.md":fence([...head,...common,'%include "a.md"','%include "b.md"']),
      "a.md":fence(first),
      "b.md":fence(order === "include" ? [missing] : ['%rule tail "z"']),
    };
    for (const loader of both(docs)) {
      const prior = order !== "before";
      assert.throws(() => loader.pipeline("p.md"),error =>
        (prior ? expected : /ghost is not a rule/).test(error.description) &&
        error.where.document === "a.md" && error.where.line === (prior ? line : 2) &&
        (prior ? error.where.stage === "main" : true),order);
    }
  }
});

test("replacing a public instance name frees its previous instance", () => {
  for (const loader of both([
    '%rule h(@X) @X','%rule first = h("a")','%redefine-rule first = h("b")',
    '%rule second = h(= "a")','%rule text first second',
  ])) {
    assert.equal(loader.pipeline("p.md").parse("ba").ok,true);
  }
});


test("binding a suppression precedes binding the later emission", () => {
  for (const loader of both([
    '%rule use(@P) @P', '%rule text "a"',
    '%suppress-warnings absent', '%emit ($.parse(use(ghost)))? ε{}',
  ])) {
    assert.throws(() => loader.pipeline("p.md"), error =>
      error.description === "suppression code absent is not a warning of stage main" &&
      error.where.stage === "main");
  }
});

test("a suppression binds the effective name of an exact instance edit", () => {
  for (const byName of [false,true]) {
    for (const loader of both([
      '%rule h(@X) @X', '%rule noted = h("z")', '%rule text noted', '%suppress-warnings noted',
      byName ? '%extend-rule noted "a"' : '%extend-rule h(= "z") "a"', '%warning "hidden"',
    ])) {
      const result = loader.pipeline("p.md").parse("a");
      assert.equal(result.ok,true,result.error?.message);
      assert.deepEqual(result.warnings,[]);
    }
  }
});
