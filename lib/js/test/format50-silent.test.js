import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Loader50 } from "../src/format50/loader.js";
import { decodeResult50, resultRecord } from "../src/format50/result.js";

/** @param {string} name */
function bundled(name) {
  const relative = name === "data/unicode/unicode-names-reference.txt" ? "data/unicode/unicode-names.txt" : name;
  try {
    return readFileSync(new URL(`../${relative}`, import.meta.url), "utf8");
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code !== "ENOENT") throw error;
  }
}

/** @param {string[]} lines @param {string} [input] */
function readings(lines, input = "a") {
  const path = "p.md";
  const source = ["```jbogenbau", "%stage main", ...lines, "```", ""].join("\n");
  const cold = new Loader50(name => name === path ? source : bundled(name));
  const dom = cold.documentDom(path, [], true);
  const supplied = new Loader50(bundled);
  supplied.supplyDom(path, JSON.stringify(dom));
  const pipeline = cold.pipeline(path);
  const record = resultRecord(pipeline.parse(input));
  const decoded = decodeResult50(JSON.stringify(record));
  assert.deepEqual(decoded, record);
  assert.deepEqual(resultRecord(pipeline.parse(input)), record);
  assert.deepEqual(resultRecord(supplied.pipeline(path).parse(input)), record);
  return decoded;
}

/** @param {any} reading @returns {string[]} */
const rules = reading => reading.nodes.filter((/** @type {any} */ node) => node.rule).map((/** @type {any} */ node) => node.rule);

/** @param {any} record @param {string[] | null} expected */
function unique(record, expected) {
  const stage = record.stages[0];
  if (expected === null) {
    assert.equal(record.error.kind, "rejected");
    assert.equal(record.tree, null);
    assert.equal(stage.root, undefined);
    assert.equal(stage.readings, undefined);
  } else {
    assert.equal(stage.verdict, "unique");
    assert.deepEqual(record.tree, [0, 0, 0]);
    assert.equal(stage.root, 0);
    assert.deepEqual(rules(stage), expected);
  }
}

/** @param {any} record @param {string[][]} expected */
function tie(record, expected) {
  const stage = record.stages[0];
  assert.equal(stage.verdict, "tie");
  assert.equal(record.tree, null);
  assert.equal(stage.root, undefined);
  assert.deepEqual(record.error.readings, [[0, 1, 0], [0, 2, 0]]);
  assert.deepEqual(stage.readings.map((/** @type {any} */ reading) => reading.root), [0, 0]);
  assert.deepEqual(stage.readings.map(rules).sort(), expected.sort());
}

/** @param {string} body @param {string} property @param {string} [goal] @param {string} [order] */
const grammar = (body, property, goal, order = "lazy") => [
  `%ambiguity-resolution ${order}`,
  "%rule text $x:outer",
  ...(goal ? [`%conditions ($x ≅ #(⋮ ${goal}))`] : []),
  `%rule outer ${body}`,
  ...(property ? [property] : []),
  '%rule one "a"', '%rule two "a"', '%rule three "a"',
];

test("silent return support follows the caller's condition", () => {
  for (const [body, available] of [
    ["one | two", ["one", "two"]],
    ["one", ["one"]],
    ["two", ["two"]],
  ]) {
    for (const property of ["%silent", "", "%erased"]) {
      for (const goal of ["one", "two"]) {
        const expected = property !== "%erased" && available.includes(goal) ? ["text", "outer", goal] : null;
        unique(readings(grammar(String(body), property, "·" + goal)), expected);
      }
    }
  }
  const both = [["text", "outer", "one"], ["text", "outer", "two"]];
  for (const property of ["%silent", ""]) {
    tie(readings(grammar("one | two", property)), both);
    tie(readings(grammar("one | two", property, "(·one ∪ ·two)")), both);
  }
  const erased = readings(grammar("one | two", "%erased"));
  assert.equal(erased.stages[0].verdict, "unique");
  assert.equal(erased.stages[0].nodes.find((/** @type {any} */ node) => node.id === 0).rule, "text");
});

test("silent returns retain all three observable winners", () => {
  for (const body of ["one | two | three", "three | two | one"]) {
    for (const goal of ["one", "two", "three"]) {
      unique(readings(grammar(body, "%silent", "·" + goal)), ["text", "outer", goal]);
    }
  }
});

test("silent return multiplicity uses only its surviving proofs", () => {
  for (const body of ["one | two", "two | one"]) {
    for (const children of ["p | q", "q | p"]) {
      const lines = grammar(body, "%silent", "·two").filter(line => !line.startsWith("%rule two "));
      lines.push(`%rule two ${children}`, '%rule p "a"', '%rule q "a"');
      const record = readings(lines);
      tie(record, [["text", "outer", "two", "p"], ["text", "outer", "two", "q"]]);
      const bad = structuredClone(record);
      bad.stages[0].readings[1].root = 99;
      assert.throws(() => decodeResult50(JSON.stringify(bad)), /no node with local ID 99 for a reading root/);
    }
  }
});

test("silent calls rank before delivery and leave the stage order to prefer another route", () => {
  const order = "fewest #·two, lazy";
  unique(readings(grammar("one | two", "%silent", "·two", order)), null);
  unique(readings(grammar("one | two", "", "·two", order)), ["text", "outer", "two"]);
  const lines = grammar("one | two", "%silent", undefined, "fewest #·outer, lazy");
  lines[1] = "%rule text outer | plain";
  lines.push('%rule plain "a"');
  const record = readings(lines);
  assert.equal(record.stages[0].verdict, "resolved");
  assert.deepEqual(rules(record.stages[0]), ["text", "plain"]);
});

test("silent returns keep products of equal visible actions packed", () => {
  const record = readings([
    "%ambiguity-resolution lazy",
    "%rule text outer",
    "%rule outer {one | two}",
    "%silent",
    '%rule one "a"', '%rule two "a"',
  ], "a".repeat(18));
  const stage = record.stages[0];
  assert.equal(stage.verdict, "tie");
  assert.equal(stage.readings.length, 2);
  for (const reading of stage.readings) assert.equal(rules(reading).length, 20);
});

test("a silent extension retains children in a mixed family", () => {
  unique(readings([
    "%ambiguity-resolution lazy",
    "%rule atom(@Letter) @Letter", "%erased",
    '%rule ia atom("a")',
    '%rule ib atom("b")',
    '%extend-rule atom("b") "b"', "%silent",
    '%rule text $x:atom("b")',
    '%conditions ($x ≅ #·atom⁅ "b" ⁆)',
  ], "b"), ["text", 'atom("b")']);
});

test("silent winners return to each compatible waiter", () => {
  const lines = grammar("one | two", "%silent");
  lines[1] = "%rule text left | right";
  lines.push("%rule left $x:outer", "%conditions ($x ≅ #(⋮ ·one))",
    "%rule right $x:outer", "%conditions ($x ≅ #(⋮ ·two))");
  tie(readings(lines), [["text", "left", "outer", "one"], ["text", "right", "outer", "two"]]);
});

test("silent local error measures and enclosing key steps use their own boundaries", () => {
  const local = grammar("one | two", "%silent");
  local.splice(local.indexOf('%rule one "a"') + 1, 0, '%error "hidden"');
  const chosen = readings(local);
  assert.equal(chosen.stages[0].verdict, "unique");
  assert.deepEqual(rules(chosen.stages[0]), ["text", "outer", "two"]);
  assert.equal(chosen.error, null);

  for (const property of ["%erased", "%silent"]) {
    const lines = grammar("one", property, undefined, "fewest #·outer, lazy");
    lines[1] = "%rule text outer | plain";
    lines.push('%rule plain "a"');
    const record = readings(lines);
    if (property === "%silent") {
      assert.equal(record.stages[0].verdict, "resolved");
      assert.deepEqual(rules(record.stages[0]), ["text", "plain"]);
    } else tie(record, [["text", "outer", "one"], ["text", "plain"]]);
  }
});

test("silent queries rank at nonzero chart positions", () => {
  for (const [mode,consumer] of [[".parse","%conditions"], [".without-elision.parse","%conditions"], [".parse","%emit"]]) {
    const query = "$x" + mode + "(silent-target)";
    const record = readings([
      "%ambiguity-resolution lazy", "%const $OUTPUTS {Seen}",
      '%rule text "b" "b" $x:piece',
      consumer + (consumer === "%emit" ? ' (' + query + ')? ${Seen,value: image:"ok"}' : " " + query),
      '%rule piece "a"', "%rule silent-target piece", "%silent", "%rule unused (piece ≻ piece)",
    ], "bba");
    unique(record, ["text", "piece"]);
    assert.equal(record.stages[0].output.length, consumer === "%emit" ? 1 : 0);
  }
});

test("silent reconstruction keeps both lean competitors and honors projected keys", () => {
  for (const lean of ["lazy","greedy"]) {
    for (const key of ["","fewest #·left, "]) {
      const record = readings([
        "%ambiguity-resolution " + key + lean, "%elision-only",
        "%rule text shell", '%rule shell left "c" | "a" right', "%silent",
        '%rule left "a" "b"', '%rule right "b" "c"',
      ], "abc");
      if (key) {
        assert.equal(record.error,null);
        assert.deepEqual(rules(record.stages[0]),["text","shell","right"]);
      } else {
        assert.equal(record.error.reason,"elision-only");
        assert.deepEqual(record.stages[0].readings.map(rules).sort(),[
          ["text","shell","left"],["text","shell","right"],
        ]);
      }
    }
  }
});

test("silent reconstruction distinguishes raw witness membership from local ranking", () => {
  for (const key of ["most #·right","fewest #·T"]) {
    const record = readings([
      "%ambiguity-resolution " + key + ", lazy", "%elision-only",
      "%rule text shell", "%rule shell left | right", "%silent",
      '%rule left "a" [+T]', '%rule right "a" T',
    ]);
    assert.equal(record.error.reason,"elision-only");
    assert.deepEqual(record.stages[0].readings.map(rules),[
      ["text","shell","left"],["text","shell","right"],
    ]);
  }
});

test("silent preference evidence follows the surviving return through admission", () => {
  for (const use of ["none","unused","caller","callee"]) {
    for (const erased of [false,true]) {
      const lines = [
        "%ambiguity-resolution fewest #·bad, lazy",
        "%rule text " + (erased ? "box" : use === "caller" ? "(shell ≻ other)" : "shell"),
        "%rule shell " + (use === "callee" ? "(bad ≻ other) | good" : "bad | good"),
        "%silent", '%rule bad "a"', '%rule good "a"', '%rule other "a"',
      ];
      if (erased) lines.push("%rule box " + (use === "caller" ? "(shell ≻ other)" : "shell"),"%erased");
      if (use === "unused") lines.push("%rule unused (bad ≻ other)");
      const record = readings(lines);
      assert.equal(record.stages[0].verdict, erased ? "unique" : "resolved");
      assert.ok(rules(record.stages[0]).includes("good"));
    }
  }
});

test("silent returns share tied visible close continuations", () => {
  const record = readings([
    "%ambiguity-resolution lazy",
    "%rule text shell", "%rule shell {red | blue}", "%silent",
    '%rule red "a" "b"', '%rule blue "a" "b"',
  ], "ab".repeat(16));
  assert.equal(record.stages[0].verdict,"tie");
  assert.equal(record.stages[0].readings.length,2);
  const [first,second] = record.stages[0].readings.map(rules);
  assert.notDeepEqual(first,second);
});

test("a bare child list reads the anonymous root of a captured splice", () => {
  for (const exact of ["·",""]) for (const property of ["%erased","%silent",""]) {
    const list = property === "%erased" ? "⁅⁆" : "⁅ _ ⁆";
    for (const consumer of ["%conditions","%emit"]) {
      const predicate = "$x ≅ #" + exact + list;
      const record = readings([
        "%ambiguity-resolution lazy","%const $OUTPUTS {Seen}","%rule text $x:*e",
        consumer + (consumer === "%emit" ? ' (' + predicate + ')? ε{Seen,value:"ok",image:"I"}' : " " + predicate),
        '%rule e "a"',...(property ? [property] : []),
      ]);
      assert.equal(record.error,null);
      assert.equal(record.stages[0].output.length,consumer === "%emit" ? 1 : 0);
    }
  }
});

test("a key step tests the visible children of a silent root once", () => {
  const lines = [
    "%ambiguity-resolution fewest #·shell⁅ ·child ⁆",
    "%rule text shell | plain", "%rule shell child", "%silent",
    '%rule child "a"', '%rule plain "a"',
  ];
  const matched = readings(lines);
  assert.equal(matched.stages[0].verdict,"resolved");
  assert.deepEqual(rules(matched.stages[0]),["text","plain"]);

  const unmatched = readings(lines.map(line => line.replace("⁅ ·child ⁆", "⁅ ·plain ⁆")));
  tie(unmatched,[["text","shell","child"],["text","plain"]]);

  const ordinary = readings(lines.filter(line => line !== "%silent"));
  assert.equal(ordinary.error.kind,"grammar");
  assert.match(ordinary.error.message,/a key step needs an exact local pattern/);
});

test("recursive silent calls settle their finite returns in ancestor context", () => {
  for (const [leaf,reverse] of [['"a"',false],['ε',true]]) {
    const calls = reverse ? ["link | side","cap | side"] : ["side | link","side | cap"];
    for (const both of [false,true]) {
      const record = readings([
        "%ambiguity-resolution " + (both ? "fewest #·text" : "lazy"),
        "%rule text cap" + (leaf === "ε" ? ' "a"' : ""),
        "%rule cap " + calls[0], "%silent", "%rule link " + calls[1],
        ...(both ? ["%silent"] : []), "%rule side " + leaf,
      ]);
      tie(record,[["text","cap","side"],["text","cap","link","side"]]);
    }
  }
  for (const filter of ["Side","Link"]) {
    const record = readings([
      "%ambiguity-resolution most #·link, lazy", "%rule text cap<" + filter + ">",
      "%rule cap side → {Side} | link → {Link}", "%silent",
      "%rule link side | cap", "%silent", '%rule side "a"',
    ]);
    if (filter === "Side") unique(record,null);
    else {
      assert.equal(record.error,null);
      assert.deepEqual(rules(record.stages[0]),["text","cap","link","side"]);
    }
  }
});

test("a consuming prefix resets the context of a recursive silent call", () => {
  const lines = [
    "%ambiguity-resolution lazy", "%rule text cap", "%rule cap prefix cap | side", "%silent",
    '%rule prefix ε | "a"', '%rule side "b"',
  ];
  unique(readings(lines,"b"),["text","cap","side"]);
  unique(readings(lines,"aab"),["text","cap","prefix","cap","prefix","cap","side"]);
});

test("silent ranking compares unused offers and actual right callers", () => {
  const start = ["%ambiguity-resolution fewest #·bad, lazy",
    "%rule s bad → {Lose} | good → {Win}", "%silent",
    '%rule bad "a"', '%rule b "b"', '%rule c "b"'];
  const plain = [...start, '%rule good "a"', '%rule spare "z"', '%conditions $.followed-by(good)'];
  const chosen = readings([...plain,"%rule text s b"],"ab");
  assert.equal(chosen.stages[0].verdict,"resolved");
  assert.deepEqual(rules(chosen.stages[0]),["text","s","good","b"]);
  unique(readings([...plain,"%rule text s<Lose> b"],"ab"),null);
  const guarded = [...start,'%rule good "a"',"%conditions $.followed-by(b)",
    '%rule text s<Lose> b "!" | s<Lose> c "?"'];
  unique(readings(guarded,"ab!"),null);
  unique(readings(guarded,"ab?"),["text","s","bad","c"]);
});

test("silent ranking qualifies outside obligations on both edges", () => {
  const start = ["%ambiguity-resolution fewest #·bad, lazy",
    "%rule text left outer right", "%rule outer s<Lose>", "%silent",
    "%rule s bad → {Lose} | good → {Win}", "%silent",
    '%rule bad "a"', '%rule good "a"'];
  const left = ['%rule left "l"',"%conditions $.followed-by(bad)",'%rule right "r"'];
  const right = ['%rule left "l"','%rule right "r"',"%conditions $.preceded-by(bad)"];
  for (const outside of [left,right]) {
    unique(readings([...start,...outside],"lar"),["text","left","outer","s","bad","right"]);
    unique(readings([...start,...outside.map(line => line.replace("(bad)","(good)"))],"lar"),null);
  }
});

test("a silent empty return keeps its right obligation until the caller reads", () => {
  const grammar = ["%ambiguity-resolution fewest #·bad, lazy",
    "%rule s bad → {Lose} | good → {Win}", "%silent",
    "%rule bad ε", "%rule good ε", "%conditions $.followed-by(b)",
    '%rule b "b"', '%rule c "b"'];
  tie(readings([...grammar,"%rule text s b"],"b"),[["text","s","bad","b"],["text","s","good","b"]]);
  unique(readings([...grammar,"%rule text s c"],"b"),["text","s","bad","c"]);
  unique(readings([...grammar,"%rule text s<Win> c"],"b"),null);
});

test("a fault after a silent return waits for the return's boundary", () => {
  const definitions = ["%ambiguity-resolution fewest #·loser, lazy",
    "%rule s loser → {Lose} | winner → {Win}", "%silent",
    '%rule loser "a"', '%rule winner "a"', "%conditions $.followed-by(b)",
    "%rule boom(@P) ε", "%conditions @P.present", '%rule b "b"', '%rule c "b"'];
  const text = next => '%rule text s<Lose> boom(= "bad".split("")) '+next+' | "a" "b"';
  unique(readings([...definitions,text("b")],"ab"),["text"]);
  const failure = readings([...definitions,text("c")],"ab");
  assert.equal(failure.error.kind,"grammar");
  assert.match(failure.error.message,/split has an empty delimiter/);
});

test("silent ranked admission ignores boundary observers outside the caller", () => {
  for (const method of ["followed-by","preceded-by"]) {
    for (const caller of ["direct","wrapper","separate branch"]) {
      const body = "p (s<Win> ≻ fallback) d";
      const record = readings([
        "%ambiguity-resolution fewest #·bad, fewest #·s, lazy",
        "%rule text " + (caller === "wrapper" ? "wrap" : caller === "separate branch" ? body + ' | "x" spare' : body),
        ...(caller === "wrapper" ? ["%rule wrap " + body] : []),
        "%rule s bad → {Lose} | good → {Win}", "%silent",
        '%rule bad "a"', '%rule good "a"', '%rule fallback "a"',
        '%rule p "p"', '%rule d "d"', '%rule spare "z"', "%conditions $." + method + "(bad)",
      ],"pad");
      assert.equal(record.error,null);
      assert.deepEqual(rules(record.stages[0]),[
        "text", ...(caller === "wrapper" ? ["wrap"] : []), "p","s","good","d",
      ]);
    }
  }
});

test("unused observers do not multiply a silent call's compatibility states", () => {
  const names = Array.from({length:17},(_,index) => "loser-" + String.fromCharCode(97+index));
  const definitions = [
    "%ambiguity-resolution fewest #·bad, lazy",
    "%rule s bad | good", "%silent", '%rule good "a"',
    "%rule bad " + names.join(" | "),
    "%rule spare " + names.map(name => "observe-" + name).join(" | "),
    ...names.flatMap(name => [
      '%rule ' + name + ' "a"', '%rule observe-' + name + ' "z"', '%conditions $.preceded-by(' + name + ')',
    ]),
  ];
  for (const text of ['%rule text s | "z" spare', '%rule text s [spare]']) {
    const record = readings([text,...definitions]);
    assert.equal(record.stages[0].verdict,"resolved");
    assert.deepEqual(rules(record.stages[0]),["text","s","good"]);
  }
});

test("an empty neighbor can still qualify a silent return at a closed edge", () => {
  for (const right of [false,true]) {
    const record = readings([
      "%ambiguity-resolution fewest #·bad, lazy",
      "%rule text " + (right ? "s<Lose> observer" : "observer s<Lose>"),
      "%rule s bad → {Lose} | good → {Win}", "%silent",
      '%rule bad "a"', '%rule good "a"', "%rule observer ε",
      "%conditions $." + (right ? "preceded-by" : "followed-by") + "(bad)",
    ]);
    unique(record,right ? ["text","s","bad","observer"] : ["text","observer","s","bad"]);
  }
});

test("recursive silent demand names keep observers of the underlying call", () => {
  const record = readings([
    "%ambiguity-resolution fewest #·bad, lazy",
    "%rule text link observer", "%rule link s<Lose>",
    "%rule s link | bad → {Lose} | good → {Win}", "%silent",
    '%rule bad "a"', '%rule good "a"', "%rule observer ε",
    "%conditions $.preceded-by(bad)",
  ]);
  unique(record,["text","link","s","bad","observer"]);
});
