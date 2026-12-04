import type { NamespaceGroup } from './nsd-planner.js';
import type { NsdSet } from './nsd-resolver.js';
/** A template problem; `element` is the offending (or owning) element. */
export interface TemplateIssue {
    title: string;
    detail: string;
    element: Element;
}
/**
 * Missing and dangling type references of every DO/SDO/DA/BDA in the
 * document's data type templates. Needs no NSD, so it runs once.
 */
export declare function checkTypeReferences(doc: XMLDocument): TemplateIssue[];
/**
 * The NSD-based checks for one group: mandatory data objects of its LNodeTypes,
 * mandatory data attributes and the CDC of its DOTypes, mandatory
 * sub-attributes of its DATypes. Only missing items and wrong CDCs are
 * reported, only `presCond="M"`. Every lookup searches `set.chain` in order and
 * takes the first hit; control attributes come from `set.nsd81` and are
 * skipped without it.
 */
export declare function checkTypes(group: NamespaceGroup, set: NsdSet): TemplateIssue[];
