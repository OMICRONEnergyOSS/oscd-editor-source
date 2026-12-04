import type { FindingLocation } from '../../validation-report.js';
/**
 * Locations of element start tags in document order. DOMParser exposes no
 * source positions, so the validated text is scanned once; the n-th start tag
 * belongs to the n-th element of a pre-order walk.
 */
export declare function indexStartTags(text: string): FindingLocation[];
/** Location per element, or undefined if the scan and the parse disagree. */
export declare function locateElements(text: string, doc: Document): Map<Element, FindingLocation> | undefined;
