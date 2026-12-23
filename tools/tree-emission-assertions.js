import assert from "node:assert/strict";
import { matches, sameJson } from "../lib/js/test/shared.js";

function select(value, path) {
  for (const part of path ? path.slice(1).split("/") : []) {
    const key = part.replaceAll("~1", "/").replaceAll("~0", "~");
    if (value === null || typeof value !== "object" || !Object.hasOwn(value, key) ||
        (Array.isArray(value) && !/^(?:0|[1-9][0-9]*)$/u.test(key))) return { found: false };
    value = value[key];
  }
  return { found: true, value };
}

export function assertTreeEmissionValues(record, assertions = []) {
  for (const assertion of assertions) {
    const { found, value } = select(record, assertion.path);
    const memberMatches = shape => found && Array.isArray(value) && value.some(item => matches(shape, item));
    if (Object.hasOwn(assertion, "equals")) {
      assert.ok(found && sameJson(assertion.equals, value), `${assertion.path} must equal the expected JSON value`);
    } else if (Object.hasOwn(assertion, "matches")) {
      assert.ok(found && matches(assertion.matches, value), `${assertion.path} must match the expected JSON value`);
    } else if (Object.hasOwn(assertion, "contains")) {
      assert.ok(memberMatches(assertion.contains), `${assertion.path} must contain the expected member`);
    } else if (Object.hasOwn(assertion, "excludes")) {
      assert.ok(!memberMatches(assertion.excludes), `${assertion.path} must exclude the expected member`);
    } else {
      assert.equal(assertion.absent, true, `unknown assertion at ${assertion.path}`);
      assert.ok(!found, `${assertion.path} must be absent`);
    }
  }
}
