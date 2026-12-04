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

interface Header {
  id: string;
  version: string;
  revision?: string;
  release?: string;
}

const candidateExtensions = ['.nsd', '.snsd'];
const supportedRoots = ['NS', 'ServiceNS'];

// An NSD document is never edited in place, so its header is read once.
const headers = new WeakMap<XMLDocument, Header | null>();

/** The namespace string of an NSD: `<id>:<version><revision>`. */
export function namespaceOf(
  entry: Pick<NsdEntry, 'id' | 'version' | 'revision'>,
): string {
  return `${entry.id}:${entry.version}${entry.revision ?? ''}`;
}

function readHeader(doc: XMLDocument): Header | null {
  const cached = headers.get(doc);

  if (cached !== undefined) {
    return cached;
  }

  const root = doc.documentElement;
  const id = root.getAttribute('id');
  const version = root.getAttribute('version');
  let header: Header | null = null;

  if (id !== null && version !== null) {
    header = { id, version };

    const revision = root.getAttribute('revision');
    const release = root.getAttribute('release');

    if (revision !== null) {
      header.revision = revision;
    }

    if (release !== null) {
      header.release = release;
    }
  }

  headers.set(doc, header);
  return header;
}

/** Numeric when both are numbers, else by string; a missing value is lowest. */
function compareParts(a: string | undefined, b: string | undefined): number {
  if (a === b) {
    return 0;
  }

  if (a === undefined) {
    return -1;
  }

  if (b === undefined) {
    return 1;
  }

  const numberA = Number(a);
  const numberB = Number(b);

  if (!Number.isNaN(numberA) && !Number.isNaN(numberB)) {
    return numberA - numberB;
  }

  return a < b ? -1 : 1;
}

function compareReleases(a: NsdEntry, b: NsdEntry): number {
  return compareParts(a.release, b.release);
}

function compareVersions(a: NsdEntry, b: NsdEntry): number {
  return (
    compareParts(a.version, b.version) ||
    compareParts(a.revision, b.revision) ||
    compareParts(a.release, b.release)
  );
}

function last<T>(items: T[]): T | undefined {
  return items[items.length - 1];
}

/**
 * Indexes the NSD files among the host's `docs` by the identity in their
 * header; file names are never parsed. Rebuilt on every run, only roots and
 * headers are read. Of identical id/version/revision/release, the last entry
 * in `docs` order wins, silently.
 */
export function buildNsdRegistry(docs: Record<string, XMLDocument>): NsdRegistry {
  const notes: string[] = [];
  const unique = new Map<string, NsdEntry>();

  for (const [docName, doc] of Object.entries(docs)) {
    const lowerName = docName.toLowerCase();

    if (!candidateExtensions.some(extension => lowerName.endsWith(extension))) {
      continue;
    }

    const rootName = doc.documentElement.localName;
    const header = readHeader(doc);

    if (!supportedRoots.includes(rootName) || header === null) {
      notes.push(
        `${docName} is not a supported NSD file (expected an NS or ServiceNS root with id and version); ignored.`,
      );
      continue;
    }

    const entry: NsdEntry = { ...header, docName, doc };
    unique.set(`${namespaceOf(entry)}|${entry.release ?? ''}`, entry);
  }

  const byNamespace = new Map<string, NsdEntry[]>();
  const byId = new Map<string, NsdEntry[]>();

  for (const entry of unique.values()) {
    const namespace = namespaceOf(entry);
    byNamespace.set(namespace, [...(byNamespace.get(namespace) ?? []), entry]);
    byId.set(entry.id, [...(byId.get(entry.id) ?? []), entry]);
  }

  for (const entries of byNamespace.values()) {
    entries.sort(compareReleases);
  }

  for (const entries of byId.values()) {
    entries.sort(compareVersions);
  }

  return {
    notes,
    find(namespace, release) {
      const entries = byNamespace.get(namespace) ?? [];

      if (release !== undefined) {
        const exact = entries.find(entry => entry.release === release);

        if (exact !== undefined) {
          return exact;
        }
      }

      return last(entries);
    },
    latest(id) {
      return last(byId.get(id) ?? []);
    },
  };
}
