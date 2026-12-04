import type { NsdRegistry } from './nsd-registry.js';
/** Where a type is used: the parent type element and the child's name. */
export interface TypeUse {
    parent: Element;
    name: string;
}
/** The types checked against one namespace, with the context of their users. */
export interface NamespaceGroup {
    namespace: string;
    /** Names of the IEDs with LNs in this namespace. */
    ieds: string[];
    lNodeTypes: Element[];
    /** DOType → its `(LNodeType, DO name)` users; SDO-reached types have none. */
    doTypes: Map<Element, TypeUse[]>;
    /** DAType → its `(DOType, DA name)` users; BDA-reached types have none. */
    daTypes: Map<Element, TypeUse[]>;
}
export interface NamespacePlan {
    groups: NamespaceGroup[];
    notes: string[];
}
export interface TypeIndex {
    lNodeTypes: Map<string, Element>;
    doTypes: Map<string, Element>;
    daTypes: Map<string, Element>;
    /** All type elements, duplicates included. */
    total: number;
}
/**
 * The namespace of an LN, the first that exists: its own `lnNs`, its LDevice's
 * `ldNs` (declared on LLN0), the namespace inferred from the IED's original
 * SCL version. `undefined` when none is known.
 */
export declare function effectiveNamespace(ln: Element, ldNamespace: string | undefined, iedNamespace: string | undefined, index: TypeIndex): string | undefined;
/**
 * Groups the types of the document by the namespace of the LNs that use them.
 * One top-down walk over `IED > AccessPoint > (Server > LDevice >) LN0|LN`.
 * A namespace with no loaded NSD, or an IED whose version gives no namespace,
 * yields a note and no group.
 */
export declare function planNamespaces(doc: XMLDocument, registry: NsdRegistry): NamespacePlan;
