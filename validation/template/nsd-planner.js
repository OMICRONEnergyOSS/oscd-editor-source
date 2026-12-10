import { inferNamespace, iedOriginalVersion, sclVersionKey } from './nsd-namespace-inference.js';
import { childNamed, childrenOf } from './xml-children.js';
function indexTypes(doc) {
    const index = {
        lNodeTypes: new Map(),
        doTypes: new Map(),
        daTypes: new Map(),
        total: 0,
    };
    const targets = {
        LNodeType: index.lNodeTypes,
        DOType: index.doTypes,
        DAType: index.daTypes,
    };
    for (const templates of childrenOf(doc.documentElement, 'DataTypeTemplates')) {
        for (const type of Array.from(templates.children)) {
            const target = targets[type.localName];
            const id = type.getAttribute('id');
            if (target !== undefined) {
                index.total += 1;
                if (id !== null && !target.has(id)) {
                    target.set(id, type);
                }
            }
        }
    }
    return index;
}
function textOf(element) {
    const text = element?.textContent?.trim();
    return text === undefined || text === '' ? undefined : text;
}
/** The `Val` of `DOI[doName]/DAI[daName]` as instantiated on an LN, if any. */
function instanceValue(ln, doName, daName) {
    const dai = childNamed(childNamed(ln, 'DOI', doName) ?? ln, 'DAI', daName);
    return dai === undefined ? undefined : textOf(childrenOf(dai, 'Val')[0]);
}
/** The default `Val` of `DO[doName]/DA[daName]` in the LN's type, if any. */
function typeValue(ln, doName, daName, index) {
    const lNodeType = index.lNodeTypes.get(ln.getAttribute('lnType') ?? '');
    const dataObject = lNodeType === undefined ? undefined : childNamed(lNodeType, 'DO', doName);
    const doType = index.doTypes.get(dataObject?.getAttribute('type') ?? '');
    const da = doType === undefined ? undefined : childNamed(doType, 'DA', daName);
    return da === undefined ? undefined : textOf(childrenOf(da, 'Val')[0]);
}
function declaredValue(ln, daName, index) {
    return (instanceValue(ln, 'NamPlt', daName) ?? typeValue(ln, 'NamPlt', daName, index));
}
/**
 * The namespace of an LN, the first that exists: its own `lnNs`, its LDevice's
 * `ldNs` (declared on LLN0), the namespace inferred from the IED's original
 * SCL version. `undefined` when none is known.
 */
export function effectiveNamespace(ln, ldNamespace, iedNamespace, index) {
    return declaredValue(ln, 'lnNs', index) ?? ldNamespace ?? iedNamespace;
}
function versionOf(element, prefix) {
    const version = {};
    for (const part of ['version', 'revision', 'release']) {
        const name = prefix === '' ? part : `${prefix}${part[0].toUpperCase()}${part.slice(1)}`;
        const value = element.getAttribute(name);
        if (value !== null) {
            version[part] = value;
        }
    }
    return version;
}
/** The type closure of some LNodeTypes: DOTypes and DATypes with their users. */
function collectTypes(lNodeTypes, index) {
    const doTypes = new Map();
    const daTypes = new Map();
    const addDaType = (daType, use) => {
        if (daType === undefined) {
            return;
        }
        const uses = daTypes.get(daType);
        if (uses !== undefined) {
            if (use !== undefined) {
                uses.push(use);
            }
            return;
        }
        daTypes.set(daType, use === undefined ? [] : [use]);
        for (const bda of childrenOf(daType, 'BDA')) {
            addDaType(index.daTypes.get(bda.getAttribute('type') ?? ''));
        }
    };
    const addDoType = (doType, use) => {
        if (doType === undefined) {
            return;
        }
        const uses = doTypes.get(doType);
        if (uses !== undefined) {
            if (use !== undefined) {
                uses.push(use);
            }
            return;
        }
        doTypes.set(doType, use === undefined ? [] : [use]);
        for (const sdo of childrenOf(doType, 'SDO')) {
            addDoType(index.doTypes.get(sdo.getAttribute('type') ?? ''));
        }
        for (const da of childrenOf(doType, 'DA')) {
            addDaType(index.daTypes.get(da.getAttribute('type') ?? ''), {
                parent: doType,
                name: da.getAttribute('name') ?? '',
            });
        }
    };
    for (const lNodeType of lNodeTypes) {
        for (const dataObject of childrenOf(lNodeType, 'DO')) {
            addDoType(index.doTypes.get(dataObject.getAttribute('type') ?? ''), {
                parent: lNodeType,
                name: dataObject.getAttribute('name') ?? '',
            });
        }
    }
    return { doTypes, daTypes };
}
function listIeds(names) {
    return Array.from(names).join(', ');
}
/**
 * Groups the types of the document by the namespace of the LNs that use them.
 * One top-down walk over `IED > AccessPoint > (Server > LDevice >) LN0|LN`.
 * A namespace with no loaded NSD, or an IED whose version gives no namespace,
 * yields a note and no group.
 */
export function planNamespaces(doc, registry) {
    const index = indexTypes(doc);
    const root = doc.documentElement;
    const rootVersion = versionOf(root, '');
    const lNodeTypesByNamespace = new Map();
    const iedsByNamespace = new Map();
    const iedsByUnknownVersion = new Map();
    const allLNodeTypes = new Set();
    const addTo = (map, key, value) => {
        const set = map.get(key) ?? new Set();
        set.add(value);
        map.set(key, set);
    };
    const visit = (ln, iedName, ldNamespace, iedNamespace, unknownVersionKey) => {
        const lNodeType = index.lNodeTypes.get(ln.getAttribute('lnType') ?? '');
        const namespace = effectiveNamespace(ln, ldNamespace, iedNamespace, index);
        if (lNodeType !== undefined) {
            allLNodeTypes.add(lNodeType);
        }
        if (namespace === undefined) {
            addTo(iedsByUnknownVersion, unknownVersionKey, iedName);
            return;
        }
        addTo(iedsByNamespace, namespace, iedName);
        if (lNodeType !== undefined) {
            addTo(lNodeTypesByNamespace, namespace, lNodeType);
        }
    };
    for (const ied of childrenOf(root, 'IED')) {
        const iedName = ied.getAttribute('name') ?? '';
        const original = iedOriginalVersion(rootVersion, versionOf(ied, 'originalScl'));
        const iedNamespace = original === undefined ? undefined : inferNamespace(original);
        const unknownVersionKey = original === undefined ? '(none)' : sclVersionKey(original);
        for (const accessPoint of childrenOf(ied, 'AccessPoint')) {
            for (const ln of childrenOf(accessPoint, 'LN')) {
                visit(ln, iedName, undefined, iedNamespace, unknownVersionKey);
            }
            for (const server of childrenOf(accessPoint, 'Server')) {
                for (const lDevice of childrenOf(server, 'LDevice')) {
                    const lln0 = childrenOf(lDevice, 'LN0')[0];
                    const ldNamespace = lln0 === undefined ? undefined : declaredValue(lln0, 'ldNs', index);
                    for (const ln of [
                        ...childrenOf(lDevice, 'LN0'),
                        ...childrenOf(lDevice, 'LN'),
                    ]) {
                        visit(ln, iedName, ldNamespace, iedNamespace, unknownVersionKey);
                    }
                }
            }
        }
    }
    const notes = [];
    const groups = [];
    for (const [versionKey, ieds] of iedsByUnknownVersion) {
        notes.push(`No default namespace for SCL version ${versionKey}; undeclared parts are not checked (IEDs: ${listIeds(ieds)}).`);
    }
    for (const [namespace, ieds] of iedsByNamespace) {
        if (registry.find(namespace) === undefined) {
            notes.push(`No NSD loaded for namespace ${namespace}; not checked (IEDs: ${listIeds(ieds)}).`);
            continue;
        }
        const lNodeTypes = Array.from(lNodeTypesByNamespace.get(namespace) ?? []);
        if (lNodeTypes.length > 0) {
            groups.push({
                namespace,
                ieds: Array.from(ieds),
                lNodeTypes,
                ...collectTypes(lNodeTypes, index),
            });
        }
    }
    const reached = collectTypes(allLNodeTypes, index);
    const unreferenced = index.total - allLNodeTypes.size - reached.doTypes.size - reached.daTypes.size;
    if (unreferenced > 0) {
        notes.push(`${unreferenced} type${unreferenced === 1 ? '' : 's'} not used by any LN; not checked.`);
    }
    return { groups, notes };
}
//# sourceMappingURL=nsd-planner.js.map