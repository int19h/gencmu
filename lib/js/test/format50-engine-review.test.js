import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Loader50 } from "../src/format50/loader.js";
import { failedPhase, withPhases } from "./oracle.js";

const resources = new Map();
function resource(path) {
  if (!resources.has(path)) {
    const file = path.replace("unicode-names-reference.txt", "unicode-names.txt");
    try { resources.set(path, readFileSync(new URL("../" + file, import.meta.url), "utf8")); }
    catch (error) { if (error.code !== "ENOENT") throw error; }
  }
  return resources.get(path);
}

function* readers(lines) {
  const source = ["```jbogenbau", "%stage main", "%ambiguity-resolution lazy", ...lines, "```"].join("\n");
  const sourceReader = new Loader50(path => path === "p.md" ? source : resource(path));
  yield sourceReader.pipeline("p.md");
  const domReader = new Loader50(resource);
  domReader.supplyDom("p.md", JSON.stringify(sourceReader.documentDom("p.md", [], true)));
  yield domReader.pipeline("p.md");
}

function parseInput(pipeline, input, features = []) {
  const tokens = [...input].map((text, index) => ({
    text, props:text === "a" ? {A:true} : {}, span:[index,index+1], source:[index,index+1],
  }));
  return withPhases(() => pipeline.parse(input,{tokens,features}));
}

const grow = name => `%rule ${name}(@X) ${name}((@X @X))`;
const failedProducer = need => [
  `%rule x "a" → {($.followed-by(${need}))? Q}`,
  "%rule bad $x:x zz(A)", "%conditions $x'Q", grow("zz"), '%rule b "b"',
];

test("a fault inquiry reads a fresh unit's selected terminal", () => {
  for (const [face, need, next, held] of [
    ["Other","b","K",false], ["K","b","K",false], ["K","K","K",true],
    ["K","V<K>","V<K>",true], ["Other","b","term",true],
  ]) {
    for (const pipeline of readers([
      "%unit V = term", "%default", "%unit W = bad",
      `%rule term b → {${face}} | "c" → {K}`, ...failedProducer(need),
      `%rule text W<K> ${next} | "a" "b"`,
    ])) {
      const { value, events } = parseInput(pipeline,"ab");
      assert.equal(value.ok,!held,value.error?.message);
      if (held) {
        assert.match(value.error.message,/unbounded-instantiation: zz/);
        assert.equal(events.some(event => event.refused),false);
      }
    }
  }
});

test("proof beats an open inquiry of the same entry through shared units", () => {
  for (const wrapper of ["bad","V<K>"]) for (const arms of [["broken","b"],["b","broken"],["broken"],["b"]]) {
    for (const pipeline of readers([
      ...failedProducer("b"), "%unit W = i", "%unit V = bad", `%rule i ${wrapper}`,
      '%rule broken "b" yy(A)', grow("yy"),
      "%rule text " + arms.map(name => "W<K> " + name).concat('"a" "b"').join(" | "),
    ])) {
      const { value, events } = parseInput(pipeline,"ab");
      assert.match(value.error.message,/unbounded-instantiation: zz/);
      assert.equal(events.some(event => event.refused),!arms.includes("b"),value.error.message);
    }
  }
});

function predicateLines(arm, clause, tail, extra = []) {
  return [
    "%const $OUTPUTS {Hit}", ...extra, `%rule text p ${arm}`, "%rule p $w:x",
    clause, '%rule x "a"', `%rule t $y:y zz(A)${tail ? " " + tail : ""}`,
    "%conditions $y'Q", '%rule y "a" → {($.followed-by(b))? Q}', grow("zz"),
    '%rule broken "b" yy(A)', grow("yy"), '%rule b "b"', '%rule c "b"', '%rule z "z"',
  ];
}

test("selected predicate refusal names the failed operation at the reader", () => {
  const predicate = "$w.waiting-for(t,z)";
  for (const [phase, clause, location] of [
    ["recognition", "%conditions ¬" + predicate, 16],
    ["messages", `%warning (${predicate} ? "yes" | "no")`, 13],
    ["publication", `%emit ε{(${predicate})? Hit,value:"v",image:"i"}`, 12],
  ]) for (const tail of ["b","c","broken"]) {
    for (const pipeline of readers(predicateLines('c "!"',clause,tail))) {
      const { value, events } = parseInput(pipeline,"ab!",["p"]);
      assert.equal(value.ok,tail === "c",value.error?.message);
      if (tail === "c") continue;
      assert.equal(failedPhase(events),tail === "broken" ? phase : "recognition");
      assert.match(value.error.message,/unbounded-instantiation: zz/);
      assert.equal(events.some(event => event.refused),tail === "broken");
      if (tail === "broken") assert.match(value.error.message,new RegExp(`^p.md:7:${location}:`));
    }
  }
});

test("a named predicate uses its selected caller in messages and emission", () => {
  for (const method of ["live-prefix(t)","waiting-for(t,z)"]) {
    const extra = [`%const $F $v ↦ $v.${method}`, "%const $G $v ↦ $F($v)"];
    for (const [arm, held] of [['p b "!"',true],['p b "?" | p c "!"',false],['p c "?" | p b "!"',true]]) {
      for (const clause of [
        '%warning ($G($w) ? "yes" | "no")',
        '%emit ε{([$w].any($G))? Hit,value:"v",image:"i"}',
      ]) {
        for (const pipeline of readers(predicateLines(arm.slice(2),clause,"",extra)
          .map(line => line.startsWith("%rule text") ? "%rule text " + arm : line))) {
          const { value, events } = parseInput(pipeline,"ab!",["p"]);
          assert.equal(value.ok,!held,value.error?.message);
          if (held) {
            assert.match(value.error.message,/unbounded-instantiation: zz/);
            assert.equal(failedPhase(events),"recognition");
          } else if (clause.startsWith("%warning")) {
            assert.deepEqual(value.warnings.map(warning => warning.message),[method.startsWith("waiting") ? "no" : "yes"]);
          } else {
            assert.equal(value.stages[0].output[0].props.has("Hit"),method.startsWith("live"));
          }
        }
      }
    }
  }
});

test("a13 pending: a function returns a view with a valued key", {
  todo: "The structural reader refactor in advice-a13 and advice-a13b will share the field read.",
}, () => {
  const failures = [];
  for (const pipeline of readers([
    "%const $V $u ↦ ($u ∖ #·z)", "%rule text $x:r", "%conditions $V($x).has-value(K)",
    '%rule r "a" → {K:"v"}', '%rule z "z"',
  ])) {
    const { value } = parseInput(pipeline,"a");
    if (!value.ok) failures.push(value.error.message);
  }
  assert.deepEqual(failures,[]);
});

test("a13 control: a bound field agrees in recognition and publication", () => {
  for (const [mask, held] of [["{Tag}",true],["{Miss}",false]]) {
    const prefix = [
      "%const $OUTPUTS {Hit}", "%const $MASK " + mask, "%rule text alarm($MASK)",
      "%rule alarm(@M) $w:_ _",
    ];
    for (const clause of [
      "%conditions $w.followed-by(_<Base @M>)",
      '%emit ε{($w.followed-by(_<Base @M>))? Hit,value:"hit",image:"i"}',
    ]) {
      for (const pipeline of readers([...prefix,clause])) {
        const tokens = ["a","b"].map((text,index) => ({
          text, props:index ? {Base:true,Tag:true} : {}, span:[index,index+1], source:[index,index+1],
        }));
        const parsed = pipeline.parse("ab",{tokens});
        if (clause.startsWith("%conditions")) assert.equal(parsed.ok,held,parsed.error?.message);
        else assert.equal(parsed.stages[0].output[0].props.has("Hit"),held);
      }
    }
  }
});

test("an unfinished unit copies the value on its reached route", () => {
  for (const [mode, definition, value] of [
    ["primary","%rule i ^sub → {J}","ok"],
    ["alias","%rule i sub","ok"],
    ["splat","%rule i $c:sub → {*$c}","ok"],
    ["nested","%rule i V<K>","ok"],
    ["unrelated splat","%rule i ^sub → {*{J}}","ok"],
    ["replacement",'%rule i ^sub → {J,value:"new"}',"new"],
    ["labelled primary replacement",'%rule i ^$c:sub → {value:$c\'value,J}',"ok"],
  ]) for (const method of ["live-prefix(t)","waiting-for(t,close)"]) {
    for (const [wanted, held] of [[value,true],["wrong",false]]) {
      for (const pipeline of readers([
        "%unit W = i", "%unit V = sub", definition, '%rule close "]"',
        '%rule sub "[" close → {K,value:"ok",image:"i"} | "(" close → {K,value:"wrong",image:"i"}',
        "%rule text $w:_", "%conditions $w." + method, `%rule t W<K>="${wanted}"`,
      ])) {
        const { value: result } = parseInput(pipeline,"[");
        assert.equal(result.ok,held,`${mode} ${method} ${wanted}: ${result.error?.message}`);
      }
    }
  }
});


test("an open suffix keeps the value of a completed primary capture", () => {
  for (const [wanted,held] of [["ok",true],["wrong",false]]) {
    for (const pipeline of readers([
      "%unit W = i", "%rule i ^sub close → {J}", '%rule sub "[" → {K,value:"ok",image:"i"}',
      '%rule close "]"', "%rule text $w:_", "%conditions $w.waiting-for(t,close)", `%rule t W<K>="${wanted}"`,
    ])) {
      const { value } = parseInput(pipeline,"[");
      assert.equal(value.ok,held,value.error?.message);
    }
  }
});

test("immediate target faults belong to recognition in every phase", () => {
  const predicate = "$w.waiting-for(t,z)";
  for (const [target,message] of [
    [["%rule t zz(A)",grow("zz")],/unbounded-instantiation: zz/],
    [['%rule t "a" z','%conditions "x".split("")'],/split has an empty delimiter/],
    [['%rule t $a:"a" z','%conditions $a.caller-takes($a)'],/caller-takes needs a completed rule call/],
    [['%unit V = u','%rule u "a" → {K,value:"x"} | "a" → {K,value:"y"}','%rule t V<K> z'],/unit family V has two best readings/],
  ]) for (const [use, clause] of [
    ["condition","%conditions ¬" + predicate],
    ["warning",`%warning (${predicate} ? "yes" | "no")`],
    ["emission",`%emit (${predicate}) ? ε{value:"v",image:"i"}`],
    ["dormant",`%warning (${predicate} ? "yes" | "no")`],
  ]) for (const spare of [[],['%rule spare "q"','%conditions $.followed-by(a)']]) {
    const lines = [
      "%const $OUTPUTS {Hit}","%rule text p","%rule p $w:a",clause,'%rule a "a"',
      ...target,'%rule z "z"',...spare,
    ];
    for (const pipeline of readers(lines)) {
      const runs = use === "warning" ? [[],["p"],[]] : [use === "dormant" ? [] : ["p"]];
      for (const features of runs) {
        const {value, events} = parseInput(pipeline,"a",features);
        if (use === "dormant" || use === "warning" && !features.length) {
          assert.equal(value.ok,true,value.error?.message);
        } else {
          assert.match(value.error?.message ?? "",message);
          assert.equal(failedPhase(events),"recognition",`${use}: ${value.error.message}`);
        }
      }
    }
  }
});

test("an inquiry keeps the lexical interval when its return window is shorter", () => {
  for (const scope of ["plain","reached","dormant"]) {
    for (const caller of ["bad","W<J>"]) for (const whole of [false,true]) {
      const end = whole ? " _" : "";
      const route = (scope === "reached" ? "mark " : "") + caller + " V<K>" + end;
      for (const pipeline of readers([
        "%unit V = term","%order most #·long, lazy","%rule term long → {Other} | b → {K}",
        '%rule long b "x"',"%unit W = bad",...failedProducer("V<K>"),
        "%rule text $p:pair" + (whole ? "" : " _"),"%conditions $p.parse(q)",
        '%rule pair "a" "b"' + end,
        '%rule q ' + route + ' | "a" "b"' + end + (scope === "dormant" ? ' | "z" mark' : ""),
        "%rule mark ε","%conditions $.live-prefix(empty)","%rule empty ε",
      ])) {
        for (const suffix of ["x","y","x"]) {
          const {value} = parseInput(pipeline,"ab" + suffix);
          const faulty = suffix === "y";
          assert.equal(value.ok,!faulty,`${scope} ${caller} ${whole} ${suffix}: ${value.error?.message}`);
          if (faulty) assert.match(value.error.message,/unbounded-instantiation: zz/);
        }
      }
    }
  }
});

test("outward fields keep their request through erased producers", () => {
  for (const erased of [false,true]) for (const indirect of [false,true]) {
    for (const use of ["condition","warning","emission","presence","unread"]) {
      const clause = {
        condition: '%conditions $p\'flag = "N"',
        warning: "%warning $p'flag",
        emission: '%emit ε{value:$p\'flag,image:"i"}',
        presence: '%emit $p.has-value(flag) ? ε{value:"present",image:"i"}',
        unread: "",
      }[use];
      for (const tail of ["b","c"]) for (const registered of [false,true]) {
        const predicate = indirect ? "$F($w)" : "$w.waiting-for(t,z)";
        for (const pipeline of readers([
          "%const $OUTPUTS {Hit}", "%const $F $v ↦ $v.waiting-for(t,z)",
          `%rule text $p:p ${tail} "!"`, ...clause ? [clause] : [],
          `%rule p $w:x → {flag:(${predicate} ? "Y" | "N")}` + (registered ? " | $u:other" : ""),
          ...registered ? ["%conditions $u.waiting-for(t,z)"] : [],
          ...erased ? ["%erased"] : [],
          ...registered ? ['%rule other "?"'] : [],
          '%rule x "a"', '%rule t $y:y zz(A)', "%conditions $y'Q",
          '%rule y "a" → {($.followed-by(b))? Q}', grow("zz"),
          '%rule b "b"', '%rule c "b"', '%rule z "z"',
        ])) {
          const {value,events} = parseInput(pipeline,"ab!",use === "warning" ? ["text"] : []);
          const reads = use !== "presence" && use !== "unread";
          if (tail === "b" && reads) {
            assert.match(value.error?.message ?? "",/unbounded-instantiation: zz/,`${erased} ${use} ${registered}`);
            assert.equal(failedPhase(events),"recognition");
          } else {
            assert.equal(value.ok,true,value.error?.message);
            if (use === "warning") assert.deepEqual(value.warnings.map(warning => warning.message),["N"]);
            if (use === "emission" || use === "presence") {
              assert.equal(value.stages[0].output[0].props.value("value"),use === "presence" ? "present" : "N");
            }
          }
        }
      }
    }
  }
});

test("an unfinished word can use only values supplied by a compatible proof", () => {
  for (const [mode,mid,allowed] of [
    ["empty","%rule mid sub → {}",["base"]],
    ["bare","%rule mid sub",["unit"]],
    ["primary","%rule mid ^sub → {}",["unit"]],
    ["edit","%rule mid sub → {J}",["base"]],
    ["guard",'%rule mid ^sub → {({Y})? value:"new"}',["new"]],
    ["alternatives","%rule mid ^pair close",["unit","new"]],
  ]) for (const wanted of ["base","unit","new","other"]) {
    for (const method of ["live-prefix(t)","waiting-for(t,close)","completed"]) {
      if (mode === "alternatives" && method === "completed") continue;
      const lines = [
        '%const $DEFAULTS $n ↦ {value:"base",image:"i"}',"%unit W = top",
        "%rule top ^mid → {K}",mid,'%rule sub "[" close → {J,value:"unit",image:"i"}',
        '%rule pair "[" → {value:"unit"} | "[" → {value:"new"}',
        '%rule close "]"',`%rule t W<K>="${wanted}"`,
        ...method === "completed" ? ["%rule text t"] : ["%rule text $w:_",`%conditions $w.${method}`],
      ];
      for (const pipeline of readers(lines)) {
        const {value} = parseInput(pipeline,method === "completed" ? "[]" : "[");
        assert.equal(value.ok,allowed.includes(wanted),`${mode} ${wanted} ${method}: ${value.error?.message}`);
        if (!value.ok) assert.equal(value.error?.kind,"rejected",value.error?.message);
      }
    }
  }
});

test("two reads of one unfinished value use the same binding", () => {
  for (const wanted of ["unitunit","newnew","unitnew"]) {
    for (const pipeline of readers([
      "%unit W = top","%rule top ^$p:pair close → {K,value:$p'value ++ $p'value}",
      '%rule pair "[" → {value:"unit"} | "[" → {value:"new"}',
      '%rule close "]"',"%rule text $w:_","%conditions $w.waiting-for(t,close)",
      `%rule t W<K>="${wanted}"`,
    ])) {
      const {value} = parseInput(pipeline,"[");
      assert.equal(value.ok,wanted !== "unitnew",value.error?.message);
    }
  }
});

test("proof of one lexical failure survives separate caller charts", () => {
  for (const alternate of ["W<K>","relay","V<K>"]) {
    for (const arms of [[0],[1],[0,1],[1,0]]) {
      const routes = ["W<K> broken",alternate + " b"];
      for (const pipeline of readers([
        ...failedProducer("b"), "%unit W = bad", "%unit V = relay", "%rule relay W<K>",
        '%rule broken "b" yy(A)',grow("yy"),
        "%rule text " + arms.map(index => routes[index]).concat('"a" "b"').join(" | "),
      ])) {
        for (const input of ["ab","ac","ab"]) {
          const {value,events} = parseInput(pipeline,input);
          if (input === "ac") {
            assert.equal(value.error?.kind,"rejected",value.error?.message);
            continue;
          }
          assert.match(value.error?.message ?? "",/unbounded-instantiation: zz/);
          assert.equal(events.some(event => event.refused),!arms.includes(1),value.error?.message);
        }
      }
    }
  }
});

test("a packed follower keeps its proved continuation in either order", () => {
  for (const call of ["bad","W<K>"]) for (const body of ["b","broken","b | broken","broken | b"]) {
    for (const pipeline of readers([
      ...failedProducer("b"),"%unit W = bad",`%rule n ${body}`,
      '%rule broken "b" yy(A)',grow("yy"),`%rule text ${call} n | "a" "b"`,
    ])) {
      const {value,events} = parseInput(pipeline,"ab");
      if (body !== "broken") assert.match(value.error?.message ?? "",/unbounded-instantiation: zz/);
      assert.equal(events.some(event => event.refused),body === "broken",value.error?.message);
    }
  }
});
