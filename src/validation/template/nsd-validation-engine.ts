import { childNamed, childrenOf } from './xml-children.js';

import type { NamespaceGroup, TypeUse } from './nsd-planner.js';
import type { NsdEntry } from './nsd-registry.js';
import type { NsdSet } from './nsd-resolver.js';

/** A template problem; `element` is the offending (or owning) element. */
export interface TemplateIssue {
  title: string;
  detail: string;
  element: Element;
}

const SERVICE_ATTRIBUTES = ['Oper', 'SBOw', 'SBO', 'Cancel'];

// NSD documents are never edited in place, so selector lookups are cached.
const lookups = new WeakMap<Document, Map<string, Element | null>>();

/** Escapes a value for use inside a double-quoted attribute selector. */
function q(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function attr(element: Element, name: string): string {
  return element.getAttribute(name) ?? '';
}

function lookup(doc: Document, selector: string): Element | undefined {
  let cache = lookups.get(doc);

  if (cache === undefined) {
    cache = new Map();
    lookups.set(doc, cache);
  }

  if (!cache.has(selector)) {
    cache.set(selector, doc.querySelector(selector));
  }

  return cache.get(selector) ?? undefined;
}

/** The first element matching the selector in the chain's documents, in order. */
function findInChain(
  chain: NsdEntry[],
  selector: string,
): Element | undefined {
  for (const entry of chain) {
    const found = lookup(entry.doc, selector);

    if (found !== undefined) {
      return found;
    }
  }

  return undefined;
}

/** The class and its base classes, nearest first. */
function lnClassHierarchy(chain: NsdEntry[], lnClass: string): Element[] {
  const classes: Element[] = [];
  const seen = new Set<string>();
  let current = lnClass;

  while (current !== '' && !seen.has(current)) {
    seen.add(current);

    const element = findInChain(
      chain,
      `LNClass[name="${q(current)}"], AbstractLNClass[name="${q(current)}"]`,
    );

    if (element === undefined) {
      break;
    }

    classes.push(element);
    current = attr(element, 'base');
  }

  return classes;
}

function names(elements: Element[]): Set<string> {
  return new Set(elements.map(element => attr(element, 'name')));
}

/** Names missing from `type`'s children named `childName`, in the order given. */
function missingNames(
  type: Element,
  childName: string,
  required: Iterable<string>,
): string[] {
  const present = names(childrenOf(type, childName));

  return Array.from(new Set(required)).filter(name => !present.has(name));
}

function mandatory(parent: Element | undefined, childName: string): string[] {
  return parent === undefined
    ? []
    : childrenOf(parent, childName)
      .filter(child => child.getAttribute('presCond') === 'M')
      .map(child => attr(child, 'name'));
}

// --- Type references (no NSD) ---

function isTypeMandatory(element: Element): boolean {
  const bType = element.getAttribute('bType');

  return (
    element.localName === 'DO' ||
    element.localName === 'SDO' ||
    bType === 'Enum' ||
    bType === 'Struct'
  );
}

/**
 * Missing and dangling type references of every DO/SDO/DA/BDA in the
 * document's data type templates. Needs no NSD, so it runs once.
 */
export function checkTypeReferences(doc: XMLDocument): TemplateIssue[] {
  const ids = {
    DOType: new Set<string>(),
    DAType: new Set<string>(),
    EnumType: new Set<string>(),
  };
  const templates = childrenOf(doc.documentElement, 'DataTypeTemplates');

  for (const type of templates.flatMap(item => Array.from(item.children))) {
    const target = ids[type.localName as keyof typeof ids];

    if (target !== undefined) {
      target.add(attr(type, 'id'));
    }
  }

  const issues: TemplateIssue[] = [];

  for (const type of templates.flatMap(item => Array.from(item.children))) {
    for (const element of Array.from(type.children)) {
      const isDo = element.localName === 'DO' || element.localName === 'SDO';
      const isDa = element.localName === 'DA' || element.localName === 'BDA';

      if (!isDo && !isDa) {
        continue;
      }

      const detail = `${type.getAttribute('id')}>${element.getAttribute('name')}`;
      const reference = element.getAttribute('type');

      if (reference === null || reference === '') {
        if (isTypeMandatory(element)) {
          issues.push({
            title: 'Missing mandatory attribute type',
            detail,
            element,
          });
        }
        continue;
      }

      const bType = element.getAttribute('bType');
      const target = isDo
        ? ids.DOType
        : { Struct: ids.DAType, Enum: ids.EnumType }[bType ?? ''];

      if (target !== undefined && !target.has(reference)) {
        issues.push({
          title: isDo
            ? 'Type attribute is not referencing any DOType'
            : 'Type attribute is not referencing any DAType or EnumType',
          detail,
          element,
        });
      }
    }
  }

  return issues;
}

// --- LNodeType ---

function checkLNodeType(lNodeType: Element, set: NsdSet): TemplateIssue[] {
  const lnClass = lNodeType.getAttribute('lnClass');
  const id = attr(lNodeType, 'id');

  if (lnClass === null || lnClass === '') {
    return [
      {
        title: 'Missing mandatory attribute lnClass',
        detail: `${id}()`,
        element: lNodeType,
      },
    ];
  }

  const required = lnClassHierarchy(set.chain, lnClass).flatMap(item =>
    mandatory(item, 'DataObject'),
  );

  return missingNames(lNodeType, 'DO', required).map(name => ({
    title: `The mandatory data object ${name} is missing`,
    detail: `${id}(${lnClass}) > ${name}`,
    element: lNodeType,
  }));
}

// --- DOType ---

function controlPresConditions(ctlModel: string | undefined): string[] {
  if (ctlModel === undefined || ctlModel === 'status-only') {
    return [];
  }

  if (ctlModel.includes('direct')) {
    return ['MOctrl'];
  }

  if (ctlModel.includes('normal')) {
    return ['MOctrl', 'MOsbo', 'MOsboNormal'];
  }

  if (ctlModel.includes('enhanced')) {
    return ['MOctrl', 'MOsbo', 'MOsboEnhanced'];
  }

  return [];
}

function mandatoryDataAttributes(
  doType: Element,
  cdc: string,
  set: NsdSet,
): string[] {
  const fromCdc = mandatory(
    findInChain(set.chain, `CDC[name="${q(cdc)}"]`),
    'DataAttribute',
  );

  if (set.nsd81 === undefined) {
    return fromCdc;
  }

  const ctlModel = childNamed(doType, 'DA', 'ctlModel');
  const conditions = controlPresConditions(
    ctlModel === undefined
      ? undefined
      : childrenOf(ctlModel, 'Val')[0]?.textContent?.trim(),
  );
  const serviceCdc = lookup(set.nsd81.doc, `ServiceCDC[cdc="${q(cdc)}"]`);
  const fromService =
    serviceCdc === undefined
      ? []
      : childrenOf(serviceCdc, 'ServiceDataAttribute')
        .filter(item => conditions.includes(attr(item, 'presCond')))
        .map(item => attr(item, 'name'));

  return [...fromCdc, ...fromService];
}

/** The CDC the LN class gives a data object, or undefined if it declares none. */
function expectedCdc(use: TypeUse, set: NsdSet): string | undefined {
  const lnClass = use.parent.getAttribute('lnClass');

  if (lnClass === null) {
    return undefined;
  }

  for (const lnClassElement of lnClassHierarchy(set.chain, lnClass)) {
    const dataObject = childNamed(lnClassElement, 'DataObject', use.name);

    if (dataObject !== undefined) {
      return dataObject.getAttribute('type') ?? undefined;
    }
  }

  return undefined;
}

function checkDoType(
  doType: Element,
  uses: TypeUse[],
  set: NsdSet,
): TemplateIssue[] {
  const cdc = doType.getAttribute('cdc');
  const id = attr(doType, 'id');

  if (cdc === null || cdc === '') {
    return [
      {
        title: 'Missing mandatory attribute cdc',
        detail: id,
        element: doType,
      },
    ];
  }

  const missing = missingNames(
    doType,
    'DA',
    mandatoryDataAttributes(doType, cdc, set),
  ).map(name => ({
    title: `Missing mandatory data attribute ${name}`,
    detail: `${id}(${cdc})`,
    element: doType,
  }));

  const wrong = new Set(
    uses
      .map(use => expectedCdc(use, set))
      .filter(
        (expected): expected is string =>
          expected !== undefined && expected !== cdc,
      ),
  );
  const incorrect = Array.from(wrong, expected => ({
    title: `Incorrect common data class. Expected is ${expected}`,
    detail: `${id}(${cdc})`,
    element: doType,
  }));

  return [...missing, ...incorrect];
}

// --- DAType ---

function mandatorySubAttributes(use: TypeUse, set: NsdSet): string[] {
  if (SERVICE_ATTRIBUTES.includes(use.name)) {
    return set.nsd81 === undefined
      ? []
      : mandatory(
        lookup(
          set.nsd81.doc,
          `ServiceConstructedAttribute[name="${q(use.name)}"]`,
        ),
        'SubDataAttribute',
      );
  }

  const cdc = use.parent.getAttribute('cdc') ?? '';
  const type = findInChain(
    set.chain,
    `CDC[name="${q(cdc)}"] > DataAttribute[name="${q(use.name)}"]`,
  )?.getAttribute('type');

  return mandatory(
    findInChain(
      set.chain,
      `ConstructedAttributes > ConstructedAttribute[name="${q(type ?? '')}"]`,
    ),
    'SubDataAttribute',
  );
}

function checkDaType(
  daType: Element,
  uses: TypeUse[],
  set: NsdSet,
): TemplateIssue[] {
  return missingNames(
    daType,
    'BDA',
    uses.flatMap(use => mandatorySubAttributes(use, set)),
  ).map(name => ({
    title: `Missing mandatory child data attribute ${name}`,
    detail: attr(daType, 'id'),
    element: daType,
  }));
}

/**
 * The NSD-based checks for one group: mandatory data objects of its LNodeTypes,
 * mandatory data attributes and the CDC of its DOTypes, mandatory
 * sub-attributes of its DATypes. Only missing items and wrong CDCs are
 * reported, only `presCond="M"`. Every lookup searches `set.chain` in order and
 * takes the first hit; control attributes come from `set.nsd81` and are
 * skipped without it.
 */
export function checkTypes(group: NamespaceGroup, set: NsdSet): TemplateIssue[] {
  return [
    ...group.lNodeTypes.flatMap(type => checkLNodeType(type, set)),
    ...Array.from(group.doTypes, ([type, uses]) =>
      checkDoType(type, uses, set),
    ).flat(),
    ...Array.from(group.daTypes, ([type, uses]) =>
      checkDaType(type, uses, set),
    ).flat(),
  ];
}
