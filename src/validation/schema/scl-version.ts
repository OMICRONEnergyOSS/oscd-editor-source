export interface SclVersion {
  version: string;
  revision: string;
  release: string;
}

// Anchored: only a prolog (declaration, comments, doctype) may precede the root.
const rootStartTag =
  /^\uFEFF?(?:\s|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>]*>)*<SCL((?:\s+[^\s=>/]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*\/?>/;
const attribute = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Reads the version attributes from the root start tag without parsing the document. */
export function sniffSclVersion(xml: string): SclVersion | null {
  const match = rootStartTag.exec(xml);
  if (match === null) {
    return null;
  }

  const attributes = new Map<string, string>();
  for (const [, name, double, single] of match[1].matchAll(attribute)) {
    attributes.set(name, double ?? single ?? '');
  }

  return {
    version: attributes.get('version') ?? '',
    revision: attributes.get('revision') ?? '',
    release: attributes.get('release') ?? '',
  };
}

/**
 * The well-known `docs` name of the schema for this SCL version: the root's
 * version, revision and release verbatim (`2007B4/SCL.xsd`). Edition 1 roots
 * carry no version attributes and map to `2003/SCL.xsd`.
 */
export function schemaFileName({
  version,
  revision,
  release,
}: SclVersion): string {
  const prefix = version === '' ? '2003' : `${version}${revision}${release}`;
  return `${prefix}/SCL.xsd`;
}
