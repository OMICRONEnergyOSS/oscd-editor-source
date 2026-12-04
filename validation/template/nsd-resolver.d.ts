import type { NsdEntry, NsdRegistry } from './nsd-registry.js';
export interface NsdSet {
    /** The group's NSD first, then its transitive `DependsOn` NSDs. */
    chain: NsdEntry[];
    /** The latest 8-1 NSD, for the control attributes; absent if none is loaded. */
    nsd81?: NsdEntry;
}
export interface NsdResolution {
    set?: NsdSet;
    notes: string[];
}
/** The NSDs to check a group's types against: its chain, plus the 8-1 NSD. */
export declare function resolveNsdSet(registry: NsdRegistry, namespace: string): NsdResolution;
