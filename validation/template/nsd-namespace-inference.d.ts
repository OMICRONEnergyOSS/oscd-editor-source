/** An SCL version as written in the file; missing parts are left out. */
export interface SclVersion {
    version?: string;
    revision?: string;
    release?: string;
}
/** `version` + `revision` + `release`, verbatim, missing parts left out. */
export declare function sclVersionKey({ version, revision, release, }: SclVersion): string;
/**
 * The version an IED was originally created in: its own `originalScl*`
 * attributes, with missing ones filled from the defaults of the file's schema
 * (`root`); the release is never defaulted. `undefined` when no version can
 * be determined.
 */
export declare function iedOriginalVersion(root: SclVersion, ied: SclVersion): SclVersion | undefined;
/** The inferred 7-4 namespace for an SCL version, or `undefined` when unknown. */
export declare function inferNamespace(sclVersion: SclVersion): string | undefined;
