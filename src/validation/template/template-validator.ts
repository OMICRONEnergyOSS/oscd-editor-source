import { loadNsd } from './nsd.js';
import { validateDataTypeTemplates } from './rules.js';
import { locateElements } from './source-index.js';

import type { Finding, ValidationOutcome } from '../types.js';

export const TEMPLATE_VALIDATOR_ID = 'template';

/**
 * NSD files exist only for Edition 2.1 (SCL 2007B4) and later. The bundled
 * files' "2007B3" names are the namespace version, not the SCL release.
 */
function isSupportedVersion(root: Element): boolean {
  return (
    root.getAttribute('version') === '2007' &&
    root.getAttribute('revision') === 'B' &&
    Number(root.getAttribute('release')) > 3
  );
}

function describeVersion(root: Element): string {
  const [version, revision, release] = ['version', 'revision', 'release'].map(
    name => root.getAttribute(name),
  );
  return version === null
    ? 'missing a version attribute'
    : `${version}${revision ?? ''}${release === null ? ' (no release attribute)' : release}`;
}

/** Validates the DataTypeTemplates of the given text against the NSD files. */
export async function validateTemplate(
  text: string,
): Promise<ValidationOutcome> {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) {
    return {
      status: 'failed',
      reason: 'The text is not well-formed XML; fix it or run schema validation.',
    };
  }
  if (!isSupportedVersion(doc.documentElement)) {
    return {
      status: 'failed',
      reason: `Template validation needs Edition 2.1 (SCL 2007B4) or later; this document is ${describeVersion(doc.documentElement)}.`,
    };
  }

  const dataTypeTemplates = doc.querySelector('DataTypeTemplates');
  if (!dataTypeTemplates) {
    return { status: 'completed', findings: [] };
  }

  let issues;
  try {
    issues = validateDataTypeTemplates(dataTypeTemplates, await loadNsd());
  } catch (error) {
    return {
      status: 'failed',
      reason: error instanceof Error ? error.message : String(error),
    };
  }

  const locations = locateElements(text, doc);
  const findings: Finding[] = issues.map((issue) => {
    const location = locations?.get(issue.element);
    return {
      validatorId: TEMPLATE_VALIDATOR_ID,
      severity: 'error',
      message: `${issue.title} (${issue.detail})`,
      ...(location ? { location } : {}),
      raw: { title: issue.title, detail: issue.detail },
    };
  });
  return { status: 'completed', findings };
}
