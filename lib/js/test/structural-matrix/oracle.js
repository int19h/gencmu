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

  function matches(pattern, node, ancestors = []) {
    if (!node || node.seal) return false;
    const visit = test => matches(test, node, ancestors);
    if (pattern.union) return pattern.union.some(visit);
    if (pattern.intersection) return pattern.intersection.every(visit);
    if (pattern.difference) return visit(pattern.difference[0]) && !visit(pattern.difference[1]);
    if (pattern.down) {
      return visit(pattern.down) || node.children.some(child => matches(pattern, child, [...ancestors, node]));
    }
    if (pattern.step) {
      if (!visit(pattern.right)) return false;
      const first = pattern.step === "child" ? Math.max(0, ancestors.length - 1) : 0;
      return ancestors.slice(first).some((parent, index) => matches(pattern.left, parent, ancestors.slice(0, first + index)));
    }
    if (pattern.name !== undefined && pattern.name !== node.name) return false;
    if (pattern.terminal !== undefined && pattern.terminal !== node.terminal) return false;
    if (pattern.requirements?.some(([key, positive]) => field(node, key, "has") !== positive)) return false;
    if (pattern.value !== undefined && field(node, "value", "value") !== pattern.value) return false;
    return !pattern.children || pattern.children.length === node.children.length &&
      pattern.children.every((child, index) => matches(child, node.children[index], [...ancestors, node]));
  }

  function subtract(node, mask, ancestors = []) {
    if (!node || matches(mask, node, ancestors)) return null;
    const visible = child => child && (child.seal || child.terminal !== undefined || child.children.length !== 0);
    return { ...node, children: node.children.filter(visible)
      .map(child => subtract(child, mask, [...ancestors, node])).filter(visible) };
  }

  return { reads, field, matches, subtract };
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

export function step(left, right, relation = "child") {
  return { step: relation, left, right };
}
