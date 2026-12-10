/**
 * Per-schema defaults of `IED@originalSclVersion/Revision/Release`, copied
 * from the XSDs (the XSD is not consulted at run time). Keyed by the SCL root
 * version; a missing key means the schema is not verified, so no default.
 * A new SCL edition needs a row here, after checking its XSD.
 */
const iedVersionDefaults = {
    // 2003 (Edition 1): the attributes are not declared.
    '': null,
    '2003': null,
    // 2007B (Edition 2): optional, no default; there is no release attribute.
    '2007B': null,
    // 2007B4 (Edition 2.1) and 2007C5 (Edition 2.2): optional with defaults.
    '2007B4': { version: '2003', revision: 'A' },
    '2007C5': { version: '2003', revision: 'A' },
};
/**
 * SCL version key to the inferred IEC 61850-7-4 namespace. Exact match only;
 * `Edition` is a reading aid, never a key. An SCL version does not point
 * directly to a namespace and no official mapping is known: this is an
 * inference from observed files, not from the IEC text.
 *
 * Confidence: Edition 1 high (the XSD defaults); Edition 2 medium (three IOP
 * IEDs); Edition 2.1 high (IOP). Edition 3 is unknown and deliberately absent.
 */
const inferredNamespaces = {
    // Edition 1
    '2003': 'IEC 61850-7-4:2003',
    '2003A': 'IEC 61850-7-4:2003',
    '2003A1': 'IEC 61850-7-4:2003',
    // Edition 2
    '2007B': 'IEC 61850-7-4:2007A',
    // Edition 2.1
    '2007B4': 'IEC 61850-7-4:2007B',
};
/** `version` + `revision` + `release`, verbatim, missing parts left out. */
export function sclVersionKey({ version = '', revision = '', release = '', }) {
    return `${version}${revision}${release}`;
}
/**
 * The version an IED was originally created in: its own `originalScl*`
 * attributes, with missing ones filled from the defaults of the file's schema
 * (`root`); the release is never defaulted. `undefined` when no version can
 * be determined.
 */
export function iedOriginalVersion(root, ied) {
    const defaults = iedVersionDefaults[sclVersionKey(root)] ?? undefined;
    const version = ied.version ?? defaults?.version;
    if (version === undefined) {
        return undefined;
    }
    const result = { version };
    const revision = ied.revision ?? defaults?.revision;
    if (revision !== undefined) {
        result.revision = revision;
    }
    if (ied.release !== undefined) {
        result.release = ied.release;
    }
    return result;
}
/** The inferred 7-4 namespace for an SCL version, or `undefined` when unknown. */
export function inferNamespace(sclVersion) {
    return inferredNamespaces[sclVersionKey(sclVersion)];
}
//# sourceMappingURL=nsd-namespace-inference.js.map