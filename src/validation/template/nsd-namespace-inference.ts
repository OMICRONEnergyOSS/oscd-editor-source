/** An SCL version as written in the file; missing parts are left out. */
export interface SclVersion {
  version?: string;
  revision?: string;
  release?: string;
}

/**
 * The IED `originalSclVersion/Revision` a schema applies when they are
 * missing. The XSD also defaults the release to `1`, deliberately left out: a
 * missing release means the release-less edition, never a guessed release.
 */
type IedVersionDefaults = Required<Pick<SclVersion, 'version' | 'revision'>>;

/**
 * Per-schema defaults of `IED@originalSclVersion/Revision/Release`, copied
 * from the XSDs (the XSD is not consulted at run time). Keyed by the SCL root
 * version; a missing key means the schema is not verified, so no default.
 * A new SCL edition needs a row here, after checking its XSD.
 */
const iedVersionDefaults: Record<string, IedVersionDefaults | null> = {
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
const inferredNamespaces: Record<string, string> = {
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
export function sclVersionKey({
  version = '',
  revision = '',
  release = '',
}: SclVersion): string {
  return `${version}${revision}${release}`;
}

/**
 * The version an IED was originally created in: its own `originalScl*`
 * attributes, with missing ones filled from the defaults of the file's schema
 * (`root`); the release is never defaulted. `undefined` when no version can
 * be determined.
 */
export function iedOriginalVersion(
  root: SclVersion,
  ied: SclVersion,
): SclVersion | undefined {
  const defaults = iedVersionDefaults[sclVersionKey(root)] ?? undefined;
  const version = ied.version ?? defaults?.version;

  if (version === undefined) {
    return undefined;
  }

  const result: SclVersion = { version };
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
export function inferNamespace(sclVersion: SclVersion): string | undefined {
  return inferredNamespaces[sclVersionKey(sclVersion)];
}
