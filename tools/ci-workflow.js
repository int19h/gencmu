// Reads .github/workflows/ci.yml as the chains of steps that tools/ci.js
// runs. So the workflow is the only list of the CI steps. The reader knows
// only the forms that the workflow uses, and throws on any other one. Then a
// workflow that the local command cannot follow fails lib/js/test/ci.test.js.

/**
 * @typedef {{ name: string, run: string, directory: string, pipefail: boolean, env: Record<string, string> }} Step
 * @typedef {{ tool: string, version: string }} Toolchain
 * @typedef {{ name: string, job: string, toolchains: Toolchain[], steps: Step[] }} Chain
 */

// The actions that install a toolchain, each with the input that names its
// version, and the inputs that change nothing for the local command.
const SETUP_ACTIONS = {
  "actions/setup-node": { tool: "node", input: "node-version", ignored: [] },
  "actions/setup-python": { tool: "python", input: "python-version", ignored: [] },
  "actions/setup-go": { tool: "go", input: "go-version", ignored: ["cache"] },
  "dtolnay/rust-toolchain": { tool: "rust", input: "toolchain", ignored: ["components"] },
};

/**
 * One chain for each job of the workflow, or for each matrix value of a job.
 * @param {string} text
 * @returns {Chain[]}
 */
export function workflowChains(text) {
  const chains = [];
  const workflow = readYaml(text);
  knownKeys(workflow, ["name", "on", "permissions", "jobs"], "the workflow");
  for (const [job, description] of Object.entries(workflow.jobs)) {
    const where = `job ${job}`;
    knownKeys(description, ["name", "runs-on", "strategy", "defaults", "steps"], where);
    knownKeys(description.strategy, ["fail-fast", "matrix"], where);
    knownKeys(description.defaults, ["run"], where);
    knownKeys(description.defaults?.run, ["working-directory"], where);
    noExpression({ ...description, name: "", steps: [] }, where);
    for (const matrix of matrixValues(description.strategy?.matrix, job)) {
      chains.push(chain(job, description, matrix));
    }
  }
  return chains;
}

function chain(job, description, matrix) {
  const name = [job, ...Object.values(matrix)].join("-");
  const toolchains = [];
  const steps = [];
  for (const step of description.steps) {
    const where = `${name}, step ${step.name ?? step.uses}`;
    knownKeys(step, step.uses ? ["name", "if", "uses", "with"] : ["name", "if", "working-directory", "shell", "env", "run"], where);
    noExpression({ ...step, with: {}, run: "" }, where);
    if (step.if && !holds(step.if, matrix, where)) continue;
    if (step.uses) {
      const action = step.uses.split("@")[0];
      if (action === "actions/checkout") {
        knownKeys(step.with, [], where);
        continue;
      }
      const setup = SETUP_ACTIONS[action];
      if (!setup) throw new Error(`${where}: unknown action ${action}`);
      knownKeys(step.with, [setup.input, ...setup.ignored], where);
      toolchains.push({ tool: setup.tool, version: fill(step.with[setup.input], matrix, where) });
      continue;
    }
    if (!step.name || !step.run) throw new Error(`${where}: a step needs a name and a command`);
    if (step.shell && step.shell !== "bash") throw new Error(`${where}: unknown shell ${step.shell}`);
    steps.push({
      name: step.name,
      run: fill(step.run, matrix, where),
      directory: step["working-directory"] ?? description.defaults?.run["working-directory"] ?? ".",
      // GitHub adds pipefail only when the step names bash.
      pipefail: step.shell === "bash",
      env: step.env ?? {},
    });
  }
  return { name, job, toolchains, steps };
}

function matrixValues(matrix, job) {
  if (!matrix) return [{}];
  const [[key, values], ...others] = Object.entries(matrix);
  if (others.length || !Array.isArray(values) || values.some((value) => typeof value !== "string")) throw new Error(`job ${job}: the matrix needs exactly one list of plain values`);
  return values.map((value) => ({ [key]: value }));
}

function holds(condition, matrix, where) {
  const match = /^matrix\.(\w+) == '([^']*)'$/.exec(condition);
  if (!match) throw new Error(`${where}: unknown condition ${condition}`);
  return matrix[match[1]] === match[2];
}

function fill(text, matrix, where) {
  return text.replace(/\$\{\{(.*?)\}\}/g, (_, expression) => {
    const key = /^ matrix\.(\w+) $/.exec(expression)?.[1];
    if (!key || !(key in matrix)) throw new Error(`${where}: unknown expression ${expression}`);
    return matrix[key];
  });
}

function knownKeys(object, known, where) {
  for (const key of Object.keys(object ?? {})) {
    if (!known.includes(key)) throw new Error(`${where}: unknown key ${key}`);
  }
}

// Only a command and the version of a toolchain can hold an expression.
function noExpression(object, where) {
  if (JSON.stringify(object).includes("${{")) throw new Error(`${where}: an expression in an unknown place`);
}

/**
 * Reads block mappings, block lists, `[a, b]` lists, `|` texts and one-line
 * scalars. Every scalar is a string.
 * @param {string} text
 */
export function readYaml(text) {
  const lines = text.split("\n");
  let at = 0;

  const fail = () => { throw new Error(`line ${at + 1}: unknown YAML form: ${lines[at]}`); };
  const indentOf = (line) => line.length - line.trimStart().length;

  // The indentation of the next line with content, or -1 at the end.
  function next() {
    while (at < lines.length && /^\s*(#|$)/.test(lines[at])) at++;
    return at < lines.length ? indentOf(lines[at]) : -1;
  }

  // The mapping or list that starts at the next line, if it is indented enough.
  function block(minimum) {
    const indent = next();
    if (indent < minimum) return null;
    return lines[at].startsWith("- ", indent) ? list(indent) : mapping(indent);
  }

  function list(indent) {
    const items = [];
    while (next() === indent && lines[at].startsWith("- ", indent)) {
      // The item is a mapping whose first key stands after the dash.
      lines[at] = lines[at].replace("- ", "  ");
      items.push(mapping(indentOf(lines[at])));
    }
    if (next() > indent) fail();
    return items;
  }

  function mapping(indent) {
    const result = {};
    while (next() === indent && !lines[at].startsWith("- ", indent)) {
      const match = /^\s*([\w-]+):(?: +(.*))?$/.exec(lines[at]);
      if (!match || match[1] in result) fail();
      const [, key, rest = ""] = match;
      if (rest === "|") {
        at++;
        result[key] = literal(indent);
      } else if (rest === "" || rest.startsWith("#")) {
        at++;
        // A list can stand at the indentation of its key.
        result[key] = next() === indent && lines[at].startsWith("- ", indent) ? list(indent) : block(indent + 1);
      } else {
        result[key] = scalar(rest);
        at++;
      }
    }
    if (next() > indent) fail();
    return result;
  }

  function literal(parent) {
    const start = at;
    while (at < lines.length && (lines[at].trim() === "" || indentOf(lines[at]) > parent)) at++;
    const indent = indentOf(lines[start]);
    return lines.slice(start, at).map((line) => line.slice(indent)).join("\n").trimEnd() + "\n";
  }

  function scalar(source) {
    if (source.startsWith("'")) return /^'((?:[^']|'')*)'$/.exec(source)?.[1].replaceAll("''", "'") ?? fail();
    if (source.startsWith('"')) return /^"([^"\\]*)"$/.exec(source)?.[1] ?? fail();
    if (source.startsWith("[")) return /^\[([^[\]]*)\]$/.exec(source)?.[1].split(",").map((item) => scalar(item.trim())) ?? fail();
    if (/^[>|{}&*!%@`]/.test(source)) fail();
    return source.replace(/ +#.*$/, "");
  }

  const result = block(0);
  if (next() !== -1) fail();
  return result;
}
