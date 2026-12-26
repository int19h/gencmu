#!/usr/bin/env node
// Runs the steps of .github/workflows/ci.yml on this machine:
//
//   node tools/ci.js [options]
//
// Each job of the workflow is a chain, with one chain for each toolchain
// version or browser. Chains run in parallel, and the steps of a chain run in
// order. After a step fails, the rest of its chain does not run. The other
// chains continue, and the command exits with 1.
//
// A chain whose toolchain is not installed is skipped. The summary shows it,
// and it never counts as passed.
//
// The output folder holds one folder per chain, with the `logs/` of its
// steps, its `tmp/` files and its Cargo `target/`. A new run keeps only
// `target/`. The folder also holds `summary.txt`. The command needs bash, so
// on Windows it needs WSL.
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { workflowChains } from "./ci-workflow.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

const USAGE = `Usage: node tools/ci.js [options]

  --jobs N            run at most N chains at once
  --threads N         limit each worker pool of a chain to N workers
  --threads CHAIN=N   the same for one chain or job (can repeat)
  --only NAMES        run only these chains or jobs, as in rust,go-stable (can repeat)
  --skip-step NAME    leave out the steps with this name (can repeat)
  --out FOLDER        write the logs and build files here (default: .ci)
  --list              show the chains, their toolchains and steps, and run nothing
  --help              show this text
`;

// The jobs that take longest start first, so that none of them runs alone at the end.
const LONGEST_FIRST = ["javascript", "python", "corpus", "rust", "go", "extra"];

// The programs that a step takes from the hosted runner, not from a setup action.
export const STEP_PROGRAMS = {
  "Open the Pages files over HTTP": "python3",
  "Concurrent parses under the race detector": "cc",
};

// Each variable limits the worker pool of one tool that the steps run. The
// JavaScript suite can run its corpus pool beside its other test files, so
// it can pass the limit for a time.
const THREAD_VARIABLES = [
  "CARGO_BUILD_JOBS", "RUST_TEST_THREADS", "GOMAXPROCS", "PYTEST_XDIST_AUTO_NUM_WORKERS",
  "GENCMU_TEST_CONCURRENCY", "GENCMU_CORPUS_WORKERS",
];

// The JavaScript jobs share lib/js/node_modules, so this command runs once.
export const SHARED_COMMAND = "npm ci";

/**
 * @typedef {import("./ci-workflow.js").Chain} Chain
 * @typedef {import("./ci-workflow.js").Step} Step
 * @typedef {"passed" | "failed" | "skipped" | "not run" | "stopped"} Outcome
 * @typedef {{ chain: string, step: string, outcome: Outcome, seconds: number, note: string }} Result
 * @typedef {{ label?: string, env?: Record<string, string>, path?: string[], python?: string, missing?: string }} Found
 */

/** The output of a program, or null if it is missing or fails. */
function output(program, args, env) {
  try {
    return execFileSync(program, args, { env, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return null;
  }
}

const isVersion = (found, wanted) => found === wanted || found.startsWith(`${wanted}.`);

/**
 * Finds an installed toolchain, and never installs one. `stable` means the
 * version that this machine uses by default.
 * @type {Record<string, (version: string, env: Record<string, string>) => Found>}
 */
const finders = {
  node(version, env) {
    const found = process.versions.node;
    if (Number(found.split(".")[0]) < Number(version)) return { missing: `Node ${version} (this is ${found})` };
    if (output("npm", ["--version"], env) === null) return { missing: "npm" };
    return { label: `Node ${found}`, path: [path.dirname(process.execPath)] };
  },

  python(version, env) {
    for (const program of [`python${version}`, "python3", "python"]) {
      const found = output(program, ["-c", "import platform, sys; print(platform.python_version(), sys.executable)"], env);
      if (found && isVersion(found.split(" ")[0], version)) {
        return { label: `Python ${found.split(" ")[0]}`, python: found.slice(found.indexOf(" ") + 1) };
      }
    }
    return { missing: `Python ${version}` };
  },

  go(version, env) {
    // The folders that `go` and golang.org/dl put other versions in.
    const cache = path.join(output("go", ["env", "GOMODCACHE"], env) ?? "", "golang.org");
    const sdk = path.join(os.homedir(), "sdk");
    const folders = version === "stable" ? [] : [cache, sdk].flatMap((folder) =>
      fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => name.includes("go1.")).map((name) => path.join(folder, name, "bin")) : []);
    for (const folder of ["", ...folders]) {
      const local = { ...env, GOTOOLCHAIN: "local" };
      const found = output(path.join(folder, "go"), ["env", "GOVERSION"], local)?.replace(/^go/, "");
      if (found && (version === "stable" || isVersion(found, version))) {
        return { label: `Go ${found}`, env: { GOTOOLCHAIN: "local" }, path: folder ? [folder] : [] };
      }
    }
    return { missing: `Go ${version}` };
  },

  rust(version, env) {
    const installed = output("rustup", ["toolchain", "list"], env);
    const name = installed?.split("\n").map((line) => line.split(" ")[0])
      .find((toolchain) => toolchain.startsWith(`${version}-`) || toolchain.startsWith(`${version}.`));
    if (installed !== null && !name) return { missing: `Rust ${version}` };
    const own = name ? { RUSTUP_TOOLCHAIN: name } : {};
    const found = output("cargo", ["--version"], { ...env, ...own })?.split(" ")[1];
    if (!found || (version !== "stable" && !isVersion(found, version))) return { missing: `Rust ${version}` };
    for (const component of ["clippy", "fmt"]) {
      if (output("cargo", [component, "--version"], { ...env, ...own }) === null) return { missing: `cargo ${component} for Rust ${version}` };
    }
    return { label: `Rust ${found}`, env: own };
  },
};

/** All the toolchains of a chain as one, or the first that is missing. */
export function findToolchains(chain, env) {
  const all = { label: "", env: {}, path: [], python: undefined };
  for (const { tool, version } of chain.toolchains) {
    const found = finders[tool](version, env);
    if (found.missing) return found;
    all.label += `${all.label && ", "}${found.label}`;
    Object.assign(all.env, found.env);
    all.path = all.path.concat(found.path ?? []);
    all.python ??= found.python;
  }
  return all;
}

/**
 * The chains that `only` names, each by its own name or by its job.
 * @param {Chain[]} chains
 * @param {string[]} only
 */
export function selectChains(chains, only) {
  for (const name of only) requireChain(chains, name);
  const place = (chain) => (LONGEST_FIRST.indexOf(chain.job) + 1) || LONGEST_FIRST.length + 1;
  return chains
    .filter((chain) => !only.length || only.includes(chain.name) || only.includes(chain.job))
    .sort((a, b) => place(a) - place(b));
}

function requireChain(chains, name) {
  if (!chains.some((chain) => chain.name === name || chain.job === name)) {
    throw new Error(`no chain or job is named ${name}. The chains are ${chains.map((chain) => chain.name).join(", ")}`);
  }
}

/** The caller's environment without the project's own switches, which can narrow or rewrite tests. */
export function stepEnvironment(env) {
  return Object.fromEntries(Object.entries(env).filter(([name]) => !name.startsWith("GENCMU_")));
}

/** The thread variables of a step: the smallest of the cap, the workflow's value and the caller's. */
export function threadLimits(threads, step, env) {
  return Object.fromEntries(THREAD_VARIABLES.map((name) => {
    const smallest = [step.env[name], env[name]].filter(Boolean).map(Number).reduce((a, b) => Math.min(a, b), threads);
    return [name, String(smallest)];
  }));
}

/** Sends a signal to a process group. False means that the group is gone. */
function signalGroup(id, signal) {
  try {
    process.kill(-id, signal);
    return true;
  } catch {
    return false;
  }
}

/**
 * Runs chains in parallel. No step starts before the caller's current turn
 * ends, so the caller can first connect stop() to the signals.
 * @param {Chain[]} chains
 * @param {{
 *   jobs: number,
 *   threads: (chain: Chain) => number,
 *   out: string,
 *   root: string,
 *   env: Record<string, string>,
 *   skipSteps?: string[],
 *   report?: (result: Result) => void,
 * }} options
 * @returns {{ done: Promise<Result[]>, stop: () => Promise<void> }} the
 *   results in the order of the chains, and a function that ends every child process
 */
export function runChains(chains, { jobs, threads, out, root, env, skipSteps = [], report = () => {} }) {
  const running = new Set();
  /** @type {Map<string, { chain: string, result: ReturnType<typeof runStep> }>} */
  const shared = new Map();
  let stopping = false;

  /** @returns {Promise<Pick<Result, "outcome" | "seconds" | "note">>} */
  function runStep(chain, step, log, stepEnv) {
    return new Promise((resolve) => {
      const start = performance.now();
      const file = fs.openSync(log, "w");
      fs.writeSync(file, `# ${chain.name}: ${step.name}\n# in ${step.directory}\n${step.run.trimEnd()}\n\n`);
      const flags = step.pipefail ? ["--noprofile", "--norc", "-eo", "pipefail"] : ["-e"];
      // Its own process group lets stop() reach everything that the step starts.
      const child = spawn("bash", [...flags, "-c", step.run], {
        cwd: path.join(root, step.directory), env: stepEnv, stdio: ["ignore", file, file], detached: true,
      });
      fs.closeSync(file);
      running.add(child.pid);
      const finish = (passed) => {
        running.delete(child.pid);
        const outcome = passed ? "passed" : stopping ? "stopped" : "failed";
        resolve({ outcome, seconds: (performance.now() - start) / 1000, note: passed ? "" : log });
      };
      child.on("error", (error) => {
        fs.appendFileSync(log, `${error}\n`);
        finish(false);
      });
      child.on("exit", (code) => finish(code === 0));
    });
  }

  // Lets the event loop deliver a signal that arrived during synchronous work.
  const turn = () => new Promise((resolve) => setImmediate(resolve));

  async function runChain(chain) {
    /** @type {Result[]} */
    const results = [];
    const add = (step, result) => {
      results.push({ chain: chain.name, step: step.name, ...result });
      report(results.at(-1));
    };
    const without = (outcome, note) => ({ outcome, seconds: 0, note });

    const withoutAll = (outcome, note) => {
      for (const step of chain.steps) add(step, without(outcome, note));
      return results;
    };

    await turn();
    if (stopping) return withoutAll("not run", "the run was stopped");
    const folder = path.join(out, chain.name);
    const logs = path.join(folder, "logs");
    const temporary = path.join(folder, "tmp");
    for (const old of [logs, temporary]) {
      fs.rmSync(old, { recursive: true, force: true });
      fs.mkdirSync(old, { recursive: true });
    }

    const found = findToolchains(chain, env);
    // Ctrl+C also ends the lookup, which then finds nothing.
    await turn();
    if (stopping) return withoutAll("not run", "the run was stopped");
    if (found.missing) return withoutAll("skipped", `${found.missing} is not installed`);

    const searchPath = [...found.path, env.PATH];
    if (found.python) {
      // The workflow calls `python`, which many machines do not have.
      const programs = path.join(temporary, "bin");
      fs.mkdirSync(programs);
      fs.writeFileSync(path.join(programs, "python"), `#!/bin/sh\nexec "${found.python}" "$@"\n`, { mode: 0o755 });
      searchPath.unshift(programs);
    }
    const chainEnv = {
      ...stepEnvironment(env), ...found.env,
      PATH: searchPath.join(path.delimiter),
      RUNNER_TEMP: temporary,
      CARGO_TARGET_DIR: path.join(folder, "target"),
    };

    let broken = "";
    for (const [index, step] of chain.steps.entries()) {
      const program = STEP_PROGRAMS[step.name];
      if (stopping) add(step, without("not run", "the run was stopped"));
      else if (broken) add(step, without("not run", `after "${broken}"`));
      else if (skipSteps.includes(step.name)) add(step, without("skipped", "--skip-step"));
      else if (program && output(program, ["--version"], chainEnv) === null) add(step, without("skipped", `${program} is not installed`));
      else {
        const log = path.join(logs, `${index + 1}-${step.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.log`);
        const start = () => runStep(chain, step, log, { ...chainEnv, ...step.env, ...threadLimits(threads(chain), step, env) });
        let result;
        if (step.run === SHARED_COMMAND) {
          const key = `${step.directory}: ${step.run}`;
          const first = shared.get(key);
          if (!first) shared.set(key, { chain: chain.name, result: start() });
          result = await shared.get(key).result;
          if (first) result = { ...result, seconds: 0, note: result.note || `ran once, in ${first.chain}` };
        } else {
          result = await start();
        }
        add(step, result);
        if (result.outcome !== "passed") broken = step.name;
      }
    }
    return results;
  }

  const results = chains.map(() => []);
  const queue = [...chains.entries()];
  async function work() {
    for (let next = queue.shift(); next; next = queue.shift()) {
      const [index, chain] = next;
      results[index] = await runChain(chain);
    }
  }

  return {
    done: Promise.all(Array.from({ length: jobs }, work)).then(() => results.flat()),
    async stop() {
      stopping = true;
      await Promise.all([...running].map(async (id) => {
        signalGroup(id, "SIGTERM");
        for (let wait = 0; wait < 50; wait++) {
          if (!signalGroup(id, 0)) return;
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        signalGroup(id, "SIGKILL");
      }));
    },
  };
}

function duration(seconds) {
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/**
 * The table of the results, and one line that counts each outcome.
 * @param {Result[]} results
 */
export function summary(results) {
  const rows = results.map(({ chain, step, outcome, seconds, note }) =>
    [outcome, outcome === "skipped" || outcome === "not run" ? "-" : duration(seconds), chain, step, note]);
  const widths = [0, 1, 2, 3].map((column) => rows.reduce((width, row) => Math.max(width, row[column].length), 0));
  const lines = rows.map((row) => row.map((cell, column) =>
    column === 1 ? cell.padStart(widths[1]) : cell.padEnd(widths[column] ?? 0)).join("  ").trimEnd());
  const counts = ["passed", "failed", "skipped", "not run", "stopped"]
    .map((outcome) => [results.filter((result) => result.outcome === outcome).length, outcome])
    .filter(([count, outcome]) => count || outcome === "passed")
    .map(([count, outcome]) => `${count} ${outcome}`);
  const partial = results.some((result) => result.outcome !== "passed" && result.outcome !== "failed");
  return `${lines.join("\n")}\n\nSteps: ${counts.join(", ")}.${partial ? " Some steps did not run to the end." : ""}\n`;
}

/** A failed run exits with 1. A skipped step does not make the run fail. */
export function exitCode(results) {
  return results.every(({ outcome }) => outcome === "passed" || outcome === "skipped") ? 0 : 1;
}

function count(text, option) {
  if (!/^[1-9]\d*$/.test(text)) throw new Error(`${option} needs a number of 1 or more, not ${text}`);
  return Number(text);
}

async function main() {
  const { values } = parseArgs({
    options: {
      jobs: { type: "string" },
      threads: { type: "string", multiple: true, default: [] },
      only: { type: "string", multiple: true, default: [] },
      "skip-step": { type: "string", multiple: true, default: [] },
      out: { type: "string", default: path.join(root, ".ci") },
      list: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    process.stdout.write(USAGE);
    return;
  }

  const all = workflowChains(fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8"));
  const chains = selectChains(all, values.only.flatMap((names) => names.split(",")));
  for (const name of values["skip-step"]) {
    if (!all.some((chain) => chain.steps.some((step) => step.name === name))) throw new Error(`no step is named ${name}`);
  }

  if (values.list) {
    for (const chain of chains) {
      const found = findToolchains(chain, process.env);
      console.log(`${chain.name} (${found.missing ? `${found.missing} is not installed` : found.label})`);
      for (const step of chain.steps) console.log(`  ${step.name}`);
    }
    return;
  }

  // At least two threads per chain, and few chains, because one corpus run takes several GB.
  const cores = os.availableParallelism();
  const wanted = values.jobs ? count(values.jobs, "--jobs") : Math.max(1, Math.min(4, Math.floor(cores / 2)));
  const jobs = Math.min(wanted, chains.length);
  let threads = Math.max(1, Math.floor(cores / jobs));
  const ownThreads = new Map();
  for (const value of values.threads) {
    const [number, name] = value.split("=").reverse();
    if (name) {
      requireChain(all, name);
      ownThreads.set(name, count(number, "--threads"));
    } else {
      threads = count(number, "--threads");
    }
  }

  const out = path.resolve(values.out);
  fs.mkdirSync(out, { recursive: true });
  console.log(`${chains.length} chains, ${jobs} at once, ${threads} workers per pool by default. The output folder is ${out}`);
  const start = performance.now();
  const run = runChains(chains, {
    jobs, out, root,
    env: process.env,
    threads: (chain) => ownThreads.get(chain.name) ?? ownThreads.get(chain.job) ?? threads,
    skipSteps: values["skip-step"],
    report: ({ chain, step, outcome, seconds, note }) =>
      console.log(`${duration((performance.now() - start) / 1000)}  ${outcome}  ${chain}: ${step} (${note || duration(seconds)})`),
  });

  let stopped = 0;
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, async () => {
      if (stopped) return;
      stopped = 128 + os.constants.signals[signal];
      await run.stop();
    });
  }

  const results = await run.done;
  const text = `${summary(results)}Total time: ${duration((performance.now() - start) / 1000)}\n`;
  fs.writeFileSync(path.join(out, "summary.txt"), text);
  process.stdout.write(`\n${text}`);
  process.exitCode = stopped || exitCode(results);
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main();
  } catch (error) {
    console.error(`ci.js: ${error.message}`);
    process.exitCode = 2;
  }
}
