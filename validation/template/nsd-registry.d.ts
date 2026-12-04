export interface NsdEntry {
    id: string;
    version: string;
    revision?: string;
    release?: string;
    /** The key of the document in the host's `docs`. */
    docName: string;
    doc: XMLDocument;
}
export interface NsdRegistry {
    /** The exact release of a namespace if loaded, else its latest loaded release. */
    find(namespace: string, release?: string): NsdEntry | undefined;
    /** The latest entry of any version of an NSD id, e.g. `IEC 61850-8-1`. */
    latest(id: string): NsdEntry | undefined;
    /** Why a candidate file was ignored. */
    notes: string[];
}
/** The namespace string of an NSD: `<id>:<version><revision>`. */
export declare function namespaceOf(entry: Pick<NsdEntry, 'id' | 'version' | 'revision'>): string;
/**
 * Indexes the NSD files among the host's `docs` by the identity in their
 * header; file names are never parsed. Rebuilt on every run, only roots and
 * headers are read. Of identical id/version/revision/release, the last entry
 * in `docs` order wins, silently.
 */
export declare function buildNsdRegistry(docs: Record<string, XMLDocument>): NsdRegistry;
