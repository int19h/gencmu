import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Loader50} from "../src/format50/loader.js";

const rows = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/retained-openings.json", import.meta.url)));
const resources = new Map();
function resource(path) {
  if (!resources.has(path)) {
    const file = path.replace("unicode-names-reference.txt", "unicode-names.txt");
    try {
      resources.set(path, readFileSync(new URL("../" + file, import.meta.url), "utf8"));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      resources.set(path, undefined);
    }
  }
  return resources.get(path);
}

for (const row of rows) test(row.id + " binds its selected openings", () => {
  const path = "main.md";
  const text = ["```jbogenbau", "%stage main", "%ambiguity-resolution lazy", ...row.lines, "```"].join("\n");
  const source = new Loader50(name => name === path ? text : resource(name));
  const supplied = new Loader50(resource);
  supplied.supplyDom(path, JSON.stringify(source.documentDom(path, [], true)));
  for (const reader of [source, supplied]) {
    const pipeline = reader.pipeline(path);
    pipeline.stages[0].damageRoleAt = (bearer, request) => {
      const role = row.roles.find(role => role.owner === request.owner.production.lhs && role.position === request.position &&
        role.bearer === bearer.production.lhs);
      return role ? {strict: role.strict, exit: bearer.end} : null;
    };
    for (const normal of [false, true]) for (const warnings of [true, false]) for (const run of row.runs) {
      const features = [...(normal ? ["normal"] : []), ...(warnings ? ["ordinary", "bearer"] : [])];
      const withoutFeatures = [...(normal ? [] : ["normal"]), ...(warnings ? [] : ["ordinary", "bearer"])];
      const result = pipeline.parse(run.input, {features, withoutFeatures});
      assert.equal(result.ok, true, result.error?.message);
      const openings = result.stages[0].retainedOpenings;
      assert.deepEqual(openings.map(opening => opening.role.strict), run.targets);
      for (const {bearer, request, role} of openings) {
        assert.equal(role.exit, 1);
        let child = bearer;
        for (let at = request; at; at = at.parent) {
          assert.ok(at.edges.length);
          for (const {waiter, returned} of at.edges) {
            assert.equal(waiter.end, child.start);
            assert.equal(returned.end, child.end);
            assert.equal(waiter.production.rhs[waiter.dot].name, child.production.lhs);
            assert.ok(returned.edges.some(edge => edge.previous === waiter && edge.child === child.item));
          }
          child = at.owner;
        }
        assert.equal(child.production.lhs, "text");
      }
    }
  }
});

const returning = JSON.parse(readFileSync(new URL("../../../tests/tree-emission/retained-returns.json", import.meta.url)));
for (const row of returning) test(row.id, () => {
  const path = "main.md";
  const text = ["```jbogenbau", "%stage main", "%ambiguity-resolution lazy", ...row.lines, "```"].join("\n");
  const source = new Loader50(name => name === path ? text : resource(name));
  const supplied = new Loader50(resource);
  supplied.supplyDom(path, JSON.stringify(source.documentDom(path, [], true)));
  for (const reader of [source,supplied]) {
    const pipeline = reader.pipeline(path);
    pipeline.stages[0].damageRoleAt = (bearer, request) => {
      if (bearer.production.lhs !== "debris" || request.owner.production.lhs !== "slot") return null;
      return {strict:"need",exit:bearer.end,ordinary:{alternative:row.arm,position:0,gate:"normal"}};
    };
    for (const warnings of [true,false]) {
      const result = pipeline.parse(row.input, {
        features:warnings ? ["debris"] : [], withoutFeatures:warnings ? ["normal"] : ["normal","debris"],
      });
      assert.equal(result.ok, true, result.error?.message);
      assert.deepEqual(result.stages[0].trials.map(trial => trial.target),row.trials);
      assert.deepEqual(result.warnings.map(warning => warning.message), warnings ? [row.warning] : []);
      if (warnings && row.trials.length) assert.deepEqual(result.warnings[0].span,[1,2]);
    }
  }
});
