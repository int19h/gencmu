// Checks that the declarations that ship in lib/js/types are those that the
// sources give. It emits the declarations into a scratch directory and
// compares each file, by its path and its content, with the shipped one.
// A file that only one side has is a difference too.
//
//   node tools/check-declarations.js
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const lib = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../lib/js");
const shipped = path.join(lib, "types");
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "gencmu-declarations-"));

/**
 * The declaration files under a directory, by their path relative to it.
 * @param {string} root
 * @returns {string[]}
 */
function files(root) {
  /** @type {string[]} */
  const found = [];
  /** @param {string} directory */
  const walk = directory => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const full = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".d.ts")) found.push(path.relative(root, full).split(path.sep).join("/"));
    }
  };
  if (fs.existsSync(root)) walk(root);
  return found.sort();
}

let differences = 0;
try {
  execFileSync(path.join(lib, "node_modules", ".bin", "tsc"), ["-p", lib, "--declarationDir", scratch], { stdio: "inherit" });
  const emitted = files(scratch);
  const ship = files(shipped);
  for (const file of new Set([...emitted, ...ship])) {
    if (!emitted.includes(file)) console.log(`only shipped: types/${file}`);
    else if (!ship.includes(file)) console.log(`not shipped: types/${file}`);
    else if (fs.readFileSync(path.join(scratch, file), "utf8") !== fs.readFileSync(path.join(shipped, file), "utf8")) console.log(`differs: types/${file}`);
    else continue;
    differences++;
  }
} finally {
  fs.rmSync(scratch, { recursive: true, force: true });
}
if (differences) {
  console.log(`${differences} declaration files differ from the sources; run npm run types in lib/js`);
  process.exit(1);
}
console.log("the shipped declarations are those of the sources");
