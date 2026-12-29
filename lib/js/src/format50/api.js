// Use loaderForNotation(50) to select notation 50. Use the unversioned
// loaders to select notation 49 (docs/api.md, "Loading a pipeline").

import { GencmuError } from "../errors.js";
import { checkSourceStrings } from "../pipeline.js";
import { validPipelineName } from "../resources.js";
import { Loader50, BUNDLE_50 } from "./loader.js";
import { resultJson50, decodeResult50 } from "./result.js";
import { nodeBrackets50, nodeTree50 } from "./render.js";

/**
 * Refuses a notation version that this library cannot load.
 * @param {unknown} version
 */
export function requireNotation50(version) {
  if (version !== 50) throw new GencmuError("usage", `notation ${JSON.stringify(version)} is not supported by this loader factory`);
}

/**
 * The bundled pipeline names of a list of resource paths.
 * @param {string[]} paths
 * @returns {string[]}
 */
export function bundledPipelines50(paths) {
  const prefix = `${BUNDLE_50.sourceRoot}/`;
  return paths.filter(file => file.startsWith(prefix) && file.endsWith("/pipeline.md"))
    .map(file => file.slice(prefix.length, -"/pipeline.md".length))
    .filter(validPipelineName).sort();
}

/**
 * The loaders of notation 50 over documents held in memory.
 * @param {number} version
 */
export function portableLoaders(version) {
  requireNotation50(version);
  const loaderFromSources = (/** @type {Map<string, string> | Record<string, string>} */ sources) => {
    const map = new Map(sources instanceof Map ? sources : Object.entries(sources));
    checkSourceStrings(map);
    return new Loader50((/** @type {string} */ file) => map.get(file), file => map.has(file));
  };
  return {
    notation: 50,
    loaderFromSources,
    loadPipelineSources: (/** @type {Map<string, string> | Record<string, string>} */ sources, /** @type {string} */ pipelinePath) => loaderFromSources(sources).pipeline(pipelinePath),
    resultJson: resultJson50,
    decodeResult: decodeResult50,
    nodeBrackets: nodeBrackets50,
    nodeTree: nodeTree50,
  };
}
