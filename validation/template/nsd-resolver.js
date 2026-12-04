import { namespaceOf } from './nsd-registry.js';
const nsd81Id = 'IEC 61850-8-1';
/**
 * Which 8-1 namespace to use. Nothing in an SCL file names one, so we choose:
 * the namespace of the latest loaded 8-1 NSD of any version. Post-v1: the one
 * that matches the group.
 */
function findLatestNsd81Namespace(registry) {
    const latest = registry.latest(nsd81Id);
    return latest === undefined ? undefined : namespaceOf(latest);
}
/**
 * A starting-point NSD, found by namespace, followed by its transitive
 * `DependsOn` NSDs. The same for any namespace: nothing here names 7-4, 7-3
 * or 8-1, so a vendor NSD is used the same way.
 */
function resolveChain(registry, namespace) {
    const group = registry.find(namespace);
    if (group === undefined) {
        return { notes: [`No NSD loaded for namespace ${namespace}.`] };
    }
    const chain = [group];
    // The chain grows while it is walked; for...of visits the appended entries.
    for (const entry of chain) {
        for (const dependency of Array.from(entry.doc.documentElement.children)) {
            if (dependency.localName !== 'DependsOn') {
                continue;
            }
            const dependencyNamespace = namespaceOf({
                id: dependency.getAttribute('id') ?? '',
                version: dependency.getAttribute('version') ?? '',
                revision: dependency.getAttribute('revision') ?? undefined,
            });
            const found = registry.find(dependencyNamespace, dependency.getAttribute('release') ?? undefined);
            if (found === undefined) {
                return {
                    notes: [
                        `${entry.docName} depends on ${dependencyNamespace}, which is not loaded; ${namespace} is not checked.`,
                    ],
                };
            }
            if (!chain.includes(found)) {
                chain.push(found);
            }
        }
    }
    return { chain, notes: [] };
}
/** The NSDs to check a group's types against: its chain, plus the 8-1 NSD. */
export function resolveNsdSet(registry, namespace) {
    const { chain, notes } = resolveChain(registry, namespace);
    if (chain === undefined) {
        return { notes };
    }
    const namespace81 = findLatestNsd81Namespace(registry);
    const nsd81 = namespace81 === undefined ? undefined : registry.find(namespace81);
    if (nsd81 === undefined) {
        return {
            set: { chain },
            notes: [
                `No ${nsd81Id} NSD loaded; control attribute checks are skipped for ${namespace}.`,
            ],
        };
    }
    return { set: { chain, nsd81 }, notes: [] };
}
//# sourceMappingURL=nsd-resolver.js.map