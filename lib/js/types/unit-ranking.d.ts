export type Item = import("./types.js").Item;
export type Edge = import("./types.js").Edge;
export type Offers = {
    before: bigint;
    first: bigint;
    last: bigint;
    after: bigint;
};
export type UnitResolution = {
    machine: import("./boundary.js").BoundaryRecords;
    left: bigint;
    right: (gap: number) => bigint;
    physical: (at: number) => bigint;
    scan: (edge: Edge) => bigint;
    charge: () => void;
};
