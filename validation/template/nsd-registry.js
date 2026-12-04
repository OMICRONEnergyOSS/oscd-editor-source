const candidateExtensions = ['.nsd', '.snsd'];
const supportedRoots = ['NS', 'ServiceNS'];
// An NSD document is never edited in place, so its header is read once.
const headers = new WeakMap();
/** The namespace string of an NSD: `<id>:<version><revision>`. */
export function namespaceOf(entry) {
    return `${entry.id}:${entry.version}${entry.revision ?? ''}`;
}
function readHeader(doc) {
    const cached = headers.get(doc);
    if (cached !== undefined) {
        return cached;
    }
    const root = doc.documentElement;
    const id = root.getAttribute('id');
    const version = root.getAttribute('version');
    let header = null;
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
function compareParts(a, b) {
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
function compareReleases(a, b) {
    return compareParts(a.release, b.release);
}
function compareVersions(a, b) {
    return (compareParts(a.version, b.version) ||
        compareParts(a.revision, b.revision) ||
        compareParts(a.release, b.release));
}
function last(items) {
    return items[items.length - 1];
}
/**
 * Indexes the NSD files among the host's `docs` by the identity in their
 * header; file names are never parsed. Rebuilt on every run, only roots and
 * headers are read. Of identical id/version/revision/release, the last entry
 * in `docs` order wins, silently.
 */
export function buildNsdRegistry(docs) {
    const notes = [];
    const unique = new Map();
    for (const [docName, doc] of Object.entries(docs)) {
        const lowerName = docName.toLowerCase();
        if (!candidateExtensions.some(extension => lowerName.endsWith(extension))) {
            continue;
        }
        const rootName = doc.documentElement.localName;
        const header = readHeader(doc);
        if (!supportedRoots.includes(rootName) || header === null) {
            notes.push(`${docName} is not a supported NSD file (expected an NS or ServiceNS root with id and version); ignored.`);
            continue;
        }
        const entry = { ...header, docName, doc };
        unique.set(`${namespaceOf(entry)}|${entry.release ?? ''}`, entry);
    }
    const byNamespace = new Map();
    const byId = new Map();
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
//# sourceMappingURL=nsd-registry.js.map