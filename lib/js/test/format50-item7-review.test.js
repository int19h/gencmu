import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Loader50 } from "../src/format50/loader.js";
import { canonicalArgument } from "../src/format50/print.js";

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
