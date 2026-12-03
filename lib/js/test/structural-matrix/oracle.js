// The reference reads ordered fixture trees. It has no engine imports.
export function reference() {
  const reads = [];

  function field(node, key, question) {
    reads.push([node.name, key, question]);
    const entry = node.fields?.[key];
    if (question === "has") return entry !== undefined;
    if (question === "valued") return entry?.valued === true;
    if (entry?.fault) throw new Error(entry.fault);
    return entry?.value;
  }

  function matches(pattern, node) {
    if (!node || node.seal) return false;
    const visit = test => matches(test, node);
    if (pattern.union) return pattern.union.some(visit);
    if (pattern.intersection) return pattern.intersection.every(visit);
    if (pattern.difference) return visit(pattern.difference[0]) && !visit(pattern.difference[1]);
    if (pattern.down) {
      return visit(pattern.down) || node.children.some(child => matches(pattern, child));
    }
    if (pattern.name !== undefined && pattern.name !== node.name) return false;
    if (pattern.terminal !== undefined && pattern.terminal !== node.terminal) return false;
    if (pattern.requirements?.some(([key, positive]) => field(node, key, "has") !== positive)) return false;
    if (pattern.value !== undefined && field(node, "value", "value") !== pattern.value) return false;
    return !pattern.children || pattern.children.length === node.children.length &&
      pattern.children.every((child, index) => matches(child, node.children[index]));
  }

  return { reads, field, matches };
}

export function rule(name, children = [], fields = {}, span = [0, 1]) {
  return { name, children, fields, span };
}

export function leaf(terminal, span = [0, 1]) {
  return { ...rule(null, [], {}, span), terminal };
}

export function entry(value) {
  return { valued: value !== undefined, value };
}

export function atom(name, children) {
  return { name, children };
}
