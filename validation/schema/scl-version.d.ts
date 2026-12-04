export interface SclVersion {
    version: string;
    revision: string;
    release: string;
}
/** Reads the version attributes from the root start tag without parsing the document. */
export declare function sniffSclVersion(xml: string): SclVersion | null;
/**
 * The well-known `docs` name of the schema for this SCL version: the root's
 * version, revision and release verbatim (`2007B4/SCL.xsd`). Edition 1 roots
 * carry no version attributes and map to `2003/SCL.xsd`.
 */
export declare function schemaFileName({ version, revision, release, }: SclVersion): string;
