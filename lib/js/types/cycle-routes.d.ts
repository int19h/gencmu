import type { LoweredGrammar, Production } from "./types.js";
export type SilentRoutes = {
    productions: (name: string) => Production[] | undefined;
};
export type Width = "empty" | "nonempty";
/**
 * Separate same-span calls from calls that consume a proper subspan.
 * Only recursive components that include a silent rule need these routes.
 * @param {LoweredGrammar} grammar
 * @returns {SilentRoutes|null}
 */
export declare function silentCycleRoutes(grammar: LoweredGrammar): SilentRoutes | null;
