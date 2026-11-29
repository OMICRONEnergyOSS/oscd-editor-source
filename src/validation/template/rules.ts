import type { Nsd } from './nsd.js';

/** A template problem; `element` is the offending (or owning) element. */
export interface TemplateIssue {
  title: string;
  detail: string;
  element: Element;
}

const SERVICE_ATTRIBUTES = ['Oper', 'SBOw', 'SBO', 'Cancel'];

/** Escapes a value for use inside a double-quoted attribute selector. */
function q(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function attr(element: Element, name: string): string {
  return element.getAttribute(name) ?? '';
}

function isTypeMissing(element: Element): boolean {
  const { tagName } = element;
  const isTypeMandatory =
    tagName === 'DO' ||
    tagName === 'SDO' ||
    ((tagName === 'DA' || tagName === 'BDA') &&
      (element.getAttribute('bType') === 'Enum' ||
        element.getAttribute('bType') === 'Struct'));
  return isTypeMandatory && !element.getAttribute('type');
}

/** The referenced type element, null if dangling, undefined if not applicable. */
function getTypeChild(element: Element): Element | null | undefined {
  const bType = element.getAttribute('bType');
  const isDo = element.tagName === 'DO' || element.tagName === 'SDO';

  let referenceTag: string | undefined;
  if (isDo) {
    referenceTag = 'DOType';
  } else if (bType === 'Struct') {
    referenceTag = 'DAType';
  } else if (bType === 'Enum') {
    referenceTag = 'EnumType';
  }
  if (referenceTag === undefined) {
    return undefined;
  }

  return (
    element
      .closest('DataTypeTemplates')
      ?.querySelector(`${referenceTag}[id="${q(attr(element, 'type'))}"]`) ??
    null
  );
}

/** The class and its base classes, nearest first. */
function getAdjacentClass(nsd: XMLDocument, base: string): Element[] {
  const classes: Element[] = [];
  const seen = new Set<string>();
  let current = base;
  while (current !== '' && !seen.has(current)) {
    seen.add(current);
    const selector = `LNClass[name="${q(current)}"], AbstractLNClass[name="${q(
      current,
    )}"]`;
    classes.push(...Array.from(nsd.querySelectorAll(selector)));
    current = nsd.querySelector(selector)?.getAttribute('base') ?? '';
  }
  return classes;
}

function validateTypeReference(element: Element): TemplateIssue[] {
  const location = `${element.parentElement?.getAttribute('id')}>${element.getAttribute('name')}`;
  const isDo = element.tagName === 'DO' || element.tagName === 'SDO';

  if (isTypeMissing(element)) {
    return [
      {
        title: 'Missing mandatory attribute type',
        detail: location,
        element,
      },
    ];
  }
  if (getTypeChild(element) === null) {
    return [
      {
        title: isDo
          ? 'Type attribute is not referencing any DOType'
          : 'Type attribute is not referencing any DAType or EnumType',
        detail: location,
        element,
      },
    ];
  }
  return [];
}

function validateChildren(element: Element, nsd: Nsd): TemplateIssue[] {
  return Array.from(element.children).flatMap((child) => {
    const validator = tagValidators[child.tagName];
    return validator ? validator(child, nsd) : [];
  });
}

function validateLNodeType(element: Element, nsd: Nsd): TemplateIssue[] {
  const lnClass = element.getAttribute('lnClass');
  if (!lnClass) {
    return [
      {
        title: 'Missing mandatory attribute lnClass',
        detail: `${element.getAttribute('id')}(${lnClass})`,
        element,
      },
    ];
  }

  const missing = getAdjacentClass(nsd.nsd74, lnClass)
    .flatMap(lnClassElement =>
      Array.from(lnClassElement.querySelectorAll('DataObject[presCond="M"]')),
    )
    .map(dataObject => attr(dataObject, 'name'))
    .filter(name => !element.querySelector(`DO[name="${q(name)}"]`))
    .map(name => ({
      title: `The mandatory data object ${name} is missing`,
      detail: `${element.getAttribute('id')}(${lnClass}) > ${name}`,
      element,
    }));

  return [...missing, ...validateChildren(element, nsd)];
}

function getControlServicePresConditions(ctlModel?: string | null): string[] {
  if (!ctlModel || ctlModel === 'status-only') {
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

function getMandatoryDataAttributes(
  doType: Element,
  cdc: string,
  nsd: Nsd,
): Element[] {
  const dataAttributes = Array.from(
    nsd.nsd73.querySelectorAll(
      `CDC[name="${q(cdc)}"] > DataAttribute[presCond="M"]`,
    ),
  );
  const servicePresConds = getControlServicePresConditions(
    doType.querySelector('DA[name="ctlModel"] > Val')?.textContent?.trim(),
  );
  const serviceAttributes = Array.from(
    nsd.nsd81.querySelectorAll(
      `ServiceCDC[cdc="${q(cdc)}"] > ServiceDataAttribute`,
    ),
  ).filter(da => servicePresConds.includes(attr(da, 'presCond')));

  return [...dataAttributes, ...serviceAttributes];
}

function getNsdCdcReference(doType: Element, nsd: Nsd): Element | null {
  const id = doType.getAttribute('id');
  if (!id) {
    return null;
  }

  const doOrSdo = doType
    .closest('DataTypeTemplates')
    ?.querySelector(
      `LNodeType > DO[type="${q(id)}"], LNodeType > SDO[type="${q(id)}"]`,
    );
  const doName = doOrSdo?.getAttribute('name');
  const lnClass = doOrSdo?.parentElement?.getAttribute('lnClass');
  if (!lnClass || !doName) {
    return null;
  }

  return (
    getAdjacentClass(nsd.nsd74, lnClass)
      .flatMap(lnClassElement =>
        Array.from(lnClassElement.querySelectorAll('DataObject')),
      )
      .find(dataObject => dataObject.getAttribute('name') === doName) ?? null
  );
}

function validateDOType(doType: Element, nsd: Nsd): TemplateIssue[] {
  const cdc = doType.getAttribute('cdc');
  if (!cdc) {
    return [
      {
        title: 'Missing mandatory attribute cdc',
        detail: attr(doType, 'id'),
        element: doType,
      },
    ];
  }

  const missing = getMandatoryDataAttributes(doType, cdc, nsd)
    .map(da => attr(da, 'name'))
    .filter(name => !doType.querySelector(`DA[name="${q(name)}"]`))
    .map(name => ({
      title: `Missing mandatory data attribute ${name}`,
      detail: `${doType.getAttribute('id')}(${cdc})`,
      element: doType,
    }));

  const expectedCdc = getNsdCdcReference(doType, nsd)?.getAttribute('type');
  const incorrect: TemplateIssue[] =
    expectedCdc && expectedCdc !== cdc
      ? [
        {
          title: `Incorrect common data class. Expected is ${expectedCdc}`,
          detail: `${doType.getAttribute('id')}(${cdc})`,
          element: doType,
        },
      ]
      : [];

  return [...missing, ...validateChildren(doType, nsd), ...incorrect];
}

function getMandatoryDaTypeChildren(daType: Element, nsd: Nsd): Element[] {
  const id = daType.getAttribute('id');
  if (!id) {
    return [];
  }

  const dataAttribute = daType
    .closest('DataTypeTemplates')
    ?.querySelector(`DOType > DA[type="${q(id)}"]`);
  const daName = dataAttribute?.getAttribute('name');

  if (daName && SERVICE_ATTRIBUTES.includes(daName)) {
    return Array.from(
      nsd.nsd81.querySelectorAll(
        `ServiceConstructedAttributes > ServiceConstructedAttribute[name="${q(
          daName,
        )}"] > SubDataAttribute[presCond="M"]`,
      ),
    );
  }

  const cdc = dataAttribute?.parentElement?.getAttribute('cdc');
  const type = nsd.nsd73
    .querySelector(
      `CDC[name="${q(cdc ?? '')}"] > DataAttribute[name="${q(daName ?? '')}"]`,
    )
    ?.getAttribute('type');

  return Array.from(
    nsd.nsd73.querySelectorAll(
      `ConstructedAttributes > ConstructedAttribute[name="${q(
        type ?? '',
      )}"] > SubDataAttribute[presCond="M"]`,
    ),
  );
}

function validateDAType(daType: Element, nsd: Nsd): TemplateIssue[] {
  const missing = getMandatoryDaTypeChildren(daType, nsd)
    .map(da => attr(da, 'name'))
    .filter(name => !daType.querySelector(`BDA[name="${q(name)}"]`))
    .map(name => ({
      title: `Missing mandatory child data attribute ${name}`,
      detail: attr(daType, 'id'),
      element: daType,
    }));

  return [...missing, ...validateChildren(daType, nsd)];
}

type TagValidator = (element: Element, nsd: Nsd) => TemplateIssue[];

const tagValidators: Partial<Record<string, TagValidator>> = {
  LNodeType: validateLNodeType,
  DOType: validateDOType,
  DAType: validateDAType,
  DO: validateTypeReference,
  SDO: validateTypeReference,
  DA: validateTypeReference,
  BDA: validateTypeReference,
};

/** Issues for the direct children of one DataTypeTemplates element. */
export function validateDataTypeTemplates(
  dataTypeTemplates: Element,
  nsd: Nsd,
): TemplateIssue[] {
  return validateChildren(dataTypeTemplates, nsd);
}
